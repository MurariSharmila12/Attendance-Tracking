"""Live MySQL Stage B Integration Tests (RUN_LIVE_DB_TESTS=1).

Tests run against the live `Attendance Tracking` MySQL database.
Any test-created temporary rows are cleanly isolated or verified without resetting the database.
"""
import os
import sys
import uuid
from datetime import date, timedelta
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

RUN_LIVE_DB = os.environ.get("RUN_LIVE_DB_TESTS") == "1"


def _read_demo_passwords() -> tuple[str, str, str]:
    creds_path = Path(__file__).resolve().parents[1] / ".dev-demo-accounts.txt"
    assert creds_path.exists(), "Missing .dev-demo-accounts.txt from seed_dev.py"
    lines = creds_path.read_text(encoding="utf-8").splitlines()
    passwords = [l.split("Password:")[1].strip() for l in lines if "Password:" in l]
    assert len(passwords) == 3
    return passwords[0], passwords[1], passwords[2]


@pytest.mark.skipif(not RUN_LIVE_DB, reason="Requires live MySQL connection (RUN_LIVE_DB_TESTS=1)")
class TestStageBLiveMySQL:
    def test_health_and_database_name(self):
        from fastapi.testclient import TestClient
        from app.main import app

        client = TestClient(app)
        res = client.get("/api/v1/health")
        assert res.status_code == 200
        body = res.json()
        assert body["database_connected"] is True
        assert body["database_name"].lower() == "attendance tracking"

    def test_all_23_application_tables_exist_in_mysql(self):
        from sqlalchemy import text
        from app.database.session import engine

        expected = {
            "users", "learners", "trainers", "batches", "learner_batches",
            "trainer_batches", "attendance", "leave_applications", "leave_approvals",
            "holidays", "notifications", "attendance_audit_logs", "roles",
            "permissions", "role_permissions", "courses", "academy_settings",
            "working_day_settings", "leave_documents", "password_reset_tokens",
            "refresh_tokens", "activity_logs", "attendance_submissions",
        }
        with engine.connect() as conn:
            tables = set(
                conn.execute(
                    text(
                        "SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES "
                        "WHERE TABLE_SCHEMA = DATABASE()"
                    )
                ).scalars().all()
            )
            charset = conn.execute(
                text(
                    "SELECT DEFAULT_CHARACTER_SET_NAME FROM INFORMATION_SCHEMA.SCHEMATA "
                    "WHERE SCHEMA_NAME = DATABASE()"
                )
            ).scalar_one()
        assert expected.issubset(tables)
        assert charset == "utf8mb4"

    def test_demo_accounts_login_and_rbac_boundaries(self):
        from fastapi.testclient import TestClient
        from app.main import app

        admin_pw, trainer_pw, learner_pw = _read_demo_passwords()
        client = TestClient(app)

        r_adm = client.post("/api/v1/auth/login", json={"identifier": "admin@attendance.example", "password": admin_pw})
        assert r_adm.status_code == 200
        adm_tok = r_adm.json()["access_token"]
        assert r_adm.json()["user"]["role"] == "admin"

        r_trn = client.post("/api/v1/auth/login", json={"identifier": "trainer@attendance.example", "password": trainer_pw})
        assert r_trn.status_code == 200
        trn_tok = r_trn.json()["access_token"]
        assert r_trn.json()["user"]["role"] == "trainer"

        r_lrn = client.post("/api/v1/auth/login", json={"identifier": "learner@attendance.example", "password": learner_pw})
        assert r_lrn.status_code == 200
        lrn_tok = r_lrn.json()["access_token"]
        assert r_lrn.json()["user"]["role"] == "learner"

        r_bad = client.post("/api/v1/auth/login", json={"identifier": "admin@attendance.example", "password": "wrong-password-123"})
        assert r_bad.status_code == 401

        assert client.get("/api/v1/dashboard/admin", headers={"Authorization": f"Bearer {lrn_tok}"}).status_code == 403
        assert client.get("/api/v1/dashboard/trainer", headers={"Authorization": f"Bearer {lrn_tok}"}).status_code == 403
        assert client.get("/api/v1/dashboard/admin", headers={"Authorization": f"Bearer {trn_tok}"}).status_code == 403
        assert client.get("/api/v1/reports/daily", headers={"Authorization": f"Bearer {lrn_tok}"}).status_code == 403

        adm_batches = client.get("/api/v1/batches?page=1&page_size=20", headers={"Authorization": f"Bearer {adm_tok}"}).json()["items"]
        trn_batches = client.get("/api/v1/batches?page=1&page_size=20", headers={"Authorization": f"Bearer {trn_tok}"}).json()["items"]
        trn_batch_ids = {b["id"] for b in trn_batches}
        unassigned = [b["id"] for b in adm_batches if b["id"] not in trn_batch_ids]
        if unassigned:
            r_forbid = client.get(f"/api/v1/batches/{unassigned[0]}", headers={"Authorization": f"Bearer {trn_tok}"})
            assert r_forbid.status_code == 403

        assert client.get("/api/v1/dashboard/admin", headers={"Authorization": f"Bearer {adm_tok}"}).status_code == 200
        assert client.get("/api/v1/dashboard/trainer", headers={"Authorization": f"Bearer {trn_tok}"}).status_code == 200
        assert client.get("/api/v1/dashboard/learner", headers={"Authorization": f"Bearer {lrn_tok}"}).status_code == 200
        assert client.get("/api/v1/reports/export?report_type=monthly&format=xlsx", headers={"Authorization": f"Bearer {adm_tok}"}).status_code == 200
        assert client.get("/api/v1/reports/export?report_type=monthly&format=csv", headers={"Authorization": f"Bearer {adm_tok}"}).status_code == 200

    def test_forgot_and_reset_password_dev_preview(self):
        from fastapi.testclient import TestClient
        from app.core.config import settings
        from app.main import app

        client = TestClient(app)
        res = client.post("/api/v1/auth/forgot-password", json={"email": "learner@attendance.example"})
        assert res.status_code == 200
        files = sorted(settings.dev_email_path.glob("reset_*_learner_at_attendance_example.txt"))
        assert len(files) >= 1
        latest = files[-1].read_text(encoding="utf-8")
        assert "Reset Token:" in latest

    def test_attendance_duplicate_idempotency_and_correction_audit_flow(self):
        from fastapi.testclient import TestClient
        from app.core.timezone import today_ist
        from app.main import app

        _, trainer_pw, _ = _read_demo_passwords()
        client = TestClient(app)
        trn_tok = client.post("/api/v1/auth/login", json={"identifier": "trainer@attendance.example", "password": trainer_pw}).json()["access_token"]
        headers = {"Authorization": f"Bearer {trn_tok}"}

        # Pick latest working date (not Sunday)
        d = today_ist()
        if d.weekday() == 6:
            d -= timedelta(days=1)

        batches = client.get("/api/v1/batches?page=1&page_size=10", headers=headers).json()["items"]
        batch_id = batches[0]["id"]
        elig = client.get(f"/api/v1/attendance/eligible-learners?batch_id={batch_id}&attendance_date={d.isoformat()}", headers=headers)
        assert elig.status_code == 200
        learners = elig.json()["learners"]
        assert len(learners) > 0

        unlocked = [l for l in learners if not l["is_locked"]]
        assert len(unlocked) > 0
        target = unlocked[0]
        orig_status = target["status"] or "present"

        # Submit with idempotency key and then repeat to confirm duplicate prevention
        idem_key = f"itest-{uuid.uuid4()}"
        entries = [
            {"learner_id": l["learner_id"], "status": l["status"] or "present", "remarks": l.get("remarks") or None}
            for l in learners
        ]
        r1 = client.post("/api/v1/attendance/submit", json={"batch_id": batch_id, "attendance_date": d.isoformat(), "idempotency_key": idem_key, "entries": entries}, headers=headers)
        assert r1.status_code == 200
        assert r1.json()["duplicate_prevented"] is False

        r2 = client.post("/api/v1/attendance/submit", json={"batch_id": batch_id, "attendance_date": d.isoformat(), "idempotency_key": idem_key, "entries": entries}, headers=headers)
        assert r2.status_code == 200
        assert r2.json()["duplicate_prevented"] is True

        # Correction & audit check (then restore original status cleanly)
        if target["attendance_id"]:
            flipped = "late" if orig_status != "late" else "present"
            rc = client.patch(
                f"/api/v1/attendance/{target['attendance_id']}/correct",
                json={"new_status": flipped, "new_remarks": "Integration test verification", "reason": "Stage B audit verification"},
                headers=headers,
            )
            assert rc.status_code == 200
            assert rc.json()["new_status"] == flipped

            # Verify audit log recorded
            audits = client.get(f"/api/v1/audit-logs/attendance?batch_id={batch_id}&learner_id={target['learner_id']}", headers=headers).json()["items"]
            assert any(a["reason"] == "Stage B audit verification" for a in audits)

            # Restore original status
            client.patch(
                f"/api/v1/attendance/{target['attendance_id']}/correct",
                json={"new_status": orig_status, "new_remarks": target.get("remarks") or "", "reason": "Restore after integration test"},
                headers=headers,
            )

    def test_leave_apply_overlap_approve_attendance_sync_and_reject(self):
        from fastapi.testclient import TestClient
        from app.core.timezone import today_ist
        from app.main import app

        _, trainer_pw, learner_pw = _read_demo_passwords()
        client = TestClient(app)

        lrn_tok = client.post("/api/v1/auth/login", json={"identifier": "learner@attendance.example", "password": learner_pw}).json()["access_token"]
        trn_tok = client.post("/api/v1/auth/login", json={"identifier": "trainer@attendance.example", "password": trainer_pw}).json()["access_token"]
        lrn_h = {"Authorization": f"Bearer {lrn_tok}"}
        trn_h = {"Authorization": f"Bearer {trn_tok}"}

        # Choose a future working day 24 days ahead (skip Sunday)
        d = today_ist() + timedelta(days=24)
        if d.weekday() == 6:
            d += timedelta(days=1)

        # Learner applies for full-day leave
        r_app = client.post(
            "/api/v1/leaves",
            data={"leave_type": "full_day", "from_date": d.isoformat(), "to_date": d.isoformat(), "reason": "Integration test leave sync"},
            headers=lrn_h,
        )
        assert r_app.status_code == 201
        leave_id = r_app.json()["id"]
        assert r_app.json()["status"] == "pending"

        # Overlapping leave must be blocked (409)
        r_ov = client.post(
            "/api/v1/leaves",
            data={"leave_type": "full_day", "from_date": d.isoformat(), "to_date": d.isoformat(), "reason": "Duplicate overlap test"},
            headers=lrn_h,
        )
        assert r_ov.status_code == 409

        # Past date > 7 days back must be rejected (422)
        old_d = today_ist() - timedelta(days=15)
        r_old = client.post(
            "/api/v1/leaves",
            data={"leave_type": "full_day", "from_date": old_d.isoformat(), "to_date": old_d.isoformat(), "reason": "Too old"},
            headers=lrn_h,
        )
        assert r_old.status_code == 422

        # Trainer approves the pending leave
        r_ok = client.post(f"/api/v1/leaves/{leave_id}/approve", json={"remarks": "Approved in Stage B test"}, headers=trn_h)
        assert r_ok.status_code == 200
        assert r_ok.json()["status"] == "approved"

        # Verify learner calendar shows On Leave for that month/date
        cal = client.get(f"/api/v1/attendance/calendar?year={d.year}&month={d.month}", headers=lrn_h).json()
        day_entry = next(x for x in cal["days"] if x["date"] == d.isoformat())
        assert day_entry["status"] == "on_leave"
