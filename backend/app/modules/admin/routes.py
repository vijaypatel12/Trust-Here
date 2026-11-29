"""Administrator investigation dashboard and audit routes (``/api/v1/admin``).

Provides admin-only endpoints on ``bp`` for reviewing the fraud report queue,
inspecting full investigation details, recording investigation findings,
issuing final fraud report decisions, and querying append-only audit logs.
"""

from __future__ import annotations

import uuid

from flask import Blueprint, Response, jsonify, request

from app.audit import record
from app.errors import APIError
from app.extensions import db
from app.models.audit import AuditLog
from app.models.fraud import FRAUD_CATEGORIES, FRAUD_STATUSES, FRAUD_TARGET_TYPES
from app.modules.fraud import service as fraud_service
from app.modules.fraud.validators import (
    json_body,
    validate_fraud_decision,
    validate_investigate_payload,
)
from app.security.rbac import ADMIN_ROLE, current_user, require_roles

bp = Blueprint("admin", __name__)

DEFAULT_LIMIT = 20
MAX_LIMIT = 100


def _int_arg(name: str, default: int, *, maximum: int = MAX_LIMIT) -> int:
    """Parse and clamp a non-negative integer query parameter."""
    raw = request.args.get(name)
    if raw is None or raw == "":
        return default
    try:
        value = int(raw)
    except ValueError:
        raise APIError(
            "validation_error", f"{name} must be an integer.", 422, {name: "invalid"}
        ) from None
    if value < 0:
        raise APIError(
            "validation_error", f"{name} must not be negative.", 422, {name: "invalid"}
        )
    return min(value, maximum)


@bp.get("/fraud-reports")
@require_roles(ADMIN_ROLE)
def admin_fraud_dashboard() -> Response:
    """Admin investigation dashboard: filtered queue plus status summary counts.

    Query Parameters:
        status: Optional filter matching a value in ``FRAUD_STATUSES``.
        category: Optional filter matching a value in ``FRAUD_CATEGORIES``.
        target_type: Optional filter matching a value in ``FRAUD_TARGET_TYPES``.
        limit: Optional page size (default ``DEFAULT_LIMIT``, max ``MAX_LIMIT``).
        offset: Optional pagination offset (default ``0``, max ``1_000_000``).

    Returns:
        JSON response containing ``data`` with the filtered fraud report queue
        and status summary counts. Raises ``APIError`` (422) on invalid filters
        or pagination parameters.
    """
    status_filter = request.args.get("status")
    if status_filter is not None and status_filter not in FRAUD_STATUSES:
        raise APIError(
            "validation_error",
            "Unknown fraud report status filter.",
            422,
            {"status": "unsupported"},
        )

    category_filter = request.args.get("category")
    if category_filter is not None and category_filter not in FRAUD_CATEGORIES:
        raise APIError(
            "validation_error",
            "Unknown category filter.",
            422,
            {"category": "unsupported"},
        )

    target_type_filter = request.args.get("target_type")
    if target_type_filter is not None and target_type_filter not in FRAUD_TARGET_TYPES:
        raise APIError(
            "validation_error",
            "Unknown target_type filter.",
            422,
            {"target_type": "unsupported"},
        )

    limit = _int_arg("limit", DEFAULT_LIMIT)
    offset = _int_arg("offset", 0, maximum=1_000_000)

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
        limit: Optional page size (default ``50``, max ``200``).
        offset: Optional pagination offset (default ``0``, max ``1_000_000``).

    Returns:
        JSON response containing ``data`` with ``logs``, ``limit``, and
        ``offset``, after recording an ``audit.read`` audit entry.
    """
    admin = current_user()
    action_filter = request.args.get("action")
    resource_type = request.args.get("resource_type")
    resource_id = request.args.get("resource_id")
    outcome = request.args.get("outcome")
    limit = _int_arg("limit", 50, maximum=200)
    offset = _int_arg("offset", 0, maximum=1_000_000)

    filters = []
    if action_filter:
        filters.append(AuditLog.action == action_filter.strip())
    if resource_type:
        filters.append(AuditLog.resource_type == resource_type.strip())
    if resource_id:
        filters.append(AuditLog.resource_id == resource_id.strip())
    if outcome in {"allow", "deny"}:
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
                "logs": [
                    {
                        "id": str(row.id),
                        "actor_user_id": (
                            str(row.actor_user_id) if row.actor_user_id else None
                        ),
                        "action": row.action,
                        "resource_type": row.resource_type,
                        "resource_id": row.resource_id,
                        "outcome": row.outcome,
                        "metadata": dict(row.metadata_json or {}),
                        "ip_address": (
                            str(row.ip_address) if row.ip_address is not None else None
                        ),
                        "created_at": row.created_at.isoformat(),
                    }
                    for row in rows
                ],
                "limit": limit,
                "offset": offset,
            }
        }
    )
