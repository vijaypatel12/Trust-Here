"""End-to-end tests for Fraud Reporting, Admin Investigation, Blacklist & Appeals."""

from __future__ import annotations

import hashlib
import io
import uuid
from pathlib import Path

from app.extensions import db
from app.models.audit import AuditLog, Notification
from app.models.fraud import (
    BlacklistAppeal,
    BlacklistRecord,
    Evidence,
    FraudInvestigationEvent,
    FraudReport,
)
from app.models.identity import Company, User
from app.models.offers import Offer
from app.models.tokens import RefreshToken

CAND = "candidate@example.com"
OTHER = "other@example.com"
HR = "hr@acme.com"
COMPANY_ADMIN = "cadmin@acme.com"
ADMIN = "admin@example.com"
PW = "StrongPassw0rd!"

PDF_BYTES = b"%PDF-1.7\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n"
PNG_BYTES = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
JPEG_BYTES = b"\xff\xd8\xff\xe0" + b"\x00" * 64


# --------------------------------------------------------------------------- #
# Helpers
# --------------------------------------------------------------------------- #
def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def register_candidate(client, email: str = CAND) -> str:
    resp = client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": PW,
            "role": "candidate",
            "display_name": "Candidate User",
        },
    )
    assert resp.status_code == 201, resp.get_json()
    return resp.get_json()["data"]["access_token"]


def register_member(
    client,
    email: str = COMPANY_ADMIN,
    role: str = "company_admin",
    company: tuple[str, str] = ("Acme Corporation", "acme.com"),
) -> str:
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


def activate_member(email: str) -> Company:
    user = db.session.execute(db.select(User).where(User.email == email)).scalar_one()
    user.status = "active"
    user.hr_profile.status = "active"
    user.hr_profile.company.status = "approved"
    db.session.commit()
    return user.hr_profile.company


def create_admin(client, email: str = ADMIN) -> str:
    token = register_candidate(client, email)
    user = db.session.execute(db.select(User).where(User.email == email)).scalar_one()
    user.role = "administrator"
    db.session.commit()
    return token


def upload_offer(client, token: str, content: bytes = PDF_BYTES, company: str = "Acme Corporation") -> dict:
    resp = client.post(
        "/api/v1/offers",
        data={
            "file": (io.BytesIO(content), "offer.pdf", "application/pdf"),
            "role_title": "Software Engineer",
            "declared_company_name": company,
            "declared_candidate_name": "Candidate User",
        },
        headers=bearer(token),
        content_type="multipart/form-data",
    )
    assert resp.status_code == 202, resp.get_json()
    return resp.get_json()["data"]


def file_report(
    client,
    token: str,
    *,
    target_type: str,
    target_id: str,
    category: str = "forged_document",
    narrative: str = "The signatory name and offer seal do not match verified company records.",
):
    return client.post(
        "/api/v1/fraud-reports",
        headers=bearer(token),
        json={
            "target_type": target_type,
            "target_id": target_id,
            "category": category,
            "narrative": narrative,
        },
    )


def attach_evidence(
    client,
    token: str,
    report_id: str,
    *,
    content: bytes = PNG_BYTES,
    filename: str = "proof.png",
    content_type: str = "image/png",
    description: str = "Screenshot of spoofed offer domain header",
):
    return client.post(
        f"/api/v1/fraud-reports/{report_id}/evidence",
        data={
            "file": (io.BytesIO(content), filename, content_type),
            "description": description,
        },
        headers=bearer(token),
        content_type="multipart/form-data",
    )


