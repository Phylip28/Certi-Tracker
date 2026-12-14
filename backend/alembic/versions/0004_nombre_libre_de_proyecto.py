"""El nombre del proyecto es libre: pasa de 20 a 60 caracteres

Revision ID: 0004
Revises: 0003
"""

import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.alter_column("certifications", "code", existing_type=sa.String(20), type_=sa.String(60))


def downgrade() -> None:
    # Falla si algún proyecto ya tiene un nombre de más de 20 caracteres.
    op.alter_column("certifications", "code", existing_type=sa.String(60), type_=sa.String(20))
