"""Offer ingestion service.

Implements the ingest sequence from the architecture (PROJECT_ARCHITECTURE.md
§8.2): read a bounded stream, compute SHA-256 while streaming, sniff the PDF
magic bytes (:mod:`app.modules._uploads`), persist the bytes through the
storage port, then insert the offer and its initial verification row in a single
transaction. If the database write fails, the stored object is deleted so the
store never holds orphaned bytes.
"""

import uuid
from datetime import date
from typing import BinaryIO

from flask import current_app
from werkzeug.datastructures import FileStorage

from app.errors import APIError
from app.extensions import db
from app.models.identity import User
from app.models.offers import Offer, OfferVerification
from app.modules._uploads import UploadErrors, buffer_upload
from app.modules.trust_score import service as trust_score_service
from app.modules.verification.service import emit_signal
from app.storage import get_document_store

_PDF_MAGIC = b"%PDF-"

INITIAL_VERIFICATION_STATUS = "Pending Verification"
INITIAL_OFFER_STATUS = "Offered"


def _buffer_upload(file_storage: FileStorage) -> tuple[str, int, BinaryIO]:
    """Read a PDF upload once and return ``(sha256_hex, byte_size, buffer)``.

    The caller owns the returned buffer and must close it.
    """
    max_bytes = int(current_app.config["MAX_UPLOAD_BYTES"])
    return buffer_upload(
        file_storage,
        max_bytes=max_bytes,
        magic_prefixes=(_PDF_MAGIC,),
        errors=UploadErrors(
            too_large=APIError(
                "payload_too_large",
                f"The offer letter must not exceed {max_bytes} bytes.",
                413,
                {"file": "file exceeds the maximum allowed size"},
            ),
            empty=APIError(
                "validation_error",
                "The uploaded file is empty.",
                422,
                {"file": "file is empty"},
            ),
            wrong_type=APIError(
                "unsupported_file_type",
                "The file is not a valid PDF.",
                415,
                {"file": "file content does not match a PDF"},
            ),
        ),
    )


def ingest_offer(  # noqa: PLR0913 - keyword-only; one argument per validated upload field
    *,
    uploader: User,
    file_storage: FileStorage,
    filename: str,
    content_type: str,
    role_title: str,
    issued_on: date | None,
    declared_company_name: str | None = None,
    declared_candidate_name: str | None = None,
) -> Offer:
    """Store one offer letter and return the created :class:`Offer`.

    The document is stored first and the database rows second; if the database
    write fails the stored object is deleted again. The first verification
    signal and the baseline trust score are recorded once the offer exists.
    """
    digest_hex, size, buffer = _buffer_upload(file_storage)

    store = get_document_store()
    # Unguessable key, never the user's filename (architecture §8.1).
    storage_key = f"offers/{uuid.uuid4().hex}.pdf"
    try:
        store.put(storage_key, buffer, content_type)
    finally:
        buffer.close()

    offer = Offer(
        candidate_user_id=uploader.id,
        role_title=role_title,
        issued_on=issued_on,
        status=INITIAL_OFFER_STATUS,
        source="candidate_upload",
        declared_company_name=declared_company_name,
        declared_candidate_name=declared_candidate_name,
        storage_key=storage_key,
        original_filename=filename,
        content_type=content_type,
        byte_size=size,
        sha256=digest_hex,
    )
    try:
        db.session.add(offer)
        db.session.flush()
        db.session.add(
            OfferVerification(
                offer_id=offer.id,
                status=INITIAL_VERIFICATION_STATUS,
                actor_user_id=None,
                note="Assigned automatically when the document was uploaded.",
            )
        )
        db.session.commit()
    except Exception:
        db.session.rollback()
        # The transaction failed after the object landed; do not leak it.
        store.delete(storage_key)
        raise

    # Produce the first deterministic signal set for the review queue. Rules
    # only flag; this never changes the offer's verification status.
    emit_signal(offer)
    # Snapshot the initial trust score so the offer has a baseline to compare
    # against once its verification status changes.
    trust_score_service.record_trust_score(offer)

    return offer
