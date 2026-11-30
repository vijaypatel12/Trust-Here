"""End-to-end tests for the OfferTrust offer management module.

Covers the ten required features: PDF-only upload, extension / MIME / size
validation, generated id, SHA-256 hash, private storage outside the web root,
PostgreSQL metadata, initial "Pending Verification" status, owners-only reads,
status tracking and audit logging. Also proves the security rules: malicious
files are rejected, no public document URL is exposed, ownership is checked
before access, and client-supplied company / salary fields are refused.
"""

import hashlib
import io
from pathlib import Path

from app.extensions import db
from app.models.audit import AuditLog
from app.models.offers import Offer, OfferVerification
from tests.helpers import PDF_BYTES, bearer, register_candidate, set_role

CAND = "candidate@example.com"
OTHER = "other@example.com"


# --------------------------------------------------------------------------- #
# Helpers
# --------------------------------------------------------------------------- #
def upload(
    client,
    token,
    *,
    content=PDF_BYTES,
    filename="offer.pdf",
    content_type="application/pdf",
    fields=None,
):
    """Post an upload and return the raw response.

    ``fields`` replaces the default form fields, so validation tests can send
    anything (including nothing) alongside the file.
    """
    data = {"file": (io.BytesIO(content), filename, content_type)}
    data.update({"role_title": "Analyst"} if fields is None else fields)
    return client.post(
        "/api/v1/offers",
        data=data,
        headers=bearer(token),
        content_type="multipart/form-data",
    )


def upload_ok(client, token, **kwargs):
    resp = upload(client, token, **kwargs)
    assert resp.status_code == 202, resp.get_json()
    return resp.get_json()["data"]


# --------------------------------------------------------------------------- #
# Upload: success path
# --------------------------------------------------------------------------- #
def test_upload_creates_offer_with_pending_verification(client):
    token = register_candidate(client, CAND)
    resp = upload(client, token)
    assert resp.status_code == 202, resp.get_json()

    data = resp.get_json()["data"]
    assert data["status"] == "Offered"
    assert data["verification_status"] == "Pending Verification"
    assert data["role_title"] == "Analyst"
    assert data["original_filename"] == "offer.pdf"
    assert data["content_type"] == "application/pdf"
    assert data["byte_size"] == len(PDF_BYTES)
    assert data["sha256"] == hashlib.sha256(PDF_BYTES).hexdigest()
    assert data["id"]  # a unique internal offer id was generated


def test_upload_persists_metadata_and_initial_verification(client):
    token = register_candidate(client, CAND)
    offer_id = upload_ok(client, token)["id"]

    offer = db.session.get(Offer, offer_id)
    assert offer is not None
    assert offer.candidate_user_id is not None
    assert offer.role_title == "Analyst"
    assert offer.byte_size == len(PDF_BYTES)
    assert offer.sha256 == hashlib.sha256(PDF_BYTES).hexdigest()

    rows = (
        db.session.execute(
            db.select(OfferVerification).where(OfferVerification.offer_id == offer.id)
        )
        .scalars()
        .all()
    )
    assert len(rows) == 1
    assert rows[0].status == "Pending Verification"


def test_upload_response_exposes_no_document_url_or_storage_key(client):
    token = register_candidate(client, CAND)
    data = upload_ok(client, token)
    assert "storage_key" not in data
    assert not any("url" in key.lower() for key in data)


def test_upload_stores_document_outside_web_root(client, app):
    token = register_candidate(client, CAND)
    offer_id = upload_ok(client, token)["id"]

    offer = db.session.get(Offer, offer_id)
    root = Path(app.config["DOCUMENT_STORAGE_ROOT"]).resolve()
    stored = (root / offer.storage_key).resolve()

    assert stored.is_file()
    assert stored.read_bytes() == PDF_BYTES
    assert stored.parent != root  # keyed under offers/, never the raw filename
    assert root not in Path(app.static_folder or "").parents


def test_upload_records_fields_the_client_is_not_allowed_to_trust(client):
    """Server derives everything; a client cannot set company or salary."""
    token = register_candidate(client, CAND)
    data = upload_ok(client, token)
    offer = db.session.get(Offer, data["id"])
    # Salary columns stay untouched on upload and company is never client-set.
    assert offer.company_id is None
    assert offer.base_amount is None
    assert offer.bonus_amount is None


def test_upload_accepts_optional_issued_on(client):
    token = register_candidate(client, CAND)
    data = upload_ok(client, token, fields={"role_title": "SDE", "issued_on": "2026-11-01"})
    assert data["role_title"] == "SDE"
    assert data["issued_on"] == "2026-11-01"


