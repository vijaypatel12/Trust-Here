"""Health check blueprint for the OfferTrust backend service."""

from flask import Blueprint, Response, jsonify

bp = Blueprint("health", __name__)


@bp.get("/health")
def health() -> Response:
    """Return the service health status payload."""
    return jsonify({"data": {"status": "ok", "service": "offertrust"}})
