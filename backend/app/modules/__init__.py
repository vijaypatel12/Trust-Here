"""Feature modules of the OfferTrust API and their blueprint registration."""

from flask import Flask

from app.health import bp as health_bp
from app.modules.admin.routes import bp as admin_bp
from app.modules.auth.routes import bp as auth_bp
from app.modules.auth.routes import me_bp as me_bp
from app.modules.blacklist.routes import bp as blacklist_bp
from app.modules.candidates.routes import bp as candidates_bp
from app.modules.companies.routes import bp as companies_bp
from app.modules.consent.routes import bp as consent_bp
from app.modules.fraud.routes import bp as fraud_bp
from app.modules.hr.routes import bp as hr_bp
from app.modules.offers.routes import bp as offers_bp
from app.modules.privacy.routes import bp as privacy_bp
from app.modules.trust_score.routes import bp as trust_score_bp
from app.modules.verification.routes import bp as verification_bp
from app.services.scam_alert.routes import bp as scam_alert_bp


def register_blueprints(app: Flask) -> None:
    """Mount every feature blueprint on ``app`` under its public URL prefix."""
    app.register_blueprint(health_bp, url_prefix="/api/v1")
    app.register_blueprint(auth_bp, url_prefix="/api/v1/auth")
    app.register_blueprint(me_bp, url_prefix="/api/v1/me")
    app.register_blueprint(candidates_bp, url_prefix="/api/v1/candidates")
    app.register_blueprint(hr_bp, url_prefix="/api/v1/hr")
    app.register_blueprint(companies_bp, url_prefix="/api/v1/companies")
    app.register_blueprint(offers_bp, url_prefix="/api/v1/offers")
    app.register_blueprint(trust_score_bp, url_prefix="/api/v1/offers")
    app.register_blueprint(verification_bp, url_prefix="/api/v1/verification")
    app.register_blueprint(consent_bp, url_prefix="/api/v1/consents")
    app.register_blueprint(privacy_bp, url_prefix="/api/privacy")
    app.register_blueprint(scam_alert_bp, url_prefix="/api/scam-alert")
    app.register_blueprint(fraud_bp, url_prefix="/api/v1/fraud-reports")
    app.register_blueprint(blacklist_bp, url_prefix="/api/v1/blacklist")
    app.register_blueprint(admin_bp, url_prefix="/api/v1/admin")
