"""Fraud report, evidence, investigation timeline, blacklist and appeal models."""

import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.extensions import db
from app.models.mixins import TimestampMixin, uuid_primary_key

if TYPE_CHECKING:
    from app.models.identity import User

FRAUD_TARGET_TYPES = ("offer", "company", "user", "document_hash")
FRAUD_CATEGORIES = (
    "forged_document",
    "impersonated_company",
    "duplicate_abuse",
    "other",
)
FRAUD_STATUSES = (
    "submitted",
    "under_review",
    "substantiated",
    "dismissed",
    "insufficient_evidence",
)
BLACKLIST_SUBJECT_TYPES = (
    "document_hash",
    "company",
    "user_account",
    "email_domain",
)
INVESTIGATION_EVENT_TYPES = (
    "report_submitted",
    "evidence_added",
    "investigation_started",
    "finding_recorded",
    "decision_recorded",
    "blacklist_created",
    "blacklist_lifted",
    "appeal_submitted",
    "appeal_decided",
)
APPEAL_STATUSES = ("open", "accepted", "denied")


class FraudReport(TimestampMixin, db.Model):
    """Report of suspected fraud against an offer, company, user or document hash."""

    __tablename__ = "fraud_reports"
    __table_args__ = (
        CheckConstraint(
            "target_type IN ('offer', 'company', 'user', 'document_hash')",
            name="ck_fraud_reports_target_type",
        ),
        CheckConstraint(
            "category IN ('forged_document', 'impersonated_company', 'duplicate_abuse', 'other')",
            name="ck_fraud_reports_category",
        ),
        CheckConstraint(
            "status IN ('submitted', 'under_review', 'substantiated', 'dismissed', "
            "'insufficient_evidence')",
            name="ck_fraud_reports_status",
        ),
        Index("ix_fraud_reports_status_created", "status", "created_at"),
        Index("ix_fraud_reports_reporter", "reporter_id"),
    )

    id: Mapped[uuid.UUID] = uuid_primary_key()
    reporter_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    target_type: Mapped[str] = mapped_column(String(32), nullable=False)
    target_id: Mapped[str] = mapped_column(String(64), nullable=False)
    category: Mapped[str] = mapped_column(String(64), nullable=False)
    narrative: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="submitted")

    assigned_to_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
    )
    investigation_finding: Mapped[str | None] = mapped_column(Text)
    decided_by_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
    )
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    reporter: Mapped["User"] = relationship(foreign_keys=[reporter_id])
    assigned_to: Mapped["User | None"] = relationship(foreign_keys=[assigned_to_id])
    decided_by: Mapped["User | None"] = relationship(foreign_keys=[decided_by_id])
    evidence_items: Mapped[list["Evidence"]] = relationship(
        back_populates="report",
        order_by="Evidence.created_at",
    )
    blacklist_records: Mapped[list["BlacklistRecord"]] = relationship(
        back_populates="fraud_report",
        order_by="BlacklistRecord.created_at",
    )
    investigation_events: Mapped[list["FraudInvestigationEvent"]] = relationship(
        back_populates="report",
        order_by="FraudInvestigationEvent.created_at, FraudInvestigationEvent.id",
    )


class Evidence(TimestampMixin, db.Model):
    """File metadata for a fraud report. Bytes stay in object storage."""

    __tablename__ = "evidence"
    __table_args__ = (
        CheckConstraint("byte_size > 0", name="ck_evidence_byte_size"),
        CheckConstraint("sha256 ~ '^[0-9a-f]{64}$'", name="ck_evidence_sha256"),
        Index("ix_evidence_report", "fraud_report_id"),
        Index("ix_evidence_sha256", "sha256"),
    )

    id: Mapped[uuid.UUID] = uuid_primary_key()
    fraud_report_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("fraud_reports.id", ondelete="RESTRICT"),
        nullable=False,
    )
    uploaded_by: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    storage_key: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    content_type: Mapped[str] = mapped_column(String(127), nullable=False)
    byte_size: Mapped[int] = mapped_column(nullable=False)
    sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)

    report: Mapped[FraudReport] = relationship(back_populates="evidence_items")
    uploader: Mapped["User"] = relationship(foreign_keys=[uploaded_by])


