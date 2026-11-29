"""Tests for the Smart Offer Trust Score.

Covers every scoring signal, the level bands, score clamping, the two API
endpoints, the append-only history table, automatic recalculation on a
verification-status change, the extensibility point for future (AI) signals and
the hard rules: the score is a risk *indicator* that never labels an offer
"genuine"/"fake", never auto-rejects and never auto-blacklists, and never leaks
consent-protected compensation data.
"""

import io
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

from app.extensions import db
from app.models.fraud import BlacklistRecord, FraudReport
from app.models.offers import Offer
from app.models.trust_score import TrustScoreHistory
from app.models.identity import User
from app.modules.trust_score import config as ts_config
from app.modules.trust_score import service as ts_service
from app.modules.trust_score.config import TrustScoreWeights
from app.modules.verification import engine as verification_engine
from app.modules.verification import service as verification_service

CAND = "candidate@example.com"
OTHER = "other@example.com"
HR = "hr@acme.com"
ADMIN = "admin@example.com"
PW = "StrongPassw0rd!"

PDF_BYTES = b"%PDF-1.7\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n"

ACME = ("Acme Corporation", "acme.com")


# --------------------------------------------------------------------------- #
# Helpers
# --------------------------------------------------------------------------- #
def bearer(token):
    return {"Authorization": f"Bearer {token}"}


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


def user_for(email):
    return db.session.execute(db.select(User).where(User.email == email)).scalar_one()


def set_role(email, role):
    user = user_for(email)
    user.role = role
    db.session.commit()


def activate_member(email):
    """Approve the member's company and activate the membership and account."""
    user = user_for(email)
    user.status = "active"
    profile = user.hr_profile
    profile.status = "active"
    profile.company.status = "approved"
    db.session.commit()
    return profile.company


def upload(
    client,
    token,
    *,
    content=PDF_BYTES,
    role_title="Analyst",
    company="Acme Corporation",
    candidate="Jane Doe",
    issued_on="2026-11-01",
):
    data = {
        "file": (io.BytesIO(content), "offer.pdf", "application/pdf"),
        "role_title": role_title,
    }
    if issued_on is not None:
        data["issued_on"] = issued_on
    if company is not None:
        data["declared_company_name"] = company
    if candidate is not None:
        data["declared_candidate_name"] = candidate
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


def offer_obj(offer_id):
    return db.session.get(Offer, offer_id)


def link_company(offer_id, company, issued_by_email=None):
    """Attach the trusted company (and optional representative) to an offer."""
    offer = offer_obj(offer_id)
    offer.company_id = company.id
    if issued_by_email is not None:
        offer.issued_by_user_id = user_for(issued_by_email).id
    db.session.commit()
    return offer


def points_by_signal(result):
    return {reason["signal"]: reason["points"] for reason in result["reasons"]}


def get_score(client, token, offer_id):
    return client.get(
        f"/api/v1/offers/{offer_id}/trust-score", headers=bearer(token)
    )


def post_recalc(client, token, offer_id):
    return client.post(
        f"/api/v1/offers/{offer_id}/trust-score/recalculate", headers=bearer(token)
    )


def decide(client, token, offer_id, **body):
    return client.post(
        f"/api/v1/verification/offers/{offer_id}/decision",
        headers=bearer(token),
        json=body,
    )


def confirm(client, token, offer_id, **body):
    return client.post(
        f"/api/v1/offers/{offer_id}/issuer-confirmation",
        headers=bearer(token),
        json=body,
    )


def history_rows(offer_id):
    return db.session.execute(
        db.select(TrustScoreHistory)
        .where(TrustScoreHistory.offer_id == offer_id)
        .order_by(TrustScoreHistory.calculated_at, TrustScoreHistory.id)
    ).scalars().all()


def as_admin(client):
    token = register_candidate(client, ADMIN)
    set_role(ADMIN, "administrator")
    return token


