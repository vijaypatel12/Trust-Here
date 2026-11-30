"""Smart Offer Trust Score service.

Computes a transparent, rule-based 0-100 risk indicator for an offer. Each
signal contributes a configurable number of points (see
:mod:`app.modules.trust_score.config`) and the response always carries the full
``reasons`` breakdown so the number is explainable.

Hard rules honoured here:

* The score is a **risk indicator only**. Nothing in this module labels an offer
  "genuine" or "fake", auto-rejects it, or auto-blacklists anyone.
* CTC and every other consent-protected compensation field is never read or
  returned. Offer compensation columns belong to a deferred group and this
  module never ``undefer()``s them.
* The signal list is open for extension: register additional providers (for
  example a future AI/LLM signal) with :func:`register_signal_provider`.
"""

from __future__ import annotations

from collections.abc import Callable
from datetime import UTC, date, datetime, timedelta
from typing import Any

from flask import current_app
from sqlalchemy import or_

from app.extensions import db
from app.models.fraud import BlacklistRecord, FraudReport
from app.models.identity import Company
from app.models.offers import Offer
from app.models.trust_score import TrustScoreHistory
from app.modules.trust_score import config as ts_config
from app.modules.trust_score.config import TrustScoreWeights
from app.modules.verification import engine as verification_engine

# A provider turns an offer and the active weights into one reason dict
# ``{"signal", "points", "explanation"}``. Providers that do not apply return a
# zero-point reason so the breakdown stays complete and explainable.
SignalProvider = Callable[[Offer, TrustScoreWeights], dict[str, Any]]

# Fraud-report statuses that are still open (not finally decided) or that
# represent a confirmed finding.
_OPEN_REPORT_STATUSES = ("submitted", "under_review", "substantiated")

DEFAULT_EXPIRY_DAYS = 30


# --------------------------------------------------------------------------- #
# Small helpers
# --------------------------------------------------------------------------- #
def _reason(signal: str, points: int, explanation: str) -> dict[str, Any]:
    """Build one entry of the explainable ``reasons`` breakdown."""
    return {"signal": signal, "points": int(points), "explanation": explanation}


def _email_domain(email: str | None) -> str | None:
    """Return the lower-cased domain part of an email address, if it has one."""
    if not isinstance(email, str) or "@" not in email:
        return None
    domain = email.rsplit("@", 1)[1].strip().lower()
    return domain or None


def _company_for(offer: Offer) -> Company | None:
    """Return the registered company the offer is linked to, if any."""
    if offer.company_id is None:
        return None
    return db.session.get(Company, offer.company_id)


def _derived_expiry(offer: Offer) -> date | None:
    """Return the verification expiry derived from the issue date, or ``None``.

    The platform has no explicit ``expiry_date`` column; the verification
    window is computed from ``issued_on`` so completeness stays meaningful.
    """
    if offer.issued_on is None:
        return None
    days = int(current_app.config.get("VERIFICATION_EXPIRY_DAYS", DEFAULT_EXPIRY_DAYS))
    return offer.issued_on + timedelta(days=days)


# --------------------------------------------------------------------------- #
# Signals
# --------------------------------------------------------------------------- #
def _signal_company_verified(offer: Offer, weights: TrustScoreWeights) -> dict[str, Any]:
    """Award points when the offer's company was approved by an administrator."""
    company = _company_for(offer)
    if company is None:
        return _reason(
            ts_config.SIGNAL_COMPANY_VERIFIED,
            0,
            "The offer is not linked to a registered company yet.",
        )
    if company.status == "approved":
        return _reason(
            ts_config.SIGNAL_COMPANY_VERIFIED,
            weights.company_verified,
            "The employer company has been verified (approved) by an administrator.",
        )
    return _reason(
        ts_config.SIGNAL_COMPANY_VERIFIED,
        0,
        f"The linked company has not been verified by an administrator "
        f"(current status: {company.status}).",
    )


def _company_representative_domain(offer: Offer) -> str | None:
    """Return the email domain of the representative acting for the company, if any."""
    issuer = offer.issued_by
    return _email_domain(getattr(issuer, "email", None) if issuer else None)


def _signal_company_domain_match(offer: Offer, weights: TrustScoreWeights) -> dict[str, Any]:
    """Compare the company's registered domain with the representative's domain.

    The platform keeps a single registered domain per company (``email_domain``)
    rather than a separate website field, so that registered domain is used as
    the baseline: the offer earns the points when it is tied to a representative
    whose mailbox is on the company's own domain.
    """
    company = _company_for(offer)
    if company is None or not company.email_domain:
        return _reason(
            ts_config.SIGNAL_COMPANY_DOMAIN_MATCH,
            0,
            "No registered company domain is available to compare.",
        )
    registered = company.email_domain.strip().lower()
    representative = _company_representative_domain(offer)
    if representative is None:
        return _reason(
            ts_config.SIGNAL_COMPANY_DOMAIN_MATCH,
            0,
            "The offer has no company representative on record whose email "
            "domain could be compared with the registered domain.",
        )
    if representative == registered:
        return _reason(
            ts_config.SIGNAL_COMPANY_DOMAIN_MATCH,
            weights.company_domain_match,
            f"The representative's email domain ({representative}) matches the "
            f"company's registered domain.",
        )
    return _reason(
        ts_config.SIGNAL_COMPANY_DOMAIN_MATCH,
        0,
        f"The representative's email domain ({representative}) does not match "
        f"the company's registered domain ({registered}).",
    )