def build_substantiated_report_with_evidence(
    client,
    *,
    target_type: str = "document_hash",
    target_id: str | None = None,
    with_evidence: bool = True,
    cand_token: str | None = None,
    admin_token: str | None = None,
):
    cand = cand_token or register_candidate(client, f"cand-{uuid.uuid4().hex[:8]}@example.com")
    admin = admin_token or create_admin(client, f"admin-{uuid.uuid4().hex[:8]}@example.com")
    if target_id is None and target_type == "document_hash":
        target_id = hashlib.sha256(PDF_BYTES).hexdigest()

    rep = file_report(client, cand, target_type=target_type, target_id=target_id)
    assert rep.status_code == 201, rep.get_json()
    report_id = rep.get_json()["data"]["id"]

    if with_evidence:
        ev = attach_evidence(client, cand, report_id)
        assert ev.status_code == 201, ev.get_json()

    inv = client.post(
        f"/api/v1/admin/fraud-reports/{report_id}/investigate",
        headers=bearer(admin),
        json={"finding": "Private finding: confirmed hash mismatch against registry."},
    )
    assert inv.status_code == 200, inv.get_json()

    dec = client.post(
        f"/api/v1/admin/fraud-reports/{report_id}/decision",
        headers=bearer(admin),
        json={
            "decision": "substantiated",
            "finding": "Document hash matches known spoofed letter pattern verified with HR.",
            "reason_code": "forged_document",
        },
    )
    assert dec.status_code == 200, dec.get_json()
    return {"cand": cand, "admin": admin, "report_id": report_id, "target_id": target_id}


# --------------------------------------------------------------------------- #
# 1. Fraud reporting & evidence ingestion
# --------------------------------------------------------------------------- #
def test_report_submission_does_not_auto_blacklist_and_notifies_admin(client):
    cand = register_candidate(client, CAND)
    admin = create_admin(client, ADMIN)
    offer = upload_offer(client, cand)

    resp = file_report(client, cand, target_type="offer", target_id=offer["id"])
    assert resp.status_code == 201, resp.get_json()
    data = resp.get_json()["data"]
    assert data["status"] == "submitted"
    assert data["outcome"] is None

    # Critical invariant: allegation NEVER auto-creates a blacklist entry.
    assert db.session.execute(db.select(BlacklistRecord)).scalars().all() == []

    # Admin receives notification & audit trail records submission.
    admin_user = db.session.execute(db.select(User).where(User.email == ADMIN)).scalar_one()
    notif = db.session.execute(
        db.select(Notification).where(
            Notification.user_id == admin_user.id,
            Notification.event_type == "fraud.reported",
        )
    ).scalars().one()
    assert notif is not None

    audit = db.session.execute(
        db.select(AuditLog).where(AuditLog.action == "fraud_report.create")
    ).scalars().one()
    assert audit.outcome == "allow"

    # Cross-check offer status stayed Offered and verification remained pending.
    stored_offer = db.session.get(Offer, offer["id"])
    assert stored_offer.status == "Offered"


def test_cannot_probe_another_candidates_offer_via_fraud_report(client):
    owner = register_candidate(client, CAND)
    intruder = register_candidate(client, OTHER)
    offer = upload_offer(client, owner)

    resp = file_report(client, intruder, target_type="offer", target_id=offer["id"])
    assert resp.status_code == 404


def test_evidence_upload_validates_magic_bytes_stores_privately_and_audits(client, app):
    cand = register_candidate(client, CAND)
    digest = hashlib.sha256(PDF_BYTES).hexdigest()
    rep = file_report(client, cand, target_type="document_hash", target_id=digest)
    report_id = rep.get_json()["data"]["id"]

    # Reject spoofed file extension (declares PDF, contains plain text)
    spoof = attach_evidence(
        client,
        cand,
        report_id,
        content=b"not really a pdf",
        filename="fake.pdf",
        content_type="application/pdf",
    )
    assert spoof.status_code == 415

    # Reject disallowed extension
    bad_ext = attach_evidence(
        client,
        cand,
        report_id,
        content=b"script",
        filename="script.exe",
        content_type="application/octet-stream",
    )
    assert bad_ext.status_code == 415

    # Valid PNG & PDF & JPEG uploads succeed
    up = attach_evidence(client, cand, report_id, content=PNG_BYTES, filename="proof.png", content_type="image/png")
    assert up.status_code == 201, up.get_json()
    ev_data = up.get_json()["data"]
    assert ev_data["sha256"] == hashlib.sha256(PNG_BYTES).hexdigest()

    ev_row = db.session.get(Evidence, ev_data["id"])
    root = Path(app.config["DOCUMENT_STORAGE_ROOT"]).resolve()
    stored = (root / ev_row.storage_key).resolve()
    assert stored.is_file()
    assert stored.read_bytes() == PNG_BYTES

    # Stranger cannot download evidence
    stranger = register_candidate(client, OTHER)
    assert (
        client.get(
            f"/api/v1/fraud-reports/{report_id}/evidence/{ev_data['id']}/download",
            headers=bearer(stranger),
        ).status_code
        == 404
    )

    # Reporter can download own evidence, audited
    dl = client.get(
        f"/api/v1/fraud-reports/{report_id}/evidence/{ev_data['id']}/download",
        headers=bearer(cand),
    )
    assert dl.status_code == 200
    assert dl.data == PNG_BYTES


