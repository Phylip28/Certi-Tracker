from collections import defaultdict
from datetime import date, datetime, time, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_db
from app.deps import CurrentProject
from app.models import PRACTICE_STATUSES, SESSION_KINDS, Certification, Deadline, Mistake, Practice, StudySession, Tool
from app.routers.exams import compute_confidence
from app.routers.sessions import to_out
from app.services.sessions import duration_minutes
from app.services.syllabus import ordered_lessons
from app.services.timeutil import local_date, now_utc, today_local

router = APIRouter(prefix="/api/stats", tags=["estadísticas"])


def _empty() -> dict[str, float]:
    return {k: 0.0 for k in SESSION_KINDS}


def _round(d: dict[str, float]) -> dict[str, float]:
    return {k: round(v, 1) for k, v in d.items()}


def streaks(active_days: set[date], today: date) -> tuple[int, int]:
    """(racha actual, mejor racha). Si hoy aún no estudias, la racha de ayer sigue viva."""
    current = 0
    day = today if today in active_days else today - timedelta(days=1)
    while day in active_days:
        current += 1
        day -= timedelta(days=1)
    best = run = 0
    prev: date | None = None
    for d in sorted(active_days):
        run = run + 1 if prev and d - prev == timedelta(days=1) else 1
        best = max(best, run)
        prev = d
    return current, best


def course_progress(db: Session, project: Certification) -> dict:
    """Cuánto va del curso y qué sigue: la primera lección sin ver, en el orden del temario."""
    lessons = ordered_lessons(db, project.id)
    following = next((x for x in lessons if x.done_at is None), None)
    modules = {d.id: d.name for d in project.domains}
    by_status = dict(
        db.execute(
            select(Practice.status, func.count(Practice.id))
            .where(Practice.certification_id == project.id)
            .group_by(Practice.status)
        ).all()
    )
    return {
        "lessons_total": len(lessons),
        "lessons_done": sum(x.done_at is not None for x in lessons),
        "next_lesson": following
        and {"id": following.id, "title": following.title, "module": modules[following.domain_id]},
        "practices": {s: by_status.get(s, 0) for s in PRACTICE_STATUSES},
    }


@router.get("/dashboard")
def dashboard(project: CurrentProject, days: int = Query(30, ge=7, le=180), db: Session = Depends(get_db)):
    today = today_local()
    week_start = today - timedelta(days=today.weekday())
    now = now_utc()

    total, week, today_kind = _empty(), _empty(), _empty()
    per_day: dict[date, dict[str, float]] = defaultdict(_empty)
    per_domain: dict[int | None, float] = defaultdict(float)
    count = 0
    active = None

    for s in db.scalars(select(StudySession).where(StudySession.certification_id == project.id)):
        minutes = duration_minutes(s, now)
        day = local_date(s.started_at)
        count += 1
        total[s.kind] += minutes
        per_day[day][s.kind] += minutes
        per_domain[s.domain_id] += minutes
        if day >= week_start:
            week[s.kind] += minutes
        if day == today:
            today_kind[s.kind] += minutes
        if s.ended_at is None:
            active = to_out(s)

    series = []
    for i in range(days - 1, -1, -1):
        d = today - timedelta(days=i)
        series.append({"date": d.isoformat(), **_round(per_day.get(d, _empty()))})

    current_streak, best_streak = streaks({d for d, v in per_day.items() if sum(v.values()) > 0}, today)

    upcoming = [
        {"label": d.label, "due_on": d.due_on.isoformat(), "days_left": (d.due_on - today).days, "source": "deadline"}
        for d in db.scalars(
            select(Deadline).where(Deadline.certification_id == project.id, Deadline.due_on >= today)
        )
    ]
    upcoming += [
        {
            "label": f"Vence: {t.name}",
            "due_on": t.expires_on.isoformat(),
            "days_left": (t.expires_on - today).days,
            "source": "tool",
        }
        for t in db.scalars(
            select(Tool).where(
                Tool.certification_id == project.id, Tool.expires_on.is_not(None), Tool.expires_on >= today
            )
        )
    ]
    upcoming.sort(key=lambda x: x["due_on"])

    domain_names = {d.id: d for d in project.domains}
    by_domain = [
        {
            "domain_id": d.id,
            "code": d.code,
            "name": d.name,
            "minutes": round(per_domain.get(d.id, 0), 1),
        }
        for d in project.domains
    ]
    unassigned = sum(v for k, v in per_domain.items() if k not in domain_names)
    if unassigned:
        by_domain.append({"domain_id": None, "code": "—", "name": "Sin módulo" if project.kind == "curso" else "Sin dominio", "minutes": round(unassigned, 1)})

    conf = compute_confidence(db, project)
    count_mistakes = select(func.count(Mistake.id)).where(Mistake.certification_id == project.id)
    reviews_due = db.scalar(count_mistakes.where(Mistake.next_review_on <= today)) or 0
    mistakes_total = db.scalar(count_mistakes.where(Mistake.status == "fallada")) or 0
    unsure_total = db.scalar(count_mistakes.where(Mistake.status == "dudosa")) or 0

    return {
        "today": today.isoformat(),
        "certification": {
            "code": project.code,
            "name": project.name,
            "kind": project.kind,
            "exam_date": project.exam_date.isoformat() if project.exam_date else None,
            "days_to_exam": (project.exam_date - today).days if project.exam_date else None,
            "daily_goal_minutes": project.daily_goal_minutes,
            "target": project.target_score / 100,
        },
        "totals": {"by_kind": _round(total), "minutes": round(sum(total.values()), 1), "sessions": count},
        "week": {"by_kind": _round(week), "minutes": round(sum(week.values()), 1), "start": week_start.isoformat()},
        "today_minutes": {"by_kind": _round(today_kind), "minutes": round(sum(today_kind.values()), 1)},
        "streak": {"current": current_streak, "best": best_streak},
        "daily": series,
        "by_domain": by_domain,
        "upcoming": upcoming,
        "reviews_due": reviews_due,
        "mistakes_total": mistakes_total,
        "unsure_total": unsure_total,
        "readiness": conf["readiness"],
        "readiness_trend": conf["overall"]["trend"],
        "exams_count": conf["overall"]["attempts"],
        "active_session": active,
        "course": course_progress(db, project) if project.kind == "curso" else None,
    }


@router.get("/week")
def week(
    project: CurrentProject,
    back: int = Query(0, ge=0, le=1000, description="Semanas hacia atrás: 0 son los últimos 7 días"),
    db: Session = Depends(get_db),
):
    """Minutos por día en un tramo de 7 días, y si hay sesiones más viejas."""
    start = today_local() - timedelta(days=7 * back + 6)
    start_at = datetime.combine(start, time.min, settings.tz).astimezone(timezone.utc)
    end_at = datetime.combine(start + timedelta(days=7), time.min, settings.tz).astimezone(timezone.utc)
    mine = select(StudySession).where(StudySession.certification_id == project.id)

    per_day: dict[date, dict[str, float]] = defaultdict(_empty)
    for s in db.scalars(mine.where(StudySession.started_at >= start_at, StudySession.started_at < end_at)):
        per_day[local_date(s.started_at)][s.kind] += duration_minutes(s)
    days = [start + timedelta(days=i) for i in range(7)]
    return {
        "days": [{"date": d.isoformat(), **_round(per_day[d])} for d in days],
        "has_older": db.scalar(mine.where(StudySession.started_at < start_at).limit(1)) is not None,
    }
