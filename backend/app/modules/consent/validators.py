"""Input validation for the consent module.

A consent is an explicit, scoped, time-boxed grant. Every field that reaches the
service is validated here, and unknown fields are rejected so a client cannot
widen a grant by smuggling extra keys into the body.
"""

import uuid
from datetime import datetime, timedelta, timezone

from flask import request

from app.errors import APIError
from app.models.consent import CONSENT_FIELDS, CONSENT_PURPOSES

GRANT_FIELDS = frozenset(
    {
        "grantee_company_id",
        "grantee_user_id",
        "offer_id",
        "purpose",
        "field_scope",
        "expires_at",
    }
)
REQUEST_FIELDS = frozenset(
    {"candidate_user_id", "offer_id", "purpose", "field_scope", "expires_at"}
)
DECISION_FIELDS = frozenset({"decision", "note"})
REVOKE_FIELDS = frozenset({"note"})

DECISION_VALUES = ("grant", "deny")
MAX_CONSENT_DAYS = 365
NOTE_MAX_LENGTH = 1000


def json_body() -> dict:
    if not request.is_json:
        raise APIError("bad_request", "Request body must be JSON.", 400)
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise APIError("bad_request", "Request body must be a JSON object.", 400)
    return data


def optional_json_body() -> dict:
    """For routes (revoke) whose body may be empty."""
    if not request.data:
        return {}
    if not request.is_json:
        raise APIError("bad_request", "Request body must be JSON.", 400)
    data = request.get_json(silent=True)
    if data is None:
        return {}
    if not isinstance(data, dict):
        raise APIError("bad_request", "Request body must be a JSON object.", 400)
    return data


def _invalid(field: str, message: str) -> APIError:
    return APIError("validation_error", message, 422, {field: message})


def _reject_unknown(payload: dict, allowed: frozenset[str]) -> None:
    unknown = set(payload) - allowed
    if unknown:
        raise APIError(
            "validation_error",
            "Unsupported fields in request.",
            422,
            {field: "not accepted" for field in sorted(unknown)},
        )


def _uuid(value, field: str, *, required: bool) -> uuid.UUID | None:
    if value is None or value == "":
        if required:
            raise _invalid(field, f"{field} is required.")
        return None
    if not isinstance(value, str):
        raise _invalid(field, f"{field} must be a UUID string.")
    try:
        return uuid.UUID(value.strip())
    except (ValueError, AttributeError):
        raise _invalid(field, f"{field} must be a UUID.") from None


def _purpose(value) -> str:
    if not isinstance(value, str) or value.strip() not in CONSENT_PURPOSES:
        raise _invalid(
            "purpose", "purpose must be one of: " + ", ".join(CONSENT_PURPOSES) + "."
        )
    return value.strip()


def _field_scope(value) -> list[str]:
    if not isinstance(value, list) or not value:
        raise _invalid("field_scope", "field_scope must be a non-empty array.")
    scope: list[str] = []
    for item in value:
        if not isinstance(item, str) or item not in CONSENT_FIELDS:
            raise _invalid("field_scope", f"Unsupported field in field_scope: {item!r}.")
        if item not in scope:
            scope.append(item)
    return scope


def _expiry(value) -> datetime:
    if not isinstance(value, str):
        raise _invalid("expires_at", "expires_at is required (ISO 8601 timestamp).")
    raw = value.strip().replace("Z", "+00:00")
    try:
        moment = datetime.fromisoformat(raw)
    except ValueError:
        raise _invalid("expires_at", "expires_at must be an ISO 8601 timestamp.") from None
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    now = datetime.now(timezone.utc)
    if moment <= now:
        raise _invalid("expires_at", "expires_at must be in the future.")
    if moment > now + timedelta(days=MAX_CONSENT_DAYS):
        raise _invalid(
            "expires_at", f"expires_at must be within {MAX_CONSENT_DAYS} days."
        )
    return moment


def _note(value) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise _invalid("note", "Note must be a string.")
    cleaned = value.strip()
    if not cleaned:
        return None
    if len(cleaned) > NOTE_MAX_LENGTH:
        raise _invalid("note", f"Note must be at most {NOTE_MAX_LENGTH} characters.")
    return cleaned


def validate_grant(payload: dict) -> dict:
    """A candidate granting access directly."""
    _reject_unknown(payload, GRANT_FIELDS)
    return {
        "grantee_company_id": _uuid(
            payload.get("grantee_company_id"), "grantee_company_id", required=True
        ),
        "grantee_user_id": _uuid(
            payload.get("grantee_user_id"), "grantee_user_id", required=False
        ),
        "offer_id": _uuid(payload.get("offer_id"), "offer_id", required=False),
        "purpose": _purpose(payload.get("purpose")),
        "field_scope": _field_scope(payload.get("field_scope")),
        "expires_at": _expiry(payload.get("expires_at")),
    }


def validate_request(payload: dict) -> dict:
    """An HR / company admin requesting access for their organisation."""
    _reject_unknown(payload, REQUEST_FIELDS)
    return {
        "candidate_user_id": _uuid(
            payload.get("candidate_user_id"), "candidate_user_id", required=True
        ),
        "offer_id": _uuid(payload.get("offer_id"), "offer_id", required=False),
        "purpose": _purpose(payload.get("purpose")),
        "field_scope": _field_scope(payload.get("field_scope")),
        "expires_at": _expiry(payload.get("expires_at")),
    }


def validate_decision(payload: dict) -> dict:
    _reject_unknown(payload, DECISION_FIELDS)
    decision = payload.get("decision")
    if not isinstance(decision, str) or decision.strip() not in DECISION_VALUES:
        raise _invalid("decision", "decision must be one of: grant, deny.")
    return {"decision": decision.strip(), "note": _note(payload.get("note"))}


def validate_revocation(payload: dict) -> dict:
    _reject_unknown(payload, REVOKE_FIELDS)
    return {"note": _note(payload.get("note"))}
