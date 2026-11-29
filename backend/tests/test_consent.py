"""Tests for consent-based compensation sharing.

Covers the lifecycle (HR request -> candidate approve/reject -> revoke -> expire),
the field-scoped read, and the hard rules: consent is specific to one company and
one purpose, expired or revoked consent blocks access, only the subject decides,
and every compensation read is audited. Unauthorised access is tested directly.
"""

import io
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from app.extensions import db
from app.models.audit import AuditLog, Notification
from app.models.consent import ConsentRequest
from app.models.identity import User
from app.models.offers import Offer
from app.modules.consent import service

CAND = "candidate@example.com"
OTHER = "other@example.com"
HR = "hr@acme.com"
HR_EVIL = "hr@evil.test"
ADMIN = "admin@example.com"
PW = "StrongPassw0rd!"

PDF_BYTES = b"%PDF-1.7\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n"

ACME = ("Acme Corporation", "acme.com")
EVIL = ("Evil Corp", "evil.test")

ALL_FIELDS = ["currency", "base_amount", "bonus_amount", "equity_note", "pay_period"]
BENCHMARK = "compensation_benchmark"
CONFIRM = "offer_confirmation"


# --------------------------------------------------------------------------- #
# Helpers
# --------------------------------------------------------------------------- #
def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def future(days: int = 30) -> str:
    return (datetime.now(timezone.utc) + timedelta(days=days)).isoformat()


def register_candidate(client, email=CAND):
    resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": PW,
            "role": "candidate",
            "display_name": "Test Candidate",
        },
    )
    assert resp.status_code == 201, resp.get_json()
    return resp.get_json()["data"]["access_token"]


def register_member(client, email, role, company):
    legal_name, domain = company
    resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": PW,
            "role": role,
            "display_name": "Company Rep",
            "company_legal_name": legal_name,
            "company_domain": domain,
        },
    )
    assert resp.status_code == 201, resp.get_json()
    return resp.get_json()["data"]["access_token"]


def set_role(email, role):
    user = db.session.execute(db.select(User).where(User.email == email)).scalar_one()
    user.role = role
    db.session.commit()


def activate_member(email):
    user = db.session.execute(db.select(User).where(User.email == email)).scalar_one()
    user.status = "active"
    user.hr_profile.status = "active"
    user.hr_profile.company.status = "approved"
    db.session.commit()
    return user.hr_profile.company


def user_by_email(email) -> User:
    return db.session.execute(db.select(User).where(User.email == email)).scalar_one()


def upload_ok(client, token, *, company="Acme Corporation"):
    resp = client.post(
        "/api/v1/offers",
        data={
            "file": (io.BytesIO(PDF_BYTES), "offer.pdf", "application/pdf"),
            "role_title": "Analyst",
            "issued_on": "2026-11-01",
            "declared_company_name": company,
            "declared_candidate_name": "Jane Doe",
        },
        headers=bearer(token),
        content_type="multipart/form-data",
    )
    assert resp.status_code == 202, resp.get_json()
    return resp.get_json()["data"]


def set_pay(
    offer_id,
    *,
    currency="USD",
    base=120000,
    bonus=10000,
    equity="0.1%",
    period="annual",
):
    offer = db.session.get(Offer, offer_id)
    offer.currency = currency
    offer.base_amount = Decimal(str(base)) if base is not None else None
    offer.bonus_amount = Decimal(str(bonus)) if bonus is not None else None
    offer.equity_note = equity
    offer.pay_period = period
    db.session.commit()


def make_verified_offer(client, *, cand_email=CAND, company=ACME, hr_email=HR):
    """Upload, confirm as issuer, verify as admin, then attach pay data."""
    cand = register_candidate(client, cand_email)
    offer = upload_ok(client, cand, company=company[0])
    hr = register_member(client, hr_email, "hr", company)
    activate_member(hr_email)

    client.post(
        f"/api/v1/offers/{offer['id']}/issuer-confirmation",
        headers=bearer(hr),
        json={"result": "confirmed", "note": "we sent this"},
    )

    admin = register_candidate(client, ADMIN)
    set_role(ADMIN, "administrator")
    decided = client.post(
        f"/api/v1/verification/offers/{offer['id']}/decision",
        headers=bearer(admin),
        json={"decision": "verify", "note": "issuer confirmed"},
    )
    assert decided.status_code == 200, decided.get_json()

    set_pay(offer["id"])
    return {"cand": cand, "hr": hr, "admin": admin, "offer_id": offer["id"]}


