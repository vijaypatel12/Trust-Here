"""Authentication and authenticated user profile routes.

Provides endpoints on ``bp`` for account registration, credential login,
refresh-token rotation, and logout, as well as endpoints on ``me_bp`` for
reading and updating the authenticated caller's profile shell.
"""

from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from flask import Blueprint, Response, current_app, jsonify, make_response, request
from flask_jwt_extended import (
    create_access_token,
    create_refresh_token,
    decode_token,
    jwt_required,
    set_refresh_cookies,
    unset_refresh_cookies,
)
from sqlalchemy.exc import IntegrityError

from app.audit import record
from app.errors import APIError
from app.extensions import db
from app.models.identity import CandidateProfile, Company, HRProfile, User
from app.models.tokens import RefreshToken, TokenBlocklist
from app.modules._validation import json_body, reject_unknown
from app.modules.auth.validators import (
    COMPANY_MEMBER_ROLES,
    validate_display_name,
    validate_login,
    validate_phone,
    validate_registration,
)
from app.security.rbac import current_user, require_auth
from app.security.tokens import hash_token

bp = Blueprint("auth", __name__)
me_bp = Blueprint("me", __name__)

_PROFILE_UPDATE_FIELDS = frozenset({"display_name", "phone"})

_USER_AGENT_MAX_LENGTH = 255
_BEARER_PREFIX = "bearer "
_BEARER_PREFIX_LENGTH = len(_BEARER_PREFIX)

_HTTP_OK = 200
_HTTP_CREATED = 201
_HTTP_NO_CONTENT = 204
_HTTP_UNAUTHORIZED = 401
_HTTP_FORBIDDEN = 403
_HTTP_CONFLICT = 409
_HTTP_UNPROCESSABLE_ENTITY = 422


# --------------------------------------------------------------------------- #
# Serialization
# --------------------------------------------------------------------------- #
def _company_id_for(user: User) -> str | None:
    """Return the id of the company an HR / company-admin user belongs to, if any."""
    if user.role in COMPANY_MEMBER_ROLES and user.hr_profile is not None:
        return str(user.hr_profile.company_id)
    return None


def _serialize_user(user: User) -> dict[str, Any]:
    """Return the identity fields embedded in every token response."""
    return {
        "id": str(user.id),
        "email": user.email,
        "role": user.role,
        "status": user.status,
        "company_id": _company_id_for(user),
    }


def _serialize_me(user: User) -> dict[str, Any]:
    """Return the identity fields plus the role-specific profile shell."""
    data = _serialize_user(user)
    data["display_name"] = None
    data["phone"] = None
    if user.candidate_profile is not None:
        data["display_name"] = user.candidate_profile.full_name
        data["phone"] = user.candidate_profile.phone
    if user.hr_profile is not None:
        data["display_name"] = user.hr_profile.full_name
    return data


# --------------------------------------------------------------------------- #
# Token helpers
# --------------------------------------------------------------------------- #
def _access_claims(user: User) -> dict[str, Any]:
    """Return the custom claims (role, status, company) carried by an access token."""
    claims: dict[str, Any] = {"role": user.role, "status": user.status}
    company_id = _company_id_for(user)
    if company_id is not None:
        claims["company_id"] = company_id
    return claims


def _expires_in() -> int:
    """Return the access-token lifetime in whole seconds."""
    return int(current_app.config["JWT_ACCESS_TOKEN_EXPIRES"].total_seconds())


def _refresh_ttl() -> timedelta:
    """Return the configured refresh-token lifetime."""
    return current_app.config["JWT_REFRESH_TOKEN_EXPIRES"]


def _issue_access_token(user: User) -> str:
    """Create a signed access token for ``user``."""
    return create_access_token(identity=str(user.id), additional_claims=_access_claims(user))


def _store_refresh_token(user: User, raw_refresh: str) -> RefreshToken:
    """Add the server-side record of a refresh token to the session (hash only)."""
    row = RefreshToken(
        user_id=user.id,
        token_hash=hash_token(raw_refresh),
        expires_at=datetime.now(UTC) + _refresh_ttl(),
        user_agent=(request.headers.get("User-Agent") or "")[:_USER_AGENT_MAX_LENGTH] or None,
        ip_address=_client_ip(),
    )
    db.session.add(row)
    return row


def _client_ip() -> str | None:
    """Return the caller's address, preferring the first ``X-Forwarded-For`` hop."""
    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.remote_addr


