"""In-memory sliding-window rate limiter for authentication endpoints."""
import time
from collections import defaultdict, deque
from threading import Lock
from typing import Deque, Dict

from fastapi import Request

from app.core.exceptions import AppError


class InMemoryRateLimiter:
    """Thread-safe sliding window rate limiter keyed by client IP + action."""

    def __init__(self, max_requests: int = 10, window_seconds: int = 60):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, key: str) -> None:
        now = time.monotonic()
        with self._lock:
            dq = self._hits[key]
            while dq and now - dq[0] > self.window_seconds:
                dq.popleft()
            if len(dq) >= self.max_requests:
                raise AppError(
                    message="Too many attempts. Please wait a minute before trying again.",
                    code="RATE_LIMITED",
                    status_code=429,
                )
            dq.append(now)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


login_rate_limiter = InMemoryRateLimiter(max_requests=15, window_seconds=60)


def check_login_rate_limit(request: Request) -> None:
    client_ip = request.client.host if request.client else "unknown"
    login_rate_limiter.check(f"login:{client_ip}")
