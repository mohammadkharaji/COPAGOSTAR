"""Chain (ch) vs Traditional (kg) RBAC separation, migration v4, per-core scope options, and runtime enforcement."""
import importlib
import json
import sqlite3
from contextlib import closing

import pytest
from fastapi.testclient import TestClient
from test_api import TEST_PASSWORD, build_client, make_row

from app import config, rbac

S = "SRSalesProcedure1405"
CHAIN = config.CORES["ch"]


def _ch_row(*args, **kwargs):
    return make_row(*args, **kwargs).replace("کوپا گستر", CHAIN)


@pytest.fixture()
def dual_core_client(tmp_path, monkeypatch):
    return build_client(tmp_path, monkeypatch, {
        "sr_kg_140507": [
            make_row(S, "1", "C1", "1000", "10", branch="شعبه تهران", sup="سرپرست مویرگی ۱", vcode="11", vname="ویزیتور ۱"),
            make_row(S, "2", "C2", "2000", "20", branch="شعبه کرج", sup="سرپرست مویرگی ۲", vcode="12", vname="ویزیتور ۲"),
        ],
        "sr_ch_140507": [
            _ch_row(S, "3", "CH1", "5000", "50", branch="زنجیره ای آماده لذیذ", sup="سرپرست زنجیره ۱"),
            _ch_row(S, "4", "CH2", "7000", "70", branch="زنجیره ای تژبهدان", sup="سرپرست زنجیره ۲"),
        ],
    })


def _login(app, username: str) -> TestClient:
    c = TestClient(app, base_url="https://testserver")
    r = c.post("/api/auth/login", json={"username": username, "password": TEST_PASSWORD})
    assert r.status_code == 200, r.text
    return c


def test_migration_v4_separates_cores_keeping_only_shared_and_admin_roles(tmp_path, monkeypatch):
    data_dir = tmp_path / "data"
    data_dir.mkdir()
    path = data_dir / "accounts.sqlite"

    with closing(sqlite3.connect(path)) as con:
        con.executescript(rbac.SCHEMA)
        now = "2026-12-01T10:00:00"
        all_cores = json.dumps(["kg", "ch"])
        seed = [
            ("مدیر سامانه", "[]", all_cores, 1),
            ("مدیرعامل", '["overview"]', all_cores, 0),
            ("معاونت فروش", '["overview"]', all_cores, 0),
            ("مدیر بیزینس", '["business_managers"]', all_cores, 0),
            ("مدیر شعبه", '["overview"]', all_cores, 0),
            ("سرپرست شعبه", '["overview"]', all_cores, 0),
            ("مدیر VIP", '["vip_customers"]', all_cores, 0),
            ("نقش سفارشی مویرگی", '["overview"]', all_cores, 0),
            ("نقش زنجیره‌ای قبلی", '["overview"]', '["ch"]', 0),
        ]
        for name, pages, cores, is_admin in seed:
            con.execute(
                "INSERT INTO roles(name, description, pages, cores, scope_mode, is_admin, created_at, updated_at) "
                "VALUES (?,?,?,?,?,?,?,?)",
                (name, "", pages, cores, "all", is_admin, now, now),
            )
        for v in (1, 2, 3):
            con.execute("INSERT INTO schema_migrations(version, applied_at) VALUES (?,?)", (v, now))
        con.commit()

    monkeypatch.setenv("SR_DATA_DIR", str(data_dir))
    importlib.reload(config)
    importlib.reload(rbac)
    rbac.ensure_store()

    with closing(sqlite3.connect(path)) as con:
        by_name = {name: json.loads(cores) for name, cores in con.execute("SELECT name, cores FROM roles").fetchall()}
        v4 = con.execute("SELECT 1 FROM schema_migrations WHERE version=4").fetchone()

    assert v4 is not None
    assert by_name["مدیر سامانه"] == ["kg", "ch"]
    assert by_name["مدیرعامل"] == ["kg", "ch"]
    assert by_name["معاونت فروش"] == ["kg", "ch"]
    assert by_name["مدیر بیزینس"] == ["kg", "ch"]
    assert by_name["مدیر شعبه"] == ["kg"]
    assert by_name["سرپرست شعبه"] == ["kg"]
    assert by_name["مدیر VIP"] == ["kg"]
    assert by_name["نقش سفارشی مویرگی"] == ["kg"]
    assert by_name["نقش زنجیره‌ای قبلی"] == ["ch"]


