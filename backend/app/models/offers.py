"""Offer document model and its append-only verification history."""

import uuid
from datetime import date
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import (
    CheckConstraint,
    Date,
    ForeignKey,
    Index,
    Numeric,
    String,
    Text,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.extensions import db
from app.models.mixins import TimestampMixin, uuid_primary_key

if TYPE_CHECKING:
    from app.models.consent import ConsentRequest
    from app.models.identity import Company, User

OFFER_STATUSES = ("Offered", "Accepted", "Declined", "Withdrawn", "Joined")
VERIFICATION_STATUSES = (
    "Verified",
    "Pending Verification",
    "Rejected",
    "Expired",
)
PAY_PERIODS = ("annual", "monthly")
# Where the document came from. Verification treats these differently: a
# candidate upload needs an issuer confirmation, a company issue does not.
OFFER_SOURCES = ("candidate_upload", "company_issue")

# Loaded only when a caller explicitly undefer()s this group.
COMPENSATION_GROUP = "compensation"


class Offer(TimestampMixin, db.Model):
    """Offer shell plus a private file reference.

    Compensation columns belong to the ``compensation`` deferred group, so a
    normal offer query does not retrieve them.
    """

    __tablename__ = "offers"
    __table_args__ = (
        CheckConstraint(
            "status IN ('Offered', 'Accepted', 'Declined', 'Withdrawn', 'Joined')",
            name="ck_offers_status",
        ),
        CheckConstraint("byte_size > 0", name="ck_offers_byte_size"),
        CheckConstraint(
            "sha256 ~ '^[0-9a-f]{64}$'",
            name="ck_offers_sha256",
        ),
        CheckConstraint(
            "base_amount IS NULL OR base_amount >= 0",
            name="ck_offers_base_amount",
        ),
        CheckConstraint(
            "bonus_amount IS NULL OR bonus_amount >= 0",
            name="ck_offers_bonus_amount",
        ),
        CheckConstraint(
            "pay_period IS NULL OR pay_period IN ('annual', 'monthly')",
            name="ck_offers_pay_period",
        ),
        CheckConstraint(
            "candidate_user_id IS NOT NULL OR company_id IS NOT NULL",
            name="ck_offers_has_party",
        ),
        CheckConstraint(
            "source IN ('candidate_upload', 'company_issue')",
            name="ck_offers_source",
        ),
        Index("ix_offers_candidate_created", "candidate_user_id", "created_at"),
        Index("ix_offers_company_status", "company_id", "status"),
        Index("ix_offers_sha256", "sha256"),
        Index("ix_offers_declared_company", "declared_company_name"),
    )

    id: Mapped[uuid.UUID] = uuid_primary_key()
    candidate_user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
    )
    company_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("companies.id", ondelete="RESTRICT"),
    )
    issued_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
    )
    role_title: Mapped[str] = mapped_column(String(200), nullable=False)
    issued_on: Mapped[date | None] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="Offered")
    source: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="candidate_upload",
        server_default=text("'candidate_upload'"),
    )
    # Names typed by the uploader. They are *claims*, matched against a
    # company for issuer confirmation, never treated as proof on their own.
    declared_company_name: Mapped[str | None] = mapped_column(String(200))
    declared_candidate_name: Mapped[str | None] = mapped_column(String(200))

    storage_key: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    content_type: Mapped[str] = mapped_column(String(127), nullable=False)
    byte_size: Mapped[int] = mapped_column(nullable=False)
    sha256: Mapped[str] = mapped_column(String(64), nullable=False)

    currency: Mapped[str | None] = mapped_column(
        String(3),
        deferred=True,
        deferred_group=COMPENSATION_GROUP,
    )
    base_amount: Mapped[Decimal | None] = mapped_column(
        Numeric(14, 2),
        deferred=True,
        deferred_group=COMPENSATION_GROUP,
    )
    bonus_amount: Mapped[Decimal | None] = mapped_column(
        Numeric(14, 2),
        deferred=True,
        deferred_group=COMPENSATION_GROUP,
    )
    equity_note: Mapped[str | None] = mapped_column(
        Text,
        deferred=True,
        deferred_group=COMPENSATION_GROUP,
    )
    pay_period: Mapped[str | None] = mapped_column(
        String(16),
        deferred=True,
        deferred_group=COMPENSATION_GROUP,
    )

    candidate: Mapped["User | None"] = relationship(
        foreign_keys=[candidate_user_id],
        back_populates="offers_as_candidate",
    )
    company: Mapped["Company | None"] = relationship(back_populates="offers")
    issued_by: Mapped["User | None"] = relationship(foreign_keys=[issued_by_user_id])
    verifications: Mapped[list["OfferVerification"]] = relationship(
        back_populates="offer",
        order_by="OfferVerification.created_at",
    )
    consent_requests: Mapped[list["ConsentRequest"]] = relationship(
        back_populates="offer",
    )


class OfferVerification(TimestampMixin, db.Model):
    """Append-only verification history. A new decision inserts a new row."""

    __tablename__ = "offer_verifications"
    __table_args__ = (
        CheckConstraint(
            "status IN ('Verified', 'Pending Verification', 'Rejected', 'Expired')",
            name="ck_offer_verifications_status",
        ),
        Index("ix_offer_verifications_offer_created", "offer_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = uuid_primary_key()
    offer_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("offers.id", ondelete="RESTRICT"),
        nullable=False,
    )
    status: Mapped[str] = mapped_column(String(32), nullable=False)
    actor_user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
    )
    note: Mapped[str | None] = mapped_column(Text)

    offer: Mapped[Offer] = relationship(back_populates="verifications")
    actor: Mapped["User | None"] = relationship(foreign_keys=[actor_user_id])
