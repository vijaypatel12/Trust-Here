"""Unit and integration tests for the PyMuPDF + EasyOCR offer extraction pipeline.

Part 1 runs the pipeline on synthetic PDFs (text layer, image-only scan, hybrid,
encrypted, corrupt) with a stubbed EasyOCR reader, checking field parsing,
confidence reporting and validation. Part 2 drives the HTTP flow: extraction is
stored as unverified, compensation stays private, and only an issuer
confirmation followed by an administrator decision reaches ``Verified``.
"""

from __future__ import annotations

import io
from datetime import date
from decimal import Decimal

import numpy as np
import pymupdf
from PIL import Image, ImageDraw

from app.extensions import db
from app.extraction import (
    EasyOcrEngine,
    OfferExtractionService,
    PyMuPdfReader,
    extract_offer_document,
)
from app.models.extraction import OfferExtraction
from app.models.offers import Offer, OfferVerification
from tests.helpers import (
    activate_member,
    bearer,
    register_candidate,
    register_member,
    set_role,
    upload_offer_ok,
)

CAND = "cand_extract@example.com"
HR = "hr@techcorp.example"
ADMIN = "admin_extract@example.com"


# --------------------------------------------------------------------------- #
# Synthetic PDF Generators (real PyMuPDF documents)
# --------------------------------------------------------------------------- #
def build_text_pdf(lines: list[str], *, password: str | None = None) -> bytes:
    doc = pymupdf.open()
    page = doc.new_page(width=595, height=842)
    y = 72
    for line in lines:
        page.insert_text((50, y), line, fontsize=11)
        y += 20
        if y > 780:
            page = doc.new_page(width=595, height=842)
            y = 72
    if password:
        buf = doc.tobytes(
            encryption=pymupdf.PDF_ENCRYPT_AES_256,
            owner_pw=password,
            user_pw=password,
        )
    else:
        buf = doc.tobytes()
    doc.close()
    return buf


def build_image_only_pdf(text_lines: list[str]) -> bytes:
    """Create a real scanned-style PDF containing an embedded raster PNG image and no text layer."""
    img = Image.new("RGB", (900, 1200), color="white")
    draw = ImageDraw.Draw(img)
    y = 60
    for line in text_lines:
        draw.text((50, y), line, fill="black")
        y += 40
    img_buf = io.BytesIO()
    img.save(img_buf, format="PNG")

    doc = pymupdf.open()
    page = doc.new_page(width=595, height=842)
    page.insert_image(pymupdf.Rect(0, 0, 595, 842), stream=img_buf.getvalue())
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


def build_hybrid_pdf(page1_lines: list[str], page2_scan_lines: list[str]) -> bytes:
    doc = pymupdf.open()
    p1 = doc.new_page(width=595, height=842)
    y = 72
    for line in page1_lines:
        p1.insert_text((50, y), line, fontsize=11)
        y += 20

    img = Image.new("RGB", (900, 1200), color="white")
    draw = ImageDraw.Draw(img)
    draw.text((50, 60), "\n".join(page2_scan_lines), fill="black")
    img_buf = io.BytesIO()
    img.save(img_buf, format="PNG")
    p2 = doc.new_page(width=595, height=842)
    p2.insert_image(pymupdf.Rect(0, 0, 595, 842), stream=img_buf.getvalue())
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


class _FakeEasyOcrReader:
    """Deterministic stub mimicking ``easyocr.Reader.readtext(..., detail=1)``."""

    def __init__(self, page_outputs: list[list[tuple[list[list[float]], str, float]]]):
        self.page_outputs = page_outputs
        self.calls = 0

    def readtext(self, image_rgb: np.ndarray, detail: int = 1, paragraph: bool = False):
        assert detail == 1
        assert paragraph is False
        assert isinstance(image_rgb, np.ndarray) and image_rgb.ndim == 3
        idx = min(self.calls, len(self.page_outputs) - 1)
        self.calls += 1
        return self.page_outputs[idx]


