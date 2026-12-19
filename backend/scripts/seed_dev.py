"""Idempotent development seed script for Calibo AI Academy — Attendance Tracking.

Populates ONLY the newly created `Attendance Tracking` database in development mode.
Refuses to run when APP_ENV != 'development'.
"""
import os
import random
import secrets
import sys
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import select

from app.core.config import settings
from app.core.security import hash_password
from app.core.timezone import today_ist, utc_now
from app.database.session import SessionLocal
from app.models import (
    Attendance,
    AttendanceAuditLog,
    AttendanceSubmission,
    Batch,
    Course,
    Holiday,
    Learner,
    LearnerBatch,
    LeaveApplication,
    LeaveApproval,
    Notification,
    Permission,
    Role,
    RolePermission,
    Trainer,
    TrainerBatch,
    User,
)
from app.services.settings_service import ensure_default_settings, log_activity

FIRST_NAMES = [
    "Aarav", "Vivaan", "Aditya", "Vihaan", "Arjun", "Sai", "Reyansh", "Ayaan", "Krishna", "Ishaan",
    "Shaurya", "Atharv", "Advik", "Pranav", "Rohan", "Karthik", "Siddharth", "Nikhil", "Varun", "Manish",
    "Ananya", "Diya", "Aadhya", "Pari", "Anika", "Navya", "Myra", "Sara", "Ira", "Meera",
    "Kavya", "Riya", "Sneha", "Pooja", "Priya", "Neha", "Shruti", "Divya", "Tanvi", "Nandini",
    "Harsh", "Dev", "Yash", "Gaurav", "Abhishek", "Deepak", "Suresh", "Ramesh", "Vikram", "Kiran",
]
LAST_NAMES = [
    "Sharma", "Verma", "Patel", "Reddy", "Nair", "Iyer", "Kulkarni", "Joshi", "Deshmukh", "Gupta",
    "Singh", "Kumar", "Mehta", "Malhotra", "Choudhary", "Agarwal", "Bhat", "Rao", "Pillai", "Menon",
    "Mishra", "Tiwari", "Pandey", "Dubey", "Saxena", "Bansal", "Kapoor", "Khanna", "Srinivasan", "Das",
]

TRAINER_SPECS = [
    ("Dr. Arvind Krishnan", "trainer@attendance.example", "Artificial Intelligence and Machine Learning"),
    ("Meenakshi Sundaram", "meenakshi.sundaram@attendance.example", "Python Programming & Data Engineering"),
    ("Rajeshwar Kulkarni", "rajeshwar.kulkarni@attendance.example", "Generative AI & LLM Systems"),
    ("Sunita Deshpande", "sunita.deshpande@attendance.example", "Full Stack Development"),
    ("Prashant Nair", "prashant.nair@attendance.example", "Data Engineering & Cloud Pipelines"),
    ("Anjali Menon", "anjali.menon@attendance.example", "Software Development & Testing"),
    ("Vikramaditya Rao", "vikramaditya.rao@attendance.example", "Computer Vision & Deep Learning"),
    ("Nidhi Chawla", "nidhi.chawla@attendance.example", "Natural Language Processing"),
    ("Sandeep Chatterjee", "sandeep.chatterjee@attendance.example", "Applied Mathematics & Statistics"),
    ("Deepika Venkataraman", "deepika.venkataraman@attendance.example", "Prompt Engineering & AI Workflows"),
]

LEAVE_REASONS = [
    "Personal work",
    "Family function",
    "Medical appointment",
    "Academic examination",
    "Travel",
    "Family emergency",
]


