"""Blacklist governance and appeals endpoints (``/api/v1/blacklist``)."""

from __future__ import annotations

import uuid

from flask import Blueprint, jsonify, request

from app.errors import APIError
from app.extensions import db
from app.models.fraud import APPEAL_STATUSES, BLACKLIST_SUBJECT_TYPES, BlacklistAppeal, BlacklistRecord
from app.modules.blacklist import service
from app.modules.blacklist.validators import (
    json_body,
    validate_appeal_decision,
    validate_create_appeal,
    validate_create_blacklist,
    validate_lift_blacklist,
    validate_suspended_appeal,
)
from app.security.rbac import ADMIN_ROLE, current_user, require_roles

bp = Blueprint("blacklist", __name__)


@bp.post("")
@require_roles(ADMIN_ROLE)
def create_blacklist():
    """Create an evidence-backed blacklist record from a substantiated fraud report."""
    admin = current_user()
    payload = validate_create_blacklist(json_body())
    entry = service.create_blacklist_entry(
        admin=admin,
        fraud_report_id=payload["fraud_report_id"],
        subject_type=payload["subject_type"],
        subject_ref=payload["subject_ref"],
        reason_code=payload["reason_code"],
        finding=payload["finding"],
        domain_scope_ack=payload["domain_scope_ack"],
    )
    return jsonify({"data": service.serialize_blacklist_entry(entry, admin=True, detail=True)}), 201


@bp.get("")
@require_roles(ADMIN_ROLE)
def list_blacklist():
    """List blacklist records with optional active and subject-type filters."""
    active_only = (request.args.get("active_only") or "").strip().lower() == "true"
    subject_type = request.args.get("subject_type")
    if subject_type is not None and subject_type not in BLACKLIST_SUBJECT_TYPES:
        raise APIError(
            "validation_error",
            "Unknown subject_type filter.",
            422,
            {"subject_type": "unsupported"},
        )

    filters = []
    if active_only:
        filters.append(BlacklistRecord.lifted_at.is_(None))
    if subject_type is not None:
        filters.append(BlacklistRecord.subject_type == subject_type)

    rows = (
        db.session.execute(
            db.select(BlacklistRecord)
            .where(*filters)
            .order_by(BlacklistRecord.created_at.desc(), BlacklistRecord.id.desc())
        )
        .scalars()
        .all()
    )
    return jsonify(
        {
            "data": {
                "entries": [
                    service.serialize_blacklist_entry(row, admin=True, detail=True)
                    for row in rows
                ],
                "total": len(rows),
            }
        }
    )


@bp.get("/<uuid:entry_id>")
@require_roles("candidate", "hr", "company_admin", ADMIN_ROLE)
def get_blacklist_entry(entry_id: uuid.UUID):
    """Read a blacklist entry if admin or an affected party."""
    user = current_user()
    entry = db.session.get(BlacklistRecord, entry_id)
    if entry is None or not service.is_user_affected_by_blacklist(entry, user):
        raise APIError("not_found", "Blacklist record not found.", 404)

    is_admin = user.role == ADMIN_ROLE
    return jsonify({"data": service.serialize_blacklist_entry(entry, admin=is_admin, detail=True)})


@bp.post("/<uuid:entry_id>/lift")
@require_roles(ADMIN_ROLE)
def lift_blacklist(entry_id: uuid.UUID):
    """Lift a blacklist entry with a documented reason (history preserved)."""
    admin = current_user()
    payload = validate_lift_blacklist(json_body())
    entry = service.lift_blacklist_entry(
        entry_id=entry_id,
        admin=admin,
        lift_reason=payload["lift_reason"],
    )
    return jsonify({"data": service.serialize_blacklist_entry(entry, admin=True, detail=True)})


@bp.post("/<uuid:entry_id>/appeals")
@require_roles("candidate", "hr", "company_admin", ADMIN_ROLE)
def file_appeal(entry_id: uuid.UUID):
    """File a formal appeal against an active blacklist entry."""
    user = current_user()
    payload = validate_create_appeal(json_body())
    appeal = service.submit_appeal(
        entry_id=entry_id,
        appellant=user,
        statement=payload["statement"],
    )
    return jsonify({"data": service.serialize_appeal(appeal)}), 201


@bp.post("/<uuid:entry_id>/appeals/suspended")
def file_suspended_user_appeal(entry_id: uuid.UUID):
    """Allow a suspended user to submit an appeal using verified credentials."""
    payload = validate_suspended_appeal(json_body())
    appeal = service.submit_suspended_user_appeal(
        entry_id=entry_id,
        email=payload["email"],
        password=payload["password"],
        statement=payload["statement"],
    )
    return jsonify({"data": service.serialize_appeal(appeal)}), 201


@bp.get("/appeals")
@require_roles("candidate", "hr", "company_admin", ADMIN_ROLE)
def list_appeals():
    """Administrators list all appeals; other users see only their own appeals."""
    user = current_user()
    status_filter = request.args.get("status")
    if status_filter is not None and status_filter not in APPEAL_STATUSES:
        raise APIError(
            "validation_error",
            "Unknown appeal status filter.",
            422,
            {"status": "unsupported"},
        )

    filters = []
    if user.role != ADMIN_ROLE:
        filters.append(BlacklistAppeal.appellant_id == user.id)
    if status_filter is not None:
        filters.append(BlacklistAppeal.status == status_filter)

    rows = (
        db.session.execute(
            db.select(BlacklistAppeal)
            .where(*filters)
            .order_by(BlacklistAppeal.created_at.desc(), BlacklistAppeal.id.desc())
        )
        .scalars()
        .all()
    )
    return jsonify(
        {
            "data": {
                "appeals": [service.serialize_appeal(row) for row in rows],
                "total": len(rows),
            }
        }
    )


@bp.post("/appeals/<uuid:appeal_id>/decision")
@require_roles(ADMIN_ROLE)
def decide_appeal(appeal_id: uuid.UUID):
    """Accept or deny a blacklist appeal. Accepting lifts the blacklist entry."""
    admin = current_user()
    payload = validate_appeal_decision(json_body())
    appeal = service.decide_appeal(
        appeal_id=appeal_id,
        admin=admin,
        decision=payload["decision"],
        decision_note=payload["decision_note"],
    )
    return jsonify({"data": service.serialize_appeal(appeal)})
