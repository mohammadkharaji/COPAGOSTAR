"""Phase 3 & 4 Batch A TDD tests: holding summary, Alert Center, weighted EOM forecast, Cohort/RFM/Churn/Basket, and route_no metrics."""
from __future__ import annotations

from pathlib import Path

import pytest
from test_phase1_security_and_fixes import _create_role_and_user, _setup_multi_branch_db

from app import db, query_helpers

S = "SRSalesProcedure1405"
R = "SRDatedSalesReturnProcedurewithVAT1405"


def _seed_analytics_db(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    admin = _setup_multi_branch_db(tmp_path, monkeypatch)
    con = db.connect()
    try:
        # Insert 3 prior months + current month (140508) across kg & ch + dim_customer + dim_vip_customer + fact_target
        seed_rows = [
            (S, "کوپا گستر", 14050505, "140505", "K1", "C1", "مشتری ۱", "شعبه تهران", "سرپرست الف",
             "محصول تست ۱", "برند الف", "گروه ۱", 500.0, 5.0, False, False),
            (S, "کوپا گستر", 14050520, "140505", "K2", "C1", "مشتری ۱", "شعبه تهران", "سرپرست الف",
             "محصول تست ۲", "برند ب", "گروه ۲", 500.0, 5.0, False, False),
            (S, "کوپا گستر", 14050520, "140505", "K2", "C1", "مشتری ۱", "شعبه تهران", "سرپرست الف",
             "محصول تست ۱", "برند الف", "گروه ۱", 500.0, 5.0, False, False),
            (S, "کوپا گستر", 14050605, "140506", "K3", "C1", "مشتری ۱", "شعبه تهران", "سرپرست الف",
             "محصول تست ۱", "برند الف", "گروه ۱", 600.0, 6.0, False, False),
            (S, "کوپا گستر", 14050704, "140507", "K4", "C2", "مشتری ۲", "شعبه مشهد", "سرپرست ب",
             "محصول تست ۱", "برند الف", "گروه ۱", 1200.0, 10.0, False, False),
            # Inactive / VIP-drop / early-churn customer (3 invoices 30d apart, silent in 140508)
            (S, "کوپا گستر", 14050501, "140505", "V1", "C_VIP_OLD", "مشتری ویژه راکد", "شعبه مشهد", "سرپرست ب",
             "محصول تست ۱", "برند الف", "گروه ۱", 1500.0, 10.0, False, False),
            (S, "کوپا گستر", 14050601, "140506", "V2", "C_VIP_OLD", "مشتری ویژه راکد", "شعبه مشهد", "سرپرست ب",
             "محصول تست ۱", "برند الف", "گروه ۱", 1500.0, 10.0, False, False),
            (S, "کوپا گستر", 14050701, "140507", "V3", "C_VIP_OLD", "مشتری ویژه راکد", "شعبه مشهد", "سرپرست ب",
             "محصول تست ۱", "برند الف", "گروه ۱", 1500.0, 10.0, False, False),
            (R, "کوپا گستر", 14050812, "140508", "RET1", "C2", "مشتری ۲", "شعبه مشهد", "سرپرست ب",
             "محصول تست ۱", "برند الف", "گروه ۱", -500.0, -2.0, False, True),
            (S, "چیتا (فروش زنجیره‌ای)", 14050810, "140508", "CH1", "C9", "مشتری چیتا", "شعبه تهران", "سرپرست الف",
             "محصول چیتا", "برند الف", "گروه ۱", 900.0, 9.0, False, False),
        ]
        for idx, vals in enumerate(seed_rows):
            con.execute(
                """INSERT INTO fact_sales (
                       chunk_id, source_table, core, jdate_key, year_month, invoice_code,
                       customer_code, customer_name, branch, supervisor,
                       product_name, brand, main_group, rial_vat, qty, unit_multiplier,
                       is_promo, is_return, total_discount, discount, settlement_discount
                   ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1.0, ?, ?, 0, 0, 0)""",
                [f"seed_{idx}", *vals],
            )
        con.execute(
            """INSERT OR IGNORE INTO dim_customer (customer_code, customer_name, branch, status, grade, route_no) VALUES
               ('C1', 'مشتری ۱', 'شعبه تهران', 'فعال', 'A', 'RT-101'),
               ('C2', 'مشتری ۲', 'شعبه مشهد', 'فعال', 'B', 'RT-202'),
               ('C_VIP_OLD', 'مشتری ویژه راکد', 'شعبه مشهد', 'فعال', 'A', 'RT-303')"""
        )
        con.execute(
            """CREATE TABLE IF NOT EXISTS dim_vip_customer (
                   customer_code VARCHAR PRIMARY KEY, vip_tier VARCHAR NOT NULL,
                   branch VARCHAR NOT NULL, customer_name VARCHAR NOT NULL,
                   trade_supervisor VARCHAR NOT NULL, sales_supervisor VARCHAR NOT NULL, updated_at VARCHAR
               )"""
        )
        con.execute(
            """INSERT OR REPLACE INTO dim_vip_customer VALUES
               ('C_VIP_OLD', 'VIP', 'شعبه مشهد', 'مشتری ویژه راکد', 'ترید ۱', 'سرپرست ب', '1405/08/12')"""
        )
        con.execute("UPDATE fact_target SET target_coverage = 45 WHERE core='کوپا گستر' AND month='140508'")
    finally:
        con.close()
    query_helpers._READ_CACHE.clear()
    return admin


def test_p3_holding_summary_and_target_weighted_eom(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    admin = _seed_analytics_db(tmp_path, monkeypatch)

    hold = admin.get("/api/holding/summary").json()
    assert hold["available"] is True
    assert set(hold["cores_included"]) == {"kg", "ch"}
    by_core = {c["core"]: c for c in hold["cores"]}
    assert by_core["kg"]["target_available"] is True
    assert by_core["ch"]["target_available"] is False
    assert hold["net_rial"] == pytest.approx(by_core["kg"]["net_rial"] + by_core["ch"]["net_rial"])

    # Weighted EOM forecast & target_coverage present on target report
    tgt = admin.get("/api/target", params={"core": "kg", "month": "140508", "by": "branch"}).json()
    assert tgt["available"] is True
    assert "weighted_projected_rial" in tgt["summary"]
    assert tgt["summary"]["target_coverage_total"] > 0
    assert tgt["summary"]["forecast_history_months"] >= 1
    assert any(r.get("target_coverage") for r in tgt["rows"] if not r["synthetic"])

    # pace & calendar expose weighted forecast & inclusive passed days
    pace_j = admin.get("/api/pace", params={"core": "kg", "month": "140508"}).json()
    assert pace_j["weighted_projected_net_rial"] is not None
    assert pace_j["low_confidence"] is False
    cal_j = admin.get("/api/calendar", params={"on": "1405/07/19"}).json()
    assert cal_j["days_passed"] == 15
    assert cal_j["days_passed_inclusive"] == 16


def test_p3_alerts_center_and_rbac_scoping(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    admin = _seed_analytics_db(tmp_path, monkeypatch)

    alerts = admin.get("/api/alerts/center", params={"core": "kg", "month": "140508"}).json()
    assert alerts["available"] is True
    cats = {a["category"] for a in alerts["alerts"]}
    assert "vip_drop" in cats
    assert "return_spike" in cats or "sku_anomaly" in cats

    # Tehran-scoped user only receives Tehran alerts, never مشهد VIP drops
    tehran = _create_role_and_user(admin, "تهران فقط", "branch", ["overview", "target"], "tehran.alerts", branches=["شعبه تهران"])
    t_alerts = tehran.get("/api/alerts/center", params={"core": "kg", "month": "140508"}).json()
    assert all("مشهد" not in a["detail"] and a["category"] != "vip_drop" for a in t_alerts["alerts"])

    # Overview bundle delivers branch_targets plus live holding & alerts blocks (P4-01)
    bundle = admin.get("/api/overview/bundle", params={"core": "kg", "month": "140508"}).json()
    assert bundle["holding"]["available"] is True
    assert bundle["alerts"]["available"] is True
    assert bundle["branch_targets"]["available"] is True


def test_p4_cohort_rfm_churn_basket_and_route_penetration(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    admin = _seed_analytics_db(tmp_path, monkeypatch)

    cm = admin.get("/api/analytics/customer-metrics", params={"core": "kg", "target_month": "140508"}).json()
    assert cm["available"] is True
    assert isinstance(cm["cohort_retention"], list) and len(cm["cohort_retention"]) >= 1
    assert isinstance(cm["rfm_segments"], list) and sum(s["count"] for s in cm["rfm_segments"]) >= 1
    assert isinstance(cm["early_churn_risk"], list)

    non_empty_seg = next(s for s in cm["rfm_segments"] if s["count"] > 0)["segment"]
    rfm_list = admin.get("/api/analytics/rfm-customers", params={"core": "kg", "segment": non_empty_seg}).json()
    assert rfm_list["available"] is True
    assert rfm_list["segment"] == non_empty_seg
    assert rfm_list["total"] == next(s["count"] for s in cm["rfm_segments"] if s["segment"] == non_empty_seg)
    assert len(rfm_list["items"]) == rfm_list["total"]
    assert admin.get("/api/analytics/rfm-customers", params={"core": "kg", "segment": "InvalidSeg"}).status_code == 400

    pm = admin.get("/api/analytics/product-metrics", params={"core": "kg"}).json()
    assert pm["available"] is True
    assert isinstance(pm["market_basket"], list) and len(pm["market_basket"]) >= 1
    assert any(p["co_invoices"] >= 1 and p["lift"] > 0 for p in pm["market_basket"])
    assert isinstance(pm["sku_anomalies"], list)

    cs = admin.get("/api/customer_status/summary", params={"core": "kg", "month": "140508"}).json()
    assert cs["available"] is True
    assert any(r["route_no"] == "RT-101" and r["penetration_pct"] >= 0 for r in cs["breakdowns"]["by_route"])

    inact = admin.get("/api/inactive-customers", params={"core": "kg", "days": 30}).json()
    assert inact["available"] is True
    assert any(r["route_no"] == "RT-303" for r in inact["by_route"])
    assert any(i.get("route_no") == "RT-303" for i in inact["items"])
