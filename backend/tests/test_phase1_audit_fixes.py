"""Regression tests for Phase 1 Audit Fixes (P1-01 through P1-07)."""
from __future__ import annotations

import inspect
import json
import sqlite3
import zlib
from datetime import datetime, timedelta
from pathlib import Path

import duckdb
import pytest

from app import club_ladder, club_ladder_data, club_ladder_report, config, db, query_helpers, rbac


def test_p1_01_redis_cache_uses_json_not_pickle(monkeypatch):
    """P1-01: Redis L2 cache must serialize with compressed JSON, never pickle."""
    src = inspect.getsource(query_helpers)
    assert "pickle" not in src

    store: dict[str, bytes] = {}

    class FakeRedis:
        def get(self, k):
            return store.get(k)

        def set(self, k, v, ex=None):
            store[k] = v

    monkeypatch.setattr(query_helpers, "_redis_client", lambda: FakeRedis())
    key = ("test_p1_01", "overview", "kg")
    payload = {"net_rial": 123456.75, "branches": ["تهران", "اصفهان"]}
    query_helpers.cache_set(key, payload)

    # Clear L1 so cache_get must deserialize from FakeRedis
    with query_helpers._CACHE_LOCK:
        query_helpers._READ_CACHE.pop(key, None)

    raw_bytes = next(iter(store.values()))
    decoded = json.loads(zlib.decompress(raw_bytes).decode("utf-8"))
    assert decoded == payload
    assert query_helpers.cache_get(key) == payload


def test_p1_02_audit_row_preserves_rows_older_than_14_days(tmp_path, monkeypatch):
    """P1-02: audit_row() must NOT delete audit_log rows aged 15-179 days."""
    db_file = tmp_path / "accounts.sqlite"
    monkeypatch.setattr(rbac, "accounts_path", lambda: db_file)
    monkeypatch.setattr(rbac, "pg_dsn", lambda: "")

    con = rbac.connect(create=True)
    try:
        old_ts = (datetime.now() - timedelta(days=45)).isoformat(timespec="seconds")
        con.execute(
            "INSERT INTO audit_log(ts, actor, action, target_type, target, detail, ip) VALUES (?,?,?,?,?,?,?)",
            (old_ts, "admin", "login", "user", "admin", "{}", "127.0.0.1"),
        )
        rbac.audit_row(con, "admin", "login", "user", "admin", {"ok": True}, "127.0.0.1")
        con.commit()
        count = con.execute("SELECT COUNT(*) FROM audit_log").fetchone()[0]
        assert count == 2
    finally:
        con.close()


def test_p1_05_parquet_archive_union_by_name_handles_schema_evolution(tmp_path, monkeypatch):
    """P1-05: db.connect(read_only=True) uses UNION ALL BY NAME for Parquet archives."""
    hot_path = tmp_path / "sr.duckdb"
    arch_dir = tmp_path / "archive"
    arch_dir.mkdir()
    pq_path = arch_dir / "fact_sales_1404.parquet"

    con = duckdb.connect(str(hot_path))
    con.execute("CREATE TABLE fact_sales (core VARCHAR, year_month VARCHAR, rial_vat DOUBLE, extra_col VARCHAR)")
    con.execute("INSERT INTO fact_sales VALUES ('kg', '140501', 100.0, 'new')")
    # Export older-schema parquet without extra_col
    con.execute(
        f"COPY (SELECT 'kg' AS core, '140412' AS year_month, 50.0 AS rial_vat) TO '{pq_path.as_posix()}' (FORMAT PARQUET)"
    )
    con.close()

    monkeypatch.setattr(config, "DB_PATH", hot_path)
    ro = db.connect(read_only=True)
    try:
        total = ro.execute("SELECT SUM(rial_vat) FROM fact_sales").fetchone()[0]
        assert total == 150.0
    finally:
        ro.close()


def test_p1_07_dense_ranks_float_precision_and_split_pot_payout():
    """P1-07: IEEE-754 float drift ties properly, and tied ranks split occupied payout slots."""
    ranks = club_ladder.dense_ranks({"v1": 14.79, "v2": 14.790000000000001, "v3": 11.38})
    assert ranks["v1"] == 1
    assert ranks["v2"] == 1
    assert ranks["v3"] == 2

    cfg = club_ladder.PayoutTable(mode="linear_decay", max_rank=3, rank_1_amount=10_000, step_down_amount=2_000)
    # 2-way tie at rank 1 splits slots 1 (10_000) + 2 (8_000) = 9_000 each -> total 18_000 <= budget
    assert club_ladder.compute_payout(1, cfg, tie_count=2) == 9_000.0
    # No tie preserves original rank 1 amount
    assert club_ladder.compute_payout(1, cfg, tie_count=1) == 10_000.0


