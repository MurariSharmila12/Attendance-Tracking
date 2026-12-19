"""Daily attendance marking, correction, history, and monthly calendar service."""
from calendar import monthrange
from datetime import date, timedelta
from typing import Dict, List, Optional

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import ConflictError, ForbiddenError, NotFoundError, ValidationDomainError
from app.core.timezone import today_ist, utc_now
from app.dependencies.auth import get_trainer_assigned_batch_ids, verify_trainer_batch_access
from app.models.academic import Batch, Learner, LearnerBatch, TrainerBatch
from app.models.attendance import Attendance, AttendanceAuditLog, AttendanceSubmission
from app.models.leave import LeaveApplication
from app.models.user import User
from app.schemas.attendance_leave import AttendanceCorrectionRequest, AttendanceSubmitRequest
from app.services.attendance_calc_service import compute_learner_metrics_for_period
from app.services.notification_service import get_active_admin_user_ids, notify_users
from app.services.settings_service import (
    get_holiday_dates,
    get_settings_dict,
    get_working_weekdays,
    log_activity,
)


def _check_day_working_status(db: Session, batch_id: int, target_date: date) -> tuple[bool, Optional[str]]:
    """Return (is_working_day, non_working_reason)."""
    holidays = get_holiday_dates(db, target_date, target_date, batch_id=batch_id)
    if target_date in holidays:
        h = holidays[target_date]
        return False, f"Holiday: {h.name}"
    working_weekdays = get_working_weekdays(db)
    if target_date.weekday() not in working_weekdays:
        return False, f"Non-working day ({target_date.strftime('%A')})"
    return True, None


def get_eligible_learners_for_date(
    db: Session,
    user: User,
    batch_id: int,
    attendance_date: date,
) -> dict:
    verify_trainer_batch_access(db, user, batch_id)
    today = today_ist()
    if attendance_date > today:
        raise ValidationDomainError("Attendance cannot be marked or loaded for future dates")

    batch = db.get(Batch, batch_id)
    if not batch:
        raise NotFoundError("Batch not found")
    if attendance_date < batch.start_date or attendance_date > batch.end_date:
        raise ValidationDomainError(
            f"Selected date {attendance_date.isoformat()} is outside batch schedule ({batch.start_date} to {batch.end_date})"
        )

    is_working, non_working_reason = _check_day_working_status(db, batch_id, attendance_date)

    rows = db.execute(
        select(LearnerBatch, Learner, User)
        .join(Learner, LearnerBatch.learner_id == Learner.id)
        .join(User, Learner.user_id == User.id)
        .where(
            LearnerBatch.batch_id == batch_id,
            Learner.status == "active",
            LearnerBatch.assigned_from <= attendance_date,
            or_(LearnerBatch.assigned_to.is_(None), LearnerBatch.assigned_to >= attendance_date),
        )
        .order_by(User.full_name.asc())
    ).all()

    learner_ids = [lrn.id for _, lrn, _ in rows]
    att_map: Dict[int, Attendance] = {}
    approved_leave_map: Dict[int, LeaveApplication] = {}
    pending_leave_map: Dict[int, LeaveApplication] = {}

    if learner_ids:
        att_rows = db.scalars(
            select(Attendance).where(
                Attendance.batch_id == batch_id,
                Attendance.attendance_date == attendance_date,
                Attendance.learner_id.in_(learner_ids),
            )
        ).all()
        att_map = {a.learner_id: a for a in att_rows}

        leaves = db.scalars(
            select(LeaveApplication).where(
                LeaveApplication.batch_id == batch_id,
                LeaveApplication.learner_id.in_(learner_ids),
                LeaveApplication.status.in_(["approved", "pending"]),
                LeaveApplication.from_date <= attendance_date,
                LeaveApplication.to_date >= attendance_date,
            )
        ).all()
        for lv in leaves:
            if lv.status == "approved":
                approved_leave_map[lv.learner_id] = lv
            elif lv.status == "pending":
                pending_leave_map[lv.learner_id] = lv

    last_sub = db.scalar(
        select(AttendanceSubmission)
        .where(
            AttendanceSubmission.batch_id == batch_id,
            AttendanceSubmission.attendance_date == attendance_date,
        )
        .order_by(AttendanceSubmission.submitted_at.desc())
    )

    items = []
    for idx, (_, lrn, usr) in enumerate(rows, start=1):
        att = att_map.get(lrn.id)
        app_lv = approved_leave_map.get(lrn.id)
        pen_lv = pending_leave_map.get(lrn.id)

        effective_status: Optional[str] = None
        is_locked = False
        leave_info = None

        if app_lv:
            effective_status = "on_leave"
            is_locked = True
            leave_info = {
                "leave_id": app_lv.id,
                "status": "approved",
                "leave_type": app_lv.leave_type,
                "half_day_session": app_lv.half_day_session,
                "reason": app_lv.reason,
            }
        elif att:
            effective_status = att.status
            is_locked = bool(att.is_locked_by_leave)
        elif pen_lv:
            leave_info = {
                "leave_id": pen_lv.id,
                "status": "pending",
                "leave_type": pen_lv.leave_type,
                "half_day_session": pen_lv.half_day_session,
                "reason": pen_lv.reason,
            }

        items.append(
            {
                "serial_number": idx,
                "learner_id": lrn.id,
                "learner_code": lrn.learner_code,
                "full_name": usr.full_name,
                "email": usr.email,
                "attendance_id": att.id if att else None,
                "status": effective_status,
                "remarks": att.remarks if att else "",
                "is_locked": is_locked,
                "leave_info": leave_info,
            }
        )

    return {
        "batch_id": batch.id,
        "batch_name": batch.name,
        "batch_code": batch.batch_code,
        "attendance_date": attendance_date,
        "is_working_day": is_working,
        "non_working_reason": non_working_reason,
        "already_submitted": last_sub is not None,
        "last_submitted_at": last_sub.submitted_at if last_sub else None,
        "learners": items,
    }


