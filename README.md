# Calibo AI Academy — Attendance Tracking System

A centralized, enterprise-grade, role-based **Attendance and Leave Tracking** web platform built for **Calibo AI Academy** using React, TypeScript, Tailwind CSS, Material UI, FastAPI, SQLAlchemy 2.0, Alembic, and MySQL 8.0 (`Attendance Tracking`).

---

## Problem Statement & Key Features
Calibo AI Academy runs multiple technical training batches concurrently. Manual attendance tracking leads to fragmented records, calculation errors on leaves/holidays, and lack of auditability. This platform centralizes attendance, leave approvals, and reporting under strict role-based access control.

- **Centralized Authentication & RBAC:** Single login page with Argon2id password hashing, HS256 JWT access + rotating refresh tokens, Firebase Google Sign-In (`POST /api/v1/auth/firebase/google`), Remember Me, rate limiting, inactive account blocking, and object-level backend authorization for Administrator, Trainer, and Learner roles.
- **Administrator Module:** Real-time MySQL dashboard (8 KPIs + Attendance Trends & Batch-wise Comparison charts), Course & Batch CRUD, Trainer & Learner management (including batch unassign), Batch assignments & atomic learner transfers (preserving historical attendance/leaves), Holiday & configurable Working-Day calendar, Attendance Analytics, Audit Trail, and Academy Policy Settings.
- **Trainer Module:** Scoped access strictly to assigned batches, interactive Daily Attendance Marking (`Present`, `Absent`, `Late`, locked `On Leave`, `Mark All Present`, idempotent transactions), audited corrections within the configured window, leave review, and batch reports.
- **Learner Module:** Personal dashboard with circular progress indicator, configurable attendance threshold alerts, Interactive Monthly Attendance Calendar with clickable day drawer, Full-Day / Half-Day leave application with optional file upload, pending leave cancellation, and notifications.
- **Single-Source Attendance Calculation Engine:** Implements `((Present + Late) / Countable Working Days) × 100` where `Countable Working Days = Eligible Working Days - Approved Leave Days`. Returns `90.00%` for the BRD validation case (`22` working, `16` Present, `2` Late, `2` Absent, `2` Approved Leave) and `N/A` when countable days equal zero.
- **Reporting & Exports:** Daily, Monthly, Individual Learner, and Batch-wise reports with search, sorting, server-side pagination, Print layout, CSV, and full-dataset Excel (`.xlsx`) exports.

---

## Technology Stack
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Material UI, React Router, Axios, TanStack Query, React Hook Form, Zod, Recharts, Lucide React
- **Backend:** Python 3.11, FastAPI, SQLAlchemy 2.0, Alembic, Pydantic v2, PyMySQL, Argon2-cffi, PyJWT, OpenPyXL, Uvicorn
- **Database:** MySQL 8.0 (`utf8mb4_unicode_ci`, `InnoDB`, 23 normalized tables)
- **Testing:** Pytest, Vitest, React Testing Library, Playwright

---

## Project Architecture
```text
attendance-tracking/
├── backend/
│   ├── alembic/              # Database migrations
│   ├── app/
│   │   ├── api/v1/           # Versioned REST endpoints
│   │   ├── core/             # Config, security, timezone (Asia/Kolkata), exceptions
│   │   ├── database/         # SQLAlchemy Base, engine, QueuePool session
│   │   ├── dependencies/     # JWT auth & object-level RBAC guards
│   │   ├── middleware/       # Login rate limiter
│   │   ├── models/           # All 23 normalized MySQL ORM models
│   │   ├── schemas/          # Pydantic v2 request/response contracts
│   │   ├── services/         # Business logic & calculation engine
│   │   └── main.py
│   ├── scripts/              # init_db.py, export_schema.py, seed_dev.py
│   ├── tests/                # Pytest unit & integration suites
│   ├── .env.example
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/
│   ├── public/               # Brand SVG favicon
│   ├── src/
│   │   ├── components/       # Common UI, Layout, Charts, Tables, AttendanceMarkerView
│   │   ├── context/          # AuthContext
│   │   ├── pages/            # auth/, admin/, trainer/, learner/
│   │   ├── routes/           # ProtectedRoute
│   │   ├── services/         # Axios client with refresh queue
│   │   ├── styles/           # Tailwind & MUI theme
│   │   ├── types/            # TypeScript contracts
│   │   └── utils/            # IST date utilities
│   ├── .env.example
│   ├── package.json
│   ├── nginx.conf
│   └── Dockerfile
├── database/
│   ├── schema/schema.sql     # Exported MySQL 8.0 DDL for all 23 tables
│   └── documentation/        # Data dictionary & relationship rules
├── docs/                     # BRD checklist, Mermaid drafts, screenshots & Stage B report
├── project_deliverables/     # Complete 17 academic deliverables (UML, DFD, ER, Schema, API, UI, Demo, Checklist)
├── understanding/            # 32-page Scenario Analysis PDF & HTML source
├── docker-compose.yml
├── start-backend.ps1
├── start-frontend.ps1
└── start-project.ps1
```

