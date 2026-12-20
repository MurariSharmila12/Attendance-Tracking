"""Leave management API routes."""
from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.dependencies.auth import get_current_user, require_roles
from app.models.user import User
from app.schemas.attendance_leave import LeaveDecisionRequest
from app.services import leave_service

router = APIRouter(prefix="/leaves", tags=["Leave Management"])


@router.post("", status_code=201)
async def apply_leave(
    leave_type: str = Form(..., pattern="^(full_day|half_day)$"),
    from_date: date = Form(...),
    to_date: date = Form(...),
    reason: str = Form(..., min_length=3, max_length=1000),
    half_day_session: Optional[str] = Form(None),
    document: Optional[UploadFile] = File(None),
    current_user: User = Depends(require_roles("learner")),
    db: Session = Depends(get_db),
):
    return await leave_service.apply_for_leave(
        db=db,
        user=current_user,
        leave_type=leave_type,
        from_date=from_date,
        to_date=to_date,
        reason=reason,
        half_day_session=half_day_session,
        document=document,
    )


@router.get("")
def list_leaves(
    status: Optional[str] = None,
    leave_type: Optional[str] = None,
    batch_id: Optional[int] = None,
    learner_id: Optional[int] = None,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    search: Optional[str] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return leave_service.list_leaves(
        db,
        current_user,
        status=status,
        leave_type=leave_type,
        batch_id=batch_id,
        learner_id=learner_id,
        from_date=from_date,
        to_date=to_date,
        search=search,
        page=page,
        page_size=page_size,
    )


@router.get("/{leave_id}")
def get_leave(
    leave_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return leave_service.get_leave_detail(db, current_user, leave_id)


@router.post("/{leave_id}/approve")
def approve_leave(
    leave_id: int,
    payload: LeaveDecisionRequest | None = None,
    current_user: User = Depends(require_roles("admin", "trainer")),
    db: Session = Depends(get_db),
):
    return leave_service.decide_leave(
        db, current_user, leave_id, "approved", payload.remarks if payload else None
    )


@router.post("/{leave_id}/reject")
def reject_leave(
    leave_id: int,
    payload: LeaveDecisionRequest | None = None,
    current_user: User = Depends(require_roles("admin", "trainer")),
    db: Session = Depends(get_db),
):
    return leave_service.decide_leave(
        db, current_user, leave_id, "rejected", payload.remarks if payload else None
    )


@router.post("/{leave_id}/cancel")
def cancel_leave(
    leave_id: int,
    current_user: User = Depends(require_roles("learner")),
    db: Session = Depends(get_db),
):
    return leave_service.cancel_leave(db, current_user, leave_id)


@router.get("/{leave_id}/documents/{doc_id}")
def download_leave_document(
    leave_id: int,
    doc_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc, file_path = leave_service.get_authorized_document(db, current_user, leave_id, doc_id)
    return FileResponse(
        path=str(file_path),
        media_type=doc.mime_type,
        filename=doc.original_filename,
    )
