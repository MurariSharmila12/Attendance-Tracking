"""Health check route verifying API and MySQL database connectivity."""
from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.timezone import now_ist
from app.database.session import get_db

router = APIRouter(tags=["Health"])


@router.get("/health")
def health_check(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
        db_name = db.execute(text("SELECT DATABASE()")).scalar_one_or_none()
        return {
            "status": "healthy",
            "application": settings.APP_NAME,
            "organization": settings.ORGANIZATION_NAME,
            "database_connected": True,
            "database_name": db_name,
            "timezone": settings.APP_TIMEZONE,
            "server_time_ist": now_ist().isoformat(),
        }
    except Exception:
        return JSONResponse(
            status_code=503,
            content={
                "status": "degraded",
                "application": settings.APP_NAME,
                "database_connected": False,
                "detail": "Database connection unavailable",
            },
        )
