"""Regression tests for EGM Priority 4 backend audit fixes."""
from __future__ import annotations

import json
import sqlite3
from datetime import datetime
from pathlib import Path

import duckdb
import pytest
from fastapi.testclient import TestClient

from app import api, club_scorecard_v4_api, config, db, diagnostics, rbac, vip


def test_diagnostics_collect_db_summary_uses_read_only(monkeypatch):
    calls: list[dict] = []

    def fake_connect_sales(*args, **kwargs):
        calls.append(kwargs)
        con = duckdb.connect(":memory:")
        con.execute("CREATE TABLE fact_sales (core VARCHAR, jdate_key INTEGER, rial_vat DOUBLE)")
        return con

    monkeypatch.setattr(diagnostics, "connect_sales", fake_connect_sales)
    summary = diagnostics._collect_db_summary()
    assert calls == [{"read_only": True}]
    assert summary["db_error"] is None


def test_upload_targets_and_vip_roster_never_open_active_db_rw(tmp_path: Path, monkeypatch):
    db_path = tmp_path / "sr.duckdb"
    con = duckdb.connect(str(db_path))
    con.execute(
        """
        CREATE TABLE fact_target (
            chunk_id VARCHAR, core VARCHAR, month VARCHAR, branch VARCHAR, line VARCHAR,
            target_category VARCHAR, product_group VARCHAR, visitor_code VARCHAR,
            visitor_name VARCHAR, supervisor VARCHAR, manager VARCHAR,
            target_rial DOUBLE, target_coverage INTEGER, target_qty DOUBLE
        )
        """
    )
    con.close()

    monkeypatch.setattr(config, "DB_PATH", db_path)
    monkeypatch.setattr(
        db,
        "connect",
        lambda *a, **kw: (_ for _ in ()).throw(AssertionError("db.connect must not be called for writes")),
    )

    token = rbac.CURRENT.set(rbac.superadmin())
    try:
        body = club_scorecard_v4_api.TargetUploadBody(
            core="kg",
            year_month="140507",
            rows=[
                club_scorecard_v4_api.TargetRowInput(
                    branch="تهران",
                    line="لاین1",
                    target_category="فروش",
                    product_group="گروه1",
                    visitor_code="V001",
                    visitor_name="ویزیتور ۱",
                    supervisor="سرپرست ۱",
                    manager="مدیر ۱",
                    target_rial=1000.0,
                    target_coverage=10,
                    target_qty=5.0,
                )
            ],
        )
        res = club_scorecard_v4_api.upload_targets(body)
        assert res == {"ok": True, "rows_inserted": 1}
    finally:
        rbac.CURRENT.reset(token)

    ro = duckdb.connect(str(db_path), read_only=True)
    try:
        cnt = ro.execute("SELECT COUNT(*) FROM fact_target WHERE visitor_code='V001'").fetchone()[0]
    finally:
        ro.close()
    assert cnt == 1

    written = vip._write_vip_roster({"C001": ("VIP", "تهران", "فروشگاه ۱", "ت1", "ف1")}, db_path=db_path)
    assert written == 1
    ro = duckdb.connect(str(db_path), read_only=True)
    try:
        vip_cnt = ro.execute("SELECT COUNT(*) FROM dim_vip_customer WHERE customer_code='C001'").fetchone()[0]
    finally:
        ro.close()
    assert vip_cnt == 1


def test_rbac_missing_store_does_not_raise_in_session_helpers(tmp_path: Path, monkeypatch):
    monkeypatch.setattr(config, "DATA_DIR", tmp_path)
    monkeypatch.setattr(rbac, "_ready", set())

    assert rbac.touch_session("nonexistent") is False
    rbac.end_session("nonexistent")
    rbac.end_sessions("nobody")


