"""Focused tests for IST timezone utilities and trainer soft-deletion logic."""
from datetime import date, datetime, timezone
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest

from app.core.exceptions import ConflictError, NotFoundError
from app.core.timezone import APP_TZ, now_ist, today_ist, utc_now
from app.services import academic_service


def test_timezone_is_asia_kolkata():
    assert str(APP_TZ) == "Asia/Kolkata"
    ist_now = now_ist()
    assert ist_now.utcoffset().total_seconds() == 5 * 3600 + 30 * 60
    assert today_ist() == ist_now.date()
    naive_utc = utc_now()
    assert naive_utc.tzinfo is None


def test_delete_trainer_not_found():
    db = MagicMock()
    db.scalar.return_value = None
    with pytest.raises(NotFoundError):
        academic_service.delete_trainer(db, trainer_id=99999, actor_id=1)


def test_delete_trainer_already_inactive_raises_conflict():
    db = MagicMock()
    user = SimpleNamespace(id=10, full_name="Test Trainer", status="inactive")
    trainer = SimpleNamespace(id=5, user_id=10, trainer_code="TRN005", status="inactive", user=user)
    db.scalar.return_value = trainer
    with pytest.raises(ConflictError):
        academic_service.delete_trainer(db, trainer_id=5, actor_id=1)


def test_delete_trainer_soft_deletes_unassigns_batches_and_revokes_tokens(monkeypatch):
    db = MagicMock()
    user = SimpleNamespace(id=10, full_name="Test Trainer", status="active")
    trainer = SimpleNamespace(id=5, user_id=10, trainer_code="TRN005", status="active", user=user)
    tb1 = SimpleNamespace(id=1, trainer_id=5, batch_id=2, is_active=True, assigned_to=None)
    tok1 = SimpleNamespace(id=9, user_id=10, revoked_at=None)

    db.scalar.return_value = trainer
    db.scalars.side_effect = [
        MagicMock(all=MagicMock(return_value=[tb1])),
        MagicMock(all=MagicMock(return_value=[tok1])),
    ]
    monkeypatch.setattr(academic_service, "log_activity", MagicMock())

    res = academic_service.delete_trainer(db, trainer_id=5, actor_id=1)

    assert trainer.status == "inactive"
    assert user.status == "inactive"
    assert tb1.is_active is False
    assert isinstance(tb1.assigned_to, date)
    assert isinstance(tok1.revoked_at, datetime)
    assert res["unassigned_batches"] == 1
    assert res["status"] == "inactive"
    db.commit.assert_called_once()