# --------------------------------------------------------------------------- #
# Upload: file validation
# --------------------------------------------------------------------------- #
def test_upload_rejects_missing_file(client):
    token = register_candidate(client, CAND)
    resp = client.post(
        "/api/v1/offers",
        data={"role_title": "Analyst"},
        headers=bearer(token),
        content_type="multipart/form-data",
    )
    assert resp.status_code == 422
    err = resp.get_json()["error"]
    assert err["code"] == "validation_error"
    assert "file" in err["details"]


def test_upload_rejects_non_pdf_extension(client):
    token = register_candidate(client, CAND)
    resp = upload(client, token, filename="offer.txt", content_type="text/plain")
    assert resp.status_code == 415
    assert resp.get_json()["error"]["code"] == "unsupported_file_type"


def test_upload_rejects_wrong_mime_type(client):
    token = register_candidate(client, CAND)
    resp = upload(client, token, filename="offer.pdf", content_type="text/plain")
    assert resp.status_code == 415
    assert resp.get_json()["error"]["code"] == "unsupported_media_type"


def test_upload_rejects_magic_byte_mismatch(client):
    token = register_candidate(client, CAND)
    resp = upload(client, token, content=b"this is not a pdf", filename="offer.pdf")
    assert resp.status_code == 415
    assert resp.get_json()["error"]["code"] == "unsupported_file_type"


def test_upload_rejects_empty_file(client):
    token = register_candidate(client, CAND)
    resp = upload(client, token, content=b"")
    assert resp.status_code == 422
    assert resp.get_json()["error"]["code"] == "validation_error"


def test_upload_rejects_oversize_file(client, app, monkeypatch):
    monkeypatch.setitem(app.config, "MAX_UPLOAD_BYTES", 64)
    token = register_candidate(client, CAND)
    resp = upload(client, token, content=b"%PDF-" + b"A" * 500)
    assert resp.status_code == 413
    assert resp.get_json()["error"]["code"] == "payload_too_large"


def test_upload_rejects_client_supplied_company_and_salary(client):
    token = register_candidate(client, CAND)
    resp = upload(
        client,
        token,
        fields={
            "role_title": "Analyst",
            "company_id": "00000000-0000-0000-0000-000000000000",
            "base_amount": "999999",
            "status": "Accepted",
        },
    )
    assert resp.status_code == 422
    err = resp.get_json()["error"]
    assert err["code"] == "validation_error"
    assert "company_id" in err["details"]
    assert "base_amount" in err["details"]


def test_upload_rejects_missing_role_title(client):
    token = register_candidate(client, CAND)
    resp = upload(client, token, fields={})
    assert resp.status_code == 422
    assert "role_title" in resp.get_json()["error"]["details"]


# --------------------------------------------------------------------------- #
# Upload: authorization
# --------------------------------------------------------------------------- #
def test_upload_requires_authentication(client):
    resp = upload(client, "not-a-token")
    assert resp.status_code == 401
    assert resp.get_json()["error"]["code"] == "unauthorized"


def test_upload_forbidden_for_non_candidate(client):
    token = register_candidate(client, CAND)
    set_role(CAND, "administrator")
    resp = upload(client, token)
    assert resp.status_code == 403
    assert resp.get_json()["error"]["code"] == "forbidden"


# --------------------------------------------------------------------------- #
# Upload: audit
# --------------------------------------------------------------------------- #
def test_upload_writes_allow_audit(client):
    token = register_candidate(client, CAND)
    offer_id = upload_ok(client, token)["id"]
    row = db.session.execute(
        db.select(AuditLog).where(AuditLog.action == "offer.upload")
    ).scalars().one()
    assert row.outcome == "allow"
    assert row.resource_id == offer_id


def test_rejected_upload_writes_deny_audit(client):
    token = register_candidate(client, CAND)
    upload(client, token, filename="offer.txt", content_type="text/plain")
    row = db.session.execute(
        db.select(AuditLog).where(AuditLog.action == "offer.upload")
    ).scalars().one()
    assert row.outcome == "deny"


# --------------------------------------------------------------------------- #
# List (owner scoped)
# --------------------------------------------------------------------------- #
def test_list_returns_only_own_offers(client):
    owner = register_candidate(client, CAND)
    upload_ok(client, owner)
    other = register_candidate(client, OTHER)
    upload_ok(client, other, fields={"role_title": "Designer"})

    resp = client.get("/api/v1/offers", headers=bearer(owner))
    assert resp.status_code == 200
    data = resp.get_json()["data"]
    assert data["total"] == 1
    assert len(data["offers"]) == 1
    assert data["offers"][0]["role_title"] == "Analyst"


def test_list_filters_by_status(client):
    token = register_candidate(client, CAND)
    offer_id = upload_ok(client, token)["id"]
    client.patch(
        f"/api/v1/offers/{offer_id}",
        headers=bearer(token),
        json={"status": "Accepted"},
    )

    accepted = client.get("/api/v1/offers?status=Accepted", headers=bearer(token))
    assert accepted.get_json()["data"]["total"] == 1
    declined = client.get("/api/v1/offers?status=Declined", headers=bearer(token))
    assert declined.get_json()["data"]["total"] == 0


