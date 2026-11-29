"""Tunable configuration for the Smart Offer Trust Score.

Every weight and threshold lives here as data rather than being hardcoded in
the scoring service, so the score can be retuned without editing logic (and, at
run time, overridden per deployment through the ``TRUST_SCORE_WEIGHTS`` app
config entry).

The score is a transparent *risk indicator*. It never labels an offer "genuine"
or "fake", never auto-rejects and never auto-blacklists: it only aggregates the
points of the signals and clamps the total to ``[min_score, max_score]``.
"""

from __future__ import annotations

from dataclasses import dataclass

# Stable signal identifiers returned in the ``reasons`` list. Add new ids here
# (never rename an existing one) so client code can key off them safely.
SIGNAL_COMPANY_VERIFIED = "company_verified"
SIGNAL_COMPANY_DOMAIN_MATCH = "company_domain_match"
SIGNAL_VERIFICATION_STATUS = "offer_verification_status"
SIGNAL_NO_EXACT_DUPLICATE = "no_exact_duplicate"
SIGNAL_ORIGINAL_UNCHANGED = "original_unchanged"
SIGNAL_NO_FRAUD_SIGNAL = "no_fraud_signal"
SIGNAL_DETAILS_COMPLETE = "offer_details_complete"

# Trust-level bands reported alongside the numeric score.
LEVEL_LOW = "low_trust"
LEVEL_MEDIUM = "medium_trust"
LEVEL_HIGH = "high_trust"

MIN_SCORE = 0
MAX_SCORE = 100

# Version of the scoring pipeline, persisted with each history row so a future
# signal set (for example an AI/LLM signal) is distinguishable from this one.
PIPELINE_VERSION = "rule-based-trust-v1"


@dataclass(frozen=True)
class TrustScoreWeights:
    """Points contributed by each signal, plus the level bands and clamp bounds.

    Tune the values; keep the attribute names stable (providers and tests refer
    to them by name).
    """

    # Company identity
    company_verified: int = 25
    company_domain_match: int = 15

    # Document verification status
    verification_verified: int = 25
    verification_pending: int = 0
    verification_rejected: int = -30
    verification_expired: int = -10

    # Document integrity
    no_exact_duplicate: int = 10
    original_unchanged: int = 10
    modified_fields_detected: int = -25

    # Fraud / blacklist standing
    no_fraud_reports: int = 10
    confirmed_blacklist: int = -40

    # Completeness
    details_complete: int = 5

    # Trust-level bands
    high_trust_min: int = 70
    medium_trust_min: int = 40

    # Clamp bounds
    min_score: int = MIN_SCORE
    max_score: int = MAX_SCORE


DEFAULT_TRUST_SCORE_WEIGHTS = TrustScoreWeights()


def get_weights() -> TrustScoreWeights:
    """Return the active weights, honouring a per-app ``TRUST_SCORE_WEIGHTS``."""
    from flask import current_app

    override = current_app.config.get("TRUST_SCORE_WEIGHTS")
    if isinstance(override, TrustScoreWeights):
        return override
    return DEFAULT_TRUST_SCORE_WEIGHTS


def level_for(score: int, weights: TrustScoreWeights) -> str:
    """Map a clamped score to its trust-level band."""
    if score >= weights.high_trust_min:
        return LEVEL_HIGH
    if score >= weights.medium_trust_min:
        return LEVEL_MEDIUM
    return LEVEL_LOW
