"""Tests for warehouse inventory sync, core isolation, branch scoping, and coverage analytics."""
from fastapi.testclient import TestClient
from test_api import TEST_PASSWORD, build_client, make_row

from app import config, db, inventory, inventory_sync

S = "SRSalesProcedure1405"


def _seed_sales():
    return {
        "sr_kg_140509": [
            make_row(S, "1", "101", "100000", "30", branch="شعبه اصفهان", brand="برند الف", ucode="P1", date="1405/09/20"),
            make_row(S, "2", "102", "50000", "15", branch="شعبه شیراز", brand="برند ب", ucode="P2", date="1405/09/20"),
        ],
        "sr_ch_140509": [
            make_row(S, "3", "201", "200000", "60", branch="زنجیره ای آماده لذیذ", brand="برند الف", ucode="P1", date="1405/09/20"),
        ],
    }


def _seed_inventory():
    con = db.connect(read_only=False)
    try:
        con.execute("UPDATE fact_sales SET product_code = unique_product_code WHERE product_code IS NULL OR product_code = ''")
        con.execute("UPDATE fact_sales SET core = 'زنجیره ای' WHERE invoice_code = '3'")
        inventory_sync.ensure_inventory_tables(con)
        inventory_sync.stage_inventory_rows(
            con,
            [
                {
                    "product_code": "P1", "product_name": "کالای ۱", "main_unit": "عدد",
                    "warehouse_code": "5", "warehouse_name": "انبار فروش اصفهان",
                    "storage_center": "اصفهان", "on_hand": 10.0, "reserved": 2.0, "sellable": 8.0,
                    "stock_date": "1405/09/22",
                },
                {
                    "product_code": "P2", "product_name": "کالای ۲", "main_unit": "عدد",
                    "warehouse_code": "9", "warehouse_name": "انبار فروش شیراز",
                    "storage_center": "شیراز", "on_hand": 50.0, "reserved": 0.0, "sellable": 50.0,
                    "stock_date": "1405/09/22",
                },
                {
                    "product_code": "P1", "product_name": "کالای ۱", "main_unit": "عدد",
                    "warehouse_code": "1", "warehouse_name": "انبار مرکزی فروش شرکت کوپا گستر طلایی",
                    "storage_center": "مرکزی", "on_hand": 200.0, "reserved": 10.0, "sellable": 190.0,
                    "stock_date": "1405/09/22",
                },
                {
                    "product_code": "P1", "product_name": "کالای ۱", "main_unit": "عدد",
                    "warehouse_code": "4", "warehouse_name": "انبار محصولات غیر قابل فروش",
                    "storage_center": "مرکزی", "on_hand": 5.0, "reserved": 0.0, "sellable": 5.0,
                    "stock_date": "1405/09/20",
                },
            ],
            config.CORES["kg"],
            "kg",
            "2026-12-14T08:00:00",
        )
        inventory_sync.stage_inventory_rows(
            con,
            [
                {
                    "product_code": "P1", "product_name": "کالای ۱", "main_unit": "عدد",
                    "warehouse_code": "61", "warehouse_name": "انبار فروش زنجیره ای فردیس",
                    "storage_center": "زنجیره ای آماده لذیذ", "on_hand": 40.0, "reserved": 0.0, "sellable": 40.0,
                    "product_class": "نیمه‌ساخته و محصول", "stock_date": "1405/09/22",
                },
                {
                    "product_code": "P1", "product_name": "کالای ۱", "main_unit": "عدد",
                    "warehouse_code": "4", "warehouse_name": "محصول آماده لذیذ1",
                    "storage_center": "کارخانه 1", "on_hand": 300.0, "reserved": 0.0, "sellable": 300.0,
                    "product_class": "نیمه‌ساخته و محصول", "stock_date": "1405/09/22",
                },
            ],
            config.CORES["ch"],
            "ch",
            "2026-12-14T08:00:00",
        )
        inventory_sync.commit_staged_inventory(con, ["kg", "ch"], "2026-12-14T08:00:00")
    finally:
        con.close()


