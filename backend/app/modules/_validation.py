"""Request-validation primitives shared by every feature module.

Each module keeps its own ``validators.py`` describing *its* request contracts;
the building blocks those contracts have in common live here so the error
envelope (``code``, HTTP status and ``details`` shape) is defined exactly once.

Every failure raises :class:`APIError` with a stable ``code`` so the client can
branch on it, and a ``details`` object naming the offending field.
"""

from __future__ import annotations

import re
from collections.abc import Collection, Iterable
from typing import Any

from flask import request

from app.errors import APIError

EMAIL_RE = re.compile(r"^[^@\s]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9.-]{0,253})\.[A-Za-z]{2,63}$")
DOMAIN_RE = re.compile(r"^(?!-)[A-Za-z0-9-]{1,63}(?<!-)(?:\.(?!-)[A-Za-z0-9-]{1,63}(?<!-))+$")
SHA256_HEX_RE = re.compile(r"^[0-9a-f]{64}$")


def json_body() -> dict[str, Any]:
    """Return the request body as a dict or raise a 400 if it is not a JSON object."""
    if not request.is_json:
        raise APIError("bad_request", "Request body must be JSON.", 400)
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise APIError("bad_request", "Request body must be a JSON object.", 400)
    return data


def int_query_arg(name: str, default: int, *, maximum: int | None = None) -> int:
    """Parse a non-negative integer query parameter, clamped to ``maximum`` if given.

    A missing or empty parameter yields ``default``; a non-integer or negative
    value raises a 422 naming the parameter.
    """
    raw = request.args.get(name)
    if raw is None or raw == "":
        return default
    try:
        value = int(raw)
    except ValueError:
        raise APIError(
            "validation_error", f"{name} must be an integer.", 422, {name: "invalid"}
        ) from None
    if value < 0:
        raise APIError("validation_error", f"{name} must not be negative.", 422, {name: "invalid"})
    return value if maximum is None else min(value, maximum)


def choice_query_arg(name: str, allowed: Collection[str], message: str) -> str | None:
    """Return an optional query-string filter, rejecting values outside ``allowed``."""
    value = request.args.get(name)
    if value is not None and value not in allowed:
        raise APIError("validation_error", message, 422, {name: "unsupported"})
    return value


def invalid(field: str, message: str) -> APIError:
    """Build a 422 validation :class:`APIError` that attributes ``message`` to ``field``."""
    return APIError("validation_error", message, 422, {field: message})


def reject_unknown(
    names: Iterable[str], allowed: Collection[str], *, reason: str = "not accepted"
) -> None:
    """Raise a 422 listing every submitted field name that is not in ``allowed``.

    ``names`` is any iterable of field names: a JSON payload dict or a multipart
    form. Rejecting unknown fields stops a client from smuggling extra state
    into a request the server would otherwise silently ignore.
    """
    unknown = set(names) - set(allowed)
    if unknown:
        raise APIError(
            "validation_error",
            "Unsupported fields in request.",
            422,
            {field: reason for field in sorted(unknown)},
        )


def required_str(payload: dict[str, Any], field: str, *, min_len: int, max_len: int) -> str:
    """Return ``payload[field]`` stripped, enforcing presence and length bounds."""
    value = payload.get(field)
    if not isinstance(value, str):
        raise invalid(field, f"{field} is required.")
    cleaned = value.strip()
    if not min_len <= len(cleaned) <= max_len:
        raise invalid(field, f"{field} must be between {min_len} and {max_len} characters.")
    return cleaned
