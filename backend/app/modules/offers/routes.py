"""Offer management routes.

A candidate may upload an offer letter (PDF), list only their own offers, read
the status of their own offers, download the original file of their own offer,
and mark their own offer Accepted/Declined/Withdrawn. Company representatives
(``hr``, ``company_admin``) may confirm or deny candidate-uploaded offers that
name their company.

Authorization is enforced on the server: candidate routes are gated by
``require_roles("candidate")`` and every read is scoped to the caller's own
offers, so an offer that belongs to someone else is reported as ``404`` rather
than confirmed to exist. Company, salary and identifier fields are never read
from the client.
"""

import uuid
from datetime import date, datetime
from typing import Any

from flask import Blueprint, Response, jsonify, request, send_file
from sqlalchemy import func

from app.audit import record
from app.errors import APIError
from app.extensions import db
from app.models.offers import OFFER_STATUSES, Offer
from app.modules.offers.service import ingest_offer
from app.modules.offers.validators import (
    json_body,
    uploaded_file,
    validate_declared_name,
    validate_file_type,
    validate_issued_on,
    validate_role_title,
    validate_status_update,
    validate_upload_form,
)
from app.modules.verification import engine as verification_engine
from app.modules.verification import service as verification_service
from app.modules.verification.validators import validate_issuer_confirmation
from app.security.rbac import current_user, require_roles
from app.storage import get_document_store

bp = Blueprint("offers", __name__)

DEFAULT_PAGE_LIMIT = 20
MAX_PAGE_LIMIT = 100


# --------------------------------------------------------------------------- #
# Serialization
# --------------------------------------------------------------------------- #
def _iso(value: date | datetime | None) -> str | None:
    """Return an ISO-8601 string for a date/datetime, or ``None``."""
    return value.isoformat() if value is not None else None


def _serialize(offer: Offer, *, detail: bool = False) -> dict[str, Any]:
    """Serialize an :class:`Offer` into a JSON-compatible dictionary."""
    latest = offer.verifications[-1] if offer.verifications else None
    data: dict[str, Any] = {
        "id": str(offer.id),
        "role_title": offer.role_title,
        "issued_on": _iso(offer.issued_on),
        "status": offer.status,
        "source": offer.source,
        "declared_company_name": offer.declared_company_name,
        "declared_candidate_name": offer.declared_candidate_name,
        "verification_status": latest.status if latest else None,
        "original_filename": offer.original_filename,
        "content_type": offer.content_type,
        "byte_size": offer.byte_size,
        "sha256": offer.sha256,
        "created_at": _iso(offer.created_at),
        "updated_at": _iso(offer.updated_at),
    }
    if detail:
        data["verification_history"] = [
            {
                "status": entry.status,
                "note": entry.note,
                "created_at": _iso(entry.created_at),
            }
            for entry in offer.verifications
        ]
    return data


# --------------------------------------------------------------------------- #
# Ownership
# --------------------------------------------------------------------------- #
def _find_owned_offer(offer_id: uuid.UUID) -> Offer | None:
    """Return the offer if it belongs to the current user, else ``None``."""
    user = current_user()
    return db.session.execute(
        db.select(Offer).where(
            Offer.id == offer_id,
            Offer.candidate_user_id == user.id,
        )
    ).scalar_one_or_none()


def _require_owned_offer(offer_id: uuid.UUID) -> Offer:
    """Return the caller's owned offer or raise a ``404`` APIError."""
    offer = _find_owned_offer(offer_id)
    if offer is None:
        # Never reveal whether an offer exists for another user.
        raise APIError("not_found", "Offer not found.", 404)
    return offer


# --------------------------------------------------------------------------- #
# Pagination
# --------------------------------------------------------------------------- #
def _int_arg(name: str, default: int) -> int:
    """Parse a non-negative integer query parameter or return ``default``."""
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
    return value