def test_p1_07_coverage_excludes_fully_returned_and_dedupes_multigroup():
    """P1-07: 100%-returned invoices excluded from coverage/new_customers; multi-group coverage deduplicated."""
    con = duckdb.connect(":memory:")
    con.execute("""
        CREATE TABLE fact_target (
            core VARCHAR, month VARCHAR, branch VARCHAR, target_category VARCHAR,
            product_group VARCHAR, visitor_code VARCHAR, visitor_name VARCHAR,
            target_rial DOUBLE, target_coverage DOUBLE, supervisor VARCHAR, line VARCHAR
        )
    """)
    con.execute("""
        INSERT INTO fact_target VALUES
        ('kg', '140509', 'تهران', 'C1', 'G1', 'V1', 'علی', 1000, NULL, 'S1', 'L1'),
        ('kg', '140509', 'تهران', 'C2', 'G2', 'V1', 'علی', 1000, NULL, 'S1', 'L1')
    """)
    con.execute("""
        CREATE TABLE dim_product (
            product_code VARCHAR, unique_product_code VARCHAR, target_category VARCHAR
        )
    """)
    con.execute("""
        INSERT INTO dim_product VALUES
        ('P1', 'P1U', 'C1'),
        ('P2', 'P2U', 'C2')
    """)
    con.execute("""
        CREATE TABLE fact_sales (
            core VARCHAR, year_month VARCHAR, jdate_key INTEGER, branch VARCHAR,
            group_name VARCHAR, account_class VARCHAR, visitor_code VARCHAR, visitor VARCHAR,
            customer_code VARCHAR, product_code VARCHAR, unique_product_code VARCHAR,
            rial_vat DOUBLE, is_promo BOOLEAN, is_return BOOLEAN
        )
    """)
    # Cust A buys from both G1 (C1) and G2 (C2) -> should count ONCE in multi-group coverage!
    # Cust B buys 500 and returns 500 (100% returned) -> must NOT count in coverage or new_customers!
    con.execute("""
        INSERT INTO fact_sales VALUES
        ('kg', '140509', 14050905, 'تهران', 'L1', 'L1', 'V1', 'علی', 'CUST_A', 'P1', 'P1U', 600, FALSE, FALSE),
        ('kg', '140509', 14050906, 'تهران', 'L1', 'L1', 'V1', 'علی', 'CUST_A', 'P2', 'P2U', 400, FALSE, FALSE),
        ('kg', '140509', 14050907, 'تهران', 'L1', 'L1', 'V1', 'علی', 'CUST_B', 'P1', 'P1U', 500, FALSE, FALSE),
        ('kg', '140509', 14050908, 'تهران', 'L1', 'L1', 'V1', 'علی', 'CUST_B', 'P1', 'P1U', -500, FALSE, TRUE)
    """)

    vms = club_ladder_data.load_visitor_months(con, "kg", ["140509"])
    assert len(vms) == 1
    vm = vms[0]
    assert vm.coverage_actual == 1
    assert vm.new_customers_actual == 1

    kpi_multi_grp = club_ladder.Kpi(
        key="cov", label="پوشش", metric="coverage_count", weight=1.0,
        ladder=[[1, 100]], product_groups=["G1", "G2"],
    )
    assert club_ladder_data._scoped_coverage_actual(vm, kpi_multi_grp) == 1
    _, scoped_cov = club_ladder_report._scoped_sales_and_cov(vm, {"G1", "G2"}, set())
    assert scoped_cov == 1

    # branch_line_coverage_targets works for target_categories
    kpi_cat_bl = club_ladder.Kpi(
        key="cat_cov", label="پوشش دسته", metric="coverage", weight=1.0,
        ladder=[[0.5, 50], [1.0, 100]], target_categories=["C1"],
        branch_line_coverage_targets={"تهران|L1": 10},
    )
    tgt, act = club_ladder_data.kpi_inputs(vm, kpi_cat_bl)
    assert tgt == 10.0
    assert act == 1.0
    con.close()