def _login_as(admin_client: TestClient, username: str, password: str) -> TestClient:
    c = TestClient(admin_client.app, base_url="https://testserver")
    r = c.post("/api/auth/login", json={"username": username, "password": password})
    assert r.status_code == 200, r.text
    return c


def test_inventory_core_and_branch_isolation(tmp_path, monkeypatch):
    admin = build_client(tmp_path, monkeypatch, _seed_sales())
    _seed_inventory()

    # Create kg branch-scoped role/user (Isfahan only) and ch all-scope role/user
    r_kg = admin.post("/api/admin/roles", json={
        "name": "مدیر شعبه انبار", "pages": ["inventory"], "cores": ["kg"], "scope_mode": "branch",
        "passkey_policy": "off",
    })
    assert r_kg.status_code == 201, r_kg.text
    u_kg = admin.post("/api/admin/users", json={
        "username": "isfahan.inv", "password": TEST_PASSWORD, "role_id": r_kg.json()["id"],
        "branches": ["شعبه اصفهان"],
    })
    assert u_kg.status_code == 201, u_kg.text

    r_ch = admin.post("/api/admin/roles", json={
        "name": "انبار زنجیره ای", "pages": ["inventory"], "cores": ["ch"], "scope_mode": "all",
        "passkey_policy": "off",
    })
    assert r_ch.status_code == 201, r_ch.text
    u_ch = admin.post("/api/admin/users", json={
        "username": "chain.inv", "password": TEST_PASSWORD, "role_id": r_ch.json()["id"],
    })
    assert u_ch.status_code == 201, u_ch.text

    kg_client = _login_as(admin, "isfahan.inv", TEST_PASSWORD)
    ch_client = _login_as(admin, "chain.inv", TEST_PASSWORD)

    # 1. Core separation: kg user blocked from ch, ch user blocked from kg
    assert kg_client.get("/api/inventory/overview", params={"core": "ch"}).status_code == 403
    assert ch_client.get("/api/inventory/overview", params={"core": "kg"}).status_code == 403

    # 2. Branch scope: kg branch user sees ONLY Isfahan warehouse (code 5)
    ov_kg = kg_client.get("/api/inventory/overview", params={"core": "kg"})
    assert ov_kg.status_code == 200, ov_kg.text
    wh_codes = [w["warehouse_code"] for w in ov_kg.json()["by_warehouse"]]
    assert wh_codes == ["5"]
    assert ov_kg.json()["kpis"]["sellable_carton"] == 8.0
    assert ov_kg.json()["kpis"]["special_unsellable_carton"] == 0.0

    # 3. Chain user sees Chain warehouses separated from Koopa
    ov_ch = ch_client.get("/api/inventory/overview", params={"core": "ch"})
    assert ov_ch.status_code == 200, ov_ch.text
    assert ov_ch.json()["kpis"]["sellable_carton"] == 40.0
    assert ov_ch.json()["kpis"]["factory_carton"] == 300.0

    # 4. Admin sees all kg warehouses including central & special unsellable, plus central stock in coverage
    ov_adm = admin.get("/api/inventory/overview", params={"core": "kg"})
    assert ov_adm.status_code == 200
    assert ov_adm.json()["kpis"]["special_unsellable_carton"] == 5.0
    cov = admin.get("/api/inventory/coverage", params={"core": "kg", "warehouse_code": "5"})
    assert cov.status_code == 200
    items = cov.json()["items"]
    assert len(items) == 1
    assert items[0]["product_code"] == "P1"
    assert items[0]["central_sellable_carton"] == 190.0
    assert items[0]["status"] == "warning"  # 8 cartons / (30/30 = 1/day) = 8 days -> warning (7-15)

    # 5. Matrix and history endpoints
    mat = ch_client.get("/api/inventory/matrix", params={"core": "ch"})
    assert mat.status_code == 200
    assert len(mat.json()["special_items"]) == 1  # factory warehouse 4
    hist = ch_client.get("/api/inventory/history", params={"core": "ch"})
    assert hist.status_code == 200
    assert len(hist.json()["points"]) == 1