# --------------------------------------------------------------------------- #
# Config: weights are data, not hardcoded
# --------------------------------------------------------------------------- #
def test_default_weights_match_the_specified_rule_set():
    weights = ts_config.DEFAULT_TRUST_SCORE_WEIGHTS
    assert weights.company_verified == 25
    assert weights.company_domain_match == 15
    assert weights.verification_verified == 25
    assert weights.verification_pending == 0
    assert weights.verification_rejected == -30
    assert weights.verification_expired == -10
    assert weights.no_exact_duplicate == 10
    assert weights.original_unchanged == 10
    assert weights.modified_fields_detected == -25
    assert weights.no_fraud_reports == 10
    assert weights.confirmed_blacklist == -40
    assert weights.details_complete == 5
    assert (weights.min_score, weights.max_score) == (0, 100)


def test_score_is_driven_by_the_app_config_override(client, app):
    token = register_candidate(client)
    offer = upload_ok(client, token)
    stored = offer_obj(offer["id"])

    baseline = ts_service.compute_trust_score(stored)["score"]

    heavy = TrustScoreWeights(
        no_exact_duplicate=1000,
        original_unchanged=1000,
        no_fraud_reports=1000,
        details_complete=1000,
    )
    app.config["TRUST_SCORE_WEIGHTS"] = heavy
    try:
        overridden = ts_service.compute_trust_score(stored)["score"]
    finally:
        app.config.pop("TRUST_SCORE_WEIGHTS", None)

    assert overridden != baseline  # the config value, not a constant, wins


# --------------------------------------------------------------------------- #
# Response shape
# --------------------------------------------------------------------------- #
def test_get_trust_score_returns_the_full_transparent_breakdown(client):
    token = register_candidate(client)
    offer = upload_ok(client, token)

    resp = get_score(client, token, offer["id"])
    assert resp.status_code == 200, resp.get_json()
    data = resp.get_json()["data"]

    assert {"score", "level", "reasons", "calculated_at"} <= set(data)
    assert isinstance(data["score"], int) and 0 <= data["score"] <= 100
    assert data["level"] in (
        ts_config.LEVEL_LOW,
        ts_config.LEVEL_MEDIUM,
        ts_config.LEVEL_HIGH,
    )
    assert data["calculated_at"]

    signals = {reason["signal"] for reason in data["reasons"]}
    assert signals == {
        ts_config.SIGNAL_COMPANY_VERIFIED,
        ts_config.SIGNAL_COMPANY_DOMAIN_MATCH,
        ts_config.SIGNAL_VERIFICATION_STATUS,
        ts_config.SIGNAL_NO_EXACT_DUPLICATE,
        ts_config.SIGNAL_ORIGINAL_UNCHANGED,
        ts_config.SIGNAL_NO_FRAUD_SIGNAL,
        ts_config.SIGNAL_DETAILS_COMPLETE,
    }
    for reason in data["reasons"]:
        assert set(reason) == {"signal", "points", "explanation"}
        assert isinstance(reason["points"], int)
        assert reason["explanation"]


# --------------------------------------------------------------------------- #
# Signal: company verified by admin (+25)
# --------------------------------------------------------------------------- #
def test_company_verified_signal_awards_points(client):
    token = register_candidate(client)
    offer = upload_ok(client, token)
    register_member(client, HR, "hr", ACME)
    company = activate_member(HR)
    link_company(offer["id"], company)

    result = ts_service.compute_trust_score(offer_obj(offer["id"]))
    assert points_by_signal(result)[ts_config.SIGNAL_COMPANY_VERIFIED] == 25


def test_company_not_verified_signal_scores_zero(client):
    token = register_candidate(client)
    offer = upload_ok(client, token)
    register_member(client, HR, "hr", ACME)  # company stays "pending"
    company = user_for(HR).hr_profile.company
    link_company(offer["id"], company)

    result = ts_service.compute_trust_score(offer_obj(offer["id"]))
    assert points_by_signal(result)[ts_config.SIGNAL_COMPANY_VERIFIED] == 0


