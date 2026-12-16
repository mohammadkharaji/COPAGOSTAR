"""Tests for Business Managers (مدیران بیزینس): Excel upload, Data Health, RBAC isolation, dual KPIs, and export."""
from __future__ import annotations

import importlib
from datetime import datetime
from fastapi.testclient import TestClient

from app import query_helpers
from test_api import TEST_PASSWORD, build_client, make_row, product_tsv
from test_excel_uploads_and_cascading_filters import _build_xlsx

S = "SRSalesProcedure1405"


def _login(app, username: str) -> TestClient:
    c = TestClient(app, base_url="https://testserver")
    r = c.post("/api/auth/login", json={"username": username, "password": TEST_PASSWORD})
    assert r.status_code == 200, r.text
    return c


def _kpi_fixture():
    """Hand-calculated multi-day, multi-product-group sales fixture.

    Visitor V1 (11, تهران, سرپرست ۱):
      - Day 1405/08/01, Inv INV1: 2 Biscuit lines + 3 Wafer lines = 5 total lines
      - Day 1405/08/01, Inv INV2: 4 Wafer lines only (0 Biscuit)
      - Day 1405/08/02, Inv INV3: 1 Biscuit line
      - Day 1405/08/03, Inv INV4: 1 Wafer line only (0 Biscuit)
    Visitor V2 (12, کرج, سرپرست ۲):
      - Day 1405/08/01, Inv INV5: 3 Biscuit lines + 1 Dessert line = 4 total lines
    """
    prod = product_tsv(
        ("P_BISC", "گروه بیسکوییت", "بیسکوییت"),
        ("P_DES", "گروه دسر", "دسر"),
        ("P_WAF", "گروه ویفر", "ویفر"),
    )
    rows = [
        # INV1 (Day 1, V1): 2 Biscuit + 3 Wafer
        make_row(S, "INV1", "C1", "1000", "2", vcode="11", vname="ویزیتور ۱", date="1405/08/01", branch="شعبه تهران", ucode="P_BISC", sup="سرپرست ۱"),
        make_row(S, "INV1", "C1", "1500", "3", vcode="11", vname="ویزیتور ۱", date="1405/08/01", branch="شعبه تهران", ucode="P_BISC", sup="سرپرست ۱"),
        make_row(S, "INV1", "C1", "2000", "4", vcode="11", vname="ویزیتور ۱", date="1405/08/01", branch="شعبه تهران", ucode="P_WAF", sup="سرپرست ۱"),
        make_row(S, "INV1", "C1", "2500", "5", vcode="11", vname="ویزیتور ۱", date="1405/08/01", branch="شعبه تهران", ucode="P_WAF", sup="سرپرست ۱"),
        make_row(S, "INV1", "C1", "3000", "6", vcode="11", vname="ویزیتور ۱", date="1405/08/01", branch="شعبه تهران", ucode="P_WAF", sup="سرپرست ۱"),
        # INV2 (Day 1, V1): 4 Wafer only
        make_row(S, "INV2", "C2", "500", "1", vcode="11", vname="ویزیتور ۱", date="1405/08/01", branch="شعبه تهران", ucode="P_WAF", sup="سرپرست ۱"),
        make_row(S, "INV2", "C2", "500", "1", vcode="11", vname="ویزیتور ۱", date="1405/08/01", branch="شعبه تهران", ucode="P_WAF", sup="سرپرست ۱"),
        make_row(S, "INV2", "C2", "500", "1", vcode="11", vname="ویزیتور ۱", date="1405/08/01", branch="شعبه تهران", ucode="P_WAF", sup="سرپرست ۱"),
        make_row(S, "INV2", "C2", "500", "1", vcode="11", vname="ویزیتور ۱", date="1405/08/01", branch="شعبه تهران", ucode="P_WAF", sup="سرپرست ۱"),
        # INV3 (Day 2, V1): 1 Biscuit
        make_row(S, "INV3", "C3", "1200", "2", vcode="11", vname="ویزیتور ۱", date="1405/08/02", branch="شعبه تهران", ucode="P_BISC", sup="سرپرست ۱"),
        # INV4 (Day 3, V1): 1 Wafer only
        make_row(S, "INV4", "C4", "800", "1", vcode="11", vname="ویزیتور ۱", date="1405/08/03", branch="شعبه تهران", ucode="P_WAF", sup="سرپرست ۱"),
        # INV5 (Day 1, V2): 3 Biscuit + 1 Dessert
        make_row(S, "INV5", "C5", "1000", "1", vcode="12", vname="ویزیتور ۲", date="1405/08/01", branch="شعبه کرج", ucode="P_BISC", sup="سرپرست ۲"),
        make_row(S, "INV5", "C5", "1000", "1", vcode="12", vname="ویزیتور ۲", date="1405/08/01", branch="شعبه کرج", ucode="P_BISC", sup="سرپرست ۲"),
        make_row(S, "INV5", "C5", "1000", "1", vcode="12", vname="ویزیتور ۲", date="1405/08/01", branch="شعبه کرج", ucode="P_BISC", sup="سرپرست ۲"),
        make_row(S, "INV5", "C5", "4000", "2", vcode="12", vname="ویزیتور ۲", date="1405/08/01", branch="شعبه کرج", ucode="P_DES", sup="سرپرست ۲"),
    ]
    return {"sr_kg_140508": rows}, prod


