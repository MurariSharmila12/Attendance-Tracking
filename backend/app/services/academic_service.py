"""Academic management service: Courses, Batches, Trainers, Learners, Assignments, Transfers."""
from datetime import date, timedelta
from typing import Any, Dict, List, Optional

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import ConflictError, ForbiddenError, NotFoundError, ValidationDomainError
from app.core.security import hash_password
from app.core.timezone import today_ist, utc_now
from app.models.academic import Batch, Course, Learner, LearnerBatch, Trainer, TrainerBatch
from app.models.rbac import Role
from app.models.user import RefreshToken, User
from app.schemas.academic import (
    BatchCreate,
    BatchUpdate,
    CourseCreate,
    LearnerAssignRequest,
    LearnerCreate,
    LearnerTransferRequest,
    LearnerUpdate,
    TrainerAssignRequest,
    TrainerCreate,
    TrainerUpdate,
)
from app.services.attendance_calc_service import compute_learner_metrics_for_period, aggregate_metrics
from app.services.notification_service import notify_users
from app.services.settings_service import get_settings_dict, log_activity


def _next_code(db: Session, model_cls: Any, code_col: Any, prefix: str, width: int = 4) -> str:
    count = db.scalar(select(func.count()).select_from(model_cls)) or 0
    seq = count + 1
    while True:
        candidate = f"{prefix}{seq:0{width}d}"
        exists = db.scalar(select(model_cls.id).where(code_col == candidate))
        if not exists:
            return candidate
        seq += 1


def _unique_username(db: Session, base: str) -> str:
    clean = "".join(ch for ch in base.lower() if ch.isalnum() or ch in {".", "_"})[:80] or "user"
    candidate = clean
    idx = 1
    while db.scalar(select(User.id).where(User.username == candidate)):
        candidate = f"{clean}{idx}"
        idx += 1
    return candidate


# -------------------- COURSES --------------------
def list_courses(db: Session) -> list[dict]:
    courses = db.scalars(select(Course).order_by(Course.name.asc())).all()
    return [
        {
            "id": c.id,
            "code": c.code,
            "name": c.name,
            "description": c.description,
            "duration_weeks": c.duration_weeks,
            "is_active": c.is_active,
        }
        for c in courses
    ]


def create_course(db: Session, payload: CourseCreate, actor_id: int) -> dict:
    if db.scalar(select(Course.id).where(or_(Course.code == payload.code, Course.name == payload.name))):
        raise ConflictError("Course with this code or name already exists")
    course = Course(
        code=payload.code.strip().upper(),
        name=payload.name.strip(),
        description=payload.description,
        duration_weeks=payload.duration_weeks,
        is_active=True,
    )
    db.add(course)
    db.flush()
    log_activity(db, actor_id, "COURSE_CREATED", "course", course.id, f"Created course {course.name}")
    db.commit()
    return {
        "id": course.id,
        "code": course.code,
        "name": course.name,
        "description": course.description,
        "duration_weeks": course.duration_weeks,
        "is_active": course.is_active,
    }


# -------------------- BATCHES --------------------
def _serialize_batch(db: Session, b: Batch) -> dict:
    trainer_rows = db.execute(
        select(Trainer, User)
        .join(TrainerBatch, Trainer.id == TrainerBatch.trainer_id)
        .join(User, Trainer.user_id == User.id)
        .where(TrainerBatch.batch_id == b.id, TrainerBatch.is_active.is_(True))
    ).all()
    learner_count = db.scalar(
        select(func.count(LearnerBatch.id))
        .join(Learner, LearnerBatch.learner_id == Learner.id)
        .where(
            LearnerBatch.batch_id == b.id,
            LearnerBatch.is_active.is_(True),
            Learner.status == "active",
        )
    ) or 0
    return {
        "id": b.id,
        "batch_code": b.batch_code,
        "name": b.name,
        "course_id": b.course_id,
        "course_name": b.course.name if b.course else "",
        "start_date": b.start_date,
        "end_date": b.end_date,
        "status": b.status,
        "description": b.description,
        "total_learners": learner_count,
        "assigned_trainers": [
            {
                "trainer_id": t.id,
                "trainer_code": t.trainer_code,
                "full_name": u.full_name,
                "email": u.email,
            }
            for t, u in trainer_rows
        ],
        "created_at": b.created_at,
        "updated_at": b.updated_at,
    }


