# Data Flow Diagram (DFD) — Calibo AI Academy Attendance Tracking

## Level 0 & Level 1 Core Flows

```mermaid
flowchart TD
    Admin["Administrator"]
    Trainer["Trainer"]
    Learner["Learner"]

    AuthSvc["1.0 Authentication & RBAC"]
    AcadSvc["2.0 Batch, User & Assignment Service"]
    AttSvc["3.0 Daily Attendance & Audit Service"]
    LeaveSvc["4.0 Leave & Document Workflow"]
    CalcSvc["5.0 Attendance Calculation Engine"]
    RepSvc["6.0 Dashboard & Report Exporter"]
    NotifSvc["7.0 Notification Service"]

    DB[("MySQL: Attendance Tracking")]
    Files[("Local / Persistent Upload Storage")]

    Admin & Trainer & Learner -->|"Credentials / Tokens"| AuthSvc
    AuthSvc <-->|"users, roles, refresh_tokens"| DB

    Admin -->|"Batch, Trainer, Learner, Transfer, Holidays, Settings"| AcadSvc
    AcadSvc <-->|"batches, trainers, learners, learner_batches, trainer_batches, holidays, academy_settings"| DB

    Trainer & Admin -->|"Batch Date Selection & Attendance Marks"| AttSvc
    AttSvc <-->|"attendance, attendance_submissions, attendance_audit_logs"| DB
    AttSvc -->|"Submission & Correction Events"| NotifSvc

    Learner -->|"Leave Request + Optional File"| LeaveSvc
    LeaveSvc -->|"Authorized File Save"| Files
    Trainer & Admin -->|"Approve / Reject Decision + Remarks"| LeaveSvc
    LeaveSvc <-->|"leave_applications, leave_approvals, leave_documents"| DB
    LeaveSvc -->|"Sync Approved Leave to On Leave"| AttSvc
    LeaveSvc -->|"Leave Status Events"| NotifSvc

    DB -->|"Attendance, Holidays, Working Days, Leaves"| CalcSvc
    CalcSvc -->|"Unified Metrics & Percentages"| RepSvc
    RepSvc -->|"Dashboards, Tables, CSV, Excel"| Admin & Trainer & Learner
    NotifSvc <-->|"notifications"| DB
```
