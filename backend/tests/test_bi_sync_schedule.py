import json
from pathlib import Path

import pytest

from app import bi_scheduler, config


@pytest.fixture(autouse=True)
def no_sync(monkeypatch):
    monkeypatch.setenv("PYTEST_CURRENT_TEST", "1")
    monkeypatch.setattr(bi_scheduler.bi_sync_service, "trigger_sync_background",
                        lambda: pytest.fail("must not sync in tests"))


def test_default_schedule_is_midnight_only(tmp_path, monkeypatch):
    monkeypatch.setattr(bi_scheduler, "_schedule_path", lambda: tmp_path / "missing.json")
    assert bi_scheduler.load_schedule() == [{"hour": 0, "minute": 0}]


def test_load_invalid_json_falls_back(tmp_path, monkeypatch):
    p = tmp_path / "bi_sync_schedule.json"
    p.write_text("not-json", encoding="utf-8")
    monkeypatch.setattr(bi_scheduler, "_schedule_path", lambda: p)
    assert bi_scheduler.load_schedule() == [{"hour": 0, "minute": 0}]


def test_load_valid_schedule(tmp_path, monkeypatch):
    p = tmp_path / "bi_sync_schedule.json"
    p.write_text(json.dumps([{"hour": 0, "minute": 0}, {"hour": 23, "minute": 59}, {"hour": 0, "minute": 0}]), encoding="utf-8")
    monkeypatch.setattr(bi_scheduler, "_schedule_path", lambda: p)
    assert bi_scheduler.load_schedule() == [{"hour": 0, "minute": 0}, {"hour": 23, "minute": 59}]


def test_load_drops_invalid_entries(tmp_path, monkeypatch):
    p = tmp_path / "bi_sync_schedule.json"
    p.write_text(json.dumps([{"hour": 25, "minute": 0}, {"hour": 5}, {"hour": 0, "minute": 70}, {"hour": 3, "minute": 15}]), encoding="utf-8")
    monkeypatch.setattr(bi_scheduler, "_schedule_path", lambda: p)
    assert bi_scheduler.load_schedule() == [{"hour": 3, "minute": 15}]


def test_save_and_load_roundtrip(tmp_path, monkeypatch):
    p = tmp_path / "bi_sync_schedule.json"
    monkeypatch.setattr(bi_scheduler, "_schedule_path", lambda: p)
    bi_scheduler.save_schedule([{"hour": 2, "minute": 30}, {"hour": 0, "minute": 0}])
    loaded = json.loads(p.read_text(encoding="utf-8"))
    assert loaded == [{"hour": 0, "minute": 0}, {"hour": 2, "minute": 30}]
    assert bi_scheduler.load_schedule() == [{"hour": 0, "minute": 0}, {"hour": 2, "minute": 30}]


def test_save_empty_schedule_is_accepted(tmp_path, monkeypatch):
    """Empty schedule is accepted and persisted; scheduler then has no automatic slots."""
    p = tmp_path / "bi_sync_schedule.json"
    monkeypatch.setattr(bi_scheduler, "_schedule_path", lambda: p)
    bi_scheduler.save_schedule([])
    loaded = json.loads(p.read_text(encoding="utf-8"))
    assert loaded == []
    assert bi_scheduler.load_schedule() == []
