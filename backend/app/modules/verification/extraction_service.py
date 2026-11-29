"""Application services for offer OCR extraction and authorized verification handoff."""

from __future__ import annotations

import hashlib
import uuid
from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Any

from flask import current_app
from sqlalchemy import func
from sqlalchemy.orm import undefer_group

from app.audit import record
from app.errors import APIError
from app.extensions import db
from app.extraction import (
    COMPENSATION_FIELD_KEYS,
    EXTRACTION_DISCLAIMER,
    NON_COMPENSATION_FIELD_KEYS,
    REQUIRED_IDENTITY_FIELDS,
    UNVERIFIED_VERIFICATION_STATUS,
    EasyOcrEngine,
    OfferExtractionOutcome,
    OfferExtractionService,
    OfferExtractionValidator,
    PyMuPdfReader,
)
from app.models.extraction import OfferExtraction, VerificationSubmission
from app.models.identity import Company, User
from app.models.offers import COMPENSATION_GROUP, Offer, OfferVerification
from app.modules.consent import service as consent_service
from app.modules.verification import service as verification_service
from app.modules.verification.dispatcher import (
    DatabaseVerificationDispatcher,
    VerificationDispatcher,
)
from app.security.rbac import ADMIN_ROLE
from app.storage import get_document_store

_COMPANY_MEMBER_ROLES = ("hr", "company_admin")


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(value: date | datetime | None) -> str | None:
    return value.isoformat() if value is not None else None


def build_default_extraction_service() -> OfferExtractionService:
    """Create an ``OfferExtractionService`` configured from Flask app settings."""
    cfg = current_app.config
    reader = PyMuPdfReader(
        min_embedded_chars=int(cfg.get("EXTRACTION_MIN_EMBEDDED_CHARS", 25)),
        ocr_dpi=int(cfg.get("EXTRACTION_OCR_DPI", 220)),
        max_pages=int(cfg.get("EXTRACTION_MAX_PAGES", 25)),
    )
    ocr = EasyOcrEngine(
        languages=tuple(cfg.get("EASYOCR_LANGUAGES", ("en",))),
        gpu=bool(cfg.get("EASYOCR_GPU", False)),
        model_storage_directory=cfg.get("EASYOCR_MODEL_DIR"),
        download_enabled=bool(cfg.get("EASYOCR_DOWNLOAD_ENABLED", True)),
    )
    validator = OfferExtractionValidator(
        low_confidence_threshold=float(
            cfg.get("EXTRACTION_LOW_CONFIDENCE_THRESHOLD", 0.65)
        )
    )
    return OfferExtractionService(
        pdf_reader=reader,
        ocr_engine=ocr,
        validator=validator,
    )


def _require_approved_company_member(actor: User) -> Company:
    profile = getattr(actor, "hr_profile", None)
    if profile is None or profile.status != "active":
        raise APIError(
            "membership_pending",
            "Your company membership must be active to access verification workflows.",
            403,
        )
    company = profile.company
    if company is None or company.status != "approved":
        raise APIError(
            "company_not_approved",
            "Your organization must be approved before performing verification actions.",
            403,
        )
    return company


def authorize_offer_access(offer_id: uuid.UUID, actor: User) -> Offer:
    """Resolve an offer only when ``actor`` has policy access to it."""
    offer = db.session.get(Offer, offer_id)
    if offer is None:
        raise APIError("not_found", "Offer not found.", 404)

    if actor.role == ADMIN_ROLE:
        return offer

    if actor.role == "candidate":
        if offer.candidate_user_id != actor.id:
            raise APIError("not_found", "Offer not found.", 404)
        return offer

    if actor.role in _COMPANY_MEMBER_ROLES:
        company = _require_approved_company_member(actor)
        if verification_service.company_matches_offer(company, offer):
            return offer
        raise APIError("not_found", "Offer not found.", 404)

    raise APIError("forbidden", "You do not have access to this offer.", 403)


def has_active_compensation_consent(offer: Offer, company: Company) -> bool:
    """Delegate consent lookup to the centralized consent service."""
    if offer.candidate_user_id is None:
        return False
    grant = consent_service.matching_active_grant(
        company, offer.candidate_user_id, offer
    )
    if grant is None:
        return False
    allowed = set(grant.field_scope or ())
    return bool(allowed & {"base_amount", "bonus_amount", "currency", "pay_period"})


