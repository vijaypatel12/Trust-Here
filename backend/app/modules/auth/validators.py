"""Input validation for the identity/auth module.

Every failure raises :class:`APIError` with a stable ``code`` so the client can
branch on it, and a ``details`` object naming the offending field.
"""

import re
from typing import Any

from app.errors import APIError
from app.modules._validation import DOMAIN_RE, EMAIL_RE, invalid

_PHONE_RE = re.compile(r"^\+?[0-9][0-9\s-]{5,31}$")

PUBLIC_ROLES: tuple[str, ...] = ("candidate", "hr", "company_admin")
COMPANY_MEMBER_ROLES: tuple[str, ...] = ("hr", "company_admin")
PASSWORD_MIN_LENGTH: int = 12
PASSWORD_MAX_LENGTH: int = 128
EMAIL_MAX_LENGTH: int = 255
DOMAIN_MAX_LENGTH: int = 255
DISPLAY_NAME_MAX_LENGTH: int = 200
COMPANY_NAME_MAX_LENGTH: int = 200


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
        raise invalid(field, f"{label} is required.")
    if not isinstance(value, str):
        raise invalid(field, f"{label} must be a string.")
    cleaned = value.strip()
    if not min_len <= len(cleaned) <= max_len:
        raise invalid(
            field, f"{label} must be between {min_len} and {max_len} characters."
        )
    return cleaned


def normalize_email(value: Any) -> str:
    """Validate and normalize an email address to lowercase stripped form."""
    if not isinstance(value, str):
        raise invalid("email", "A valid email address is required.")
    email = value.strip().lower()
    if len(email) > EMAIL_MAX_LENGTH or not EMAIL_RE.match(email):
        raise invalid("email", "A valid email address is required.")
    return email


def validate_password(value: Any) -> str:
    """Validate that a password is a string within the configured length bounds."""
    if not isinstance(value, str):
        raise invalid("password", "Password is required.")
    if not PASSWORD_MIN_LENGTH <= len(value) <= PASSWORD_MAX_LENGTH:
        raise invalid(
            "password",
            f"Password must be between {PASSWORD_MIN_LENGTH} and "
            f"{PASSWORD_MAX_LENGTH} characters.",
        )
    return value


def _validate_domain(value: Any) -> str:
    """Validate and normalize a company email domain name."""
    if not isinstance(value, str):
        raise invalid("company_domain", "A company email domain is required.")
    domain = value.strip().lower().lstrip("@")
    if len(domain) > DOMAIN_MAX_LENGTH or not DOMAIN_RE.match(domain):
        raise invalid(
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
        raise invalid(
            "role", "Role must be one of candidate, hr, company_admin."
        )

    display_name = _required_str(
        payload, "display_name", label="Display name", max_len=DISPLAY_NAME_MAX_LENGTH
    )

    result: dict[str, Any] = {
        "email": email,
        "password": password,
        "role": role,
        "display_name": display_name,
        "company_legal_name": None,
        "company_domain": None,
    }

    if role in COMPANY_MEMBER_ROLES:
        legal_name = _required_str(
            payload,
            "company_legal_name",
            label="Company legal name",
            max_len=COMPANY_NAME_MAX_LENGTH,
        )
        domain = _validate_domain(payload.get("company_domain"))
        if not email.endswith("@" + domain):
            raise invalid(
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
        raise invalid("password", "Password is required.")
    return {"email": email, "password": password}


def validate_display_name(value: Any) -> str:
    """Validate and strip a user's display name."""
    if not isinstance(value, str):
        raise invalid("display_name", "Display name must be a string.")
    cleaned = value.strip()
    if not 1 <= len(cleaned) <= DISPLAY_NAME_MAX_LENGTH:
        raise invalid(
            "display_name",
            f"Display name must be between 1 and {DISPLAY_NAME_MAX_LENGTH} characters.",
        )
    return cleaned


def validate_phone(value: Any) -> str | None:
    """Validate and strip an optional phone number, returning ``None`` when empty."""
    if value is None:
        return None
    if not isinstance(value, str):
        raise invalid("phone", "Phone must be a string.")
    cleaned = value.strip()
    if cleaned == "":
        return None
    if not _PHONE_RE.match(cleaned):
        raise invalid("phone", "Phone number format is invalid.")
    return cleaned
