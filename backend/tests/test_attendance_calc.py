"""Unit tests for the centralized Attendance Calculation Engine (single source of truth)."""
from decimal import Decimal
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.services.attendance_calc_service import (
    aggregate_metrics,
    calculate_attendance_metrics_from_counts,
)


def test_mandatory_pdf_example_returns_exactly_90_percent():
    """BRD Section 5.6 / Prompt Section 14 mandatory validation case:
    Total Working Days = 22
    Present = 16, Late = 2, Absent = 2, Approved Leave = 2
    Countable Working Days = 22 - 2 = 20
    Attendance Percentage = ((16 + 2) / 20) * 100 = 90.00%
    """
    metrics = calculate_attendance_metrics_from_counts(
        total_working_days=22,
        present_days=16,
        late_days=2,
        absent_days=2,
        approved_leave_days=2,
    )
    assert metrics.countable_working_days == Decimal("20")
    assert metrics.attended_days == Decimal("18")
    assert metrics.attendance_percentage == 90.0
    assert metrics.to_dict()["percentage_display"] == "90.00%"
    assert metrics.is_provisional is False


def test_zero_countable_working_days_returns_none_na():
    metrics = calculate_attendance_metrics_from_counts(
        total_working_days=4,
        present_days=0,
        late_days=0,
        absent_days=0,
        approved_leave_days=4,
    )
    assert metrics.countable_working_days == Decimal("0")
    assert metrics.attendance_percentage is None
    assert metrics.to_dict()["percentage_display"] == "N/A"


def test_pending_and_unmarked_days_are_provisional_not_absent():
    metrics = calculate_attendance_metrics_from_counts(
        total_working_days=10,
        present_days=7,
        late_days=1,
        absent_days=0,
        approved_leave_days=0,
        pending_leave_days=1,
        unmarked_days=1,
    )
    assert metrics.countable_working_days == Decimal("8")
    assert metrics.attendance_percentage == 100.0
    assert metrics.is_provisional is True


def test_fractional_half_day_calculation_without_premature_rounding():
    metrics = calculate_attendance_metrics_from_counts(
        total_working_days=Decimal("10"),
        present_days=Decimal("8.5"),
        late_days=Decimal("0"),
        absent_days=Decimal("1"),
        approved_leave_days=Decimal("0.5"),
    )
    assert metrics.countable_working_days == Decimal("9.5")
    assert metrics.attendance_percentage == 89.47


def test_aggregate_metrics_avoids_averaging_percentages():
    # Learner A: 1/1 = 100%, Learner B: 1/3 = 33.33% -> true aggregate = 2/4 = 50% (NOT 66.67%)
    m1 = calculate_attendance_metrics_from_counts(1, 1, 0, 0, 0)
    m2 = calculate_attendance_metrics_from_counts(3, 1, 0, 2, 0)
    agg = aggregate_metrics([m1, m2])
    assert agg.attendance_percentage == 50.0
