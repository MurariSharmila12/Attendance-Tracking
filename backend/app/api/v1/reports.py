"""Reporting and full-dataset CSV/Excel export routes."""
from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.core.exceptions import ValidationDomainError
from app.core.timezone import today_ist
from app.database.session import get_db
from app.dependencies.auth import get_current_user, require_roles
from app.models.user import User
from app.services import report_service

router = APIRouter(prefix="/reports", tags=["Reports"])


@router.get("/daily")
def daily_report(
    attendance_date: Optional[date] = None,
    batch_id: Optional[int] = None,
    learner_id: Optional[int] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    sort_by: str = "learner_name",
    sort_dir: str = "asc",
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=200),
    current_user: User = Depends(require_roles("admin", "trainer")),
    db: Session = Depends(get_db),
):
    return report_service.get_daily_report(
        db,
        current_user,
        attendance_date=attendance_date or today_ist(),
        batch_id=batch_id,
        learner_id=learner_id,
        status=status,
        search=search,
        sort_by=sort_by,
        sort_dir=sort_dir,
        page=page,
        page_size=page_size,
    )


@router.get("/monthly")
def monthly_report(
    year: Optional[int] = Query(None, ge=2020, le=2100),
    month: Optional[int] = Query(None, ge=1, le=12),
    batch_id: Optional[int] = None,
    learner_id: Optional[int] = None,
    search: Optional[str] = None,
    sort_by: str = "learner_name",
    sort_dir: str = "asc",
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=200),
    current_user: User = Depends(require_roles("admin", "trainer")),
    db: Session = Depends(get_db),
):
    today = today_ist()
    return report_service.get_monthly_report(
        db,
        current_user,
        year=year or today.year,
        month=month or today.month,
        batch_id=batch_id,
        learner_id=learner_id,
        search=search,
        sort_by=sort_by,
        sort_dir=sort_dir,
        page=page,
        page_size=page_size,
    )


@router.get("/individual/{learner_id}")
def individual_report(
    learner_id: int,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return report_service.get_individual_report(db, current_user, learner_id, start_date=start_date, end_date=end_date)


@router.get("/batch-wise")
def batch_wise_report(
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    status: Optional[str] = None,
    current_user: User = Depends(require_roles("admin", "trainer")),
    db: Session = Depends(get_db),
):
    return report_service.get_batch_wise_report(db, current_user, start_date=start_date, end_date=end_date, status=status)


@router.get("/export")
def export_report(
    report_type: str = Query(..., pattern="^(daily|monthly|individual|batch)$"),
    format: str = Query("xlsx", pattern="^(csv|xlsx)$"),
    attendance_date: Optional[date] = None,
    year: Optional[int] = None,
    month: Optional[int] = None,
    batch_id: Optional[int] = None,
    learner_id: Optional[int] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    today = today_ist()
    if report_type == "daily":
        target_d = attendance_date or today
        data = report_service.get_daily_report(
            db, current_user, attendance_date=target_d, batch_id=batch_id, learner_id=learner_id, status=status, search=search, export_all=True
        )
        headers = ["Learner ID", "Learner Name", "Batch", "Date", "Status", "Remarks"]
        rows = [
            [r["learner_code"], r["learner_name"], r["batch_name"], r["attendance_date"], r["status"], r["remarks"]]
            for r in data["items"]
        ]
        title = f"Daily Attendance Report ({target_d.isoformat()})"
        fname = f"daily_attendance_{target_d.isoformat()}"
    elif report_type == "monthly":
        y = year or today.year
        m = month or today.month
        data = report_service.get_monthly_report(
            db, current_user, year=y, month=m, batch_id=batch_id, learner_id=learner_id, search=search, export_all=True
        )
        headers = [
            "Learner ID",
            "Learner Name",
            "Batch",
            "Working Days",
            "Present",
            "Absent",
            "Late",
            "Approved Leave",
            "Countable Days",
            "Attendance %",
            "Unresolved",
        ]
        rows = [
            [
                r["learner_code"],
                r["learner_name"],
                r["batch_name"],
                r["total_working_days"],
                r["present_days"],
                r["absent_days"],
                r["late_days"],
                r["approved_leave_days"],
                r["countable_working_days"],
                r["percentage_display"],
                r["unresolved_records"],
            ]
            for r in data["items"]
        ]
        title = f"Monthly Attendance Report ({y}-{m:02d})"
        fname = f"monthly_attendance_{y}_{m:02d}"
    elif report_type == "individual":
        if not learner_id:
            if current_user.role.name == "learner" and current_user.learner_profile:
                learner_id = current_user.learner_profile.id
            else:
                raise ValidationDomainError("learner_id is required for individual export")
        data = report_service.get_individual_report(db, current_user, learner_id, start_date=start_date, end_date=end_date)
        headers = ["Date", "Batch", "Status", "Remarks"]
        rows = [[r["attendance_date"], r["batch_name"], r["status"], r["remarks"]] for r in data["attendance_history"]]
        title = f"Individual Report - {data['learner']['full_name']} ({data['learner']['learner_code']})"
        fname = f"learner_{data['learner']['learner_code']}_attendance"
    else:
        data = report_service.get_batch_wise_report(db, current_user, start_date=start_date, end_date=end_date, status=status)
        headers = [
            "Batch Code",
            "Batch Name",
            "Course",
            "Assigned Trainer",
            "Status",
            "Total Learners",
            "Present",
            "Absent",
            "Late",
            "Approved Leave",
            "Average %",
        ]
        rows = [
            [
                r["batch_code"],
                r["batch_name"],
                r["course_name"],
                r["assigned_trainer"],
                r["status"],
                r["total_learners"],
                r["total_present"],
                r["total_absent"],
                r["total_late"],
                r["total_approved_leave"],
                r["percentage_display"],
            ]
            for r in data["items"]
        ]
        title = f"Batch-wise Attendance Report ({data['start_date']} to {data['end_date']})"
        fname = "batch_wise_attendance_report"

    content, media_type, ext = report_service.build_export_bytes(title, headers, rows, format)
    return Response(
        content=content,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{fname}.{ext}"'},
    )
