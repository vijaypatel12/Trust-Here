"""Blacklist governance and appeals service.

Enforces strict evidence-backed, admin-gated blacklisting:
1. Only administrators can create or lift blacklist entries.
2. Blacklisting requires a ``substantiated`` FraudReport WITH documented
   supporting ``Evidence`` (>= 1 row).
3. Subject reference must correspond to the fraud report's target/evidence.
4. Domain blacklisting forbids public mailbox domains and requires explicit
   ``domain_scope_ack=True``.
5. Affected parties may appeal; accepting an appeal atomically lifts the
   blacklist record and restores entity status if no other active record remains.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy.exc import IntegrityError

from app.audit import record
from app.errors import APIError
from app.extensions import db
from app.models.audit import Notification
from app.models.fraud import (
    BlacklistAppeal,
    BlacklistRecord,
    Evidence,
    FraudReport,
)
from app.models.identity import Company, User
from app.models.offers import Offer
from app.models.tokens import RefreshToken
from app.modules._time import iso, utc_now
from app.modules.fraud.service import append_investigation_event, notify_active_admins
from app.security.rbac import ADMIN_ROLE

PUBLIC_MAILBOX_DOMAINS = frozenset(
    {
        "gmail.com",
        "googlemail.com",
        "outlook.com",
        "hotmail.com",
        "live.com",
        "msn.com",
        "yahoo.com",
        "yahoo.co.in",
        "icloud.com",
        "me.com",
        "protonmail.com",
        "proton.me",
        "aol.com",
        "mail.com",
    }
)


def _require_entry(entry_id: uuid.UUID) -> BlacklistRecord:
    """Return the blacklist record with ``entry_id`` or raise a 404."""
    entry = db.session.get(BlacklistRecord, entry_id)
    if entry is None:
        raise APIError("not_found", "Blacklist record not found.", 404)
    return entry


def _subject_matches_document_hash(
    report: FraudReport, subject_type: str, subject_ref: str
) -> bool:
    """Return whether the subject is exactly the reported document hash."""
    return subject_type == "document_hash" and subject_ref == report.target_id.lower()


def _subject_matches_company(report: FraudReport, subject_type: str, subject_ref: str) -> bool:
    """Return whether the subject is the reported company or its email domain."""
    if subject_type == "company":
        return subject_ref == report.target_id
    if subject_type == "email_domain":
        company = db.session.get(Company, uuid.UUID(report.target_id))
        return company is not None and subject_ref == company.email_domain.lower()
    return False


def _subject_matches_user(report: FraudReport, subject_type: str, subject_ref: str) -> bool:
    """Return whether the subject is the reported user's account."""
    return subject_type == "user_account" and subject_ref == report.target_id


def _subject_matches_offer(report: FraudReport, subject_type: str, subject_ref: str) -> bool:
    """Return whether the subject is the reported offer's document or a linked party.

    The linked parties are the offer's company, that company's email domain and
    the candidate the offer belongs to.
    """
    offer = db.session.get(Offer, uuid.UUID(report.target_id))
    if offer is None:
        raise APIError("not_found", "Linked offer not found.", 404)
    if subject_type == "document_hash":
        return subject_ref == offer.sha256.lower()
    if subject_type == "company":
        return offer.company_id is not None and subject_ref == str(offer.company_id)
    if subject_type == "user_account":
        return (
            offer.candidate_user_id is not None and subject_ref == str(offer.candidate_user_id)
        )
    if subject_type == "email_domain" and offer.company_id is not None:
        company = db.session.get(Company, offer.company_id)
        return company is not None and subject_ref == company.email_domain.lower()
    return False


# Per report target type: how to match a blacklist subject against it, and how
# the mismatch error describes that target.
_SUBJECT_MATCHERS = {
    "document_hash": (_subject_matches_document_hash, "the reported document_hash"),
    "company": (_subject_matches_company, "the reported company"),
    "user": (_subject_matches_user, "the reported user"),
    "offer": (_subject_matches_offer, "the reported offer or linked party"),
}


def _verify_subject_matches_report(
    report: FraudReport,
    *,
    subject_type: str,
    subject_ref: str,
) -> None:
    """Guard against attaching unrelated targets to a substantiated report."""
    matcher = _SUBJECT_MATCHERS.get(report.target_type)
    if matcher is None:
        return
    matches, target_description = matcher
    if not matches(report, subject_type, subject_ref):
        raise APIError(
            "subject_mismatch",
            f"Blacklist subject does not match {target_description}.",
            422,
            {"subject_ref": "does not match report target"},
        )


