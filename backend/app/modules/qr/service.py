"""QR-based offer verification service.

A *verified* offer can be given an unguessable verification token
(``secrets.token_urlsafe``). The QR image encodes only
``<FRONTEND_URL>/verify/<token>`` - never any offer data. Scanning the link hits
the public endpoint, which resolves the token and returns a small, non-sensitive
payload; every scan is recorded (timestamp, hashed IP, result).

Hard rules honoured here:

* The QR/token never carries offer data; the payload is only the frontend URL
  plus the random token.
* The public payload never includes CTC, candidate personal details or document
  paths - only company name, job role, verification status, trust-score level and
  the verification timestamp.
* An invalid, expired or revoked token yields one uniform safe message so the
  endpoint cannot be used to probe token state.
* Raw client IPs are never stored; only a salted SHA-256 digest is.
"""

from __future__ import annotations

import hashlib
import io
import secrets
from datetime import datetime, timedelta
from typing import Any

import qrcode
from flask import current_app, has_request_context, request

from app.extensions import db
from app.models.identity import Company, User
from app.models.offers import Offer, OfferVerification
from app.models.qr import (
    SCAN_RESULTS,
    TOKEN_STATUS_ACTIVE,
    TOKEN_STATUS_EXPIRED,
    TOKEN_STATUS_INVALID,
    TOKEN_STATUS_REVOKED,
    OfferQRToken,
    QRScanLog,
)
from app.modules._time import utc_now
from app.modules.qr import config as qr_config
from app.modules.trust_score import service as trust_score_service
from app.modules.verification import engine as verification_engine
from app.modules.verification import service as verification_service

__all__ = [
    "SCAN_RESULTS",
    "TOKEN_STATUS_ACTIVE",
    "TOKEN_STATUS_EXPIRED",
    "TOKEN_STATUS_INVALID",
    "TOKEN_STATUS_REVOKED",
    "active_token",
    "client_ip_hash",
    "generate_token",
    "log_scan",
    "public_payload",
    "qr_png",
    "resolve",
    "revoke_token",
    "serialize_token",
    "token_status",
    "verify_url",
]


# --------------------------------------------------------------------------- #
# Small helpers
# --------------------------------------------------------------------------- #
def _config_int(key: str, default: int) -> int:
    """Return an integer app-config value, falling back to the module default."""
    return int(current_app.config.get(key, default))


def frontend_url() -> str:
    """Return the configured frontend base URL without a trailing slash."""
    return str(current_app.config["FRONTEND_URL"]).rstrip("/")


def client_ip() -> str | None:
    """Return the scanning client's address, or ``None`` outside a request."""
    if not has_request_context():
        return None
    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        return forwarded.split(",")[0].strip() or None
    return request.remote_addr


def client_ip_hash(ip: str | None = None) -> str | None:
    """Return the salted SHA-256 digest of the client IP; never the raw IP."""
    address = ip if ip is not None else client_ip()
    if not address:
        return None
    salt = (
        current_app.config.get("QR_IP_HASH_SALT")
        or current_app.config.get("SECRET_KEY")
        or ""
    )
    return hashlib.sha256(f"{salt}:{address}".encode()).hexdigest()


def token_status(row: OfferQRToken, *, now: datetime | None = None) -> str:
    """Return the token's current state: ``active``, ``revoked`` or ``expired``."""
    moment = now or utc_now()
    if row.revoked_at is not None:
        return TOKEN_STATUS_REVOKED
    if row.expires_at is not None and row.expires_at <= moment:
        return TOKEN_STATUS_EXPIRED
    return TOKEN_STATUS_ACTIVE


# --------------------------------------------------------------------------- #
# Token lifecycle
# --------------------------------------------------------------------------- #
def _new_token() -> str:
    """Generate an unguessable URL-safe token of the configured size."""
    return secrets.token_urlsafe(_config_int("QR_TOKEN_BYTES", qr_config.TOKEN_BYTES))


def generate_token(offer: Offer, *, actor: User | None = None) -> OfferQRToken:
    """Mint a fresh verification token for ``offer`` and store it.

    Any still-active token for the offer is revoked first, so exactly one QR
    code is live at a time (the previous printed code stops working).
    """
    _revoke_active_tokens(offer, actor=actor, commit=False)

    ttl_days = _config_int("QR_TOKEN_TTL_DAYS", qr_config.TOKEN_TTL_DAYS)
    expires_at = utc_now() + timedelta(days=ttl_days) if ttl_days > 0 else None
    row = OfferQRToken(
        offer_id=offer.id,
        token=_new_token(),
        created_by_user_id=getattr(actor, "id", None),
        expires_at=expires_at,
    )
    db.session.add(row)
    db.session.commit()
    return row


def active_token(offer: Offer) -> OfferQRToken | None:
    """Return the offer's current usable token, or ``None`` when there is none."""
    rows = (
        db.session.execute(
            db.select(OfferQRToken)
            .where(
                OfferQRToken.offer_id == offer.id,
                OfferQRToken.revoked_at.is_(None),
            )
            .order_by(
                OfferQRToken.created_at.desc(), OfferQRToken.id.desc()
            )
        )
        .scalars()
        .all()
    )
    moment = utc_now()
    for row in rows:
        if row.expires_at is None or row.expires_at > moment:
            return row
    return None


