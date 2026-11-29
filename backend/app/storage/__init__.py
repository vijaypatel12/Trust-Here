"""Document storage factory."""

from flask import current_app

from app.storage.local import LocalDocumentStore
from app.storage.port import DocumentStore


def get_document_store() -> DocumentStore:
    """Build the configured store. Resolution is cheap, so it is not cached."""
    return LocalDocumentStore(current_app.config["DOCUMENT_STORAGE_ROOT"])


__all__ = ["DocumentStore", "LocalDocumentStore", "get_document_store"]