# --------------------------------------------------------------------------- #
# 1. Pure Unit Tests: PyMuPDF + EasyOCR + Parser + Validator
# --------------------------------------------------------------------------- #
def test_extracts_all_9_fields_from_text_based_pdf_as_unverified():
    pdf = build_text_pdf(
        [
            "TechCorp India Pvt. Ltd.",
            "Offer ID: OT-2026-1041   Offer Issue Date: 24 Nov 2026",
            "Candidate Name: Priya Sharma",
            "Company Name: TechCorp India Pvt. Ltd.",
            "Job Role: Software Development Engineer II",
            "Total CTC: INR 24,50,000 per annum",
            "Fixed Compensation: INR 19,50,000",
            "Variable Compensation: INR 5,00,000",
            "Joining Date: 2027-01-15",
        ]
    )
    outcome = extract_offer_document(pdf)

    assert outcome.text_source == "embedded"
    assert outcome.extraction_status == "extracted"
    assert outcome.is_verified is False
    assert outcome.authenticity_proven is False
    assert outcome.verification_status == "Pending Verification"
    # Embedded text extraction has no OCR probabilistic confidence
    assert outcome.ocr_confidence is None
    assert outcome.confidence_summary()["available"] is False

    assert outcome.fields["candidate_name"].normalized_value == "Priya Sharma"
    assert outcome.fields["company_name"].normalized_value == "TechCorp India Pvt. Ltd."
    assert outcome.fields["job_role"].normalized_value == "Software Development Engineer II"
    assert outcome.fields["offer_id"].normalized_value == "OT-2026-1041"
    assert outcome.fields["offer_issue_date"].normalized_value == date(2026, 11, 24)
    assert outcome.fields["joining_date"].normalized_value == date(2027, 1, 15)
    assert outcome.fields["ctc"].normalized_value == Decimal("2450000.00")
    assert outcome.fields["ctc"].currency == "INR"
    assert outcome.fields["fixed_compensation"].normalized_value == Decimal("1950000.00")
    assert outcome.fields["variable_compensation"].normalized_value == Decimal("500000.00")
    assert outcome.validation.is_valid is True
    assert outcome.validation.missing_fields == ()


def test_scanned_pdf_triggers_easyocr_and_reports_confidence():
    scanned_pdf = build_image_only_pdf(["Scanned Offer Image"])
    fake_reader = _FakeEasyOcrReader(
        [
            [
                ([[40, 40], [220, 40], [220, 62], [40, 62]], "Candidate Name:", 0.96),
                ([[235, 42], [420, 42], [420, 64], [235, 64]], "Aarav Verma", 0.94),
                ([[40, 80], [220, 80], [220, 102], [40, 102]], "Company Name:", 0.95),
                ([[235, 81], [470, 81], [470, 103], [235, 103]], "CloudScale Systems", 0.92),
                ([[40, 120], [200, 120], [200, 142], [40, 142]], "Job Role:", 0.97),
                ([[215, 120], [410, 120], [410, 142], [215, 142]], "Data Engineer", 0.91),
                ([[40, 160], [180, 160], [180, 182], [40, 182]], "Offer ID:", 0.90),
                ([[200, 160], [360, 160], [360, 182], [200, 182]], "CS-2026-882", 0.89),
                ([[40, 200], [180, 200], [180, 222], [40, 222]], "Total CTC:", 0.95),
                ([[200, 200], [350, 200], [350, 222], [200, 222]], "18.5 LPA", 0.88),
            ]
        ]
    )
    service = OfferExtractionService(
        pdf_reader=PyMuPdfReader(),
        ocr_engine=EasyOcrEngine(reader=fake_reader),
    )

    outcome = service.extract_bytes(scanned_pdf)
    assert fake_reader.calls == 1
    assert outcome.text_source == "ocr"
    assert outcome.extraction_status == "partial"
    assert outcome.is_verified is False
    assert outcome.authenticity_proven is False
    assert outcome.ocr_confidence is not None
    assert 0.85 <= outcome.ocr_confidence <= 0.98
    assert outcome.confidence_summary()["available"] is True

    assert outcome.fields["candidate_name"].normalized_value == "Aarav Verma"
    assert outcome.fields["candidate_name"].confidence is not None
    assert outcome.fields["ctc"].normalized_value == Decimal("1850000.00")
    assert set(outcome.validation.missing_fields) == {
        "fixed_compensation",
        "variable_compensation",
        "offer_issue_date",
        "joining_date",
    }

    # Default unverified serialization omits compensation fields for privacy
    public_payload = outcome.to_unverified_payload(include_compensation=False)
    assert "ctc" not in public_payload["fields"]
    assert public_payload["is_verified"] is False
    assert public_payload["authenticity_proven"] is False