def test_inventory_aging_buckets_scope_and_core(tmp_path, monkeypatch):
    admin = build_client(tmp_path, monkeypatch, _seed_sales())
    _seed_inventory()
    # Pin "today" so the age of the seeded 1405/09/20 sales is deterministic (~103 days -> dead_90_180)
    monkeypatch.setattr(inventory, "_today_key", lambda: 14060101)

    r_kg = admin.post("/api/admin/roles", json={
        "name": "ناظر رکود اصفهان", "pages": ["inventory"], "cores": ["kg"], "scope_mode": "branch",
        "passkey_policy": "off",
    })
    assert r_kg.status_code == 201, r_kg.text
    u_kg = admin.post("/api/admin/users", json={
        "username": "isfahan.aging", "password": TEST_PASSWORD, "role_id": r_kg.json()["id"],
        "branches": ["شعبه اصفهان"],
    })
    assert u_kg.status_code == 201, u_kg.text
    kg_client = _login_as(admin, "isfahan.aging", TEST_PASSWORD)

    # Admin sees all kg sellable warehouses
    res = admin.get("/api/inventory/aging", params={"core": "kg"})
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["ready"] is True

    bucket_keys = [b["key"] for b in body["buckets"]]
    assert bucket_keys == ["active", "slow_30_60", "slow_60_90", "dead_90_180", "dead_180p", "no_sale"]

    # Data sits in 1405/09 while "today" is later, so both selling SKUs fall in a slow/dead bucket
    slow = {it["product_code"]: it for it in body["items"]}
    assert set(slow) == {"P1", "P2"}
    assert slow["P1"]["warehouse_code"] == "5"
    assert slow["P2"]["warehouse_code"] == "9"
    # Special warehouses (unsellable) are never part of the aging report
    assert "4" not in {it["warehouse_code"] for it in body["items"]}
    # Central warehouse stock is sellable and therefore counted
    central = [it for it in body["items"] if it["warehouse_code"] == "1"]
    assert len(central) == 1 and central[0]["bucket"] != "active"
    # Every listed row has a concrete age and an actionable bucket
    for it in body["items"]:
        assert it["age_days"] is not None and it["age_days"] > 30
        assert it["bucket"] in ("slow_30_60", "slow_60_90", "dead_90_180", "dead_180p")

    bucket_sum = sum(b["value_rial"] for b in body["buckets"] if b["key"] != "active")
    assert bucket_sum == body["summary"]["total_slow_value_rial"]
    assert body["summary"]["slow_share_pct"] > 0
    assert body["by_brand"] and body["by_brand"][0]["value_rial"] >= body["by_brand"][-1]["value_rial"]

    # Branch-scoped user only sees Isfahan stock (warehouse 5)
    res_kg = kg_client.get("/api/inventory/aging", params={"core": "kg"})
    assert res_kg.status_code == 200, res_kg.text
    scoped = res_kg.json()
    assert {it["warehouse_code"] for it in scoped["items"]} == {"5"}
    assert {it["product_code"] for it in scoped["items"]} == {"P1"}
    assert {w["warehouse_code"] for w in scoped["filters"]["warehouses"]} == {"5"}

    # Core isolation: kg-scoped user is refused the chain core
    assert kg_client.get("/api/inventory/aging", params={"core": "ch"}).status_code == 403

    # Warehouse filter narrows the report to the chain's sellable warehouse only
    res_ch = admin.get("/api/inventory/aging", params={"core": "ch"})
    assert res_ch.status_code == 200, res_ch.text
    ch_body = res_ch.json()
    assert {it["warehouse_code"] for it in ch_body["items"]} == {"61"}