def _set_refresh_cookie(response: Response, raw_refresh: str) -> None:
    """Attach the refresh token to ``response`` as an HttpOnly cookie."""
    set_refresh_cookies(
        response,
        raw_refresh,
        max_age=int(_refresh_ttl().total_seconds()),
    )


def _token_response(user: User, access_token: str, status: int) -> Response:
    """Build the JSON body shared by register, login and refresh."""
    return make_response(
        jsonify(
            {
                "data": {
                    "access_token": access_token,
                    "token_type": "Bearer",
                    "expires_in": _expires_in(),
                    "user": _serialize_user(user),
                }
            }
        ),
        status,
    )


def _revoke_all_refresh_tokens(user_id: UUID, now: datetime) -> None:
    """Mark every live refresh token of the user as revoked (not committed)."""
    rows = (
        db.session.execute(
            db.select(RefreshToken).where(
                RefreshToken.user_id == user_id,
                RefreshToken.revoked_at.is_(None),
            )
        )
        .scalars()
        .all()
    )
    for row in rows:
        row.revoked_at = now


def _safe_decode(raw_token: str) -> dict[str, Any] | None:
    """Decode a JWT, tolerating expiry; return ``None`` when it cannot be decoded."""
    try:
        return decode_token(raw_token, allow_expired=True)
    except Exception:  # noqa: BLE001 - logout must succeed for any malformed token
        return None


def _unauthorized() -> APIError:
    """Build the uniform 401 used for every refresh failure (no detail is leaked)."""
    return APIError("unauthorized", "Authentication failed.", _HTTP_UNAUTHORIZED)


def _refresh_cookie() -> str | None:
    """Return the raw refresh token sent in the refresh cookie, if any."""
    return request.cookies.get(current_app.config["JWT_REFRESH_COOKIE_NAME"])


def _find_refresh_token(raw_refresh: str) -> RefreshToken | None:
    """Look up the server-side record of a raw refresh token by its hash."""
    return db.session.execute(
        db.select(RefreshToken).where(RefreshToken.token_hash == hash_token(raw_refresh))
    ).scalar_one_or_none()


def _session_response(
    user: User, access_token: str, refresh_token: str, status: int
) -> Response:
    """Build the token response and set the refresh cookie on it."""
    response = _token_response(user, access_token, status)
    _set_refresh_cookie(response, refresh_token)
    return response


def _create_profile(user: User, payload: dict[str, Any]) -> None:
    """Add the candidate profile, or the HR profile and its company, for a new user.

    An HR / company-admin user joins the existing non-rejected company that owns
    the email domain; otherwise a new pending company is created for them.
    """
    if payload["role"] == "candidate":
        db.session.add(CandidateProfile(user_id=user.id, full_name=payload["display_name"]))
        return

    company = db.session.execute(
        db.select(Company).where(
            Company.email_domain == payload["company_domain"],
            Company.status != "rejected",
        )
    ).scalar_one_or_none()
    if company is None:
        company = Company(
            legal_name=payload["company_legal_name"],
            display_name=payload["company_legal_name"],
            email_domain=payload["company_domain"],
            status="pending",
            created_by=user.id,
        )
        db.session.add(company)
        db.session.flush()
    db.session.add(
        HRProfile(
            user_id=user.id,
            company_id=company.id,
            member_role=payload["role"],
            full_name=payload["display_name"],
            status="pending",
        )
    )


def _blocklist_bearer_token() -> str | None:
    """Blocklist the access token in the ``Authorization`` header, if usable.

    Returns the token's subject when the header carried a decodable access
    token with a JTI, otherwise ``None``. Nothing is committed here.
    """
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.lower().startswith(_BEARER_PREFIX):
        return None
    payload = _safe_decode(auth_header[_BEARER_PREFIX_LENGTH:].strip())
    if not payload or payload.get("type") != "access":
        return None
    jti = payload.get("jti")
    subject = payload.get("sub")
    if not (jti and subject):
        return None
    already_blocked = db.session.execute(
        db.select(TokenBlocklist.id).where(TokenBlocklist.jti == jti)
    ).first()
    if already_blocked is None:
        db.session.add(TokenBlocklist(jti=jti, user_id=subject))
    return subject


