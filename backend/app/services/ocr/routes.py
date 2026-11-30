"""Flask blueprint for isolated OCR extraction (``POST /api/ocr/extract``)."""

from __future__ import annotations

import os
import tempfile
import uuid
from pathlib import Path
from typing import Any

from flask import Blueprint, Response, current_app, jsonify, request
from werkzeug.datastructures import FileStorage

from app.errors import APIError
from app.extensions import db
from app.models.identity import User
from app.models.offers import Offer
from app.security.rbac import ADMIN_ROLE, current_user, require_roles
from app.services.ocr.pipeline import process_offer_pdf
from app.storage import get_document_store

bp = Blueprint("ocr_service", __name__)

_DEFAULT_MAX_UPLOAD_BYTES = 10 * 1024 * 1024


def _process_pdf_bytes(data: bytes) -> dict[str, Any]:
    """Run the OCR pipeline on ``data`` via a temporary file that is always removed."""
    fd, tmp_path = tempfile.mkstemp(suffix=".pdf")
    try:
        with os.fdopen(fd, "wb") as handle:
            handle.write(data)
        return process_offer_pdf(tmp_path)
    finally:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)


def _read_uploaded_pdf(file_storage: FileStorage) -> bytes:
    """Validate an uploaded file's type and size and return its bytes."""
    safe_name = Path(file_storage.filename or "").name
    if Path(safe_name).suffix.lower() != ".pdf":
        raise APIError("unsupported_file_type", "Only PDF files are accepted.", 415)
    if (file_storage.mimetype or "").strip().lower() != "application/pdf":
        raise APIError("unsupported_media_type", "Content-Type must be application/pdf.", 415)

    data = file_storage.read()
    max_bytes = int(current_app.config.get("MAX_UPLOAD_BYTES", _DEFAULT_MAX_UPLOAD_BYTES))
    if not data:
        raise APIError("validation_error", "Uploaded file is empty.", 422)
    if len(data) > max_bytes:
        raise APIError("payload_too_large", "File exceeds maximum upload size.", 413)
    return data


def _can_read_offer(user: User, offer: Offer) -> bool:
    """Allow the owning candidate, an administrator, or active HR of the issuing company."""
    if offer.candidate_user_id == user.id or user.role == ADMIN_ROLE:
        return True
    hr_profile = getattr(user, "hr_profile", None)
    return (
        hr_profile is not None
        and hr_profile.status == "active"
        and offer.company_id == hr_profile.company_id
    )


def _read_stored_offer_pdf(user: User, body: dict[str, Any]) -> bytes:
    """Return the stored document for ``body["offer_id"]`` if ``user`` may read it.

    An offer the user is not entitled to see is reported as missing, so the
    endpoint does not reveal which offer IDs exist.
    """
    raw_id = body.get("offer_id")
    if not isinstance(raw_id, str):
        raise APIError("validation_error", "offer_id or file is required.", 422)
    try:
        offer_id = uuid.UUID(raw_id.strip())
    except ValueError:
        raise APIError("validation_error", "offer_id must be a valid UUID.", 422) from None

    offer = db.session.get(Offer, offer_id)
    if offer is None or not _can_read_offer(user, offer):
        raise APIError("not_found", "Offer not found.", 404)

    stream = get_document_store().open(offer.storage_key)
    try:
        return stream.read()
    finally:
        stream.close()


@bp.post("/extract")
@require_roles("candidate", "hr", "company_admin", ADMIN_ROLE)
def extract_offer_ocr() -> tuple[Response, int]:
    """Extract text & fields from an existing offer_id or an uploaded PDF."""
    user = current_user()

    if "file" in request.files:
        data = _read_uploaded_pdf(request.files["file"])
    elif request.is_json:
        data = _read_stored_offer_pdf(user, request.get_json(silent=True) or {})
    else:
        raise APIError("bad_request", "Provide a PDF file upload or JSON offer_id.", 400)

    return jsonify({"data": _process_pdf_bytes(data)}), 200
