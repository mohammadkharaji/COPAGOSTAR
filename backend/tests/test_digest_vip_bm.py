"""Tests for VIP & Business Manager digest tiers, assistant manager-level emails, and دستیار بیزینس RBAC role."""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from test_api import TEST_PASSWORD, build_client, make_row

from app import api, db, digest_tiers, login_alerts, rbac

S = "SRSalesProcedure1405"


def _sales():
    return {
        "sr_kg_140508": [
            make_row(S, "101", "C001", "500000000", "25", vcode="11", vname="علی رضایی", branch="شعبه تهران", sup="سرپرست ۱"),
            make_row(S, "102", "C002", "300000000", "15", vcode="12", vname="حسین کریمی", branch="شعبه اصفهان", sup="سرپرست ۲"),
        ]
    }


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.delenv("SR_REDIS_URL", raising=False)
    monkeypatch.setattr(digest_tiers, "CONFIG_FILE", tmp_path / "digest_tiers_config.json")
    monkeypatch.setattr(login_alerts, "CONFIG_FILE", tmp_path / "login_alerts_config.json")
    monkeypatch.setattr(login_alerts, "STATE_FILE", tmp_path / "login_alerts_state.json")
    c = build_client(tmp_path, monkeypatch, _sales())

    # Seed dim_vip_customer and dim_business_manager in DuckDB
    con = db.connect(read_only=False)
    try:
        con.execute(
            """
            CREATE TABLE IF NOT EXISTS dim_vip_customer (
                customer_code VARCHAR PRIMARY KEY,
                vip_tier VARCHAR NOT NULL,
                branch VARCHAR NOT NULL,
                customer_name VARCHAR NOT NULL,
                trade_supervisor VARCHAR NOT NULL,
                sales_supervisor VARCHAR NOT NULL,
                updated_at VARCHAR NOT NULL
            )
            """
        )
        con.execute("DELETE FROM dim_vip_customer")
        con.execute(
            "INSERT INTO dim_vip_customer VALUES ('C001', 'VIP+', 'شعبه تهران', 'فروشگاه ستاره', 'سرپرست ترید الف', 'سرپرست ۱', '2026-12-20')"
        )
        con.execute(
            """
            CREATE TABLE IF NOT EXISTS dim_business_manager (
                manager_name VARCHAR,
                product_group VARCHAR,
                main_group VARCHAR
            )
            """
        )
        con.execute("DELETE FROM dim_business_manager")
        mg_row = con.execute("SELECT DISTINCT main_group FROM fact_sales WHERE main_group IS NOT NULL LIMIT 1").fetchone()
        mg_val = str(mg_row[0]) if mg_row and mg_row[0] else "گروه تست"
        if not mg_row or not mg_row[0]:
            con.execute("UPDATE fact_sales SET main_group = ?", [mg_val])
        con.execute("INSERT INTO dim_business_manager VALUES ('مدیر بیزینس الف', 'گروه الف', ?)", [mg_val])
    finally:
        con.close()
    return c


def test_business_assistant_role_has_identical_permissions_and_bm_scope(client):
    assert rbac.is_shared_role_name("دستیار بیزینس") is True

    r_def = client.post("/api/admin/roles/defaults")
    assert r_def.status_code == 200, r_def.text

    roles = {r["name"]: r for r in client.get("/api/admin/roles").json()}
    assert "مدیر بیزینس" in roles
    assert "دستیار بیزینس" in roles
    assert roles["دستیار بیزینس"]["pages"] == roles["مدیر بیزینس"]["pages"]
    assert roles["دستیار بیزینس"]["cores"] == roles["مدیر بیزینس"]["cores"]
    assert roles["دستیار بیزینس"]["scope_mode"] == roles["مدیر بیزینس"]["scope_mode"]

    # Disable passkey_policy on دستیار بیزینس for password-only login test
    ba_id = roles["دستیار بیزینس"]["id"]
    r_patch = client.patch(f"/api/admin/roles/{ba_id}", json={"passkey_policy": "off"})
    assert r_patch.status_code == 200, r_patch.text

    # Create a دستیار بیزینس user assigned to مدیر بیزینس الف
    r_u = client.post(
        "/api/admin/users",
        json={
            "username": "bm.assistant",
            "password": TEST_PASSWORD,
            "display_name": "دستیار بیزینس تست",
            "email": "bm.assistant@amadehlaziz.com",
            "role_id": ba_id,
            "business_managers": ["مدیر بیزینس الف"],
        },
    )
    assert r_u.status_code == 201, r_u.text

    # Grant temporary passkey bypass so password-only login issues session cookie
    client.post(f"/api/admin/passkeys/user/{r_u.json()['id']}/bypass", json={"hours": 1})
    ba_client = TestClient(api.app, base_url="https://testserver")
    r_login = ba_client.post("/api/auth/login", json={"username": "bm.assistant", "password": TEST_PASSWORD})
    assert r_login.status_code == 200, r_login.text
    r_bm = ba_client.get("/api/business-managers/report", params={"core": "kg"})
    assert r_bm.status_code == 200, r_bm.text
    assert r_bm.json()["assigned_managers"] == ["مدیر بیزینس الف"]
    assert r_bm.json()["selected_managers"] == ["مدیر بیزینس الف"]
    assert r_bm.json()["can_view_all_managers"] is False


