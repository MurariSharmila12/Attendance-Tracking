"""Dashboard and analytics routes."""
from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.dependencies.auth import require_roles
from app.models.user import User
from app.services import analytics_service, dashboard_service

router = APIRouter(prefix="/dashboard", tags=["Dashboards"])


@router.get("/admin", dependencies=[Depends(require_roles("admin"))])
def admin_dashboard(
    trend_range: str = Query("30d", pattern="^(7d|30d|monthly)$"),
    month: Optional[int] = Query(None, ge=1, le=12),
    year: Optional[int] = Query(None, ge=2020, le=2100),
    db: Session = Depends(get_db),
):
    return dashboard_service.get_admin_dashboard(db, trend_range=trend_range, month=month, year=year)


@router.get("/admin/analytics", dependencies=[Depends(require_roles("admin"))])
def admin_analytics(
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    batch_id: Optional[int] = Query(None),
    course_id: Optional[int] = Query(None),
    month: Optional[int] = Query(None, ge=1, le=12),
    year: Optional[int] = Query(None, ge=2020, le=2100),
    heatmap_view: str = Query("month", pattern="^(month|3m|year)$"),
    compare_mode: str = Query("prev_period", pattern="^(prev_period|prev_month|prev_week)$"),
    db: Session = Depends(get_db),
):
    return analytics_service.get_admin_analytics(
        db,
        start_date=start_date,
        end_date=end_date,
        batch_id=batch_id,
        course_id=course_id,
        month=month,
        year=year,
        heatmap_view=heatmap_view,
        compare_mode=compare_mode,
    )


@router.get("/trainer")
def trainer_dashboard(
    current_user: User = Depends(require_roles("trainer")),
    db: Session = Depends(get_db),
):
    return dashboard_service.get_trainer_dashboard(db, current_user)


@router.get("/learner")
def learner_dashboard(
    current_user: User = Depends(require_roles("learner")),
    db: Session = Depends(get_db),
):
    return dashboard_service.get_learner_dashboard(db, current_user)
