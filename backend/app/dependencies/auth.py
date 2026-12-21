"""Authentication and RBAC FastAPI dependencies."""
from typing import Callable

import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import ForbiddenError, UnauthorizedError
from app.core.security import decode_access_token
from app.database.session import get_db
from app.models.academic import Learner, Trainer, TrainerBatch
from app.models.user import User

bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Validate Bearer JWT token and load active user with role."""
    if not credentials or not credentials.credentials:
        raise UnauthorizedError("Authentication token is required")
    try:
        payload = decode_access_token(credentials.credentials)
        user_id = int(payload["sub"])
        is_demo = bool(payload.get("is_demo", False))
    except (jwt.PyJWTError, KeyError, ValueError):
        raise UnauthorizedError("Session is invalid or has expired")

    user = db.scalar(
        select(User)
        .options(
            joinedload(User.role),
            joinedload(User.trainer_profile),
            joinedload(User.learner_profile),
        )
        .where(User.id == user_id)
    )
    if not user:
        raise UnauthorizedError("User account no longer exists")
    if user.status != "active":
        raise ForbiddenError("Your account is inactive. Please contact the administrator.", code="ACCOUNT_INACTIVE")
    setattr(user, "_is_demo", is_demo)
    return user


def require_roles(*allowed_roles: str) -> Callable[[User], User]:
    """Enforce role-based access control on an endpoint."""

    def dependency(current_user: User = Depends(get_current_user)) -> User:
        role_name = current_user.role.name if current_user.role else ""
        if role_name not in allowed_roles:
            raise ForbiddenError("You do not have permission to access this resource")
        return current_user

    return dependency


def verify_trainer_batch_access(db: Session, user: User, batch_id: int) -> None:
    """Ensure trainers can only access batches actively assigned to them; admins bypass."""
    if user.role.name == "admin":
        return
    if user.role.name != "trainer" or not user.trainer_profile:
        raise ForbiddenError("Trainer access required")
    assigned = db.scalar(
        select(TrainerBatch.id).where(
            TrainerBatch.trainer_id == user.trainer_profile.id,
            TrainerBatch.batch_id == batch_id,
            TrainerBatch.is_active.is_(True),
        )
    )
    if not assigned:
        raise ForbiddenError("You are not authorized to access this batch")


def get_trainer_assigned_batch_ids(db: Session, trainer: Trainer) -> list[int]:
    return list(
        db.scalars(
            select(TrainerBatch.batch_id).where(
                TrainerBatch.trainer_id == trainer.id,
                TrainerBatch.is_active.is_(True),
            )
        ).all()
    )


def get_current_learner(current_user: User = Depends(require_roles("learner"))) -> Learner:
    if not current_user.learner_profile:
        raise ForbiddenError("Learner profile not found")
    if current_user.learner_profile.status != "active":
        raise ForbiddenError("Learner profile is inactive")
    return current_user.learner_profile