def test_role_creation_and_update_enforce_shared_and_chain_rules(dual_core_client):
    c = dual_core_client

    # Non-shared role cannot hold both kg and ch
    bad_dual = c.post("/api/admin/roles", json={
        "name": "تحلیل‌گر دلخواه", "pages": ["overview"], "cores": ["kg", "ch"], "scope_mode": "all",
    })
    assert bad_dual.status_code == 400

    # Shared roles ARE allowed to hold both cores
    for shared_name in ("مدیرعامل", "معاونت فروش", "مدیر بیزینس"):
        pages = ["business_managers"] if shared_name == "مدیر بیزینس" else ["overview"]
        ok = c.post("/api/admin/roles", json={
            "name": shared_name, "pages": pages, "cores": ["kg", "ch"], "scope_mode": "all",
        })
        assert ok.status_code == 201, ok.text
        assert ok.json()["cores"] == ["kg", "ch"]

    # Renaming a shared dual-core role to a non-shared name while keeping both cores is rejected
    ceo_id = next(r["id"] for r in c.get("/api/admin/roles").json() if r["name"] == "مدیرعامل")
    bad_rename = c.patch(f"/api/admin/roles/{ceo_id}", json={"name": "نقش عادی"})
    assert bad_rename.status_code == 400

    # Chain-only role rejects office scope and kg-only pages
    bad_office = c.post("/api/admin/roles", json={
        "name": "مدیر دفتر زنجیره‌ای", "pages": ["overview"], "cores": ["ch"], "scope_mode": "office",
    })
    assert bad_office.status_code == 400

    for kg_page in ("club_b2b", "club_visitor", "visitor"):
        bad_pg = c.post("/api/admin/roles", json={
            "name": f"زنجیره با {kg_page}", "pages": ["overview", kg_page], "cores": ["ch"], "scope_mode": "all",
        })
        assert bad_pg.status_code == 400

    # Valid chain-only role succeeds
    ok_ch = c.post("/api/admin/roles", json={
        "name": "کارشناس زنجیره‌ای", "pages": ["overview", "branch"], "cores": ["ch"], "scope_mode": "branch",
    })
    assert ok_ch.status_code == 201, ok_ch.text
    assert ok_ch.json()["cores"] == ["ch"]


def test_default_roles_assign_cores_per_domain_and_chain_defaults(dual_core_client):
    c = dual_core_client
    r_kg = c.post("/api/admin/roles/defaults")
    assert r_kg.status_code == 200
    roles = {r["name"]: r for r in c.get("/api/admin/roles").json()}

    for shared in ("مدیرعامل", "معاونت فروش", "مدیر بیزینس"):
        assert roles[shared]["cores"] == ["kg", "ch"]
    for kg_only in ("مدیر شعبه", "سرپرست شعبه", "CustomerClub", "Sales Power Club", "مدیر VIP", "دستیار VIP", "سرپرست VIP"):
        assert roles[kg_only]["cores"] == ["kg"]

    assert roles["مدیر برنامه‌ریزی کوپا"]["cores"] == ["kg"]

    r_ch = c.post("/api/admin/roles/defaults?core=ch")
    assert r_ch.status_code == 200
    assert set(r_ch.json()["created"]) == {"مدیر فروش زنجیره‌ای", "مدیر واحد زنجیره‌ای", "سرپرست زنجیره‌ای", "مدیر برنامه‌ریزی زنجیره‌ای"}

    roles_after = {r["name"]: r for r in c.get("/api/admin/roles").json()}
    for ch_name in ("مدیر فروش زنجیره‌ای", "مدیر واحد زنجیره‌ای", "سرپرست زنجیره‌ای", "مدیر برنامه‌ریزی زنجیره‌ای"):
        assert roles_after[ch_name]["cores"] == ["ch"]
        assert "club_b2b" not in roles_after[ch_name]["pages"]
        assert "club_visitor" not in roles_after[ch_name]["pages"]
        assert "visitor" not in roles_after[ch_name]["pages"]

    # Idempotent on repeat
    assert c.post("/api/admin/roles/defaults?core=ch").json()["created"] == []


def test_options_and_user_scope_validation_are_separated_by_core(dual_core_client):
    c = dual_core_client
    opts = c.get("/api/admin/options").json()
    assert opts["chain_scope_modes"] == ["all", "branch", "supervisor"]
    assert set(opts["kg_only_pages"]) == {"club_b2b", "club_visitor", "visitor", "vip_customers", "potential"}
    assert opts["scopes_by_core"]["kg"]["branches"] == ["شعبه تهران", "شعبه کرج"]
    assert opts["scopes_by_core"]["ch"]["branches"] == ["زنجیره ای آماده لذیذ", "زنجیره ای تژبهدان"]
    assert opts["scopes_by_core"]["ch"]["offices"] == []

    c.post("/api/admin/roles/defaults")
    c.post("/api/admin/roles/defaults?core=ch")
    roles = {r["name"]: r for r in c.get("/api/admin/roles").json()}

    # Cannot assign a kg branch to a chain branch-scoped user
    bad_ch_user = c.post("/api/admin/users", json={
        "username": "bad.ch.user", "password": TEST_PASSWORD,
        "role_id": roles["مدیر واحد زنجیره‌ای"]["id"],
        "branches": ["شعبه تهران"],
    })
    assert bad_ch_user.status_code == 400

    # Cannot assign a ch branch to a kg branch-scoped user
    bad_kg_user = c.post("/api/admin/users", json={
        "username": "bad.kg.user", "password": TEST_PASSWORD,
        "role_id": roles["مدیر شعبه"]["id"],
        "branches": ["زنجیره ای آماده لذیذ"],
    })
    assert bad_kg_user.status_code == 400


