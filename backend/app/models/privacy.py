"""Models for field-level Candidate Privacy Control."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, Text, func, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.extensions import db
from app.models.mixins import TimestampMixin, uuid_primary_key

if TYPE_CHECKING:
    from app.models.identity import User
    from app.models.offers import Offer

PRIVACY_FIELDS = ("ctc", "joining_date", "job_role", "document")
PRIVACY_SETTING_VALUES = ("denied", "consent_required")
PRIVACY_GRANT_STATUSES = ("requested", "granted", "rejected", "revoked", "expired")
PRIVACY_ACCESS_RESULTS = ("allowed", "denied")


def default_field_settings() -> dict[str, str]:
    """Default visibility for every field is strictly denied."""
    return {field: "denied" for field in PRIVACY_FIELDS}


class CandidatePrivacySetting(TimestampMixin, db.Model):
    """Per-candidate default visibility settings for offer fields."""

    __tablename__ = "candidate_privacy_settings"

    id: Mapped[uuid.UUID] = uuid_primary_key()
    candidate_user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        unique=True,
    )
    field_defaults: Mapped[dict] = mapped_column(
        JSONB,
        nullable=False,
        default=default_field_settings,
        server_default=text(
            '\'{"ctc": "denied", "joining_date": "denied", '
            '"job_role": "denied", "document": "denied"}\'::jsonb'
        ),
    )

    candidate: Mapped[User] = relationship(foreign_keys=[candidate_user_id])


class PrivacyGrant(TimestampMixin, db.Model):
    """Per-HR, field-scoped, time-bounded permission grant."""

    __tablename__ = "privacy_grants"
    __table_args__ = (
        CheckConstraint(
            "status IN ('requested', 'granted', 'rejected', 'revoked', 'expired')",
            name="ck_privacy_grants_status",
        ),
        Index("ix_privacy_grants_candidate_status", "candidate_user_id", "status"),
        Index("ix_privacy_grants_hr_status", "hr_user_id", "status"),
    )

    id: Mapped[uuid.UUID] = uuid_primary_key()
    candidate_user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    hr_user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    offer_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("offers.id", ondelete="RESTRICT"),
    )
    allowed_fields: Mapped[list] = mapped_column(
        JSONB,
        nullable=False,
        server_default=text("'[]'::jsonb"),
    )
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="requested")
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    note: Mapped[str | None] = mapped_column(Text)

    candidate: Mapped[User] = relationship(foreign_keys=[candidate_user_id])
    hr_user: Mapped[User] = relationship(foreign_keys=[hr_user_id])
    offer: Mapped[Offer | None] = relationship()


class PrivacyAccessLog(db.Model):
    """Append-only log of every field-level access attempt (allowed or denied)."""

    __tablename__ = "privacy_access_logs"
    __table_args__ = (
        CheckConstraint(
            "field_name IN ('ctc', 'joining_date', 'job_role', 'document')",
            name="ck_privacy_access_logs_field",
        ),
        CheckConstraint(
            "result IN ('allowed', 'denied')",
            name="ck_privacy_access_logs_result",
        ),
        Index("ix_privacy_access_logs_candidate_time", "candidate_user_id", "accessed_at"),
    )

    id: Mapped[uuid.UUID] = uuid_primary_key()
    candidate_user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    accessor_user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    offer_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("offers.id", ondelete="RESTRICT"),
    )
    field_name: Mapped[str] = mapped_column(String(32), nullable=False)
    result: Mapped[str] = mapped_column(String(16), nullable=False)
    reason: Mapped[str] = mapped_column(String(64), nullable=False)
    grant_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("privacy_grants.id", ondelete="RESTRICT"),
    )
    accessed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    candidate: Mapped[User] = relationship(foreign_keys=[candidate_user_id])
    accessor: Mapped[User] = relationship(foreign_keys=[accessor_user_id])
