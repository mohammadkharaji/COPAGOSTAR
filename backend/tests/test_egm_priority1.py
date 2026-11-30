"""Regression tests for EGM Priority 1 security & DuckDB locking fixes (C1, C2, C3)."""
from __future__ import annotations

import json
from pathlib import Path

import duckdb
import pytest

from app import analytics_metrics, api, bi_sync_service, club_scorecard_v4_api, config, ingest, query_helpers, rbac


def _principal(scope_mode: str = "all", *, is_admin: bool = False, branches: tuple[str, ...] = (),
               offices: tuple[str, ...] = (), supervisors: tuple[str, ...] = ()) -> rbac.Principal:
    return rbac.Principal(
        user="tester",
        display_name="Tester",
        role="test_role",
        is_admin=is_admin,
        pages=frozenset(rbac.PAGES),
        cores=frozenset(config.CORES),
        scope_mode=scope_mode,
        branches=branches,
        offices=offices,
        supervisors=supervisors,
    )


def test_customer_scope_clause_enforces_fail_closed():
    ctx = rbac.CURRENT.set(_principal("all"))
    try:
        assert rbac.customer_scope_clause("d") == ("", [])
    finally:
        rbac.CURRENT.reset(ctx)

    ctx = rbac.CURRENT.set(_principal("branch", branches=("تهران", "شیراز")))
    try:
        sql, args = rbac.customer_scope_clause("d")
        assert sql == " AND d.branch IN (?,?)"
        assert args == ["تهران", "شیراز"]
    finally:
        rbac.CURRENT.reset(ctx)

    ctx = rbac.CURRENT.set(_principal("office", offices=("تهران|غرب", "تهران|شرق", "مشهد|مرکز")))
    try:
        sql, args = rbac.customer_scope_clause("d")
        assert sql == " AND d.branch IN (?,?)"
        assert args == ["تهران", "مشهد"]
    finally:
        rbac.CURRENT.reset(ctx)

    for mode in ("supervisor", "unknown", "branch"):
        ctx = rbac.CURRENT.set(_principal(mode))
        try:
            assert rbac.customer_scope_clause("d") == (" AND 1=0", [])
        finally:
            rbac.CURRENT.reset(ctx)


def test_dim_customer_endpoints_are_scoped_by_branch(tmp_path: Path, monkeypatch):
    db_path = tmp_path / "sr.duckdb"
    monkeypatch.setattr(config, "DB_PATH", db_path)
    con = duckdb.connect(str(db_path))
    try:
        con.execute(ingest.FACT_DDL)
        con.execute(ingest.CUSTOMER_DDL)
        con.execute(
            "INSERT INTO fact_sales (chunk_id, jdate_key, is_promo, is_return, core, branch, year_month, "
            "invoice_code, customer_code, visitor_code, rial_vat, qty, unit_multiplier) VALUES "
            "('sr_140508', 14050801, FALSE, FALSE, 'کوپا گستر', 'تهران', '140508', 'INV1', 'C1', 'V1', 1000, 2, 1.0),"
            "('sr_140508', 14050801, FALSE, FALSE, 'کوپا گستر', 'اصفهان', '140508', 'INV2', 'C2', 'V2', 2000, 4, 1.0)"
        )
        con.execute(
            "INSERT INTO dim_customer (customer_code, customer_name, branch, status, grade) VALUES "
            "('C1', 'مشتری تهران', 'تهران', 'فعال', 'A'),"
            "('C2', 'مشتری اصفهان', 'اصفهان', 'فعال', 'B'),"
            "('C3', 'مشتری راکد اصفهان', 'اصفهان', 'ثبت موقت', 'C')"
        )
    finally:
        con.close()

    from starlette.datastructures import QueryParams

    class DummyReq:
        query_params = QueryParams()

    query_helpers._READ_CACHE.clear()
    ctx = rbac.CURRENT.set(_principal("branch", branches=("تهران",)))
    try:
        summary = api.customer_status_summary(DummyReq(), core="kg", month="140508")
        assert summary["available"] is True
        assert summary["kpis"]["total_customers"] == 1
        assert summary["filter_options"]["branches"] == ["تهران"]

        listing = api.customer_status_list(DummyReq(), core="kg", month="140508")
        assert listing["total_count"] == 1
        assert [item["customer_code"] for item in listing["items"]] == ["C1"]

        metrics = analytics_metrics.customer_metrics(DummyReq(), core="kg", target_month="140508")
        assert metrics["metrics"]["db_total_customers"] == 1
        assert metrics["metrics"]["db_active_customers"] == 1
    finally:
        rbac.CURRENT.reset(ctx)
        query_helpers._READ_CACHE.clear()


