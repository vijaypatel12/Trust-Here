"""Unit tests for offer-letter modification detection (``app.services.modification_ai``).

Builds real PDFs with PyMuPDF and compares them: identical documents report no
changes, an edited copy raises text / field / font signals without ever being
labelled fake or forged, and unreadable inputs produce an error result instead
of an exception.
"""

from __future__ import annotations

import pymupdf

from app.services.modification_ai import compare_documents


def _make_pdf(path, lines: list[tuple[str, float, str]]) -> None:
    """Create a PDF with explicit (text, x_pos, fontname) per line."""
    doc = pymupdf.open()
    page = doc.new_page(width=595, height=842)
    y = 72
    for text, x_pos, font in lines:
        page.insert_text((x_pos, y), text, fontsize=11, fontname=font)
        y += 22
    doc.save(str(path))
    doc.close()


def test_unchanged_pdfs_report_no_changes_and_high_visual_similarity(tmp_path):
    lines = [
        ("Company Name: TechCorp India Pvt Ltd", 50, "helv"),
        ("Offer ID: OT-2026-1041", 50, "helv"),
        ("Job Role: Software Engineer", 50, "helv"),
        ("Total CTC: INR 18,00,000", 50, "helv"),
        ("Issue Date: 2026-11-20", 50, "helv"),
        ("Joining Date: 2027-01-10", 50, "helv"),
    ]
    orig = tmp_path / "orig.pdf"
    copy = tmp_path / "copy.pdf"
    _make_pdf(orig, lines)
    _make_pdf(copy, lines)

    res = compare_documents(orig, copy)
    assert res["status"] == "completed"
    assert res["text_changes"] == []
    assert res["field_changes"] == []
    assert res["visual_similarity"]["overall_similarity"] == 1.0
    assert res["signals"] == []
    assert "never prove" in res["disclaimer"].lower()


def test_modified_pdf_detects_text_field_visual_and_font_signals(tmp_path):
    orig = tmp_path / "orig.pdf"
    mod = tmp_path / "modified.pdf"

    _make_pdf(
        orig,
        [
            ("Company Name: TechCorp India Pvt Ltd", 50, "helv"),
            ("Offer ID: OT-2026-1041", 50, "helv"),
            ("Job Role: Software Engineer", 50, "helv"),
            ("Total CTC: INR 18,00,000", 50, "helv"),
            ("Joining Date: 2027-01-10", 50, "helv"),
        ],
    )

    # Modified: CTC changed, mixed fonts on one line, shifted alignment
    doc = pymupdf.open()
    page = doc.new_page(width=595, height=842)
    page.insert_text((50, 72), "Company Name: TechCorp India Pvt Ltd", fontsize=11, fontname="helv")
    page.insert_text((50, 94), "Offer ID: OT-2026-1041", fontsize=11, fontname="helv")
    page.insert_text((50, 116), "Job Role: Software Engineer", fontsize=11, fontname="helv")
    page.insert_text((50, 138), "Total CTC: ", fontsize=11, fontname="helv")
    page.insert_text((115, 138), "INR 32,00,000", fontsize=11, fontname="cour")
    page.insert_text((50, 160), "Joining Date: 2027-01-10", fontsize=11, fontname="helv")
    doc.save(str(mod))
    doc.close()

    res = compare_documents(orig, mod)
    assert res["status"] == "completed"
    assert len(res["text_changes"]) >= 1
    assert any(fc["field"] == "ctc" for fc in res["field_changes"])
    signal_types = {s["type"] for s in res["signals"]}
    assert "text_difference" in signal_types
    assert "field_difference" in signal_types
    assert "multiple_fonts_in_line" in signal_types
    # Never labels a document fake or forged
    assert "fake" not in str(res["signals"]).lower()
    assert "forged" not in str(res["signals"]).lower()


def test_missing_and_corrupted_pdfs_handled_gracefully(tmp_path):
    orig = tmp_path / "missing.pdf"
    corrupt = tmp_path / "corrupt.pdf"
    corrupt.write_bytes(b"%PDF-1.7\ncorrupted-bytes")

    res = compare_documents(orig, corrupt)
    assert res["status"] == "error"
    assert res["errors"]["original"] is not None
    assert res["errors"]["uploaded"] is not None
