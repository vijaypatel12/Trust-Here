"""Audit trail package; :func:`record` appends one audit-log row."""

from app.audit.writer import record

__all__ = ["record"]