def request_access(client, hr, candidate_user_id, offer_id, **overrides):
    body = {
        "candidate_user_id": candidate_user_id,
        "offer_id": offer_id,
        "purpose": BENCHMARK,
        "field_scope": ALL_FIELDS,
        "expires_at": future(),
    }
    body.update(overrides)
    return client.post(
        "/api/v1/consents/requests", headers=bearer(hr), json=body
    )


def read_compensation(client, token, offer_id, purpose=BENCHMARK):
    return client.get(
        f"/api/v1/consents/compensation/{offer_id}",
        headers=bearer(token),
        query_string={"purpose": purpose},
    )


# --------------------------------------------------------------------------- #
# Lifecycle
# --------------------------------------------------------------------------- #
def test_hr_request_notifies_candidate_and_is_listed(client):
    ctx = make_verified_offer(client)
    cand_user = user_by_email(CAND)

    resp = request_access(client, ctx["hr"], str(cand_user.id), ctx["offer_id"])
    assert resp.status_code == 201, resp.get_json()
    data = resp.get_json()["data"]
    assert data["status"] == "requested"
    assert data["grantee_company_id"] is not None
    assert data["grantee_user_id"] is not None

    listed = client.get("/api/v1/consents", headers=bearer(ctx["cand"]))
    assert listed.status_code == 200
    assert [row["status"] for row in listed.get_json()["data"]] == ["requested"]

    note = db.session.execute(
        db.select(Notification).where(
            Notification.user_id == cand_user.id,
            Notification.event_type == "consent.requested",
        )
    ).scalars().one()
    assert note.read_at is None

    audit = db.session.execute(
        db.select(AuditLog).where(AuditLog.action == "consent.request")
    ).scalars().one()
    assert audit.outcome == "allow"


def test_candidate_grant_then_hr_reads_authorized_fields(client):
    ctx = make_verified_offer(client)
    cand_user = user_by_email(CAND)
    created = request_access(client, ctx["hr"], str(cand_user.id), ctx["offer_id"])
    consent_id = created.get_json()["data"]["id"]

    granted = client.post(
        f"/api/v1/consents/{consent_id}/decision",
        headers=bearer(ctx["cand"]),
        json={"decision": "grant", "note": "benchmarking is fine"},
    )
    assert granted.status_code == 200
    assert granted.get_json()["data"]["status"] == "granted"

    read = read_compensation(client, ctx["hr"], ctx["offer_id"])
    assert read.status_code == 200, read.get_json()
    fields = read.get_json()["data"]["fields"]
    assert fields["base_amount"] == 120000.0
    assert fields["currency"] == "USD"
    assert fields["pay_period"] == "annual"

    audit = db.session.execute(
        db.select(AuditLog).where(
            AuditLog.action == "compensation.access", AuditLog.outcome == "allow"
        )
    ).scalars().one()
    assert audit.resource_id == ctx["offer_id"]
    assert "base_amount" in audit.metadata_json["fields"]


def test_candidate_rejects_request_which_blocks_access(client):
    ctx = make_verified_offer(client)
    cand_user = user_by_email(CAND)
    created = request_access(client, ctx["hr"], str(cand_user.id), ctx["offer_id"])
    consent_id = created.get_json()["data"]["id"]

    denied = client.post(
        f"/api/v1/consents/{consent_id}/decision",
        headers=bearer(ctx["cand"]),
        json={"decision": "deny", "note": "no"},
    )
    assert denied.status_code == 200
    assert denied.get_json()["data"]["status"] == "denied"

    assert read_compensation(client, ctx["hr"], ctx["offer_id"]).status_code == 404
    received = client.get("/api/v1/consents/received", headers=bearer(ctx["hr"]))
    assert received.get_json()["data"] == []


