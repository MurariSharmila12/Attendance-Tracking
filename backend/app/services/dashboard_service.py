"""Role-scoped analytics and dashboard service (100% live MySQL queries)."""
from calendar import monthrange
from datetime import date, timedelta
from decimal import Decimal
from typing import Dict, List, Optional

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import ForbiddenError
from app.core.timezone import today_ist
from app.dependencies.auth import get_trainer_assigned_batch_ids
from app.models.academic import Batch, Course, Learner, LearnerBatch, Trainer
from app.models.attendance import Attendance, AttendanceSubmission
from app.models.leave import LeaveApplication
from app.models.system import ActivityLog
from app.models.user import User
from app.services.attendance_calc_service import (
    aggregate_metrics,
    calculate_attendance_metrics_from_counts,
    compute_learner_metrics_for_period,
    compute_learners_metrics_bulk,
)
from app.services.settings_service import get_holiday_dates, get_settings_dict, get_working_weekdays


def _working_day_info(db: Session, today: date) -> tuple[bool, Optional[str], date]:
    """Return (is_today_working_day, reason_if_not, latest_working_date)."""
    working_weekdays = get_working_weekdays(db)
    holidays = get_holiday_dates(db, today - timedelta(days=30), today)
    reason = None
    is_working = True
    if today in holidays:
        is_working = False
        reason = f"Holiday: {holidays[today].name}"
    elif today.weekday() not in working_weekdays:
        is_working = False
        reason = f"{today.strftime('%A')} (Non-working Day)"

    latest = today
    for back in range(0, 31):
        cand = today - timedelta(days=back)
        if cand.weekday() in working_weekdays and cand not in holidays:
            latest = cand
            break
    return is_working, reason, latest


def _daily_trend_points(
    db: Session,
    start_date: date,
    end_date: date,
    batch_ids: Optional[List[int]] = None,
    learner_id: Optional[int] = None,
) -> List[dict]:
    """Compute genuine day-by-day attendance percentages from DB records."""
    app_settings = get_settings_dict(db)
    late_counts = bool(app_settings.get("late_counts_as_attended", True))
    working_weekdays = get_working_weekdays(db)
    holidays = get_holiday_dates(db, start_date, end_date)

    stmt = select(Attendance).where(
        Attendance.attendance_date >= start_date,
        Attendance.attendance_date <= end_date,
    )
    if batch_ids is not None:
        if not batch_ids:
            return []
        stmt = stmt.where(Attendance.batch_id.in_(batch_ids))
    if learner_id is not None:
        stmt = stmt.where(Attendance.learner_id == learner_id)
    rows = db.scalars(stmt).all()

    by_date: Dict[date, Dict[str, int]] = {}
    for a in rows:
        bucket = by_date.setdefault(
            a.attendance_date, {"present": 0, "late": 0, "absent": 0, "on_leave": 0}
        )
        bucket[a.status] += 1

    points = []
    cur = start_date
    while cur <= end_date:
        if cur.weekday() in working_weekdays and cur not in holidays:
            b = by_date.get(cur, {"present": 0, "late": 0, "absent": 0, "on_leave": 0})
            total_rec = b["present"] + b["late"] + b["absent"] + b["on_leave"]
            m = calculate_attendance_metrics_from_counts(
                total_working_days=total_rec,
                present_days=b["present"],
                late_days=b["late"],
                absent_days=b["absent"],
                approved_leave_days=b["on_leave"],
                late_counts_as_attended=late_counts,
            )
            points.append(
                {
                    "date": cur.isoformat(),
                    "label": cur.strftime("%d %b"),
                    "present": b["present"],
                    "late": b["late"],
                    "absent": b["absent"],
                    "on_leave": b["on_leave"],
                    "attendance_percentage": m.attendance_percentage,
                }
            )
        cur += timedelta(days=1)
    return points