def _upload_bm(admin: TestClient, rows=None):
    if rows is None:
        rows = [
            ["مدیر بیزینس", "نام محصول"],
            ["امیرحسین شایسته", "بیسکوییت"],
            ["امیرحسین شایسته", "دسر"],
            ["آرمین بحرخزان", "ویفر"],
        ]
    xlsx = _build_xlsx([("Sheet1", rows)])
    r = admin.post(
        "/api/admin/uploads/business_managers?filename=مدیر بیزینس.xlsx",
        content=xlsx,
        headers={"Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"},
    )
    return r


def test_bm_excel_upload_and_data_health(tmp_path, monkeypatch):
    query_helpers._READ_CACHE.clear()
    chunks, prod = _kpi_fixture()
    admin = build_client(tmp_path, monkeypatch, chunks, product=prod)

    # Before upload: health shows not loaded
    h0 = admin.get("/api/data-health").json()
    assert h0["business_managers_health"]["loaded"] is False

    # Invalid Excel rejected with 400
    bad = _upload_bm(admin, rows=[["ستون اشتباه", "مقدار"], ["الف", "ب"]])
    assert bad.status_code == 400

    # Valid upload succeeds
    up = _upload_bm(admin)
    assert up.status_code == 200, up.text
    body = up.json()
    assert body["kind"] == "business_managers"
    assert body["rows"] == 3
    assert body["details"]["managers"] == 2
    assert body["details"]["product_groups"] == 3

    # Data health reports manual upload + mapping health
    h1 = admin.get("/api/data-health").json()
    cats = {m["category"] for m in h1["manual_uploads"]}
    assert "business_managers" in cats
    bmh = h1["business_managers_health"]
    assert bmh["loaded"] is True
    assert bmh["managers_count"] == 2
    assert bmh["product_groups_count"] == 3
    assert bmh["unmapped_sales_groups"] == []
    assert bmh["mapped_without_sales"] == []

    # Admin options exposes business_managers list
    opts = admin.get("/api/admin/options").json()
    bm_opts = {x["name"]: x["product_groups"] for x in opts["business_managers"]}
    assert bm_opts["امیرحسین شایسته"] == ["بیسکوییت", "دسر"]
    assert bm_opts["آرمین بحرخزان"] == ["ویفر"]