def list_batches(
    db: Session,
    user: User,
    search: Optional[str] = None,
    status: Optional[str] = None,
    course_id: Optional[int] = None,
    page: int = 1,
    page_size: int = 20,
) -> dict:
    stmt = select(Batch).options(joinedload(Batch.course))
    if user.role.name == "trainer":
        if not user.trainer_profile:
            return {"items": [], "total": 0, "page": page, "page_size": page_size}
        assigned_ids = db.scalars(
            select(TrainerBatch.batch_id).where(
                TrainerBatch.trainer_id == user.trainer_profile.id,
                TrainerBatch.is_active.is_(True),
            )
        ).all()
        if not assigned_ids:
            return {"items": [], "total": 0, "page": page, "page_size": page_size}
        stmt = stmt.where(Batch.id.in_(assigned_ids))
    elif user.role.name == "learner":
        raise ForbiddenError("Learners cannot list academy batches")

    if status:
        stmt = stmt.where(Batch.status == status)
    if course_id:
        stmt = stmt.where(Batch.course_id == course_id)
    if search:
        like = f"%{search.strip()}%"
        stmt = stmt.where(or_(Batch.name.ilike(like), Batch.batch_code.ilike(like)))

    all_rows = db.scalars(stmt.order_by(Batch.created_at.desc())).unique().all()
    total = len(all_rows)
    start = (page - 1) * page_size
    paged = all_rows[start : start + page_size]
    return {
        "items": [_serialize_batch(db, b) for b in paged],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


def get_batch_detail(db: Session, user: User, batch_id: int) -> dict:
    batch = db.scalar(select(Batch).options(joinedload(Batch.course)).where(Batch.id == batch_id))
    if not batch:
        raise NotFoundError("Batch not found")
    if user.role.name == "trainer":
        if not user.trainer_profile or not db.scalar(
            select(TrainerBatch.id).where(
                TrainerBatch.trainer_id == user.trainer_profile.id,
                TrainerBatch.batch_id == batch_id,
                TrainerBatch.is_active.is_(True),
            )
        ):
            raise ForbiddenError("You are not assigned to this batch")
    elif user.role.name == "learner":
        raise ForbiddenError("Learners cannot view batch details")

    data = _serialize_batch(db, batch)
    enrollments = db.execute(
        select(LearnerBatch, Learner, User)
        .join(Learner, LearnerBatch.learner_id == Learner.id)
        .join(User, Learner.user_id == User.id)
        .where(LearnerBatch.batch_id == batch_id, LearnerBatch.is_active.is_(True))
        .order_by(User.full_name.asc())
    ).all()

    today = today_ist()
    learner_list = []
    metrics_list = []
    for enr, lrn, usr in enrollments:
        m = compute_learner_metrics_for_period(
            db, lrn.id, max(batch.start_date, enr.assigned_from), min(batch.end_date, today), batch_id=batch.id
        )
        metrics_list.append(m)
        learner_list.append(
            {
                "learner_id": lrn.id,
                "learner_code": lrn.learner_code,
                "full_name": usr.full_name,
                "email": usr.email,
                "mobile_number": usr.mobile_number,
                "status": lrn.status,
                "assigned_from": enr.assigned_from,
                "attendance_percentage": m.attendance_percentage,
                "percentage_display": m.to_dict()["percentage_display"],
            }
        )

    app_settings = get_settings_dict(db)
    summary = aggregate_metrics(
        metrics_list, late_counts_as_attended=bool(app_settings.get("late_counts_as_attended", True))
    )
    data["learners"] = learner_list
    data["attendance_summary"] = summary.to_dict()
    return data


def create_batch(db: Session, payload: BatchCreate, actor_id: int) -> dict:
    course = db.get(Course, payload.course_id)
    if not course:
        raise NotFoundError("Selected course not found")
    if db.scalar(select(Batch.id).where(Batch.name == payload.name.strip())):
        raise ConflictError("A batch with this name already exists")

    code = _next_code(db, Batch, Batch.batch_code, "BAT", width=3)
    batch = Batch(
        batch_code=code,
        name=payload.name.strip(),
        course_id=payload.course_id,
        start_date=payload.start_date,
        end_date=payload.end_date,
        status=payload.status,
        description=payload.description,
    )
    db.add(batch)
    db.flush()

    if payload.trainer_ids:
        assign_trainers_to_batch(
            db,
            TrainerAssignRequest(batch_id=batch.id, trainer_ids=payload.trainer_ids, replace_existing=False),
            actor_id=actor_id,
            commit=False,
        )

    log_activity(db, actor_id, "BATCH_CREATED", "batch", batch.id, f"Created batch {batch.name}")
    db.commit()
    batch = db.scalar(select(Batch).options(joinedload(Batch.course)).where(Batch.id == batch.id))
    return _serialize_batch(db, batch)


def update_batch(db: Session, batch_id: int, payload: BatchUpdate, actor_id: int) -> dict:
    batch = db.get(Batch, batch_id)
    if not batch:
        raise NotFoundError("Batch not found")

    new_start = payload.start_date or batch.start_date
    new_end = payload.end_date or batch.end_date
    if new_end < new_start:
        raise ValidationDomainError("End date must be on or after start date")

    if payload.name and payload.name.strip() != batch.name:
        if db.scalar(select(Batch.id).where(Batch.name == payload.name.strip(), Batch.id != batch_id)):
            raise ConflictError("Batch name already exists")
        batch.name = payload.name.strip()
    if payload.course_id is not None:
        if not db.get(Course, payload.course_id):
            raise NotFoundError("Course not found")
        batch.course_id = payload.course_id
    batch.start_date = new_start
    batch.end_date = new_end
    if payload.status is not None:
        batch.status = payload.status
    if payload.description is not None:
        batch.description = payload.description

    log_activity(db, actor_id, "BATCH_UPDATED", "batch", batch.id, f"Updated batch {batch.name}")
    db.commit()
    batch = db.scalar(select(Batch).options(joinedload(Batch.course)).where(Batch.id == batch.id))
    return _serialize_batch(db, batch)


def change_batch_status(db: Session, batch_id: int, status: str, actor_id: int) -> dict:
    batch = db.get(Batch, batch_id)
    if not batch:
        raise NotFoundError("Batch not found")
    batch.status = status
    log_activity(db, actor_id, "BATCH_STATUS_CHANGED", "batch", batch.id, f"Set batch {batch.name} status to {status}")
    db.commit()
    batch = db.scalar(select(Batch).options(joinedload(Batch.course)).where(Batch.id == batch.id))
    return _serialize_batch(db, batch)


# -------------------- TRAINERS --------------------
def _serialize_trainer(db: Session, t: Trainer) -> dict:
    batch_rows = db.execute(
        select(Batch)
        .join(TrainerBatch, Batch.id == TrainerBatch.batch_id)
        .where(TrainerBatch.trainer_id == t.id, TrainerBatch.is_active.is_(True))
    ).scalars().all()
    batch_ids = [b.id for b in batch_rows]
    learner_count = 0
    if batch_ids:
        learner_count = db.scalar(
            select(func.count(LearnerBatch.id))
            .join(Learner, LearnerBatch.learner_id == Learner.id)
            .where(
                LearnerBatch.batch_id.in_(batch_ids),
                LearnerBatch.is_active.is_(True),
                Learner.status == "active",
            )
        ) or 0
    return {
        "id": t.id,
        "user_id": t.user_id,
        "trainer_code": t.trainer_code,
        "full_name": t.user.full_name,
        "email": t.user.email,
        "username": t.user.username,
        "mobile_number": t.user.mobile_number,
        "specialization": t.specialization,
        "joining_date": t.joining_date,
        "status": t.status,
        "assigned_batches": [
            {"batch_id": b.id, "batch_code": b.batch_code, "name": b.name, "status": b.status}
            for b in batch_rows
        ],
        "learner_count": learner_count,
        "created_at": t.created_at,
    }


def list_trainers(
    db: Session,
    search: Optional[str] = None,
    status: Optional[str] = None,
    batch_id: Optional[int] = None,
    page: int = 1,
    page_size: int = 20,
) -> dict:
    stmt = (
        select(Trainer)
        .join(User, Trainer.user_id == User.id)
        .options(joinedload(Trainer.user))
        .where(Trainer.deleted_at.is_(None))
    )
    if status:
        stmt = stmt.where(Trainer.status == status)
    if batch_id:
        stmt = stmt.join(TrainerBatch, Trainer.id == TrainerBatch.trainer_id).where(
            TrainerBatch.batch_id == batch_id, TrainerBatch.is_active.is_(True)
        )
    if search:
        like = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                User.full_name.ilike(like),
                User.email.ilike(like),
                Trainer.trainer_code.ilike(like),
            )
        )
    rows = db.scalars(stmt.order_by(Trainer.created_at.desc())).unique().all()
    total = len(rows)
    start = (page - 1) * page_size
    paged = rows[start : start + page_size]
    return {
        "items": [_serialize_trainer(db, t) for t in paged],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


def create_trainer(db: Session, payload: TrainerCreate, actor_id: int) -> dict:
    email = payload.email.strip().lower()
    if db.scalar(select(User.id).where(User.email == email)):
        raise ConflictError("An account with this email already exists")

    username = (
        payload.username.strip().lower()
        if payload.username
        else _unique_username(db, email.split("@")[0])
    )
    if db.scalar(select(User.id).where(User.username == username)):
        raise ConflictError("An account with this username already exists")

    trainer_role = db.scalar(select(Role).where(Role.name == "trainer"))
    if not trainer_role:
        raise NotFoundError("Trainer role is not configured")

    user = User(
        email=email,
        username=username,
        password_hash=hash_password(payload.password),
        role_id=trainer_role.id,
        full_name=payload.full_name.strip(),
        mobile_number=payload.mobile_number.strip() if payload.mobile_number else None,
        status="active",
    )
    db.add(user)
    db.flush()

    trainer = Trainer(
        trainer_code=_next_code(db, Trainer, Trainer.trainer_code, "TRN", width=3),
        user_id=user.id,
        specialization=payload.specialization,
        joining_date=payload.joining_date,
        status="active",
    )
    db.add(trainer)
    db.flush()

    for bid in payload.batch_ids:
        assign_trainers_to_batch(
            db,
            TrainerAssignRequest(batch_id=bid, trainer_ids=[trainer.id], replace_existing=False),
            actor_id=actor_id,
            commit=False,
        )

    log_activity(db, actor_id, "TRAINER_CREATED", "trainer", trainer.id, f"Added trainer {user.full_name} ({trainer.trainer_code})")
    notify_users(
        db,
        [user.id],
        "Welcome to Calibo AI Academy",
        f"Your Trainer account ({trainer.trainer_code}) has been created.",
        "ACCOUNT_CREATED",
        "trainer",
        trainer.id,
        "/trainer/dashboard",
    )
    db.commit()
    trainer = db.scalar(select(Trainer).options(joinedload(Trainer.user)).where(Trainer.id == trainer.id))
    return _serialize_trainer(db, trainer)


def update_trainer(db: Session, trainer_id: int, payload: TrainerUpdate, actor_id: int) -> dict:
    trainer = db.scalar(select(Trainer).options(joinedload(Trainer.user)).where(Trainer.id == trainer_id))
    if not trainer:
        raise NotFoundError("Trainer not found")
    if payload.email and payload.email.strip().lower() != trainer.user.email:
        new_email = payload.email.strip().lower()
        if db.scalar(select(User.id).where(User.email == new_email, User.id != trainer.user_id)):
            raise ConflictError("Email is already in use")
        trainer.user.email = new_email
    if payload.full_name:
        trainer.user.full_name = payload.full_name.strip()
    if payload.mobile_number is not None:
        trainer.user.mobile_number = payload.mobile_number.strip() or None
    if payload.specialization is not None:
        trainer.specialization = payload.specialization.strip() or None
    if payload.joining_date is not None:
        trainer.joining_date = payload.joining_date
    if payload.status is not None:
        trainer.status = payload.status
        trainer.user.status = payload.status

    log_activity(db, actor_id, "TRAINER_UPDATED", "trainer", trainer.id, f"Updated trainer {trainer.user.full_name}")
    db.commit()
    return _serialize_trainer(db, trainer)


def set_trainer_status(db: Session, trainer_id: int, status: str, actor_id: int) -> dict:
    trainer = db.scalar(
        select(Trainer)
        .options(joinedload(Trainer.user))
        .where(Trainer.id == trainer_id, Trainer.deleted_at.is_(None))
    )
    if not trainer:
        raise NotFoundError("Trainer not found")
    trainer.status = status
    trainer.user.status = status
    log_activity(db, actor_id, "TRAINER_STATUS", "trainer", trainer.id, f"Changed trainer {trainer.trainer_code} status to {status}")
    db.commit()
    return _serialize_trainer(db, trainer)


def delete_trainer(db: Session, trainer_id: int, actor_id: int) -> dict:
    """Soft-delete (deactivate) a trainer safely, unassigning active batches while preserving all historical records."""
    trainer = db.scalar(
        select(Trainer)
        .options(joinedload(Trainer.user))
        .where(Trainer.id == trainer_id)
        .with_for_update()
    )
    if not trainer:
        raise NotFoundError("Trainer not found")
    if trainer.deleted_at is not None:
        raise ConflictError("Trainer has already been deleted")

    today = today_ist()
    active_assignments = db.scalars(
        select(TrainerBatch)
        .where(TrainerBatch.trainer_id == trainer.id, TrainerBatch.is_active.is_(True))
        .with_for_update()
    ).all()
    unassigned_count = 0
    for tb in active_assignments:
        tb.is_active = False
        tb.assigned_to = today
        unassigned_count += 1

    trainer.status = "inactive"
    trainer.user.status = "inactive"
    now_utc = utc_now()
    trainer.deleted_at = now_utc
    active_tokens = db.scalars(
        select(RefreshToken).where(
            RefreshToken.user_id == trainer.user_id,
            RefreshToken.revoked_at.is_(None),
        )
    ).all()
    for tok in active_tokens:
        tok.revoked_at = now_utc

    log_activity(
        db,
        actor_id,
        "TRAINER_DELETED",
        "trainer",
        trainer.id,
        f"Soft-deleted trainer {trainer.trainer_code} ({trainer.user.full_name}); unassigned {unassigned_count} active batch(es)",
    )
    db.commit()
    return {
        "id": trainer.id,
        "trainer_code": trainer.trainer_code,
        "status": "inactive",
        "unassigned_batches": unassigned_count,
        "message": "Trainer deleted successfully. Historical attendance and batch records were preserved.",
    }


# -------------------- LEARNERS --------------------
def _serialize_learner(db: Session, lrn: Learner) -> dict:
    active_enr = db.scalar(
        select(LearnerBatch).where(LearnerBatch.learner_id == lrn.id, LearnerBatch.is_active.is_(True))
    )
    active_batch = db.get(Batch, active_enr.batch_id) if active_enr else None
    return {
        "id": lrn.id,
        "user_id": lrn.user_id,
        "learner_code": lrn.learner_code,
        "full_name": lrn.user.full_name,
        "email": lrn.user.email,
        "username": lrn.user.username,
        "mobile_number": lrn.user.mobile_number,
        "course_id": lrn.course_id,
        "course_name": lrn.course.name if lrn.course else "",
        "joining_date": lrn.joining_date,
        "status": lrn.status,
        "active_batch_id": active_batch.id if active_batch else None,
        "active_batch_name": active_batch.name if active_batch else None,
        "active_batch_code": active_batch.batch_code if active_batch else None,
        "assigned_from": active_enr.assigned_from if active_enr else None,
        "created_at": lrn.created_at,
    }


def list_learners(
    db: Session,
    user: User,
    search: Optional[str] = None,
    batch_id: Optional[int] = None,
    course_id: Optional[int] = None,
    status: Optional[str] = None,
    page: int = 1,
    page_size: int = 20,
) -> dict:
    stmt = (
        select(Learner)
        .join(User, Learner.user_id == User.id)
        .options(joinedload(Learner.user), joinedload(Learner.course))
    )
    if user.role.name == "trainer":
        if not user.trainer_profile:
            return {"items": [], "total": 0, "page": page, "page_size": page_size}
        assigned_batch_ids = db.scalars(
            select(TrainerBatch.batch_id).where(
                TrainerBatch.trainer_id == user.trainer_profile.id,
                TrainerBatch.is_active.is_(True),
            )
        ).all()
        if not assigned_batch_ids:
            return {"items": [], "total": 0, "page": page, "page_size": page_size}
        if batch_id and batch_id not in assigned_batch_ids:
            raise ForbiddenError("You are not assigned to the requested batch")
        target_batches = [batch_id] if batch_id else assigned_batch_ids
        stmt = stmt.join(LearnerBatch, Learner.id == LearnerBatch.learner_id).where(
            LearnerBatch.batch_id.in_(target_batches),
            LearnerBatch.is_active.is_(True),
        )
    elif user.role.name == "learner":
        raise ForbiddenError("Learners cannot browse other learners")
    elif batch_id:
        stmt = stmt.join(LearnerBatch, Learner.id == LearnerBatch.learner_id).where(
            LearnerBatch.batch_id == batch_id,
            LearnerBatch.is_active.is_(True),
        )

    if course_id:
        stmt = stmt.where(Learner.course_id == course_id)
    if status:
        stmt = stmt.where(Learner.status == status)
    if search:
        like = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                User.full_name.ilike(like),
                User.email.ilike(like),
                Learner.learner_code.ilike(like),
            )
        )

    rows = db.scalars(stmt.order_by(Learner.created_at.desc())).unique().all()
    total = len(rows)
    start = (page - 1) * page_size
    paged = rows[start : start + page_size]
    return {
        "items": [_serialize_learner(db, lrn) for lrn in paged],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


def get_learner_detail(db: Session, user: User, learner_id: int) -> dict:
    lrn = db.scalar(
        select(Learner)
        .options(joinedload(Learner.user), joinedload(Learner.course))
        .where(Learner.id == learner_id)
    )
    if not lrn:
        raise NotFoundError("Learner not found")

    if user.role.name == "learner":
        if not user.learner_profile or user.learner_profile.id != learner_id:
            raise ForbiddenError("You can only view your own profile")
    elif user.role.name == "trainer":
        if not user.trainer_profile:
            raise ForbiddenError("Trainer access required")
        allowed = db.scalar(
            select(LearnerBatch.id)
            .join(TrainerBatch, LearnerBatch.batch_id == TrainerBatch.batch_id)
            .where(
                LearnerBatch.learner_id == learner_id,
                LearnerBatch.is_active.is_(True),
                TrainerBatch.trainer_id == user.trainer_profile.id,
                TrainerBatch.is_active.is_(True),
            )
        )
        if not allowed:
            raise ForbiddenError("You can only view learners in your assigned batches")

    data = _serialize_learner(db, lrn)
    history = db.execute(
        select(LearnerBatch, Batch)
        .join(Batch, LearnerBatch.batch_id == Batch.id)
        .where(LearnerBatch.learner_id == learner_id)
        .order_by(LearnerBatch.assigned_from.desc())
    ).all()
    data["batch_history"] = [
        {
            "id": enr.id,
            "batch_id": b.id,
            "batch_code": b.batch_code,
            "batch_name": b.name,
            "assigned_from": enr.assigned_from,
            "assigned_to": enr.assigned_to,
            "is_active": enr.is_active,
            "transfer_reason": enr.transfer_reason,
        }
        for enr, b in history
    ]
    overall = compute_learner_metrics_for_period(db, learner_id, lrn.joining_date, today_ist())
    data["attendance_summary"] = overall.to_dict()
    return data


def create_learner(db: Session, payload: LearnerCreate, actor_id: int) -> dict:
    email = payload.email.strip().lower()
    if db.scalar(select(User.id).where(User.email == email)):
        raise ConflictError("An account with this email already exists")
    if not db.get(Course, payload.course_id):
        raise NotFoundError("Course not found")

    username = (
        payload.username.strip().lower()
        if payload.username
        else _unique_username(db, email.split("@")[0])
    )
    if db.scalar(select(User.id).where(User.username == username)):
        raise ConflictError("Username already exists")

    learner_role = db.scalar(select(Role).where(Role.name == "learner"))
    if not learner_role:
        raise NotFoundError("Learner role is not configured")

    user = User(
        email=email,
        username=username,
        password_hash=hash_password(payload.password),
        role_id=learner_role.id,
        full_name=payload.full_name.strip(),
        mobile_number=payload.mobile_number.strip() if payload.mobile_number else None,
        status="active",
    )
    db.add(user)
    db.flush()

    lrn = Learner(
        learner_code=_next_code(db, Learner, Learner.learner_code, "LRN", width=4),
        user_id=user.id,
        course_id=payload.course_id,
        joining_date=payload.joining_date,
        status="active",
    )
    db.add(lrn)
    db.flush()

    if payload.batch_id is not None:
        batch = db.get(Batch, payload.batch_id)
        if not batch or batch.status != "active":
            raise ValidationDomainError("Selected batch must exist and be active")
        eff_from = max(payload.joining_date, batch.start_date)
        db.add(
            LearnerBatch(
                learner_id=lrn.id,
                batch_id=batch.id,
                assigned_from=eff_from,
                is_active=True,
                active_flag=1,
                assigned_by=actor_id,
            )
        )

    log_activity(db, actor_id, "LEARNER_CREATED", "learner", lrn.id, f"Registered learner {user.full_name} ({lrn.learner_code})")
    notify_users(
        db,
        [user.id],
        "Welcome to Calibo AI Academy",
        f"Your Learner account ({lrn.learner_code}) is ready.",
        "ACCOUNT_CREATED",
        "learner",
        lrn.id,
        "/learner/dashboard",
    )
    db.commit()
    lrn = db.scalar(
        select(Learner).options(joinedload(Learner.user), joinedload(Learner.course)).where(Learner.id == lrn.id)
    )
    return _serialize_learner(db, lrn)


def update_learner(db: Session, learner_id: int, payload: LearnerUpdate, actor_id: int) -> dict:
    lrn = db.scalar(
        select(Learner).options(joinedload(Learner.user), joinedload(Learner.course)).where(Learner.id == learner_id)
    )
    if not lrn:
        raise NotFoundError("Learner not found")
    if payload.email and payload.email.strip().lower() != lrn.user.email:
        new_email = payload.email.strip().lower()
        if db.scalar(select(User.id).where(User.email == new_email, User.id != lrn.user_id)):
            raise ConflictError("Email is already in use")
        lrn.user.email = new_email
    if payload.full_name:
        lrn.user.full_name = payload.full_name.strip()
    if payload.mobile_number is not None:
        lrn.user.mobile_number = payload.mobile_number.strip() or None
    if payload.course_id is not None:
        if not db.get(Course, payload.course_id):
            raise NotFoundError("Course not found")
        lrn.course_id = payload.course_id
    if payload.joining_date is not None:
        lrn.joining_date = payload.joining_date
    if payload.status is not None:
        lrn.status = payload.status
        lrn.user.status = payload.status

    log_activity(db, actor_id, "LEARNER_UPDATED", "learner", lrn.id, f"Updated learner {lrn.user.full_name}")
    db.commit()
    return _serialize_learner(db, lrn)


def set_learner_status(db: Session, learner_id: int, status: str, actor_id: int) -> dict:
    lrn = db.scalar(
        select(Learner).options(joinedload(Learner.user), joinedload(Learner.course)).where(Learner.id == learner_id)
    )
    if not lrn:
        raise NotFoundError("Learner not found")
    lrn.status = status
    lrn.user.status = status
    log_activity(db, actor_id, "LEARNER_STATUS", "learner", lrn.id, f"Changed learner {lrn.learner_code} status to {status}")
    db.commit()
    return _serialize_learner(db, lrn)


# -------------------- ASSIGNMENTS & BATCH TRANSFERS --------------------
def assign_trainers_to_batch(
    db: Session,
    payload: TrainerAssignRequest,
    actor_id: int,
    commit: bool = True,
) -> dict:
    batch = db.get(Batch, payload.batch_id)
    if not batch:
        raise NotFoundError("Batch not found")

    app_settings = get_settings_dict(db)
    allow_multi = bool(app_settings.get("allow_multiple_trainers_per_batch", True))
    unique_ids = list(dict.fromkeys(payload.trainer_ids))
    if not allow_multi and len(unique_ids) > 1:
        raise ValidationDomainError("Multiple trainers per batch is currently disabled in Admin Settings")

    eff_date = payload.assigned_from or today_ist()
    current_active = db.scalars(
        select(TrainerBatch).where(TrainerBatch.batch_id == batch.id, TrainerBatch.is_active.is_(True))
    ).all()

    if payload.replace_existing:
        for row in current_active:
            if row.trainer_id not in unique_ids:
                row.is_active = False
                row.active_flag = None
                row.assigned_to = eff_date - timedelta(days=1)
    elif not allow_multi:
        other_active = [r for r in current_active if r.trainer_id not in unique_ids]
        if other_active:
            raise ValidationDomainError(
                "This batch already has an assigned trainer and multiple trainers per batch is disabled."
            )

    assigned_user_ids = []
    for tid in unique_ids:
        tr = db.get(Trainer, tid)
        if not tr or tr.status != "active":
            raise ValidationDomainError(f"Trainer ID {tid} not found or inactive")
        existing = db.scalar(
            select(TrainerBatch).where(
                TrainerBatch.trainer_id == tid,
                TrainerBatch.batch_id == batch.id,
                TrainerBatch.is_active.is_(True),
            )
        )
        if not existing:
            db.add(
                TrainerBatch(
                    trainer_id=tid,
                    batch_id=batch.id,
                    assigned_from=eff_date,
                    is_active=True,
                    active_flag=1,
                    assigned_by=actor_id,
                )
            )
            assigned_user_ids.append(tr.user_id)

    if assigned_user_ids:
        notify_users(
            db,
            assigned_user_ids,
            "Batch Assigned",
            f"You have been assigned to batch {batch.name} ({batch.batch_code}).",
            "BATCH_ASSIGNED",
            "batch",
            batch.id,
            "/trainer/batches",
        )
    log_activity(db, actor_id, "TRAINER_ASSIGNED", "batch", batch.id, f"Assigned {len(unique_ids)} trainer(s) to {batch.name}")
    if commit:
        db.commit()
    return {"batch_id": batch.id, "assigned_trainer_ids": unique_ids}


def unassign_trainer_from_batch(
    db: Session,
    trainer_id: int,
    batch_id: int,
    actor_id: int,
) -> dict:
    tr = db.scalar(select(Trainer).options(joinedload(Trainer.user)).where(Trainer.id == trainer_id))
    if not tr:
        raise NotFoundError("Trainer not found")
    batch = db.get(Batch, batch_id)
    if not batch:
        raise NotFoundError("Batch not found")

    assignment = db.scalar(
        select(TrainerBatch).where(
            TrainerBatch.trainer_id == trainer_id,
            TrainerBatch.batch_id == batch_id,
            TrainerBatch.is_active.is_(True),
        )
    )
    if not assignment:
        raise NotFoundError("Trainer is not currently assigned to this batch")

    assignment.is_active = False
    assignment.active_flag = None
    assignment.assigned_to = today_ist()

    notify_users(
        db,
        [tr.user_id],
        "Batch Unassigned",
        f"You have been unassigned from batch {batch.name} ({batch.batch_code}).",
        "BATCH_UNASSIGNED",
        "batch",
        batch.id,
        "/trainer/batches",
    )
    log_activity(
        db,
        actor_id,
        "TRAINER_UNASSIGNED",
        "batch",
        batch.id,
        f"Unassigned trainer {tr.trainer_code} ({tr.user.full_name}) from {batch.name} ({batch.batch_code})",
    )
    db.commit()
    return {
        "message": "Trainer unassigned from batch successfully",
        "trainer_id": trainer_id,
        "batch_id": batch_id,
    }


def assign_learners_to_batch(db: Session, payload: LearnerAssignRequest, actor_id: int) -> dict:
    batch = db.get(Batch, payload.batch_id)
    if not batch or batch.status != "active":
        raise ValidationDomainError("Target batch must exist and be active")

    eff_date = payload.assigned_from or today_ist()
    assigned_count = 0
    for lid in dict.fromkeys(payload.learner_ids):
        lrn = db.scalar(select(Learner).options(joinedload(Learner.user)).where(Learner.id == lid))
        if not lrn or lrn.status != "active":
            raise ValidationDomainError(f"Learner ID {lid} not found or inactive")
        active_enr = db.scalar(
            select(LearnerBatch).where(LearnerBatch.learner_id == lid, LearnerBatch.is_active.is_(True))
        )
        if active_enr:
            if active_enr.batch_id == batch.id:
                continue
            raise ConflictError(
                f"Learner {lrn.user.full_name} ({lrn.learner_code}) is already enrolled in an active batch. Use Transfer Learner instead."
            )
        db.add(
            LearnerBatch(
                learner_id=lid,
                batch_id=batch.id,
                assigned_from=max(eff_date, batch.start_date),
                is_active=True,
                active_flag=1,
                assigned_by=actor_id,
            )
        )
        assigned_count += 1
        notify_users(
            db,
            [lrn.user_id],
            "Batch Assigned",
            f"You have been enrolled in batch {batch.name} ({batch.batch_code}).",
            "BATCH_ASSIGNED",
            "batch",
            batch.id,
            "/learner/dashboard",
        )

    log_activity(db, actor_id, "LEARNER_ASSIGNED", "batch", batch.id, f"Assigned {assigned_count} learner(s) to {batch.name}")
    db.commit()
    return {"batch_id": batch.id, "assigned_count": assigned_count}


def transfer_learner_batch(db: Session, payload: LearnerTransferRequest, actor_id: int) -> dict:
    """Atomically transfer a learner to a new batch while preserving all historical attendance & leaves."""
    lrn = db.scalar(select(Learner).options(joinedload(Learner.user)).where(Learner.id == payload.learner_id))
    if not lrn or lrn.status != "active":
        raise ValidationDomainError("Learner must exist and be active to transfer")

    target_batch = db.get(Batch, payload.target_batch_id)
    if not target_batch or target_batch.status != "active":
        raise ValidationDomainError("Target batch must exist and be active")

    current_enr = db.scalar(
        select(LearnerBatch)
        .where(LearnerBatch.learner_id == lrn.id, LearnerBatch.is_active.is_(True))
        .with_for_update()
    )
    if current_enr and current_enr.batch_id == target_batch.id:
        raise ValidationDomainError("Learner is already enrolled in the selected target batch")

    if current_enr:
        if payload.effective_date <= current_enr.assigned_from:
            raise ValidationDomainError("Transfer effective date must be after current enrollment start date")
        current_enr.is_active = False
        current_enr.active_flag = None
        current_enr.assigned_to = payload.effective_date - timedelta(days=1)
        db.flush()

    new_enr = LearnerBatch(
        learner_id=lrn.id,
        batch_id=target_batch.id,
        assigned_from=payload.effective_date,
        is_active=True,
        active_flag=1,
        transfer_reason=payload.reason.strip(),
        assigned_by=actor_id,
    )
    db.add(new_enr)
    log_activity(
        db,
        actor_id,
        "LEARNER_TRANSFERRED",
        "learner",
        lrn.id,
        f"Transferred {lrn.user.full_name} ({lrn.learner_code}) to {target_batch.name}",
    )
    notify_users(
        db,
        [lrn.user_id],
        "Batch Transfer Completed",
        f"You have been transferred to {target_batch.name} effective {payload.effective_date.isoformat()}.",
        "BATCH_TRANSFERRED",
        "batch",
        target_batch.id,
        "/learner/dashboard",
    )
    db.commit()
    return _serialize_learner(db, lrn)


def list_assignment_history(db: Session, batch_id: Optional[int] = None, learner_id: Optional[int] = None) -> dict:
    l_stmt = (
        select(LearnerBatch, Learner, User, Batch)
        .join(Learner, LearnerBatch.learner_id == Learner.id)
        .join(User, Learner.user_id == User.id)
        .join(Batch, LearnerBatch.batch_id == Batch.id)
        .order_by(LearnerBatch.assigned_from.desc(), LearnerBatch.id.desc())
    )
    if batch_id:
        l_stmt = l_stmt.where(LearnerBatch.batch_id == batch_id)
    if learner_id:
        l_stmt = l_stmt.where(LearnerBatch.learner_id == learner_id)
    learner_rows = db.execute(l_stmt.limit(100)).all()

    t_stmt = (
        select(TrainerBatch, Trainer, User, Batch)
        .join(Trainer, TrainerBatch.trainer_id == Trainer.id)
        .join(User, Trainer.user_id == User.id)
        .join(Batch, TrainerBatch.batch_id == Batch.id)
        .order_by(TrainerBatch.assigned_from.desc(), TrainerBatch.id.desc())
    )
    if batch_id:
        t_stmt = t_stmt.where(TrainerBatch.batch_id == batch_id)
    trainer_rows = db.execute(t_stmt.limit(100)).all()

    return {
        "learner_assignments": [
            {
                "id": enr.id,
                "learner_id": lrn.id,
                "learner_code": lrn.learner_code,
                "learner_name": usr.full_name,
                "batch_id": b.id,
                "batch_name": b.name,
                "assigned_from": enr.assigned_from,
                "assigned_to": enr.assigned_to,
                "is_active": enr.is_active,
                "transfer_reason": enr.transfer_reason,
            }
            for enr, lrn, usr, b in learner_rows
        ],
        "trainer_assignments": [
            {
                "id": tb.id,
                "trainer_id": tr.id,
                "trainer_code": tr.trainer_code,
                "trainer_name": usr.full_name,
                "batch_id": b.id,
                "batch_name": b.name,
                "assigned_from": tb.assigned_from,
                "assigned_to": tb.assigned_to,
                "is_active": tb.is_active,
            }
            for tb, tr, usr, b in trainer_rows
        ],
    }