def test_runtime_core_and_scope_isolation_for_chain_kg_and_shared_users(dual_core_client):
    c = dual_core_client
    c.post("/api/admin/roles/defaults")
    c.post("/api/admin/roles/defaults?core=ch")
    roles = {r["name"]: r for r in c.get("/api/admin/roles").json()}
    for r in roles.values():
        assert c.patch(f"/api/admin/roles/{r['id']}", json={"passkey_policy": "off"}).status_code == 200
    r_u_ch = c.post("/api/admin/users", json={
        "username": "chain.amadeh", "password": TEST_PASSWORD,
        "role_id": roles["مدیر واحد زنجیره‌ای"]["id"],
        "branches": ["زنجیره ای آماده لذیذ"],
    })
    assert r_u_ch.status_code == 201, r_u_ch.text
    assert r_u_ch.json()["cores"] == ["ch"]

    ch_client = _login(c.app, "chain.amadeh")
    assert ch_client.get("/api/overview", params={"core": "kg"}).status_code == 403
    ov_ch = ch_client.get("/api/overview", params={"core": "ch"})
    assert ov_ch.status_code == 200
    assert ov_ch.json()["sum_rial_vat"] == 5000

    # 2. KG branch-scoped user is blocked from ch
    r_u_kg = c.post("/api/admin/users", json={
        "username": "kg.tehran", "password": TEST_PASSWORD,
        "role_id": roles["مدیر شعبه"]["id"],
        "branches": ["شعبه تهران"],
    })
    assert r_u_kg.status_code == 201, r_u_kg.text
    assert r_u_kg.json()["cores"] == ["kg"]

    kg_client = _login(c.app, "kg.tehran")
    assert kg_client.get("/api/overview", params={"core": "ch"}).status_code == 403
    assert kg_client.get("/api/overview", params={"core": "kg"}).json()["sum_rial_vat"] == 1000

    # 3. Shared roles (معاونت فروش, مدیر بیزینس) access both kg and ch
    assert c.post("/api/admin/users", json={
        "username": "vp.sales", "password": TEST_PASSWORD,
        "role_id": roles["معاونت فروش"]["id"],
    }).status_code == 201
    vp_client = _login(c.app, "vp.sales")
    assert vp_client.get("/api/overview", params={"core": "kg"}).json()["sum_rial_vat"] == 3000
    assert vp_client.get("/api/overview", params={"core": "ch"}).json()["sum_rial_vat"] == 12000

    assert c.post("/api/admin/users", json={
        "username": "bm.shared", "password": TEST_PASSWORD,
        "role_id": roles["مدیر بیزینس"]["id"],
    }).status_code == 201
    bm_client = _login(c.app, "bm.shared")
    assert bm_client.get("/api/business-managers/report", params={"core": "kg"}).status_code == 200
    assert bm_client.get("/api/business-managers/report", params={"core": "ch"}).status_code == 200


def test_chain_excludes_kopa_customer_db_vip_potential_and_uses_chain_regions(dual_core_client):
    c = dual_core_client

    # 1. Chain role cannot include vip_customers or potential
    for kg_page in ("vip_customers", "potential"):
        bad = c.post("/api/admin/roles", json={
            "name": f"نقش زنجیره نامعتبر {kg_page}",
            "pages": ["overview", kg_page],
            "cores": ["ch"],
            "scope_mode": "all",
        })
        assert bad.status_code == 400

    # 2. VIP endpoints reject ch core
    assert c.get("/api/vip/filters", params={"core": "ch"}).status_code == 400
    assert c.get("/api/vip/summary", params={"core": "ch"}).status_code == 400
    assert c.get("/api/vip/customers", params={"core": "ch"}).status_code == 400

    # 3. Customer status (Kopa dim_customer DB) is disabled for ch core
    cs = c.get("/api/customer_status/summary", params={"core": "ch"})
    assert cs.status_code == 200
    assert cs.json()["available"] is False

    # 4. /api/filters?core=ch returns the 12 Chain regions under branch
    flt = c.get("/api/filters", params={"core": "ch"})
    assert flt.status_code == 200
    assert flt.json()["branch"] == [
        "آذربایجان",
        "البرز و حومه",
        "تهران",
        "جنوب/بخش پاسارگاد",
        "جنوب/بخش ماهان",
        "شرق ایران",
        "شمال ایران",
        "غرب ایران/ اورامان",
        "غرب ایران/ بیستون",
        "مرکز ایران",
        "دیسکانت",
        "سایر",
    ]