def _signal_verification_status(offer: Offer, weights: TrustScoreWeights) -> dict[str, Any]:
    """Score the offer's current position in the verification workflow."""
    status = verification_engine.verification_status(offer)
    if status == "Verified":
        return _reason(
            ts_config.SIGNAL_VERIFICATION_STATUS,
            weights.verification_verified,
            "The offer document has been verified through the review workflow.",
        )
    if status == "Rejected":
        return _reason(
            ts_config.SIGNAL_VERIFICATION_STATUS,
            weights.verification_rejected,
            "The offer document was rejected during the verification review.",
        )
    if status == "Expired":
        return _reason(
            ts_config.SIGNAL_VERIFICATION_STATUS,
            weights.verification_expired,
            "The verification window elapsed without a decision, so the offer expired.",
        )
    return _reason(
        ts_config.SIGNAL_VERIFICATION_STATUS,
        weights.verification_pending,
        "The offer is still pending verification; no final decision has been made.",
    )


def _signal_no_exact_duplicate(offer: Offer, weights: TrustScoreWeights) -> dict[str, Any]:
    """Award points when no other uploaded document shares this file's hash."""
    matches = verification_engine.find_exact_duplicates(
        offer.sha256, exclude_offer_id=offer.id
    )
    if matches:
        return _reason(
            ts_config.SIGNAL_NO_EXACT_DUPLICATE,
            0,
            f"This document's SHA-256 matches {len(matches)} other uploaded "
            f"document(s); an exact duplicate is a flag only, not a verdict.",
        )
    return _reason(
        ts_config.SIGNAL_NO_EXACT_DUPLICATE,
        weights.no_exact_duplicate,
        "No other uploaded document shares this file's SHA-256 hash.",
    )


def _signal_original_unchanged(offer: Offer, weights: TrustScoreWeights) -> dict[str, Any]:
    """Score whether the stored bytes still match the hash recorded at upload."""
    if verification_engine.verify_stored_object(offer):
        return _reason(
            ts_config.SIGNAL_ORIGINAL_UNCHANGED,
            weights.original_unchanged,
            "The stored document still matches the hash recorded at upload; no "
            "content changes were detected.",
        )
    return _reason(
        ts_config.SIGNAL_ORIGINAL_UNCHANGED,
        weights.modified_fields_detected,
        "The stored document no longer matches the hash recorded at upload, "
        "which can indicate the file was modified.",
    )


def _active_blacklist_subject(offer: Offer, company: Company | None) -> str | None:
    """Return the subject type of an active blacklist record covering the offer.

    The document hash is checked first, then the company and its email domain.
    """
    subjects = [("document_hash", offer.sha256)]
    if company is not None:
        subjects.append(("company", str(company.id)))
        if company.email_domain:
            subjects.append(("email_domain", company.email_domain.strip().lower()))
    for subject_type, subject_ref in subjects:
        row = db.session.execute(
            db.select(BlacklistRecord.id)
            .where(
                BlacklistRecord.subject_type == subject_type,
                BlacklistRecord.subject_ref == subject_ref,
                BlacklistRecord.lifted_at.is_(None),
            )
            .limit(1)
        ).first()
        if row is not None:
            return subject_type
    return None


def _open_fraud_report_exists(offer: Offer, company: Company | None) -> bool:
    """Return whether an open or substantiated report targets the offer or its company."""
    targets = [("offer", str(offer.id)), ("document_hash", offer.sha256)]
    if company is not None:
        targets.append(("company", str(company.id)))
    conditions = [
        db.and_(
            FraudReport.target_type == target_type,
            FraudReport.target_id == target_ref,
            FraudReport.status.in_(_OPEN_REPORT_STATUSES),
        )
        for target_type, target_ref in targets
    ]
    row = db.session.execute(
        db.select(FraudReport.id).where(or_(*conditions)).limit(1)
    ).first()
    return row is not None


def _signal_no_fraud_signal(offer: Offer, weights: TrustScoreWeights) -> dict[str, Any]:
    """Score blacklist records and fraud reports connected to the offer."""
    company = _company_for(offer)
    blacklist_subject = _active_blacklist_subject(offer, company)
    if blacklist_subject is not None:
        return _reason(
            ts_config.SIGNAL_NO_FRAUD_SIGNAL,
            weights.confirmed_blacklist,
            f"An active blacklist record applies to this offer "
            f"(matched on {blacklist_subject}).",
        )
    if _open_fraud_report_exists(offer, company):
        return _reason(
            ts_config.SIGNAL_NO_FRAUD_SIGNAL,
            0,
            "An open or confirmed fraud report is connected to this offer or its "
            "company. This is a signal for review, not a verdict.",
        )
    return _reason(
        ts_config.SIGNAL_NO_FRAUD_SIGNAL,
        weights.no_fraud_reports,
        "No open or confirmed fraud reports are connected to this offer or its company.",
    )