def test_vip_and_business_manager_digest_tiers_include_assistants_at_manager_level(client, monkeypatch):
    r_def = client.post("/api/admin/roles/defaults")
    assert r_def.status_code == 200, r_def.text
    roles = {r["name"]: r["id"] for r in client.get("/api/admin/roles").json()}

    # Create مدیر VIP, دستیار VIP, مدیر بیزینس, دستیار بیزینس
    users_to_create = [
        ("vip.mgr", "مدیر VIP تست", "vip.mgr@amadehlaziz.com", roles["مدیر VIP"], []),
        ("vip.asst", "دستیار VIP تست", "vip.asst@amadehlaziz.com", roles["دستیار VIP"], []),
        ("bm.mgr", "مدیر بیزینس تست", "bm.mgr@amadehlaziz.com", roles["مدیر بیزینس"], ["مدیر بیزینس الف"]),
        ("bm.asst", "دستیار بیزینس تست", "bm.asst@amadehlaziz.com", roles["دستیار بیزینس"], ["مدیر بیزینس الف"]),
    ]
    for uname, dname, email, rid, bms in users_to_create:
        r = client.post(
            "/api/admin/users",
            json={
                "username": uname,
                "password": TEST_PASSWORD,
                "display_name": dname,
                "email": email,
                "role_id": rid,
                "business_managers": bms,
            },
        )
        assert r.status_code == 201, r.text

    # GET /api/admin/digest/tiers exposes all 4 tiers
    r_tiers = client.get("/api/admin/digest/tiers")
    assert r_tiers.status_code == 200, r_tiers.text
    tiers_json = r_tiers.json()
    assert {"branch_manager", "supervisor", "vip", "business_manager"}.issubset(set(tiers_json.keys()))

    # VIP recipients include BOTH مدیر VIP and دستیار VIP with manager-level target کل واحد VIP
    vip_recs = {x["email"]: x for x in tiers_json["vip"]["resolved_recipients"]}
    assert "vip.mgr@amadehlaziz.com" in vip_recs
    assert "vip.asst@amadehlaziz.com" in vip_recs
    assert vip_recs["vip.mgr@amadehlaziz.com"]["targets"] == ["کل واحد VIP"]
    assert vip_recs["vip.asst@amadehlaziz.com"]["targets"] == ["کل واحد VIP"]

    # Business manager recipients include BOTH مدیر بیزینس and دستیار بیزینس
    bm_recs = {x["email"]: x for x in tiers_json["business_manager"]["resolved_recipients"]}
    assert "bm.mgr@amadehlaziz.com" in bm_recs
    assert "bm.asst@amadehlaziz.com" in bm_recs
    assert bm_recs["bm.mgr@amadehlaziz.com"]["targets"] == ["مدیر بیزینس الف"]
    assert bm_recs["bm.asst@amadehlaziz.com"]["targets"] == ["مدیر بیزینس الف"]

    # Preview & batch send for both VIP and Business Manager tiers
    sent: list[dict] = []
    monkeypatch.setattr(
        login_alerts,
        "send_custom_email",
        lambda recipients, subject, plain, html_body: sent.append(
            {"recipients": recipients, "subject": subject, "plain": plain, "html": html_body}
        ),
    )

    r_vip_prev = client.post("/api/admin/digest/tiers/vip/send-now", json={"preview_only": True})
    assert r_vip_prev.status_code == 200, r_vip_prev.text
    assert "'B Koodak'" in r_vip_prev.json()["preview_html"]
    assert "فروشگاه ستاره" in r_vip_prev.json()["preview_html"]

    r_vip_send = client.post("/api/admin/digest/tiers/vip/send-now", json={})
    assert r_vip_send.status_code == 200, r_vip_send.text
    assert r_vip_send.json()["delivery"]["sent_count"] == 2

    r_bm_prev = client.post("/api/admin/digest/tiers/business_manager/send-now", json={"preview_only": True})
    assert r_bm_prev.status_code == 200, r_bm_prev.text
    assert "'B Koodak'" in r_bm_prev.json()["preview_html"]
    assert "مدیر بیزینس الف" in r_bm_prev.json()["preview_html"]

    r_bm_send = client.post("/api/admin/digest/tiers/business_manager/send-now", json={})
    assert r_bm_send.status_code == 200, r_bm_send.text
    assert r_bm_send.json()["delivery"]["sent_count"] == 2
    assert len(sent) == 4

    # Exclude one auto-discovered RBAC recipient from business_manager tier
    r_ex = client.put(
        "/api/admin/digest/tiers/business_manager",
        json={"excluded_rbac_users": ["bm.asst"]},
    )
    assert r_ex.status_code == 200, r_ex.text
    ex_body = r_ex.json()
    assert [x["username"] for x in ex_body["resolved_recipients"]] == ["bm.mgr"]
    assert [x["username"] for x in ex_body["excluded_recipients"]] == ["bm.asst"]
    assert ex_body["resolved_recipients"][0]["product_groups"] == ["گروه الف"]

    # Batch send after exclusion only emails bm.mgr (1 recipient)
    sent.clear()
    r_bm_send2 = client.post("/api/admin/digest/tiers/business_manager/send-now", json={})
    assert r_bm_send2.status_code == 200, r_bm_send2.text
    assert r_bm_send2.json()["delivery"]["sent_count"] == 1
    assert len(sent) == 1
    assert sent[0]["recipients"] == ["bm.mgr@amadehlaziz.com"]


