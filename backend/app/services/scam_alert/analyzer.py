"""Rule-based Recruitment Scam Alert analyzer (Stage 1 + optional Stage 2)."""

from __future__ import annotations

import re
from typing import Any

from app.services.scam_alert.config import (
    ALERT_DISCLAIMER,
    FREE_EMAIL_DOMAINS,
    SAFETY_TIPS,
    SCAM_RULES,
)
from app.services.scam_alert.llm_stage import run_optional_llm_stage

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

_SPELLING_ANOMALY_RE = re.compile(
    r"\b(?:congratulation\s+you\s+are\s+select|hr\s+departmant|immedietly|"
    r"paymet|offical|recruter|salery|varification|documnet)\b",
    re.IGNORECASE,
)


def _add_signal(
    signals: list[dict[str, str]],
    rule_key: str,
    matched_text: str,
) -> int:
    cfg = SCAM_RULES[rule_key]
    signals.append(
        {
            "rule": cfg.rule,
            "matched_text": matched_text.strip(),
            "explanation": cfg.explanation,
        }
    )
    return cfg.weight


def analyze_text(text: str, *, store_opt_in: bool = False) -> dict[str, Any]:
    """Analyze recruitment text for suspicious scam signals.

    Never stores ``text`` unless ``store_opt_in`` is explicitly True, and never
    treats output as a final fraud verdict.
    """
    cleaned = (text or "").strip()
    signals: list[dict[str, str]] = []
    score = 0

    if not cleaned:
        return {
            "risk_level": "low",
            "signals_found": [],
            "summary": "No suspicious signals found.",
            "safety_tips": list(SAFETY_TIPS),
            "disclaimer": ALERT_DISCLAIMER,
            "stored": False,
        }

    # 1. Fee or deposit request
    m_fee = _FEE_RE.search(cleaned)
    if m_fee:
        score += _add_signal(signals, "fee_or_deposit_request", m_fee.group(0))

    # 2. Free email domains claiming official HR
    emails = _EMAIL_RE.findall(cleaned)
    for local_part, domain in emails:
        dom_lower = domain.lower()
        if dom_lower in FREE_EMAIL_DOMAINS:
            score += _add_signal(
                signals,
                "free_email_hr_claim",
                f"{local_part}@{dom_lower}",
            )
            break

    # 3. Urgency or pressure
    m_urg = _URGENCY_RE.search(cleaned)
    if m_urg:
        score += _add_signal(signals, "urgency_or_pressure", m_urg.group(0))

    # 4. Job offered without interview
    m_no_int = _NO_INTERVIEW_RE.search(cleaned)
    if m_no_int:
        score += _add_signal(signals, "no_interview_selection", m_no_int.group(0))

    # 5. Unrealistically high salary for entry/intern/data-entry role
    if _ENTRY_ROLE_RE.search(cleaned):
        m_lpa = _HIGH_SALARY_INR_RE.search(cleaned)
        m_num = _HIGH_SALARY_NUM_RE.search(cleaned)
        if m_lpa and int(m_lpa.group(1)) >= 30:
            score += _add_signal(signals, "unrealistic_salary", m_lpa.group(0))
        elif m_num and int(m_num.group(1)) >= 30:
            score += _add_signal(signals, "unrealistic_salary", m_num.group(0))

    # 6. Requests for Aadhaar, PAN, bank details or OTP
    m_kyc = _KYC_OTP_RE.search(cleaned)
    if m_kyc:
        score += _add_signal(signals, "sensitive_kyc_or_otp_request", m_kyc.group(0))

    # 7. WhatsApp or Telegram only
    m_wa = _WHATSAPP_TELEGRAM_RE.search(cleaned)
    if m_wa:
        score += _add_signal(signals, "off_platform_messaging_only", m_wa.group(0))

    # 8. Company name vs email domain mismatch
    m_comp = _COMPANY_LINE_RE.search(cleaned)
    if m_comp and emails:
        comp_tokens = [
            tok.lower()
            for tok in re.findall(r"[A-Za-z0-9]{3,}", m_comp.group(1))
            if tok.lower() not in {"pvt", "ltd", "limited", "inc", "corp", "india", "technologies", "solutions"}
        ]
        for local_part, domain in emails:
            dom_lower = domain.lower()
            if dom_lower in FREE_EMAIL_DOMAINS:
                continue
            if comp_tokens and not any(tok in dom_lower for tok in comp_tokens):
                score += _add_signal(
                    signals,
                    "company_domain_mismatch",
                    f"{m_comp.group(1).strip()} vs {local_part}@{dom_lower}",
                )
                break

    # 9. Heavy spelling / grammar anomalies
    spelling_hits = _SPELLING_ANOMALY_RE.findall(cleaned)
    if len(spelling_hits) >= 2:
        score += _add_signal(
            signals,
            "heavy_grammar_or_spelling_errors",
            ", ".join(spelling_hits[:3]),
        )

    if score >= 55:
        risk_level = "high"
    elif score >= 25:
        risk_level = "medium"
    else:
        risk_level = "low"

    summary = (
        f"Suspicious signals found ({len(signals)})."
        if signals
        else "No suspicious signals found."
    )

    result: dict[str, Any] = {
        "risk_level": risk_level,
        "signals_found": signals,
        "summary": summary,
        "safety_tips": list(SAFETY_TIPS),
        "disclaimer": ALERT_DISCLAIMER,
        "stored": bool(store_opt_in),
    }

    llm_notes = run_optional_llm_stage(cleaned)
    if llm_notes is not None:
        result["llm_analysis"] = llm_notes

    return result
