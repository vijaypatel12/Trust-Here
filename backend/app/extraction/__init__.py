"""OfferTrust PDF + EasyOCR extraction package."""

from app.extraction.ocr_engine import EasyOcrEngine, OcrEngineProtocol
from app.extraction.parser import OfferFieldParser, parse_date_value, parse_money_value
from app.extraction.pdf_reader import PyMuPdfReader, RawPdfPage
from app.extraction.pipeline import OfferExtractionService, extract_offer_document
from app.extraction.types import (
    COMPENSATION_FIELD_KEYS,
    EXTRACTED_FIELD_KEYS,
    EXTRACTION_DISCLAIMER,
    NON_COMPENSATION_FIELD_KEYS,
    REQUIRED_IDENTITY_FIELDS,
    UNVERIFIED_VERIFICATION_STATUS,
    ExtractedField,
    ExtractedLine,
    ExtractionError,
    OfferExtractionOutcome,
    PageExtraction,
    ValidationIssue,
    ValidationReport,
)
from app.extraction.validator import OfferExtractionValidator

__all__ = [
    "COMPENSATION_FIELD_KEYS",
    "EXTRACTED_FIELD_KEYS",
    "EXTRACTION_DISCLAIMER",
    "NON_COMPENSATION_FIELD_KEYS",
    "REQUIRED_IDENTITY_FIELDS",
    "UNVERIFIED_VERIFICATION_STATUS",
    "EasyOcrEngine",
    "ExtractedField",
    "ExtractedLine",
    "ExtractionError",
    "OcrEngineProtocol",
    "OfferExtractionOutcome",
    "OfferExtractionService",
    "OfferExtractionValidator",
    "OfferFieldParser",
    "PageExtraction",
    "PyMuPdfReader",
    "RawPdfPage",
    "ValidationIssue",
    "ValidationReport",
    "extract_offer_document",
    "parse_date_value",
    "parse_money_value",
]
