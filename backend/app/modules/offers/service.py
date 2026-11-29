"""Offer ingestion service.

Implements the ingest sequence from the architecture (PROJECT_ARCHITECTURE.md
§8.2): read a bounded stream, compute SHA-256 while streaming, sniff the PDF
magic bytes, persist the bytes through the storage port, then insert the offer
and its initial verification row in a single transaction. If the database write
fails, the stored object is deleted so the store never holds orphaned bytes.
"""

import hashlib
import tempfile
import uuid
from typing import BinaryIO

from flask import current_app

from app.errors import APIError
from app.extensions import db
from app.models.offers import Offer, OfferVerification
from app.storage import get_document_store

_PDF_MAGIC = b"%PDF-"
_SNIFF_BYTES = 8
_CHUNK_SIZE = 256 * 1024
# Spill to a real temp file past 1 MB so a large upload never sits fully in RAM.
_SPOOL_MAX_BYTES = 1024 * 1024

INITIAL_VERIFICATION_STATUS = "Pending Verification"
INITIAL_OFFER_STATUS = "Offered"


def _rewind(file_storage) -> None:
    stream = getattr(file_storage, "stream", None)
    try:
        stream.seek(0)
    except (AttributeError, OSError):
        # A non-seekable stream is already at the start of the body.
        pass


def _buffer_upload(file_storage) -> tuple[str, int, BinaryIO]:
    """Read the upload once and return ``(sha256_hex, byte_size, buffer)``.

    The bytes are spooled to a temporary buffer so they can be inspected before
    anything is persisted, and so the same buffer can be streamed to the store.
    """
    max_bytes = int(current_app.config["MAX_UPLOAD_BYTES"])
    digest = hashlib.sha256()
    size = 0
    head = b""

    buffer = tempfile.SpooledTemporaryFile(max_size=_SPOOL_MAX_BYTES, mode="w+b")
    try:
        _rewind(file_storage)
        while True:
            chunk = file_storage.stream.read(_CHUNK_SIZE)
            if not chunk:
                break
            size += len(chunk)
            if size > max_bytes:
                raise APIError(
                    "payload_too_large",
                    f"The offer letter must not exceed {max_bytes} bytes.",
                    413,
                    {"file": "file exceeds the maximum allowed size"},
                )
            if len(head) < _SNIFF_BYTES:
                head += chunk[: _SNIFF_BYTES - len(head)]
            digest.update(chunk)
            buffer.write(chunk)

        if size == 0:
            raise APIError(
                "validation_error",
                "The uploaded file is empty.",
                422,
                {"file": "file is empty"},
            )
        if not head.startswith(_PDF_MAGIC):
            raise APIError(
                "unsupported_file_type",
                "The file is not a valid PDF.",
                415,
                {"file": "file content does not match a PDF"},
            )

        buffer.seek(0)
        return digest.hexdigest(), size, buffer
    except Exception:
        buffer.close()
        raise


def ingest_offer(
    *,
    uploader,
    file_storage,
    filename: str,
    content_type: str,
    role_title: str,
    issued_on,
    declared_company_name: str | None = None,
    declared_candidate_name: str | None = None,
) -> Offer:
    """Store one offer letter and return the created :class:`Offer`."""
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
    from app.modules.trust_score import service as trust_score_service
    from app.modules.verification.service import emit_signal

    emit_signal(offer)
    # Snapshot the initial trust score so the offer has a baseline to compare
    # against once its verification status changes.
    trust_score_service.record_trust_score(offer)

    return offer
