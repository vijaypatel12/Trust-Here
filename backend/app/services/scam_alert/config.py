"""Configuration, rule weights, and feature flags for Recruitment Scam Alert."""

from __future__ import annotations

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class ScamRuleConfig:
    """One scam-signal rule: its identifier, score weight and user-facing explanation."""

    rule: str
    weight: int
    explanation: str


SCAM_RULES: dict[str, ScamRuleConfig] = {
    "fee_or_deposit_request": ScamRuleConfig(
        rule="fee_or_deposit_request",
        weight=35,
        explanation=(
            "Requests for registration fees, security deposits, training charges, "
            "or upfront payments are a common recruitment scam signal."
        ),
    ),
    "free_email_hr_claim": ScamRuleConfig(
        rule="free_email_hr_claim",
        weight=20,
        explanation=(
            "Official corporate HR communications normally use a verified company "
            "domain rather than a free webmail provider."
        ),
    ),
    "urgency_or_pressure": ScamRuleConfig(
        rule="urgency_or_pressure",
        weight=15,
        explanation=(
            "High-pressure deadlines (e.g., pay within 24 hours, limited seats) "
            "are often used to rush candidates past verification."
        ),
    ),
    "no_interview_selection": ScamRuleConfig(
        rule="no_interview_selection",
        weight=25,
        explanation=(
            "Legitimate employers rarely issue binding job offers without any "
            "interview or selection process."
        ),
    ),
    "unrealistic_salary": ScamRuleConfig(
        rule="unrealistic_salary",
        weight=20,
        explanation=(
            "The stated compensation appears unusually high for the mentioned "
            "entry-level or support role."
        ),
    ),
    "sensitive_kyc_or_otp_request": ScamRuleConfig(
        rule="sensitive_kyc_or_otp_request",
        weight=30,
        explanation=(
            "Requesting Aadhaar, PAN, bank account details, or OTPs early in "
            "recruitment poses an identity-theft risk."
        ),
    ),
    "off_platform_messaging_only": ScamRuleConfig(
        rule="off_platform_messaging_only",
        weight=15,
        explanation=(
            "Directing candidates exclusively to WhatsApp or Telegram bypasses "
            "official corporate audit trails."
        ),
    ),
    "company_domain_mismatch": ScamRuleConfig(
        rule="company_domain_mismatch",
        weight=20,
        explanation="The claimed company name does not align with the sender's email domain.",
    ),
    "heavy_grammar_or_spelling_errors": ScamRuleConfig(
        rule="heavy_grammar_or_spelling_errors",
        weight=10,
        explanation=(
            "Multiple spelling or grammar anomalies were detected, which can "
            "indicate an unverified template."
        ),
    ),
}

FREE_EMAIL_DOMAINS: frozenset[str] = frozenset(
    {
        "gmail.com",
        "yahoo.com",
        "yahoo.co.in",
        "outlook.com",
        "hotmail.com",
        "live.com",
        "protonmail.com",
    }
)

SAFETY_TIPS: tuple[str, ...] = (
    "Never pay registration, training, or security deposit fees for a job offer.",
    "Verify the recruiter's email domain against the company's official website.",
    "Do not share Aadhaar, PAN, bank credentials, or OTPs over chat or unverified forms.",
    "Confirm the offer independently through OfferTrust's authorized verification workflow.",
)

ALERT_DISCLAIMER = (
    "This is an automated alert based on suspicious signals found in the text. "
    "It is not a final decision and does not prove fraud or guilt."
)


def is_llm_stage_enabled() -> bool:
    """Return whether the optional Stage 2 LLM analysis is switched on."""
    return os.getenv("SCAM_ALERT_LLM_ENABLED", "0").strip() == "1"


def get_llm_api_key() -> str | None:
    """Return the configured LLM API key, or ``None`` when it is unset or blank."""
    key = os.getenv("SCAM_ALERT_LLM_API_KEY", "").strip()
    return key or None
