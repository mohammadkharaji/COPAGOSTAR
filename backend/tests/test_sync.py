import importlib.util
import json
import subprocess
import sys
from contextlib import contextmanager
from pathlib import Path

import pytest

SYNC_PY = Path(__file__).resolve().parents[2] / "scripts" / "sync.py"
BACKEND_DIR = Path(__file__).resolve().parents[1]

# The sync lock is reentrant inside one process, so contention is only observable
# from a separate process. These helpers run the lock in a child interpreter.
LOCK_HOLDER_CODE = (
    "import sys\n"
    "from pathlib import Path\n"
    "sys.path.insert(0, sys.argv[1])\n"
    "from app.db import sync_file_lock\n"
    "with sync_file_lock(Path(sys.argv[2]), timeout=5):\n"
    "    print('LOCKED', flush=True)\n"
    "    sys.stdin.readline()\n"
)
LOCK_PROBE_CODE = (
    "import sys\n"
    "from pathlib import Path\n"
    "sys.path.insert(0, sys.argv[1])\n"
    "from app.db import sync_file_lock\n"
    "try:\n"
    "    with sync_file_lock(Path(sys.argv[2]), timeout=0.2):\n"
    "        print('FREE')\n"
    "except TimeoutError:\n"
    "    print('BUSY')\n"
)


@contextmanager
def lock_held_by_other_process(lock_path: Path):
    proc = subprocess.Popen(
        [sys.executable, "-c", LOCK_HOLDER_CODE, str(BACKEND_DIR), str(lock_path)],
        stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True,
    )
    try:
        assert proc.stdout.readline().strip() == "LOCKED"
        yield
    finally:
        proc.stdin.write("\n")
        proc.stdin.close()
        proc.wait(timeout=10)


def lock_is_free(lock_path: Path) -> bool:
    out = subprocess.run(
        [sys.executable, "-c", LOCK_PROBE_CODE, str(BACKEND_DIR), str(lock_path)],
        capture_output=True, text=True, timeout=30, check=True,
    ).stdout.strip()
    return out == "FREE"


@pytest.fixture()
def sync(tmp_path, monkeypatch):
    spec = importlib.util.spec_from_file_location("sr_sync_under_test", SYNC_PY)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    for name, value in {"DATA_DIR": tmp_path, "STATUS": tmp_path / "sync_status.json",
                        "RAW_DIR": tmp_path / "raw"}.items():
        monkeypatch.setattr(mod, name, value)
    return mod


def status(mod) -> dict:
    return json.loads(mod.STATUS.read_text(encoding="utf-8"))


def test_lock_is_exclusive_across_processes_and_released(sync, tmp_path):
    lock_path = tmp_path / "sync.lock"
    with lock_held_by_other_process(lock_path):
        with pytest.raises(TimeoutError):
            with sync.sync_file_lock(lock_path, timeout=0.05):
                pass
    assert lock_is_free(lock_path)


def test_successful_run_records_ok_and_releases_lock(sync, tmp_path, monkeypatch):
    monkeypatch.setattr(sync, "ingest_all", lambda: [{"status": "loaded", "rows": 5}, {"status": "skipped", "rows": 0}])
    assert sync.run_sync(False) is True
    s = status(sync)
    assert s["state"] == "ok" and s["rows_loaded"] == 5 and s["error"] is None and s["signature"] is not None
    assert lock_is_free(tmp_path / "sync.lock")


def test_sql_run_extracts_before_ingest(sync, monkeypatch):
    order = []
    monkeypatch.setattr(sync, "extract_recent", lambda out: order.append("sql") or [{"file": "sr_kg_140505.tsv"}])
    monkeypatch.setattr(sync, "ingest_all", lambda: order.append("ingest") or [{"status": "loaded", "rows": 1}])
    assert sync.run_sync(False, sql=True) is True
    assert order == ["sql", "ingest"]
    assert status(sync)["sql_extracted"] == ["sr_kg_140505.tsv"]


def test_failed_sql_extract_keeps_previous_data_and_records_error(sync, monkeypatch):
    def boom(out):
        raise RuntimeError("login failed")
    ingested = []
    monkeypatch.setattr(sync, "extract_recent", boom)
    monkeypatch.setattr(sync, "ingest_all", lambda: ingested.append(1) or [])
    assert sync.run_sync(False, sql=True) is False
    assert ingested == []
    s = status(sync)
    assert s["state"] == "failed" and "login failed" in s["error"]


def test_failed_run_records_error_and_keeps_serving(sync, tmp_path, monkeypatch):
    def boom():
        raise RuntimeError("boom")
    monkeypatch.setattr(sync, "ingest_all", boom)
    assert sync.run_sync(False) is False
    s = status(sync)
    assert s["state"] == "failed" and "boom" in s["error"]
    assert lock_is_free(tmp_path / "sync.lock")


def test_concurrent_run_is_refused_without_touching_status(sync, tmp_path, monkeypatch):
    calls = []
    monkeypatch.setattr(sync, "ingest_all", lambda: calls.append(1) or [])
    with lock_held_by_other_process(tmp_path / "sync.lock"):
        assert sync.run_sync(False) is False
    assert calls == [] and not sync.STATUS.exists()
