from datetime import datetime, timezone

from flask import Blueprint, current_app, jsonify, make_response, request
from flask_jwt_extended import (
    create_access_token,
    create_refresh_token,
    decode_token,
    get_jwt,
    get_jwt_identity,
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
from app.modules.auth.validators import (
    json_body,
    validate_display_name,
    validate_login,
    validate_phone,
    validate_registration,
)
from app.security.rbac import current_user, require_auth
from app.security.tokens import hash_token

bp = Blueprint("auth", __name__)
me_bp = Blueprint("me", __name__)

_MEMBER_ROLES = ("hr", "company_admin")


# --------------------------------------------------------------------------- #
# Serialization
# --------------------------------------------------------------------------- #
def _company_id_for(user: User) -> str | None:
    if user.role in _MEMBER_ROLES and user.hr_profile is not None:
        return str(user.hr_profile.company_id)
    return None


def _serialize_user(user: User) -> dict:
    return {
        "id": str(user.id),
        "email": user.email,
        "role": user.role,
        "status": user.status,
        "company_id": _company_id_for(user),
    }


def _serialize_me(user: User) -> dict:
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
def _access_claims(user: User) -> dict:
    claims = {"role": user.role, "status": user.status}
    company_id = _company_id_for(user)
    if company_id is not None:
        claims["company_id"] = company_id
    return claims


def _expires_in() -> int:
    return int(current_app.config["JWT_ACCESS_TOKEN_EXPIRES"].total_seconds())


def _refresh_ttl():
    return current_app.config["JWT_REFRESH_TOKEN_EXPIRES"]


def _issue_access_token(user: User) -> str:
    return create_access_token(identity=str(user.id), additional_claims=_access_claims(user))


def _store_refresh_token(user: User, raw_refresh: str) -> RefreshToken:
    row = RefreshToken(
        user_id=user.id,
        token_hash=hash_token(raw_refresh),
        expires_at=datetime.now(timezone.utc) + _refresh_ttl(),
        user_agent=(request.headers.get("User-Agent") or "")[:255] or None,
        ip_address=_client_ip(),
    )
    db.session.add(row)
    return row


def _client_ip() -> str | None:
    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.remote_addr


def _set_refresh_cookie(response, raw_refresh: str) -> None:
    set_refresh_cookies(
        response,
        raw_refresh,
        max_age=int(_refresh_ttl().total_seconds()),
    )


def _token_response(user: User, access_token: str, status: int):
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


def _revoke_all_refresh_tokens(user_id, now: datetime) -> None:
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


def _safe_decode(raw_token: str) -> dict | None:
    try:
        return decode_token(raw_token, allow_expired=True)
    except Exception:  # noqa: BLE001 - any malformed/expired token is ignored
        return None


# --------------------------------------------------------------------------- #
# Routes
# --------------------------------------------------------------------------- #
@bp.post("/register")
def register():
    payload = validate_registration(json_body())

    if (
        db.session.execute(db.select(User.id).where(User.email == payload["email"]))
        .first()
        is not None
    ):
        raise APIError(
            "email_taken", "An account with this email already exists.", 409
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

    if is_candidate:
        db.session.add(
            CandidateProfile(user_id=user.id, full_name=payload["display_name"])
        )
    else:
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

    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise APIError(
            "email_taken", "An account with this email already exists.", 409
        ) from None

    access_token = _issue_access_token(user)
    refresh_token = create_refresh_token(identity=str(user.id))
    _store_refresh_token(user, refresh_token)
    db.session.commit()

    record("auth.register", "allow", actor_user_id=user.id, metadata={"role": user.role})

    response = _token_response(user, access_token, 201)
    _set_refresh_cookie(response, refresh_token)
    return response


@bp.post("/login")
def login():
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
        raise APIError("invalid_credentials", "Invalid email or password.", 401)

    if user.status == "suspended":
        record(
            "auth.login",
            "deny",
            actor_user_id=user.id,
            metadata={"reason": "account_suspended"},
        )
        raise APIError("account_suspended", "This account has been suspended.", 403)

    access_token = _issue_access_token(user)
    refresh_token = create_refresh_token(identity=str(user.id))
    _store_refresh_token(user, refresh_token)
    db.session.commit()

    record("auth.login", "allow", actor_user_id=user.id)

    response = _token_response(user, access_token, 200)
    _set_refresh_cookie(response, refresh_token)
    return response


@bp.post("/refresh")
@jwt_required(refresh=True, locations=["cookies"])
def refresh():
    raw_refresh = request.cookies.get(
        current_app.config["JWT_REFRESH_COOKIE_NAME"]
    )
    if not raw_refresh:
        raise APIError("unauthorized", "Authentication failed.", 401)

    now = datetime.now(timezone.utc)
    row = db.session.execute(
        db.select(RefreshToken).where(
            RefreshToken.token_hash == hash_token(raw_refresh)
        )
    ).scalar_one_or_none()

    if row is None:
        raise APIError("unauthorized", "Authentication failed.", 401)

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
        raise APIError("unauthorized", "Authentication failed.", 401)

    if row.expires_at <= now:
        raise APIError("unauthorized", "Authentication failed.", 401)

    user = db.session.get(User, row.user_id)
    if user is None:
        raise APIError("unauthorized", "Authentication failed.", 401)
    if user.status == "suspended":
        raise APIError("account_suspended", "This account has been suspended.", 403)

    access_token = _issue_access_token(user)
    new_refresh = create_refresh_token(identity=str(user.id))
    new_row = _store_refresh_token(user, new_refresh)
    db.session.flush()
    row.revoked_at = now
    row.replaced_by = new_row.id
    db.session.commit()

    record("auth.refresh", "allow", actor_user_id=user.id)

    response = _token_response(user, access_token, 200)
    _set_refresh_cookie(response, new_refresh)
    return response


@bp.post("/logout")
def logout():
    """Revoke the caller's refresh token and blocklist the access token.

    Both locations are optional so the client can always clear its session,
    even if one of the tokens has already expired.
    """
    identity = None

    auth_header = request.headers.get("Authorization", "")
    if auth_header.lower().startswith("bearer "):
        payload = _safe_decode(auth_header[7:].strip())
        if payload and payload.get("type") == "access":
            jti = payload.get("jti")
            subject = payload.get("sub")
            if jti and subject:
                exists = db.session.execute(
                    db.select(TokenBlocklist.id).where(TokenBlocklist.jti == jti)
                ).first()
                if exists is None:
                    db.session.add(TokenBlocklist(jti=jti, user_id=subject))
                identity = subject

    raw_refresh = request.cookies.get(
        current_app.config["JWT_REFRESH_COOKIE_NAME"]
    )
    if raw_refresh:
        payload = _safe_decode(raw_refresh)
        if payload and payload.get("type") == "refresh":
            row = db.session.execute(
                db.select(RefreshToken).where(
                    RefreshToken.token_hash == hash_token(raw_refresh)
                )
            ).scalar_one_or_none()
            if row is not None and row.revoked_at is None:
                row.revoked_at = datetime.now(timezone.utc)
                identity = identity or payload.get("sub")

    db.session.commit()

    if identity:
        record("auth.logout", "allow", actor_user_id=identity)

    response = make_response("", 204)
    unset_refresh_cookies(response)
    return response


# --------------------------------------------------------------------------- #
# Profile shell (protected)
# --------------------------------------------------------------------------- #
@me_bp.get("")
@require_auth(require_active=False)
def read_me():
    return jsonify({"data": _serialize_me(current_user())})


@me_bp.patch("")
@require_auth(require_active=False)
def update_me():
    user = current_user()
    payload = json_body()

    unknown = set(payload) - {"display_name", "phone"}
    if unknown:
        raise APIError(
            "validation_error",
            "Unsupported fields in request.",
            422,
            {field: "not updatable" for field in sorted(unknown)},
        )
    if not payload:
        raise APIError("validation_error", "No updatable fields were provided.", 422)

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
                422,
                {"phone": "not supported for this role"},
            )
        user.candidate_profile.phone = validate_phone(payload["phone"])

    db.session.commit()
    return jsonify({"data": _serialize_me(user)})