def _apply_blacklist_enforcement(
    *,
    subject_type: str,
    subject_ref: str,
    now: datetime,
) -> None:
    """Suspend the blacklisted company, or the user account and its live sessions.

    Document-hash and email-domain subjects have no entity status to change.
    """
    if subject_type == "company":
        company = db.session.get(Company, uuid.UUID(subject_ref))
        if company is not None:
            company.status = "suspended"
    elif subject_type == "user_account":
        user = db.session.get(User, uuid.UUID(subject_ref))
        if user is not None:
            user.status = "suspended"
            active_tokens = (
                db.session.execute(
                    db.select(RefreshToken).where(
                        RefreshToken.user_id == user.id,
                        RefreshToken.revoked_at.is_(None),
                    )
                )
                .scalars()
                .all()
            )
            for token in active_tokens:
                token.revoked_at = now


def _maybe_restore_entity_after_lift(
    *,
    subject_type: str,
    subject_ref: str,
    lifted_entry_id: uuid.UUID,
) -> None:
    """Restore company or user status only if no other active entry remains."""
    other_active = db.session.execute(
        db.select(BlacklistRecord.id).where(
            BlacklistRecord.subject_type == subject_type,
            BlacklistRecord.subject_ref == subject_ref,
            BlacklistRecord.id != lifted_entry_id,
            BlacklistRecord.lifted_at.is_(None),
        )
    ).first()
    if other_active is not None:
        return

    if subject_type == "company":
        company = db.session.get(Company, uuid.UUID(subject_ref))
        if company is not None and company.status == "suspended":
            company.status = "approved"
    elif subject_type == "user_account":
        user = db.session.get(User, uuid.UUID(subject_ref))
        if user is not None and user.status == "suspended":
            user.status = "active"


def _deny_blacklist_create(
    admin: User, metadata: dict[str, Any], *, report: FraudReport | None = None
) -> None:
    """Audit a refused attempt to create a blacklist entry."""
    record(
        "blacklist.create",
        "deny",
        actor_user_id=admin.id,
        resource_type="blacklist" if report is None else "fraud_report",
        resource_id=None if report is None else report.id,
        metadata=metadata,
    )


def _require_blacklistable_report(admin: User, fraud_report_id: uuid.UUID) -> FraudReport:
    """Return the fraud report if it can back a blacklist entry.

    The report must be ``substantiated`` and carry at least one evidence
    document; either shortfall is audited and raised as a 409.
    """
    report = db.session.get(FraudReport, fraud_report_id)
    if report is None:
        raise APIError("not_found", "Fraud report not found.", 404)

    if report.status != "substantiated":
        _deny_blacklist_create(
            admin,
            {"reason": "report_not_substantiated", "status": report.status},
            report=report,
        )
        raise APIError(
            "report_not_substantiated",
            "A blacklist record requires a substantiated fraud report.",
            409,
            {"status": report.status},
        )

    evidence_count = len(
        db.session.execute(
            db.select(Evidence.id).where(Evidence.fraud_report_id == report.id)
        )
        .scalars()
        .all()
    )
    if evidence_count < 1:
        _deny_blacklist_create(admin, {"reason": "evidence_required"}, report=report)
        raise APIError(
            "evidence_required",
            "A blacklist record requires at least one supporting evidence document.",
            409,
        )
    return report


def _verify_domain_scope(subject_ref: str, *, domain_scope_ack: bool) -> None:
    """Refuse shared mailbox domains and unacknowledged whole-domain blacklisting."""
    if subject_ref in PUBLIC_MAILBOX_DOMAINS:
        raise APIError(
            "public_mailbox_domain",
            f"Cannot blacklist shared public mailbox domain '{subject_ref}'.",
            422,
            {"subject_ref": "public mailbox domains are excluded"},
        )
    if not domain_scope_ack:
        raise APIError(
            "domain_ack_required",
            "Blacklisting an entire email domain requires domain_scope_ack=true.",
            422,
            {"domain_scope_ack": "must be true for email_domain"},
        )


