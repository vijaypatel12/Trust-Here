"""Deterministic document verification signals.

This module is **not** a fraud detector and it never decides an outcome. It
produces *signals* an administrator reviews:

* exact duplicate detection by SHA-256,
* metadata-based duplicate detection (offer, company and candidate identity),
* suspicious-document flags (missing identifiers, inconsistent metadata,
  compensation mismatches, unexpected document modification).

Two rules from the architecture (`PROJECT_ARCHITECTURE.md` §9) are enforced
here:

1. A matching hash identifies an exact duplicate, but a *similar offer
   template* must never be classified as fraudulent on its own. Template
   similarity is reported as ``near_duplicate`` and only blocks ``verify``
   until a reviewer records a written reason.
2. Signals flag; only a human decision (see ``service.record_decision``) can
   move an offer to ``Verified``. Nothing in this file writes a status.

The extraction step is deterministic. The structured metadata captured at
ingest (role, dates, claimed company and candidate names) is the extracted
information compare against; OCR/embeddings are intentionally out of scope for
this pipeline version, so :data:`TEXT_SOURCE` reports ``"metadata"`` honestly.
"""

from __future__ import annotations

import hashlib
import uuid
from dataclasses import dataclass, field

from sqlalchemy import func, or_

from app.errors import APIError
from app.extensions import db
from app.models.fraud import BlacklistRecord
from app.models.identity import Company, HRProfile
from app.models.offers import Offer, OfferVerification
from app.models.verification import IssuerConfirmation
from app.storage import get_document_store

PIPELINE_VERSION = "metadata-signals-v1"
TEXT_SOURCE = "metadata"

# --------------------------------------------------------------------------- #
# Stable reason codes (API_DESIGN.md §12). Extend by adding strings only.
# --------------------------------------------------------------------------- #
REASON_HASH_RECORDED = "hash_recorded"
REASON_EXACT_DUPLICATE = "exact_duplicate"
REASON_NEAR_DUPLICATE = "near_duplicate"
REASON_MISSING_IDENTIFIER = "missing_offer_identifier"
REASON_EXTRACTION_INCOMPLETE = "extraction_incomplete"
REASON_INCONSISTENT_METADATA = "inconsistent_metadata"
REASON_COMPENSATION_MISMATCH = "compensation_mismatch"
REASON_COMPENSATION_INCOMPLETE = "compensation_incomplete"
REASON_HASH_MISMATCH = "hash_mismatch"
REASON_ISSUER_CONFIRMED = "issuer_confirmed"
REASON_ISSUER_NOT_CONFIRMED = "issuer_not_confirmed"
REASON_HASH_BLACKLISTED = "hash_blacklisted"
REASON_MALWARE_NOT_CONFIGURED = "malware_scan_not_configured"

# Codes the review queue treats as "not cleanly processed".
EXTRACT_FAILED_CODES = frozenset({REASON_EXTRACTION_INCOMPLETE, REASON_HASH_MISMATCH})

# Reason codes that require a written reviewer decision before ``verify`` passes.
_OVERRIDABLE_PRECONDITION = REASON_NEAR_DUPLICATE

MAX_METADATA_CANDIDATES = 50
_STREAM_CHUNK = 256 * 1024


@dataclass
class SignalResult:
    """In-memory result of one signals run."""

    exact_hash_matches: list = field(default_factory=list)
    similarity_matches: list = field(default_factory=list)
    suspicious_flags: list = field(default_factory=list)
    reasons: list = field(default_factory=list)
    issuer_confirmed: bool = False
    hash_recheck_ok: bool = False
    pipeline_version: str = PIPELINE_VERSION


# --------------------------------------------------------------------------- #
# Small helpers
# --------------------------------------------------------------------------- #
def _norm(value) -> str | None:
    if not isinstance(value, str):
        return None
    cleaned = value.strip().lower()
    return cleaned or None


