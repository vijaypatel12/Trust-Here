"""Verification, extraction, and authorized handoff routes.

* ``GET  /verification/offers/{id}``              - owner, issuer, or administrator.
* ``GET  /verification/queue``                    - administrator only.
* ``POST /verification/offers/{id}/decision``     - administrator only.
* ``POST /verification/offers/{id}/extract``      - candidate, HR, company admin, or administrator.
* ``GET  /verification/offers/{id}/extractions``  - candidate, HR, company admin, or administrator.
* ``POST /verification/offers/{id}/submit``       - candidate, HR, company admin, or administrator.
* ``GET  /verification/submissions``              - HR, company admin, or administrator.
* ``GET  /verification/submissions/{id}``         - candidate, HR, company admin, or administrator.
* ``POST /verification/submissions/{id}/decision`` - candidate, HR, company admin, or administrator.

The owner and issuer see the workflow status and reason codes but never another
offer's ids or similarity scores; those are administrator-only so a candidate
cannot mine other people's offers through the match lists. Every decision is
audited.
"""

import uuid

from flask import Blueprint, Response, jsonify, request
from sqlalchemy import func

from app.audit import record
from app.errors import APIError
from app.extensions import db
from app.models.extraction import SUBMISSION_STATUSES
from app.models.offers import Offer
from app.models.verification import VerificationSignal
from app.modules.verification import engine, extraction_service, service
from app.modules.verification.extraction_validators import (
    optional_json_body,
    required_json_body,
    validate_extract_request,
    validate_submission_decision_request,
    validate_submit_request,
)
from app.modules.verification.validators import json_body, validate_decision
from app.security.rbac import ADMIN_ROLE, current_user, require_auth, require_roles

bp = Blueprint("verification", __name__)

DEFAULT_PAGE_LIMIT = 20
MAX_PAGE_LIMIT = 100


# --------------------------------------------------------------------------- #
# Access
# --------------------------------------------------------------------------- #
def _require_viewable(offer_id: uuid.UUID) -> tuple[Offer, bool]:
    """Return ``(offer, is_admin)`` or raise 404.

    A caller who is neither the owner, the issuer, nor an administrator gets
    ``404`` rather than ``403`` so the offer's existence is not disclosed.
    """
    user = current_user()
    offer = db.session.get(Offer, offer_id)
    if offer is None:
        raise APIError("not_found", "Offer not found.", 404)

    if user.role == ADMIN_ROLE:
        return offer, True
    if offer.candidate_user_id == user.id:
        return offer, False
    company = service.issuer_company(user)
    if company is not None and service.company_matches_offer(company, offer):
        return offer, False
    raise APIError("not_found", "Offer not found.", 404)


# --------------------------------------------------------------------------- #
# Serialization
# --------------------------------------------------------------------------- #
def _signal_for(offer: Offer):
    """The latest persisted signal, or a transient read-only one for display."""
    return service.latest_signal(offer) or engine.compute_signal(offer)


def _serialize_signal(offer: Offer, signal, *, admin: bool) -> dict:
    reasons = list(getattr(signal, "reasons", []) or [])
    data = {
        "offer_id": str(offer.id),
        "status": engine.verification_status(offer),
        "text_source": engine.TEXT_SOURCE,
        "reasons": reasons,
        "suspicious_flags": list(getattr(signal, "suspicious_flags", []) or []),
        "issuer_confirmed": bool(getattr(signal, "issuer_confirmed", False)),
        "pipeline_version": getattr(signal, "pipeline_version", engine.PIPELINE_VERSION),
    }
    if admin:
        data["hash_recheck_ok"] = bool(getattr(signal, "hash_recheck_ok", False))
        data["exact_hash_matches"] = list(
            getattr(signal, "exact_hash_matches", []) or []
        )
        data["similarity_matches"] = list(
            getattr(signal, "similarity_matches", []) or []
        )
    else:
        data["duplicate_suspected"] = bool(
            engine.REASON_EXACT_DUPLICATE in reasons
            or engine.REASON_NEAR_DUPLICATE in reasons
        )
    return data


def _int_arg(name: str, default: int, *, maximum: int) -> int:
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


