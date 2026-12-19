"""Batch assignment and learner transfer routes."""
from typing import Optional

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.dependencies.auth import require_roles
from app.models.user import User
from app.schemas.academic import LearnerAssignRequest, LearnerTransferRequest, TrainerAssignRequest
from app.services import academic_service

router = APIRouter(prefix="/assignments", tags=["Assignments"])


@router.post("/trainers")
def assign_trainers(
    payload: TrainerAssignRequest,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return academic_service.assign_trainers_to_batch(db, payload, actor_id=current_user.id)


@router.post("/learners")
def assign_learners(
    payload: LearnerAssignRequest,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return academic_service.assign_learners_to_batch(db, payload, actor_id=current_user.id)


@router.post("/transfer")
def transfer_learner(
    payload: LearnerTransferRequest,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return academic_service.transfer_learner_batch(db, payload, actor_id=current_user.id)


@router.get("/history", dependencies=[Depends(require_roles("admin"))])
def assignment_history(
    batch_id: Optional[int] = None,
    learner_id: Optional[int] = None,
    db: Session = Depends(get_db),
):
    return academic_service.list_assignment_history(db, batch_id=batch_id, learner_id=learner_id)
