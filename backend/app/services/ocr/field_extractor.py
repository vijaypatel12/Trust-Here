"""Structured field extraction, CTC normalization, and ISO date parsing."""

from __future__ import annotations

import re
from datetime import date
from typing import Any

from app.services.ocr.config import (
    CTC_AMOUNT_RE,
    DMY_SLASH_RE,
    DMY_WORD_RE,
    EMAIL_RE,
    FIELD_PATTERNS,
    ISO_DATE_RE,
    MONTHS,
    get_confidence_threshold,
)

_LAKH = 100_000.0
_CRORE = 10_000_000.0

_DATE_FIELDS = frozenset({"issue_date", "joining_date", "expiry_date"})
# Every key present in the result, whether or not it was found in the document.
_RESULT_KEYS: tuple[str, ...] = (
    "company_name",
    "candidate_name",
    "job_role",
    "ctc",
    "offer_id",
    "issue_date",
    "joining_date",
    "expiry_date",
    "hr_email",
    "hr_email_domain",
)


def _normalize_ctc(raw_text: str) -> float | None:
    """Convert a CTC string such as "6.5 lakh" or "1.2 Cr" to an absolute amount."""
    m = CTC_AMOUNT_RE.search(raw_text)
    if not m:
        return None
    try:
        num = float(m.group(1).replace(",", ""))
    except ValueError:
        return None
    unit = (m.group(2) or "").strip().lower()
    if unit.startswith(("lpa", "lakh")):
        num *= _LAKH
    elif unit.startswith("cr"):
        num *= _CRORE
    return round(num, 2)


def _iso_date(year: int, month: int, day: int) -> str | None:
    """Return ``YYYY-MM-DD`` for a real calendar date, otherwise ``None``."""
    try:
        return date(year, month, day).isoformat()
    except ValueError:
        return None


def _normalize_date(raw_text: str) -> str | None:
    """Parse an ISO, "12 March 2026" or day-first numeric date into ISO format."""
    m_iso = ISO_DATE_RE.search(raw_text)
    if m_iso:
        return _iso_date(int(m_iso.group(1)), int(m_iso.group(2)), int(m_iso.group(3)))

    m_word = DMY_WORD_RE.search(raw_text)
    if m_word:
        month = MONTHS.get(m_word.group(2).lower())
        if month:
            return _iso_date(int(m_word.group(3)), month, int(m_word.group(1)))

    m_slash = DMY_SLASH_RE.search(raw_text)
    if m_slash:
        return _iso_date(int(m_slash.group(3)), int(m_slash.group(2)), int(m_slash.group(1)))
    return None


def _field_entry(  # noqa: PLR0913 - one keyword per key of the result record
    *,
    value: Any,
    raw_text: str | None,
    confidence: float | None,
    page: int | None,
    found: bool,
    needs_manual_review: bool,
) -> dict[str, Any]:
    """Build the per-field result record returned to API consumers."""
    return {
        "value": value,
        "raw_text": raw_text,
        "confidence": confidence,
        "page": page,
        "found": found,
        "needs_manual_review": needs_manual_review,
    }


def _empty_entry() -> dict[str, Any]:
    """Return the record for a field that has not been found."""
    return _field_entry(
        value=None,
        raw_text=None,
        confidence=None,
        page=None,
        found=False,
        needs_manual_review=False,
    )


def _first_capture(patterns: tuple[re.Pattern[str], ...], line: str) -> str | None:
    """Return the labelled value captured by the first pattern matching ``line``."""
    for pattern in patterns:
        match = pattern.match(line)
        if match:
            return match.group(1).strip()
    return None


def _normalize_value(field_name: str, raw_value: str) -> Any:
    """Normalize a captured value according to its field type."""
    if field_name == "ctc":
        return _normalize_ctc(raw_value)
    if field_name in _DATE_FIELDS:
        return _normalize_date(raw_value)
    return raw_value


def extract_fields_from_pages(pages: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """Extract structured offer fields with confidence and manual-review flags."""
    threshold = get_confidence_threshold()
    results: dict[str, dict[str, Any]] = {key: _empty_entry() for key in _RESULT_KEYS}

    for page in pages:
        page_num = page["page"]
        page_conf = page.get("confidence")
        page_text = page.get("text") or ""
        needs_review = page_conf is not None and page_conf < threshold
        lines = [ln.strip() for ln in page_text.splitlines() if ln.strip()]

        for line in lines:
            for field_name, patterns in FIELD_PATTERNS.items():
                if results[field_name]["found"]:
                    continue
                raw_val = _first_capture(patterns, line)
                if raw_val is None:
                    continue
                # A value that fails normalization is recorded but stays "not
                # found", so a later line can still supply a usable one.
                norm_val = _normalize_value(field_name, raw_val)
                results[field_name] = _field_entry(
                    value=norm_val,
                    raw_text=raw_val,
                    confidence=page_conf,
                    page=page_num,
                    found=norm_val is not None,
                    needs_manual_review=needs_review,
                )

        if results["hr_email"]["found"]:
            continue
        m_email = EMAIL_RE.search(page_text)
        if m_email:
            domain = m_email.group(2).lower()
            for key, value in (
                ("hr_email", f"{m_email.group(1)}@{domain}"),
                ("hr_email_domain", domain),
            ):
                results[key] = _field_entry(
                    value=value,
                    raw_text=value,
                    confidence=page_conf,
                    page=page_num,
                    found=True,
                    needs_manual_review=needs_review,
                )

    return results
