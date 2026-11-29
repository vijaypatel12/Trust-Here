"""PyMuPDF adapter for reading text layers and rasterizing scanned PDF pages."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from app.extraction.types import ExtractedLine, ExtractionError

try:
    import pymupdf as fitz
except ImportError:  # pragma: no cover - older PyMuPDF alias
    import fitz

import numpy as np


@dataclass(frozen=True)
class RawPdfPage:
    """Intermediate representation produced by PyMuPDF for a single PDF page."""

    page_number: int
    embedded_text: str
    embedded_lines: tuple[ExtractedLine, ...]
    needs_ocr: bool
    image_rgb: np.ndarray | None = None


def _alnum_count(text: str) -> int:
    return sum(1 for ch in text if ch.isalnum())


def _is_non_blank_raster(image_rgb: np.ndarray) -> bool:
    """Return True if a rendered page contains visible non-white pixels."""
    if image_rgb.size == 0:
        return False
    # Fast pixel check: anything darker than near-white (248) indicates content.
    return bool(np.any(image_rgb < 248))


def _pixmap_to_rgb_array(pixmap: Any) -> np.ndarray:
    array = np.frombuffer(pixmap.samples, dtype=np.uint8)
    return array.reshape(pixmap.height, pixmap.width, pixmap.n).copy()


class PyMuPdfReader:
    """Extracts embedded text via PyMuPDF and renders image-only pages for OCR."""

    def __init__(
        self,
        *,
        min_embedded_chars: int = 25,
        ocr_dpi: int = 220,
        max_pages: int = 25,
    ) -> None:
        self.min_embedded_chars = min_embedded_chars
        self.ocr_dpi = ocr_dpi
        self.max_pages = max_pages

    def read_pdf(self, pdf_bytes: bytes) -> list[RawPdfPage]:
        """Inspect each page of ``pdf_bytes`` and prepare embedded text or RGB arrays."""
        if not pdf_bytes or not pdf_bytes.lstrip().startswith(b"%PDF-"):
            raise ExtractionError("invalid_pdf", "Input bytes do not represent a valid PDF.")

        try:
            doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        except Exception as exc:  # noqa: BLE001
            raise ExtractionError("invalid_pdf", f"Unable to open PDF document: {exc}") from exc

        try:
            if doc.needs_pass:
                raise ExtractionError(
                    "needs_password",
                    "PDF is password-protected; an unprotected copy is required.",
                )

            if doc.page_count == 0:
                raise ExtractionError("empty_document", "PDF contains zero pages.")

            if doc.page_count > self.max_pages:
                raise ExtractionError(
                    "too_many_pages",
                    f"PDF exceeds the limit of {self.max_pages} pages.",
                )

            pages: list[RawPdfPage] = []
            for index in range(doc.page_count):
                page_number = index + 1
                page = doc.load_page(index)
                raw_text = page.get_text("text", sort=True) or ""
                cleaned_lines = [
                    line.strip()
                    for line in raw_text.splitlines()
                    if line and line.strip()
                ]
                embedded_text = "\n".join(cleaned_lines)
                alnum_chars = _alnum_count(embedded_text)
                has_images = bool(page.get_images(full=True))

                if alnum_chars >= self.min_embedded_chars:
                    lines = tuple(
                        ExtractedLine(
                            page_number=page_number,
                            text=line,
                            source="embedded",
                            confidence=None,
                        )
                        for line in cleaned_lines
                    )
                    pages.append(
                        RawPdfPage(
                            page_number=page_number,
                            embedded_text=embedded_text,
                            embedded_lines=lines,
                            needs_ocr=False,
                            image_rgb=None,
                        )
                    )
                    continue

                # Embedded text was missing or below threshold; rasterize if page has
                # images, drawings, or zero text so OCR can evaluate scanned content.
                pixmap = page.get_pixmap(
                    dpi=self.ocr_dpi,
                    colorspace=fitz.csRGB,
                    alpha=False,
                )
                image_rgb = _pixmap_to_rgb_array(pixmap)
                has_visual = has_images or _is_non_blank_raster(image_rgb)

                if has_visual:
                    pages.append(
                        RawPdfPage(
                            page_number=page_number,
                            embedded_text=embedded_text,
                            embedded_lines=(),
                            needs_ocr=True,
                            image_rgb=image_rgb,
                        )
                    )
                else:
                    lines = tuple(
                        ExtractedLine(
                            page_number=page_number,
                            text=line,
                            source="embedded",
                            confidence=None,
                        )
                        for line in cleaned_lines
                    )
                    pages.append(
                        RawPdfPage(
                            page_number=page_number,
                            embedded_text=embedded_text,
                            embedded_lines=lines,
                            needs_ocr=False,
                            image_rgb=None,
                        )
                    )

            return pages
        finally:
            doc.close()
