"""Validation for machine-extracted offer letter fields.

Validation verifies format and internal arithmetic/chronological consistency.
Passing validation NEVER implies document authenticity or issuer endorsement.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from datetime import date
from decimal import Decimal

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
_PLACEHOLDERS = frozenset(
    {"n/a", "na", "nil", "none", "null", "tbd", "tba", "unknown", "-", "--", "xxxx"}
)

# Free-text identity fields and the maximum length accepted for each.
_TEXT_FIELD_MIN_LENGTH = 2
_TEXT_FIELD_MAX_LENGTHS: dict[str, int] = {
    "candidate_name": 150,
    "company_name": 200,
    "job_role": 150,
}

# Fixed + variable may exceed CTC by this factor before it is an error (rounding slack).
_COMPONENT_SUM_TOLERANCE = Decimal("1.02")
# A CTC more than this fraction above fixed + variable is flagged for review.
_COMPONENT_GAP_WARNING_RATIO = Decimal("0.25")


def _is_placeholder(raw_value: str) -> bool:
    """Return whether ``raw_value`` is a "not available" style placeholder."""
    return raw_value.strip().lower() in _PLACEHOLDERS


class OfferExtractionValidator:
    """Validates extracted offer fields, flags missing fields, and records anomalies."""

    def __init__(self, *, low_confidence_threshold: float = 0.65) -> None:
        """Set the average OCR confidence below which a warning is raised."""
        self.low_confidence_threshold = low_confidence_threshold

    def validate(
        self,
        fields: Mapping[str, ExtractedField],
        *,
        text_source: str,
        ocr_confidence: float | None,
    ) -> ValidationReport:
        """Check extracted fields for presence, format and internal consistency.

        The report is valid when there are no errors and at least one required
        identity field is present. Validity says nothing about authenticity.
        """
        errors: list[ValidationIssue] = []
        warnings: list[ValidationIssue] = []

        present, missing = self._classify_presence(fields, warnings)

        if text_source == "none" and not present:
            errors.append(
                ValidationIssue(
                    field="document",
                    code="no_text_extracted",
                    message="No readable text could be extracted from the PDF.",
                    severity="error",
                )
            )

        self._warn_missing_fields(present, missing, warnings)

        for name, max_len in _TEXT_FIELD_MAX_LENGTHS.items():
            self._validate_text_field(fields.get(name), name, max_len, errors)

        if "offer_id" in present:
            self._validate_offer_id(fields.get("offer_id"), errors)

        self._validate_dates(fields, errors)
        self._validate_compensation(fields, errors, warnings)
        self._warn_low_ocr_confidence(text_source, ocr_confidence, warnings)

        is_valid = len(errors) == 0 and any(k in present for k in REQUIRED_IDENTITY_FIELDS)
        return ValidationReport(
            is_valid=is_valid,
            missing_fields=tuple(missing),
            present_fields=tuple(present),
            errors=tuple(errors),
            warnings=tuple(warnings),
        )

    @staticmethod
    def _classify_presence(
        fields: Mapping[str, ExtractedField],
        warnings: list[ValidationIssue],
    ) -> tuple[list[str], list[str]]:
        """Split the expected field keys into ``(present, missing)``.

        A placeholder such as "TBD" counts as missing and adds a warning, except
        a variable compensation that was normalized (e.g. "Nil" parsed as zero).
        """
        present: list[str] = []
        missing: list[str] = []
        for key in EXTRACTED_FIELD_KEYS:
            entry = fields.get(key)
            if entry is None or (entry.normalized_value is None and not entry.raw_value.strip()):
                missing.append(key)
                continue

            if _is_placeholder(entry.raw_value) and not (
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
        return present, missing

    @staticmethod
    def _warn_missing_fields(
        present: list[str],
        missing: list[str],
        warnings: list[ValidationIssue],
    ) -> None:
        """Warn about absent required identity fields, then other missing fields."""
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

    @staticmethod
    def _validate_text_field(
        field: ExtractedField | None,
        name: str,
        max_len: int,
        errors: list[ValidationIssue],
    ) -> None:
        """Require a free-text field to be a sensible length and contain letters."""
        if field is None or _is_placeholder(field.raw_value):
            return
        value = str(field.normalized_value or field.raw_value or "").strip()
        if not value:
            return
        if not (_TEXT_FIELD_MIN_LENGTH <= len(value) <= max_len):
            errors.append(
                ValidationIssue(
                    field=name,
                    code="invalid_length",
                    message=(
                        f"{name} must be between {_TEXT_FIELD_MIN_LENGTH} "
                        f"and {max_len} characters."
                    ),
                    severity="error",
                )
            )
            return
        if not any(ch.isalpha() for ch in value):
            errors.append(
                ValidationIssue(
                    field=name,
                    code="invalid_format",
                    message=f"{name} must contain alphabetic characters.",
                    severity="error",
                )
            )

    @staticmethod
    def _validate_offer_id(
        field: ExtractedField | None,
        errors: list[ValidationIssue],
    ) -> None:
        """Require the offer ID to look like a reference code containing a digit."""
        if not field:
            return
        id_val = str(field.normalized_value or "").strip()
        if not _OFFER_ID_RE.match(id_val) or not any(ch.isdigit() for ch in id_val):
            errors.append(
                ValidationIssue(
                    field="offer_id",
                    code="invalid_offer_id",
                    message=(
                        f"Extracted Offer ID '{id_val}' does not look like "
                        "a valid reference code."
                    ),
                    severity="error",
                )
            )

    def _validate_dates(
        self,
        fields: Mapping[str, ExtractedField],
        errors: list[ValidationIssue],
    ) -> None:
        """Validate both dates and require joining on or after the issue date."""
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

    @staticmethod
    def _validate_date(
        field: ExtractedField | None,
        name: str,
        errors: list[ValidationIssue],
    ) -> date | None:
        """Return the parsed date when it is in range, recording an error otherwise."""
        if field is None:
            return None
        if isinstance(field.normalized_value, date):
            parsed = field.normalized_value
            if not (_MIN_YEAR <= parsed.year <= _MAX_YEAR):
                errors.append(
                    ValidationIssue(
                        field=name,
                        code="date_out_of_range",
                        message=(
                            f"{name} year {parsed.year} is outside expected range "
                            f"({_MIN_YEAR}-{_MAX_YEAR})."
                        ),
                        severity="error",
                    )
                )
                return None
            return parsed
        if field.raw_value.strip() and not _is_placeholder(field.raw_value):
            errors.append(
                ValidationIssue(
                    field=name,
                    code="invalid_date",
                    message=f"Could not parse valid calendar date from '{field.raw_value}'.",
                    severity="error",
                )
            )
        return None

    def _validate_compensation(
        self,
        fields: Mapping[str, ExtractedField],
        errors: list[ValidationIssue],
        warnings: list[ValidationIssue],
    ) -> None:
        """Validate each amount, then check the components against total CTC."""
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
        if ctc_amt is None:
            return

        if fixed_amt is not None and fixed_amt > ctc_amt:
            errors.append(
                ValidationIssue(
                    field="fixed_compensation",
                    code="fixed_exceeds_ctc",
                    message="Fixed compensation cannot exceed total CTC.",
                    severity="error",
                )
            )

        if var_amt is not None and var_amt > ctc_amt:
            errors.append(
                ValidationIssue(
                    field="variable_compensation",
                    code="variable_exceeds_ctc",
                    message="Variable compensation cannot exceed total CTC.",
                    severity="error",
                )
            )

        if fixed_amt is None or var_amt is None or ctc_amt <= 0:
            return

        component_sum = fixed_amt + var_amt
        if component_sum > ctc_amt * _COMPONENT_SUM_TOLERANCE:
            errors.append(
                ValidationIssue(
                    field="ctc",
                    code="components_exceed_ctc",
                    message=f"Fixed ({fixed_amt}) + Variable ({var_amt}) exceeds CTC ({ctc_amt}).",
                    severity="error",
                )
            )
        elif (ctc_amt - component_sum) > ctc_amt * _COMPONENT_GAP_WARNING_RATIO:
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

    @staticmethod
    def _validate_amount(
        field: ExtractedField | None,
        name: str,
        *,
        allow_zero: bool,
        errors: list[ValidationIssue],
    ) -> Decimal | None:
        """Return the parsed amount when acceptable, recording an error otherwise."""
        if field is None or name not in COMPENSATION_FIELD_KEYS:
            return None
        if _is_placeholder(field.raw_value) and field.normalized_value is None:
            return None
        if isinstance(field.normalized_value, Decimal):
            amount = field.normalized_value
            if amount < 0 or (not allow_zero and amount == 0):
                requirement = "zero or positive" if allow_zero else "greater than zero"
                errors.append(
                    ValidationIssue(
                        field=name,
                        code="invalid_amount",
                        message=f"{name} amount must be {requirement}.",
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

    def _warn_low_ocr_confidence(
        self,
        text_source: str,
        ocr_confidence: float | None,
        warnings: list[ValidationIssue],
    ) -> None:
        """Warn when OCR-derived text falls below the configured confidence threshold."""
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
                        f"Average OCR confidence ({ocr_confidence:.2%}) is below threshold "
                        f"({self.low_confidence_threshold:.0%}); human verification required."
                    ),
                    severity="warning",
                )
            )
