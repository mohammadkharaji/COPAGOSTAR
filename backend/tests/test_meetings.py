"""Tests for the Meeting Analytical Report API (/api/meetings/report) and RBAC synchronization."""
from __future__ import annotations

import json
import sqlite3
from pathlib import Path

import duckdb
from fastapi.testclient import TestClient

from app import auth, config, rbac
from app.api import app


def _setup_test_env(tmp_path: Path, monkeypatch):
    data_dir = tmp_path / "data"
    data_dir.mkdir(parents=True, exist_ok=True)
    db_path = data_dir / "sr.duckdb"
    monkeypatch.setattr(config, "DATA_DIR", data_dir)
    monkeypatch.setattr(config, "DB_PATH", db_path)
    monkeypatch.setenv("SR_AUTH_USER", "admin")
    monkeypatch.setenv("SR_AUTH_PASS_HASH", auth.hash_password("Pass1234!"))
    monkeypatch.setenv("SR_AUTH_SECRET", "t" * 40)
    rbac._ready.clear()

    con = duckdb.connect(str(db_path))
    con.execute("""
        CREATE TABLE fact_sales (
            core VARCHAR,
            year_month VARCHAR,
            jdate_key INTEGER,
            invoice_code VARCHAR,
            customer_code VARCHAR,
            customer_name VARCHAR,
            visitor VARCHAR,
            branch VARCHAR,
            account_class VARCHAR,
            region VARCHAR,
            state VARCHAR,
            city_name VARCHAR,
            brand VARCHAR,
            group_name VARCHAR,
            grade VARCHAR,
            sales_type VARCHAR,
            main_group VARCHAR,
            sub_group VARCHAR,
            product_name VARCHAR,
            guild VARCHAR,
            source_table VARCHAR,
            rial_vat DOUBLE,
            qty DOUBLE,
            total_discount DOUBLE,
            discount DOUBLE,
            settlement_discount DOUBLE,
            is_return BOOLEAN,
            is_promo BOOLEAN
        )
    """)
    con.execute("""
        INSERT INTO fact_sales VALUES
        (?, '140508', 14050801, 'INV-1', 'C1', 'فروشگاه الف', 'V1', 'شعبه تهران', 'دفتر ۱', 'تهران', 'منطقه ۱', 'تهران', 'برند الف', 'گروه ۱', 'A', 'مویرگی', 'سس', 'سس سرد', 'کالای ۱', 'سوپرمارکت', 's1', 1000000000, 50, 50000000, 0, 10000000, FALSE, FALSE),
        (?, '140508', 14050802, 'INV-2', 'C2', 'فروشگاه ب', 'V2', 'شعبه تهران', 'دفتر ۱', 'تهران', 'منطقه ۲', 'تهران', 'برند ب', 'گروه ۱', 'B', 'مویرگی', 'سس', 'سس گرم', 'کالای ۲', 'سوپرمارکت', 's1', 500000000, 25, 0, 0, 0, FALSE, FALSE),
        (?, '140507', 14050701, 'INV-0', 'C1', 'فروشگاه الف', 'V1', 'شعبه تهران', 'دفتر ۱', 'تهران', 'منطقه ۱', 'تهران', 'برند الف', 'گروه ۱', 'A', 'مویرگی', 'سس', 'سس سرد', 'کالای ۱', 'سوپرمارکت', 's1', 800000000, 40, 0, 0, 0, FALSE, FALSE),
        (?, '140508', 14050801, 'INV-CH1', 'C3', 'زنجیره ۱', 'V3', 'شعبه زنجیره‌ای', 'دفتر زنجیره', 'تهران', 'منطقه ۱', 'تهران', 'برند الف', 'گروه ۱', 'VIP', 'زنجیره‌ای', 'سس', 'سس سرد', 'کالای ۱', 'هایپر', 's1', 2000000000, 100, 0, 0, 0, FALSE, FALSE)
    """, [config.CORES["kg"], config.CORES["kg"], config.CORES["kg"], config.CORES["ch"]])
    con.execute("""
        CREATE TABLE fact_returns (
            core VARCHAR,
            jdate_key INTEGER,
            return_status VARCHAR,
            branch VARCHAR,
            visitor VARCHAR,
            return_rial DOUBLE
        )
    """)
    con.execute("""
        INSERT INTO fact_returns VALUES
        (?, 14050801, 'full', 'شعبه تهران', 'V1', 25000000)
    """, [config.CORES["kg"]])
    con.execute("""
        CREATE TABLE fact_target (
            core VARCHAR,
            month VARCHAR,
            branch VARCHAR,
            visitor_name VARCHAR,
            target_rial DOUBLE
        )
    """)
    con.execute("""
        INSERT INTO fact_target VALUES
        (?, '140508', 'شعبه تهران', 'V1', 3000000000)
    """, [config.CORES["kg"]])
    con.close()