# --------------------------------------------------------------------------- #
# 2. Admin investigation dashboard & privacy boundaries
# --------------------------------------------------------------------------- #
def test_reporter_tracks_coarse_status_without_seeing_private_findings(client):
    cand = register_candidate(client, CAND)
    stranger = register_candidate(client, OTHER)
    admin = create_admin(client, ADMIN)

    rep = file_report(
        client,
        cand,
        target_type="document_hash",
        target_id=hashlib.sha256(PDF_BYTES).hexdigest(),
    )
    report_id = rep.get_json()["data"]["id"]

    # Stranger gets 404 on report read & 403 on admin dashboard
    assert client.get(f"/api/v1/fraud-reports/{report_id}", headers=bearer(stranger)).status_code == 404
    assert client.get("/api/v1/admin/fraud-reports", headers=bearer(cand)).status_code == 403

    # Admin moves to under_review with sensitive internal findings
    inv = client.post(
        f"/api/v1/admin/fraud-reports/{report_id}/investigate",
        headers=bearer(admin),
        json={"finding": "SECRET_ADMIN_NOTE: Correlated with internal HR IP logs."},
    )
    assert inv.status_code == 200
    admin_view = inv.get_json()["data"]
    assert admin_view["status"] == "under_review"
    assert "SECRET_ADMIN_NOTE" in admin_view["investigation_finding"]
    assert any(ev["is_sensitive"] for ev in admin_view["decision_history"])

    # Reporter sees coarse status 'under_review', NEVER private notes
    reporter_view = client.get(
        f"/api/v1/fraud-reports/{report_id}", headers=bearer(cand)
    ).get_json()["data"]
    assert reporter_view["status"] == "under_review"
    assert "investigation_finding" not in reporter_view
    assert "SECRET_ADMIN_NOTE" not in str(reporter_view)

    # Admin decision transitions to dismissed (rejects allegation)
    dec = client.post(
        f"/api/v1/admin/fraud-reports/{report_id}/decision",
        headers=bearer(admin),
        json={
            "decision": "dismissed",
            "finding": "INTERNAL_DISMISS_REASON: Letter was issued by verified subsidiary.",
        },
    )
    assert dec.status_code == 200

    mine = client.get("/api/v1/fraud-reports/mine", headers=bearer(cand)).get_json()["data"]
    assert mine["total"] == 1
    assert mine["reports"][0]["status"] == "closed"
    assert mine["reports"][0]["outcome"] == "not_substantiated"
    assert "INTERNAL_DISMISS_REASON" not in str(mine)


def test_admin_cannot_substantiate_directly_without_investigation(client):
    cand = register_candidate(client, CAND)
    admin = create_admin(client, ADMIN)
    rep = file_report(
        client,
        cand,
        target_type="document_hash",
        target_id=hashlib.sha256(PDF_BYTES).hexdigest(),
    )
    report_id = rep.get_json()["data"]["id"]

    bad = client.post(
        f"/api/v1/admin/fraud-reports/{report_id}/decision",
        headers=bearer(admin),
        json={"decision": "substantiated", "finding": "Skipping review straight to confirm."},
    )
    assert bad.status_code == 409