def _today_overview(
    db: Session,
    target_date: date,
    batch_ids: Optional[List[int]] = None,
) -> dict:
    enr_stmt = (
        select(LearnerBatch.learner_id, LearnerBatch.batch_id)
        .join(Learner, LearnerBatch.learner_id == Learner.id)
        .join(Batch, LearnerBatch.batch_id == Batch.id)
        .where(
            Learner.status == "active",
            Batch.status == "active",
            LearnerBatch.assigned_from <= target_date,
            or_(LearnerBatch.assigned_to.is_(None), LearnerBatch.assigned_to >= target_date),
        )
    )
    if batch_ids is not None:
        if not batch_ids:
            return {"present": 0, "absent": 0, "late": 0, "on_leave": 0, "unmarked": 0, "total": 0}
        enr_stmt = enr_stmt.where(LearnerBatch.batch_id.in_(batch_ids))

    active_pairs = db.execute(enr_stmt).all()
    total_eligible = len(active_pairs)
    learner_ids = [lid for lid, _ in active_pairs]

    counts = {"present": 0, "absent": 0, "late": 0, "on_leave": 0}
    if learner_ids:
        att_stmt = select(Attendance.status, func.count(Attendance.id)).where(
            Attendance.attendance_date == target_date,
            Attendance.learner_id.in_(learner_ids),
        )
        if batch_ids is not None:
            att_stmt = att_stmt.where(Attendance.batch_id.in_(batch_ids))
        for st, cnt in db.execute(att_stmt.group_by(Attendance.status)).all():
            counts[st] = int(cnt)

        # Also count approved leaves on target_date not yet materialized in attendance
        app_leave_learners = set(
            db.scalars(
                select(LeaveApplication.learner_id).where(
                    LeaveApplication.status == "approved",
                    LeaveApplication.from_date <= target_date,
                    LeaveApplication.to_date >= target_date,
                    LeaveApplication.learner_id.in_(learner_ids),
                )
            ).all()
        )
        att_learners = set(
            db.scalars(
                select(Attendance.learner_id).where(
                    Attendance.attendance_date == target_date,
                    Attendance.learner_id.in_(learner_ids),
                )
            ).all()
        )
        extra_leave = len(app_leave_learners - att_learners)
        counts["on_leave"] += extra_leave

    marked = counts["present"] + counts["absent"] + counts["late"] + counts["on_leave"]
    unmarked = max(0, total_eligible - marked)
    return {
        "present": counts["present"],
        "absent": counts["absent"],
        "late": counts["late"],
        "on_leave": counts["on_leave"],
        "unmarked": unmarked,
        "total": total_eligible,
    }


def _batch_comparison(
    db: Session,
    start_date: date,
    end_date: date,
    batch_ids: Optional[List[int]] = None,
) -> List[dict]:
    app_settings = get_settings_dict(db)
    late_counts = bool(app_settings.get("late_counts_as_attended", True))
    stmt = select(Batch).where(Batch.status == "active").order_by(Batch.name.asc())
    if batch_ids is not None:
        if not batch_ids:
            return []
        stmt = stmt.where(Batch.id.in_(batch_ids))

    batches = db.scalars(stmt).all()
    results = []
    for b in batches:
        enrs = db.scalars(
            select(LearnerBatch)
            .join(Learner, LearnerBatch.learner_id == Learner.id)
            .where(
                LearnerBatch.batch_id == b.id,
                LearnerBatch.is_active.is_(True),
                Learner.status == "active",
            )
        ).all()
        learner_ids = [e.learner_id for e in enrs]
        metrics_map = compute_learners_metrics_bulk(
            db, learner_ids, max(start_date, b.start_date), min(end_date, b.end_date), batch_id=b.id
        )
        m_list = list(metrics_map.values())
        agg = aggregate_metrics(m_list, late_counts_as_attended=late_counts)
        results.append(
            {
                "batch_id": b.id,
                "batch_code": b.batch_code,
                "batch_name": b.name,
                "total_learners": len(enrs),
                "attendance_percentage": agg.attendance_percentage,
                "present_days": float(agg.present_days),
                "absent_days": float(agg.absent_days),
                "late_days": float(agg.late_days),
                "approved_leave_days": float(agg.approved_leave_days),
            }
        )
    results.sort(key=lambda x: x["attendance_percentage"] if x["attendance_percentage"] is not None else -1, reverse=True)
    return results


