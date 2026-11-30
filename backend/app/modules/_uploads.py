"""Bounded, hashed buffering of untrusted file uploads.

Offer letters and fraud evidence go through the same ingest step: read the
client's stream once, stop as soon as it exceeds the size limit, compute the
SHA-256 while streaming, and sniff the leading magic bytes, because a client can
lie about both the filename and the declared content type. Nothing is persisted
here; the caller hands the returned buffer to the storage port.
"""

from __future__ import annotations

import contextlib
import hashlib
import tempfile
from dataclasses import dataclass
from typing import BinaryIO

from werkzeug.datastructures import FileStorage

from app.errors import APIError

_CHUNK_SIZE = 256 * 1024
# Spill to a real temp file past 1 MB so a large upload never sits fully in RAM.
_SPOOL_MAX_BYTES = 1024 * 1024
# Enough leading bytes to recognise every supported format's signature.
_SNIFF_BYTES = 16


@dataclass(frozen=True)
class UploadErrors:
    """The errors to raise for each way an upload can fail its content checks."""

    too_large: APIError
    empty: APIError
    wrong_type: APIError


def _rewind(file_storage: FileStorage) -> None:
    """Seek the upload back to its first byte when the stream supports it."""
    stream = getattr(file_storage, "stream", None)
    # A non-seekable stream is already at the start of the body.
    with contextlib.suppress(AttributeError, OSError):
        stream.seek(0)


def buffer_upload(
    file_storage: FileStorage,
    *,
    max_bytes: int,
    magic_prefixes: tuple[bytes, ...],
    errors: UploadErrors,
) -> tuple[str, int, BinaryIO]:
    """Read the upload once and return ``(sha256_hex, byte_size, buffer)``.

    The bytes are spooled to a temporary buffer, rewound to its start, so they
    can be inspected before anything is persisted and then streamed to the
    store. The caller owns the returned buffer and must close it. An upload
    that is larger than ``max_bytes``, empty, or does not start with one of
    ``magic_prefixes`` raises the matching error and leaves no buffer behind.
    """
    digest = hashlib.sha256()
    size = 0
    head = b""

    # Ownership of the buffer passes to the caller, so it cannot be a ``with`` block.
    buffer = tempfile.SpooledTemporaryFile(  # noqa: SIM115
        max_size=_SPOOL_MAX_BYTES, mode="w+b"
    )
    try:
        _rewind(file_storage)
        while chunk := file_storage.stream.read(_CHUNK_SIZE):
            size += len(chunk)
            if size > max_bytes:
                raise errors.too_large
            if len(head) < _SNIFF_BYTES:
                head += chunk[: _SNIFF_BYTES - len(head)]
            digest.update(chunk)
            buffer.write(chunk)

        if size == 0:
            raise errors.empty
        if not head.startswith(magic_prefixes):
            raise errors.wrong_type

        buffer.seek(0)
        return digest.hexdigest(), size, buffer
    except Exception:
        buffer.close()
        raise
