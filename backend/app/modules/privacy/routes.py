"""Candidate Privacy Control endpoints (``/api/privacy``)."""

from __future__ import annotations

import uuid

from flask import Blueprint, jsonify

from app.modules.privacy import service
from app.modules.privacy.validators import (
    json_body,
    validate_grant_request,
    validate_privacy_settings,
)
from app.security.rbac import current_user, require_roles

bp = Blueprint("privacy", __name__)


@bp.get("/settings")
@require_roles("candidate")
def get_privacy_settings():
    user = current_user()
    setting = service.get_or_create_settings(user)
    return jsonify({"data": {"field_defaults": dict(setting.field_defaults or {})}})


@bp.put("/settings")
@require_roles("candidate")
def update_privacy_settings():
    user = current_user()
    updates = validate_privacy_settings(json_body())
    setting = service.update_settings(user, updates)
    return jsonify({"data": {"field_defaults": dict(setting.field_defaults or {})}})


@bp.get("/grants")
@require_roles("candidate")
def list_grants():
    user = current_user()
    rows = service.list_candidate_grants(user)
    return jsonify({"data": {"grants": [service.serialize_grant(g) for g in rows]}})


@bp.post("/grants/request")
@require_roles("hr", "company_admin")
def request_privacy_grant():
    hr_user = current_user()
    payload = validate_grant_request(json_body())
    grant = service.request_grant(
        hr_user=hr_user,
        candidate_user_id=payload["candidate_user_id"],
        offer_id=payload["offer_id"],
        allowed_fields=payload["allowed_fields"],
        expires_at=payload["expires_at"],
        note=payload["note"],
    )
    return jsonify({"data": service.serialize_grant(grant)}), 201


@bp.post("/grants/<uuid:grant_id>/approve")
@require_roles("candidate")
def approve_grant(grant_id: uuid.UUID):
    user = current_user()
    grant = service.decide_grant(grant_id=grant_id, candidate=user, decision="granted")
    return jsonify({"data": service.serialize_grant(grant)})


@bp.post("/grants/<uuid:grant_id>/reject")
@require_roles("candidate")
def reject_grant(grant_id: uuid.UUID):
    user = current_user()
    grant = service.decide_grant(grant_id=grant_id, candidate=user, decision="rejected")
    return jsonify({"data": service.serialize_grant(grant)})


@bp.post("/grants/<uuid:grant_id>/revoke")
@require_roles("candidate")
def revoke_grant(grant_id: uuid.UUID):
    user = current_user()
    grant = service.revoke_single_grant(grant_id=grant_id, candidate=user)
    return jsonify({"data": service.serialize_grant(grant)})


@bp.post("/revoke-all")
@require_roles("candidate")
def revoke_all_grants():
    user = current_user()
    count = service.revoke_all_grants(candidate=user)
    return jsonify({"data": {"revoked_count": count}})


@bp.get("/access-history")
@require_roles("candidate")
def get_access_history():
    user = current_user()
    logs = service.list_access_history(user)
    return jsonify({"data": {"history": [service.serialize_access_log(l) for l in logs]}})


@bp.get("/offers/<uuid:offer_id>")
@require_roles("candidate", "hr", "company_admin")
def read_protected_offer(offer_id: uuid.UUID):
    user = current_user()
    data = service.read_offer_with_privacy(offer_id=offer_id, accessor=user)
    return jsonify({"data": data})
