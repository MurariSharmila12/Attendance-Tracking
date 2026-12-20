"""Leave application, supporting document, approval/rejection, and attendance sync service."""
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path
from typing import Optional
import uuid

from fastapi import UploadFile
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.core.exceptions import ConflictError, ForbiddenError, NotFoundError, ValidationDomainError
from app.core.timezone import today_ist, utc_now
from app.dependencies.auth import get_trainer_assigned_batch_ids, verify_trainer_batch_access
from app.models.academic import Batch, Learner, LearnerBatch, TrainerBatch
from app.models.attendance import Attendance, AttendanceAuditLog
from app.models.leave import LeaveApplication, LeaveApproval, LeaveDocument
from app.models.user import User
from app.services.notification_service import (
    get_active_admin_user_ids,
    get_batch_trainer_user_ids,
    notify_users,
)
from app.services.settings_service import (
    get_holiday_dates,
    get_settings_dict,
    get_working_weekdays,
    log_activity,
)

ALLOWED_MIME_TYPES = {
    "application/pdf",
    "image/png",
    "image/jpeg",
    "image/jpg",
    "image/webp",
}


def _serialize_leave(db: Session, lv: LeaveApplication) -> dict:
    lrn = db.scalar(
        select(Learner)
        .options(joinedload(Learner.user).joinedload(User.role))
        .where(Learner.id == lv.learner_id)
    )
    batch = db.get(Batch, lv.batch_id)
    decider = db.get(User, lv.decided_by) if lv.decided_by else None
    docs = db.scalars(select(LeaveDocument).where(LeaveDocument.leave_application_id == lv.id)).all()
    approvals = db.execute(
        select(LeaveApproval, User)
        .join(User, LeaveApproval.acted_by == User.id)
        .where(LeaveApproval.leave_application_id == lv.id)
        .order_by(LeaveApproval.acted_at.asc())
    ).all()
    return {
        "id": lv.id,
        "learner_id": lv.learner_id,
        "learner_code": lrn.learner_code if lrn else "",
        "learner_name": lrn.user.full_name if lrn and lrn.user else "",
        "applicant_role": lrn.user.role.display_name if lrn and lrn.user and lrn.user.role else "Learner",
        "batch_id": lv.batch_id,
        "batch_name": batch.name if batch else "",
        "leave_type": lv.leave_type,
        "half_day_session": lv.half_day_session,
        "from_date": lv.from_date,
        "to_date": lv.to_date,
        "leave_days": float(lv.leave_days),
        "reason": lv.reason,
        "status": lv.status,
        "submitted_at": lv.submitted_at,
        "decided_by_name": decider.full_name if decider else None,
        "decided_at": lv.decided_at,
        "reviewer_remarks": lv.reviewer_remarks,
        "documents": [
            {
                "id": d.id,
                "original_filename": d.original_filename,
                "mime_type": d.mime_type,
                "file_size_bytes": d.file_size_bytes,
                "uploaded_at": d.uploaded_at,
            }
            for d in docs
        ],
        "approval_history": [
            {
                "id": ap.id,
                "action": ap.action,
                "acted_by_name": u.full_name,
                "remarks": ap.remarks,
                "acted_at": ap.acted_at,
            }
            for ap, u in approvals
        ],
    }


def _count_eligible_leave_days(
    db: Session,
    batch_id: int,
    from_date: date,
    to_date: date,
    leave_type: str,
) -> Decimal:
    working_weekdays = get_working_weekdays(db)
    holidays = get_holiday_dates(db, from_date, to_date, batch_id=batch_id)
    working_count = 0
    cur = from_date
    while cur <= to_date:
        if cur.weekday() in working_weekdays and cur not in holidays:
            working_count += 1
        cur += timedelta(days=1)

    if working_count == 0:
        raise ValidationDomainError("Selected date range contains only holidays or non-working days")
    if leave_type == "half_day":
        return Decimal("0.50")
    return Decimal(str(working_count))


