"""Tests for VIP Customers module, returns separation, and trade-supervisor scoping."""
from __future__ import annotations

from pathlib import Path

import duckdb
import pytest
from fastapi.testclient import TestClient

from app import config, rbac, vip
from app.api import app


@pytest.fixture()
def vip_env(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    data_dir = tmp_path / "data"
    data_dir.mkdir()
    db_path = data_dir / "sr.duckdb"

    monkeypatch.setattr(config, "DATA_DIR", data_dir)
    monkeypatch.setattr(config, "DB_PATH", db_path)
    rbac._ready.clear()

    con = duckdb.connect(str(db_path))
    con.execute(
        """
        CREATE TABLE fact_sales (
            core VARCHAR, year_month VARCHAR, jdate_key INTEGER,
            customer_code VARCHAR, invoice_code VARCHAR,
            main_group VARCHAR, is_promo BOOLEAN, is_return BOOLEAN,
            rial_vat DOUBLE, qty DOUBLE, branch VARCHAR, supervisor VARCHAR, account_class VARCHAR
        )
        """
    )
    con.execute(vip.VIP_DDL)
    con.executemany(
        "INSERT INTO dim_vip_customer VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
            ("1001", "VIP+", "تهران", "فروشگاه الف", "حمید نوری", "رضا زندی", "1405-09-06"),
            ("1002", "VIP", "اصفهان", "فروشگاه ب", "پیمان حیدرزاده", "امین سلیمی", "1405-09-06"),
            ("1003", "VIP", "تهران", "فروشگاه ج", "حمید نوری", "رضا زندی", "1405-09-06"),
        ],
    )
    con.executemany(
        "INSERT INTO fact_sales VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
            ("کوپا گستر", "140508", 14050810, "1001", "INV1", "گروه بیسکوییت", False, False, 1000.0, 10.0, "تهران", "رضا زندی", "دفتر1"),
            ("کوپا گستر", "140508", 14050812, "1001", "RET1", "گروه بیسکوییت", False, True, -200.0, -2.0, "تهران", "رضا زندی", "دفتر1"),
            ("کوپا گستر", "140509", 14050901, "1001", "INV2", "گروه ویفر", False, False, 500.0, 5.0, "تهران", "رضا زندی", "دفتر1"),
            ("کوپا گستر", "140508", 14050815, "1002", "INV3", "گروه قهوه", False, False, 2000.0, 4.0, "اصفهان", "امین سلیمی", "دفتر2"),
        ],
    )
    con.close()
    return db_path


def test_vip_rbac_prefix_and_trade_scope(vip_env):
    assert rbac.access_for("GET", "/api/vip/summary") == ("pages", ("vip_customers",))
    assert rbac.access_for("GET", "/api/vip/customers") == ("pages", ("vip_customers",))

    # User without vip_customers page is denied
    no_vip = rbac.Principal("u1", "viewer", False, ("overview",), ("kg",), "all")
    assert not rbac.allowed(no_vip, "GET", "/api/vip/summary")

    # User with vip_customers + trade_supervisors=("حمید نوری",) sees only 2 VIPs (1001, 1003)
    hamid_only = rbac.Principal(
        "hamid", "trade", False, ("overview", "vip_customers"), ("kg",), "all",
        trade_supervisors=("حمید نوری",),
    )
    assert rbac.allowed(hamid_only, "GET", "/api/vip/summary")

    token = rbac.CURRENT.set(hamid_only)
    try:
        client = TestClient(app)
        # Bypass cookie auth by testing the endpoint function directly under CURRENT ContextVar
        from starlette.requests import Request
        req = Request({"type": "http", "query_string": b"", "headers": []})
        res = vip.vip_summary(req, core="kg", group_by="trade_supervisor")
        k = res["kpis"]
        assert k["total_vips"] == 2
        assert k["buying_vips"] == 1
        assert k["coverage_pct"] == 50.0
        assert k["gross_rial"] == 1500.0
        assert k["return_rial"] == 200.0
        assert k["net_rial"] == 1300.0
        assert k["gross_qty"] == 15.0
        assert k["return_qty"] == 2.0
        assert k["net_qty"] == 13.0
        assert len(res["trade_split"]) == 1
        assert res["trade_split"][0]["name"] == "حمید نوری"

        cust_res = vip.vip_customers(req, core="kg", buying_status="all", sort="net_rial", limit=50, offset=0)
        assert cust_res["total"] == 2
        assert {c["customer_code"] for c in cust_res["items"]} == {"1001", "1003"}
    finally:
        rbac.CURRENT.reset(token)


def test_vip_template_and_upload_roundtrip(vip_env):
    assert rbac.access_for("GET", "/api/admin/vip/template") == ("admin", ())
    assert rbac.access_for("POST", "/api/admin/vip/upload") == ("admin", ())
    assert vip.load_vip_from_bytes(vip.build_vip_template_xlsx(include_current=True)) == 3
    assert vip.load_vip_from_bytes(vip.build_vip_template_xlsx(include_current=False)) == 2


def test_vip_upload_allows_manager_and_assistant_only(vip_env):
    import asyncio
    from fastapi import HTTPException
    from starlette.requests import Request

    xlsx_bytes = vip.build_vip_template_xlsx(include_current=False)

    async def _receive():
        return {"type": "http.request", "body": xlsx_bytes, "more_body": False}

    for role_name, expected_ok in (("مدیر VIP", True), ("دستیار VIP", True), ("سرپرست VIP", False)):
        principal = rbac.Principal(
            "u_test", role_name, False, ("vip_customers",), ("kg",), "all"
        )
        token = rbac.CURRENT.set(principal)
        try:
            req = Request({"type": "http", "headers": []}, receive=_receive)
            if expected_ok:
                res = asyncio.run(vip.upload_vip_excel_roster(req))
                assert res == {"ok": True, "count": 2}
            else:
                with pytest.raises(HTTPException) as exc:
                    asyncio.run(vip.upload_vip_excel_roster(req))
                assert exc.value.status_code == 403
        finally:
            rbac.CURRENT.reset(token)


def test_manual_uploads_status_includes_vip(vip_env):
    from app.api import _manual_uploads_status

    con = duckdb.connect(str(vip_env), read_only=True)
    try:
        items = _manual_uploads_status(con)
    finally:
        con.close()
    vip_items = [it for it in items if it["category"] == "vip"]
    assert len(vip_items) == 1
    assert vip_items[0]["label"] == "مشتریان VIP"
    assert vip_items[0]["row_count"] == 3
    assert vip_items[0]["status"] == "loaded"