def test_regional_manager_auto_branches_and_subordinate_access(client):
    # Seed dim_personnel with regional_manager -> 2 subordinate branches
    con = db.connect(read_only=False)
    try:
        con.execute(
            """
            CREATE TABLE IF NOT EXISTS dim_personnel (
                branch VARCHAR,
                sales_line VARCHAR,
                visitor_code VARCHAR,
                visitor_name VARCHAR,
                supervisor VARCHAR,
                sales_chief VARCHAR,
                branch_manager VARCHAR,
                regional_manager VARCHAR
            )
            """
        )
        con.execute("DELETE FROM dim_personnel")
        con.execute(
            "INSERT INTO dim_personnel VALUES ('شعبه تهران', 'لاین ۱', '11', 'علی رضایی', 'سرپرست ۱', 'رئیس ۱', 'مدیر شعبه ۱', 'مدیر ناحیه شمال')"
        )
        con.execute(
            "INSERT INTO dim_personnel VALUES ('شعبه اصفهان', 'لاین ۲', '12', 'حسین کریمی', 'سرپرست ۲', 'رئیس ۲', 'مدیر شعبه ۲', 'مدیر ناحیه جنوب')"
        )
    finally:
        con.close()

    # /api/admin/options exposes regional_managers with their subordinate branches
    r_opt = client.get("/api/admin/options")
    assert r_opt.status_code == 200, r_opt.text
    rms = {x["name"]: x["branches"] for x in r_opt.json()["regional_managers"]}
    assert rms == {
        "مدیر ناحیه شمال": ["شعبه تهران"],
        "مدیر ناحیه جنوب": ["شعبه اصفهان"],
    }

    # Create a مدیر ناحیه user passing regional_manager without manually passing branches
    client.post("/api/admin/roles/defaults")
    roles = {r["name"]: r["id"] for r in client.get("/api/admin/roles").json()}
    r_u = client.post(
        "/api/admin/users",
        json={
            "username": "rm.north",
            "password": TEST_PASSWORD,
            "display_name": "مدیر ناحیه شمال",
            "email": "rm.north@amadehlaziz.com",
            "role_id": roles["مدیر ناحیه"],
            "regional_manager": "مدیر ناحیه شمال",
            "branches": [],
        },
    )
    assert r_u.status_code == 201, r_u.text
    assert r_u.json()["branches"] == ["شعبه تهران"]

    # Login as مدیر ناحیه شمال and verify subordinate-only access
    client.post(f"/api/admin/passkeys/user/{r_u.json()['id']}/bypass", json={"hours": 1})
    rm_client = TestClient(api.app, base_url="https://testserver")
    assert rm_client.post("/api/auth/login", json={"username": "rm.north", "password": TEST_PASSWORD}).status_code == 200

    # Sees only subordinate supervisor سرپرست ۱ (شعبه تهران), NOT سرپرست ۲ (شعبه اصفهان)
    r_sups = rm_client.get("/api/supervisor/list", params={"core": "kg"})
    assert r_sups.status_code == 200, r_sups.text
    sup_names = [x["name"] for x in r_sups.json()["supervisors"]]
    assert sup_names == ["سرپرست ۱"]

    # Sees only subordinate visitor 11 (علی رضایی), NOT 12 (حسین کریمی)
    r_vis = rm_client.get("/api/visitors", params={"core": "kg"})
    assert r_vis.status_code == 200, r_vis.text
    vis_codes = [x["code"] for x in r_vis.json()["visitors"]]
    assert vis_codes == ["11"]

    # Can access business-managers report scoped to own subordinate branch (not unassigned!)
    r_bm = rm_client.get("/api/business-managers/report", params={"core": "kg"})
    assert r_bm.status_code == 200, r_bm.text
    assert r_bm.json()["unassigned"] is False

