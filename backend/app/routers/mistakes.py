from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import check_refs, get_or_404
from app.models import Mistake
from app.schemas import MistakeIn, MistakeOut, ReviewIn
from app.services.leitner import apply_review, first_review
from app.services.timeutil import today_local

router = APIRouter(prefix="/api/mistakes", tags=["errores"])


@router.get("", response_model=list[MistakeOut])
def list_mistakes(
    due: bool = Query(False, description="Solo las tarjetas que toca repasar hoy"),
    domain_id: int | None = None,
    db: Session = Depends(get_db),
):
    q = select(Mistake)
    if due:
        q = q.where(Mistake.next_review_on <= today_local()).order_by(Mistake.box, Mistake.next_review_on)
    else:
        q = q.order_by(Mistake.created_at.desc())
    if domain_id is not None:
        q = q.where(Mistake.domain_id == domain_id)
    return list(db.scalars(q))


@router.post("", response_model=MistakeOut, status_code=201)
def create_mistake(body: MistakeIn, db: Session = Depends(get_db)):
    check_refs(db, tool_id=body.tool_id, domain_id=body.domain_id, exam_id=body.exam_id)
    m = Mistake(**body.model_dump(), box=1, next_review_on=first_review(today_local()))
    db.add(m)
    db.commit()
    return m


@router.put("/{mistake_id}", response_model=MistakeOut)
def update_mistake(mistake_id: int, body: MistakeIn, db: Session = Depends(get_db)):
    m = get_or_404(db, Mistake, mistake_id, "Error")
    check_refs(db, tool_id=body.tool_id, domain_id=body.domain_id, exam_id=body.exam_id)
    for key, value in body.model_dump().items():
        setattr(m, key, value)
    db.commit()
    return m


@router.post("/{mistake_id}/review", response_model=MistakeOut)
def review_mistake(mistake_id: int, body: ReviewIn, db: Session = Depends(get_db)):
    m = get_or_404(db, Mistake, mistake_id, "Error")
    today = today_local()
    m.box, m.next_review_on = apply_review(m.box, body.correct, today)
    m.last_reviewed_on = today
    m.review_count += 1
    db.commit()
    return m


@router.delete("/{mistake_id}", status_code=204)
def delete_mistake(mistake_id: int, db: Session = Depends(get_db)):
    m = get_or_404(db, Mistake, mistake_id, "Error")
    db.delete(m)
    db.commit()
