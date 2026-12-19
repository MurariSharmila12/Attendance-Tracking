"""Leave management models: leave_applications, leave_approvals, leave_documents."""
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    BigInteger,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Numeric,
    String,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base, TimestampMixin


class LeaveApplication(Base, TimestampMixin):
    __tablename__ = "leave_applications"
    __table_args__ = (
        Index("ix_leave_learner_status_dates", "learner_id", "status", "from_date", "to_date"),
        Index("ix_leave_batch_status", "batch_id", "status"),
        {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"},
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    learner_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("learners.id", ondelete="RESTRICT"), nullable=False
    )
    batch_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("batches.id", ondelete="RESTRICT"), nullable=False
    )
    leave_type: Mapped[str] = mapped_column(
        Enum("full_day", "half_day", name="leave_type_enum"), nullable=False
    )
    half_day_session: Mapped[str | None] = mapped_column(
        Enum("first_half", "second_half", name="half_day_session_enum"), nullable=True
    )
    from_date: Mapped[date] = mapped_column(Date, nullable=False)
    to_date: Mapped[date] = mapped_column(Date, nullable=False)
    leave_days: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(
        Enum("pending", "approved", "rejected", "cancelled", name="leave_status_enum"),
        nullable=False,
        default="pending",
        server_default="pending",
    )
    submitted_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.now())
    decided_by: Mapped[int | None] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="RESTRICT"), nullable=True
    )
    decided_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    reviewer_remarks: Mapped[str | None] = mapped_column(Text, nullable=True)

    approvals = relationship("LeaveApproval", back_populates="leave_application")
    documents = relationship("LeaveDocument", back_populates="leave_application")


class LeaveApproval(Base):
    __tablename__ = "leave_approvals"
    __table_args__ = (
        Index("ix_leave_approvals_app", "leave_application_id", "acted_at"),
        {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"},
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    leave_application_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("leave_applications.id", ondelete="RESTRICT"), nullable=False
    )
    action: Mapped[str] = mapped_column(
        Enum("approved", "rejected", "cancelled", name="leave_approval_action_enum"),
        nullable=False,
    )
    acted_by: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    remarks: Mapped[str | None] = mapped_column(Text, nullable=True)
    acted_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.now())

    leave_application = relationship("LeaveApplication", back_populates="approvals")


class LeaveDocument(Base):
    __tablename__ = "leave_documents"
    __table_args__ = {"mysql_engine": "InnoDB", "mysql_charset": "utf8mb4"}

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    leave_application_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("leave_applications.id", ondelete="RESTRICT"), nullable=False
    )
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    stored_filename: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    mime_type: Mapped[str] = mapped_column(String(100), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False)
    uploaded_by: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    uploaded_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.now())

    leave_application = relationship("LeaveApplication", back_populates="documents")
