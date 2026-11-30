"""Rule-based Recruitment Scam Alert analyzer (Stage 1 + optional Stage 2)."""

from __future__ import annotations

import re
from collections.abc import Callable
from typing import Any

from app.services.scam_alert.config import (
    ALERT_DISCLAIMER,
    FREE_EMAIL_DOMAINS,
    SAFETY_TIPS,
    SCAM_RULES,
)
from app.services.scam_alert.llm_stage import run_optional_llm_stage

# Summed rule weights at or above these scores raise the reported risk level.
_HIGH_RISK_SCORE = 55
_MEDIUM_RISK_SCORE = 25
# Annual pay in lakhs at or above which an entry-level role looks implausible.
_UNREALISTIC_ENTRY_SALARY_LAKHS = 30
# Number of known misspellings needed to flag a message, and how many to quote back.
_MIN_SPELLING_HITS = 2
_MAX_SPELLING_SAMPLES = 3
_NO_SIGNALS_SUMMARY = "No suspicious signals found."

_EMAIL_RE = re.compile(r"\b([A-Za-z0-9._%+-]+)@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b")

_FEE_RE = re.compile(
    r"\b(?:registration\s+fee|security\s+deposit|training\s+fee|processing\s+fee|"
    r"refundable\s+deposit|laptop\s+deposit|pay\s+(?:rs\.?|inr|₹|\$)?\s*\d+|"
    r"transfer\s+(?:rs\.?|inr|₹|\$)?\s*\d+)\b",
    re.IGNORECASE,
)

_URGENCY_RE = re.compile(
    r"\b(?:pay\s+within\s+\d+\s+hours?|within\s+24\s+hours?|limited\s+seats?|"
    r"urgent\s+payment|offer\s+expires\s+today|immediate\s+deposit|"
    r"last\s+chance\s+to\s+confirm)\b",
    re.IGNORECASE,
)

_NO_INTERVIEW_RE = re.compile(
    r"\b(?:no\s+interview|without\s+(?:any\s+)?interview|direct\s+selection|"
    r"no\s+selection\s+process|selected\s+without\s+interview)\b",
    re.IGNORECASE,
)

_KYC_OTP_RE = re.compile(
    r"\b(?:aadhaar|aadhar|pan\s+card|bank\s+account\s+details?|share\s+(?:your\s+)?otp|"
    r"send\s+(?:your\s+)?otp|cvv|atm\s+pin)\b",
    re.IGNORECASE,
)

_WHATSAPP_TELEGRAM_RE = re.compile(
    r"\b(?:whatsapp\s+only|telegram\s+only|contact\s+(?:me\s+)?on\s+(?:whatsapp|telegram)|"
    r"message\s+on\s+(?:whatsapp|telegram)\s+only|join\s+telegram)\b",
    re.IGNORECASE,
)

_ENTRY_ROLE_RE = re.compile(
    r"\b(?:intern|internship|fresher|data\s+entry|trainee|junior\s+assistant)\b",
    re.IGNORECASE,
)
_HIGH_SALARY_INR_RE = re.compile(
    r"(?:(?:₹|rs\.?|inr)\s*)?(\d{2,3})\s*(?:lpa|lakhs?)",
    re.IGNORECASE,
)
_HIGH_SALARY_NUM_RE = re.compile(
    r"(?:₹|rs\.?|inr)\s*(\d{1,2}),(\d{2}),(\d{3})",
    re.IGNORECASE,
)

_COMPANY_LINE_RE = re.compile(
    r"(?:company(?:\s+name)?|organization|employer)\s*[:\-]\s*([A-Za-z0-9&.,\-\s]{3,60})",
    re.IGNORECASE,
)
_COMPANY_TOKEN_RE = re.compile(r"[A-Za-z0-9]{3,}")
# Generic words that say nothing about which company a name refers to.
_COMPANY_STOPWORDS = frozenset(
    {"pvt", "ltd", "limited", "inc", "corp", "india", "technologies", "solutions"}
)

_SPELLING_ANOMALY_RE = re.compile(
    r"\b(?:congratulation\s+you\s+are\s+select|hr\s+departmant|immedietly|"
    r"paymet|offical|recruter|salery|varification|documnet)\b",
    re.IGNORECASE,
)

# ``(local_part, domain)`` for each email address found in the text.
_Emails = list[tuple[str, str]]
# A detector returns the text that triggered its rule, or ``None`` when it did not fire.
_Detector = Callable[[str, _Emails], str | None]


def _regex_detector(pattern: re.Pattern[str]) -> _Detector:
    """Build a detector that fires on the first match of ``pattern``."""

    def detect(text: str, _emails: _Emails) -> str | None:
        match = pattern.search(text)
        return match.group(0) if match else None

    return detect


