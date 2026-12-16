"""RBAC & cache isolation tests for /api/notifications/milestones."""
from __future__ import annotations

from fastapi.testclient import TestClient

from app import inventory, query_helpers, target
from test_api import TEST_PASSWORD, build_client, make_row


S = "SRSalesProcedure1405"


def _login(app, username: str) -> TestClient:
    c = TestClient(app, base_url="https://testserver")
    r = c.post("/api/auth/login", json={"username": username, "password": TEST_PASSWORD})
    assert r.status_code == 200, r.text
    return c


def _seed_sales():
    return {
        "sr_kg_140507": [
            make_row(S, "1", "C1", "1000", "10", branch="شعبه تهران", sup="سرپرست ۱"),
            make_row(S, "2", "C2", "2000", "20", branch="شعبه شیراز", sup="سرپرست ۲"),
        ]
    }


def test_notifications_rbacs_and_scope_isolation(tmp_path, monkeypatch):
    query_helpers._READ_CACHE.clear()
    admin = build_client(tmp_path, monkeypatch, _seed_sales())

    # Role with overview+target+inventory scoped to branch "شعبه تهران"
    r_tehran = admin.post(
        "/api/admin/roles",
        json={
            "name": "ناظر تهران",
            "pages": ["overview", "target", "inventory"],
            "cores": ["kg"],
            "scope_mode": "branch",
            "passkey_policy": "off",
        },
    )
    assert r_tehran.status_code == 201, r_tehran.text
    assert admin.post(
        "/api/admin/users",
        json={
            "username": "tehran.notifs",
            "password": TEST_PASSWORD,
            "role_id": r_tehran.json()["id"],
            "branches": ["شعبه تهران"],
        },
    ).status_code == 201

    # Role scoped to "شعبه شیراز"
    assert admin.post(
        "/api/admin/users",
        json={
            "username": "shiraz.notifs",
            "password": TEST_PASSWORD,
            "role_id": r_tehran.json()["id"],
            "branches": ["شعبه شیراز"],
        },
    ).status_code == 201

    # B2B club role should be blocked (fail-closed 403)
    r_b2b = admin.post(
        "/api/admin/roles",
        json={
            "name": "مشتری باشگاه",
            "pages": ["club_b2b"],
            "cores": ["kg"],
            "scope_mode": "all",
            "passkey_policy": "off",
        },
    )
    assert r_b2b.status_code == 201, r_b2b.text
    assert admin.post(
        "/api/admin/users",
        json={
            "username": "b2b.user",
            "password": TEST_PASSWORD,
            "role_id": r_b2b.json()["id"],
        },
    ).status_code == 201

    # Stub target.build_report & inventory.inventory_coverage to reflect active RBAC scope
    from app import rbac

    def fake_target(core: str, month=None, by: str = "branch", **_kwargs):
        p = rbac.require()
        all_rows = [
            {"key": "شعبه تهران", "label": "شعبه تهران", "rial_pct": 1.05, "target_rial": 1000, "sales_rial": 1050},
            {"key": "شعبه شیراز", "label": "شعبه شیراز", "rial_pct": 0.85, "target_rial": 1000, "sales_rial": 850},
        ]
        if not p.is_admin and p.scope_mode == "branch":
            allowed = set(p.branches or ())
            all_rows = [r for r in all_rows if r["label"] in allowed]
        return {"available": True, "core": core, "month": "140507", "rows": all_rows}

    def fake_inv(core: str = "kg", status: str = "all", limit: int = 200, **_kwargs):
        p = rbac.require()
        items = [
            {
                "product_code": "P1",
                "product_name": "ویفر کاکائویی",
                "warehouse_code": "W_THR",
                "warehouse_name": "انبار تهران",
                "branch": "شعبه تهران",
                "days_of_cover": 2.5,
            },
            {
                "product_code": "P2",
                "product_name": "کوکی کره‌ای",
                "warehouse_code": "W_SHZ",
                "warehouse_name": "انبار شیراز",
                "branch": "شعبه شیراز",
                "days_of_cover": 3.0,
            },
        ]
        if not p.is_admin and p.scope_mode == "branch":
            allowed = set(p.branches or ())
            items = [x for x in items if x["branch"] in allowed]
        return {"ready": True, "core": core, "items": items, "snapshot_date": "1405/07/20"}

    monkeypatch.setattr(target, "build_report", fake_target)
    monkeypatch.setattr(inventory, "inventory_coverage", fake_inv)

    # 1. Warm cache as admin -> sees both branches
    r_adm = admin.get("/api/notifications/milestones", params={"core": "kg"})
    assert r_adm.status_code == 200
    adm_branches = {i.get("branch") for i in r_adm.json()["items"] if i.get("branch")}
    assert adm_branches == {"شعبه تهران", "شعبه شیراز"}

    # 2. Tehran user -> sees ONLY Tehran (cache must NOT leak Shiraz!)
    tehran = _login(admin.app, "tehran.notifs")
    r_thr = tehran.get("/api/notifications/milestones", params={"core": "kg"})
    assert r_thr.status_code == 200
    thr_items = r_thr.json()["items"]
    assert {i.get("branch") for i in thr_items if i.get("branch")} == {"شعبه تهران"}
    assert any(i["kind"] == "target_milestone" and i["milestone_pct"] == 100 for i in thr_items)
    assert any(i["kind"] == "inventory_low" and i["branch"] == "شعبه تهران" for i in thr_items)

    # 3. Core restriction: Tehran role only has core 'kg' -> 'ch' returns 403
    r_ch = tehran.get("/api/notifications/milestones", params={"core": "ch"})
    assert r_ch.status_code == 403

    # 4. Shiraz user -> sees ONLY Shiraz
    shiraz = _login(admin.app, "shiraz.notifs")
    r_shz = shiraz.get("/api/notifications/milestones", params={"core": "kg"})
    assert r_shz.status_code == 200
    shz_items = r_shz.json()["items"]
    assert {i.get("branch") for i in shz_items if i.get("branch")} == {"شعبه شیراز"}
    assert any(i["kind"] == "target_milestone" and i["milestone_pct"] == 80 for i in shz_items)

    # 5. B2B user -> denied 403
    b2b = _login(admin.app, "b2b.user")
    r_b2b_resp = b2b.get("/api/notifications/milestones", params={"core": "kg"})
    assert r_b2b_resp.status_code == 403