def _already_blacklisted() -> APIError:
    """Build the 409 raised when the subject already has an active entry."""
    return APIError(
        "already_blacklisted",
        "An active blacklist entry already exists for this subject.",
        409,
    )


def create_blacklist_entry(  # noqa: PLR0913 - keyword-only; one argument per validated field
    *,
    admin: User,
    fraud_report_id: uuid.UUID,
    subject_type: str,
    subject_ref: str,
    reason_code: str,
    finding: str,
    domain_scope_ack: bool = False,
) -> BlacklistRecord:
    """Create a blacklist record only after evidence + substantiated admin review.

    Creating the record also enforces it (suspending the company or user) and
    appends a sensitive event to the backing report's investigation history.
    """
    if admin.role != ADMIN_ROLE:
        _deny_blacklist_create(admin, {"reason": "not_administrator"})
        raise APIError("forbidden", "Only administrators may manage the blacklist.", 403)

    report = _require_blacklistable_report(admin, fraud_report_id)

    if subject_type == "email_domain":
        _verify_domain_scope(subject_ref, domain_scope_ack=domain_scope_ack)

    _verify_subject_matches_report(
        report,
        subject_type=subject_type,
        subject_ref=subject_ref,
    )

    existing = db.session.execute(
        db.select(BlacklistRecord.id).where(
            BlacklistRecord.subject_type == subject_type,
            BlacklistRecord.subject_ref == subject_ref,
            BlacklistRecord.lifted_at.is_(None),
        )
    ).first()
    if existing is not None:
        raise _already_blacklisted()

    now = utc_now()
    entry = BlacklistRecord(
        fraud_report_id=report.id,
        subject_type=subject_type,
        subject_ref=subject_ref,
        reason_code=reason_code,
        finding=finding,
        domain_scope_ack=domain_scope_ack,
        decided_by=admin.id,
    )
    db.session.add(entry)
    try:
        db.session.flush()
    except IntegrityError:
        db.session.rollback()
        raise _already_blacklisted() from None

    _apply_blacklist_enforcement(subject_type=subject_type, subject_ref=subject_ref, now=now)

    append_investigation_event(
        report=report,
        actor_user_id=admin.id,
        event_type="blacklist_created",
        reason_code=reason_code,
        summary=f"Created blacklist entry for {subject_type} ({subject_ref}).",
        finding_details=finding,
        is_sensitive=True,
        metadata={
            "blacklist_record_id": str(entry.id),
            "subject_type": subject_type,
            "subject_ref": subject_ref,
        },
    )
    db.session.commit()

    record(
        "blacklist.create",
        "allow",
        actor_user_id=admin.id,
        resource_type="blacklist",
        resource_id=entry.id,
        metadata={
            "fraud_report_id": str(report.id),
            "subject_type": subject_type,
            "reason_code": reason_code,
        },
    )
    return entry


def lift_blacklist_entry(
    *,
    entry_id: uuid.UUID,
    admin: User,
    lift_reason: str,
) -> BlacklistRecord:
    """Lift an active blacklist entry while keeping the full historical record."""
    if admin.role != ADMIN_ROLE:
        raise APIError("forbidden", "Only administrators may lift blacklist entries.", 403)

    entry = _require_entry(entry_id)

    if entry.lifted_at is not None:
        raise APIError(
            "invalid_state",
            "This blacklist entry has already been lifted.",
            409,
        )

    entry.lifted_at = utc_now()
    entry.lifted_by = admin.id
    entry.lift_reason = lift_reason

    _maybe_restore_entity_after_lift(
        subject_type=entry.subject_type,
        subject_ref=entry.subject_ref,
        lifted_entry_id=entry.id,
    )

    append_investigation_event(
        report=entry.fraud_report,
        actor_user_id=admin.id,
        event_type="blacklist_lifted",
        reason_code=entry.reason_code,
        summary=f"Blacklist entry {entry.id} lifted by administrator.",
        finding_details=lift_reason,
        is_sensitive=True,
        metadata={"blacklist_record_id": str(entry.id)},
    )
    db.session.commit()

    record(
        "blacklist.lift",
        "allow",
        actor_user_id=admin.id,
        resource_type="blacklist",
        resource_id=entry.id,
        metadata={"subject_type": entry.subject_type},
    )
    return entry


