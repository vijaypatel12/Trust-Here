"""Input validation for OCR document extraction and verification submission routes."""

from __future__ import annotations

import uuid

from flask import request

from app.errors import APIError
from app.models.extraction import SUBMISSION_CHANNELS, SUBMISSION_DECISIONS

_EXTRACT_FIELDS = frozenset({"submit_for_verification", "target_channel"})
_SUBMIT_FIELDS = frozenset(
    {"extraction_id", "target_channel", "include_consented_compensation"}
)
_DECISION_FIELDS = frozenset({"decision", "note"})


def optional_json_body() -> dict:
    """Parse an optional JSON object body; reject non-object payloads."""
    raw = request.get_data(as_text=True) or ""
    if not raw.strip():
        return {}
    if not request.is_json:
        raise APIError("bad_request", "Request body must be JSON.", 400)
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise APIError("bad_request", "Request body must be a JSON object.", 400)
    return data


def required_json_body() -> dict:
    if not request.is_json:
        raise APIError("bad_request", "Request body must be JSON.", 400)
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise APIError("bad_request", "Request body must be a JSON object.", 400)
    return data


def _reject_unknown_fields(payload: dict, allowed: frozenset[str]) -> None:
    unknown = set(payload) - allowed
    if unknown:
        raise APIError(
            "validation_error",
            "Unsupported fields in request.",
            422,
            {field: "not accepted" for field in sorted(unknown)},
        )


def _validate_bool(value, field: str, default: bool) -> bool:
    if value is None:
        return default
    if not isinstance(value, bool):
        raise APIError(
            "validation_error",
            f"{field} must be a boolean.",
            422,
            {field: "must be a boolean"},
        )
    return value


def _validate_channel(value, default: str = "dual_review") -> str:
    if value is None:
        return default
    if not isinstance(value, str) or value.strip() not in SUBMISSION_CHANNELS:
        raise APIError(
            "validation_error",
            f"target_channel must be one of: {', '.join(SUBMISSION_CHANNELS)}.",
            422,
            {"target_channel": "unsupported value"},
        )
    return value.strip()


def validate_extract_request(payload: dict) -> dict:
    _reject_unknown_fields(payload, _EXTRACT_FIELDS)
    return {
        "submit_for_verification": _validate_bool(
            payload.get("submit_for_verification"), "submit_for_verification", True
        ),
        "target_channel": _validate_channel(
            payload.get("target_channel"), default="dual_review"
        ),
    }


def validate_submit_request(payload: dict) -> dict:
    _reject_unknown_fields(payload, _SUBMIT_FIELDS)
    raw_id = payload.get("extraction_id")
    extraction_id: uuid.UUID | None = None
    if raw_id is not None:
        if not isinstance(raw_id, str):
            raise APIError(
                "validation_error",
                "extraction_id must be a valid UUID.",
                422,
                {"extraction_id": "invalid UUID"},
            )
        try:
            extraction_id = uuid.UUID(raw_id.strip())
        except ValueError:
            raise APIError(
                "validation_error",
                "extraction_id must be a valid UUID.",
                422,
                {"extraction_id": "invalid UUID"},
            ) from None

    return {
        "extraction_id": extraction_id,
        "target_channel": _validate_channel(
            payload.get("target_channel"), default="dual_review"
        ),
        "include_consented_compensation": _validate_bool(
            payload.get("include_consented_compensation"),
            "include_consented_compensation",
            False,
        ),
    }


def validate_submission_decision_request(payload: dict) -> dict:
    _reject_unknown_fields(payload, _DECISION_FIELDS)
    decision = payload.get("decision")
    if not isinstance(decision, str) or decision.strip() not in SUBMISSION_DECISIONS:
        raise APIError(
            "validation_error",
            f"decision must be one of: {', '.join(SUBMISSION_DECISIONS)}.",
            422,
            {"decision": "unsupported decision"},
        )

    note = payload.get("note")
    if not isinstance(note, str) or not (3 <= len(note.strip()) <= 1000):
        raise APIError(
            "validation_error",
            "A review note between 3 and 1000 characters is required.",
            422,
            {"note": "review note must be between 3 and 1000 characters"},
        )

    return {
        "decision": decision.strip(),
        "note": note.strip(),
    }
