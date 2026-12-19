"""API v1 router aggregator."""
from fastapi import APIRouter

from app.api.v1 import (
    assignments,
    attendance,
    audit_logs,
    auth,
    batches,
    dashboard,
    health,
    holidays,
    learners,
    leaves,
    notifications,
    reports,
    settings as settings_router,
    trainers,
)

api_v1_router = APIRouter()
api_v1_router.include_router(health.router)
api_v1_router.include_router(auth.router)
api_v1_router.include_router(dashboard.router)
api_v1_router.include_router(batches.router)
api_v1_router.include_router(trainers.router)
api_v1_router.include_router(learners.router)
api_v1_router.include_router(assignments.router)
api_v1_router.include_router(attendance.router)
api_v1_router.include_router(leaves.router)
api_v1_router.include_router(reports.router)
api_v1_router.include_router(holidays.router)
api_v1_router.include_router(notifications.router)
api_v1_router.include_router(settings_router.router)
api_v1_router.include_router(audit_logs.router)