# --------------------------------------------------------------------------- #
# Routes
# --------------------------------------------------------------------------- #
@bp.get("/offers/<uuid:offer_id>")
@require_auth()
def read_offer_verification(offer_id: uuid.UUID) -> Response:
    """Return the current verification signal and status for a viewable offer."""
    offer, admin = _require_viewable(offer_id)
    return jsonify({"data": _serialize_signal(offer, _signal_for(offer), admin=admin)})


@bp.get("/queue")
@require_roles(ADMIN_ROLE)
def review_queue() -> Response:
    """Return the paginated administrator review queue of pending offers."""
    limit = _int_arg("limit", DEFAULT_PAGE_LIMIT, maximum=MAX_PAGE_LIMIT)
    offset = _int_arg("offset", 0, maximum=1_000_000)

    pending = service.latest_status_ids(service.PENDING)
    pending_count = db.session.scalar(
        db.select(func.count()).select_from(pending.subquery())
    )

    latest_signals = (
        db.select(
            VerificationSignal.offer_id,
            VerificationSignal.reasons,
            func.row_number()
            .over(
                partition_by=VerificationSignal.offer_id,
                order_by=(
                    VerificationSignal.created_at.desc(),
                    VerificationSignal.id.desc(),
                ),
            )
            .label("rn"),
        )
        .subquery()
    )
    reason_rows = db.session.execute(
        db.select(latest_signals.c.reasons).where(latest_signals.c.rn == 1)
    ).scalars()
    extract_failed = sum(
        1
        for reasons in reason_rows
        if set(reasons or []) & engine.EXTRACT_FAILED_CODES
    )

    offers = (
        db.session.execute(
            db.select(Offer)
            .where(Offer.id.in_(pending))
            .order_by(Offer.created_at.asc(), Offer.id.asc())
            .limit(limit)
            .offset(offset)
        )
        .scalars()
        .all()
    )

    items = []
    for offer in offers:
        signal = service.latest_signal(offer)
        items.append(
            {
                "offer_id": str(offer.id),
                "role_title": offer.role_title,
                "source": offer.source,
                "declared_company_name": offer.declared_company_name,
                "issued_on": offer.issued_on.isoformat() if offer.issued_on else None,
                "status": engine.verification_status(offer),
                "reasons": list(getattr(signal, "reasons", []) or []) if signal else [],
            }
        )

    return jsonify(
        {
            "data": {
                "pending_review": pending_count,
                "extract_failed": extract_failed,
                "limit": limit,
                "offset": offset,
                "items": items,
            }
        }
    )


@bp.post("/offers/<uuid:offer_id>/decision")
@require_roles(ADMIN_ROLE)
def decide_offer(offer_id: uuid.UUID) -> Response:
    """Record an administrator verification decision on an offer and audit it."""
    user = current_user()
    payload = validate_decision(json_body())

    offer = db.session.get(Offer, offer_id)
    if offer is None:
        raise APIError("not_found", "Offer not found.", 404)

    try:
        service.record_decision(
            offer,
            decision=payload["decision"],
            actor=user,
            note=payload["note"],
            canonical_offer_id=payload["canonical_offer_id"],
        )
    except APIError as exc:
        record(
            "verification.decision",
            "deny",
            actor_user_id=user.id,
            resource_type="offer",
            resource_id=offer.id,
            metadata={"decision": payload["decision"], "reason": exc.code},
        )
        raise

    signal = _signal_for(offer)
    status = engine.verification_status(offer)
    record(
        "verification.decision",
        "allow",
        actor_user_id=user.id,
        resource_type="offer",
        resource_id=offer.id,
        metadata={"decision": payload["decision"], "status": status},
    )
    return jsonify({"data": _serialize_signal(offer, signal, admin=True)})


