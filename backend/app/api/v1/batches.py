"""Course and Batch management routes."""
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.dependencies.auth import get_current_user, require_roles
from app.models.user import User
from app.schemas.academic import BatchCreate, BatchStatusUpdate, BatchUpdate, CourseCreate
from app.services import academic_service

router = APIRouter(tags=["Batches & Courses"])


@router.get("/courses")
def list_courses(
    current_user: User = Depends(require_roles("admin", "trainer")),
    db: Session = Depends(get_db),
):
    return {"items": academic_service.list_courses(db)}


@router.post("/courses", status_code=201)
def create_course(
    payload: CourseCreate,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return academic_service.create_course(db, payload, actor_id=current_user.id)


@router.get("/batches")
def list_batches(
    search: Optional[str] = None,
    status: Optional[str] = None,
    course_id: Optional[int] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    current_user: User = Depends(require_roles("admin", "trainer")),
    db: Session = Depends(get_db),
):
    return academic_service.list_batches(
        db, current_user, search=search, status=status, course_id=course_id, page=page, page_size=page_size
    )


@router.post("/batches", status_code=201)
def create_batch(
    payload: BatchCreate,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return academic_service.create_batch(db, payload, actor_id=current_user.id)


@router.get("/batches/{batch_id}")
def get_batch(
    batch_id: int,
    current_user: User = Depends(require_roles("admin", "trainer")),
    db: Session = Depends(get_db),
):
    return academic_service.get_batch_detail(db, current_user, batch_id)


@router.put("/batches/{batch_id}")
def update_batch(
    batch_id: int,
    payload: BatchUpdate,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return academic_service.update_batch(db, batch_id, payload, actor_id=current_user.id)


@router.patch("/batches/{batch_id}/status")
def change_batch_status(
    batch_id: int,
    payload: BatchStatusUpdate,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return academic_service.change_batch_status(db, batch_id, payload.status, actor_id=current_user.id)
