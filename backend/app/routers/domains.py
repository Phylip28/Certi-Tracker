"""Dominios del proyecto. Las plantillas traen los oficiales de cada certificación,
pero se pueden renombrar, reponderar, ordenar, borrar y agregar. En un curso son sus módulos."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import CurrentProject, get_or_404
from app.models import Certification, Domain, ExamDomainResult
from app.schemas import DomainIn, DomainOut, MoveIn
from app.services.ordering import move
from app.services.syllabus import next_code, next_position, ordered_domains

router = APIRouter(prefix="/api/domains", tags=["dominios"])


def _label(project: Certification) -> str:
    return "módulo" if project.kind == "curso" else "dominio"


def _check_unique(db: Session, project: Certification, name: str, code: str | None, exclude: int | None = None) -> None:
    for d in ordered_domains(db, project.id):
        if d.id == exclude:
            continue
        if d.name.strip().lower() == name.strip().lower():
            raise HTTPException(409, f"Ya existe un {_label(project)} llamado «{d.name}»")
        if code and d.code.strip().lower() == code.strip().lower():
            raise HTTPException(409, f"Ya existe un dominio con el código {d.code}")


@router.get("", response_model=list[DomainOut])
def list_domains(project: CurrentProject, db: Session = Depends(get_db)):
    return project.domains


@router.post("", response_model=DomainOut, status_code=201)
def create_domain(body: DomainIn, project: CurrentProject, db: Session = Depends(get_db)):
    _check_unique(db, project, body.name, body.code)
    d = Domain(
        certification_id=project.id,
        code=(body.code or "").strip() or next_code(db, project.id),
        name=body.name.strip(),
        weight=body.weight,
        position=next_position(ordered_domains(db, project.id)),
    )
    db.add(d)
    db.commit()
    return d


@router.put("/{domain_id}", response_model=DomainOut)
def update_domain(domain_id: int, body: DomainIn, project: CurrentProject, db: Session = Depends(get_db)):
    d = get_or_404(db, project, Domain, domain_id, "Dominio")
    _check_unique(db, project, body.name, body.code, exclude=d.id)
    d.name = body.name.strip()
    d.weight = body.weight
    if body.code and body.code.strip():
        d.code = body.code.strip()
    db.commit()
    return d


@router.post("/{domain_id}/move", status_code=204)
def move_domain(domain_id: int, body: MoveIn, project: CurrentProject, db: Session = Depends(get_db)):
    d = get_or_404(db, project, Domain, domain_id, "Dominio")
    move(ordered_domains(db, project.id), d, body.delta)
    db.commit()


@router.delete("/{domain_id}", status_code=204)
def delete_domain(domain_id: int, project: CurrentProject, db: Session = Depends(get_db)):
    """Borra el dominio, sus resultados en los desgloses y sus lecciones. Las sesiones, preguntas
    y prácticas que lo usaban se conservan, sin dominio."""
    d = get_or_404(db, project, Domain, domain_id, "Dominio")
    if project.kind != "curso" and len(project.domains) <= 1:
        raise HTTPException(409, "Debe quedar al menos un dominio")
    for r in db.scalars(select(ExamDomainResult).where(ExamDomainResult.domain_id == domain_id)):
        db.delete(r)
    db.delete(d)
    db.commit()
