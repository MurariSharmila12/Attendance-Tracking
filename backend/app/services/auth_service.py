"""Authentication, session refresh, password reset, and profile service."""
from datetime import timedelta
import smtplib
from email.message import EmailMessage

from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.core.exceptions import ForbiddenError, NotFoundError, UnauthorizedError, ValidationDomainError
from app.core.security import (
    create_access_token,
    generate_secure_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.core.timezone import utc_now
from app.models.academic import Batch, Course, Learner, LearnerBatch, Trainer
from app.models.rbac import Role
from app.models.user import PasswordResetToken, RefreshToken, User
from app.schemas.auth import (
    ChangePasswordRequest,
    LoginRequest,
    ResetPasswordRequest,
    TokenResponse,
    UpdateProfileRequest,
    UserProfileResponse,
)
from app.services.settings_service import log_activity


def build_user_profile(db: Session, user: User) -> UserProfileResponse:
    active_batch_id = None
    active_batch_name = None
    course_name = None

    if user.learner_profile:
        enr = db.scalar(
            select(LearnerBatch)
            .where(
                LearnerBatch.learner_id == user.learner_profile.id,
                LearnerBatch.is_active.is_(True),
            )
        )
        if enr:
            batch = db.get(Batch, enr.batch_id)
            if batch:
                active_batch_id = batch.id
                active_batch_name = batch.name
        course = db.get(Course, user.learner_profile.course_id)
        if course:
            course_name = course.name

    return UserProfileResponse(
        id=user.id,
        email=user.email,
        username=user.username,
        full_name=user.full_name,
        mobile_number=user.mobile_number,
        role=user.role.name,
        role_display_name=user.role.display_name,
        status=user.status,
        is_demo=bool(getattr(user, "_is_demo", False)),
        last_login_at=user.last_login_at,
        trainer_id=user.trainer_profile.id if user.trainer_profile else None,
        trainer_code=user.trainer_profile.trainer_code if user.trainer_profile else None,
        specialization=user.trainer_profile.specialization if user.trainer_profile else None,
        learner_id=user.learner_profile.id if user.learner_profile else None,
        learner_code=user.learner_profile.learner_code if user.learner_profile else None,
        active_batch_id=active_batch_id,
        active_batch_name=active_batch_name,
        course_name=course_name,
    )


def login_user(db: Session, payload: LoginRequest, ip_address: str | None = None) -> TokenResponse:
    ident = payload.identifier.strip().lower()
    user = db.scalar(
        select(User)
        .options(
            joinedload(User.role),
            joinedload(User.trainer_profile),
            joinedload(User.learner_profile),
        )
        .where(or_(User.email == ident, User.username == ident))
    )
    if not user or not verify_password(payload.password, user.password_hash):
        raise UnauthorizedError("Invalid email/username or password", code="INVALID_CREDENTIALS")
    if user.status != "active":
        raise ForbiddenError(
            "Your account is currently inactive. Please contact the administrator.",
            code="ACCOUNT_INACTIVE",
        )

    now = utc_now()
    user.last_login_at = now

    raw_refresh = generate_secure_token(36)
    refresh_days = (
        settings.REMEMBER_ME_REFRESH_DAYS if payload.remember_me else settings.REFRESH_TOKEN_EXPIRE_DAYS
    )
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=hash_token(raw_refresh),
            remember_me=payload.remember_me,
            expires_at=now + timedelta(days=refresh_days),
            created_at=now,
        )
    )
    log_activity(
        db=db,
        actor_id=user.id,
        action="AUTH_LOGIN",
        entity_type="user",
        entity_id=user.id,
        summary=f"{user.full_name} ({user.role.name}) signed in",
        ip_address=ip_address,
    )
    db.commit()

    access_token = create_access_token(user_id=user.id, role=user.role.name, email=user.email)
    return TokenResponse(
        access_token=access_token,
        refresh_token=raw_refresh,
        expires_in_minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES,
        user=build_user_profile(db, user),
    )


