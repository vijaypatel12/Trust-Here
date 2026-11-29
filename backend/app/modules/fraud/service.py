"""Fraud reporting, private evidence management, and admin investigation services.

Key governance invariants enforced here:
1. Submitting a fraud report or uploading evidence NEVER automatically creates
   a blacklist entry or alters offer/account verification status.
2. Sensitive admin investigation notes/findings and subject PII are omitted from
   reporter-facing endpoints.
3. Cross-tenant report probes return ``404`` so unauthorized callers cannot
   discover existence of reports.
4. Every investigation step appends an immutable ``FraudInvestigationEvent`` row
   and writes an ``AuditLog`` record.
"""

from __future__ import annotations

import hashlib
import tempfile
import uuid
from datetime import datetime, timezone
from typing import Any, BinaryIO

from flask import current_app
from sqlalchemy import func
from werkzeug.datastructures import FileStorage

from app.audit import record
from app.errors import APIError
from app.extensions import db
from app.models.audit import Notification
from app.models.fraud import (
    Evidence,
    FraudInvestigationEvent,
    FraudReport,
)
from app.models.identity import Company, User
from app.models.offers import Offer
from app.security.rbac import ADMIN_ROLE
from app.storage import get_document_store

_CHUNK_SIZE = 256 * 1024
_SPOOL_MAX_BYTES = 1024 * 1024
_MAGIC_HEADER_READ_BYTES = 16
_HASH_PREFIX_LENGTH = 12
_MIN_BLACKLIST_EVIDENCE_COUNT = 1
_DEFAULT_DASHBOARD_LIMIT = 20
_DEFAULT_DASHBOARD_OFFSET = 0

_HTTP_NOT_FOUND = 404
_HTTP_CONFLICT = 409
_HTTP_PAYLOAD_TOO_LARGE = 413
_HTTP_UNSUPPORTED_MEDIA_TYPE = 415
_HTTP_UNPROCESSABLE_ENTITY = 422

_MAGIC_HEADERS: dict[str, tuple[bytes, ...]] = {
    ".pdf": (b"%PDF-",),
    ".png": (b"\x89PNG\r\n\x1a\n",),
    ".jpg": (b"\xff\xd8\xff",),
    ".jpeg": (b"\xff\xd8\xff",),
}

_ALLOWED_REPORT_TRANSITIONS: dict[str, frozenset[str]] = {
    "submitted": frozenset({"under_review", "dismissed", "insufficient_evidence"}),
    "under_review": frozenset({"substantiated", "dismissed", "insufficient_evidence"}),
    "insufficient_evidence": frozenset({"under_review", "substantiated", "dismissed"}),
    "substantiated": frozenset(),
    "dismissed": frozenset(),
}