def test_hybrid_pdf_combines_embedded_and_ocr_pages():
    hybrid = build_hybrid_pdf(
        [
            "Candidate Name: Meera Nair",
            "Company Name: FinEdge Solutions",
            "Job Role: Product Analyst",
            "Offer ID: FE-2026-309",
        ],
        ["Compensation Annexure"],
    )
    fake_reader = _FakeEasyOcrReader(
        [
            [
                ([[40, 40], [200, 40], [200, 62], [40, 62]], "Annual CTC: INR 15,00,000", 0.87),
                ([[40, 80], [250, 80], [250, 102], [40, 102]], "Fixed Pay: INR 12,00,000", 0.85),
                (
                    [[40, 120], [260, 120], [260, 142], [40, 142]],
                    "Variable Pay: INR 3,00,000",
                    0.86,
                ),
            ]
        ]
    )
    service = OfferExtractionService(ocr_engine=EasyOcrEngine(reader=fake_reader))
    outcome = service.extract_bytes(hybrid)

    assert outcome.text_source == "hybrid"
    assert outcome.fields["candidate_name"].source == "embedded"
    assert outcome.fields["candidate_name"].confidence is None
    assert outcome.fields["ctc"].source == "ocr"
    assert outcome.fields["ctc"].confidence is not None
    assert outcome.ocr_confidence is not None


def test_handles_missing_fields_placeholders_and_consistency_errors():
    pdf = build_text_pdf(
        [
            "Candidate Name: Rohan Gupta",
            "Company Name: Acme Corp",
            "Job Role: Backend Developer",
            "Offer Issue Date: 2026-12-10",
            "Joining Date: 2026-11-01",
            "Total CTC: INR 12,00,000",
            "Fixed Compensation: INR 15,00,000",
            "Offer ID: TBD",
        ]
    )
    outcome = extract_offer_document(pdf)

    assert outcome.extraction_status == "partial"
    assert outcome.validation.is_valid is False
    error_codes = {err.code for err in outcome.validation.errors}
    assert "joining_before_issue_date" in error_codes
    assert "fixed_exceeds_ctc" in error_codes
    assert "offer_id" in outcome.validation.missing_fields
    assert "variable_compensation" in outcome.validation.missing_fields


def test_encrypted_and_invalid_pdfs_fail_cleanly():
    encrypted = build_text_pdf(["Candidate Name: Locked User"], password="secret")
    locked_outcome = extract_offer_document(encrypted)
    assert locked_outcome.extraction_status == "needs_password"
    assert locked_outcome.error_code == "needs_password"
    assert locked_outcome.is_verified is False

    corrupt_outcome = extract_offer_document(b"%PDF-1.7\ncorrupted bytes without xref")
    assert corrupt_outcome.extraction_status == "failed"
    assert corrupt_outcome.error_code == "invalid_pdf"
    assert corrupt_outcome.is_verified is False


# --------------------------------------------------------------------------- #
# 2. Flask API & Persistence Tests: Unverified storage + Authorized Handoff
# --------------------------------------------------------------------------- #
def decide_submission(client, token, submission_id, note):
    """Post a ``Verified`` decision on a verification submission."""
    return client.post(
        f"/api/v1/verification/submissions/{submission_id}/decision",
        headers=bearer(token),
        json={"decision": "Verified", "note": note},
    )