def _login_as(client: TestClient, role_name: str, pages: list[str], username: str = "u1"):
    rbac.ensure_store()
    with sqlite3.connect(rbac.accounts_path()) as con:
        now = rbac.now_iso()
        con.execute(
            "INSERT OR IGNORE INTO roles(name, pages, cores, is_admin, scope_mode, created_at, updated_at) VALUES (?, ?, ?, 0, 'all', ?, ?)",
            (role_name, json.dumps(pages), json.dumps(["kg", "ch"]), now, now),
        )
        rid = con.execute("SELECT id FROM roles WHERE name=?", (role_name,)).fetchone()[0]
        con.execute("UPDATE roles SET pages=? WHERE id=?", (json.dumps(pages), rid))
        from app import auth
        con.execute(
            "INSERT OR REPLACE INTO users(username, display_name, password_hash, role_id, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)",
            (username, username, auth.hash_password("Pass1234!"), rid, now, now),
        )
        con.commit()
    res = client.post("/api/auth/login", json={"username": username, "password": "Pass1234!"})
    assert res.status_code == 200


def test_meeting_report_rbac_and_payload(tmp_path: Path, monkeypatch):
    _setup_test_env(tmp_path, monkeypatch)
    assert "meeting_report" in rbac.PAGES
    assert rbac.access_for("GET", "/api/meetings/report") == ("pages", ("meeting_report",))

    client = TestClient(app, base_url="https://testserver")
    _login_as(client, "viewer_no_meeting", ["overview"], username="nomtg")
    r_denied = client.get("/api/meetings/report")
    assert r_denied.status_code == 403

    _login_as(client, "مدیرعامل", list(rbac.PAGES), username="ceo")
    r = client.get("/api/meetings/report", params={"core": "kg", "month": "140508", "brand": "برند الف"})
    assert r.status_code == 200
    body = r.json()
    assert body["meta"]["core"] == "kg"
    assert body["kpis"]["current"]["net_rial"] == 940000000.0
    assert body["kpis"]["current"]["sum_qty_net"] == 50.0
    assert "brand" in body["returns_summary"]["ignored_filters"]
    assert body["target_summary"]["available"] is True
    assert len(body["insights"]) >= 1


def test_meeting_report_ch_core_and_empty_slice(tmp_path: Path, monkeypatch):
    _setup_test_env(tmp_path, monkeypatch)
    client = TestClient(app, base_url="https://testserver")
    _login_as(client, "معاونت فروش", list(rbac.PAGES), username="vp")

    # ch core should gracefully report target unavailable
    r_ch = client.get("/api/meetings/report", params={"core": "ch", "month": "140508"})
    assert r_ch.status_code == 200
    assert r_ch.json()["target_summary"]["available"] is False

    # Empty slice should not raise ZeroDivisionError
    r_empty = client.get("/api/meetings/report", params={"core": "kg", "month": "140508", "brand": "برند ناموجود"})
    assert r_empty.status_code == 200
    assert r_empty.json()["kpis"]["current"]["net_rial"] == 0.0
    assert r_empty.json()["kpis"]["current"]["avg_invoice_rial"] == 0.0

    # Month-end 31 on 30-day Jalali month (e.g. Aban 1405/08/31 from monthRange) should clamp safely
    r_clamp = client.get("/api/meetings/report", params={"core": "kg", "start": "1405/08/01", "end": "1405/08/31", "compare": "prev_period"})
    assert r_clamp.status_code == 200