def login_demo_role(db: Session, role_name: str, ip_address: str | None = None) -> TokenResponse:
    """Issue a read-only demo JWT session for an active sample account of the requested role."""
    stmt = (
        select(User)
        .join(Role, User.role_id == Role.id)
        .options(
            joinedload(User.role),
            joinedload(User.trainer_profile),
            joinedload(User.learner_profile),
        )
        .where(Role.name == role_name, User.status == "active")
    )
    if role_name == "trainer":
        stmt = stmt.join(Trainer, Trainer.user_id == User.id).where(
            Trainer.status == "active",
            Trainer.deleted_at.is_(None),
        )
    elif role_name == "learner":
        stmt = stmt.join(Learner, Learner.user_id == User.id).where(Learner.status == "active")

    user = db.scalar(stmt.order_by(User.id.asc()))
    if not user:
        raise NotFoundError(f"No active demo account is available for role '{role_name}'")

    setattr(user, "_is_demo", True)
    log_activity(
        db=db,
        actor_id=user.id,
        action="AUTH_DEMO_LOGIN",
        entity_type="user",
        entity_id=user.id,
        summary=f"Started read-only demo session as {role_name}",
        ip_address=ip_address,
    )
    db.commit()

    access_token = create_access_token(
        user_id=user.id,
        role=user.role.name,
        email=user.email,
        expires_minutes=120,
        extra_claims={"is_demo": True},
    )
    return TokenResponse(
        access_token=access_token,
        refresh_token="demo-session-readonly",
        expires_in_minutes=120,
        user=build_user_profile(db, user),
    )


def _get_firebase_app():
    """Lazily initialize the Firebase Admin SDK app without exposing credentials."""
    import firebase_admin
    from firebase_admin import credentials

    try:
        return firebase_admin.get_app()
    except ValueError:
        pass

    cred_json = (settings.FIREBASE_CREDENTIALS_JSON or "").strip()
    cred_path = (settings.FIREBASE_CREDENTIALS_PATH or "").strip()
    proj_id = (settings.FIREBASE_PROJECT_ID or "").strip()
    if cred_json:
        import json

        try:
            cred_info = json.loads(cred_json)
        except json.JSONDecodeError as exc:
            raise AppError(
                "FIREBASE_CREDENTIALS_JSON is not valid JSON.",
                status_code=503,
                code="FIREBASE_CREDENTIALS_INVALID",
            ) from exc
        if isinstance(cred_info, dict) and isinstance(cred_info.get("private_key"), str):
            cred_info["private_key"] = cred_info["private_key"].replace("\\n", "\n")
        cred = credentials.Certificate(cred_info)
        return firebase_admin.initialize_app(cred, {"projectId": proj_id} if proj_id else None)

    if cred_path:
        from pathlib import Path
        from app.core.config import BASE_DIR

        resolved_path = Path(cred_path)
        if not resolved_path.is_absolute():
            resolved_path = BASE_DIR / resolved_path
        if not resolved_path.exists():
            raise AppError(
                "Firebase Admin credentials file was not found on the server.",
                status_code=503,
                code="FIREBASE_CREDENTIALS_MISSING",
            )
        cred = credentials.Certificate(str(resolved_path))
        return firebase_admin.initialize_app(cred, {"projectId": proj_id} if proj_id else None)
    if proj_id:
        return firebase_admin.initialize_app(options={"projectId": proj_id})
    raise AppError(
        "Firebase Authentication is not configured on the backend. Set FIREBASE_PROJECT_ID (and FIREBASE_CREDENTIALS_PATH if required) in backend/.env.",
        status_code=503,
        code="FIREBASE_NOT_CONFIGURED",
    )


def login_with_firebase_google(
    db: Session,
    id_token: str,
    ip_address: str | None = None,
) -> TokenResponse:
    """Verify a Firebase ID token from Google Sign-In and issue an application session."""
    from firebase_admin import auth as firebase_auth

    app = _get_firebase_app()
    try:
        decoded = firebase_auth.verify_id_token(
            id_token, app=app, check_revoked=True, clock_skew_seconds=60
        )
    except firebase_auth.ExpiredIdTokenError as exc:
        raise UnauthorizedError("Your Google sign-in session expired. Please try again.", code="FIREBASE_TOKEN_EXPIRED") from exc
    except firebase_auth.RevokedIdTokenError as exc:
        raise UnauthorizedError("Your Google sign-in token was revoked. Please sign in again.", code="FIREBASE_TOKEN_REVOKED") from exc
    except firebase_auth.InvalidIdTokenError as exc:
        raise UnauthorizedError("Invalid Firebase authentication token.", code="FIREBASE_TOKEN_INVALID") from exc
    except Exception as exc:
        raise UnauthorizedError(
            "Unable to verify Firebase Google authentication token.",
            code="FIREBASE_VERIFY_FAILED",
        ) from exc

    email = decoded.get("email")
    email_verified = decoded.get("email_verified", False)
    if not email or not email_verified:
        raise UnauthorizedError(
            "Your Google account does not have a verified email address.",
            code="GOOGLE_EMAIL_UNVERIFIED",
        )

    return login_user_by_verified_oauth_email(db, email, "Firebase Google", ip_address=ip_address)


