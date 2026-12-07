"""Exámenes como registro, preguntas falladas/dudosas e imagen en herramientas

Revision ID: 0002
Revises: 0001
"""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Exámenes: puntaje final y cantidad de preguntas como datos propios.
    op.add_column("exams", sa.Column("questions_total", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("exams", sa.Column("score_pct", sa.Float(), nullable=False, server_default="0"))
    # Rellena los exámenes existentes a partir de su desglose por dominio.
    op.execute(
        """
        UPDATE exams SET
          questions_total = s.total,
          score_pct = CASE WHEN s.total > 0 THEN 100.0 * s.correct / s.total ELSE 0 END
        FROM (
          SELECT exam_id, SUM(total) AS total, SUM(correct) AS correct
          FROM exam_domain_results GROUP BY exam_id
        ) AS s
        WHERE s.exam_id = exams.id
        """
    )
    op.alter_column("exams", "name", server_default="")

    # Preguntas anotadas: estado, número y respuesta correcta; el patrón pasa a ser opcional.
    op.add_column("mistakes", sa.Column("status", sa.String(20), nullable=False, server_default="fallada"))
    op.add_column("mistakes", sa.Column("question_number", sa.Integer(), nullable=True))
    op.add_column("mistakes", sa.Column("correct_answer", sa.Text(), nullable=False, server_default=""))
    op.alter_column("mistakes", "pattern", server_default="")
    op.create_index("ix_mistakes_exam_id", "mistakes", ["exam_id"])

    op.add_column("tools", sa.Column("image", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("tools", "image")
    op.drop_index("ix_mistakes_exam_id", table_name="mistakes")
    op.drop_column("mistakes", "correct_answer")
    op.drop_column("mistakes", "question_number")
    op.drop_column("mistakes", "status")
    op.drop_column("exams", "score_pct")
    op.drop_column("exams", "questions_total")
