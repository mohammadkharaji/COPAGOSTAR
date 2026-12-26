"""BI scheduling, separate from HTTP routing and report calculations."""
import asyncio
import json
import logging
import os
from datetime import datetime, timedelta
from pathlib import Path

from . import bi_sync_service, config, digest_tiers, intelligence

logger = logging.getLogger(__name__)

# minimum gap between scheduled triggers so two iterations cannot double-trigger
_MIN_INTERVAL_SECONDS = 60

_DEFAULT_SCHEDULE = [{"hour": 0, "minute": 0}]


def _schedule_path() -> Path:
    return config.bi_sync_schedule_path()


def load_schedule() -> list[dict[str, int]]:
    """Load admin-edited schedule from data/bi_sync_schedule.json.

    Falls back to midnight-only (00:00) on missing/invalid file. An explicit
    empty list ``[]`` is preserved (manual sync only). Entries are validated
    hour 0-23 / minute 0-59; invalid entries are dropped.
    """
    try:
        raw = json.loads(_schedule_path().read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return [dict(e) for e in _DEFAULT_SCHEDULE]
    if not isinstance(raw, list):
        return [dict(e) for e in _DEFAULT_SCHEDULE]
    if len(raw) == 0:
        return []
    seen: set[tuple[int, int]] = set()
    schedule: list[dict[str, int]] = []
    for entry in raw:
        try:
            hour = int(entry["hour"])
            minute = int(entry["minute"])
        except (KeyError, TypeError, ValueError):
            continue
        if not (0 <= hour <= 23 and 0 <= minute <= 59):
            continue
        key = (hour, minute)
        if key in seen:
            continue
        seen.add(key)
        schedule.append({"hour": hour, "minute": minute})
    schedule.sort(key=lambda e: e["hour"] * 60 + e["minute"])
    return schedule or [dict(e) for e in _DEFAULT_SCHEDULE]


def _is_scheduled(now: datetime, schedule: list[dict[str, int]]) -> bool:
    return any(
        e["hour"] == now.hour and e["minute"] == now.minute for e in schedule
    )


async def run():
    """Sync at admin-configured times only (single-leader across workers).

    On every 30s iteration:
      * re-reads the admin-edited schedule file so changes take effect without restart,
      * fires one sync for each configured minute matched,
      * skips concurrent triggers while a sync is already running.
    """
    if "PYTEST_CURRENT_TEST" in os.environ:
        return
    leader_lock = None
    while leader_lock is None:
        leader_lock = bi_sync_service.acquire_file_lock("scheduler.lock")
        if leader_lock is None:
            await asyncio.sleep(60)
    last_trigger: datetime | None = None
    schedule: list[dict[str, int]] = []
    try:
        while True:
            try:
                await asyncio.sleep(30)
                schedule = load_schedule()
                now = datetime.now()
                if _is_scheduled(now, schedule) and (
                    last_trigger is None
                    or (now - last_trigger).total_seconds() >= _MIN_INTERVAL_SECONDS
                ):
                    bi_sync_service.trigger_sync_background()
                    last_trigger = now
                try:
                    await asyncio.to_thread(intelligence.maybe_send_scheduled_digest)
                except Exception:
                    logger.exception("Scheduled Executive Digest check failed")
                try:
                    await asyncio.to_thread(digest_tiers.maybe_send_scheduled_tier_digests)
                except Exception:
                    logger.exception("Scheduled Tiered Digest check failed")
            except Exception:
                logger.exception("BI scheduler iteration failed")
                await asyncio.sleep(60)
    finally:
        try:
            leader_lock.close()
        except Exception:
            pass


def save_schedule(schedule: list[dict[str, int]]) -> None:
    """Persist admin-edited schedule atomically (admin-only endpoint).

    Accepts empty list (no scheduled sync). When schedule is empty,
    the BI scheduler will only run manual syncs.
    """
    cleaned = [
        {"hour": min(max(int(e["hour"]), 0), 23),
         "minute": min(max(int(e["minute"]), 0), 59)} for e in schedule
    ]
    seen: set[tuple[int, int]] = set()
    unique: list[dict[str, int]] = []
    for e in cleaned:
        k = (e["hour"], e["minute"])
        if k not in seen:
            seen.add(k)
            unique.append(e)
    unique.sort(key=lambda e: e["hour"] * 60 + e["minute"])
    _schedule_path().parent.mkdir(parents=True, exist_ok=True)
    tmp = _schedule_path().with_suffix(".json.tmp")
    tmp.write_text(json.dumps(unique, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, _schedule_path())
