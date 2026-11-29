"""add fraud investigation history and blacklist appeals

Revision ID: 4c8d3e2f1a9b
Revises: 3b9c1f2e4a8d
Create Date: 2026-11-29 13:15:00.000000

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = "4c8d3e2f1a9b"
down_revision = "3b9c1f2e4a8d"
branch_labels = None
depends_on = None

_TRIGGER_SQL = """
CREATE TRIGGER fraud_investigation_events_append_only
BEFORE UPDATE OR DELETE ON fraud_investigation_events
FOR EACH ROW EXECUTE FUNCTION offertrust_reject_mutation();
"""

_TRIGGER_DROP_SQL = """
DROP TRIGGER IF EXISTS fraud_investigation_events_append_only ON fraud_investigation_events;
"""


def upgrade():
    op.add_column("fraud_reports", sa.Column("assigned_to_id", sa.UUID(), nullable=True))
    op.add_column("fraud_reports", sa.Column("investigation_finding", sa.Text(), nullable=True))
    op.add_column("fraud_reports", sa.Column("decided_by_id", sa.UUID(), nullable=True))
    op.add_column("fraud_reports", sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True))
    op.create_foreign_key(
        "fk_fraud_reports_assigned_to",
        "fraud_reports",
        "users",
        ["assigned_to_id"],
        ["id"],
        ondelete="RESTRICT",
    )
    op.create_foreign_key(
        "fk_fraud_reports_decided_by",
        "fraud_reports",
        "users",
        ["decided_by_id"],
        ["id"],
        ondelete="RESTRICT",
    )

    op.add_column(
        "blacklist_records",
        sa.Column(
            "domain_scope_ack",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )

    op.create_table(
        "fraud_investigation_events",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("fraud_report_id", sa.UUID(), nullable=False),
        sa.Column("actor_user_id", sa.UUID(), nullable=False),
        sa.Column("event_type", sa.String(length=40), nullable=False),
        sa.Column("status_from", sa.String(length=32), nullable=True),
        sa.Column("status_to", sa.String(length=32), nullable=True),
        sa.Column("reason_code", sa.String(length=64), nullable=True),
        sa.Column("summary", sa.Text(), nullable=True),
        sa.Column("finding_details", sa.Text(), nullable=True),
        sa.Column("is_sensitive", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column(
            "metadata",
            postgresql.JSONB(astext_type=sa.Text()),
            server_default=sa.text("'{}'::jsonb"),
            nullable=False,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "event_type IN ('report_submitted', 'evidence_added', 'investigation_started', "
            "'finding_recorded', 'decision_recorded', 'blacklist_created', 'blacklist_lifted', "
            "'appeal_submitted', 'appeal_decided')",
            name="ck_fraud_investigation_events_type",
        ),
        sa.ForeignKeyConstraint(["actor_user_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["fraud_report_id"], ["fraud_reports.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    with op.batch_alter_table("fraud_investigation_events", schema=None) as batch_op:
        batch_op.create_index(
            "ix_fraud_investigation_events_report",
            ["fraud_report_id", "created_at"],
            unique=False,
        )

    op.create_table(
        "blacklist_appeals",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("blacklist_record_id", sa.UUID(), nullable=False),
        sa.Column("appellant_id", sa.UUID(), nullable=False),
        sa.Column("statement", sa.Text(), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("decided_by_id", sa.UUID(), nullable=True),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("decision_note", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("status IN ('open', 'accepted', 'denied')", name="ck_blacklist_appeals_status"),
        sa.ForeignKeyConstraint(["appellant_id"], ["users.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["blacklist_record_id"], ["blacklist_records.id"], ondelete="RESTRICT"),
        sa.ForeignKeyConstraint(["decided_by_id"], ["users.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    with op.batch_alter_table("blacklist_appeals", schema=None) as batch_op:
        batch_op.create_index("ix_blacklist_appeals_appellant", ["appellant_id"], unique=False)
        batch_op.create_index(
            "ix_blacklist_appeals_record",
            ["blacklist_record_id", "created_at"],
            unique=False,
        )

    op.execute(sa.text(_TRIGGER_SQL))


def downgrade():
    op.execute(sa.text(_TRIGGER_DROP_SQL))

    with op.batch_alter_table("blacklist_appeals", schema=None) as batch_op:
        batch_op.drop_index("ix_blacklist_appeals_record")
        batch_op.drop_index("ix_blacklist_appeals_appellant")
    op.drop_table("blacklist_appeals")

    with op.batch_alter_table("fraud_investigation_events", schema=None) as batch_op:
        batch_op.drop_index("ix_fraud_investigation_events_report")
    op.drop_table("fraud_investigation_events")

    op.drop_column("blacklist_records", "domain_scope_ack")
    op.drop_constraint("fk_fraud_reports_decided_by", "fraud_reports", type_="foreignkey")
    op.drop_constraint("fk_fraud_reports_assigned_to", "fraud_reports", type_="foreignkey")
    op.drop_column("fraud_reports", "decided_at")
    op.drop_column("fraud_reports", "decided_by_id")
    op.drop_column("fraud_reports", "investigation_finding")
    op.drop_column("fraud_reports", "assigned_to_id")
