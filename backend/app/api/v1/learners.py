"""Learner management routes."""
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.dependencies.auth import get_current_user, require_roles
from app.models.user import User
from app.schemas.academic import LearnerCreate, LearnerUpdate, StatusToggleRequest
from app.services import academic_service

router = APIRouter(prefix="/learners", tags=["Learners"])


@router.get("")
def list_learners(
    search: Optional[str] = None,
    batch_id: Optional[int] = None,
    course_id: Optional[int] = None,
    status: Optional[str] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=200),
    current_user: User = Depends(require_roles("admin", "trainer")),
    db: Session = Depends(get_db),
):
    return academic_service.list_learners(
        db,
        current_user,
        search=search,
        batch_id=batch_id,
        course_id=course_id,
        status=status,
        page=page,
        page_size=page_size,
    )


@router.post("", status_code=201)
def create_learner(
    payload: LearnerCreate,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return academic_service.create_learner(db, payload, actor_id=current_user.id)


@router.get("/{learner_id}")
def get_learner_detail(
    learner_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return academic_service.get_learner_detail(db, current_user, learner_id)


@router.put("/{learner_id}")
def update_learner(
    learner_id: int,
    payload: LearnerUpdate,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return academic_service.update_learner(db, learner_id, payload, actor_id=current_user.id)


@router.patch("/{learner_id}/status")
def set_learner_status(
    learner_id: int,
    payload: StatusToggleRequest,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return academic_service.set_learner_status(db, learner_id, payload.status, actor_id=current_user.id)
