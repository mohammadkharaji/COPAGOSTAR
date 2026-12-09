"""Regression tests for Phase 4 Audit Upgrades (P4-01 through P4-05)."""
from __future__ import annotations

import duckdb
from fastapi.testclient import TestClient

from app import (
    analytics_metrics,
    api,
    club_egm,
    club_egm_engine as engine,
    club_store,
    config,
    rbac,
    target,
)


def _setup_isolated_env(tmp_path, monkeypatch):
    from app import auth
    db_file = tmp_path / "sr.duckdb"
    acc_file = tmp_path / "accounts.sqlite"
    club_file = tmp_path / "club.duckdb"
    monkeypatch.setenv("SR_AUTH_USER", "admin")
    monkeypatch.setenv("SR_AUTH_PASS_HASH", auth.hash_password("AdminPass123!"))
    monkeypatch.setenv("SR_AUTH_SECRET", "test-secret-key-phase4-32-bytes!!")
    monkeypatch.setattr(config, "DB_PATH", db_file)
    monkeypatch.setattr(api, "DB_PATH", db_file)
    monkeypatch.setattr(target, "DB_PATH", db_file)
    monkeypatch.setattr(club_egm, "DB_PATH", db_file)
    monkeypatch.setattr(rbac, "accounts_path", lambda: acc_file)
    monkeypatch.setattr(rbac, "pg_dsn", lambda: "")
    monkeypatch.setattr(club_store, "pg_dsn", lambda: "")
    monkeypatch.setattr(club_store, "path", lambda: club_file)
    club_store._ready.clear()

    con = duckdb.connect(str(db_file))
    con.execute("""
        CREATE TABLE fact_sales (
            core VARCHAR, year_month VARCHAR, jdate_key INTEGER, invoice_code VARCHAR,
            branch VARCHAR, account_class VARCHAR, region VARCHAR, state VARCHAR, city_name VARCHAR,
            supervisor VARCHAR, visitor_code VARCHAR, visitor VARCHAR,
            customer_code VARCHAR, customer_name VARCHAR,
            product_code VARCHAR, product_name VARCHAR, unique_product_code VARCHAR,
            brand VARCHAR, group_name VARCHAR, main_group VARCHAR, sub_group VARCHAR,
            grade VARCHAR, sales_type VARCHAR, source_table VARCHAR, guild VARCHAR,
            rial_vat DOUBLE, qty DOUBLE, weight DOUBLE,
            total_discount DOUBLE, discount DOUBLE, settlement_discount DOUBLE,
            is_promo BOOLEAN, is_return BOOLEAN
        )
    """)
    con.execute("""
        CREATE TABLE dim_personnel (
            visitor_code VARCHAR, branch VARCHAR, supervisor VARCHAR,
            regional_manager VARCHAR, branch_manager VARCHAR, sales_chief VARCHAR
        )
    """)
    con.execute("""
        CREATE TABLE dim_product (
            product_code VARCHAR, unique_product_code VARCHAR,
            brand VARCHAR, main_group VARCHAR, sub_group VARCHAR,
            target_category VARCHAR, sales_unit VARCHAR, sales_unit_multiplier DOUBLE
        )
    """)
    con.execute("""
        CREATE TABLE fact_target (
            core VARCHAR, month VARCHAR, branch VARCHAR, line VARCHAR,
            target_category VARCHAR, product_group VARCHAR,
            visitor_code VARCHAR, visitor_name VARCHAR,
            supervisor VARCHAR, manager VARCHAR,
            target_rial DOUBLE, target_coverage DOUBLE, chunk_id VARCHAR
        )
    """)
    con.execute("""
        CREATE TABLE ingest_manifest (file_name VARCHAR, loaded_at VARCHAR)
    """)
    con.execute("""
        INSERT INTO dim_personnel VALUES
        ('V1', 'تهران', 'S1', 'مدیر ناحیه شمال', 'M1', 'SC1')
    """)
    con.execute("""
        INSERT INTO dim_product VALUES
        ('P1', 'P1U', 'کوپا', 'بیسکوییت', 'کرم‌دار', 'C1', 'کارتن', 1.0),
        ('P2', 'P2U', 'برند۲', 'کیک', 'ساده', 'C1', 'کارتن', 1.0)
    """)
    con.execute("""
        INSERT INTO fact_target VALUES
        ('کوپا گستر', '140508', 'تهران', 'L1', 'C1', 'بیسکوییت', 'V1', 'علی', 'S1', 'M1', 100000000, 10, 't1')
    """)
    # Prior month: C_BIG bought 100M, current month: C_BIG dropped to 20M (80% drop -> declining_customers!)
    con.execute("""
        INSERT INTO fact_sales VALUES
        ('کوپا گستر', '140507', 14050710, 'INV1', 'تهران', 'غرب', 'مرکز', 'تهران', 'تهران', 'S1', 'V1', 'علی', 'C_BIG', 'فروشگاه بزرگ', 'P1', 'محصول ۱', 'P1U', 'کوپا', 'L1', 'بیسکوییت', 'کرم‌دار', 'A', 'نقدی', 's1', 'سوپر', 100000000, 100, 100, 0, 0, 0, FALSE, FALSE),
        ('کوپا گستر', '140508', 14050810, 'INV2', 'تهران', 'غرب', 'مرکز', 'تهران', 'تهران', 'S1', 'V1', 'علی', 'C_BIG', 'فروشگاه بزرگ', 'P2', 'محصول ۲', 'P2U', 'برند۲', 'L1', 'کیک', 'ساده', 'A', 'نقدی', 's1', 'سوپر', 10000000, 10, 10, 0, 0, 0, FALSE, FALSE),
        ('کوپا گستر', '140508', 14050810, 'INV2', 'تهران', 'غرب', 'مرکز', 'تهران', 'تهران', 'S1', 'V1', 'علی', 'C_BIG', 'فروشگاه بزرگ', 'P1', 'محصول ۱', 'P1U', 'کوپا', 'L1', 'بیسکوییت', 'کرم‌دار', 'A', 'نقدی', 's1', 'سوپر', 10000000, 10, 10, 0, 0, 0, FALSE, FALSE)
    """)
    con.close()


