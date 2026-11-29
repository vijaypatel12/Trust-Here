"""Tests for Candidate Privacy Control: field-level grants, expiry, revocation & logs."""

from __future__ import annotations

import io
from datetime import datetime, timedelta, timezone

from app.extensions import db
from app.models.identity import User
from app.models.privacy import PrivacyGrant

CAND = "cand_priv@example.com"
HR = "hr_priv@acme.com"
PW = "StrongPassw0rd!"
PDF_BYTES = b"%PDF-1.7\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n"


def bearer(tok: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {tok}"}


def register_candidate(client, email: str = CAND) -> tuple[str, str]:
    resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": PW,
            "role": "candidate",
            "display_name": "Privacy Candidate",
        },
    )
    assert resp.status_code == 201
    data = resp.get_json()["data"]
    return data["access_token"], data["user"]["id"]


def register_hr(client, email: str = HR) -> str:
    resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": PW,
            "role": "hr",
            "display_name": "HR Rep",
            "company_legal_name": "Acme Corp",
            "company_domain": "acme.com",
        },
    )
    assert resp.status_code == 201
    user = db.session.execute(db.select(User).where(User.email == email)).scalar_one()
    user.status = "active"
    user.hr_profile.status = "active"
    user.hr_profile.company.status = "approved"
    db.session.commit()
    return resp.get_json()["data"]["access_token"]


def upload_offer(client, token: str) -> str:
    resp = client.post(
        "/api/v1/offers",
        data={
            "file": (io.BytesIO(PDF_BYTES), "offer.pdf", "application/pdf"),
            "role_title": "Backend Engineer",
            "issued_on": "2026-12-01",
            "declared_company_name": "Acme Corp",
            "declared_candidate_name": "Privacy Candidate",
        },
        headers=bearer(token),
        content_type="multipart/form-data",
    )
    assert resp.status_code == 202
    return resp.get_json()["data"]["id"]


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
    offer_id = upload_offer(client, cand_tok)

    # Default: HR sees all protected fields masked as "restricted", and denied attempts are logged
    denied_read = client.get(f"/api/privacy/offers/{offer_id}", headers=bearer(hr_tok))
    assert denied_read.status_code == 200
    body = denied_read.get_json()["data"]
    assert body["ctc"] == "restricted"
    assert body["job_role"] == "restricted"
    assert body["joining_date"] == "restricted"
    assert body["document"] == "restricted"

    # HR requests permission for ONLY job_role and joining_date
    req = client.post(
        "/api/privacy/grants/request",
        headers=bearer(hr_tok),
        json={
            "candidate_user_id": cand_id,
            "offer_id": offer_id,
            "allowed_fields": ["job_role", "joining_date"],
            "expires_at": (datetime.now(timezone.utc) + timedelta(days=7)).isoformat(),
        },
    )
    assert req.status_code == 201
    grant_id = req.get_json()["data"]["id"]

    # Candidate approves
    app_resp = client.post(f"/api/privacy/grants/{grant_id}/approve", headers=bearer(cand_tok))
    assert app_resp.status_code == 200
    assert app_resp.get_json()["data"]["status"] == "granted"

    # HR now sees ONLY job_role and joining_date; ctc and document remain restricted
    partial = client.get(f"/api/privacy/offers/{offer_id}", headers=bearer(hr_tok)).get_json()["data"]
    assert partial["job_role"] == "Backend Engineer"
    assert partial["joining_date"] == "2026-12-01"
    assert partial["ctc"] == "restricted"
    assert partial["document"] == "restricted"

    # Candidate checks access history: both allowed and denied attempts are logged
    hist = client.get("/api/privacy/access-history", headers=bearer(cand_tok)).get_json()["data"]["history"]
    assert len(hist) == 8
    assert any(item["field"] == "job_role" and item["result"] == "allowed" for item in hist)
    assert any(item["field"] == "ctc" and item["result"] == "denied" for item in hist)


def test_expiry_revoke_and_revoke_all_block_access_immediately(client):
    cand_tok, cand_id = register_candidate(client)
    hr_tok = register_hr(client)
    offer_id = upload_offer(client, cand_tok)

    req = client.post(
        "/api/privacy/grants/request",
        headers=bearer(hr_tok),
        json={
            "candidate_user_id": cand_id,
            "offer_id": offer_id,
            "allowed_fields": ["job_role"],
            "expires_at": (datetime.now(timezone.utc) + timedelta(days=7)).isoformat(),
        },
    )
    grant_id = req.get_json()["data"]["id"]
    client.post(f"/api/privacy/grants/{grant_id}/approve", headers=bearer(cand_tok))

    # Revoke single grant -> blocks immediately
    rev = client.post(f"/api/privacy/grants/{grant_id}/revoke", headers=bearer(cand_tok))
    assert rev.status_code == 200
    assert rev.get_json()["data"]["status"] == "revoked"
    after_rev = client.get(f"/api/privacy/offers/{offer_id}", headers=bearer(hr_tok)).get_json()["data"]
    assert after_rev["job_role"] == "restricted"

    # Expired grant -> blocks immediately
    req2 = client.post(
        "/api/privacy/grants/request",
        headers=bearer(hr_tok),
        json={
            "candidate_user_id": cand_id,
            "offer_id": offer_id,
            "allowed_fields": ["job_role"],
            "expires_at": (datetime.now(timezone.utc) + timedelta(days=7)).isoformat(),
        },
    )
    g2_id = req2.get_json()["data"]["id"]
    client.post(f"/api/privacy/grants/{g2_id}/approve", headers=bearer(cand_tok))
    g2 = db.session.get(PrivacyGrant, g2_id)
    g2.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
    db.session.commit()

    after_exp = client.get(f"/api/privacy/offers/{offer_id}", headers=bearer(hr_tok)).get_json()["data"]
    assert after_exp["job_role"] == "restricted"

    # Revoke-all revokes remaining active/requested grants
    req3 = client.post(
        "/api/privacy/grants/request",
        headers=bearer(hr_tok),
        json={
            "candidate_user_id": cand_id,
            "offer_id": offer_id,
            "allowed_fields": ["document"],
            "expires_at": (datetime.now(timezone.utc) + timedelta(days=7)).isoformat(),
        },
    )
    g3_id = req3.get_json()["data"]["id"]
    client.post(f"/api/privacy/grants/{g3_id}/approve", headers=bearer(cand_tok))

    rev_all = client.post("/api/privacy/revoke-all", headers=bearer(cand_tok))
    assert rev_all.status_code == 200
    assert rev_all.get_json()["data"]["revoked_count"] >= 1
    after_all = client.get(f"/api/privacy/offers/{offer_id}", headers=bearer(hr_tok)).get_json()["data"]
    assert after_all["document"] == "restricted"