def test_bm_kpi_math_and_strict_rbac_isolation(tmp_path, monkeypatch):
    query_helpers._READ_CACHE.clear()
    chunks, prod = _kpi_fixture()
    admin = build_client(tmp_path, monkeypatch, chunks, product=prod)
    assert _upload_bm(admin).status_code == 200

    # Create default roles (includes مدیر بیزینس)
    dr = admin.post("/api/admin/roles/defaults")
    assert dr.status_code == 200
    roles = {r["name"]: r for r in admin.get("/api/admin/roles").json()}
    bm_role_id = roles["مدیر بیزینس"]["id"]
    assert admin.patch(f"/api/admin/roles/{bm_role_id}", json={"passkey_policy": "off"}).status_code == 200

    # Create two business manager users and one unassigned user
    assert admin.post(
        "/api/admin/users",
        json={
            "username": "shayesteh",
            "password": TEST_PASSWORD,
            "role_id": bm_role_id,
            "business_managers": ["امیرحسین شایسته"],
        },
    ).status_code == 201
    assert admin.post(
        "/api/admin/users",
        json={
            "username": "bahrkhazan",
            "password": TEST_PASSWORD,
            "role_id": bm_role_id,
            "business_managers": ["آرمین بحرخزان"],
        },
    ).status_code == 201
    assert admin.post(
        "/api/admin/users",
        json={
            "username": "unassigned.bm",
            "password": TEST_PASSWORD,
            "role_id": bm_role_id,
            "business_managers": [],
        },
    ).status_code == 201

    c_shay = _login(admin.app, "shayesteh")
    c_bahr = _login(admin.app, "bahrkhazan")
    c_none = _login(admin.app, "unassigned.bm")

    # Restricted manager cannot see /api/overview
    assert c_shay.get("/api/overview", params={"core": "kg"}).status_code == 403

    # Restricted manager cannot query another manager or another product group
    assert c_shay.get("/api/business-managers/report", params={"core": "kg", "manager": "آرمین بحرخزان"}).status_code == 403
    assert c_shay.get("/api/business-managers/report", params={"core": "kg", "product_group": "ویفر"}).status_code == 403

    # Unassigned fails closed
    r_none = c_none.get("/api/business-managers/report", params={"core": "kg"})
    assert r_none.status_code == 200
    assert r_none.json()["unassigned"] is True
    assert r_none.json()["visitors"] == []

    # Check exact math for آرمین بحرخزان (ویفر only):
    # V1 has Wafer in INV1 (3 lines, Day 1), INV2 (4 lines, Day 1), INV4 (1 line, Day 3) -> 8 lines, 3 invoices, 2 active days!
    # V2 has 0 Wafer!
    rep_bahr = c_bahr.get("/api/business-managers/report", params={"core": "kg"}).json()
    assert rep_bahr["can_view_all_managers"] is False
    assert rep_bahr["active_product_groups"] == ["ویفر"]
    assert rep_bahr["kpis"]["managed"]["total_lines"] == 8
    assert rep_bahr["kpis"]["managed"]["total_invoices"] == 3
    assert abs(rep_bahr["kpis"]["managed"]["avg_lines_per_invoice"] - (8 / 3)) < 1e-6
    assert rep_bahr["kpis"]["managed"]["total_visitor_active_days"] == 2
    assert abs(rep_bahr["kpis"]["managed"]["avg_daily_invoices"] - 1.5) < 1e-6
    # All-basket benchmark: 15 lines / 5 invoices = 3.0; 5 invoices / (3 days V1 + 1 day V2 = 4 days) = 1.25
    assert rep_bahr["kpis"]["all_basket"]["total_lines"] == 15
    assert rep_bahr["kpis"]["all_basket"]["total_invoices"] == 5
    assert abs(rep_bahr["kpis"]["all_basket"]["avg_lines_per_invoice"] - 3.0) < 1e-6
    assert abs(rep_bahr["kpis"]["all_basket"]["avg_daily_invoices"] - 1.25) < 1e-6

    # Cache isolation: admin -> shayesteh -> bahrkhazan must never bleed into each other
    rep_admin_all = admin.get("/api/business-managers/report", params={"core": "kg"}).json()
    assert rep_admin_all["can_view_all_managers"] is True
    assert len(rep_admin_all["product_groups"]) == 3

    rep_shay = c_shay.get("/api/business-managers/report", params={"core": "kg"}).json()
    assert rep_shay["active_product_groups"] == ["بیسکوییت", "دسر"]
    # Amirhossein (Biscuit+Dessert):
    # INV1 (2 lines, V1 Day1), INV3 (1 line, V1 Day2), INV5 (4 lines, V2 Day1) -> 7 lines / 3 invoices = 7/3; 3 inv / 3 vis-days = 1.0
    assert rep_shay["kpis"]["managed"]["total_lines"] == 7
    assert rep_shay["kpis"]["managed"]["total_invoices"] == 3
    assert abs(rep_shay["kpis"]["managed"]["avg_lines_per_invoice"] - (7 / 3)) < 1e-6
    assert abs(rep_shay["kpis"]["managed"]["avg_daily_invoices"] - 1.0) < 1e-6

    # Single product_group filter within own groups (بیسکوییت only):
    # INV1 (2 lines, V1 Day1), INV3 (1 line, V1 Day2), INV5 (3 lines, V2 Day1) -> 6 lines / 3 invoices = 2.0
    rep_shay_bisc = c_shay.get("/api/business-managers/report", params={"core": "kg", "product_group": "بیسکوییت"}).json()
    assert rep_shay_bisc["active_product_groups"] == ["بیسکوییت"]
    assert rep_shay_bisc["kpis"]["managed"]["total_lines"] == 6
    assert rep_shay_bisc["kpis"]["managed"]["total_invoices"] == 3
    assert abs(rep_shay_bisc["kpis"]["managed"]["avg_lines_per_invoice"] - 2.0) < 1e-6

    # Excel export returns valid xlsx
    exp = c_shay.get("/api/business-managers/export", params={"core": "kg"})
    assert exp.status_code == 200
    assert exp.content[:2] == b"PK"


