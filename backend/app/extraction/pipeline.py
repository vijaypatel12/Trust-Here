"""End-to-end offer extraction pipeline orchestrating PyMuPDF, EasyOCR, parsing & validation."""

from __future__ import annotations

import contextlib
from typing import BinaryIO

from app.extraction.ocr_engine import EasyOcrEngine, OcrEngineProtocol
from app.extraction.parser import OfferFieldParser
from app.extraction.pdf_reader import PyMuPdfReader, RawPdfPage
from app.extraction.types import (
    EXTRACTED_FIELD_KEYS,
    ExtractedField,
    ExtractionError,
    OfferExtractionOutcome,
    PageExtraction,
    ValidationIssue,
    ValidationReport,
)
from app.extraction.validator import OfferExtractionValidator

_CONFIDENCE_DECIMALS = 4


def _compute_text_source(pages: list[PageExtraction]) -> str:
    """Summarise where the document's text came from: embedded, ocr, hybrid or none."""
    sources = {page.source for page in pages if page.source in {"embedded", "ocr"}}
    if not sources:
        return "none"
    if len(sources) > 1:
        return "hybrid"
    return next(iter(sources))


def _compute_overall_ocr_confidence(pages: list[PageExtraction]) -> float | None:
    """Average OCR page confidence weighted by each page's character count."""
    ocr_pages = [page for page in pages if page.source == "ocr" and page.confidence is not None]
    if not ocr_pages:
        return None
    total_chars = sum(max(len(page.text.strip()), 1) for page in ocr_pages)
    weighted = sum(
        (page.confidence or 0.0) * max(len(page.text.strip()), 1) for page in ocr_pages
    )
    return round(weighted / total_chars, _CONFIDENCE_DECIMALS)


def _join_page_text(pages: list[PageExtraction]) -> str:
    """Concatenate the non-empty page texts, separated by a blank line."""
    return "\n\n".join(page.text for page in pages if page.text)


def _failure_report(field: str, exc: ExtractionError) -> ValidationReport:
    """Build the validation report for a document that could not be read at all."""
    return ValidationReport(
        is_valid=False,
        missing_fields=EXTRACTED_FIELD_KEYS,
        present_fields=(),
        errors=(
            ValidationIssue(
                field=field,
                code=exc.code,
                message=exc.message,
                severity="error",
            ),
        ),
    )


def _embedded_page_extraction(raw_page: RawPdfPage) -> PageExtraction:
    """Wrap a page whose text layer was good enough to skip OCR."""
    return PageExtraction(
        page_number=raw_page.page_number,
        text=raw_page.embedded_text,
        source="embedded" if raw_page.embedded_text else "none",
        confidence=None,
        lines=raw_page.embedded_lines,
    )


def _reportable_fields(
    fields: dict[str, ExtractedField], validation: ValidationReport
) -> dict[str, ExtractedField]:
    """Select the parsed fields that consumers should see.

    Placeholder-only entries are dropped. A value that failed validation is
    kept so downstream reviewers can see what was rejected.
    """
    reportable = {key: value for key, value in fields.items() if key in validation.present_fields}
    for err in validation.errors:
        if (
            err.field in fields
            and err.field not in reportable
            and err.code != "no_text_extracted"
        ):
            reportable[err.field] = fields[err.field]
    return reportable


def _resolve_status(
    text_source: str, validation: ValidationReport
) -> tuple[str, str | None, str | None]:
    """Return ``(extraction_status, error_code, error_message)`` for a parsed document."""
    if text_source == "none" and not validation.present_fields:
        return (
            "failed",
            "empty_document",
            "No readable text or OCR tokens were found in the document.",
        )
    if validation.missing_fields or validation.errors:
        return "partial", None, None
    return "extracted", None, None


