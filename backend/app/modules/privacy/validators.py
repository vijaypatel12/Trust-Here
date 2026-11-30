"""Input validation for Candidate Privacy Control endpoints."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from app.errors import APIError
from app.models.privacy import PRIVACY_FIELDS, PRIVACY_SETTING_VALUES
from app.modules._validation import invalid


def validate_privacy_settings(payload: dict) -> dict[str, str]:
    """Validate a partial ``{field: visibility}`` update of the privacy defaults."""
    unknown = set(payload) - set(PRIVACY_FIELDS)
    if unknown:
        raise APIError(
            "validation_error",
            "Unsupported privacy fields in request.",
            422,
            {field: "not accepted" for field in sorted(unknown)},
        )
    if not payload:
        raise invalid("settings", "At least one field setting must be provided.")

    cleaned: dict[str, str] = {}
    for field, val in payload.items():
        if not isinstance(val, str) or val.strip() not in PRIVACY_SETTING_VALUES:
            raise invalid(
                field,
                f"{field} must be one of: {', '.join(PRIVACY_SETTING_VALUES)}.",
            )
        cleaned[field] = val.strip()
    return cleaned


def _parse_uuid(payload: dict, field: str) -> uuid.UUID:
    """Return ``payload[field]`` as a UUID or raise a 422 naming the field."""
    raw = payload.get(field)
    if not isinstance(raw, str):
        raise invalid(field, f"{field} must be a UUID.")
    try:
        return uuid.UUID(raw.strip())
    except ValueError:
        raise invalid(field, f"{field} must be a UUID.") from None


def _parse_allowed_fields(raw: object) -> list[str]:
    """Return the requested privacy fields, de-duplicated in request order."""
    if not isinstance(raw, list) or not raw:
        raise invalid("allowed_fields", "allowed_fields must be a non-empty list.")
    cleaned: list[str] = []
    for item in raw:
        if not isinstance(item, str) or item.strip() not in PRIVACY_FIELDS:
            raise invalid(
                "allowed_fields",
                f"Each field must be one of: {', '.join(PRIVACY_FIELDS)}.",
            )
        val = item.strip()
        if val not in cleaned:
            cleaned.append(val)
    return cleaned


def _parse_future_timestamp(raw: object) -> datetime:
    """Parse an ISO-8601 ``expires_at`` (naive values are UTC) that is still ahead."""
    if not isinstance(raw, str):
        raise invalid("expires_at", "expires_at must be an ISO-8601 timestamp.")
    try:
        expires_at = datetime.fromisoformat(raw.strip().replace("Z", "+00:00"))
    except ValueError:
        raise invalid("expires_at", "expires_at must be a valid ISO-8601 timestamp.") from None
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=UTC)
    if expires_at <= datetime.now(UTC):
        raise invalid("expires_at", "expires_at must be in the future.")
    return expires_at


def validate_grant_request(payload: dict) -> dict:
    """Validate an HR request for field-level access to a candidate's data.

    ``offer_id`` is optional (``None`` scopes the grant to every offer of the
    candidate); a blank ``note`` is normalised to ``None``.
    """
    candidate_user_id = _parse_uuid(payload, "candidate_user_id")
    offer_id = _parse_uuid(payload, "offer_id") if payload.get("offer_id") is not None else None
    allowed_fields = _parse_allowed_fields(payload.get("allowed_fields"))
    expires_at = _parse_future_timestamp(payload.get("expires_at"))

    note = payload.get("note")
    if note is not None and not isinstance(note, str):
        raise invalid("note", "note must be a string.")

    return {
        "candidate_user_id": candidate_user_id,
        "offer_id": offer_id,
        "allowed_fields": allowed_fields,
        "expires_at": expires_at,
        "note": note.strip() if isinstance(note, str) and note.strip() else None,
    }
