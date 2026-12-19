"""Academic management schemas: Courses, Batches, Trainers, Learners, Assignments."""
from datetime import date, datetime
from typing import List, Optional

from pydantic import BaseModel, EmailStr, Field, model_validator


class CourseCreate(BaseModel):
    code: str = Field(..., min_length=2, max_length=40)
    name: str = Field(..., min_length=2, max_length=150)
    description: Optional[str] = None
    duration_weeks: Optional[int] = Field(None, ge=1, le=260)


class CourseResponse(BaseModel):
    id: int
    code: str
    name: str
    description: Optional[str] = None
    duration_weeks: Optional[int] = None
    is_active: bool


class BatchCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    course_id: int
    start_date: date
    end_date: date
    status: str = Field("active", pattern="^(active|completed|inactive)$")
    description: Optional[str] = None
    trainer_ids: List[int] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_dates(self) -> "BatchCreate":
        if self.end_date < self.start_date:
            raise ValueError("Batch end_date must be on or after start_date")
        return self


class BatchUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=150)
    course_id: Optional[int] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    status: Optional[str] = Field(None, pattern="^(active|completed|inactive)$")
    description: Optional[str] = None


class BatchStatusUpdate(BaseModel):
    status: str = Field(..., pattern="^(active|completed|inactive)$")


class TrainerCreate(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=150)
    email: EmailStr
    username: Optional[str] = Field(None, min_length=3, max_length=100)
    mobile_number: Optional[str] = Field(None, max_length=20)
    password: str = Field(..., min_length=8, max_length=128)
    specialization: Optional[str] = Field(None, max_length=150)
    joining_date: date
    batch_ids: List[int] = Field(default_factory=list)


class TrainerUpdate(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=150)
    email: Optional[EmailStr] = None
    mobile_number: Optional[str] = Field(None, max_length=20)
    specialization: Optional[str] = Field(None, max_length=150)
    joining_date: Optional[date] = None
    status: Optional[str] = Field(None, pattern="^(active|inactive)$")


class LearnerCreate(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=150)
    email: EmailStr
    username: Optional[str] = Field(None, min_length=3, max_length=100)
    mobile_number: Optional[str] = Field(None, max_length=20)
    password: str = Field(..., min_length=8, max_length=128)
    course_id: int
    batch_id: Optional[int] = None
    joining_date: date


class LearnerUpdate(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=150)
    email: Optional[EmailStr] = None
    mobile_number: Optional[str] = Field(None, max_length=20)
    course_id: Optional[int] = None
    joining_date: Optional[date] = None
    status: Optional[str] = Field(None, pattern="^(active|inactive)$")


class StatusToggleRequest(BaseModel):
    status: str = Field(..., pattern="^(active|inactive)$")


class TrainerAssignRequest(BaseModel):
    batch_id: int
    trainer_ids: List[int] = Field(..., min_length=1)
    assigned_from: Optional[date] = None
    replace_existing: bool = False


class LearnerAssignRequest(BaseModel):
    batch_id: int
    learner_ids: List[int] = Field(..., min_length=1)
    assigned_from: Optional[date] = None


class LearnerTransferRequest(BaseModel):
    learner_id: int
    target_batch_id: int
    effective_date: date
    reason: str = Field(..., min_length=3, max_length=255)
