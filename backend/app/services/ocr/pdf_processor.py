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


def _select_tesseract_lang() -> str:
    if pytesseract is None:
        return "eng"
    cmd = get_tesseract_cmd()
    if cmd:
        pytesseract.pytesseract.tesseract_cmd = cmd
    try:
        langs = pytesseract.get_languages(config="")
        if "eng" in langs and "hin" in langs:
            return "eng+hin"
    except Exception:
        pass
    return "eng"


def _ocr_single_page(pdf_path: Path, page_num: int, lang: str) -> dict[str, Any]:
    if convert_from_path is None or pytesseract is None or TesseractOutput is None:
        return {"error": "pytesseract or pdf2image is not installed."}

    cmd = get_tesseract_cmd()
    if cmd:
        pytesseract.pytesseract.tesseract_cmd = cmd

    try:
        images = convert_from_path(
            str(pdf_path),
            dpi=OCR_DPI,
            first_page=page_num,
            last_page=page_num,
        )
    except Exception as exc:  # noqa: BLE001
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
    except Exception as exc:  # noqa: BLE001
        return {"error": f"Tesseract OCR failed on page {page_num}: {exc}"}

    words_out: list[dict[str, Any]] = []
    confs: list[float] = []
    text_tokens: list[str] = []

    n = len(data.get("text", []))
    for i in range(n):
        w = str(data["text"][i]).strip()
        if not w:
            continue
        try:
            raw_c = float(data["conf"][i])
            conf = round(max(0.0, min(1.0, raw_c / 100.0)), 4) if raw_c >= 0 else None
        except (TypeError, ValueError):
            conf = None

        text_tokens.append(w)
        if conf is not None:
            confs.append(conf)
        words_out.append(
            {
                "text": w,
                "x0": data.get("left", [0])[i],
                "top": data.get("top", [0])[i],
                "confidence": conf,
            }
        )

    avg_conf = round(sum(confs) / len(confs), 4) if confs else None
    return {
        "text": " ".join(text_tokens),
        "words": words_out,
        "confidence": avg_conf,
    }


def extract_text(pdf_path: str | Path) -> dict[str, Any]:
    """Extract text per page from a digital, scanned, or mixed PDF."""
    path = Path(pdf_path)
    if not path.is_file():
        return {"status": "failed", "error": f"File not found: {path}", "pages": [], "full_text": "", "pdf_type": "unknown", "average_confidence": None}

    if path.stat().st_size == 0:
        return {"status": "failed", "error": "PDF file is empty.", "pages": [], "full_text": "", "pdf_type": "unknown", "average_confidence": None}

    # Check encryption & page count with pypdf first
    try:
        reader = PdfReader(str(path))
        if reader.is_encrypted:
            return {"status": "failed", "error": "PDF is password-protected.", "pages": [], "full_text": "", "pdf_type": "unknown", "average_confidence": None}
        num_pages = len(reader.pages)
        if num_pages == 0:
            return {"status": "failed", "error": "PDF contains zero pages.", "pages": [], "full_text": "", "pdf_type": "unknown", "average_confidence": None}
        max_pages = get_max_pages()
        if num_pages > max_pages:
            return {"status": "failed", "error": f"PDF exceeds max page limit ({max_pages}).", "pages": [], "full_text": "", "pdf_type": "unknown", "average_confidence": None}
    except Exception as exc:  # noqa: BLE001
        return {"status": "failed", "error": f"Corrupted or invalid PDF: {exc}", "pages": [], "full_text": "", "pdf_type": "unknown", "average_confidence": None}

    pages_out: list[dict[str, Any]] = []
    methods_used: set[str] = set()
    lang = _select_tesseract_lang()

    try:
        with pdfplumber.open(str(path)) as pdf:
            for idx, page in enumerate(pdf.pages, start=1):
                txt = (page.extract_text() or "").strip()
                if len(txt) >= MIN_DIGITAL_CHARS:
                    words = [
                        {
                            "text": w["text"],
                            "x0": w.get("x0"),
                            "top": w.get("top"),
                            "confidence": 1.0,
                        }
                        for w in (page.extract_words() or [])
                    ]
                    methods_used.add("digital")
                    pages_out.append(
                        {
                            "page": idx,
                            "extraction_method": "digital",
                            "text": txt,
                            "words": words,
                            "confidence": 1.0,
                        }
                    )
                else:
                    ocr_res = _ocr_single_page(path, idx, lang)
                    if "error" in ocr_res:
                        return {
                            "status": "failed",
                            "error": ocr_res["error"],
                            "pages": pages_out,
                            "full_text": "\n\n".join(p["text"] for p in pages_out if p["text"]),
                            "pdf_type": "scanned",
                            "average_confidence": None,
                        }
                    methods_used.add("scanned")
                    pages_out.append(
                        {
                            "page": idx,
                            "extraction_method": "scanned",
                            "text": ocr_res["text"],
                            "words": ocr_res["words"],
                            "confidence": ocr_res["confidence"],
                        }
                    )
    except Exception as exc:  # noqa: BLE001
        return {"status": "failed", "error": f"Failed to read PDF: {exc}", "pages": [], "full_text": "", "pdf_type": "unknown", "average_confidence": None}

    if methods_used == {"digital"}:
        pdf_type = "digital"
    elif methods_used == {"scanned"}:
        pdf_type = "scanned"
    elif methods_used:
        pdf_type = "mixed"
    else:
        pdf_type = "unknown"

    confs = [p["confidence"] for p in pages_out if p["confidence"] is not None]
    avg_conf = round(sum(confs) / len(confs), 4) if confs else None

    return {
        "status": "success",
        "pdf_type": pdf_type,
        "pages": pages_out,
        "full_text": "\n\n".join(p["text"] for p in pages_out if p["text"]),
        "average_confidence": avg_conf,
    }
