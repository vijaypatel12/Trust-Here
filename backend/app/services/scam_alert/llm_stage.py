"""Optional Stage 2 LLM analysis behind an environment feature flag."""

from __future__ import annotations

from typing import Any

from app.services.scam_alert.config import get_llm_api_key, is_llm_stage_enabled


def run_optional_llm_stage(text: str) -> dict[str, Any] | None:
    """Run optional LLM enrichment only when explicitly enabled and configured.

    Returns ``None`` when disabled or unconfigured so Stage 1 works standalone.
    """
    if not is_llm_stage_enabled():
        return None
    api_key = get_llm_api_key()
    if not api_key:
        return None

    # Hook for external LLM client integration when enabled in production.
    return {
        "enabled": True,
        "provider_configured": True,
        "notes": "LLM stage enabled; no external call executed in offline mode.",
    }