def test_visitor_and_supervisor_and_club_kpis(tmp_path, monkeypatch):
    query_helpers._READ_CACHE.clear()
    chunks, prod = _kpi_fixture()
    admin = build_client(tmp_path, monkeypatch, chunks, product=prod)

    # Visitor list
    vis_list = admin.get("/api/visitors", params={"core": "kg"}).json()["visitors"]
    v1 = next(v for v in vis_list if v["code"] == "11")
    # V1 total: 5 + 4 + 1 + 1 = 11 lines, 4 invoices, 3 active days
    assert abs(v1["avg_lines_per_invoice"] - (11 / 4)) < 1e-6
    assert abs(v1["avg_daily_invoices"] - (4 / 3)) < 1e-6

    # Visitor profile
    vp1 = admin.get("/api/visitor/11", params={"core": "kg"}).json()
    assert abs(vp1["avg_lines_per_invoice"] - (11 / 4)) < 1e-6
    assert abs(vp1["avg_daily_invoices"] - (4 / 3)) < 1e-6

    # Supervisor list & profile
    sups = admin.get("/api/supervisor/list", params={"core": "kg"}).json()["supervisors"]
    s1 = next(s for s in sups if s["name"] == "سرپرست ۱")
    assert abs(s1["avg_lines_per_invoice"] - (11 / 4)) < 1e-6
    assert abs(s1["avg_daily_invoices"] - (4 / 3)) < 1e-6

    sp1 = admin.get("/api/supervisor/sales/سرپرست ۱", params={"core": "kg"}).json()
    assert abs(sp1["avg_lines_per_invoice"] - (11 / 4)) < 1e-6
    assert abs(sp1["avg_daily_invoices"] - (4 / 3)) < 1e-6
    assert len(sp1["visitors"]) == 1
    assert abs(sp1["visitors"][0]["avg_lines_per_invoice"] - (11 / 4)) < 1e-6
    assert abs(sp1["visitors"][0]["avg_daily_invoices"] - (4 / 3)) < 1e-6

    # Sales Power Club visitor panel KPIs
    roles = {r["name"]: r for r in admin.get("/api/admin/roles").json()}
    if "Sales Power Club" not in roles:
        admin.post("/api/admin/roles/defaults")
        roles = {r["name"]: r for r in admin.get("/api/admin/roles").json()}
    club_role_id = roles["Sales Power Club"]["id"]
    assert admin.post(
        "/api/admin/users",
        json={"username": "vis11", "password": TEST_PASSWORD, "role_id": club_role_id},
    ).status_code == 201
    assert admin.put("/api/club/link", json={"username": "vis11", "kind": "visitor", "code": "11"}).status_code == 200

    c_vis = _login(admin.app, "vis11")
    team_res = c_vis.get("/api/club/visitor/team").json()
    act = team_res["visitor_summary"]["activity_kpis"]
    assert act is not None
    assert act["sales_lines"] == 11
    assert act["sales_invoices"] == 4
    assert act["active_days"] == 3
    assert abs(act["avg_lines_per_invoice"] - (11 / 4)) < 1e-6
    assert abs(act["avg_daily_invoices"] - (4 / 3)) < 1e-6
