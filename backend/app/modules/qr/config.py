"""Configuration defaults for QR-based offer verification.

These are *defaults*: the app config (built in :mod:`app.config` from the
environment) can override each one per deployment, so nothing that may need
tuning is hardcoded in the service.
"""

# Random bytes fed to ``secrets.token_urlsafe`` when minting a verification
# token. 32 bytes -> a 43-character base64url string (~256 bits of entropy).
TOKEN_BYTES = 32

# Default lifetime of a verification token, in days (``QR_TOKEN_TTL_DAYS``).
TOKEN_TTL_DAYS = 30

# Uniform, deliberately non-disclosing message for an invalid, expired or
# revoked token, so the public endpoint cannot be used to probe token state.
PUBLIC_SAFE_MESSAGE = "This verification link is not valid or is no longer active."

# Per-client rate limit for the public verification endpoint
# (``QR_PUBLIC_RATE_LIMIT``), enforced by Flask-Limiter.
PUBLIC_RATE_LIMIT = "60 per minute"

# Version tag persisted with scan rows, mirroring the other engines.
PIPELINE_VERSION = "qr-verify-v1"
