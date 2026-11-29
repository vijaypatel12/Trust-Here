"""Input validation for Candidate Privacy Control endpoints."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from flask import request

from app.errors import APIError
from app.models.privacy import PRIVACY_FIELDS, PRIVACY_SETTING_VALUES


def json_body() -> dict:
    if not request.is_json:
        raise APIError("bad_request", "Request body must be JSON.", 400)
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise APIError("bad_request", "Request body must be a JSON object.", 400)
    return data


def _invalid(field: str, message: str) -> APIError:
    return APIError("validation_error", message, 422, {field: message})


def validate_privacy_settings(payload: dict) -> dict[str, str]:
    unknown = set(payload) - set(PRIVACY_FIELDS)
    if unknown:
        raise APIError(
            "validation_error",
            "Unsupported privacy fields in request.",
            422,
            {field: "not accepted" for field in sorted(unknown)},
        )
    if not payload:
        raise _invalid("settings", "At least one field setting must be provided.")

    cleaned: dict[str, str] = {}
    for field, val in payload.items():
        if not isinstance(val, str) or val.strip() not in PRIVACY_SETTING_VALUES:
            raise _invalid(
                field,
                f"{field} must be one of: {', '.join(PRIVACY_SETTING_VALUES)}.",
            )
        cleaned[field] = val.strip()
    return cleaned


def validate_grant_request(payload: dict) -> dict:
    raw_cand = payload.get("candidate_user_id")
    if not isinstance(raw_cand, str):
        raise _invalid("candidate_user_id", "candidate_user_id must be a UUID.")
    try:
        candidate_user_id = uuid.UUID(raw_cand.strip())
    except ValueError:
        raise _invalid("candidate_user_id", "candidate_user_id must be a UUID.") from None

    offer_id = None
    if payload.get("offer_id") is not None:
        if not isinstance(payload["offer_id"], str):
            raise _invalid("offer_id", "offer_id must be a UUID.")
        try:
            offer_id = uuid.UUID(payload["offer_id"].strip())
        except ValueError:
            raise _invalid("offer_id", "offer_id must be a UUID.") from None

    fields = payload.get("allowed_fields")
    if not isinstance(fields, list) or not fields:
        raise _invalid("allowed_fields", "allowed_fields must be a non-empty list.")
    cleaned_fields: list[str] = []
    for item in fields:
        if not isinstance(item, str) or item.strip() not in PRIVACY_FIELDS:
            raise _invalid(
                "allowed_fields",
                f"Each field must be one of: {', '.join(PRIVACY_FIELDS)}.",
            )
        val = item.strip()
        if val not in cleaned_fields:
            cleaned_fields.append(val)

    raw_exp = payload.get("expires_at")
    if not isinstance(raw_exp, str):
        raise _invalid("expires_at", "expires_at must be an ISO-8601 timestamp.")
    try:
        expires_at = datetime.fromisoformat(raw_exp.strip().replace("Z", "+00:00"))
    except ValueError:
        raise _invalid("expires_at", "expires_at must be a valid ISO-8601 timestamp.") from None
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at <= datetime.now(timezone.utc):
        raise _invalid("expires_at", "expires_at must be in the future.")

    note = payload.get("note")
    if note is not None and not isinstance(note, str):
        raise _invalid("note", "note must be a string.")

    return {
        "candidate_user_id": candidate_user_id,
        "offer_id": offer_id,
        "allowed_fields": cleaned_fields,
        "expires_at": expires_at,
        "note": note.strip() if isinstance(note, str) and note.strip() else None,
    }
