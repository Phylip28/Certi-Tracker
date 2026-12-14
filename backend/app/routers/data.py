"""Respaldo completo en JSON, con todos los proyectos. Sirve también para migrar a la versión en la nube."""

from datetime import date, datetime

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse
from sqlalchemy import Date, DateTime, delete, select, text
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
from app.seed import SAA_C03
from app.services.timeutil import now_utc

router = APIRouter(prefix="/api/data", tags=["respaldo"])

FORMAT_VERSION = 4
SUPPORTED_VERSIONS = (1, 2, 3, 4)
# Orden de inserción (padres primero). Se borra en orden inverso.
TABLES = [
    ("certifications", Certification),
    ("domains", Domain),
    ("tools", Tool),
    ("study_sessions", StudySession),
    ("exams", Exam),
    ("exam_domain_results", ExamDomainResult),
    ("mistakes", Mistake),
    ("deadlines", Deadline),
    ("lessons", Lesson),
    ("practices", Practice),
]


def _dump(obj) -> dict:
    out = {}
    for col in obj.__table__.columns:
        value = getattr(obj, col.key)
        out[col.key] = value.isoformat() if isinstance(value, (date, datetime)) else value
    return out


def _load(model, row: dict) -> dict:
    out = {}
    for col in model.__table__.columns:
        if col.key not in row:
            continue
        value = row[col.key]
        if value is not None and isinstance(col.type, DateTime):
            value = datetime.fromisoformat(value)
        elif value is not None and isinstance(col.type, Date):
            value = date.fromisoformat(value)
        out[col.key] = value
    return out


def _home_project(payload: dict) -> dict:
    """Proyecto al que van las filas sin dueño: los respaldos v1 y v2 tenían uno solo."""
    certs = payload.get("certifications") or []
    if not certs:
        raise HTTPException(422, "El respaldo no trae ningún proyecto")
    return next((c for c in certs if c.get("is_active")), certs[0])


def _upgrade_v1_exams(db: Session) -> None:
    """Los respaldos v1 no tienen puntaje ni cantidad de preguntas: salen del desglose."""
    for exam in db.scalars(select(Exam)):
        total = sum(r.total for r in exam.results)
        correct = sum(r.correct for r in exam.results)
        exam.questions_total = total
        exam.score_pct = 100 * correct / total if total else 0
    db.flush()


@router.get("/export")
def export_data(db: Session = Depends(get_db)):
    payload = {"format": "certi-tracker", "version": FORMAT_VERSION, "exported_at": now_utc().isoformat()}
    for name, model in TABLES:
        payload[name] = [_dump(o) for o in db.scalars(select(model).order_by(model.id))]
    filename = f"certi-tracker-{now_utc().date().isoformat()}.json"
    return JSONResponse(payload, headers={"Content-Disposition": f'attachment; filename="{filename}"'})


@router.post("/import")
def import_data(payload: dict, db: Session = Depends(get_db)):
    """Reemplaza TODOS los datos por los del respaldo."""
    if payload.get("format") != "certi-tracker" or payload.get("version") not in SUPPORTED_VERSIONS:
        raise HTTPException(422, "El archivo no es un respaldo válido de Certi-Tracker")
    home = _home_project(payload)
    try:
        for _, model in reversed(TABLES):
            db.execute(delete(model))
        counts = {}
        for name, model in TABLES:
            rows = payload.get(name, [])
            for row in rows:
                data = _load(model, row)
                if "certification_id" in model.__table__.columns:
                    data.setdefault("certification_id", home["id"])
                elif model is Certification and row["code"] == SAA_C03["code"]:
                    # Antes de la v3 el formato del examen no se guardaba: era siempre el de SAA.
                    data.setdefault("exam_questions", SAA_C03["exam_questions"])
                    data.setdefault("exam_minutes", SAA_C03["exam_minutes"])
                db.add(model(**data))
            db.flush()
            counts[name] = len(rows)
        if payload.get("version") == 1:
            _upgrade_v1_exams(db)
        if db.bind.dialect.name == "postgresql":
            for name, _ in TABLES:
                db.execute(
                    text(
                        f"SELECT setval(pg_get_serial_sequence('{name}', 'id'), "
                        f"COALESCE((SELECT MAX(id) FROM {name}), 0) + 1, false)"
                    )
                )
        db.commit()
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001 - devolvemos el motivo y no dejamos datos a medias
        db.rollback()
        raise HTTPException(422, f"No se pudo importar: {exc}") from exc
    return {"imported": counts}
