from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.db import get_db
from app.deps import active_certification, check_refs, get_or_404
from app.models import Domain, Exam, ExamDomainResult
from app.schemas import ExamIn, ExamOut
from app.services.confidence import DomainScore, domain_confidence, readiness

router = APIRouter(prefix="/api", tags=["exámenes"])


def to_out(exam: Exam, weights: dict[int, float]) -> ExamOut:
    correct = sum(r.correct for r in exam.results)
    total = sum(r.total for r in exam.results)
    w_sum = sum(weights.get(r.domain_id, 0) for r in exam.results if r.total)
    weighted = (
        sum(weights.get(r.domain_id, 0) * r.correct / r.total for r in exam.results if r.total) / w_sum
        if w_sum
        else (correct / total if total else 0)
    )
    return ExamOut(
        id=exam.id,
        taken_on=exam.taken_on,
        name=exam.name,
        tool_id=exam.tool_id,
        is_retake=exam.is_retake,
        duration_minutes=exam.duration_minutes,
        notes=exam.notes,
        results=exam.results,
        correct=correct,
        total=total,
        pct=correct / total if total else 0,
        weighted_pct=weighted,
    )


def _weights(db: Session) -> dict[int, float]:
    return {d.id: d.weight for d in db.scalars(select(Domain))}


def _apply(db: Session, exam: Exam, body: ExamIn) -> None:
    check_refs(db, tool_id=body.tool_id)
    ids = [r.domain_id for r in body.results]
    if len(ids) != len(set(ids)):
        raise HTTPException(422, "Hay dominios repetidos en los resultados")
    for domain_id in ids:
        check_refs(db, domain_id=domain_id)
    exam.taken_on = body.taken_on
    exam.name = body.name
    exam.tool_id = body.tool_id
    exam.is_retake = body.is_retake
    exam.duration_minutes = body.duration_minutes
    exam.notes = body.notes
    exam.results = [ExamDomainResult(**r.model_dump()) for r in body.results]


@router.get("/exams", response_model=list[ExamOut])
def list_exams(db: Session = Depends(get_db)):
    weights = _weights(db)
    exams = db.scalars(
        select(Exam).options(selectinload(Exam.results)).order_by(Exam.taken_on.desc(), Exam.id.desc())
    )
    return [to_out(e, weights) for e in exams]


@router.post("/exams", response_model=ExamOut, status_code=201)
def create_exam(body: ExamIn, db: Session = Depends(get_db)):
    exam = Exam()
    _apply(db, exam, body)
    db.add(exam)
    db.commit()
    return to_out(exam, _weights(db))


@router.put("/exams/{exam_id}", response_model=ExamOut)
def update_exam(exam_id: int, body: ExamIn, db: Session = Depends(get_db)):
    exam = get_or_404(db, Exam, exam_id, "Examen")
    _apply(db, exam, body)
    db.commit()
    return to_out(exam, _weights(db))


@router.delete("/exams/{exam_id}", status_code=204)
def delete_exam(exam_id: int, db: Session = Depends(get_db)):
    exam = get_or_404(db, Exam, exam_id, "Examen")
    db.delete(exam)
    db.commit()


def compute_confidence(db: Session) -> dict:
    cert = active_certification(db)
    rows = db.execute(
        select(ExamDomainResult, Exam)
        .join(Exam, Exam.id == ExamDomainResult.exam_id)
        .where(Exam.is_retake.is_(False))
    ).all()
    by_domain: dict[int, list[DomainScore]] = {}
    for result, exam in rows:
        by_domain.setdefault(result.domain_id, []).append(
            DomainScore(taken_on=exam.taken_on, order=exam.id, correct=result.correct, total=result.total)
        )
    domains = []
    confs = []
    for d in cert.domains:
        c = domain_confidence(d.id, d.weight, by_domain.get(d.id, []))
        confs.append(c)
        domains.append(
            {
                "domain_id": d.id,
                "code": d.code,
                "name": d.name,
                "weight": d.weight,
                "attempts": c.attempts,
                "historic": c.historic,
                "recent": c.recent,
                "trend": c.trend,
                "history": c.history,
            }
        )
    score, coverage = readiness(confs)
    return {
        "target": cert.target_score / 100,
        "readiness": score,
        "coverage": coverage,
        "domains": domains,
    }


@router.get("/confidence")
def get_confidence(db: Session = Depends(get_db)):
    return compute_confidence(db)
