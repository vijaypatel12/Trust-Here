"""Identity models: user accounts, candidate and HR profiles, and companies."""

import uuid
from typing import TYPE_CHECKING

from sqlalchemy import CheckConstraint, ForeignKey, Index, String, text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from werkzeug.security import check_password_hash, generate_password_hash

from app.extensions import db
from app.models.mixins import TimestampMixin, uuid_primary_key

if TYPE_CHECKING:
    from app.models.audit import Notification
    from app.models.offers import Offer

USER_ROLES = ("candidate", "hr", "company_admin", "administrator")
USER_STATUSES = ("active", "pending", "suspended")
COMPANY_STATUSES = ("pending", "approved", "rejected", "suspended")
HR_STATUSES = ("pending", "active", "revoked")
HR_MEMBER_ROLES = ("hr", "company_admin")

PASSWORD_MIN_LENGTH = 12
PASSWORD_MAX_LENGTH = 128


class User(TimestampMixin, db.Model):
    """Login account holding the credential hash, platform role and account status."""

    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint(
            "role IN ('candidate', 'hr', 'company_admin', 'administrator')",
            name="ck_users_role",
        ),
        CheckConstraint(
            "status IN ('active', 'pending', 'suspended')",
            name="ck_users_status",
        ),
        CheckConstraint("email = lower(email)", name="ck_users_email_lowercase"),
        CheckConstraint(
            "length(password_hash) >= 20",
            name="ck_users_password_hash_length",
        ),
    )

    id: Mapped[uuid.UUID] = uuid_primary_key()
    email: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    password_hash: Mapped[str] = mapped_column(String(512), nullable=False)
    role: Mapped[str] = mapped_column(String(32), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="pending")

    candidate_profile: Mapped["CandidateProfile | None"] = relationship(
        back_populates="user",
        uselist=False,
    )
    hr_profile: Mapped["HRProfile | None"] = relationship(
        back_populates="user",
        uselist=False,
        foreign_keys="HRProfile.user_id",
    )
    notifications: Mapped[list["Notification"]] = relationship(
        back_populates="recipient",
        foreign_keys="Notification.user_id",
    )
    offers_as_candidate: Mapped[list["Offer"]] = relationship(
        back_populates="candidate",
        foreign_keys="Offer.candidate_user_id",
    )

    def set_password(self, password: str) -> None:
        """Hash and store ``password``; raise ``ValueError`` if its length is out of bounds."""
        if (
            not isinstance(password, str)
            or not PASSWORD_MIN_LENGTH <= len(password) <= PASSWORD_MAX_LENGTH
        ):
            raise ValueError("Password must be 12 to 128 characters.")
        self.password_hash = generate_password_hash(password)

    def check_password(self, password: str) -> bool:
        """Return whether ``password`` matches the stored hash."""
        return check_password_hash(self.password_hash, password)


class CandidateProfile(TimestampMixin, db.Model):
    """Personal details for a user with the candidate role (one per user)."""

    __tablename__ = "candidate_profiles"

    id: Mapped[uuid.UUID] = uuid_primary_key()
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        unique=True,
    )
    full_name: Mapped[str] = mapped_column(String(200), nullable=False)
    phone: Mapped[str | None] = mapped_column(String(32))

    user: Mapped[User] = relationship(back_populates="candidate_profile")


class Company(TimestampMixin, db.Model):
    """Employer organisation; its email domain is unique among non-rejected companies."""

    __tablename__ = "companies"
    __table_args__ = (
        CheckConstraint(
            "status IN ('pending', 'approved', 'rejected', 'suspended')",
            name="ck_companies_status",
        ),
        CheckConstraint(
            "email_domain = lower(email_domain)",
            name="ck_companies_domain_lowercase",
        ),
        Index(
            "uq_companies_live_domain",
            "email_domain",
            unique=True,
            postgresql_where=text("status <> 'rejected'"),
        ),
    )

    id: Mapped[uuid.UUID] = uuid_primary_key()
    legal_name: Mapped[str] = mapped_column(String(200), nullable=False)
    display_name: Mapped[str] = mapped_column(String(200), nullable=False)
    email_domain: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="pending")
    created_by: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )

    members: Mapped[list["HRProfile"]] = relationship(back_populates="company")
    offers: Mapped[list["Offer"]] = relationship(back_populates="company")


class HRProfile(TimestampMixin, db.Model):
    """Membership linking an HR or company-admin user to exactly one company."""

    __tablename__ = "hr_profiles"
    __table_args__ = (
        CheckConstraint(
            "member_role IN ('hr', 'company_admin')",
            name="ck_hr_profiles_member_role",
        ),
        CheckConstraint(
            "status IN ('pending', 'active', 'revoked')",
            name="ck_hr_profiles_status",
        ),
    )

    id: Mapped[uuid.UUID] = uuid_primary_key()
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        unique=True,
    )
    company_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("companies.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    member_role: Mapped[str] = mapped_column(String(32), nullable=False)
    full_name: Mapped[str] = mapped_column(String(200), nullable=False)
    job_title: Mapped[str | None] = mapped_column(String(120))
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="pending")

    user: Mapped[User] = relationship(
        back_populates="hr_profile",
        foreign_keys=[user_id],
    )
    company: Mapped[Company] = relationship(back_populates="members")
