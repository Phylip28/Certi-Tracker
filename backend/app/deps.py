from typing import Annotated

from fastapi import Depends, Header, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Certification, Domain, Exam, Tool


def active_certification(db: Session) -> Certification:
    cert = db.scalar(select(Certification).order_by(Certification.is_active.desc(), Certification.id).limit(1))
    if cert is None:
        raise HTTPException(500, "No hay ningún proyecto configurado")
    return cert


def current_project(
    x_project_id: Annotated[int | None, Header(description="Proyecto; si falta, el último abierto")] = None,
    db: Session = Depends(get_db),
) -> Certification:
    """Proyecto sobre el que actúa la petición.

    Viaja en cada petición, en vez de depender solo de `is_active`, para que dos pestañas
    con proyectos distintos no escriban una en el proyecto de la otra."""
    if x_project_id is None:
        return active_certification(db)
    cert = db.get(Certification, x_project_id)
    if cert is None:
        raise HTTPException(404, "Este proyecto ya no existe. Recarga la página.")
    return cert


CurrentProject = Annotated[Certification, Depends(current_project)]


def check_refs(
    db: Session,
    project: Certification,
    tool_id: int | None = None,
    domain_id: int | None = None,
    exam_id: int | None = None,
) -> None:
    """Lo que se referencia tiene que existir y ser del mismo proyecto."""
    for model, value, label in (
        (Tool, tool_id, "herramienta"),
        (Domain, domain_id, "dominio"),
        (Exam, exam_id, "examen"),
    ):
        if value is None:
            continue
        obj = db.get(model, value)
        if obj is None or obj.certification_id != project.id:
            raise HTTPException(422, f"No existe la {label} con id {value} en este proyecto")


def get_or_404(db: Session, project: Certification, model, obj_id: int, label: str):
    """Busca dentro del proyecto: lo de otro proyecto cuenta como inexistente."""
    obj = db.get(model, obj_id)
    if obj is None or obj.certification_id != project.id:
        raise HTTPException(404, f"{label} {obj_id} no existe")
    return obj