def test_scorecard_v4_leaderboard_scopes_all_non_admin_modes(monkeypatch):
    sample_rows = [
        {"visitor_code": "V1", "branch": "تهران", "supervisor": "S1", "grade": "A", "rank_national": 1, "payout_rial": 100},
        {"visitor_code": "V2", "branch": "اصفهان", "supervisor": "S2", "grade": "B", "rank_national": 2, "payout_rial": 50},
    ]
    monkeypatch.setattr(club_scorecard_v4_api, "_get_plan", lambda plan_id, core: {"id": 1, "core": "kg"})
    monkeypatch.setattr(club_scorecard_v4_api.v4, "evaluate_month_board", lambda plan, ym: {"rows": sample_rows})

    ctx = rbac.CURRENT.set(_principal("office", offices=("تهران|غرب",)))
    try:
        res = club_scorecard_v4_api.leaderboard("140508")
        assert [r["visitor_code"] for r in res["rows"]] == ["V1"]
        assert res["rows"][0]["rank_national"] is None
    finally:
        rbac.CURRENT.reset(ctx)

    ctx = rbac.CURRENT.set(_principal("supervisor", supervisors=("S2",)))
    try:
        res = club_scorecard_v4_api.leaderboard("140508")
        assert [r["visitor_code"] for r in res["rows"]] == ["V2"]
    finally:
        rbac.CURRENT.reset(ctx)

    ctx = rbac.CURRENT.set(_principal("unexpected_mode"))
    try:
        res = club_scorecard_v4_api.leaderboard("140508")
        assert res["rows"] == []
    finally:
        rbac.CURRENT.reset(ctx)


def test_ingest_all_stages_and_cleans_up_staging_file(tmp_path: Path, monkeypatch):
    db_path = tmp_path / "sr.duckdb"
    raw_dir = tmp_path / "raw"
    raw_dir.mkdir()
    monkeypatch.setattr(config, "DB_PATH", db_path)

    res = ingest.ingest_all(raw_dir)
    assert res == []
    assert db_path.exists()
    assert not (tmp_path / "sr_ingest_staging.duckdb").exists()


def test_bi_sync_failure_does_not_open_active_db_read_write(tmp_path: Path, monkeypatch):
    monkeypatch.setattr(bi_sync_service, "STATUS_FILE", tmp_path / "bi_sync_status.json")
    monkeypatch.setattr(bi_sync_service, "STAGING_DB_PATH", tmp_path / "sr_staging.duckdb")
    monkeypatch.setattr(config, "DATA_DIR", tmp_path)

    called = []
    monkeypatch.setattr(bi_sync_service.db, "connect", lambda *a, **kw: called.append(kw))
    monkeypatch.setattr(bi_sync_service, "create_engine", lambda *a, **kw: (_ for _ in ()).throw(RuntimeError("ODBC down")))

    with pytest.raises(RuntimeError, match="ODBC down"):
        bi_sync_service.execute_bi_sync(["140508"])

    assert called == []
    status = json.loads((tmp_path / "bi_sync_status.json").read_text(encoding="utf-8"))
    assert status["state"] == "failed"
    assert "ODBC down" in status["error"]