def _revoke_refresh_cookie_token() -> str | None:
    """Revoke the live refresh token in the cookie; return its subject if revoked."""
    raw_refresh = _refresh_cookie()
    if not raw_refresh:
        return None
    payload = _safe_decode(raw_refresh)
    if not payload or payload.get("type") != "refresh":
        return None
    row = _find_refresh_token(raw_refresh)
    if row is None or row.revoked_at is not None:
        return None
    row.revoked_at = datetime.now(UTC)
    return payload.get("sub")


# --------------------------------------------------------------------------- #
# Routes
# --------------------------------------------------------------------------- #
@bp.post("/register")
def register() -> Response:
    """Register a new candidate, HR, or company admin account and issue tokens.

    Purpose:
        Validates registration data, enforces unique email addresses, creates
        the user plus the corresponding candidate or HR/company records, and
        starts an authenticated session.

    Request Body:
        JSON object with ``email``, ``password``, ``role`` (``"candidate"``,
        ``"hr"``, or ``"company_admin"``), and ``display_name``. When ``role``
        is ``"hr"`` or ``"company_admin"``, ``company_legal_name`` and
        ``company_domain`` are also required.

    Response:
        201 JSON response containing ``data`` with ``access_token``,
        ``token_type``, ``expires_in``, and ``user``, with the refresh token
        set in an HttpOnly cookie. Raises ``APIError`` (409) if the email is
        already registered.
    """
    payload = validate_registration(json_body())

    if (
        db.session.execute(db.select(User.id).where(User.email == payload["email"]))
        .first()
        is not None
    ):
        raise APIError(
            "email_taken", "An account with this email already exists.", _HTTP_CONFLICT
        )

    is_candidate = payload["role"] == "candidate"
    user = User(
        email=payload["email"],
        role=payload["role"],
        status="active" if is_candidate else "pending",
    )
    user.set_password(payload["password"])
    db.session.add(user)
    db.session.flush()

    _create_profile(user, payload)

    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise APIError(
            "email_taken", "An account with this email already exists.", _HTTP_CONFLICT
        ) from None

    access_token = _issue_access_token(user)
    refresh_token = create_refresh_token(identity=str(user.id))
    _store_refresh_token(user, refresh_token)
    db.session.commit()

    record("auth.register", "allow", actor_user_id=user.id, metadata={"role": user.role})

    return _session_response(user, access_token, refresh_token, _HTTP_CREATED)


@bp.post("/login")
def login() -> Response:
    """Authenticate an existing user with email and password and issue tokens.

    Purpose:
        Verifies user credentials and ensures the account is not suspended
        before issuing a new access token and refresh token.

    Request Body:
        JSON object containing ``email`` and ``password``.

    Response:
        200 JSON response containing ``data`` with ``access_token``,
        ``token_type``, ``expires_in``, and ``user``, with the refresh token
        set in an HttpOnly cookie. Raises ``APIError`` (401) for invalid
        credentials or (403) if the account is suspended.
    """
    payload = validate_login(json_body())

    user = db.session.execute(
        db.select(User).where(User.email == payload["email"])
    ).scalar_one_or_none()

    if user is None or not user.check_password(payload["password"]):
        record(
            "auth.login",
            "deny",
            actor_user_id=user.id if user else None,
            metadata={"reason": "invalid_credentials"},
        )
        raise APIError(
            "invalid_credentials", "Invalid email or password.", _HTTP_UNAUTHORIZED
        )

    if user.status == "suspended":
        record(
            "auth.login",
            "deny",
            actor_user_id=user.id,
            metadata={"reason": "account_suspended"},
        )
        raise APIError(
            "account_suspended", "This account has been suspended.", _HTTP_FORBIDDEN
        )

    access_token = _issue_access_token(user)
    refresh_token = create_refresh_token(identity=str(user.id))
    _store_refresh_token(user, refresh_token)
    db.session.commit()

    record("auth.login", "allow", actor_user_id=user.id)

    return _session_response(user, access_token, refresh_token, _HTTP_OK)


