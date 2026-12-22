"""FastAPI application entry point for Calibo AI Academy — Attendance Tracking."""
import jwt
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.v1.router import api_v1_router
from app.core.config import settings
from app.core.exceptions import register_exception_handlers
from app.core.security import decode_access_token

_DEMO_ALLOWED_MUTATIONS = {
    "/api/v1/auth/login",
    "/api/v1/auth/demo-login",
    "/api/v1/auth/firebase/google",
    "/api/v1/auth/logout",
    "/api/v1/auth/refresh",
    "/api/v1/auth/forgot-password",
    "/api/v1/auth/reset-password",
}


def create_app() -> FastAPI:
    app = FastAPI(
        title=f"{settings.ORGANIZATION_NAME} — {settings.APP_NAME} API",
        description=(
            "Enterprise REST API for Calibo AI Academy centralized attendance tracking, "
            "leave management, batch administration, and analytics."
        ),
        version="1.0.0",
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
    )

    @app.middleware("http")
    async def demo_read_only_middleware(request: Request, call_next):
        if request.method in {"POST", "PUT", "PATCH", "DELETE"} and request.url.path not in _DEMO_ALLOWED_MUTATIONS:
            auth_header = request.headers.get("Authorization", "")
            if auth_header.startswith("Bearer "):
                token = auth_header.split(" ", 1)[1].strip()
                try:
                    payload = decode_access_token(token)
                    if payload.get("is_demo"):
                        return JSONResponse(
                            status_code=403,
                            content={
                                "detail": "Demo mode is read-only. Modifying records, approving leaves, or deleting users is disabled.",
                                "error_code": "DEMO_READ_ONLY",
                            },
                        )
                except jwt.PyJWTError:
                    pass
        return await call_next(request)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Idempotency-Key"],
    )

    register_exception_handlers(app)
    app.include_router(api_v1_router, prefix=settings.API_V1_PREFIX)

    @app.get("/", tags=["Health"])
    def root():
        return {
            "status": "ok",
            "application": settings.APP_NAME,
            "organization": settings.ORGANIZATION_NAME,
            "health": f"{settings.API_V1_PREFIX}/health",
            "docs": "/docs",
        }

    return app


app = create_app()