def _dedupe(values: list[str]) -> list[str]:
    seen: set[str] = set()
    ordered: list[str] = []
    for value in values:
        if value not in seen:
            seen.add(value)
            ordered.append(value)
    return ordered


def verification_status(offer: Offer) -> str | None:
    """The offer's current verification status: its latest history row."""
    return db.session.scalar(
        db.select(OfferVerification.status)
        .where(OfferVerification.offer_id == offer.id)
        .order_by(OfferVerification.created_at.desc(), OfferVerification.id.desc())
        .limit(1)
    )


def verify_stored_object(offer: Offer) -> bool:
    """Re-read the stored bytes and confirm they still match the recorded hash.

    A mismatch means the document was modified after ingest, which is an
    unexpected modification and blocks any automatic step toward ``verified``.
    """
    store = get_document_store()
    try:
        stream = store.open(offer.storage_key)
    except APIError:
        return False
    digest = hashlib.sha256()
    size = 0
    try:
        while True:
            chunk = stream.read(_STREAM_CHUNK)
            if not chunk:
                break
            size += len(chunk)
            digest.update(chunk)
    finally:
        stream.close()
    return size == offer.byte_size and digest.hexdigest() == offer.sha256


def _issuer_confirmed(offer: Offer) -> bool:
    latest = db.session.scalar(
        db.select(IssuerConfirmation.result)
        .where(IssuerConfirmation.offer_id == offer.id)
        .order_by(
            IssuerConfirmation.created_at.desc(), IssuerConfirmation.id.desc()
        )
        .limit(1)
    )
    return latest == "confirmed"


def _compensation_row(offer: Offer):
    return db.session.execute(
        db.select(
            Offer.currency,
            Offer.base_amount,
            Offer.bonus_amount,
            Offer.pay_period,
        ).where(Offer.id == offer.id)
    ).one()


def _compensation_differs(left, right) -> bool:
    for column in ("currency", "base_amount", "bonus_amount", "pay_period"):
        a = getattr(left, column)
        b = getattr(right, column)
        if a is not None and b is not None and a != b:
            return True
    return False


# --------------------------------------------------------------------------- #
# Duplicate detection
# --------------------------------------------------------------------------- #
def find_exact_duplicates(
    sha256: str,
    *,
    exclude_offer_id: uuid.UUID | None = None,
    limit: int = MAX_METADATA_CANDIDATES,
) -> list[dict]:
    """Other offers whose stored bytes share ``sha256``.

    This is the single exact-duplicate lookup used across the platform: the
    signals engine and the duplicate-detection API both call it. It is
    read-only - it never blacklists anyone and never changes a status.
    """
    stmt = db.select(
        Offer.id,
        Offer.candidate_user_id,
        Offer.company_id,
        Offer.declared_company_name,
    ).where(Offer.sha256 == sha256)
    if exclude_offer_id is not None:
        stmt = stmt.where(Offer.id != exclude_offer_id)
    rows = db.session.execute(stmt.limit(limit)).all()
    return [
        {
            "offer_id": str(row.id),
            "candidate_user_id": row.candidate_user_id,
            "company_id": row.company_id,
            "declared_company_name": row.declared_company_name,
        }
        for row in rows
    ]


def _exact_matches(offer: Offer) -> list[dict]:
    """Offers whose stored bytes share this offer's SHA-256."""
    return find_exact_duplicates(offer.sha256, exclude_offer_id=offer.id)


def detect_exact_duplicates(
    sha256: str,
    *,
    exclude_offer_id: uuid.UUID | None = None,
) -> dict:
    """Return a structured exact-duplicate detection result for a hash.

    The result states whether the document is an exact duplicate and how many
    existing documents match. It is a flag only: detecting a duplicate never
    creates a fraud case and never writes a blacklist entry.
    """
    matches = find_exact_duplicates(sha256, exclude_offer_id=exclude_offer_id)
    return {
        "sha256": sha256,
        "is_exact_duplicate": bool(matches),
        "duplicate_count": len(matches),
        "matches": matches,
    }


