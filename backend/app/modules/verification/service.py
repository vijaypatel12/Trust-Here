"""Verification service.

Rules produce *signals* (see :mod:`app.modules.verification.engine`); only a
human decision moves an offer along the four-state workflow
``Pending Verification`` -> ``Verified`` / ``Rejected`` / ``Expired``.

Nothing here trusts a client. A ``verify`` decision is refused with
``409 verify_preconditions_failed`` unless the architecture's preconditions
(``PROJECT_ARCHITECTURE.md`` §9.1) hold, a ``mark_duplicate`` decision must name
the canonical offer, and every state change is written as a new append-only
``offer_verifications`` row plus an audit entry at the route layer.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from flask import current_app
from sqlalchemy import Select, func

from app.errors import APIError
from app.extensions import db
from app.models.identity import Company, HRProfile, User
from app.models.offers import Offer, OfferVerification
from app.models.verification import (
    CONFIRMATION_RESULTS,
    DECISION_VALUES,
    IssuerConfirmation,
    VerificationDecision,
    VerificationSignal,
)
from app.modules.verification import engine
from app.security.rbac import ADMIN_ROLE

PENDING = "Pending Verification"
VERIFIED = "Verified"
REJECTED = "Rejected"
EXPIRED = "Expired"

# Which human decisions move the workflow status. ``mark_duplicate`` and
# ``await_issuer`` are review outcomes that leave the offer pending: neither is
# a verdict that a document is genuine or fraudulent.
_DECISION_STATUS = {
    "verify": VERIFIED,
    "reject": REJECTED,
}

# A candidate upload needs a fresh signal after its issuer answers.
DEFAULT_EXPIRY_DAYS = 30


# --------------------------------------------------------------------------- #
# Small helpers
# --------------------------------------------------------------------------- #
def _clean_note(value: object) -> str | None:
    """Return a note stripped of surrounding whitespace, or ``None`` when blank."""
    if not isinstance(value, str):
        return None
    cleaned = value.strip()
    return cleaned or None


def latest_status_ids(status: str) -> Select:
    """Return a sub-select of offer ids whose latest verification row is ``status``."""
    ranked = (
        db.select(
            OfferVerification.offer_id,
            OfferVerification.status,
            func.row_number()
            .over(
                partition_by=OfferVerification.offer_id,
                order_by=(
                    OfferVerification.created_at.desc(),
                    OfferVerification.id.desc(),
                ),
            )
            .label("rn"),
        )
        .subquery()
    )
    return db.select(ranked.c.offer_id).where(
        ranked.c.rn == 1, ranked.c.status == status
    )


def latest_signal(offer: Offer) -> VerificationSignal | None:
    """Return the most recently persisted signal row for the offer, if any."""
    return db.session.scalar(
        db.select(VerificationSignal)
        .where(VerificationSignal.offer_id == offer.id)
        .order_by(
            VerificationSignal.created_at.desc(), VerificationSignal.id.desc()
        )
        .limit(1)
    )


def latest_decision(offer: Offer) -> VerificationDecision | None:
    """Return the most recent human decision recorded for the offer, if any."""
    return db.session.scalar(
        db.select(VerificationDecision)
        .where(VerificationDecision.offer_id == offer.id)
        .order_by(
            VerificationDecision.created_at.desc(), VerificationDecision.id.desc()
        )
        .limit(1)
    )


def has_admin_verify_decision(offer: Offer) -> bool:
    """Return whether an administrator has ever recorded ``verify`` for the offer."""
    row = db.session.execute(
        db.select(VerificationDecision.id)
        .where(
            VerificationDecision.offer_id == offer.id,
            VerificationDecision.decision == "verify",
            VerificationDecision.actor_kind == "administrator",
        )
        .limit(1)
    ).first()
    return row is not None


# --------------------------------------------------------------------------- #
# Issuer identity
# --------------------------------------------------------------------------- #
def issuer_company(user: User) -> Company | None:
    """Return the company an active HR / company-admin caller acts for, else ``None``."""
    profile: HRProfile | None = getattr(user, "hr_profile", None)
    if profile is None or profile.status != "active":
        return None
    return profile.company


def company_matches_offer(company: Company | None, offer: Offer) -> bool:
    """Return whether ``company`` may speak for this offer's declared issuer.

    A match is the trusted ``company_id``, or the *claimed* declared company
    name equal to the company's registered name. The claim is only ever used to
    route a confirmation request to a company; it is never treated as proof.
    """
    if company is None:
        return False
    if offer.company_id is not None and company.id == offer.company_id:
        return True
    declared = engine.normalize_text(offer.declared_company_name)
    if declared is None:
        return False
    return declared in {
        engine.normalize_text(company.legal_name),
        engine.normalize_text(company.display_name),
    }


def require_viewable_offer(
    offer_id: uuid.UUID, user: User, *, allow_owner: bool = True
) -> Offer:
    """Return the offer when ``user`` may see it, else raise ``404``.

    An administrator and an active member of the offer's issuing company always
    qualify; the owning candidate qualifies unless ``allow_owner`` is false.
    Everyone else gets ``404`` rather than ``403`` so the offer's existence is
    not disclosed.
    """
    offer = db.session.get(Offer, offer_id)
    if offer is None:
        raise APIError("not_found", "Offer not found.", 404)
    if user.role == ADMIN_ROLE:
        return offer
    if allow_owner and offer.candidate_user_id == user.id:
        return offer
    company = issuer_company(user)
    if company is not None and company_matches_offer(company, offer):
        return offer
    raise APIError("not_found", "Offer not found.", 404)


# --------------------------------------------------------------------------- #
# Signals
# --------------------------------------------------------------------------- #
def emit_signal(offer: Offer) -> VerificationSignal:
    """Run the rules and persist one immutable signal row. Never changes status."""
    result = engine.compute_signal(offer)
    row = VerificationSignal(
        offer_id=offer.id,
        exact_hash_matches=result.exact_hash_matches,
        similarity_matches=result.similarity_matches,
        suspicious_flags=result.suspicious_flags,
        reasons=result.reasons,
        issuer_confirmed=result.issuer_confirmed,
        hash_recheck_ok=result.hash_recheck_ok,
        pipeline_version=result.pipeline_version,
    )
    db.session.add(row)
    db.session.commit()
    return row


# --------------------------------------------------------------------------- #
# Workflow status
# --------------------------------------------------------------------------- #
def _append_status(
    offer: Offer, status: str, *, actor_user_id: uuid.UUID | None, note: str | None
) -> None:
    """Add a new append-only workflow status row for the offer to the session."""
    db.session.add(
        OfferVerification(
            offer_id=offer.id,
            status=status,
            actor_user_id=actor_user_id,
            note=note,
        )
    )


# --------------------------------------------------------------------------- #
# Trust score refresh
# --------------------------------------------------------------------------- #
def _refresh_trust_score(offer: Offer) -> None:
    """Recompute the offer's trust score after its verification status changed.

    Imported lazily so the trust-score service (which depends on this package's
    signals engine) does not create an import cycle.
    """
    from app.modules.trust_score import service as trust_score_service

    trust_score_service.record_trust_score(offer)


# --------------------------------------------------------------------------- #
# Human decisions
# --------------------------------------------------------------------------- #
def _resolve_canonical_offer(offer: Offer, canonical_offer_id: uuid.UUID | None) -> Offer:
    """Return the offer a ``mark_duplicate`` decision names as the canonical copy.

    The id is mandatory, must not be the offer itself and must exist.
    """
    if canonical_offer_id is None:
        raise APIError(
            "validation_error",
            "canonical_offer_id is required to mark a duplicate.",
            422,
            {"canonical_offer_id": "required"},
        )
    if str(canonical_offer_id) == str(offer.id):
        raise APIError(
            "validation_error",
            "An offer cannot be its own canonical duplicate.",
            422,
            {"canonical_offer_id": "invalid"},
        )
    canonical = db.session.get(Offer, canonical_offer_id)
    if canonical is None:
        raise APIError(
            "validation_error",
            "canonical_offer_id does not reference an offer.",
            422,
            {"canonical_offer_id": "not found"},
        )
    return canonical


def _require_verify_preconditions(offer: Offer, note: str | None) -> None:
    """Raise a 409 listing the preconditions that still block ``verify``."""
    # Re-read the stored object now: preconditions require the recorded hash
    # to still match the bytes on disk, so a fresh run is authoritative.
    signal = emit_signal(offer)
    missing = engine.evaluate_verify_preconditions(offer, signal, note=note)
    if missing:
        raise APIError(
            "verify_preconditions_failed",
            "Verification preconditions are not met.",
            409,
            {"missing": missing},
        )


def record_decision(
    offer: Offer,
    *,
    decision: str,
    actor: User | None,
    note: str | None = None,
    canonical_offer_id: uuid.UUID | None = None,
) -> VerificationDecision:
    """Record an administrator decision and apply the workflow transition.

    ``verify`` and ``reject`` append a new workflow status and refresh the trust
    score; ``mark_duplicate`` and ``await_issuer`` leave the offer pending.
    """
    if decision not in DECISION_VALUES:
        raise APIError(
            "validation_error",
            "Unknown decision.",
            422,
            {"decision": "unsupported"},
        )

    note = _clean_note(note)
    canonical: Offer | None = None
    if decision == "mark_duplicate":
        canonical = _resolve_canonical_offer(offer, canonical_offer_id)

    if decision == "reject" and not note:
        raise APIError(
            "validation_error",
            "A written reason is required to reject an offer.",
            422,
            {"note": "required"},
        )

    if decision == "verify":
        _require_verify_preconditions(offer, note)

    actor_id = actor.id if actor is not None else None
    row = VerificationDecision(
        offer_id=offer.id,
        decision=decision,
        actor_user_id=actor_id,
        actor_kind="administrator",
        note=note,
        canonical_offer_id=canonical.id if canonical is not None else None,
    )
    db.session.add(row)

    status = _DECISION_STATUS.get(decision)
    if status is not None:
        _append_status(offer, status, actor_user_id=actor_id, note=note)

    db.session.commit()
    if status is not None:
        _refresh_trust_score(offer)
    return row


# --------------------------------------------------------------------------- #
# Issuer confirmation
# --------------------------------------------------------------------------- #
def record_issuer_confirmation(
    offer: Offer,
    *,
    company: Company,
    confirmer: User,
    result: str,
    note: str | None = None,
) -> IssuerConfirmation:
    """Store issuer evidence (confirmed / denied) for a candidate upload.

    A denial moves the offer to ``Rejected`` only if an administrator has not
    already verified it. A confirmation refreshes the signal so the review
    queue and any later ``verify`` decision see ``issuer_confirmed``.
    """
    if result not in CONFIRMATION_RESULTS:
        raise APIError(
            "validation_error",
            "Unknown confirmation result.",
            422,
            {"result": "unsupported"},
        )

    note = _clean_note(note)
    if result == "denied" and not note:
        raise APIError(
            "validation_error",
            "A note is required when denying an offer.",
            422,
            {"note": "required"},
        )

    row = IssuerConfirmation(
        offer_id=offer.id,
        company_id=company.id,
        confirmed_by=confirmer.id,
        result=result,
        note=note,
    )
    db.session.add(row)
    db.session.flush()

    moved_to_rejected = result == "denied" and not has_admin_verify_decision(offer)
    if moved_to_rejected:
        _append_status(
            offer,
            REJECTED,
            actor_user_id=confirmer.id,
            note="Issuer denied the offer.",
        )

    db.session.commit()

    if moved_to_rejected:
        _refresh_trust_score(offer)
    if result == "confirmed":
        emit_signal(offer)

    return row


# --------------------------------------------------------------------------- #
# Expiry
# --------------------------------------------------------------------------- #
def expire_offer(
    offer: Offer, *, actor_user_id: uuid.UUID | None = None, note: str | None = None
) -> bool:
    """Move a still-pending offer to ``Expired``. Verified offers are kept."""
    status = engine.verification_status(offer)
    if status in (VERIFIED, EXPIRED):
        return False
    _append_status(
        offer,
        EXPIRED,
        actor_user_id=actor_user_id,
        note=note or "The verification window elapsed.",
    )
    db.session.commit()
    _refresh_trust_score(offer)
    return True


def expire_stale_offers(*, older_than_days: int | None = None) -> int:
    """Sweep offers that stayed ``Pending Verification`` past the window.

    Intended for a scheduled worker. It only ever appends ``Expired`` rows to
    offers that never reached a terminal decision.
    """
    days = int(
        older_than_days
        if older_than_days is not None
        else current_app.config.get("VERIFICATION_EXPIRY_DAYS", DEFAULT_EXPIRY_DAYS)
    )
    cutoff = datetime.now(UTC) - timedelta(days=days)
    pending = latest_status_ids(PENDING)
    offers = (
        db.session.execute(
            db.select(Offer).where(Offer.id.in_(pending), Offer.created_at < cutoff)
        )
        .scalars()
        .all()
    )
    expired = 0
    for offer in offers:
        if expire_offer(offer):
            expired += 1
    return expired
