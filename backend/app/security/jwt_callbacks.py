"""Flask-JWT-Extended callbacks backed by the token blocklist table."""

from flask_jwt_extended import JWTManager

from app.extensions import db
from app.models.tokens import TokenBlocklist


def register_jwt_callbacks(jwt: JWTManager) -> None:
    """Wire behaviour that Flask-JWT-Extended consults on every request."""

    @jwt.token_in_blocklist_loader
    def is_token_revoked(_header: dict, payload: dict) -> bool:
        """Return whether the access token's ``jti`` has been blocklisted."""
        # Only access tokens can be revoked individually. Refresh tokens are
        # validated against the ``refresh_tokens`` table in the refresh route.
        if payload.get("type") != "access":
            return False
        jti = payload.get("jti")
        if not jti:
            return True
        return (
            db.session.query(TokenBlocklist.id)
            .filter(TokenBlocklist.jti == jti)
            .first()
            is not None
        )
