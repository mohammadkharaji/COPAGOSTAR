"""Tests for Azar 1405 per-group/per-category Sales Power Club campaigns."""
from __future__ import annotations

import json
import sys
from pathlib import Path

import duckdb
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import club_ladder as L
from app import club_ladder_data as D
from app import club_ladder_report as R


def _setup_test_duckdb(tmp_path: Path, monkeypatch) -> Path:
    db_path = tmp_path / "sr_test.duckdb"
    club_path = tmp_path / "club_test.duckdb"
    monkeypatch.setattr("app.config.DB_PATH", db_path)
    monkeypatch.setattr("app.club_ladder_report.DB_PATH", db_path, raising=False)

    from app import club_store
    monkeypatch.setattr(club_store.config, "DATA_DIR", tmp_path)
    monkeypatch.setattr(club_store, "pg_dsn", lambda: "")
    club_store._ready.clear()

    con = duckdb.connect(str(db_path))
    try:
        con.execute("""
            CREATE TABLE dim_product (
                unique_product_code VARCHAR,
                product_code VARCHAR,
                target_category VARCHAR
            )
        """)
        con.execute("""
            INSERT INTO dim_product VALUES
            ('U_OKOPA', 'P_OKOPA', 'اوکوپا'),
            ('U_OTHER_BISC', 'P_OTHER_BISC', 'بیسکوییت کرمدار'),
            ('U_CHOCO_WAFER', 'P_CHOCO_WAFER', 'ویفر شکلاتی'),
            ('U_OTHER_WAFER', 'P_OTHER_WAFER', 'ویفر کانتی'),
            ('U_EIN_1', 'P_EIN_1', 'بادی اسپلش'),
            ('U_EIN_2', 'P_EIN_2', 'شامپو موی سر')
        """)

        con.execute("""
            CREATE TABLE fact_target (
                core VARCHAR,
                month VARCHAR,
                branch VARCHAR,
                line VARCHAR,
                target_category VARCHAR,
                product_group VARCHAR,
                visitor_code VARCHAR,
                visitor_name VARCHAR,
                supervisor VARCHAR,
                manager VARCHAR,
                target_rial DOUBLE,
                target_coverage DOUBLE
            )
        """)
        # V1: Supermarket visitor in Tehran -> Okopa + Choco Wafer + EIN + Other Bisc
        # V2: Supermarket visitor in Tehran -> EIN only (no Okopa/Wafer target or sales)
        # V3: Talesh visitor (not in Sheet3 branch_line_coverage_targets) -> EIN with prior 3m history
        con.execute("""
            INSERT INTO fact_target VALUES
            ('کوپا گستر', '140509', 'شعبه تهران', 'لاین سوپرمارکت', 'اوکوپا', 'بیسکوییت', 'V1', 'علی', 'س1', 'م1', 1000.0, NULL),
            ('کوپا گستر', '140509', 'شعبه تهران', 'لاین سوپرمارکت', 'بیسکوییت کرمدار', 'بیسکوییت', 'V1', 'علی', 'س1', 'م1', 5000.0, NULL),
            ('کوپا گستر', '140509', 'شعبه تهران', 'لاین سوپرمارکت', 'ویفر شکلاتی', 'ویفر', 'V1', 'علی', 'س1', 'م1', 2000.0, NULL),
            ('کوپا گستر', '140509', 'شعبه تهران', 'لاین سوپرمارکت', 'بادی اسپلش', 'آرایشی بهداشتی', 'V1', 'علی', 'س1', 'م1', 1000.0, NULL),
            ('کوپا گستر', '140509', 'شعبه تهران', 'لاین سوپرمارکت', 'شامپو موی سر', 'آرایشی بهداشتی', 'V1', 'علی', 'س1', 'م1', 1000.0, NULL),
            ('کوپا گستر', '140509', 'شعبه تهران', 'لاین سوپرمارکت', 'بادی اسپلش', 'آرایشی بهداشتی', 'V2', 'رضا', 'س1', 'م1', 2000.0, NULL),
            ('کوپا گستر', '140509', 'شعبه تالش', 'لاین سوپرمارکت', 'بادی اسپلش', 'آرایشی بهداشتی', 'V3', 'سارا', 'س2', 'م2', 1000.0, NULL)
        """)

        con.execute("""
            CREATE TABLE fact_sales (
                core VARCHAR,
                year_month VARCHAR,
                jdate_key INTEGER,
                branch VARCHAR,
                group_name VARCHAR,
                visitor_code VARCHAR,
                visitor VARCHAR,
                supervisor VARCHAR,
                customer_code VARCHAR,
                unique_product_code VARCHAR,
                product_code VARCHAR,
                rial_vat DOUBLE,
                is_promo BOOLEAN,
                is_return BOOLEAN
            )
        """)
        rows = []
        # V1 sells Okopa to 56 distinct customers (hits پله ۲ = 55) and rial = 950/1000 = 0.95 (hits پله ۲ = 0.90)
        for i in range(1, 57):
            rows.append(('کوپا گستر', '140509', 14050910, 'شعبه تهران', 'لاین سوپرمارکت', 'V1', 'علی', 'س1', f'C_OK_{i}', 'U_OKOPA', 'P_OKOPA', 950.0 / 56.0, False, False))
        # V1 sells Other Bisc to 20 customers (must NOT count in Okopa!)
        for i in range(1, 21):
            rows.append(('کوپا گستر', '140509', 14050910, 'شعبه تهران', 'لاین سوپرمارکت', 'V1', 'علی', 'س1', f'C_OB_{i}', 'U_OTHER_BISC', 'P_OTHER_BISC', 500.0, False, False))
        # V1 sells Choco Wafer to 45 customers (hits پله ۱ = 45), rial = 1600/2000 = 0.80 (hits پله ۱ = 0.80)
        for i in range(1, 46):
            rows.append(('کوپا گستر', '140509', 14050912, 'شعبه تهران', 'لاین سوپرمارکت', 'V1', 'علی', 'س1', f'C_CW_{i}', 'U_CHOCO_WAFER', 'P_CHOCO_WAFER', 1600.0 / 45.0, False, False))
        # V1 sells Other Wafer (must NOT count in Choco Wafer!)
        rows.append(('کوپا گستر', '140509', 14050912, 'شعبه تهران', 'لاین سوپرمارکت', 'V1', 'علی', 'س1', 'C_OW_1', 'U_OTHER_WAFER', 'P_OTHER_WAFER', 900.0, False, False))
        # Return-only customer and promo-only customer for Okopa (must NOT count in coverage!)
        rows.append(('کوپا گستر', '140509', 14050913, 'شعبه تهران', 'لاین سوپرمارکت', 'V1', 'علی', 'س1', 'C_RET', 'U_OKOPA', 'P_OKOPA', -50.0, False, True))
        rows.append(('کوپا گستر', '140509', 14050913, 'شعبه تهران', 'لاین سوپرمارکت', 'V1', 'علی', 'س1', 'C_PRM', 'U_OKOPA', 'P_OKOPA', 50.0, True, False))

        # V1 sells EIN across TWO categories ('بادی اسپلش' and 'شامپو موی سر') to SAME customer C_EIN_SHARED -> must count as 1 customer, not 2!
        rows.append(('کوپا گستر', '140509', 14050914, 'شعبه تهران', 'لاین سوپرمارکت', 'V1', 'علی', 'س1', 'C_EIN_SHARED', 'U_EIN_1', 'P_EIN_1', 600.0, False, False))
        rows.append(('کوپا گستر', '140509', 14050914, 'شعبه تهران', 'لاین سوپرمارکت', 'V1', 'علی', 'س1', 'C_EIN_SHARED', 'U_EIN_2', 'P_EIN_2', 1200.0, False, False))
        # V2 sells EIN to 10 customers -> higher score than V1 or different score to test sorting
        for i in range(1, 11):
            rows.append(('کوپا گستر', '140509', 14050914, 'شعبه تهران', 'لاین سوپرمارکت', 'V2', 'رضا', 'س1', f'C_V2_{i}', 'U_EIN_1', 'P_EIN_1', 200.0, False, False))

        # V3 (Talesh) prior 3-month EIN sales for avg3m_plus_10pct fallback: 10 customers in 140508 -> ceil(10 * 1.1) = 11
        for i in range(1, 11):
            rows.append(('کوپا گستر', '140508', 14050815, 'شعبه تالش', 'لاین سوپرمارکت', 'V3', 'سارا', 'س2', f'C_P_{i}', 'U_EIN_1', 'P_EIN_1', 50.0, False, False))
        for i in range(1, 8):
            rows.append(('کوپا گستر', '140509', 14050915, 'شعبه تالش', 'لاین سوپرمارکت', 'V3', 'سارا', 'س2', f'C_V3_{i}', 'U_EIN_1', 'P_EIN_1', 100.0, False, False))

        con.executemany(
            "INSERT INTO fact_sales VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            rows,
        )
    finally:
        con.close()
    R.clear_cache()
    return db_path