class FraudInvestigationEvent(TimestampMixin, db.Model):
    """Append-only timeline of investigation activity, findings, and decisions."""

    __tablename__ = "fraud_investigation_events"
    __table_args__ = (
        CheckConstraint(
            "event_type IN ('report_submitted', 'evidence_added', 'investigation_started', "
            "'finding_recorded', 'decision_recorded', 'blacklist_created', 'blacklist_lifted', "
            "'appeal_submitted', 'appeal_decided')",
            name="ck_fraud_investigation_events_type",
        ),
        Index("ix_fraud_investigation_events_report", "fraud_report_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = uuid_primary_key()
    fraud_report_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("fraud_reports.id", ondelete="RESTRICT"),
        nullable=False,
    )
    actor_user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    event_type: Mapped[str] = mapped_column(String(40), nullable=False)
    status_from: Mapped[str | None] = mapped_column(String(32))
    status_to: Mapped[str | None] = mapped_column(String(32))
    reason_code: Mapped[str | None] = mapped_column(String(64))
    summary: Mapped[str | None] = mapped_column(Text)
    # Restricted internal notes/findings; omitted from non-admin serializers.
    finding_details: Mapped[str | None] = mapped_column(Text)
    is_sensitive: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default=text("false"),
    )
    metadata_json: Mapped[dict] = mapped_column(
        "metadata",
        JSONB,
        nullable=False,
        server_default=text("'{}'::jsonb"),
    )

    report: Mapped[FraudReport] = relationship(back_populates="investigation_events")
    actor: Mapped["User"] = relationship(foreign_keys=[actor_user_id])


class BlacklistRecord(TimestampMixin, db.Model):
    """Created only from a substantiated report that already has evidence.

    A database trigger rejects inserts that skip that review.
    """

    __tablename__ = "blacklist_records"
    __table_args__ = (
        CheckConstraint(
            "subject_type IN ('document_hash', 'company', 'user_account', 'email_domain')",
            name="ck_blacklist_subject_type",
        ),
        CheckConstraint(
            "lifted_at IS NULL OR lift_reason IS NOT NULL",
            name="ck_blacklist_lift_reason",
        ),
        Index("ix_blacklist_subject", "subject_type", "subject_ref"),
        Index(
            "uq_blacklist_active_subject",
            "subject_type",
            "subject_ref",
            unique=True,
            postgresql_where=text("lifted_at IS NULL"),
        ),
    )

    id: Mapped[uuid.UUID] = uuid_primary_key()
    fraud_report_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("fraud_reports.id", ondelete="RESTRICT"),
        nullable=False,
    )
    subject_type: Mapped[str] = mapped_column(String(32), nullable=False)
    subject_ref: Mapped[str] = mapped_column(String(255), nullable=False)
    reason_code: Mapped[str] = mapped_column(String(64), nullable=False)
    finding: Mapped[str] = mapped_column(Text, nullable=False)
    domain_scope_ack: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default=text("false"),
    )
    decided_by: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    lifted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    lifted_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
    )
    lift_reason: Mapped[str | None] = mapped_column(Text)

    fraud_report: Mapped[FraudReport] = relationship(back_populates="blacklist_records")
    decider: Mapped["User"] = relationship(foreign_keys=[decided_by])
    lifter: Mapped["User | None"] = relationship(foreign_keys=[lifted_by])
    appeals: Mapped[list["BlacklistAppeal"]] = relationship(
        back_populates="blacklist_record",
        order_by="BlacklistAppeal.created_at",
    )


class BlacklistAppeal(TimestampMixin, db.Model):
    """Formal appeal against a blacklist decision by an affected party."""

    __tablename__ = "blacklist_appeals"
    __table_args__ = (
        CheckConstraint(
            "status IN ('open', 'accepted', 'denied')",
            name="ck_blacklist_appeals_status",
        ),
        Index("ix_blacklist_appeals_record", "blacklist_record_id", "created_at"),
        Index("ix_blacklist_appeals_appellant", "appellant_id"),
    )

    id: Mapped[uuid.UUID] = uuid_primary_key()
    blacklist_record_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("blacklist_records.id", ondelete="RESTRICT"),
        nullable=False,
    )
    appellant_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    statement: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="open")
    decided_by_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
    )
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    decision_note: Mapped[str | None] = mapped_column(Text)

    blacklist_record: Mapped[BlacklistRecord] = relationship(back_populates="appeals")
    appellant: Mapped["User"] = relationship(foreign_keys=[appellant_id])
    decided_by: Mapped["User | None"] = relationship(foreign_keys=[decided_by_id])
