"""Attendance models: attendance_submissions, attendance, attendance_audit_logs."""
from datetime import date, datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base, TimestampMixin


class AttendanceSubmission(Base):
    __tablename__ = "attendance_submissions"
    __table_args__ = (
        Index("ix_att_sub_batch_date", "batch_id", "attendance_date"),
        {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"},
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    batch_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("batches.id", ondelete="RESTRICT"), nullable=False
    )
    attendance_date: Mapped[date] = mapped_column(Date, nullable=False)
    submitted_by: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    idempotency_key: Mapped[str | None] = mapped_column(String(100), unique=True, nullable=True)
    total_marked: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    submitted_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.now())


class Attendance(Base, TimestampMixin):
    __tablename__ = "attendance"
    __table_args__ = (
        UniqueConstraint("learner_id", "batch_id", "attendance_date", name="uq_attendance_learner_batch_date"),
        Index("ix_attendance_batch_date_status", "batch_id", "attendance_date", "status"),
        Index("ix_attendance_learner_date", "learner_id", "attendance_date"),
        {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"},
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    learner_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("learners.id", ondelete="RESTRICT"), nullable=False
    )
    batch_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("batches.id", ondelete="RESTRICT"), nullable=False
    )
    attendance_date: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[str] = mapped_column(
        Enum("present", "absent", "late", "on_leave", name="attendance_status_enum"),
        nullable=False,
    )
    remarks: Mapped[str | None] = mapped_column(String(500), nullable=True)
    leave_application_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("leave_applications.id", ondelete="RESTRICT"), nullable=True
    )
    is_half_day_leave: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="0"
    )
    is_locked_by_leave: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default="0"
    )
    submission_id: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("attendance_submissions.id", ondelete="RESTRICT"), nullable=True
    )
    marked_by: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    updated_by: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="RESTRICT"), nullable=True
    )


class AttendanceAuditLog(Base):
    __tablename__ = "attendance_audit_logs"
    __table_args__ = (
        Index("ix_att_audit_learner_date", "learner_id", "attendance_date"),
        Index("ix_att_audit_batch_date", "batch_id", "attendance_date"),
        {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"},
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    attendance_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("attendance.id", ondelete="RESTRICT"), nullable=False
    )
    learner_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("learners.id", ondelete="RESTRICT"), nullable=False
    )
    batch_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("batches.id", ondelete="RESTRICT"), nullable=False
    )
    attendance_date: Mapped[date] = mapped_column(Date, nullable=False)
    old_status: Mapped[str] = mapped_column(String(32), nullable=False)
    new_status: Mapped[str] = mapped_column(String(32), nullable=False)
    old_remarks: Mapped[str | None] = mapped_column(String(500), nullable=True)
    new_remarks: Mapped[str | None] = mapped_column(String(500), nullable=True)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    corrected_by: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    corrected_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.now())
