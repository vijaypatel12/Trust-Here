"""Input validation for fraud reporting, evidence uploads, and admin investigations."""

from __future__ import annotations

import re
import uuid
from pathlib import Path

from flask import request

from app.errors import APIError
from app.models.fraud import FRAUD_CATEGORIES, FRAUD_TARGET_TYPES

_SHA256_RE = re.compile(r"^[0-9a-f]{64}$")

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


def validate_report_create(payload: dict) -> dict:
    _reject_unknown(payload, REPORT_CREATE_FIELDS)

    target_type = payload.get("target_type")
    if not isinstance(target_type, str) or target_type.strip() not in FRAUD_TARGET_TYPES:
        raise _invalid(
            "target_type",
            f"target_type must be one of: {', '.join(FRAUD_TARGET_TYPES)}.",
        )
    target_type = target_type.strip()

    raw_target_id = payload.get("target_id")
    if not isinstance(raw_target_id, str) or not raw_target_id.strip():
        raise _invalid("target_id", "target_id is required.")
    target_id = raw_target_id.strip()

    if target_type == "document_hash":
        target_id = target_id.lower()
        if not _SHA256_RE.match(target_id):
            raise _invalid("target_id", "document_hash target_id must be a 64-char hex SHA-256.")
    else:
        try:
            target_id = str(uuid.UUID(target_id))
        except ValueError:
            raise _invalid("target_id", f"{target_type} target_id must be a valid UUID.") from None

    category = payload.get("category")
    if not isinstance(category, str) or category.strip() not in FRAUD_CATEGORIES:
        raise _invalid(
            "category",
            f"category must be one of: {', '.join(FRAUD_CATEGORIES)}.",
        )
    category = category.strip()

    narrative = _required_str(payload, "narrative", min_len=10, max_len=3000)

    return {
        "target_type": target_type,
        "target_id": target_id,
        "category": category,
        "narrative": narrative,
    }


def validate_evidence_upload():
    unknown = set(request.form) - EVIDENCE_FORM_FIELDS
    if unknown:
        raise APIError(
            "validation_error",
            "Unsupported fields in request.",
            422,
            {field: "not accepted" for field in sorted(unknown)},
        )

    file_storage = request.files.get("file")
    if file_storage is None or not (file_storage.filename or "").strip():
        raise _invalid("file", "An evidence file (PDF, PNG, or JPEG) is required.")

    safe_name = Path(file_storage.filename or "").name
    if not safe_name or safe_name in {".", ".."}:
        raise _invalid("file", "A valid filename with an extension is required.")
    if len(safe_name) > 255:
        raise _invalid("file", "The evidence filename is too long.")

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

    description_raw = request.form.get("description")
    description: str | None = None
    if description_raw is not None:
        cleaned = description_raw.strip()
        if len(cleaned) > 1000:
            raise _invalid("description", "description must be at most 1000 characters.")
        description = cleaned or None

    return file_storage, safe_name, ext, canonical_mime, description


def validate_investigate_payload(payload: dict) -> dict:
    _reject_unknown(payload, INVESTIGATE_FIELDS)
    finding = _required_str(payload, "finding", min_len=5, max_len=3000)
    summary_raw = payload.get("summary")
    summary: str | None = None
    if summary_raw is not None:
        if not isinstance(summary_raw, str):
            raise _invalid("summary", "summary must be a string.")
        cleaned = summary_raw.strip()
        if len(cleaned) > 500:
            raise _invalid("summary", "summary must be at most 500 characters.")
        summary = cleaned or None
    return {"finding": finding, "summary": summary}


def validate_fraud_decision(payload: dict) -> dict:
    _reject_unknown(payload, FRAUD_DECISION_FIELDS)
    decision = payload.get("decision")
    if not isinstance(decision, str) or decision.strip() not in FRAUD_DECISION_STATUSES:
        raise _invalid(
            "decision",
            f"decision must be one of: {', '.join(FRAUD_DECISION_STATUSES)}.",
        )
    decision = decision.strip()
    finding = _required_str(payload, "finding", min_len=10, max_len=3000)

    reason_raw = payload.get("reason_code")
    reason_code: str | None = None
    if reason_raw is not None:
        if not isinstance(reason_raw, str):
            raise _invalid("reason_code", "reason_code must be a string.")
        cleaned = reason_raw.strip()
        if cleaned:
            if len(cleaned) > 64:
                raise _invalid("reason_code", "reason_code must be at most 64 characters.")
            reason_code = cleaned

    return {
        "decision": decision,
        "finding": finding,
        "reason_code": reason_code,
    }
