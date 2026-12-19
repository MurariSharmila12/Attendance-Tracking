# Final Demonstration Guide — Calibo AI Academy

1. Ensure `MySQL80` is running and start both servers with `.\start-project.ps1`.
2. Open `backend/.dev-demo-accounts.txt` for the generated development credentials:
   - **Administrator (`ADM001`):** `admin@attendance.example`
   - **Trainer (`TRN001`):** `trainer@attendance.example`
   - **Learner (`LRN0001`):** `learner@attendance.example`
3. **Recommended Role-Testing Sequence:**
   - **Learner (`learner@attendance.example`):** Review personal attendance dashboard (`LRN0001`, `DIET 2027 Batch-1`), inspect Interactive Attendance Calendar (`Present`, `Late`, `Pending Leave`, `Non-working Day`), submit a leave application, and cancel a pending request.
   - **Trainer (`trainer@attendance.example`):** Review assigned batches (`DIET 2027 Batch-1`, `DIET 2027 Batch-2`, `AI Academy Batch-1`), open Mark Attendance on a working day, verify locked `On Leave` protection, submit or correct attendance, and approve/reject pending leave requests.
   - **Administrator (`admin@attendance.example`):** Inspect 8 academy-wide KPIs & 4 charts, manage batches/trainers/learners/transfers, inspect Audit Logs, generate Daily/Monthly/Individual/Batch-wise reports, export Excel/CSV, and adjust Academy Settings.
