"""Document storage port.

The rest of the application depends on this protocol, never on a vendor SDK,
so the local filesystem adapter used in the hackathon can be swapped for an
S3-compatible bucket without touching the offer module.
"""

from typing import BinaryIO, Protocol, runtime_checkable


@runtime_checkable
class DocumentStore(Protocol):
    """Minimal contract for private object storage."""

    def put(self, key: str, stream: BinaryIO, content_type: str) -> None:
        """Persist ``stream`` under ``key``. Overwrites atomically."""

    def open(self, key: str) -> BinaryIO:
        """Return a readable binary stream for ``key``."""

    def delete(self, key: str) -> None:
        """Remove ``key``. Missing keys are ignored."""

    def exists(self, key: str) -> bool:
        """Return ``True`` when ``key`` is stored."""
