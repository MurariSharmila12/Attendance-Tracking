# Business Requirement Understanding — Calibo AI Academy Attendance Tracking

## 1. Executive Summary
**Application Name:** Attendance Tracking  
**Organization:** Calibo AI Academy  
**Target Database:** MySQL 8.0 (`Attendance Tracking`, `utf8mb4`)  
**Primary Users:** Administrator, Trainer, Learner  

Calibo AI Academy conducts multiple simultaneous technical training programs across batches (e.g., `DIET Path-1 Batch-1`, `DIET Path-2 Batch-1`, `DIET Path-2 Batch-2`, `AI Academy Batch-1`). Manual attendance tracking and leave reconciliation do not scale cleanly across batches, transfers, and monthly reporting. The platform centralizes daily attendance marking, leave applications & approvals, holiday & working-day governance, automated attendance percentage calculation, audit trails, notifications, and multi-format reporting.

---

## 2. Role Responsibilities & Boundaries

| Role | Scope | Core Capabilities | Hard Restrictions |
| :--- | :--- | :--- | :--- |
| **Administrator** | Academy-wide | Manage batches, trainers, learners, assignments & batch transfers; view/mark/correct any attendance; approve/reject leaves; configure holidays, working days, and academy policies; view audit logs and all reports/exports. | Cannot bypass audit logging for attendance corrections or permanently erase historical attendance/leave records via standard management actions. |
| **Trainer** | Assigned batches only | View assigned batches and learners; mark & submit daily attendance; correct attendance within configured correction window; review leave applications for assigned batches; approve/reject leave if authorized by Admin; export assigned-batch reports. | Cannot create/delete batches, access unassigned batches, or override approved leave without authorized correction flow. |
| **Learner** | Personal records only | View personal attendance metrics, interactive monthly calendar, and daily remarks; apply for full-day/half-day leave with optional supporting file; cancel own pending leave; view leave history & notifications. | Cannot mark/edit attendance, approve own leave, cancel/edit decided leaves, or view any other learner's data. |

---

## 3. Core Business Workflows
1. **Academic Setup:** Admin creates courses, batches, trainer accounts, and learner accounts, then assigns trainers and learners to batches. Learner batch transfers close the active enrollment (`assigned_to`) and create a new enrollment (`assigned_from`) while preserving all past attendance and leaves.
2. **Daily Attendance Marking:** Trainer selects an assigned batch and date (default today in `Asia/Kolkata`, future dates blocked). System verifies holiday/working-day status and loads eligible active learners enrolled on that date, auto-populating approved leave as locked `On Leave` and flagging `Pending Leave`. Trainer marks `Present`, `Absent`, `Late`, or keeps `On Leave` and submits atomically with idempotency protection.
3. **Leave Application & Approval:** Learner submits `Full Day` or `Half Day` leave (with optional PDF/image document). Application enters `Pending` and notifies the trainer/admin. Authorized reviewer approves or rejects with remarks inside a row-locked DB transaction. Approval automatically syncs matching `attendance` rows to `On Leave` (auditing any overwritten status). Rejection/cancellation leaves non-approved days unmarked or preserves prior valid attendance—never silently turning unresolved days into `Absent`.
4. **Attendance Calculation (Single Source of Truth):**
   - `Present` = Attended (`1`)
   - `Late` = Attended (`1`, configurable)
   - `Absent` = Not attended (`0`, included in countable working days)
   - `Approved Leave` = Excluded from countable working days
   - `Holidays` & `Non-working Days` = Excluded from eligible working days
   - `Pending Leave` & `Unmarked` = Tracked separately as provisional/unresolved; never treated as `Absent`
   - Formula: `((Present + Late) / Countable Working Days) × 100`
   - **Mandatory BRD Validation Example:** `22` working days, `16` Present, `2` Late, `2` Absent, `2` Approved Leave → Countable = `22 - 2 = 20` → `(16 + 2) / 20 × 100 = 90%`.
   - Zero countable working days returns `N/A` (never divide by zero).

---

## 4. Unresolved Policies Configurable in Admin Settings (Pending Confirmation)
The BRD leaves four operational policies open to academy preference. All four are built as live database-backed `academy_settings` / `working_day_settings` controls with safe defaults:
1. **Half-Day Leave Attendance Calculation:** Defaulted to `exclude_half_day` (`0.5` day excluded from countable working days, `0.5` day remains countable). Alternatives supported: `half_present` and `exclude_full_day`.
2. **Default Working Days / Weekends:** Defaulted to Monday–Saturday working, Sunday non-working (`working_day_settings`), fully editable by Admin.
3. **Trainer Attendance Correction Window:** Defaulted to `3` days (`trainer_correction_window_days`), editable by Admin.
4. **Trainer Leave Approval & Past-Date Leave Policy:** Defaulted to `trainer_final_leave_approval = true` and `past_date_leave_policy = limited_days` (`7` days), editable by Admin.