# --------------------------------------------------------------------------- #
# Routes
# --------------------------------------------------------------------------- #
@bp.post("")
@require_roles("candidate")
def upload_offer() -> tuple[Response, int]:
    """Upload and create an offer. Returns ``202``: accepted, not verified."""
    user = current_user()
    try:
        form = validate_upload_form()
        file_storage = uploaded_file()
        filename, content_type = validate_file_type(file_storage)
        role_title = validate_role_title(form.get("role_title"))
        issued_on = validate_issued_on(form.get("issued_on"))
        declared_company_name = validate_declared_name(
            form.get("declared_company_name"), "declared_company_name"
        )
        declared_candidate_name = validate_declared_name(
            form.get("declared_candidate_name"), "declared_candidate_name"
        )

        offer = ingest_offer(
            uploader=user,
            file_storage=file_storage,
            filename=filename,
            content_type=content_type,
            role_title=role_title,
            issued_on=issued_on,
            declared_company_name=declared_company_name,
            declared_candidate_name=declared_candidate_name,
        )
    except APIError as exc:
        if exc.status in (413, 415):
            record(
                "offer.upload",
                "deny",
                actor_user_id=user.id,
                resource_type="offer",
                metadata={"reason": exc.code},
            )
        raise

    record(
        "offer.upload",
        "allow",
        actor_user_id=user.id,
        resource_type="offer",
        resource_id=offer.id,
        metadata={"sha256": offer.sha256, "byte_size": offer.byte_size},
    )
    return jsonify({"data": _serialize(offer)}), 202


@bp.get("")
@require_roles("candidate")
def list_offers() -> Response:
    """List paginated offers belonging to the authenticated candidate."""
    user = current_user()
    status_filter = request.args.get("status")
    if status_filter is not None and status_filter not in OFFER_STATUSES:
        raise APIError(
            "validation_error",
            "Unknown status filter.",
            422,
            {"status": "unsupported"},
        )
    limit = min(_int_arg("limit", DEFAULT_PAGE_LIMIT), MAX_PAGE_LIMIT)
    offset = _int_arg("offset", 0)

    filters = [Offer.candidate_user_id == user.id]
    if status_filter is not None:
        filters.append(Offer.status == status_filter)

    total = db.session.scalar(
        db.select(func.count()).select_from(Offer).where(*filters)
    )
    rows = (
        db.session.execute(
            db.select(Offer)
            .where(*filters)
            .order_by(Offer.created_at.desc(), Offer.id.desc())
            .limit(limit)
            .offset(offset)
        )
        .scalars()
        .all()
    )

    return jsonify(
        {
            "data": {
                "offers": [_serialize(offer) for offer in rows],
                "total": total,
                "limit": limit,
                "offset": offset,
            }
        }
    )


@bp.get("/<uuid:offer_id>")
@require_roles("candidate")
def get_offer(offer_id: uuid.UUID) -> Response:
    """Return full details and verification history for an owned offer."""
    offer = _require_owned_offer(offer_id)
    return jsonify({"data": _serialize(offer, detail=True)})


@bp.get("/<uuid:offer_id>/duplicates")
@require_roles("candidate")
def get_offer_duplicates(offer_id: uuid.UUID) -> Response:
    """Return SHA-256 exact-duplicate detection results for an owned offer.

    The owner learns *whether* their document is an exact duplicate and how
    many existing documents match, but never the other offers' ids, so a
    candidate cannot mine another person's uploads. A duplicate is a flag
    only: nothing is blacklisted and no status is changed.
    """
    offer = _require_owned_offer(offer_id)
    result = verification_engine.detect_exact_duplicates(
        offer.sha256, exclude_offer_id=offer.id
    )
    return jsonify(
        {
            "data": {
                "offer_id": str(offer.id),
                "sha256": result["sha256"],
                "is_exact_duplicate": result["is_exact_duplicate"],
                "duplicate_count": result["duplicate_count"],
            }
        }
    )


