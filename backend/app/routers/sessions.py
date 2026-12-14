from datetime import date, datetime, time, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_db
from app.deps import CurrentProject, check_refs, get_or_404
from app.models import Certification, StudySession, Tool
from app.schemas import SessionManual, SessionOut, SessionStart, SessionStop, SessionUpdate
from app.services.sessions import elapsed_seconds
from app.services.timeutil import as_utc, now_utc

router = APIRouter(prefix="/api/sessions", tags=["sesiones"])


def to_out(s: StudySession) -> SessionOut:
    return SessionOut(
        id=s.id,
        certification_id=s.certification_id,
        started_at=as_utc(s.started_at),
        ended_at=as_utc(s.ended_at) if s.ended_at else None,
        paused_at=as_utc(s.paused_at) if s.paused_at else None,
        kind=s.kind,
        topic=s.topic,
        notes=s.notes,
        tool_id=s.tool_id,
        domain_id=s.domain_id,
        elapsed_seconds=elapsed_seconds(s),
        is_running=s.ended_at is None,
        is_paused=s.ended_at is None and s.paused_at is not None,
    )


def _resolve_kind(db: Session, kind: str | None, tool_id: int | None) -> str:
    if kind:
        return kind
    if tool_id is not None:
        tool = db.get(Tool, tool_id)
        if tool:
            return tool.default_kind
    return "teoria"


def _running(db: Session) -> StudySession | None:
    """El temporizador es uno solo, sin importar el proyecto: estudias una cosa a la vez."""
    return db.scalar(select(StudySession).where(StudySession.ended_at.is_(None)))


@router.get("", response_model=list[SessionOut])
def list_sessions(
    project: CurrentProject,
    start: date | None = Query(None, alias="from"),
    end: date | None = Query(None, alias="to"),
    limit: int = Query(200, le=2000),
    db: Session = Depends(get_db),
):
    q = select(StudySession).where(StudySession.certification_id == project.id).order_by(StudySession.started_at.desc())
    if start:
        q = q.where(StudySession.started_at >= datetime.combine(start, time.min, settings.tz))
    if end:
        q = q.where(
            StudySession.started_at < datetime.combine(end + timedelta(days=1), time.min, settings.tz)
        )
    return [to_out(s) for s in db.scalars(q.limit(limit))]


@router.get("/active", response_model=SessionOut | None)
def active_session(db: Session = Depends(get_db)):
    s = _running(db)
    return to_out(s) if s else None


@router.post("/start", response_model=SessionOut, status_code=201)
def start_session(body: SessionStart, project: CurrentProject, db: Session = Depends(get_db)):
    if running := _running(db):
        code = db.get(Certification, running.certification_id).code
        raise HTTPException(409, f"Ya hay un temporizador en marcha en {code}. Termínalo antes de iniciar otro.")
    check_refs(db, project, tool_id=body.tool_id, domain_id=body.domain_id)
    s = StudySession(
        certification_id=project.id,
        started_at=now_utc(),
        kind=_resolve_kind(db, body.kind, body.tool_id),
        topic=body.topic,
        tool_id=body.tool_id,
        domain_id=body.domain_id,
    )
    db.add(s)
    db.commit()
    return to_out(s)


@router.post("/{session_id}/pause", response_model=SessionOut)
def pause_session(session_id: int, project: CurrentProject, db: Session = Depends(get_db)):
    s = get_or_404(db, project, StudySession, session_id, "Sesión")
    if s.ended_at is not None:
        raise HTTPException(409, "La sesión ya terminó")
    if s.paused_at is None:
        s.paused_at = now_utc()
        db.commit()
    return to_out(s)


@router.post("/{session_id}/resume", response_model=SessionOut)
def resume_session(session_id: int, project: CurrentProject, db: Session = Depends(get_db)):
    s = get_or_404(db, project, StudySession, session_id, "Sesión")
    if s.ended_at is not None:
        raise HTTPException(409, "La sesión ya terminó")
    if s.paused_at is not None:
        s.paused_seconds += int((now_utc() - as_utc(s.paused_at)).total_seconds())
        s.paused_at = None
        db.commit()
    return to_out(s)


@router.post("/{session_id}/stop", response_model=SessionOut)
def stop_session(session_id: int, body: SessionStop, project: CurrentProject, db: Session = Depends(get_db)):
    s = get_or_404(db, project, StudySession, session_id, "Sesión")
    if s.ended_at is not None:
        raise HTTPException(409, "La sesión ya terminó")
    check_refs(db, project, tool_id=body.tool_id, domain_id=body.domain_id)
    now = now_utc()
    if s.paused_at is not None:
        s.paused_seconds += int((now - as_utc(s.paused_at)).total_seconds())
        s.paused_at = None
    s.ended_at = now
    for key, value in body.model_dump(exclude_unset=True).items():
        # Herramienta y dominio se pueden quitar; lo demás no puede quedar en NULL.
        if value is not None or key in ("tool_id", "domain_id"):
            setattr(s, key, value)
    db.commit()
    return to_out(s)


@router.post("", response_model=SessionOut, status_code=201)
def create_manual(body: SessionManual, project: CurrentProject, db: Session = Depends(get_db)):
    """Registrar una sesión que no se cronometró."""
    check_refs(db, project, tool_id=body.tool_id, domain_id=body.domain_id)
    started = as_utc(body.started_at)
    s = StudySession(
        certification_id=project.id,
        started_at=started,
        ended_at=started + timedelta(minutes=body.minutes),
        kind=_resolve_kind(db, body.kind, body.tool_id),
        topic=body.topic,
        notes=body.notes,
        tool_id=body.tool_id,
        domain_id=body.domain_id,
    )
    db.add(s)
    db.commit()
    return to_out(s)


@router.patch("/{session_id}", response_model=SessionOut)
def update_session(session_id: int, body: SessionUpdate, project: CurrentProject, db: Session = Depends(get_db)):
    s = get_or_404(db, project, StudySession, session_id, "Sesión")
    data = body.model_dump(exclude_unset=True)
    check_refs(db, project, tool_id=data.get("tool_id"), domain_id=data.get("domain_id"))
    minutes = data.pop("minutes", None)
    if "started_at" in data and data["started_at"] is not None:
        data["started_at"] = as_utc(data["started_at"])
    for key, value in data.items():
        if key == "kind" and value is None:
            continue
        setattr(s, key, value)
    if minutes is not None:
        if s.ended_at is None:
            raise HTTPException(409, "No se puede fijar la duración de una sesión en curso")
        s.paused_seconds = 0
        s.paused_at = None
        s.ended_at = as_utc(s.started_at) + timedelta(minutes=minutes)
    elif "started_at" in data and s.ended_at is not None and as_utc(s.ended_at) < as_utc(s.started_at):
        raise HTTPException(422, "El inicio no puede quedar después del fin")
    db.commit()
    return to_out(s)


@router.delete("/{session_id}", status_code=204)
def delete_session(session_id: int, project: CurrentProject, db: Session = Depends(get_db)):
    s = get_or_404(db, project, StudySession, session_id, "Sesión")
    db.delete(s)
    db.commit()
