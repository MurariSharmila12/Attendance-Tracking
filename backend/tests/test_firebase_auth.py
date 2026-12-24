"""Tests for Firebase Google authentication, AppError handling, and endpoint isolation."""
import json
import sys
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.exceptions import AppError
from app.database.session import get_db
from app.main import app
from app.services import auth_service


@pytest.fixture(autouse=True)
def reset_rate_limiter_and_overrides():
    from app.middleware.rate_limit import login_rate_limiter

    login_rate_limiter.reset()
    yield
    app.dependency_overrides.clear()
    login_rate_limiter.reset()


def _mock_db():
    db = MagicMock()
    app.dependency_overrides[get_db] = lambda: db
    return db


class TestFirebaseAppInitialization:
    def test_missing_firebase_credentials_raises_handled_app_error_503(self, monkeypatch):
        _mock_db()
        monkeypatch.setattr(auth_service.settings, "FIREBASE_CREDENTIALS_JSON", "")
        monkeypatch.setattr(auth_service.settings, "FIREBASE_CREDENTIALS_PATH", "")
        monkeypatch.setattr(auth_service.settings, "FIREBASE_PROJECT_ID", "")

        with patch("firebase_admin.get_app", side_effect=ValueError("No default app")):
            with pytest.raises(AppError) as exc_info:
                auth_service._get_firebase_app()

        assert exc_info.value.status_code == 503
        assert exc_info.value.code == "FIREBASE_NOT_CONFIGURED"

    def test_firebase_google_endpoint_returns_503_json_when_unconfigured(self, monkeypatch):
        _mock_db()
        monkeypatch.setattr(auth_service.settings, "FIREBASE_CREDENTIALS_JSON", "")
        monkeypatch.setattr(auth_service.settings, "FIREBASE_CREDENTIALS_PATH", "")
        monkeypatch.setattr(auth_service.settings, "FIREBASE_PROJECT_ID", "")

        client = TestClient(app)
        with patch("firebase_admin.get_app", side_effect=ValueError("No default app")):
            res = client.post("/api/v1/auth/firebase/google", json={"id_token": "dummy-token-value-12345"})

        assert res.status_code == 503
        body = res.json()
        assert body["error"]["code"] == "FIREBASE_NOT_CONFIGURED"

    def test_invalid_credentials_json_returns_503(self, monkeypatch):
        _mock_db()
        monkeypatch.setattr(auth_service.settings, "FIREBASE_CREDENTIALS_JSON", "{not-valid-json")
        monkeypatch.setattr(auth_service.settings, "FIREBASE_CREDENTIALS_PATH", "")
        monkeypatch.setattr(auth_service.settings, "FIREBASE_PROJECT_ID", "")

        client = TestClient(app)
        with patch("firebase_admin.get_app", side_effect=ValueError("No default app")):
            res = client.post("/api/v1/auth/firebase/google", json={"id_token": "dummy-token-value-12345"})

        assert res.status_code == 503
        assert res.json()["error"]["code"] == "FIREBASE_CREDENTIALS_INVALID"

    def test_malformed_certificate_structure_returns_503_without_leaking_secrets(self, monkeypatch):
        _mock_db()
        bad_payload = json.dumps({"type": "service_account", "private_key": "SECRET_KEY_SHOULD_NOT_LEAK"})
        monkeypatch.setattr(auth_service.settings, "FIREBASE_CREDENTIALS_JSON", bad_payload)
        monkeypatch.setattr(auth_service.settings, "FIREBASE_CREDENTIALS_PATH", "")
        monkeypatch.setattr(auth_service.settings, "FIREBASE_PROJECT_ID", "demo-proj")

        client = TestClient(app)
        with patch("firebase_admin.get_app", side_effect=ValueError("No default app")):
            with patch("firebase_admin.credentials.Certificate", side_effect=ValueError("Invalid PEM key")):
                res = client.post("/api/v1/auth/firebase/google", json={"id_token": "dummy-token-value-12345"})

        assert res.status_code == 503
        assert res.json()["error"]["code"] == "FIREBASE_INIT_FAILED"
        assert "SECRET_KEY_SHOULD_NOT_LEAK" not in res.text

    def test_credentials_json_normalizes_escaped_newlines_in_private_key(self, monkeypatch):
        payload = json.dumps({
            "type": "service_account",
            "project_id": "test-project",
            "private_key": "-----BEGIN PRIVATE KEY-----\\nABC\\n-----END PRIVATE KEY-----\\n",
            "client_email": "test@test-project.iam.gserviceaccount.com",
        })
        monkeypatch.setattr(auth_service.settings, "FIREBASE_CREDENTIALS_JSON", payload)
        monkeypatch.setattr(auth_service.settings, "FIREBASE_CREDENTIALS_PATH", "")
        monkeypatch.setattr(auth_service.settings, "FIREBASE_PROJECT_ID", "test-project")

        captured = {}

        def fake_cert(info):
            captured["info"] = info
            return MagicMock()

        with patch("firebase_admin.get_app", side_effect=ValueError("No default app")):
            with patch("firebase_admin.credentials.Certificate", side_effect=fake_cert):
                with patch("firebase_admin.initialize_app", return_value="mock-app"):
                    result = auth_service._get_firebase_app()

        assert result == "mock-app"
        assert "\\n" not in captured["info"]["private_key"]
        assert "\n" in captured["info"]["private_key"]


