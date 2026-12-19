# Database Data Dictionary — `Attendance Tracking` (MySQL 8.0, `utf8mb4`)

All 23 tables use `InnoDB`, `utf8mb4_unicode_ci`, surrogate `BIGINT` / `INT` primary keys, `created_at` / `updated_at` timestamps, and `RESTRICT` foreign-key actions on academic/historical entities.

| # | Table | Purpose | Key Columns & Constraints |
| :-: | :--- | :--- | :--- |
| 1 | `roles` | System roles (`admin`, `trainer`, `learner`) | `id` PK, `name` UNIQUE, `display_name`, `description` |
| 2 | `permissions` | Fine-grained RBAC capability keys | `id` PK, `code` UNIQUE, `module`, `description` |
| 3 | `role_permissions` | Role-to-permission mapping | `role_id` FK, `permission_id` FK, PK(`role_id`, `permission_id`) |
| 4 | `users` | Centralized login & identity | `id` PK, `email` UNIQUE, `username` UNIQUE, `password_hash`, `role_id` FK, `full_name`, `mobile_number`, `status` (`active`/`inactive`), `last_login_at` |
| 5 | `refresh_tokens` | Revocable session refresh tokens | `id` PK, `user_id` FK, `token_hash` UNIQUE, `expires_at`, `revoked_at`, `remember_me` |
| 6 | `password_reset_tokens` | Single-use expiring reset tokens | `id` PK, `user_id` FK, `token_hash` UNIQUE, `expires_at`, `used_at` |
| 7 | `courses` | Training programs (e.g., DIET, AI Academy) | `id` PK, `code` UNIQUE, `name` UNIQUE, `description`, `duration_weeks`, `is_active` |
| 8 | `batches` | Training batches | `id` PK, `batch_code` UNIQUE, `name` UNIQUE, `course_id` FK, `start_date`, `end_date`, `status` (`active`/`completed`/`inactive`) |
| 9 | `trainers` | Trainer academic profiles | `id` PK, `trainer_code` UNIQUE, `user_id` UNIQUE FK, `specialization`, `joining_date`, `status` |
| 10 | `learners` | Learner academic profiles | `id` PK, `learner_code` UNIQUE, `user_id` UNIQUE FK, `course_id` FK, `joining_date`, `status` |
| 11 | `trainer_batches` | Trainer-to-batch assignment history | `id` PK, `trainer_id` FK, `batch_id` FK, `assigned_from`, `assigned_to`, `is_active`, `active_flag` TINYINT NULL, `UNIQUE(trainer_id, batch_id, active_flag)` |
| 12 | `learner_batches` | Learner enrollment & transfer history | `id` PK, `learner_id` FK, `batch_id` FK, `assigned_from`, `assigned_to`, `is_active`, `active_flag` TINYINT NULL, `transfer_reason`, `assigned_by` FK, `UNIQUE(learner_id, active_flag)` |
| 13 | `attendance_submissions` | Batch submission audit & idempotency | `id` PK, `batch_id` FK, `attendance_date`, `submitted_by` FK, `idempotency_key` UNIQUE NULL, `total_marked`, `submitted_at` |
| 14 | `attendance` | Daily learner attendance records | `id` PK, `learner_id` FK, `batch_id` FK, `attendance_date`, `status` (`present`/`absent`/`late`/`on_leave`), `remarks`, `leave_application_id` FK NULL, `is_half_day_leave`, `is_locked_by_leave`, `submission_id` FK NULL, `marked_by` FK, `updated_by` FK NULL, `UNIQUE(learner_id, batch_id, attendance_date)` |
| 15 | `attendance_audit_logs` | Immutable attendance correction trail | `id` PK, `attendance_id` FK, `learner_id` FK, `batch_id` FK, `attendance_date`, `old_status`, `new_status`, `old_remarks`, `new_remarks`, `reason`, `corrected_by` FK, `corrected_at` |
| 16 | `leave_applications` | Learner leave requests | `id` PK, `learner_id` FK, `batch_id` FK, `leave_type` (`full_day`/`half_day`), `half_day_session` (`first_half`/`second_half` NULL), `from_date`, `to_date`, `leave_days` DECIMAL(5,2), `reason`, `status` (`pending`/`approved`/`rejected`/`cancelled`), `submitted_at`, `decided_by` FK NULL, `decided_at`, `reviewer_remarks` |
| 17 | `leave_approvals` | Immutable leave decision history | `id` PK, `leave_application_id` FK, `action` (`approved`/`rejected`/`cancelled`), `acted_by` FK, `remarks`, `acted_at` |
| 18 | `leave_documents` | Supporting attachments metadata | `id` PK, `leave_application_id` FK, `original_filename`, `stored_filename` UNIQUE, `mime_type`, `file_size_bytes`, `uploaded_by` FK, `uploaded_at` |
| 19 | `holidays` | Academy & batch holidays | `id` PK, `holiday_date`, `name`, `description`, `holiday_type` (`national`/`academy`/`batch_specific`), `batch_id` FK NULL, `is_active`, `created_by` FK |
| 20 | `working_day_settings` | Configurable weekly working schedule | `id` PK, `day_of_week` (0–6) UNIQUE, `day_name`, `is_working_day`, `updated_by` FK NULL |
| 21 | `academy_settings` | Configurable academy rules & preferences | `id` PK, `setting_key` UNIQUE, `setting_value`, `value_type`, `description`, `updated_by` FK NULL |
| 22 | `notifications` | User in-app notifications | `id` PK, `user_id` FK, `title`, `message`, `event_type`, `entity_type`, `entity_id`, `action_url`, `is_read`, `read_at`, `created_at` |
| 23 | `activity_logs` | System-wide admin & workflow audit | `id` PK, `actor_id` FK NULL, `action`, `entity_type`, `entity_id`, `summary`, `details_json`, `ip_address`, `created_at` |
