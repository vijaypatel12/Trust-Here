"""Public OCR pipeline entrypoints."""

from __future__ import annotations

from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from app.services.ocr.config import get_confidence_threshold
from app.services.ocr.field_extractor import extract_fields_from_pages
from app.services.ocr.pdf_processor import extract_text

# Fewer found fields than this downgrades an otherwise confident result to "partial".
MIN_FIELDS_FOR_SUCCESS = 4
UNVERIFIED_WARNING = (
    "Machine-extracted fields are unverified and do not prove document genuineness."
)


def extract_fields(pdf_path: str | Path) -> dict[str, Any]:
    """Extract structured offer fields from a PDF path."""
    text_res = extract_text(pdf_path)
    if text_res["status"] == "failed":
        return {"status": "failed", "error": text_res.get("error"), "fields": {}}
    fields = extract_fields_from_pages(text_res["pages"])
    return {"status": "success", "fields": fields}


def process_offer_pdf(pdf_path: str | Path) -> dict[str, Any]:
    """Run full OCR + field extraction pipeline and return structured summary."""
    now = datetime.now(UTC).isoformat()
    text_res = extract_text(pdf_path)

    if text_res["status"] == "failed":
        return {
            "status": "failed",
            "pdf_type": text_res.get("pdf_type", "unknown"),
            "pages": text_res.get("pages", []),
            "full_text": "",
            "fields": {},
            "average_confidence": None,
            "warnings": [text_res.get("error", "Extraction failed.")],
            "processed_at": now,
        }

    fields = extract_fields_from_pages(text_res["pages"])
    avg_conf = text_res.get("average_confidence")
    threshold = get_confidence_threshold()
    warnings: list[str] = [UNVERIFIED_WARNING]

    found_count = sum(1 for f in fields.values() if f["found"])
    if avg_conf is not None and avg_conf < threshold:
        status = "low_confidence"
        warnings.append(
            f"Average OCR confidence ({avg_conf:.2f}) is below threshold "
            f"({threshold:.2f}); manual review required."
        )
    elif found_count < MIN_FIELDS_FOR_SUCCESS:
        status = "partial"
        warnings.append("Some offer fields could not be extracted from the document.")
    else:
        status = "success"

    return {
        "status": status,
        "pdf_type": text_res["pdf_type"],
        "pages": text_res["pages"],
        "full_text": text_res["full_text"],
        "fields": fields,
        "average_confidence": avg_conf,
        "warnings": warnings,
        "processed_at": now,
    }
