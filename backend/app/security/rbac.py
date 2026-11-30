"""Role-based access control: JWT identity resolution and view decorators."""

import uuid
from collections.abc import Callable, Iterable
from functools import wraps
from typing import Any

from flask import g
from flask_jwt_extended import get_jwt_identity, jwt_required

from app.errors import APIError
from app.extensions import db
from app.models.identity import User

ADMIN_ROLE = "administrator"


def load_user_from_identity(identity: Any) -> User | None:
    """Resolve the ``sub`` claim of a verified JWT back to a ``User`` row."""
    if not identity:
        raise APIError("unauthorized", "Authentication is required.", 401)
    try:
        user_id = uuid.UUID(str(identity))
    except (TypeError, ValueError):
        raise APIError("unauthorized", "Authentication failed.", 401) from None
    return db.session.get(User, user_id)


def current_user() -> User:
    """Return the ``User`` resolved by :func:`require_auth` for this request."""
    user = g.get("offertrust_user")
    if user is None:
        raise APIError("unauthorized", "Authentication is required.", 401)
    return user


def require_auth(
    roles: Iterable[str] | None = None, require_active: bool = True
) -> Callable[[Callable[..., Any]], Callable[..., Any]]:
    """Protect a view with a valid access token and optional role gate.

    Authorization is enforced here, on the server, never only in the client.

    :param roles: allowed platform roles; ``None`` accepts any role.
    :param require_active: when ``True`` the account must be fully ``active``.
        Pending HR / company accounts may still read their own profile with
        ``require_active=False`` but cannot perform role actions.
    """
    allowed = set(roles) if roles is not None else None

    def decorator(fn: Callable[..., Any]) -> Callable[..., Any]:
        @wraps(fn)
        @jwt_required()
        def wrapper(*args: Any, **kwargs: Any) -> Any:
            user = load_user_from_identity(get_jwt_identity())
            if user is None:
                raise APIError("unauthorized", "Authentication failed.", 401)
            if user.status == "suspended":
                raise APIError(
                    "account_suspended",
                    "This account has been suspended.",
                    403,
                )
            if require_active and user.status != "active":
                raise APIError(
                    "membership_pending",
                    "Your account is awaiting approval.",
                    403,
                )
            if allowed is not None and user.role not in allowed:
                raise APIError(
                    "forbidden",
                    "You do not have permission to perform this action.",
                    403,
                )
            g.offertrust_user = user
            return fn(*args, **kwargs)

        return wrapper

    return decorator


def require_roles(*roles: str) -> Callable[[Callable[..., Any]], Callable[..., Any]]:
    """Require an active account holding one of the given roles."""
    return require_auth(roles=roles, require_active=True)
