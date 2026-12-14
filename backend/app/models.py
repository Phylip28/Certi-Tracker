"""Modelo de datos de Certi-Tracker.

Tipos genéricos de SQLAlchemy para que el mismo modelo funcione en PostgreSQL
(contenedor), en SQLite (tests) y, más adelante, en la base que se use en la nube.
"""

from datetime import date, datetime, timezone

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base

# Tipos de sesión: teoría (cursos, lectura), práctica (labs, consola, proyectos)
# y evaluación (simulacros y quizzes), separada para no inflar la práctica.
SESSION_KINDS = ("teoria", "practica", "evaluacion")

# Estado de una pregunta anotada: la fallaste o la acertaste sin estar seguro.
QUESTION_STATUSES = ("fallada", "dudosa")

# Tipo de proyecto: decide qué secciones tiene. Cambiarlo no borra nada, solo oculta.
PROJECT_KINDS = ("certificacion", "curso")

PRACTICE_STATUSES = ("pendiente", "en_curso", "hecha")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Certification(Base):
    """Un proyecto: una certificación, un curso o lo que prepares, con su meta y sus dominios.

    Es la unidad que segmenta los datos. Sesiones, exámenes, errores, herramientas y
    fechas límite llevan `certification_id` y solo se ven dentro de su proyecto."""

    __tablename__ = "certifications"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(60), unique=True)  # nombre del proyecto, lo elige el usuario
    name: Mapped[str] = mapped_column(String(120), default="")  # certificación o curso, opcional
    kind: Mapped[str] = mapped_column(String(20), default="certificacion")
    exam_date: Mapped[date | None] = mapped_column(Date)  # en un curso, la fecha meta para terminarlo
    target_score: Mapped[int] = mapped_column(Integer, default=80)  # % en simulacros
    daily_goal_minutes: Mapped[int] = mapped_column(Integer, default=90)
    # Formato del examen real: de aquí salen el ritmo de referencia y las preguntas por defecto.
    exam_questions: Mapped[int | None] = mapped_column(Integer)
    exam_minutes: Mapped[int | None] = mapped_column(Integer)
    # El último proyecto abierto: es el que se muestra al entrar. Solo uno a la vez.
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)

    domains: Mapped[list["Domain"]] = relationship(
        back_populates="certification", order_by="Domain.position"
    )


class Domain(Base):
    """Dominio oficial del examen, con su peso en la nota. En un curso es un módulo, sin peso."""

    __tablename__ = "domains"

    id: Mapped[int] = mapped_column(primary_key=True)
    certification_id: Mapped[int] = mapped_column(ForeignKey("certifications.id"))
    code: Mapped[str] = mapped_column(String(20))
    name: Mapped[str] = mapped_column(String(120))
    weight: Mapped[float] = mapped_column(Float)  # 0.30 = 30 %
    position: Mapped[int] = mapped_column(Integer, default=0)

    certification: Mapped[Certification] = relationship(back_populates="domains")


