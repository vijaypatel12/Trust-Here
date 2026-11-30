"""Consent service.

A consent is the *only* thing that lets a company read a candidate's structured
compensation. It is scoped to one organisation and one purpose, time-boxed, and
revocable. Every read is audited. Nothing here trusts the client: the grantee
company always comes from the caller's active membership, not the body.

Structured compensation lives in the offer's ``compensation`` deferred group
(currency, base_amount, bonus_amount, equity_note, pay_period). Consent governs
access to that record, never to the original PDF, which candidates are told they
cannot retroactively redact.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import update

from app.audit import record
from app.errors import APIError
from app.extensions import db
from app.models.audit import Notification
from app.models.consent import CONSENT_FIELDS, ConsentRequest
from app.models.identity import Company, User
from app.models.offers import Offer
from app.modules.verification import engine as verification_engine

COMPENSATION_FIELD_ORDER = CONSENT_FIELDS
VERIFIED = "Verified"

# Statuses in which a consent still occupies its (candidate, company, offer,
# purpose) slot: it blocks a second one and can still be revoked or expire.
OPEN_STATUSES = ("requested", "granted")


# --------------------------------------------------------------------------- #
# Caller membership
# --------------------------------------------------------------------------- #
def member_company(user: User) -> Company | None:
    """Return the company an active HR / company-admin caller acts for, else ``None``."""
    profile = getattr(user, "hr_profile", None)
    if profile is None or profile.status != "active":
        return None
    return profile.company


def is_offer_verified(offer: Offer) -> bool:
    """Return whether the offer's current verification status is ``Verified``."""
    return verification_engine.verification_status(offer) == VERIFIED


# --------------------------------------------------------------------------- #
# Lookups
# --------------------------------------------------------------------------- #
def matching_active_grant(
    company: Company,
    candidate_user_id: uuid.UUID,
    offer: Offer,
    *,
    purpose: str | None = None,
) -> ConsentRequest | None:
    """Find a granted, unexpired consent from ``candidate_user_id`` to ``company``.

    A consent tied to a different offer does not cover this one. Expiry is
    enforced by time here, so access stops even before the sweep invalidates the
    row's status.
    """
    now = datetime.now(UTC)
    stmt = db.select(ConsentRequest).where(
        ConsentRequest.candidate_user_id == candidate_user_id,
        ConsentRequest.grantee_company_id == company.id,
        ConsentRequest.status == "granted",
        ConsentRequest.expires_at > now,
        (ConsentRequest.offer_id.is_(None)) | (ConsentRequest.offer_id == offer.id),
    )
    if purpose is not None:
        stmt = stmt.where(ConsentRequest.purpose == purpose)
    stmt = stmt.order_by(ConsentRequest.expires_at.desc())
    return db.session.scalars(stmt).first()


def authorized_compensation(consent: ConsentRequest, offer: Offer) -> dict[str, Any]:
    """Return only the offer's non-null fields that the consent names."""
    scope = set(consent.field_scope or [])
    data: dict[str, Any] = {}
    for field in COMPENSATION_FIELD_ORDER:
        if field not in scope:
            continue
        value = getattr(offer, field)
        if value is None:
            continue
        data[field] = _json_value(value)
    return data


def _json_value(value: Any) -> Any:
    """Convert a ``Decimal`` amount to a JSON-serialisable float; pass others through."""
    if isinstance(value, Decimal):
        return float(value)
    return value


def _existing_for_key(
    candidate_user_id: uuid.UUID,
    company_id: uuid.UUID,
    offer_id: uuid.UUID | None,
    purpose: str,
) -> ConsentRequest | None:
    """Return the open consent already occupying this candidate/company/offer/purpose."""
    stmt = db.select(ConsentRequest).where(
        ConsentRequest.candidate_user_id == candidate_user_id,
        ConsentRequest.grantee_company_id == company_id,
        ConsentRequest.purpose == purpose,
        ConsentRequest.status.in_(OPEN_STATUSES),
    )
    if offer_id is None:
        stmt = stmt.where(ConsentRequest.offer_id.is_(None))
    else:
        stmt = stmt.where(ConsentRequest.offer_id == offer_id)
    return db.session.scalars(stmt).first()


def _notify(user_id: uuid.UUID, event_type: str, title: str, body: str) -> None:
    """Queue an in-app notification for ``user_id`` in the current transaction."""
    db.session.add(
        Notification(
            user_id=user_id,
            event_type=event_type,
            title=title,
            body=body,
        )
    )


