from datetime import date, datetime, timezone

from app.config import settings


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def as_utc(dt: datetime) -> datetime:
    """SQLite devuelve datetimes sin zona; los tratamos como UTC."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def local_date(dt: datetime) -> date:
    return as_utc(dt).astimezone(settings.tz).date()


def today_local() -> date:
    return now_utc().astimezone(settings.tz).date()
