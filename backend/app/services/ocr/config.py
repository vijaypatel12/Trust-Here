"""Centralized regex patterns, keywords, and thresholds for the OCR service."""

from __future__ import annotations

import os
import re


def get_tesseract_cmd() -> str | None:
    val = os.getenv("TESSERACT_CMD", "").strip()
    return val or None


def get_confidence_threshold() -> float:
    try:
        return float(os.getenv("OCR_CONFIDENCE_THRESHOLD", "0.6"))
    except ValueError:
        return 0.6


def get_max_pages() -> int:
    try:
        return max(1, int(os.getenv("OCR_MAX_PAGES", "25")))
    except ValueError:
        return 25


OCR_DPI = 300
MIN_DIGITAL_CHARS = 25

FIELD_PATTERNS: dict[str, tuple[re.Pattern[str], ...]] = {
    "company_name": (
        re.compile(r"^(?:Company(?:\s+Name)?|Organization|Employer)\s*[:\-]\s*(.+)$", re.IGNORECASE),
    ),
    "candidate_name": (
        re.compile(r"^(?:Candidate(?:\s+Name)?|Employee\s+Name|Name)\s*[:\-]\s*(.+)$", re.IGNORECASE),
    ),
    "job_role": (
        re.compile(r"^(?:Job\s+Role|Role|Designation|Position|Job\s+Title)\s*[:\-]\s*(.+)$", re.IGNORECASE),
    ),
    "ctc": (
        re.compile(r"^(?:Total\s+CTC|Annual\s+CTC|CTC|Cost\s+to\s+Company)\s*[:\-]\s*(.+)$", re.IGNORECASE),
    ),
    "offer_id": (
        re.compile(r"^(?:Offer\s+ID|Offer\s+No\.?|Reference\s+(?:Number|No\.?|ID)|Ref\s*No\.?)\s*[:\-]\s*(.+)$", re.IGNORECASE),
    ),
    "issue_date": (
        re.compile(r"^(?:Offer\s+Issue\s+Date|Issue\s+Date|Issued\s+On|Date\s+of\s+Issue)\s*[:\-]\s*(.+)$", re.IGNORECASE),
    ),
    "joining_date": (
        re.compile(r"^(?:Joining\s+Date|Date\s+of\s+Joining|Start\s+Date|DOJ)\s*[:\-]\s*(.+)$", re.IGNORECASE),
    ),
    "expiry_date": (
        re.compile(r"^(?:Expiry\s+Date|Offer\s+Expiry\s+Date|Valid\s+Until|Acceptance\s+Deadline)\s*[:\-]\s*(.+)$", re.IGNORECASE),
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
    "jan": 1, "january": 1,
    "feb": 2, "february": 2,
    "mar": 3, "march": 3,
    "apr": 4, "april": 4,
    "may": 5,
    "jun": 6, "june": 6,
    "jul": 7, "july": 7,
    "aug": 8, "august": 8,
    "sep": 9, "sept": 9, "september": 9,
    "oct": 10, "october": 10,
    "nov": 11, "november": 11,
    "dec": 12, "december": 12,
}
