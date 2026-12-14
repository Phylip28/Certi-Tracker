"""Dominios del proyecto. Las plantillas traen los oficiales de cada certificación,
pero se pueden renombrar, reponderar, borrar y agregar."""

import re

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import CurrentProject, get_or_404
from app.models import Domain, ExamDomainResult
from app.schemas import DomainIn, DomainOut

router = APIRouter(prefix="/api/domains", tags=["dominios"])


def _next_code(db: Session, cert_id: int) -> str:
    """D1, D2… siguiente número libre."""
    nums = [
        int(m.group(1))
        for code in db.scalars(select(Domain.code).where(Domain.certification_id == cert_id))
        if (m := re.fullmatch(r"D(\d+)", code))
    ]
    return f"D{max(nums, default=0) + 1}"


def _check_unique(db: Session, cert_id: int, name: str, code: str | None, exclude: int | None = None) -> None:
    for d in db.scalars(select(Domain).where(Domain.certification_id == cert_id)):
        if d.id == exclude:
            continue
        if d.name.strip().lower() == name.strip().lower():
            raise HTTPException(409, f"Ya existe un dominio llamado «{d.name}»")
        if code and d.code.strip().lower() == code.strip().lower():
            raise HTTPException(409, f"Ya existe un dominio con el código {d.code}")


@router.get("", response_model=list[DomainOut])
def list_domains(project: CurrentProject, db: Session = Depends(get_db)):
    return project.domains


@router.post("", response_model=DomainOut, status_code=201)
def create_domain(body: DomainIn, project: CurrentProject, db: Session = Depends(get_db)):
    _check_unique(db, project.id, body.name, body.code)
    position = (db.scalar(select(func.max(Domain.position)).where(Domain.certification_id == project.id)) or 0) + 1
    d = Domain(
        certification_id=project.id,
        code=(body.code or "").strip() or _next_code(db, project.id),
        name=body.name.strip(),
        weight=body.weight,
        position=position,
    )
    db.add(d)
    db.commit()
    return d


@router.put("/{domain_id}", response_model=DomainOut)
def update_domain(domain_id: int, body: DomainIn, project: CurrentProject, db: Session = Depends(get_db)):
    d = get_or_404(db, project, Domain, domain_id, "Dominio")
    _check_unique(db, d.certification_id, body.name, body.code, exclude=d.id)
    d.name = body.name.strip()
    d.weight = body.weight
    if body.code and body.code.strip():
        d.code = body.code.strip()
    db.commit()
    return d


@router.delete("/{domain_id}", status_code=204)
def delete_domain(domain_id: int, project: CurrentProject, db: Session = Depends(get_db)):
    """Borra el dominio y sus resultados en los desgloses. Las sesiones y preguntas
    que lo usaban se conservan, sin dominio."""
    d = get_or_404(db, project, Domain, domain_id, "Dominio")
    if len(project.domains) <= 1:
        raise HTTPException(409, "Debe quedar al menos un dominio")
    for r in db.scalars(select(ExamDomainResult).where(ExamDomainResult.domain_id == domain_id)):
        db.delete(r)
    db.delete(d)
    db.commit()
