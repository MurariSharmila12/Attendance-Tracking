"""Trainer management routes."""
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.dependencies.auth import require_roles
from app.models.user import User
from app.schemas.academic import StatusToggleRequest, TrainerCreate, TrainerUpdate
from app.services import academic_service

router = APIRouter(prefix="/trainers", tags=["Trainers"])


@router.get("", dependencies=[Depends(require_roles("admin"))])
def list_trainers(
    search: Optional[str] = None,
    status: Optional[str] = None,
    batch_id: Optional[int] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    return academic_service.list_trainers(
        db, search=search, status=status, batch_id=batch_id, page=page, page_size=page_size
    )


@router.post("", status_code=201)
def create_trainer(
    payload: TrainerCreate,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return academic_service.create_trainer(db, payload, actor_id=current_user.id)


@router.put("/{trainer_id}")
def update_trainer(
    trainer_id: int,
    payload: TrainerUpdate,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return academic_service.update_trainer(db, trainer_id, payload, actor_id=current_user.id)


@router.patch("/{trainer_id}/status")
def set_trainer_status(
    trainer_id: int,
    payload: StatusToggleRequest,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return academic_service.set_trainer_status(db, trainer_id, payload.status, actor_id=current_user.id)


@router.delete("/{trainer_id}")
def delete_trainer(
    trainer_id: int,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return academic_service.delete_trainer(db, trainer_id, actor_id=current_user.id)


@router.delete("/{trainer_id}/batches/{batch_id}")
def unassign_trainer_from_batch(
    trainer_id: int,
    batch_id: int,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return academic_service.unassign_trainer_from_batch(
        db, trainer_id, batch_id, actor_id=current_user.id
    )
