"""Tests for manager/supervisor filters connected to branches and carton metrics across growth, invoice, visitor, and profile."""
import pytest

from app import config, db
from test_api import COLS, build_client, make_row, product_tsv

S = "SRSalesProcedure1405"
FS = chr(31)
SUP_COL = COLS.index("SR[Superviser]")
VCODE_COL = COLS.index("SR[VisitorCode]")
VNAME_COL = COLS.index("SR[Visitor]")
NAME_COL = COLS.index("SR[ProductName]")
PCODE_COL = COLS.index("SR[ProductCodeOrginal]")
BRAND_COL = COLS.index("SR[Brand]")


def _row(inv, cust, qty, branch, sup, vcode, vname, date="1405/07/05", brand="کوپا"):
    line = make_row(S, inv, cust, "1000", qty, branch=branch, ucode="P1", date=date)
    vals = line.split(FS)
    vals[SUP_COL] = sup
    vals[VCODE_COL] = vcode
    vals[VNAME_COL] = vname
    vals[NAME_COL] = "کالای تست"
    vals[PCODE_COL] = "P1"
    vals[BRAND_COL] = brand
    return FS.join(vals)


@pytest.fixture()
def client(tmp_path, monkeypatch):
    rows_m6 = [
        _row("10", "C1", "20", "شعبه تهران", "سرپرست الف", "V1", "ویزیتور ۱", date="1405/06/05"),
    ]
    rows_m7 = [
        _row("1", "C1", "30", "شعبه تهران", "سرپرست الف", "V1", "ویزیتور ۱", date="1405/07/05"),
        _row("2", "C2", "50", "شعبه تهران", "سرپرست ب", "V2", "ویزیتور ۲", date="1405/07/06"),
        _row("3", "C3", "40", "شعبه کرج", "سرپرست ج", "V3", "ویزیتور ۳", date="1405/07/06"),
    ]
    c = build_client(
        tmp_path,
        monkeypatch,
        {"sr_kg_140506": rows_m6, "sr_kg_140507": rows_m7},
        product=product_tsv(("P1", "گروه اصلی", "زیرگروه", "", "10")),
    )
    con = db.connect(read_only=False)
    try:
        con.execute(
            """INSERT INTO fact_target (chunk_id, core, month, branch, line, target_category, product_group,
               visitor_code, visitor_name, supervisor, manager, target_rial, target_coverage)
               VALUES
               ('t1', 'کوپا گستر', '140507', 'شعبه تهران', 'سوپرمارکت', 'cat', 'grp', 'V1', 'ویزیتور ۱', 'سرپرست الف', 'مدیر تهران ۱', 1000, 10),
               ('t2', 'کوپا گستر', '140507', 'شعبه تهران', 'داروخانه', 'cat', 'grp', 'V2', 'ویزیتور ۲', 'سرپرست ب', 'مدیر تهران ۲', 1000, 10),
               ('t3', 'کوپا گستر', '140507', 'شعبه کرج', 'سوپرمارکت', 'cat', 'grp', 'V3', 'ویزیتور ۳', 'سرپرست ج', 'مدیر کرج', 1000, 10)
            """
        )
    finally:
        con.close()
    return c


def test_filters_connect_managers_and_supervisors_to_branches(client):
    all_f = client.get("/api/filters", params={"core": "kg"}).json()
    assert set(all_f["manager"]) == {"مدیر تهران ۱", "مدیر تهران ۲", "مدیر کرج"}
    assert set(all_f["supervisor"]) == {"سرپرست الف", "سرپرست ب", "سرپرست ج"}
    assert all_f["manager_branches"]["مدیر تهران ۱"] == "شعبه تهران"
    assert all_f["supervisor_branches"]["سرپرست ج"] == ["شعبه کرج"]

    tehran_f = client.get("/api/filters", params={"core": "kg", "branch": "شعبه تهران"}).json()
    assert set(tehran_f["manager"]) == {"مدیر تهران ۱", "مدیر تهران ۲"}
    assert set(tehran_f["supervisor"]) == {"سرپرست الف", "سرپرست ب"}

    mgr_f = client.get("/api/filters", params={"core": "kg", "branch": "شعبه تهران", "manager": "مدیر تهران ۱"}).json()
    assert mgr_f["supervisor"] == ["سرپرست الف"]


def test_manager_and_supervisor_filter_sales_endpoints(client):
    r_mgr = client.get("/api/overview", params={"core": "kg", "manager": "مدیر تهران ۱"}).json()
    assert r_mgr["sum_rial_vat"] == 2000

    r_sup = client.get("/api/overview", params={"core": "kg", "supervisor": "سرپرست ج"}).json()
    assert r_sup["sum_rial_vat"] == 1000


def test_growth_includes_cartons_and_branch_filter(client):
    g = client.get("/api/growth", params={"core": "kg", "kind": "month", "branch": "شعبه تهران"}).json()
    periods = g["periods"]
    assert len(periods) == 2
    assert periods[1]["sum_qty"] > 0
    assert "sum_qty" in periods[1]["compare"]["growth"]
    assert "sum_qty" in periods[1]["compare"]["delta"]


def test_invoice_endpoints_include_cartons(client):
    bands = client.get("/api/invoice-bands", params={"core": "kg"}).json()
    assert bands["total_cartons"] > 0
    assert bands["bands"][0]["cartons"] > 0

    lines = client.get("/api/invoice-lines", params={"core": "kg"}).json()
    assert lines["total_cartons"] > 0
    assert lines["months"][0]["cartons"] > 0

    cmp = client.get("/api/invoice-compare", params={"core": "kg", "day": "1405/07/06"}).json()
    assert cmp["available"] is True
    assert cmp["current"]["cartons"] > 0
    assert "cartons" in cmp["change"]


def test_profile_and_visitor_include_cartons(client):
    prof = client.get("/api/profile/branch/شعبه تهران", params={"core": "kg"}).json()
    assert prof["sales_cartons"] > 0
    assert prof["carton_share"] > 0
    assert prof["avg_invoice_cartons"] > 0
    assert prof["days"][0]["sum_qty"] > 0
    assert prof["visitors"][0]["sum_qty"] > 0

    vis = client.get("/api/visitor/V1", params={"core": "kg"}).json()
    assert vis["sum_qty"] > 0
    assert vis["months"][0]["sum_qty"] > 0
    assert vis["days"][0]["sum_qty"] > 0
