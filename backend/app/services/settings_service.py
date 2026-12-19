"""Academy settings and working-day configuration service."""
from datetime import date
from typing import Any, Dict, Iterable, Set

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.timezone import utc_now
from app.models.calendar import Holiday, WorkingDaySetting
from app.models.system import AcademySetting, ActivityLog

DEFAULT_ACADEMY_SETTINGS: Dict[str, tuple[str, str, str]] = {
    "academy_name": ("Calibo AI Academy", "string", "Display name of the institution"),
    "trainer_correction_window_days": ("3", "int", "Number of days within which trainers can correct submitted attendance"),
    "trainer_final_leave_approval": ("true", "bool", "Whether assigned trainers have final approval/rejection authority on leave"),
    "past_date_leave_policy": ("limited_days", "string", "Past-date leave policy: disallow, allow, or limited_days"),
    "past_date_leave_max_days": ("7", "int", "Maximum days in the past allowed when policy is limited_days"),
    "allow_multiple_trainers_per_batch": ("true", "bool", "Allow assigning multiple active trainers to a single batch"),
    "late_counts_as_attended": ("true", "bool", "Count Late status as attended in percentage numerator"),
    "half_day_leave_policy": ("exclude_half_day", "string", "Half-day leave rule: exclude_half_day, half_present, or exclude_full_day"),
    "pending_day_policy": ("provisional", "string", "How pending leave / unmarked working days are flagged: provisional"),
    "warning_threshold_enabled": ("true", "bool", "Enable low-attendance warning indicator for learners"),
    "warning_threshold_percent": ("75", "float", "Attendance percentage threshold below which warning is shown"),
    "max_upload_size_mb": ("5", "int", "Maximum leave document upload size in MB"),
    "date_format": ("DD-MM-YYYY", "string", "Display date format preference"),
    "timezone": ("Asia/Kolkata", "string", "Academy timezone"),
    "contact_email": ("admin@calibo.academy", "string", "Official academy contact email"),
    "contact_phone": ("+91 80 4123 8900", "string", "Official academy contact number"),
    "institution_address": ("Calibo AI Academy Campus, Bengaluru, India", "string", "Institution address"),
    "academic_year": ("2026-2027", "string", "Active academic year"),
    "academic_year_start": ("2026-06-01", "string", "Academic year start date"),
    "academic_year_end": ("2027-05-31", "string", "Academic year end date"),
    "time_format": ("12h", "string", "Time display format: 12h or 24h"),
    "first_day_of_week": ("monday", "string", "First day of the week: monday or sunday"),
    "critical_threshold_percent": ("65", "float", "Critical low-attendance threshold percentage"),
    "submission_reminders_enabled": ("true", "bool", "Enable daily attendance submission reminders"),
    "submission_deadline_time": ("18:00", "string", "Optional daily attendance submission deadline"),
    "allow_half_day_leave": ("true", "bool", "Allow learners to apply for half-day leave"),
    "require_leave_document": ("false", "bool", "Require supporting document for leave applications"),
    "max_consecutive_leave_days": ("0", "int", "Optional max consecutive leave days (0 = unlimited)"),
    "notif_in_app_leave": ("true", "bool", "In-app notifications for leave requests & decisions"),
    "notif_in_app_corrections": ("true", "bool", "In-app notifications for attendance corrections"),
    "notif_in_app_low_attendance": ("true", "bool", "In-app alerts for low attendance"),
    "notif_in_app_holidays": ("true", "bool", "In-app notifications for academic holidays"),
    "report_default_period": ("monthly", "string", "Default report period: daily, monthly, batches"),
    "report_default_format": ("excel", "string", "Default export format: excel or csv"),
    "report_rows_per_page": ("25", "int", "Default rows per page in report tables"),
    "report_decimal_precision": ("2", "int", "Display decimal precision for percentages"),
    "report_include_branding": ("true", "bool", "Include academy branding in exported reports"),
    "report_include_generated_at": ("true", "bool", "Include generation timestamp in reports"),
    "report_include_filters": ("true", "bool", "Include active filter summary in reports"),
    "report_default_sort": ("learner_name:asc", "string", "Default report sorting"),
    "session_timeout_minutes": ("480", "int", "Session timeout policy in minutes"),
}