class TestFirebaseGoogleTokenVerification:
    def test_invalid_firebase_token_returns_401(self):
        from firebase_admin import auth as firebase_auth

        _mock_db()
        client = TestClient(app)
        with patch.object(auth_service, "_get_firebase_app", return_value="mock-app"):
            with patch(
                "firebase_admin.auth.verify_id_token",
                side_effect=firebase_auth.InvalidIdTokenError("bad token"),
            ):
                res = client.post("/api/v1/auth/firebase/google", json={"id_token": "invalid-token-1234567890"})

        assert res.status_code == 401
        assert res.json()["error"]["code"] == "FIREBASE_TOKEN_INVALID"

    def test_valid_firebase_token_issues_session(self):
        _mock_db()
        client = TestClient(app)
        fake_token_response = {
            "access_token": "jwt-access-token",
            "refresh_token": "jwt-refresh-token",
            "token_type": "bearer",
            "expires_in_minutes": 30,
            "user": {
                "id": 1,
                "email": "sharmila@example.com",
                "username": "sharmila",
                "full_name": "Sharmila Murari",
                "mobile_number": None,
                "role": "admin",
                "role_display_name": "Administrator",
                "status": "active",
                "batch_id": None,
                "batch_name": None,
                "course_name": None,
            },
        }
        with patch.object(auth_service, "_get_firebase_app", return_value="mock-app"):
            with patch(
                "firebase_admin.auth.verify_id_token",
                return_value={"email": "sharmila@example.com", "email_verified": True},
            ):
                with patch.object(auth_service, "login_user_by_verified_oauth_email", return_value=fake_token_response):
                    res = client.post("/api/v1/auth/firebase/google", json={"id_token": "valid-token-1234567890"})

        assert res.status_code == 200
        assert res.json()["user"]["email"] == "sharmila@example.com"


class TestOtherEndpointsIndependentOfFirebase:
    @pytest.mark.parametrize("role", ["admin", "trainer", "learner"])
    def test_demo_login_works_for_all_roles_without_firebase(self, role):
        _mock_db()
        client = TestClient(app)
        fake_resp = {
            "access_token": f"demo-{role}-token",
            "refresh_token": "demo-session-readonly",
            "token_type": "bearer",
            "expires_in_minutes": 120,
            "user": {
                "id": 10,
                "email": f"{role}@attendance.example",
                "username": role,
                "full_name": f"Demo {role.title()}",
                "mobile_number": None,
                "role": role,
                "role_display_name": role.title(),
                "status": "active",
                "batch_id": None,
                "batch_name": None,
                "course_name": None,
            },
        }
        with patch.object(auth_service, "login_demo_role", return_value=fake_resp):
            res = client.post("/api/v1/auth/demo-login", json={"role": role})

        assert res.status_code == 200
        assert res.json()["user"]["role"] == role

    def test_health_and_protected_endpoints_do_not_invoke_firebase(self):
        db = _mock_db()
        db.execute.return_value.scalar_one_or_none.return_value = "Attendance Tracking"
        client = TestClient(app)

        health_res = client.get("/api/v1/health")
        assert health_res.status_code == 200
        assert health_res.json()["status"] == "healthy"

        for path in [
            "/api/v1/auth/me",
            "/api/v1/leaves",
            "/api/v1/batches",
            "/api/v1/notifications",
            "/api/v1/dashboard/admin",
        ]:
            res = client.get(path)
            assert res.status_code == 401
            assert res.json()["error"]["code"] == "UNAUTHORIZED"
