"""Application configuration loader for the Flask backend.

Loads environment variables from ``backend/.env`` and builds validated runtime
configuration dictionaries via :func:`configuration_for`.
"""

import os
from datetime import timedelta
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env", override=False)

REQUIRED_SETTINGS = ("DATABASE_URL", "JWT_SECRET_KEY")
BYTES_PER_MIB = 1024 * 1024
DEFAULT_MAX_UPLOAD_MB = 10
MAX_UPLOAD_MB_CEILING = 50


def _require(name: str) -> str:
    """Return a non-empty environment variable value or raise ``RuntimeError``."""
    value = os.getenv(name, "").strip()
    if not value:
        raise RuntimeError(f"Missing required environment variable: {name}")
    return value


def _cors_origins() -> list[str]:
    """Parse and validate allowed CORS origins from ``CORS_ORIGINS``."""
    raw = os.getenv("CORS_ORIGINS", "http://localhost:5173")
    origins = [item.strip().strip("\"'").rstrip("/") for item in raw.split(",") if item.strip()]
    if not origins:
        raise RuntimeError("CORS_ORIGINS must list at least one origin.")
    if "*" in origins:
        raise RuntimeError("CORS_ORIGINS must not contain '*'.")
    return origins


def _frontend_url() -> str:
    """Return the normalized frontend base URL without a trailing slash."""
    raw = os.getenv("FRONTEND_URL", "").strip()
    if raw:
        return raw.rstrip("/")
    # Fall back to the first configured CORS origin (the dev frontend), so a QR
    # verification link points somewhere sensible without extra configuration.
    return _cors_origins()[0].rstrip("/")


def _positive_int(name: str, default: int) -> int:
    """Parse an environment variable as a positive integer (>= 1)."""
    raw = os.getenv(name, str(default)).strip()
    try:
        value = int(raw)
    except ValueError as exc:
        raise RuntimeError(f"{name} must be an integer.") from exc
    if value < 1:
        raise RuntimeError(f"{name} must be at least 1.")
    return value


def _storage_root() -> str:
    """Resolve the absolute filesystem path for private document storage."""
    raw = os.getenv("DOCUMENT_STORAGE_ROOT", "").strip()
    root = Path(raw) if raw else BACKEND_DIR / "var" / "offer-documents"
    return str(root.expanduser().resolve())


def _max_upload_bytes() -> int:
    """Compute the maximum allowed upload size in bytes from ``MAX_UPLOAD_MB``."""
    megabytes = _positive_int("MAX_UPLOAD_MB", DEFAULT_MAX_UPLOAD_MB)
    if megabytes > MAX_UPLOAD_MB_CEILING:
        raise RuntimeError(f"MAX_UPLOAD_MB must not exceed {MAX_UPLOAD_MB_CEILING}.")
    return megabytes * BYTES_PER_MIB


def _access_token_ttl() -> timedelta:
    """Return the JWT access token lifetime from ``JWT_ACCESS_TOKEN_MINUTES``."""
    return timedelta(minutes=_positive_int("JWT_ACCESS_TOKEN_MINUTES", 15))


def _database_uri() -> str:
    """Return a SQLAlchemy-compatible database URI (normalizing Render Postgres URLs)."""
    uri = _require("DATABASE_URL").strip().strip("\"'")
    if uri.startswith("DATABASE_URL="):
        uri = uri[len("DATABASE_URL=") :].strip().strip("\"'")
    if uri.startswith("psql "):
        uri = uri[len("psql ") :].strip().strip("\"'")
    if uri.startswith("postgres://"):
        return "postgresql+psycopg://" + uri[len("postgres://") :]
    if uri.startswith("postgresql://"):
        return "postgresql+psycopg://" + uri[len("postgresql://") :]
    if "://" not in uri:
        raise RuntimeError(
            "DATABASE_URL must be a valid connection URL (for example "
            "'postgresql://user:password@host/dbname'). Copy the Internal "
            "Database URL from your Render PostgreSQL dashboard."
        )
    return uri


