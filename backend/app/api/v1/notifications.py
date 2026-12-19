"""User notification routes."""
from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.core.timezone import utc_now
from app.database.session import get_db
from app.dependencies.auth import get_current_user
from app.models.system import Notification
from app.models.user import User

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("")
def list_notifications(
    unread_only: bool = False,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(Notification).where(Notification.user_id == current_user.id)
    if unread_only:
        stmt = stmt.where(Notification.is_read.is_(False))
    rows = db.scalars(stmt.order_by(Notification.created_at.desc())).all()
    unread_count = db.scalar(
        select(func.count(Notification.id)).where(
            Notification.user_id == current_user.id,
            Notification.is_read.is_(False),
        )
    ) or 0
    total = len(rows)
    start = (page - 1) * page_size
    paged = rows[start : start + page_size]
    return {
        "items": [
            {
                "id": n.id,
                "title": n.title,
                "message": n.message,
                "event_type": n.event_type,
                "entity_type": n.entity_type,
                "entity_id": n.entity_id,
                "action_url": n.action_url,
                "is_read": n.is_read,
                "read_at": n.read_at,
                "created_at": n.created_at,
            }
            for n in paged
        ],
        "unread_count": unread_count,
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.patch("/{notification_id}/read")
def mark_read(
    notification_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    notif = db.scalar(
        select(Notification).where(
            Notification.id == notification_id,
            Notification.user_id == current_user.id,
        )
    )
    if not notif:
        raise NotFoundError("Notification not found")
    notif.is_read = True
    notif.read_at = utc_now()
    db.commit()
    return {"message": "Notification marked as read"}


@router.post("/mark-all-read")
def mark_all_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    now = utc_now()
    rows = db.scalars(
        select(Notification).where(
            Notification.user_id == current_user.id,
            Notification.is_read.is_(False),
        )
    ).all()
    for n in rows:
        n.is_read = True
        n.read_at = now
    db.commit()
    return {"message": "All notifications marked as read", "updated": len(rows)}
