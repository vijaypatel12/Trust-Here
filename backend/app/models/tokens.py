"""Refresh-token and access-token revocation models."""

import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, String
from sqlalchemy.dialects.postgresql import INET
from sqlalchemy.orm import Mapped, mapped_column

from app.extensions import db
from app.models.mixins import TimestampMixin, uuid_primary_key


class RefreshToken(TimestampMixin, db.Model):
    """Server-side record of an issued refresh token.

    Only a SHA-256 digest of the token is stored, so a database leak cannot be
    replayed against the API. ``replaced_by`` forms the rotation chain and lets
    the refresh endpoint detect reuse of an already rotated token.
    """

    __tablename__ = "refresh_tokens"
    __table_args__ = (
        Index("ix_refresh_tokens_user_revoked", "user_id", "revoked_at"),
    )

    id: Mapped[uuid.UUID] = uuid_primary_key()
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    token_hash: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
        unique=True,
    )
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
    )
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    replaced_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("refresh_tokens.id", ondelete="SET NULL"),
    )
    user_agent: Mapped[str | None] = mapped_column(String(255))
    ip_address: Mapped[str | None] = mapped_column(INET)


class TokenBlocklist(TimestampMixin, db.Model):
    """Revoked access-token identifiers (``jti``) for immediate logout."""

    __tablename__ = "token_blocklist"
    __table_args__ = (
        Index("ix_token_blocklist_user", "user_id"),
    )

    id: Mapped[uuid.UUID] = uuid_primary_key()
    jti: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
