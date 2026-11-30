import logging
import os
import time
from pathlib import Path

import duckdb

from . import config

logger = logging.getLogger("sr.db")


def connect(read_only: bool = False):
    config.DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    return duckdb.connect(str(config.DB_PATH), read_only=read_only)


def safe_replace(src: Path, dst: Path, attempts: int = 15) -> None:
    """Atomically replace dst with src, retrying on transient locks (e.g. active DuckDB readers)."""
    for attempt in range(attempts):
        try:
            os.replace(src, dst)
            return
        except (PermissionError, OSError) as exc:
            if attempt == attempts - 1:
                logger.error("Failed to replace %s with %s after %d attempts: %s", dst, src, attempts, exc)
                raise
            sleep_time = min(0.2 * (1.4 ** attempt), 2.0)
            logger.warning("Transient file lock on %s (attempt %d/%d). Retrying in %.2fs...", dst, attempt + 1, attempts, sleep_time)
            time.sleep(sleep_time)