class OfferExtractionService:
    """Modular document extraction service combining PyMuPDF and EasyOCR."""

    def __init__(
        self,
        *,
        pdf_reader: PyMuPdfReader | None = None,
        ocr_engine: OcrEngineProtocol | None = None,
        parser: OfferFieldParser | None = None,
        validator: OfferExtractionValidator | None = None,
    ) -> None:
        """Wire the pipeline stages, defaulting each one that is not injected."""
        self.pdf_reader = pdf_reader or PyMuPdfReader()
        self.ocr_engine = ocr_engine or EasyOcrEngine()
        self.parser = parser or OfferFieldParser()
        self.validator = validator or OfferExtractionValidator()

    def extract_stream(self, stream: BinaryIO) -> OfferExtractionOutcome:
        """Read all PDF bytes from a binary stream and extract offer fields."""
        # Non-seekable streams are simply read from their current position.
        with contextlib.suppress(AttributeError, OSError):
            stream.seek(0)
        return self.extract_bytes(stream.read())

    def extract_bytes(self, pdf_bytes: bytes) -> OfferExtractionOutcome:
        """Extract text (PyMuPDF first, EasyOCR for scanned pages), parse, and validate.

        Always tags extracted output as unverified evidence and never marks an
        offer as authentic.
        """
        try:
            raw_pages = self.pdf_reader.read_pdf(pdf_bytes)
        except ExtractionError as exc:
            status = "needs_password" if exc.code == "needs_password" else "failed"
            return OfferExtractionOutcome(
                text_source="none",
                extraction_status=status,
                page_count=0,
                ocr_confidence=None,
                raw_text="",
                pages=(),
                fields={},
                validation=_failure_report("document", exc),
                error_code=exc.code,
                error_message=exc.message,
            )

        processed_pages: list[PageExtraction] = []
        for raw_page in raw_pages:
            if not raw_page.needs_ocr:
                processed_pages.append(_embedded_page_extraction(raw_page))
                continue

            try:
                assert raw_page.image_rgb is not None
                ocr_page = self.ocr_engine.recognize_page(raw_page.image_rgb, raw_page.page_number)
            except ExtractionError as exc:
                return self._ocr_failure_outcome(exc, processed_pages, page_count=len(raw_pages))

            processed_pages.append(ocr_page)

        text_source = _compute_text_source(processed_pages)
        ocr_confidence = _compute_overall_ocr_confidence(processed_pages)

        fields = self.parser.parse(processed_pages)
        validation = self.validator.validate(
            fields,
            text_source=text_source,
            ocr_confidence=ocr_confidence,
        )
        extraction_status, error_code, error_message = _resolve_status(text_source, validation)

        return OfferExtractionOutcome(
            text_source=text_source,
            extraction_status=extraction_status,
            page_count=len(raw_pages),
            ocr_confidence=ocr_confidence,
            raw_text=_join_page_text(processed_pages),
            pages=tuple(processed_pages),
            fields=_reportable_fields(fields, validation),
            validation=validation,
            error_code=error_code,
            error_message=error_message,
        )

    @staticmethod
    def _ocr_failure_outcome(
        exc: ExtractionError,
        processed_pages: list[PageExtraction],
        *,
        page_count: int,
    ) -> OfferExtractionOutcome:
        """Build the failed outcome when OCR breaks part-way through a document.

        Pages processed before the failure are retained for reviewers.
        """
        has_ocr_page = any(page.source == "ocr" for page in processed_pages)
        return OfferExtractionOutcome(
            text_source="ocr" if has_ocr_page else "none",
            extraction_status="failed",
            page_count=page_count,
            ocr_confidence=_compute_overall_ocr_confidence(processed_pages),
            raw_text=_join_page_text(processed_pages),
            pages=tuple(processed_pages),
            fields={},
            validation=_failure_report("ocr", exc),
            error_code=exc.code,
            error_message=exc.message,
        )


def extract_offer_document(
    pdf_bytes: bytes,
    *,
    service: OfferExtractionService | None = None,
) -> OfferExtractionOutcome:
    """Extract unverified offer fields from PDF bytes, using ``service`` if given."""
    runner = service or OfferExtractionService()
    return runner.extract_bytes(pdf_bytes)
