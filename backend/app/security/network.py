"""Network and client IP extraction utilities safe for reverse proxies and PostgreSQL INET."""

from __future__ import annotations

import ipaddress

from flask import has_request_context, request


def extract_client_ip() -> str | None:
    """Return a validated IPv4/IPv6 client address from the active request, or ``None``.

    Handles ``X-Forwarded-For`` headers (including ``host:port`` IPv4 formats)
    and drops unparseable values so PostgreSQL ``INET`` columns never fail on
    malformed proxy metadata.
    """
    if not has_request_context():
        return None

    forwarded = request.headers.get("X-Forwarded-For")
    raw = forwarded.split(",")[0].strip() if forwarded else (request.remote_addr or "").strip()
    if not raw:
        return None

    candidates = [raw]
    # Handle Azure / proxy "IPv4:port" or "[IPv6]:port" variants.
    if raw.startswith("[") and "]" in raw:
        candidates.append(raw[1 : raw.index("]")])
    elif raw.count(":") == 1 and "." in raw:
        candidates.append(raw.rsplit(":", 1)[0])

    for candidate in candidates:
        try:
            return str(ipaddress.ip_address(candidate))
        except ValueError:
            continue
    return None