DEFAULT_WORKING_DAYS: Dict[int, tuple[str, bool]] = {
    0: ("Monday", True),
    1: ("Tuesday", True),
    2: ("Wednesday", True),
    3: ("Thursday", True),
    4: ("Friday", True),
    5: ("Saturday", True),
    6: ("Sunday", False),
}


def _parse_value(raw: str, value_type: str) -> Any:
    if value_type == "bool":
        return raw.strip().lower() in {"1", "true", "yes", "on"}
    if value_type == "int":
        return int(raw)
    if value_type == "float":
        return float(raw)
    return raw


def get_settings_dict(db: Session) -> Dict[str, Any]:
    """Return all academy settings merged with safe defaults."""
    result: Dict[str, Any] = {
        k: _parse_value(v[0], v[1]) for k, v in DEFAULT_ACADEMY_SETTINGS.items()
    }
    rows = db.scalars(select(AcademySetting)).all()
    for row in rows:
        if row.setting_key.startswith("user_pref:"):
            continue
        result[row.setting_key] = _parse_value(row.setting_value, row.value_type)
    return result


def get_working_weekdays(db: Session) -> Set[int]:
    """Return set of weekday integers (0=Mon..6=Sun) configured as working days."""
    rows = db.scalars(select(WorkingDaySetting)).all()
    if not rows:
        return {day for day, (_, is_w) in DEFAULT_WORKING_DAYS.items() if is_w}
    return {row.day_of_week for row in rows if row.is_working_day}


def get_holiday_dates(
    db: Session,
    start_date: date,
    end_date: date,
    batch_id: int | None = None,
) -> Dict[date, Holiday]:
    """Return active holidays in date range applicable academy-wide or to batch_id."""
    stmt = select(Holiday).where(
        Holiday.is_active.is_(True),
        Holiday.holiday_date >= start_date,
        Holiday.holiday_date <= end_date,
    )
    holidays = db.scalars(stmt).all()
    mapping: Dict[date, Holiday] = {}
    for h in holidays:
        if h.batch_id is None or (batch_id is not None and h.batch_id == batch_id):
            mapping[h.holiday_date] = h
    return mapping


def ensure_default_settings(db: Session, updated_by: int | None = None) -> None:
    """Insert missing default academy settings and working-day settings idempotently."""
    existing_keys = set(db.scalars(select(AcademySetting.setting_key)).all())
    for key, (val, val_type, desc) in DEFAULT_ACADEMY_SETTINGS.items():
        if key not in existing_keys:
            db.add(
                AcademySetting(
                    setting_key=key,
                    setting_value=val,
                    value_type=val_type,
                    description=desc,
                    updated_by=updated_by,
                    updated_at=utc_now(),
                )
            )

    existing_days = set(db.scalars(select(WorkingDaySetting.day_of_week)).all())
    for dow, (name, is_w) in DEFAULT_WORKING_DAYS.items():
        if dow not in existing_days:
            db.add(
                WorkingDaySetting(
                    day_of_week=dow,
                    day_name=name,
                    is_working_day=is_w,
                    updated_by=updated_by,
                    updated_at=utc_now(),
                )
            )
    db.flush()


def log_activity(
    db: Session,
    actor_id: int | None,
    action: str,
    entity_type: str,
    entity_id: int | None,
    summary: str,
    details_json: str | None = None,
    ip_address: str | None = None,
) -> None:
    """Persist an entry in activity_logs."""
    db.add(
        ActivityLog(
            actor_id=actor_id,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            summary=summary,
            details_json=details_json,
            ip_address=ip_address,
            created_at=utc_now(),
        )
    )
