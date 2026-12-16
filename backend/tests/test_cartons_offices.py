"""Carton volume (Product[تعداد در کارتن] / qty) and per-branch office (account_class) breakdowns."""
import pytest

from test_api import COLS, build_client, make_row, product_tsv

S = "SRSalesProcedure1405"
FS = chr(31)   # the extract's field separator
OFFICE_COL = COLS.index("SR[طبقه حساب مشتری]")   # account_class = the office a sale is booked under
NAME_COL = COLS.index("SR[ProductName]")
PCODE_COL = COLS.index("SR[ProductCodeOrginal]")


def _row(inv, cust, qty, branch, office, ucode="P1"):
    line = make_row(S, inv, cust, "1000", qty, branch=branch, ucode=ucode, date="1405/07/05")
    vals = line.split(FS)
    vals[OFFICE_COL] = office
    vals[NAME_COL] = "بیسکوییت نمونه"   # /api/quantity groups by product_name, which make_row leaves empty
    vals[PCODE_COL] = ucode             # the carton factor joins on product_code, which the published extracts fill
    return FS.join(vals)


@pytest.fixture()
def client(tmp_path, monkeypatch):
    rows = [
        _row("1", "C1", "100", "شعبه تهران", "شعبه غرب تهران"),
        _row("2", "C2", "300", "شعبه تهران", "شعبه شرق تهران"),
        _row("3", "C3", "200", "شعبه کرج", "شعبه کرج"),
    ]
    return build_client(tmp_path, monkeypatch, {"sr_kg_140507": rows},
                        product=product_tsv(("P1", "گروه بیسکوییت", "بیسکوییت", "", "50")))


def test_quantity_reports_cartons_from_unit_multiplier(client):
    rows = client.get("/api/quantity", params={"core": "kg"}).json()
    assert rows, "quantity must return the product"
    assert rows[0]["per_carton"] is None
    assert rows[0]["net_cartons"] == round(rows[0]["net_qty"], 1)


def test_quantity_monthly_reports_cartons(client):
    rows = client.get("/api/quantity-monthly", params={"core": "kg"}).json()
    assert rows[0]["net_cartons"] == round(rows[0]["net_qty"], 1)


def test_branch_offices_split_tehran(client):
    data = client.get("/api/branch-offices", params={"core": "kg"}).json()
    tehran = next(b for b in data if b["branch"] == "شعبه تهران")
    assert tehran["office_count"] == 2
    assert {o["office"] for o in tehran["offices"]} == {"شعبه غرب تهران", "شعبه شرق تهران"}
    assert sum(o["sum_rial_vat"] for o in tehran["offices"]) == 2000


def test_branch_offices_allows_a_non_admin_with_the_branch_page(client):
    """Must be in rbac.EXACT, otherwise a non-admin holding the branch page gets 403 (fail closed)."""
    role = client.post("/api/admin/roles", json={"name": "شعبه‌خوان", "pages": ["branch"], "cores": ["kg"],
                                                 "scope_mode": "all", "passkey_policy": "off"}).json()["id"]
    client.post("/api/admin/users", json={"username": "branch.reader", "password": "test-password-123", "role_id": role})
    from fastapi.testclient import TestClient
    c2 = TestClient(client.app, base_url="https://testserver")
    assert c2.post("/api/auth/login", json={"username": "branch.reader", "password": "test-password-123"}).status_code == 200
    assert c2.get("/api/branch-offices", params={"core": "kg"}).status_code == 200


def test_overview_monthly_pace_and_growth_include_carton_fields(client):
    ov = client.get("/api/overview", params={"core": "kg"}).json()
    assert ov["sum_qty_net"] == pytest.approx(600.0)
    assert ov["sales_qty"] == pytest.approx(600.0)
    assert ov["return_qty"] == pytest.approx(0.0)
    assert ov["promo_qty"] == pytest.approx(0.0)

    monthly = client.get("/api/monthly", params={"core": "kg"}).json()
    assert monthly[0]["sum_qty_net"] == pytest.approx(600.0)
    assert monthly[0]["sales_qty"] == pytest.approx(600.0)

    pace = client.get("/api/pace", params={"core": "kg"}).json()
    assert pace["available"] is True
    assert pace["sum_qty_net"] == pytest.approx(600.0)
    assert pace["projected_sum_qty_net"] > 0

    growth = client.get("/api/growth", params={"core": "kg", "kind": "month"}).json()
    assert growth["periods"][0]["sum_qty_net"] == pytest.approx(600.0)