# --------------------------------------------------------------------------- #
# Create
# --------------------------------------------------------------------------- #
def _load_owned_offer(
    offer_id: uuid.UUID | None, candidate_user_id: uuid.UUID
) -> Offer | None:
    """Return the candidate's verified offer a consent is scoped to, if one is named.

    ``None`` means the consent is not tied to a single offer. An offer that is
    missing or belongs to someone else is a 404; an unverified one is a 409.
    """
    if offer_id is None:
        return None
    offer = db.session.get(Offer, offer_id)
    if offer is None or offer.candidate_user_id != candidate_user_id:
        raise APIError("not_found", "Offer not found.", 404)
    if not is_offer_verified(offer):
        raise APIError(
            "offer_not_verified",
            "Only verified offers have shareable compensation.",
            409,
        )
    return offer


def create_grant(  # noqa: PLR0913 - keyword-only; one argument per validated field
    *,
    candidate: User,
    grantee_company: Company,
    grantee_user: User | None,
    offer_id: uuid.UUID | None,
    purpose: str,
    field_scope: list[str],
    expires_at: datetime,
) -> ConsentRequest:
    """Record a consent that a candidate grants to a company directly.

    The company must be approved, a named offer must be the candidate's own
    verified offer, and no other open consent may exist for the same company,
    purpose and offer.
    """
    if grantee_company.status != "approved":
        raise APIError(
            "company_not_approved",
            "The grantee company is not approved.",
            409,
        )
    offer = _load_owned_offer(offer_id, candidate.id)

    existing = _existing_for_key(
        candidate.id, grantee_company.id, offer.id if offer else None, purpose
    )
    if existing is not None:
        raise APIError(
            "consent_conflict",
            "A consent for this company, purpose, and offer already exists.",
            409,
        )

    consent = ConsentRequest(
        candidate_user_id=candidate.id,
        grantee_company_id=grantee_company.id,
        grantee_user_id=grantee_user.id if grantee_user else None,
        offer_id=offer.id if offer else None,
        purpose=purpose,
        field_scope=list(field_scope),
        status="granted",
        expires_at=expires_at,
        decided_at=datetime.now(UTC),
    )
    db.session.add(consent)
    db.session.commit()

    record(
        "consent.grant",
        "allow",
        actor_user_id=candidate.id,
        resource_type="consent",
        resource_id=consent.id,
        metadata={
            "grantee_company_id": str(grantee_company.id),
            "purpose": purpose,
            "field_scope": list(field_scope),
        },
    )
    return consent


def create_request(  # noqa: PLR0913 - keyword-only; one argument per validated field
    *,
    requester: User,
    company: Company,
    candidate_user_id: uuid.UUID,
    offer_id: uuid.UUID | None,
    purpose: str,
    field_scope: list[str],
    expires_at: datetime,
) -> ConsentRequest:
    """Record an HR / company admin's request for scoped access and notify the candidate.

    The request stays ``requested`` until the candidate decides on it.
    """
    if company.status != "approved":
        raise APIError(
            "company_not_approved",
            "Your company is not approved to request consent.",
            409,
        )
    candidate = db.session.get(User, candidate_user_id)
    if candidate is None or candidate.role != "candidate":
        raise APIError("not_found", "Candidate not found.", 404)

    offer = _load_owned_offer(offer_id, candidate.id)

    existing = _existing_for_key(
        candidate.id, company.id, offer.id if offer else None, purpose
    )
    if existing is not None:
        code = (
            "consent_already_granted"
            if existing.status == "granted"
            else "consent_request_pending"
        )
        raise APIError(
            code,
            "A consent for this company, purpose, and offer already exists.",
            409,
        )

    consent = ConsentRequest(
        candidate_user_id=candidate.id,
        grantee_company_id=company.id,
        grantee_user_id=requester.id,
        offer_id=offer.id if offer else None,
        purpose=purpose,
        field_scope=list(field_scope),
        status="requested",
        expires_at=expires_at,
    )
    db.session.add(consent)
    _notify(
        candidate.id,
        "consent.requested",
        "A company requested access to your compensation",
        f"{company.display_name} requested access to your verified compensation "
        f"for {purpose}. Review and approve or reject the request.",
    )
    db.session.commit()

    record(
        "consent.request",
        "allow",
        actor_user_id=requester.id,
        resource_type="consent",
        resource_id=consent.id,
        metadata={
            "company_id": str(company.id),
            "candidate_user_id": str(candidate.id),
            "purpose": purpose,
            "field_scope": list(field_scope),
        },
    )
    return consent


# --------------------------------------------------------------------------- #
# Decide / revoke
# --------------------------------------------------------------------------- #
def _require_subject(consent: ConsentRequest, actor: User) -> None:
    """Raise a 404 unless ``actor`` is the candidate the consent is about."""
    # A non-subject caller gets 404 so consent ids cannot be probed.
    if consent.candidate_user_id != actor.id:
        raise APIError("not_found", "Consent request not found.", 404)