def submit_attendance(db: Session, user: User, payload: AttendanceSubmitRequest) -> dict:
    verify_trainer_batch_access(db, user, payload.batch_id)
    today = today_ist()
    if payload.attendance_date > today:
        raise ValidationDomainError("Cannot submit attendance for a future date")

    batch = db.get(Batch, payload.batch_id)
    if not batch:
        raise NotFoundError("Batch not found")
    if payload.attendance_date < batch.start_date or payload.attendance_date > batch.end_date:
        raise ValidationDomainError("Attendance date is outside the batch active window")

    is_working, non_working_reason = _check_day_working_status(db, payload.batch_id, payload.attendance_date)
    if not is_working:
        raise ValidationDomainError(f"Attendance cannot be marked on {non_working_reason}")

    if payload.idempotency_key:
        existing_sub = db.scalar(
            select(AttendanceSubmission).where(
                AttendanceSubmission.idempotency_key == payload.idempotency_key
            )
        )
        if existing_sub:
            return {
                "submission_id": existing_sub.id,
                "batch_id": existing_sub.batch_id,
                "attendance_date": existing_sub.attendance_date,
                "total_marked": existing_sub.total_marked,
                "duplicate_prevented": True,
                "message": "This attendance submission was already processed.",
            }

    # Verify all submitted learner_ids are active & assigned to this batch on attendance_date
    eligible_ids = set(
        db.scalars(
            select(LearnerBatch.learner_id)
            .join(Learner, LearnerBatch.learner_id == Learner.id)
            .where(
                LearnerBatch.batch_id == payload.batch_id,
                Learner.status == "active",
                LearnerBatch.assigned_from <= payload.attendance_date,
                or_(
                    LearnerBatch.assigned_to.is_(None),
                    LearnerBatch.assigned_to >= payload.attendance_date,
                ),
            )
        ).all()
    )

    seen_learners = set()
    for entry in payload.entries:
        if entry.learner_id in seen_learners:
            raise ConflictError("Duplicate learner entry in submission payload")
        seen_learners.add(entry.learner_id)
        if entry.learner_id not in eligible_ids:
            raise ValidationDomainError(
                f"Learner ID {entry.learner_id} is not active or not assigned to this batch on {payload.attendance_date}"
            )

    app_settings = get_settings_dict(db)
    window_days = int(app_settings.get("trainer_correction_window_days", 3))
    if user.role.name == "trainer" and (today - payload.attendance_date).days > window_days:
        raise ForbiddenError(
            f"Trainers can only mark or modify attendance within {window_days} days. Please contact an administrator."
        )

    submission = AttendanceSubmission(
        batch_id=payload.batch_id,
        attendance_date=payload.attendance_date,
        submitted_by=user.id,
        idempotency_key=payload.idempotency_key,
        total_marked=len(payload.entries),
        submitted_at=utc_now(),
    )
    db.add(submission)
    db.flush()

    existing_rows = {
        a.learner_id: a
        for a in db.scalars(
            select(Attendance)
            .where(
                Attendance.batch_id == payload.batch_id,
                Attendance.attendance_date == payload.attendance_date,
                Attendance.learner_id.in_(seen_learners),
            )
            .with_for_update()
        ).all()
    }

    approved_leaves = {
        lv.learner_id: lv
        for lv in db.scalars(
            select(LeaveApplication).where(
                LeaveApplication.batch_id == payload.batch_id,
                LeaveApplication.learner_id.in_(seen_learners),
                LeaveApplication.status == "approved",
                LeaveApplication.from_date <= payload.attendance_date,
                LeaveApplication.to_date >= payload.attendance_date,
            )
        ).all()
    }

    saved_count = 0
    for entry in payload.entries:
        app_lv = approved_leaves.get(entry.learner_id)
        existing = existing_rows.get(entry.learner_id)

        if app_lv:
            # Approved leave cannot be overridden via ordinary attendance marking
            if entry.status != "on_leave":
                raise ValidationDomainError(
                    f"Learner ID {entry.learner_id} has approved leave on {payload.attendance_date}. "
                    "Approved leave cannot be overridden by regular marking."
                )
            if not existing:
                db.add(
                    Attendance(
                        learner_id=entry.learner_id,
                        batch_id=payload.batch_id,
                        attendance_date=payload.attendance_date,
                        status="on_leave",
                        remarks=entry.remarks or "Approved Leave",
                        leave_application_id=app_lv.id,
                        is_half_day_leave=(app_lv.leave_type == "half_day"),
                        is_locked_by_leave=True,
                        submission_id=submission.id,
                        marked_by=user.id,
                    )
                )
                saved_count += 1
            continue

        if existing:
            if existing.is_locked_by_leave:
                continue
            if existing.status != entry.status or (existing.remarks or "") != (entry.remarks or ""):
                db.add(
                    AttendanceAuditLog(
                        attendance_id=existing.id,
                        learner_id=existing.learner_id,
                        batch_id=existing.batch_id,
                        attendance_date=existing.attendance_date,
                        old_status=existing.status,
                        new_status=entry.status,
                        old_remarks=existing.remarks,
                        new_remarks=entry.remarks,
                        reason="Updated during batch attendance submission",
                        corrected_by=user.id,
                        corrected_at=utc_now(),
                    )
                )
                existing.status = entry.status
                existing.remarks = entry.remarks
                existing.updated_by = user.id
                existing.submission_id = submission.id
            saved_count += 1
        else:
            db.add(
                Attendance(
                    learner_id=entry.learner_id,
                    batch_id=payload.batch_id,
                    attendance_date=payload.attendance_date,
                    status=entry.status,
                    remarks=entry.remarks,
                    submission_id=submission.id,
                    marked_by=user.id,
                )
            )
            saved_count += 1

    log_activity(
        db,
        user.id,
        "ATTENDANCE_SUBMITTED",
        "batch",
        batch.id,
        f"Attendance for {saved_count} learners in {batch.name} submitted for {payload.attendance_date.isoformat()}",
    )

    admin_ids = get_active_admin_user_ids(db)
    notify_users(
        db,
        admin_ids,
        "Attendance Submitted",
        f"{user.full_name} submitted attendance for {batch.name} ({payload.attendance_date.isoformat()}, {saved_count} learners).",
        "ATTENDANCE_SUBMITTED",
        "batch",
        batch.id,
        "/admin/attendance/history",
    )
    db.commit()

    return {
        "submission_id": submission.id,
        "batch_id": batch.id,
        "batch_name": batch.name,
        "attendance_date": payload.attendance_date,
        "total_marked": saved_count,
        "duplicate_prevented": False,
        "message": f"Attendance for {saved_count} learners has been submitted successfully.",
    }