def can_view_extracted_compensation(offer: Offer, actor: User) -> bool:
    """Determine if ``actor`` may view deferred extracted compensation columns."""
    if actor.role == "candidate" and offer.candidate_user_id == actor.id:
        return True
    if actor.role in _COMPANY_MEMBER_ROLES:
        company = verification_service.issuer_company(actor)
        if company is not None and company.status == "approved":
            return has_active_compensation_consent(offer, company)
    return False


def _read_and_verify_pdf_bytes(offer: Offer, actor: User) -> bytes:
    """Read stored PDF stream and confirm SHA-256 integrity before PyMuPDF/OCR."""
    store = get_document_store()
    stream = store.open(offer.storage_key)
    try:
        pdf_bytes = stream.read()
    finally:
        stream.close()

    computed_sha256 = hashlib.sha256(pdf_bytes).hexdigest()
    if computed_sha256 != offer.sha256 or len(pdf_bytes) != offer.byte_size:
        db.session.add(
            OfferVerification(
                offer_id=offer.id,
                status="Rejected",
                actor_user_id=actor.id,
                note="Stored document SHA-256 digest mismatch prior to extraction.",
            )
        )
        db.session.commit()
        record(
            "offer.extract",
            "deny",
            actor_user_id=actor.id,
            resource_type="offer",
            resource_id=offer.id,
            metadata={"reason": "hash_mismatch"},
        )
        raise APIError(
            "hash_mismatch",
            "Stored offer bytes failed integrity verification.",
            409,
        )
    return pdf_bytes


def _persist_unverified_extraction(
    offer: Offer,
    outcome: OfferExtractionOutcome,
    actor: User,
) -> OfferExtraction:
    """Save extracted fields strictly as unverified data in ``offer_extractions``."""
    public_fields: dict[str, Any] = {}
    for key in NON_COMPENSATION_FIELD_KEYS:
        if key in outcome.fields:
            public_fields[key] = outcome.fields[key].to_dict()

    for restricted in COMPENSATION_FIELD_KEYS:
        public_fields.pop(restricted, None)

    comp_fields: dict[str, Any] = {}
    for key in COMPENSATION_FIELD_KEYS:
        if key in outcome.fields:
            comp_fields[key] = outcome.fields[key].to_dict()

    confidence_meta = outcome.confidence_summary()
    confidence_public = dict(confidence_meta)
    confidence_public["per_field"] = {
        k: v
        for k, v in confidence_meta["per_field"].items()
        if k not in COMPENSATION_FIELD_KEYS
    }

    ctc_field = outcome.fields.get("ctc")
    fixed_field = outcome.fields.get("fixed_compensation")
    variable_field = outcome.fields.get("variable_compensation")

    currency = next(
        (
            f.currency
            for f in (ctc_field, fixed_field, variable_field)
            if f is not None and f.currency is not None
        ),
        None,
    )
    pay_period = next(
        (
            f.pay_period
            for f in (ctc_field, fixed_field, variable_field)
            if f is not None and f.pay_period is not None
        ),
        None,
    )

    def _decimal_or_none(f) -> Decimal | None:
        if f is not None and isinstance(f.normalized_value, Decimal):
            return f.normalized_value
        return None

    def _date_or_none(key: str) -> date | None:
        f = outcome.fields.get(key)
        if f is not None and isinstance(f.normalized_value, date):
            return f.normalized_value
        return None

    def _str_or_none(key: str, max_len: int) -> str | None:
        f = outcome.fields.get(key)
        if f is not None and f.normalized_value is not None:
            return str(f.normalized_value)[:max_len]
        return None

    extraction = OfferExtraction(
        offer_id=offer.id,
        triggered_by_user_id=actor.id,
        text_source=outcome.text_source,
        extraction_status=outcome.extraction_status,
        verification_disposition="unverified",
        is_verified=False,
        ocr_confidence=(
            Decimal(f"{outcome.ocr_confidence:.4f}")
            if outcome.ocr_confidence is not None
            else None
        ),
        page_count=outcome.page_count,
        extracted_candidate_name=_str_or_none("candidate_name", 200),
        extracted_company_name=_str_or_none("company_name", 200),
        extracted_job_role=_str_or_none("job_role", 200),
        extracted_offer_id=_str_or_none("offer_id", 100),
        extracted_issue_date=_date_or_none("offer_issue_date"),
        extracted_joining_date=_date_or_none("joining_date"),
        extracted_fields_json=public_fields,
        confidence_details_json=confidence_public,
        extracted_currency=currency,
        extracted_ctc_amount=_decimal_or_none(ctc_field),
        extracted_fixed_amount=_decimal_or_none(fixed_field),
        extracted_variable_amount=_decimal_or_none(variable_field),
        extracted_pay_period=pay_period,
        extracted_compensation_meta=comp_fields or None,
        raw_text=outcome.raw_text or None,
        missing_fields=list(outcome.validation.missing_fields),
        validation_report=outcome.validation.to_dict(),
        error_code=outcome.error_code,
        error_message=outcome.error_message,
    )
    db.session.add(extraction)
    db.session.commit()
    return extraction


