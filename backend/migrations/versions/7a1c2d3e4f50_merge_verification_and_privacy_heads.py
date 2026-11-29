"""merge verification and privacy heads

Two heads had branched from ``4c8d3e2f1a9b`` (the schema-drift fix and the
candidate privacy tables). This empty revision reunifies them so subsequent
migrations and upgrades have a single head.

Revision ID: 7a1c2d3e4f50
Revises: 09b1bed577f1, 5d9e4f3a2b1c
Create Date: 2026-11-29 15:00:00.000000

"""
from alembic import op
import sqlalchemy as sa  # noqa: F401


# revision identifiers, used by Alembic.
revision = "7a1c2d3e4f50"
down_revision = ("09b1bed577f1", "5d9e4f3a2b1c")
branch_labels = None
depends_on = None


def upgrade():
    pass


def downgrade():
    pass