def _metadata_candidates(offer: Offer):
    """Other offers that share a company identity with this one."""
    conditions = []
    if offer.company_id is not None:
        conditions.append(Offer.company_id == offer.company_id)
    declared = _norm(offer.declared_company_name)
    if declared is not None:
        conditions.append(
            func.lower(func.trim(Offer.declared_company_name)) == declared
        )
    if not conditions:
        return []
    return db.session.execute(
        db.select(
            Offer.id,
            Offer.sha256,
            Offer.role_title,
            Offer.declared_company_name,
        )
        .where(Offer.id != offer.id, or_(*conditions))
        .limit(MAX_METADATA_CANDIDATES)
    ).all()


def _near_matches(offer: Offer, candidates) -> list[dict]:
    """Same company and same role but different bytes: a shared template.

    This is deliberately *only* a signal. Two genuine offers to two candidates
    from one company look exactly like this.
    """
    target_company = _norm(offer.declared_company_name)
    target_role = _norm(offer.role_title)
    matches: list[dict] = []
    for row in candidates:
        if row.sha256 == offer.sha256:
            continue  # exact duplicates are handled separately
        matched_on = []
        if target_company is not None and target_company == _norm(
            row.declared_company_name
        ):
            matched_on.append("declared_company_name")
        if target_role is not None and target_role == _norm(row.role_title):
            matched_on.append("role_title")
        if len(matched_on) < 2:
            continue
        matches.append(
            {
                "offer_id": str(row.id),
                "score": round(len(matched_on) / 3, 4),
                "matched_on": matched_on,
            }
        )
    return matches


# --------------------------------------------------------------------------- #
# Suspicious-document flags
# --------------------------------------------------------------------------- #
def _suspicious_flags(
    offer: Offer,
    exact: list[dict],
    near: list[dict],
    hash_ok: bool,
) -> list[str]:
    flags: list[str] = []

    # Unexpected document modifications.
    if not hash_ok:
        flags.append(REASON_HASH_MISMATCH)

    # Exact duplicates, and conflicts where identical bytes describe two
    # different parties (or two conflicting companies).
    if exact:
        flags.append(REASON_EXACT_DUPLICATE)
        declared = _norm(offer.declared_company_name)
        for match in exact:
            candidate_differs = match["candidate_user_id"] != offer.candidate_user_id
            company_differs = _norm(match["declared_company_name"]) != declared
            if candidate_differs or company_differs:
                flags.append(REASON_INCONSISTENT_METADATA)
                break

    if near:
        flags.append(REASON_NEAR_DUPLICATE)

    # Missing offer identifiers.
    if offer.issued_on is None or (
        offer.company_id is None and _norm(offer.declared_company_name) is None
    ):
        flags.append(REASON_MISSING_IDENTIFIER)

    # Inconsistent extracted information: the minimum field set is incomplete.
    has_company = bool(
        offer.company_id is not None or _norm(offer.declared_company_name)
    )
    has_candidate = bool(
        offer.candidate_user_id is not None or _norm(offer.declared_candidate_name)
    )
    if not (_norm(offer.role_title) and has_company and has_candidate):
        flags.append(REASON_EXTRACTION_INCOMPLETE)

    # Suspicious compensation mismatches.
    ours = _compensation_row(offer)
    if ours.base_amount is not None and ours.pay_period is None:
        flags.append(REASON_COMPENSATION_INCOMPLETE)
    for match in exact:
        partner = db.session.execute(
            db.select(
                Offer.currency,
                Offer.base_amount,
                Offer.bonus_amount,
                Offer.pay_period,
            ).where(Offer.id == match["offer_id"])
        ).one()
        if _compensation_differs(ours, partner):
            flags.append(REASON_COMPENSATION_MISMATCH)
            break

    return _dedupe(flags)


