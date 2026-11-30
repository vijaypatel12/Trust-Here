"""Fraud reporting and supporting evidence endpoints (``/api/v1/fraud-reports``)."""

from __future__ import annotations

import uuid

from flask import Blueprint, Response, jsonify, send_file

from app.modules._validation import json_body
from app.modules.fraud import service
from app.modules.fraud.validators import validate_evidence_upload, validate_report_create
from app.security.rbac import ADMIN_ROLE, current_user, require_roles

bp = Blueprint("fraud_reports", __name__)


@bp.post("")
@require_roles("candidate", "hr", "company_admin", ADMIN_ROLE)
def submit_report() -> tuple[Response, int]:
    """File a fraud report. Filing a report never auto-blacklists any party."""
    user = current_user()
    payload = validate_report_create(json_body())
    report = service.create_fraud_report(
        reporter=user,
        target_type=payload["target_type"],
        target_id=payload["target_id"],
        category=payload["category"],
        narrative=payload["narrative"],
    )
    data = (
        service.serialize_report_for_admin(report, detail=True)
        if user.role == ADMIN_ROLE
        else service.serialize_report_for_reporter(report, detail=True)
    )
    return jsonify({"data": data}), 201


@bp.get("/mine")
@require_roles("candidate", "hr", "company_admin", ADMIN_ROLE)
def list_my_reports() -> Response:
    """List fraud reports filed by the authenticated user with coarse status."""
    user = current_user()
    rows = service.list_reports_for_reporter(user)
    return jsonify(
        {
            "data": {
                "reports": [service.serialize_report_for_reporter(r) for r in rows],
                "total": len(rows),
            }
        }
    )


@bp.get("/<uuid:report_id>")
@require_roles("candidate", "hr", "company_admin", ADMIN_ROLE)
def get_report(report_id: uuid.UUID) -> Response:
    """Read a fraud report; private admin findings are stripped for reporters."""
    user = current_user()
    report, is_admin = service.get_report_with_access(report_id, user)
    data = (
        service.serialize_report_for_admin(report, detail=True)
        if is_admin
        else service.serialize_report_for_reporter(report, detail=True)
    )
    return jsonify({"data": data})


@bp.post("/<uuid:report_id>/evidence")
@require_roles("candidate", "hr", "company_admin", ADMIN_ROLE)
def upload_evidence(report_id: uuid.UUID) -> tuple[Response, int]:
    """Attach a PDF, PNG, or JPEG evidence document stored privately outside web root."""
    user = current_user()
    file_storage, safe_name, ext, mime_type, description = validate_evidence_upload()
    evidence = service.add_report_evidence(
        report_id=report_id,
        actor=user,
        file_storage=file_storage,
        filename=safe_name,
        ext=ext,
        content_type=mime_type,
        description=description,
    )
    return jsonify({"data": service.serialize_evidence(evidence)}), 201


@bp.get("/<uuid:report_id>/evidence/<uuid:evidence_id>/download")
@require_roles("candidate", "hr", "company_admin", ADMIN_ROLE)
def download_evidence(report_id: uuid.UUID, evidence_id: uuid.UUID) -> Response:
    """Stream supporting evidence to the reporter or an administrator."""
    user = current_user()
    evidence, stream = service.open_evidence_stream(
        report_id=report_id,
        evidence_id=evidence_id,
        actor=user,
    )
    return send_file(
        stream,
        mimetype=evidence.content_type,
        as_attachment=True,
        download_name=evidence.original_filename,
        max_age=0,
    )
