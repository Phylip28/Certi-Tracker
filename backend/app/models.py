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
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base

# Tipos de sesión: teoría (cursos, lectura), práctica (labs, consola, proyectos)
# y evaluación (simulacros y quizzes), separada para no inflar la práctica.
SESSION_KINDS = ("teoria", "practica", "evaluacion")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Certification(Base):
    """La meta grande. Hoy solo hay una (SAA-C03), pero el modelo admite varias
    para la ruta SAA → CloudOps → DevOps Professional."""

    __tablename__ = "certifications"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(20), unique=True)
    name: Mapped[str] = mapped_column(String(120))
    exam_date: Mapped[date | None] = mapped_column(Date)
    target_score: Mapped[int] = mapped_column(Integer, default=80)  # % en simulacros
    daily_goal_minutes: Mapped[int] = mapped_column(Integer, default=90)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)

    domains: Mapped[list["Domain"]] = relationship(
        back_populates="certification", order_by="Domain.position"
    )


class Domain(Base):
    """Dominio oficial del examen, con su peso en la nota."""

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

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120), unique=True)
    purpose: Mapped[str] = mapped_column(Text, default="")
    phase: Mapped[str] = mapped_column(String(60), default="")
    default_kind: Mapped[str] = mapped_column(String(20), default="teoria")
    url: Mapped[str | None] = mapped_column(String(500))
    expires_on: Mapped[date | None] = mapped_column(Date)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class StudySession(Base):
    """Una sesión de estudio. Si ended_at es NULL, es el temporizador en curso."""

    __tablename__ = "study_sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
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
    """Un simulacro o quiz con resultado por dominio."""

    __tablename__ = "exams"

    id: Mapped[int] = mapped_column(primary_key=True)
    taken_on: Mapped[date] = mapped_column(Date)
    name: Mapped[str] = mapped_column(String(200))
    tool_id: Mapped[int | None] = mapped_column(ForeignKey("tools.id", ondelete="SET NULL"))
    # Repetir un simulacro infla el puntaje: se muestra, pero no cuenta para la confianza.
    is_retake: Mapped[bool] = mapped_column(Boolean, default=False)
    duration_minutes: Mapped[int | None] = mapped_column(Integer)
    notes: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    tool: Mapped[Tool | None] = relationship()
    results: Mapped[list["ExamDomainResult"]] = relationship(
        back_populates="exam", cascade="all, delete-orphan"
    )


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
    """Pregunta fallada, escrita con tus palabras. También es una tarjeta de repaso
    (sistema Leitner: caja 1 = repasar pronto, caja 5 = dominada)."""

    __tablename__ = "mistakes"

    id: Mapped[int] = mapped_column(primary_key=True)
    source: Mapped[str] = mapped_column(String(200), default="")
    exam_id: Mapped[int | None] = mapped_column(ForeignKey("exams.id", ondelete="SET NULL"))
    tool_id: Mapped[int | None] = mapped_column(ForeignKey("tools.id", ondelete="SET NULL"))
    domain_id: Mapped[int | None] = mapped_column(ForeignKey("domains.id", ondelete="SET NULL"))
    service: Mapped[str] = mapped_column(String(120), default="")
    question: Mapped[str] = mapped_column(Text)  # qué preguntaban
    my_answer: Mapped[str] = mapped_column(Text, default="")  # qué respondí
    pattern: Mapped[str] = mapped_column(Text)  # el patrón correcto, con mis palabras
    box: Mapped[int] = mapped_column(Integer, default=1)
    next_review_on: Mapped[date] = mapped_column(Date)
    last_reviewed_on: Mapped[date | None] = mapped_column(Date)
    review_count: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    tool: Mapped[Tool | None] = relationship()
    domain: Mapped[Domain | None] = relationship()


class Deadline(Base):
    """Fechas que cambian el plan: fin de Udemy, vencimiento del voucher, etc."""

    __tablename__ = "deadlines"

    id: Mapped[int] = mapped_column(primary_key=True)
    label: Mapped[str] = mapped_column(String(200))
    due_on: Mapped[date] = mapped_column(Date)
    notes: Mapped[str] = mapped_column(Text, default="")
