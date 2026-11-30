"""Flask blueprint for Recruitment Scam Alert (``/api/scam-alert/analyze``)."""

from __future__ import annotations

from flask import Blueprint, Response, jsonify, request

from app.errors import APIError
from app.security.rbac import require_auth
from app.services.scam_alert.analyzer import analyze_text

bp = Blueprint("scam_alert", __name__)


@bp.post("/analyze")
@require_auth()
def analyze_scam_signals() -> tuple[Response, int]:
    """Analyze pasted offer/recruiter text for suspicious recruitment signals."""
    if not request.is_json:
        raise APIError("bad_request", "Request body must be JSON.", 400)
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        raise APIError("bad_request", "Request body must be a JSON object.", 400)

    text = payload.get("text")
    if not isinstance(text, str) or not text.strip():
        raise APIError(
            "validation_error",
            "text is required.",
            422,
            {"text": "non-empty text is required"},
        )

    store_opt_in = bool(payload.get("store_opt_in", False))
    result = analyze_text(text, store_opt_in=store_opt_in)
    return jsonify({"data": result}), 200
