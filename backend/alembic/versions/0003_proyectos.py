"""Proyectos: cada sesión, examen, error, herramienta y fecha pertenece a una certificación

Revision ID: 0003
Revises: 0002
"""

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None

TABLES = ("tools", "study_sessions", "exams", "mistakes", "deadlines")


def upgrade() -> None:
    op.add_column("certifications", sa.Column("exam_questions", sa.Integer(), nullable=True))
    op.add_column("certifications", sa.Column("exam_minutes", sa.Integer(), nullable=True))
    op.execute("UPDATE certifications SET exam_questions = 65, exam_minutes = 130 WHERE code = 'SAA-C03'")

    for table in TABLES:
        op.add_column(table, sa.Column("certification_id", sa.Integer(), nullable=True))
        # Todo lo registrado hasta ahora era de la única certificación que había.
        op.execute(
            f"UPDATE {table} SET certification_id = "
            "(SELECT id FROM certifications ORDER BY is_active DESC, id LIMIT 1)"
        )
        op.alter_column(table, "certification_id", nullable=False)
        op.create_foreign_key(f"{table}_certification_id_fkey", table, "certifications", ["certification_id"], ["id"])

    # El nombre de una herramienta ya solo es único dentro de su proyecto.
    op.drop_constraint("tools_name_key", "tools", type_="unique")
    op.create_unique_constraint("uq_tools_certification_name", "tools", ["certification_id", "name"])


def downgrade() -> None:
    # Con varios proyectos que repiten herramientas, esto falla: los datos se mezclarían.
    op.drop_constraint("uq_tools_certification_name", "tools", type_="unique")
    op.create_unique_constraint("tools_name_key", "tools", ["name"])
    for table in reversed(TABLES):
        op.drop_constraint(f"{table}_certification_id_fkey", table, type_="foreignkey")
        op.drop_column(table, "certification_id")
    op.drop_column("certifications", "exam_minutes")
    op.drop_column("certifications", "exam_questions")
