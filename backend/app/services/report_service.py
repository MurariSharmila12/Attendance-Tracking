"""Daily, Monthly, Individual, and Batch-wise reporting + full CSV/Excel export service."""
import csv
import io
from calendar import monthrange
from datetime import date
from typing import Any, List, Optional

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import ForbiddenError, NotFoundError
from app.core.timezone import today_ist
from app.dependencies.auth import get_trainer_assigned_batch_ids, verify_trainer_batch_access
from app.models.academic import Batch, Course, Learner, LearnerBatch, Trainer, TrainerBatch
from app.models.attendance import Attendance
from app.models.leave import LeaveApplication
from app.models.user import User
from app.services.attendance_calc_service import (
    aggregate_metrics,
    compute_learner_metrics_for_period,
    compute_learners_metrics_bulk,
)
from app.services.settings_service import get_settings_dict


def get_daily_report(
    db: Session,
    user: User,
    attendance_date: date,
    batch_id: Optional[int] = None,
    learner_id: Optional[int] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    sort_by: str = "learner_name",
    sort_dir: str = "asc",
    page: int = 1,
    page_size: int = 25,
    export_all: bool = False,
) -> dict:
    if user.role.name == "learner":
        raise ForbiddenError("Learners cannot access batch daily reports")

    allowed_batch_ids: Optional[List[int]] = None
    if user.role.name == "trainer":
        if not user.trainer_profile:
            return {"items": [], "total": 0, "page": page, "page_size": page_size, "summary": {}}
        allowed_batch_ids = get_trainer_assigned_batch_ids(db, user.trainer_profile)
        if batch_id and batch_id not in allowed_batch_ids:
            raise ForbiddenError("You are not assigned to this batch")

    enr_stmt = (
        select(LearnerBatch, Learner, User, Batch)
        .join(Learner, LearnerBatch.learner_id == Learner.id)
        .join(User, Learner.user_id == User.id)
        .join(Batch, LearnerBatch.batch_id == Batch.id)
        .where(
            Learner.status == "active",
            LearnerBatch.assigned_from <= attendance_date,
            or_(LearnerBatch.assigned_to.is_(None), LearnerBatch.assigned_to >= attendance_date),
        )
    )
    if batch_id:
        enr_stmt = enr_stmt.where(LearnerBatch.batch_id == batch_id)
    elif allowed_batch_ids is not None:
        if not allowed_batch_ids:
            return {"items": [], "total": 0, "page": page, "page_size": page_size, "summary": {}}
        enr_stmt = enr_stmt.where(LearnerBatch.batch_id.in_(allowed_batch_ids))

    if learner_id:
        enr_stmt = enr_stmt.where(Learner.id == learner_id)
    if search:
        like = f"%{search.strip()}%"
        enr_stmt = enr_stmt.where(or_(User.full_name.ilike(like), Learner.learner_code.ilike(like)))

    rows = db.execute(enr_stmt).all()
    learner_ids = [lrn.id for _, lrn, _, _ in rows]

    att_map = {}
    leave_map = {}
    if learner_ids:
        for a in db.scalars(
            select(Attendance).where(
                Attendance.attendance_date == attendance_date,
                Attendance.learner_id.in_(learner_ids),
            )
        ).all():
            att_map[(a.learner_id, a.batch_id)] = a

        for lv in db.scalars(
            select(LeaveApplication).where(
                LeaveApplication.learner_id.in_(learner_ids),
                LeaveApplication.status.in_(["approved", "pending"]),
                LeaveApplication.from_date <= attendance_date,
                LeaveApplication.to_date >= attendance_date,
            )
        ).all():
            leave_map[(lv.learner_id, lv.batch_id)] = lv

    all_items = []
    summary = {"total_learners": 0, "present": 0, "absent": 0, "late": 0, "on_leave": 0, "pending_or_unmarked": 0}

    for _, lrn, usr, b in rows:
        att = att_map.get((lrn.id, b.id))
        lv = leave_map.get((lrn.id, b.id))
        if att:
            eff_status = att.status
            remarks = att.remarks or ""
        elif lv and lv.status == "approved":
            eff_status = "on_leave"
            remarks = "Approved Leave"
        elif lv and lv.status == "pending":
            eff_status = "pending_leave"
            remarks = "Pending Leave"
        else:
            eff_status = "unmarked"
            remarks = ""

        if status and eff_status != status:
            continue

        summary["total_learners"] += 1
        if eff_status in {"present", "absent", "late", "on_leave"}:
            summary[eff_status] += 1
        else:
            summary["pending_or_unmarked"] += 1

        all_items.append(
            {
                "learner_id": lrn.id,
                "learner_code": lrn.learner_code,
                "learner_name": usr.full_name,
                "batch_id": b.id,
                "batch_name": b.name,
                "attendance_date": attendance_date.isoformat(),
                "status": eff_status,
                "remarks": remarks,
            }
        )

    reverse = sort_dir.lower() == "desc"
    all_items.sort(key=lambda r: str(r.get(sort_by, r["learner_name"])).lower(), reverse=reverse)
    total = len(all_items)
    items = all_items if export_all else all_items[(page - 1) * page_size : page * page_size]
    return {"items": items, "total": total, "page": page, "page_size": page_size, "summary": summary}