def test_coverage_count_kpi_and_next_step():
    kpi = L.Kpi(
        key="okopa_cov",
        label="اشتراک اوکوپا",
        metric="coverage_count",
        weight=0.60,
        ladder=[[45, 10.0], [55, 17.5], [70, 25.0]],
        target_categories=["اوکوپا"],
    )
    rial = L.Kpi(
        key="okopa_rial",
        label="ریالی اوکوپا",
        metric="rial",
        weight=0.40,
        ladder=[[0.80, 12.5], [0.90, 18.75], [1.00, 25.0]],
        target_categories=["اوکوپا"],
    )
    cfg = L.LadderConfig(kpis=[kpi, rial], grade_bands=[], prize_table=[])
    score, kpis = L.month_score(cfg, {"okopa_cov": (None, 56.0), "okopa_rial": (1000.0, 950.0)}, 0)
    # coverage 56 >= 55 -> 17.5 * 0.6 = 10.5 ; rial 0.95 >= 0.90 -> 18.75 * 0.4 = 7.5 ; total = 18.0
    assert score == pytest.approx(18.0)
    assert kpis[0]["ratio"] == 56.0 and kpis[0]["target_categories"] == ["اوکوپا"]


def test_azar1405_campaigns_end_to_end_scoping_dedup_and_sorting(tmp_path, monkeypatch):
    _setup_test_duckdb(tmp_path, monkeypatch)
    from scripts.seed_azar1405_club_plans import AZAR_1405_PLANS, seed_plans

    # Seeding twice must be idempotent (3 plans total)
    first = seed_plans()
    second = seed_plans()
    assert [x["action"] for x in first] == ["inserted", "inserted", "inserted"]
    assert [x["action"] for x in second] == ["updated", "updated", "updated"]
    assert [x["id"] for x in first] == [x["id"] for x in second]

    from app import club
    plans = {p["name"]: p for p in club._plans("visitor")}
    assert len(plans) == 3

    # 1) Okopa plan: only V1 has Okopa target/sales; V2 & V3 must be excluded
    okopa_board = R.leaderboard(plans["طرح اوکوپا — آذر ۱۴۰۵"])
    assert [r["code"] for r in okopa_board["rows"]] == ["V1"]
    ok_row = okopa_board["rows"][0]
    assert ok_row["sales_rial"] == pytest.approx(950.0)   # promo=50, return=-50 -> net 950 in Okopa only (NOT +10000 from other_bisc)
    assert ok_row["provisional_month"]["score"] == pytest.approx(18.0)
    ok_sc = R.scorecard(plans["طرح اوکوپا — آذر ۱۴۰۵"], "V1", "140509")
    ok_kpis = {k["key"]: k for k in ok_sc["kpis"]}
    assert ok_kpis["okopa_coverage"]["actual"] == 56
    assert ok_kpis["okopa_coverage"]["target_missing"] is False
    assert ok_kpis["okopa_coverage"]["next_step"]["additional"] == pytest.approx(14.0)  # 70 - 56
    assert ok_kpis["okopa_rial"]["actual"] == pytest.approx(950.0)
    assert ok_sc["customers_count"] == 56
    assert ok_sc["sales_rial"] == pytest.approx(950.0)

    # 2) Choco Wafer plan: only V1 has Choco Wafer target/sales; excludes other wafer
    cw_board = R.leaderboard(plans["طرح ویفر شکلاتی (۵ لایه) — آذر ۱۴۰۵"])
    assert [r["code"] for r in cw_board["rows"]] == ["V1"]
    assert cw_board["rows"][0]["sales_rial"] == pytest.approx(1600.0)
    # 45 customers -> 10.0 * 0.6 = 6.0 ; 1600/2000 = 0.8 -> 12.5 * 0.4 = 5.0 ; total = 11.0
    assert cw_board["rows"][0]["provisional_month"]["score"] == pytest.approx(11.0)

    # 3) EIN Cosmetics plan: V1, V2, V3 all included; V1 customer C_EIN_SHARED counted ONCE across 2 EIN categories
    ein_board = R.leaderboard(plans["طرح آرایشی و بهداشتی (EIN) — آذر ۱۴۰۵"])
    by_code = {r["code"]: r for r in ein_board["rows"]}
    assert set(by_code) == {"V1", "V2", "V3"}
    ein_v1_sc = R.scorecard(plans["طرح آرایشی و بهداشتی (EIN) — آذر ۱۴۰۵"], "V1", "140509")
    v1_kpis = {k["key"]: k for k in ein_v1_sc["kpis"]}
    assert v1_kpis["ein_rial"]["target"] == pytest.approx(2000.0)
    assert v1_kpis["ein_rial"]["actual"] == pytest.approx(1800.0)  # 600 + 1200
    # Tehran Supermarket target = 940 split across 2 EIN visitors (V1, V2) -> ceil(940 / 2) = 470
    assert v1_kpis["ein_coverage"]["target"] == pytest.approx(470.0)
    assert v1_kpis["ein_coverage"]["actual"] == 1  # deduplicated across 2 categories!
    assert ein_v1_sc["customers_count"] == 1

    # V3 in Talesh is not in Sheet3 -> falls back to avg3m_plus_10pct = ceil(10 * 1.1) = 11
    ein_v3_sc = R.scorecard(plans["طرح آرایشی و بهداشتی (EIN) — آذر ۱۴۰۵"], "V3", "140509")
    v3_kpis = {k["key"]: k for k in ein_v3_sc["kpis"]}
    assert v3_kpis["ein_coverage"]["target"] == pytest.approx(11.0)
    assert v3_kpis["ein_coverage"]["actual"] == 7
    assert v3_kpis["ein_coverage"]["score"] == pytest.approx(8.75)  # 7/11 = 0.636 -> >= 0.60

    # Live in-progress month sorting: V2/V3 have higher provisional score than V1, so V1 is NOT first
    scores_order = [r["provisional_month"]["score"] for r in ein_board["rows"]]
    assert scores_order == sorted(scores_order, reverse=True)
