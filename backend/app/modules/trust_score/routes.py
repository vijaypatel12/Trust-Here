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

from flask import Blueprint, Response, jsonify

from app.audit import record
from app.modules.trust_score import service as trust_score_service
from app.modules.verification import service as verification_service
from app.security.rbac import ADMIN_ROLE, current_user, require_roles

bp = Blueprint("trust_score", __name__)

VIEW_ROLES = ("candidate", "hr", "company_admin", ADMIN_ROLE)


@bp.get("/<uuid:offer_id>/trust-score")
@require_roles(*VIEW_ROLES)
def get_trust_score(offer_id: uuid.UUID) -> Response:
    """Return the offer's current trust score and its transparent breakdown.

    The owner, an active member of the offer's company and any administrator
    may read the score; everyone else gets ``404``.
    """
    user = current_user()
    offer = verification_service.require_viewable_offer(offer_id, user)
    return jsonify({"data": trust_score_service.get_or_compute_trust_score(offer)})


@bp.post("/<uuid:offer_id>/trust-score/recalculate")
@require_roles(*VIEW_ROLES)
def recalculate_trust_score(offer_id: uuid.UUID) -> Response:
    """Recompute and append a new trust-score history row on demand."""
    user = current_user()
    offer = verification_service.require_viewable_offer(offer_id, user)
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