def is_user_affected_by_blacklist(entry: BlacklistRecord, user: User) -> bool:
    """Return True if ``user`` is the subject or a rep of the blacklisted entity."""
    if user.role == ADMIN_ROLE:
        return True
    if entry.subject_type == "user_account":
        return entry.subject_ref == str(user.id)
    if entry.subject_type == "company":
        hr_profile = getattr(user, "hr_profile", None)
        return (
            hr_profile is not None
            and hr_profile.status != "revoked"
            and str(hr_profile.company_id) == entry.subject_ref
        )
    if entry.subject_type == "email_domain":
        hr_profile = getattr(user, "hr_profile", None)
        return (
            hr_profile is not None
            and hr_profile.status != "revoked"
            and hr_profile.company is not None
            and hr_profile.company.email_domain.lower() == entry.subject_ref.lower()
        )
    if entry.subject_type == "document_hash":
        owned = db.session.execute(
            db.select(Offer.id).where(
                Offer.candidate_user_id == user.id,
                Offer.sha256 == entry.subject_ref.lower(),
            )
        ).first()
        return owned is not None
    return False


def _create_appeal_record(
    *,
    entry: BlacklistRecord,
    appellant: User,
    statement: str,
) -> BlacklistAppeal:
    """Persist an appeal against an active entry, notify administrators and audit it.

    Shared by both appeal entry points once the appellant has been identified
    and confirmed to be an affected party.
    """
    if entry.lifted_at is not None:
        raise APIError(
            "invalid_state",
            "Cannot file an appeal for a blacklist entry that has already been lifted.",
            409,
        )

    existing_open = db.session.execute(
        db.select(BlacklistAppeal.id).where(
            BlacklistAppeal.blacklist_record_id == entry.id,
            BlacklistAppeal.appellant_id == appellant.id,
            BlacklistAppeal.status == "open",
        )
    ).first()
    if existing_open is not None:
        raise APIError(
            "appeal_already_open",
            "An open appeal from you already exists for this blacklist record.",
            409,
        )

    appeal = BlacklistAppeal(
        blacklist_record_id=entry.id,
        appellant_id=appellant.id,
        statement=statement,
        status="open",
    )
    db.session.add(appeal)
    db.session.flush()

    append_investigation_event(
        report=entry.fraud_report,
        actor_user_id=appellant.id,
        event_type="appeal_submitted",
        summary=f"Appeal {appeal.id} submitted against blacklist record {entry.id}.",
        is_sensitive=False,
        metadata={"appeal_id": str(appeal.id), "blacklist_record_id": str(entry.id)},
    )

    notify_active_admins(
        "blacklist.appeal_submitted",
        "New Blacklist Appeal Filed",
        f"Appeal {appeal.id} was filed for blacklist record {entry.id}.",
    )
    db.session.commit()

    record(
        "blacklist_appeal.submit",
        "allow",
        actor_user_id=appellant.id,
        resource_type="blacklist_appeal",
        resource_id=appeal.id,
        metadata={"blacklist_record_id": str(entry.id)},
    )
    return appeal


def submit_appeal(
    *,
    entry_id: uuid.UUID,
    appellant: User,
    statement: str,
) -> BlacklistAppeal:
    """File an appeal on behalf of an authenticated affected party.

    A caller the entry does not affect gets an audited 404, so blacklist ids
    cannot be probed.
    """
    entry = _require_entry(entry_id)

    if not is_user_affected_by_blacklist(entry, appellant):
        record(
            "blacklist_appeal.submit",
            "deny",
            actor_user_id=appellant.id,
            resource_type="blacklist",
            resource_id=entry.id,
            metadata={"reason": "not_affected_party"},
        )
        raise APIError("not_found", "Blacklist record not found.", 404)

    return _create_appeal_record(entry=entry, appellant=appellant, statement=statement)


def submit_suspended_user_appeal(
    *,
    entry_id: uuid.UUID,
    email: str,
    password: str,
    statement: str,
) -> BlacklistAppeal:
    """Allow a suspended user to file an appeal using verified account credentials."""
    user = db.session.execute(db.select(User).where(User.email == email)).scalar_one_or_none()
    if user is None or not user.check_password(password):
        raise APIError("invalid_credentials", "Invalid email or password.", 401)

    entry = db.session.get(BlacklistRecord, entry_id)
    if entry is None or not is_user_affected_by_blacklist(entry, user):
        raise APIError("not_found", "Blacklist record not found.", 404)

    return _create_appeal_record(entry=entry, appellant=user, statement=statement)