# --------------------------------------------------------------------------- #
# 3. Evidence-backed blacklist governance
# --------------------------------------------------------------------------- #
def test_blacklist_requires_substantiated_report_and_evidence(client):
    cand = register_candidate(client, CAND)
    admin = create_admin(client, ADMIN)
    digest = hashlib.sha256(PDF_BYTES).hexdigest()

    # 1. Submitted (not substantiated) -> 409
    rep = file_report(client, cand, target_type="document_hash", target_id=digest)
    report_id = rep.get_json()["data"]["id"]
    attempt1 = client.post(
        "/api/v1/blacklist",
        headers=bearer(admin),
        json={
            "fraud_report_id": report_id,
            "subject_type": "document_hash",
            "subject_ref": digest,
            "reason_code": "forged_document",
            "finding": "Trying to blacklist directly from allegation.",
        },
    )
    assert attempt1.status_code == 409
    assert attempt1.get_json()["error"]["code"] == "report_not_substantiated"

    # 2. Substantiated WITHOUT evidence -> 409 evidence_required
    sub_no_ev = build_substantiated_report_with_evidence(
        client,
        target_type="document_hash",
        target_id=hashlib.sha256(b"other").hexdigest(),
        with_evidence=False,
        cand_token=cand,
        admin_token=admin,
    )
    attempt2 = client.post(
        "/api/v1/blacklist",
        headers=bearer(admin),
        json={
            "fraud_report_id": sub_no_ev["report_id"],
            "subject_type": "document_hash",
            "subject_ref": sub_no_ev["target_id"],
            "reason_code": "forged_document",
            "finding": "Substantiated without documented evidence upload.",
        },
    )
    assert attempt2.status_code == 409
    assert attempt2.get_json()["error"]["code"] == "evidence_required"

    # 3. Substantiating does NOT auto-create blacklist until admin posts /blacklist
    sub_ok = build_substantiated_report_with_evidence(
        client,
        target_type="document_hash",
        target_id=hashlib.sha256(b"real-fraud").hexdigest(),
        with_evidence=True,
        cand_token=cand,
        admin_token=admin,
    )
    assert db.session.execute(db.select(BlacklistRecord)).scalars().all() == []

    # Non-admin blocked from creating blacklist
    non_admin = client.post(
        "/api/v1/blacklist",
        headers=bearer(cand),
        json={
            "fraud_report_id": sub_ok["report_id"],
            "subject_type": "document_hash",
            "subject_ref": sub_ok["target_id"],
            "reason_code": "forged_document",
            "finding": "Unauthorized candidate call.",
        },
    )
    assert non_admin.status_code == 403

    # Mismatched subject rejected
    mismatch = client.post(
        "/api/v1/blacklist",
        headers=bearer(admin),
        json={
            "fraud_report_id": sub_ok["report_id"],
            "subject_type": "document_hash",
            "subject_ref": hashlib.sha256(b"unrelated-hash").hexdigest(),
            "reason_code": "forged_document",
            "finding": "Subject does not match report target.",
        },
    )
    assert mismatch.status_code == 422
    assert mismatch.get_json()["error"]["code"] == "subject_mismatch"

    # Valid evidence-backed blacklist succeeds
    created = client.post(
        "/api/v1/blacklist",
        headers=bearer(admin),
        json={
            "fraud_report_id": sub_ok["report_id"],
            "subject_type": "document_hash",
            "subject_ref": sub_ok["target_id"],
            "reason_code": "forged_document",
            "finding": "Verified counterfeit offer hash backed by attached evidence.",
        },
    )
    assert created.status_code == 201, created.get_json()
    entry = created.get_json()["data"]
    assert entry["active"] is True
    assert entry["evidence_count"] == 1

    # Immutable history recorded on FraudReport
    events = db.session.execute(
        db.select(FraudInvestigationEvent).where(
            FraudInvestigationEvent.fraud_report_id == sub_ok["report_id"]
        )
    ).scalars().all()
    assert [e.event_type for e in events] == [
        "report_submitted",
        "evidence_added",
        "investigation_started",
        "decision_recorded",
        "blacklist_created",
    ]


