"""Centralized Attendance Calculation Engine (Single Source of Truth).

Implements BRD Section 5.6 & Prompt Section 14 exact rules:
- Present: counted as attended (1)
- Late: counted as attended (1, configurable via late_counts_as_attended)
- Absent: counted as not attended (0, included in countable working days)
- Approved Leave (full day): excluded from countable working days
- Half-Day Approved Leave: configurable (default exclude_half_day => 0.5 excluded, 0.5 countable)
- Pending Leave & Unmarked working days: never silently counted as absent; flagged as provisional
- Holidays & Non-working days: excluded from eligible working days
- Formula: ((Present + Late) / Countable Working Days) * 100
- Mandatory PDF example: 22 working, 16 Present, 2 Late, 2 Absent, 2 Approved Leave => 20 countable => 90.00%
- Zero countable working days => attendance_percentage = None ("N/A")
"""
from collections import defaultdict
from dataclasses import dataclass
from datetime import date, timedelta
from decimal import Decimal, ROUND_HALF_UP
from typing import Dict, List, Optional, Sequence, Set, Tuple

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.timezone import today_ist
from app.models.academic import Batch, LearnerBatch
from app.models.attendance import Attendance
from app.models.calendar import Holiday
from app.models.leave import LeaveApplication
from app.services.settings_service import (
    get_settings_dict,
    get_working_weekdays,
)


@dataclass(frozen=True)
class AttendanceMetrics:
    """Structured attendance metrics with exact Decimal precision."""

    total_working_days: Decimal
    present_days: Decimal
    late_days: Decimal
    absent_days: Decimal
    approved_leave_days: Decimal
    countable_working_days: Decimal
    pending_leave_days: Decimal
    unmarked_days: Decimal
    attended_days: Decimal
    attendance_percentage: Optional[float]
    is_provisional: bool

    def to_dict(self) -> dict:
        return {
            "total_working_days": float(self.total_working_days),
            "present_days": float(self.present_days),
            "late_days": float(self.late_days),
            "absent_days": float(self.absent_days),
            "approved_leave_days": float(self.approved_leave_days),
            "countable_working_days": float(self.countable_working_days),
            "pending_leave_days": float(self.pending_leave_days),
            "unmarked_days": float(self.unmarked_days),
            "attended_days": float(self.attended_days),
            "attendance_percentage": self.attendance_percentage,
            "percentage_display": (
                f"{self.attendance_percentage:.2f}%"
                if self.attendance_percentage is not None
                else "N/A"
            ),
            "is_provisional": self.is_provisional,
        }


def calculate_attendance_metrics_from_counts(
    total_working_days: Decimal | int | float,
    present_days: Decimal | int | float,
    late_days: Decimal | int | float,
    absent_days: Decimal | int | float,
    approved_leave_days: Decimal | int | float,
    pending_leave_days: Decimal | int | float = Decimal("0"),
    unmarked_days: Decimal | int | float = Decimal("0"),
    late_counts_as_attended: bool = True,
) -> AttendanceMetrics:
    """Pure, deterministic calculation function matching BRD formula exactly."""
    tw = Decimal(str(total_working_days))
    pr = Decimal(str(present_days))
    lt = Decimal(str(late_days))
    ab = Decimal(str(absent_days))
    lv = Decimal(str(approved_leave_days))
    pl = Decimal(str(pending_leave_days))
    um = Decimal(str(unmarked_days))

    countable = tw - lv - pl - um
    if countable < Decimal("0"):
        countable = Decimal("0")

    attended = pr + (lt if late_counts_as_attended else Decimal("0"))

    if countable <= Decimal("0"):
        pct: Optional[float] = None
    else:
        raw_pct = (attended / countable) * Decimal("100")
        pct = float(raw_pct.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))

    return AttendanceMetrics(
        total_working_days=tw,
        present_days=pr,
        late_days=lt,
        absent_days=ab,
        approved_leave_days=lv,
        countable_working_days=countable,
        pending_leave_days=pl,
        unmarked_days=um,
        attended_days=attended,
        attendance_percentage=pct,
        is_provisional=(pl > Decimal("0") or um > Decimal("0")),
    )


def enumerate_working_dates(
    start_date: date,
    end_date: date,
    working_weekdays: Set[int],
    holiday_dates: Set[date],
    as_of_date: Optional[date] = None,
) -> List[date]:
    """Return sorted eligible working dates between start_date and end_date (<= as_of_date)."""
    cutoff = min(end_date, as_of_date or today_ist())
    if cutoff < start_date:
        return []
    days: List[date] = []
    cur = start_date
    while cur <= cutoff:
        if cur.weekday() in working_weekdays and cur not in holiday_dates:
            days.append(cur)
        cur += timedelta(days=1)
    return days


