"""Tests for /api/target/drilldown (multi-level drill-down, RBAC scoping, and cache isolation)."""
from __future__ import annotations

import importlib

import duckdb
import pytest
from fastapi.testclient import TestClient

from app import auth, config, db, query_helpers, rbac, target, target_drilldown, api

TEST_PASS = "TestPass123!"


@pytest.fixture()
def drilldown_env(tmp_path, monkeypatch):
    db_path = tmp_path / "sr.duckdb"
    con = duckdb.connect(str(db_path))
    con.execute("""
        CREATE TABLE fact_sales (
            core VARCHAR, year_month VARCHAR, jdate_key INTEGER,
            branch VARCHAR, account_class VARCHAR, group_name VARCHAR,
            supervisor VARCHAR, visitor VARCHAR, visitor_code VARCHAR,
            brand VARCHAR, product_name VARCHAR, product_code VARCHAR,
            unique_product_code VARCHAR, main_group VARCHAR,
            sales_point_name VARCHAR, region VARCHAR,
            invoice_code VARCHAR, customer_code VARCHAR,
            is_promo BOOLEAN, rial_vat DOUBLE, qty DOUBLE
        )
    """)
    con.execute("""
        CREATE TABLE dim_product (
            unique_product_code VARCHAR, product_code VARCHAR,
            target_category VARCHAR, brand VARCHAR, main_group VARCHAR
        )
    """)
    con.execute("""
        CREATE TABLE fact_target (
            core VARCHAR, month VARCHAR, branch VARCHAR, line VARCHAR,
            target_category VARCHAR, product_group VARCHAR,
            visitor_code VARCHAR, visitor_name VARCHAR,
            supervisor VARCHAR, manager VARCHAR,
            target_rial DOUBLE, target_coverage DOUBLE
        )
    """)
    con.execute("""
        INSERT INTO dim_product VALUES
        ('U1', 'P1', 'بیسکوییت کرمدار', 'کوپا', 'بیسکوییت'),
        ('U2', 'P2', 'آدامس بلیستر', 'اکس فست', 'آدامس')
    """)
    con.execute("""
        INSERT INTO fact_sales VALUES
        ('کوپا گستر', '140508', 14050815, 'شعبه تهران', 'دفتر غرب تهران', 'لاین سوپرمارکت', 'سرپرست الف', 'ویزیتور ۱', 'V1', 'کوپا', 'بیسکوییت کوپا', 'P1', 'U1', 'بیسکوییت', NULL, 'تهران', 'INV1', 'C1', FALSE, 1000000000, 100),
        ('کوپا گستر', '140508', 14050815, 'شعبه تهران', 'دفتر شرق تهران', 'لاین سوپرمارکت', 'سرپرست ب', 'ویزیتور ۲', 'V2', 'اکس فست', 'آدامس اکس فست', 'P2', 'U2', 'آدامس', NULL, 'تهران', 'INV2', 'C2', FALSE, 600000000, 60),
        ('کوپا گستر', '140508', 14050815, 'شعبه اصفهان', 'دفتر اصفهان', 'لاین سوپرمارکت', 'سرپرست ج', 'ویزیتور ۳', 'V3', 'کوپا', 'بیسکوییت کوپا', 'P1', 'U1', 'بیسکوییت', NULL, 'اصفهان', 'INV3', 'C3', FALSE, 500000000, 50)
    """)
    con.execute("""
        INSERT INTO fact_target VALUES
        ('کوپا گستر', '140508', 'شعبه تهران', 'لاین سوپرمارکت', 'بیسکوییت کرمدار', 'بیسکوییت', 'V1', 'ویزیتور ۱', 'سرپرست الف', 'مدیر ۱', 2000000000, 10),
        ('کوپا گستر', '140508', 'شعبه اصفهان', 'لاین سوپرمارکت', 'بیسکوییت کرمدار', 'بیسکوییت', 'V3', 'ویزیتور ۳', 'سرپرست ج', 'مدیر ۲', 800000000, 5)
    """)
    con.close()

    monkeypatch.setenv("SR_DB_PATH", str(db_path))
    monkeypatch.setenv("SR_DATA_DIR", str(tmp_path / "data"))
    monkeypatch.setenv("SR_AUTH_USER", "admin")
    monkeypatch.setenv("SR_AUTH_PASS_HASH", auth.hash_password(TEST_PASS))
    monkeypatch.setenv("SR_AUTH_SECRET", "s" * 40)
    monkeypatch.delenv("SR_AUTH_PG_DSN", raising=False)
    for m in (config, db, rbac, query_helpers, target_drilldown, target, api):
        importlib.reload(m)
    rbac.ensure_store()
    return db_path


