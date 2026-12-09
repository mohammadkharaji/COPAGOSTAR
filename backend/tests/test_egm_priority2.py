"""Regression tests for EGM Priority 2 data integrity & concurrency fixes."""
from __future__ import annotations

import logging
from datetime import datetime, timedelta
from pathlib import Path

import duckdb
import pytest

from app import bi_sync_service, config, ingest, rbac


def test_touch_session_debounces_writes_and_fails_closed(tmp_path: Path, monkeypatch):
    monkeypatch.setattr(config, "DATA_DIR", tmp_path)
    monkeypatch.setattr(rbac, "_ready", set())

    recent = datetime.now().isoformat(timespec="seconds")
    stale = (datetime.now() - timedelta(minutes=5)).isoformat(timespec="seconds")

    with rbac.connect(create=True) as con:
        con.execute("INSERT INTO roles(name, created_at, updated_at) VALUES ('viewer', ?, ?)", (recent, recent))
        rid = con.execute("SELECT id FROM roles WHERE name='viewer'").fetchone()[0]
        con.execute(
            "INSERT INTO users(username, password_hash, role_id, created_at, updated_at) VALUES ('u1', 'h', ?, ?, ?)",
            (rid, recent, recent),
        )
        con.execute(
            "INSERT INTO sessions(sid, username, created_at, last_seen_at) VALUES ('s_recent', 'u1', ?, ?)",
            (recent, recent),
        )
        con.execute(
            "INSERT INTO sessions(sid, username, created_at, last_seen_at) VALUES ('s_stale', 'u1', ?, ?)",
            (stale, stale),
        )
        con.commit()

    assert rbac.touch_session("missing_sid") is False
    assert rbac.touch_session("s_recent") is True
    assert rbac.touch_session("s_stale") is True

    with rbac.connect() as con:
        r_ts = con.execute("SELECT last_seen_at FROM sessions WHERE sid='s_recent'").fetchone()[0]
        s_ts = con.execute("SELECT last_seen_at FROM sessions WHERE sid='s_stale'").fetchone()[0]
    assert r_ts == recent
    assert s_ts != stale


def test_chat_is_in_admin_only_pages():
    # Commit 46818a7 opened `chat` to non-admin roles while keeping `health` admin-only.
    assert "health" in rbac.ADMIN_ONLY_PAGES
    assert "chat" not in rbac.ADMIN_ONLY_PAGES


def test_bi_year_validates_four_digits(monkeypatch):
    monkeypatch.setenv("SR_BI_YEAR", "1406")
    assert bi_sync_service._bi_year() == "1406"

    monkeypatch.setenv("SR_BI_YEAR", "1405; DROP TABLE x")
    with pytest.raises(ValueError, match="Invalid SR_BI_YEAR"):
        bi_sync_service._bi_year()


def test_apply_product_groups_logs_warning_on_error(caplog):
    con = duckdb.connect(":memory:")
    try:
        con.execute(ingest.FACT_DDL)
        # Missing dim_sales_unit / dim_product tables triggers exception in apply_product_groups
        with caplog.at_level(logging.WARNING, logger="sr.ingest"):
            try:
                ingest.apply_product_groups(con, ["sr_140508"])
            except Exception:
                pass
        assert any("Failed to populate unique_product_code" in r.message for r in caplog.records)
    finally:
        con.close()
