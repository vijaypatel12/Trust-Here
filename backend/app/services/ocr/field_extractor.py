"""Structured field extraction, CTC normalization, and ISO date parsing."""

from __future__ import annotations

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


def _normalize_ctc(raw_text: str) -> float | None:
    m = CTC_AMOUNT_RE.search(raw_text)
    if not m:
        return None
    try:
        num = float(m.group(1).replace(",", ""))
    except ValueError:
        return None
    unit = (m.group(2) or "").strip().lower()
    if unit.startswith("lpa") or unit.startswith("lakh"):
        num *= 100_000.0
    elif unit.startswith("cr"):
        num *= 10_000_000.0
    return round(num, 2)


def _normalize_date(raw_text: str) -> str | None:
    m_iso = ISO_DATE_RE.search(raw_text)
    if m_iso:
        try:
            return date(int(m_iso.group(1)), int(m_iso.group(2)), int(m_iso.group(3))).isoformat()
        except ValueError:
            return None

    m_word = DMY_WORD_RE.search(raw_text)
    if m_word:
        month = MONTHS.get(m_word.group(2).lower())
        if month:
            try:
                return date(int(m_word.group(3)), month, int(m_word.group(1))).isoformat()
            except ValueError:
                return None

    m_slash = DMY_SLASH_RE.search(raw_text)
    if m_slash:
        d, mo, y = int(m_slash.group(1)), int(m_slash.group(2)), int(m_slash.group(3))
        try:
            return date(y, mo, d).isoformat()
        except ValueError:
            return None
    return None


def extract_fields_from_pages(pages: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """Extract structured offer fields with confidence and manual-review flags."""
    threshold = get_confidence_threshold()
    all_keys = (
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
    results: dict[str, dict[str, Any]] = {
        k: {
            "value": None,
            "raw_text": None,
            "confidence": None,
            "page": None,
            "found": False,
            "needs_manual_review": False,
        }
        for k in all_keys
    }

    for page in pages:
        page_num = page["page"]
        page_conf = page.get("confidence")
        lines = [ln.strip() for ln in (page.get("text") or "").splitlines() if ln.strip()]

        for line in lines:
            for field_name, patterns in FIELD_PATTERNS.items():
                if results[field_name]["found"]:
                    continue
                for pat in patterns:
                    m = pat.match(line)
                    if not m:
                        continue
                    raw_val = m.group(1).strip()
                    if field_name == "ctc":
                        norm_val: Any = _normalize_ctc(raw_val)
                    elif field_name in {"issue_date", "joining_date", "expiry_date"}:
                        norm_val = _normalize_date(raw_val)
                    else:
                        norm_val = raw_val

                    needs_review = page_conf is not None and page_conf < threshold
                    results[field_name] = {
                        "value": norm_val,
                        "raw_text": raw_val,
                        "confidence": page_conf,
                        "page": page_num,
                        "found": norm_val is not None,
                        "needs_manual_review": needs_review,
                    }
                    break

        if not results["hr_email"]["found"]:
            m_email = EMAIL_RE.search(page.get("text") or "")
            if m_email:
                full_email = f"{m_email.group(1)}@{m_email.group(2).lower()}"
                domain = m_email.group(2).lower()
                needs_review = page_conf is not None and page_conf < threshold
                results["hr_email"] = {
                    "value": full_email,
                    "raw_text": full_email,
                    "confidence": page_conf,
                    "page": page_num,
                    "found": True,
                    "needs_manual_review": needs_review,
                }
                results["hr_email_domain"] = {
                    "value": domain,
                    "raw_text": domain,
                    "confidence": page_conf,
                    "page": page_num,
                    "found": True,
                    "needs_manual_review": needs_review,
                }

    return results