@bp.post("/refresh")
@jwt_required(refresh=True, locations=["cookies"])
def refresh() -> Response:
    """Rotate the caller's refresh token and issue a fresh access token.

    Purpose:
        Validates the server-side refresh token record, detects replay of
        already-revoked tokens by revoking the user's token family, and issues
        a rotated refresh token alongside a new access token.

    Request Body:
        None. Expects the refresh JWT in the configured refresh cookie.

    Response:
        200 JSON response containing ``data`` with ``access_token``,
        ``token_type``, ``expires_in``, and ``user``, with the rotated refresh
        token set in an HttpOnly cookie. Raises ``APIError`` (401) when the
        token is missing, unknown, revoked, or expired, or (403) if suspended.
    """
    raw_refresh = _refresh_cookie()
    if not raw_refresh:
        raise _unauthorized()

    now = datetime.now(UTC)
    row = _find_refresh_token(raw_refresh)
    if row is None:
        raise _unauthorized()

    if row.revoked_at is not None:
        # A rotated token was replayed: assume theft and burn the whole family.
        _revoke_all_refresh_tokens(row.user_id, now)
        db.session.commit()
        record(
            "auth.refresh",
            "deny",
            actor_user_id=row.user_id,
            metadata={"reason": "refresh_reuse_detected"},
        )
        raise _unauthorized()

    if row.expires_at <= now:
        raise _unauthorized()

    user = db.session.get(User, row.user_id)
    if user is None:
        raise _unauthorized()
    if user.status == "suspended":
        raise APIError(
            "account_suspended", "This account has been suspended.", _HTTP_FORBIDDEN
        )

    access_token = _issue_access_token(user)
    new_refresh = create_refresh_token(identity=str(user.id))
    new_row = _store_refresh_token(user, new_refresh)
    db.session.flush()
    row.revoked_at = now
    row.replaced_by = new_row.id
    db.session.commit()

    record("auth.refresh", "allow", actor_user_id=user.id)

    return _session_response(user, access_token, new_refresh, _HTTP_OK)


@bp.post("/logout")
def logout() -> Response:
    """Revoke the caller's refresh token and blocklist the access token.

    Purpose:
        Invalidates the current session by blocklisting the access token's JTI
        and revoking the refresh token record. Both locations are optional so
        the client can always clear its session, even if one of the tokens has
        already expired.

    Request Body:
        None. Optionally inspects the ``Authorization: Bearer <token>`` header
        and the configured refresh cookie.

    Response:
        204 empty response with refresh cookies cleared.
    """
    access_subject = _blocklist_bearer_token()
    refresh_subject = _revoke_refresh_cookie_token()
    identity = access_subject or refresh_subject

    db.session.commit()

    if identity:
        record("auth.logout", "allow", actor_user_id=identity)

    response = make_response("", _HTTP_NO_CONTENT)
    unset_refresh_cookies(response)
    return response


# --------------------------------------------------------------------------- #
# Profile shell (protected)
# --------------------------------------------------------------------------- #
@me_bp.get("")
@require_auth(require_active=False)
def read_me() -> Response:
    """Return the authenticated caller's user and profile summary.

    Purpose:
        Fetches the current user's identity and profile shell fields,
        including pending accounts.

    Request Body:
        None.

    Response:
        200 JSON response containing ``data`` with ``id``, ``email``, ``role``,
        ``status``, ``company_id``, ``display_name``, and ``phone``.
    """
    return jsonify({"data": _serialize_me(current_user())})


@me_bp.patch("")
@require_auth(require_active=False)
def update_me() -> Response:
    """Update editable profile fields for the authenticated caller.

    Purpose:
        Allows the current user to update their ``display_name`` and, for
        candidates, their ``phone`` number.

    Request Body:
        Non-empty JSON object containing one or more of ``display_name`` and
        ``phone`` (candidate profiles only).

    Response:
        200 JSON response containing ``data`` with the updated user profile
        fields. Raises ``APIError`` (422) if unsupported fields are supplied,
        the body is empty, validation fails, or ``phone`` is sent for a
        non-candidate role.
    """
    user = current_user()
    payload = json_body()

    reject_unknown(payload, _PROFILE_UPDATE_FIELDS, reason="not updatable")
    if not payload:
        raise APIError(
            "validation_error",
            "No updatable fields were provided.",
            _HTTP_UNPROCESSABLE_ENTITY,
        )

    if "display_name" in payload:
        name = validate_display_name(payload["display_name"])
        if user.candidate_profile is not None:
            user.candidate_profile.full_name = name
        elif user.hr_profile is not None:
            user.hr_profile.full_name = name

    if "phone" in payload:
        if user.candidate_profile is None:
            raise APIError(
                "validation_error",
                "Phone can only be set on a candidate profile.",
                _HTTP_UNPROCESSABLE_ENTITY,
                {"phone": "not supported for this role"},
            )
        user.candidate_profile.phone = validate_phone(payload["phone"])

    db.session.commit()
    return jsonify({"data": _serialize_me(user)})
