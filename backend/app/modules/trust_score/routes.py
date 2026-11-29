"""Smart Offer Trust Score endpoints.

* ``GET  /api/v1/offers/{id}/trust-score``
* ``POST /api/v1/offers/{id}/trust-score/recalculate``

The score is a transparent risk indicator. It never labels an offer "genuine" or
"fake", never triggers an automatic rejection and never blacklists anyone. The
full ``reasons`` breakdown is always returned, and consent-protected
compensation data is never included.
"""

from __future__ import annotations

import uuid

from flask import Blueprint, jsonify

from app.audit import record
from app.errors import APIError
from app.extensions import db
from app.models.offers import Offer
from app.modules.trust_score import service as trust_score_service
from app.modules.verification import service as verification_service
from app.security.rbac import ADMIN_ROLE, current_user, require_roles

bp = Blueprint("trust_score", __name__)


def _require_viewable(offer_id: uuid.UUID) -> Offer:
    """Return the offer when the caller may see it, else raise ``404``.

    The owner, an active member of the offer's company, and any administrator
    may read the score. Everyone else gets ``404`` rather than ``403`` so the
    offer's existence is not disclosed.
    """
    user = current_user()
    offer = db.session.get(Offer, offer_id)
    if offer is None:
        raise APIError("not_found", "Offer not found.", 404)
    if user.role == ADMIN_ROLE:
        return offer
    if offer.candidate_user_id == user.id:
        return offer
    company = verification_service.issuer_company(user)
    if company is not None and verification_service.company_matches_offer(company, offer):
        return offer
    raise APIError("not_found", "Offer not found.", 404)


@bp.get("/<uuid:offer_id>/trust-score")
@require_roles("candidate", "hr", "company_admin", "administrator")
def get_trust_score(offer_id: uuid.UUID):
    """Return the offer's current trust score and its transparent breakdown."""
    offer = _require_viewable(offer_id)
    return jsonify({"data": trust_score_service.get_or_compute_trust_score(offer)})


@bp.post("/<uuid:offer_id>/trust-score/recalculate")
@require_roles("candidate", "hr", "company_admin", "administrator")
def recalculate_trust_score(offer_id: uuid.UUID):
    """Recompute and append a new trust-score history row on demand."""
    user = current_user()
    offer = _require_viewable(offer_id)
    row = trust_score_service.record_trust_score(offer)
    record(
        "offer.trust_score.recalculate",
        "allow",
        actor_user_id=user.id,
        resource_type="offer",
        resource_id=offer.id,
        metadata={"score": row.score, "level": row.level},
    )
    return jsonify({"data": trust_score_service.serialize(row)})
