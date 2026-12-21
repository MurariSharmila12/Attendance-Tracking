"""Authentication API routes."""
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode

import httpx
import jwt
from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.database.session import get_db
from app.dependencies.auth import get_current_user
from app.middleware.rate_limit import check_login_rate_limit
from app.models.user import User
from app.schemas.auth import (
    ChangePasswordRequest,
    DemoLoginRequest,
    FirebaseGoogleLoginRequest,
    ForgotPasswordRequest,
    LoginRequest,
    LogoutRequest,
    RefreshRequest,
    ResetPasswordRequest,
    TokenResponse,
    UpdateProfileRequest,
    UserProfileResponse,
)
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/login", response_model=TokenResponse, dependencies=[Depends(check_login_rate_limit)])
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    ip = request.client.host if request.client else None
    return auth_service.login_user(db, payload, ip_address=ip)


@router.post("/demo-login", response_model=TokenResponse, dependencies=[Depends(check_login_rate_limit)])
def demo_login(payload: DemoLoginRequest, request: Request, db: Session = Depends(get_db)):
    ip = request.client.host if request.client else None
    return auth_service.login_demo_role(db, payload.role, ip_address=ip)


@router.post("/firebase/google", response_model=TokenResponse, dependencies=[Depends(check_login_rate_limit)])
def firebase_google_login(
    payload: FirebaseGoogleLoginRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    ip = request.client.host if request.client else None
    return auth_service.login_with_firebase_google(db, payload.id_token, ip_address=ip)


@router.get("/oauth/providers")
def oauth_providers():
    """Report whether Google / Microsoft OAuth credentials are configured on the backend."""
    settings = get_settings()
    google_ok = bool(settings.GOOGLE_CLIENT_ID.strip() and settings.GOOGLE_CLIENT_SECRET.strip())
    ms_ok = bool(settings.MICROSOFT_CLIENT_ID.strip() and settings.MICROSOFT_CLIENT_SECRET.strip())
    base = settings.BACKEND_PUBLIC_URL.rstrip("/")
    prefix = settings.API_V1_PREFIX
    return {
        "google": {
            "configured": google_ok,
            "missing": [] if google_ok else ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
            "redirect_uri": f"{base}{prefix}/auth/oauth/google/callback",
        },
        "microsoft": {
            "configured": ms_ok,
            "missing": [] if ms_ok else ["MICROSOFT_CLIENT_ID", "MICROSOFT_CLIENT_SECRET"],
            "tenant_id": settings.MICROSOFT_TENANT_ID,
            "redirect_uri": f"{base}{prefix}/auth/oauth/microsoft/callback",
        },
    }


def _create_oauth_state(provider: str) -> str:
    s = get_settings()
    now = datetime.now(timezone.utc)
    return jwt.encode(
        {"provider": provider, "type": "oauth_state", "iat": now, "exp": now + timedelta(minutes=10)},
        s.JWT_SECRET_KEY,
        algorithm=s.JWT_ALGORITHM,
    )


def _verify_oauth_state(state: str, expected_provider: str) -> bool:
    s = get_settings()
    try:
        payload = jwt.decode(state, s.JWT_SECRET_KEY, algorithms=[s.JWT_ALGORITHM])
        return payload.get("type") == "oauth_state" and payload.get("provider") == expected_provider
    except jwt.PyJWTError:
        return False


def _oauth_error_redirect(message: str) -> RedirectResponse:
    s = get_settings()
    qs = urlencode({"oauth_error": message})
    return RedirectResponse(url=f"{s.FRONTEND_URL.rstrip('/')}/login?{qs}", status_code=302)


@router.get("/oauth/google/login")
def google_oauth_login():
    s = get_settings()
    if not (s.GOOGLE_CLIENT_ID.strip() and s.GOOGLE_CLIENT_SECRET.strip()):
        return _oauth_error_redirect(
            "Google Sign-In is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env."
        )
    redirect_uri = f"{s.BACKEND_PUBLIC_URL.rstrip('/')}{s.API_V1_PREFIX}/auth/oauth/google/callback"
    params = urlencode(
        {
            "client_id": s.GOOGLE_CLIENT_ID,
            "redirect_uri": redirect_uri,
            "response_type": "code",
            "scope": "openid email profile",
            "state": _create_oauth_state("google"),
            "access_type": "online",
            "prompt": "select_account",
        }
    )
    return RedirectResponse(url=f"https://accounts.google.com/o/oauth2/v2/auth?{params}", status_code=302)


@router.get("/oauth/google/callback")
def google_oauth_callback(
    request: Request,
    code: str | None = Query(None),
    state: str | None = Query(None),
    error: str | None = Query(None),
    db: Session = Depends(get_db),
):
    s = get_settings()
    if error:
        return _oauth_error_redirect(f"Google sign-in was cancelled or denied ({error}).")
    if not code or not state or not _verify_oauth_state(state, "google"):
        return _oauth_error_redirect("Invalid or expired Google OAuth state.")
    redirect_uri = f"{s.BACKEND_PUBLIC_URL.rstrip('/')}{s.API_V1_PREFIX}/auth/oauth/google/callback"
    try:
        with httpx.Client(timeout=15.0) as client:
            tok_res = client.post(
                "https://oauth2.googleapis.com/token",
                data={
                    "code": code,
                    "client_id": s.GOOGLE_CLIENT_ID,
                    "client_secret": s.GOOGLE_CLIENT_SECRET,
                    "redirect_uri": redirect_uri,
                    "grant_type": "authorization_code",
                },
            )
            tok_res.raise_for_status()
            access_tok = tok_res.json().get("access_token")
            info_res = client.get(
                "https://openidconnect.googleapis.com/v1/userinfo",
                headers={"Authorization": f"Bearer {access_tok}"},
            )
            info_res.raise_for_status()
            info = info_res.json()
        if not info.get("email") or not info.get("email_verified"):
            return _oauth_error_redirect("Google account email is not verified.")
        ip = request.client.host if request.client else None
        token_resp = auth_service.login_user_by_verified_oauth_email(db, info["email"], "Google", ip_address=ip)
        frag = urlencode({"access_token": token_resp.access_token, "refresh_token": token_resp.refresh_token})
        return RedirectResponse(url=f"{s.FRONTEND_URL.rstrip('/')}/oauth/callback#{frag}", status_code=302)
    except AppError as exc:
        return _oauth_error_redirect(exc.message)
    except Exception:
        return _oauth_error_redirect("Failed to verify Google authentication.")


@router.get("/oauth/microsoft/login")
def microsoft_oauth_login():
    s = get_settings()
    if not (s.MICROSOFT_CLIENT_ID.strip() and s.MICROSOFT_CLIENT_SECRET.strip()):
        return _oauth_error_redirect(
            "Microsoft Sign-In is not configured. Set MICROSOFT_CLIENT_ID and MICROSOFT_CLIENT_SECRET in backend/.env."
        )
    redirect_uri = f"{s.BACKEND_PUBLIC_URL.rstrip('/')}{s.API_V1_PREFIX}/auth/oauth/microsoft/callback"
    tenant = s.MICROSOFT_TENANT_ID.strip() or "common"
    params = urlencode(
        {
            "client_id": s.MICROSOFT_CLIENT_ID,
            "redirect_uri": redirect_uri,
            "response_type": "code",
            "scope": "openid email profile User.Read",
            "state": _create_oauth_state("microsoft"),
            "response_mode": "query",
        }
    )
    return RedirectResponse(
        url=f"https://login.microsoftonline.com/{tenant}/oauth2/v2.0/authorize?{params}", status_code=302
    )


@router.get("/oauth/microsoft/callback")
def microsoft_oauth_callback(
    request: Request,
    code: str | None = Query(None),
    state: str | None = Query(None),
    error: str | None = Query(None),
    db: Session = Depends(get_db),
):
    s = get_settings()
    if error:
        return _oauth_error_redirect(f"Microsoft sign-in was cancelled or denied ({error}).")
    if not code or not state or not _verify_oauth_state(state, "microsoft"):
        return _oauth_error_redirect("Invalid or expired Microsoft OAuth state.")
    redirect_uri = f"{s.BACKEND_PUBLIC_URL.rstrip('/')}{s.API_V1_PREFIX}/auth/oauth/microsoft/callback"
    tenant = s.MICROSOFT_TENANT_ID.strip() or "common"
    try:
        with httpx.Client(timeout=15.0) as client:
            tok_res = client.post(
                f"https://login.microsoftonline.com/{tenant}/oauth2/v2.0/token",
                data={
                    "client_id": s.MICROSOFT_CLIENT_ID,
                    "client_secret": s.MICROSOFT_CLIENT_SECRET,
                    "code": code,
                    "redirect_uri": redirect_uri,
                    "grant_type": "authorization_code",
                    "scope": "openid email profile User.Read",
                },
            )
            tok_res.raise_for_status()
            access_tok = tok_res.json().get("access_token")
            me_res = client.get(
                "https://graph.microsoft.com/v1.0/me",
                headers={"Authorization": f"Bearer {access_tok}"},
            )
            me_res.raise_for_status()
            me = me_res.json()
        email = me.get("mail") or me.get("userPrincipalName")
        if not email:
            return _oauth_error_redirect("Microsoft account did not provide an email address.")
        ip = request.client.host if request.client else None
        token_resp = auth_service.login_user_by_verified_oauth_email(db, email, "Microsoft", ip_address=ip)
        frag = urlencode({"access_token": token_resp.access_token, "refresh_token": token_resp.refresh_token})
        return RedirectResponse(url=f"{s.FRONTEND_URL.rstrip('/')}/oauth/callback#{frag}", status_code=302)
    except AppError as exc:
        return _oauth_error_redirect(exc.message)
    except Exception:
        return _oauth_error_redirect("Failed to verify Microsoft authentication.")


@router.post("/refresh", response_model=TokenResponse)
def refresh(payload: RefreshRequest, db: Session = Depends(get_db)):
    return auth_service.refresh_session(db, payload.refresh_token)


@router.post("/logout")
def logout(
    payload: LogoutRequest | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    auth_service.logout_user(db, current_user, payload.refresh_token if payload else None)
    return {"message": "Signed out successfully"}


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    return auth_service.request_password_reset(db, payload.email)


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    auth_service.reset_password(db, payload)
    return {"message": "Password has been reset successfully. You may now sign in."}


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    auth_service.change_password(db, current_user, payload)
    return {"message": "Password updated successfully"}


@router.get("/me", response_model=UserProfileResponse)
def get_me(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return auth_service.build_user_profile(db, current_user)


@router.patch("/me", response_model=UserProfileResponse)
def update_me(
    payload: UpdateProfileRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return auth_service.update_own_profile(db, current_user, payload)