def get_monthly_report(
    db: Session,
    user: User,
    year: int,
    month: int,
    batch_id: Optional[int] = None,
    learner_id: Optional[int] = None,
    search: Optional[str] = None,
    sort_by: str = "learner_name",
    sort_dir: str = "asc",
    page: int = 1,
    page_size: int = 25,
    export_all: bool = False,
) -> dict:
    if user.role.name == "learner":
        raise ForbiddenError("Learners cannot access batch monthly reports")

    first_day = date(year, month, 1)
    last_day = date(year, month, monthrange(year, month)[1])

    allowed_batch_ids: Optional[List[int]] = None
    if user.role.name == "trainer":
        if not user.trainer_profile:
            return {"items": [], "total": 0, "page": page, "page_size": page_size}
        allowed_batch_ids = get_trainer_assigned_batch_ids(db, user.trainer_profile)
        if batch_id and batch_id not in allowed_batch_ids:
            raise ForbiddenError("You are not assigned to this batch")

    stmt = (
        select(LearnerBatch, Learner, User, Batch)
        .join(Learner, LearnerBatch.learner_id == Learner.id)
        .join(User, Learner.user_id == User.id)
        .join(Batch, LearnerBatch.batch_id == Batch.id)
        .where(
            LearnerBatch.assigned_from <= last_day,
            or_(LearnerBatch.assigned_to.is_(None), LearnerBatch.assigned_to >= first_day),
        )
    )
    if batch_id:
        stmt = stmt.where(LearnerBatch.batch_id == batch_id)
    elif allowed_batch_ids is not None:
        if not allowed_batch_ids:
            return {"items": [], "total": 0, "page": page, "page_size": page_size}
        stmt = stmt.where(LearnerBatch.batch_id.in_(allowed_batch_ids))

    if learner_id:
        stmt = stmt.where(Learner.id == learner_id)
    if search:
        like = f"%{search.strip()}%"
        stmt = stmt.where(or_(User.full_name.ilike(like), Learner.learner_code.ilike(like)))

    rows = db.execute(stmt).all()
    seen_pairs = set()
    unique_rows = []
    by_batch_lids: dict[int, list[int]] = {}
    for _, lrn, usr, b in rows:
        key = (lrn.id, b.id)
        if key in seen_pairs:
            continue
        seen_pairs.add(key)
        unique_rows.append((lrn, usr, b))
        by_batch_lids.setdefault(b.id, []).append(lrn.id)

    metrics_by_pair = {}
    for bid, lids in by_batch_lids.items():
        bulk = compute_learners_metrics_bulk(db, lids, first_day, last_day, batch_id=bid)
        for lid, m in bulk.items():
            metrics_by_pair[(lid, bid)] = m

    all_items = []
    for lrn, usr, b in unique_rows:
        m = metrics_by_pair[(lrn.id, b.id)]
        d = m.to_dict()
        all_items.append(
            {
                "learner_id": lrn.id,
                "learner_code": lrn.learner_code,
                "learner_name": usr.full_name,
                "batch_id": b.id,
                "batch_name": b.name,
                "total_working_days": d["total_working_days"],
                "present_days": d["present_days"],
                "absent_days": d["absent_days"],
                "late_days": d["late_days"],
                "approved_leave_days": d["approved_leave_days"],
                "countable_working_days": d["countable_working_days"],
                "attendance_percentage": d["attendance_percentage"],
                "percentage_display": d["percentage_display"],
                "unresolved_records": d["pending_leave_days"] + d["unmarked_days"],
                "is_provisional": d["is_provisional"],
            }
        )

    reverse = sort_dir.lower() == "desc"
    all_items.sort(
        key=lambda r: (
            r.get(sort_by) if isinstance(r.get(sort_by), (int, float)) else -1
            if sort_by == "attendance_percentage"
            else str(r.get(sort_by, "")).lower()
        ),
        reverse=reverse,
    )
    total = len(all_items)
    items = all_items if export_all else all_items[(page - 1) * page_size : page * page_size]
    return {"items": items, "total": total, "page": page, "page_size": page_size, "year": year, "month": month}


