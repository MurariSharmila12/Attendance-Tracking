# Requirement Traceability Checklist

## 1. Functional Requirements (FR-01 through FR-20)

| ID | Requirement | Priority | Backend API / Service | Database Tables | Frontend Screen(s) | Stage B Status & Evidence |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **FR-01** | User authentication and login | High | `POST /api/v1/auth/login`, `/refresh`, `/logout`, `/forgot-password`, `/reset-password`, `/change-password` | `users`, `refresh_tokens`, `password_reset_tokens` | `LoginPage`, `ForgotPasswordPage`, `ResetPasswordPage`, `ChangePasswordPage` | **Completed and Verified** (`test_api_integration.py`, `01-login-page.png`, E2E login/logout) |
| **FR-02** | Role-based access control | High | `dependencies/auth.py` (`require_roles`, batch/learner scoping) | `roles`, `permissions`, `role_permissions`, `users` | `ProtectedRoute`, role-specific `Sidebar` | **Completed and Verified** (`test_demo_accounts_login_and_rbac_boundaries` 401/403 checks) |
| **FR-03** | Admin dashboard | High | `GET /api/v1/dashboard/admin` | `learners`, `trainers`, `batches`, `attendance`, `leave_applications`, `activity_logs` | `AdminDashboard` | **Completed and Verified** (`02-admin-dashboard.png`, `15-mobile-responsive-dashboard.png`) |
| **FR-04** | Batch management | High | `/api/v1/batches/*` (`academic_service.py`) | `batches`, `courses` | `BatchManagement` | **Completed and Verified** (`05-batch-management.png`, E2E batch table verification) |
| **FR-05** | Trainer management | High | `/api/v1/trainers/*` (`academic_service.py`) | `trainers`, `users` | `TrainerManagement` | **Completed and Verified** (`06-trainer-management.png`, 10 trainers verified) |
| **FR-06** | Learner management | High | `/api/v1/learners/*` (`academic_service.py`) | `learners`, `users`, `learner_batches` | `LearnerManagement` | **Completed and Verified** (`07-learner-management.png`, 200 learners + live search) |
| **FR-07** | Trainer-batch assignment | High | `POST /api/v1/assignments/trainers` | `trainer_batches`, `academy_settings` | `BatchAssignments` | **Completed and Verified** (10 seeded assignments + trainer scoping verified) |
| **FR-08** | Learner-batch assignment & transfer | High | `POST /api/v1/assignments/learners`, `/transfer` | `learner_batches`, `activity_logs` | `BatchAssignments`, `LearnerManagement` | **Completed and Verified** (206 enrollment rows incl. 6 historical transfers in MySQL) |
| **FR-09** | Daily attendance marking | High | `GET /api/v1/attendance/eligible-learners`, `POST /api/v1/attendance/submit` | `attendance`, `attendance_submissions`, `holidays`, `working_day_settings` | `MarkAttendance`, `AttendanceManagement` | **Completed and Verified** (`08-attendance-marking.png`, `test_attendance_duplicate_idempotency...`) |
| **FR-10** | Attendance correction | Medium | `PATCH /api/v1/attendance/{id}/correct` | `attendance`, `attendance_audit_logs` | `AttendanceCorrections`, `TrainerAttendanceHistory` | **Completed and Verified** (10 audit rows verified via API integration test) |
| **FR-11** | Learner leave application | High | `POST /api/v1/leaves`, `POST /api/v1/leaves/{id}/cancel` | `leave_applications`, `leave_documents` | `ApplyLeave`, `MyLeaveApplications` | **Completed and Verified** (`10-leave-application-form.png`, E2E half-day apply & cancel) |
| **FR-12** | Leave approval/rejection | High | `POST /api/v1/leaves/{id}/approve`, `/reject` | `leave_applications`, `leave_approvals`, `attendance` | `LeaveRequests`, `TrainerLeaveRequests` | **Completed and Verified** (`11-leave-approval-page.png`, `test_leave_apply_overlap_approve...`) |
| **FR-13** | Leave application history | High | `GET /api/v1/leaves`, `GET /api/v1/leaves/{id}` | `leave_applications`, `leave_approvals`, `leave_documents` | `LeaveHistory`, `TrainerLeaveHistory`, `MyLeaveApplications` | **Completed and Verified** (E2E leave history + MySQL status breakdown) |
| **FR-14** | Daily attendance reports | High | `GET /api/v1/reports/daily` | `attendance`, `learners`, `batches`, `leave_applications` | `DailyReports`, `TrainerReports` | **Completed and Verified** (API & UI implementation verified) |
| **FR-15** | Monthly attendance reports | High | `GET /api/v1/reports/monthly` | `attendance`, `holidays`, `working_day_settings`, `leave_applications` | `MonthlyReports`, `TrainerReports` | **Completed and Verified** (`12-monthly-attendance-report.png`, 200 rows paginated) |
| **FR-16** | Attendance percentage calculation | High | `attendance_calc_service.py` | `attendance`, `holidays`, `working_day_settings`, `academy_settings` | All Dashboards, Reports, `AttendanceCalendarPage` | **Completed and Verified** (`test_attendance_calc.py` 90.00% BRD case + live dashboards) |
| **FR-17** | Individual learner reports | High | `GET /api/v1/reports/individual/{learner_id}` | `learners`, `learner_batches`, `attendance`, `leave_applications` | `IndividualReports`, `MyAttendance` | **Completed and Verified** (`13-individual-learner-report.png`, `04-learner-dashboard.png`) |
| **FR-18** | Batch-wise reports | High | `GET /api/v1/reports/batch-wise` | `batches`, `trainer_batches`, `learner_batches`, `attendance` | `BatchReports`, `TrainerReports` | **Completed and Verified** (live comparison charts & batch report endpoint) |
| **FR-19** | Notifications | Medium | `/api/v1/notifications/*` (`notification_service.py`) | `notifications` | `TopBar` bell + `NotificationsPage` | **Completed and Verified** (17 DB notifications + TopBar unread badge verified) |
| **FR-20** | Excel/CSV report export | Medium | `GET /api/v1/reports/export` | Same as report queries | Export buttons on all report screens | **Completed and Verified** (`test_demo_accounts...` 200 OK `.xlsx` and `.csv` downloads) |

