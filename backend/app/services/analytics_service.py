"""Advanced Attendance Analytics service (100% live MySQL queries, centralized formulas)."""
from calendar import monthrange
from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal
from typing import Dict, List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.timezone import today_ist
from app.models.academic import Batch, Course, Learner, LearnerBatch
from app.models.attendance import Attendance, AttendanceSubmission
from app.models.user import User
from app.services.attendance_calc_service import (
    aggregate_metrics,
    calculate_attendance_metrics_from_counts,
    compute_learners_metrics_bulk,
)
from app.services.settings_service import get_holiday_dates, get_settings_dict, get_working_weekdays


def _fmt_pct(pct: Optional[float]) -> str:
    return f"{pct:.2f}%" if pct is not None else "N/A"


def get_admin_analytics(
    db: Session,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    batch_id: Optional[int] = None,
    course_id: Optional[int] = None,
    month: Optional[int] = None,
    year: Optional[int] = None,
    heatmap_view: str = "month",
    compare_mode: str = "prev_period",
) -> dict:
    """Compute filtered analytics cards, heatmap, trend comparison, weekday breakdown, learners & insights."""
    today = today_ist()
    app_settings = get_settings_dict(db)
    late_counts = bool(app_settings.get("late_counts_as_attended", True))
    target_pct = float(app_settings.get("warning_threshold_percent", 75))
    critical_pct = float(app_settings.get("critical_threshold_percent", max(10, target_pct - 10)))
    working_weekdays = get_working_weekdays(db)

    # Resolve active period
    if end_date is None:
        end_date = today
    if end_date > today:
        end_date = today
    if start_date is None:
        start_date = end_date - timedelta(days=29)
    if start_date > end_date:
        start_date = end_date

    sel_year = year or end_date.year
    sel_month = month or end_date.month

    # Filter options
    courses = db.scalars(select(Course).order_by(Course.name.asc())).all()
    all_batches = db.scalars(select(Batch).order_by(Batch.name.asc())).all()
    filtered_batches = [
        b for b in all_batches
        if (course_id is None or b.course_id == course_id)
        and (batch_id is None or b.id == batch_id)
    ]
    filtered_batch_ids = [b.id for b in filtered_batches]
    batch_map = {b.id: b for b in all_batches}

    # Previous comparison period
    span_days = (end_date - start_date).days + 1
    if compare_mode == "prev_month":
        prev_m = 12 if start_date.month == 1 else start_date.month - 1
        prev_y = start_date.year - 1 if start_date.month == 1 else start_date.year
        prev_start = date(prev_y, prev_m, 1)
        prev_last_day = monthrange(prev_y, prev_m)[1]
        prev_end = date(prev_y, prev_m, min(end_date.day, prev_last_day))
    elif compare_mode == "prev_week":
        prev_end = start_date - timedelta(days=1)
        prev_start = prev_end - timedelta(days=6)
    else:
        prev_end = start_date - timedelta(days=1)
        prev_start = prev_end - timedelta(days=span_days - 1)

    # Active learners in filtered batches
    lb_stmt = (
        select(LearnerBatch, Learner, User)
        .join(Learner, Learner.id == LearnerBatch.learner_id)
        .join(User, User.id == Learner.user_id)
        .where(LearnerBatch.is_active.is_(True), Learner.status == "active")
    )
    if filtered_batch_ids:
        lb_stmt = lb_stmt.where(LearnerBatch.batch_id.in_(filtered_batch_ids))
    else:
        lb_stmt = lb_stmt.where(LearnerBatch.id == -1)

    lb_rows = db.execute(lb_stmt).all()
    learner_ids = [lr.id for _, lr, _ in lb_rows]
    learner_batch_lookup = {lr.id: lb.batch_id for lb, lr, _ in lb_rows}

    # Bulk metrics for current period and previous period
    cur_metrics_map = compute_learners_metrics_bulk(db, learner_ids, start_date, end_date)
    prev_metrics_map = compute_learners_metrics_bulk(db, learner_ids, prev_start, prev_end)

    cur_agg = aggregate_metrics(list(cur_metrics_map.values()), late_counts)
    prev_agg = aggregate_metrics(list(prev_metrics_map.values()), late_counts)

    delta_pp = None
    if cur_agg.attendance_percentage is not None and prev_agg.attendance_percentage is not None:
        delta_pp = round(cur_agg.attendance_percentage - prev_agg.attendance_percentage, 2)

    # Learners below target + monitoring table
    recent_start = max(start_date, end_date - timedelta(days=6))
    recent_metrics_map = compute_learners_metrics_bulk(db, learner_ids, recent_start, end_date)

    eligible_learners = 0
    below_target_count = 0
    learners_attention = []
    by_batch_metrics: Dict[int, list] = defaultdict(list)

    for lb, lr, usr in lb_rows:
        m = cur_metrics_map.get(lr.id)
        if not m:
            continue
        by_batch_metrics[lb.batch_id].append(m)
        if m.countable_working_days <= Decimal("0"):
            continue
        eligible_learners += 1
        pct = m.attendance_percentage or 0.0
        if pct < target_pct:
            below_target_count += 1

        if pct >= target_pct:
            status_cat = "on_track"
        elif pct >= critical_pct:
            status_cat = "needs_attention"
        else:
            status_cat = "critical"

        rm = recent_metrics_map.get(lr.id)
        recent_trend = "stable"
        if rm and rm.attendance_percentage is not None and m.attendance_percentage is not None:
            diff = rm.attendance_percentage - m.attendance_percentage
            if diff >= 2.5:
                recent_trend = "up"
            elif diff <= -2.5:
                recent_trend = "down"

        b_obj = batch_map.get(lb.batch_id)
        learners_attention.append(
            {
                "learner_id": lr.id,
                "learner_code": lr.learner_code,
                "learner_name": usr.full_name,
                "batch_id": lb.batch_id,
                "batch_name": b_obj.name if b_obj else "—",
                "attendance_percentage": pct,
                "percentage_display": _fmt_pct(m.attendance_percentage),
                "absent_days": float(m.absent_days),
                "late_days": float(m.late_days),
                "countable_days": float(m.countable_working_days),
                "recent_trend": recent_trend,
                "status": status_cat,
            }
        )

    learners_attention.sort(key=lambda r: (r["attendance_percentage"], -r["absent_days"]))
    below_target_pct = (
        round((below_target_count / eligible_learners) * 100, 1) if eligible_learners > 0 else 0.0
    )

    # Best performing batch
    batch_scores = []
    for bid in filtered_batch_ids:
        b = batch_map.get(bid)
        if not b:
            continue
        bm = aggregate_metrics(by_batch_metrics.get(bid, []), late_counts)
        if bm.attendance_percentage is not None:
            batch_scores.append(
                {
                    "batch_id": bid,
                    "batch_name": b.name,
                    "attendance_percentage": bm.attendance_percentage,
                    "percentage_display": _fmt_pct(bm.attendance_percentage),
                    "eligible_learners": len(by_batch_metrics.get(bid, [])),
                }
            )
    batch_scores.sort(key=lambda x: x["attendance_percentage"], reverse=True)
    best_batch = batch_scores[0] if batch_scores else None
    if best_batch:
        best_batch["is_single_batch"] = batch_id is not None

    # Submission status across active filtered batches in period
    active_filtered_batches = [b for b in filtered_batches if b.status == "active"]
    active_b_ids = [b.id for b in active_filtered_batches]
    holidays_period = get_holiday_dates(db, start_date, end_date)
    working_days_count = 0
    cur_d = start_date
    while cur_d <= end_date:
        if cur_d.weekday() in working_weekdays and cur_d not in holidays_period:
            working_days_count += 1
        cur_d += timedelta(days=1)

    expected_subs = len(active_b_ids) * working_days_count
    completed_subs = 0
    if active_b_ids:
        sub_rows = db.scalars(
            select(AttendanceSubmission).where(
                AttendanceSubmission.batch_id.in_(active_b_ids),
                AttendanceSubmission.attendance_date >= start_date,
                AttendanceSubmission.attendance_date <= end_date,
            )
        ).all()
        completed_subs = sum(
            1 for s in sub_rows if s.attendance_date.weekday() in working_weekdays and s.attendance_date not in holidays_period
        )
    pending_subs = max(0, expected_subs - completed_subs)

    # Bulk attendance records for Trend Comparison, Day-of-Week, and Heatmap
    if heatmap_view == "year":
        hm_start = date(today.year, 1, 1)
        hm_end = date(today.year, 12, 31)
    elif heatmap_view == "3m":
        hm_start = (today.replace(day=1) - timedelta(days=62)).replace(day=1)
        hm_end = date(today.year, today.month, monthrange(today.year, today.month)[1])
    else:
        hm_start = date(sel_year, sel_month, 1)
        hm_end = date(sel_year, sel_month, monthrange(sel_year, sel_month)[1])

    query_start = min(start_date, prev_start, hm_start)
    query_end = max(end_date, prev_end, min(hm_end, today))

    att_stmt = select(Attendance).where(
        Attendance.attendance_date >= query_start,
        Attendance.attendance_date <= query_end,
    )
    if filtered_batch_ids:
        att_stmt = att_stmt.where(Attendance.batch_id.in_(filtered_batch_ids))
    else:
        att_stmt = att_stmt.where(Attendance.id == -1)

    att_rows = db.scalars(att_stmt).all()
    by_date_counts: Dict[date, Dict[str, int]] = {}
    for a in att_rows:
        bucket = by_date_counts.setdefault(
            a.attendance_date, {"present": 0, "late": 0, "absent": 0, "on_leave": 0}
        )
        bucket[a.status] += 1

    all_holidays = get_holiday_dates(db, query_start, max(query_end, hm_end))

    def _day_pct(d: date) -> Optional[float]:
        b = by_date_counts.get(d)
        if not b:
            return None
        tot = b["present"] + b["late"] + b["absent"] + b["on_leave"]
        m = calculate_attendance_metrics_from_counts(
            total_working_days=tot,
            present_days=b["present"],
            late_days=b["late"],
            absent_days=b["absent"],
            approved_leave_days=b["on_leave"],
            late_counts_as_attended=late_counts,
        )
        return m.attendance_percentage

    # Trend comparison series (aligned day index across current vs previous working days)
    cur_working_dates = []
    d_it = start_date
    while d_it <= end_date:
        if d_it.weekday() in working_weekdays and d_it not in all_holidays:
            cur_working_dates.append(d_it)
        d_it += timedelta(days=1)

    prev_working_dates = []
    d_it = prev_start
    while d_it <= prev_end:
        if d_it.weekday() in working_weekdays and d_it not in all_holidays:
            prev_working_dates.append(d_it)
        d_it += timedelta(days=1)

    trend_comparison_series = []
    for idx, cd in enumerate(cur_working_dates):
        pd = prev_working_dates[idx] if idx < len(prev_working_dates) else None
        trend_comparison_series.append(
            {
                "label": cd.strftime("%d %b"),
                "current_pct": _day_pct(cd),
                "previous_pct": _day_pct(pd) if pd else None,
            }
        )

    trend_summary = None
    if delta_pp is not None:
        if delta_pp > 0:
            trend_summary = f"Attendance improved by {delta_pp:.2f} percentage points compared with the previous period."
        elif delta_pp < 0:
            trend_summary = f"Attendance decreased by {abs(delta_pp):.2f} percentage points compared with the previous period."
        else:
            trend_summary = "Attendance remained unchanged compared with the previous period."

    # Day-of-Week Analysis
    dow_names = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    dow_buckets: Dict[int, Dict[str, int]] = defaultdict(lambda: {"present": 0, "late": 0, "absent": 0, "on_leave": 0, "days": 0})
    for cd in cur_working_dates:
        b = by_date_counts.get(cd)
        if not b:
            continue
        dbk = dow_buckets[cd.weekday()]
        dbk["present"] += b["present"]
        dbk["late"] += b["late"]
        dbk["absent"] += b["absent"]
        dbk["on_leave"] += b["on_leave"]
        dbk["days"] += 1

    day_of_week_series = []
    for dow in sorted(working_weekdays):
        dbk = dow_buckets.get(dow)
        pct_val = None
        eligible_d = 0
        if dbk and dbk["days"] > 0:
            eligible_d = dbk["days"]
            tot = dbk["present"] + dbk["late"] + dbk["absent"] + dbk["on_leave"]
            m = calculate_attendance_metrics_from_counts(
                total_working_days=tot,
                present_days=dbk["present"],
                late_days=dbk["late"],
                absent_days=dbk["absent"],
                approved_leave_days=dbk["on_leave"],
                late_counts_as_attended=late_counts,
            )
            pct_val = m.attendance_percentage
        day_of_week_series.append(
            {
                "day_of_week": dow,
                "day_name": dow_names[dow],
                "short_name": dow_names[dow][:3],
                "attendance_percentage": pct_val,
                "eligible_days": eligible_d,
            }
        )

    valid_dows = [x for x in day_of_week_series if x["attendance_percentage"] is not None]
    highest_day = max(valid_dows, key=lambda x: x["attendance_percentage"]) if valid_dows else None
    lowest_day = min(valid_dows, key=lambda x: x["attendance_percentage"]) if valid_dows else None

    # Interactive Heatmap days
    sub_dates = set()
    if active_b_ids:
        hm_subs = db.scalars(
            select(AttendanceSubmission.attendance_date).where(
                AttendanceSubmission.batch_id.in_(active_b_ids),
                AttendanceSubmission.attendance_date >= hm_start,
                AttendanceSubmission.attendance_date <= min(hm_end, today),
            )
        ).all()
        sub_dates = set(hm_subs)

    heatmap_days = []
    hd = hm_start
    total_active_learners = len(learner_ids)
    while hd <= hm_end:
        if hd > today:
            status_type = "future"
            b = {"present": 0, "late": 0, "absent": 0, "on_leave": 0}
            pct_val = None
            unresolved = 0
        elif hd in all_holidays:
            status_type = "holiday"
            b = {"present": 0, "late": 0, "absent": 0, "on_leave": 0}
            pct_val = None
            unresolved = 0
        elif hd.weekday() not in working_weekdays:
            status_type = "non_working"
            b = {"present": 0, "late": 0, "absent": 0, "on_leave": 0}
            pct_val = None
            unresolved = 0
        else:
            b = by_date_counts.get(hd, {"present": 0, "late": 0, "absent": 0, "on_leave": 0})
            tot = b["present"] + b["late"] + b["absent"] + b["on_leave"]
            if tot == 0 and hd not in sub_dates:
                status_type = "unsubmitted"
                pct_val = None
                unresolved = total_active_learners
            else:
                status_type = "working"
                pct_val = _day_pct(hd)
                unresolved = max(0, total_active_learners - tot)

        heatmap_days.append(
            {
                "date": hd.isoformat(),
                "weekday": hd.strftime("%A"),
                "status_type": status_type,
                "percentage": pct_val,
                "present": b["present"],
                "absent": b["absent"],
                "late": b["late"],
                "approved_leave": b["on_leave"],
                "unresolved": unresolved,
            }
        )
        hd += timedelta(days=1)

    # Deterministic Insights (max 4)
    insights = []
    if trend_summary:
        insights.append(
            {
                "id": "trend-delta",
                "tone": "green" if (delta_pp or 0) >= 0 else "amber",
                "title": "Period Attendance Trend",
                "description": trend_summary,
                "action_label": "View Monthly Report",
                "action_url": "/admin/reports/monthly",
            }
        )
    if best_batch and not best_batch.get("is_single_batch"):
        insights.append(
            {
                "id": "best-batch",
                "tone": "blue",
                "title": "Top Performing Batch",
                "description": f"{best_batch['batch_name']} leads at {best_batch['percentage_display']} across {best_batch['eligible_learners']} learners.",
                "action_label": "Inspect Batch",
                "action_url": f"/admin/reports/monthly?batch_id={best_batch['batch_id']}",
            }
        )
    if below_target_count > 0:
        insights.append(
            {
                "id": "below-target",
                "tone": "red",
                "title": "Learners Below Target",
                "description": f"{below_target_count} learner(s) ({below_target_pct}%) are below the {target_pct:.0f}% target threshold.",
                "action_label": "Review Learners",
                "action_url": "#learners-attention",
            }
        )
    if highest_day and lowest_day and highest_day["day_name"] != lowest_day["day_name"]:
        insights.append(
            {
                "id": "weekday-pattern",
                "tone": "teal",
                "title": "Weekday Attendance Pattern",
                "description": f"{highest_day['day_name']} recorded the highest attendance ({highest_day['attendance_percentage']:.1f}%), while {lowest_day['day_name']} recorded the lowest ({lowest_day['attendance_percentage']:.1f}%).",
                "action_label": "Daily Reports",
                "action_url": "/admin/reports/daily",
            }
        )

    return {
        "period": {
            "start_date": start_date.isoformat(),
            "end_date": end_date.isoformat(),
            "prev_start_date": prev_start.isoformat(),
            "prev_end_date": prev_end.isoformat(),
        },
        "filters": {
            "courses": [{"id": c.id, "name": c.name} for c in courses],
            "batches": [{"id": b.id, "name": b.name, "course_id": b.course_id} for b in all_batches],
        },
        "cards": {
            "attendance_rate": {
                "percentage": cur_agg.attendance_percentage,
                "percentage_display": _fmt_pct(cur_agg.attendance_percentage),
                "prev_percentage": prev_agg.attendance_percentage,
                "delta_pp": delta_pp,
                "countable_days": float(cur_agg.countable_working_days),
            },
            "below_target": {
                "count": below_target_count,
                "total_eligible": eligible_learners,
                "percent_of_eligible": below_target_pct,
                "target_percent": target_pct,
                "critical_percent": critical_pct,
            },
            "best_batch": best_batch,
            "submission_status": {
                "expected_submissions": expected_subs,
                "completed_submissions": completed_subs,
                "pending_submissions": pending_subs,
            },
        },
        "trend_comparison": {
            "series": trend_comparison_series,
            "summary": trend_summary,
        },
        "heatmap": {
            "view": heatmap_view,
            "days": heatmap_days,
        },
        "day_of_week": {
            "series": day_of_week_series,
            "highest_day": highest_day,
            "lowest_day": lowest_day,
        },
        "learners_attention": learners_attention,
        "insights": insights[:4],
    }