# --------------------------------------------------------------------------- #
# Signal: company email domain matches the registered domain (+15)
# --------------------------------------------------------------------------- #
def test_company_domain_match_signal_awards_points(client):
    token = register_candidate(client)
    offer = upload_ok(client, token)
    register_member(client, HR, "hr", ACME)
    company = activate_member(HR)
    # The representative's mailbox is on the company's own domain.
    link_company(offer["id"], company, issued_by_email=HR)

    result = ts_service.compute_trust_score(offer_obj(offer["id"]))
    assert points_by_signal(result)[ts_config.SIGNAL_COMPANY_DOMAIN_MATCH] == 15


def test_company_domain_mismatch_scores_zero(client):
    token = register_candidate(client)
    offer = upload_ok(client, token)
    register_member(client, HR, "hr", ACME)
    company = activate_member(HR)
    # The representative's mailbox is on a different domain (example.com).
    link_company(offer["id"], company, issued_by_email=CAND)

    result = ts_service.compute_trust_score(offer_obj(offer["id"]))
    assert points_by_signal(result)[ts_config.SIGNAL_COMPANY_DOMAIN_MATCH] == 0


def test_company_domain_match_scores_zero_without_a_company(client):
    token = register_candidate(client)
    offer = upload_ok(client, token)

    result = ts_service.compute_trust_score(offer_obj(offer["id"]))
    assert points_by_signal(result)[ts_config.SIGNAL_COMPANY_DOMAIN_MATCH] == 0


# --------------------------------------------------------------------------- #
# Signal: verification status (Verified +25 / Pending 0 / Rejected -30 / Expired -10)
# --------------------------------------------------------------------------- #
def test_verification_status_pending_scores_zero(client):
    token = register_candidate(client)
    offer = upload_ok(client, token)

    result = ts_service.compute_trust_score(offer_obj(offer["id"]))
    assert points_by_signal(result)[ts_config.SIGNAL_VERIFICATION_STATUS] == 0


def test_verification_status_verified_scores_positive(client):
    cand = register_candidate(client)
    offer = upload_ok(client, cand)
    hr = register_member(client, HR, "hr", ACME)
    activate_member(HR)
    admin = as_admin(client)

    confirm(client, hr, offer["id"], result="confirmed", note="we sent it")
    assert decide(
        client, admin, offer["id"], decision="verify", note="issuer confirmed"
    ).status_code == 200

    result = ts_service.compute_trust_score(offer_obj(offer["id"]))
    assert points_by_signal(result)[ts_config.SIGNAL_VERIFICATION_STATUS] == 25


def test_verification_status_rejected_scores_negative(client):
    cand = register_candidate(client)
    offer = upload_ok(client, cand)
    admin = as_admin(client)

    assert decide(
        client, admin, offer["id"], decision="reject", note="forged letter"
    ).status_code == 200

    result = ts_service.compute_trust_score(offer_obj(offer["id"]))
    assert points_by_signal(result)[ts_config.SIGNAL_VERIFICATION_STATUS] == -30


def test_verification_status_expired_scores_negative(client):
    cand = register_candidate(client)
    offer = upload_ok(client, cand)
    stored = offer_obj(offer["id"])
    stored.created_at = datetime.now(timezone.utc) - timedelta(days=10)
    db.session.commit()

    assert verification_service.expire_stale_offers(older_than_days=0) == 1

    result = ts_service.compute_trust_score(offer_obj(offer["id"]))
    assert points_by_signal(result)[ts_config.SIGNAL_VERIFICATION_STATUS] == -10


