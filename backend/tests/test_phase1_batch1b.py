"""Phase 1 Batch 1B TDD tests: sync.lock concurrency, BI stale lock, NULLIF guard, customer converter PII/sharedStrings, backup script."""
from __future__ import annotations

import importlib.util
import io
import json
import sys
import zipfile
from datetime import datetime, timedelta
from pathlib import Path

import duckdb
import pytest

from app import bi_sync_service, config, db, ingest, schema

ROOT = Path(__file__).resolve().parents[2]


def _load_convert_customer():
    spec = importlib.util.spec_from_file_location(
        "convert_customer", ROOT / "tools" / "convert_customer" / "convert_customer.py"
    )
    mod = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(mod)
    return mod


def test_b1b_staged_connect_uses_sync_lock_file(tmp_path: Path):
    target_db = tmp_path / "sr.duckdb"
    lock_file = tmp_path / "sync.lock"
    with db.staged_connect(target_db) as con:
        con.execute("CREATE TABLE t (x INTEGER)")
        assert lock_file.exists()


def test_sync_file_lock_is_reentrant_in_process(tmp_path: Path):
    lock_file = tmp_path / "sync.lock"
    with db.sync_file_lock(lock_file, timeout=0.2):
        with db.sync_file_lock(lock_file, timeout=0.2):
            assert lock_file.exists()


def test_b1b_bi_sync_stale_lock_does_not_kill_cross_process_fresh_sync(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    status_file = tmp_path / "sync_status.json"
    monkeypatch.setattr(bi_sync_service, "STATUS_FILE", status_file)
    fresh_ts = (datetime.now() - timedelta(seconds=15)).isoformat(timespec="seconds")
    status_file.write_text(json.dumps({"state": "running", "started_at": fresh_ts}), encoding="utf-8")

    # Even with no in-process thread (sync running in sr-sync worker), a 15s-old lock must NOT be prematurely killed
    assert bi_sync_service._check_and_recover_stale_lock() is False

    # A genuinely timed-out lock (> STALE_LOCK_TIMEOUT_SECONDS) MUST recover
    stale_ts = (datetime.now() - timedelta(seconds=bi_sync_service.STALE_LOCK_TIMEOUT_SECONDS + 60)).isoformat(timespec="seconds")
    status_file.write_text(json.dumps({"state": "running", "started_at": stale_ts}), encoding="utf-8")
    assert bi_sync_service._check_and_recover_stale_lock() is True
    assert json.loads(status_file.read_text(encoding="utf-8"))["state"] == "failed"


def test_b1b_ingest_nullif_prevents_zero_unit_multiplier_crash(tmp_path: Path):
    db_path = tmp_path / "sr.duckdb"
    con = duckdb.connect(str(db_path))
    try:
        ingest.initialize(con)
        con.execute(
            "INSERT INTO dim_product (unique_product_code, main_group, sub_group, product_code, sales_unit_multiplier) "
            "VALUES ('P1U1', 'G1', 'S1', 'P1', '6')"
        )
        con.execute(
            "INSERT INTO fact_sales (chunk_id, core, unique_product_code, product_code, qty, unit_multiplier) "
            "VALUES ('c1', 'کوپا گستر', 'P1U1', 'P1', 12.0, 0.0)"
        )
        # Must not raise Division by Zero / Conversion Error
        ingest.apply_product_groups(con, ["c1"])
        qty = con.execute("SELECT qty FROM fact_sales WHERE chunk_id='c1'").fetchone()[0]
        assert qty == 72.0
    finally:
        con.close()


def test_b1b_bi_sync_no_hardcoded_100_percent_accuracy():
    src = (ROOT / "backend" / "app" / "bi_sync_service.py").read_text(encoding="utf-8")
    assert '"reconciliation_accuracy": "100.00%"' not in src


def test_b1b_convert_customer_strips_pii_and_supports_shared_strings(tmp_path: Path):
    cc = _load_convert_customer()
    for pii_col in ("phone", "mobile", "address", "address_title", "longitude", "latitude", "national_code"):
        assert pii_col not in cc.CUSTOMER_COLS
    assert tuple(cc.CUSTOMER_COLS) == schema.CUSTOMER_COLS

    # Build minimal XLSX using sharedStrings (t="s") for branch & customer_name
    xlsx = tmp_path / "cust.xlsx"
    shared_strings = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="3" uniqueCount="3">'
        "<si><t>شعبه تهران</t></si>"
        "<si><t>فروشگاه البرز</t></si>"
        "<si><t>فعال</t></si>"
        "</sst>"
    )
    sheet1 = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        "<sheetData>"
        '<row r="1"><c r="U1"><v>code</v></c></row>'
        '<row r="2">'
        '<c r="G2" t="s"><v>2</v></c>'
        '<c r="H2" t="s"><v>0</v></c>'
        '<c r="L2"><v>09120000000</v></c>'
        '<c r="T2" t="s"><v>1</v></c>'
        '<c r="U2"><v>10001</v></c>'
        "</row>"
        "</sheetData>"
        "</worksheet>"
    )
    with zipfile.ZipFile(xlsx, "w") as zf:
        zf.writestr("xl/sharedStrings.xml", shared_strings)
        zf.writestr("xl/worksheets/sheet1.xml", sheet1)

    out_tsv = tmp_path / "customer.tsv"
    res = cc.process_customers(xlsx, out_tsv)
    assert res["unique_customers"] == 1
    tsv_text = out_tsv.read_text(encoding="utf-8")
    assert "شعبه تهران" in tsv_text
    assert "فروشگاه البرز" in tsv_text
    assert "09120000000" not in tsv_text


def test_b1b_convert_customer_no_downtime_and_backup_server_config():
    cc_src = (ROOT / "tools" / "convert_customer" / "convert_customer.py").read_text(encoding="utf-8")
    assert "systemctl stop sr-api" not in cc_src

    backup_src = (ROOT / "scripts" / "backup_server.ps1").read_text(encoding="utf-8")
    assert "sr-prod" in backup_src
    assert "2222" in backup_src
    assert "178.252.136.184" not in backup_src
    assert "194.5.205.59" not in backup_src
