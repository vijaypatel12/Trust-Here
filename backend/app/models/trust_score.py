"""Append-only history of computed Smart Offer Trust Scores.

Each recalculation writes a new :class:`TrustScoreHistory` row instead of
updating an existing one, mirroring the append-only pattern used by
``verification_signals``. The latest row is the offer's current score; the
older rows preserve how the score evolved.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.extensions import db
from app.models.mixins import TimestampMixin, uuid_primary_key

if TYPE_CHECKING:
    from app.models.offers import Offer

TRUST_LEVELS = ("low_trust", "medium_trust", "high_trust")


class TrustScoreHistory(TimestampMixin, db.Model):
    """One immutable snapshot of an offer's trust score and its reasons."""

    __tablename__ = "trust_score_history"
    __table_args__ = (
        CheckConstraint(
            "score >= 0 AND score <= 100",
            name="ck_trust_score_history_range",
        ),
        CheckConstraint(
            "level IN ('low_trust', 'medium_trust', 'high_trust')",
            name="ck_trust_score_history_level",
        ),
        CheckConstraint(
            "jsonb_typeof(reasons) = 'array'",
            name="ck_trust_score_history_reasons",
        ),
        CheckConstraint(
            "length(pipeline_version) > 0",
            name="ck_trust_score_history_pipeline",
        ),
        Index("ix_trust_score_history_offer_created", "offer_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = uuid_primary_key()
    offer_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("offers.id", ondelete="RESTRICT"),
        nullable=False,
    )
    score: Mapped[int] = mapped_column(Integer, nullable=False)
    level: Mapped[str] = mapped_column(String(16), nullable=False)
    # ``[{signal, points, explanation}, ...]`` — the transparent breakdown.
    reasons: Mapped[list] = mapped_column(
        JSONB,
        nullable=False,
        server_default=text("'[]'::jsonb"),
    )
    calculated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    pipeline_version: Mapped[str] = mapped_column(String(64), nullable=False)

    offer: Mapped[Offer] = relationship()
