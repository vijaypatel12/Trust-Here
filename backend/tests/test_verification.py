"""End-to-end tests for the OfferTrust document verification engine.

Covers the five required areas: exact-duplicate detection by SHA-256,
metadata-based duplicate detection, suspicious-document flags, the four-state
verification workflow, and company/HR issuer verification. It also proves the
hard rules: a matching hash identifies an exact duplicate but a similar template
is never auto-classified as fraud; signals only flag; and ``Verified`` requires
authorised confirmation plus an administrator decision, with audit logging.
"""

import hashlib
from datetime import UTC, datetime, timedelta
from pathlib import Path

from app.extensions import db
from app.models.audit import AuditLog
from app.models.fraud import BlacklistRecord
from app.models.offers import Offer, OfferVerification
from app.models.verification import (
    IssuerConfirmation,
    VerificationDecision,
    VerificationSignal,
)
from app.modules.verification import engine, service
from tests.helpers import (
    PDF_BYTES,
    activate_member,
    bearer,
    confirm_issuance,
    decide_verification,
    register_admin,
    register_candidate,
    register_member,
    upload_offer_ok,
)

CAND = "candidate@example.com"
OTHER = "other@example.com"
HR = "hr@acme.com"
HR_EVIL = "hr@evil.test"

PDF_OTHER = b"%PDF-1.7\n2 0 obj\n<<alt>>\nendobj\ntrailer\n<<>>\n%%EOF\n"

ACME = ("Acme Corporation", "acme.com")
EVIL = ("Evil Corp", "evil.test")


# --------------------------------------------------------------------------- #
# Helpers
# --------------------------------------------------------------------------- #
def latest_signal(offer_id):
    return db.session.execute(
        db.select(VerificationSignal)
        .where(VerificationSignal.offer_id == offer_id)
        .order_by(VerificationSignal.created_at.desc(), VerificationSignal.id.desc())
    ).scalars().first()


def verified_status(offer_id):
    return engine.verification_status(db.session.get(Offer, offer_id))


# --------------------------------------------------------------------------- #
# 1. Exact duplicate detection (SHA-256)
# --------------------------------------------------------------------------- #
def test_upload_records_signals_for_the_review_queue(client):
    token = register_candidate(client, CAND)
    offer = upload_offer_ok(client, token)

    assert offer["source"] == "candidate_upload"
    assert offer["declared_company_name"] == "Acme Corporation"

    signal = latest_signal(offer["id"])
    assert signal is not None
    assert engine.REASON_HASH_RECORDED in signal.reasons
    assert signal.hash_recheck_ok is True
    assert signal.issuer_confirmed is False


def test_identical_files_are_detected_as_exact_duplicates(client):
    token = register_candidate(client, CAND)
    first = upload_offer_ok(client, token)
    second = upload_offer_ok(client, token)

    signal = latest_signal(second["id"])
    assert engine.REASON_EXACT_DUPLICATE in signal.reasons
    assert first["id"] in signal.exact_hash_matches
    # Same candidate, same company: an exact copy, not a conflicting record.
    assert engine.REASON_INCONSISTENT_METADATA not in signal.suspicious_flags


def test_exact_duplicate_across_parties_flags_conflicting_records(client):
    owner = register_candidate(client, CAND)
    first = upload_offer_ok(client, owner, candidate="Jane Doe")
    other = register_candidate(client, OTHER)
    second = upload_offer_ok(client, other, candidate="John Roe")

    signal = latest_signal(second["id"])
    assert engine.REASON_EXACT_DUPLICATE in signal.reasons
    assert engine.REASON_INCONSISTENT_METADATA in signal.suspicious_flags
    assert first["id"] in signal.exact_hash_matches


# --------------------------------------------------------------------------- #
# 1b. Duplicate-detection results API (GET /offers/{id}/duplicates)
# --------------------------------------------------------------------------- #
def duplicate_check(client, token, offer_id):
    return client.get(f"/api/v1/offers/{offer_id}/duplicates", headers=bearer(token))


