"""Input validation for the identity/auth module.

Every failure raises :class:`APIError` with a stable ``code`` so the client can
branch on it, and a ``details`` object naming the offending field.
"""

import re
from typing import Any

from flask import request

from app.errors import APIError

_EMAIL_RE = re.compile(
    r"^[^@\s]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9.-]{0,253})\.[A-Za-z]{2,63}$"
)
_DOMAIN_RE = re.compile(
    r"^(?!-)[A-Za-z0-9-]{1,63}(?<!-)(?:\.(?!-)[A-Za-z0-9-]{1,63}(?<!-))+$"
)
_PHONE_RE = re.compile(r"^\+?[0-9][0-9\s-]{5,31}$")

PUBLIC_ROLES: tuple[str, ...] = ("candidate", "hr", "company_admin")
PASSWORD_MIN_LENGTH: int = 12
PASSWORD_MAX_LENGTH: int = 128


def json_body() -> dict[str, Any]:
    """Parse and return the current Flask request body as a JSON object."""
    if not request.is_json:
        raise APIError("bad_request", "Request body must be JSON.", 400)
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise APIError("bad_request", "Request body must be a JSON object.", 400)
    return data


def _invalid(field: str, message: str) -> APIError:
    """Build a 422 validation :class:`APIError` for a specific field."""
    return APIError("validation_error", message, 422, {field: message})


def _required_str(
    payload: dict[str, Any],
    field: str,
    *,
    label: str,
    min_len: int = 1,
    max_len: int,
) -> str:
    """Extract, strip, and validate a required string field within length bounds."""
    value = payload.get(field)
    if value is None:
        raise _invalid(field, f"{label} is required.")
    if not isinstance(value, str):
        raise _invalid(field, f"{label} must be a string.")
    cleaned = value.strip()
    if not min_len <= len(cleaned) <= max_len:
        raise _invalid(
            field, f"{label} must be between {min_len} and {max_len} characters."
        )
    return cleaned


def normalize_email(value: Any) -> str:
    """Validate and normalize an email address to lowercase stripped form."""
    if not isinstance(value, str):
        raise _invalid("email", "A valid email address is required.")
    email = value.strip().lower()
    if len(email) > 255 or not _EMAIL_RE.match(email):
        raise _invalid("email", "A valid email address is required.")
    return email


def validate_password(value: Any) -> str:
    """Validate that a password is a string within the configured length bounds."""
    if not isinstance(value, str):
        raise _invalid("password", "Password is required.")
    if not PASSWORD_MIN_LENGTH <= len(value) <= PASSWORD_MAX_LENGTH:
        raise _invalid(
            "password",
            f"Password must be between {PASSWORD_MIN_LENGTH} and "
            f"{PASSWORD_MAX_LENGTH} characters.",
        )
    return value


def _validate_domain(value: Any) -> str:
    """Validate and normalize a company email domain name."""
    if not isinstance(value, str):
        raise _invalid("company_domain", "A company email domain is required.")
    domain = value.strip().lower().lstrip("@")
    if len(domain) > 255 or not _DOMAIN_RE.match(domain):
        raise _invalid(
            "company_domain", "A valid company domain is required (e.g. acme.com)."
        )
    return domain


def validate_registration(payload: dict[str, Any]) -> dict[str, Any]:
    """Validate and normalize an account registration payload."""
    email = normalize_email(payload.get("email"))
    password = validate_password(payload.get("password"))

    role_raw = payload.get("role")
    role = role_raw.strip().lower() if isinstance(role_raw, str) else None
    if role == "administrator":
        # Admin accounts are provisioned out of band; never through this route.
        raise APIError(
            "forbidden_role",
            "Administrator accounts cannot be created through registration.",
            403,
        )
    if role not in PUBLIC_ROLES:
        raise _invalid(
            "role", "Role must be one of candidate, hr, company_admin."
        )

    display_name = _required_str(
        payload, "display_name", label="Display name", max_len=200
    )

    result: dict[str, Any] = {
        "email": email,
        "password": password,
        "role": role,
        "display_name": display_name,
        "company_legal_name": None,
        "company_domain": None,
    }

    if role in ("hr", "company_admin"):
        legal_name = _required_str(
            payload,
            "company_legal_name",
            label="Company legal name",
            max_len=200,
        )
        domain = _validate_domain(payload.get("company_domain"))
        if not email.endswith("@" + domain):
            raise _invalid(
                "company_domain",
                "The email address must belong to the company domain.",
            )
        result["company_legal_name"] = legal_name
        result["company_domain"] = domain

    return result


def validate_login(payload: dict[str, Any]) -> dict[str, str]:
    """Validate and normalize a login payload."""
    email = normalize_email(payload.get("email"))
    password = payload.get("password")
    if not isinstance(password, str) or not password:
        raise _invalid("password", "Password is required.")
    return {"email": email, "password": password}


def validate_display_name(value: Any) -> str:
    """Validate and strip a user's display name."""
    if not isinstance(value, str):
        raise _invalid("display_name", "Display name must be a string.")
    cleaned = value.strip()
    if not 1 <= len(cleaned) <= 200:
        raise _invalid(
            "display_name", "Display name must be between 1 and 200 characters."
        )
    return cleaned


def validate_phone(value: Any) -> str | None:
    """Validate and strip an optional phone number, returning ``None`` when empty."""
    if value is None:
        return None
    if not isinstance(value, str):
        raise _invalid("phone", "Phone must be a string.")
    cleaned = value.strip()
    if cleaned == "":
        return None
    if not _PHONE_RE.match(cleaned):
        raise _invalid("phone", "Phone number format is invalid.")
    return cleaned
