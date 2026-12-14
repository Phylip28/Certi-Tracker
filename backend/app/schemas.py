from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator

Kind = Literal["teoria", "practica", "evaluacion"]
QuestionStatus = Literal["fallada", "dudosa"]
ProjectKind = Literal["certificacion", "curso"]
PracticeStatus = Literal["pendiente", "en_curso", "hecha"]

# Texto de una línea: sin espacios a los lados y nunca vacío.
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# --- Proyectos y dominios -------------------------------------------------


class DomainOut(ORM):
    id: int
    code: str
    name: str
    weight: float
    position: int


class DomainIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    code: str | None = Field(None, max_length=20)  # si falta, se asigna D1, D2…
    weight: float = Field(0, ge=0, le=1)  # 0.30 = 30 %


class ProjectOut(ORM):
    id: int
    code: str
    name: str
    kind: ProjectKind
    exam_date: date | None
    target_score: int
    daily_goal_minutes: int
    exam_questions: int | None
    exam_minutes: int | None
    is_active: bool
    domains: list[DomainOut]
    # Resumen, para la lista de proyectos.
    days_to_exam: int | None = None
    minutes: float = 0
    sessions_count: int = 0
    exams_count: int = 0
    questions_count: int = 0
    lessons_total: int = 0
    lessons_done: int = 0
    practices_count: int = 0
    readiness: float | None = None


class ProjectIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    code: str = Field(min_length=1, max_length=60)  # nombre del proyecto
    name: str = Field("", max_length=120)  # certificación o curso
    kind: ProjectKind = "certificacion"
    exam_date: date | None = None
    exam_questions: int | None = Field(None, ge=1, le=1000)
    exam_minutes: int | None = Field(None, ge=1, le=24 * 60)
    domains: list[DomainIn] = Field([], max_length=50)
    modules: list["ModuleIn"] = Field([], max_length=100)  # temario, si es un curso
    copy_tools_from: int | None = None  # proyecto del que se copian las herramientas activas


class ProjectUpdate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    code: str | None = Field(None, min_length=1, max_length=60)
    name: str | None = Field(None, max_length=120)
    kind: ProjectKind | None = None
    exam_date: date | None = None
    target_score: int | None = Field(None, ge=1, le=100)
    daily_goal_minutes: int | None = Field(None, ge=0, le=24 * 60)
    exam_questions: int | None = Field(None, ge=1, le=1000)
    exam_minutes: int | None = Field(None, ge=1, le=24 * 60)

    @field_validator("code", "name", "kind", "target_score", "daily_goal_minutes")
    @classmethod
    def _not_null(cls, v):
        # Se pueden omitir, pero no borrar. (No corre sobre los valores por defecto.)
        if v is None:
            raise ValueError("Este dato no puede quedar vacío")
        return v


class TemplateDomain(BaseModel):
    name: str
    weight: float


class TemplateOut(BaseModel):
    """Punto de partida para el formulario: nada de esto queda atado al proyecto."""

    provider: str
    code: str
    name: str
    exam_questions: int | None
    exam_minutes: int | None
    domains: list[TemplateDomain]


# --- Herramientas ---------------------------------------------------------------


