"""Tests for Candidate Privacy Control: field-level grants, expiry, revocation & logs.

Offer fields are denied to HR by default and shown as ``"restricted"``. HR can
request a grant for specific fields, the candidate approves it, and only those
fields are unmasked. Revoking, expiring or revoke-all blocks access immediately,
and every allowed or denied read lands in the candidate's access history.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from app.extensions import db
from app.models.privacy import PrivacyGrant
from tests.helpers import (
    activate_member,
    bearer,
    register_member,
    register_user,
    upload_offer_ok,
)

CAND = "cand_priv@example.com"
HR = "hr_priv@acme.com"


def register_candidate(client, email: str = CAND) -> tuple[str, str]:
    """Register a candidate; return ``(access_token, user_id)``."""
    data = register_user(
        client, email=email, role="candidate", display_name="Privacy Candidate"
    )
    return data["access_token"], data["user"]["id"]


def register_hr(client, email: str = HR) -> str:
    """Register an HR member of an approved company; return their access token."""
    token = register_member(client, email, "hr", ("Acme Corp", "acme.com"), display_name="HR Rep")
    activate_member(email)
    return token


def upload_offer_id(client, token: str) -> str:
    """Upload the candidate's offer and return its id."""
    offer = upload_offer_ok(
        client,
        token,
        role_title="Backend Engineer",
        issued_on="2026-12-01",
        company="Acme Corp",
        candidate="Privacy Candidate",
    )
    return offer["id"]


def request_grant(client, hr_tok: str, cand_id: str, offer_id: str, fields: list[str]):
    """Have HR request a seven-day grant for ``fields``; return the raw response."""
    return client.post(
        "/api/privacy/grants/request",
        headers=bearer(hr_tok),
        json={
            "candidate_user_id": cand_id,
            "offer_id": offer_id,
            "allowed_fields": fields,
            "expires_at": (datetime.now(UTC) + timedelta(days=7)).isoformat(),
        },
    )


def view_offer(client, token: str, offer_id: str):
    """Read the privacy-filtered view of an offer; return the raw response."""
    return client.get(f"/api/privacy/offers/{offer_id}", headers=bearer(token))


def test_default_privacy_settings_are_denied_and_hr_cannot_modify(client):
    cand_tok, _ = register_candidate(client)
    hr_tok = register_hr(client)

    res = client.get("/api/privacy/settings", headers=bearer(cand_tok))
    assert res.status_code == 200
    defaults = res.get_json()["data"]["field_defaults"]
    assert defaults == {
        "ctc": "denied",
        "joining_date": "denied",
        "job_role": "denied",
        "document": "denied",
    }

    # HR cannot read or update candidate privacy settings
    assert client.get("/api/privacy/settings", headers=bearer(hr_tok)).status_code == 403
    assert (
        client.put(
            "/api/privacy/settings",
            headers=bearer(hr_tok),
            json={"ctc": "consent_required"},
        ).status_code
        == 403
    )

    upd = client.put(
        "/api/privacy/settings",
        headers=bearer(cand_tok),
        json={"ctc": "consent_required"},
    )
    assert upd.status_code == 200
    assert upd.get_json()["data"]["field_defaults"]["ctc"] == "consent_required"


def test_field_specific_grant_masking_and_access_history(client):
    cand_tok, cand_id = register_candidate(client)
    hr_tok = register_hr(client)
    offer_id = upload_offer_id(client, cand_tok)

    # Default: HR sees all protected fields masked as "restricted", and denied attempts are logged
    denied_read = view_offer(client, hr_tok, offer_id)
    assert denied_read.status_code == 200
    body = denied_read.get_json()["data"]
    assert body["ctc"] == "restricted"
    assert body["job_role"] == "restricted"
    assert body["joining_date"] == "restricted"
    assert body["document"] == "restricted"

    # HR requests permission for ONLY job_role and joining_date
    req = request_grant(client, hr_tok, cand_id, offer_id, ["job_role", "joining_date"])
    assert req.status_code == 201
    grant_id = req.get_json()["data"]["id"]

    # Candidate approves
    app_resp = client.post(f"/api/privacy/grants/{grant_id}/approve", headers=bearer(cand_tok))
    assert app_resp.status_code == 200
    assert app_resp.get_json()["data"]["status"] == "granted"

    # HR now sees ONLY job_role and joining_date; ctc and document remain restricted
    partial = view_offer(client, hr_tok, offer_id).get_json()["data"]
    assert partial["job_role"] == "Backend Engineer"
    assert partial["joining_date"] == "2026-12-01"
    assert partial["ctc"] == "restricted"
    assert partial["document"] == "restricted"

    # Candidate checks access history: both allowed and denied attempts are logged
    hist_resp = client.get("/api/privacy/access-history", headers=bearer(cand_tok))
    hist = hist_resp.get_json()["data"]["history"]
    assert len(hist) == 8
    assert any(item["field"] == "job_role" and item["result"] == "allowed" for item in hist)
    assert any(item["field"] == "ctc" and item["result"] == "denied" for item in hist)


def test_expiry_revoke_and_revoke_all_block_access_immediately(client):
    cand_tok, cand_id = register_candidate(client)
    hr_tok = register_hr(client)
    offer_id = upload_offer_id(client, cand_tok)

    req = request_grant(client, hr_tok, cand_id, offer_id, ["job_role"])
    grant_id = req.get_json()["data"]["id"]
    client.post(f"/api/privacy/grants/{grant_id}/approve", headers=bearer(cand_tok))

    # Revoke single grant -> blocks immediately
    rev = client.post(f"/api/privacy/grants/{grant_id}/revoke", headers=bearer(cand_tok))
    assert rev.status_code == 200
    assert rev.get_json()["data"]["status"] == "revoked"
    after_rev = view_offer(client, hr_tok, offer_id).get_json()["data"]
    assert after_rev["job_role"] == "restricted"

    # Expired grant -> blocks immediately
    req2 = request_grant(client, hr_tok, cand_id, offer_id, ["job_role"])
    g2_id = req2.get_json()["data"]["id"]
    client.post(f"/api/privacy/grants/{g2_id}/approve", headers=bearer(cand_tok))
    g2 = db.session.get(PrivacyGrant, g2_id)
    g2.expires_at = datetime.now(UTC) - timedelta(minutes=1)
    db.session.commit()

    after_exp = view_offer(client, hr_tok, offer_id).get_json()["data"]
    assert after_exp["job_role"] == "restricted"

    # Revoke-all revokes remaining active/requested grants
    req3 = request_grant(client, hr_tok, cand_id, offer_id, ["document"])
    g3_id = req3.get_json()["data"]["id"]
    client.post(f"/api/privacy/grants/{g3_id}/approve", headers=bearer(cand_tok))

    rev_all = client.post("/api/privacy/revoke-all", headers=bearer(cand_tok))
    assert rev_all.status_code == 200
    assert rev_all.get_json()["data"]["revoked_count"] >= 1
    after_all = view_offer(client, hr_tok, offer_id).get_json()["data"]
    assert after_all["document"] == "restricted"