class Tool(Base):
    __tablename__ = "tools"
    __table_args__ = (UniqueConstraint("certification_id", "name", name="uq_tools_certification_name"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    certification_id: Mapped[int] = mapped_column(ForeignKey("certifications.id"))
    name: Mapped[str] = mapped_column(String(120))
    purpose: Mapped[str] = mapped_column(Text, default="")
    phase: Mapped[str] = mapped_column(String(60), default="")
    default_kind: Mapped[str] = mapped_column(String(20), default="teoria")
    url: Mapped[str | None] = mapped_column(String(500))
    # Imagen pequeña como data URL (el frontend la reduce a ~160 px antes de subirla).
    image: Mapped[str | None] = mapped_column(Text)
    expires_on: Mapped[date | None] = mapped_column(Date)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class StudySession(Base):
    """Una sesión de estudio. Si ended_at es NULL, es el temporizador en curso."""

    __tablename__ = "study_sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    certification_id: Mapped[int] = mapped_column(ForeignKey("certifications.id"))
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Segundos acumulados en pausa; se descuentan de la duración.
    paused_seconds: Mapped[int] = mapped_column(Integer, default=0)
    paused_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    kind: Mapped[str] = mapped_column(String(20))
    topic: Mapped[str] = mapped_column(String(200), default="")
    notes: Mapped[str] = mapped_column(Text, default="")
    tool_id: Mapped[int | None] = mapped_column(ForeignKey("tools.id", ondelete="SET NULL"))
    domain_id: Mapped[int | None] = mapped_column(ForeignKey("domains.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    tool: Mapped[Tool | None] = relationship()
    domain: Mapped[Domain | None] = relationship()


class Exam(Base):
    """Registro de un simulacro ya presentado: fuente, preguntas, tiempo y puntaje.
    El desglose por dominio es opcional (no todos los simulacros lo dan)."""

    __tablename__ = "exams"

    id: Mapped[int] = mapped_column(primary_key=True)
    certification_id: Mapped[int] = mapped_column(ForeignKey("certifications.id"))
    taken_on: Mapped[date] = mapped_column(Date)
    name: Mapped[str] = mapped_column(String(200), default="")  # detalle: "Set 3", "Modo examen"…
    tool_id: Mapped[int | None] = mapped_column(ForeignKey("tools.id", ondelete="SET NULL"))  # fuente
    questions_total: Mapped[int] = mapped_column(Integer, default=0)
    score_pct: Mapped[float] = mapped_column(Float, default=0)  # puntaje final, 0–100
    # Repetir un simulacro infla el puntaje: se muestra, pero no cuenta para la confianza.
    is_retake: Mapped[bool] = mapped_column(Boolean, default=False)
    duration_minutes: Mapped[int | None] = mapped_column(Integer)
    notes: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    tool: Mapped[Tool | None] = relationship()
    results: Mapped[list["ExamDomainResult"]] = relationship(
        back_populates="exam", cascade="all, delete-orphan"
    )
    questions: Mapped[list["Mistake"]] = relationship(back_populates="exam")


class ExamDomainResult(Base):
    __tablename__ = "exam_domain_results"

    id: Mapped[int] = mapped_column(primary_key=True)
    exam_id: Mapped[int] = mapped_column(ForeignKey("exams.id", ondelete="CASCADE"))
    domain_id: Mapped[int] = mapped_column(ForeignKey("domains.id", ondelete="CASCADE"))
    correct: Mapped[int] = mapped_column(Integer)
    total: Mapped[int] = mapped_column(Integer)

    exam: Mapped[Exam] = relationship(back_populates="results")
    domain: Mapped[Domain] = relationship()


class Mistake(Base):
    """Pregunta fallada o dudosa, escrita con tus palabras. Puede venir de un examen
    registrado o de cualquier otra fuente. También es una tarjeta de repaso
    (sistema Leitner: caja 1 = repasar pronto, caja 5 = dominada)."""

    __tablename__ = "mistakes"

    id: Mapped[int] = mapped_column(primary_key=True)
    certification_id: Mapped[int] = mapped_column(ForeignKey("certifications.id"))
    source: Mapped[str] = mapped_column(String(200), default="")
    exam_id: Mapped[int | None] = mapped_column(ForeignKey("exams.id", ondelete="SET NULL"), index=True)
    tool_id: Mapped[int | None] = mapped_column(ForeignKey("tools.id", ondelete="SET NULL"))
    domain_id: Mapped[int | None] = mapped_column(ForeignKey("domains.id", ondelete="SET NULL"))
    status: Mapped[str] = mapped_column(String(20), default="fallada")
    question_number: Mapped[int | None] = mapped_column(Integer)  # nº de la pregunta en el examen
    service: Mapped[str] = mapped_column(String(120), default="")
    question: Mapped[str] = mapped_column(Text)  # qué preguntaban
    my_answer: Mapped[str] = mapped_column(Text, default="")  # qué respondí
    correct_answer: Mapped[str] = mapped_column(Text, default="")  # cuál era la correcta
    pattern: Mapped[str] = mapped_column(Text, default="")  # por qué / patrón para reconocerla
    box: Mapped[int] = mapped_column(Integer, default=1)
    next_review_on: Mapped[date] = mapped_column(Date)
    last_reviewed_on: Mapped[date | None] = mapped_column(Date)
    review_count: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    tool: Mapped[Tool | None] = relationship()
    domain: Mapped[Domain | None] = relationship()
    exam: Mapped[Exam | None] = relationship(back_populates="questions")


class Lesson(Base):
    """Lección de un curso. Si `done_at` es NULL, falta por ver."""

    __tablename__ = "lessons"

    id: Mapped[int] = mapped_column(primary_key=True)
    certification_id: Mapped[int] = mapped_column(ForeignKey("certifications.id"))
    domain_id: Mapped[int] = mapped_column(ForeignKey("domains.id", ondelete="CASCADE"), index=True)  # módulo
    title: Mapped[str] = mapped_column(String(200))
    position: Mapped[int] = mapped_column(Integer, default=0)
    done_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Practice(Base):
    """Ejercicio o proyecto de un curso."""

    __tablename__ = "practices"

    id: Mapped[int] = mapped_column(primary_key=True)
    certification_id: Mapped[int] = mapped_column(ForeignKey("certifications.id"))
    domain_id: Mapped[int | None] = mapped_column(ForeignKey("domains.id", ondelete="SET NULL"))  # módulo
    title: Mapped[str] = mapped_column(String(200))
    status: Mapped[str] = mapped_column(String(20), default="pendiente")
    url: Mapped[str | None] = mapped_column(String(500))  # repositorio o enunciado
    notes: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Deadline(Base):
    """Fechas que cambian el plan: fin de Udemy, vencimiento del voucher, etc."""

    __tablename__ = "deadlines"

    id: Mapped[int] = mapped_column(primary_key=True)
    certification_id: Mapped[int] = mapped_column(ForeignKey("certifications.id"))
    label: Mapped[str] = mapped_column(String(200))
    due_on: Mapped[date] = mapped_column(Date)
    notes: Mapped[str] = mapped_column(Text, default="")