def test_list_rejects_unknown_status_filter(client):
    token = register_candidate(client, CAND)
    resp = client.get("/api/v1/offers?status=Bogus", headers=bearer(token))
    assert resp.status_code == 422
    assert resp.get_json()["error"]["code"] == "validation_error"


def test_list_requires_authentication(client):
    assert client.get("/api/v1/offers").status_code == 401


# --------------------------------------------------------------------------- #
# Detail + status tracking
# --------------------------------------------------------------------------- #
def test_detail_returns_own_offer_with_status_history(client):
    token = register_candidate(client, CAND)
    offer_id = upload_ok(client, token)["id"]
    resp = client.get(f"/api/v1/offers/{offer_id}", headers=bearer(token))
    assert resp.status_code == 200
    data = resp.get_json()["data"]
    assert data["id"] == offer_id
    assert data["verification_status"] == "Pending Verification"
    assert len(data["verification_history"]) == 1


def test_detail_hides_other_candidates_offer(client):
    owner = register_candidate(client, CAND)
    offer_id = upload_ok(client, owner)["id"]
    intruder = register_candidate(client, OTHER)
    resp = client.get(f"/api/v1/offers/{offer_id}", headers=bearer(intruder))
    assert resp.status_code == 404
    assert resp.get_json()["error"]["code"] == "not_found"


def test_owner_can_update_status_and_it_is_audited(client):
    token = register_candidate(client, CAND)
    offer_id = upload_ok(client, token)["id"]
    resp = client.patch(
        f"/api/v1/offers/{offer_id}",
        headers=bearer(token),
        json={"status": "Accepted"},
    )
    assert resp.status_code == 200
    assert resp.get_json()["data"]["status"] == "Accepted"

    row = db.session.execute(
        db.select(AuditLog).where(AuditLog.action == "offer.update")
    ).scalars().one()
    assert row.outcome == "allow"
    assert row.metadata_json["to"] == "Accepted"


def test_status_update_rejects_system_status(client):
    token = register_candidate(client, CAND)
    offer_id = upload_ok(client, token)["id"]
    resp = client.patch(
        f"/api/v1/offers/{offer_id}", headers=bearer(token), json={"status": "Joined"}
    )
    assert resp.status_code == 422
    assert resp.get_json()["error"]["code"] == "validation_error"


def test_status_update_rejects_client_supplied_company_or_salary(client):
    token = register_candidate(client, CAND)
    offer_id = upload_ok(client, token)["id"]
    resp = client.patch(
        f"/api/v1/offers/{offer_id}",
        headers=bearer(token),
        json={"status": "Accepted", "base_amount": "1"},
    )
    assert resp.status_code == 422
    assert "base_amount" in resp.get_json()["error"]["details"]


def test_non_owner_cannot_update_status(client):
    owner = register_candidate(client, CAND)
    offer_id = upload_ok(client, owner)["id"]
    intruder = register_candidate(client, OTHER)
    resp = client.patch(
        f"/api/v1/offers/{offer_id}",
        headers=bearer(intruder),
        json={"status": "Declined"},
    )
    assert resp.status_code == 404


# --------------------------------------------------------------------------- #
# Document download
# --------------------------------------------------------------------------- #
def test_owner_can_download_document_and_it_is_audited(client):
    token = register_candidate(client, CAND)
    offer_id = upload_ok(client, token)["id"]
    resp = client.get(f"/api/v1/offers/{offer_id}/document", headers=bearer(token))
    assert resp.status_code == 200
    assert resp.data == PDF_BYTES
    assert resp.headers["Content-Type"].startswith("application/pdf")
    assert "attachment" in resp.headers["Content-Disposition"]
    assert "offer.pdf" in resp.headers["Content-Disposition"]

    row = db.session.execute(
        db.select(AuditLog).where(AuditLog.action == "offer.download")
    ).scalars().one()
    assert row.outcome == "allow"


def test_non_owner_download_is_denied_and_audited(client):
    owner = register_candidate(client, CAND)
    offer_id = upload_ok(client, owner)["id"]
    intruder = register_candidate(client, OTHER)
    resp = client.get(f"/api/v1/offers/{offer_id}/document", headers=bearer(intruder))
    assert resp.status_code == 404
    row = db.session.execute(
        db.select(AuditLog).where(AuditLog.action == "offer.download")
    ).scalars().one()
    assert row.outcome == "deny"


def test_download_requires_authentication(client):
    owner = register_candidate(client, CAND)
    offer_id = upload_ok(client, owner)["id"]
    assert client.get(f"/api/v1/offers/{offer_id}/document").status_code == 401
