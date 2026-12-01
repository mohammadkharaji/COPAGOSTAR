"""Supervisor profile endpoints: supervisor list + profile, RBAC-gated for a non-admin user."""
import pytest
from fastapi.testclient import TestClient
from test_api import TEST_PASSWORD, build_client, make_row
from test_rbac import _mkrole, _mkuser, _login, sales


@pytest.fixture()
def client(tmp_path, monkeypatch):
    return build_client(tmp_path, monkeypatch, sales())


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


def test_supervisor_route_403_without_page(client):
    role = _mkrole(client, "بی‌دسترسی", "all", pages=("overview",))
    _mkuser(client, "no.sup", role)
    c2 = _login(client.app, "no.sup")
    assert c2.get("/api/supervisor/list").status_code == 403
    assert c2.get("/api/supervisor/sales/سرپرست ۱").status_code == 403
