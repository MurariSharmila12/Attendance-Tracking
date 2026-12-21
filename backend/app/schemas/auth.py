"""Authentication and User profile Pydantic schemas."""
from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, EmailStr, Field


class LoginRequest(BaseModel):
    identifier: str = Field(..., min_length=2, max_length=191, description="Email or username")
    password: str = Field(..., min_length=4, max_length=128)
    remember_me: bool = False


class FirebaseGoogleLoginRequest(BaseModel):
    id_token: str = Field(..., min_length=20, description="Firebase ID token from Google Sign-In")


class DemoLoginRequest(BaseModel):
    role: Literal["admin", "trainer", "learner"]


class RefreshRequest(BaseModel):
    refresh_token: str = Field(..., min_length=10)


class LogoutRequest(BaseModel):
    refresh_token: Optional[str] = None


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=10)
    new_password: str = Field(..., min_length=8, max_length=128)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=4, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)


class UpdateProfileRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=150)
    mobile_number: Optional[str] = Field(None, max_length=20)
    specialization: Optional[str] = Field(None, max_length=150)


class UserProfileResponse(BaseModel):
    id: int
    email: str
    username: str
    full_name: str
    mobile_number: Optional[str] = None
    role: str
    role_display_name: str
    status: str
    is_demo: bool = False
    last_login_at: Optional[datetime] = None
    trainer_id: Optional[int] = None
    trainer_code: Optional[str] = None
    specialization: Optional[str] = None
    learner_id: Optional[int] = None
    learner_code: Optional[str] = None
    active_batch_id: Optional[int] = None
    active_batch_name: Optional[str] = None
    course_name: Optional[str] = None


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in_minutes: int
    user: UserProfileResponse
