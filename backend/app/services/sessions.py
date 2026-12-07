from datetime import datetime

from app.models import StudySession
from app.services.timeutil import as_utc, now_utc


def elapsed_seconds(s: StudySession, now: datetime | None = None) -> int:
    """Duración efectiva: fin (o ahora) − inicio − pausas."""
    now = now or now_utc()
    end = as_utc(s.ended_at) if s.ended_at else now
    total = (end - as_utc(s.started_at)).total_seconds() - (s.paused_seconds or 0)
    if s.paused_at and not s.ended_at:
        total -= (now - as_utc(s.paused_at)).total_seconds()
    return max(0, int(total))


def duration_minutes(s: StudySession, now: datetime | None = None) -> float:
    return round(elapsed_seconds(s, now) / 60, 1)