def configuration_for(app_env: str | None = None) -> dict[str, Any]:
    """Read configuration when the app is created, not at import time."""
    selected = (app_env or os.getenv("APP_ENV", "development")).strip().lower()
    if selected not in {"development", "testing", "production"}:
        raise RuntimeError("APP_ENV must be development, testing, or production.")

    for name in REQUIRED_SETTINGS:
        _require(name)

    debug = selected == "development" and os.getenv("FLASK_DEBUG", "0") == "1"

    return {
        # Core Flask & environment settings.
        "APP_ENV": selected,
        "DEBUG": debug,
        "TESTING": selected == "testing",
        "SECRET_KEY": _require("JWT_SECRET_KEY"),
        "PROPAGATE_EXCEPTIONS": False,
        # Database settings.
        "SQLALCHEMY_DATABASE_URI": _database_uri(),
        "SQLALCHEMY_TRACK_MODIFICATIONS": False,
        "SQLALCHEMY_ENGINE_OPTIONS": {"pool_pre_ping": True},
        # JWT authentication settings.
        "JWT_SECRET_KEY": _require("JWT_SECRET_KEY"),
        "JWT_ACCESS_TOKEN_EXPIRES": _access_token_ttl(),
        "JWT_REFRESH_TOKEN_EXPIRES": timedelta(
            days=_positive_int("JWT_REFRESH_TOKEN_DAYS", 14)
        ),
        # Access token travels in the Authorization header; the refresh token
        # travels in an HttpOnly cookie scoped to the auth routes only.
        "JWT_TOKEN_LOCATION": ["headers", "cookies"],
        "JWT_ACCESS_COOKIE_PATH": "/api/v1/auth",
        "JWT_REFRESH_COOKIE_NAME": "refresh_token",
        "JWT_REFRESH_COOKIE_PATH": "/api/v1/auth",
        "JWT_SESSION_COOKIE": False,
        "JWT_COOKIE_SECURE": selected == "production",
        "JWT_COOKIE_SAMESITE": os.getenv("JWT_COOKIE_SAMESITE", "Strict"),
        # SameSite=Strict already blocks cross-site cookie sending. Enable
        # JWT_COOKIE_CSRF_PROTECT and ship the double-submit header if the
        # frontend ever runs on a different site than the API.
        "JWT_COOKIE_CSRF_PROTECT": False,
        # CORS settings.
        "CORS_ORIGINS": _cors_origins(),
        # QR-based offer verification. The QR payload is only
        # ``<FRONTEND_URL>/verify/<token>`` - offer data never travels in it.
        "FRONTEND_URL": _frontend_url(),
        "QR_TOKEN_BYTES": _positive_int("QR_TOKEN_BYTES", 32),
        "QR_TOKEN_TTL_DAYS": _positive_int("QR_TOKEN_TTL_DAYS", 30),
        # Optional salt for hashing the client IP recorded against each scan.
        # Falls back to the app secret when unset. Raw IPs are never stored.
        "QR_IP_HASH_SALT": os.getenv("QR_IP_HASH_SALT", "").strip() or None,
        "QR_PUBLIC_RATE_LIMIT": os.getenv(
            "QR_PUBLIC_RATE_LIMIT", "60 per minute"
        ).strip(),
        # Flask-Limiter. Explicit in-memory storage avoids the "no storage
        # configured" warning; point RATELIMIT_STORAGE_URI at Redis in prod.
        "RATELIMIT_ENABLED": os.getenv("RATELIMIT_ENABLED", "1") == "1",
        "RATELIMIT_STORAGE_URI": os.getenv(
            "RATELIMIT_STORAGE_URI", "memory://"
        ).strip(),
        "RATELIMIT_HEADERS_ENABLED": True,
        # Private document storage, deliberately outside any static route.
        "DOCUMENT_STORAGE_ROOT": _storage_root(),
        "MAX_UPLOAD_BYTES": _max_upload_bytes(),
        # Flask rejects the whole request before we read the file when the
        # multipart body exceeds this; a 1 MB allowance covers form overhead.
        "MAX_CONTENT_LENGTH": _max_upload_bytes() + BYTES_PER_MIB,
        "ALLOWED_UPLOAD_EXTENSIONS": (".pdf",),
        "ALLOWED_UPLOAD_MIME_TYPES": ("application/pdf",),
        # Document extraction & OCR pipeline settings.
        "EXTRACTION_MIN_EMBEDDED_CHARS": _positive_int(
            "EXTRACTION_MIN_EMBEDDED_CHARS", 25
        ),
        "EXTRACTION_OCR_DPI": _positive_int("EXTRACTION_OCR_DPI", 220),
        "EXTRACTION_MAX_PAGES": _positive_int("EXTRACTION_MAX_PAGES", 25),
        "EXTRACTION_LOW_CONFIDENCE_THRESHOLD": float(
            os.getenv("EXTRACTION_LOW_CONFIDENCE_THRESHOLD", "0.65")
        ),
        "EASYOCR_LANGUAGES": tuple(
            lang.strip()
            for lang in os.getenv("EASYOCR_LANGUAGES", "en").split(",")
            if lang.strip()
        )
        or ("en",),
        "EASYOCR_GPU": os.getenv("EASYOCR_GPU", "0") == "1",
        "EASYOCR_MODEL_DIR": os.getenv("EASYOCR_MODEL_DIR", "").strip() or None,
        "EASYOCR_DOWNLOAD_ENABLED": os.getenv("EASYOCR_DOWNLOAD_ENABLED", "1")
        == "1",
    }
