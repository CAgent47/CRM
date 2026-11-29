"""Single place for 'now'. Storage is UTC/Gregorian; the UI renders Jalali."""
from datetime import date, datetime, timezone


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def today() -> date:
    return utc_now().date()
