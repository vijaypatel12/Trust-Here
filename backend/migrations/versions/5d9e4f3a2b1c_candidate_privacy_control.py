"""add candidate privacy control tables

Revision ID: 5d9e4f3a2b1c
Revises: 4c8d3e2f1a9b
Create Date: 2026-11-29 14:30:00.000000

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "5d9e4f3a2b1c"
down_revision = "4c8d3e2f1a9b"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "candidate_privacy_settings",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("candidate_user_id", sa.UUID(), nullable=False),
        sa.Column(
            "field_defaults",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text(
                '\'{"ctc": "denied", "joining_date": "denied", "job_role": "denied", "document": "denied"}\'::jsonb'
            ),
            nullable=False,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["candidate_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("candidate_user_id"),
    )

    op.create_table(
        "privacy_grants",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("candidate_user_id", sa.UUID(), nullable=False),
        sa.Column("hr_user_id", sa.UUID(), nullable=False),
        sa.Column("offer_id", sa.UUID(), nullable=True),
        sa.Column(
            "allowed_fields",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "status IN ('requested', 'granted', 'rejected', 'revoked', 'expired')",
            name="ck_privacy_grants_status",
        ),
        sa.ForeignKeyConstraint(["candidate_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["hr_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["offer_id"], ["offers.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    with op.batch_alter_table("privacy_grants", schema=None) as batch_op:
        batch_op.create_index("ix_privacy_grants_candidate_status", ["candidate_user_id", "status"], unique=False)
        batch_op.create_index("ix_privacy_grants_hr_status", ["hr_user_id", "status"], unique=False)

    op.create_table(
        "privacy_access_logs",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("candidate_user_id", sa.UUID(), nullable=False),
        sa.Column("accessor_user_id", sa.UUID(), nullable=False),
        sa.Column("offer_id", sa.UUID(), nullable=True),
        sa.Column("field_name", sa.String(length=32), nullable=False),
        sa.Column("result", sa.String(length=16), nullable=False),
        sa.Column("reason", sa.String(length=64), nullable=False),
        sa.Column("grant_id", sa.UUID(), nullable=True),
        sa.Column("accessed_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "field_name IN ('ctc', 'joining_date', 'job_role', 'document')",
            name="ck_privacy_access_logs_field",
        ),
        sa.CheckConstraint("result IN ('allowed', 'denied')", name="ck_privacy_access_logs_result"),
        sa.ForeignKeyConstraint(["accessor_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["candidate_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["grant_id"], ["privacy_grants.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["offer_id"], ["offers.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    with op.batch_alter_table("privacy_access_logs", schema=None) as batch_op:
        batch_op.create_index("ix_privacy_access_logs_candidate_time", ["candidate_user_id", "accessed_at"], unique=False)


def downgrade():
    with op.batch_alter_table("privacy_access_logs", schema=None) as batch_op:
        batch_op.drop_index("ix_privacy_access_logs_candidate_time")
    op.drop_table("privacy_access_logs")

    with op.batch_alter_table("privacy_grants", schema=None) as batch_op:
        batch_op.drop_index("ix_privacy_grants_hr_status")
        batch_op.drop_index("ix_privacy_grants_candidate_status")
    op.drop_table("privacy_grants")

    op.drop_table("candidate_privacy_settings")
