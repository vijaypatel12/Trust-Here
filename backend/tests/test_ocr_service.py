"""Unit tests for the OCR service in ``app/services/ocr``.

Covers text and field extraction from a digital (text-layer) PDF, CTC and date
normalisation, the Tesseract fallback for scanned PDFs including the
low-confidence flag, and graceful failure for missing, empty and corrupt files
and for a missing OCR toolchain. Tesseract and Poppler are stubbed, so no
external binary is needed.
"""

from __future__ import annotations

import io
from types import SimpleNamespace

import pymupdf
import pytest
from PIL import Image, ImageDraw

from app.services.ocr import extract_fields, extract_text, process_offer_pdf
from app.services.ocr.field_extractor import _normalize_ctc, _normalize_date


def _make_digital_pdf(path, lines: list[str]) -> None:
    doc = pymupdf.open()
    page = doc.new_page(width=595, height=842)
    y = 72
    for ln in lines:
        page.insert_text((50, y), ln, fontsize=11)
        y += 20
    doc.save(str(path))
    doc.close()


def _make_scanned_pdf(path) -> None:
    img = Image.new("RGB", (600, 800), color="white")
    draw = ImageDraw.Draw(img)
    draw.text((50, 60), "Scanned Offer", fill="black")
    buf = io.BytesIO()
    img.save(buf, format="PNG")

    doc = pymupdf.open()
    page = doc.new_page(width=595, height=842)
    page.insert_image(pymupdf.Rect(0, 0, 595, 842), stream=buf.getvalue())
    doc.save(str(path))
    doc.close()


def test_digital_pdf_extracts_text_and_fields(tmp_path):
    pdf = tmp_path / "digital.pdf"
    _make_digital_pdf(
        pdf,
        [
            "Company Name: TechCorp India Pvt Ltd",
            "Candidate Name: Priya Sharma",
            "Job Role: Software Engineer",
            "Offer ID: OT-2026-1041",
            "Total CTC: INR 6.5 lakh",
            "Issue Date: 12 March 2026",
            "Joining Date: 01/04/2026",
            "Contact: hr@techcorp.example",
        ],
    )
    res = process_offer_pdf(pdf)
    assert res["status"] == "success"
    assert res["pdf_type"] == "digital"
    assert res["average_confidence"] == 1.0
    assert res["fields"]["company_name"]["value"] == "TechCorp India Pvt Ltd"
    assert res["fields"]["candidate_name"]["value"] == "Priya Sharma"
    assert res["fields"]["ctc"]["value"] == 650000.0
    assert res["fields"]["issue_date"]["value"] == "2026-03-12"
    assert res["fields"]["joining_date"]["value"] == "2026-04-01"
    assert res["fields"]["hr_email"]["value"] == "hr@techcorp.example"
    assert res["fields"]["hr_email_domain"]["value"] == "techcorp.example"
    # Missing field returns None, never guessed
    assert res["fields"]["expiry_date"]["found"] is False
    assert res["fields"]["expiry_date"]["value"] is None


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("6 LPA", 600000.0),
        ("6,00,000", 600000.0),
        ("INR 6.5 lakh", 650000.0),
    ],
)
def test_ctc_is_normalized_to_an_annual_rupee_amount(raw, expected):
    assert _normalize_ctc(raw) == expected


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("12 March 2026", "2026-03-12"),
        ("15-05-2026", "2026-05-15"),
        ("2026/06/01", "2026-06-01"),
    ],
)
def test_date_is_normalized_to_iso_format(raw, expected):
    assert _normalize_date(raw) == expected


def test_scanned_pdf_ocr_fallback_and_low_confidence_flag(tmp_path, monkeypatch):
    pdf = tmp_path / "scanned.pdf"
    _make_scanned_pdf(pdf)

    monkeypatch.setattr(
        "app.services.ocr.pdf_processor.convert_from_path",
        lambda *a, **kw: [Image.new("RGB", (600, 800), color="white")],
    )

    class _FakeTess:
        """Stands in for the ``pytesseract`` module used by the PDF processor."""

        # Mirrors the real ``pytesseract.pytesseract.tesseract_cmd`` setting.
        pytesseract = SimpleNamespace(tesseract_cmd="tesseract")

        @staticmethod
        def get_languages(config=""):
            return ["eng"]

        @staticmethod
        def image_to_data(img, lang="eng", output_type=None):
            return {
                "text": ["Company", "Name:", "Acme", "Corp", "CTC:", "6", "LPA"],
                "left": [10, 80, 140, 200, 10, 60, 90],
                "top": [10, 10, 10, 10, 40, 40, 40],
                "conf": ["45", "42", "48", "40", "50", "44", "46"],
            }

    monkeypatch.setattr("app.services.ocr.pdf_processor.pytesseract", _FakeTess)

    res = process_offer_pdf(pdf)
    assert res["pdf_type"] == "scanned"
    assert res["status"] == "low_confidence"
    assert res["average_confidence"] is not None and res["average_confidence"] < 0.6


def test_corrupted_empty_missing_and_missing_poppler_handled_gracefully(tmp_path, monkeypatch):
    missing = tmp_path / "nope.pdf"
    assert extract_text(missing)["status"] == "failed"

    empty = tmp_path / "empty.pdf"
    empty.write_bytes(b"")
    assert extract_text(empty)["status"] == "failed"

    corrupt = tmp_path / "corrupt.pdf"
    corrupt.write_bytes(b"%PDF-1.7\nbad-bytes")
    assert extract_fields(corrupt)["status"] == "failed"

    scanned = tmp_path / "scan.pdf"
    _make_scanned_pdf(scanned)

    def _poppler_missing(*args, **kwargs):
        raise RuntimeError("poppler not found")

    monkeypatch.setattr("app.services.ocr.pdf_processor.convert_from_path", _poppler_missing)
    err_res = process_offer_pdf(scanned)
    assert err_res["status"] == "failed"
    assert "poppler" in err_res["warnings"][0].lower()
