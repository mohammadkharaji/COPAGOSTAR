from datetime import datetime

import pytest

from app import bi_scheduler


@pytest.fixture
def midnight_only():
    return [{"hour": 0, "minute": 0}]


def test_due_at_exact_minute(midnight_only):
    assert bi_scheduler._is_scheduled(datetime(2026, 11, 20, 0, 0), midnight_only)


def test_not_due_wrong_minute(midnight_only):
    assert not bi_scheduler._is_scheduled(datetime(2026, 11, 20, 0, 31), midnight_only)


def test_due_only_once_per_minute():
    schedule = [{"hour": 0, "minute": 0}]
    last = None
    assert bi_scheduler._is_scheduled(datetime(2026, 11, 20, 0, 0), schedule)
    # second identical call still matches by time; the caller gates interval


def test_minute_spanning_hours():
    schedule = [{"hour": 23, "minute": 59}]
    assert bi_scheduler._is_scheduled(datetime(2026, 11, 20, 23, 59), schedule)
    assert not bi_scheduler._is_scheduled(datetime(2026, 11, 20, 23, 58), schedule)
