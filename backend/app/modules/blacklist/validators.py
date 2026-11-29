"""Input validation for blacklist records and appeals."""

from __future__ import annotations

import re
import uuid

from flask import request

from app.errors import APIError
from app.models.fraud import BLACKLIST_SUBJECT_TYPES

_SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
_DOMAIN_RE = re.compile(
    r"^(?!-)[A-Za-z0-9-]{1,63}(?<!-)(?:\.(?!-)[A-Za-z0-9-]{1,63}(?<!-))+$"
)
_EMAIL_RE = re.compile(
    r"^[^@\s]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9.-]{0,253})\.[A-Za-z]{2,63}$"
)

CREATE_BLACKLIST_FIELDS = frozenset(
    {
        "fraud_report_id",
        "subject_type",
        "subject_ref",
        "reason_code",
        "finding",
        "domain_scope_ack",
    }
)
LIFT_BLACKLIST_FIELDS = frozenset({"lift_reason"})
APPEAL_CREATE_FIELDS = frozenset({"statement"})
SUSPENDED_APPEAL_FIELDS = frozenset({"email", "password", "statement"})
APPEAL_DECISION_FIELDS = frozenset({"decision", "decision_note"})

APPEAL_DECISIONS = ("accepted", "denied")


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


def _required_str(payload: dict, field: str, *, min_len: int, max_len: int) -> str:
    val = payload.get(field)
    if not isinstance(val, str):
        raise _invalid(field, f"{field} is required.")
    cleaned = val.strip()
    if not min_len <= len(cleaned) <= max_len:
        raise _invalid(
            field,
            f"{field} must be between {min_len} and {max_len} characters.",
        )
    return cleaned


def validate_create_blacklist(payload: dict) -> dict:
    _reject_unknown(payload, CREATE_BLACKLIST_FIELDS)

    raw_report_id = payload.get("fraud_report_id")
    if not isinstance(raw_report_id, str):
        raise _invalid("fraud_report_id", "fraud_report_id must be a valid UUID.")
    try:
        fraud_report_id = uuid.UUID(raw_report_id.strip())
    except ValueError:
        raise _invalid("fraud_report_id", "fraud_report_id must be a valid UUID.") from None

    subject_type = payload.get("subject_type")
    if (
        not isinstance(subject_type, str)
        or subject_type.strip() not in BLACKLIST_SUBJECT_TYPES
    ):
        raise _invalid(
            "subject_type",
            f"subject_type must be one of: {', '.join(BLACKLIST_SUBJECT_TYPES)}.",
        )
    subject_type = subject_type.strip()

    raw_ref = _required_str(payload, "subject_ref", min_len=3, max_len=255)
    if subject_type == "document_hash":
        subject_ref = raw_ref.lower()
        if not _SHA256_RE.match(subject_ref):
            raise _invalid("subject_ref", "document_hash subject_ref must be a 64-char SHA-256.")
    elif subject_type in {"company", "user_account"}:
        try:
            subject_ref = str(uuid.UUID(raw_ref))
        except ValueError:
            raise _invalid("subject_ref", f"{subject_type} subject_ref must be a UUID.") from None
    else:
        subject_ref = raw_ref.lower().lstrip("@")
        if not _DOMAIN_RE.match(subject_ref):
            raise _invalid("subject_ref", "email_domain subject_ref must be a valid domain.")

    reason_code = _required_str(payload, "reason_code", min_len=2, max_len=64)
    finding = _required_str(payload, "finding", min_len=10, max_len=3000)

    ack = payload.get("domain_scope_ack", False)
    if not isinstance(ack, bool):
        raise _invalid("domain_scope_ack", "domain_scope_ack must be a boolean.")

    return {
        "fraud_report_id": fraud_report_id,
        "subject_type": subject_type,
        "subject_ref": subject_ref,
        "reason_code": reason_code,
        "finding": finding,
        "domain_scope_ack": ack,
    }


def validate_lift_blacklist(payload: dict) -> dict:
    _reject_unknown(payload, LIFT_BLACKLIST_FIELDS)
    lift_reason = _required_str(payload, "lift_reason", min_len=5, max_len=1000)
    return {"lift_reason": lift_reason}


def validate_create_appeal(payload: dict) -> dict:
    _reject_unknown(payload, APPEAL_CREATE_FIELDS)
    statement = _required_str(payload, "statement", min_len=10, max_len=3000)
    return {"statement": statement}


def validate_suspended_appeal(payload: dict) -> dict:
    _reject_unknown(payload, SUSPENDED_APPEAL_FIELDS)
    email = payload.get("email")
    if not isinstance(email, str) or not _EMAIL_RE.match(email.strip().lower()):
        raise _invalid("email", "A valid email address is required.")
    password = payload.get("password")
    if not isinstance(password, str) or not password:
        raise _invalid("password", "Password is required.")
    statement = _required_str(payload, "statement", min_len=10, max_len=3000)
    return {
        "email": email.strip().lower(),
        "password": password,
        "statement": statement,
    }


def validate_appeal_decision(payload: dict) -> dict:
    _reject_unknown(payload, APPEAL_DECISION_FIELDS)
    decision = payload.get("decision")
    if not isinstance(decision, str) or decision.strip() not in APPEAL_DECISIONS:
        raise _invalid("decision", "decision must be 'accepted' or 'denied'.")
    decision_note = _required_str(payload, "decision_note", min_len=5, max_len=1000)
    return {
        "decision": decision.strip(),
        "decision_note": decision_note,
    }