def get_individual_report(
    db: Session,
    user: User,
    learner_id: int,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
) -> dict:
    if user.role.name == "learner":
        if not user.learner_profile or user.learner_profile.id != learner_id:
            raise ForbiddenError("Learners can only view their own report")
    elif user.role.name == "trainer":
        assigned = get_trainer_assigned_batch_ids(db, user.trainer_profile)
        has_access = db.scalar(
            select(LearnerBatch.id).where(
                LearnerBatch.learner_id == learner_id,
                LearnerBatch.batch_id.in_(assigned or [-1]),
            )
        )
        if not has_access:
            raise ForbiddenError("You are not authorized to view this learner's report")

    lrn = db.scalar(
        select(Learner).options(joinedload(Learner.user), joinedload(Learner.course)).where(Learner.id == learner_id)
    )
    if not lrn:
        raise NotFoundError("Learner not found")

    today = today_ist()
    eff_start = start_date or lrn.joining_date
    eff_end = min(end_date or today, today)

    active_enr = db.scalar(
        select(LearnerBatch).where(LearnerBatch.learner_id == lrn.id, LearnerBatch.is_active.is_(True))
    )
    active_batch = db.get(Batch, active_enr.batch_id) if active_enr else None

    summary = compute_learner_metrics_for_period(db, lrn.id, eff_start, eff_end)
    att_rows = db.execute(
        select(Attendance, Batch)
        .join(Batch, Attendance.batch_id == Batch.id)
        .where(
            Attendance.learner_id == lrn.id,
            Attendance.attendance_date >= eff_start,
            Attendance.attendance_date <= eff_end,
        )
        .order_by(Attendance.attendance_date.desc())
    ).all()

    leave_rows = db.scalars(
        select(LeaveApplication)
        .where(LeaveApplication.learner_id == lrn.id)
        .order_by(LeaveApplication.submitted_at.desc())
    ).all()

    # Monthly breakdown
    monthly_breakdown = []
    cur_y, cur_m = eff_start.year, eff_start.month
    while (cur_y, cur_m) <= (eff_end.year, eff_end.month):
        ms = max(eff_start, date(cur_y, cur_m, 1))
        me = min(eff_end, date(cur_y, cur_m, monthrange(cur_y, cur_m)[1]))
        mm = compute_learner_metrics_for_period(db, lrn.id, ms, me)
        d = mm.to_dict()
        monthly_breakdown.append(
            {
                "month": ms.strftime("%b %Y"),
                "working_days": d["total_working_days"],
                "present_days": d["present_days"],
                "late_days": d["late_days"],
                "absent_days": d["absent_days"],
                "approved_leave_days": d["approved_leave_days"],
                "attendance_percentage": d["attendance_percentage"],
                "percentage_display": d["percentage_display"],
            }
        )
        cur_m += 1
        if cur_m > 12:
            cur_m = 1
            cur_y += 1

    return {
        "learner": {
            "id": lrn.id,
            "learner_code": lrn.learner_code,
            "full_name": lrn.user.full_name,
            "email": lrn.user.email,
            "mobile_number": lrn.user.mobile_number,
            "course_name": lrn.course.name if lrn.course else "",
            "batch_name": active_batch.name if active_batch else "Unassigned",
            "joining_date": lrn.joining_date.isoformat(),
            "status": lrn.status,
        },
        "summary": summary.to_dict(),
        "monthly_breakdown": monthly_breakdown,
        "attendance_history": [
            {
                "id": a.id,
                "attendance_date": a.attendance_date.isoformat(),
                "batch_name": b.name,
                "status": a.status,
                "remarks": a.remarks or "",
            }
            for a, b in att_rows
        ],
        "leave_history": [
            {
                "id": lv.id,
                "leave_type": lv.leave_type,
                "from_date": lv.from_date.isoformat(),
                "to_date": lv.to_date.isoformat(),
                "leave_days": float(lv.leave_days),
                "status": lv.status,
                "reason": lv.reason,
                "reviewer_remarks": lv.reviewer_remarks,
            }
            for lv in leave_rows
        ],
    }


