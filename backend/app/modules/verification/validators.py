"""Input validation for the verification module.

Two request bodies reach this module: an administrator decision and an issuer
confirmation. Both are validated strictly, and any field the contract does not
name is rejected so a client cannot smuggle extra state into a decision.
"""

import uuid
from typing import Any

from app.models.verification import CONFIRMATION_RESULTS, DECISION_VALUES
from app.modules._validation import invalid, reject_unknown

DECISION_FIELDS = frozenset({"decision", "note", "canonical_offer_id"})
CONFIRMATION_FIELDS = frozenset({"result", "note"})

NOTE_MAX_LENGTH = 2000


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


def _canonical_offer_id(value: object) -> uuid.UUID | None:
    """Parse the optional id of the offer a duplicate should be folded into."""
    if value is None:
        return None
    if not isinstance(value, str):
        raise invalid("canonical_offer_id", "canonical_offer_id must be a UUID string.")
    try:
        return uuid.UUID(value.strip())
    except (ValueError, AttributeError):
        raise invalid("canonical_offer_id", "canonical_offer_id must be a UUID.") from None


def validate_decision(payload: dict[str, Any]) -> dict[str, Any]:
    """Validate an administrator decision body."""
    reject_unknown(payload, DECISION_FIELDS)

    decision = payload.get("decision")
    if not isinstance(decision, str) or decision.strip() not in DECISION_VALUES:
        raise invalid(
            "decision",
            "Decision must be one of: verify, reject, mark_duplicate, await_issuer.",
        )

    return {
        "decision": decision.strip(),
        "note": _note(payload.get("note")),
        "canonical_offer_id": _canonical_offer_id(payload.get("canonical_offer_id")),
    }


def validate_issuer_confirmation(payload: dict[str, Any]) -> dict[str, Any]:
    """Validate a company representative's confirmation body."""
    reject_unknown(payload, CONFIRMATION_FIELDS)

    result = payload.get("result")
    if not isinstance(result, str) or result.strip() not in CONFIRMATION_RESULTS:
        raise invalid("result", "Result must be one of: confirmed, denied.")

    return {"result": result.strip(), "note": _note(payload.get("note"))}
