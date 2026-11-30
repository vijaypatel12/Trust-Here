"""Consent request model governing access to restricted compensation fields."""

import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, Text, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.extensions import db
from app.models.mixins import TimestampMixin, uuid_primary_key

if TYPE_CHECKING:
    from app.models.identity import Company, User
    from app.models.offers import Offer

CONSENT_STATUSES = ("requested", "granted", "denied", "revoked", "expired")
CONSENT_PURPOSES = ("compensation_benchmark", "offer_confirmation")
CONSENT_FIELDS = (
    "currency",
    "base_amount",
    "bonus_amount",
    "equity_note",
    "pay_period",
)


class ConsentRequest(TimestampMixin, db.Model):
    """One row per consent decision. Revocation inserts history; it does not delete it."""

    __tablename__ = "consent_requests"
    __table_args__ = (
        CheckConstraint(
            "status IN ('requested', 'granted', 'denied', 'revoked', 'expired')",
            name="ck_consent_requests_status",
        ),
        CheckConstraint(
            "purpose IN ('compensation_benchmark', 'offer_confirmation')",
            name="ck_consent_requests_purpose",
        ),
        CheckConstraint(
            "grantee_company_id IS NOT NULL OR grantee_user_id IS NOT NULL",
            name="ck_consent_requests_grantee",
        ),
        CheckConstraint(
            """
            jsonb_typeof(field_scope) = 'array'
            AND field_scope <@
                '["currency","base_amount","bonus_amount","equity_note","pay_period"]'::jsonb
            """,
            name="ck_consent_requests_field_scope",
        ),
        Index("ix_consent_requests_subject_created", "candidate_user_id", "created_at"),
        Index("ix_consent_requests_company", "grantee_company_id"),
    )

    id: Mapped[uuid.UUID] = uuid_primary_key()
    candidate_user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    grantee_company_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("companies.id", ondelete="RESTRICT"),
    )
    grantee_user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
    )
    offer_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("offers.id", ondelete="RESTRICT"),
    )
    purpose: Mapped[str] = mapped_column(String(64), nullable=False)
    field_scope: Mapped[list] = mapped_column(
        JSONB,
        nullable=False,
        server_default=text("'[]'::jsonb"),
    )
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="requested")
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    note: Mapped[str | None] = mapped_column(Text)

    candidate: Mapped["User"] = relationship(foreign_keys=[candidate_user_id])
    grantee_company: Mapped["Company | None"] = relationship()
    grantee_user: Mapped["User | None"] = relationship(foreign_keys=[grantee_user_id])
    offer: Mapped["Offer | None"] = relationship(back_populates="consent_requests")