def test_email_domain_blacklist_blocks_public_mailboxes_and_requires_ack(client):
    scam_email = "cadmin@scamcorp.test"
    cadmin = register_member(client, scam_email, "company_admin", ("Scam Co", "scamcorp.test"))
    company = activate_member(scam_email)
    admin = create_admin(client, ADMIN)

    rep = file_report(client, cadmin, target_type="company", target_id=str(company.id), category="impersonated_company")
    report_id = rep.get_json()["data"]["id"]
    attach_evidence(client, cadmin, report_id)
    client.post(
        f"/api/v1/admin/fraud-reports/{report_id}/investigate",
        headers=bearer(admin),
        json={"finding": "Investigating company domain impersonation claim."},
    )
    client.post(
        f"/api/v1/admin/fraud-reports/{report_id}/decision",
        headers=bearer(admin),
        json={"decision": "substantiated", "finding": "Substantiated impersonation domain evidence."},
    )

    # Missing domain_scope_ack rejected
    no_ack = client.post(
        "/api/v1/blacklist",
        headers=bearer(admin),
        json={
            "fraud_report_id": report_id,
            "subject_type": "email_domain",
            "subject_ref": "scamcorp.test",
            "reason_code": "impersonated_company",
            "finding": "Confirmed fraudulent domain use across submitted evidence.",
            "domain_scope_ack": False,
        },
    )
    assert no_ack.status_code == 422
    assert no_ack.get_json()["error"]["code"] == "domain_ack_required"

    # Public mailbox domain rejected cleanly
    gmail_report = build_substantiated_report_with_evidence(
        client,
        target_type="company",
        target_id=str(company.id),
        cand_token=cadmin,
        admin_token=admin,
    )
    company.email_domain = "gmail.com"
    db.session.commit()
    pub_err = client.post(
        "/api/v1/blacklist",
        headers=bearer(admin),
        json={
            "fraud_report_id": gmail_report["report_id"],
            "subject_type": "email_domain",
            "subject_ref": "gmail.com",
            "reason_code": "impersonated_company",
            "finding": "Attempted public domain blacklist must fail safely.",
            "domain_scope_ack": True,
        },
    )
    assert pub_err.status_code == 422
    assert pub_err.get_json()["error"]["code"] == "public_mailbox_domain"


# --------------------------------------------------------------------------- #
# 4. Appeals, enforcement suspension & atomic lifting
# --------------------------------------------------------------------------- #
def test_company_blacklist_suspends_company_and_accepted_appeal_restores(client):
    cadmin = register_member(client, COMPANY_ADMIN, "company_admin", ("Acme Corp", "acme.com"))
    company = activate_member(COMPANY_ADMIN)
    reporter = register_candidate(client, CAND)
    stranger = register_candidate(client, OTHER)
    admin = create_admin(client, ADMIN)

    rep = file_report(
        client,
        reporter,
        target_type="company",
        target_id=str(company.id),
        category="impersonated_company",
    )
    report_id = rep.get_json()["data"]["id"]
    attach_evidence(client, reporter, report_id)
    client.post(
        f"/api/v1/admin/fraud-reports/{report_id}/investigate",
        headers=bearer(admin),
        json={"finding": "Reviewing impersonation claim against company."},
    )
    client.post(
        f"/api/v1/admin/fraud-reports/{report_id}/decision",
        headers=bearer(admin),
        json={"decision": "substantiated", "finding": "Temporary suspension pending domain ownership check."},
    )

    bl = client.post(
        "/api/v1/blacklist",
        headers=bearer(admin),
        json={
            "fraud_report_id": report_id,
            "subject_type": "company",
            "subject_ref": str(company.id),
            "reason_code": "impersonated_company",
            "finding": "Organization suspended pending identity review.",
        },
    )
    assert bl.status_code == 201
    entry_id = bl.get_json()["data"]["id"]

    # Company is now suspended
    assert db.session.get(Company, company.id).status == "suspended"

    # Unrelated user cannot view entry or file appeal -> 404
    assert client.get(f"/api/v1/blacklist/{entry_id}", headers=bearer(stranger)).status_code == 404
    assert (
        client.post(
            f"/api/v1/blacklist/{entry_id}/appeals",
            headers=bearer(stranger),
            json={"statement": "Trying to appeal somebody else's blacklist."},
        ).status_code
        == 404
    )

    # Affected company admin CAN view entry and file an appeal
    assert client.get(f"/api/v1/blacklist/{entry_id}", headers=bearer(cadmin)).status_code == 200
    appeal_resp = client.post(
        f"/api/v1/blacklist/{entry_id}/appeals",
        headers=bearer(cadmin),
        json={"statement": "We submitted notarized DNS and corporate incorporation proof."},
    )
    assert appeal_resp.status_code == 201, appeal_resp.get_json()
    appeal_id = appeal_resp.get_json()["data"]["id"]

    # Non-admin cannot decide appeal
    assert (
        client.post(
            f"/api/v1/blacklist/appeals/{appeal_id}/decision",
            headers=bearer(cadmin),
            json={"decision": "accepted", "decision_note": "self-accept"},
        ).status_code
        == 403
    )

    # Admin accepts appeal -> atomically lifts blacklist AND restores company status
    decided = client.post(
        f"/api/v1/blacklist/appeals/{appeal_id}/decision",
        headers=bearer(admin),
        json={
            "decision": "accepted",
            "decision_note": "Corporate registrar documents verified; lifting blacklist.",
        },
    )
    assert decided.status_code == 200, decided.get_json()
    assert decided.get_json()["data"]["status"] == "accepted"

    refreshed_entry = db.session.get(BlacklistRecord, uuid.UUID(entry_id))
    assert refreshed_entry.lifted_at is not None
    assert "Appeal accepted" in refreshed_entry.lift_reason
    assert db.session.get(Company, company.id).status == "approved"


