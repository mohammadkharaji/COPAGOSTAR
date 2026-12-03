"""Phase 1 TDD regression tests for RBAC scoping, returns/meetings/supervisor fixes, VIP upload ACLs, and Jalali cycle math."""
from __future__ import annotations

import io
import json
import sqlite3
import xml.etree.ElementTree as ET
import zipfile
from contextlib import closing
from pathlib import Path

import duckdb
import pytest
from fastapi.testclient import TestClient
from starlette.requests import Request
from test_api import TEST_PASSWORD, build_client, make_row

from app import admin, api, auth, config, rbac, returns, vip

S = "SRSalesProcedure1405"


def _login(app, username: str) -> TestClient:
    c = TestClient(app, base_url="https://testserver")
    r = c.post("/api/auth/login", json={"username": username, "password": TEST_PASSWORD})
    assert r.status_code == 200, r.text
    return c


def _setup_multi_branch_db(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    rows = {
        "sr_kg_140508": [
            make_row(S, "1", "C1", "1000", "10", date="1405/08/01", vcode="11", vname="ویزیتور ۱", branch="شعبه تهران", sup="سرپرست ۱"),
            make_row(S, "2", "C2", "2000", "20", date="1405/08/02", vcode="12", vname="ویزیتور ۲", branch="شعبه تهران", sup="سرپرست ۲"),
            make_row(S, "3", "C3", "4000", "40", date="1405/08/03", vcode="13", vname="ویزیتور ۳", branch="شعبه کرج", sup="سرپرست ۳"),
        ]
    }
    client = build_client(tmp_path, monkeypatch, rows)
    con = duckdb.connect(str(config.DB_PATH))
    try:
        con.execute("UPDATE fact_sales SET account_class = 'دفتر ۱' WHERE customer_code = 'C1'")
        con.execute("UPDATE fact_sales SET account_class = 'دفتر ۲' WHERE customer_code = 'C2'")
        con.execute("UPDATE fact_sales SET account_class = 'دفتر ۳' WHERE customer_code = 'C3'")
        con.executemany(
            """INSERT INTO fact_returns (
                core, dispatch_no, branch, tour_no, tour_date, order_date,
                customer_code, customer_name, supervisor, visitor, distributor, driver,
                invoice_no, settle_method, return_reason, order_rial, invoice_rial,
                full_return_rial, part_return_rial, return_rial, return_status,
                year_month, jdate_key, source_file
            ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            [
                (config.CORES["kg"], "D1", "شعبه تهران", "T1", "1405/08/01", "1405/08/01", "C1", "مشتری ۱",
                 "سرپرست ۱", "ویزیتور ۱", "موزع", "راننده", "F1", "نقد", "خرابی", 1000.0, 900.0, 0.0, 100.0, 100.0, "partial", "140508", 14050801, "ret"),
                (config.CORES["kg"], "D2", "شعبه تهران", "T2", "1405/08/02", "1405/08/02", "C2", "مشتری ۲",
                 "سرپرست ۲", "ویزیتور ۲", "موزع", "راننده", "F2", "نقد", "خرابی", 2000.0, 1800.0, 0.0, 200.0, 200.0, "partial", "140508", 14050802, "ret"),
                (config.CORES["kg"], "D3", "شعبه کرج", "T3", "1405/08/03", "1405/08/03", "C3", "مشتری ۳",
                 "سرپرست ۳", "ویزیتور ۳", "موزع", "راننده", "F3", "نقد", "خرابی", 4000.0, 3600.0, 0.0, 400.0, 400.0, "partial", "140508", 14050803, "ret"),
            ],
        )
        con.executemany(
            """INSERT INTO fact_target (
                chunk_id, core, month, branch, line, target_category, product_group,
                visitor_code, visitor_name, supervisor, manager, target_rial, target_coverage
            ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            [
                ("target_kg_140508", config.CORES["kg"], "140508", "شعبه تهران", "L1", "C1", "G1", "11", "ویزیتور ۱", "سرپرست ۱", "مدیر", 10000.0, None),
                ("target_kg_140508", config.CORES["kg"], "140508", "شعبه تهران", "L1", "C1", "G1", "12", "ویزیتور ۲", "سرپرست ۲", "مدیر", 20000.0, None),
                ("target_kg_140508", config.CORES["kg"], "140508", "شعبه کرج", "L1", "C1", "G1", "13", "ویزیتور ۳", "سرپرست ۳", "مدیر", 40000.0, None),
            ],
        )
    finally:
        con.close()
    return client


def _create_role_and_user(admin_client: TestClient, role_name: str, mode: str, pages: list[str],
                          username: str, branches=None, supervisors=None, offices=None, trade_supervisors=None):
    rr = admin_client.post("/api/admin/roles", json={"name": role_name, "pages": pages, "cores": ["kg"], "scope_mode": mode})
    assert rr.status_code in (200, 201), rr.text
    rid = rr.json()["id"]
    body = {"username": username, "password": TEST_PASSWORD, "role_id": rid}
    if branches is not None:
        body["branches"] = branches
    if supervisors is not None:
        body["supervisors"] = supervisors
    if offices is not None:
        body["offices"] = offices
    if trade_supervisors is not None:
        body["trade_supervisors"] = trade_supervisors
    ur = admin_client.post("/api/admin/users", json=body)
    assert ur.status_code == 201, ur.text
    return _login(admin_client.app, username)


def test_sec01_meetings_scope_for_supervisor_office_and_empty_branch(tmp_path, monkeypatch):
    admin_client = _setup_multi_branch_db(tmp_path, monkeypatch)

    sup_client = _create_role_and_user(
        admin_client, "سرپرست محدود", "supervisor", ["meeting_report", "overview"],
        "sup1.user", supervisors=["سرپرست ۱"],
    )
    r_sup = sup_client.get("/api/meetings/report", params={"core": "kg", "month": "140508"})
    assert r_sup.status_code == 200
    body_sup = r_sup.json()
    assert body_sup["target_summary"]["target_rial"] == 10000.0
    assert body_sup["returns_summary"]["return_rial"] == 100.0

    off_client = _create_role_and_user(
        admin_client, "دفتر محدود", "office", ["meeting_report", "overview"],
        "off1.user", offices=["شعبه تهران|دفتر ۱"],
    )
    r_off = off_client.get("/api/meetings/report", params={"core": "kg", "month": "140508"})
    assert r_off.status_code == 200
    body_off = r_off.json()
    assert body_off["target_summary"]["target_rial"] == 30000.0
    assert body_off["returns_summary"]["return_rial"] == 300.0

    empty_client = _create_role_and_user(
        admin_client, "شعبه خالی", "branch", ["meeting_report", "overview"],
        "empty.branch", branches=[],
    )
    r_empty = empty_client.get("/api/meetings/report", params={"core": "kg", "month": "140508"})
    assert r_empty.status_code == 200
    body_empty = r_empty.json()
    assert body_empty["target_summary"]["available"] is False
    assert body_empty["target_summary"].get("target_rial", 0.0) == 0.0
    assert body_empty["returns_summary"]["return_rial"] == 0.0


def test_sec02_returns_and_customer_profile_for_office_scope(tmp_path, monkeypatch):
    admin_client = _setup_multi_branch_db(tmp_path, monkeypatch)

    off_client = _create_role_and_user(
        admin_client, "دفتر بازگشتی", "office", ["returns", "customer"],
        "off.ret", offices=["شعبه تهران|دفتر ۱"],
    )
    rs = off_client.get("/api/returns/summary", params={"core": "kg"})
    assert rs.status_code == 200, rs.text
    assert rs.json()["total"]["return_rial"] == 300.0

    rl = off_client.get("/api/returns/list", params={"core": "kg"})
    assert rl.status_code == 200, rl.text
    assert rl.json()["count"] == 2

    cp = off_client.get("/api/customer/C1", params={"core": "kg"})
    assert cp.status_code == 200, cp.text
    assert cp.json()["dispatch_returns"]["total"]["return_rial"] == 100.0

    empty_off = _create_role_and_user(
        admin_client, "دفتر خالی", "office", ["returns", "customer"],
        "off.empty", offices=[],
    )
    rs_empty = empty_off.get("/api/returns/summary", params={"core": "kg"})
    assert rs_empty.status_code == 200, rs_empty.text
    assert rs_empty.json()["available"] is False


def test_sec03_vip_upload_restricted_and_template_scoped(tmp_path, monkeypatch):
    admin_client = _setup_multi_branch_db(tmp_path, monkeypatch)
    con = duckdb.connect(str(config.DB_PATH))
    try:
        con.execute(vip.VIP_DDL)
        con.executemany(
            "INSERT INTO dim_vip_customer VALUES (?, ?, ?, ?, ?, ?, ?)",
            [
                ("C1", "VIP+", "شعبه تهران", "فروشگاه ۱", "ترید الف", "سرپرست ۱", "1405-08-01"),
                ("C3", "VIP", "شعبه کرج", "فروشگاه ۳", "ترید ب", "سرپرست ۳", "1405-08-01"),
            ],
        )
    finally:
        con.close()

    # Branch manager must NOT upload global VIP roster via /api/vip/upload
    mgr_client = _create_role_and_user(
        admin_client, "مدیر شعبه تست", "branch", ["vip_customers"],
        "mgr.vip", branches=["شعبه تهران"],
    )
    up_denied = mgr_client.post("/api/vip/upload", content=b"x" * 200)
    assert up_denied.status_code == 403

    # Template download for branch-scoped user must only include their branch's VIP rows
    tpl = mgr_client.get("/api/vip/template")
    assert tpl.status_code == 200
    with zipfile.ZipFile(io.BytesIO(tpl.content)) as zf:
        root = ET.fromstring(zf.read("xl/worksheets/sheet1.xml"))
    ns = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    rows_xml = root.findall(".//s:sheetData/s:row", ns)
    branches_in_tpl = []
    for row in rows_xml[1:]:
        cells = row.findall("s:c", ns)
        if len(cells) >= 2:
            t_el = cells[1].find(".//s:t", ns)
            if t_el is not None and t_el.text:
                branches_in_tpl.append(t_el.text)
    assert branches_in_tpl == ["شعبه تهران"]

    # مدیر VIP role IS allowed to hit /api/vip/upload (reaches validation, not 403)
    vip_mgr = _create_role_and_user(
        admin_client, "مدیر VIP", "all", ["vip_customers"],
        "vip.manager",
    )
    up_bad = vip_mgr.post("/api/vip/upload", content=b"not-a-valid-zip-excel-" * 10)
    assert up_bad.status_code == 400
    assert "Traceback" not in up_bad.text
    assert "BadZipFile" not in up_bad.text


def test_sec04_migration_runs_once_and_default_roles_exclude_admin_only(tmp_path, monkeypatch):
    admin_client = _setup_multi_branch_db(tmp_path, monkeypatch)
    rbac.ensure_store()

    # Check schema_migrations version=1 exists and remove customer_status from معاونت فروش
    r_defaults = admin_client.post("/api/admin/roles/defaults")
    assert r_defaults.status_code in (200, 201)

    with closing(sqlite3.connect(rbac.accounts_path())) as con:
        roles = con.execute("SELECT name, pages FROM roles").fetchall()
        for rname, pjson in roles:
            plist = json.loads(pjson)
            for p in rbac.ADMIN_ONLY_PAGES:
                assert p not in plist, f"Non-admin role {rname} unexpectedly has admin-only page {p}"
        vp_pages = json.loads(con.execute("SELECT pages FROM roles WHERE name='معاونت فروش'").fetchone()[0])
        vp_pages = [p for p in vp_pages if p != "customer_status"]
        con.execute("UPDATE roles SET pages=? WHERE name='معاونت فروش'", (json.dumps(vp_pages),))
        con.commit()

    # Clear in-process cache and re-run ensure_store(): removed page must NOT be forcefully re-added
    rbac._ready.clear()
    rbac.ensure_store()
    with closing(sqlite3.connect(rbac.accounts_path())) as con:
        vp_after = json.loads(con.execute("SELECT pages FROM roles WHERE name='معاونت فروش'").fetchone()[0])
        assert "customer_status" not in vp_after


def test_sec06_pareto_enforces_customer_and_visitor_pages(tmp_path, monkeypatch):
    admin_client = _setup_multi_branch_db(tmp_path, monkeypatch)
    pareto_only = _create_role_and_user(
        admin_client, "فقط پارتو", "all", ["pareto"], "pareto.only",
    )
    assert pareto_only.get("/api/pareto", params={"by": "branch", "core": "kg"}).status_code == 200
    assert pareto_only.get("/api/pareto", params={"by": "product", "core": "kg"}).status_code == 200
    assert pareto_only.get("/api/pareto", params={"by": "customer", "core": "kg"}).status_code == 403
    assert pareto_only.get("/api/pareto", params={"by": "visitor", "core": "kg"}).status_code == 403


def test_sec07_and_data06_supervisor_vip_scope_and_dispatch_returns(tmp_path, monkeypatch):
    admin_client = _setup_multi_branch_db(tmp_path, monkeypatch)
    con = duckdb.connect(str(config.DB_PATH))
    try:
        con.execute(vip.VIP_DDL)
        # Same customer C3 bought in Tehran & Karaj in fact_sales; here VIP customer C1 is under ترید الف
        con.execute(
            "INSERT INTO dim_vip_customer VALUES ('C3', 'VIP+', 'شعبه کرج', 'مشتری ۳', 'ترید مشترک', 'سرپرست ۳', '1405-08-01')"
        )
        # Also give C3 a row in Tehran in fact_sales to prove scope isolation on VIP profile
        con.execute(
            """INSERT INTO fact_sales (
                core, source_table, year_month, jdate_key, invoice_date, invoice_code,
                customer_code, customer_name, visitor_code, visitor, branch, account_class,
                supervisor, rial_vat, qty, total_discount, discount, settlement_discount, is_promo, is_return
            ) VALUES (?, 's', '140508', 14050805, '1405/08/05', 'INV-TEH-C3',
                      'C3', 'مشتری ۳', '11', 'ویزیتور ۱', 'شعبه تهران', 'شعبه تهران|دفتر ۱',
                      'سرپرست ۱', 500.0, 5.0, 0, 0, 0, FALSE, FALSE)""",
            [config.CORES["kg"]],
        )
    finally:
        con.close()

    # Branch manager for کرج asks for VIP trade supervisor 'ترید مشترک': must NOT include Tehran's 500.0 row!
    krj_client = _create_role_and_user(
        admin_client, "مدیر کرج", "branch", ["supervisor", "vip_customers"],
        "krj.mgr", branches=["شعبه کرج"],
    )
    rv = krj_client.get("/api/supervisor/vip/ترید مشترک", params={"core": "kg"})
    assert rv.status_code == 200, rv.text
    assert rv.json()["sales_rial"] == 4000.0

    # DATA-06: Sales supervisor profile must return dispatch returns matching supervisor='سرپرست ۱'
    rs = admin_client.get("/api/supervisor/sales/سرپرست ۱", params={"core": "kg"})
    assert rs.status_code == 200, rs.text
    dr = rs.json()["dispatch_returns"]
    assert dr is not None
    assert dr["available"] is True
    assert dr["total"]["return_rial"] == 100.0


def test_data07_product_metrics_multi_year_jalali_cycle(tmp_path, monkeypatch):
    rows = {
        "sr_kg_140412": [
            make_row(S, "1", "C1", "1000", "10", date="1404/12/20", brand="برند الف"),
        ],
        "sr_kg_140501": [
            make_row(S, "2", "C1", "1000", "10", date="1405/01/10", brand="برند الف"),
        ],
    }
    build_client(tmp_path, monkeypatch, rows)
    ctx = rbac.CURRENT.set(rbac.superadmin())
    try:
        req = Request({"type": "http", "query_string": b"", "headers": []})
        res = api.product_metrics(req, core="kg", by="brand")
        assert res["available"] is True
        # 1404/12/20 to 1405/01/10 is 19 days (1404 is non-leap, 29 days in Esfand -> 9 + 10 = 19 days),
        # never 346 days caused by ignoring year in jdate_key!
        assert 18.0 <= res["item_cycles"].get("برند الف", 0) <= 20.0
        assert res["summary_cycle"] is not None and 18.0 <= res["summary_cycle"] <= 20.0
    finally:
        rbac.CURRENT.reset(ctx)


def test_sec_x_request_id_sanitized(tmp_path, monkeypatch):
    admin_client = _setup_multi_branch_db(tmp_path, monkeypatch)
    r = admin_client.get("/api/health", headers={"X-Request-ID": "bad\r\nid with spaces!!"})
    assert r.status_code == 200
    rid = r.headers.get("X-Request-ID", "")
    assert "bad" not in rid and len(rid) <= 64 and rid.isalnum()
