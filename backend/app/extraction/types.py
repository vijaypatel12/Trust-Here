"""Typed domain structures for offer document extraction.

Every extraction result is explicitly tagged as *unverified* machine-parsed
output and must never be treated as proof that an offer letter is authentic.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal
from typing import Any

EXTRACTED_FIELD_KEYS: tuple[str, ...] = (
    "candidate_name",
    "company_name",
    "job_role",
    "ctc",
    "fixed_compensation",
    "variable_compensation",
    "offer_id",
    "offer_issue_date",
    "joining_date",
)

NON_COMPENSATION_FIELD_KEYS: tuple[str, ...] = (
    "candidate_name",
    "company_name",
    "job_role",
    "offer_id",
    "offer_issue_date",
    "joining_date",
)

COMPENSATION_FIELD_KEYS: tuple[str, ...] = (
    "ctc",
    "fixed_compensation",
    "variable_compensation",
)

REQUIRED_IDENTITY_FIELDS: tuple[str, ...] = (
    "candidate_name",
    "company_name",
    "job_role",
)

UNVERIFIED_VERIFICATION_STATUS = "Pending Verification"
EXTRACTION_DISCLAIMER = (
    "Extracted fields are unverified machine-parsed candidates and do not "
    "constitute proof of document authenticity."
)

_DEFAULT_CONFIDENCE_METHOD = "pymupdf_embedded_text"
_CONFIDENCE_METHODS: dict[str, str] = {
    "ocr": "easyocr",
    "hybrid": "pymupdf+easyocr",
}


class ExtractionError(Exception):
    """Typed failure raised when a document cannot be read or OCR'd."""

    def __init__(self, code: str, message: str) -> None:
        """Store a stable machine-readable ``code`` alongside the human ``message``."""
        super().__init__(message)
        self.code = code
        self.message = message


@dataclass(frozen=True)
class ExtractedLine:
    """Single line of extracted text with its origin and optional OCR confidence."""

    page_number: int
    text: str
    source: str  # "embedded" or "ocr"
    confidence: float | None = None


@dataclass(frozen=True)
class PageExtraction:
    """Extracted text and metadata for one page of a PDF document."""

    page_number: int
    text: str
    source: str  # "embedded", "ocr", or "none"
    confidence: float | None = None
    lines: tuple[ExtractedLine, ...] = ()


@dataclass(frozen=True)
class ExtractedField:
    """A single extracted offer attribute prior to human/issuer verification."""

    name: str
    raw_value: str
    normalized_value: str | Decimal | date | None = None
    currency: str | None = None
    pay_period: str | None = None
    confidence: float | None = None
    source: str = "embedded"
    page_number: int | None = None

    def to_dict(self) -> dict[str, Any]:
        """Serialize to JSON-safe primitives.

        ``value`` is the normalized value when one was parsed, otherwise the raw
        text. ``currency`` and ``pay_period`` appear only for monetary fields.
        """
        serialized_norm: Any
        if isinstance(self.normalized_value, Decimal):
            serialized_norm = str(self.normalized_value)
        elif isinstance(self.normalized_value, date):
            serialized_norm = self.normalized_value.isoformat()
        else:
            serialized_norm = self.normalized_value

        payload: dict[str, Any] = {
            "value": serialized_norm if serialized_norm is not None else self.raw_value,
            "raw_value": self.raw_value,
            "confidence": self.confidence,
            "source": self.source,
            "page_number": self.page_number,
        }
        if self.currency is not None:
            payload["currency"] = self.currency
        if self.pay_period is not None:
            payload["pay_period"] = self.pay_period
        return payload


@dataclass(frozen=True)
class ValidationIssue:
    """Single validation finding against extracted fields."""

    field: str
    code: str
    message: str
    severity: str = "error"  # "error" or "warning"

    def to_dict(self) -> dict[str, str]:
        """Serialize the issue to a JSON-safe dict."""
        return {
            "field": self.field,
            "code": self.code,
            "message": self.message,
            "severity": self.severity,
        }


