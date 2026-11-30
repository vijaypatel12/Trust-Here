"""Shared building blocks for the API test modules.

Every end-to-end module needs the same handful of steps: register an account,
promote or activate it directly in the database (those transitions have no
public endpoint), upload an offer and call the verification endpoints. They live
here once so each test file only keeps the helpers specific to its feature.

These are plain functions rather than fixtures on purpose: tests call them with
explicit arguments (which account, which company, which document), and that
reads better at the call site than fixture indirection.
"""

from __future__ import annotations

import io

from app.extensions import db
from app.models.identity import Company, User

PASSWORD = "StrongPassw0rd!"
ADMIN_EMAIL = "admin@example.com"

# The smallest byte string the upload validator accepts as a PDF.
PDF_BYTES = b"%PDF-1.7\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n"


def bearer(token: str) -> dict[str, str]:
    """Return the ``Authorization`` header for an access token."""
    return {"Authorization": f"Bearer {token}"}


# --------------------------------------------------------------------------- #
# Accounts
# --------------------------------------------------------------------------- #
def register_user(client, **body) -> dict:
    """Register an account with the shared password and return the response data.

    ``body`` is the registration payload minus the password. Registration must
    succeed; the returned dict holds ``access_token`` and ``user``.
    """
    resp = client.post("/api/v1/auth/register", json={"password": PASSWORD, **body})
    assert resp.status_code == 201, resp.get_json()
    return resp.get_json()["data"]


def register_candidate(client, email: str, *, display_name: str = "Test Candidate") -> str:
    """Register a candidate and return their access token."""
    data = register_user(client, email=email, role="candidate", display_name=display_name)
    return data["access_token"]


def register_member(
    client,
    email: str,
    role: str,
    company: tuple[str, str],
    *,
    display_name: str = "Company Rep",
) -> str:
    """Register a company member (``hr`` or ``company_admin``) and return their token.

    ``company`` is ``(legal_name, email_domain)``. The membership starts out
    pending; call :func:`activate_member` to approve it.
    """
    legal_name, domain = company
    data = register_user(
        client,
        email=email,
        role=role,
        display_name=display_name,
        company_legal_name=legal_name,
        company_domain=domain,
    )
    return data["access_token"]


def user_by_email(email: str) -> User:
    """Load the single user registered with ``email``."""
    return db.session.execute(db.select(User).where(User.email == email)).scalar_one()


def set_role(email: str, role: str) -> None:
    """Change a user's role directly in the database."""
    user_by_email(email).role = role
    db.session.commit()


def register_admin(client, email: str = ADMIN_EMAIL) -> str:
    """Create an administrator and return their access token.

    Administrators cannot self-register, so a candidate is registered and then
    promoted in the database.
    """
    token = register_candidate(client, email)
    set_role(email, "administrator")
    return token


def activate_member(email: str) -> Company:
    """Approve the member's company and activate the membership and account."""
    user = user_by_email(email)
    user.status = "active"
    profile = user.hr_profile
    profile.status = "active"
    profile.company.status = "approved"
    db.session.commit()
    return profile.company


# --------------------------------------------------------------------------- #
# Offers and verification
# --------------------------------------------------------------------------- #
def upload_offer(
    client,
    token: str,
    *,
    content: bytes = PDF_BYTES,
    role_title: str = "Analyst",
    company: str | None = "Acme Corporation",
    candidate: str | None = "Jane Doe",
    issued_on: str | None = "2026-11-01",
):
    """Upload an offer with declared metadata and return the raw response.

    Pass ``None`` for ``company``, ``candidate`` or ``issued_on`` to leave that
    form field out entirely.
    """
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


def upload_offer_ok(client, token: str, **kwargs) -> dict:
    """Upload an offer via :func:`upload_offer`, require success, return its data."""
    resp = upload_offer(client, token, **kwargs)
    assert resp.status_code == 202, resp.get_json()
    return resp.get_json()["data"]


def confirm_issuance(client, token: str, offer_id, **body):
    """Post an issuer confirmation for an offer; ``body`` is the JSON payload."""
    return client.post(
        f"/api/v1/offers/{offer_id}/issuer-confirmation",
        headers=bearer(token),
        json=body,
    )


def decide_verification(client, token: str, offer_id, **body):
    """Post a verification decision for an offer; ``body`` is the JSON payload."""
    return client.post(
        f"/api/v1/verification/offers/{offer_id}/decision",
        headers=bearer(token),
        json=body,
    )
