# System Architecture — Calibo AI Academy Attendance Tracking

```mermaid
flowchart TB
    subgraph Client["Frontend SPA (React 18 + Vite + TypeScript)"]
        UI["Tailwind CSS + Material UI + Lucide Icons + Recharts"]
        State["TanStack Query + React Hook Form + Zod + AuthContext"]
        Axios["Axios API Client (JWT Bearer + Refresh Queue)"]
    end

    subgraph Server["Backend API (Python 3.11 + FastAPI + Uvicorn)"]
        Routes["/api/v1/* Modular Routers + RBAC Dependencies + Rate Limiter"]
        Services["Business Services (Auth, Academic, Attendance, AttendanceCalc, Leave, Dashboard, Report, Notification)"]
        ORM["SQLAlchemy 2.0 ORM + Alembic Migrations (QueuePool)"]
    end

    subgraph Storage["Persistence Layer"]
        MySQL[("MySQL 8.0 Database: Attendance Tracking (utf8mb4, InnoDB)")]
        Uploads[("Protected Uploads Directory (leave_documents)")]
    end

    UI --> State --> Axios
    Axios -->|"HTTPS / JSON + Multipart"| Routes
    Routes --> Services --> ORM -->|"PyMySQL Parameterized Queries"| MySQL
    Services --> Uploads
```
