"""Database models for unverified offer extractions and authorized verification handoffs."""

from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.extensions import db
from app.models.mixins import TimestampMixin, uuid_primary_key
from app.models.offers import COMPENSATION_GROUP

if TYPE_CHECKING:
    from app.models.identity import Company, User
    from app.models.offers import Offer

EXTRACTION_TEXT_SOURCES = ("embedded", "ocr", "hybrid", "none")
EXTRACTION_STATUSES = ("extracted", "partial", "failed", "needs_password")
EXTRACTION_DISPOSITIONS = ("unverified", "submitted_for_verification")
SUBMISSION_CHANNELS = ("admin_queue", "company_issuer", "dual_review")
SUBMISSION_STATUSES = ("pending_review", "pending_issuer", "decided")
SUBMISSION_DECISIONS = ("Verified", "Rejected", "Expired")


class OfferExtraction(TimestampMixin, db.Model):
    """Machine-extracted offer fields saved strictly as unverified data.

    Restricted compensation columns belong to the ``compensation`` deferred
    group so normal extraction queries do not load pay figures unintentionally.
    """

    __tablename__ = "offer_extractions"
    __table_args__ = (
        CheckConstraint(
            "text_source IN ('embedded', 'ocr', 'hybrid', 'none')",
            name="ck_offer_extractions_text_source",
        ),
        CheckConstraint(
            "extraction_status IN ('extracted', 'partial', 'failed', 'needs_password')",
            name="ck_offer_extractions_status",
        ),
        CheckConstraint(
            "verification_disposition IN ('unverified', 'submitted_for_verification')",
            name="ck_offer_extractions_disposition",
        ),
        # Structural safeguard: extraction records can never mark an offer verified.
        CheckConstraint(
            "is_verified IS FALSE",
            name="ck_offer_extractions_never_verified",
        ),
        CheckConstraint(
            "ocr_confidence IS NULL OR (ocr_confidence >= 0 AND ocr_confidence <= 1)",
            name="ck_offer_extractions_confidence_bounds",
        ),
        Index("ix_offer_extractions_offer_created", "offer_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = uuid_primary_key()
    offer_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("offers.id", ondelete="RESTRICT"),
        nullable=False,
    )
    triggered_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
    )
    text_source: Mapped[str] = mapped_column(String(16), nullable=False)
    extraction_status: Mapped[str] = mapped_column(String(32), nullable=False)
    verification_disposition: Mapped[str] = mapped_column(
        String(40),
        nullable=False,
        default="unverified",
    )
    is_verified: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
    )
    ocr_confidence: Mapped[Decimal | None] = mapped_column(Numeric(5, 4))
    page_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    # Unverified extracted non-compensation attributes
    extracted_candidate_name: Mapped[str | None] = mapped_column(String(200))
    extracted_company_name: Mapped[str | None] = mapped_column(String(200))
    extracted_job_role: Mapped[str | None] = mapped_column(String(200))
    extracted_offer_id: Mapped[str | None] = mapped_column(String(100))
    extracted_issue_date: Mapped[date | None] = mapped_column(Date)
    extracted_joining_date: Mapped[date | None] = mapped_column(Date)

    # Non-compensation structured fields & confidence breakdown
    extracted_fields_json: Mapped[dict] = mapped_column(
        JSONB,
        nullable=False,
        server_default=text("'{}'::jsonb"),
    )
    confidence_details_json: Mapped[dict] = mapped_column(
        JSONB,
        nullable=False,
        server_default=text("'{}'::jsonb"),
    )

    # Restricted compensation fields (privacy-isolated under deferred group)
    extracted_currency: Mapped[str | None] = mapped_column(
        String(3),
        deferred=True,
        deferred_group=COMPENSATION_GROUP,
    )
    extracted_ctc_amount: Mapped[Decimal | None] = mapped_column(
        Numeric(14, 2),
        deferred=True,
        deferred_group=COMPENSATION_GROUP,
    )
    extracted_fixed_amount: Mapped[Decimal | None] = mapped_column(
        Numeric(14, 2),
        deferred=True,
        deferred_group=COMPENSATION_GROUP,
    )
    extracted_variable_amount: Mapped[Decimal | None] = mapped_column(
        Numeric(14, 2),
        deferred=True,
        deferred_group=COMPENSATION_GROUP,
    )
    extracted_pay_period: Mapped[str | None] = mapped_column(
        String(16),
        deferred=True,
        deferred_group=COMPENSATION_GROUP,
    )
    extracted_compensation_meta: Mapped[dict | None] = mapped_column(
        JSONB,
        deferred=True,
        deferred_group=COMPENSATION_GROUP,
    )

    # Raw full document text is deferred so it is never leaked via standard DTOs.
    raw_text: Mapped[str | None] = mapped_column(
        Text,
        deferred=True,
        deferred_group="raw_text",
    )

    missing_fields: Mapped[list] = mapped_column(
        JSONB,
        nullable=False,
        server_default=text("'[]'::jsonb"),
    )
    validation_report: Mapped[dict] = mapped_column(
        JSONB,
        nullable=False,
        server_default=text("'{}'::jsonb"),
    )
    error_code: Mapped[str | None] = mapped_column(String(64))
    error_message: Mapped[str | None] = mapped_column(Text)
    submitted_for_verification_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
    )

    offer: Mapped[Offer] = relationship()
    triggered_by: Mapped[User | None] = relationship(
        foreign_keys=[triggered_by_user_id],
    )
    submissions: Mapped[list[VerificationSubmission]] = relationship(
        back_populates="extraction",
    )