def _detect_free_email(_text: str, emails: _Emails) -> str | None:
    """Fire on the first address hosted by a free webmail provider."""
    for local_part, domain in emails:
        dom_lower = domain.lower()
        if dom_lower in FREE_EMAIL_DOMAINS:
            return f"{local_part}@{dom_lower}"
    return None


def _detect_unrealistic_salary(text: str, _emails: _Emails) -> str | None:
    """Fire when an entry-level role is paired with a very high salary."""
    if not _ENTRY_ROLE_RE.search(text):
        return None
    for pattern in (_HIGH_SALARY_INR_RE, _HIGH_SALARY_NUM_RE):
        match = pattern.search(text)
        if match and int(match.group(1)) >= _UNREALISTIC_ENTRY_SALARY_LAKHS:
            return match.group(0)
    return None


def _detect_company_domain_mismatch(text: str, emails: _Emails) -> str | None:
    """Fire when a corporate sender domain shares no word with the stated company."""
    company_match = _COMPANY_LINE_RE.search(text)
    if not company_match or not emails:
        return None
    company = company_match.group(1)
    company_tokens = [
        token.lower()
        for token in _COMPANY_TOKEN_RE.findall(company)
        if token.lower() not in _COMPANY_STOPWORDS
    ]
    if not company_tokens:
        return None
    for local_part, domain in emails:
        dom_lower = domain.lower()
        if dom_lower in FREE_EMAIL_DOMAINS:
            continue
        if not any(token in dom_lower for token in company_tokens):
            return f"{company.strip()} vs {local_part}@{dom_lower}"
    return None


def _detect_spelling_anomalies(text: str, _emails: _Emails) -> str | None:
    """Fire when several known scam-template misspellings appear together."""
    hits = _SPELLING_ANOMALY_RE.findall(text)
    if len(hits) < _MIN_SPELLING_HITS:
        return None
    return ", ".join(hits[:_MAX_SPELLING_SAMPLES])


# Evaluated in order; signals are reported in this order.
_DETECTORS: tuple[tuple[str, _Detector], ...] = (
    ("fee_or_deposit_request", _regex_detector(_FEE_RE)),
    ("free_email_hr_claim", _detect_free_email),
    ("urgency_or_pressure", _regex_detector(_URGENCY_RE)),
    ("no_interview_selection", _regex_detector(_NO_INTERVIEW_RE)),
    ("unrealistic_salary", _detect_unrealistic_salary),
    ("sensitive_kyc_or_otp_request", _regex_detector(_KYC_OTP_RE)),
    ("off_platform_messaging_only", _regex_detector(_WHATSAPP_TELEGRAM_RE)),
    ("company_domain_mismatch", _detect_company_domain_mismatch),
    ("heavy_grammar_or_spelling_errors", _detect_spelling_anomalies),
)


def _add_signal(
    signals: list[dict[str, str]],
    rule_key: str,
    matched_text: str,
) -> int:
    """Append the signal for ``rule_key`` and return the rule's score weight."""
    cfg = SCAM_RULES[rule_key]
    signals.append(
        {
            "rule": cfg.rule,
            "matched_text": matched_text.strip(),
            "explanation": cfg.explanation,
        }
    )
    return cfg.weight


def _risk_level(score: int) -> str:
    """Map a summed rule score to ``low``, ``medium`` or ``high``."""
    if score >= _HIGH_RISK_SCORE:
        return "high"
    if score >= _MEDIUM_RISK_SCORE:
        return "medium"
    return "low"


def analyze_text(text: str, *, store_opt_in: bool = False) -> dict[str, Any]:
    """Analyze recruitment text for suspicious scam signals.

    Never stores ``text`` unless ``store_opt_in`` is explicitly True, and never
    treats output as a final fraud verdict.
    """
    cleaned = (text or "").strip()
    if not cleaned:
        return {
            "risk_level": "low",
            "signals_found": [],
            "summary": _NO_SIGNALS_SUMMARY,
            "safety_tips": list(SAFETY_TIPS),
            "disclaimer": ALERT_DISCLAIMER,
            "stored": False,
        }

    emails: _Emails = _EMAIL_RE.findall(cleaned)
    signals: list[dict[str, str]] = []
    score = 0
    for rule_key, detect in _DETECTORS:
        matched_text = detect(cleaned, emails)
        if matched_text is not None:
            score += _add_signal(signals, rule_key, matched_text)

    result: dict[str, Any] = {
        "risk_level": _risk_level(score),
        "signals_found": signals,
        "summary": (
            f"Suspicious signals found ({len(signals)})." if signals else _NO_SIGNALS_SUMMARY
        ),
        "safety_tips": list(SAFETY_TIPS),
        "disclaimer": ALERT_DISCLAIMER,
        "stored": bool(store_opt_in),
    }

    llm_notes = run_optional_llm_stage(cleaned)
    if llm_notes is not None:
        result["llm_analysis"] = llm_notes

    return result
