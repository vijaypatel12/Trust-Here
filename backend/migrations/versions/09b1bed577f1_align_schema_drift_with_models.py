"""align schema drift with models

Adds the ``hr_profiles.full_name`` column that the ORM has always declared but
the initial schema migration omitted. Without it, HR and Company registration
(or any read of an HR profile) fails against a migrated database.

The column is added nullable, backfilled, then made NOT NULL so the migration
is safe even when HR profiles already exist.

Revision ID: 09b1bed577f1
Revises: 4c8d3e2f1a9b
Create Date: 2026-11-29 13:59:55.803474

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '09b1bed577f1'
down_revision = '4c8d3e2f1a9b'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('hr_profiles', schema=None) as batch_op:
        batch_op.add_column(
            sa.Column('full_name', sa.String(length=200), nullable=True)
        )

    # Backfill existing rows from the owning user's email before enforcing
    # NOT NULL.
    op.execute(
        "UPDATE hr_profiles SET full_name = COALESCE("
        "(SELECT u.email FROM users u WHERE u.id = hr_profiles.user_id), 'Unknown') "
        "WHERE full_name IS NULL"
    )

    with op.batch_alter_table('hr_profiles', schema=None) as batch_op:
        batch_op.alter_column(
            'full_name',
            existing_type=sa.String(length=200),
            nullable=False,
        )


def downgrade():
    with op.batch_alter_table('hr_profiles', schema=None) as batch_op:
        batch_op.drop_column('full_name')
