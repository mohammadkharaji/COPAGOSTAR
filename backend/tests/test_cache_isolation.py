"""Security tests ensuring API read-cache never leaks data across RBAC scopes or roles."""
from fastapi.testclient import TestClient
from test_api import TEST_PASSWORD, build_client, make_row

from app import query_helpers

S = "SRSalesProcedure1405"


def _sales_fixture():
    return {
        "sr_kg_140507": [
            make_row(S, "1", "A", "1000", "10", vcode="11", vname="علی رضایی", branch="شعبه تهران", sup="سرپرست ۱"),
            make_row(S, "2", "B", "2000", "20", vcode="12", vname="رضا احمدی", branch="شعبه تهران", sup="سرپرست ۲"),
            make_row(S, "3", "C", "4000", "40", vcode="13", vname="ویزیتور کرج", branch="شعبه کرج", sup="سرپرست ۳"),
        ]
    }


def _login(app, username: str) -> TestClient:
    c = TestClient(app, base_url="https://testserver")
    r = c.post("/api/auth/login", json={"username": username, "password": TEST_PASSWORD})
    assert r.status_code == 200, r.text
    return c


def test_cache_does_not_leak_between_admin_and_scoped_users(tmp_path, monkeypatch):
    """Warm cache as admin, then verify branch and supervisor users get isolated results."""
    query_helpers._READ_CACHE.clear()
    admin = build_client(tmp_path, monkeypatch, _sales_fixture())

    r_branch_role = admin.post(
        "/api/admin/roles",
        json={"name": "مدیر شعبه", "pages": ["overview", "pareto", "trend"], "cores": ["kg"], "scope_mode": "branch", "passkey_policy": "off"},
    )
    assert r_branch_role.status_code == 201, r_branch_role.text
    branch_role_id = r_branch_role.json()["id"]

    r_sup_role = admin.post(
        "/api/admin/roles",
        json={"name": "سرپرست", "pages": ["overview", "pareto", "trend"], "cores": ["kg"], "scope_mode": "supervisor", "passkey_policy": "off"},
    )
    assert r_sup_role.status_code == 201, r_sup_role.text
    sup_role_id = r_sup_role.json()["id"]

    assert admin.post(
        "/api/admin/users",
        json={"username": "tehran.mgr", "password": TEST_PASSWORD, "role_id": branch_role_id, "branches": ["شعبه تهران"]},
    ).status_code == 201
    assert admin.post(
        "/api/admin/users",
        json={"username": "sup2.user", "password": TEST_PASSWORD, "role_id": sup_role_id, "supervisors": ["سرپرست ۲"]},
    ).status_code == 201

    tehran = _login(admin.app, "tehran.mgr")
    sup2 = _login(admin.app, "sup2.user")

    endpoints = [
        ("/api/overview", {"core": "kg"}),
        ("/api/filters", {"core": "kg"}),
        ("/api/breakdown", {"core": "kg", "by": "branch"}),
        ("/api/pareto", {"core": "kg", "by": "branch"}),
        ("/api/overview/bundle", {"core": "kg"}),
        ("/api/pace", {"core": "kg"}),
    ]

    # 1. Warm cache as full-access admin (total = 7000)
    for path, params in endpoints:
        res = admin.get(path, params=params)
        assert res.status_code == 200, f"admin {path}: {res.text}"

    assert admin.get("/api/overview", params={"core": "kg"}).json()["sum_rial_vat"] == 7000
    assert admin.get("/api/overview/bundle", params={"core": "kg"}).json()["overview"]["sum_rial_vat"] == 7000
    assert admin.get("/api/pace", params={"core": "kg"}).json()["sum_rial_vat"] == 7000
    assert set(admin.get("/api/filters", params={"core": "kg"}).json()["branch"]) == {"شعبه تهران", "شعبه کرج"}

    # 2. Branch-scoped user with identical params must NOT hit admin cache (total = 3000)
    assert tehran.get("/api/overview", params={"core": "kg"}).json()["sum_rial_vat"] == 3000
    assert tehran.get("/api/overview/bundle", params={"core": "kg"}).json()["overview"]["sum_rial_vat"] == 3000
    assert tehran.get("/api/pace", params={"core": "kg"}).json()["sum_rial_vat"] == 3000
    assert tehran.get("/api/filters", params={"core": "kg"}).json()["branch"] == ["شعبه تهران"]
    bd_tehran = tehran.get("/api/breakdown", params={"core": "kg", "by": "branch"})
    assert bd_tehran.status_code == 200
    assert [row["key"] for row in bd_tehran.json()] == ["شعبه تهران"]
    pareto_tehran = tehran.get("/api/pareto", params={"core": "kg", "by": "branch"})
    assert pareto_tehran.status_code == 200, pareto_tehran.text
    assert pareto_tehran.json()["total_rial"] == 3000
    assert sum(row["sales_rial"] for row in pareto_tehran.json()["items"]) == 3000

    # 3. Supervisor-scoped user with identical params must NOT hit admin or branch cache (total = 2000)
    assert sup2.get("/api/overview", params={"core": "kg"}).json()["sum_rial_vat"] == 2000
    assert sup2.get("/api/overview/bundle", params={"core": "kg"}).json()["overview"]["sum_rial_vat"] == 2000
    assert sup2.get("/api/pace", params={"core": "kg"}).json()["sum_rial_vat"] == 2000
    pareto_sup2 = sup2.get("/api/pareto", params={"core": "kg", "by": "branch"})
    assert pareto_sup2.status_code == 200, pareto_sup2.text
    assert pareto_sup2.json()["total_rial"] == 2000
    assert sum(row["sales_rial"] for row in pareto_sup2.json()["items"]) == 2000