def compute_learners_metrics_bulk(
    db: Session,
    learner_ids: Sequence[int],
    start_date: date,
    end_date: date,
    batch_id: Optional[int] = None,
    as_of_date: Optional[date] = None,
) -> Dict[int, AttendanceMetrics]:
    """Compute exact attendance metrics for many learners using bulk SQL queries (O(1) DB roundtrips)."""
    unique_ids = list(dict.fromkeys(learner_ids))
    if not unique_ids:
        return {}

    app_settings = get_settings_dict(db)
    late_counts = bool(app_settings.get("late_counts_as_attended", True))
    half_day_policy = str(app_settings.get("half_day_leave_policy", "exclude_half_day"))
    working_weekdays = get_working_weekdays(db)

    cutoff = min(end_date, as_of_date or today_ist())
    empty_metrics = calculate_attendance_metrics_from_counts(
        0, 0, 0, 0, 0, late_counts_as_attended=late_counts
    )
    if cutoff < start_date:
        return {lid: empty_metrics for lid in unique_ids}

    enr_stmt = select(LearnerBatch).where(
        LearnerBatch.learner_id.in_(unique_ids),
        LearnerBatch.assigned_from <= cutoff,
    )
    if batch_id is not None:
        enr_stmt = enr_stmt.where(LearnerBatch.batch_id == batch_id)
    enrollments = db.scalars(enr_stmt).all()

    enr_by_learner: Dict[int, List[LearnerBatch]] = defaultdict(list)
    batch_ids: Set[int] = set()
    for e in enrollments:
        enr_by_learner[e.learner_id].append(e)
        batch_ids.add(e.batch_id)

    batches_map: Dict[int, Batch] = (
        {b.id: b for b in db.scalars(select(Batch).where(Batch.id.in_(batch_ids))).all()}
        if batch_ids
        else {}
    )

    holidays = db.scalars(
        select(Holiday).where(
            Holiday.is_active.is_(True),
            Holiday.holiday_date >= start_date,
            Holiday.holiday_date <= cutoff,
        )
    ).all()
    holiday_global: Set[date] = {h.holiday_date for h in holidays if h.batch_id is None}
    holiday_batch: Dict[int, Set[date]] = defaultdict(set)
    for h in holidays:
        if h.batch_id is not None:
            holiday_batch[h.batch_id].add(h.holiday_date)

    att_stmt = select(Attendance).where(
        Attendance.learner_id.in_(unique_ids),
        Attendance.attendance_date >= start_date,
        Attendance.attendance_date <= cutoff,
    )
    if batch_id is not None:
        att_stmt = att_stmt.where(Attendance.batch_id == batch_id)
    att_by_learner: Dict[int, Dict[Tuple[int, date], Attendance]] = defaultdict(dict)
    for a in db.scalars(att_stmt).all():
        att_by_learner[a.learner_id][(a.batch_id, a.attendance_date)] = a

    leave_stmt = select(LeaveApplication).where(
        LeaveApplication.learner_id.in_(unique_ids),
        LeaveApplication.status.in_(["approved", "pending"]),
        LeaveApplication.from_date <= cutoff,
        LeaveApplication.to_date >= start_date,
    )
    if batch_id is not None:
        leave_stmt = leave_stmt.where(LeaveApplication.batch_id == batch_id)
    leaves_by_learner: Dict[int, List[LeaveApplication]] = defaultdict(list)
    for lv in db.scalars(leave_stmt).all():
        leaves_by_learner[lv.learner_id].append(lv)

    # Precompute working weekday dates in [start_date, cutoff]
    candidate_dates: List[date] = []
    cur = start_date
    while cur <= cutoff:
        if cur.weekday() in working_weekdays and cur not in holiday_global:
            candidate_dates.append(cur)
        cur += timedelta(days=1)

    results: Dict[int, AttendanceMetrics] = {}
    for lid in unique_ids:
        l_enrs = enr_by_learner.get(lid)
        if not l_enrs:
            results[lid] = empty_metrics
            continue

        l_att = att_by_learner.get(lid, {})
        l_leaves = leaves_by_learner.get(lid, [])

        total_working = Decimal("0")
        present_days = Decimal("0")
        late_days = Decimal("0")
        absent_days = Decimal("0")
        approved_leave_days = Decimal("0")
        pending_leave_days = Decimal("0")
        unmarked_days = Decimal("0")

        for cur_d in candidate_dates:
            active_enr: Optional[LearnerBatch] = None
            for enr in l_enrs:
                batch_obj = batches_map.get(enr.batch_id)
                if not batch_obj:
                    continue
                eff_start = max(enr.assigned_from, batch_obj.start_date)
                eff_end = min(enr.assigned_to or cutoff, batch_obj.end_date, cutoff)
                if eff_start <= cur_d <= eff_end:
                    active_enr = enr
                    break

            if active_enr is None or cur_d in holiday_batch.get(active_enr.batch_id, set()):
                continue

            total_working += Decimal("1")
            att = l_att.get((active_enr.batch_id, cur_d))
            day_approved_leave = next(
                (
                    lv
                    for lv in l_leaves
                    if lv.status == "approved"
                    and lv.batch_id == active_enr.batch_id
                    and lv.from_date <= cur_d <= lv.to_date
                ),
                None,
            )
            day_pending_leave = next(
                (
                    lv
                    for lv in l_leaves
                    if lv.status == "pending"
                    and lv.batch_id == active_enr.batch_id
                    and lv.from_date <= cur_d <= lv.to_date
                ),
                None,
            )

            if (att and att.status == "on_leave") or day_approved_leave is not None:
                is_half = (att and att.is_half_day_leave) or (
                    day_approved_leave is not None and day_approved_leave.leave_type == "half_day"
                )
                if is_half:
                    if half_day_policy == "exclude_full_day":
                        approved_leave_days += Decimal("1")
                    elif half_day_policy == "half_present":
                        present_days += Decimal("0.5")
                        approved_leave_days += Decimal("0.5")
                    else:  # exclude_half_day
                        approved_leave_days += Decimal("0.5")
                        if att and att.status == "absent":
                            absent_days += Decimal("0.5")
                        else:
                            present_days += Decimal("0.5")
                else:
                    approved_leave_days += Decimal("1")
            elif att is not None:
                if att.status == "present":
                    present_days += Decimal("1")
                elif att.status == "late":
                    late_days += Decimal("1")
                elif att.status == "absent":
                    absent_days += Decimal("1")
            elif day_pending_leave is not None:
                pending_leave_days += Decimal("1")
            else:
                unmarked_days += Decimal("1")

        results[lid] = calculate_attendance_metrics_from_counts(
            total_working_days=total_working,
            present_days=present_days,
            late_days=late_days,
            absent_days=absent_days,
            approved_leave_days=approved_leave_days,
            pending_leave_days=pending_leave_days,
            unmarked_days=unmarked_days,
            late_counts_as_attended=late_counts,
        )

    return results


