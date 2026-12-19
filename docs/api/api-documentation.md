# REST API Documentation (`/api/v1`)

Interactive OpenAPI / Swagger UI is served at `GET /docs` and OpenAPI JSON at `GET /openapi.json`.

## Standard Error Format
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable error message",
    "details": null
  },
  "detail": "Human-readable error message"
}
```

## Endpoint Groups
- **Health:** `GET /api/v1/health` (verifies `SELECT 1` & active `DATABASE()`).
- **Authentication:** `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/change-password`, `GET|PATCH /auth/me`.
- **Dashboards:** `GET /dashboard/admin`, `GET /dashboard/trainer`, `GET /dashboard/learner`.
- **Academic CRUD & Assignments:** `/courses`, `/batches`, `/batches/{id}`, `/batches/{id}/status`, `/trainers`, `/trainers/{id}/status`, `/learners`, `/learners/{id}/status`, `POST /assignments/trainers`, `POST /assignments/learners`, `POST /assignments/transfer`, `GET /assignments/history`.
- **Attendance:** `GET /attendance/eligible-learners`, `POST /attendance/submit`, `PATCH /attendance/{id}/correct`, `GET /attendance/history`, `GET /attendance/summary`, `GET /attendance/calendar`.
- **Leave Management:** `POST /leaves` (multipart), `GET /leaves`, `GET /leaves/{id}`, `POST /leaves/{id}/approve`, `POST /leaves/{id}/reject`, `POST /leaves/{id}/cancel`, `GET /leaves/{id}/documents/{doc_id}`.
- **Reports & Exports:** `GET /reports/daily`, `GET /reports/monthly`, `GET /reports/individual/{learner_id}`, `GET /reports/batch-wise`, `GET /reports/export?report_type=&format=xlsx|csv`.
- **System:** `/holidays`, `/notifications`, `/settings`, `/audit-logs/attendance`, `/audit-logs/activity`.
