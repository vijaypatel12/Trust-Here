"""Best-effort writer for the append-only audit log."""

import uuid

from flask import current_app, has_request_context, request

from app.extensions import db
from app.models.audit import AuditLog


def _client_ip() -> str | None:
    """Return the caller's address, preferring the first ``X-Forwarded-For`` hop."""
    if not has_request_context():
        return None
    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.remote_addr


def record(  # noqa: PLR0913 - keyword-only audit fields; signature is used app-wide
    action: str,
    outcome: str,
    *,
    actor_user_id: uuid.UUID | None = None,
    resource_type: str = "user",
    resource_id: str | None = None,
    metadata: dict | None = None,
) -> None:
    """Append an audit row. ``outcome`` must be ``allow`` or ``deny``.

    Metadata carries ids and reason codes only, never secrets.
    """
    entry = AuditLog(
        actor_user_id=actor_user_id,
        action=action,
        resource_type=resource_type,
        resource_id=str(resource_id) if resource_id is not None else None,
        outcome=outcome,
        metadata_json=metadata or {},
        ip_address=_client_ip(),
    )
    db.session.add(entry)
    try:
        db.session.commit()
    except Exception:  # noqa: BLE001 - auditing must never mask the real result
        db.session.rollback()
        current_app.logger.exception("Failed to write audit event %s", action)