# --------------------------------------------------------------------------- #
# Signal: no exact duplicate hash conflict (+10 / 0 when a duplicate exists)
# --------------------------------------------------------------------------- #
def test_no_exact_duplicate_awards_points_for_a_unique_document(client):
    token = register_candidate(client)
    offer = upload_ok(client, token, content=PDF_BYTES)

    result = ts_service.compute_trust_score(offer_obj(offer["id"]))
    assert points_by_signal(result)[ts_config.SIGNAL_NO_EXACT_DUPLICATE] == 10


def test_no_exact_duplicate_scores_zero_when_a_duplicate_exists(client):
    token = register_candidate(client)
    upload_ok(client, token, content=PDF_BYTES)
    second = upload_ok(client, token, content=PDF_BYTES)

    result = ts_service.compute_trust_score(offer_obj(second["id"]))
    assert points_by_signal(result)[ts_config.SIGNAL_NO_EXACT_DUPLICATE] == 0


# --------------------------------------------------------------------------- #
# Signal: original comparison unchanged (+10 / -25 when modified)
# --------------------------------------------------------------------------- #
def test_original_unchanged_awards_points_for_an_intact_document(client):
    token = register_candidate(client)
    offer = upload_ok(client, token)

    result = ts_service.compute_trust_score(offer_obj(offer["id"]))
    assert points_by_signal(result)[ts_config.SIGNAL_ORIGINAL_UNCHANGED] == 10


def test_original_unchanged_is_negative_when_the_document_was_modified(client, app):
    token = register_candidate(client)
    offer = upload_ok(client, token)
    stored = offer_obj(offer["id"])
    path = Path(app.config["DOCUMENT_STORAGE_ROOT"]) / stored.storage_key
    path.write_bytes(b"%PDF-1.7\ntampered\n%%EOF\n")

    result = ts_service.compute_trust_score(offer_obj(offer["id"]))
    assert points_by_signal(result)[ts_config.SIGNAL_ORIGINAL_UNCHANGED] == -25


# --------------------------------------------------------------------------- #
# Signal: no open/confirmed fraud reports (+10 / 0 open / -40 blacklist)
# --------------------------------------------------------------------------- #
def test_no_fraud_signal_awards_points_when_clean(client):
    token = register_candidate(client)
    offer = upload_ok(client, token)

    result = ts_service.compute_trust_score(offer_obj(offer["id"]))
    assert points_by_signal(result)[ts_config.SIGNAL_NO_FRAUD_SIGNAL] == 10


def test_no_fraud_signal_scores_zero_with_an_open_report(client):
    token = register_candidate(client)
    offer = upload_ok(client, token)
    report = FraudReport(
        reporter_id=user_for(CAND).id,
        target_type="offer",
        target_id=offer["id"],
        category="forged_document",
        narrative="This offer looks forged.",
        status="submitted",
    )
    db.session.add(report)
    db.session.commit()

    result = ts_service.compute_trust_score(offer_obj(offer["id"]))
    assert points_by_signal(result)[ts_config.SIGNAL_NO_FRAUD_SIGNAL] == 0


def test_no_fraud_signal_is_negative_with_a_confirmed_blacklist(client):
    token = register_candidate(client)
    offer = upload_ok(client, token)
    stored = offer_obj(offer["id"])
    reporter = user_for(CAND)
    report = FraudReport(
        reporter_id=reporter.id,
        target_type="document_hash",
        target_id=stored.sha256,
        category="duplicate_abuse",
        narrative="Abusive duplicate.",
        status="substantiated",
    )
    db.session.add(report)
    db.session.flush()
    db.session.add(
        BlacklistRecord(
            fraud_report_id=report.id,
            subject_type="document_hash",
            subject_ref=stored.sha256,
            reason_code="duplicate_abuse",
            finding="Confirmed after review.",
            decided_by=reporter.id,
        )
    )
    db.session.commit()

    result = ts_service.compute_trust_score(offer_obj(offer["id"]))
    assert points_by_signal(result)[ts_config.SIGNAL_NO_FRAUD_SIGNAL] == -40