def _match_claimed_company(offer: Offer, extraction: OfferExtraction) -> Company | None:
    """Resolve an approved company hint for issuer confirmation routing only."""
    if offer.company_id is not None:
        company = db.session.get(Company, offer.company_id)
        if company is not None and company.status == "approved":
            return company
        return None

    candidate_names = [
        n.strip().lower()
        for n in (extraction.extracted_company_name, offer.declared_company_name)
        if isinstance(n, str) and n.strip()
    ]
    if not candidate_names:
        return None

    return (
        db.session.execute(
            db.select(Company).where(
                Company.status == "approved",
                (func.lower(Company.legal_name).in_(candidate_names))
                | (func.lower(Company.display_name).in_(candidate_names)),
            )
        )
        .scalars()
        .first()
    )


def submit_extraction_for_verification(
    offer: Offer,
    *,
    actor: User,
    extraction_id: uuid.UUID | None = None,
    target_channel: str = "dual_review",
    include_consented_compensation: bool = False,
    dispatcher: VerificationDispatcher | None = None,
) -> VerificationSubmission:
    """Dispatch an unverified extraction packet to authorized verifiers."""
    if extraction_id is not None:
        extraction = db.session.execute(
            db.select(OfferExtraction)
            .options(undefer_group(COMPENSATION_GROUP))
            .where(
                OfferExtraction.id == extraction_id,
                OfferExtraction.offer_id == offer.id,
            )
        ).scalar_one_or_none()
        if extraction is None:
            raise APIError("not_found", "Extraction record not found.", 404)
    else:
        extraction = (
            db.session.execute(
                db.select(OfferExtraction)
                .options(undefer_group(COMPENSATION_GROUP))
                .where(OfferExtraction.offer_id == offer.id)
                .order_by(OfferExtraction.created_at.desc(), OfferExtraction.id.desc())
            )
            .scalars()
            .first()
        )
        if extraction is None:
            raise APIError(
                "extraction_not_found",
                "No extraction record exists for this offer yet.",
                404,
            )

    if extraction.extraction_status in {"failed", "needs_password"}:
        raise APIError(
            "extraction_not_ready",
            "Cannot submit a failed or password-locked extraction for verification.",
            409,
            {"error_code": extraction.error_code},
        )

    claimed_company = _match_claimed_company(offer, extraction)

    effective_channel = (
        "admin_queue"
        if target_channel == "company_issuer" and claimed_company is None
        else target_channel
    )

    include_comp = bool(
        include_consented_compensation
        and claimed_company is not None
        and has_active_compensation_consent(offer, claimed_company)
    )

    fields_snapshot = dict(extraction.extracted_fields_json or {})
    if include_comp and extraction.extracted_compensation_meta:
        for key in COMPENSATION_FIELD_KEYS:
            if key in extraction.extracted_compensation_meta:
                fields_snapshot[key] = extraction.extracted_compensation_meta[key]

    payload_snapshot = {
        "offer_id": str(offer.id),
        "extraction_id": str(extraction.id),
        "offer_sha256": offer.sha256,
        "text_source": extraction.text_source,
        "ocr_confidence": (
            float(extraction.ocr_confidence)
            if extraction.ocr_confidence is not None
            else None
        ),
        "fields": fields_snapshot,
        "missing_fields": list(extraction.missing_fields or []),
        "validation": dict(extraction.validation_report or {}),
        "compensation_included": include_comp,
        "is_verified": False,
        "authenticity_proven": False,
        "verification_status": UNVERIFIED_VERIFICATION_STATUS,
        "advisory": EXTRACTION_DISCLAIMER,
    }

    submission_status = (
        "pending_issuer"
        if claimed_company is not None and effective_channel in {"company_issuer", "dual_review"}
        else "pending_review"
    )

    now = _utc_now()
    submission = VerificationSubmission(
        offer_id=offer.id,
        extraction_id=extraction.id,
        submitted_by_user_id=actor.id,
        target_channel=effective_channel,
        claimed_company_id=claimed_company.id if claimed_company else None,
        status=submission_status,
        authenticity_proven=False,
        compensation_included=include_comp,
        dispatched_payload=payload_snapshot,
    )
    extraction.verification_disposition = "submitted_for_verification"
    extraction.submitted_for_verification_at = now

    db.session.add(submission)
    db.session.flush()

    active_dispatcher = dispatcher or DatabaseVerificationDispatcher()
    notified_ids = active_dispatcher.dispatch(
        submission=submission,
        offer=offer,
        actor=actor,
    )
    db.session.commit()

    record(
        "verification.submit",
        "allow",
        actor_user_id=actor.id,
        resource_type="verification_submission",
        resource_id=submission.id,
        metadata={
            "offer_id": str(offer.id),
            "extraction_id": str(extraction.id),
            "target_channel": effective_channel,
            "notified_count": len(notified_ids),
            "compensation_included": include_comp,
        },
    )
    return submission


