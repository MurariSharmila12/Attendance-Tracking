# Stage B Testing & Verification Report — Calibo AI Academy Attendance Tracking

**Verification Date:** 2026-12-13 (`Asia/Kolkata`)  
**Environment:** Windows 11, Python 3.11.9, Node v24.21.0, MySQL Server `8.0.46` (`MySQL80` service)

---

## 1. Database Initialization & Migration Results
- **Database Created:** `` `Attendance Tracking` `` (`CHARACTER SET utf8mb4`, `COLLATE utf8mb4_unicode_ci`) via `backend/scripts/init_db.py`.
- **Unrelated Databases:** Preserved untouched (`college`, `college_db`, `college_dbs`, `company`, `ddl`, `food_delivery_db`, `scoreboard`, `sharmila`, `xyz_company`, system schemas).
- **Alembic Migration:** `alembic upgrade head` -> `0001_initial_schema` applied cleanly.
- **Tables Verified:** All `23` application tables (`InnoDB`, `utf8mb4`) + `alembic_version`.

---

## 2. Seed Data & Idempotency Verification (`backend/scripts/seed_dev.py`)
Executed twice; second run safely skipped insertion without duplicates.

| Entity | Verified MySQL Count |
| :--- | :---: |
| Administrators (`ADM001`) | 1 |
| Trainers (`TRN001`–`TRN010`) | 10 |
| Learners (`LRN0001`–`LRN0200`) | 200 |
| Courses (`CRS001`–`CRS006`) | 6 |
| Batches (`BAT001`–`BAT008`) | 8 |
| Attendance Records | 13,975 |
| Leave Applications (Total) | 64 (Approved: 25, Pending: 13, Rejected: 12, Cancelled: 14) |
| Notifications | 17 |
| Attendance Audit Logs | 10 |
| Activity Logs | 33 |

---

## 3. Automated & Browser Verification Summary

| Suite | Scope | Executed | Passed | Failed | Notes |
| :--- | :--- | :---: | :---: | :---: | :--- |
| Backend Unit (`pytest`) | `test_attendance_calc.py`, `test_security.py` | 10 | 10 | 0 | Includes exact 90.00% BRD example, Argon2id, JWT, rate limiter |
| Live MySQL Integration (`pytest`) | `test_api_integration.py` (`RUN_LIVE_DB_TESTS=1`) | 6 | 6 | 0 | Live DB health, 23 tables, RBAC, dev password reset, attendance idempotency/audit, leave approve->sync |
| Frontend Unit (`vitest`) | `src/__tests__/app.test.tsx` | 4 | 4 | 0 | StatusBadge, LoginPage validation/toggle, AttendanceMarkerView `Mark All Present` lock guard |
| Production Build (`tsc -b && vite build`) | Full TypeScript + Vite bundle | 1 | 1 | 0 | 0 TypeScript errors; built in 11.95s |
| Playwright E2E + Responsive (`stage_b.spec.ts`) | Admin/Trainer/Learner workflows, 6 viewports, 15 screenshots | 1 | 1 | 0 | 0 console errors, 0 HTTP 5xx, 0 horizontal overflow across `1920x1080`–`360x800` |

---

## 4. Bugs Discovered & Fixed During Stage B
1. **Alembic Logger `KeyError: 'qualname'`:** Added `qualname = sqlalchemy.engine` and `qualname = alembic` in `backend/alembic.ini` so `alembic upgrade head` executes cleanly.
2. **Dashboard & Report N+1 Query Latency:** Replaced per-learner metric loops with `compute_learners_metrics_bulk()` in `attendance_calc_service.py`, reducing `GET /api/v1/dashboard/admin` from `3.77s` to `1.37s` and speeding up monthly/batch reports.
3. **Non-Working Day Dashboard & Attendance Marking UX:** Because `2026-12-13` is Sunday (configured Non-Working Day), added a Non-Working Day notice + Latest Completed Working Day (`12 Dec 2026`) overview toggle on Admin & Trainer dashboards, plus a "Jump to Previous Working Day" shortcut in `AttendanceMarkerView.tsx`.
4. **Visual Issues Identified via Screenshot Inspection:**
   - Disabled Recharts initial animation (`isAnimationActive={false}`) so Donut and Bar charts render complete geometry immediately without mid-sweep gaps.
   - Adjusted Learner Dashboard KPI grid to 3 columns (`lg:grid-cols-3`) to eliminate label ellipsis truncation.
   - Replaced sticky bottom submit bar with an inline card footer in `AttendanceMarkerView.tsx` so full-page captures and tall tables have zero floating overlap.
   - Tightened `Sidebar.tsx` nav spacing so Admin links remain compact and accessible.
5. **Vitest / Playwright Spec Isolation:** Scoped `vite.config.ts` `test.include` to `['src/**/*.test.{ts,tsx}']` so `npm run test` no longer attempts to run Playwright specs.

---

## 5. Controlled Restart Verification
Stopped both Uvicorn (`8000`) and Vite (`5173`), restarted them, re-ran `verify_db.py`, `seed_dev.py`, and probed `/api/v1/health`, `/docs`, and `http://localhost:5173`. All records persisted intact with zero duplication.
