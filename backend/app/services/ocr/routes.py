"""Flask blueprint for isolated OCR extraction (``POST /api/ocr/extract``)."""

from __future__ import annotations

import os
import tempfile
import uuid
from pathlib import Path

from flask import Blueprint, current_app, jsonify, request

from app.errors import APIError
from app.extensions import db
from app.models.offers import Offer
from app.security.rbac import ADMIN_ROLE, current_user, require_roles
from app.services.ocr.pipeline import process_offer_pdf
from app.storage import get_document_store

bp = Blueprint("ocr_service", __name__)


@bp.post("/extract")
@require_roles("candidate", "hr", "company_admin", ADMIN_ROLE)
def extract_offer_ocr():
    """Extract text & fields from an existing offer_id or an uploaded PDF."""
    user = current_user()
    tmp_path: str | None = None

    try:
        if "file" in request.files:
            file_storage = request.files["file"]
            safe_name = Path(file_storage.filename or "").name
            if Path(safe_name).suffix.lower() != ".pdf":
                raise APIError("unsupported_file_type", "Only PDF files are accepted.", 415)
            if (file_storage.mimetype or "").strip().lower() != "application/pdf":
                raise APIError("unsupported_media_type", "Content-Type must be application/pdf.", 415)

            data = file_storage.read()
            max_bytes = int(current_app.config.get("MAX_UPLOAD_BYTES", 10 * 1024 * 1024))
            if not data:
                raise APIError("validation_error", "Uploaded file is empty.", 422)
            if len(data) > max_bytes:
                raise APIError("payload_too_large", "File exceeds maximum upload size.", 413)

            fd, tmp_path = tempfile.mkstemp(suffix=".pdf")
            with os.fdopen(fd, "wb") as handle:
                handle.write(data)
            result = process_offer_pdf(tmp_path)
            return jsonify({"data": result}), 200

        if request.is_json:
            body = request.get_json(silent=True) or {}
            raw_id = body.get("offer_id")
            if not isinstance(raw_id, str):
                raise APIError("validation_error", "offer_id or file is required.", 422)
            try:
                offer_id = uuid.UUID(raw_id.strip())
            except ValueError:
                raise APIError("validation_error", "offer_id must be a valid UUID.", 422) from None

            offer = db.session.get(Offer, offer_id)
            if offer is None:
                raise APIError("not_found", "Offer not found.", 404)

            is_owner = offer.candidate_user_id == user.id
            is_admin = user.role == ADMIN_ROLE
            hr_prof = getattr(user, "hr_profile", None)
            is_issuer = (
                hr_prof is not None
                and hr_prof.status == "active"
                and offer.company_id == hr_prof.company_id
            )
            if not (is_owner or is_admin or is_issuer):
                raise APIError("not_found", "Offer not found.", 404)

            store = get_document_store()
            stream = store.open(offer.storage_key)
            fd, tmp_path = tempfile.mkstemp(suffix=".pdf")
            try:
                with os.fdopen(fd, "wb") as handle:
                    handle.write(stream.read())
            finally:
                stream.close()

            result = process_offer_pdf(tmp_path)
            return jsonify({"data": result}), 200

        raise APIError("bad_request", "Provide a PDF file upload or JSON offer_id.", 400)
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.unlink(tmp_path)