def run_offer_extraction(
    offer_id: uuid.UUID,
    *,
    actor: User,
    submit_for_verification: bool = True,
    target_channel: str = "dual_review",
    extraction_service: OfferExtractionService | None = None,
    dispatcher: VerificationDispatcher | None = None,
) -> tuple[OfferExtraction, VerificationSubmission | None]:
    """Run PyMuPDF + EasyOCR extraction on ``offer_id`` and save unverified data."""
    offer = authorize_offer_access(offer_id, actor)
    pdf_bytes = _read_and_verify_pdf_bytes(offer, actor)

    service = extraction_service or build_default_extraction_service()
    outcome = service.extract_bytes(pdf_bytes)

    extraction = _persist_unverified_extraction(offer, outcome, actor)

    record(
        "offer.extract",
        "allow",
        actor_user_id=actor.id,
        resource_type="offer_extraction",
        resource_id=extraction.id,
        metadata={
            "offer_id": str(offer.id),
            "text_source": extraction.text_source,
            "extraction_status": extraction.extraction_status,
            "missing_count": len(extraction.missing_fields or []),
        },
    )

    submission: VerificationSubmission | None = None
    if submit_for_verification and extraction.extraction_status in {"extracted", "partial"}:
        submission = submit_extraction_for_verification(
            offer,
            actor=actor,
            extraction_id=extraction.id,
            target_channel=target_channel,
            dispatcher=dispatcher,
        )

    return extraction, submission


def list_offer_extractions(
    offer_id: uuid.UUID, actor: User
) -> tuple[Offer, list[OfferExtraction]]:
    offer = authorize_offer_access(offer_id, actor)
    include_comp = can_view_extracted_compensation(offer, actor)

    stmt = (
        db.select(OfferExtraction)
        .where(OfferExtraction.offer_id == offer.id)
        .order_by(OfferExtraction.created_at.desc(), OfferExtraction.id.desc())
    )
    if include_comp:
        stmt = stmt.options(undefer_group(COMPENSATION_GROUP))

    rows = db.session.execute(stmt).scalars().all()
    return offer, list(rows)


