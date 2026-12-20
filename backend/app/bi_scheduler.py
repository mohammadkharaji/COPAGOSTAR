"""BI scheduling, separate from HTTP routing and report calculations."""
import asyncio
import logging
import os
import time
from datetime import datetime

from . import bi_sync_service, digest_tiers, intelligence

logger = logging.getLogger(__name__)


async def run():
    """Sync nightly at 00:30 and hourly during business hours (single-leader across workers)."""
    if "PYTEST_CURRENT_TEST" in os.environ:
        return
    leader_lock = None
    while leader_lock is None:
        leader_lock = bi_sync_service.acquire_file_lock("scheduler.lock")
        if leader_lock is None:
            await asyncio.sleep(60)
    last_hourly = time.time()
    last_nightly = None
    try:
        while True:
            try:
                await asyncio.sleep(30)
                now = datetime.now()
                if now.hour == 0 and 30 <= now.minute <= 35 and last_nightly != now.date():
                    last_nightly = now.date()
                    bi_sync_service.trigger_sync_background()
                elif 8 <= now.hour <= 18 and time.time() - last_hourly >= 3600:
                    last_hourly = time.time()
                    bi_sync_service.trigger_sync_background()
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