# --------------------------------------------------------------------------- #
# OCR Document Extraction & Authorized Verification Handoff
# --------------------------------------------------------------------------- #
@bp.post("/offers/<uuid:offer_id>/extract")
@require_roles("candidate", "hr", "company_admin", ADMIN_ROLE)
def extract_offer_fields(offer_id: uuid.UUID) -> tuple[Response, int]:
    """Run PyMuPDF + EasyOCR extraction on an uploaded PDF offer.

    Extracted fields are saved strictly as unverified data and optionally
    dispatched for authorized verification.
    """
    user = current_user()
    params = validate_extract_request(optional_json_body())

    extraction, submission = extraction_service.run_offer_extraction(
        offer_id,
        actor=user,
        submit_for_verification=params["submit_for_verification"],
        target_channel=params["target_channel"],
    )
    offer = extraction_service.authorize_offer_access(offer_id, user)
    include_comp = extraction_service.can_view_extracted_compensation(offer, user)

    status_code = 201 if extraction.extraction_status in {"extracted", "partial"} else 200
    return (
        jsonify(
            {
                "data": {
                    "extraction": extraction_service.serialize_extraction(
                        extraction, include_compensation=include_comp
                    ),
                    "submission": (
                        extraction_service.serialize_submission(submission)
                        if submission is not None
                        else None
                    ),
                }
            }
        ),
        status_code,
    )


@bp.get("/offers/<uuid:offer_id>/extractions")
@require_roles("candidate", "hr", "company_admin", ADMIN_ROLE)
def get_offer_extractions(offer_id: uuid.UUID) -> Response:
    """List unverified extractions for an offer, enforcing pay privacy."""
    user = current_user()
    offer, rows = extraction_service.list_offer_extractions(offer_id, user)
    include_comp = extraction_service.can_view_extracted_compensation(offer, user)
    return jsonify(
        {
            "data": {
                "offer_id": str(offer.id),
                "extractions": [
                    extraction_service.serialize_extraction(
                        row, include_compensation=include_comp
                    )
                    for row in rows
                ],
            }
        }
    )


@bp.post("/offers/<uuid:offer_id>/submit")
@require_roles("candidate", "hr", "company_admin", ADMIN_ROLE)
def submit_extracted_offer(offer_id: uuid.UUID) -> tuple[Response, int]:
    """Send an existing unverified extraction packet for authorized verification."""
    user = current_user()
    offer = extraction_service.authorize_offer_access(offer_id, user)
    params = validate_submit_request(optional_json_body())

    submission = extraction_service.submit_extraction_for_verification(
        offer,
        actor=user,
        extraction_id=params["extraction_id"],
        target_channel=params["target_channel"],
        include_consented_compensation=params["include_consented_compensation"],
    )
    return (
        jsonify({"data": {"submission": extraction_service.serialize_submission(submission)}}),
        202,
    )


@bp.get("/submissions")
@require_roles(ADMIN_ROLE, "hr", "company_admin")
def list_verification_submissions() -> Response:
    """List extracted submissions awaiting authorized verification."""
    user = current_user()
    status_filter = request.args.get("status")
    if status_filter is not None and status_filter not in SUBMISSION_STATUSES:
        raise APIError(
            "validation_error",
            "Unknown verification submission status filter.",
            422,
            {"status": "unsupported"},
        )
    submissions = extraction_service.list_authorized_submissions(
        actor=user, status_filter=status_filter
    )
    return jsonify(
        {
            "data": {
                "submissions": [
                    extraction_service.serialize_submission(item) for item in submissions
                ],
                "total": len(submissions),
            }
        }
    )


@bp.get("/submissions/<uuid:submission_id>")
@require_roles("candidate", "hr", "company_admin", ADMIN_ROLE)
def get_verification_submission(submission_id: uuid.UUID) -> Response:
    """Return an authorized verification submission by ID."""
    user = current_user()
    submission = extraction_service.get_authorized_submission(submission_id, actor=user)
    return jsonify({"data": extraction_service.serialize_submission(submission)})


@bp.post("/submissions/<uuid:submission_id>/decision")
@require_roles("candidate", "hr", "company_admin", ADMIN_ROLE)
def decide_verification_submission(submission_id: uuid.UUID) -> Response:
    """Allow an administrator or approved claimed-company HR to record a decision."""
    user = current_user()
    params = validate_submission_decision_request(required_json_body())
    submission = extraction_service.record_authorized_submission_decision(
        submission_id,
        actor=user,
        decision=params["decision"],
        note=params["note"],
    )
    return jsonify({"data": extraction_service.serialize_submission(submission)})
