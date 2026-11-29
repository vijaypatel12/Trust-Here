"""Dispatch port and database queue adapter for authorized offer verification."""

from __future__ import annotations

import uuid
from typing import Protocol, runtime_checkable

from app.extensions import db
from app.models.audit import Notification
from app.models.extraction import VerificationSubmission
from app.models.identity import Company, HRProfile, User
from app.models.offers import Offer, OfferVerification


@runtime_checkable
class VerificationDispatcher(Protocol):
    """Port for sending unverified extraction packets to authorized verifiers."""

    def dispatch(
        self,
        *,
        submission: VerificationSubmission,
        offer: Offer,
        actor: User,
    ) -> list[uuid.UUID]:
        """Deliver ``submission`` to authorized reviewers and return notified user ids."""


class DatabaseVerificationDispatcher:
    """Default dispatcher persisting notifications and pending verification history."""

    def dispatch(
        self,
        *,
        submission: VerificationSubmission,
        offer: Offer,
        actor: User,
    ) -> list[uuid.UUID]:
        recipient_ids = self._resolve_authorized_recipients(submission)

        for recipient_id in recipient_ids:
            db.session.add(
                Notification(
                    user_id=recipient_id,
                    event_type="verification.extraction_submitted",
                    title="New Extracted Offer Pending Verification",
                    body=(
                        f"Unverified extracted data for offer {offer.id} "
                        f"requires authorized verification."
                    ),
                )
            )

        db.session.add(
            OfferVerification(
                offer_id=offer.id,
                status="Pending Verification",
                actor_user_id=actor.id,
                note=(
                    f"Extracted data (submission {submission.id}) sent for "
                    f"authorized verification via {submission.target_channel}."
                ),
            )
        )
        return recipient_ids

    @staticmethod
    def _resolve_authorized_recipients(
        submission: VerificationSubmission,
    ) -> list[uuid.UUID]:
        recipients: list[uuid.UUID] = []
        seen: set[uuid.UUID] = set()

        if submission.target_channel in {"admin_queue", "dual_review"}:
            admin_ids = (
                db.session.execute(
                    db.select(User.id).where(
                        User.role == "administrator",
                        User.status == "active",
                    )
                )
                .scalars()
                .all()
            )
            for uid in admin_ids:
                if uid not in seen:
                    seen.add(uid)
                    recipients.append(uid)

        if (
            submission.target_channel in {"company_issuer", "dual_review"}
            and submission.claimed_company_id is not None
        ):
            hr_ids = (
                db.session.execute(
                    db.select(User.id)
                    .join(HRProfile, HRProfile.user_id == User.id)
                    .join(Company, Company.id == HRProfile.company_id)
                    .where(
                        Company.id == submission.claimed_company_id,
                        Company.status == "approved",
                        HRProfile.status == "active",
                        User.status == "active",
                    )
                )
                .scalars()
                .all()
            )
            for uid in hr_ids:
                if uid not in seen:
                    seen.add(uid)
                    recipients.append(uid)

        return recipients
