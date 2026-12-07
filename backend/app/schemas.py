from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

Kind = Literal["teoria", "practica", "evaluacion"]


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# --- Certificación y dominios -------------------------------------------------


class DomainOut(ORM):
    id: int
    code: str
    name: str
    weight: float
    position: int


class CertificationOut(ORM):
    id: int
    code: str
    name: str
    exam_date: date | None
    target_score: int
    daily_goal_minutes: int
    domains: list[DomainOut]


class CertificationUpdate(BaseModel):
    name: str | None = None
    exam_date: date | None = None
    target_score: int | None = Field(None, ge=1, le=100)
    daily_goal_minutes: int | None = Field(None, ge=0, le=24 * 60)


# --- Herramientas ---------------------------------------------------------------


class ToolBase(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    purpose: str = ""
    phase: str = ""
    default_kind: Kind = "teoria"
    url: str | None = None
    expires_on: date | None = None
    is_active: bool = True


class ToolIn(ToolBase):
    pass


class ToolOut(ToolBase, ORM):
    id: int
    minutes: float = 0  # tiempo total registrado con esta herramienta


# --- Sesiones -----------------------------------------------------------------------


class SessionStart(BaseModel):
    kind: Kind | None = None  # si no viene, se toma el de la herramienta
    topic: str = ""
    tool_id: int | None = None
    domain_id: int | None = None


class SessionManual(BaseModel):
    started_at: datetime
    minutes: int = Field(gt=0, le=24 * 60)
    kind: Kind | None = None
    topic: str = ""
    notes: str = ""
    tool_id: int | None = None
    domain_id: int | None = None


class SessionUpdate(BaseModel):
    kind: Kind | None = None
    topic: str | None = None
    notes: str | None = None
    tool_id: int | None = None
    domain_id: int | None = None
    started_at: datetime | None = None
    minutes: int | None = Field(None, gt=0, le=24 * 60)


class SessionStop(BaseModel):
    notes: str | None = None
    topic: str | None = None


class SessionOut(ORM):
    id: int
    started_at: datetime
    ended_at: datetime | None
    paused_at: datetime | None
    kind: str
    topic: str
    notes: str
    tool_id: int | None
    domain_id: int | None
    elapsed_seconds: int
    is_running: bool
    is_paused: bool


# --- Exámenes -------------------------------------------------------------------------


class DomainResultIn(BaseModel):
    domain_id: int
    correct: int = Field(ge=0)
    total: int = Field(gt=0)

    @model_validator(mode="after")
    def _check(self):
        if self.correct > self.total:
            raise ValueError("correct no puede ser mayor que total")
        return self


class ExamIn(BaseModel):
    taken_on: date
    name: str = Field(min_length=1, max_length=200)
    tool_id: int | None = None
    is_retake: bool = False
    duration_minutes: int | None = Field(None, ge=0)
    notes: str = ""
    results: list[DomainResultIn] = Field(min_length=1)


class DomainResultOut(ORM):
    domain_id: int
    correct: int
    total: int


class ExamOut(ORM):
    id: int
    taken_on: date
    name: str
    tool_id: int | None
    is_retake: bool
    duration_minutes: int | None
    notes: str
    results: list[DomainResultOut]
    correct: int
    total: int
    pct: float
    weighted_pct: float  # ponderado por el peso oficial de cada dominio


# --- Errores / tarjetas -------------------------------------------------------------


class MistakeIn(BaseModel):
    source: str = ""
    exam_id: int | None = None
    tool_id: int | None = None
    domain_id: int | None = None
    service: str = ""
    question: str = Field(min_length=1)
    my_answer: str = ""
    pattern: str = Field(min_length=1)


class MistakeOut(MistakeIn, ORM):
    id: int
    box: int
    next_review_on: date
    last_reviewed_on: date | None
    review_count: int
    created_at: datetime


class ReviewIn(BaseModel):
    correct: bool


# --- Fechas límite -------------------------------------------------------------------


class DeadlineIn(BaseModel):
    label: str = Field(min_length=1, max_length=200)
    due_on: date
    notes: str = ""


class DeadlineOut(DeadlineIn, ORM):
    id: int