def _create_user_client(role_name: str, pages: list[str], username: str, password: str = "SecretPass123!"):
    from app import auth
    with rbac.write_lock:
        con = rbac.connect(create=True)
        try:
            import json
            now = rbac.now_iso()
            con.execute(
                "INSERT INTO roles(name, description, pages, cores, branches, is_admin, scope_mode, created_at, updated_at) "
                "VALUES (?,?,?,?,?,?,?,?,?)",
                (role_name, "", json.dumps(pages), json.dumps(["kg"]), "[]", 0, "all", now, now),
            )
            rid = con.execute("SELECT id FROM roles WHERE name=?", (role_name,)).fetchone()[0]
            con.execute(
                "INSERT INTO users(username, display_name, password_hash, role_id, is_active, created_at, updated_at) "
                "VALUES (?,?,?,?,1,?,?)",
                (username, username, auth.hash_password(password), rid, now, now),
            )
            con.commit()
        finally:
            con.close()
    client = TestClient(api.app, base_url="https://testserver")
    r = client.post("/api/auth/login", json={"username": username, "password": password})
    assert r.status_code == 200, r.text
    return client


def test_p4_01_02_03_alerts_regional_target_and_churn_export(tmp_path, monkeypatch):
    _setup_isolated_env(tmp_path, monkeypatch)
    rbac.ensure_store()

    # Non-admin with customer_metrics + target + overview
    cm_client = _create_user_client("تحلیلگر", ["overview", "customer_metrics", "target"], "analyst1")
    # Non-admin WITHOUT customer_metrics
    ret_client = _create_user_client("کاربر مرجوعی", ["returns"], "retuser1")

    # P4-01: /api/overview/bundle populates alerts (no longer hardcoded None)
    b = cm_client.get("/api/overview/bundle", params={"core": "kg", "month": "140508"})
    assert b.status_code == 200
    assert b.json()["alerts"] is not None
    assert b.json()["alerts"]["available"] is True

    # P4-02: regional_manager supported in /api/target and /api/breakdown
    t_res = cm_client.get("/api/target", params={"core": "kg", "month": "140508", "by": "regional_manager"})
    assert t_res.status_code == 200
    assert any(r["key"] == "مدیر ناحیه شمال" for r in t_res.json()["rows"])

    br_res = cm_client.get("/api/breakdown", params={"core": "kg", "by": "regional_manager"})
    assert br_res.status_code == 200
    assert any(r["key"] == "مدیر ناحیه شمال" for r in br_res.json())

    # P4-03: declining_customers computed & churn-export RBAC enforced (non-admin pass / 403 fail-closed)
    cm_res = cm_client.get("/api/analytics/customer-metrics", params={"core": "kg", "target_month": "140508", "lookback": "prev_1m"})
    assert cm_res.status_code == 200
    decl = cm_res.json()["declining_customers"]
    assert len(decl) == 1
    assert decl[0]["customer_code"] == "C_BIG"
    assert decl[0]["drop_pct"] == 80.0

    exp_ok = cm_client.get("/api/analytics/churn-export", params={"core": "kg", "target_month": "140508"})
    assert exp_ok.status_code == 200
    assert exp_ok.content[:2] == b"PK"
    assert ret_client.get("/api/analytics/churn-export", params={"core": "kg"}).status_code == 403