@bp.get("/<uuid:offer_id>/document")
@require_roles("candidate")
def download_offer_document(offer_id: uuid.UUID) -> Response:
    """Stream the original file.

    Private route: ownership is checked first and the access is audited. No
    public or signed URL is ever handed out.
    """
    user = current_user()
    offer = _find_owned_offer(offer_id)
    if offer is None:
        record(
            "offer.download",
            "deny",
            actor_user_id=user.id,
            resource_type="offer",
            resource_id=offer_id,
            metadata={"reason": "not_owner_or_missing"},
        )
        raise APIError("not_found", "Offer not found.", 404)

    store = get_document_store()
    try:
        stream = store.open(offer.storage_key)
    except APIError:
        record(
            "offer.download",
            "deny",
            actor_user_id=user.id,
            resource_type="offer",
            resource_id=offer.id,
            metadata={"reason": "document_missing"},
        )
        raise

    content_type = offer.content_type
    original_filename = offer.original_filename
    sha256 = offer.sha256
    resource_id = offer.id

    record(
        "offer.download",
        "allow",
        actor_user_id=user.id,
        resource_type="offer",
        resource_id=resource_id,
        metadata={"sha256": sha256},
    )

    return send_file(
        stream,
        mimetype=content_type,
        as_attachment=True,
        download_name=original_filename,
        max_age=0,
    )


@bp.patch("/<uuid:offer_id>")
@require_roles("candidate")
def update_offer_status(offer_id: uuid.UUID) -> Response:
    """Let the owner track their offer by marking it Accepted/Declined/Withdrawn."""
    user = current_user()
    offer = _require_owned_offer(offer_id)
    new_status = validate_status_update(json_body())

    if offer.status == "Joined":
        raise APIError(
            "invalid_state", "A joined offer can no longer be changed.", 409
        )

    previous = offer.status
    if previous != new_status:
        offer.status = new_status
        db.session.commit()
        record(
            "offer.update",
            "allow",
            actor_user_id=user.id,
            resource_type="offer",
            resource_id=offer.id,
            metadata={"from": previous, "to": new_status},
        )

    return jsonify({"data": _serialize(offer, detail=True)})


@bp.post("/<uuid:offer_id>/issuer-confirmation")
@require_roles("hr", "company_admin")
def confirm_issued_offer(offer_id: uuid.UUID) -> Response:
    """Let a company representative confirm or deny a candidate-uploaded offer.

    The caller must be an active member of the company the offer names. A
    caller who is not gets ``404`` so the offer's existence is not disclosed.
    """
    user = current_user()
    payload = validate_issuer_confirmation(json_body())

    offer = db.session.get(Offer, offer_id)
    company = verification_service.issuer_company(user)
    if (
        offer is None
        or company is None
        or not verification_service.company_matches_offer(company, offer)
    ):
        record(
            "offer.issuer_confirmation",
            "deny",
            actor_user_id=user.id,
            resource_type="offer",
            resource_id=offer_id,
            metadata={"reason": "not_authorized_issuer"},
        )
        raise APIError("not_found", "Offer not found.", 404)

    if offer.source != "candidate_upload":
        raise APIError(
            "invalid_state",
            "Only candidate-uploaded offers require issuer confirmation.",
            409,
        )

    try:
        verification_service.record_issuer_confirmation(
            offer,
            company=company,
            confirmer=user,
            result=payload["result"],
            note=payload["note"],
        )
    except APIError as exc:
        record(
            "offer.issuer_confirmation",
            "deny",
            actor_user_id=user.id,
            resource_type="offer",
            resource_id=offer.id,
            metadata={"result": payload["result"], "reason": exc.code},
        )
        raise

    status = verification_engine.verification_status(offer)
    record(
        "offer.issuer_confirmation",
        "allow",
        actor_user_id=user.id,
        resource_type="offer",
        resource_id=offer.id,
        metadata={"result": payload["result"], "status": status},
    )
    return jsonify(
        {
            "data": {
                "offer_id": str(offer.id),
                "result": payload["result"],
                "verification_status": status,
                "issuer_confirmed": payload["result"] == "confirmed",
            }
        }
    )