def decide_appeal(
    *,
    appeal_id: uuid.UUID,
    admin: User,
    decision: str,
    decision_note: str,
) -> BlacklistAppeal:
    """Accept or deny a blacklist appeal. Accepting lifts the entry atomically."""
    if admin.role != ADMIN_ROLE:
        raise APIError("forbidden", "Only administrators may decide appeals.", 403)

    appeal = db.session.get(BlacklistAppeal, appeal_id)
    if appeal is None:
        raise APIError("not_found", "Appeal not found.", 404)

    if appeal.status != "open":
        raise APIError("invalid_state", "This appeal has already been decided.", 409)

    now = utc_now()
    appeal.status = decision
    appeal.decided_by_id = admin.id
    appeal.decided_at = now
    appeal.decision_note = decision_note

    entry = appeal.blacklist_record
    if decision == "accepted" and entry.lifted_at is None:
        entry.lifted_at = now
        entry.lifted_by = admin.id
        entry.lift_reason = f"Appeal accepted: {decision_note}"
        _maybe_restore_entity_after_lift(
            subject_type=entry.subject_type,
            subject_ref=entry.subject_ref,
            lifted_entry_id=entry.id,
        )

    append_investigation_event(
        report=entry.fraud_report,
        actor_user_id=admin.id,
        event_type="appeal_decided",
        reason_code=entry.reason_code,
        summary=f"Appeal {appeal.id} {decision} by administrator.",
        finding_details=decision_note,
        is_sensitive=True,
        metadata={
            "appeal_id": str(appeal.id),
            "blacklist_record_id": str(entry.id),
            "decision": decision,
        },
    )

    db.session.add(
        Notification(
            user_id=appeal.appellant_id,
            event_type=f"blacklist.appeal_{decision}",
            title="Blacklist Appeal Decision",
            body=f"Your appeal {appeal.id} was {decision}.",
        )
    )
    db.session.commit()

    record(
        "blacklist_appeal.decision",
        "allow",
        actor_user_id=admin.id,
        resource_type="blacklist_appeal",
        resource_id=appeal.id,
        metadata={"decision": decision, "blacklist_record_id": str(entry.id)},
    )
    return appeal


def serialize_appeal(appeal: BlacklistAppeal) -> dict[str, Any]:
    """Return the JSON-ready representation of a blacklist appeal."""
    return {
        "id": str(appeal.id),
        "blacklist_record_id": str(appeal.blacklist_record_id),
        "appellant_id": str(appeal.appellant_id),
        "statement": appeal.statement,
        "status": appeal.status,
        "decided_by_id": str(appeal.decided_by_id) if appeal.decided_by_id else None,
        "decided_at": iso(appeal.decided_at),
        "decision_note": appeal.decision_note,
        "created_at": iso(appeal.created_at),
        "updated_at": iso(appeal.updated_at),
    }


def serialize_blacklist_entry(
    entry: BlacklistRecord,
    *,
    admin: bool,
    detail: bool = False,
) -> dict[str, Any]:
    """Return the JSON-ready representation of a blacklist entry.

    ``admin`` adds the governance fields (backing report, deciding and lifting
    administrators, evidence count); ``detail`` adds the entry's appeals.
    """
    data: dict[str, Any] = {
        "id": str(entry.id),
        "subject_type": entry.subject_type,
        "subject_ref": entry.subject_ref,
        "reason_code": entry.reason_code,
        "finding": entry.finding,
        "active": entry.lifted_at is None,
        "lifted_at": iso(entry.lifted_at),
        "lift_reason": entry.lift_reason,
        "created_at": iso(entry.created_at),
        "updated_at": iso(entry.updated_at),
    }
    if admin:
        data["fraud_report_id"] = str(entry.fraud_report_id)
        data["domain_scope_ack"] = entry.domain_scope_ack
        data["decided_by"] = str(entry.decided_by)
        data["lifted_by"] = str(entry.lifted_by) if entry.lifted_by else None
        data["evidence_count"] = len(entry.fraud_report.evidence_items) if entry.fraud_report else 0
    if detail:
        data["appeals"] = [serialize_appeal(a) for a in entry.appeals]
    return data
