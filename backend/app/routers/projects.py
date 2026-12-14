"""Proyectos: lo que preparas (una certificación, un curso…), cada uno con sus propios datos."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import (
    Certification,
    Deadline,
    Domain,
    Exam,
    ExamDomainResult,
    Lesson,
    Mistake,
    Practice,
    StudySession,
    Tool,
)
from app.routers.exams import compute_confidence
from app.schemas import ProjectIn, ProjectOut, ProjectUpdate, TemplateOut
from app.seed import TEMPLATES
from app.services.sessions import duration_minutes
from app.services.syllabus import add_syllabus
from app.services.timeutil import today_local

router = APIRouter(prefix="/api/projects", tags=["proyectos"])


def _get(db: Session, project_id: int) -> Certification:
    cert = db.get(Certification, project_id)
    if cert is None:
        raise HTTPException(404, f"Proyecto {project_id} no existe")
    return cert


def _check_code(db: Session, code: str, exclude: int | None = None) -> None:
    for c in db.scalars(select(Certification)):
        if c.id != exclude and c.code.lower() == code.lower():
            raise HTTPException(409, f"Ya tienes un proyecto llamado «{c.code}»")


def to_out(db: Session, cert: Certification) -> ProjectOut:
    sessions = list(db.scalars(select(StudySession).where(StudySession.certification_id == cert.id)))

    def count(model) -> int:
        return db.scalar(select(func.count(model.id)).where(model.certification_id == cert.id)) or 0

    return ProjectOut.model_validate(cert).model_copy(
        update={
            "days_to_exam": (cert.exam_date - today_local()).days if cert.exam_date else None,
            "minutes": round(sum(duration_minutes(s) for s in sessions), 1),
            "sessions_count": len(sessions),
            "exams_count": count(Exam),
            "questions_count": count(Mistake),
            "lessons_total": count(Lesson),
            "lessons_done": db.scalar(
                select(func.count(Lesson.id)).where(Lesson.certification_id == cert.id, Lesson.done_at.is_not(None))
            ),
            "practices_count": count(Practice),
            "readiness": compute_confidence(db, cert)["readiness"],
        }
    )


@router.get("", response_model=list[ProjectOut])
def list_projects(db: Session = Depends(get_db)):
    return [to_out(db, c) for c in db.scalars(select(Certification).order_by(Certification.id))]


@router.get("/templates", response_model=list[TemplateOut])
def list_templates():
    """Certificaciones con dominios oficiales, para no tener que escribirlos."""
    return [{**t, "domains": [{"name": n, "weight": w} for _, n, w in t["domains"]]} for t in TEMPLATES]


@router.post("", response_model=ProjectOut, status_code=201)
def create_project(body: ProjectIn, db: Session = Depends(get_db)):
    _check_code(db, body.code)
    names = [d.name.strip() for d in body.domains]
    if any(not n for n in names):
        raise HTTPException(422, "Hay un tema sin nombre")
    if repeated := next((n for i, n in enumerate(names) if n.lower() in {x.lower() for x in names[:i]}), None):
        raise HTTPException(422, f"El tema «{repeated}» está repetido")
    if body.copy_tools_from is not None:
        _get(db, body.copy_tools_from)

    cert = Certification(**body.model_dump(exclude={"domains", "modules", "copy_tools_from"}), is_active=False)
    db.add(cert)
    db.flush()
    for i, (name, d) in enumerate(zip(names, body.domains)):
        db.add(Domain(certification_id=cert.id, code=f"D{i + 1}", name=name, weight=d.weight, position=i))
    db.flush()
    add_syllabus(db, cert, body.modules)
    if body.copy_tools_from is not None:
        tools = select(Tool).where(Tool.certification_id == body.copy_tools_from, Tool.is_active.is_(True))
        for t in db.scalars(tools.order_by(Tool.id)):
            # La fase no se copia: es del plan del otro proyecto.
            fields = ("name", "purpose", "default_kind", "url", "image", "expires_on")
            db.add(Tool(certification_id=cert.id, **{k: getattr(t, k) for k in fields}))
    db.commit()
    return to_out(db, cert)


@router.patch("/{project_id}", response_model=ProjectOut)
def update_project(project_id: int, body: ProjectUpdate, db: Session = Depends(get_db)):
    cert = _get(db, project_id)
    if body.code is not None:
        _check_code(db, body.code, exclude=cert.id)
    for key, value in body.model_dump(exclude_unset=True).items():
        setattr(cert, key, value)
    db.commit()
    return to_out(db, cert)


def _activate(db: Session, project_id: int) -> None:
    db.execute(update(Certification).values(is_active=Certification.id == project_id))


@router.post("/{project_id}/activate", status_code=204)
def activate_project(project_id: int, db: Session = Depends(get_db)):
    """Lo recuerda como el último abierto: es el que se muestra al volver a entrar."""
    _get(db, project_id)
    _activate(db, project_id)
    db.commit()


@router.delete("/{project_id}", status_code=204)
def delete_project(project_id: int, db: Session = Depends(get_db)):
    """Borra el proyecto y TODO lo que contiene."""
    cert = _get(db, project_id)
    other = db.scalar(select(Certification.id).where(Certification.id != cert.id).order_by(Certification.id).limit(1))
    if other is None:
        raise HTTPException(409, "Debe quedar al menos un proyecto")
    running = select(StudySession.id).where(
        StudySession.certification_id == cert.id, StudySession.ended_at.is_(None)
    )
    if db.scalar(running.limit(1)) is not None:
        raise HTTPException(409, f"{cert.code} tiene el temporizador en marcha. Termínalo antes de borrar el proyecto.")

    was_active = cert.is_active
    exam_ids = select(Exam.id).where(Exam.certification_id == cert.id)
    db.execute(delete(ExamDomainResult).where(ExamDomainResult.exam_id.in_(exam_ids)))
    for model in (Mistake, Exam, StudySession, Deadline, Tool, Lesson, Practice, Domain):
        db.execute(delete(model).where(model.certification_id == cert.id))
    db.execute(delete(Certification).where(Certification.id == cert.id))
    if was_active:
        _activate(db, other)
    db.commit()
