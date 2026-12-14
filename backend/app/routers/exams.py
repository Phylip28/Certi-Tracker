from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.db import get_db
from app.deps import CurrentProject, check_refs, get_or_404
from app.models import Certification, Exam, ExamDomainResult, Mistake
from app.schemas import ExamIn, ExamOut
from app.services.confidence import DomainScore, domain_confidence, overall_confidence, readiness

router = APIRouter(prefix="/api", tags=["exámenes"])


def to_out(exam: Exam, weights: dict[int, float]) -> ExamOut:
    rs = [r for r in exam.results if r.total]
    w_sum = sum(weights.get(r.domain_id, 0) for r in rs)
    weighted = sum(weights.get(r.domain_id, 0) * r.correct / r.total for r in rs) / w_sum if w_sum else None
    return ExamOut(
        id=exam.id,
        taken_on=exam.taken_on,
        tool_id=exam.tool_id,
        name=exam.name,
        questions_total=exam.questions_total,
        duration_minutes=exam.duration_minutes,
        score_pct=exam.score_pct,
        is_retake=exam.is_retake,
        notes=exam.notes,
        results=exam.results,
        correct_estimate=round(exam.questions_total * exam.score_pct / 100),
        wrong_logged=sum(1 for q in exam.questions if q.status == "fallada"),
        unsure_logged=sum(1 for q in exam.questions if q.status == "dudosa"),
        weighted_pct=weighted,
    )


def _weights(project: Certification) -> dict[int, float]:
    return {d.id: d.weight for d in project.domains}


def _apply(db: Session, project: Certification, exam: Exam, body: ExamIn) -> None:
    check_refs(db, project, tool_id=body.tool_id)
    ids = [r.domain_id for r in body.results]
    if len(ids) != len(set(ids)):
        raise HTTPException(422, "Hay dominios repetidos en el desglose")
    for domain_id in ids:
        check_refs(db, project, domain_id=domain_id)
    if body.results and sum(r.total for r in body.results) > body.questions_total:
        raise HTTPException(422, "El desglose por dominio suma más preguntas que el examen")
    for key in ("taken_on", "tool_id", "name", "questions_total", "duration_minutes", "score_pct", "is_retake", "notes"):
        setattr(exam, key, getattr(body, key))
    exam.results = [ExamDomainResult(**r.model_dump()) for r in body.results]


def _load(db: Session, project: Certification, exam_id: int) -> Exam:
    exam = db.scalar(
        select(Exam)
        .options(selectinload(Exam.results), selectinload(Exam.questions))
        .where(Exam.id == exam_id, Exam.certification_id == project.id)
    )
    if exam is None:
        raise HTTPException(404, f"Examen {exam_id} no existe")
    return exam


@router.get("/exams", response_model=list[ExamOut])
def list_exams(project: CurrentProject, db: Session = Depends(get_db)):
    weights = _weights(project)
    exams = db.scalars(
        select(Exam)
        .where(Exam.certification_id == project.id)
        .options(selectinload(Exam.results), selectinload(Exam.questions))
        .order_by(Exam.taken_on.desc(), Exam.id.desc())
    )
    return [to_out(e, weights) for e in exams]


@router.get("/exams/{exam_id}", response_model=ExamOut)
def get_exam(exam_id: int, project: CurrentProject, db: Session = Depends(get_db)):
    return to_out(_load(db, project, exam_id), _weights(project))


@router.post("/exams", response_model=ExamOut, status_code=201)
def create_exam(body: ExamIn, project: CurrentProject, db: Session = Depends(get_db)):
    exam = Exam(certification_id=project.id)
    _apply(db, project, exam, body)
    db.add(exam)
    db.commit()
    return to_out(_load(db, project, exam.id), _weights(project))


@router.put("/exams/{exam_id}", response_model=ExamOut)
def update_exam(exam_id: int, body: ExamIn, project: CurrentProject, db: Session = Depends(get_db)):
    exam = _load(db, project, exam_id)
    _apply(db, project, exam, body)
    db.commit()
    return to_out(_load(db, project, exam_id), _weights(project))


@router.delete("/exams/{exam_id}", status_code=204)
def delete_exam(exam_id: int, project: CurrentProject, delete_questions: bool = False, db: Session = Depends(get_db)):
    """Por defecto las preguntas anotadas se conservan en Errores (sin examen)."""
    exam = get_or_404(db, project, Exam, exam_id, "Examen")
    if delete_questions:
        for q in db.scalars(select(Mistake).where(Mistake.exam_id == exam_id)):
            db.delete(q)
    db.delete(exam)
    db.commit()


def compute_confidence(db: Session, project: Certification) -> dict:
    exams = list(db.scalars(select(Exam).where(Exam.certification_id == project.id, Exam.is_retake.is_(False))))
    overall = overall_confidence(
        [DomainScore(e.taken_on, e.id, round(e.score_pct * 100), 10000) for e in exams if e.questions_total]
    )

    rows = db.execute(
        select(ExamDomainResult, Exam)
        .join(Exam, Exam.id == ExamDomainResult.exam_id)
        .where(Exam.certification_id == project.id, Exam.is_retake.is_(False))
    ).all()
    by_domain: dict[int, list[DomainScore]] = {}
    for result, exam in rows:
        by_domain.setdefault(result.domain_id, []).append(
            DomainScore(taken_on=exam.taken_on, order=exam.id, correct=result.correct, total=result.total)
        )
    domains, confs = [], []
    for d in project.domains:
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
    domain_score, coverage = readiness(confs)
    return {
        "target": project.target_score / 100,
        # Preparación = puntaje reciente de los simulacros (últimos 3, pesos 3-2-1).
        "readiness": overall.recent,
        "overall": {
            "attempts": overall.attempts,
            "recent": overall.recent,
            "historic": overall.historic,
            "trend": overall.trend,
            "history": overall.history,
        },
        "domain_readiness": domain_score,
        "coverage": coverage,
        "domains": domains,
    }


@router.get("/confidence")
def get_confidence(project: CurrentProject, db: Session = Depends(get_db)):
    return compute_confidence(db, project)