def login_user_by_verified_oauth_email(
    db: Session,
    email: str,
    provider: str,
    ip_address: str | None = None,
) -> TokenResponse:
    """Authenticate an existing active user via verified OAuth email without altering role or creating duplicates."""
    norm_email = email.strip().lower()
    user = db.scalar(
        select(User)
        .options(
            joinedload(User.role),
            joinedload(User.trainer_profile),
            joinedload(User.learner_profile),
        )
        .where(User.email == norm_email)
    )
    if not user:
        raise UnauthorizedError(
            "Your Google account is not registered or authorized in the Attendance Tracking System. Please contact the Administrator.",
            code="OAUTH_USER_NOT_FOUND",
        )
    if user.status != "active":
        raise ForbiddenError(
            "Your account is currently inactive. Please contact the administrator.",
            code="ACCOUNT_INACTIVE",
        )

    now = utc_now()
    user.last_login_at = now
    raw_refresh = generate_secure_token(36)
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=hash_token(raw_refresh),
            remember_me=False,
            expires_at=now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
            created_at=now,
        )
    )
    log_activity(
        db=db,
        actor_id=user.id,
        action="OAUTH_LOGIN",
        entity_type="user",
        entity_id=user.id,
        summary=f"{user.full_name} ({user.role.name}) signed in via {provider}",
        ip_address=ip_address,
    )
    db.commit()

    access_token = create_access_token(user_id=user.id, role=user.role.name, email=user.email)
    return TokenResponse(
        access_token=access_token,
        refresh_token=raw_refresh,
        expires_in_minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES,
        user=build_user_profile(db, user),
    )


def login_demo_role(db: Session, role_name: str, ip_address: str | None = None) -> TokenResponse:
    """Issue a read-only demo JWT session for an active sample account of the requested role."""
    stmt = (
        select(User)
        .join(Role, User.role_id == Role.id)
        .options(
            joinedload(User.role),
            joinedload(User.trainer_profile),
            joinedload(User.learner_profile),
        )
        .where(Role.name == role_name, User.status == "active")
    )
    if role_name == "trainer":
        stmt = stmt.join(Trainer, Trainer.user_id == User.id).where(
            Trainer.status == "active",
            Trainer.deleted_at.is_(None),
        )
    elif role_name == "learner":
        stmt = stmt.join(Learner, Learner.user_id == User.id).where(Learner.status == "active")

    user = db.scalar(stmt.order_by(User.id.asc()))
    if not user:
        raise NotFoundError(f"No active demo account is available for role '{role_name}'")

    setattr(user, "_is_demo", True)
    log_activity(
        db=db,
        actor_id=user.id,
        action="AUTH_DEMO_LOGIN",
        entity_type="user",
        entity_id=user.id,
        summary=f"Started read-only demo session as {role_name}",
        ip_address=ip_address,
    )
    db.commit()

    access_token = create_access_token(
        user_id=user.id,
        role=user.role.name,
        email=user.email,
        expires_minutes=120,
        extra_claims={"is_demo": True},
    )
    return TokenResponse(
        access_token=access_token,
        refresh_token="demo-session-readonly",
        expires_in_minutes=120,
        user=build_user_profile(db, user),
    )


def _get_firebase_app():
    """Lazily initialize the Firebase Admin SDK app without exposing credentials."""
    import firebase_admin
    from firebase_admin import credentials

    try:
        return firebase_admin.get_app()
    except ValueError:
        pass

    cred_json = (settings.FIREBASE_CREDENTIALS_JSON or "").strip()
    cred_path = (settings.FIREBASE_CREDENTIALS_PATH or "").strip()
    proj_id = (settings.FIREBASE_PROJECT_ID or "").strip()
    if cred_json:
        import json

        try:
            cred_info = json.loads(cred_json)
        except json.JSONDecodeError as exc:
            raise AppError(
                "FIREBASE_CREDENTIALS_JSON is not valid JSON.",
                status_code=503,
                code="FIREBASE_CREDENTIALS_INVALID",
            ) from exc
        if isinstance(cred_info, dict) and isinstance(cred_info.get("private_key"), str):
            cred_info["private_key"] = cred_info["private_key"].replace("\\n", "\n")
        cred = credentials.Certificate(cred_info)
        return firebase_admin.initialize_app(cred, {"projectId": proj_id} if proj_id else None)

    if cred_path:
        from pathlib import Path
        from app.core.config import BASE_DIR

        resolved_path = Path(cred_path)
        if not resolved_path.is_absolute():
            resolved_path = BASE_DIR / resolved_path
        if not resolved_path.exists():
            raise AppError(
                "Firebase Admin credentials file was not found on the server.",
                status_code=503,
                code="FIREBASE_CREDENTIALS_MISSING",
            )
        cred = credentials.Certificate(str(resolved_path))
        return firebase_admin.initialize_app(cred, {"projectId": proj_id} if proj_id else None)
    if proj_id:
        return firebase_admin.initialize_app(options={"projectId": proj_id})
    raise AppError(
        "Firebase Authentication is not configured on the backend. Set FIREBASE_PROJECT_ID (and FIREBASE_CREDENTIALS_PATH if required) in backend/.env.",
        status_code=503,
        code="FIREBASE_NOT_CONFIGURED",
    )


