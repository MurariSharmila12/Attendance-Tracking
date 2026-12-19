"""Database-backed in-app notification service."""
from typing import Iterable, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.timezone import utc_now
from app.models.academic import Trainer, TrainerBatch
from app.models.system import Notification
from app.models.user import User
from app.models.rbac import Role


def create_notification(
    db: Session,
    user_id: int,
    title: str,
    message: str,
    event_type: str,
    entity_type: Optional[str] = None,
    entity_id: Optional[int] = None,
    action_url: Optional[str] = None,
) -> Notification:
    notif = Notification(
        user_id=user_id,
        title=title,
        message=message,
        event_type=event_type,
        entity_type=entity_type,
        entity_id=entity_id,
        action_url=action_url,
        is_read=False,
        created_at=utc_now(),
    )
    db.add(notif)
    return notif


def notify_users(
    db: Session,
    user_ids: Iterable[int],
    title: str,
    message: str,
    event_type: str,
    entity_type: Optional[str] = None,
    entity_id: Optional[int] = None,
    action_url: Optional[str] = None,
) -> None:
    seen = set()
    for uid in user_ids:
        if uid and uid not in seen:
            seen.add(uid)
            create_notification(
                db=db,
                user_id=uid,
                title=title,
                message=message,
                event_type=event_type,
                entity_type=entity_type,
                entity_id=entity_id,
                action_url=action_url,
            )


def get_active_admin_user_ids(db: Session) -> list[int]:
    return list(
        db.scalars(
            select(User.id)
            .join(Role, User.role_id == Role.id)
            .where(Role.name == "admin", User.status == "active")
        ).all()
    )


def get_batch_trainer_user_ids(db: Session, batch_id: int) -> list[int]:
    return list(
        db.scalars(
            select(Trainer.user_id)
            .join(TrainerBatch, Trainer.id == TrainerBatch.trainer_id)
            .join(User, Trainer.user_id == User.id)
            .where(
                TrainerBatch.batch_id == batch_id,
                TrainerBatch.is_active.is_(True),
                User.status == "active",
            )
        ).all()
    )