def decide_request(
    consent: ConsentRequest,
    *,
    actor: User,
    decision: str,
    note: str | None,
) -> ConsentRequest:
    """Apply the candidate's ``grant`` / ``deny`` decision to a pending request.

    A request whose window has already passed is marked ``expired`` and
    rejected with a 409. The requesting member is notified of the outcome.
    """
    _require_subject(consent, actor)

    now = datetime.now(UTC)
    if consent.expires_at <= now:
        consent.status = "expired"
        db.session.commit()
        raise APIError("consent_expired", "This consent request has expired.", 409)
    if consent.status != "requested":
        raise APIError(
            "invalid_state",
            "This consent is not awaiting a decision.",
            409,
        )

    consent.status = "granted" if decision == "grant" else "denied"
    consent.decided_at = now
    if note:
        consent.note = note

    if consent.grantee_user_id is not None:
        _notify(
            consent.grantee_user_id,
            f"consent.{consent.status}",
            "A candidate responded to your consent request",
            f"The candidate {consent.status} your request to view their compensation "
            f"for {consent.purpose}.",
        )
    db.session.commit()

    record(
        "consent.decision",
        "allow",
        actor_user_id=actor.id,
        resource_type="consent",
        resource_id=consent.id,
        metadata={"decision": decision, "status": consent.status},
    )
    return consent


def revoke(
    consent: ConsentRequest, *, actor: User, note: str | None = None
) -> ConsentRequest:
    """Revoke a granted or pending consent on behalf of its candidate.

    Revoking twice is a no-op; a denied or expired consent cannot be revoked.
    """
    _require_subject(consent, actor)

    if consent.status == "revoked":
        return consent
    if consent.status not in OPEN_STATUSES:
        raise APIError(
            "invalid_state",
            "Only a granted or pending consent can be revoked.",
            409,
        )

    consent.status = "revoked"
    consent.decided_at = datetime.now(UTC)
    if note:
        consent.note = note

    if consent.grantee_user_id is not None:
        _notify(
            consent.grantee_user_id,
            "consent.revoked",
            "A candidate revoked your compensation access",
            "The candidate revoked your access to their compensation.",
        )
    db.session.commit()

    record(
        "consent.revoke",
        "allow",
        actor_user_id=actor.id,
        resource_type="consent",
        resource_id=consent.id,
        metadata={"previous_scope": list(consent.field_scope or [])},
    )
    return consent


# --------------------------------------------------------------------------- #
# Compensation access (the gate)
# --------------------------------------------------------------------------- #
def read_compensation(
    *,
    company: Company,
    offer_id: uuid.UUID,
    purpose: str,
    actor: User,
) -> dict[str, Any]:
    """Return the authorised compensation fields for one offer, always audited.

    No active consent returns ``404`` (never a hint that the offer exists), so a
    company cannot enumerate candidates. Expired or revoked consent is simply the
    absence of an active grant.
    """
    offer = db.session.get(Offer, offer_id)
    if offer is None:
        _audit_access(actor, offer_id, "deny", {"purpose": purpose, "reason": "offer_not_found"})
        raise APIError("not_found", "Offer not found.", 404)

    consent = matching_active_grant(
        company, offer.candidate_user_id, offer, purpose=purpose
    )
    if consent is None:
        _audit_access(
            actor, offer.id, "deny", {"purpose": purpose, "reason": "no_active_consent"}
        )
        raise APIError("not_found", "Offer not found.", 404)

    if not is_offer_verified(offer):
        _audit_access(
            actor,
            offer.id,
            "deny",
            {
                "purpose": purpose,
                "reason": "offer_not_verified",
                "consent_id": str(consent.id),
            },
        )
        raise APIError(
            "offer_not_verified",
            "Only verified compensation can be shared.",
            409,
        )

    fields = authorized_compensation(consent, offer)
    _audit_access(
        actor,
        offer.id,
        "allow",
        {"purpose": purpose, "consent_id": str(consent.id), "fields": sorted(fields)},
    )
    return {
        "offer_id": str(offer.id),
        "candidate_user_id": str(offer.candidate_user_id),
        "purpose": purpose,
        "consent_id": str(consent.id),
        "expires_at": consent.expires_at.isoformat(),
        "fields": fields,
    }


def _audit_access(
    actor: User, offer_id: uuid.UUID, outcome: str, metadata: dict[str, Any]
) -> None:
    """Write the audit entry for one attempt (allowed or denied) to read compensation."""
    record(
        "compensation.access",
        outcome,
        actor_user_id=actor.id,
        resource_type="offer",
        resource_id=offer_id,
        metadata=metadata,
    )


# --------------------------------------------------------------------------- #
# Expiry
# --------------------------------------------------------------------------- #
def expire_stale_consents() -> int:
    """Invalidate pending / granted consents whose window has passed."""
    now = datetime.now(UTC)
    result = db.session.execute(
        update(ConsentRequest)
        .where(
            ConsentRequest.status.in_(OPEN_STATUSES),
            ConsentRequest.expires_at <= now,
        )
        .values(status="expired")
    )
    db.session.commit()
    return result.rowcount or 0
