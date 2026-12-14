"""Prácticas de un curso: ejercicios o proyectos, con su estado y enlace."""

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import CurrentProject, check_refs, get_or_404
from app.models import Practice
from app.schemas import PracticeIn, PracticeOut, PracticeUpdate

router = APIRouter(prefix="/api/practices", tags=["prácticas"])


@router.get("", response_model=list[PracticeOut])
def list_practices(project: CurrentProject, db: Session = Depends(get_db)):
    return list(db.scalars(select(Practice).where(Practice.certification_id == project.id).order_by(Practice.id)))


@router.post("", response_model=PracticeOut, status_code=201)
def create_practice(body: PracticeIn, project: CurrentProject, db: Session = Depends(get_db)):
    check_refs(db, project, domain_id=body.domain_id)
    p = Practice(certification_id=project.id, **body.model_dump())
    db.add(p)
    db.commit()
    return p


@router.patch("/{practice_id}", response_model=PracticeOut)
def update_practice(practice_id: int, body: PracticeUpdate, project: CurrentProject, db: Session = Depends(get_db)):
    p = get_or_404(db, project, Practice, practice_id, "Práctica")
    check_refs(db, project, domain_id=body.domain_id)
    for key, value in body.model_dump(exclude_unset=True).items():
        setattr(p, key, value)
    db.commit()
    return p


@router.delete("/{practice_id}", status_code=204)
def delete_practice(practice_id: int, project: CurrentProject, db: Session = Depends(get_db)):
    db.delete(get_or_404(db, project, Practice, practice_id, "Práctica"))
    db.commit()
