"""PDF classification, digital text extraction (pdfplumber), and scanned OCR (pytesseract)."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pdfplumber
from pypdf import PdfReader

from app.services.ocr.config import MIN_DIGITAL_CHARS, OCR_DPI, get_max_pages, get_tesseract_cmd
from app.services.ocr.preprocessor import preprocess_page_image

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

_CONFIDENCE_DECIMALS = 4
# A text layer is trusted as-is, so digital pages report full confidence.
_DIGITAL_CONFIDENCE = 1.0


def _apply_tesseract_cmd() -> None:
    """Point pytesseract at the configured binary, when one is configured."""
    cmd = get_tesseract_cmd()
    if cmd:
        pytesseract.pytesseract.tesseract_cmd = cmd


def _select_tesseract_lang() -> str:
    """Return ``eng+hin`` when both language packs are installed, otherwise ``eng``."""
    if pytesseract is None:
        return "eng"
    _apply_tesseract_cmd()
    try:
        langs = pytesseract.get_languages(config="")
        if "eng" in langs and "hin" in langs:
            return "eng+hin"
    except Exception:  # noqa: BLE001 - no usable tesseract binary: default to English
        pass
    return "eng"


def _average(values: list[float]) -> float | None:
    """Return the rounded mean of ``values``, or ``None`` when there are none."""
    return round(sum(values) / len(values), _CONFIDENCE_DECIMALS) if values else None


def _join_page_text(pages: list[dict[str, Any]]) -> str:
    """Concatenate the non-empty page texts, separated by a blank line."""
    return "\n\n".join(page["text"] for page in pages if page["text"])


def _failure(
    error: str,
    *,
    pages: list[dict[str, Any]] | None = None,
    pdf_type: str = "unknown",
) -> dict[str, Any]:
    """Build the ``failed`` result, keeping any pages read before the failure."""
    pages = pages or []
    return {
        "status": "failed",
        "error": error,
        "pages": pages,
        "full_text": _join_page_text(pages),
        "pdf_type": pdf_type,
        "average_confidence": None,
    }


def _ocr_single_page(pdf_path: Path, page_num: int, lang: str) -> dict[str, Any]:
    """Rasterize one page and OCR it.

    Returns ``{"text", "words", "confidence"}`` on success, or ``{"error": ...}``
    when pdf2image/Poppler or Tesseract is unavailable or fails.
    """
    if convert_from_path is None or pytesseract is None or TesseractOutput is None:
        return {"error": "pytesseract or pdf2image is not installed."}

    _apply_tesseract_cmd()

    try:
        images = convert_from_path(
            str(pdf_path),
            dpi=OCR_DPI,
            first_page=page_num,
            last_page=page_num,
        )
    except Exception as exc:  # noqa: BLE001 - Poppler failures surface as many types
        return {"error": f"Poppler/pdf2image failed on page {page_num}: {exc}"}

    if not images:
        return {"text": "", "words": [], "confidence": None}

    processed = preprocess_page_image(images[0])
    try:
        data = pytesseract.image_to_data(
            processed,
            lang=lang,
            output_type=TesseractOutput.DICT,
        )
    except Exception as exc:  # noqa: BLE001 - Tesseract failures surface as many types
        return {"error": f"Tesseract OCR failed on page {page_num}: {exc}"}

    words_out: list[dict[str, Any]] = []
    confs: list[float] = []
    text_tokens: list[str] = []

    for i in range(len(data.get("text", []))):
        word = str(data["text"][i]).strip()
        if not word:
            continue
        # Tesseract reports confidence as 0-100, or -1 for non-word boxes.
        try:
            raw_conf = float(data["conf"][i])
            conf = (
                round(max(0.0, min(1.0, raw_conf / 100.0)), _CONFIDENCE_DECIMALS)
                if raw_conf >= 0
                else None
            )
        except (TypeError, ValueError):
            conf = None

        text_tokens.append(word)
        if conf is not None:
            confs.append(conf)
        words_out.append(
            {
                "text": word,
                "x0": data.get("left", [0])[i],
                "top": data.get("top", [0])[i],
                "confidence": conf,
            }
        )

    return {
        "text": " ".join(text_tokens),
        "words": words_out,
        "confidence": _average(confs),
    }


def _inspect_structure(path: Path) -> str | None:
    """Check encryption and page count with pypdf; return an error message or ``None``."""
    try:
        reader = PdfReader(str(path))
        if reader.is_encrypted:
            return "PDF is password-protected."
        num_pages = len(reader.pages)
        if num_pages == 0:
            return "PDF contains zero pages."
        max_pages = get_max_pages()
        if num_pages > max_pages:
            return f"PDF exceeds max page limit ({max_pages})."
    except Exception as exc:  # noqa: BLE001 - pypdf raises many types on malformed input
        return f"Corrupted or invalid PDF: {exc}"
    return None


def _preflight_error(path: Path) -> str | None:
    """Return why ``path`` cannot be processed, or ``None`` when it looks readable."""
    if not path.is_file():
        return f"File not found: {path}"
    if path.stat().st_size == 0:
        return "PDF file is empty."
    return _inspect_structure(path)


def _digital_page(page: Any, page_num: int, text: str) -> dict[str, Any]:
    """Build the page record for a page with a usable embedded text layer."""
    words = [
        {
            "text": word["text"],
            "x0": word.get("x0"),
            "top": word.get("top"),
            "confidence": _DIGITAL_CONFIDENCE,
        }
        for word in (page.extract_words() or [])
    ]
    return {
        "page": page_num,
        "extraction_method": "digital",
        "text": text,
        "words": words,
        "confidence": _DIGITAL_CONFIDENCE,
    }


def _read_pages(path: Path, lang: str) -> tuple[list[dict[str, Any]], str | None]:
    """Read every page, using OCR for pages without enough embedded text.

    Returns ``(pages, ocr_error)``. When OCR fails, ``pages`` holds the pages
    read before the failure and ``ocr_error`` describes it.
    """
    pages_out: list[dict[str, Any]] = []
    with pdfplumber.open(str(path)) as pdf:
        for idx, page in enumerate(pdf.pages, start=1):
            txt = (page.extract_text() or "").strip()
            if len(txt) >= MIN_DIGITAL_CHARS:
                pages_out.append(_digital_page(page, idx, txt))
                continue

            ocr_res = _ocr_single_page(path, idx, lang)
            if "error" in ocr_res:
                return pages_out, ocr_res["error"]
            pages_out.append(
                {
                    "page": idx,
                    "extraction_method": "scanned",
                    "text": ocr_res["text"],
                    "words": ocr_res["words"],
                    "confidence": ocr_res["confidence"],
                }
            )
    return pages_out, None


def _classify_pdf_type(pages: list[dict[str, Any]]) -> str:
    """Return ``digital``, ``scanned``, ``mixed`` or ``unknown`` (no pages)."""
    methods = {page["extraction_method"] for page in pages}
    if not methods:
        return "unknown"
    if len(methods) > 1:
        return "mixed"
    return next(iter(methods))


def extract_text(pdf_path: str | Path) -> dict[str, Any]:
    """Extract text per page from a digital, scanned, or mixed PDF."""
    path = Path(pdf_path)
    preflight_error = _preflight_error(path)
    if preflight_error is not None:
        return _failure(preflight_error)

    lang = _select_tesseract_lang()
    try:
        pages_out, ocr_error = _read_pages(path, lang)
    except Exception as exc:  # noqa: BLE001 - never let a malformed PDF crash the caller
        return _failure(f"Failed to read PDF: {exc}")

    if ocr_error is not None:
        return _failure(ocr_error, pages=pages_out, pdf_type="scanned")

    confs = [page["confidence"] for page in pages_out if page["confidence"] is not None]
    return {
        "status": "success",
        "pdf_type": _classify_pdf_type(pages_out),
        "pages": pages_out,
        "full_text": _join_page_text(pages_out),
        "average_confidence": _average(confs),
    }