def test_hr_reads_only_the_scoped_fields(client):
    ctx = make_verified_offer(client)
    cand_user = user_by_email(CAND)
    created = request_access(
        client,
        ctx["hr"],
        str(cand_user.id),
        ctx["offer_id"],
        field_scope=["currency", "base_amount"],
    )
    consent_id = created.get_json()["data"]["id"]
    client.post(
        f"/api/v1/consents/{consent_id}/decision",
        headers=bearer(ctx["cand"]),
        json={"decision": "grant"},
    )

    fields = read_compensation(client, ctx["hr"], ctx["offer_id"]).get_json()["data"]["fields"]
    assert set(fields) == {"currency", "base_amount"}
    assert "bonus_amount" not in fields
    assert "equity_note" not in fields


def test_candidate_can_revoke_and_access_is_blocked(client):
    ctx = make_verified_offer(client)
    cand_user = user_by_email(CAND)
    created = request_access(client, ctx["hr"], str(cand_user.id), ctx["offer_id"])
    consent_id = created.get_json()["data"]["id"]
    client.post(
        f"/api/v1/consents/{consent_id}/decision",
        headers=bearer(ctx["cand"]),
        json={"decision": "grant"},
    )
    assert read_compensation(client, ctx["hr"], ctx["offer_id"]).status_code == 200

    revoked = client.post(
        f"/api/v1/consents/{consent_id}/revoke", headers=bearer(ctx["cand"])
    )
    assert revoked.status_code == 204

    assert read_compensation(client, ctx["hr"], ctx["offer_id"]).status_code == 404
    received = client.get("/api/v1/consents/received", headers=bearer(ctx["hr"]))
    assert received.get_json()["data"] == []
    audit = db.session.execute(
        db.select(AuditLog).where(AuditLog.action == "consent.revoke")
    ).scalars().one()
    assert audit.outcome == "allow"


def test_expired_consent_blocks_access(client):
    ctx = make_verified_offer(client)
    cand_user = user_by_email(CAND)
    created = request_access(client, ctx["hr"], str(cand_user.id), ctx["offer_id"])
    consent_id = created.get_json()["data"]["id"]
    client.post(
        f"/api/v1/consents/{consent_id}/decision",
        headers=bearer(ctx["cand"]),
        json={"decision": "grant"},
    )

    consent = db.session.get(ConsentRequest, consent_id)
    consent.expires_at = datetime.now(timezone.utc) - timedelta(seconds=1)
    db.session.commit()

    assert read_compensation(client, ctx["hr"], ctx["offer_id"]).status_code == 404
    assert service.expire_stale_consents() == 1
    assert db.session.get(ConsentRequest, consent_id).status == "expired"


def test_candidate_can_grant_directly(client):
    ctx = make_verified_offer(client)
    company_id = user_by_email(HR).hr_profile.company_id

    resp = client.post(
        "/api/v1/consents",
        headers=bearer(ctx["cand"]),
        json={
            "grantee_company_id": str(company_id),
            "grantee_user_id": None,
            "offer_id": ctx["offer_id"],
            "purpose": BENCHMARK,
            "field_scope": ["base_amount"],
            "expires_at": future(),
        },
    )
    assert resp.status_code == 201, resp.get_json()
    assert resp.get_json()["data"]["status"] == "granted"

    read = read_compensation(client, ctx["hr"], ctx["offer_id"])
    assert read.status_code == 200
    assert set(read.get_json()["data"]["fields"]) == {"base_amount"}


def test_received_list_exposes_scope_not_values(client):
    ctx = make_verified_offer(client)
    cand_user = user_by_email(CAND)
    created = request_access(client, ctx["hr"], str(cand_user.id), ctx["offer_id"])
    consent_id = created.get_json()["data"]["id"]
    client.post(
        f"/api/v1/consents/{consent_id}/decision",
        headers=bearer(ctx["cand"]),
        json={"decision": "grant"},
    )

    received = client.get("/api/v1/consents/received", headers=bearer(ctx["hr"]))
    item = received.get_json()["data"][0]
    assert item["field_scope"] == ALL_FIELDS
    assert "fields" not in item
    assert "base_amount" not in item