def correct_attendance(
    db: Session,
    user: User,
    attendance_id: int,
    payload: AttendanceCorrectionRequest,
) -> dict:
    att = db.scalar(select(Attendance).where(Attendance.id == attendance_id).with_for_update())
    if not att:
        raise NotFoundError("Attendance record not found")

    verify_trainer_batch_access(db, user, att.batch_id)

    if user.role.name == "trainer":
        app_settings = get_settings_dict(db)
        window_days = int(app_settings.get("trainer_correction_window_days", 3))
        if (today_ist() - att.attendance_date).days > window_days:
            raise ForbiddenError(
                f"Correction window of {window_days} days has expired. Please contact an administrator."
            )
        if att.is_locked_by_leave and payload.new_status != "on_leave":
            raise ForbiddenError(
                "Approved leave records cannot be overridden by a trainer. An administrator must adjust this record."
            )

    old_status = att.status
    old_remarks = att.remarks
    att.status = payload.new_status
    att.remarks = payload.new_remarks
    att.updated_by = user.id
    if payload.new_status != "on_leave":
        att.is_locked_by_leave = False
        att.is_half_day_leave = False

    audit = AttendanceAuditLog(
        attendance_id=att.id,
        learner_id=att.learner_id,
        batch_id=att.batch_id,
        attendance_date=att.attendance_date,
        old_status=old_status,
        new_status=payload.new_status,
        old_remarks=old_remarks,
        new_remarks=payload.new_remarks,
        reason=payload.reason.strip(),
        corrected_by=user.id,
        corrected_at=utc_now(),
    )
    db.add(audit)

    lrn = db.scalar(select(Learner).options(joinedload(Learner.user)).where(Learner.id == att.learner_id))
    batch = db.get(Batch, att.batch_id)
    log_activity(
        db,
        user.id,
        "ATTENDANCE_CORRECTED",
        "attendance",
        att.id,
        f"Corrected {lrn.user.full_name if lrn else att.learner_id} ({att.attendance_date}): {old_status} -> {payload.new_status}",
    )
    if lrn:
        notify_users(
            db,
            [lrn.user_id],
            "Attendance Corrected",
            f"Your attendance for {att.attendance_date.isoformat()} in {batch.name if batch else ''} was updated from {old_status} to {payload.new_status}.",
            "ATTENDANCE_CORRECTED",
            "attendance",
            att.id,
            "/learner/attendance",
        )
    db.commit()

    return {
        "id": att.id,
        "learner_id": att.learner_id,
        "batch_id": att.batch_id,
        "attendance_date": att.attendance_date,
        "old_status": old_status,
        "new_status": att.status,
        "remarks": att.remarks,
        "message": "Attendance has been updated and the correction has been recorded.",
    }


