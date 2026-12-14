"""Tipos de proyecto (certificación y curso), con lecciones y prácticas

Revision ID: 0005
Revises: 0004
"""

import sqlalchemy as sa
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Todos los proyectos que ya existen se manejaban como certificación.
    op.add_column("certifications", sa.Column("kind", sa.String(20), nullable=False, server_default="certificacion"))
    op.alter_column("certifications", "kind", server_default=None)

    op.create_table(
        "lessons",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("certification_id", sa.Integer(), sa.ForeignKey("certifications.id"), nullable=False),
        sa.Column("domain_id", sa.Integer(), sa.ForeignKey("domains.id", ondelete="CASCADE"), nullable=False),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("done_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_lessons_domain_id", "lessons", ["domain_id"])
    op.create_table(
        "practices",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("certification_id", sa.Integer(), sa.ForeignKey("certifications.id"), nullable=False),
        sa.Column("domain_id", sa.Integer(), sa.ForeignKey("domains.id", ondelete="SET NULL"), nullable=True),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("url", sa.String(500), nullable=True),
        sa.Column("notes", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    # Se pierden las lecciones y las prácticas; lo demás queda igual.
    op.drop_table("practices")
    op.drop_index("ix_lessons_domain_id", "lessons")
    op.drop_table("lessons")
    op.drop_column("certifications", "kind")
