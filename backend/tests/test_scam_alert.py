"""Unit and API tests for the Recruitment Scam Alert analyzer.

The analyzer tests are pure: they check which rule signals fire for a scam-style
message versus a genuine offer, and that the wording stays an *alert* (it never
declares a message to be a scam). The API test covers authentication and the
response contract of ``POST /api/scam-alert/analyze``.
"""

from __future__ import annotations

from app.services.scam_alert import analyze_text
from tests.helpers import bearer, register_candidate

CAND = "scam_cand@example.com"


def test_scam_message_triggers_high_risk_signals_with_alert_wording():
    scam_msg = (
        "Congratulation you are select for Data Entry Intern! "
        "Company Name: Google India Pvt Ltd. "
        "Contact HR at hr.google.hiring@gmail.com. "
        "No interview required, direct selection with 45 LPA salary. "
        "Please pay registration fee of Rs. 2500 within 24 hours (limited seats). "
        "Share your Aadhaar, PAN card, and OTP on WhatsApp only immedietly."
    )
    res = analyze_text(scam_msg)

    assert res["risk_level"] == "high"
    assert len(res["signals_found"]) >= 5
    rules = {s["rule"] for s in res["signals_found"]}
    assert "fee_or_deposit_request" in rules
    assert "free_email_hr_claim" in rules
    assert "urgency_or_pressure" in rules
    assert "no_interview_selection" in rules
    assert "sensitive_kyc_or_otp_request" in rules
    assert "off_platform_messaging_only" in rules
    assert "unrealistic_salary" in rules
    assert "Suspicious signals found" in res["summary"]
    assert "this is a scam" not in res["summary"].lower()
    assert "this is a scam" not in res["disclaimer"].lower()
    assert res["stored"] is False


def test_genuine_offer_is_low_risk_and_not_flagged():
    genuine_offer = (
        "Company Name: TechCorp India Pvt Ltd\n"
        "Candidate Name: Priya Sharma\n"
        "Job Role: Software Development Engineer II\n"
        "Following your technical interviews, we are pleased to offer you "
        "employment at TechCorp India Pvt Ltd with an Annual CTC of INR 18,00,000. "
        "For questions, contact careers@techcorp.example.\n"
        "Joining Date: 2027-01-15"
    )
    res = analyze_text(genuine_offer)

    assert res["risk_level"] == "low"
    assert res["signals_found"] == []
    assert res["summary"] == "No suspicious signals found."
    assert len(res["safety_tips"]) >= 1


def test_scam_alert_api_requires_jwt_and_returns_analysis(client):
    # Unauthenticated -> 401
    unauth = client.post("/api/scam-alert/analyze", json={"text": "Pay registration fee"})
    assert unauth.status_code == 401

    token = register_candidate(client, CAND, display_name="Candidate")

    resp = client.post(
        "/api/scam-alert/analyze",
        headers=bearer(token),
        json={"text": "Pay security deposit of Rs. 3000 within 24 hours to hr@yahoo.com"},
    )
    assert resp.status_code == 200
    data = resp.get_json()["data"]
    assert data["risk_level"] in {"medium", "high"}
    assert len(data["signals_found"]) >= 2
    assert data["stored"] is False