def test_p4_04_egm_multibrand_chronological_and_decay_and_cancel(tmp_path, monkeypatch):
    _setup_isolated_env(tmp_path, monkeypatch)
    rbac.ensure_store()

    ccon = club_store.connect()
    scon = duckdb.connect(str(config.DB_PATH), read_only=True)
    try:
        # Isolate to a single rule targeting specific brand 'کوپا' (INV2 has BOTH 'برند۲' and 'کوپا'!)
        ccon.execute("DELETE FROM egm_rules WHERE COALESCE(kind, 'visitor')='b2b'")
        nid = club_store.next_id(ccon, "egm_rules", "egm_rules")
        # First invoice pushes XP >= b2b_silver (1000), second should earn at silver coin multiplier (1.15x)
        ccon.execute(
            "INSERT INTO egm_rules (id, name, event_type, condition_json, xp_delta, coin_delta, multiplier, daily_cap, anti_fraud_json, active, created_at, kind) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
            [nid, "پاداش برند کوپا", "purchase_rial", '{"brand": "کوپا"}', 1000.0, 20.0, 1.0, None, "{}", True, "2026-12-01", "b2b"],
        )
        written = engine.sync_sales_events(scon, ccon, "کوپا گستر", "C_BIG", limit_days=90, kind="b2b")
        assert written == 2

        rows = ccon.execute(
            "SELECT jdate_key, coin_delta FROM egm_ledger WHERE kind='b2b' AND visitor_code='C_BIG' ORDER BY id ASC"
        ).fetchall()
        assert len(rows) == 2
        assert rows[0][0] == 14050710  # chronological ASC order!
        assert rows[1][0] == 14050810
        assert rows[1][1] > rows[0][1]  # upgraded tier coin_multiplier applied on later invoice!

        # Persistent inactivity decay (45+ days)
        tiers = engine.load_tiers(ccon, "b2b")
        decayed = engine.apply_inactivity_decay(ccon, "C_BIG", 14050701, 14050825, tiers, decay_days=45, kind="b2b")
        assert decayed > 0
        # Idempotent: calling again for same cycle returns 0
        assert engine.apply_inactivity_decay(ccon, "C_BIG", 14050701, 14050825, tiers, decay_days=45, kind="b2b") == 0.0

        # Member self-cancel pending redemption atomically refunds Coin + stock
        rw_id = ccon.execute("SELECT id FROM egm_rewards WHERE COALESCE(kind, 'visitor')='b2b' LIMIT 1").fetchone()[0]
        ccon.execute("UPDATE egm_rewards SET stock=3, coin_cost=10 WHERE id=?", [rw_id])
        rid = club_store.next_id(ccon, "egm_redemptions", "egm_redemptions")
        ccon.execute(
            "INSERT INTO egm_redemptions (id, visitor_code, reward_id, coin_spent, status, created_at, kind) "
            "VALUES (?,?,?,?,?,?,?)",
            [rid, "C_BIG", rw_id, 10.0, "pending", "2026-12-09", "b2b"],
        )
        ccon.execute("UPDATE egm_rewards SET stock=2 WHERE id=?", [rw_id])
    finally:
        scon.close()
        ccon.close()

    # Cancel via API as mapped B2B member
    ccon2 = club_store.connect()
    try:
        ccon2.execute(
            "INSERT OR REPLACE INTO member_links (username, kind, code, linked_at) VALUES (?,?,?,?)",
            ["b2b_c_big", "b2b", "C_BIG", "2026-12-09"],
        )
    finally:
        ccon2.close()
    b2b_client = _create_user_client("مشتری باشگاه", ["club_b2b"], "b2b_c_big")
    c_res = b2b_client.post(f"/api/club/b2b/egm/redemptions/{rid}/cancel", json={})
    assert c_res.status_code == 200
    assert c_res.json()["status"] == "cancelled"
    assert c_res.json()["coin_refunded"] == 10.0

    ccon3 = club_store.connect()
    try:
        assert ccon3.execute("SELECT stock FROM egm_rewards WHERE id=?", [rw_id]).fetchone()[0] == 3
    finally:
        ccon3.close()