def login_with_firebase_google(
    db: Session,
    id_token: str,
    ip_address: str | None = None,
) -> TokenResponse:
    """Verify a Firebase ID token from Google Sign-In and issue an application session."""
    from firebase_admin import auth as firebase_auth

    app = _get_firebase_app()
    try:
        decoded = firebase_auth.verify_id_token(
            id_token, app=app, check_revoked=True, clock_skew_seconds=60
        )
    except firebase_auth.ExpiredIdTokenError as exc:
        raise UnauthorizedError("Your Google sign-in session expired. Please try again.", code="FIREBASE_TOKEN_EXPIRED") from exc
    except firebase_auth.RevokedIdTokenError as exc:
        raise UnauthorizedError("Your Google sign-in token was revoked. Please sign in again.", code="FIREBASE_TOKEN_REVOKED") from exc
    except firebase_auth.InvalidIdTokenError as exc:
        raise UnauthorizedError("Invalid Firebase authentication token.", code="FIREBASE_TOKEN_INVALID") from exc
    except Exception as exc:
        raise UnauthorizedError(
            "Unable to verify Firebase Google authentication token.",
            code="FIREBASE_VERIFY_FAILED",
        ) from exc

    email = decoded.get("email")
    email_verified = decoded.get("email_verified", False)
    if not email or not email_verified:
        raise UnauthorizedError(
            "Your Google account does not have a verified email address.",
            code="GOOGLE_EMAIL_UNVERIFIED",
        )

    return login_user_by_verified_oauth_email(db, email, "Firebase Google", ip_address=ip_address)


def refresh_session(db: Session, raw_refresh_token: str) -> TokenResponse:
    token_row = db.scalar(
        select(RefreshToken).where(RefreshToken.token_hash == hash_token(raw_refresh_token))
    )
    now = utc_now()
    if not token_row or token_row.revoked_at is not None or token_row.expires_at < now:
        raise UnauthorizedError("Refresh token is invalid or expired", code="REFRESH_EXPIRED")

    user = db.scalar(
        select(User)
        .options(
            joinedload(User.role),
            joinedload(User.trainer_profile),
            joinedload(User.learner_profile),
        )
        .where(User.id == token_row.user_id)
    )
    if not user or user.status != "active":
        raise ForbiddenError("Account is inactive", code="ACCOUNT_INACTIVE")

    # Rotate refresh token
    token_row.revoked_at = now
    new_raw_refresh = generate_secure_token(36)
    refresh_days = (
        settings.REMEMBER_ME_REFRESH_DAYS if token_row.remember_me else settings.REFRESH_TOKEN_EXPIRE_DAYS
    )
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=hash_token(new_raw_refresh),
            remember_me=token_row.remember_me,
            expires_at=now + timedelta(days=refresh_days),
            created_at=now,
        )
    )
    db.commit()

    access_token = create_access_token(user_id=user.id, role=user.role.name, email=user.email)
    return TokenResponse(
        access_token=access_token,
        refresh_token=new_raw_refresh,
        expires_in_minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES,
        user=build_user_profile(db, user),
    )


def logout_user(db: Session, user: User, raw_refresh_token: str | None = None) -> None:
    now = utc_now()
    if raw_refresh_token:
        row = db.scalar(
            select(RefreshToken).where(
                RefreshToken.token_hash == hash_token(raw_refresh_token),
                RefreshToken.user_id == user.id,
                RefreshToken.revoked_at.is_(None),
            )
        )
        if row:
            row.revoked_at = now
    else:
        rows = db.scalars(
            select(RefreshToken).where(
                RefreshToken.user_id == user.id,
                RefreshToken.revoked_at.is_(None),
            )
        ).all()
        for row in rows:
            row.revoked_at = now
    db.commit()


