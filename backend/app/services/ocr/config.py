"""Centralized regex patterns, keywords, and thresholds for the OCR service."""

from __future__ import annotations

import os
import re

DEFAULT_CONFIDENCE_THRESHOLD = 0.6
DEFAULT_MAX_PAGES = 25


def get_tesseract_cmd() -> str | None:
    """Return the Tesseract binary path from ``TESSERACT_CMD``, or ``None`` if unset."""
    val = os.getenv("TESSERACT_CMD", "").strip()
    return val or None


def get_confidence_threshold() -> float:
    """Return the confidence below which OCR output needs manual review.

    Read from ``OCR_CONFIDENCE_THRESHOLD``; an unparseable value falls back to
    the default.
    """
    try:
        return float(os.getenv("OCR_CONFIDENCE_THRESHOLD", str(DEFAULT_CONFIDENCE_THRESHOLD)))
    except ValueError:
        return DEFAULT_CONFIDENCE_THRESHOLD


def get_max_pages() -> int:
    """Return the page limit from ``OCR_MAX_PAGES`` (at least 1), defaulting if invalid."""
    try:
        return max(1, int(os.getenv("OCR_MAX_PAGES", str(DEFAULT_MAX_PAGES))))
    except ValueError:
        return DEFAULT_MAX_PAGES


OCR_DPI = 300
MIN_DIGITAL_CHARS = 25


def _label_pattern(labels: str) -> re.Pattern[str]:
    """Compile a ``Label: value`` line pattern for the given label alternation."""
    return re.compile(rf"^(?:{labels})\s*[:\-]\s*(.+)$", re.IGNORECASE)


FIELD_PATTERNS: dict[str, tuple[re.Pattern[str], ...]] = {
    "company_name": (_label_pattern(r"Company(?:\s+Name)?|Organization|Employer"),),
    "candidate_name": (_label_pattern(r"Candidate(?:\s+Name)?|Employee\s+Name|Name"),),
    "job_role": (_label_pattern(r"Job\s+Role|Role|Designation|Position|Job\s+Title"),),
    "ctc": (_label_pattern(r"Total\s+CTC|Annual\s+CTC|CTC|Cost\s+to\s+Company"),),
    "offer_id": (
        _label_pattern(r"Offer\s+ID|Offer\s+No\.?|Reference\s+(?:Number|No\.?|ID)|Ref\s*No\.?"),
    ),
    "issue_date": (
        _label_pattern(r"Offer\s+Issue\s+Date|Issue\s+Date|Issued\s+On|Date\s+of\s+Issue"),
    ),
    "joining_date": (_label_pattern(r"Joining\s+Date|Date\s+of\s+Joining|Start\s+Date|DOJ"),),
    "expiry_date": (
        _label_pattern(
            r"Expiry\s+Date|Offer\s+Expiry\s+Date|Valid\s+Until|Acceptance\s+Deadline"
        ),
    ),
}

EMAIL_RE = re.compile(r"\b([A-Za-z0-9._%+-]+)@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b")

CTC_AMOUNT_RE = re.compile(
    r"(?:₹|rs\.?|inr)?\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(lpa|lakhs?|lakh|cr|crores?)?",
    re.IGNORECASE,
)

ISO_DATE_RE = re.compile(r"\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b")
DMY_SLASH_RE = re.compile(r"\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b")
DMY_WORD_RE = re.compile(
    r"\b(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9}),?\s+(\d{4})\b",
    re.IGNORECASE,
)

MONTHS: dict[str, int] = {
    "jan": 1,
    "january": 1,
    "feb": 2,
    "february": 2,
    "mar": 3,
    "march": 3,
    "apr": 4,
    "april": 4,
    "may": 5,
    "jun": 6,
    "june": 6,
    "jul": 7,
    "july": 7,
    "aug": 8,
    "august": 8,
    "sep": 9,
    "sept": 9,
    "september": 9,
    "oct": 10,
    "october": 10,
    "nov": 11,
    "november": 11,
    "dec": 12,
    "december": 12,
}
