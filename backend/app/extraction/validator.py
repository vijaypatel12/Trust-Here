"""Validation for machine-extracted offer letter fields.

Validation verifies format and internal arithmetic/chronological consistency.
Passing validation NEVER implies document authenticity or issuer endorsement.
"""

from __future__ import annotations

import re
from datetime import date
from decimal import Decimal
from typing import Mapping

from app.extraction.types import (
    COMPENSATION_FIELD_KEYS,
    EXTRACTED_FIELD_KEYS,
    REQUIRED_IDENTITY_FIELDS,
    ExtractedField,
    ValidationIssue,
    ValidationReport,
)

_MIN_YEAR = 2000
_MAX_YEAR = 2040
_OFFER_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9\-/_.]{2,63}$")
_PLACEHOLDERS = frozenset({"n/a", "na", "nil", "none", "null", "tbd", "tba", "unknown", "-", "--", "xxxx"})


class OfferExtractionValidator:
    """Validates extracted offer fields, flags missing fields, and records anomalies."""

    def __init__(self, *, low_confidence_threshold: float = 0.65) -> None:
        self.low_confidence_threshold = low_confidence_threshold

    def validate(
        self,
        fields: Mapping[str, ExtractedField],
        *,
        text_source: str,
        ocr_confidence: float | None,
    ) -> ValidationReport:
        errors: list[ValidationIssue] = []
        warnings: list[ValidationIssue] = []
        present: list[str] = []
        missing: list[str] = []

        for key in EXTRACTED_FIELD_KEYS:
            entry = fields.get(key)
            if entry is None or (
                entry.normalized_value is None and not entry.raw_value.strip()
            ):
                missing.append(key)
                continue

            if entry.raw_value.strip().lower() in _PLACEHOLDERS and not (
                key == "variable_compensation" and entry.normalized_value is not None
            ):
                missing.append(key)
                warnings.append(
                    ValidationIssue(
                        field=key,
                        code="placeholder_value",
                        message=f"Extracted placeholder '{entry.raw_value}' ignored for {key}.",
                        severity="warning",
                    )
                )
                continue

            present.append(key)

        if text_source == "none" and not present:
            errors.append(
                ValidationIssue(
                    field="document",
                    code="no_text_extracted",
                    message="No readable text could be extracted from the PDF.",
                    severity="error",
                )
            )

        for req_field in REQUIRED_IDENTITY_FIELDS:
            if req_field not in present:
                warnings.append(
                    ValidationIssue(
                        field=req_field,
                        code="missing_required_field",
                        message=f"Required field '{req_field}' could not be extracted.",
                        severity="warning",
                    )
                )

        for opt_field in missing:
            if opt_field not in REQUIRED_IDENTITY_FIELDS:
                warnings.append(
                    ValidationIssue(
                        field=opt_field,
                        code="missing_field",
                        message=f"Field '{opt_field}' was not found in the document.",
                        severity="warning",
                    )
                )

        # String identity field validation
        self._validate_text_field(fields.get("candidate_name"), "candidate_name", 2, 150, errors, require_alpha=True)
        self._validate_text_field(fields.get("company_name"), "company_name", 2, 200, errors, require_alpha=True)
        self._validate_text_field(fields.get("job_role"), "job_role", 2, 150, errors, require_alpha=True)

        # Offer ID validation
        offer_id_field = fields.get("offer_id")
        if offer_id_field and "offer_id" in present:
            id_val = str(offer_id_field.normalized_value or "").strip()
            if not _OFFER_ID_RE.match(id_val) or not any(ch.isdigit() for ch in id_val):
                errors.append(
                    ValidationIssue(
                        field="offer_id",
                        code="invalid_offer_id",
                        message=f"Extracted Offer ID '{id_val}' does not look like a valid reference code.",
                        severity="error",
                    )
                )

        # Date validations
        issue_date = self._validate_date(fields.get("offer_issue_date"), "offer_issue_date", errors)
        join_date = self._validate_date(fields.get("joining_date"), "joining_date", errors)
        if issue_date is not None and join_date is not None and join_date < issue_date:
            errors.append(
                ValidationIssue(
                    field="joining_date",
                    code="joining_before_issue_date",
                    message=(
                        f"Joining date ({join_date.isoformat()}) precedes "
                        f"offer issue date ({issue_date.isoformat()})."
                    ),
                    severity="error",
                )
            )

        # Compensation validations
        ctc_amt = self._validate_amount(fields.get("ctc"), "ctc", allow_zero=False, errors=errors)
        fixed_amt = self._validate_amount(
            fields.get("fixed_compensation"),
            "fixed_compensation",
            allow_zero=False,
            errors=errors,
        )
        var_amt = self._validate_amount(
            fields.get("variable_compensation"),
            "variable_compensation",
            allow_zero=True,
            errors=errors,
        )

        if ctc_amt is not None and fixed_amt is not None and fixed_amt > ctc_amt:
            errors.append(
                ValidationIssue(
                    field="fixed_compensation",
                    code="fixed_exceeds_ctc",
                    message="Fixed compensation cannot exceed total CTC.",
                    severity="error",
                )
            )

        if ctc_amt is not None and var_amt is not None and var_amt > ctc_amt:
            errors.append(
                ValidationIssue(
                    field="variable_compensation",
                    code="variable_exceeds_ctc",
                    message="Variable compensation cannot exceed total CTC.",
                    severity="error",
                )
            )

        if ctc_amt is not None and fixed_amt is not None and var_amt is not None and ctc_amt > 0:
            component_sum = fixed_amt + var_amt
            if component_sum > ctc_amt * Decimal("1.02"):
                errors.append(
                    ValidationIssue(
                        field="ctc",
                        code="components_exceed_ctc",
                        message=(
                            f"Fixed ({fixed_amt}) + Variable ({var_amt}) exceeds CTC ({ctc_amt})."
                        ),
                        severity="error",
                    )
                )
            elif (ctc_amt - component_sum) > ctc_amt * Decimal("0.25"):
                warnings.append(
                    ValidationIssue(
                        field="ctc",
                        code="ctc_components_gap",
                        message=(
                            "CTC is more than 25% higher than Fixed + Variable; "
                            "verify if benefits or ESOPs are included."
                        ),
                        severity="warning",
                    )
                )

        # OCR confidence warning
        if (
            text_source in {"ocr", "hybrid"}
            and ocr_confidence is not None
            and ocr_confidence < self.low_confidence_threshold
        ):
            warnings.append(
                ValidationIssue(
                    field="ocr_confidence",
                    code="low_ocr_confidence",
                    message=(
                        f"Average OCR confidence ({ocr_confidence:.2%}) is below "
                        f"threshold ({self.low_confidence_threshold:.0%}); human verification required."
                    ),
                    severity="warning",
                )
            )

        is_valid = len(errors) == 0 and any(k in present for k in REQUIRED_IDENTITY_FIELDS)
        return ValidationReport(
            is_valid=is_valid,
            missing_fields=tuple(missing),
            present_fields=tuple(present),
            errors=tuple(errors),
            warnings=tuple(warnings),
        )

    def _validate_text_field(
        self,
        field: ExtractedField | None,
        name: str,
        min_len: int,
        max_len: int,
        errors: list[ValidationIssue],
        *,
        require_alpha: bool = True,
    ) -> None:
        if field is None or field.raw_value.strip().lower() in _PLACEHOLDERS:
            return
        value = str(field.normalized_value or field.raw_value or "").strip()
        if not value:
            return
        if not (min_len <= len(value) <= max_len):
            errors.append(
                ValidationIssue(
                    field=name,
                    code="invalid_length",
                    message=f"{name} must be between {min_len} and {max_len} characters.",
                    severity="error",
                )
            )
            return
        if require_alpha and not any(ch.isalpha() for ch in value):
            errors.append(
                ValidationIssue(
                    field=name,
                    code="invalid_format",
                    message=f"{name} must contain alphabetic characters.",
                    severity="error",
                )
            )

    def _validate_date(
        self,
        field: ExtractedField | None,
        name: str,
        errors: list[ValidationIssue],
    ) -> date | None:
        if field is None:
            return None
        if isinstance(field.normalized_value, date):
            parsed = field.normalized_value
            if not (_MIN_YEAR <= parsed.year <= _MAX_YEAR):
                errors.append(
                    ValidationIssue(
                        field=name,
                        code="date_out_of_range",
                        message=f"{name} year {parsed.year} is outside expected range ({_MIN_YEAR}-{_MAX_YEAR}).",
                        severity="error",
                    )
                )
                return None
            return parsed
        if field.raw_value.strip() and field.raw_value.strip().lower() not in _PLACEHOLDERS:
            errors.append(
                ValidationIssue(
                    field=name,
                    code="invalid_date",
                    message=f"Could not parse valid calendar date from '{field.raw_value}'.",
                    severity="error",
                )
            )
        return None

    def _validate_amount(
        self,
        field: ExtractedField | None,
        name: str,
        *,
        allow_zero: bool,
        errors: list[ValidationIssue],
    ) -> Decimal | None:
        if field is None or name not in COMPENSATION_FIELD_KEYS:
            return None
        if (
            field.raw_value.strip().lower() in _PLACEHOLDERS
            and field.normalized_value is None
        ):
            return None
        if isinstance(field.normalized_value, Decimal):
            amount = field.normalized_value
            if amount < 0 or (not allow_zero and amount == 0):
                errors.append(
                    ValidationIssue(
                        field=name,
                        code="invalid_amount",
                        message=f"{name} amount must be {'zero or positive' if allow_zero else 'greater than zero'}.",
                        severity="error",
                    )
                )
                return None
            return amount
        if field.raw_value.strip():
            errors.append(
                ValidationIssue(
                    field=name,
                    code="unparseable_amount",
                    message=f"Could not parse monetary amount from '{field.raw_value}'.",
                    severity="error",
                )
            )
        return None