def test_extraction_saves_unverified_data_respects_pay_privacy_and_dispatches_verification(client):
    cand_tok = register_candidate(client, CAND, display_name="Test User")
    hr_tok = register_member(
        client, HR, "hr", ("TechCorp India Pvt Ltd", "techcorp.example"), display_name="Test User"
    )
    activate_member(HR)

    admin_tok = register_candidate(client, ADMIN, display_name="Test User")
    set_role(ADMIN, "administrator")

    pdf_bytes = build_text_pdf(
        [
            "Candidate Name: Priya Sharma",
            "Company Name: TechCorp India Pvt Ltd",
            "Job Role: SDE II",
            "Offer ID: TC-2026-901",
            "Offer Issue Date: 2026-11-20",
            "Joining Date: 2027-01-10",
            "Total CTC: INR 24,00,000",
            "Fixed Compensation: INR 20,00,000",
            "Variable Compensation: INR 4,00,000",
        ]
    )
    offer_id = upload_offer_ok(
        client,
        cand_tok,
        content=pdf_bytes,
        role_title="SDE II",
        company="TechCorp India Pvt Ltd",
        candidate="Priya Sharma",
        issued_on=None,
    )["id"]

    # Trigger extraction + authorized verification dispatch
    ext_resp = client.post(
        f"/api/v1/verification/offers/{offer_id}/extract",
        headers=bearer(cand_tok),
        json={"submit_for_verification": True, "target_channel": "dual_review"},
    )
    assert ext_resp.status_code == 201, ext_resp.get_json()
    payload = ext_resp.get_json()["data"]

    extraction_dto = payload["extraction"]
    submission_dto = payload["submission"]

    # Always saved as unverified; never treated as proof
    assert extraction_dto["is_verified"] is False
    assert extraction_dto["authenticity_proven"] is False
    assert extraction_dto["verification_status"] == "Pending Verification"
    # Candidate owner can view own extracted CTC
    assert extraction_dto["compensation_included"] is True
    assert extraction_dto["fields"]["ctc"]["value"] == "2400000.00"

    # Submitted verification packet excludes compensation by default for privacy
    assert submission_dto["authenticity_proven"] is False
    assert submission_dto["compensation_included"] is False
    assert "ctc" not in submission_dto["payload"]["fields"]

    # Database invariant check
    db_offer = db.session.get(Offer, offer_id)
    assert db_offer.company_id is None
    assert db_offer.base_amount is None
    db_ext = db.session.get(OfferExtraction, extraction_dto["id"])
    assert db_ext.is_verified is False

    # HR reading extractions without consent NEVER receives compensation fields
    hr_read = client.get(
        f"/api/v1/verification/offers/{offer_id}/extractions",
        headers=bearer(hr_tok),
    )
    assert hr_read.status_code == 200
    hr_ext = hr_read.get_json()["data"]["extractions"][0]
    assert hr_ext["compensation_included"] is False
    assert "ctc" not in hr_ext["fields"]

    # Candidate cannot self-verify submission -> 403
    self_verify = decide_submission(
        client, cand_tok, submission_dto["id"], "Trying to self-verify"
    )
    assert self_verify.status_code == 403

    # Approved company HR confirms issuance -> moves to pending_review for admin decision
    hr_confirm = decide_submission(
        client, hr_tok, submission_dto["id"], "Confirmed issued in company portal"
    )
    assert hr_confirm.status_code == 200, hr_confirm.get_json()
    assert hr_confirm.get_json()["data"]["status"] == "pending_review"

    # Authorized admin completes verification -> OfferVerification becomes Verified
    admin_verify = decide_submission(
        client, admin_tok, submission_dto["id"], "Issuer confirmed and extracted fields valid"
    )
    assert admin_verify.status_code == 200, admin_verify.get_json()
    assert admin_verify.get_json()["data"]["decision"] == "Verified"

    latest_verif = (
        db.session.execute(
            db.select(OfferVerification)
            .where(OfferVerification.offer_id == db_offer.id)
            .order_by(OfferVerification.created_at.desc(), OfferVerification.id.desc())
        )
        .scalars()
        .first()
    )
    assert latest_verif.status == "Verified"
