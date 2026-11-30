"""Tests for consent-based compensation sharing.

Covers the lifecycle (HR request -> candidate approve/reject -> revoke -> expire),
the field-scoped read, and the hard rules: consent is specific to one company and
one purpose, expired or revoked consent blocks access, only the subject decides,
and every compensation read is audited. Unauthorised access is tested directly.
"""

from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest

from app.extensions import db
from app.models.audit import AuditLog, Notification
from app.models.consent import ConsentRequest
from app.models.offers import Offer
from app.modules.consent import service
from tests.helpers import (
    activate_member,
    bearer,
    confirm_issuance,
    decide_verification,
    register_admin,
    register_candidate,
    register_member,
    upload_offer_ok,
    user_by_email,
)

CAND = "candidate@example.com"
OTHER = "other@example.com"
HR = "hr@acme.com"
HR_EVIL = "hr@evil.test"
ACME = ("Acme Corporation", "acme.com")
EVIL = ("Evil Corp", "evil.test")

ALL_FIELDS = ["currency", "base_amount", "bonus_amount", "equity_note", "pay_period"]
BENCHMARK = "compensation_benchmark"
CONFIRM = "offer_confirmation"


# --------------------------------------------------------------------------- #
# Helpers
# --------------------------------------------------------------------------- #
def future(days: int = 30) -> str:
    return (datetime.now(UTC) + timedelta(days=days)).isoformat()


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


def upload_ok(client, token, *, company=ACME[0]):
    """Upload a complete offer declared against ``company`` and return its data."""
    return upload_offer_ok(client, token, company=company)


def make_verified_offer(client, *, cand_email=CAND, company=ACME, hr_email=HR):
    """Upload, confirm as issuer, verify as admin, then attach pay data."""
    cand = register_candidate(client, cand_email)
    offer = upload_ok(client, cand, company=company[0])
    hr = register_member(client, hr_email, "hr", company)
    activate_member(hr_email)

    confirm_issuance(client, hr, offer["id"], result="confirmed", note="we sent this")

    admin = register_admin(client)
    decided = decide_verification(
        client, admin, offer["id"], decision="verify", note="issuer confirmed"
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
    return client.post("/api/v1/consents/requests", headers=bearer(hr), json=body)


def open_request(client, ctx, **overrides):
    """Have HR request access to the candidate's verified offer; return the consent id."""
    created = request_access(
        client, ctx["hr"], str(user_by_email(CAND).id), ctx["offer_id"], **overrides
    )
    return created.get_json()["data"]["id"]


def decide_consent(client, token, consent_id, **body):
    """Post a grant/deny decision on a consent request; ``body`` is the JSON payload."""
    return client.post(
        f"/api/v1/consents/{consent_id}/decision", headers=bearer(token), json=body
    )


def open_granted_request(client, ctx, **overrides):
    """Request access as HR and grant it as the candidate; return the consent id."""
    consent_id = open_request(client, ctx, **overrides)
    decide_consent(client, ctx["cand"], consent_id, decision="grant")
    return consent_id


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
    consent_id = open_request(client, ctx)

    granted = decide_consent(
        client, ctx["cand"], consent_id, decision="grant", note="benchmarking is fine"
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
    consent_id = open_request(client, ctx)

    denied = decide_consent(client, ctx["cand"], consent_id, decision="deny", note="no")
    assert denied.status_code == 200
    assert denied.get_json()["data"]["status"] == "denied"

    assert read_compensation(client, ctx["hr"], ctx["offer_id"]).status_code == 404
    received = client.get("/api/v1/consents/received", headers=bearer(ctx["hr"]))
    assert received.get_json()["data"] == []


def test_hr_reads_only_the_scoped_fields(client):
    ctx = make_verified_offer(client)
    open_granted_request(client, ctx, field_scope=["currency", "base_amount"])

    fields = read_compensation(client, ctx["hr"], ctx["offer_id"]).get_json()["data"]["fields"]
    assert set(fields) == {"currency", "base_amount"}
    assert "bonus_amount" not in fields
    assert "equity_note" not in fields


def test_candidate_can_revoke_and_access_is_blocked(client):
    ctx = make_verified_offer(client)
    consent_id = open_granted_request(client, ctx)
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
    consent_id = open_granted_request(client, ctx)

    consent = db.session.get(ConsentRequest, consent_id)
    consent.expires_at = datetime.now(UTC) - timedelta(seconds=1)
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
    open_granted_request(client, ctx)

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
    open_granted_request(client, ctx)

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
    open_granted_request(client, ctx)

    other_purpose = read_compensation(client, ctx["hr"], ctx["offer_id"], purpose=CONFIRM)
    assert other_purpose.status_code == 404
    granted_purpose = read_compensation(client, ctx["hr"], ctx["offer_id"], purpose=BENCHMARK)
    assert granted_purpose.status_code == 200


def test_offer_specific_consent_does_not_leak_another_offer(client):
    ctx = make_verified_offer(client)
    second = upload_ok(client, ctx["cand"])
    # Second offer is verified too, so only the offer-scoped consent matters.
    confirm_issuance(client, ctx["hr"], second["id"], result="confirmed", note="ours")
    decide_verification(client, ctx["admin"], second["id"], decision="verify", note="confirmed")
    set_pay(second["id"])

    open_granted_request(client, ctx)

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
    consent_id = open_request(client, ctx)

    intruder = register_candidate(client, OTHER)
    assert decide_consent(client, intruder, consent_id, decision="grant").status_code == 404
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
    consent_id = open_request(client, ctx)

    resp = decide_consent(client, ctx["hr"], consent_id, decision="grant")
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
    cand = register_candidate(client, CAND)
    pending = upload_ok(client, cand)
    hr = register_member(client, HR, "hr", ACME)
    activate_member(HR)

    resp = request_access(client, hr, str(user_by_email(CAND).id), pending["id"])
    assert resp.status_code == 409
    assert resp.get_json()["error"]["code"] == "offer_not_verified"


def test_request_for_an_offer_owned_by_another_candidate_fails(client):
    ctx = make_verified_offer(client)
    register_candidate(client, OTHER)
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


@pytest.mark.parametrize(
    "overrides",
    [
        pytest.param(lambda: {"field_scope": ["salary"]}, id="unknown_field"),
        pytest.param(
            lambda: {"expires_at": (datetime.now(UTC) - timedelta(days=1)).isoformat()},
            id="expiry_in_the_past",
        ),
        pytest.param(lambda: {"expires_at": future(400)}, id="expiry_too_far_ahead"),
        pytest.param(lambda: {"grantee_user_id": None}, id="unexpected_grantee_field"),
    ],
)
def test_invalid_request_is_rejected(client, overrides):
    """``overrides`` is a factory so time-based values are computed inside the test."""
    ctx = make_verified_offer(client)

    resp = request_access(
        client, ctx["hr"], str(user_by_email(CAND).id), ctx["offer_id"], **overrides()
    )
    assert resp.status_code == 422