# --------------------------------------------------------------------------- #
# Signal: offer details complete (+5 / 0 when incomplete)
# --------------------------------------------------------------------------- #
def test_details_complete_awards_points_when_present(client):
    token = register_candidate(client)
    offer = upload_ok(client, token)

    result = ts_service.compute_trust_score(offer_obj(offer["id"]))
    assert points_by_signal(result)[ts_config.SIGNAL_DETAILS_COMPLETE] == 5


def test_details_complete_scores_zero_when_details_are_missing(client):
    token = register_candidate(client)
    offer = upload_ok(client, token, company=None, issued_on=None, candidate=None)

    result = ts_service.compute_trust_score(offer_obj(offer["id"]))
    assert points_by_signal(result)[ts_config.SIGNAL_DETAILS_COMPLETE] == 0


# --------------------------------------------------------------------------- #
# Clamping and level bands
# --------------------------------------------------------------------------- #
def test_score_is_clamped_to_the_maximum(client):
    token = register_candidate(client)
    offer = upload_ok(client, token)
    heavy = TrustScoreWeights(
        no_exact_duplicate=1000,
        original_unchanged=1000,
        no_fraud_reports=1000,
        details_complete=1000,
    )

    result = ts_service.compute_trust_score(offer_obj(offer["id"]), weights=heavy)
    assert result["score"] == 100


def test_score_is_clamped_to_the_minimum(client):
    token = register_candidate(client)
    offer = upload_ok(client, token)
    heavy = TrustScoreWeights(
        no_exact_duplicate=-1000,
        original_unchanged=-1000,
        no_fraud_reports=-1000,
        details_complete=-1000,
    )

    result = ts_service.compute_trust_score(offer_obj(offer["id"]), weights=heavy)
    assert result["score"] == 0


def test_level_is_low_for_an_untrusted_offer(client):
    token = register_candidate(client)
    offer = upload_ok(client, token)

    data = get_score(client, token, offer["id"]).get_json()["data"]
    # 0 + 0 + 0 + 10 + 10 + 10 + 5
    assert data["score"] == 35
    assert data["level"] == ts_config.LEVEL_LOW


def test_level_is_medium_for_a_partially_trusted_offer(client):
    token = register_candidate(client)
    offer = upload_ok(client, token)
    register_member(client, HR, "hr", ACME)
    company = activate_member(HR)
    link_company(offer["id"], company)  # approved company, no representative

    result = ts_service.compute_trust_score(offer_obj(offer["id"]))
    # 25 (company) + 0 (domain) + 0 (pending) + 10 + 10 + 10 + 5
    assert result["score"] == 60
    assert result["level"] == ts_config.LEVEL_MEDIUM


def test_level_is_high_for_a_fully_trusted_offer(client):
    cand = register_candidate(client)
    offer = upload_ok(client, cand)
    hr = register_member(client, HR, "hr", ACME)
    company = activate_member(HR)
    link_company(offer["id"], company, issued_by_email=HR)
    admin = as_admin(client)

    confirm(client, hr, offer["id"], result="confirmed", note="we sent it")
    decide(client, admin, offer["id"], decision="verify", note="issuer confirmed")

    data = get_score(client, cand, offer["id"]).get_json()["data"]
    # 25 + 15 + 25 + 10 + 10 + 10 + 5
    assert data["score"] == 100
    assert data["level"] == ts_config.LEVEL_HIGH


# --------------------------------------------------------------------------- #
# Hard rules: indicator only
# --------------------------------------------------------------------------- #
def test_a_low_score_never_auto_rejects_or_blacklists(client):
    token = register_candidate(client)
    offer = upload_ok(client, token)

    data = get_score(client, token, offer["id"]).get_json()["data"]
    assert data["level"] == ts_config.LEVEL_LOW

    stored = offer_obj(offer["id"])
    assert verification_engine.verification_status(stored) == "Pending Verification"
    assert db.session.scalar(db.select(db.func.count()).select_from(BlacklistRecord)) == 0