def main() -> int:
    if settings.APP_ENV != "development":
        print("REFUSED: Seed script only runs when APP_ENV=development.", file=sys.stderr)
        return 1

    rng = random.Random(20261213)
    today = today_ist()
    db = SessionLocal()

    try:
        existing_admin = db.scalar(select(User).where(User.email == "admin@attendance.example"))
        if existing_admin:
            print("Seed data already exists (admin@attendance.example found). Skipping duplicate insertion.")
            return 0

        admin_pw = os.environ.get("SEED_ADMIN_PASSWORD") or f"Adm#{secrets.token_urlsafe(8)}"
        trainer_pw = os.environ.get("SEED_TRAINER_PASSWORD") or f"Trn#{secrets.token_urlsafe(8)}"
        learner_pw = os.environ.get("SEED_LEARNER_PASSWORD") or f"Lrn#{secrets.token_urlsafe(8)}"

        admin_pw_hash = hash_password(admin_pw)
        trainer_pw_hash = hash_password(trainer_pw)
        learner_pw_hash = hash_password(learner_pw)

        roles_map: dict[str, Role] = {}
        for name, display, desc in [
            ("admin", "Administrator", "Full academy control"),
            ("trainer", "Trainer", "Assigned batch attendance and learner monitoring"),
            ("learner", "Learner", "Personal attendance and leave requests"),
        ]:
            r = Role(name=name, display_name=display, description=desc)
            db.add(r)
            db.flush()
            roles_map[name] = r

        perms_data = [
            ("manage_academy", "admin", "Manage batches, trainers, learners, settings"),
            ("mark_attendance", "attendance", "Mark and submit daily attendance"),
            ("correct_attendance", "attendance", "Correct submitted attendance with audit"),
            ("review_leaves", "leave", "Approve or reject leave requests"),
            ("apply_leave", "leave", "Submit and cancel own pending leave"),
            ("view_reports", "reports", "View and export authorized attendance reports"),
        ]
        for code, mod, desc in perms_data:
            p = Permission(code=code, module=mod, description=desc)
            db.add(p)
            db.flush()
            db.add(RolePermission(role_id=roles_map["admin"].id, permission_id=p.id))
            if code in {"mark_attendance", "correct_attendance", "review_leaves", "view_reports"}:
                db.add(RolePermission(role_id=roles_map["trainer"].id, permission_id=p.id))
            if code in {"apply_leave"}:
                db.add(RolePermission(role_id=roles_map["learner"].id, permission_id=p.id))

        admin_user = User(
            email="admin@attendance.example",
            username="ADM001",
            password_hash=admin_pw_hash,
            role_id=roles_map["admin"].id,
            full_name="Siddhartha Mukherjee",
            mobile_number="+91 98100 10001",
            status="active",
        )
        db.add(admin_user)
        db.flush()

        ensure_default_settings(db, updated_by=admin_user.id)

        courses_spec = [
            ("CRS001", "Artificial Intelligence and Machine Learning", "Supervised, unsupervised learning, and neural networks", 24),
            ("CRS002", "Python Programming", "Python fundamentals, OOP, and backend automation", 16),
            ("CRS003", "Full Stack Development", "React, TypeScript, FastAPI, and MySQL engineering", 20),
            ("CRS004", "Data Engineering", "SQL pipelines, ETL architecture, and cloud data lakes", 18),
            ("CRS005", "Generative AI", "LLMs, RAG pipelines, and agentic AI applications", 16),
            ("CRS006", "Software Development", "Data structures, system design, and QA automation", 20),
        ]
        courses: list[Course] = []
        for code, name, desc, wks in courses_spec:
            c = Course(code=code, name=name, description=desc, duration_weeks=wks, is_active=True)
            db.add(c)
            db.flush()
            courses.append(c)

        trainers: list[Trainer] = []
        for idx, (full_name, email, spec) in enumerate(TRAINER_SPECS, start=1):
            code = f"TRN{idx:03d}"
            u = User(
                email=email,
                username=code,
                password_hash=trainer_pw_hash,
                role_id=roles_map["trainer"].id,
                full_name=full_name,
                mobile_number=f"+91 98201 {10000 + idx}",
                status="active",
            )
            db.add(u)
            db.flush()
            tr = Trainer(
                trainer_code=code,
                user_id=u.id,
                specialization=spec,
                joining_date=today - timedelta(days=240 - idx * 5),
                status="active",
            )
            db.add(tr)
            db.flush()
            trainers.append(tr)

        batch_specs = [
            ("BAT001", "DIET 2027 Batch-1", courses[1], today - timedelta(days=95), today + timedelta(days=45), "active", 0.90),
            ("BAT002", "DIET 2027 Batch-2", courses[5], today - timedelta(days=92), today + timedelta(days=55), "active", 0.86),
            ("BAT003", "DIET 2027 Batch-3", courses[3], today - timedelta(days=88), today + timedelta(days=60), "active", 0.82),
            ("BAT004", "DIET 2028 Batch-1", courses[0], today - timedelta(days=82), today + timedelta(days=75), "active", 0.88),
            ("BAT005", "DIET 2028 Batch-2", courses[4], today - timedelta(days=78), today + timedelta(days=85), "active", 0.84),
            ("BAT006", "AI Academy Batch-1", courses[0], today - timedelta(days=94), today + timedelta(days=90), "active", 0.92),
            ("BAT007", "AI Academy Batch-2", courses[4], today - timedelta(days=210), today - timedelta(days=96), "completed", 0.89),
            ("BAT008", "Full Stack Development Batch-1", courses[2], today - timedelta(days=85), today + timedelta(days=70), "active", 0.78),
        ]
        batches: list[tuple[Batch, float]] = []
        for idx, (code, name, course, s_date, e_date, st, target_rate) in enumerate(batch_specs):
            b = Batch(
                batch_code=code,
                name=name,
                course_id=course.id,
                start_date=s_date,
                end_date=e_date,
                status=st,
                description=f"Calibo AI Academy cohort: {name}",
            )
            db.add(b)
            db.flush()
            batches.append((b, target_rate))

            if idx in {0, 1, 5}:
                primary_tr = trainers[0]
            else:
                primary_tr = trainers[(idx % (len(trainers) - 1)) + 1]
            db.add(
                TrainerBatch(
                    trainer_id=primary_tr.id,
                    batch_id=b.id,
                    assigned_from=s_date,
                    is_active=True,
                    active_flag=1,
                    assigned_by=admin_user.id,
                )
            )
            if idx in {1, 5}:
                co_tr = trainers[idx + 2]
                db.add(
                    TrainerBatch(
                        trainer_id=co_tr.id,
                        batch_id=b.id,
                        assigned_from=s_date,
                        is_active=True,
                        active_flag=1,
                        assigned_by=admin_user.id,
                    )
                )

        holiday_defs = [
            (today - timedelta(days=72), "Academy Foundation Day", "academy"),
            (today - timedelta(days=48), "Regional Academic Break", "academy"),
            (today - timedelta(days=25), "National Holiday", "national"),
            (today + timedelta(days=14), "Annual AI Symposium Break", "academy"),
        ]
        holiday_dates = set()
        for h_date, h_name, h_type in holiday_defs:
            db.add(
                Holiday(
                    holiday_date=h_date,
                    name=h_name,
                    description=f"Scheduled {h_type} holiday",
                    holiday_type=h_type,
                    batch_id=None,
                    is_active=True,
                    created_by=admin_user.id,
                )
            )
            holiday_dates.add(h_date)

        active_batches = [b for b, _ in batches if b.status == "active"]
        learners_by_batch: dict[int, list[Learner]] = {b.id: [] for b in active_batches}
        learner_tier: dict[int, float] = {}
        used_emails: set[str] = set()

        for i in range(1, 201):
            fname = FIRST_NAMES[(i * 3) % len(FIRST_NAMES)]
            lname = LAST_NAMES[(i * 7) % len(LAST_NAMES)]
            full_name = f"{fname} {lname}"
            code = f"LRN{i:04d}"

            if i == 1:
                email = "learner@attendance.example"
                full_name = "Aarav Sharma"
            else:
                email = f"{fname.lower()}.{lname.lower()}{i}@attendance.example"
                while email in used_emails:
                    email = f"{fname.lower()}.{lname.lower()}.{i}x@attendance.example"
            used_emails.add(email)

            target_batch = active_batches[(i - 1) % len(active_batches)]
            u = User(
                email=email,
                username=code,
                password_hash=learner_pw_hash,
                role_id=roles_map["learner"].id,
                full_name=full_name,
                mobile_number=f"+91 97{10000000 + i:08d}"[:14],
                status="active",
            )
            db.add(u)
            db.flush()

            join_offset = 0 if i <= 170 else rng.randint(5, 25)
            join_dt = target_batch.start_date + timedelta(days=join_offset)
            lrn = Learner(
                learner_code=code,
                user_id=u.id,
                course_id=target_batch.course_id,
                joining_date=join_dt,
                status="active",
            )
            db.add(lrn)
            db.flush()

            if i % 10 == 0:
                learner_tier[lrn.id] = -0.18
            elif i % 4 == 0:
                learner_tier[lrn.id] = -0.04
            else:
                learner_tier[lrn.id] = 0.05

            db.add(
                LearnerBatch(
                    learner_id=lrn.id,
                    batch_id=target_batch.id,
                    assigned_from=join_dt,
                    is_active=True,
                    active_flag=1,
                    assigned_by=admin_user.id,
                )
            )
            learners_by_batch[target_batch.id].append(lrn)

        db.flush()

        for t_idx in range(6):
            src_batch = active_batches[t_idx % len(active_batches)]
            dst_batch = active_batches[(t_idx + 1) % len(active_batches)]
            candidate = next((l for l in learners_by_batch[src_batch.id] if l.learner_code != "LRN0001"), None)
            if not candidate:
                continue
            transfer_date = today - timedelta(days=28 + t_idx * 3)
            enr = db.scalar(
                select(LearnerBatch).where(LearnerBatch.learner_id == candidate.id, LearnerBatch.is_active.is_(True))
            )
            if enr and transfer_date > enr.assigned_from:
                enr.is_active = False
                enr.active_flag = None
                enr.assigned_to = transfer_date - timedelta(days=1)
                db.flush()
                db.add(
                    LearnerBatch(
                        learner_id=candidate.id,
                        batch_id=dst_batch.id,
                        assigned_from=transfer_date,
                        is_active=True,
                        active_flag=1,
                        transfer_reason="Cohort schedule alignment",
                        assigned_by=admin_user.id,
                    )
                )
                candidate.course_id = dst_batch.course_id
                learners_by_batch[src_batch.id].remove(candidate)
                learners_by_batch[dst_batch.id].append(candidate)

        db.flush()

        all_enrs = db.scalars(select(LearnerBatch)).all()
        all_learners = db.scalars(select(Learner)).all()
        trainer_user_by_batch: dict[int, int] = {}
        for tb in db.scalars(select(TrainerBatch).where(TrainerBatch.is_active.is_(True))).all():
            tr = db.get(Trainer, tb.trainer_id)
            if tr and tb.batch_id not in trainer_user_by_batch:
                trainer_user_by_batch[tb.batch_id] = tr.user_id

        approved_cells: dict[tuple[int, int, date], tuple[int, bool]] = {}

        def next_working_day(d: date, step: int = 1) -> date:
            while d.weekday() == 6 or d in holiday_dates:
                d += timedelta(days=step)
            return d

        for idx, lrn in enumerate(all_learners[:60]):
            enr = db.scalar(
                select(LearnerBatch).where(LearnerBatch.learner_id == lrn.id, LearnerBatch.is_active.is_(True))
            )
            if not enr:
                continue
            reviewer_uid = trainer_user_by_batch.get(enr.batch_id, admin_user.id)
            reason = LEAVE_REASONS[idx % len(LEAVE_REASONS)]
            mod = idx % 5

            if mod in {0, 4}:
                is_half = (idx % 10 == 4)
                l_start = next_working_day(today - timedelta(days=rng.randint(5, 45)), -1)
                if l_start < enr.assigned_from:
                    continue
                l_end = l_start if is_half else next_working_day(l_start + timedelta(days=1 if idx % 10 == 0 else 0), 1)
                if l_end >= today:
                    l_end = l_start
                days_dec = Decimal("0.50") if is_half else Decimal(str((l_end - l_start).days + 1))
                lv = LeaveApplication(
                    learner_id=lrn.id,
                    batch_id=enr.batch_id,
                    leave_type="half_day" if is_half else "full_day",
                    half_day_session="first_half" if is_half else None,
                    from_date=l_start,
                    to_date=l_end,
                    leave_days=days_dec,
                    reason=reason,
                    status="approved",
                    submitted_at=utc_now() - timedelta(days=6),
                    decided_by=reviewer_uid,
                    decided_at=utc_now() - timedelta(days=5),
                    reviewer_remarks="Approved after review",
                )
                db.add(lv)
                db.flush()
                db.add(
                    LeaveApproval(
                        leave_application_id=lv.id,
                        action="approved",
                        acted_by=reviewer_uid,
                        remarks="Approved after review",
                    )
                )
                cur_d = l_start
                while cur_d <= l_end:
                    if cur_d.weekday() != 6 and cur_d not in holiday_dates:
                        approved_cells[(lrn.id, enr.batch_id, cur_d)] = (lv.id, is_half)
                    cur_d += timedelta(days=1)

            elif mod == 1:
                is_half = (idx % 2 == 1)
                p_date = next_working_day(today + timedelta(days=rng.randint(1, 5)), 1)
                db.add(
                    LeaveApplication(
                        learner_id=lrn.id,
                        batch_id=enr.batch_id,
                        leave_type="half_day" if is_half else "full_day",
                        half_day_session="second_half" if is_half else None,
                        from_date=p_date,
                        to_date=p_date,
                        leave_days=Decimal("0.50") if is_half else Decimal("1.00"),
                        reason=reason,
                        status="pending",
                        submitted_at=utc_now() - timedelta(hours=rng.randint(2, 48)),
                    )
                )

            elif mod == 2:
                r_date = next_working_day(today - timedelta(days=rng.randint(8, 35)), -1)
                lv = LeaveApplication(
                    learner_id=lrn.id,
                    batch_id=enr.batch_id,
                    leave_type="full_day",
                    from_date=r_date,
                    to_date=r_date,
                    leave_days=Decimal("1.00"),
                    reason=reason,
                    status="rejected",
                    submitted_at=utc_now() - timedelta(days=10),
                    decided_by=reviewer_uid,
                    decided_at=utc_now() - timedelta(days=9),
                    reviewer_remarks="Mandatory hands-on workshop scheduled",
                )
                db.add(lv)
                db.flush()
                db.add(
                    LeaveApproval(
                        leave_application_id=lv.id,
                        action="rejected",
                        acted_by=reviewer_uid,
                        remarks="Mandatory hands-on workshop scheduled",
                    )
                )
            else:
                c_date = next_working_day(today + timedelta(days=rng.randint(6, 12)), 1)
                lv = LeaveApplication(
                    learner_id=lrn.id,
                    batch_id=enr.batch_id,
                    leave_type="full_day",
                    from_date=c_date,
                    to_date=c_date,
                    leave_days=Decimal("1.00"),
                    reason=reason,
                    status="cancelled",
                    submitted_at=utc_now() - timedelta(days=4),
                    decided_by=lrn.user_id,
                    decided_at=utc_now() - timedelta(days=3),
                )
                db.add(lv)
                db.flush()
                db.add(
                    LeaveApproval(
                        leave_application_id=lv.id,
                        action="cancelled",
                        acted_by=lrn.user_id,
                        remarks="Cancelled by learner",
                    )
                )

        lrn1 = db.scalar(select(Learner).where(Learner.learner_code == "LRN0001"))
        if lrn1:
            enr1 = db.scalar(select(LearnerBatch).where(LearnerBatch.learner_id == lrn1.id, LearnerBatch.is_active.is_(True)))
            if enr1:
                p_dt = next_working_day(today + timedelta(days=2), 1)
                db.add(
                    LeaveApplication(
                        learner_id=lrn1.id,
                        batch_id=enr1.batch_id,
                        leave_type="full_day",
                        from_date=p_dt,
                        to_date=p_dt,
                        leave_days=Decimal("1.00"),
                        reason="Academic examination",
                        status="pending",
                        submitted_at=utc_now() - timedelta(hours=4),
                    )
                )

        db.flush()

        start_window = today - timedelta(days=90)
        for batch_idx, (b, base_rate) in enumerate(batches):
            if b.status != "active":
                continue
            submitter_uid = trainer_user_by_batch.get(b.id, admin_user.id)
            cur = max(start_window, b.start_date)
            while cur <= today:
                if cur.weekday() == 6 or cur in holiday_dates:
                    cur += timedelta(days=1)
                    continue
                if cur == today and batch_idx >= 4:
                    cur += timedelta(days=1)
                    continue

                day_delta = rng.uniform(-0.08, 0.05)
                if cur.weekday() == 5:
                    day_delta -= 0.05
                if cur.weekday() == 0:
                    day_delta -= 0.02

                day_enrs = [
                    e
                    for e in all_enrs
                    if e.batch_id == b.id
                    and e.assigned_from <= cur
                    and (e.assigned_to is None or e.assigned_to >= cur)
                ]
                if not day_enrs:
                    cur += timedelta(days=1)
                    continue

                sub = AttendanceSubmission(
                    batch_id=b.id,
                    attendance_date=cur,
                    submitted_by=submitter_uid,
                    total_marked=len(day_enrs),
                    submitted_at=utc_now() - timedelta(days=(today - cur).days),
                )
                db.add(sub)
                db.flush()

                for e in day_enrs:
                    lv_tuple = approved_cells.get((e.learner_id, b.id, cur))
                    if lv_tuple:
                        lv_id, is_half = lv_tuple
                        db.add(
                            Attendance(
                                learner_id=e.learner_id,
                                batch_id=b.id,
                                attendance_date=cur,
                                status="on_leave",
                                remarks="Half-day approved leave" if is_half else "Approved Leave",
                                leave_application_id=lv_id,
                                is_half_day_leave=is_half,
                                is_locked_by_leave=True,
                                submission_id=sub.id,
                                marked_by=submitter_uid,
                            )
                        )
                        continue

                    eff_rate = min(0.98, max(0.55, base_rate + day_delta + learner_tier.get(e.learner_id, 0.0)))
                    roll = rng.random()
                    if roll < eff_rate - 0.07:
                        st = "present"
                        rem = None
                    elif roll < eff_rate:
                        st = "late"
                        rem = "Arrived 10 mins after session start"
                    else:
                        st = "absent"
                        rem = None

                    db.add(
                        Attendance(
                            learner_id=e.learner_id,
                            batch_id=b.id,
                            attendance_date=cur,
                            status=st,
                            remarks=rem,
                            submission_id=sub.id,
                            marked_by=submitter_uid,
                        )
                    )
                cur += timedelta(days=1)

        db.flush()

        sample_absents = db.scalars(select(Attendance).where(Attendance.status == "absent").limit(8)).all()
        for att in sample_absents:
            att.status = "late"
            att.remarks = "Corrected after verifying biometric check-in"
            att.updated_by = admin_user.id
            db.add(
                AttendanceAuditLog(
                    attendance_id=att.id,
                    learner_id=att.learner_id,
                    batch_id=att.batch_id,
                    attendance_date=att.attendance_date,
                    old_status="absent",
                    new_status="late",
                    old_remarks=None,
                    new_remarks=att.remarks,
                    reason="Verified late biometric check-in log",
                    corrected_by=admin_user.id,
                )
            )

        demo_trainer = trainers[0]
        demo_learner = lrn1 or all_learners[0]
        db.add_all(
            [
                Notification(
                    user_id=admin_user.id,
                    title="Academic Database Initialized",
                    message="200 learners, 10 trainers, and 8 batches loaded into Attendance Tracking.",
                    event_type="SYSTEM_READY",
                    action_url="/admin/dashboard",
                ),
                Notification(
                    user_id=demo_trainer.user_id,
                    title="Pending Leave Requests",
                    message="Learners in your assigned batches have pending leave requests awaiting review.",
                    event_type="LEAVE_SUBMITTED",
                    action_url="/trainer/leaves/requests",
                ),
                Notification(
                    user_id=demo_learner.user_id,
                    title="Leave Application Submitted",
                    message="Your leave application is pending review by your trainer.",
                    event_type="LEAVE_SUBMITTED",
                    action_url="/learner/leaves",
                ),
            ]
        )
        log_activity(
            db,
            admin_user.id,
            "DEV_SEED_COMPLETED",
            "system",
            None,
            "Seeded Calibo AI Academy dataset (1 admin, 10 trainers, 8 batches, 200 learners)",
        )
        db.commit()

        creds_file = Path(__file__).resolve().parents[1] / ".dev-demo-accounts.txt"
        creds_file.write_text(
            "Calibo AI Academy - Local Development Demonstration Accounts\n"
            "=============================================================\n"
            "1. Administrator (ADM001):\n"
            "   Email:    admin@attendance.example\n"
            f"   Password: {admin_pw}\n\n"
            "2. Trainer (TRN001):\n"
            "   Email:    trainer@attendance.example\n"
            f"   Password: {trainer_pw}\n\n"
            "3. Learner (LRN0001):\n"
            "   Email:    learner@attendance.example\n"
            f"   Password: {learner_pw}\n",
            encoding="utf-8",
        )
        print("SUCCESS: Seeded development data and wrote credentials to backend/.dev-demo-accounts.txt")
        return 0
    except Exception as exc:
        db.rollback()
        print(f"ERROR during seed: {exc}", file=sys.stderr)
        raise
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