def get_batch_wise_report(
    db: Session,
    user: User,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    status: Optional[str] = None,
) -> dict:
    if user.role.name == "learner":
        raise ForbiddenError("Learners cannot access batch-wise reports")

    today = today_ist()
    eff_end = min(end_date or today, today)
    eff_start = start_date or date(today.year, today.month, 1)

    stmt = select(Batch).options(joinedload(Batch.course)).order_by(Batch.name.asc())
    if user.role.name == "trainer":
        if not user.trainer_profile:
            return {"items": []}
        assigned = get_trainer_assigned_batch_ids(db, user.trainer_profile)
        if not assigned:
            return {"items": []}
        stmt = stmt.where(Batch.id.in_(assigned))
    if status:
        stmt = stmt.where(Batch.status == status)

    batches = db.scalars(stmt).all()
    app_settings = get_settings_dict(db)
    late_counts = bool(app_settings.get("late_counts_as_attended", True))

    items = []
    for b in batches:
        trainers = db.execute(
            select(User.full_name)
            .join(Trainer, User.id == Trainer.user_id)
            .join(TrainerBatch, Trainer.id == TrainerBatch.trainer_id)
            .where(TrainerBatch.batch_id == b.id, TrainerBatch.is_active.is_(True))
        ).scalars().all()
        enrs = db.scalars(
            select(LearnerBatch)
            .join(Learner, LearnerBatch.learner_id == Learner.id)
            .where(LearnerBatch.batch_id == b.id, LearnerBatch.is_active.is_(True), Learner.status == "active")
        ).all()
        lids = [e.learner_id for e in enrs]
        bulk = compute_learners_metrics_bulk(
            db, lids, max(eff_start, b.start_date), min(eff_end, b.end_date), batch_id=b.id
        )
        m_list = list(bulk.values())
        agg = aggregate_metrics(m_list, late_counts_as_attended=late_counts)
        d = agg.to_dict()
        items.append(
            {
                "batch_id": b.id,
                "batch_code": b.batch_code,
                "batch_name": b.name,
                "course_name": b.course.name if b.course else "",
                "assigned_trainer": ", ".join(trainers) if trainers else "Unassigned",
                "status": b.status,
                "total_learners": len(enrs),
                "total_present": d["present_days"],
                "total_absent": d["absent_days"],
                "total_late": d["late_days"],
                "total_approved_leave": d["approved_leave_days"],
                "average_attendance_percentage": d["attendance_percentage"],
                "percentage_display": d["percentage_display"],
            }
        )
    return {"items": items, "start_date": eff_start.isoformat(), "end_date": eff_end.isoformat()}


def build_export_bytes(
    title: str,
    headers: List[str],
    rows: List[List[Any]],
    fmt: str,
) -> tuple[bytes, str, str]:
    """Generate CSV or formatted Excel (.xlsx) bytes with Calibo AI Academy header."""
    if fmt == "csv":
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(["Calibo AI Academy - Attendance Tracking"])
        writer.writerow([title])
        writer.writerow([])
        writer.writerow(headers)
        for r in rows:
            writer.writerow(r)
        return buf.getvalue().encode("utf-8-sig"), "text/csv", "csv"

    wb = Workbook()
    ws = wb.active
    ws.title = "Report"
    ws["A1"] = "Calibo AI Academy — Attendance Tracking"
    ws["A1"].font = Font(name="Calibri", size=14, bold=True, color="142D50")
    ws["A2"] = title
    ws["A2"].font = Font(name="Calibri", size=11, color="64748B")

    header_row = 4
    header_fill = PatternFill(start_color="142D50", end_color="142D50", fill_type="solid")
    header_font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")

    for col_idx, h in enumerate(headers, start=1):
        cell = ws.cell(row=header_row, column=col_idx, value=h)
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="left", vertical="center")

    for row_idx, r in enumerate(rows, start=header_row + 1):
        for col_idx, val in enumerate(r, start=1):
            ws.cell(row=row_idx, column=col_idx, value=val)

    for col in ws.columns:
        max_len = max((len(str(c.value or "")) for c in col), default=10)
        ws.column_dimensions[col[0].column_letter].width = min(max(max_len + 4, 12), 42)

    out = io.BytesIO()
    wb.save(out)
    return (
        out.getvalue(),
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "xlsx",
    )
