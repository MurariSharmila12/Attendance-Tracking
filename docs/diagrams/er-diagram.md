# Entity Relationship Diagram — Attendance Tracking (23 Tables)

```mermaid
erDiagram
    roles ||--o{ users : "assigned_to"
    roles ||--o{ role_permissions : "grants"
    permissions ||--o{ role_permissions : "mapped_in"

    users ||--o| trainers : "profile"
    users ||--o| learners : "profile"
    users ||--o{ refresh_tokens : "sessions"
    users ||--o{ password_reset_tokens : "resets"
    users ||--o{ notifications : "receives"
    users ||--o{ activity_logs : "performs"

    courses ||--o{ batches : "runs"
    courses ||--o{ learners : "enrolled_in"

    trainers ||--o{ trainer_batches : "assigned"
    batches ||--o{ trainer_batches : "managed_by"

    learners ||--o{ learner_batches : "enrolled_history"
    batches ||--o{ learner_batches : "contains"

    batches ||--o{ attendance_submissions : "submitted_for"
    batches ||--o{ attendance : "recorded_for"
    learners ||--o{ attendance : "has_records"
    attendance_submissions ||--o{ attendance : "groups"
    attendance ||--o{ attendance_audit_logs : "audited_by"

    learners ||--o{ leave_applications : "applies"
    batches ||--o{ leave_applications : "during"
    leave_applications ||--o{ leave_approvals : "reviewed_in"
    leave_applications ||--o{ leave_documents : "attaches"
    leave_applications ||--o{ attendance : "syncs_on_leave"

    batches ||--o{ holidays : "optional_batch_holiday"
```
