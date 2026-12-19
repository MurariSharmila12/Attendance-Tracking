"""Holiday management routes."""
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.database.session import get_db
from app.dependencies.auth import get_current_user, require_roles
from app.models.academic import Batch
from app.models.calendar import Holiday
from app.models.user import User
from app.schemas.attendance_leave import HolidayCreate, HolidayUpdate
from app.services.settings_service import log_activity

router = APIRouter(prefix="/holidays", tags=["Holidays"])


def _serialize_holiday(db: Session, h: Holiday) -> dict:
    batch = db.get(Batch, h.batch_id) if h.batch_id else None
    return {
        "id": h.id,
        "holiday_date": h.holiday_date,
        "name": h.name,
        "description": h.description,
        "holiday_type": h.holiday_type,
        "batch_id": h.batch_id,
        "batch_name": batch.name if batch else "All Batches",
        "is_active": h.is_active,
    }


@router.get("")
def list_holidays(
    year: Optional[int] = Query(None, ge=2020, le=2100),
    include_inactive: bool = False,
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(Holiday).order_by(Holiday.holiday_date.asc())
    if not include_inactive:
        stmt = stmt.where(Holiday.is_active.is_(True))
    rows = db.scalars(stmt).all()
    if year:
        rows = [h for h in rows if h.holiday_date.year == year]
    return {"items": [_serialize_holiday(db, h) for h in rows]}


@router.post("", status_code=201)
def create_holiday(
    payload: HolidayCreate,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    if payload.batch_id and not db.get(Batch, payload.batch_id):
        raise NotFoundError("Batch not found")
    h = Holiday(
        holiday_date=payload.holiday_date,
        name=payload.name.strip(),
        description=payload.description,
        holiday_type=payload.holiday_type,
        batch_id=payload.batch_id,
        is_active=True,
        created_by=current_user.id,
    )
    db.add(h)
    db.flush()
    log_activity(db, current_user.id, "HOLIDAY_CREATED", "holiday", h.id, f"Added holiday {h.name} on {h.holiday_date}")
    db.commit()
    return _serialize_holiday(db, h)


@router.put("/{holiday_id}")
def update_holiday(
    holiday_id: int,
    payload: HolidayUpdate,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    h = db.get(Holiday, holiday_id)
    if not h:
        raise NotFoundError("Holiday not found")
    if payload.holiday_date is not None:
        h.holiday_date = payload.holiday_date
    if payload.name is not None:
        h.name = payload.name.strip()
    if payload.description is not None:
        h.description = payload.description
    if payload.holiday_type is not None:
        h.holiday_type = payload.holiday_type
    if payload.batch_id is not None:
        h.batch_id = payload.batch_id
    if payload.is_active is not None:
        h.is_active = payload.is_active
    log_activity(db, current_user.id, "HOLIDAY_UPDATED", "holiday", h.id, f"Updated holiday {h.name}")
    db.commit()
    return _serialize_holiday(db, h)


@router.delete("/{holiday_id}")
def delete_holiday(
    holiday_id: int,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    h = db.get(Holiday, holiday_id)
    if not h:
        raise NotFoundError("Holiday not found")
    h.is_active = False
    log_activity(db, current_user.id, "HOLIDAY_REMOVED", "holiday", h.id, f"Deactivated holiday {h.name} ({h.holiday_date})")
    db.commit()
    return {"message": "Holiday removed"}