---

## 2. Mandatory Business Rules (BRD Section 10)

| Rule # | Business Rule | Enforcement Layer |
| :--- | :--- | :--- |
| **BR-01** | Every user has a unique login account (`email` & `username`). | DB `UNIQUE` constraints on `users.email`, `users.username` + Pydantic/service check. |
| **BR-02** | A learner belongs to at most one active batch at a time. | DB `UNIQUE(learner_id, active_flag)` on `learner_batches` + transactional transfer service. |
| **BR-03** | A batch can contain multiple learners. | One-to-many active `learner_batches` per `batch_id`. |
| **BR-04** | A trainer can be assigned to multiple batches. | Many-to-many `trainer_batches` with `UNIQUE(trainer_id, batch_id, active_flag)`. |
| **BR-05** | A batch can have multiple trainers only when permitted by Admin. | `academy_settings.allow_multiple_trainers_per_batch` enforced in `academic_service.py`. |
| **BR-06** | Attendance must be unique per learner, batch, and date. | DB `UNIQUE(learner_id, batch_id, attendance_date)` on `attendance` + service validation. |
| **BR-07** | Attendance marked only for active learners assigned to batch on that date. | `attendance_service.py` checks `learners.status == 'active'` and `assigned_from <= date <= assigned_to`. |
| **BR-08** | Leave applications submitted only by authenticated active learners. | `require_roles('learner')` + active learner verification. |
| **BR-09** | Leave applications approved/rejected only by authorized Admin or permitted Trainer. | `leave_service.py` checks `admin` OR (`trainer` + assigned batch + `trainer_final_leave_approval=True`). |
| **BR-10** | Approved leave automatically updates attendance (`On Leave`). | Transactional upsert in `leave_service.approve_leave` + `attendance_service.get_eligible_learners`. |
| **BR-11** | Pending leave is never treated as approved leave. | Calendar/marking displays `Pending Leave`; calculation excludes from `approved_leave_days`. |
| **BR-12** | Learners cannot modify attendance. | Backend RBAC rejects non-admin/trainer on submit/correct; learner UI is read-only. |
| **BR-13** | Trainers cannot access batches not assigned to them. | `verify_trainer_batch_access` across attendance, learners, leaves, dashboard, and reports. |
| **BR-14** | Admin can access all batches and attendance records. | Admin role bypasses batch filter restrictions. |
| **BR-15** | Attendance percentages recalculate dynamically when attendance or leave changes. | Real-time computation from current DB rows in `attendance_calc_service.py`. |
| **BR-16** | Historical records preserved on learner batch change. | `learner_batches` preserves closed rows; `attendance` and `leave_applications` retain `batch_id`. |
| **BR-17** | Prevent duplicate attendance and overlapping approved leave requests. | DB unique constraint + idempotency key + overlap query under `FOR UPDATE`. |
| **BR-18** | Every attendance correction recorded in `attendance_audit_logs`. | Atomic insert into `attendance_audit_logs` on every correction or leave-override update. |

---

## 3. Non-Functional Requirements (NFR)
1. **Security:** Argon2id hashing, HS256 JWT + hashed refresh tokens, object-level RBAC, login rate limiting, CORS allowlist, parameterized SQLAlchemy queries.
2. **Performance:** Indexed MySQL queries, SQLAlchemy connection pooling (`pool_size=10`, `max_overflow=20`), TanStack Query caching.
3. **Usability:** Responsive Tailwind + MUI design system (`360px` mobile to `1920px` desktop), keyboard focus, toast feedback, loading skeletons.
4. **Scalability:** Normalized 23-table schema, server-side pagination, stateless API workers.
5. **Data Integrity:** `InnoDB` transactions, `FOR UPDATE` locking, unique constraints, `RESTRICT` foreign keys on academic records.
6. **Maintainability:** Layered `api -> services -> models` architecture, TypeScript strict typing, single-source calculation service.
7. **Validation:** Zod + React Hook Form on frontend; Pydantic v2 + domain checks on backend.
8. **Auditability:** `attendance_audit_logs`, `leave_approvals`, `attendance_submissions`, `activity_logs`.
