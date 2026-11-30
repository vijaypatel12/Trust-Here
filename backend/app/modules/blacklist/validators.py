"""Input validation for blacklist records and appeals."""

from __future__ import annotations

import uuid
from typing import Any

from app.models.fraud import BLACKLIST_SUBJECT_TYPES
from app.modules._validation import (
    DOMAIN_RE,
    EMAIL_RE,
    SHA256_HEX_RE,
    invalid,
    reject_unknown,
    required_str,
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

# Subject types whose reference is the UUID of a database row.
_UUID_SUBJECT_TYPES = frozenset({"company", "user_account"})

SUBJECT_REF_MIN_LENGTH = 3
SUBJECT_REF_MAX_LENGTH = 255
REASON_CODE_MIN_LENGTH = 2
REASON_CODE_MAX_LENGTH = 64
FINDING_MIN_LENGTH = 10
FINDING_MAX_LENGTH = 3000
STATEMENT_MIN_LENGTH = 10
STATEMENT_MAX_LENGTH = 3000
NOTE_MIN_LENGTH = 5
NOTE_MAX_LENGTH = 1000


def _fraud_report_id(payload: dict[str, Any]) -> uuid.UUID:
    """Return the UUID of the fraud report that backs a blacklist entry."""
    raw_report_id = payload.get("fraud_report_id")
    if not isinstance(raw_report_id, str):
        raise invalid("fraud_report_id", "fraud_report_id must be a valid UUID.")
    try:
        return uuid.UUID(raw_report_id.strip())
    except ValueError:
        raise invalid("fraud_report_id", "fraud_report_id must be a valid UUID.") from None


def _subject_ref(payload: dict[str, Any], subject_type: str) -> str:
    """Return the canonical subject reference for ``subject_type``.

    A document hash is a lower-case SHA-256 hex digest, a company or user
    account is a UUID string, and an email domain is lower-cased without ``@``.
    """
    raw_ref = required_str(
        payload, "subject_ref", min_len=SUBJECT_REF_MIN_LENGTH, max_len=SUBJECT_REF_MAX_LENGTH
    )
    if subject_type == "document_hash":
        subject_ref = raw_ref.lower()
        if not SHA256_HEX_RE.match(subject_ref):
            raise invalid("subject_ref", "document_hash subject_ref must be a 64-char SHA-256.")
        return subject_ref
    if subject_type in _UUID_SUBJECT_TYPES:
        try:
            return str(uuid.UUID(raw_ref))
        except ValueError:
            raise invalid("subject_ref", f"{subject_type} subject_ref must be a UUID.") from None
    subject_ref = raw_ref.lower().lstrip("@")
    if not DOMAIN_RE.match(subject_ref):
        raise invalid("subject_ref", "email_domain subject_ref must be a valid domain.")
    return subject_ref


def validate_create_blacklist(payload: dict[str, Any]) -> dict[str, Any]:
    """Validate an administrator's request to blacklist a subject of a fraud report."""
    reject_unknown(payload, CREATE_BLACKLIST_FIELDS)
    fraud_report_id = _fraud_report_id(payload)

    subject_type = payload.get("subject_type")
    if not isinstance(subject_type, str) or subject_type.strip() not in BLACKLIST_SUBJECT_TYPES:
        raise invalid(
            "subject_type",
            f"subject_type must be one of: {', '.join(BLACKLIST_SUBJECT_TYPES)}.",
        )
    subject_type = subject_type.strip()
    subject_ref = _subject_ref(payload, subject_type)

    reason_code = required_str(
        payload, "reason_code", min_len=REASON_CODE_MIN_LENGTH, max_len=REASON_CODE_MAX_LENGTH
    )
    finding = required_str(
        payload, "finding", min_len=FINDING_MIN_LENGTH, max_len=FINDING_MAX_LENGTH
    )

    ack = payload.get("domain_scope_ack", False)
    if not isinstance(ack, bool):
        raise invalid("domain_scope_ack", "domain_scope_ack must be a boolean.")

    return {
        "fraud_report_id": fraud_report_id,
        "subject_type": subject_type,
        "subject_ref": subject_ref,
        "reason_code": reason_code,
        "finding": finding,
        "domain_scope_ack": ack,
    }


def validate_lift_blacklist(payload: dict[str, Any]) -> dict[str, str]:
    """Validate the documented reason an administrator gives for lifting an entry."""
    reject_unknown(payload, LIFT_BLACKLIST_FIELDS)
    lift_reason = required_str(
        payload, "lift_reason", min_len=NOTE_MIN_LENGTH, max_len=NOTE_MAX_LENGTH
    )
    return {"lift_reason": lift_reason}


def validate_create_appeal(payload: dict[str, Any]) -> dict[str, str]:
    """Validate the statement an affected party files with an appeal."""
    reject_unknown(payload, APPEAL_CREATE_FIELDS)
    statement = required_str(
        payload, "statement", min_len=STATEMENT_MIN_LENGTH, max_len=STATEMENT_MAX_LENGTH
    )
    return {"statement": statement}


def validate_suspended_appeal(payload: dict[str, Any]) -> dict[str, str]:
    """Validate an appeal filed with credentials by a user who can no longer log in."""
    reject_unknown(payload, SUSPENDED_APPEAL_FIELDS)
    email = payload.get("email")
    if not isinstance(email, str) or not EMAIL_RE.match(email.strip().lower()):
        raise invalid("email", "A valid email address is required.")
    password = payload.get("password")
    if not isinstance(password, str) or not password:
        raise invalid("password", "Password is required.")
    statement = required_str(
        payload, "statement", min_len=STATEMENT_MIN_LENGTH, max_len=STATEMENT_MAX_LENGTH
    )
    return {
        "email": email.strip().lower(),
        "password": password,
        "statement": statement,
    }


def validate_appeal_decision(payload: dict[str, Any]) -> dict[str, str]:
    """Validate an administrator's accept/deny decision on an appeal and its note."""
    reject_unknown(payload, APPEAL_DECISION_FIELDS)
    decision = payload.get("decision")
    if not isinstance(decision, str) or decision.strip() not in APPEAL_DECISIONS:
        raise invalid("decision", "decision must be 'accepted' or 'denied'.")
    decision_note = required_str(
        payload, "decision_note", min_len=NOTE_MIN_LENGTH, max_len=NOTE_MAX_LENGTH
    )
    return {
        "decision": decision.strip(),
        "decision_note": decision_note,
    }
