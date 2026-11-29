"""End-to-end tests for the OfferTrust authentication API.

Exercises the ten required features: registration, login, password hashing,
access + refresh tokens, RBAC, protected routes, logout/revocation, validation
and secure error responses.
"""

from app.extensions import db
from app.models.audit import AuditLog
from app.models.identity import User
from app.models.tokens import RefreshToken

CAND = "candidate@example.com"
PW = "StrongPassw0rd!"
ADMIN_PW = "AdminPassw0rd!"
REFRESH_PATH = "/api/v1/auth"


def register(client, **overrides):
    body = {
        "email": CAND,
        "password": PW,
        "role": "candidate",
        "display_name": "Test Candidate",
    }
    body.update(overrides)
    return client.post("/api/v1/auth/register", json=body)


def login(client, email=CAND, password=PW):
    return client.post(
        "/api/v1/auth/login", json={"email": email, "password": password}
    )


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def provision_admin(email="admin@offertrust.local", password=ADMIN_PW):
    """Admins are created out of band, never via public registration."""
    user = User(email=email, role="administrator", status="active")
    user.set_password(password)
    db.session.add(user)
    db.session.commit()
    return str(user.id)


def set_user_status(email, status):
    user = db.session.execute(db.select(User).where(User.email == email)).scalar_one()
    user.status = status
    db.session.commit()


def refresh_cookie(client):
    return client.get_cookie("refresh_token", path=REFRESH_PATH)


# --------------------------------------------------------------------------- #
# Registration
# --------------------------------------------------------------------------- #
def test_register_candidate_succeeds(client):
    resp = register(client)
    assert resp.status_code == 201, resp.get_json()
    data = resp.get_json()["data"]
    assert data["token_type"] == "Bearer"
    assert data["access_token"]
    assert data["user"]["role"] == "candidate"
    assert data["user"]["status"] == "active"
    assert data["user"]["company_id"] is None
    assert refresh_cookie(client) is not None


def test_register_hashes_password(client):
    register(client)
    user = db.session.execute(db.select(User).where(User.email == CAND)).scalar_one()
    assert user.password_hash != PW
    assert user.password_hash.startswith(("pbkdf2:", "scrypt:"))
    assert user.check_password(PW) is True


def test_register_rejects_duplicate_email(client):
    assert register(client).status_code == 201
    resp = register(client)
    assert resp.status_code == 409
    assert resp.get_json()["error"]["code"] == "email_taken"


def test_register_rejects_short_password(client):
    resp = register(client, password="short")
    assert resp.status_code == 422
    err = resp.get_json()["error"]
    assert err["code"] == "validation_error"
    assert "password" in err["details"]


def test_register_rejects_invalid_email(client):
    resp = register(client, email="not-an-email")
    assert resp.status_code == 422
    assert resp.get_json()["error"]["details"]["email"]


def test_register_rejects_admin_role(client):
    resp = register(client, role="administrator")
    assert resp.status_code == 403
    assert resp.get_json()["error"]["code"] == "forbidden_role"


def test_register_rejects_unknown_role(client):
    resp = register(client, role="superuser")
    assert resp.status_code == 422
    assert resp.get_json()["error"]["code"] == "validation_error"


def test_register_requires_json_body(client):
    resp = client.post("/api/v1/auth/register")
    assert resp.status_code == 400
    assert resp.get_json()["error"]["code"] == "bad_request"


def test_register_hr_requires_company_fields(client):
    resp = register(client, role="hr", email="hr@acme.com")
    assert resp.status_code == 422
    assert "company_legal_name" in resp.get_json()["error"]["details"]


def test_register_hr_rejects_foreign_domain(client):
    resp = register(
        client,
        role="hr",
        email="hr@evil.com",
        company_legal_name="Acme Inc",
        company_domain="acme.com",
    )
    assert resp.status_code == 422
    assert "company_domain" in resp.get_json()["error"]["details"]


def test_register_hr_is_pending_and_linked_to_company(client):
    resp = register(
        client,
        role="hr",
        email="hr@acme.com",
        company_legal_name="Acme Inc",
        company_domain="acme.com",
    )
    assert resp.status_code == 201, resp.get_json()
    user = resp.get_json()["data"]["user"]
    assert user["role"] == "hr"
    assert user["status"] == "pending"
    assert user["company_id"] is not None


# --------------------------------------------------------------------------- #
# Login
# --------------------------------------------------------------------------- #
def test_login_succeeds(client):
    register(client)
    resp = login(client)
    assert resp.status_code == 200
    assert resp.get_json()["data"]["access_token"]


def test_login_rejects_wrong_password(client):
    register(client)
    resp = login(client, password="WrongPassw0rd!")
    assert resp.status_code == 401
    assert resp.get_json()["error"]["code"] == "invalid_credentials"


def test_login_rejects_unknown_email(client):
    resp = login(client, email="nobody@example.com")
    assert resp.status_code == 401
    assert resp.get_json()["error"]["code"] == "invalid_credentials"


def test_login_rejects_suspended_account(client):
    register(client)
    set_user_status(CAND, "suspended")
    resp = login(client)
    assert resp.status_code == 403
    assert resp.get_json()["error"]["code"] == "account_suspended"


def test_failed_login_writes_deny_audit(client):
    register(client)
    login(client, password="WrongPassw0rd!")
    row = db.session.execute(
        db.select(AuditLog).where(AuditLog.action == "auth.login")
    ).scalars().one()
    assert row.outcome == "deny"


