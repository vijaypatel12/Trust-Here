"""Verification engine records.

Three append-only tables back the document verification engine:

* :class:`VerificationSignal` holds the immutable output of one signals run for
  an offer (duplicate matches, suspicious flags, reason codes). Rules write
  these; they never decide the final outcome.
* :class:`VerificationDecision` holds a human decision. Only administrators
  insert these rows, so an offer can never be verified by the rules alone.
* :class:`IssuerConfirmation` is the evidence that an authorized company
  representative confirmed or denied a candidate-uploaded offer.

The workflow status itself lives on ``offer_verifications`` (the four states
"Pending Verification", "Verified", "Rejected", "Expired"), which the engine
appends to. A database trigger keeps all three tables here append-only.
"""

import uuid
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, CheckConstraint, ForeignKey, Index, String, Text, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.extensions import db
from app.models.mixins import TimestampMixin, uuid_primary_key

if TYPE_CHECKING:
    from app.models.identity import Company, User
    from app.models.offers import Offer

DECISION_VALUES = ("verify", "reject", "mark_duplicate", "await_issuer")
DECISION_ACTOR_KINDS = ("rules", "administrator")
CONFIRMATION_RESULTS = ("confirmed", "denied")


class VerificationSignal(TimestampMixin, db.Model):
    """Immutable record of one signals-engine run. One row per run."""

    __tablename__ = "verification_signals"
    __table_args__ = (
        CheckConstraint(
            "jsonb_typeof(exact_hash_matches) = 'array'",
            name="ck_verification_signals_exact_hash",
        ),
        CheckConstraint(
            "jsonb_typeof(similarity_matches) = 'array'",
            name="ck_verification_signals_similarity",
        ),
        CheckConstraint(
            "jsonb_typeof(suspicious_flags) = 'array'",
            name="ck_verification_signals_suspicious",
        ),
        CheckConstraint(
            "jsonb_typeof(reasons) = 'array'",
            name="ck_verification_signals_reasons",
        ),
        CheckConstraint(
            "length(pipeline_version) > 0",
            name="ck_verification_signals_pipeline",
        ),
        Index("ix_verification_signals_offer_created", "offer_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = uuid_primary_key()
    offer_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("offers.id", ondelete="RESTRICT"),
        nullable=False,
    )
    # Offer ids whose stored bytes share this offer's SHA-256.
    exact_hash_matches: Mapped[list] = mapped_column(
        JSONB,
        nullable=False,
        server_default=text("'[]'::jsonb"),
    )
    # Near-duplicate candidates: {offer_id, score, matched_on}.
    similarity_matches: Mapped[list] = mapped_column(
        JSONB,
        nullable=False,
        server_default=text("'[]'::jsonb"),
    )
    # Stable codes for everything the rules consider suspicious.
    suspicious_flags: Mapped[list] = mapped_column(
        JSONB,
        nullable=False,
        server_default=text("'[]'::jsonb"),
    )
    # Every reason code for this run, including non-suspicious ones.
    reasons: Mapped[list] = mapped_column(
        JSONB,
        nullable=False,
        server_default=text("'[]'::jsonb"),
    )
    issuer_confirmed: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        server_default=text("false"),
    )
    # Whether re-reading the stored object reproduced the recorded SHA-256.
    hash_recheck_ok: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        server_default=text("false"),
    )
    pipeline_version: Mapped[str] = mapped_column(String(64), nullable=False)

    offer: Mapped["Offer"] = relationship()


class VerificationDecision(TimestampMixin, db.Model):
    """A human decision on an offer. Only administrators insert these rows."""

    __tablename__ = "verification_decisions"
    __table_args__ = (
        CheckConstraint(
            "decision IN ('verify', 'reject', 'mark_duplicate', 'await_issuer')",
            name="ck_verification_decisions_decision",
        ),
        CheckConstraint(
            "actor_kind IN ('rules', 'administrator')",
            name="ck_verification_decisions_actor_kind",
        ),
        Index("ix_verification_decisions_offer_created", "offer_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = uuid_primary_key()
    offer_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("offers.id", ondelete="RESTRICT"),
        nullable=False,
    )
    decision: Mapped[str] = mapped_column(String(32), nullable=False)
    actor_user_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
    )
    actor_kind: Mapped[str] = mapped_column(
        String(32), nullable=False, default="administrator"
    )
    note: Mapped[str | None] = mapped_column(Text)
    canonical_offer_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("offers.id", ondelete="RESTRICT"),
    )

    offer: Mapped["Offer"] = relationship(foreign_keys=[offer_id])
    actor: Mapped["User | None"] = relationship(foreign_keys=[actor_user_id])
    canonical_offer: Mapped["Offer | None"] = relationship(
        foreign_keys=[canonical_offer_id]
    )


class IssuerConfirmation(TimestampMixin, db.Model):
    """Evidence that a company representative confirmed or denied an offer."""

    __tablename__ = "issuer_confirmations"
    __table_args__ = (
        CheckConstraint(
            "result IN ('confirmed', 'denied')",
            name="ck_issuer_confirmations_result",
        ),
        Index("ix_issuer_confirmations_offer_created", "offer_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = uuid_primary_key()
    offer_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("offers.id", ondelete="RESTRICT"),
        nullable=False,
    )
    company_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("companies.id", ondelete="RESTRICT"),
        nullable=False,
    )
    confirmed_by: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    result: Mapped[str] = mapped_column(String(16), nullable=False)
    note: Mapped[str | None] = mapped_column(Text)

    offer: Mapped["Offer"] = relationship()
    company: Mapped["Company"] = relationship()
    confirmer: Mapped["User"] = relationship(foreign_keys=[confirmed_by])
