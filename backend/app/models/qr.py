"""QR-based offer verification records.

Two tables back QR verification:

* :class:`OfferQRToken` is one verification token per generation. The token is a
  high-entropy capability string (``secrets.token_urlsafe``); it is kept so the
  QR image can be re-rendered for authorized users. A token can be revoked and
  can carry an expiry, and only the issuing company (or an administrator) may
  create or revoke it. The QR payload is only ``<FRONTEND_URL>/verify/<token>``;
  no offer data is ever encoded into the token or the QR.
* :class:`QRScanLog` is an append-only record of every scan of the public
  verification endpoint: when it happened, the **hashed** client IP (raw IPs are
  never stored) and the outcome.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.extensions import db
from app.models.mixins import TimestampMixin, uuid_primary_key

if TYPE_CHECKING:
    from app.models.identity import User
    from app.models.offers import Offer

# Reported by :func:`app.modules.qr.service.token_status`.
TOKEN_STATUS_ACTIVE = "active"
TOKEN_STATUS_REVOKED = "revoked"
TOKEN_STATUS_EXPIRED = "expired"
TOKEN_STATUS_INVALID = "invalid"

# Outcomes recorded against a public verification scan.
SCAN_RESULTS = ("valid", "expired", "revoked", "invalid")


class OfferQRToken(TimestampMixin, db.Model):
    """A single QR verification token issued for a verified offer."""

    __tablename__ = "offer_qr_tokens"
    __table_args__ = (
        # token_urlsafe produces the base64url alphabet; keep a floor on length
        # so a truncated/blank value can never be persisted.
        CheckConstraint(
            "token ~ '^[A-Za-z0-9_-]{16,}$'",
            name="ck_offer_qr_tokens_token",
        ),
        Index("ix_offer_qr_tokens_offer_created", "offer_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = uuid_primary_key()
    offer_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("offers.id", ondelete="RESTRICT"),
        nullable=False,
    )
    # High-entropy capability token. Unique so a public scan resolves to exactly
    # one token (and, through it, one offer).
    token: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    created_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
    )
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    revoked_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
    )

    offer: Mapped[Offer] = relationship()
    created_by: Mapped[User | None] = relationship(
        foreign_keys=[created_by_user_id]
    )
    revoked_by: Mapped[User | None] = relationship(
        foreign_keys=[revoked_by_user_id]
    )
    scans: Mapped[list[QRScanLog]] = relationship(back_populates="qr_token")


class QRScanLog(TimestampMixin, db.Model):
    """Append-only log of every scan of the public verification endpoint.

    ``ip_hash`` is a salted SHA-256 digest of the client address; the raw IP is
    deliberately never written here. ``token_hash`` is a SHA-256 digest of the
    presented token, so even a wrong guess is logged without storing it.
    """

    __tablename__ = "qr_scan_logs"
    __table_args__ = (
        CheckConstraint(
            "result IN ('valid', 'expired', 'revoked', 'invalid')",
            name="ck_qr_scan_logs_result",
        ),
        Index("ix_qr_scan_logs_created", "created_at"),
        Index("ix_qr_scan_logs_token", "token_hash"),
    )

    id: Mapped[uuid.UUID] = uuid_primary_key()
    # Nullable: a scan of an unknown token has no token/offer to link to.
    qr_token_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("offer_qr_tokens.id", ondelete="RESTRICT"),
    )
    offer_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("offers.id", ondelete="RESTRICT"),
    )
    token_hash: Mapped[str | None] = mapped_column(String(64))
    result: Mapped[str] = mapped_column(String(16), nullable=False)
    ip_hash: Mapped[str | None] = mapped_column(String(64))

    qr_token: Mapped[OfferQRToken | None] = relationship(back_populates="scans")
    offer: Mapped[Offer | None] = relationship()