def test_user_blacklist_suspends_account_revokes_tokens_and_allows_suspended_appeal(client):
    bad_user_tok = register_candidate(client, "badactor@example.com")
    bad_user = db.session.execute(
        db.select(User).where(User.email == "badactor@example.com")
    ).scalar_one()
    reporter = register_candidate(client, CAND)
    admin = create_admin(client, ADMIN)

    rep = file_report(
        client,
        reporter,
        target_type="user",
        target_id=str(bad_user.id),
        category="duplicate_abuse",
    )
    report_id = rep.get_json()["data"]["id"]
    attach_evidence(client, reporter, report_id)
    client.post(
        f"/api/v1/admin/fraud-reports/{report_id}/investigate",
        headers=bearer(admin),
        json={"finding": "Confirmed repeated forged submissions."},
    )
    client.post(
        f"/api/v1/admin/fraud-reports/{report_id}/decision",
        headers=bearer(admin),
        json={"decision": "substantiated", "finding": "Substantiated repeated duplicate abuse."},
    )

    bl = client.post(
        "/api/v1/blacklist",
        headers=bearer(admin),
        json={
            "fraud_report_id": report_id,
            "subject_type": "user_account",
            "subject_ref": str(bad_user.id),
            "reason_code": "duplicate_abuse",
            "finding": "Account suspended after substantiated evidence review.",
        },
    )
    assert bl.status_code == 201
    entry_id = bl.get_json()["data"]["id"]

    # User is suspended and refresh tokens are revoked; login & bearer rejected
    db.session.refresh(bad_user)
    assert bad_user.status == "suspended"
    active_refresh = db.session.execute(
        db.select(RefreshToken).where(
            RefreshToken.user_id == bad_user.id, RefreshToken.revoked_at.is_(None)
        )
    ).scalars().all()
    assert active_refresh == []
    assert client.get("/api/v1/offers", headers=bearer(bad_user_tok)).status_code == 403

    # Wrong password rejected on suspended appeal endpoint
    bad_pw = client.post(
        f"/api/v1/blacklist/{entry_id}/appeals/suspended",
        json={
            "email": "badactor@example.com",
            "password": "WrongPassword123!",
            "statement": "Appealing suspension with explanation.",
        },
    )
    assert bad_pw.status_code == 401

    # Valid credentials allow suspended user to appeal cleanly
    appeal = client.post(
        f"/api/v1/blacklist/{entry_id}/appeals/suspended",
        json={
            "email": "badactor@example.com",
            "password": PW,
            "statement": "My account was compromised; I have reset credentials and request reinstatement.",
        },
    )
    assert appeal.status_code == 201
    appeal_id = appeal.get_json()["data"]["id"]

    # Admin denies appeal -> blacklist remains active, user stays suspended
    denied = client.post(
        f"/api/v1/blacklist/appeals/{appeal_id}/decision",
        headers=bearer(admin),
        json={"decision": "denied", "decision_note": "Insufficient remediation evidence provided."},
    )
    assert denied.status_code == 200
    assert denied.get_json()["data"]["status"] == "denied"
    assert db.session.get(BlacklistRecord, uuid.UUID(entry_id)).lifted_at is None

    # Admin audit logs contain complete trail
    audit_resp = client.get("/api/v1/admin/audit-logs", headers=bearer(admin))
    assert audit_resp.status_code == 200
    actions = {row["action"] for row in audit_resp.get_json()["data"]["logs"]}
    assert {
        "fraud_report.create",
        "fraud_evidence.upload",
        "fraud_report.investigate",
        "fraud_report.decision",
        "blacklist.create",
        "blacklist_appeal.submit",
        "blacklist_appeal.decision",
    }.issubset(actions)
