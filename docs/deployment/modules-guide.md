# Authentication, Attendance & Leave Module Documentation

## 1. Authentication & RBAC
- **Password Security:** Argon2id (`argon2-cffi`) with random per-password salt.
- **Sessions:** Short-lived JWT access token (`30m`) + revocable SHA-256-hashed refresh token (`7d`, or `30d` with Remember Me). Refresh tokens rotate on every `/auth/refresh` call.
- **Object-Level Authorization:** Every Trainer endpoint verifies active `trainer_batches` membership; every Learner endpoint restricts queries to `current_user.learner_profile.id`. Inactive users are blocked on both login and every token-authenticated request.

## 2. Daily Attendance & Audit Trail
- **Uniqueness:** Enforced via `UNIQUE(learner_id, batch_id, attendance_date)` and `attendance_submissions.idempotency_key`.
- **Approved Leave Protection:** Approved leaves appear automatically as locked `On Leave` rows and cannot be overwritten by ordinary submission.
- **Corrections:** Every modification writes an immutable row in `attendance_audit_logs` storing `old_status`, `new_status`, `old_remarks`, `new_remarks`, `reason`, `corrected_by`, and `corrected_at`.

## 3. Leave Workflow & Attendance Sync
- **Validation:** Checks date order, half-day session, working days > 0, past-date policy, and overlap under `SELECT ... FOR UPDATE`.
- **Approval Sync:** Approving a leave atomically updates eligible working dates `<= today_ist()` to `on_leave` (`is_locked_by_leave = True`) and audits any prior status change.
- **Rejection/Cancellation:** Never silently turns unresolved days into `Absent`.
