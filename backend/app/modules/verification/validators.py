"""Input validation for the verification module.

Two request bodies reach this module: an administrator decision and an issuer
confirmation. Both are validated strictly, and any field the contract does not
name is rejected so a client cannot smuggle extra state into a decision.
"""

import uuid

from flask import request

from app.errors import APIError
from app.models.verification import CONFIRMATION_RESULTS, DECISION_VALUES

DECISION_FIELDS = frozenset({"decision", "note", "canonical_offer_id"})
CONFIRMATION_FIELDS = frozenset({"result", "note"})

NOTE_MAX_LENGTH = 2000


def json_body() -> dict:
    if not request.is_json:
        raise APIError("bad_request", "Request body must be JSON.", 400)
    data = request.get_json(silent=True)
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


def _canonical_offer_id(value) -> uuid.UUID | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise _invalid("canonical_offer_id", "canonical_offer_id must be a UUID string.")
    try:
        return uuid.UUID(value.strip())
    except (ValueError, AttributeError):
        raise _invalid("canonical_offer_id", "canonical_offer_id must be a UUID.") from None


def validate_decision(payload: dict) -> dict:
    """Validate an administrator decision body."""
    _reject_unknown(payload, DECISION_FIELDS)

    decision = payload.get("decision")
    if not isinstance(decision, str) or decision.strip() not in DECISION_VALUES:
        raise _invalid(
            "decision",
            "Decision must be one of: verify, reject, mark_duplicate, await_issuer.",
        )

    return {
        "decision": decision.strip(),
        "note": _note(payload.get("note")),
        "canonical_offer_id": _canonical_offer_id(payload.get("canonical_offer_id")),
    }


def validate_issuer_confirmation(payload: dict) -> dict:
    """Validate a company representative's confirmation body."""
    _reject_unknown(payload, CONFIRMATION_FIELDS)

    result = payload.get("result")
    if not isinstance(result, str) or result.strip() not in CONFIRMATION_RESULTS:
        raise _invalid("result", "Result must be one of: confirmed, denied.")

    return {"result": result.strip(), "note": _note(payload.get("note"))}