def _revoke_active_tokens(
    offer: Offer, *, actor: User | None = None, commit: bool = True
) -> int:
    """Revoke every unrevoked token of the offer and return how many there were."""
    count = 0
    for row in (
        db.session.execute(
            db.select(OfferQRToken).where(
                OfferQRToken.offer_id == offer.id,
                OfferQRToken.revoked_at.is_(None),
            )
        )
        .scalars()
        .all()
    ):
        row.revoked_at = utc_now()
        row.revoked_by_user_id = getattr(actor, "id", None)
        count += 1
    if commit:
        db.session.commit()
    return count


def revoke_token(row: OfferQRToken, *, actor: User | None = None) -> OfferQRToken:
    """Revoke a single token so its QR stops verifying."""
    if row.revoked_at is None:
        row.revoked_at = utc_now()
        row.revoked_by_user_id = getattr(actor, "id", None)
        db.session.commit()
    return row


def resolve(raw_token: str) -> OfferQRToken | None:
    """Find the token row for a scanned token, or ``None`` when unknown."""
    if not isinstance(raw_token, str) or not raw_token:
        return None
    return db.session.execute(
        db.select(OfferQRToken).where(OfferQRToken.token == raw_token)
    ).scalar_one_or_none()


# --------------------------------------------------------------------------- #
# QR rendering
# --------------------------------------------------------------------------- #
def verify_url(raw_token: str) -> str:
    """Return the public verify URL, the only thing encoded in the QR."""
    return f"{frontend_url()}/verify/{raw_token}"


def qr_png(raw_token: str) -> bytes:
    """Render the QR image (PNG bytes) for the given raw token."""
    image = qrcode.make(verify_url(raw_token))
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()


# --------------------------------------------------------------------------- #
# Scan logging
# --------------------------------------------------------------------------- #
def log_scan(
    result: str,
    *,
    token_hash: str | None = None,
    qr_token: OfferQRToken | None = None,
    offer: Offer | None = None,
) -> QRScanLog:
    """Append one scan row. ``result`` is one of :data:`SCAN_RESULTS`."""
    if result not in SCAN_RESULTS:
        raise ValueError(f"Unknown scan result: {result!r}")
    offer_id = (
        offer.id
        if offer is not None
        else (qr_token.offer_id if qr_token is not None else None)
    )
    row = QRScanLog(
        qr_token_id=qr_token.id if qr_token is not None else None,
        offer_id=offer_id,
        token_hash=token_hash,
        result=result,
        ip_hash=client_ip_hash(),
    )
    db.session.add(row)
    db.session.commit()
    return row


# --------------------------------------------------------------------------- #
# Serialization
# --------------------------------------------------------------------------- #
def serialize_token(row: OfferQRToken, *, include_token: bool = True) -> dict[str, Any]:
    """Serialize a token for its owner or an admin, including the raw token and URL."""
    data = {
        "offer_id": str(row.offer_id),
        "token_status": token_status(row),
        "expires_at": row.expires_at.isoformat() if row.expires_at else None,
        "revoked_at": row.revoked_at.isoformat() if row.revoked_at else None,
        "verify_url": verify_url(row.token),
        "image_url": f"/api/qr/{row.offer_id}/image",
    }
    if include_token:
        data["token"] = row.token
    return data


def _verified_at(offer: Offer) -> datetime | None:
    """Return when the offer last reached the ``Verified`` state, or ``None``."""
    return db.session.execute(
        db.select(OfferVerification.created_at)
        .where(
            OfferVerification.offer_id == offer.id,
            OfferVerification.status == verification_service.VERIFIED,
        )
        .order_by(
            OfferVerification.created_at.desc(), OfferVerification.id.desc()
        )
        .limit(1)
    ).scalar_one_or_none()


def _trust_score_level(offer: Offer) -> str:
    """Return the offer's stored trust-score level, computed read-only if absent."""
    row = trust_score_service.latest_trust_score(offer)
    if row is not None:
        return row.level
    return trust_score_service.compute_trust_score(offer)["level"]


def public_payload(offer: Offer) -> dict[str, Any]:
    """Return the limited, non-sensitive payload shown on the public verify page.

    Deliberately excludes CTC, candidate personal details and document paths.
    """
    company = db.session.get(Company, offer.company_id) if offer.company_id else None
    if company is not None:
        company_name = company.display_name or company.legal_name
    else:
        company_name = offer.declared_company_name
    verified_at = _verified_at(offer)
    return {
        "verified": True,
        "company_name": company_name,
        "job_role": offer.role_title,
        "verification_status": verification_engine.verification_status(offer),
        "trust_score_level": _trust_score_level(offer),
        "verified_at": verified_at.isoformat() if verified_at is not None else None,
        "token_status": TOKEN_STATUS_ACTIVE,
    }


def safe_payload(message: str | None = None) -> dict[str, Any]:
    """Return the uniform, non-disclosing payload for an unusable token."""
    return {
        "verified": False,
        "token_status": TOKEN_STATUS_INVALID,
        "message": message or qr_config.PUBLIC_SAFE_MESSAGE,
    }