def test_duplicate_check_reports_exact_duplicate(client):
    token = register_candidate(client, CAND)
    upload_offer_ok(client, token)
    second = upload_offer_ok(client, token)

    resp = duplicate_check(client, token, second["id"])
    assert resp.status_code == 200, resp.get_json()
    data = resp.get_json()["data"]
    assert data["sha256"] == hashlib.sha256(PDF_BYTES).hexdigest()
    assert data["is_exact_duplicate"] is True
    assert data["duplicate_count"] == 1
    # The other offers' ids are never disclosed to a non-administrator caller.
    assert "matches" not in data


def test_duplicate_check_reports_no_duplicate(client):
    token = register_candidate(client, CAND)
    first = upload_offer_ok(client, token, content=PDF_BYTES)

    resp = duplicate_check(client, token, first["id"])
    assert resp.status_code == 200, resp.get_json()
    data = resp.get_json()["data"]
    assert data["sha256"] == hashlib.sha256(PDF_BYTES).hexdigest()
    assert data["is_exact_duplicate"] is False
    assert data["duplicate_count"] == 0


def test_duplicate_check_requires_ownership(client):
    owner = register_candidate(client, CAND)
    intruder = register_candidate(client, OTHER)
    offer = upload_offer_ok(client, owner)

    # A non-owner gets 404, never 403: the offer's existence stays hidden.
    resp = duplicate_check(client, intruder, offer["id"])
    assert resp.status_code == 404
    assert resp.get_json()["error"]["code"] == "not_found"


def test_duplicate_check_never_blacklists(client):
    token = register_candidate(client, CAND)
    upload_offer_ok(client, token)
    second = upload_offer_ok(client, token)

    assert duplicate_check(client, token, second["id"]).status_code == 200

    # Detecting an exact duplicate is a flag only; no one is blacklisted.
    blacklisted = db.session.scalar(
        db.select(db.func.count()).select_from(BlacklistRecord)
    )
    assert blacklisted == 0


# --------------------------------------------------------------------------- #
# 2. Metadata-based duplicate detection
# --------------------------------------------------------------------------- #
def test_similar_template_is_near_duplicate_never_auto_fraud(client):
    token = register_candidate(client, CAND)
    first = upload_offer_ok(client, token, content=PDF_BYTES)
    second = upload_offer_ok(client, token, content=PDF_OTHER)

    signal = latest_signal(second["id"])
    assert engine.REASON_NEAR_DUPLICATE in signal.reasons
    # Different bytes: this is a shared template, not an exact duplicate, and it
    # must not be treated as fraudulent on its own.
    assert engine.REASON_EXACT_DUPLICATE not in signal.suspicious_flags
    assert verified_status(first["id"]) == "Pending Verification"
    assert latest_signal(second["id"]).suspicious_flags.count(
        engine.REASON_NEAR_DUPLICATE
    ) == 1


def test_different_company_is_not_a_metadata_duplicate(client):
    token = register_candidate(client, CAND)
    upload_offer_ok(client, token, company="Acme Corporation")
    second = upload_offer_ok(client, token, company="Globex Inc", content=PDF_OTHER)

    signal = latest_signal(second["id"])
    assert engine.REASON_NEAR_DUPLICATE not in signal.reasons


# --------------------------------------------------------------------------- #
# 3. Suspicious document detection
# --------------------------------------------------------------------------- #
def test_missing_identifiers_and_incomplete_extraction_are_flagged(client):
    token = register_candidate(client, CAND)
    offer = upload_offer_ok(client, token, company=None, issued_on=None, candidate=None)

    signal = latest_signal(offer["id"])
    assert engine.REASON_MISSING_IDENTIFIER in signal.suspicious_flags
    assert engine.REASON_EXTRACTION_INCOMPLETE in signal.suspicious_flags