def compute_signal(offer: Offer) -> SignalResult:
    """Run the deterministic signals pipeline for one offer. Read-only."""
    exact = _exact_matches(offer)
    hash_ok = verify_stored_object(offer)
    issuer_ok = _issuer_confirmed(offer)
    near = _near_matches(offer, _metadata_candidates(offer))

    flags = _suspicious_flags(offer, exact, near, hash_ok)

    reasons = [REASON_HASH_RECORDED]
    reasons.extend(flags)
    reasons.append(
        REASON_ISSUER_CONFIRMED if issuer_ok else REASON_ISSUER_NOT_CONFIRMED
    )
    reasons.append(REASON_MALWARE_NOT_CONFIGURED)

    return SignalResult(
        exact_hash_matches=[match["offer_id"] for match in exact],
        similarity_matches=near,
        suspicious_flags=flags,
        reasons=_dedupe(reasons),
        issuer_confirmed=issuer_ok,
        hash_recheck_ok=hash_ok,
    )


# --------------------------------------------------------------------------- #
# Preconditions for ``verified`` (PROJECT_ARCHITECTURE.md §9.1)
# --------------------------------------------------------------------------- #
def _exact_duplicate_verified_elsewhere(offer: Offer) -> bool:
    rows = db.session.execute(
        db.select(Offer.id)
        .where(
            Offer.sha256 == offer.sha256,
            Offer.id != offer.id,
            or_(
                Offer.candidate_user_id.is_distinct_from(offer.candidate_user_id),
                Offer.company_id.is_distinct_from(offer.company_id),
            ),
        )
        .limit(MAX_METADATA_CANDIDATES)
    ).all()
    for (other_id,) in rows:
        other = db.session.get(Offer, other_id)
        if other is not None and verification_status(other) == "Verified":
            return True
    return False


def _issuer_path_ok(offer: Offer, issuer_confirmed: bool) -> bool:
    """An authorized confirmation, or a company issue from an approved company."""
    if issuer_confirmed:
        return True
    if offer.source != "company_issue" or offer.company_id is None:
        return False
    company = db.session.get(Company, offer.company_id)
    if company is None or company.status != "approved":
        return False
    member = db.session.execute(
        db.select(HRProfile.id)
        .where(
            HRProfile.company_id == company.id,
            HRProfile.status == "active",
        )
        .limit(1)
    ).first()
    return member is not None


def _hash_blacklisted(offer: Offer) -> bool:
    row = db.session.execute(
        db.select(BlacklistRecord.id)
        .where(
            BlacklistRecord.subject_type == "document_hash",
            BlacklistRecord.subject_ref == offer.sha256,
            BlacklistRecord.lifted_at.is_(None),
        )
        .limit(1)
    ).first()
    return row is not None


def evaluate_verify_preconditions(
    offer: Offer,
    signal: SignalResult | VerificationSignal,
    *,
    note: str | None = None,
) -> list[str]:
    """Return the precondition codes that still block ``verified``.

    An empty list means the offer may be verified. ``near_duplicate`` is the
    only overridable code; a non-empty reviewer note documents the decision.
    """
    missing: list[str] = []

    if not signal.hash_recheck_ok:
        missing.append(REASON_HASH_MISMATCH)

    has_company = offer.company_id is not None or _norm(offer.declared_company_name)
    has_candidate = offer.candidate_user_id is not None or _norm(
        offer.declared_candidate_name
    )
    if not (_norm(offer.role_title) and has_company and has_candidate):
        missing.append(REASON_EXTRACTION_INCOMPLETE)

    if _exact_duplicate_verified_elsewhere(offer):
        missing.append("exact_duplicate_verified_elsewhere")

    if not _issuer_path_ok(offer, bool(signal.issuer_confirmed)):
        missing.append(REASON_ISSUER_NOT_CONFIRMED)

    if _OVERRIDABLE_PRECONDITION in (signal.reasons or []) and not (
        note and note.strip()
    ):
        missing.append("near_duplicate_unreviewed")

    if _hash_blacklisted(offer):
        missing.append(REASON_HASH_BLACKLISTED)

    return _dedupe(missing)