def test_rbac_principal_and_migrate_exclude_admin_only_pages_for_non_admin(tmp_path: Path, monkeypatch):
    monkeypatch.setattr(config, "DATA_DIR", tmp_path)
    monkeypatch.setattr(rbac, "_ready", set())

    now = datetime.now().isoformat(timespec="seconds")
    db_file = tmp_path / "accounts.sqlite"
    con = sqlite3.connect(db_file)
    con.row_factory = sqlite3.Row
    con.executescript(rbac.SCHEMA)
    con.execute(
        "INSERT INTO roles(name, pages, cores, is_admin, scope_mode, created_at, updated_at) VALUES (?,?,?,0,'all',?,?)",
        ("مدیرعامل", json.dumps(["overview", "health", "chat"]), json.dumps(list(config.CORES)), now, now),
    )
    con.execute(
        "INSERT INTO roles(name, pages, cores, is_admin, scope_mode, created_at, updated_at) VALUES (?,?,?,0,'all',?,?)",
        ("معاونت فروش", json.dumps(["overview"]), json.dumps(list(config.CORES)), now, now),
    )
    rid = con.execute("SELECT id FROM roles WHERE name='مدیرعامل'").fetchone()[0]
    con.execute(
        "INSERT INTO users(username, password_hash, role_id, created_at, updated_at) VALUES ('ceo', 'h', ?, ?, ?)",
        (rid, now, now),
    )
    rbac._migrate(con)
    con.commit()

    vp_pages = json.loads(con.execute("SELECT pages FROM roles WHERE name='معاونت فروش'").fetchone()[0])
    for admin_pg in rbac.ADMIN_ONLY_PAGES:
        assert admin_pg not in vp_pages

    user = con.execute("SELECT * FROM users WHERE username='ceo'").fetchone()
    role = con.execute("SELECT * FROM roles WHERE id=?", (rid,)).fetchone()
    con.close()

    principal = rbac._principal(user, role)
    assert principal.is_admin is False
    for admin_pg in rbac.ADMIN_ONLY_PAGES:
        assert admin_pg not in principal.pages


