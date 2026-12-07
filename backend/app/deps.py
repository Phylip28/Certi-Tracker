from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Certification, Domain, Exam, Tool


def active_certification(db: Session) -> Certification:
    cert = db.scalar(
        select(Certification).where(Certification.is_active.is_(True)).order_by(Certification.id)
    )
    if cert is None:
        raise HTTPException(500, "No hay una certificación activa configurada")
    return cert


def check_refs(
    db: Session,
    tool_id: int | None = None,
    domain_id: int | None = None,
    exam_id: int | None = None,
) -> None:
    for model, value, label in (
        (Tool, tool_id, "herramienta"),
        (Domain, domain_id, "dominio"),
        (Exam, exam_id, "examen"),
    ):
        if value is not None and db.get(model, value) is None:
            raise HTTPException(422, f"No existe la {label} con id {value}")


def get_or_404(db: Session, model, obj_id: int, label: str):
    obj = db.get(model, obj_id)
    if obj is None:
        raise HTTPException(404, f"{label} {obj_id} no existe")
    return obj
