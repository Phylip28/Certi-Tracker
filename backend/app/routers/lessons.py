"""Lecciones de un curso, agrupadas en módulos (los `Domain` del proyecto)."""

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import CurrentProject, check_refs, get_or_404
from app.models import Lesson
from app.schemas import LessonIn, LessonOut, LessonUpdate, MoveIn, SyllabusIn
from app.services.ordering import move
from app.services.syllabus import add_syllabus, next_position, ordered_lessons
from app.services.timeutil import now_utc

router = APIRouter(prefix="/api/lessons", tags=["lecciones"])


def _siblings(db: Session, domain_id: int) -> list[Lesson]:
    return list(db.scalars(select(Lesson).where(Lesson.domain_id == domain_id).order_by(Lesson.position, Lesson.id)))


@router.get("", response_model=list[LessonOut])
def list_lessons(project: CurrentProject, db: Session = Depends(get_db)):
    """En el orden del curso."""
    return ordered_lessons(db, project.id)


@router.post("", response_model=LessonOut, status_code=201)
def create_lesson(body: LessonIn, project: CurrentProject, db: Session = Depends(get_db)):
    check_refs(db, project, domain_id=body.domain_id)
    lesson = Lesson(
        certification_id=project.id, **body.model_dump(), position=next_position(_siblings(db, body.domain_id))
    )
    db.add(lesson)
    db.commit()
    return lesson


@router.post("/bulk")
def add_bulk(body: SyllabusIn, project: CurrentProject, db: Session = Depends(get_db)) -> dict[str, int]:
    """Suma un temario completo y dice cuánto agregó."""
    counts = add_syllabus(db, project, body.modules)
    db.commit()
    return counts


@router.patch("/{lesson_id}", response_model=LessonOut)
def update_lesson(lesson_id: int, body: LessonUpdate, project: CurrentProject, db: Session = Depends(get_db)):
    lesson = get_or_404(db, project, Lesson, lesson_id, "Lección")
    if body.title is not None:
        lesson.title = body.title
    if body.done is not None and body.done != (lesson.done_at is not None):
        lesson.done_at = now_utc() if body.done else None
    db.commit()
    return lesson


@router.post("/{lesson_id}/move", status_code=204)
def move_lesson(lesson_id: int, body: MoveIn, project: CurrentProject, db: Session = Depends(get_db)):
    lesson = get_or_404(db, project, Lesson, lesson_id, "Lección")
    move(_siblings(db, lesson.domain_id), lesson, body.delta)
    db.commit()


@router.delete("/{lesson_id}", status_code=204)
def delete_lesson(lesson_id: int, project: CurrentProject, db: Session = Depends(get_db)):
    db.delete(get_or_404(db, project, Lesson, lesson_id, "Lección"))
    db.commit()