def test_compensation_mismatch_between_identical_files_is_flagged(client):
    token = register_candidate(client, CAND)
    first = upload_offer_ok(client, token)
    second = upload_offer_ok(client, token)

    one = db.session.get(Offer, first["id"])
    one.base_amount = 100000
    one.pay_period = "annual"
    two = db.session.get(Offer, second["id"])
    two.base_amount = 250000
    two.pay_period = "annual"
    db.session.commit()

    signal = service.emit_signal(db.session.get(Offer, second["id"]))
    assert engine.REASON_COMPENSATION_MISMATCH in signal.suspicious_flags


def test_unexpected_document_modification_is_detected_and_blocks_verify(client, app):
    cand = register_candidate(client, CAND)
    offer = upload_offer_ok(client, cand)
    admin = register_admin(client)

    stored = db.session.get(Offer, offer["id"])
    path = Path(app.config["DOCUMENT_STORAGE_ROOT"]) / stored.storage_key
    path.write_bytes(b"%PDF-1.7\ntampered\n%%EOF\n")

    resp = decide_verification(client, admin, offer["id"], decision="verify", note="looks fine")
    assert resp.status_code == 409
    err = resp.get_json()["error"]
    assert err["code"] == "verify_preconditions_failed"
    assert engine.REASON_HASH_MISMATCH in err["details"]["missing"]

    assert latest_signal(offer["id"]).hash_recheck_ok is False


# --------------------------------------------------------------------------- #
# 4. Verification workflow: decisions and states
# --------------------------------------------------------------------------- #
def test_verify_is_blocked_until_issuer_confirms(client):
    cand = register_candidate(client, CAND)
    offer = upload_offer_ok(client, cand)
    admin = register_admin(client)

    resp = decide_verification(client, admin, offer["id"], decision="verify", note="unique hash")
    assert resp.status_code == 409
    err = resp.get_json()["error"]
    assert err["code"] == "verify_preconditions_failed"
    assert engine.REASON_ISSUER_NOT_CONFIRMED in err["details"]["missing"]
    assert verified_status(offer["id"]) == "Pending Verification"


def test_issuer_confirmation_then_admin_verify_reaches_verified(client):
    cand = register_candidate(client, CAND)
    offer = upload_offer_ok(client, cand)
    hr = register_member(client, HR, "hr", ACME)
    activate_member(HR)
    admin = register_admin(client)

    confirmed = confirm_issuance(client, hr, offer["id"], result="confirmed", note="we sent this")
    assert confirmed.status_code == 200, confirmed.get_json()
    assert confirmed.get_json()["data"]["issuer_confirmed"] is True
    assert db.session.execute(db.select(IssuerConfirmation)).scalars().all()

    resp = decide_verification(
        client, admin, offer["id"], decision="verify", note="issuer confirmed"
    )
    assert resp.status_code == 200, resp.get_json()
    assert resp.get_json()["data"]["status"] == "Verified"

    rows = db.session.execute(
        db.select(OfferVerification).where(OfferVerification.offer_id == offer["id"])
    ).scalars().all()
    assert [row.status for row in rows] == ["Pending Verification", "Verified"]

    decision = db.session.execute(db.select(VerificationDecision)).scalars().one()
    assert decision.decision == "verify"
    assert decision.actor_kind == "administrator"


def test_reject_requires_a_written_reason(client):
    cand = register_candidate(client, CAND)
    offer = upload_offer_ok(client, cand)
    admin = register_admin(client)

    assert decide_verification(client, admin, offer["id"], decision="reject").status_code == 422

    resp = decide_verification(client, admin, offer["id"], decision="reject", note="forged letter")
    assert resp.status_code == 200
    assert resp.get_json()["data"]["status"] == "Rejected"
    assert verified_status(offer["id"]) == "Rejected"


def test_mark_duplicate_requires_canonical_and_stays_pending(client):
    cand = register_candidate(client, CAND)
    first = upload_offer_ok(client, cand, content=PDF_BYTES)
    second = upload_offer_ok(client, cand, content=PDF_OTHER)
    admin = register_admin(client)

    missing = decide_verification(client, admin, second["id"], decision="mark_duplicate")
    assert missing.status_code == 422
    assert "canonical_offer_id" in missing.get_json()["error"]["details"]

    resp = decide_verification(
        client,
        admin,
        second["id"],
        decision="mark_duplicate",
        note="duplicate of the canonical offer",
        canonical_offer_id=first["id"],
    )
    assert resp.status_code == 200
    assert resp.get_json()["data"]["status"] == "Pending Verification"

    decision = db.session.execute(db.select(VerificationDecision)).scalars().one()
    assert str(decision.canonical_offer_id) == first["id"]


