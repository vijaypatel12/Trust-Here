"""Clock and timestamp-formatting helpers shared by every feature module."""

from __future__ import annotations

from datetime import UTC, date, datetime


def utc_now() -> datetime:
    """Return the current timezone-aware UTC timestamp."""
    return datetime.now(UTC)


def iso(value: date | datetime | None) -> str | None:
    """Format an optional date or datetime as an ISO-8601 string."""
    return value.isoformat() if value is not None else None
