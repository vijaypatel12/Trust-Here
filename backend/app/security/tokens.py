"""Hashing helper for refresh tokens stored at rest."""

import hashlib


def hash_token(raw_token: str) -> str:
    """Return the hex SHA-256 digest used to store refresh tokens at rest."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
