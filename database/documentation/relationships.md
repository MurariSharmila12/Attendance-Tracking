# Database Relationships & Integrity Rules

## 1. Key Relational Guarantees
- **One Active Batch per Learner (`learner_batches`):** `active_flag` is `1` for the active enrollment and `NULL` for closed historical enrollments. Because MySQL allows multiple `NULL`s in a `UNIQUE(learner_id, active_flag)` index while rejecting duplicate `(learner_id, 1)`, the database guarantees at most one active batch per learner at any time while keeping unlimited historical enrollments.
- **No Duplicate Active Trainer Assignment (`trainer_batches`):** `UNIQUE(trainer_id, batch_id, active_flag)` prevents assigning the same trainer twice to the same active batch while preserving past assignment spans (`assigned_from` / `assigned_to`).
- **One Attendance Row per Learner, Batch, and Date (`attendance`):** `UNIQUE(learner_id, batch_id, attendance_date)` prevents duplicate daily records from concurrent submits or double-clicks.
- **Preserved Historical Records:** All foreign keys referencing `users`, `learners`, `trainers`, `batches`, `courses`, `attendance`, and `leave_applications` use `ON DELETE RESTRICT` so historical attendance and leave data cannot be accidentally cascade-deleted.
- **Leave-to-Attendance Linkage:** `attendance.leave_application_id` links directly to `leave_applications.id`, and `is_locked_by_leave` prevents ordinary daily attendance marking from overwriting an approved leave.
