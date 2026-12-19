"""Audit logs (attendance corrections + system activity logs) routes."""
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.dependencies.auth import require_roles
from app.models.academic import Batch, Learner
from app.models.attendance import AttendanceAuditLog
from app.models.system import ActivityLog
from app.models.user import User

router = APIRouter(prefix="/audit-logs", tags=["Audit Logs"])


@router.get("/attendance", dependencies=[Depends(require_roles("admin", "trainer"))])
def attendance_audit_logs(
    batch_id: Optional[int] = None,
    learner_id: Optional[int] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100),
    current_user: User = Depends(require_roles("admin", "trainer")),
    db: Session = Depends(get_db),
):
    from app.dependencies.auth import get_trainer_assigned_batch_ids

    stmt = (
        select(AttendanceAuditLog, Learner, User, Batch)
        .join(Learner, AttendanceAuditLog.learner_id == Learner.id)
        .join(User, Learner.user_id == User.id)
        .join(Batch, AttendanceAuditLog.batch_id == Batch.id)
    )
    if current_user.role.name == "trainer" and current_user.trainer_profile:
        assigned = get_trainer_assigned_batch_ids(db, current_user.trainer_profile)
        stmt = stmt.where(AttendanceAuditLog.batch_id.in_(assigned or [-1]))
    if batch_id:
        stmt = stmt.where(AttendanceAuditLog.batch_id == batch_id)
    if learner_id:
        stmt = stmt.where(AttendanceAuditLog.learner_id == learner_id)

    rows = db.execute(stmt.order_by(AttendanceAuditLog.corrected_at.desc())).all()
    total = len(rows)
    start = (page - 1) * page_size
    paged = rows[start : start + page_size]

    actor_ids = {log.corrected_by for log, _, _, _ in paged}
    actors = {
        u.id: u.full_name
        for u in db.scalars(select(User).where(User.id.in_(actor_ids or [-1]))).all()
    }

    return {
        "items": [
            {
                "id": log.id,
                "attendance_id": log.attendance_id,
                "learner_id": lrn.id,
                "learner_code": lrn.learner_code,
                "learner_name": usr.full_name,
                "batch_id": b.id,
                "batch_name": b.name,
                "attendance_date": log.attendance_date,
                "old_status": log.old_status,
                "new_status": log.new_status,
                "old_remarks": log.old_remarks,
                "new_remarks": log.new_remarks,
                "reason": log.reason,
                "corrected_by_name": actors.get(log.corrected_by, "Unknown"),
                "corrected_at": log.corrected_at,
            }
            for log, lrn, usr, b in paged
        ],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.get("/activity", dependencies=[Depends(require_roles("admin"))])
def system_activity_logs(
    action: Optional[str] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(30, ge=1, le=100),
    db: Session = Depends(get_db),
):
    stmt = select(ActivityLog, User).outerjoin(User, ActivityLog.actor_id == User.id)
    if action:
        stmt = stmt.where(ActivityLog.action == action)
    rows = db.execute(stmt.order_by(ActivityLog.created_at.desc())).all()
    total = len(rows)
    start = (page - 1) * page_size
    paged = rows[start : start + page_size]
    return {
        "items": [
            {
                "id": log.id,
                "action": log.action,
                "entity_type": log.entity_type,
                "entity_id": log.entity_id,
                "summary": log.summary,
                "actor_name": usr.full_name if usr else "System",
                "ip_address": log.ip_address,
                "created_at": log.created_at,
            }
            for log, usr in paged
        ],
        "total": total,
        "page": page,
        "page_size": page_size,
    }