def compute_learner_metrics_for_period(
    db: Session,
    learner_id: int,
    start_date: date,
    end_date: date,
    batch_id: Optional[int] = None,
    as_of_date: Optional[date] = None,
) -> AttendanceMetrics:
    """Compute exact attendance metrics for a single learner."""
    return compute_learners_metrics_bulk(
        db=db,
        learner_ids=[learner_id],
        start_date=start_date,
        end_date=end_date,
        batch_id=batch_id,
        as_of_date=as_of_date,
    )[learner_id]


def aggregate_metrics(
    metrics_list: Sequence[AttendanceMetrics], late_counts_as_attended: bool = True
) -> AttendanceMetrics:
    """Aggregate multiple learner metrics without rounding percentages prematurely."""
    if not metrics_list:
        return calculate_attendance_metrics_from_counts(
            0, 0, 0, 0, 0, late_counts_as_attended=late_counts_as_attended
        )

    return calculate_attendance_metrics_from_counts(
        total_working_days=sum((m.total_working_days for m in metrics_list), Decimal("0")),
        present_days=sum((m.present_days for m in metrics_list), Decimal("0")),
        late_days=sum((m.late_days for m in metrics_list), Decimal("0")),
        absent_days=sum((m.absent_days for m in metrics_list), Decimal("0")),
        approved_leave_days=sum((m.approved_leave_days for m in metrics_list), Decimal("0")),
        pending_leave_days=sum((m.pending_leave_days for m in metrics_list), Decimal("0")),
        unmarked_days=sum((m.unmarked_days for m in metrics_list), Decimal("0")),
        late_counts_as_attended=late_counts_as_attended,
    )
