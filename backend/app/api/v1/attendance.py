"""Daily attendance marking, correction, history, summary, and calendar routes."""
from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.exceptions import ForbiddenError, ValidationDomainError
from app.core.timezone import today_ist
from app.database.session import get_db
from app.dependencies.auth import get_current_user, require_roles
from app.models.user import User
from app.schemas.attendance_leave import AttendanceCorrectionRequest, AttendanceSubmitRequest
from app.services import attendance_calc_service, attendance_service

router = APIRouter(prefix="/attendance", tags=["Attendance"])


@router.get("/eligible-learners")
def eligible_learners(
    batch_id: int,
    attendance_date: date,
    current_user: User = Depends(require_roles("admin", "trainer")),
    db: Session = Depends(get_db),
):
    return attendance_service.get_eligible_learners_for_date(db, current_user, batch_id, attendance_date)


@router.post("/submit")
def submit_attendance(
    payload: AttendanceSubmitRequest,
    current_user: User = Depends(require_roles("admin", "trainer")),
    db: Session = Depends(get_db),
):
    return attendance_service.submit_attendance(db, current_user, payload)


@router.patch("/{attendance_id}/correct")
def correct_attendance(
    attendance_id: int,
    payload: AttendanceCorrectionRequest,
    current_user: User = Depends(require_roles("admin", "trainer")),
    db: Session = Depends(get_db),
):
    return attendance_service.correct_attendance(db, current_user, attendance_id, payload)


@router.get("/history")
def attendance_history(
    batch_id: Optional[int] = None,
    learner_id: Optional[int] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return attendance_service.list_attendance_history(
        db,
        current_user,
        batch_id=batch_id,
        learner_id=learner_id,
        start_date=start_date,
        end_date=end_date,
        status=status,
        search=search,
        page=page,
        page_size=page_size,
    )


@router.get("/summary")
def attendance_summary(
    learner_id: Optional[int] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    today = today_ist()
    if current_user.role.name == "learner":
        if not current_user.learner_profile:
            raise ForbiddenError("Learner profile missing")
        target_id = current_user.learner_profile.id
        default_start = current_user.learner_profile.joining_date
    else:
        if not learner_id:
            raise ValidationDomainError("learner_id is required")
        target_id = learner_id
        default_start = date(today.year, today.month, 1)

    metrics = attendance_calc_service.compute_learner_metrics_for_period(
        db, target_id, start_date or default_start, end_date or today
    )
    return metrics.to_dict()


@router.get("/calendar")
def attendance_calendar(
    year: int = Query(..., ge=2020, le=2100),
    month: int = Query(..., ge=1, le=12),
    learner_id: Optional[int] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return attendance_service.get_learner_calendar(db, current_user, year=year, month=month, learner_id=learner_id)
