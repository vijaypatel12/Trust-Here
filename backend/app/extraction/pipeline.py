"""End-to-end offer extraction pipeline orchestrating PyMuPDF, EasyOCR, parsing & validation."""

from __future__ import annotations

from typing import BinaryIO

from app.extraction.ocr_engine import EasyOcrEngine, OcrEngineProtocol
from app.extraction.parser import OfferFieldParser
from app.extraction.pdf_reader import PyMuPdfReader
from app.extraction.types import (
    EXTRACTED_FIELD_KEYS,
    ExtractionError,
    OfferExtractionOutcome,
    PageExtraction,
    ValidationIssue,
    ValidationReport,
)
from app.extraction.validator import OfferExtractionValidator


def _compute_text_source(pages: list[PageExtraction]) -> str:
    sources = {page.source for page in pages if page.source in {"embedded", "ocr"}}
    if not sources:
        return "none"
    if sources == {"embedded"}:
        return "embedded"
    if sources == {"ocr"}:
        return "ocr"
    return "hybrid"


def _compute_overall_ocr_confidence(pages: list[PageExtraction]) -> float | None:
    ocr_pages = [page for page in pages if page.source == "ocr" and page.confidence is not None]
    if not ocr_pages:
        return None
    total_chars = sum(max(len(page.text.strip()), 1) for page in ocr_pages)
    weighted = sum(
        (page.confidence or 0.0) * max(len(page.text.strip()), 1)
        for page in ocr_pages
    )
    return round(weighted / total_chars, 4)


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
        self.pdf_reader = pdf_reader or PyMuPdfReader()
        self.ocr_engine = ocr_engine or EasyOcrEngine()
        self.parser = parser or OfferFieldParser()
        self.validator = validator or OfferExtractionValidator()

    def extract_stream(self, stream: BinaryIO) -> OfferExtractionOutcome:
        """Read all PDF bytes from a binary stream and extract offer fields."""
        try:
            stream.seek(0)
        except (AttributeError, OSError):
            pass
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
                validation=ValidationReport(
                    is_valid=False,
                    missing_fields=EXTRACTED_FIELD_KEYS,
                    present_fields=(),
                    errors=(
                        ValidationIssue(
                            field="document",
                            code=exc.code,
                            message=exc.message,
                            severity="error",
                        ),
                    ),
                ),
                error_code=exc.code,
                error_message=exc.message,
            )

        processed_pages: list[PageExtraction] = []
        for raw_page in raw_pages:
            if not raw_page.needs_ocr:
                processed_pages.append(
                    PageExtraction(
                        page_number=raw_page.page_number,
                        text=raw_page.embedded_text,
                        source="embedded" if raw_page.embedded_text else "none",
                        confidence=None,
                        lines=raw_page.embedded_lines,
                    )
                )
                continue

            try:
                assert raw_page.image_rgb is not None
                ocr_page = self.ocr_engine.recognize_page(
                    raw_page.image_rgb, raw_page.page_number
                )
            except ExtractionError as exc:
                return OfferExtractionOutcome(
                    text_source="ocr" if any(p.source == "ocr" for p in processed_pages) else "none",
                    extraction_status="failed",
                    page_count=len(raw_pages),
                    ocr_confidence=_compute_overall_ocr_confidence(processed_pages),
                    raw_text="\n\n".join(p.text for p in processed_pages if p.text),
                    pages=tuple(processed_pages),
                    fields={},
                    validation=ValidationReport(
                        is_valid=False,
                        missing_fields=EXTRACTED_FIELD_KEYS,
                        present_fields=(),
                        errors=(
                            ValidationIssue(
                                field="ocr",
                                code=exc.code,
                                message=exc.message,
                                severity="error",
                            ),
                        ),
                    ),
                    error_code=exc.code,
                    error_message=exc.message,
                )

            processed_pages.append(ocr_page)

        text_source = _compute_text_source(processed_pages)
        ocr_confidence = _compute_overall_ocr_confidence(processed_pages)
        raw_text = "\n\n".join(p.text for p in processed_pages if p.text)

        fields = self.parser.parse(processed_pages)
        validation = self.validator.validate(
            fields,
            text_source=text_source,
            ocr_confidence=ocr_confidence,
        )

        # Clean up filtered placeholder-only entries so consumers only see clean values
        clean_fields = {
            key: value for key, value in fields.items() if key in validation.present_fields
        }
        # Also preserve raw invalid values in fields dict ONLY if they caused a specific
        # error so downstream reviewers see what was rejected, EXCEPT placeholders.
        for err in validation.errors:
            if err.field in fields and err.field not in clean_fields and err.code != "no_text_extracted":
                clean_fields[err.field] = fields[err.field]

        if text_source == "none" and not validation.present_fields:
            extraction_status = "failed"
            error_code = "empty_document"
            error_message = "No readable text or OCR tokens were found in the document."
        elif validation.missing_fields or validation.errors:
            extraction_status = "partial"
            error_code = None
            error_message = None
        else:
            extraction_status = "extracted"
            error_code = None
            error_message = None

        return OfferExtractionOutcome(
            text_source=text_source,
            extraction_status=extraction_status,
            page_count=len(raw_pages),
            ocr_confidence=ocr_confidence,
            raw_text=raw_text,
            pages=tuple(processed_pages),
            fields=clean_fields,
            validation=validation,
            error_code=error_code,
            error_message=error_message,
        )


def extract_offer_document(
    pdf_bytes: bytes,
    *,
    service: OfferExtractionService | None = None,
) -> OfferExtractionOutcome:
    """Convenience entrypoint for extracting unverified fields from PDF bytes."""
    runner = service or OfferExtractionService()
    return runner.extract_bytes(pdf_bytes)
