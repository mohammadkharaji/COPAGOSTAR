"""Supervisor profile endpoints: sales & trade (VIP roster) supervisors, RBAC-gated."""
import pytest
from test_api import build_client
from test_rbac import _mkrole, _mkuser, _login, sales

from app import config, vip


@pytest.fixture()
def client(tmp_path, monkeypatch):
    return build_client(tmp_path, monkeypatch, sales())


def _roster(client, mapping):
    vip._write_vip_roster(mapping, db_path=config.DB_PATH)


def test_supervisor_list_and_profile_nonadmin(client):
    role = _mkrole(client, "بینا", "all", pages=("supervisor",))
    _mkuser(client, "sup.viewer", role)
    c2 = _login(client.app, "sup.viewer")
    j = c2.get("/api/supervisor/list", params={"core": "kg"}).json()
    names = [r["name"] for r in j["supervisors"]]
    assert set(names) == {"سرپرست ۱", "سرپرست ۲", "سرپرست ۳"}
    top = j["supervisors"][0]
    assert top["name"] == "سرپرست ۳" and top["sales_rial"] == 4000
    prof = c2.get("/api/supervisor/sales/سرپرست ۱", params={"core": "kg"}).json()
    assert prof["name"] == "سرپرست ۱"
    assert prof["sales_rial"] == 1000
    assert prof["visitor_count"] == 1
    assert any(v["name"] == "علی رضایی" for v in prof["visitors"])
    assert c2.get("/api/supervisor/sales/نامشخص", params={"core": "kg"}).status_code == 404
    assert c2.get("/api/supervisor/bad/سرپرست ۱").status_code == 400


def test_trade_profile_uses_vip_roster_not_bi_supervisor(client):
    # Customers A, B belong to trade supervisor حمید نوری; C to پیمان حیدرزاده. None of them is a BI supervisor name.
    _roster(client, {
        "A": ("VIP+", "شعبه تهران", "فروشگاه الف", "حمید نوری", "رضا زندی"),
        "B": ("VIP", "شعبه تهران", "فروشگاه ب", "حمید نوری", "رضا زندی"),
        "C": ("VIP", "شعبه کرج", "فروشگاه ج", "پیمان حیدرزاده", "امین سلیمی"),
    })
    prof = client.get("/api/supervisor/vip/حمید نوری", params={"core": "kg"}).json()
    assert prof["kind"] == "vip" and prof["name"] == "حمید نوری"
    assert prof["sales_rial"] == 3000          # A (1000) + B (2000)
    assert prof["buying_customers"] == 2
    assert prof["vip_summary"] == {"vips": 2, "buying_vips": 2, "gross_rial": 3000.0, "return_rial": 0.0, "net_rial": 3000.0}
    assert {c["code"] for c in prof["customers"]} == {"A", "B"}
    assert prof["dispatch_returns"] is None
    assert client.get("/api/supervisor/vip/سرپرست ۱", params={"core": "kg"}).status_code == 404


def test_trade_profile_lists_sales_supervisors_and_product_coverage(client):
    # Trade supervisor حمید نوری owns A (under sales سرپرست ۱) and B (under سرپرست ۲); visitors do not exist for trade.
    _roster(client, {
        "A": ("VIP+", "شعبه تهران", "فروشگاه الف", "حمید نوری", "سرپرست ۱"),
        "B": ("VIP", "شعبه تهران", "فروشگاه ب", "حمید نوری", "سرپرست ۲"),
    })
    prof = client.get("/api/supervisor/vip/حمید نوری", params={"core": "kg"}).json()
    by_name = {s["name"]: s for s in prof["sales_supervisors"]}
    assert set(by_name) == {"سرپرست ۱", "سرپرست ۲"}
    assert by_name["سرپرست ۱"]["sales_rial"] == 1000 and by_name["سرپرست ۱"]["total_vips"] == 1
    assert by_name["سرپرست ۲"]["sales_rial"] == 2000 and by_name["سرپرست ۲"]["buying_vips"] == 1
    assert len(prof["product_groups"]) == 10
    assert all(g["total_vips"] == 2 and 0 <= g["coverage_pct"] <= 100 for g in prof["product_groups"])
    assert prof["visitors"] == []


def test_trade_list_and_auto_sync_when_roster_changes(client):
    _roster(client, {
        "A": ("VIP+", "شعبه تهران", "فروشگاه الف", "حمید نوری", "رضا زندی"),
        "C": ("VIP", "شعبه کرج", "فروشگاه ج", "پیمان حیدرزاده", "امین سلیمی"),
    })
    rows = client.get("/api/supervisor/vip-list", params={"core": "kg"}).json()["trade"]
    assert [r["name"] for r in rows] == ["پیمان حیدرزاده", "حمید نوری"]   # C 4000 > A 1000
    # A new supervisor added to the VIP file appears on the dashboard without any other change.
    _roster(client, {
        "A": ("VIP+", "شعبه تهران", "فروشگاه الف", "حمید نوری", "رضا زندی"),
        "C": ("VIP", "شعبه کرج", "فروشگاه ج", "پیمان حیدرزاده", "امین سلیمی"),
        "D": ("VIP", "شعبه تهران", "فروشگاه د", "ناصر تست", "رضا زندی"),
    })
    rows = client.get("/api/supervisor/vip-list", params={"core": "kg"}).json()["trade"]
    added = next(r for r in rows if r["name"] == "ناصر تست")
    assert added["total_vips"] == 1 and added["buying_vips"] == 0
    assert client.get("/api/supervisor/vip/ناصر تست", params={"core": "kg"}).status_code == 200
    # Removing him from the file removes him from the dashboard again.
    _roster(client, {"C": ("VIP", "شعبه کرج", "فروشگاه ج", "پیمان حیدرزاده", "امین سلیمی")})
    names = [r["name"] for r in client.get("/api/supervisor/vip-list", params={"core": "kg"}).json()["trade"]]
    assert "ناصر تست" not in names


def test_vip_staff_reach_trade_profile_but_not_sales_profile(client):
    _roster(client, {"A": ("VIP+", "شعبه تهران", "فروشگاه الف", "حمید نوری", "رضا زندی")})
    role = _mkrole(client, "دستیار VIP تست", "all", pages=("vip_customers",))
    _mkuser(client, "vip.staff", role)
    c2 = _login(client.app, "vip.staff")
    assert c2.get("/api/supervisor/vip-list", params={"core": "kg"}).status_code == 200
    assert c2.get("/api/supervisor/vip/حمید نوری", params={"core": "kg"}).status_code == 200
    assert c2.get("/api/supervisor/list", params={"core": "kg"}).status_code == 403
    assert c2.get("/api/supervisor/sales/سرپرست ۱", params={"core": "kg"}).status_code == 403


def test_supervisor_route_403_without_page(client):
    role = _mkrole(client, "بی‌دسترسی", "all", pages=("overview",))
    _mkuser(client, "no.sup", role)
    c2 = _login(client.app, "no.sup")
    assert c2.get("/api/supervisor/list").status_code == 403
    assert c2.get("/api/supervisor/sales/سرپرست ۱").status_code == 403
    assert c2.get("/api/supervisor/vip-list").status_code == 403
