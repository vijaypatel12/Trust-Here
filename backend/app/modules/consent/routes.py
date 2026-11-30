"""Consent routes.

Prefix ``/api/v1/consents``.

* Candidate: grant directly, list own consents, approve/reject a request, revoke.
* HR / company admin: request access, list active grants for their company, and
  read the authorised compensation fields for one offer.

Every compensation read is audited (allow and deny) by the service. Cross-tenant
consent and offer ids return ``404`` so neither cannot be discovered by guessing.
"""

import uuid
from datetime import UTC, datetime
from typing import Any

from flask import Blueprint, Response, jsonify, request

from app.errors import APIError
from app.extensions import db
from app.models.consent import CONSENT_PURPOSES, ConsentRequest
from app.models.identity import Company, User
from app.modules._time import iso
from app.modules._validation import json_body
from app.modules.consent import service
from app.modules.consent.validators import (
    optional_json_body,
    validate_decision,
    validate_grant,
    validate_request,
    validate_revocation,
)
from app.security.rbac import current_user, require_roles

bp = Blueprint("consent", __name__)

MEMBER_ROLES = ("hr", "company_admin")


# --------------------------------------------------------------------------- #
# Serialization
# --------------------------------------------------------------------------- #
def _member_display_name(user: User | None) -> str | None:
    """Return the name to show for a user: profile name, falling back to the email."""
    if user is None:
        return None
    profile = getattr(user, "hr_profile", None)
    if profile is not None:
        return profile.full_name
    if user.candidate_profile is not None:
        return user.candidate_profile.full_name
    return user.email


def _serialize(consent: ConsentRequest) -> dict[str, Any]:
    """Return the JSON-ready representation of a consent, never including compensation."""
    company = consent.grantee_company
    grantee = consent.grantee_user
    offer = consent.offer
    return {
        "id": str(consent.id),
        "candidate_user_id": str(consent.candidate_user_id),
        "grantee_company_id": (
            str(consent.grantee_company_id) if consent.grantee_company_id else None
        ),
        "grantee_user_id": (
            str(consent.grantee_user_id) if consent.grantee_user_id else None
        ),
        # Display fields for the candidate consent screen. These describe the
        # requesting organisation and person; they never include compensation.
        "grantee_company_name": company.display_name if company else None,
        "grantee_user_name": _member_display_name(grantee),
        "grantee_user_email": grantee.email if grantee else None,
        "offer_id": str(consent.offer_id) if consent.offer_id else None,
        "offer_role_title": offer.role_title if offer else None,
        "purpose": consent.purpose,
        "field_scope": list(consent.field_scope or []),
        "status": consent.status,
        "expires_at": iso(consent.expires_at),
        "decided_at": iso(consent.decided_at),
        "created_at": iso(consent.created_at),
    }


def _member_company_or_403(user: User) -> Company:
    """Return the company the caller actively represents, or raise a 403."""
    company = service.member_company(user)
    if company is None:
        raise APIError(
            "membership_pending",
            "Your membership is not active yet.",
            403,
        )
    return company


def _purpose_query() -> str:
    """Return the mandatory ``purpose`` query parameter, validated against the known set."""
    purpose = request.args.get("purpose")
    if purpose not in CONSENT_PURPOSES:
        raise APIError(
            "validation_error",
            "purpose must be one of: " + ", ".join(CONSENT_PURPOSES) + ".",
            422,
            {"purpose": "invalid"},
        )
    return purpose


# --------------------------------------------------------------------------- #
# Candidate
# --------------------------------------------------------------------------- #
@bp.post("")
@require_roles("candidate")
def grant_consent() -> tuple[Response, int]:
    """Let a candidate grant a company (optionally one member) scoped access directly."""
    user = current_user()
    payload = validate_grant(json_body())

    company = db.session.get(Company, payload["grantee_company_id"])
    if company is None:
        raise APIError("not_found", "Company not found.", 404)

    grantee_user = None
    if payload["grantee_user_id"] is not None:
        grantee_user = db.session.get(User, payload["grantee_user_id"])
        profile = getattr(grantee_user, "hr_profile", None) if grantee_user else None
        if (
            grantee_user is None
            or profile is None
            or profile.company_id != company.id
            or profile.status != "active"
        ):
            raise APIError(
                "validation_error",
                "grantee_user_id must be an active member of the grantee company.",
                422,
                {"grantee_user_id": "not a member of the company"},
            )

    consent = service.create_grant(
        candidate=user,
        grantee_company=company,
        grantee_user=grantee_user,
        offer_id=payload["offer_id"],
        purpose=payload["purpose"],
        field_scope=payload["field_scope"],
        expires_at=payload["expires_at"],
    )
    return jsonify({"data": _serialize(consent)}), 201


