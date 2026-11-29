"""add offer_extractions and verification_submissions

Revision ID: 3b9c1f2e4a8d
Revises: 2f4a9c1d7b6e
Create Date: 2026-11-29 12:35:00.000000

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = "3b9c1f2e4a8d"
down_revision = "3f9b2c7a1d4e"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "offer_extractions",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("offer_id", sa.UUID(), nullable=False),
        sa.Column("triggered_by_user_id", sa.UUID(), nullable=True),
        sa.Column("text_source", sa.String(length=16), nullable=False),
        sa.Column("extraction_status", sa.String(length=32), nullable=False),
        sa.Column("verification_disposition", sa.String(length=40), nullable=False),
        sa.Column("is_verified", sa.Boolean(), nullable=False),
        sa.Column("ocr_confidence", sa.Numeric(precision=5, scale=4), nullable=True),
        sa.Column("page_count", sa.Integer(), nullable=False),
        sa.Column("extracted_candidate_name", sa.String(length=200), nullable=True),
        sa.Column("extracted_company_name", sa.String(length=200), nullable=True),
        sa.Column("extracted_job_role", sa.String(length=200), nullable=True),
        sa.Column("extracted_offer_id", sa.String(length=100), nullable=True),
        sa.Column("extracted_issue_date", sa.Date(), nullable=True),
        sa.Column("extracted_joining_date", sa.Date(), nullable=True),
        sa.Column(
            "extracted_fields_json",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'{}'::jsonb"),
            nullable=False,
        ),
        sa.Column(
            "confidence_details_json",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'{}'::jsonb"),
            nullable=False,
        ),
        sa.Column("extracted_currency", sa.String(length=3), nullable=True),
        sa.Column("extracted_ctc_amount", sa.Numeric(precision=14, scale=2), nullable=True),
        sa.Column("extracted_fixed_amount", sa.Numeric(precision=14, scale=2), nullable=True),
        sa.Column("extracted_variable_amount", sa.Numeric(precision=14, scale=2), nullable=True),
        sa.Column("extracted_pay_period", sa.String(length=16), nullable=True),
        sa.Column("extracted_compensation_meta", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("raw_text", sa.Text(), nullable=True),
        sa.Column(
            "missing_fields",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'[]'::jsonb"),
            nullable=False,
        ),
        sa.Column(
            "validation_report",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'{}'::jsonb"),
            nullable=False,
        ),
        sa.Column("error_code", sa.String(length=64), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("submitted_for_verification_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("is_verified IS FALSE", name="ck_offer_extractions_never_verified"),
        sa.CheckConstraint(
            "ocr_confidence IS NULL OR (ocr_confidence >= 0 AND ocr_confidence <= 1)",
            name="ck_offer_extractions_confidence_bounds",
        ),
        sa.CheckConstraint(
            "extraction_status IN ('extracted', 'partial', 'failed', 'needs_password')",
            name="ck_offer_extractions_status",
        ),
        sa.CheckConstraint(
            "text_source IN ('embedded', 'ocr', 'hybrid', 'none')",
            name="ck_offer_extractions_text_source",
        ),
        sa.CheckConstraint(
            "verification_disposition IN ('unverified', 'submitted_for_verification')",
            name="ck_offer_extractions_disposition",
        ),
        sa.ForeignKeyConstraint(["offer_id"], ["offers.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["triggered_by_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    with op.batch_alter_table("offer_extractions", schema=None) as batch_op:
        batch_op.create_index("ix_offer_extractions_offer_created", ["offer_id", "created_at"], unique=False)

    op.create_table(
        "verification_submissions",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("offer_id", sa.UUID(), nullable=False),
        sa.Column("extraction_id", sa.UUID(), nullable=False),
        sa.Column("submitted_by_user_id", sa.UUID(), nullable=False),
        sa.Column("target_channel", sa.String(length=32), nullable=False),
        sa.Column("claimed_company_id", sa.UUID(), nullable=True),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("authenticity_proven", sa.Boolean(), nullable=False),
        sa.Column("compensation_included", sa.Boolean(), nullable=False),
        sa.Column(
            "dispatched_payload",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'{}'::jsonb"),
            nullable=False,
        ),
        sa.Column("decision", sa.String(length=32), nullable=True),
        sa.Column("reviewed_by_user_id", sa.UUID(), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("decision_note", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("authenticity_proven IS FALSE", name="ck_verification_submissions_not_proof"),
        sa.CheckConstraint(
            "target_channel IN ('admin_queue', 'company_issuer', 'dual_review')",
            name="ck_verification_submissions_channel",
        ),
        sa.CheckConstraint(
            "decision IS NULL OR decision IN ('Verified', 'Rejected', 'Expired')",
            name="ck_verification_submissions_decision",
        ),
        sa.CheckConstraint(
            "status IN ('pending_review', 'pending_issuer', 'decided')",
            name="ck_verification_submissions_status",
        ),
        sa.ForeignKeyConstraint(["claimed_company_id"], ["companies.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["extraction_id"], ["offer_extractions.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["offer_id"], ["offers.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["reviewed_by_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["submitted_by_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    with op.batch_alter_table("verification_submissions", schema=None) as batch_op:
        batch_op.create_index("ix_verification_submissions_company", ["claimed_company_id"], unique=False)
        batch_op.create_index("ix_verification_submissions_offer", ["offer_id"], unique=False)
        batch_op.create_index("ix_verification_submissions_status_created", ["status", "created_at"], unique=False)


def downgrade():
    with op.batch_alter_table("verification_submissions", schema=None) as batch_op:
        batch_op.drop_index("ix_verification_submissions_status_created")
        batch_op.drop_index("ix_verification_submissions_offer")
        batch_op.drop_index("ix_verification_submissions_company")
    op.drop_table("verification_submissions")

    with op.batch_alter_table("offer_extractions", schema=None) as batch_op:
        batch_op.drop_index("ix_offer_extractions_offer_created")
    op.drop_table("offer_extractions")