---

## Prerequisites
- Python 3.11+
- Node.js 20+ & npm
- MySQL Server 8.0+ (running locally) & MySQL Workbench 8.0 (optional)
- Git

---

## MySQL Configuration & Setup
1. Copy `backend/.env.example` to `backend/.env` (already pre-created for local dev) and set your MySQL credentials (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME="Attendance Tracking"`, `JWT_SECRET_KEY`).
   > **Safety Note:** Never commit `.env` or share credentials in chat/logs.
2. Create the **new** MySQL database safely (script stops automatically if `Attendance Tracking` already exists):
   ```powershell
   .\backend\.venv\Scripts\python.exe .\backend\scripts\init_db.py
   ```
3. Run Alembic migrations to create all 23 tables:
   ```powershell
   cd backend
   .\.venv\Scripts\alembic.exe upgrade head
   ```
4. Populate realistic development sample data (idempotent, dev-only):
   ```powershell
   .\.venv\Scripts\python.exe .\scripts\seed_dev.py
   ```
   Local demonstration credentials are written to `backend/.dev-demo-accounts.txt` (gitignored).

---

## Running Locally (Windows PowerShell)
- **Start Both Servers:**
  ```powershell
  .\start-project.ps1
  ```
- **Or Start Individually:**
  ```powershell
  .\start-backend.ps1
  .\start-frontend.ps1
  ```

### Local URLs
- **Frontend:** http://localhost:5173
- **Backend API:** http://localhost:8000
- **Swagger Documentation:** http://localhost:8000/docs
- **Health Check:** http://localhost:8000/api/v1/health

### Demonstration Accounts (Local Development Only)
- **Administrator (`ADM001`):** `admin@attendance.example`
- **Trainer (`TRN001`):** `trainer@attendance.example`
- **Learner (`LRN0001`):** `learner@attendance.example`
- Passwords are generated securely by `seed_dev.py` and stored locally in `backend/.dev-demo-accounts.txt` (gitignored).

---

## Testing Commands
- **Backend Unit & Live MySQL Integration Tests:**
  ```powershell
  $env:RUN_LIVE_DB_TESTS="1"
  .\backend\.venv\Scripts\pytest.exe .\backend\tests -v
  ```
- **Frontend Unit Tests:**
  ```powershell
  cd frontend
  npm run test
  ```
- **Playwright End-to-End Browser Tests:**
  ```powershell
  cd frontend
  npx playwright test --reporter=list
  ```
- **Frontend Production Build:**
  ```powershell
  cd frontend
  npm run build
  ```

---

## Troubleshooting
- **MySQL Access Denied / Connection Refused:** Ensure MySQL80 Windows Service is running and `DB_PASSWORD` in `backend/.env` matches your MySQL account.
- **Port 5173 or 8000 Busy:** `start-backend.ps1` automatically falls back to `8001` and Vite picks the next available port; update `VITE_API_BASE_URL` in `frontend/.env` and `CORS_ORIGINS` in `backend/.env` if ports change.

---

## Future Deployment
Production Dockerfiles (`backend/Dockerfile`, `frontend/Dockerfile`) and `docker-compose.yml` are ready. See [docs/deployment/deployment-guide.md](docs/deployment/deployment-guide.md) for HTTPS, backup/recovery, secrets, and production checklist.