@dataclass(frozen=True)
class ValidationReport:
    """Summary of deterministic field format and consistency checks.

    ``is_valid`` confirms structural/format consistency only; it never proves
    that a document is authentic or issuer-approved.
    """

    is_valid: bool
    missing_fields: tuple[str, ...] = ()
    present_fields: tuple[str, ...] = ()
    errors: tuple[ValidationIssue, ...] = ()
    warnings: tuple[ValidationIssue, ...] = ()

    def to_dict(self) -> dict[str, Any]:
        """Serialize the report, including nested issues, to a JSON-safe dict."""
        return {
            "is_valid": self.is_valid,
            "missing_fields": list(self.missing_fields),
            "present_fields": list(self.present_fields),
            "errors": [item.to_dict() for item in self.errors],
            "warnings": [item.to_dict() for item in self.warnings],
        }


@dataclass(frozen=True)
class OfferExtractionOutcome:
    """Complete result of running PyMuPDF + EasyOCR extraction on an offer PDF."""

    text_source: str  # "embedded", "ocr", "hybrid", "none"
    extraction_status: str  # "extracted", "partial", "failed", "needs_password"
    page_count: int
    ocr_confidence: float | None
    raw_text: str
    pages: tuple[PageExtraction, ...] = ()
    fields: dict[str, ExtractedField] = field(default_factory=dict)
    validation: ValidationReport = field(
        default_factory=lambda: ValidationReport(
            is_valid=False,
            missing_fields=EXTRACTED_FIELD_KEYS,
        )
    )
    error_code: str | None = None
    error_message: str | None = None
    # Structural safety invariant: extraction alone never proves authenticity.
    is_verified: bool = False
    authenticity_proven: bool = False
    verification_status: str = UNVERIFIED_VERIFICATION_STATUS

    def __post_init__(self) -> None:
        """Reject any attempt to construct an outcome that claims verification."""
        if self.is_verified or self.authenticity_proven:
            raise ValueError("Extracted document data must remain unverified.")
        if self.verification_status != UNVERIFIED_VERIFICATION_STATUS:
            raise ValueError("Extraction cannot assign a verified status.")

    def confidence_summary(self) -> dict[str, Any]:
        """Describe overall and per-field OCR confidence and the extraction method."""
        per_field = {
            key: self.fields[key].confidence if key in self.fields else None
            for key in EXTRACTED_FIELD_KEYS
        }
        has_ocr = self.text_source in {"ocr", "hybrid"} or any(
            val is not None for val in per_field.values()
        )
        return {
            "available": self.ocr_confidence is not None or has_ocr,
            "overall": self.ocr_confidence,
            "method": _CONFIDENCE_METHODS.get(self.text_source, _DEFAULT_CONFIDENCE_METHOD),
            "per_field": per_field,
        }

    def public_fields_dict(self) -> dict[str, Any]:
        """Serialize the extracted non-compensation fields."""
        return {
            key: self.fields[key].to_dict()
            for key in NON_COMPENSATION_FIELD_KEYS
            if key in self.fields
        }

    def compensation_fields_dict(self) -> dict[str, Any]:
        """Serialize the extracted compensation fields (restricted data)."""
        return {
            key: self.fields[key].to_dict()
            for key in COMPENSATION_FIELD_KEYS
            if key in self.fields
        }

    def to_unverified_payload(self, *, include_compensation: bool = False) -> dict[str, Any]:
        """Serialize into an API/dispatch payload that is always marked unverified.

        Compensation fields and their confidences are omitted unless
        ``include_compensation`` is explicitly set.
        """
        fields_payload = self.public_fields_dict()
        if include_compensation:
            fields_payload.update(self.compensation_fields_dict())

        confidence_info = self.confidence_summary()
        if not include_compensation:
            confidence_info["per_field"] = {
                k: v
                for k, v in confidence_info["per_field"].items()
                if k not in COMPENSATION_FIELD_KEYS
            }

        return {
            "text_source": self.text_source,
            "extraction_status": self.extraction_status,
            "page_count": self.page_count,
            "ocr_confidence": self.ocr_confidence,
            "extraction_confidence": confidence_info,
            "fields": fields_payload,
            "missing_fields": list(self.validation.missing_fields),
            "validation": self.validation.to_dict(),
            "compensation_included": include_compensation,
            "is_verified": False,
            "authenticity_proven": False,
            "verification_status": UNVERIFIED_VERIFICATION_STATUS,
            "advisory": EXTRACTION_DISCLAIMER,
            "error_code": self.error_code,
            "error_message": self.error_message,
        }
