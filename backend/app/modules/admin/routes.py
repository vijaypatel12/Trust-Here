"""Administrator investigation dashboard and audit routes (``/api/v1/admin``).

Provides admin-only endpoints on ``bp`` for reviewing the fraud report queue,
inspecting full investigation details, recording investigation findings,
issuing final fraud report decisions, and querying append-only audit logs.
"""

from __future__ import annotations

import uuid
from typing import Any

from flask import Blueprint, Response, jsonify, request

from app.audit import record
from app.extensions import db
from app.models.audit import AuditLog
from app.models.fraud import FRAUD_CATEGORIES, FRAUD_STATUSES, FRAUD_TARGET_TYPES
from app.modules._validation import choice_query_arg, int_query_arg, json_body
from app.modules.fraud import service as fraud_service
from app.modules.fraud.validators import validate_fraud_decision, validate_investigate_payload
from app.security.rbac import ADMIN_ROLE, current_user, require_roles

bp = Blueprint("admin", __name__)

DEFAULT_LIMIT = 20
MAX_LIMIT = 100
AUDIT_DEFAULT_LIMIT = 50
AUDIT_MAX_LIMIT = 200
MAX_OFFSET = 1_000_000
AUDIT_OUTCOMES = frozenset({"allow", "deny"})


def _serialize_audit_log(row: AuditLog) -> dict[str, Any]:
    """Return the JSON-ready representation of one audit log entry."""
    return {
        "id": str(row.id),
        "actor_user_id": str(row.actor_user_id) if row.actor_user_id else None,
        "action": row.action,
        "resource_type": row.resource_type,
        "resource_id": row.resource_id,
        "outcome": row.outcome,
        "metadata": dict(row.metadata_json or {}),
        "ip_address": str(row.ip_address) if row.ip_address is not None else None,
        "created_at": row.created_at.isoformat(),
    }


@bp.get("/fraud-reports")
@require_roles(ADMIN_ROLE)
def admin_fraud_dashboard() -> Response:
    """Admin investigation dashboard: filtered queue plus status summary counts.

    Query Parameters:
        status: Optional filter matching a value in ``FRAUD_STATUSES``.
        category: Optional filter matching a value in ``FRAUD_CATEGORIES``.
        target_type: Optional filter matching a value in ``FRAUD_TARGET_TYPES``.
        limit: Optional page size (default ``DEFAULT_LIMIT``, max ``MAX_LIMIT``).
        offset: Optional pagination offset (default ``0``, max ``MAX_OFFSET``).

    Returns:
        JSON response containing ``data`` with the filtered fraud report queue
        and status summary counts. Raises ``APIError`` (422) on invalid filters
        or pagination parameters.
    """
    status_filter = choice_query_arg(
        "status", FRAUD_STATUSES, "Unknown fraud report status filter."
    )
    category_filter = choice_query_arg("category", FRAUD_CATEGORIES, "Unknown category filter.")
    target_type_filter = choice_query_arg(
        "target_type", FRAUD_TARGET_TYPES, "Unknown target_type filter."
    )

    limit = int_query_arg("limit", DEFAULT_LIMIT, maximum=MAX_LIMIT)
    offset = int_query_arg("offset", 0, maximum=MAX_OFFSET)

    dashboard = fraud_service.list_admin_dashboard(
        status_filter=status_filter,
        category_filter=category_filter,
        target_type_filter=target_type_filter,
        limit=limit,
        offset=offset,
    )
    return jsonify({"data": dashboard})


@bp.get("/fraud-reports/<uuid:report_id>")
@require_roles(ADMIN_ROLE)
def admin_get_fraud_report(report_id: uuid.UUID) -> Response:
    """Full investigation detail including findings, evidence, history, and blacklists.

    Args:
        report_id: UUID of the fraud report to retrieve.

    Returns:
        JSON response containing ``data`` with the detailed admin serialization
        of the fraud report, after recording a ``fraud_report.admin_read`` audit
        entry.
    """
    admin = current_user()
    report, _ = fraud_service.get_report_with_access(report_id, admin)
    record(
        "fraud_report.admin_read",
        "allow",
        actor_user_id=admin.id,
        resource_type="fraud_report",
        resource_id=report.id,
    )
    return jsonify({"data": fraud_service.serialize_report_for_admin(report, detail=True)})