def test_drilldown_branch_to_office_brand_product(drilldown_env):
    rbac.CURRENT.set(rbac.superadmin())

    r_off = target_drilldown.build_drilldown(core="kg", month="140508", level="office", filters={"branch": "شعبه تهران"})
    assert r_off["available"] is True
    assert r_off["summary"]["target_rial"] == pytest.approx(2000000000.0)
    assert [row["key"] for row in r_off["rows"]] == ["دفتر غرب تهران", "دفتر شرق تهران"]

    r_brand = target_drilldown.build_drilldown(
        core="kg", month="140508", level="brand",
        filters={"branch": "شعبه تهران", "office": "دفتر غرب تهران"},
    )
    assert [row["key"] for row in r_brand["rows"]] == ["کوپا"]
    assert r_brand["rows"][0]["product_count"] == 1

    r_prod = target_drilldown.build_drilldown(
        core="kg", month="140508", level="product",
        filters={"branch": "شعبه تهران", "office": "دفتر غرب تهران", "brand": "کوپا"},
    )
    assert len(r_prod["rows"]) == 1
    assert r_prod["rows"][0]["label"] == "بیسکوییت کوپا"
    assert r_prod["rows"][0]["product_code"] == "P1"
    assert r_prod["rows"][0]["qty"] == pytest.approx(100.0)


def test_drilldown_rbac_scope_and_cache_isolation(drilldown_env):
    admin_client = TestClient(api.app, base_url="https://testserver")
    assert admin_client.post("/api/auth/login", json={"username": "admin", "password": TEST_PASS}).status_code == 200

    # Create a branch-scoped role & user restricted to شعبه اصفهان
    r_role = admin_client.post(
        "/api/admin/roles",
        json={"name": "مدیر شعبه تست", "pages": ["target"], "cores": ["kg"], "scope_mode": "branch", "passkey_policy": "off"},
    )
    assert r_role.status_code == 201, r_role.text
    role_id = r_role.json()["id"]

    r_user = admin_client.post(
        "/api/admin/users",
        json={"username": "isfahan_mgr", "password": TEST_PASS, "role_id": role_id, "branches": ["شعبه اصفهان"]},
    )
    assert r_user.status_code == 201, r_user.text

    # Admin warms cache for Tehran offices
    resp_admin = admin_client.get(
        "/api/target/drilldown",
        params={"core": "kg", "month": "140508", "level": "office", "branch": "شعبه تهران"},
    )
    assert resp_admin.status_code == 200
    assert len(resp_admin.json()["rows"]) == 2

    # Non-admin branch-scoped user asks for Tehran offices -> must NOT get admin's cached rows (fail-closed)
    user_client = TestClient(api.app, base_url="https://testserver")
    assert user_client.post("/api/auth/login", json={"username": "isfahan_mgr", "password": TEST_PASS}).status_code == 200

    resp_tehran = user_client.get(
        "/api/target/drilldown",
        params={"core": "kg", "month": "140508", "level": "office", "branch": "شعبه تهران"},
    )
    assert resp_tehran.status_code == 200
    assert resp_tehran.json()["rows"] == []

    # Same user asks for Isfahan offices -> sees only Isfahan
    resp_isfahan = user_client.get(
        "/api/target/drilldown",
        params={"core": "kg", "month": "140508", "level": "office", "branch": "شعبه اصفهان"},
    )
    assert resp_isfahan.status_code == 200
    assert [r["key"] for r in resp_isfahan.json()["rows"]] == ["دفتر اصفهان"]

    # Invalid level returns 400
    resp_bad = user_client.get(
        "/api/target/drilldown",
        params={"core": "kg", "month": "140508", "level": "invalid_level"},
    )
    assert resp_bad.status_code == 400
