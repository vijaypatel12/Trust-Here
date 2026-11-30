"""Input validation for OCR document extraction and verification submission routes."""

from __future__ import annotations

import uuid
from typing import Any

from flask import request

from app.errors import APIError
from app.models.extraction import SUBMISSION_CHANNELS, SUBMISSION_DECISIONS
from app.modules._validation import reject_unknown

_EXTRACT_FIELDS = frozenset({"submit_for_verification", "target_channel"})
_SUBMIT_FIELDS = frozenset(
    {"extraction_id", "target_channel", "include_consented_compensation"}
)
_DECISION_FIELDS = frozenset({"decision", "note"})

DEFAULT_CHANNEL = "dual_review"
REVIEW_NOTE_MIN_LENGTH = 3
REVIEW_NOTE_MAX_LENGTH = 1000


def optional_json_body() -> dict[str, Any]:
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


def _validate_bool(value: object, field: str, default: bool) -> bool:
    """Return an optional boolean flag, falling back to ``default`` when absent."""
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


def _validate_channel(value: object, default: str = DEFAULT_CHANNEL) -> str:
    """Return the requested review channel, falling back to ``default`` when absent."""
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


def _validate_extraction_id(value: object) -> uuid.UUID | None:
    """Return the optional ``extraction_id`` as a UUID."""
    if value is None:
        return None
    error = APIError(
        "validation_error",
        "extraction_id must be a valid UUID.",
        422,
        {"extraction_id": "invalid UUID"},
    )
    if not isinstance(value, str):
        raise error
    try:
        return uuid.UUID(value.strip())
    except ValueError:
        raise error from None


def validate_extract_request(payload: dict[str, Any]) -> dict[str, Any]:
    """Validate the options of an extraction run (auto-submit flag and channel)."""
    reject_unknown(payload, _EXTRACT_FIELDS)
    return {
        "submit_for_verification": _validate_bool(
            payload.get("submit_for_verification"), "submit_for_verification", True
        ),
        "target_channel": _validate_channel(payload.get("target_channel")),
    }


def validate_submit_request(payload: dict[str, Any]) -> dict[str, Any]:
    """Validate a request to submit an extraction for authorised verification."""
    reject_unknown(payload, _SUBMIT_FIELDS)
    return {
        "extraction_id": _validate_extraction_id(payload.get("extraction_id")),
        "target_channel": _validate_channel(payload.get("target_channel")),
        "include_consented_compensation": _validate_bool(
            payload.get("include_consented_compensation"),
            "include_consented_compensation",
            False,
        ),
    }


def validate_submission_decision_request(payload: dict[str, Any]) -> dict[str, str]:
    """Validate a reviewer's decision on a submission and its mandatory note."""
    reject_unknown(payload, _DECISION_FIELDS)
    decision = payload.get("decision")
    if not isinstance(decision, str) or decision.strip() not in SUBMISSION_DECISIONS:
        raise APIError(
            "validation_error",
            f"decision must be one of: {', '.join(SUBMISSION_DECISIONS)}.",
            422,
            {"decision": "unsupported decision"},
        )

    note = payload.get("note")
    if not isinstance(note, str) or not (
        REVIEW_NOTE_MIN_LENGTH <= len(note.strip()) <= REVIEW_NOTE_MAX_LENGTH
    ):
        bounds = f"between {REVIEW_NOTE_MIN_LENGTH} and {REVIEW_NOTE_MAX_LENGTH} characters"
        raise APIError(
            "validation_error",
            f"A review note {bounds} is required.",
            422,
            {"note": f"review note must be {bounds}"},
        )

    return {
        "decision": decision.strip(),
        "note": note.strip(),
    }