def list_attendance_history(
    db: Session,
    user: User,
    batch_id: Optional[int] = None,
    learner_id: Optional[int] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 25,
) -> dict:
    stmt = (
        select(Attendance, Learner, User, Batch)
        .join(Learner, Attendance.learner_id == Learner.id)
        .join(User, Learner.user_id == User.id)
        .join(Batch, Attendance.batch_id == Batch.id)
    )

    if user.role.name == "learner":
        if not user.learner_profile:
            return {"items": [], "total": 0, "page": page, "page_size": page_size}
        stmt = stmt.where(Attendance.learner_id == user.learner_profile.id)
    elif user.role.name == "trainer":
        if not user.trainer_profile:
            return {"items": [], "total": 0, "page": page, "page_size": page_size}
        assigned_ids = get_trainer_assigned_batch_ids(db, user.trainer_profile)
        if not assigned_ids:
            return {"items": [], "total": 0, "page": page, "page_size": page_size}
        if batch_id and batch_id not in assigned_ids:
            raise ForbiddenError("You are not assigned to this batch")
        stmt = stmt.where(Attendance.batch_id.in_([batch_id] if batch_id else assigned_ids))
    elif batch_id:
        stmt = stmt.where(Attendance.batch_id == batch_id)

    if learner_id and user.role.name != "learner":
        stmt = stmt.where(Attendance.learner_id == learner_id)
    if start_date:
        stmt = stmt.where(Attendance.attendance_date >= start_date)
    if end_date:
        stmt = stmt.where(Attendance.attendance_date <= end_date)
    if status:
        stmt = stmt.where(Attendance.status == status)
    if search:
        like = f"%{search.strip()}%"
        stmt = stmt.where(or_(User.full_name.ilike(like), Learner.learner_code.ilike(like)))

    rows = db.execute(stmt.order_by(Attendance.attendance_date.desc(), User.full_name.asc())).all()
    total = len(rows)
    start = (page - 1) * page_size
    paged = rows[start : start + page_size]

    return {
        "items": [
            {
                "id": att.id,
                "learner_id": lrn.id,
                "learner_code": lrn.learner_code,
                "learner_name": usr.full_name,
                "batch_id": b.id,
                "batch_name": b.name,
                "attendance_date": att.attendance_date,
                "status": att.status,
                "remarks": att.remarks,
                "is_locked_by_leave": att.is_locked_by_leave,
                "is_half_day_leave": att.is_half_day_leave,
                "updated_at": att.updated_at,
            }
            for att, lrn, usr, b in paged
        ],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


def get_learner_calendar(
    db: Session,
    user: User,
    year: int,
    month: int,
    learner_id: Optional[int] = None,
) -> dict:
    if user.role.name == "learner":
        if not user.learner_profile:
            raise ForbiddenError("Learner profile missing")
        target_learner_id = user.learner_profile.id
    else:
        if not learner_id:
            raise ValidationDomainError("learner_id is required")
        target_learner_id = learner_id
        if user.role.name == "trainer":
            # Verify trainer has access via active or historical batch
            assigned = get_trainer_assigned_batch_ids(db, user.trainer_profile)
            has_enr = db.scalar(
                select(LearnerBatch.id).where(
                    LearnerBatch.learner_id == target_learner_id,
                    LearnerBatch.batch_id.in_(assigned or [-1]),
                )
            )
            if not has_enr:
                raise ForbiddenError("You are not authorized to view this learner's calendar")

    lrn = db.get(Learner, target_learner_id)
    if not lrn:
        raise NotFoundError("Learner not found")

    first_day = date(year, month, 1)
    last_day = date(year, month, monthrange(year, month)[1])
    today = today_ist()

    enrollments = db.scalars(
        select(LearnerBatch).where(
            LearnerBatch.learner_id == target_learner_id,
            LearnerBatch.assigned_from <= last_day,
        )
    ).all()
    batches_map = {
        b.id: b
        for b in db.scalars(select(Batch).where(Batch.id.in_([e.batch_id for e in enrollments] or [-1]))).all()
    }
    holidays = get_holiday_dates(db, first_day, last_day)
    working_weekdays = get_working_weekdays(db)
    att_rows = db.scalars(
        select(Attendance).where(
            Attendance.learner_id == target_learner_id,
            Attendance.attendance_date >= first_day,
            Attendance.attendance_date <= last_day,
        )
    ).all()
    att_by_date = {a.attendance_date: a for a in att_rows}
    leaves = db.scalars(
        select(LeaveApplication).where(
            LeaveApplication.learner_id == target_learner_id,
            LeaveApplication.status.in_(["approved", "pending", "rejected", "cancelled"]),
            LeaveApplication.from_date <= last_day,
            LeaveApplication.to_date >= first_day,
        )
    ).all()

    days_list = []
    cur = first_day
    while cur <= last_day:
        enr_for_day = None
        for e in enrollments:
            b = batches_map.get(e.batch_id)
            if not b:
                continue
            eff_start = max(e.assigned_from, b.start_date)
            eff_end = min(e.assigned_to or last_day, b.end_date)
            if eff_start <= cur <= eff_end:
                enr_for_day = e
                break

        batch_obj = batches_map.get(enr_for_day.batch_id) if enr_for_day else None
        holiday = holidays.get(cur)
        att = att_by_date.get(cur)
        day_leave = next(
            (lv for lv in leaves if lv.status in {"approved", "pending"} and lv.from_date <= cur <= lv.to_date),
            None,
        )

        if holiday and (holiday.batch_id is None or (batch_obj and holiday.batch_id == batch_obj.id)):
            visual_status = "holiday"
            label = holiday.name
        elif cur.weekday() not in working_weekdays:
            visual_status = "non_working"
            label = "Non-working Day"
        elif cur > today:
            if day_leave and day_leave.status == "approved":
                visual_status = "on_leave"
                label = "Approved Leave"
            elif day_leave and day_leave.status == "pending":
                visual_status = "pending_leave"
                label = "Pending Leave"
            else:
                visual_status = "future"
                label = "Upcoming"
        elif enr_for_day is None:
            visual_status = "not_enrolled"
            label = "Outside Enrollment"
        elif att:
            visual_status = att.status
            label = att.status.replace("_", " ").title()
        elif day_leave and day_leave.status == "approved":
            visual_status = "on_leave"
            label = "Approved Leave"
        elif day_leave and day_leave.status == "pending":
            visual_status = "pending_leave"
            label = "Pending Leave"
        else:
            visual_status = "unmarked"
            label = "Unmarked"

        days_list.append(
            {
                "date": cur,
                "day_name": cur.strftime("%A"),
                "status": visual_status,
                "label": label,
                "batch_name": batch_obj.name if batch_obj else None,
                "remarks": att.remarks if att else None,
                "leave": (
                    {
                        "id": day_leave.id,
                        "status": day_leave.status,
                        "leave_type": day_leave.leave_type,
                        "half_day_session": day_leave.half_day_session,
                        "reason": day_leave.reason,
                        "reviewer_remarks": day_leave.reviewer_remarks,
                    }
                    if day_leave
                    else None
                ),
            }
        )
        cur += timedelta(days=1)

    summary = compute_learner_metrics_for_period(db, target_learner_id, first_day, last_day)
    return {
        "learner_id": target_learner_id,
        "year": year,
        "month": month,
        "days": days_list,
        "summary": summary.to_dict(),
    }
