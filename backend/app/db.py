import logging
import os
import shutil
import threading
import time
import uuid
from contextlib import contextmanager
from pathlib import Path

import duckdb

from . import config

logger = logging.getLogger("sr.db")
_STAGED_WRITE_LOCK = threading.RLock()
_SYNC_LOCK_DEPTH: dict[Path, int] = {}


def connect(read_only: bool = False):
    config.DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    if read_only and config.DB_PATH.exists():
        archive_dir = config.DB_PATH.parent / "archive"
        parquets = sorted(archive_dir.glob("fact_sales_*.parquet")) if archive_dir.is_dir() else []
        if parquets:
            con = duckdb.connect(":memory:")
            db_esc = str(config.DB_PATH).replace("'", "''")
            con.execute(f"ATTACH '{db_esc}' AS sr_hot (READ_ONLY)")
            tables = [
                r[0] for r in con.execute(
                    "SELECT table_name FROM information_schema.tables WHERE table_catalog='sr_hot' AND table_schema='main'"
                ).fetchall()
            ]
            for tbl in tables:
                if tbl == "fact_sales":
                    pq_list = ", ".join(f"'{str(p).replace(chr(39), chr(39)*2)}'" for p in parquets)
                    con.execute(
                        f"CREATE VIEW fact_sales AS SELECT * FROM sr_hot.fact_sales "
                        f"UNION ALL BY NAME "
                        f"SELECT * FROM read_parquet([{pq_list}]) AS arch "
                        f"WHERE NOT EXISTS ("
                        f"SELECT 1 FROM sr_hot.fact_sales AS hot "
                        f"WHERE hot.core = arch.core AND hot.year_month = arch.year_month"
                        f")"
                    )
                else:
                    con.execute(f'CREATE VIEW "{tbl}" AS SELECT * FROM sr_hot."{tbl}"')
            return con
    return duckdb.connect(str(config.DB_PATH), read_only=read_only)


@contextmanager
def sync_file_lock(lock_path: Path | None = None, timeout: float = 30.0):
    """Cross-process advisory lock on `<data_dir>/sync.lock` so staged writers never race."""
    path = (lock_path or (config.DB_PATH.parent / "sync.lock")).resolve()
    path.parent.mkdir(parents=True, exist_ok=True)
    with _STAGED_WRITE_LOCK:
        depth = _SYNC_LOCK_DEPTH.get(path, 0)
        if depth > 0:
            _SYNC_LOCK_DEPTH[path] = depth + 1
            try:
                yield None
            finally:
                _SYNC_LOCK_DEPTH[path] -= 1
            return

        f = open(path, "a+b")
        deadline = time.monotonic() + timeout
        try:
            while True:
                try:
                    if os.name == "nt":
                        import msvcrt
                        f.seek(0)
                        msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1)
                    else:
                        import fcntl
                        fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
                    break
                except OSError:
                    if time.monotonic() >= deadline:
                        raise TimeoutError(f"Timed out waiting for write lock on {path}")
                    time.sleep(0.05)
            _SYNC_LOCK_DEPTH[path] = 1
            try:
                yield f
            finally:
                _SYNC_LOCK_DEPTH[path] -= 1
        finally:
            if os.name == "nt":
                try:
                    import msvcrt
                    f.seek(0)
                    msvcrt.locking(f.fileno(), msvcrt.LK_UNLCK, 1)
                except OSError:
                    pass
            f.close()


@contextmanager
def staged_connect(target_db: Path | None = None):
    """Open a writable staging copy of target_db and atomically replace it on clean exit."""
    dst = target_db or config.DB_PATH
    dst.parent.mkdir(parents=True, exist_ok=True)
    with _STAGED_WRITE_LOCK, sync_file_lock(dst.parent / "sync.lock"):
        staging_db = dst.with_name(f"{dst.stem}_staging_{uuid.uuid4().hex[:8]}{dst.suffix}")
        staging_wal = Path(str(staging_db) + ".wal")
        staging_db.unlink(missing_ok=True)
        staging_wal.unlink(missing_ok=True)
        if dst.exists():
            shutil.copy2(dst, staging_db)
            dst_wal = Path(str(dst) + ".wal")
            if dst_wal.exists() and dst_wal.stat().st_size > 0:
                shutil.copy2(dst_wal, staging_wal)
        con = duckdb.connect(str(staging_db), read_only=False)
        try:
            yield con
            con.close()
            staging_wal.unlink(missing_ok=True)
            safe_replace(staging_db, dst)
            Path(str(dst) + ".wal").unlink(missing_ok=True)
        except Exception:
            try:
                con.close()
            except Exception:
                pass
            staging_db.unlink(missing_ok=True)
            staging_wal.unlink(missing_ok=True)
            raise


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