def _monthly_stacked(
    db: Session,
    year: int,
    month: int,
    batch_ids: Optional[List[int]] = None,
) -> List[dict]:
    """Return weekly buckets within selected month for stacked bar chart."""
    first_day = date(year, month, 1)
    last_day = date(year, month, monthrange(year, month)[1])
    stmt = select(Attendance).where(
        Attendance.attendance_date >= first_day,
        Attendance.attendance_date <= last_day,
    )
    if batch_ids is not None:
        if not batch_ids:
            return []
        stmt = stmt.where(Attendance.batch_id.in_(batch_ids))

    rows = db.scalars(stmt).all()
    weeks: Dict[int, Dict[str, int]] = {
        i: {"present": 0, "absent": 0, "late": 0, "on_leave": 0} for i in range(1, 6)
    }
    for a in rows:
        wk = min(5, ((a.attendance_date.day - 1) // 7) + 1)
        weeks[wk][a.status] += 1

    return [
        {
            "week": f"Week {wk}",
            "present": vals["present"],
            "absent": vals["absent"],
            "late": vals["late"],
            "on_leave": vals["on_leave"],
        }
        for wk, vals in weeks.items()
    ]


def get_admin_dashboard(
    db: Session,
    trend_range: str = "30d",
    month: Optional[int] = None,
    year: Optional[int] = None,
) -> dict:
    today = today_ist()
    sel_month = month or today.month
    sel_year = year or today.year

    total_learners = db.scalar(select(func.count(Learner.id)).where(Learner.status == "active")) or 0
    total_trainers = db.scalar(select(func.count(Trainer.id)).where(Trainer.status == "active")) or 0
    active_batches = db.scalar(select(func.count(Batch.id)).where(Batch.status == "active")) or 0
    pending_leaves_count = db.scalar(
        select(func.count(LeaveApplication.id)).where(LeaveApplication.status == "pending")
    ) or 0

    is_today_working, non_working_reason, latest_working = _working_day_info(db, today)
    today_ov = _today_overview(db, today) if is_today_working else {"present": 0, "absent": 0, "late": 0, "on_leave": 0, "unmarked": 0, "total": 0}
    latest_ov = _today_overview(db, latest_working)
    prev_day = latest_working - timedelta(days=1)
    prev_ov = _today_overview(db, prev_day)

    days_back = 7 if trend_range == "7d" else (90 if trend_range == "monthly" else 30)
    trend_start = today - timedelta(days=days_back - 1)
    trend = _daily_trend_points(db, trend_start, today)

    # Overall attendance % for current month-to-date & previous month window (bulk query!)
    month_start = date(today.year, today.month, 1)
    batch_comp = _batch_comparison(db, today - timedelta(days=29), today)
    app_settings = get_settings_dict(db)
    late_counts = bool(app_settings.get("late_counts_as_attended", True))

    active_enrs = db.scalars(
        select(LearnerBatch)
        .join(Learner, LearnerBatch.learner_id == Learner.id)
        .join(Batch, LearnerBatch.batch_id == Batch.id)
        .where(LearnerBatch.is_active.is_(True), Learner.status == "active", Batch.status == "active")
    ).all()
    active_lids = [e.learner_id for e in active_enrs]
    curr_map = compute_learners_metrics_bulk(db, active_lids, month_start, today)
    overall_agg = aggregate_metrics(list(curr_map.values()), late_counts_as_attended=late_counts)

    prev_month_end = month_start - timedelta(days=1)
    prev_month_start = date(prev_month_end.year, prev_month_end.month, 1)
    prev_map = compute_learners_metrics_bulk(db, active_lids, prev_month_start, prev_month_end)
    prev_agg = aggregate_metrics(list(prev_map.values()), late_counts_as_attended=late_counts)
    pct_delta = (
        round(overall_agg.attendance_percentage - prev_agg.attendance_percentage, 2)
        if overall_agg.attendance_percentage is not None and prev_agg.attendance_percentage is not None
        else None
    )

    pending_leaves_rows = db.execute(
        select(LeaveApplication, Learner, User, Batch)
        .join(Learner, LeaveApplication.learner_id == Learner.id)
        .join(User, Learner.user_id == User.id)
        .join(Batch, LeaveApplication.batch_id == Batch.id)
        .where(LeaveApplication.status == "pending")
        .order_by(LeaveApplication.submitted_at.desc())
        .limit(6)
    ).all()

    recent_logs = db.execute(
        select(ActivityLog, User)
        .outerjoin(User, ActivityLog.actor_id == User.id)
        .order_by(ActivityLog.created_at.desc())
        .limit(8)
    ).all()

    return {
        "academic_date": today.isoformat(),
        "is_today_working_day": is_today_working,
        "today_non_working_reason": non_working_reason,
        "latest_working_date": latest_working.isoformat(),
        "latest_working_day_overview": latest_ov,
        "kpis": {
            "total_learners": total_learners,
            "total_trainers": total_trainers,
            "active_batches": active_batches,
            "present_today": today_ov["present"],
            "absent_today": today_ov["absent"],
            "late_today": today_ov["late"],
            "approved_leave_today": today_ov["on_leave"],
            "pending_leave_applications": pending_leaves_count,
            "overall_attendance_percentage": overall_agg.attendance_percentage,
            "overall_percentage_display": overall_agg.to_dict()["percentage_display"],
            "deltas": {
                "present_vs_yesterday": today_ov["present"] - prev_ov["present"] if prev_ov["total"] > 0 else None,
                "attendance_vs_prev_month": pct_delta,
            },
        },
        "attendance_trends": trend,
        "today_overview": today_ov,
        "batch_comparison": batch_comp,
        "monthly_overview": {
            "year": sel_year,
            "month": sel_month,
            "series": _monthly_stacked(db, sel_year, sel_month),
        },
        "pending_leave_requests": [
            {
                "id": lv.id,
                "learner_id": lrn.id,
                "learner_code": lrn.learner_code,
                "learner_name": usr.full_name,
                "batch_name": b.name,
                "leave_type": lv.leave_type,
                "from_date": lv.from_date,
                "to_date": lv.to_date,
                "submitted_at": lv.submitted_at,
                "status": lv.status,
            }
            for lv, lrn, usr, b in pending_leaves_rows
        ],
        "recent_activity": [
            {
                "id": log.id,
                "action": log.action,
                "summary": log.summary,
                "actor_name": usr.full_name if usr else "System",
                "created_at": log.created_at,
            }
            for log, usr in recent_logs
        ],
    }


def get_trainer_dashboard(db: Session, user: User) -> dict:
    if not user.trainer_profile:
        raise ForbiddenError("Trainer profile required")
    today = today_ist()
    batch_ids = get_trainer_assigned_batch_ids(db, user.trainer_profile)

    batches = (
        db.scalars(select(Batch).where(Batch.id.in_(batch_ids)).order_by(Batch.name.asc())).all()
        if batch_ids
        else []
    )
    active_batch_ids = [b.id for b in batches if b.status == "active"]

    total_learners = 0
    if active_batch_ids:
        total_learners = db.scalar(
            select(func.count(LearnerBatch.id))
            .join(Learner, LearnerBatch.learner_id == Learner.id)
            .where(
                LearnerBatch.batch_id.in_(active_batch_ids),
                LearnerBatch.is_active.is_(True),
                Learner.status == "active",
            )
        ) or 0

    is_today_working, non_working_reason, latest_working = _working_day_info(db, today)
    today_ov = _today_overview(db, today, batch_ids=active_batch_ids) if is_today_working else {"present": 0, "absent": 0, "late": 0, "on_leave": 0, "unmarked": 0, "total": 0}
    latest_ov = _today_overview(db, latest_working, batch_ids=active_batch_ids)
    pending_leaves_count = (
        db.scalar(
            select(func.count(LeaveApplication.id)).where(
                LeaveApplication.batch_id.in_(batch_ids),
                LeaveApplication.status == "pending",
            )
        )
        or 0
        if batch_ids
        else 0
    )

    batch_comp = _batch_comparison(db, today - timedelta(days=29), today, batch_ids=active_batch_ids)
    app_settings = get_settings_dict(db)
    late_counts = bool(app_settings.get("late_counts_as_attended", True))
    month_start = date(today.year, today.month, 1)

    enrs = (
        db.scalars(
            select(LearnerBatch)
            .join(Learner, LearnerBatch.learner_id == Learner.id)
            .where(
                LearnerBatch.batch_id.in_(active_batch_ids),
                LearnerBatch.is_active.is_(True),
                Learner.status == "active",
            )
        ).all()
        if active_batch_ids
        else []
    )
    metrics_map = compute_learners_metrics_bulk(db, [e.learner_id for e in enrs], month_start, today)
    overall = aggregate_metrics(list(metrics_map.values()), late_counts_as_attended=late_counts)

    # Check which active assigned batches still await today's submission
    submitted_today_ids = set(
        db.scalars(
            select(AttendanceSubmission.batch_id).where(
                AttendanceSubmission.attendance_date == today,
                AttendanceSubmission.batch_id.in_(active_batch_ids or [-1]),
            )
        ).all()
    )
    awaiting = (
        [
            {"batch_id": b.id, "batch_code": b.batch_code, "batch_name": b.name}
            for b in batches
            if b.status == "active" and b.id not in submitted_today_ids
        ]
        if is_today_working
        else []
    )

    recent_subs = db.execute(
        select(AttendanceSubmission, Batch)
        .join(Batch, AttendanceSubmission.batch_id == Batch.id)
        .where(AttendanceSubmission.batch_id.in_(batch_ids or [-1]))
        .order_by(AttendanceSubmission.submitted_at.desc())
        .limit(6)
    ).all()

    pending_rows = db.execute(
        select(LeaveApplication, Learner, User, Batch)
        .join(Learner, LeaveApplication.learner_id == Learner.id)
        .join(User, Learner.user_id == User.id)
        .join(Batch, LeaveApplication.batch_id == Batch.id)
        .where(
            LeaveApplication.batch_id.in_(batch_ids or [-1]),
            LeaveApplication.status == "pending",
        )
        .order_by(LeaveApplication.submitted_at.desc())
        .limit(6)
    ).all()

    return {
        "academic_date": today.isoformat(),
        "is_today_working_day": is_today_working,
        "today_non_working_reason": non_working_reason,
        "latest_working_date": latest_working.isoformat(),
        "latest_working_day_overview": latest_ov,
        "kpis": {
            "total_assigned_batches": len(active_batch_ids),
            "total_assigned_learners": total_learners,
            "present_today": today_ov["present"],
            "absent_today": today_ov["absent"],
            "late_today": today_ov["late"],
            "approved_leaves_today": today_ov["on_leave"],
            "pending_leave_applications": pending_leaves_count,
            "attendance_percentage": overall.attendance_percentage,
            "percentage_display": overall.to_dict()["percentage_display"],
        },
        "today_overview": today_ov,
        "batch_comparison": batch_comp,
        "weekly_trend": _daily_trend_points(db, today - timedelta(days=6), today, batch_ids=active_batch_ids),
        "batches_awaiting_attendance": awaiting,
        "pending_leave_requests": [
            {
                "id": lv.id,
                "learner_code": lrn.learner_code,
                "learner_name": usr.full_name,
                "batch_name": b.name,
                "leave_type": lv.leave_type,
                "from_date": lv.from_date,
                "to_date": lv.to_date,
                "submitted_at": lv.submitted_at,
                "status": lv.status,
            }
            for lv, lrn, usr, b in pending_rows
        ],
        "recently_submitted": [
            {
                "id": sub.id,
                "batch_id": b.id,
                "batch_name": b.name,
                "attendance_date": sub.attendance_date,
                "total_marked": sub.total_marked,
                "submitted_at": sub.submitted_at,
            }
            for sub, b in recent_subs
        ],
    }


def get_learner_dashboard(db: Session, user: User) -> dict:
    if not user.learner_profile:
        raise ForbiddenError("Learner profile required")
    lrn = user.learner_profile
    today = today_ist()

    active_enr = db.scalar(
        select(LearnerBatch).where(LearnerBatch.learner_id == lrn.id, LearnerBatch.is_active.is_(True))
    )
    active_batch = db.get(Batch, active_enr.batch_id) if active_enr else None
    course = db.get(Course, lrn.course_id)

    assigned_trainers = []
    if active_batch:
        from app.models.academic import TrainerBatch

        tr_rows = db.execute(
            select(Trainer, User)
            .join(TrainerBatch, Trainer.id == TrainerBatch.trainer_id)
            .join(User, Trainer.user_id == User.id)
            .where(TrainerBatch.batch_id == active_batch.id, TrainerBatch.is_active.is_(True))
        ).all()
        assigned_trainers = [u.full_name for _, u in tr_rows]

    overall = compute_learner_metrics_for_period(db, lrn.id, lrn.joining_date, today)
    pending_leaves_count = db.scalar(
        select(func.count(LeaveApplication.id)).where(
            LeaveApplication.learner_id == lrn.id,
            LeaveApplication.status == "pending",
        )
    ) or 0

    app_settings = get_settings_dict(db)
    warn_enabled = bool(app_settings.get("warning_threshold_enabled", True))
    warn_pct = float(app_settings.get("warning_threshold_percent", 75.0))
    show_warning = (
        warn_enabled
        and overall.attendance_percentage is not None
        and overall.attendance_percentage < warn_pct
    )

    # Monthly trend for last 4 months
    monthly_trend = []
    for offset in range(3, -1, -1):
        m_num = today.month - offset
        y_num = today.year
        while m_num <= 0:
            m_num += 12
            y_num -= 1
        m_start = date(y_num, m_num, 1)
        m_end = min(today, date(y_num, m_num, monthrange(y_num, m_num)[1]))
        mm = compute_learner_metrics_for_period(db, lrn.id, m_start, m_end)
        monthly_trend.append(
            {
                "month_label": m_start.strftime("%b %Y"),
                "attendance_percentage": mm.attendance_percentage,
                "present_days": float(mm.present_days),
                "late_days": float(mm.late_days),
                "absent_days": float(mm.absent_days),
                "approved_leave_days": float(mm.approved_leave_days),
            }
        )

    recent_att = db.execute(
        select(Attendance, Batch)
        .join(Batch, Attendance.batch_id == Batch.id)
        .where(Attendance.learner_id == lrn.id)
        .order_by(Attendance.attendance_date.desc())
        .limit(8)
    ).all()

    recent_leaves = db.scalars(
        select(LeaveApplication)
        .where(LeaveApplication.learner_id == lrn.id)
        .order_by(LeaveApplication.submitted_at.desc())
        .limit(5)
    ).all()

    return {
        "academic_date": today.isoformat(),
        "learner": {
            "id": lrn.id,
            "learner_code": lrn.learner_code,
            "full_name": user.full_name,
            "batch_name": active_batch.name if active_batch else "Unassigned",
            "course_name": course.name if course else "",
            "assigned_trainer": ", ".join(assigned_trainers) if assigned_trainers else "Not assigned",
        },
        "metrics": overall.to_dict(),
        "pending_leave_applications": pending_leaves_count,
        "warning": {
            "enabled": warn_enabled,
            "threshold_percent": warn_pct,
            "triggered": show_warning,
        },
        "monthly_trend": monthly_trend,
        "recent_attendance": [
            {
                "id": a.id,
                "attendance_date": a.attendance_date,
                "batch_name": b.name,
                "status": a.status,
                "remarks": a.remarks,
            }
            for a, b in recent_att
        ],
        "recent_leaves": [
            {
                "id": lv.id,
                "leave_type": lv.leave_type,
                "from_date": lv.from_date,
                "to_date": lv.to_date,
                "leave_days": float(lv.leave_days),
                "status": lv.status,
                "submitted_at": lv.submitted_at,
            }
            for lv in recent_leaves
        ],
    }