def _deliver_reset_email(recipient_email: str, full_name: str, reset_url: str, raw_token: str) -> str:
    """Send reset email via SMTP if configured, otherwise save a safe local dev preview file."""
    subject = "Calibo AI Academy Attendance Tracking — Password Reset"
    body = (
        f"Hello {full_name},\n\n"
        f"We received a request to reset your password for Attendance Tracking.\n"
        f"Reset Link: {reset_url}\n"
        f"Reset Token: {raw_token}\n\n"
        "This link expires in 30 minutes. If you did not request this, ignore this message.\n"
    )
    if settings.SMTP_HOST and settings.SMTP_USER and settings.SMTP_PASSWORD:
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = settings.SMTP_FROM_EMAIL
        msg["To"] = recipient_email
        msg.set_content(body)
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
            if settings.SMTP_USE_TLS:
                server.starttls()
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.send_message(msg)
        return "smtp"

    # Safe local dev email testing mechanism
    settings.dev_email_path.mkdir(parents=True, exist_ok=True)
    ts = utc_now().strftime("%Y%m%d_%H%M%S")
    safe_name = recipient_email.replace("@", "_at_").replace(".", "_")
    out_file = settings.dev_email_path / f"reset_{ts}_{safe_name}.txt"
    out_file.write_text(f"TO: {recipient_email}\nSUBJECT: {subject}\n\n{body}", encoding="utf-8")
    return "dev_preview"


def request_password_reset(db: Session, email: str) -> dict:
    user = db.scalar(select(User).where(User.email == email.strip().lower()))
    if not user or user.status != "active":
        # Do not leak account existence
        return {"message": "If an active account matches that email, reset instructions have been generated."}

    now = utc_now()
    raw_token = generate_secure_token(32)
    db.add(
        PasswordResetToken(
            user_id=user.id,
            token_hash=hash_token(raw_token),
            expires_at=now + timedelta(minutes=30),
            created_at=now,
        )
    )
    db.commit()

    reset_url = f"{settings.FRONTEND_URL}/reset-password?token={raw_token}"
    mode = _deliver_reset_email(user.email, user.full_name, reset_url, raw_token)
    resp = {"message": "If an active account matches that email, reset instructions have been generated."}
    if settings.APP_ENV == "development" and mode == "dev_preview":
        resp["dev_note"] = "SMTP is not configured. A local password-reset preview email was written to backend/dev_emails/."
    return resp


def reset_password(db: Session, payload: ResetPasswordRequest) -> None:
    now = utc_now()
    row = db.scalar(
        select(PasswordResetToken).where(PasswordResetToken.token_hash == hash_token(payload.token))
    )
    if not row or row.used_at is not None or row.expires_at < now:
        raise ValidationDomainError("Password reset token is invalid or expired")

    user = db.get(User, row.user_id)
    if not user or user.status != "active":
        raise NotFoundError("Account not found or inactive")

    user.password_hash = hash_password(payload.new_password)
    row.used_at = now
    # Revoke active refresh sessions
    for rt in db.scalars(
        select(RefreshToken).where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))
    ).all():
        rt.revoked_at = now
    log_activity(
        db=db,
        actor_id=user.id,
        action="PASSWORD_RESET",
        entity_type="user",
        entity_id=user.id,
        summary=f"{user.full_name} reset their password",
    )
    db.commit()


def change_password(db: Session, user: User, payload: ChangePasswordRequest) -> None:
    if not verify_password(payload.current_password, user.password_hash):
        raise ValidationDomainError("Current password is incorrect")
    if payload.current_password == payload.new_password:
        raise ValidationDomainError("New password must differ from your current password")
    user.password_hash = hash_password(payload.new_password)
    log_activity(
        db=db,
        actor_id=user.id,
        action="PASSWORD_CHANGED",
        entity_type="user",
        entity_id=user.id,
        summary=f"{user.full_name} changed their password",
    )
    db.commit()


def update_own_profile(db: Session, user: User, payload: UpdateProfileRequest) -> UserProfileResponse:
    user.full_name = payload.full_name.strip()
    user.mobile_number = payload.mobile_number.strip() if payload.mobile_number else None
    if user.trainer_profile and payload.specialization is not None:
        user.trainer_profile.specialization = payload.specialization.strip() or None
    db.commit()
    db.refresh(user)
    return build_user_profile(db, user)