def test_await_issuer_keeps_the_offer_pending(client):
    cand = register_candidate(client, CAND)
    offer = upload_offer_ok(client, cand)
    admin = register_admin(client)

    resp = decide_verification(client, admin, offer["id"], decision="await_issuer")
    assert resp.status_code == 200
    assert resp.get_json()["data"]["status"] == "Pending Verification"


def test_near_duplicate_needs_a_written_reason_before_verify(client):
    cand = register_candidate(client, CAND)
    upload_offer_ok(client, cand, content=PDF_BYTES)
    second = upload_offer_ok(client, cand, content=PDF_OTHER)
    hr = register_member(client, HR, "hr", ACME)
    activate_member(HR)
    admin = register_admin(client)

    confirm_issuance(client, hr, second["id"], result="confirmed", note="we sent this")

    blocked = decide_verification(client, admin, second["id"], decision="verify")
    assert blocked.status_code == 409
    assert "near_duplicate_unreviewed" in blocked.get_json()["error"]["details"]["missing"]

    allowed = decide_verification(
        client, admin, second["id"], decision="verify", note="reviewed: new template"
    )
    assert allowed.status_code == 200
    assert allowed.get_json()["data"]["status"] == "Verified"


def test_expired_offer_is_reached_by_the_sweep(client):
    cand = register_candidate(client, CAND)
    offer = upload_offer_ok(client, cand)
    stored = db.session.get(Offer, offer["id"])
    stored.created_at = datetime.now(UTC) - timedelta(days=10)
    db.session.commit()

    assert service.expire_stale_offers(older_than_days=0) == 1
    assert verified_status(offer["id"]) == "Expired"


def test_expire_offer_does_not_touch_verified_offers(client):
    cand = register_candidate(client, CAND)
    offer = upload_offer_ok(client, cand)
    hr = register_member(client, HR, "hr", ACME)
    activate_member(HR)
    admin = register_admin(client)
    confirm_issuance(client, hr, offer["id"], result="confirmed", note="ok")
    decide_verification(client, admin, offer["id"], decision="verify", note="ok")

    assert service.expire_offer(db.session.get(Offer, offer["id"])) is False
    assert verified_status(offer["id"]) == "Verified"


# --------------------------------------------------------------------------- #
# 5. Company / HR verification
# --------------------------------------------------------------------------- #
def test_issuer_confirmation_requires_the_matching_company(client):
    cand = register_candidate(client, CAND)
    offer = upload_offer_ok(client, cand, company="Acme Corporation")
    intruder = register_member(client, HR_EVIL, "company_admin", EVIL)
    activate_member(HR_EVIL)

    resp = confirm_issuance(client, intruder, offer["id"], result="confirmed", note="ours")
    assert resp.status_code == 404
    assert db.session.execute(db.select(IssuerConfirmation)).scalars().all() == []


def test_issuer_denial_without_note_is_rejected(client):
    cand = register_candidate(client, CAND)
    offer = upload_offer_ok(client, cand)
    hr = register_member(client, HR, "hr", ACME)
    activate_member(HR)

    assert confirm_issuance(client, hr, offer["id"], result="denied").status_code == 422


def test_issuer_denial_rejects_a_pending_offer(client):
    cand = register_candidate(client, CAND)
    offer = upload_offer_ok(client, cand)
    hr = register_member(client, HR, "hr", ACME)
    activate_member(HR)

    resp = confirm_issuance(client, hr, offer["id"], result="denied", note="not our offer")
    assert resp.status_code == 200
    assert resp.get_json()["data"]["verification_status"] == "Rejected"


