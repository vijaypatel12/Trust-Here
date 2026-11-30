"""Input validation for fraud reporting, evidence uploads, and admin investigations."""

from __future__ import annotations

import uuid
from collections.abc import Mapping
from pathlib import Path
from typing import Any

from flask import request
from werkzeug.datastructures import FileStorage

from app.errors import APIError
from app.models.fraud import FRAUD_CATEGORIES, FRAUD_TARGET_TYPES
from app.modules._validation import SHA256_HEX_RE, invalid, reject_unknown, required_str

REPORT_CREATE_FIELDS = frozenset({"target_type", "target_id", "category", "narrative"})
INVESTIGATE_FIELDS = frozenset({"finding", "summary"})
FRAUD_DECISION_FIELDS = frozenset({"decision", "finding", "reason_code"})
EVIDENCE_FORM_FIELDS = frozenset({"description"})

ALLOWED_EVIDENCE_TYPES: dict[str, tuple[str, ...]] = {
    ".pdf": ("application/pdf",),
    ".png": ("image/png",),
    ".jpg": ("image/jpeg", "image/jpg"),
    ".jpeg": ("image/jpeg", "image/jpg"),
}

FRAUD_DECISION_STATUSES = ("substantiated", "dismissed", "insufficient_evidence")

NARRATIVE_MIN_LENGTH = 10
INVESTIGATION_FINDING_MIN_LENGTH = 5
DECISION_FINDING_MIN_LENGTH = 10
LONG_TEXT_MAX_LENGTH = 3000
FILENAME_MAX_LENGTH = 255
DESCRIPTION_MAX_LENGTH = 1000
SUMMARY_MAX_LENGTH = 500
REASON_CODE_MAX_LENGTH = 64


def _choice(payload: dict[str, Any], field: str, allowed: tuple[str, ...]) -> str:
    """Return ``payload[field]`` stripped, requiring it to be one of ``allowed``."""
    value = payload.get(field)
    if not isinstance(value, str) or value.strip() not in allowed:
        raise invalid(field, f"{field} must be one of: {', '.join(allowed)}.")
    return value.strip()


def _optional_text(values: Mapping[str, Any], field: str, *, max_len: int) -> str | None:
    """Return an optional free-text field stripped, or ``None`` when absent or blank."""
    raw = values.get(field)
    if raw is None:
        return None
    if not isinstance(raw, str):
        raise invalid(field, f"{field} must be a string.")
    cleaned = raw.strip()
    if len(cleaned) > max_len:
        raise invalid(field, f"{field} must be at most {max_len} characters.")
    return cleaned or None


def _target_id(payload: dict[str, Any], target_type: str) -> str:
    """Return the canonical target reference: a SHA-256 hex digest or a UUID string."""
    raw_target_id = payload.get("target_id")
    if not isinstance(raw_target_id, str) or not raw_target_id.strip():
        raise invalid("target_id", "target_id is required.")
    target_id = raw_target_id.strip()

    if target_type == "document_hash":
        target_id = target_id.lower()
        if not SHA256_HEX_RE.match(target_id):
            raise invalid("target_id", "document_hash target_id must be a 64-char hex SHA-256.")
        return target_id
    try:
        return str(uuid.UUID(target_id))
    except ValueError:
        raise invalid("target_id", f"{target_type} target_id must be a valid UUID.") from None


def validate_report_create(payload: dict[str, Any]) -> dict[str, str]:
    """Validate a new fraud report: target, category and the reporter's narrative."""
    reject_unknown(payload, REPORT_CREATE_FIELDS)
    target_type = _choice(payload, "target_type", FRAUD_TARGET_TYPES)
    target_id = _target_id(payload, target_type)
    category = _choice(payload, "category", FRAUD_CATEGORIES)
    narrative = required_str(
        payload, "narrative", min_len=NARRATIVE_MIN_LENGTH, max_len=LONG_TEXT_MAX_LENGTH
    )
    return {
        "target_type": target_type,
        "target_id": target_id,
        "category": category,
        "narrative": narrative,
    }


def validate_evidence_upload() -> tuple[FileStorage, str, str, str, str | None]:
    """Validate a multipart evidence upload from the current request.

    Only the *declared* filename and media type are checked here; the service
    still sniffs the actual bytes. Returns ``(file, safe_filename, extension,
    canonical_mime_type, description)``.
    """
    reject_unknown(request.form, EVIDENCE_FORM_FIELDS)

    file_storage = request.files.get("file")
    if file_storage is None or not (file_storage.filename or "").strip():
        raise invalid("file", "An evidence file (PDF, PNG, or JPEG) is required.")

    safe_name = Path(file_storage.filename or "").name
    if not safe_name or safe_name in {".", ".."}:
        raise invalid("file", "A valid filename with an extension is required.")
    if len(safe_name) > FILENAME_MAX_LENGTH:
        raise invalid("file", "The evidence filename is too long.")

    ext = Path(safe_name).suffix.lower()
    if ext not in ALLOWED_EVIDENCE_TYPES:
        raise APIError(
            "unsupported_file_type",
            "Evidence must be a PDF, PNG, or JPEG document.",
            415,
            {"file": "extension not allowed"},
        )

    declared_mime = (file_storage.mimetype or "").strip().lower()
    if declared_mime not in ALLOWED_EVIDENCE_TYPES[ext]:
        raise APIError(
            "unsupported_media_type",
            "Declared media type does not match allowed evidence types.",
            415,
            {"file": "content type not allowed"},
        )

    canonical_mime = "image/jpeg" if declared_mime == "image/jpg" else declared_mime
    description = _optional_text(request.form, "description", max_len=DESCRIPTION_MAX_LENGTH)
    return file_storage, safe_name, ext, canonical_mime, description


def validate_investigate_payload(payload: dict[str, Any]) -> dict[str, str | None]:
    """Validate an investigation note: a required finding and an optional summary."""
    reject_unknown(payload, INVESTIGATE_FIELDS)
    finding = required_str(
        payload,
        "finding",
        min_len=INVESTIGATION_FINDING_MIN_LENGTH,
        max_len=LONG_TEXT_MAX_LENGTH,
    )
    summary = _optional_text(payload, "summary", max_len=SUMMARY_MAX_LENGTH)
    return {"finding": finding, "summary": summary}


def validate_fraud_decision(payload: dict[str, Any]) -> dict[str, str | None]:
    """Validate a final decision on a report, with its finding and optional reason code."""
    reject_unknown(payload, FRAUD_DECISION_FIELDS)
    decision = _choice(payload, "decision", FRAUD_DECISION_STATUSES)
    finding = required_str(
        payload, "finding", min_len=DECISION_FINDING_MIN_LENGTH, max_len=LONG_TEXT_MAX_LENGTH
    )
    reason_code = _optional_text(payload, "reason_code", max_len=REASON_CODE_MAX_LENGTH)
    return {
        "decision": decision,
        "finding": finding,
        "reason_code": reason_code,
    }