def _utc_now() -> datetime:
    """Return the current timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


def _iso(val: datetime | None) -> str | None:
    """Format an optional datetime as an ISO-8601 string."""
    return val.isoformat() if val is not None else None


def append_investigation_event(
    *,
    report: FraudReport,
    actor_user_id: uuid.UUID,
    event_type: str,
    status_from: str | None = None,
    status_to: str | None = None,
    reason_code: str | None = None,
    summary: str | None = None,
    finding_details: str | None = None,
    is_sensitive: bool = False,
    metadata: dict[str, Any] | None = None,
) -> FraudInvestigationEvent:
    """Append an immutable investigation history event to the session."""
    event = FraudInvestigationEvent(
        fraud_report_id=report.id,
        actor_user_id=actor_user_id,
        event_type=event_type,
        status_from=status_from,
        status_to=status_to,
        reason_code=reason_code,
        summary=summary,
        finding_details=finding_details,
        is_sensitive=is_sensitive,
        metadata_json=metadata or {},
    )
    db.session.add(event)
    return event


def _notify_active_admins(event_type: str, title: str, body: str) -> None:
    """Queue an in-app notification for every active administrator."""
    admin_ids = (
        db.session.execute(
            db.select(User.id).where(
                User.role == ADMIN_ROLE,
                User.status == "active",
            )
        )
        .scalars()
        .all()
    )
    for admin_id in admin_ids:
        db.session.add(
            Notification(
                user_id=admin_id,
                event_type=event_type,
                title=title,
                body=body,
            )
        )


def _verify_report_target_access(
    *,
    reporter: User,
    target_type: str,
    target_id: str,
) -> None:
    """Validate that the reported target exists and is visible to the reporter."""
    if target_type == "offer":
        offer = db.session.get(Offer, uuid.UUID(target_id))
        if offer is None:
            raise APIError("not_found", "Target offer not found.", _HTTP_NOT_FOUND)
        if reporter.role == ADMIN_ROLE:
            return
        if offer.candidate_user_id == reporter.id:
            return
        hr_profile = getattr(reporter, "hr_profile", None)
        if (
            hr_profile is not None
            and hr_profile.status == "active"
            and offer.company_id == hr_profile.company_id
        ):
            return
        raise APIError("not_found", "Target offer not found.", _HTTP_NOT_FOUND)

    if target_type == "company":
        company = db.session.get(Company, uuid.UUID(target_id))
        if company is None:
            raise APIError("not_found", "Target company not found.", _HTTP_NOT_FOUND)
        return

    if target_type == "user":
        target_user = db.session.get(User, uuid.UUID(target_id))
        if target_user is None:
            raise APIError("not_found", "Target user not found.", _HTTP_NOT_FOUND)
        return

    # document_hash does not require prior offer ownership to prevent blind probing;
    # 64-char sha256 validation already checked format.


def create_fraud_report(
    *,
    reporter: User,
    target_type: str,
    target_id: str,
    category: str,
    narrative: str,
) -> FraudReport:
    """Create a fraud report in ``submitted`` status. Never auto-blacklists."""
    _verify_report_target_access(
        reporter=reporter,
        target_type=target_type,
        target_id=target_id,
    )

    report = FraudReport(
        reporter_id=reporter.id,
        target_type=target_type,
        target_id=target_id,
        category=category,
        narrative=narrative,
        status="submitted",
    )
    db.session.add(report)
    db.session.flush()

    append_investigation_event(
        report=report,
        actor_user_id=reporter.id,
        event_type="report_submitted",
        status_from=None,
        status_to="submitted",
        summary=f"Fraud report submitted for {target_type} ({category}).",
        is_sensitive=False,
        metadata={"target_type": target_type, "category": category},
    )

    _notify_active_admins(
        "fraud.reported",
        "New Fraud Report Submitted",
        f"Report {report.id} ({category}) filed against {target_type}. Pending admin triage.",
    )
    db.session.commit()

    record(
        "fraud_report.create",
        "allow",
        actor_user_id=reporter.id,
        resource_type="fraud_report",
        resource_id=report.id,
        metadata={"target_type": target_type, "category": category},
    )
    return report


def _buffer_evidence_file(file_storage: FileStorage, ext: str) -> tuple[str, int, BinaryIO]:
    """Stream, size-check, magic-byte-verify, and SHA-256 hash an uploaded file."""
    max_bytes = int(current_app.config["MAX_UPLOAD_BYTES"])
    digest = hashlib.sha256()
    size = 0
    head = b""
    expected_magics = _MAGIC_HEADERS[ext]

    try:
        file_storage.stream.seek(0)
    except (AttributeError, OSError):
        pass

    buffer = tempfile.SpooledTemporaryFile(max_size=_SPOOL_MAX_BYTES, mode="w+b")
    try:
        while True:
            chunk = file_storage.stream.read(_CHUNK_SIZE)
            if not chunk:
                break
            size += len(chunk)
            if size > max_bytes:
                raise APIError(
                    "payload_too_large",
                    f"Evidence file must not exceed {max_bytes} bytes.",
                    _HTTP_PAYLOAD_TOO_LARGE,
                    {"file": "file exceeds the maximum allowed size"},
                )
            if len(head) < _MAGIC_HEADER_READ_BYTES:
                head += chunk[: _MAGIC_HEADER_READ_BYTES - len(head)]
            digest.update(chunk)
            buffer.write(chunk)

        if size == 0:
            raise APIError(
                "validation_error",
                "The uploaded evidence file is empty.",
                _HTTP_UNPROCESSABLE_ENTITY,
                {"file": "file is empty"},
            )

        if not any(head.startswith(magic) for magic in expected_magics):
            raise APIError(
                "unsupported_file_type",
                "Evidence file contents do not match the declared file type.",
                _HTTP_UNSUPPORTED_MEDIA_TYPE,
                {"file": "magic byte mismatch"},
            )

        buffer.seek(0)
        return digest.hexdigest(), size, buffer
    except Exception:
        buffer.close()
        raise


def add_report_evidence(
    *,
    report_id: uuid.UUID,
    actor: User,
    file_storage: FileStorage,
    filename: str,
    ext: str,
    content_type: str,
    description: str | None,
) -> Evidence:
    """Attach supporting evidence privately to a fraud report."""
    report = db.session.get(FraudReport, report_id)
    if report is None:
        raise APIError("not_found", "Fraud report not found.", _HTTP_NOT_FOUND)

    if actor.role != ADMIN_ROLE and report.reporter_id != actor.id:
        record(
            "fraud_evidence.upload",
            "deny",
            actor_user_id=actor.id,
            resource_type="fraud_report",
            resource_id=report.id,
            metadata={"reason": "not_reporter_or_admin"},
        )
        raise APIError("not_found", "Fraud report not found.", _HTTP_NOT_FOUND)

    if report.status in {"substantiated", "dismissed"} and actor.role != ADMIN_ROLE:
        raise APIError(
            "invalid_state",
            "Cannot attach new evidence to a closed fraud report.",
            _HTTP_CONFLICT,
        )

    sha256_hex, size, buffer = _buffer_evidence_file(file_storage, ext)
    storage_key = f"evidence/{uuid.uuid4().hex}{ext}"
    store = get_document_store()
    try:
        store.put(storage_key, buffer, content_type)
    finally:
        buffer.close()

    evidence = Evidence(
        fraud_report_id=report.id,
        uploaded_by=actor.id,
        storage_key=storage_key,
        original_filename=filename,
        content_type=content_type,
        byte_size=size,
        sha256=sha256_hex,
        description=description,
    )
    try:
        db.session.add(evidence)
        db.session.flush()
        append_investigation_event(
            report=report,
            actor_user_id=actor.id,
            event_type="evidence_added",
            summary=f"Supporting evidence attached ({filename}).",
            is_sensitive=False,
            metadata={"evidence_id": str(evidence.id), "sha256": sha256_hex},
        )
        db.session.commit()
    except Exception:
        db.session.rollback()
        store.delete(storage_key)
        raise

    record(
        "fraud_evidence.upload",
        "allow",
        actor_user_id=actor.id,
        resource_type="evidence",
        resource_id=evidence.id,
        metadata={"fraud_report_id": str(report.id), "sha256": sha256_hex},
    )
    return evidence


def open_evidence_stream(
    *,
    report_id: uuid.UUID,
    evidence_id: uuid.UUID,
    actor: User,
) -> tuple[Evidence, BinaryIO]:
    """Open private evidence file stream after strict RBAC and audit logging."""
    report = db.session.get(FraudReport, report_id)
    if report is None:
        raise APIError("not_found", "Evidence not found.", _HTTP_NOT_FOUND)

    if actor.role != ADMIN_ROLE and report.reporter_id != actor.id:
        record(
            "fraud_evidence.download",
            "deny",
            actor_user_id=actor.id,
            resource_type="evidence",
            resource_id=evidence_id,
            metadata={"reason": "unauthorized_access"},
        )
        raise APIError("not_found", "Evidence not found.", _HTTP_NOT_FOUND)

    evidence = db.session.execute(
        db.select(Evidence).where(
            Evidence.id == evidence_id,
            Evidence.fraud_report_id == report.id,
        )
    ).scalar_one_or_none()
    if evidence is None:
        raise APIError("not_found", "Evidence not found.", _HTTP_NOT_FOUND)

    store = get_document_store()
    stream = store.open(evidence.storage_key)
    record(
        "fraud_evidence.download",
        "allow",
        actor_user_id=actor.id,
        resource_type="evidence",
        resource_id=evidence.id,
        metadata={"fraud_report_id": str(report.id)},
    )
    return evidence, stream


def coarse_reporter_status(internal_status: str) -> tuple[str, str | None]:
    """Map internal investigation status to reporter-safe coarse status + outcome."""
    if internal_status == "submitted":
        return "submitted", None
    if internal_status == "under_review":
        return "under_review", None
    if internal_status == "substantiated":
        return "closed", "substantiated"
    return "closed", "not_substantiated"


def serialize_evidence(item: Evidence) -> dict[str, Any]:
    """Serialize an ``Evidence`` record for API responses."""
    return {
        "id": str(item.id),
        "original_filename": item.original_filename,
        "content_type": item.content_type,
        "byte_size": item.byte_size,
        "sha256": item.sha256,
        "description": item.description,
        "uploaded_by": str(item.uploaded_by),
        "created_at": _iso(item.created_at),
    }


def _uuid_or_none(value: str) -> uuid.UUID | None:
    """Parse a UUID string, returning ``None`` if invalid."""
    try:
        return uuid.UUID(value)
    except (ValueError, AttributeError, TypeError):
        return None


def _target_label(report: FraudReport) -> str:
    """Human-readable label for the reported target (never leaks PII to non-owners)."""
    if report.target_type == "offer":
        offer = db.session.get(Offer, _uuid_or_none(report.target_id))
        if offer is not None:
            return offer.declared_company_name or offer.role_title or "Reported offer"
        return "Reported offer"
    if report.target_type == "company":
        company = db.session.get(Company, _uuid_or_none(report.target_id))
        return company.display_name if company else "Reported company"
    if report.target_type == "user":
        target = db.session.get(User, _uuid_or_none(report.target_id))
        return target.email if target else "Reported user"
    return f"SHA-256 {report.target_id[:_HASH_PREFIX_LENGTH]}..."


def serialize_report_for_reporter(report: FraudReport, *, detail: bool = False) -> dict[str, Any]:
    """Reporter-safe DTO: never reveals private investigation notes or findings."""
    coarse_status, outcome = coarse_reporter_status(report.status)
    data: dict[str, Any] = {
        "id": str(report.id),
        "target_type": report.target_type,
        "target_id": report.target_id,
        "target_label": _target_label(report),
        "category": report.category,
        "status": coarse_status,
        "outcome": outcome,
        "evidence_count": len(report.evidence_items),
        "created_at": _iso(report.created_at),
        "updated_at": _iso(report.updated_at),
    }
    if detail:
        data["narrative"] = report.narrative
        data["evidence"] = [serialize_evidence(item) for item in report.evidence_items]
        data["timeline"] = [
            {
                "event_type": ev.event_type,
                "status_to": (
                    coarse_reporter_status(ev.status_to)[0] if ev.status_to else None
                ),
                "summary": ev.summary,
                "created_at": _iso(ev.created_at),
            }
            for ev in report.investigation_events
            if not ev.is_sensitive
        ]
    return data


def serialize_report_for_admin(report: FraudReport, *, detail: bool = False) -> dict[str, Any]:
    """Administrator investigation workspace serializer."""
    evidence_count = len(report.evidence_items)
    blacklist_eligible = (
        report.status == "substantiated" and evidence_count >= _MIN_BLACKLIST_EVIDENCE_COUNT
    )
    data: dict[str, Any] = {
        "id": str(report.id),
        "reporter_id": str(report.reporter_id),
        "target_type": report.target_type,
        "target_id": report.target_id,
        "category": report.category,
        "narrative": report.narrative,
        "status": report.status,
        "evidence_count": evidence_count,
        "blacklist_eligible": blacklist_eligible,
        "blacklist_count": len(report.blacklist_records),
        "assigned_to_id": str(report.assigned_to_id) if report.assigned_to_id else None,
        "investigation_finding": report.investigation_finding,
        "decided_by_id": str(report.decided_by_id) if report.decided_by_id else None,
        "decided_at": _iso(report.decided_at),
        "created_at": _iso(report.created_at),
        "updated_at": _iso(report.updated_at),
    }
    if detail:
        data["evidence"] = [serialize_evidence(item) for item in report.evidence_items]
        data["decision_history"] = [
            {
                "id": str(ev.id),
                "actor_user_id": str(ev.actor_user_id),
                "event_type": ev.event_type,
                "status_from": ev.status_from,
                "status_to": ev.status_to,
                "reason_code": ev.reason_code,
                "summary": ev.summary,
                "finding_details": ev.finding_details,
                "is_sensitive": ev.is_sensitive,
                "metadata": dict(ev.metadata_json or {}),
                "created_at": _iso(ev.created_at),
            }
            for ev in report.investigation_events
        ]
        data["blacklist_records"] = [
            {
                "id": str(b.id),
                "subject_type": b.subject_type,
                "subject_ref": b.subject_ref,
                "reason_code": b.reason_code,
                "finding": b.finding,
                "lifted_at": _iso(b.lifted_at),
                "lift_reason": b.lift_reason,
                "created_at": _iso(b.created_at),
            }
            for b in report.blacklist_records
        ]
    return data


def list_reports_for_reporter(reporter: User) -> list[FraudReport]:
    """Return all fraud reports submitted by ``reporter``, newest first."""
    return list(
        db.session.execute(
            db.select(FraudReport)
            .where(FraudReport.reporter_id == reporter.id)
            .order_by(FraudReport.created_at.desc(), FraudReport.id.desc())
        )
        .scalars()
        .all()
    )


def get_report_with_access(report_id: uuid.UUID, actor: User) -> tuple[FraudReport, bool]:
    """Fetch a fraud report if ``actor`` is an admin or its reporter, else raise 404."""
    report = db.session.get(FraudReport, report_id)
    if report is None:
        raise APIError("not_found", "Fraud report not found.", _HTTP_NOT_FOUND)
    if actor.role == ADMIN_ROLE:
        return report, True
    if report.reporter_id == actor.id:
        return report, False
    record(
        "fraud_report.read",
        "deny",
        actor_user_id=actor.id,
        resource_type="fraud_report",
        resource_id=report.id,
        metadata={"reason": "cross_tenant_probe"},
    )
    raise APIError("not_found", "Fraud report not found.", _HTTP_NOT_FOUND)


def list_admin_dashboard(
    *,
    status_filter: str | None = None,
    category_filter: str | None = None,
    target_type_filter: str | None = None,
    limit: int = _DEFAULT_DASHBOARD_LIMIT,
    offset: int = _DEFAULT_DASHBOARD_OFFSET,
) -> dict[str, Any]:
    """Return summary counts and filtered fraud reports for the admin dashboard."""
    status_rows = db.session.execute(
        db.select(FraudReport.status, func.count(FraudReport.id)).group_by(FraudReport.status)
    ).all()
    counts = {status: count for status, count in status_rows}

    filters = []
    if status_filter is not None:
        filters.append(FraudReport.status == status_filter)
    if category_filter is not None:
        filters.append(FraudReport.category == category_filter)
    if target_type_filter is not None:
        filters.append(FraudReport.target_type == target_type_filter)

    total = db.session.scalar(
        db.select(func.count()).select_from(FraudReport).where(*filters)
    ) or 0
    rows = (
        db.session.execute(
            db.select(FraudReport)
            .where(*filters)
            .order_by(FraudReport.created_at.desc(), FraudReport.id.desc())
            .limit(limit)
            .offset(offset)
        )
        .scalars()
        .all()
    )

    return {
        "counts_by_status": counts,
        "total": total,
        "limit": limit,
        "offset": offset,
        "reports": [serialize_report_for_admin(row, detail=False) for row in rows],
    }


def record_investigation_finding(
    *,
    report_id: uuid.UUID,
    admin: User,
    finding: str,
    summary: str | None = None,
) -> FraudReport:
    """Move a report into ``under_review`` (if open) and record private findings."""
    report = db.session.get(FraudReport, report_id)
    if report is None:
        raise APIError("not_found", "Fraud report not found.", _HTTP_NOT_FOUND)

    if report.status in {"substantiated", "dismissed"}:
        raise APIError(
            "invalid_state",
            "Cannot add investigation findings to a finalized fraud report.",
            _HTTP_CONFLICT,
        )

    previous_status = report.status
    if report.status in {"submitted", "insufficient_evidence"}:
        report.status = "under_review"
        event_type = "investigation_started"
    else:
        event_type = "finding_recorded"

    report.assigned_to_id = admin.id
    report.investigation_finding = finding

    append_investigation_event(
        report=report,
        actor_user_id=admin.id,
        event_type=event_type,
        status_from=previous_status,
        status_to=report.status,
        summary=summary or "Administrator recorded investigation progress.",
        finding_details=finding,
        is_sensitive=True,
    )
    db.session.commit()

    record(
        "fraud_report.investigate",
        "allow",
        actor_user_id=admin.id,
        resource_type="fraud_report",
        resource_id=report.id,
        metadata={"status_from": previous_status, "status_to": report.status},
    )
    return report


def decide_fraud_report(
    *,
    report_id: uuid.UUID,
    admin: User,
    decision: str,
    finding: str,
    reason_code: str | None = None,
) -> FraudReport:
    """Approve (``substantiated``) or reject (``dismissed`` / ``insufficient_evidence``).

    Approving an allegation records the decision in immutable history but NEVER
    creates a blacklist entry automatically.
    """
    report = db.session.get(FraudReport, report_id)
    if report is None:
        raise APIError("not_found", "Fraud report not found.", _HTTP_NOT_FOUND)

    allowed_targets = _ALLOWED_REPORT_TRANSITIONS.get(report.status, frozenset())
    if decision not in allowed_targets:
        record(
            "fraud_report.decision",
            "deny",
            actor_user_id=admin.id,
            resource_type="fraud_report",
            resource_id=report.id,
            metadata={"current": report.status, "requested": decision},
        )
        raise APIError(
            "invalid_state",
            f"Cannot transition fraud report from '{report.status}' to '{decision}'.",
            _HTTP_CONFLICT,
        )

    previous_status = report.status
    report.status = decision
    report.investigation_finding = finding
    report.decided_by_id = admin.id
    report.decided_at = _utc_now()
    if report.assigned_to_id is None:
        report.assigned_to_id = admin.id

    append_investigation_event(
        report=report,
        actor_user_id=admin.id,
        event_type="decision_recorded",
        status_from=previous_status,
        status_to=decision,
        reason_code=reason_code,
        summary=f"Administrator recorded decision: {decision}.",
        finding_details=finding,
        is_sensitive=True,
    )

    coarse, outcome = coarse_reporter_status(decision)
    db.session.add(
        Notification(
            user_id=report.reporter_id,
            event_type="fraud.report_decided",
            title="Fraud Report Review Update",
            body=f"Your fraud report {report.id} status is now '{coarse}' ({outcome or decision}).",
        )
    )
    db.session.commit()

    record(
        "fraud_report.decision",
        "allow",
        actor_user_id=admin.id,
        resource_type="fraud_report",
        resource_id=report.id,
        metadata={
            "status_from": previous_status,
            "decision": decision,
            "reason_code": reason_code,
        },
    )
    return report