def test_issuer_denial_cannot_override_an_admin_verification(client):
    cand = register_candidate(client, CAND)
    offer = upload_offer_ok(client, cand)
    hr = register_member(client, HR, "hr", ACME)
    activate_member(HR)
    admin = register_admin(client)

    confirm_issuance(client, hr, offer["id"], result="confirmed", note="ours")
    decide_verification(client, admin, offer["id"], decision="verify", note="confirmed")

    resp = confirm_issuance(client, hr, offer["id"], result="denied", note="changed our mind")
    assert resp.status_code == 200
    assert resp.get_json()["data"]["verification_status"] == "Verified"


def test_issuer_confirmation_is_audited(client):
    cand = register_candidate(client, CAND)
    offer = upload_offer_ok(client, cand)
    hr = register_member(client, HR, "hr", ACME)
    activate_member(HR)

    confirm_issuance(client, hr, offer["id"], result="confirmed", note="ours")
    row = db.session.execute(
        db.select(AuditLog).where(AuditLog.action == "offer.issuer_confirmation")
    ).scalars().one()
    assert row.outcome == "allow"
    assert row.metadata_json["result"] == "confirmed"


# --------------------------------------------------------------------------- #
# API access + redaction
# --------------------------------------------------------------------------- #
def test_owner_sees_signal_summary_without_other_offers(client):
    token = register_candidate(client, CAND)
    offer = upload_offer_ok(client, token)

    resp = client.get(f"/api/v1/verification/offers/{offer['id']}", headers=bearer(token))
    assert resp.status_code == 200
    data = resp.get_json()["data"]
    assert data["status"] == "Pending Verification"
    assert data["text_source"] == "metadata"
    assert "duplicate_suspected" in data
    assert "similarity_matches" not in data
    assert "exact_hash_matches" not in data


def test_admin_sees_match_lists(client):
    cand = register_candidate(client, CAND)
    upload_offer_ok(client, cand)
    second = upload_offer_ok(client, cand, content=PDF_OTHER)
    admin = register_admin(client)

    resp = client.get(f"/api/v1/verification/offers/{second['id']}", headers=bearer(admin))
    assert resp.status_code == 200
    data = resp.get_json()["data"]
    assert "similarity_matches" in data
    assert "exact_hash_matches" in data


def test_verification_detail_hidden_from_strangers(client):
    owner = register_candidate(client, CAND)
    offer = upload_offer_ok(client, owner)
    intruder = register_candidate(client, OTHER)

    resp = client.get(
        f"/api/v1/verification/offers/{offer['id']}", headers=bearer(intruder)
    )
    assert resp.status_code == 404


def test_review_queue_is_admin_only_and_counts(client):
    cand = register_candidate(client, CAND)
    upload_offer_ok(client, cand, company=None, issued_on=None, candidate=None)
    admin = register_admin(client)

    assert client.get("/api/v1/verification/queue", headers=bearer(cand)).status_code == 403

    resp = client.get("/api/v1/verification/queue", headers=bearer(admin))
    assert resp.status_code == 200
    data = resp.get_json()["data"]
    assert data["pending_review"] == 1
    assert data["extract_failed"] == 1
    assert len(data["items"]) == 1


def test_decision_requires_admin_and_is_audited(client):
    cand = register_candidate(client, CAND)
    offer = upload_offer_ok(client, cand)
    admin = register_admin(client)

    as_candidate = decide_verification(client, cand, offer["id"], decision="reject", note="x")
    assert as_candidate.status_code == 403

    decide_verification(client, admin, offer["id"], decision="reject", note="forged")
    row = db.session.execute(
        db.select(AuditLog).where(AuditLog.action == "verification.decision")
    ).scalars().one()
    assert row.outcome == "allow"

    second = upload_offer_ok(client, cand, content=PDF_OTHER)
    denied = decide_verification(client, admin, second["id"], decision="verify", note="x")
    assert denied.status_code == 409
    rows = db.session.execute(
        db.select(AuditLog).where(AuditLog.action == "verification.decision")
    ).scalars().all()
    assert any(entry.outcome == "deny" for entry in rows)
