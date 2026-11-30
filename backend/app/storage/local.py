"""Local filesystem document store.

Objects live in a directory that is deliberately outside the application
package and outside any static file route, so a stored offer letter can never
be fetched by URL. Reads and writes go through :class:`LocalDocumentStore`
only; the storage key never contains user input.
"""

import os
import shutil
import tempfile
from pathlib import Path
from typing import BinaryIO

from app.errors import APIError

# Chunk size used when streaming an upload to disk.
_COPY_BUFFER_BYTES = 1024 * 256


class LocalDocumentStore:
    """:class:`~app.storage.port.DocumentStore` adapter backed by a local directory."""

    def __init__(self, root: str | os.PathLike[str]) -> None:
        """Resolve ``root`` to an absolute path and create it if missing."""
        self._root = Path(root).expanduser().resolve()
        self._root.mkdir(parents=True, exist_ok=True)

    @property
    def root(self) -> Path:
        """Absolute directory that every stored object lives under."""
        return self._root

    def _resolve(self, key: str) -> Path:
        """Map ``key`` to a path inside the root, rejecting traversal attempts."""
        if not key or key.startswith(("/", "\\")) or ".." in key.split("/"):
            raise APIError("invalid_storage_key", "Invalid document reference.", 400)
        candidate = (self._root / key).resolve()
        if candidate != self._root and self._root not in candidate.parents:
            raise APIError("invalid_storage_key", "Invalid document reference.", 400)
        return candidate

    def put(self, key: str, stream: BinaryIO, content_type: str) -> None:
        """Write ``stream`` to ``key`` atomically via a temporary sibling file.

        ``content_type`` is part of the port contract but is not needed on a
        plain filesystem, so it is ignored here.
        """
        destination = self._resolve(key)
        destination.parent.mkdir(parents=True, exist_ok=True)
        handle, tmp_name = tempfile.mkstemp(dir=destination.parent, suffix=".part")
        try:
            with os.fdopen(handle, "wb") as tmp:
                shutil.copyfileobj(stream, tmp, length=_COPY_BUFFER_BYTES)
            os.replace(tmp_name, destination)
        except Exception:
            Path(tmp_name).unlink(missing_ok=True)
            raise

    def open(self, key: str) -> BinaryIO:
        """Return a binary read handle for ``key``; raise 410 if the file is gone."""
        path = self._resolve(key)
        if not path.is_file():
            raise APIError("document_missing", "The stored document is missing.", 410)
        return path.open("rb")

    def delete(self, key: str) -> None:
        """Remove ``key``; a missing file is not an error."""
        self._resolve(key).unlink(missing_ok=True)

    def exists(self, key: str) -> bool:
        """Return ``True`` when ``key`` refers to a stored file."""
        return self._resolve(key).is_file()
