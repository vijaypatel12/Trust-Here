"""Candidate Privacy Control service: field-level grants, masking & access logs."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import update

from app.errors import APIError
from app.extensions import db
from app.models.identity import User
from app.models.offers import Offer
from app.models.privacy import (
    PRIVACY_FIELDS,
    CandidatePrivacySetting,
    PrivacyAccessLog,
    PrivacyGrant,
    default_field_settings,
)
from app.modules._time import iso, utc_now

MASKED_VALUE = "restricted"


def get_or_create_settings(candidate: User) -> CandidatePrivacySetting:
    """Return the candidate's privacy settings, persisting the defaults on first use."""
    setting = db.session.execute(
        db.select(CandidatePrivacySetting).where(
            CandidatePrivacySetting.candidate_user_id == candidate.id
        )
    ).scalar_one_or_none()
    if setting is None:
        setting = CandidatePrivacySetting(
            candidate_user_id=candidate.id,
            field_defaults=default_field_settings(),
        )
        db.session.add(setting)
        db.session.commit()
    return setting


def update_settings(candidate: User, updates: dict[str, str]) -> CandidatePrivacySetting:
    """Merge ``updates`` into the candidate's per-field defaults and persist them."""
    setting = get_or_create_settings(candidate)
    merged = dict(setting.field_defaults or default_field_settings())
    merged.update(updates)
    setting.field_defaults = merged
    db.session.commit()
    return setting


def list_candidate_grants(candidate: User) -> list[PrivacyGrant]:
    """Return every grant addressed to the candidate, newest first."""
    return list(
        db.session.execute(
            db.select(PrivacyGrant)
            .where(PrivacyGrant.candidate_user_id == candidate.id)
            .order_by(PrivacyGrant.created_at.desc(), PrivacyGrant.id.desc())
        )
        .scalars()
        .all()
    )


def request_grant(  # noqa: PLR0913 - keyword-only; one argument per request field
    *,
    hr_user: User,
    candidate_user_id: uuid.UUID,
    offer_id: uuid.UUID | None,
    allowed_fields: list[str],
    expires_at: datetime,
    note: str | None = None,
) -> PrivacyGrant:
    """Create a ``requested`` grant from ``hr_user`` to a candidate.

    Raises a 404 when the candidate does not exist or ``offer_id`` is not one
    of that candidate's offers.
    """
    candidate = db.session.get(User, candidate_user_id)
    if candidate is None or candidate.role != "candidate":
        raise APIError("not_found", "Candidate not found.", 404)

    if offer_id is not None:
        offer = db.session.get(Offer, offer_id)
        if offer is None or offer.candidate_user_id != candidate.id:
            raise APIError("not_found", "Offer not found.", 404)

    grant = PrivacyGrant(
        candidate_user_id=candidate.id,
        hr_user_id=hr_user.id,
        offer_id=offer_id,
        allowed_fields=allowed_fields,
        status="requested",
        expires_at=expires_at,
        note=note,
    )
    db.session.add(grant)
    db.session.commit()
    return grant


def decide_grant(
    *,
    grant_id: uuid.UUID,
    candidate: User,
    decision: str,
) -> PrivacyGrant:
    """Record the candidate's decision (``granted`` or ``rejected``) on a pending grant.

    A grant that lapsed while pending is marked ``expired`` and rejected with a 409.
    """
    grant = db.session.get(PrivacyGrant, grant_id)
    if grant is None or grant.candidate_user_id != candidate.id:
        raise APIError("not_found", "Privacy grant not found.", 404)
    if grant.status != "requested":
        raise APIError("invalid_state", "Grant is not awaiting a decision.", 409)
    if grant.expires_at <= utc_now():
        grant.status = "expired"
        db.session.commit()
        raise APIError("grant_expired", "This privacy grant has expired.", 409)

    grant.status = decision
    grant.decided_at = utc_now()
    db.session.commit()
    return grant


def revoke_single_grant(*, grant_id: uuid.UUID, candidate: User) -> PrivacyGrant:
    """Revoke one of the candidate's grants; an already revoked grant is left as is."""
    grant = db.session.get(PrivacyGrant, grant_id)
    if grant is None or grant.candidate_user_id != candidate.id:
        raise APIError("not_found", "Privacy grant not found.", 404)

    if grant.status != "revoked":
        grant.status = "revoked"
        grant.revoked_at = utc_now()
        db.session.commit()
    return grant


def revoke_all_grants(*, candidate: User) -> int:
    """Revoke every pending or active grant of the candidate and return the count."""
    now = utc_now()
    result = db.session.execute(
        update(PrivacyGrant)
        .where(
            PrivacyGrant.candidate_user_id == candidate.id,
            PrivacyGrant.status.in_(("requested", "granted")),
        )
        .values(status="revoked", revoked_at=now)
    )
    db.session.commit()
    return result.rowcount or 0


