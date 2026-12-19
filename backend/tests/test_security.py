"""Unit tests for security primitives, Argon2id hashing, JWT tokens, and rate limiter."""
import sys
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.exceptions import AppError
from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.main import app
from app.middleware.rate_limit import InMemoryRateLimiter


def test_argon2id_hash_and_verify():
    raw = "CaliboStrong#2026"
    hashed = hash_password(raw)
    assert hashed != raw
    assert hashed.startswith("$argon2id$")
    assert verify_password(raw, hashed) is True
    assert verify_password("wrong-password", hashed) is False


def test_jwt_access_token_roundtrip():
    token = create_access_token(user_id=42, role="trainer", email="trainer@caliboaiacademy.in")
    payload = decode_access_token(token)
    assert payload["sub"] == "42"
    assert payload["role"] == "trainer"
    assert payload["type"] == "access"


def test_hash_token_is_deterministic_sha256():
    digest = hash_token("sample-refresh-token")
    assert len(digest) == 64
    assert digest == hash_token("sample-refresh-token")


def test_rate_limiter_blocks_excess_requests():
    limiter = InMemoryRateLimiter(max_requests=3, window_seconds=60)
    limiter.check("login:127.0.0.1")
    limiter.check("login:127.0.0.1")
    limiter.check("login:127.0.0.1")
    with pytest.raises(AppError) as exc_info:
        limiter.check("login:127.0.0.1")
    assert exc_info.value.status_code == 429


def test_fastapi_openapi_and_protected_route_guard():
    client = TestClient(app)
    resp = client.get("/openapi.json")
    assert resp.status_code == 200
    assert "/api/v1/auth/login" in resp.json()["paths"]

    unauth = client.get("/api/v1/dashboard/admin")
    assert unauth.status_code == 401
