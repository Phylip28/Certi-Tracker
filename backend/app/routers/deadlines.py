from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import CurrentProject, get_or_404
from app.models import Deadline
from app.schemas import DeadlineIn, DeadlineOut

router = APIRouter(prefix="/api/deadlines", tags=["fechas límite"])


@router.get("", response_model=list[DeadlineOut])
def list_deadlines(project: CurrentProject, db: Session = Depends(get_db)):
    return list(db.scalars(select(Deadline).where(Deadline.certification_id == project.id).order_by(Deadline.due_on)))


@router.post("", response_model=DeadlineOut, status_code=201)
def create_deadline(body: DeadlineIn, project: CurrentProject, db: Session = Depends(get_db)):
    d = Deadline(certification_id=project.id, **body.model_dump())
    db.add(d)
    db.commit()
    return d


@router.put("/{deadline_id}", response_model=DeadlineOut)
def update_deadline(deadline_id: int, body: DeadlineIn, project: CurrentProject, db: Session = Depends(get_db)):
    d = get_or_404(db, project, Deadline, deadline_id, "Fecha límite")
    for key, value in body.model_dump().items():
        setattr(d, key, value)
    db.commit()
    return d


@router.delete("/{deadline_id}", status_code=204)
def delete_deadline(deadline_id: int, project: CurrentProject, db: Session = Depends(get_db)):
    d = get_or_404(db, project, Deadline, deadline_id, "Fecha límite")
    db.delete(d)
    db.commit()
