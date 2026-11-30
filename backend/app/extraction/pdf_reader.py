"""PyMuPDF adapter for reading text layers and rasterizing scanned PDF pages."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import numpy as np

from app.extraction.types import ExtractedLine, ExtractionError

try:
    import pymupdf as fitz
except ImportError:  # pragma: no cover - older PyMuPDF alias
    import fitz

# Any channel value darker than this counts as visible content on a rendered page.
_NEAR_WHITE_THRESHOLD = 248


@dataclass(frozen=True)
class RawPdfPage:
    """Intermediate representation produced by PyMuPDF for a single PDF page."""

    page_number: int
    embedded_text: str
    embedded_lines: tuple[ExtractedLine, ...]
    needs_ocr: bool
    image_rgb: np.ndarray | None = None


def _alnum_count(text: str) -> int:
    """Count the alphanumeric characters in ``text``."""
    return sum(1 for ch in text if ch.isalnum())


def _is_non_blank_raster(image_rgb: np.ndarray) -> bool:
    """Return True if a rendered page contains visible non-white pixels."""
    if image_rgb.size == 0:
        return False
    return bool(np.any(image_rgb < _NEAR_WHITE_THRESHOLD))


def _pixmap_to_rgb_array(pixmap: Any) -> np.ndarray:
    """Copy a PyMuPDF pixmap into a ``(height, width, channels)`` uint8 array."""
    array = np.frombuffer(pixmap.samples, dtype=np.uint8)
    return array.reshape(pixmap.height, pixmap.width, pixmap.n).copy()


def _embedded_page(page_number: int, embedded_text: str, cleaned_lines: list[str]) -> RawPdfPage:
    """Build a page whose text layer is used as-is, with no OCR required."""
    return RawPdfPage(
        page_number=page_number,
        embedded_text=embedded_text,
        embedded_lines=tuple(
            ExtractedLine(
                page_number=page_number,
                text=line,
                source="embedded",
                confidence=None,
            )
            for line in cleaned_lines
        ),
        needs_ocr=False,
        image_rgb=None,
    )


class PyMuPdfReader:
    """Extracts embedded text via PyMuPDF and renders image-only pages for OCR."""

    def __init__(
        self,
        *,
        min_embedded_chars: int = 25,
        ocr_dpi: int = 220,
        max_pages: int = 25,
    ) -> None:
        """Configure the reader.

        :param min_embedded_chars: alphanumeric characters a page's text layer
            needs before it is trusted without OCR.
        :param ocr_dpi: resolution used when rasterizing a page for OCR.
        :param max_pages: documents longer than this are rejected.
        """
        self.min_embedded_chars = min_embedded_chars
        self.ocr_dpi = ocr_dpi
        self.max_pages = max_pages

    def read_pdf(self, pdf_bytes: bytes) -> list[RawPdfPage]:
        """Inspect each page of ``pdf_bytes`` and prepare embedded text or RGB arrays."""
        if not pdf_bytes or not pdf_bytes.lstrip().startswith(b"%PDF-"):
            raise ExtractionError("invalid_pdf", "Input bytes do not represent a valid PDF.")

        try:
            doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        except Exception as exc:  # noqa: BLE001 - PyMuPDF raises several unrelated types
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

            return [
                self._read_page(doc.load_page(index), page_number=index + 1)
                for index in range(doc.page_count)
            ]
        finally:
            doc.close()

    def _read_page(self, page: Any, page_number: int) -> RawPdfPage:
        """Return the page's embedded text, or its raster when OCR is needed."""
        raw_text = page.get_text("text", sort=True) or ""
        cleaned_lines = [line.strip() for line in raw_text.splitlines() if line and line.strip()]
        embedded_text = "\n".join(cleaned_lines)
        has_images = bool(page.get_images(full=True))

        if _alnum_count(embedded_text) >= self.min_embedded_chars:
            return _embedded_page(page_number, embedded_text, cleaned_lines)

        # Embedded text was missing or below threshold; rasterize so OCR can
        # evaluate scanned content when the page shows images or any drawing.
        pixmap = page.get_pixmap(
            dpi=self.ocr_dpi,
            colorspace=fitz.csRGB,
            alpha=False,
        )
        image_rgb = _pixmap_to_rgb_array(pixmap)
        if has_images or _is_non_blank_raster(image_rgb):
            return RawPdfPage(
                page_number=page_number,
                embedded_text=embedded_text,
                embedded_lines=(),
                needs_ocr=True,
                image_rgb=image_rgb,
            )
        return _embedded_page(page_number, embedded_text, cleaned_lines)