# --------------------------------------------------------------------------- #
# Protected APIs and /me
# --------------------------------------------------------------------------- #
def test_me_requires_token(client):
    resp = client.get("/api/v1/me")
    assert resp.status_code == 401
    assert resp.get_json()["error"]["code"] == "unauthorized"


def test_me_returns_current_user(client):
    token = register(client).get_json()["data"]["access_token"]
    resp = client.get("/api/v1/me", headers=bearer(token))
    assert resp.status_code == 200
    assert resp.get_json()["data"]["email"] == CAND


def test_me_rejects_garbage_token(client):
    resp = client.get("/api/v1/me", headers=bearer("not.a.jwt"))
    assert resp.status_code == 401


def test_me_update_profile(client):
    token = register(client).get_json()["data"]["access_token"]
    resp = client.patch(
        "/api/v1/me",
        headers=bearer(token),
        json={"display_name": "Renamed", "phone": "+91 99999 00000"},
    )
    assert resp.status_code == 200
    data = resp.get_json()["data"]
    assert data["display_name"] == "Renamed"
    assert data["phone"] == "+91 99999 00000"


def test_me_update_cannot_escalate_privileges(client):
    token = register(client).get_json()["data"]["access_token"]
    resp = client.patch(
        "/api/v1/me",
        headers=bearer(token),
        json={"role": "administrator", "status": "active"},
    )
    assert resp.status_code == 422
    assert resp.get_json()["error"]["code"] == "validation_error"
    user = db.session.execute(db.select(User).where(User.email == CAND)).scalar_one()
    assert user.role == "candidate"


# --------------------------------------------------------------------------- #
# Role-based authorization
# --------------------------------------------------------------------------- #
def test_candidate_forbidden_from_admin_route(client):
    token = register(client).get_json()["data"]["access_token"]
    resp = client.get("/api/v1/_test/admin-only", headers=bearer(token))
    assert resp.status_code == 403
    assert resp.get_json()["error"]["code"] == "forbidden"


def test_admin_can_access_admin_route(client):
    provision_admin()
    token = login(client, email="admin@offertrust.local", password=ADMIN_PW)
    token = token.get_json()["data"]["access_token"]
    resp = client.get("/api/v1/_test/admin-only", headers=bearer(token))
    assert resp.status_code == 200
    assert resp.get_json()["data"] == "admin-ok"


def test_pending_hr_blocked_from_active_routes(client):
    resp = register(
        client,
        role="hr",
        email="hr@acme.com",
        company_legal_name="Acme Inc",
        company_domain="acme.com",
    )
    token = resp.get_json()["data"]["access_token"]
    blocked = client.get("/api/v1/_test/active-only", headers=bearer(token))
    assert blocked.status_code == 403
    assert blocked.get_json()["error"]["code"] == "membership_pending"
    # ...but the pending member may still read their own profile.
    own = client.get("/api/v1/me", headers=bearer(token))
    assert own.status_code == 200


# --------------------------------------------------------------------------- #
# Refresh token rotation and reuse detection
# --------------------------------------------------------------------------- #
def test_refresh_rotates_and_revokes_old_token(client):
    register(client)
    old = refresh_cookie(client).value
    resp = client.post("/api/v1/auth/refresh")
    assert resp.status_code == 200, resp.get_json()
    new = refresh_cookie(client).value
    assert new != old
    live = db.session.execute(
        db.select(RefreshToken).where(RefreshToken.revoked_at.is_(None))
    ).scalars().all()
    assert len(live) == 1  # only the freshly rotated token stays live


def test_refresh_reuse_burns_the_family(client):
    register(client)
    first = refresh_cookie(client).value
    assert client.post("/api/v1/auth/refresh").status_code == 200
    second = refresh_cookie(client).value

    # Replay the already-rotated token.
    client.set_cookie("refresh_token", first, domain="localhost", path=REFRESH_PATH)
    replay = client.post("/api/v1/auth/refresh")
    assert replay.status_code == 401

    # The whole family is now revoked, including the newest token.
    client.set_cookie("refresh_token", second, domain="localhost", path=REFRESH_PATH)
    assert client.post("/api/v1/auth/refresh").status_code == 401


def test_refresh_requires_cookie(client):
    resp = client.post("/api/v1/auth/refresh")
    assert resp.status_code == 401


# --------------------------------------------------------------------------- #
# Logout and revocation
# --------------------------------------------------------------------------- #
def test_logout_revokes_access_token(client):
    token = register(client).get_json()["data"]["access_token"]
    resp = client.post("/api/v1/auth/logout", headers=bearer(token))
    assert resp.status_code == 204
    after = client.get("/api/v1/me", headers=bearer(token))
    assert after.status_code == 401
    assert after.get_json()["error"]["code"] == "unauthorized"


def test_logout_revokes_refresh_token(client):
    register(client)
    refresh = refresh_cookie(client).value
    assert client.post("/api/v1/auth/logout").status_code == 204
    assert client.get_cookie("refresh_token", path=REFRESH_PATH) is None
    # The replayed refresh cookie must not work any more.
    client.set_cookie("refresh_token", refresh, domain="localhost", path=REFRESH_PATH)
    assert client.post("/api/v1/auth/refresh").status_code == 401


# --------------------------------------------------------------------------- #
# Health
# --------------------------------------------------------------------------- #
def test_health(client):
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    assert resp.get_json()["data"]["status"] == "ok"
