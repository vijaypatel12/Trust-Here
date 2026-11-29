"""verification engine tables and offer source columns

Revision ID: 3f9b2c7a1d4e
Revises: 2f4a9c1d7b6e
Create Date: 2026-11-29 13:00:00.000000

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = '3f9b2c7a1d4e'
down_revision = '2f4a9c1d7b6e'
branch_labels = None
depends_on = None

# The append-only helper function is created by the initial migration; these
# triggers keep the verification records immutable too.
_APPEND_ONLY_SQL = """
CREATE TRIGGER verification_signals_append_only
BEFORE UPDATE OR DELETE ON verification_signals
FOR EACH ROW EXECUTE FUNCTION offertrust_reject_mutation();

CREATE TRIGGER verification_decisions_append_only
BEFORE UPDATE OR DELETE ON verification_decisions
FOR EACH ROW EXECUTE FUNCTION offertrust_reject_mutation();

CREATE TRIGGER issuer_confirmations_append_only
BEFORE UPDATE OR DELETE ON issuer_confirmations
FOR EACH ROW EXECUTE FUNCTION offertrust_reject_mutation();
"""

_APPEND_ONLY_DROP_SQL = """
DROP TRIGGER IF EXISTS issuer_confirmations_append_only ON issuer_confirmations;
DROP TRIGGER IF EXISTS verification_decisions_append_only ON verification_decisions;
DROP TRIGGER IF EXISTS verification_signals_append_only ON verification_signals;
"""


def upgrade():
    # --- offers: source and declared (claimed) identity -------------------- #
    op.add_column(
        'offers',
        sa.Column('source', sa.String(length=32), nullable=False,
                  server_default='candidate_upload'),
    )
    op.add_column(
        'offers',
        sa.Column('declared_company_name', sa.String(length=200), nullable=True),
    )
    op.add_column(
        'offers',
        sa.Column('declared_candidate_name', sa.String(length=200), nullable=True),
    )
    op.create_check_constraint(
        'ck_offers_source',
        'offers',
        "source IN ('candidate_upload', 'company_issue')",
    )
    with op.batch_alter_table('offers', schema=None) as batch_op:
        batch_op.create_index(
            'ix_offers_declared_company', ['declared_company_name'], unique=False
        )

    # --- verification_signals ---------------------------------------------- #
    op.create_table(
        'verification_signals',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('offer_id', sa.UUID(), nullable=False),
        sa.Column('exact_hash_matches', postgresql.JSONB(astext_type=sa.Text()),
                  server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column('similarity_matches', postgresql.JSONB(astext_type=sa.Text()),
                  server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column('suspicious_flags', postgresql.JSONB(astext_type=sa.Text()),
                  server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column('reasons', postgresql.JSONB(astext_type=sa.Text()),
                  server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column('issuer_confirmed', sa.Boolean(), server_default=sa.text('false'),
                  nullable=False),
        sa.Column('hash_recheck_ok', sa.Boolean(), server_default=sa.text('false'),
                  nullable=False),
        sa.Column('pipeline_version', sa.String(length=64), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True),
                  server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True),
                  server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint("jsonb_typeof(exact_hash_matches) = 'array'",
                           name='ck_verification_signals_exact_hash'),
        sa.CheckConstraint("jsonb_typeof(similarity_matches) = 'array'",
                           name='ck_verification_signals_similarity'),
        sa.CheckConstraint("jsonb_typeof(suspicious_flags) = 'array'",
                           name='ck_verification_signals_suspicious'),
        sa.CheckConstraint("jsonb_typeof(reasons) = 'array'",
                           name='ck_verification_signals_reasons'),
        sa.CheckConstraint('length(pipeline_version) > 0',
                           name='ck_verification_signals_pipeline'),
        sa.ForeignKeyConstraint(['offer_id'], ['offers.id'], ondelete='RESTRICT'),
        sa.PrimaryKeyConstraint('id'),
    )
    with op.batch_alter_table('verification_signals', schema=None) as batch_op:
        batch_op.create_index(
            'ix_verification_signals_offer_created', ['offer_id', 'created_at'],
            unique=False,
        )

    # --- verification_decisions -------------------------------------------- #
    op.create_table(
        'verification_decisions',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('offer_id', sa.UUID(), nullable=False),
        sa.Column('decision', sa.String(length=32), nullable=False),
        sa.Column('actor_user_id', sa.UUID(), nullable=True),
        sa.Column('actor_kind', sa.String(length=32), nullable=False),
        sa.Column('note', sa.Text(), nullable=True),
        sa.Column('canonical_offer_id', sa.UUID(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True),
                  server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True),
                  server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint(
            "decision IN ('verify', 'reject', 'mark_duplicate', 'await_issuer')",
            name='ck_verification_decisions_decision'),
        sa.CheckConstraint("actor_kind IN ('rules', 'administrator')",
                           name='ck_verification_decisions_actor_kind'),
        sa.ForeignKeyConstraint(['actor_user_id'], ['users.id'], ondelete='RESTRICT'),
        sa.ForeignKeyConstraint(['canonical_offer_id'], ['offers.id'],
                                ondelete='RESTRICT'),
        sa.ForeignKeyConstraint(['offer_id'], ['offers.id'], ondelete='RESTRICT'),
        sa.PrimaryKeyConstraint('id'),
    )
    with op.batch_alter_table('verification_decisions', schema=None) as batch_op:
        batch_op.create_index(
            'ix_verification_decisions_offer_created', ['offer_id', 'created_at'],
            unique=False,
        )

    # --- issuer_confirmations ---------------------------------------------- #
    op.create_table(
        'issuer_confirmations',
        sa.Column('id', sa.UUID(), nullable=False),
        sa.Column('offer_id', sa.UUID(), nullable=False),
        sa.Column('company_id', sa.UUID(), nullable=False),
        sa.Column('confirmed_by', sa.UUID(), nullable=False),
        sa.Column('result', sa.String(length=16), nullable=False),
        sa.Column('note', sa.Text(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True),
                  server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True),
                  server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint("result IN ('confirmed', 'denied')",
                           name='ck_issuer_confirmations_result'),
        sa.ForeignKeyConstraint(['company_id'], ['companies.id'], ondelete='RESTRICT'),
        sa.ForeignKeyConstraint(['confirmed_by'], ['users.id'], ondelete='RESTRICT'),
        sa.ForeignKeyConstraint(['offer_id'], ['offers.id'], ondelete='RESTRICT'),
        sa.PrimaryKeyConstraint('id'),
    )
    with op.batch_alter_table('issuer_confirmations', schema=None) as batch_op:
        batch_op.create_index(
            'ix_issuer_confirmations_offer_created', ['offer_id', 'created_at'],
            unique=False,
        )

    op.execute(sa.text(_APPEND_ONLY_SQL))


def downgrade():
    op.execute(sa.text(_APPEND_ONLY_DROP_SQL))

    with op.batch_alter_table('issuer_confirmations', schema=None) as batch_op:
        batch_op.drop_index('ix_issuer_confirmations_offer_created')
    op.drop_table('issuer_confirmations')

    with op.batch_alter_table('verification_decisions', schema=None) as batch_op:
        batch_op.drop_index('ix_verification_decisions_offer_created')
    op.drop_table('verification_decisions')

    with op.batch_alter_table('verification_signals', schema=None) as batch_op:
        batch_op.drop_index('ix_verification_signals_offer_created')
    op.drop_table('verification_signals')

    with op.batch_alter_table('offers', schema=None) as batch_op:
        batch_op.drop_index('ix_offers_declared_company')
    op.drop_constraint('ck_offers_source', 'offers', type_='check')
    op.drop_column('offers', 'declared_candidate_name')
    op.drop_column('offers', 'declared_company_name')
    op.drop_column('offers', 'source')
