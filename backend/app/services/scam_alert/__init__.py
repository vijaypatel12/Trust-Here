"""Recruitment Scam Alert analyzer service package."""

from app.services.scam_alert.analyzer import analyze_text
from app.services.scam_alert.routes import bp as scam_alert_bp

__all__ = ["analyze_text", "scam_alert_bp"]
