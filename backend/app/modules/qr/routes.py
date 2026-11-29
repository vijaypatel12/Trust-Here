"""QR-based offer verification endpoints.

* ``POST /api/qr/generate/{offer_id}``   - issuing company or admin; the offer
  must be ``Verified``.
* ``GET  /api/qr/{offer_id}/image``      - owner, issuing company or admin.
* ``POST /api/qr/{offer_id}/revoke``      - issuing company or admin.
* ``GET  /api/public/verify/{token}``     - public, no login, rate limited.

Only the issuing company or an administrator may generate or revoke a token. The
public endpoint returns a limited, non-sensitive payload and logs every scan.
"""

from __future__ import annotations

import uuid

from flask import Blueprint, Response, current_app, jsonify

from app.audit import record
from app.errors import APIError
from app.extensions import db, limiter
from app.models.offers import Offer
from app.modules.qr import config as qr_config
from app.modules.qr import service as qr_service
from app.modules.verification import engine as verification_engine
from app.modules.verification import service as verification_service
from app.security.rbac import ADMIN_ROLE, current_user, require_roles
from app.security.tokens import hash_token

bp = Blueprint("qr", __name__)
public_bp = Blueprint("qr_public", __name__)

MANAGE_ROLES = ("hr", "company_admin", ADMIN_ROLE)
VIEW_ROLES = ("candidate", "hr", "company_admin", ADMIN_ROLE)


# --------------------------------------------------------------------------- #
# Access helpers
# --------------------------------------------------------------------------- #
def _require_manageable(offer_id: uuid.UUID) -> Offer:
    """Return the offer when the caller may manage its QR, else raise ``404``.

    Only an administrator or an active member of the offer's issuing company
    qualifies; everyone else gets ``404`` so the offer's existence is hidden.
    """
    user = current_user()
    offer = db.session.get(Offer, offer_id)
    if offer is None:
        raise APIError("not_found", "Offer not found.", 404)
    if user.role == ADMIN_ROLE:
        return offer
    company = verification_service.issuer_company(user)
    if company is not None and verification_service.company_matches_offer(company, offer):
        return offer
    raise APIError("not_found", "Offer not found.", 404)


def _require_viewable(offer_id: uuid.UUID) -> Offer:
    """Return the offer when the caller may read its QR, else raise ``404``.

    The owner, an active member of the offer's company and any administrator may
    read the QR image.
    """
    user = current_user()
    offer = db.session.get(Offer, offer_id)
    if offer is None:
        raise APIError("not_found", "Offer not found.", 404)
    if user.role == ADMIN_ROLE or offer.candidate_user_id == user.id:
        return offer
    company = verification_service.issuer_company(user)
    if company is not None and verification_service.company_matches_offer(company, offer):
        return offer
    raise APIError("not_found", "Offer not found.", 404)


# --------------------------------------------------------------------------- #
# Authenticated endpoints
# --------------------------------------------------------------------------- #
@bp.post("/generate/<uuid:offer_id>")
@require_roles(*MANAGE_ROLES)
def generate_qr(offer_id: uuid.UUID):
    """Mint a QR verification token for a verified offer."""
    user = current_user()
    offer = _require_manageable(offer_id)

    if verification_engine.verification_status(offer) != verification_service.VERIFIED:
        raise APIError(
            "offer_not_verified",
            "A QR verification code can only be generated for a verified offer.",
            409,
        )

    row = qr_service.generate_token(offer, actor=user)
    record(
        "qr.generate",
        "allow",
        actor_user_id=user.id,
        resource_type="offer",
        resource_id=offer.id,
        metadata={"token_id": str(row.id)},
    )
    return jsonify({"data": qr_service.serialize_token(row)}), 201


@bp.get("/<uuid:offer_id>/image")
@require_roles(*VIEW_ROLES)
def get_qr_image(offer_id: uuid.UUID):
    """Return the current QR code (PNG) for the offer."""
    offer = _require_viewable(offer_id)
    row = qr_service.active_token(offer)
    if row is None:
        raise APIError("not_found", "No active QR code for this offer.", 404)
    png = qr_service.qr_png(row.token)
    return Response(
        png,
        mimetype="image/png",
        headers={"Cache-Control": "no-store"},
    )


@bp.post("/<uuid:offer_id>/revoke")
@require_roles(*MANAGE_ROLES)
def revoke_qr(offer_id: uuid.UUID):
    """Revoke the offer's current QR token so its link stops verifying."""
    user = current_user()
    offer = _require_manageable(offer_id)
    row = qr_service.active_token(offer)
    if row is None:
        raise APIError("not_found", "No active QR code for this offer.", 404)

    qr_service.revoke_token(row, actor=user)
    record(
        "qr.revoke",
        "allow",
        actor_user_id=user.id,
        resource_type="offer",
        resource_id=offer.id,
        metadata={"token_id": str(row.id)},
    )
    return jsonify({"data": qr_service.serialize_token(row)})


# --------------------------------------------------------------------------- #
# Public endpoint
# --------------------------------------------------------------------------- #
def _public_limit() -> str:
    return current_app.config.get("QR_PUBLIC_RATE_LIMIT", qr_config.PUBLIC_RATE_LIMIT)


@public_bp.get("/verify/<string:token>")
@limiter.limit(_public_limit)
def public_verify(token: str):
    """Public verification lookup. No login required; rate limited.

    An invalid, expired or revoked token yields the same generic message so the
    endpoint cannot be used to probe token state.
    """
    presented_hash = hash_token(token)
    row = qr_service.resolve(token)

    if row is None:
        qr_service.log_scan("invalid", token_hash=presented_hash)
        return jsonify({"data": qr_service.safe_payload()})

    offer = db.session.get(Offer, row.offer_id)
    status = qr_service.token_status(row)

    if offer is None or status != qr_service.TOKEN_STATUS_ACTIVE:
        result = status if offer is not None else "invalid"
        qr_service.log_scan(result, token_hash=presented_hash, qr_token=row, offer=offer)
        return jsonify({"data": qr_service.safe_payload()})

    qr_service.log_scan(
        "valid", token_hash=presented_hash, qr_token=row, offer=offer
    )
    return jsonify({"data": qr_service.public_payload(offer)})
