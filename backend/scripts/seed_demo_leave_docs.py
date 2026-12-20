"""Idempotent script to attach 3 realistic fictional demo supporting documents to 3 separate leave requests."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import select
from app.core.config import settings
from app.database.session import SessionLocal
from app.models import LeaveApplication, LeaveDocument, User, Role

DEMO_DOCS = [
    {
        "stored_filename": "demo_sample_medical_certificate.pdf",
        "original_filename": "sample_medical_certificate.pdf",
        "mime_type": "application/pdf",
        "prefer_status": "pending",
        "reason": "[Demo Record] Experiencing acute viral fever; doctor advised 2 days of complete rest. Sample medical certificate attached.",
    },
    {
        "stored_filename": "demo_sample_hospital_appointment.pdf",
        "original_filename": "sample_hospital_appointment.pdf",
        "mime_type": "application/pdf",
        "prefer_status": "approved",
        "reason": "[Demo Record] Scheduled outpatient diagnostic follow-up at Northstar Specialty Hospital. Sample appointment confirmation attached.",
    },
    {
        "stored_filename": "demo_sample_family_function_invitation.png",
        "original_filename": "sample_family_function_invitation.png",
        "mime_type": "image/png",
        "prefer_status": "approved",
        "reason": "[Demo Record] Attending annual family reunion ceremony out of town. Sample family function invitation attached.",
    },
]


def main() -> int:
    db = SessionLocal()
    try:
        admin = db.scalar(select(User).join(Role).where(Role.name == "admin"))
        uploader_id = admin.id if admin else 1
        used_leave_ids = set(db.scalars(select(LeaveDocument.leave_application_id)).all())

        attached = 0
        for spec in DEMO_DOCS:
            existing = db.scalar(
                select(LeaveDocument).where(LeaveDocument.stored_filename == spec["stored_filename"])
            )
            if existing:
                continue

            file_path = settings.upload_path / spec["stored_filename"]
            if not file_path.exists():
                raise FileNotFoundError(f"Missing demo file: {file_path}")

            candidates = db.scalars(
                select(LeaveApplication)
                .where(LeaveApplication.status == spec["prefer_status"])
                .order_by(LeaveApplication.id.desc())
            ).all()
            target = next((lv for lv in candidates if lv.id not in used_leave_ids), None)
            if not target:
                all_lvs = db.scalars(select(LeaveApplication).order_by(LeaveApplication.id.desc())).all()
                target = next((lv for lv in all_lvs if lv.id not in used_leave_ids), None)
            if not target:
                raise RuntimeError("No available leave application found to attach demo document.")

            used_leave_ids.add(target.id)
            target.reason = spec["reason"]
            db.add(
                LeaveDocument(
                    leave_application_id=target.id,
                    original_filename=spec["original_filename"],
                    stored_filename=spec["stored_filename"],
                    mime_type=spec["mime_type"],
                    file_size_bytes=file_path.stat().st_size,
                    uploaded_by=uploader_id,
                )
            )
            attached += 1

        db.commit()
        print(f"DEMO_LEAVE_DOCS_SEEDED_OK attached={attached}")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