class ToolBase(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    purpose: str = ""
    phase: str = ""
    default_kind: Kind = "teoria"
    url: str | None = None
    image: str | None = Field(None, max_length=400_000)  # data URL de una imagen pequeña
    expires_on: date | None = None
    is_active: bool = True

    @model_validator(mode="after")
    def _check_image(self):
        if self.image and not self.image.startswith("data:image/"):
            raise ValueError("La imagen debe ser un data URL (data:image/…)")
        return self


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
    """Datos con los que se cierra la sesión. Lo que no venga queda como estaba."""

    kind: Kind | None = None
    notes: str | None = None
    topic: str | None = Field(None, max_length=200)
    tool_id: int | None = None
    domain_id: int | None = None


class SessionOut(ORM):
    id: int
    certification_id: int  # el temporizador es uno solo: puede ser de otro proyecto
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
            raise ValueError("En un dominio, las correctas no pueden ser más que el total")
        return self


class ExamIn(BaseModel):
    taken_on: date
    tool_id: int | None = None  # fuente del examen
    name: str = Field("", max_length=200)  # detalle opcional: "Set 3", "Modo examen"…
    questions_total: int = Field(gt=0, le=1000)
    duration_minutes: int | None = Field(None, ge=0, le=24 * 60)
    score_pct: float = Field(ge=0, le=100)
    is_retake: bool = False
    notes: str = ""
    results: list[DomainResultIn] = []  # desglose por dominio, opcional


class DomainResultOut(ORM):
    domain_id: int
    correct: int
    total: int


class ExamOut(ORM):
    id: int
    taken_on: date
    tool_id: int | None
    name: str
    questions_total: int
    duration_minutes: int | None
    score_pct: float
    is_retake: bool
    notes: str
    results: list[DomainResultOut]
    correct_estimate: int  # preguntas correctas según el puntaje
    wrong_logged: int  # preguntas anotadas como falladas
    unsure_logged: int  # preguntas anotadas como dudosas
    weighted_pct: float | None  # ponderado por peso de dominio, si hay desglose


# --- Errores / tarjetas -------------------------------------------------------------


class MistakeIn(BaseModel):
    status: QuestionStatus = "fallada"
    source: str = ""
    exam_id: int | None = None
    question_number: int | None = Field(None, ge=1)
    tool_id: int | None = None
    domain_id: int | None = None
    service: str = ""
    question: str = Field(min_length=1)
    my_answer: str = ""
    correct_answer: str = ""
    pattern: str = ""


class MistakeOut(MistakeIn, ORM):
    id: int
    box: int
    next_review_on: date
    last_reviewed_on: date | None
    review_count: int
    created_at: datetime


class ReviewIn(BaseModel):
    correct: bool


# --- Temario y prácticas de un curso --------------------------------------------------


class LessonIn(BaseModel):
    domain_id: int  # módulo
    title: Title


class LessonUpdate(BaseModel):
    title: Title | None = None
    done: bool | None = None


class LessonOut(ORM):
    id: int
    domain_id: int
    title: str
    position: int
    done_at: datetime | None


class ModuleIn(BaseModel):
    name: Name
    lessons: list[Title] = Field([], max_length=500)


class SyllabusIn(BaseModel):
    modules: list[ModuleIn] = Field(min_length=1, max_length=100)


class MoveIn(BaseModel):
    delta: Literal[-1, 1]  # subir o bajar un puesto


def _web_url(v: str | None) -> str | None:
    """Acepta «github.com/…» sin el https, y rechaza lo que no sea una página web."""
    v = (v or "").strip()
    if not v:
        return None
    if not v.lower().startswith(("http://", "https://")):
        if ":" in v.split("/")[0]:
            raise ValueError("El enlace debe ser una página web (https://…)")
        v = f"https://{v}"
    return v


WebUrl = Annotated[str | None, Field(max_length=490), AfterValidator(_web_url)]


class PracticeIn(BaseModel):
    title: Title
    status: PracticeStatus = "pendiente"
    domain_id: int | None = None
    url: WebUrl = None
    notes: str = ""


class PracticeUpdate(BaseModel):
    title: Title | None = None
    status: PracticeStatus | None = None
    domain_id: int | None = None
    url: WebUrl = None
    notes: str | None = None

    @field_validator("title", "status", "notes")
    @classmethod
    def _not_null(cls, v):
        if v is None:
            raise ValueError("Este dato no puede quedar vacío")
        return v


class PracticeOut(PracticeIn, ORM):
    id: int
    created_at: datetime


# --- Fechas límite -------------------------------------------------------------------


class DeadlineIn(BaseModel):
    label: str = Field(min_length=1, max_length=200)
    due_on: date
    notes: str = ""


class DeadlineOut(DeadlineIn, ORM):
    id: int
