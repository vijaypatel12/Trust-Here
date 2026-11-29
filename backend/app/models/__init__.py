"""Database models package exporting all ORM model classes.

Exported models:
    - AuditLog
    - BlacklistAppeal
    - BlacklistRecord
    - CandidatePrivacySetting
    - CandidateProfile
    - Company
    - ConsentRequest
    - Evidence
    - FraudInvestigationEvent
    - FraudReport
    - HRProfile
    - IssuerConfirmation
    - Notification
    - Offer
    - OfferExtraction
    - OfferQRToken
    - OfferVerification
    - PrivacyAccessLog
    - PrivacyGrant
    - QRScanLog
    - RefreshToken
    - TokenBlocklist
    - TrustScoreHistory
    - User
    - VerificationDecision
    - VerificationSignal
    - VerificationSubmission
"""

from app.models.audit import AuditLog, Notification
from app.models.consent import ConsentRequest
from app.models.extraction import OfferExtraction, VerificationSubmission
from app.models.fraud import (
    BlacklistAppeal,
    BlacklistRecord,
    Evidence,
    FraudInvestigationEvent,
    FraudReport,
)
from app.models.identity import CandidateProfile, Company, HRProfile, User
from app.models.offers import Offer, OfferVerification
from app.models.privacy import (
    CandidatePrivacySetting,
    PrivacyAccessLog,
    PrivacyGrant,
)
from app.models.qr import OfferQRToken, QRScanLog
from app.models.tokens import RefreshToken, TokenBlocklist
from app.models.trust_score import TrustScoreHistory
from app.models.verification import (
    IssuerConfirmation,
    VerificationDecision,
    VerificationSignal,
)

__all__ = [
    "AuditLog",
    "BlacklistAppeal",
    "BlacklistRecord",
    "CandidatePrivacySetting",
    "CandidateProfile",
    "Company",
    "ConsentRequest",
    "Evidence",
    "FraudInvestigationEvent",
    "FraudReport",
    "HRProfile",
    "IssuerConfirmation",
    "Notification",
    "Offer",
    "OfferExtraction",
    "OfferQRToken",
    "OfferVerification",
    "PrivacyAccessLog",
    "PrivacyGrant",
    "QRScanLog",
    "RefreshToken",
    "TokenBlocklist",
    "TrustScoreHistory",
    "User",
    "VerificationDecision",
    "VerificationSignal",
    "VerificationSubmission",
]
