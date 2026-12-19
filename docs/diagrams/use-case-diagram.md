# Use Case Diagram — Calibo AI Academy Attendance Tracking

```mermaid
flowchart LR
    Admin["Administrator"]
    Trainer["Trainer"]
    Learner["Learner"]

    subgraph Auth["Authentication & Profile"]
        UC1["Sign In / Sign Out"]
        UC2["Reset / Change Password"]
        UC3["View Profile & Notifications"]
    end

    subgraph Academic["Academic Administration"]
        UC4["Manage Courses & Batches"]
        UC5["Manage Trainers & Learners"]
        UC6["Assign Trainers & Learners"]
        UC7["Transfer Learner Between Batches"]
        UC8["Configure Holidays & Working Days"]
        UC9["Configure Academy Policies"]
    end

    subgraph Attendance["Attendance Operations"]
        UC10["Mark Daily Batch Attendance"]
        UC11["Correct Attendance (Audited)"]
        UC12["View Attendance History & Calendar"]
    end

    subgraph Leave["Leave Management"]
        UC13["Apply for Leave (Full / Half Day)"]
        UC14["Cancel Pending Leave"]
        UC15["Approve / Reject Leave"]
    end

    subgraph Reports["Reports & Audit"]
        UC16["View Role-Scoped Dashboards"]
        UC17["Generate Daily / Monthly / Batch / Individual Reports"]
        UC18["Export Excel & CSV Reports"]
        UC19["Inspect Audit & Activity Logs"]
    end

    Admin --> UC1 & UC2 & UC3
    Admin --> UC4 & UC5 & UC6 & UC7 & UC8 & UC9
    Admin --> UC10 & UC11 & UC12
    Admin --> UC15
    Admin --> UC16 & UC17 & UC18 & UC19

    Trainer --> UC1 & UC2 & UC3
    Trainer --> UC10 & UC11 & UC12
    Trainer --> UC15
    Trainer --> UC16 & UC17 & UC18

    Learner --> UC1 & UC2 & UC3
    Learner --> UC12
    Learner --> UC13 & UC14
    Learner --> UC16
```