@bp.post("/fraud-reports/<uuid:report_id>/investigate")
@require_roles(ADMIN_ROLE)
def admin_investigate_report(report_id: uuid.UUID) -> Response:
    """Start or update an investigation and append private findings.

    Args:
        report_id: UUID of the fraud report under investigation.

    Request Body:
        JSON object validated by ``validate_investigate_payload`` containing
        ``finding`` and ``summary``.

    Returns:
        JSON response containing ``data`` with the updated detailed admin
        serialization of the fraud report.
    """
    admin = current_user()
    payload = validate_investigate_payload(json_body())
    report = fraud_service.record_investigation_finding(
        report_id=report_id,
        admin=admin,
        finding=payload["finding"],
        summary=payload["summary"],
    )
    return jsonify({"data": fraud_service.serialize_report_for_admin(report, detail=True)})


@bp.post("/fraud-reports/<uuid:report_id>/decision")
@require_roles(ADMIN_ROLE)
def admin_decide_report(report_id: uuid.UUID) -> Response:
    """Approve (``substantiated``) or reject (``dismissed`` / ``insufficient_evidence``).

    Args:
        report_id: UUID of the fraud report being decided.

    Request Body:
        JSON object validated by ``validate_fraud_decision`` containing
        ``decision``, ``finding``, and ``reason_code``.

    Returns:
        JSON response containing ``data`` with the decided fraud report's
        detailed admin serialization.
    """
    admin = current_user()
    payload = validate_fraud_decision(json_body())
    report = fraud_service.decide_fraud_report(
        report_id=report_id,
        admin=admin,
        decision=payload["decision"],
        finding=payload["finding"],
        reason_code=payload["reason_code"],
    )
    return jsonify({"data": fraud_service.serialize_report_for_admin(report, detail=True)})


@bp.get("/audit-logs")
@require_roles(ADMIN_ROLE)
def admin_audit_logs() -> Response:
    """Read append-only audit log entries with filtering.

    Query Parameters:
        action: Optional exact-match filter on ``AuditLog.action``.
        resource_type: Optional exact-match filter on ``AuditLog.resource_type``.
        resource_id: Optional exact-match filter on ``AuditLog.resource_id``.
        outcome: Optional filter accepting ``"allow"`` or ``"deny"``.
        limit: Optional page size (default ``AUDIT_DEFAULT_LIMIT``, max
            ``AUDIT_MAX_LIMIT``).
        offset: Optional pagination offset (default ``0``, max ``MAX_OFFSET``).

    Returns:
        JSON response containing ``data`` with ``logs``, ``limit``, and
        ``offset``, after recording an ``audit.read`` audit entry.
    """
    admin = current_user()
    action_filter = request.args.get("action")
    resource_type = request.args.get("resource_type")
    resource_id = request.args.get("resource_id")
    outcome = request.args.get("outcome")
    limit = int_query_arg("limit", AUDIT_DEFAULT_LIMIT, maximum=AUDIT_MAX_LIMIT)
    offset = int_query_arg("offset", 0, maximum=MAX_OFFSET)

    filters = []
    if action_filter:
        filters.append(AuditLog.action == action_filter.strip())
    if resource_type:
        filters.append(AuditLog.resource_type == resource_type.strip())
    if resource_id:
        filters.append(AuditLog.resource_id == resource_id.strip())
    if outcome in AUDIT_OUTCOMES:
        filters.append(AuditLog.outcome == outcome)

    rows = (
        db.session.execute(
            db.select(AuditLog)
            .where(*filters)
            .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
            .limit(limit)
            .offset(offset)
        )
        .scalars()
        .all()
    )
    record(
        "audit.read",
        "allow",
        actor_user_id=admin.id,
        resource_type="audit_log",
        metadata={"count": len(rows)},
    )
    return jsonify(
        {
            "data": {
                "logs": [_serialize_audit_log(row) for row in rows],
                "limit": limit,
                "offset": offset,
            }
        }
    )