class VerificationSubmission(TimestampMixin, db.Model):
    """Packet of unverified extracted fields queued for authorized verification."""

    __tablename__ = "verification_submissions"
    __table_args__ = (
        CheckConstraint(
            "target_channel IN ('admin_queue', 'company_issuer', 'dual_review')",
            name="ck_verification_submissions_channel",
        ),
        CheckConstraint(
            "status IN ('pending_review', 'pending_issuer', 'decided')",
            name="ck_verification_submissions_status",
        ),
        CheckConstraint(
            "decision IS NULL OR decision IN ('Verified', 'Rejected', 'Expired')",
            name="ck_verification_submissions_decision",
        ),
        CheckConstraint(
            "authenticity_proven IS FALSE",
            name="ck_verification_submissions_not_proof",
        ),
        Index("ix_verification_submissions_status_created", "status", "created_at"),
        Index("ix_verification_submissions_offer", "offer_id"),
        Index("ix_verification_submissions_company", "claimed_company_id"),
    )

    id: Mapped[uuid.UUID] = uuid_primary_key()
    offer_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("offers.id", ondelete="RESTRICT"),
        nullable=False,
    )
    extraction_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("offer_extractions.id", ondelete="RESTRICT"),
        nullable=False,
    )
    submitted_by_user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    target_channel: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="admin_queue",
    )
    claimed_company_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("companies.id", ondelete="RESTRICT"),
    )
    status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="pending_review",
    )
    authenticity_proven: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
    )
    compensation_included: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
    )
    dispatched_payload: Mapped[dict] = mapped_column(
        JSONB,
        nullable=False,
        server_default=text("'{}'::jsonb"),
    )

    decision: Mapped[str | None] = mapped_column(String(32))
    reviewed_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    decision_note: Mapped[str | None] = mapped_column(Text)

    offer: Mapped[Offer] = relationship()
    extraction: Mapped[OfferExtraction] = relationship(back_populates="submissions")
    submitted_by: Mapped[User] = relationship(foreign_keys=[submitted_by_user_id])
    claimed_company: Mapped[Company | None] = relationship(
        foreign_keys=[claimed_company_id],
    )
    reviewed_by: Mapped[User | None] = relationship(foreign_keys=[reviewed_by_user_id])