def test_returns_summary_multi_value_status_uses_in_clause(tmp_path: Path, monkeypatch):
    db_path = tmp_path / "sr.duckdb"
    con = duckdb.connect(str(db_path))
    con.execute(
        """
        CREATE TABLE fact_returns (
            core VARCHAR, jdate_key INTEGER, year_month VARCHAR, branch VARCHAR,
            supervisor VARCHAR, visitor VARCHAR, customer_code VARCHAR, customer_name VARCHAR,
            return_reason VARCHAR, return_status VARCHAR, order_rial DOUBLE,
            return_rial DOUBLE, full_return_rial DOUBLE, part_return_rial DOUBLE, invoice_no VARCHAR
        )
        """
    )
    con.executemany(
        "INSERT INTO fact_returns VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
        [
            ("کوپا گستر", 14050105, "140501", "تهران", "س1", "و1", "C1", "مشتری1", "خرابی", "full", 1000, 1000, 1000, 0, "I1"),
            ("کوپا گستر", 14050106, "140501", "تهران", "س1", "و1", "C2", "مشتری2", "انصراف", "partial", 1000, 400, 0, 400, "I2"),
            ("کوپا گستر", 14050107, "140501", "تهران", "س1", "و1", "C3", "مشتری3", None, "none", 1000, 0, 0, 0, "I3"),
        ],
    )
    con.close()

    monkeypatch.setattr(config, "DB_PATH", db_path)
    monkeypatch.setattr(rbac, "principal_from_token", lambda _tok: rbac.superadmin())
    monkeypatch.setattr(api, "cache_get", lambda _k: None)
    monkeypatch.setattr(api, "cache_set", lambda _k, _v: None)

    client = TestClient(api.app)
    resp = client.get("/api/returns/summary?core=kg&status=full&status=partial", cookies={"sr_session": "ok"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"]["orders"] == 3
    assert data["total"]["returned_orders"] == 2
    assert data["total"]["return_rial"] == 1400


def test_customer_status_summary_and_list_parameterized_and_monthly_flow(tmp_path: Path, monkeypatch):
    db_path = tmp_path / "sr.duckdb"
    con = duckdb.connect(str(db_path))
    con.execute(
        """
        CREATE TABLE dim_customer (
            customer_code VARCHAR, customer_name VARCHAR, branch VARCHAR, account_class VARCHAR,
            region VARCHAR, status VARCHAR, grade VARCHAR, sales_line VARCHAR,
            guild VARCHAR, route_no VARCHAR
        )
        """
    )
    con.execute(
        """
        CREATE TABLE fact_sales (
            core VARCHAR, year_month VARCHAR, jdate_key INTEGER, customer_code VARCHAR,
            invoice_code VARCHAR, rial_vat DOUBLE, qty DOUBLE,
            is_promo BOOLEAN, is_return BOOLEAN, product_name VARCHAR
        )
        """
    )
    con.executemany(
        "INSERT INTO dim_customer VALUES (?,?,?,?,?,?,?,?,?,?)",
        [
            ("C1", "مشتری ۱", "تهران", "کلاس1", "تهران", "فعال", "A", "لاین1", "سوپرمارکت", "R1"),
            ("C2", "مشتری ۲", "تهران", "کلاس1", "تهران", "فعال", "B", "لاین1", "سوپرمارکت", "R2"),
            ("C3", "مشتری ۳", "تهران", "کلاس1", "تهران", "ثبت موقت", "C", "لاین2", "هایپر", "R3"),
        ],
    )
    con.executemany(
        "INSERT INTO fact_sales VALUES (?,?,?,?,?,?,?,?,?,?)",
        [
            ("کوپا گستر", "140501", 14050110, "C1", "INV1", 500.0, 2.0, False, False, "کالا۱"),
            ("کوپا گستر", "140502", 14050210, "C1", "INV2", 600.0, 3.0, False, False, "کالا۱"),
            ("کوپا گستر", "140502", 14050211, "C2", "INV3", 700.0, 4.0, False, False, "کالا۱"),
            ("کوپا گستر", "140503", 14050310, "C2", "INV4", 800.0, 5.0, False, False, "کالا۱"),
        ],
    )
    con.close()

    monkeypatch.setattr(config, "DB_PATH", db_path)
    monkeypatch.setattr(rbac, "principal_from_token", lambda _tok: rbac.superadmin())
    monkeypatch.setattr(api, "cache_get", lambda _k: None)
    monkeypatch.setattr(api, "cache_set", lambda _k, _v: None)

    client = TestClient(api.app)

    s_resp = client.get("/api/customer_status/summary?core=kg&month=140503", cookies={"sr_session": "ok"})
    assert s_resp.status_code == 200
    s_data = s_resp.json()
    assert s_data["kpis"]["buying_customers"] == 1
    assert s_data["kpis"]["churned_customers"] == 1
    flow = {r["month"]: r for r in s_data["breakdowns"]["monthly_flow"]}
    assert flow["140501"] == {"month": "140501", "label": "فروردین 1405", "buyers": 1, "added": 1, "churned": 0}
    assert flow["140502"] == {"month": "140502", "label": "اردیبهشت 1405", "buyers": 2, "added": 1, "churned": 0}
    assert flow["140503"] == {"month": "140503", "label": "خرداد 1405", "buyers": 1, "added": 0, "churned": 1}

    l_resp = client.get("/api/customer_status/list?core=kg&month=140502&buying_status=added", cookies={"sr_session": "ok"})
    assert l_resp.status_code == 200
    assert [r["customer_code"] for r in l_resp.json()["items"]] == ["C2"]

    assert client.get("/api/customer_status/list?core=kg&page=0", cookies={"sr_session": "ok"}).status_code == 422
    assert client.get("/api/customer_status/list?core=kg&page_size=201", cookies={"sr_session": "ok"}).status_code == 422

    q_resp = client.get("/api/quantity?core=kg", cookies={"sr_session": "ok"})
    assert q_resp.status_code == 200
    assert q_resp.json()[0]["product"] == "کالا۱"