def serialize_extraction(
    extraction: OfferExtraction,
    *,
    include_compensation: bool,
) -> dict[str, Any]:
    """Serialize an unverified extraction while stripping pay if unauthorized."""
    fields_payload = dict(extraction.extracted_fields_json or {})
    confidence_info = dict(extraction.confidence_details_json or {})
    per_field_conf = dict(confidence_info.get("per_field") or {})

    if include_compensation and extraction.extracted_compensation_meta:
        for key in COMPENSATION_FIELD_KEYS:
            if key in extraction.extracted_compensation_meta:
                entry = extraction.extracted_compensation_meta[key]
                fields_payload[key] = entry
                if isinstance(entry, dict) and "confidence" in entry:
                    per_field_conf[key] = entry["confidence"]
    else:
        for key in COMPENSATION_FIELD_KEYS:
            fields_payload.pop(key, None)
            per_field_conf.pop(key, None)

    confidence_info["per_field"] = per_field_conf

    return {
        "id": str(extraction.id),
        "offer_id": str(extraction.offer_id),
        "text_source": extraction.text_source,
        "extraction_status": extraction.extraction_status,
        "verification_disposition": extraction.verification_disposition,
        "is_verified": False,
        "authenticity_proven": False,
        "verification_status": UNVERIFIED_VERIFICATION_STATUS,
        "page_count": extraction.page_count,
        "ocr_confidence": (
            float(extraction.ocr_confidence)
            if extraction.ocr_confidence is not None
            else None
        ),
        "extraction_confidence": confidence_info,
        "fields": fields_payload,
        "missing_fields": list(extraction.missing_fields or []),
        "validation": dict(extraction.validation_report or {}),
        "compensation_included": include_compensation,
        "error_code": extraction.error_code,
        "error_message": extraction.error_message,
        "submitted_for_verification_at": _iso(extraction.submitted_for_verification_at),
        "created_at": _iso(extraction.created_at),
        "advisory": EXTRACTION_DISCLAIMER,
    }


def serialize_submission(submission: VerificationSubmission) -> dict[str, Any]:
    return {
        "id": str(submission.id),
        "offer_id": str(submission.offer_id),
        "extraction_id": str(submission.extraction_id),
        "target_channel": submission.target_channel,
        "claimed_company_id": (
            str(submission.claimed_company_id) if submission.claimed_company_id else None
        ),
        "status": submission.status,
        "authenticity_proven": False,
        "compensation_included": submission.compensation_included,
        "payload": dict(submission.dispatched_payload or {}),
        "decision": submission.decision,
        "decision_note": submission.decision_note,
        "reviewed_by_user_id": (
            str(submission.reviewed_by_user_id) if submission.reviewed_by_user_id else None
        ),
        "reviewed_at": _iso(submission.reviewed_at),
        "created_at": _iso(submission.created_at),
    }


def list_authorized_submissions(
    *, actor: User, status_filter: str | None = None
) -> list[VerificationSubmission]:
    """List verification submissions scoped to an admin or approved company HR."""
    if actor.role == ADMIN_ROLE:
        filters = []
    elif actor.role in _COMPANY_MEMBER_ROLES:
        company = _require_approved_company_member(actor)
        filters = [VerificationSubmission.claimed_company_id == company.id]
    else:
        raise APIError(
            "forbidden",
            "Only administrators or approved company representatives may view verification submissions.",
            403,
        )

    if status_filter is not None:
        filters.append(VerificationSubmission.status == status_filter)

    return list(
        db.session.execute(
            db.select(VerificationSubmission)
            .where(*filters)
            .order_by(VerificationSubmission.created_at.desc())
        )
        .scalars()
        .all()
    )


def get_authorized_submission(
    submission_id: uuid.UUID,
    *,
    actor: User,
) -> VerificationSubmission:
    submission = db.session.get(VerificationSubmission, submission_id)
    if submission is None:
        raise APIError("not_found", "Verification submission not found.", 404)

    if actor.role == ADMIN_ROLE:
        return submission

    offer = db.session.get(Offer, submission.offer_id)
    if actor.role == "candidate":
        if offer is not None and offer.candidate_user_id == actor.id:
            return submission
        raise APIError("not_found", "Verification submission not found.", 404)

    if actor.role in _COMPANY_MEMBER_ROLES:
        company = _require_approved_company_member(actor)
        if submission.claimed_company_id == company.id or (
            offer is not None and verification_service.company_matches_offer(company, offer)
        ):
            return submission
        raise APIError("not_found", "Verification submission not found.", 404)

    raise APIError("forbidden", "Access denied.", 403)


