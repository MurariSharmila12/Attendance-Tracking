"""Academy settings and working-day configuration routes."""
import json

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.timezone import utc_now
from app.database.session import get_db
from app.dependencies.auth import get_current_user, require_roles
from app.models.calendar import WorkingDaySetting
from app.models.system import AcademySetting, ActivityLog
from app.models.user import User
from app.schemas.attendance_leave import SettingsUpdateRequest
from app.services.settings_service import (
    DEFAULT_ACADEMY_SETTINGS,
    DEFAULT_WORKING_DAYS,
    ensure_default_settings,
    get_settings_dict,
    log_activity,
)

router = APIRouter(prefix="/settings", tags=["Settings"])


@router.get("")
def get_settings(
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    data = get_settings_dict(db)
    wd_rows = db.scalars(select(WorkingDaySetting).order_by(WorkingDaySetting.day_of_week.asc())).all()
    if wd_rows:
        working_days = [
            {"day_of_week": r.day_of_week, "day_name": r.day_name, "is_working_day": r.is_working_day}
            for r in wd_rows
        ]
    else:
        working_days = [
            {"day_of_week": dow, "day_name": name, "is_working_day": is_w}
            for dow, (name, is_w) in DEFAULT_WORKING_DAYS.items()
        ]
    return {"settings": data, "working_days": working_days, "smtp_configured": False}


DEFAULT_USER_PREFERENCES = {
    "theme": "light",
    "density": "comfortable",
    "text_size": "standard",
    "sidebar_mode": "remember",
    "reduce_motion": False,
    "high_contrast": False,
    "accessible_chart_labels": True,
}


class UserPreferencesRequest(BaseModel):
    theme: str = Field("light", pattern="^(light|dark|system)$")
    density: str = Field("comfortable", pattern="^(comfortable|compact)$")
    text_size: str = Field("standard", pattern="^(standard|medium|large)$")
    sidebar_mode: str = Field("remember", pattern="^(expanded|collapsed|remember)$")
    reduce_motion: bool = False
    high_contrast: bool = False
    accessible_chart_labels: bool = True


@router.get("/user-preferences")
def get_user_preferences(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    key = f"user_pref:{current_user.id}"
    row = db.scalar(select(AcademySetting).where(AcademySetting.setting_key == key))
    prefs = dict(DEFAULT_USER_PREFERENCES)
    if row:
        try:
            prefs.update(json.loads(row.setting_value))
        except Exception:
            pass
    return {"preferences": prefs}


@router.put("/user-preferences")
def update_user_preferences(
    payload: UserPreferencesRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    key = f"user_pref:{current_user.id}"
    now = utc_now()
    serialized = json.dumps(payload.model_dump())
    row = db.scalar(select(AcademySetting).where(AcademySetting.setting_key == key))
    if row:
        row.setting_value = serialized
        row.updated_by = current_user.id
        row.updated_at = now
    else:
        db.add(
            AcademySetting(
                setting_key=key,
                setting_value=serialized,
                value_type="json",
                description="Per-user UI appearance and accessibility preferences",
                updated_by=current_user.id,
                updated_at=now,
            )
        )
    db.commit()
    return {"preferences": payload.model_dump()}


class ResetSectionRequest(BaseModel):
    keys: list[str] = Field(..., min_length=1)
    section_name: str = Field("General", max_length=60)


@router.post("/reset-defaults", dependencies=[Depends(require_roles("admin"))])
def reset_section_defaults(
    payload: ResetSectionRequest,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    now = utc_now()
    reset_keys = {}
    for key in payload.keys:
        if key not in DEFAULT_ACADEMY_SETTINGS:
            continue
        default_val, val_type, _ = DEFAULT_ACADEMY_SETTINGS[key]
        row = db.scalar(select(AcademySetting).where(AcademySetting.setting_key == key))
        if row:
            if row.setting_value != default_val:
                reset_keys[key] = {"old": row.setting_value, "new": default_val}
                row.setting_value = default_val
                row.updated_by = current_user.id
                row.updated_at = now
        else:
            db.add(
                AcademySetting(
                    setting_key=key,
                    setting_value=default_val,
                    value_type=val_type,
                    updated_by=current_user.id,
                    updated_at=now,
                )
            )
    if reset_keys:
        log_activity(
            db,
            current_user.id,
            "SETTINGS_RESET_DEFAULTS",
            "academy_settings",
            None,
            f"Restored defaults for {payload.section_name} ({len(reset_keys)} setting(s))",
            details=reset_keys,
        )
    db.commit()
    return {"message": f"Defaults restored for {payload.section_name}.", "settings": get_settings_dict(db)}


@router.get("/history", dependencies=[Depends(require_roles("admin"))])
def get_settings_history(db: Session = Depends(get_db)):
    rows = (
        db.execute(
            select(ActivityLog, User.full_name)
            .outerjoin(User, User.id == ActivityLog.actor_id)
            .where(ActivityLog.entity_type == "academy_settings")
            .order_by(ActivityLog.created_at.desc())
            .limit(25)
        )
        .all()
    )
    items = []
    for log, actor_name in rows:
        details = {}
        if log.details_json:
            try:
                details = json.loads(log.details_json)
            except Exception:
                details = {}
        items.append(
            {
                "id": log.id,
                "action": log.action,
                "summary": log.summary,
                "actor_name": actor_name or "Administrator",
                "details": details,
                "created_at": log.created_at.isoformat(),
            }
        )
    return {"items": items}


@router.put("")
def update_settings(
    payload: SettingsUpdateRequest,
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    ensure_default_settings(db, updated_by=current_user.id)
    now = utc_now()
    updates = payload.model_dump(exclude_none=True, exclude={"working_days"})

    changed = {}
    for key, val in updates.items():
        row = db.scalar(select(AcademySetting).where(AcademySetting.setting_key == key))
        str_val = "true" if val is True else ("false" if val is False else str(val))
        if row:
            if row.setting_value != str_val:
                changed[key] = {"old": row.setting_value, "new": str_val}
                row.setting_value = str_val
                row.updated_by = current_user.id
                row.updated_at = now
        else:
            val_type = DEFAULT_ACADEMY_SETTINGS.get(key, ("", "string", ""))[1]
            db.add(
                AcademySetting(
                    setting_key=key,
                    setting_value=str_val,
                    value_type=val_type,
                    updated_by=current_user.id,
                    updated_at=now,
                )
            )
            changed[key] = {"old": None, "new": str_val}

    if payload.working_days is not None:
        for item in payload.working_days:
            wd = db.scalar(
                select(WorkingDaySetting).where(WorkingDaySetting.day_of_week == item.day_of_week)
            )
            if wd and wd.is_working_day != item.is_working_day:
                changed[f"working_day_{wd.day_name}"] = {
                    "old": wd.is_working_day,
                    "new": item.is_working_day,
                }
                wd.is_working_day = item.is_working_day
                wd.updated_by = current_user.id
                wd.updated_at = now

    if changed:
        log_activity(
            db,
            current_user.id,
            "SETTINGS_UPDATED",
            "academy_settings",
            None,
            f"Updated {len(changed)} academy setting(s)",
            details_json=json.dumps(changed),
        )
    db.commit()
    return get_settings(current_user, db)