def test_the_response_never_includes_compensation_data(client):
    token = register_candidate(client)
    offer = upload_ok(client, token)
    stored = offer_obj(offer["id"])
    stored.currency = "USD"
    stored.base_amount = 987654
    stored.pay_period = "annual"
    db.session.commit()

    body = get_score(client, token, offer["id"]).get_data(as_text=True)
    assert "987654" not in body
    assert "base_amount" not in body


# --------------------------------------------------------------------------- #
# History table and recalculation
# --------------------------------------------------------------------------- #
def test_ingest_stores_a_baseline_history_row(client):
    token = register_candidate(client)
    offer = upload_ok(client, token)

    rows = history_rows(offer["id"])
    assert len(rows) == 1
    assert rows[0].score == 35
    assert rows[0].level == ts_config.LEVEL_LOW
    assert isinstance(rows[0].reasons, list) and rows[0].reasons
    assert rows[0].pipeline_version == ts_config.PIPELINE_VERSION


def test_recalculate_endpoint_appends_a_new_history_row(client):
    token = register_candidate(client)
    offer = upload_ok(client, token)
    before = history_rows(offer["id"])

    resp = post_recalc(client, token, offer["id"])
    assert resp.status_code == 200, resp.get_json()
    data = resp.get_json()["data"]

    after = history_rows(offer["id"])
    assert len(after) == len(before) + 1
    assert after[-1].score == data["score"]
    assert after[-1].level == data["level"]


def test_a_verification_decision_automatically_recalculates_the_score(client):
    cand = register_candidate(client)
    offer = upload_ok(client, cand)
    admin = as_admin(client)

    before = history_rows(offer["id"])
    assert len(before) == 1  # the ingest baseline

    assert decide(
        client, admin, offer["id"], decision="reject", note="forged letter"
    ).status_code == 200

    after = history_rows(offer["id"])
    assert len(after) == 2  # recalculation appended a fresh row
    assert after[-1].score < before[-1].score  # rejection lowers the score


# --------------------------------------------------------------------------- #
# Extensibility (the future AI-signal hook)
# --------------------------------------------------------------------------- #
def test_register_signal_provider_extends_the_scoring(client):
    token = register_candidate(client)
    offer = upload_ok(client, token)
    stored = offer_obj(offer["id"])
    before_score = ts_service.compute_trust_score(stored)["score"]
    before_count = len(ts_service.available_providers())

    def ai_signal(o, weights):
        return {
            "signal": "ai_analysis",
            "points": 7,
            "explanation": "Placeholder for a future AI/LLM signal.",
        }

    ts_service.register_signal_provider(ai_signal)
    try:
        result = ts_service.compute_trust_score(stored)
        assert points_by_signal(result)["ai_analysis"] == 7
        assert result["score"] == before_score + 7
        assert len(ts_service.available_providers()) == before_count + 1
    finally:
        ts_service._EXTRA_PROVIDERS.clear()


# --------------------------------------------------------------------------- #
# Access control
# --------------------------------------------------------------------------- #
def test_trust_score_is_hidden_from_a_non_owner(client):
    owner = register_candidate(client, CAND)
    offer = upload_ok(client, owner)
    intruder = register_candidate(client, OTHER)

    resp = get_score(client, intruder, offer["id"])
    assert resp.status_code == 404
    assert resp.get_json()["error"]["code"] == "not_found"


def test_an_administrator_can_read_any_trust_score(client):
    owner = register_candidate(client, CAND)
    offer = upload_ok(client, owner)
    admin = as_admin(client)

    assert get_score(client, admin, offer["id"]).status_code == 200


def test_unknown_offer_returns_not_found(client):
    token = register_candidate(client)

    resp = get_score(client, token, uuid.uuid4())
    assert resp.status_code == 404
