"""Input validation for the consent module.

A consent is an explicit, scoped, time-boxed grant. Every field that reaches the
service is validated here, and unknown fields are rejected so a client cannot
widen a grant by smuggling extra keys into the body.
"""

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from flask import request

from app.errors import APIError
from app.models.consent import CONSENT_FIELDS, CONSENT_PURPOSES
from app.modules._validation import invalid, reject_unknown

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


def optional_json_body() -> dict[str, Any]:
    """Return the JSON object body, or ``{}`` for routes (revoke) whose body may be empty."""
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


def _uuid(value: object, field: str, *, required: bool) -> uuid.UUID | None:
    """Parse a UUID field; a missing optional value yields ``None``."""
    if value is None or value == "":
        if required:
            raise invalid(field, f"{field} is required.")
        return None
    if not isinstance(value, str):
        raise invalid(field, f"{field} must be a UUID string.")
    try:
        return uuid.UUID(value.strip())
    except (ValueError, AttributeError):
        raise invalid(field, f"{field} must be a UUID.") from None


def _purpose(value: object) -> str:
    """Return the consent purpose, requiring one of ``CONSENT_PURPOSES``."""
    if not isinstance(value, str) or value.strip() not in CONSENT_PURPOSES:
        raise invalid(
            "purpose", "purpose must be one of: " + ", ".join(CONSENT_PURPOSES) + "."
        )
    return value.strip()


def _field_scope(value: object) -> list[str]:
    """Return the requested compensation fields, de-duplicated in request order."""
    if not isinstance(value, list) or not value:
        raise invalid("field_scope", "field_scope must be a non-empty array.")
    scope: list[str] = []
    for item in value:
        if not isinstance(item, str) or item not in CONSENT_FIELDS:
            raise invalid("field_scope", f"Unsupported field in field_scope: {item!r}.")
        if item not in scope:
            scope.append(item)
    return scope


def _expiry(value: object) -> datetime:
    """Parse ``expires_at`` (naive values are UTC): future, within ``MAX_CONSENT_DAYS``."""
    if not isinstance(value, str):
        raise invalid("expires_at", "expires_at is required (ISO 8601 timestamp).")
    raw = value.strip().replace("Z", "+00:00")
    try:
        moment = datetime.fromisoformat(raw)
    except ValueError:
        raise invalid("expires_at", "expires_at must be an ISO 8601 timestamp.") from None
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=UTC)
    now = datetime.now(UTC)
    if moment <= now:
        raise invalid("expires_at", "expires_at must be in the future.")
    if moment > now + timedelta(days=MAX_CONSENT_DAYS):
        raise invalid(
            "expires_at", f"expires_at must be within {MAX_CONSENT_DAYS} days."
        )
    return moment


def _note(value: object) -> str | None:
    """Return an optional note stripped, or ``None`` when absent or blank."""
    if value is None:
        return None
    if not isinstance(value, str):
        raise invalid("note", "Note must be a string.")
    cleaned = value.strip()
    if not cleaned:
        return None
    if len(cleaned) > NOTE_MAX_LENGTH:
        raise invalid("note", f"Note must be at most {NOTE_MAX_LENGTH} characters.")
    return cleaned


def validate_grant(payload: dict[str, Any]) -> dict[str, Any]:
    """Validate a candidate's direct grant of access to a company."""
    reject_unknown(payload, GRANT_FIELDS)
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


def validate_request(payload: dict[str, Any]) -> dict[str, Any]:
    """Validate an HR / company admin's request for access on behalf of their company."""
    reject_unknown(payload, REQUEST_FIELDS)
    return {
        "candidate_user_id": _uuid(
            payload.get("candidate_user_id"), "candidate_user_id", required=True
        ),
        "offer_id": _uuid(payload.get("offer_id"), "offer_id", required=False),
        "purpose": _purpose(payload.get("purpose")),
        "field_scope": _field_scope(payload.get("field_scope")),
        "expires_at": _expiry(payload.get("expires_at")),
    }


def validate_decision(payload: dict[str, Any]) -> dict[str, Any]:
    """Validate a candidate's ``grant`` / ``deny`` decision and its optional note."""
    reject_unknown(payload, DECISION_FIELDS)
    decision = payload.get("decision")
    if not isinstance(decision, str) or decision.strip() not in DECISION_VALUES:
        raise invalid("decision", "decision must be one of: grant, deny.")
    return {"decision": decision.strip(), "note": _note(payload.get("note"))}


def validate_revocation(payload: dict[str, Any]) -> dict[str, Any]:
    """Validate the optional note sent with a revocation."""
    reject_unknown(payload, REVOKE_FIELDS)
    return {"note": _note(payload.get("note"))}
