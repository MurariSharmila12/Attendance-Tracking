"""Export all 23 ORM models for Alembic and metadata compilation."""
from app.database.base import Base
from app.models.academic import Batch, Course, Learner, LearnerBatch, Trainer, TrainerBatch
from app.models.attendance import Attendance, AttendanceAuditLog, AttendanceSubmission
from app.models.calendar import Holiday, WorkingDaySetting
from app.models.leave import LeaveApplication, LeaveApproval, LeaveDocument
from app.models.rbac import Permission, Role, RolePermission
from app.models.system import AcademySetting, ActivityLog, Notification
from app.models.user import PasswordResetToken, RefreshToken, User

__all__ = [
    "Base",
    "Role",
    "Permission",
    "RolePermission",
    "User",
    "RefreshToken",
    "PasswordResetToken",
    "Course",
    "Batch",
    "Trainer",
    "Learner",
    "TrainerBatch",
    "LearnerBatch",
    "AttendanceSubmission",
    "Attendance",
    "AttendanceAuditLog",
    "LeaveApplication",
    "LeaveApproval",
    "LeaveDocument",
    "Holiday",
    "WorkingDaySetting",
    "AcademySetting",
    "Notification",
    "ActivityLog",
]
