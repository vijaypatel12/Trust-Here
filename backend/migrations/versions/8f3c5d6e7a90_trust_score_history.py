"""trust score history

Creates the append-only ``trust_score_history`` table that backs the Smart
Offer Trust Score. Each recalculation appends a new row (mirroring
``verification_signals``), so the table is protected by the same append-only
trigger used by the verification records.

Revision ID: 8f3c5d6e7a90
Revises: 7a1c2d3e4f50
Create Date: 2026-11-29 15:20:00.000000

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = '8f3c5d6e7a90'
down_revision = '7a1c2d3e4f50'
branch_labels = None
depends_on = None

# The append-only helper function is created by the initial migration; this
# trigger keeps the trust-score snapshots immutable too.
_APPEND_ONLY_SQL = """
CREATE TRIGGER trust_score_history_append_only
BEFORE UPDATE OR DELETE ON trust_score_history
FOR EACH ROW EXECUTE FUNCTION offertrust_reject_mutation();
"""

_APPEND_ONLY_DROP_SQL = """
DROP TRIGGER IF EXISTS trust_score_history_append_only ON trust_score_history;
"""


def upgrade():
    op.create_table(
        'trust_score_history',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('offer_id', sa.UUID(), nullable=False),
        sa.Column('score', sa.Integer(), nullable=False),
        sa.Column('level', sa.String(length=16), nullable=False),
        sa.Column('reasons', postgresql.JSONB(astext_type=sa.Text()),
                  server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column('calculated_at', sa.DateTime(timezone=True),
                  server_default=sa.text('now()'), nullable=False),
        sa.Column('pipeline_version', sa.String(length=64), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True),
                  server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True),
                  server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint('score >= 0 AND score <= 100',
                           name='ck_trust_score_history_range'),
        sa.CheckConstraint(
            "level IN ('low_trust', 'medium_trust', 'high_trust')",
            name='ck_trust_score_history_level'),
        sa.CheckConstraint("jsonb_typeof(reasons) = 'array'",
                           name='ck_trust_score_history_reasons'),
        sa.CheckConstraint('length(pipeline_version) > 0',
                           name='ck_trust_score_history_pipeline'),
        sa.ForeignKeyConstraint(['offer_id'], ['offers.id'], ondelete='RESTRICT'),
        sa.PrimaryKeyConstraint('id'),
    )
    with op.batch_alter_table('trust_score_history', schema=None) as batch_op:
        batch_op.create_index(
            'ix_trust_score_history_offer_created', ['offer_id', 'created_at'],
            unique=False,
        )

    op.execute(sa.text(_APPEND_ONLY_SQL))


def downgrade():
    op.execute(sa.text(_APPEND_ONLY_DROP_SQL))

    with op.batch_alter_table('trust_score_history', schema=None) as batch_op:
        batch_op.drop_index('ix_trust_score_history_offer_created')
    op.drop_table('trust_score_history')