def record_authorized_submission_decision(
    submission_id: uuid.UUID,
    *,
    actor: User,
    decision: str,
    note: str,
) -> VerificationSubmission:
    """Delegate human decision on a verification submission via existing verification rules."""
    if actor.role == "candidate":
        record(
            "verification.decision",
            "deny",
            actor_user_id=actor.id,
            resource_type="verification_submission",
            resource_id=submission_id,
            metadata={"reason": "candidate_cannot_verify"},
        )
        raise APIError(
            "forbidden",
            "Candidates are not authorized to verify offer documents.",
            403,
        )

    submission = db.session.get(VerificationSubmission, submission_id)
    if submission is None:
        raise APIError("not_found", "Verification submission not found.", 404)

    offer = db.session.get(Offer, submission.offer_id)
    assert offer is not None

    if actor.role in _COMPANY_MEMBER_ROLES:
        company = _require_approved_company_member(actor)
        company_matches = (
            submission.claimed_company_id == company.id
            or verification_service.company_matches_offer(company, offer)
        )
        if not company_matches:
            record(
                "verification.decision",
                "deny",
                actor_user_id=actor.id,
                resource_type="verification_submission",
                resource_id=submission.id,
                metadata={"reason": "wrong_company_tenant"},
            )
            raise APIError("not_found", "Verification submission not found.", 404)

        if submission.status == "decided":
            raise APIError(
                "invalid_state",
                "A decision has already been recorded for this verification submission.",
                409,
            )

        if decision == "Expired":
            raise APIError(
                "forbidden",
                "Only administrators may mark a verification submission Expired.",
                403,
            )

        result = "confirmed" if decision == "Verified" else "denied"
        verification_service.record_issuer_confirmation(
            offer,
            company=company,
            confirmer=actor,
            result=result,
            note=note,
        )
        now = _utc_now()
        submission.reviewed_by_user_id = actor.id
        submission.reviewed_at = now
        submission.decision_note = note
        if result == "confirmed":
            # Confirmed by issuer -> moves to admin queue for final review unless already decided.
            submission.status = "pending_review"
        else:
            submission.status = "decided"
            submission.decision = "Rejected"
        db.session.commit()
        record(
            "verification.submission_decision",
            "allow",
            actor_user_id=actor.id,
            resource_type="verification_submission",
            resource_id=submission.id,
            metadata={"offer_id": str(offer.id), "issuer_result": result},
        )
        return submission

    if actor.role != ADMIN_ROLE:
        raise APIError("forbidden", "You are not authorized to decide verifications.", 403)

    if submission.status == "decided":
        raise APIError(
            "invalid_state",
            "A decision has already been recorded for this verification submission.",
            409,
        )

    extraction = db.session.get(OfferExtraction, submission.extraction_id)
    now = _utc_now()

    if decision == "Verified":
        if extraction is not None:
            missing_req = [
                f for f in REQUIRED_IDENTITY_FIELDS if f in (extraction.missing_fields or [])
            ]
            if missing_req:
                raise APIError(
                    "verify_preconditions_failed",
                    "Cannot mark offer Verified when required identity fields are missing.",
                    409,
                    {"missing": missing_req},
                )
        verification_service.record_decision(
            offer, decision="verify", actor=actor, note=note
        )
        if offer.company_id is None and submission.claimed_company_id is not None:
            offer.company_id = submission.claimed_company_id
    elif decision == "Rejected":
        verification_service.record_decision(
            offer, decision="reject", actor=actor, note=note
        )
    elif decision == "Expired":
        verification_service.expire_offer(offer, actor_user_id=actor.id, note=note)

    submission.status = "decided"
    submission.decision = decision
    submission.reviewed_by_user_id = actor.id
    submission.reviewed_at = now
    submission.decision_note = note
    db.session.commit()

    record(
        "verification.submission_decision",
        "allow",
        actor_user_id=actor.id,
        resource_type="verification_submission",
        resource_id=submission.id,
        metadata={"offer_id": str(offer.id), "decision": decision},
    )
    return submission
