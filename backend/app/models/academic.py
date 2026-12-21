"""Academic domain models: courses, batches, trainers, learners, trainer_batches, learner_batches."""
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
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, TimestampMixin


class Course(Base, TimestampMixin):
    __tablename__ = "courses"
    __table_args__ = {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"}

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(150), unique=True, nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    duration_weeks: Mapped[int | None] = mapped_column(Integer, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="1")

    batches = relationship("Batch", back_populates="course")
    learners = relationship("Learner", back_populates="course")


class Batch(Base, TimestampMixin):
    __tablename__ = "batches"
    __table_args__ = (
        Index("ix_batches_status_dates", "status", "start_date", "end_date"),
        {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"},
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    batch_code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(150), unique=True, nullable=False)
    course_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("courses.id", ondelete="RESTRICT"), nullable=False
    )
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    end_date: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[str] = mapped_column(
        Enum("active", "completed", "inactive", name="batch_status_enum"),
        nullable=False,
        default="active",
        server_default="active",
    )
    description: Mapped[str | None] = mapped_column(Text, nullable=True)

    course = relationship("Course", back_populates="batches")
    trainer_assignments = relationship("TrainerBatch", back_populates="batch")
    learner_enrollments = relationship("LearnerBatch", back_populates="batch")


class Trainer(Base, TimestampMixin):
    __tablename__ = "trainers"
    __table_args__ = {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"}

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    trainer_code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    user_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="RESTRICT"), unique=True, nullable=False
    )
    specialization: Mapped[str | None] = mapped_column(String(150), nullable=True)
    joining_date: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[str] = mapped_column(
        Enum("active", "inactive", name="trainer_status_enum"),
        nullable=False,
        default="active",
        server_default="active",
    )
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True, default=None)

    user = relationship("User", back_populates="trainer_profile")
    batch_assignments = relationship("TrainerBatch", back_populates="trainer")


class Learner(Base, TimestampMixin):
    __tablename__ = "learners"
    __table_args__ = (
        Index("ix_learners_status_course", "status", "course_id"),
        {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"},
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    learner_code: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    user_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="RESTRICT"), unique=True, nullable=False
    )
    course_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("courses.id", ondelete="RESTRICT"), nullable=False
    )
    joining_date: Mapped[date] = mapped_column(Date, nullable=False)
    status: Mapped[str] = mapped_column(
        Enum("active", "inactive", name="learner_status_enum"),
        nullable=False,
        default="active",
        server_default="active",
    )

    user = relationship("User", back_populates="learner_profile")
    course = relationship("Course", back_populates="learners")
    batch_enrollments = relationship("LearnerBatch", back_populates="learner")


class TrainerBatch(Base, TimestampMixin):
    __tablename__ = "trainer_batches"
    __table_args__ = (
        UniqueConstraint("trainer_id", "batch_id", "active_flag", name="uq_trainer_batch_active"),
        Index("ix_trainer_batches_batch_active", "batch_id", "is_active"),
        {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"},
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    trainer_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("trainers.id", ondelete="RESTRICT"), nullable=False
    )
    batch_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("batches.id", ondelete="RESTRICT"), nullable=False
    )
    assigned_from: Mapped[date] = mapped_column(Date, nullable=False)
    assigned_to: Mapped[date | None] = mapped_column(Date, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="1")
    active_flag: Mapped[int | None] = mapped_column(SmallInteger, nullable=True, default=1)
    assigned_by: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="RESTRICT"), nullable=True
    )

    trainer = relationship("Trainer", back_populates="batch_assignments")
    batch = relationship("Batch", back_populates="trainer_assignments")


class LearnerBatch(Base, TimestampMixin):
    __tablename__ = "learner_batches"
    __table_args__ = (
        UniqueConstraint("learner_id", "active_flag", name="uq_learner_one_active_batch"),
        Index("ix_learner_batches_batch_dates", "batch_id", "is_active", "assigned_from", "assigned_to"),
        {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"},
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    learner_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("learners.id", ondelete="RESTRICT"), nullable=False
    )
    batch_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("batches.id", ondelete="RESTRICT"), nullable=False
    )
    assigned_from: Mapped[date] = mapped_column(Date, nullable=False)
    assigned_to: Mapped[date | None] = mapped_column(Date, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="1")
    active_flag: Mapped[int | None] = mapped_column(SmallInteger, nullable=True, default=1)
    transfer_reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    assigned_by: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="RESTRICT"), nullable=True
    )

    learner = relationship("Learner", back_populates="batch_enrollments")
    batch = relationship("Batch", back_populates="learner_enrollments")