async def apply_for_leave(
    db: Session,
    user: User,
    leave_type: str,
    from_date: date,
    to_date: date,
    reason: str,
    half_day_session: Optional[str] = None,
    document: Optional[UploadFile] = None,
) -> dict:
    if not user.learner_profile or user.learner_profile.status != "active":
        raise ForbiddenError("Only active learners can apply for leave")

    lrn = user.learner_profile
    enr = db.scalar(
        select(LearnerBatch).where(LearnerBatch.learner_id == lrn.id, LearnerBatch.is_active.is_(True))
    )
    if not enr:
        raise ValidationDomainError("You are not currently enrolled in an active batch")

    batch = db.get(Batch, enr.batch_id)
    if not batch:
        raise NotFoundError("Active batch not found")

    if to_date < from_date:
        raise ValidationDomainError("To Date must be on or after From Date")
    if leave_type == "half_day":
        if from_date != to_date:
            raise ValidationDomainError("Half-day leave must start and end on the same date")
        if half_day_session not in {"first_half", "second_half"}:
            raise ValidationDomainError("Please select First Half or Second Half session for half-day leave")
    else:
        half_day_session = None

    if from_date < max(enr.assigned_from, batch.start_date) or to_date > batch.end_date:
        raise ValidationDomainError("Leave dates must fall within your active batch enrollment period")

    app_settings = get_settings_dict(db)
    today = today_ist()
    past_policy = str(app_settings.get("past_date_leave_policy", "limited_days"))
    max_past_days = int(app_settings.get("past_date_leave_max_days", 7))

    if from_date < today:
        if past_policy == "disallow":
            raise ValidationDomainError("Leave applications for past dates are disallowed by academy policy")
        if past_policy == "limited_days" and (today - from_date).days > max_past_days:
            raise ValidationDomainError(
                f"Past-date leave applications are allowed only up to {max_past_days} days back"
            )

    leave_days = _count_eligible_leave_days(db, batch.id, from_date, to_date, leave_type)

    # Check overlapping approved or pending leave
    overlapping = db.scalars(
        select(LeaveApplication)
        .where(
            LeaveApplication.learner_id == lrn.id,
            LeaveApplication.status.in_(["approved", "pending"]),
            LeaveApplication.from_date <= to_date,
            LeaveApplication.to_date >= from_date,
        )
        .with_for_update()
    ).all()
    for ov in overlapping:
        if (
            ov.leave_type == "half_day"
            and leave_type == "half_day"
            and ov.from_date == from_date
            and ov.half_day_session != half_day_session
        ):
            continue
        raise ConflictError(
            f"You already have a {ov.status} leave application covering {ov.from_date} to {ov.to_date}"
        )

    # Validate file upload before DB write
    saved_doc_meta = None
    if document and document.filename:
        if document.content_type not in ALLOWED_MIME_TYPES:
            raise ValidationDomainError("Unsupported file type. Allowed: PDF, PNG, JPG, WEBP")
        raw_bytes = await document.read()
        max_bytes = int(app_settings.get("max_upload_size_mb", 5)) * 1024 * 1024
        if len(raw_bytes) > max_bytes:
            raise ValidationDomainError(
                f"Supporting document exceeds maximum limit of {app_settings.get('max_upload_size_mb', 5)} MB"
            )
        ext = Path(document.filename).suffix.lower() or ".bin"
        stored_name = f"{uuid.uuid4().hex}{ext}"
        settings.upload_path.mkdir(parents=True, exist_ok=True)
        (settings.upload_path / stored_name).write_bytes(raw_bytes)
        saved_doc_meta = (document.filename, stored_name, document.content_type or "application/octet-stream", len(raw_bytes))

    lv = LeaveApplication(
        learner_id=lrn.id,
        batch_id=batch.id,
        leave_type=leave_type,
        half_day_session=half_day_session,
        from_date=from_date,
        to_date=to_date,
        leave_days=leave_days,
        reason=reason.strip(),
        status="pending",
        submitted_at=utc_now(),
    )
    db.add(lv)
    db.flush()

    if saved_doc_meta:
        db.add(
            LeaveDocument(
                leave_application_id=lv.id,
                original_filename=saved_doc_meta[0],
                stored_filename=saved_doc_meta[1],
                mime_type=saved_doc_meta[2],
                file_size_bytes=saved_doc_meta[3],
                uploaded_by=user.id,
                uploaded_at=utc_now(),
            )
        )

    recipients = get_active_admin_user_ids(db) + get_batch_trainer_user_ids(db, batch.id)
    notify_users(
        db,
        recipients,
        "New Leave Application",
        f"{user.full_name} ({lrn.learner_code}) applied for {leave_type.replace('_', ' ')} leave ({from_date} to {to_date}).",
        "LEAVE_SUBMITTED",
        "leave_application",
        lv.id,
        "/admin/leaves/requests",
    )
    log_activity(db, user.id, "LEAVE_APPLIED", "leave_application", lv.id, f"{user.full_name} submitted leave ({from_date} to {to_date})")
    db.commit()
    return _serialize_leave(db, lv)