# --------------------------------------------------------------------------- #
# Consent is organisation- and purpose-specific
# --------------------------------------------------------------------------- #
def test_consent_only_covers_the_grantee_company(client):
    ctx = make_verified_offer(client)
    cand_user = user_by_email(CAND)
    created = request_access(client, ctx["hr"], str(cand_user.id), ctx["offer_id"])
    consent_id = created.get_json()["data"]["id"]
    client.post(
        f"/api/v1/consents/{consent_id}/decision",
        headers=bearer(ctx["cand"]),
        json={"decision": "grant"},
    )

    evil = register_member(client, HR_EVIL, "hr", EVIL)
    activate_member(HR_EVIL)

    resp = read_compensation(client, evil, ctx["offer_id"])
    assert resp.status_code == 404
    deny = db.session.execute(
        db.select(AuditLog).where(
            AuditLog.action == "compensation.access", AuditLog.outcome == "deny"
        )
    ).scalars().one()
    assert deny.metadata_json["reason"] == "no_active_consent"


def test_consent_only_covers_the_granted_purpose(client):
    ctx = make_verified_offer(client)
    cand_user = user_by_email(CAND)
    created = request_access(client, ctx["hr"], str(cand_user.id), ctx["offer_id"])
    consent_id = created.get_json()["data"]["id"]
    client.post(
        f"/api/v1/consents/{consent_id}/decision",
        headers=bearer(ctx["cand"]),
        json={"decision": "grant"},
    )

    assert read_compensation(client, ctx["hr"], ctx["offer_id"], purpose=CONFIRM).status_code == 404
    assert read_compensation(client, ctx["hr"], ctx["offer_id"], purpose=BENCHMARK).status_code == 200


def test_offer_specific_consent_does_not_leak_another_offer(client):
    ctx = make_verified_offer(client)
    second = upload_ok(client, ctx["cand"])
    # Second offer is verified too, so only the offer-scoped consent matters.
    client.post(
        f"/api/v1/offers/{second['id']}/issuer-confirmation",
        headers=bearer(ctx["hr"]),
        json={"result": "confirmed", "note": "ours"},
    )
    admin = ctx["admin"]
    client.post(
        f"/api/v1/verification/offers/{second['id']}/decision",
        headers=bearer(admin),
        json={"decision": "verify", "note": "confirmed"},
    )
    set_pay(second["id"])

    cand_user = user_by_email(CAND)
    created = request_access(client, ctx["hr"], str(cand_user.id), ctx["offer_id"])
    consent_id = created.get_json()["data"]["id"]
    client.post(
        f"/api/v1/consents/{consent_id}/decision",
        headers=bearer(ctx["cand"]),
        json={"decision": "grant"},
    )

    assert read_compensation(client, ctx["hr"], ctx["offer_id"]).status_code == 200
    assert read_compensation(client, ctx["hr"], second["id"]).status_code == 404


# --------------------------------------------------------------------------- #
# Unauthorised access
# --------------------------------------------------------------------------- #
def test_hr_cannot_read_compensation_without_consent(client):
    ctx = make_verified_offer(client)
    resp = read_compensation(client, ctx["hr"], ctx["offer_id"])
    assert resp.status_code == 404
    assert db.session.execute(db.select(ConsentRequest)).scalars().all() == []

    deny = db.session.execute(
        db.select(AuditLog).where(
            AuditLog.action == "compensation.access", AuditLog.outcome == "deny"
        )
    ).scalars().one()
    assert deny.metadata_json["reason"] == "no_active_consent"


def test_stranger_cannot_decide_or_revoke_a_consent(client):
    ctx = make_verified_offer(client)
    cand_user = user_by_email(CAND)
    created = request_access(client, ctx["hr"], str(cand_user.id), ctx["offer_id"])
    consent_id = created.get_json()["data"]["id"]

    intruder = register_candidate(client, OTHER)
    assert (
        client.post(
            f"/api/v1/consents/{consent_id}/decision",
            headers=bearer(intruder),
            json={"decision": "grant"},
        ).status_code
        == 404
    )
    assert (
        client.post(
            f"/api/v1/consents/{consent_id}/revoke", headers=bearer(intruder)
        ).status_code
        == 404
    )
    # The request is untouched.
    assert db.session.get(ConsentRequest, consent_id).status == "requested"