def _evaluate_field_access(
    *,
    candidate_user_id: uuid.UUID,
    hr_user: User,
    offer_id: uuid.UUID,
    field_name: str,
) -> tuple[bool, str, uuid.UUID | None]:
    """Decide whether ``hr_user`` may read one field, as ``(allowed, reason, grant_id)``.

    Evaluated fresh from the database on every request; the default is denied.
    """
    now = utc_now()
    grants = (
        db.session.execute(
            db.select(PrivacyGrant)
            .where(
                PrivacyGrant.candidate_user_id == candidate_user_id,
                PrivacyGrant.hr_user_id == hr_user.id,
                (PrivacyGrant.offer_id.is_(None)) | (PrivacyGrant.offer_id == offer_id),
            )
            .order_by(PrivacyGrant.created_at.desc(), PrivacyGrant.id.desc())
        )
        .scalars()
        .all()
    )

    if not grants:
        return False, "default_denied", None

    for grant in grants:
        if grant.status == "granted":
            if grant.expires_at <= now:
                continue
            if field_name in (grant.allowed_fields or []):
                return True, "active_grant", grant.id
            return False, "field_not_in_scope", grant.id

    latest = grants[0]
    if latest.status == "revoked":
        return False, "grant_revoked", latest.id
    if latest.status == "granted" and latest.expires_at <= now:
        return False, "grant_expired", latest.id
    return False, f"grant_{latest.status}", latest.id


def read_offer_with_privacy(
    *,
    offer_id: uuid.UUID,
    accessor: User,
    requested_fields: tuple[str, ...] = PRIVACY_FIELDS,
) -> dict[str, Any]:
    """Return offer fields masked as 'restricted' unless active per-HR consent allows them."""
    offer = db.session.get(Offer, offer_id)
    if offer is None or offer.candidate_user_id is None:
        raise APIError("not_found", "Offer not found.", 404)

    raw_values = {
        "job_role": offer.role_title,
        "joining_date": iso(offer.issued_on),
        "ctc": float(offer.base_amount) if offer.base_amount is not None else None,
        "document": offer.original_filename,
    }

    # A candidate reading their own offer always sees their own fields.
    if accessor.id == offer.candidate_user_id:
        return {"offer_id": str(offer.id), **raw_values}

    response_data: dict[str, Any] = {"offer_id": str(offer.id)}
    for field in requested_fields:
        if field not in PRIVACY_FIELDS:
            continue
        allowed, reason, grant_id = _evaluate_field_access(
            candidate_user_id=offer.candidate_user_id,
            hr_user=accessor,
            offer_id=offer.id,
            field_name=field,
        )
        db.session.add(
            PrivacyAccessLog(
                candidate_user_id=offer.candidate_user_id,
                accessor_user_id=accessor.id,
                offer_id=offer.id,
                field_name=field,
                result="allowed" if allowed else "denied",
                reason=reason,
                grant_id=grant_id,
            )
        )
        response_data[field] = raw_values[field] if allowed else MASKED_VALUE

    db.session.commit()
    return response_data


def list_access_history(candidate: User) -> list[PrivacyAccessLog]:
    """Return the access log of the candidate's protected fields, newest first."""
    return list(
        db.session.execute(
            db.select(PrivacyAccessLog)
            .where(PrivacyAccessLog.candidate_user_id == candidate.id)
            .order_by(PrivacyAccessLog.accessed_at.desc(), PrivacyAccessLog.id.desc())
        )
        .scalars()
        .all()
    )


def serialize_grant(grant: PrivacyGrant) -> dict[str, Any]:
    """Return the JSON-ready representation of a privacy grant."""
    return {
        "id": str(grant.id),
        "candidate_user_id": str(grant.candidate_user_id),
        "hr_user_id": str(grant.hr_user_id),
        "offer_id": str(grant.offer_id) if grant.offer_id else None,
        "allowed_fields": list(grant.allowed_fields or []),
        "status": grant.status,
        "expires_at": iso(grant.expires_at),
        "decided_at": iso(grant.decided_at),
        "revoked_at": iso(grant.revoked_at),
        "note": grant.note,
        "created_at": iso(grant.created_at),
    }


def serialize_access_log(log: PrivacyAccessLog) -> dict[str, Any]:
    """Return the JSON-ready representation of one access-log entry."""
    return {
        "id": str(log.id),
        "accessor_user_id": str(log.accessor_user_id),
        "offer_id": str(log.offer_id) if log.offer_id else None,
        "field": log.field_name,
        "result": log.result,
        "reason": log.reason,
        "grant_id": str(log.grant_id) if log.grant_id else None,
        "accessed_at": iso(log.accessed_at),
    }