def list_leaves(
    db: Session,
    user: User,
    status: Optional[str] = None,
    leave_type: Optional[str] = None,
    batch_id: Optional[int] = None,
    learner_id: Optional[int] = None,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 20,
) -> dict:
    stmt = (
        select(LeaveApplication)
        .join(Learner, LeaveApplication.learner_id == Learner.id)
        .join(User, Learner.user_id == User.id)
    )

    if user.role.name == "learner":
        if not user.learner_profile:
            return {"items": [], "total": 0, "page": page, "page_size": page_size}
        stmt = stmt.where(LeaveApplication.learner_id == user.learner_profile.id)
    elif user.role.name == "trainer":
        if not user.trainer_profile:
            return {"items": [], "total": 0, "page": page, "page_size": page_size}
        assigned_ids = get_trainer_assigned_batch_ids(db, user.trainer_profile)
        if not assigned_ids:
            return {"items": [], "total": 0, "page": page, "page_size": page_size}
        if batch_id and batch_id not in assigned_ids:
            raise ForbiddenError("You are not assigned to this batch")
        stmt = stmt.where(LeaveApplication.batch_id.in_([batch_id] if batch_id else assigned_ids))
    elif batch_id:
        stmt = stmt.where(LeaveApplication.batch_id == batch_id)

    if learner_id and user.role.name != "learner":
        stmt = stmt.where(LeaveApplication.learner_id == learner_id)
    if status == "decided":
        stmt = stmt.where(LeaveApplication.status.in_(["approved", "rejected", "cancelled"]))
    elif status:
        stmt = stmt.where(LeaveApplication.status == status)
    if leave_type:
        stmt = stmt.where(LeaveApplication.leave_type == leave_type)
    if from_date:
        stmt = stmt.where(LeaveApplication.to_date >= from_date)
    if to_date:
        stmt = stmt.where(LeaveApplication.from_date <= to_date)
    if search:
        raw_q = search.strip()
        like = f"%{raw_q}%"
        digits = raw_q.upper().replace("LV-", "").replace("#", "").strip()
        conds = [
            User.full_name.ilike(like),
            Learner.learner_code.ilike(like),
            LeaveApplication.reason.ilike(like),
        ]
        if digits.isdigit():
            conds.append(LeaveApplication.id == int(digits))
        stmt = stmt.where(or_(*conds))

    rows = db.scalars(stmt.order_by(LeaveApplication.submitted_at.desc())).all()
    total = len(rows)
    start = (page - 1) * page_size
    paged = rows[start : start + page_size]
    return {
        "items": [_serialize_leave(db, lv) for lv in paged],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


def get_leave_detail(db: Session, user: User, leave_id: int) -> dict:
    lv = db.get(LeaveApplication, leave_id)
    if not lv:
        raise NotFoundError("Leave application not found")
    if user.role.name == "learner":
        if not user.learner_profile or lv.learner_id != user.learner_profile.id:
            raise ForbiddenError("You can only view your own leave applications")
    elif user.role.name == "trainer":
        verify_trainer_batch_access(db, user, lv.batch_id)
    return _serialize_leave(db, lv)


def _sync_approved_leave_to_attendance(db: Session, lv: LeaveApplication, actor_id: int) -> None:
    """Reflect approved leave on attendance rows for eligible past/today working dates."""
    today = today_ist()
    end_sync = min(lv.to_date, today)
    if end_sync < lv.from_date:
        return

    working_weekdays = get_working_weekdays(db)
    holidays = get_holiday_dates(db, lv.from_date, end_sync, batch_id=lv.batch_id)
    is_half = lv.leave_type == "half_day"

    cur = lv.from_date
    while cur <= end_sync:
        if cur.weekday() in working_weekdays and cur not in holidays:
            existing = db.scalar(
                select(Attendance)
                .where(
                    Attendance.learner_id == lv.learner_id,
                    Attendance.batch_id == lv.batch_id,
                    Attendance.attendance_date == cur,
                )
                .with_for_update()
            )
            if existing:
                if existing.status != "on_leave" or not existing.is_locked_by_leave:
                    old_status = existing.status
                    old_remarks = existing.remarks
                    existing.status = "on_leave"
                    existing.leave_application_id = lv.id
                    existing.is_half_day_leave = is_half
                    existing.is_locked_by_leave = True
                    existing.updated_by = actor_id
                    if old_status != "on_leave":
                        db.add(
                            AttendanceAuditLog(
                                attendance_id=existing.id,
                                learner_id=existing.learner_id,
                                batch_id=existing.batch_id,
                                attendance_date=cur,
                                old_status=old_status,
                                new_status="on_leave",
                                old_remarks=old_remarks,
                                new_remarks=f"Synced from approved leave #{lv.id}",
                                reason=f"Leave application #{lv.id} approved",
                                corrected_by=actor_id,
                                corrected_at=utc_now(),
                            )
                        )
            else:
                db.add(
                    Attendance(
                        learner_id=lv.learner_id,
                        batch_id=lv.batch_id,
                        attendance_date=cur,
                        status="on_leave",
                        remarks=f"Approved Leave ({lv.leave_type.replace('_', ' ')})",
                        leave_application_id=lv.id,
                        is_half_day_leave=is_half,
                        is_locked_by_leave=True,
                        marked_by=actor_id,
                    )
                )
        cur += timedelta(days=1)


def decide_leave(
    db: Session,
    user: User,
    leave_id: int,
    decision: str,
    remarks: Optional[str] = None,
) -> dict:
    if decision not in {"approved", "rejected"}:
        raise ValidationDomainError("Invalid leave decision")

    lv = db.scalar(
        select(LeaveApplication).where(LeaveApplication.id == leave_id).with_for_update()
    )
    if not lv:
        raise NotFoundError("Leave application not found")

    if user.role.name == "learner":
        raise ForbiddenError("Learners cannot approve or reject leave requests")
    if user.role.name == "trainer":
        verify_trainer_batch_access(db, user, lv.batch_id)
        app_settings = get_settings_dict(db)
        if not bool(app_settings.get("trainer_final_leave_approval", True)):
            raise ForbiddenError(
                "Final leave approval is restricted to Administrators by academy settings"
            )

    if lv.status != "pending":
        raise ConflictError(f"Cannot {decision[:-2]} leave request that is already {lv.status}")

    now = utc_now()
    lv.status = decision
    lv.decided_by = user.id
    lv.decided_at = now
    lv.reviewer_remarks = remarks.strip() if remarks else None

    db.add(
        LeaveApproval(
            leave_application_id=lv.id,
            action=decision,
            acted_by=user.id,
            remarks=lv.reviewer_remarks,
            acted_at=now,
        )
    )

    if decision == "approved":
        # Re-check overlap under lock just before approving
        conflict = db.scalar(
            select(LeaveApplication.id).where(
                LeaveApplication.learner_id == lv.learner_id,
                LeaveApplication.id != lv.id,
                LeaveApplication.status == "approved",
                LeaveApplication.from_date <= lv.to_date,
                LeaveApplication.to_date >= lv.from_date,
            )
        )
        if conflict:
            raise ConflictError("Another approved leave overlaps these dates")
        _sync_approved_leave_to_attendance(db, lv, actor_id=user.id)

    lrn = db.get(Learner, lv.learner_id)
    if lrn:
        notify_users(
            db,
            [lrn.user_id],
            f"Leave Application {decision.title()}",
            f"Your leave request ({lv.from_date} to {lv.to_date}) has been {decision}.",
            f"LEAVE_{decision.upper()}",
            "leave_application",
            lv.id,
            "/learner/leaves",
        )
    log_activity(
        db,
        user.id,
        f"LEAVE_{decision.upper()}",
        "leave_application",
        lv.id,
        f"{user.full_name} {decision} leave application #{lv.id}",
    )
    db.commit()
    return _serialize_leave(db, lv)


def cancel_leave(db: Session, user: User, leave_id: int) -> dict:
    if user.role.name != "learner" or not user.learner_profile:
        raise ForbiddenError("Only the applying learner can cancel their pending leave request")

    lv = db.scalar(
        select(LeaveApplication).where(LeaveApplication.id == leave_id).with_for_update()
    )
    if not lv:
        raise NotFoundError("Leave application not found")
    if lv.learner_id != user.learner_profile.id:
        raise ForbiddenError("You can only cancel your own leave requests")
    if lv.status != "pending":
        raise ConflictError(f"Only pending leave requests can be cancelled (current status: {lv.status})")

    now = utc_now()
    lv.status = "cancelled"
    lv.decided_by = user.id
    lv.decided_at = now
    db.add(
        LeaveApproval(
            leave_application_id=lv.id,
            action="cancelled",
            acted_by=user.id,
            remarks="Cancelled by learner",
            acted_at=now,
        )
    )

    recipients = get_active_admin_user_ids(db) + get_batch_trainer_user_ids(db, lv.batch_id)
    notify_users(
        db,
        recipients,
        "Leave Application Cancelled",
        f"{user.full_name} cancelled leave request ({lv.from_date} to {lv.to_date}).",
        "LEAVE_CANCELLED",
        "leave_application",
        lv.id,
        "/admin/leaves/history",
    )
    log_activity(db, user.id, "LEAVE_CANCELLED", "leave_application", lv.id, f"{user.full_name} cancelled leave #{lv.id}")
    db.commit()
    return _serialize_leave(db, lv)


def get_authorized_document(db: Session, user: User, leave_id: int, doc_id: int) -> tuple[LeaveDocument, Path]:
    lv = db.get(LeaveApplication, leave_id)
    if not lv:
        raise NotFoundError("Leave application not found")
    if user.role.name == "learner":
        if not user.learner_profile or lv.learner_id != user.learner_profile.id:
            raise ForbiddenError("Access denied")
    elif user.role.name == "trainer":
        verify_trainer_batch_access(db, user, lv.batch_id)

    doc = db.scalar(
        select(LeaveDocument).where(
            LeaveDocument.id == doc_id,
            LeaveDocument.leave_application_id == leave_id,
        )
    )
    if not doc:
        raise NotFoundError("Supporting document not found")
    file_path = settings.upload_path / doc.stored_filename
    if not file_path.exists():
        raise NotFoundError("Stored document file is missing on server")
    return doc, file_path
