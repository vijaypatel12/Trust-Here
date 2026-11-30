"""Operator CLI commands for OfferTrust.

These are the only sanctioned ways to provision privileged accounts and demo
data. Administrators are deliberately *never* creatable through the public
registration endpoint, so they are created here instead.
"""

import click
from flask import Flask
from flask.cli import with_appcontext

from app.extensions import db
from app.models.identity import CandidateProfile, Company, HRProfile, User

# Matches the demo credentials shown on the login page.
DEMO_PASSWORD = "DemoPass@123"
DEMO_COMPANY_DOMAIN = "demo.com"
DEMO_COMPANY_NAME = "TechCorp Inc."


def _find_user(email: str) -> User | None:
    """Return the user with exactly this email address, or ``None``."""
    return db.session.execute(
        db.select(User).where(User.email == email)
    ).scalar_one_or_none()


def _get_or_create_user(email: str, role: str, status: str) -> User:
    """Return the existing user for ``email`` or create one with the demo password."""
    user = _find_user(email)
    if user is not None:
        return user
    user = User(email=email, role=role, status=status)
    user.set_password(DEMO_PASSWORD)
    db.session.add(user)
    db.session.flush()
    return user


@click.command("create-admin")
@click.option("--email", required=True, help="Administrator email address.")
@click.option(
    "--password",
    required=True,
    prompt=True,
    hide_input=True,
    confirmation_prompt=True,
    help="Administrator password (12-128 characters).",
)
@with_appcontext
def create_admin(email: str, password: str) -> None:
    """Provision an active administrator account."""
    email = email.strip().lower()
    if _find_user(email) is not None:
        raise click.ClickException(f"A user with email {email!r} already exists.")

    user = User(email=email, role="administrator", status="active")
    user.set_password(password)
    db.session.add(user)
    db.session.commit()
    click.echo(f"Administrator created: {email}")


@click.command("seed-demo")
@with_appcontext
def seed_demo() -> None:
    """Create the demo accounts advertised on the login page (idempotent)."""
    # Candidate (active immediately, owns the demo company record).
    candidate = _get_or_create_user("candidate@demo.com", "candidate", "active")
    db.session.flush()
    if candidate.candidate_profile is None:
        db.session.add(
            CandidateProfile(user_id=candidate.id, full_name="Priya Sharma")
        )

    # Shared approved company for the HR and Company demo accounts.
    company = db.session.execute(
        db.select(Company).where(Company.email_domain == DEMO_COMPANY_DOMAIN)
    ).scalar_one_or_none()
    if company is None:
        company = Company(
            legal_name=DEMO_COMPANY_NAME,
            display_name=DEMO_COMPANY_NAME,
            email_domain=DEMO_COMPANY_DOMAIN,
            status="approved",
            created_by=candidate.id,
        )
        db.session.add(company)
        db.session.flush()

    # HR professional (active so the role actions are reachable).
    hr = _get_or_create_user("hr@demo.com", "hr", "active")
    db.session.flush()
    if hr.hr_profile is None:
        db.session.add(
            HRProfile(
                user_id=hr.id,
                company_id=company.id,
                member_role="hr",
                full_name="Rahul Mehta",
                job_title="Lead Talent Acquisition",
                status="active",
            )
        )

    # Company admin (active).
    company_admin = _get_or_create_user("company@demo.com", "company_admin", "active")
    db.session.flush()
    if company_admin.hr_profile is None:
        db.session.add(
            HRProfile(
                user_id=company_admin.id,
                company_id=company.id,
                member_role="company_admin",
                full_name="TechCorp Inc.",
                job_title="Company Administrator",
                status="active",
            )
        )

    # Platform administrator.
    _get_or_create_user("admin@demo.com", "administrator", "active")

    db.session.commit()
    click.echo(f"Demo accounts ready (password: {DEMO_PASSWORD}):")
    for email, role in (
        ("candidate@demo.com", "candidate"),
        ("hr@demo.com", "hr"),
        ("company@demo.com", "company (company_admin)"),
        ("admin@demo.com", "administrator"),
    ):
        click.echo(f"  - {email}  [{role}]")


def register_cli(app: Flask) -> None:
    """Attach the operator commands to the application's ``flask`` CLI group."""
    app.cli.add_command(create_admin)
    app.cli.add_command(seed_demo)
