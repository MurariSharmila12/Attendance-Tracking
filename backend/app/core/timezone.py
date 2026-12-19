"""Timezone utilities anchored to Asia/Kolkata (or configured APP_TIMEZONE)."""
from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo

from app.core.config import settings

APP_TZ = ZoneInfo(settings.APP_TIMEZONE)


def now_ist() -> datetime:
    """Return current timezone-aware datetime in configured academy timezone."""
    return datetime.now(APP_TZ)


def today_ist() -> date:
    """Return today's date in configured academy timezone."""
    return now_ist().date()


def utc_now() -> datetime:
    """Return naive UTC datetime for consistent MySQL DATETIME storage."""
    return datetime.now(timezone.utc).replace(tzinfo=None)
