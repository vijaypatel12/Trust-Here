"""Text, field, and font/layout extraction using pdfplumber with pytesseract OCR fallback."""

from __future__ import annotations

import re
from collections import defaultdict
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import pdfplumber

try:
    from pdf2image import convert_from_path
except ImportError:  # pragma: no cover
    convert_from_path = None

try:
    import pytesseract
    from pytesseract import Output as TesseractOutput
except ImportError:  # pragma: no cover
    pytesseract = None
    TesseractOutput = None

_FIELD_PATTERNS: dict[str, re.Pattern[str]] = {
    "company_name": re.compile(
        r"^(?:Company(?:\s+Name)?|Organization|Employer)\s*[:\-]\s*(.+)$",
        re.IGNORECASE,
    ),
    "job_role": re.compile(
        r"^(?:Job\s+Role|Role|Position|Designation|Job\s+Title)\s*[:\-]\s*(.+)$",
        re.IGNORECASE,
    ),
    "ctc": re.compile(
        r"^(?:Total\s+CTC|Annual\s+CTC|CTC|Cost\s+to\s+Company|Total\s+Compensation)\s*[:\-]\s*(.+)$",
        re.IGNORECASE,
    ),
    "offer_id": re.compile(
        r"^(?:Offer\s+ID|Offer\s+No\.?|Offer\s+Ref(?:erence)?)\s*[:\-]\s*(.+)$",
        re.IGNORECASE,
    ),
    "offer_issue_date": re.compile(
        r"^(?:Offer\s+Issue\s+Date|Issue\s+Date|Issued\s+On|Date)\s*[:\-]\s*(.+)$",
        re.IGNORECASE,
    ),
    "joining_date": re.compile(
        r"^(?:Joining\s+Date|Date\s+of\s+Joining|Start\s+Date|DOJ)\s*[:\-]\s*(.+)$",
        re.IGNORECASE,
    ),
}


@dataclass(frozen=True)
class ExtractedDoc:
    text: str
    paragraphs: list[str]
    source: str  # "pdfplumber", "pytesseract", or "error"
    ocr_confidence: float | None
    fields: dict[str, dict[str, Any]]
    layout_signals: list[dict[str, Any]] = field(default_factory=list)
    error: str | None = None


def _extract_fields_from_lines(
    lines: list[str], *, confidence: float | None
) -> dict[str, dict[str, Any]]:
    found: dict[str, dict[str, Any]] = {}
    for line in lines:
        stripped = line.strip()
        if not stripped:
            continue
        for key, pattern in _FIELD_PATTERNS.items():
            if key in found:
                continue
            m = pattern.match(stripped)
            if m:
                found[key] = {
                    "value": m.group(1).strip(),
                    "confidence": confidence,
                }
    return found


def _analyze_pdfplumber_layout(page: Any, page_num: int) -> list[dict[str, Any]]:
    """Detect multiple fonts on a single line or inconsistent left-margin alignment."""
    signals: list[dict[str, Any]] = []
    chars = getattr(page, "chars", None) or []
    if not chars:
        return signals

    lines_by_y: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for ch in chars:
        if not str(ch.get("text", "")).strip():
            continue
        y_bucket = round(float(ch.get("top", 0.0)) / 3.0) * 3
        lines_by_y[y_bucket].append(ch)

    left_margins: list[float] = []
    for y_bucket, row_chars in sorted(lines_by_y.items()):
        fonts = {ch.get("fontname") for ch in row_chars if ch.get("fontname")}
        if len(fonts) > 1:
            sample = "".join(ch.get("text", "") for ch in row_chars)[:80]
            signals.append(
                {
                    "type": "multiple_fonts_in_line",
                    "page": page_num,
                    "detail": f"Multiple fonts ({len(fonts)}) detected on line: '{sample}'",
                }
            )
        min_x = min(float(ch.get("x0", 0.0)) for ch in row_chars)
        left_margins.append(round(min_x, 1))

    if len(set(left_margins)) >= 5:
        signals.append(
            {
                "type": "inconsistent_alignment",
                "page": page_num,
                "detail": f"Detected {len(set(left_margins))} distinct left-margin offsets on page {page_num}.",
            }
        )
    return signals


def _ocr_fallback(path: Path) -> tuple[str, float | None, str | None]:
    if convert_from_path is None or pytesseract is None or TesseractOutput is None:
        return "", None, "pytesseract or pdf2image not installed"
    try:
        images = convert_from_path(str(path), dpi=200)
    except Exception as exc:  # noqa: BLE001
        return "", None, f"pdf2image failed (poppler required): {exc}"

    texts: list[str] = []
    confs: list[float] = []
    try:
        for img in images:
            data = pytesseract.image_to_data(img, output_type=TesseractOutput.DICT)
            words = [w for w in data.get("text", []) if str(w).strip()]
            texts.append(" ".join(words))
            for raw_conf in data.get("conf", []):
                try:
                    c = float(raw_conf)
                    if c >= 0:
                        confs.append(c / 100.0)
                except (TypeError, ValueError):
                    continue
    except Exception as exc:  # noqa: BLE001
        return "", None, f"pytesseract failed (tesseract binary required): {exc}"

    avg_conf = round(sum(confs) / len(confs), 4) if confs else None
    return "\n".join(texts), avg_conf, None


def extract_document(file_path: str | Path) -> ExtractedDoc:
    """Extract text, fields, confidence, and layout signals from a PDF."""
    path = Path(file_path)
    if not path.is_file():
        return ExtractedDoc(
            text="",
            paragraphs=[],
            source="error",
            ocr_confidence=None,
            fields={},
            error=f"File not found: {path}",
        )

    try:
        pages_text: list[str] = []
        layout_signals: list[dict[str, Any]] = []
        with pdfplumber.open(str(path)) as pdf:
            for idx, page in enumerate(pdf.pages, start=1):
                txt = (page.extract_text() or "").strip()
                if txt:
                    pages_text.append(txt)
                layout_signals.extend(_analyze_pdfplumber_layout(page, idx))
    except Exception as exc:  # noqa: BLE001
        return ExtractedDoc(
            text="",
            paragraphs=[],
            source="error",
            ocr_confidence=None,
            fields={},
            error=f"Corrupted or unreadable PDF: {exc}",
        )

    combined_text = "\n\n".join(pages_text).strip()
    if len(combined_text) >= 20:
        lines = [ln for ln in combined_text.splitlines() if ln.strip()]
        return ExtractedDoc(
            text=combined_text,
            paragraphs=lines,
            source="pdfplumber",
            ocr_confidence=None,
            fields=_extract_fields_from_lines(lines, confidence=None),
            layout_signals=layout_signals,
        )

    ocr_text, ocr_conf, ocr_err = _ocr_fallback(path)
    if ocr_err:
        return ExtractedDoc(
            text="",
            paragraphs=[],
            source="error",
            ocr_confidence=None,
            fields={},
            layout_signals=layout_signals,
            error=ocr_err,
        )

    lines = [ln for ln in ocr_text.splitlines() if ln.strip()]
    return ExtractedDoc(
        text=ocr_text,
        paragraphs=lines,
        source="pytesseract",
        ocr_confidence=ocr_conf,
        fields=_extract_fields_from_lines(lines, confidence=ocr_conf),
        layout_signals=layout_signals,
    )
