"""Attendance, Leave, Holidays, and Settings Pydantic schemas."""
from datetime import date
from typing import List, Optional

from pydantic import BaseModel, Field


class AttendanceMarkItem(BaseModel):
    learner_id: int
    status: str = Field(..., pattern="^(present|absent|late|on_leave)$")
    remarks: Optional[str] = Field(None, max_length=500)


class AttendanceSubmitRequest(BaseModel):
    batch_id: int
    attendance_date: date
    idempotency_key: Optional[str] = Field(None, max_length=100)
    entries: List[AttendanceMarkItem] = Field(..., min_length=1)


class AttendanceCorrectionRequest(BaseModel):
    new_status: str = Field(..., pattern="^(present|absent|late|on_leave)$")
    new_remarks: Optional[str] = Field(None, max_length=500)
    reason: str = Field(..., min_length=3, max_length=500)


class LeaveDecisionRequest(BaseModel):
    remarks: Optional[str] = Field(None, max_length=500)


class HolidayCreate(BaseModel):
    holiday_date: date
    name: str = Field(..., min_length=2, max_length=150)
    description: Optional[str] = Field(None, max_length=500)
    holiday_type: str = Field("academy", pattern="^(national|academy|batch_specific)$")
    batch_id: Optional[int] = None


class HolidayUpdate(BaseModel):
    holiday_date: Optional[date] = None
    name: Optional[str] = Field(None, min_length=2, max_length=150)
    description: Optional[str] = Field(None, max_length=500)
    holiday_type: Optional[str] = Field(None, pattern="^(national|academy|batch_specific)$")
    batch_id: Optional[int] = None
    is_active: Optional[bool] = None


class WorkingDayUpdateItem(BaseModel):
    day_of_week: int = Field(..., ge=0, le=6)
    is_working_day: bool


class SettingsUpdateRequest(BaseModel):
    academy_name: Optional[str] = Field(None, min_length=2, max_length=150)
    trainer_correction_window_days: Optional[int] = Field(None, ge=0, le=60)
    trainer_final_leave_approval: Optional[bool] = None
    past_date_leave_policy: Optional[str] = Field(None, pattern="^(disallow|allow|limited_days)$")
    past_date_leave_max_days: Optional[int] = Field(None, ge=0, le=90)
    allow_multiple_trainers_per_batch: Optional[bool] = None
    late_counts_as_attended: Optional[bool] = None
    half_day_leave_policy: Optional[str] = Field(
        None, pattern="^(exclude_half_day|half_present|exclude_full_day)$"
    )
    pending_day_policy: Optional[str] = Field(None, pattern="^(provisional)$")
    warning_threshold_enabled: Optional[bool] = None
    warning_threshold_percent: Optional[float] = Field(None, ge=1, le=100)
    max_upload_size_mb: Optional[int] = Field(None, ge=1, le=20)
    date_format: Optional[str] = Field(None, pattern=r"^(DD-MM-YYYY|DD/MM/YYYY|YYYY-MM-DD|MM-DD-YYYY|DD MMM YYYY)$")
    timezone: Optional[str] = Field(None, min_length=2, max_length=64)
    contact_email: Optional[str] = Field(None, max_length=150)
    contact_phone: Optional[str] = Field(None, max_length=40)
    institution_address: Optional[str] = Field(None, max_length=255)
    academic_year: Optional[str] = Field(None, max_length=30)
    academic_year_start: Optional[str] = Field(None, max_length=20)
    academic_year_end: Optional[str] = Field(None, max_length=20)
    time_format: Optional[str] = Field(None, pattern="^(12h|24h)$")
    first_day_of_week: Optional[str] = Field(None, pattern="^(monday|sunday)$")
    critical_threshold_percent: Optional[float] = Field(None, ge=1, le=100)
    submission_reminders_enabled: Optional[bool] = None
    submission_deadline_time: Optional[str] = Field(None, max_length=10)
    allow_half_day_leave: Optional[bool] = None
    require_leave_document: Optional[bool] = None
    max_consecutive_leave_days: Optional[int] = Field(None, ge=0, le=90)
    notif_in_app_leave: Optional[bool] = None
    notif_in_app_corrections: Optional[bool] = None
    notif_in_app_low_attendance: Optional[bool] = None
    notif_in_app_holidays: Optional[bool] = None
    report_default_period: Optional[str] = Field(None, pattern="^(daily|monthly|batches)$")
    report_default_format: Optional[str] = Field(None, pattern="^(excel|csv)$")
    report_rows_per_page: Optional[int] = Field(None, ge=10, le=100)
    report_decimal_precision: Optional[int] = Field(None, ge=0, le=2)
    report_include_branding: Optional[bool] = None
    report_include_generated_at: Optional[bool] = None
    report_include_filters: Optional[bool] = None
    report_default_sort: Optional[str] = Field(None, max_length=50)
    session_timeout_minutes: Optional[int] = Field(None, ge=15, le=1440)
    working_days: Optional[List[WorkingDayUpdateItem]] = None