def test_hr_cannot_decide_a_consent(client):
    ctx = make_verified_offer(client)
    cand_user = user_by_email(CAND)
    created = request_access(client, ctx["hr"], str(cand_user.id), ctx["offer_id"])
    consent_id = created.get_json()["data"]["id"]

    resp = client.post(
        f"/api/v1/consents/{consent_id}/decision",
        headers=bearer(ctx["hr"]),
        json={"decision": "grant"},
    )
    assert resp.status_code == 403


def test_candidate_cannot_use_hr_endpoints(client):
    ctx = make_verified_offer(client)
    assert (
        client.get("/api/v1/consents/received", headers=bearer(ctx["cand"])).status_code
        == 403
    )
    assert (
        client.post(
            "/api/v1/consents/requests",
            headers=bearer(ctx["cand"]),
            json={
                "candidate_user_id": str(user_by_email(CAND).id),
                "purpose": BENCHMARK,
                "field_scope": ALL_FIELDS,
                "expires_at": future(),
            },
        ).status_code
        == 403
    )
    assert (
        read_compensation(client, ctx["cand"], ctx["offer_id"]).status_code == 403
    )


def test_hr_cannot_create_a_direct_grant(client):
    ctx = make_verified_offer(client)
    company_id = user_by_email(HR).hr_profile.company_id
    resp = client.post(
        "/api/v1/consents",
        headers=bearer(ctx["hr"]),
        json={
            "grantee_company_id": str(company_id),
            "purpose": BENCHMARK,
            "field_scope": ALL_FIELDS,
            "expires_at": future(),
        },
    )
    assert resp.status_code == 403


def test_request_requires_a_verified_offer(client):
    cand = register_candidate(client)
    pending = upload_ok(client, cand)
    hr = register_member(client, HR, "hr", ACME)
    activate_member(HR)

    resp = request_access(client, hr, str(user_by_email(CAND).id), pending["id"])
    assert resp.status_code == 409
    assert resp.get_json()["error"]["code"] == "offer_not_verified"


def test_request_for_an_offer_owned_by_another_candidate_fails(client):
    ctx = make_verified_offer(client)
    other = register_candidate(client, OTHER)
    resp = request_access(client, ctx["hr"], str(user_by_email(OTHER).id), ctx["offer_id"])
    assert resp.status_code == 404


def test_reading_requires_a_purpose(client):
    ctx = make_verified_offer(client)
    resp = client.get(
        f"/api/v1/consents/compensation/{ctx['offer_id']}", headers=bearer(ctx["hr"])
    )
    assert resp.status_code == 422


# --------------------------------------------------------------------------- #
# Validation
# --------------------------------------------------------------------------- #
def test_duplicate_request_conflicts(client):
    ctx = make_verified_offer(client)
    cand_user = user_by_email(CAND)
    assert request_access(client, ctx["hr"], str(cand_user.id), ctx["offer_id"]).status_code == 201
    second = request_access(client, ctx["hr"], str(cand_user.id), ctx["offer_id"])
    assert second.status_code == 409
    assert second.get_json()["error"]["code"] == "consent_request_pending"


def test_invalid_scope_and_expiry_are_rejected(client):
    ctx = make_verified_offer(client)
    cand_user = user_by_email(CAND)

    bad_field = request_access(
        client, ctx["hr"], str(cand_user.id), ctx["offer_id"], field_scope=["salary"]
    )
    assert bad_field.status_code == 422

    past = request_access(
        client,
        ctx["hr"],
        str(cand_user.id),
        ctx["offer_id"],
        expires_at=(datetime.now(timezone.utc) - timedelta(days=1)).isoformat(),
    )
    assert past.status_code == 422

    too_far = request_access(
        client, ctx["hr"], str(cand_user.id), ctx["offer_id"], expires_at=future(400)
    )
    assert too_far.status_code == 422

    unknown = request_access(
        client, ctx["hr"], str(cand_user.id), ctx["offer_id"], grantee_user_id=None
    )
    assert unknown.status_code == 422