@bp.get("")
@require_roles("candidate")
def list_own_consents() -> Response:
    """List every consent that concerns the candidate, newest first."""
    user = current_user()
    rows = db.session.execute(
        db.select(ConsentRequest)
        .where(ConsentRequest.candidate_user_id == user.id)
        .order_by(ConsentRequest.created_at.desc(), ConsentRequest.id.desc())
    ).scalars().all()
    return jsonify({"data": [_serialize(row) for row in rows]})


@bp.post("/<uuid:consent_id>/decision")
@require_roles("candidate")
def decide_consent(consent_id: uuid.UUID) -> Response:
    """Let the candidate approve or reject a pending consent request."""
    user = current_user()
    payload = validate_decision(json_body())

    consent = db.session.get(ConsentRequest, consent_id)
    if consent is None or consent.candidate_user_id != user.id:
        raise APIError("not_found", "Consent request not found.", 404)

    consent = service.decide_request(
        consent,
        actor=user,
        decision=payload["decision"],
        note=payload["note"],
    )
    return jsonify({"data": _serialize(consent)})


@bp.post("/<uuid:consent_id>/revoke")
@require_roles("candidate")
def revoke_consent(consent_id: uuid.UUID) -> tuple[str, int]:
    """Let the candidate revoke a granted or pending consent; responds ``204``."""
    user = current_user()
    payload = validate_revocation(optional_json_body())

    consent = db.session.get(ConsentRequest, consent_id)
    if consent is None or consent.candidate_user_id != user.id:
        raise APIError("not_found", "Consent not found.", 404)

    service.revoke(consent, actor=user, note=payload["note"])
    return "", 204


# --------------------------------------------------------------------------- #
# HR / company admin
# --------------------------------------------------------------------------- #
@bp.post("/requests")
@require_roles(*MEMBER_ROLES)
def request_consent() -> tuple[Response, int]:
    """Let an active company member request scoped access from a candidate."""
    user = current_user()
    payload = validate_request(json_body())
    company = _member_company_or_403(user)

    consent = service.create_request(
        requester=user,
        company=company,
        candidate_user_id=payload["candidate_user_id"],
        offer_id=payload["offer_id"],
        purpose=payload["purpose"],
        field_scope=payload["field_scope"],
        expires_at=payload["expires_at"],
    )
    return jsonify({"data": _serialize(consent)}), 201


@bp.get("/received")
@require_roles(*MEMBER_ROLES)
def list_received_consents() -> Response:
    """List the caller's company's granted, unexpired consents, soonest expiry first."""
    user = current_user()
    company = _member_company_or_403(user)

    now = datetime.now(UTC)
    rows = db.session.execute(
        db.select(ConsentRequest)
        .where(
            ConsentRequest.grantee_company_id == company.id,
            ConsentRequest.status == "granted",
            ConsentRequest.expires_at > now,
        )
        .order_by(ConsentRequest.expires_at.asc())
    ).scalars().all()
    return jsonify({"data": [_serialize(row) for row in rows]})


@bp.get("/compensation/<uuid:offer_id>")
@require_roles(*MEMBER_ROLES)
def read_compensation(offer_id: uuid.UUID) -> Response:
    """Return the compensation fields an active consent authorises for one offer."""
    user = current_user()
    company = _member_company_or_403(user)
    purpose = _purpose_query()

    data = service.read_compensation(
        company=company,
        offer_id=offer_id,
        purpose=purpose,
        actor=user,
    )
    return jsonify({"data": data})