def _signal_details_complete(offer: Offer, weights: TrustScoreWeights) -> dict[str, Any]:
    """Award points when the offer's core identifying details are all present."""
    missing: list[str] = []
    if offer.id is None:
        missing.append("offer id")
    if offer.issued_on is None:
        missing.append("issue date")
    if not (offer.role_title or "").strip():
        missing.append("role title")
    if offer.company_id is None and not (offer.declared_company_name or "").strip():
        missing.append("company")

    if missing:
        return _reason(
            ts_config.SIGNAL_DETAILS_COMPLETE,
            0,
            "Some core offer details are missing: " + ", ".join(missing) + ".",
        )
    expiry = _derived_expiry(offer)
    return _reason(
        ts_config.SIGNAL_DETAILS_COMPLETE,
        weights.details_complete,
        "Core offer details are present (offer id, issue date "
        f"{offer.issued_on.isoformat()}, derived expiry {expiry.isoformat()}).",
    )


# --------------------------------------------------------------------------- #
# Provider registry (the AI-signal extension point)
# --------------------------------------------------------------------------- #
_DEFAULT_PROVIDERS: tuple[SignalProvider, ...] = (
    _signal_company_verified,
    _signal_company_domain_match,
    _signal_verification_status,
    _signal_no_exact_duplicate,
    _signal_original_unchanged,
    _signal_no_fraud_signal,
    _signal_details_complete,
)

_EXTRA_PROVIDERS: list[SignalProvider] = []


def register_signal_provider(provider: SignalProvider) -> None:
    """Register an additional scoring signal.

    This is the extension point for future signals (for example an AI/LLM
    analysis stage): a provider receives the offer and the active weights and
    returns one ``{"signal", "points", "explanation"}`` reason dict.
    """
    _EXTRA_PROVIDERS.append(provider)


def available_providers() -> list[SignalProvider]:
    """Return the built-in signal providers followed by the registered extras."""
    return [*_DEFAULT_PROVIDERS, *_EXTRA_PROVIDERS]


# --------------------------------------------------------------------------- #
# Scoring
# --------------------------------------------------------------------------- #
def compute_reasons(
    offer: Offer, weights: TrustScoreWeights | None = None
) -> list[dict[str, Any]]:
    """Run every signal provider and return one reason per signal, in order."""
    active = weights or ts_config.get_weights()
    return [provider(offer, active) for provider in available_providers()]


def compute_trust_score(
    offer: Offer, weights: TrustScoreWeights | None = None
) -> dict[str, Any]:
    """Compute the score in memory (no persistence). Clamped to the bounds."""
    active = weights or ts_config.get_weights()
    reasons = compute_reasons(offer, active)
    raw_score = sum(reason["points"] for reason in reasons)
    score = max(active.min_score, min(active.max_score, raw_score))
    return {
        "offer_id": str(offer.id),
        "score": int(score),
        "level": ts_config.level_for(int(score), active),
        "reasons": reasons,
        "calculated_at": datetime.now(UTC),
        "pipeline_version": ts_config.PIPELINE_VERSION,
    }


# --------------------------------------------------------------------------- #
# Persistence
# --------------------------------------------------------------------------- #
def serialize(row: TrustScoreHistory) -> dict[str, Any]:
    """Return the JSON-ready representation of a stored trust-score row."""
    return {
        "offer_id": str(row.offer_id),
        "score": row.score,
        "level": row.level,
        "reasons": list(row.reasons or []),
        "calculated_at": row.calculated_at.isoformat()
        if row.calculated_at is not None
        else None,
        "pipeline_version": row.pipeline_version,
    }


def latest_trust_score(offer: Offer) -> TrustScoreHistory | None:
    """Return the most recently calculated history row for the offer, if any."""
    return db.session.scalar(
        db.select(TrustScoreHistory)
        .where(TrustScoreHistory.offer_id == offer.id)
        .order_by(
            TrustScoreHistory.calculated_at.desc(),
            TrustScoreHistory.id.desc(),
        )
        .limit(1)
    )


def record_trust_score(
    offer: Offer, weights: TrustScoreWeights | None = None
) -> TrustScoreHistory:
    """Compute and append a new history row. Never updates an existing row."""
    result = compute_trust_score(offer, weights)
    row = TrustScoreHistory(
        offer_id=offer.id,
        score=result["score"],
        level=result["level"],
        reasons=result["reasons"],
        calculated_at=result["calculated_at"],
        pipeline_version=result["pipeline_version"],
    )
    db.session.add(row)
    db.session.commit()
    return row


def get_or_compute_trust_score(offer: Offer) -> dict[str, Any]:
    """Return the stored score, computing and storing one if none exists yet."""
    row = latest_trust_score(offer)
    if row is None:
        row = record_trust_score(offer)
    return serialize(row)
