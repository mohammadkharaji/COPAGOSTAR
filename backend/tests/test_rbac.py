"""Authorization tests: per-user branch/supervisor scope, fail-closed access, admin CRUD, and schema migration."""
import json
import sqlite3
from contextlib import closing

import pytest
from fastapi.testclient import TestClient
from test_api import TEST_PASSWORD, build_client, make_row

from app import auth, rbac

S = "SRSalesProcedure1405"


def sales():
    """Two branches, two supervisors each with one visitor, so branch/supervisor scope can be told apart."""
    return {"sr_kg_140507": [
        make_row(S, "1", "A", "1000", "10", vcode="11", vname="علی رضایی", branch="شعبه تهران", sup="سرپرست ۱"),
        make_row(S, "2", "B", "2000", "20", vcode="12", vname="رضا احمدی", branch="شعبه تهران", sup="سرپرست ۲"),
        make_row(S, "3", "C", "4000", "40", vcode="13", vname="ویزیتور کرج", branch="شعبه کرج", sup="سرپرست ۳"),
    ]}


@pytest.fixture()
def client(tmp_path, monkeypatch):
    return build_client(tmp_path, monkeypatch, sales())


def _mkrole(c, name, mode, pages=("overview", "trend")):
    r = c.post("/api/admin/roles", json={"name": name, "pages": list(pages), "cores": ["kg"], "scope_mode": mode, "passkey_policy": "off"})
    assert r.status_code == 201, r.text
    return r.json()["id"]


def _mkuser(c, username, role_id, branches=None, supervisors=None):
    body = {"username": username, "password": TEST_PASSWORD, "role_id": role_id}
    if branches is not None:
        body["branches"] = branches
    if supervisors is not None:
        body["supervisors"] = supervisors
    r = c.post("/api/admin/users", json=body)
    assert r.status_code == 201, r.text
    return r.json()


def _login(app, username) -> TestClient:
    c2 = TestClient(app, base_url="https://testserver")
    r = c2.post("/api/auth/login", json={"username": username, "password": TEST_PASSWORD})
    assert r.status_code == 200, r.text
    return c2


def test_branch_scope_isolates_data(client):
    role = _mkrole(client, "مدیر شعبه", "branch")
    _mkuser(client, "manager.tehran", role, branches=["شعبه تهران"])
    c2 = _login(client.app, "manager.tehran")
    j = c2.get("/api/overview", params={"core": "kg"}).json()
    assert j["sum_rial_vat"] == 3000   # only the two تهران rows (1000 + 2000)


def test_supervisor_scope_isolates_data(client):
    role = _mkrole(client, "سرپرست شعبه", "supervisor")
    _mkuser(client, "sup2", role, supervisors=["سرپرست ۲"])
    c2 = _login(client.app, "sup2")
    j = c2.get("/api/overview", params={"core": "kg"}).json()
    assert j["sum_rial_vat"] == 2000


def test_empty_scope_denies_everything_not_widens(client):
    role = _mkrole(client, "بدون انتساب", "branch")
    _mkuser(client, "noscope", role)   # no branches/supervisors assigned
    c2 = _login(client.app, "noscope")
    j = c2.get("/api/overview", params={"core": "kg"}).json()
    assert j["sum_rial_vat"] == 0


def test_url_filter_cannot_widen_branch_scope(client):
    role = _mkrole(client, "مدیر شعبه ۲", "branch")
    _mkuser(client, "manager.tehran2", role, branches=["شعبه تهران"])
    c2 = _login(client.app, "manager.tehran2")
    # Explicitly asking for the other branch must not leak its rows.
    j = c2.get("/api/overview", params={"core": "kg", "branch": "شعبه کرج"}).json()
    assert j["sum_rial_vat"] == 0


def test_all_scope_role_sees_every_branch_without_admin(client):
    role = _mkrole(client, "مدیرعامل", "all")
    user = _mkuser(client, "ceo", role)
    assert user["is_admin"] is False
    c2 = _login(client.app, "ceo")
    assert c2.get("/api/overview", params={"core": "kg"}).json()["sum_rial_vat"] == 7000
    assert c2.get("/api/admin/users").status_code == 403   # full reports != account management


def test_unknown_role_scope_mode_is_rejected(client):
    r = client.post("/api/admin/roles", json={"name": "bad", "pages": ["overview"], "cores": ["kg"], "scope_mode": "nope"})
    assert r.status_code == 400


def test_scope_assignment_is_validated_against_real_data(client):
    role = _mkrole(client, "مدیر شعبه ۳", "branch")
    r = client.post("/api/admin/users", json={"username": "bad.branch", "password": TEST_PASSWORD, "role_id": role,
                                               "branches": ["شعبه اهواز"]})
    assert r.status_code == 400
    role2 = _mkrole(client, "سرپرست ۴", "supervisor")
    r = client.post("/api/admin/users", json={"username": "bad.sup", "password": TEST_PASSWORD, "role_id": role2,
                                               "supervisors": ["سرپرست ناشناخته"]})
    assert r.status_code == 400


def test_retired_page_in_stored_role_does_not_block_save(client):
    role = _mkrole(client, "نقش با صفحهٔ قدیمی", "all")
    with closing(rbac.connect()) as con:
        con.execute("UPDATE roles SET pages=? WHERE id=?", (json.dumps(["overview", "retired_page"]), role))
        con.commit()
    listed = next(r for r in client.get("/api/admin/roles").json() if r["id"] == role)
    assert "retired_page" not in listed["pages"]
    r = client.patch(f"/api/admin/roles/{role}", json={"name": "مدیرعامل قدیمی ۲", "pages": listed["pages"]})
    assert r.status_code == 200, r.text
    r = client.patch(f"/api/admin/roles/{role}", json={"name": "مدیرعامل قدیمی ۳"})
    assert r.status_code == 200, r.text


def test_role_scope_mode_locked_while_assigned(client):
    role = _mkrole(client, "مدیر شعبه ۴", "branch")
    _mkuser(client, "manager.locked", role, branches=["شعبه تهران"])
    r = client.patch(f"/api/admin/roles/{role}", json={"scope_mode": "supervisor"})
    assert r.status_code == 409


def test_scope_change_applies_on_next_request(client):
    role = _mkrole(client, "مدیر شعبه ۵", "branch")
    user = _mkuser(client, "manager.live", role, branches=["شعبه تهران"])
    c2 = _login(client.app, "manager.live")
    assert c2.get("/api/overview", params={"core": "kg"}).json()["sum_rial_vat"] == 3000
    client.patch(f"/api/admin/users/{user['id']}", json={"branches": ["شعبه کرج"]})
    assert c2.get("/api/overview", params={"core": "kg"}).json()["sum_rial_vat"] == 4000


def test_deactivation_invalidates_existing_session(client):
    role = _mkrole(client, "مدیر شعبه ۶", "branch")
    user = _mkuser(client, "manager.bye", role, branches=["شعبه تهران"])
    c2 = _login(client.app, "manager.bye")
    assert c2.get("/api/auth/me").status_code == 200
    client.post(f"/api/admin/users/{user['id']}/deactivate")
    assert c2.get("/api/auth/me").status_code == 401


def test_delete_user_removes_account_and_sessions(client):
    """Hard delete: the row disappears, the deleted user's session dies, the username is free again,
    and the deletion is audited."""
    role = _mkrole(client, "مدیر شعبه ۸", "branch")
    user = _mkuser(client, "manager.gone", role, branches=["شعبه تهران"])
    c2 = _login(client.app, "manager.gone")
    assert c2.get("/api/auth/me").status_code == 200

    assert client.delete(f"/api/admin/users/{user['id']}").status_code == 200
    assert c2.get("/api/auth/me").status_code == 401                       # session is gone, not just inactive
    assert all(u["id"] != user["id"] for u in client.get("/api/admin/users").json())
    audit = client.get("/api/admin/audit", params={"action": "user.delete"}).json()
    assert audit["rows"] and audit["rows"][0]["target"] == "manager.gone"
    # The username is free: creating a user with the same name succeeds.
    r = client.post("/api/admin/users", json={"username": "manager.gone", "password": TEST_PASSWORD, "role_id": role})
    assert r.status_code == 201, r.text


def test_delete_user_is_admin_only_and_404s_cleanly(client):
    role = _mkrole(client, "مدیر شعبه ۹", "branch")
    _mkuser(client, "manager.peek", role, branches=["شعبه تهران"])
    c2 = _login(client.app, "manager.peek")
    assert c2.delete("/api/admin/users/1").status_code == 403              # non-admin cannot delete
    assert client.delete("/api/admin/users/99999").status_code == 404      # unknown id -> 404, not a silent ok
    # Deleting the last active admin stays impossible (guard shared with deactivate/patch).
    admins = [u for u in client.get("/api/admin/users").json() if u["is_admin"] and u["is_active"]]
    if admins:
        assert client.delete(f"/api/admin/users/{admins[0]['id']}").status_code == 409


def test_second_device_signs_the_first_one_out(client):
    """One device per user: logging in elsewhere ends the earlier session at its next request."""
    role = _mkrole(client, "مدیرعامل", "all")
    _mkuser(client, "single.device", role)
    first = _login(client.app, "single.device")
    assert first.get("/api/auth/me").status_code == 200
    second = _login(client.app, "single.device")
    assert second.get("/api/auth/me").status_code == 200
    assert first.get("/api/auth/me").status_code == 401


def test_login_records_the_device_and_session_activity(client):
    role = _mkrole(client, "مدیرعامل", "all")
    _mkuser(client, "device.user", role)
    c2 = TestClient(client.app, base_url="https://testserver",
                    headers={"user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)"})
    assert c2.post("/api/auth/login", json={"username": "device.user", "password": TEST_PASSWORD}).status_code == 200
    sessions = client.get("/api/admin/sessions").json()
    row = next(s for s in sessions["rows"] if s["username"] == "device.user")
    assert row["device"] == "آیفون" and row["active"] is True

    audit = client.get("/api/admin/audit", params={"actor": "device.user", "action": "login"}).json()
    assert audit["rows"] and audit["rows"][0]["detail"]["device"] == "آیفون"


def test_admin_can_sign_a_user_out_at_once(client):
    role = _mkrole(client, "مدیرعامل", "all")
    _mkuser(client, "kick.me", role)
    c2 = _login(client.app, "kick.me")
    row = next(s for s in client.get("/api/admin/sessions").json()["rows"] if s["username"] == "kick.me")
    assert client.post(f"/api/admin/sessions/{row['sid']}/revoke").status_code == 200
    assert c2.get("/api/auth/me").status_code == 401
    assert client.post(f"/api/admin/sessions/{row['sid']}/revoke").status_code == 404
    audit = client.get("/api/admin/audit", params={"action": "session.revoke"}).json()
    assert audit["rows"][0]["target"] == "kick.me"


def test_sessions_list_requires_admin(client):
    role = _mkrole(client, "مدیرعامل", "all")
    _mkuser(client, "plain.user", role)
    c2 = _login(client.app, "plain.user")
    assert c2.get("/api/admin/sessions").status_code == 403


def test_logout_ends_only_this_session(client):
    """Logout ends that browser's session row only; another row for the same user (only reachable by writing the store
    directly, since login evicts it) is untouched."""
    role = _mkrole(client, "مدیرعامل", "all")
    _mkuser(client, "one.session", role)
    c2 = _login(client.app, "one.session")
    sid_a = next(s for s in client.get("/api/admin/sessions").json()["rows"] if s["username"] == "one.session")["sid"]
    sid_b = "b" * 32
    with closing(sqlite3.connect(rbac.ensure_store())) as con:
        con.execute("INSERT INTO sessions(sid, username, device, ip, created_at, last_seen_at) VALUES (?,?,?,?,?,?)",
                    (sid_b, "one.session", "اندروید", "10.0.0.1", rbac.now_iso(), rbac.now_iso()))
        con.commit()
    other = TestClient(client.app, base_url="https://testserver")
    other.cookies.set("sr_session", auth.make_token("one.session", version=0, sid=sid_b))
    assert other.get("/api/auth/me").status_code == 200
    assert c2.post("/api/auth/logout").status_code == 200
    assert other.get("/api/auth/me").status_code == 200   # the other session is not signed out by this logout
    assert not any(s["sid"] == sid_a for s in client.get("/api/admin/sessions").json()["rows"])


def test_default_roles_are_created_once(client):
    r = client.post("/api/admin/roles/defaults")
    assert r.status_code == 200
    created = set(r.json()["created"])
    assert created == {"مدیرعامل", "معاونت فروش", "مدیر ناحیه", "مدیر شعبه", "سرپرست شعبه", "CustomerClub", "Sales Power Club", "مدیر VIP", "دستیار VIP", "سرپرست VIP", "مدیر بیزینس", "دستیار بیزینس", "مدیر برنامه‌ریزی کوپا", "ادمین 2"}
    roles = {r["name"]: r for r in client.get("/api/admin/roles").json()}
    assert roles["ادمین 2"]["is_admin"] is True
    assert roles["ادمین 2"]["scope_mode"] == "all"
    assert roles["ادمین 2"]["passkey_policy"] == "required"
    assert roles["مدیر VIP"]["pages"] == ["vip_customers"]
    assert roles["دستیار VIP"]["pages"] == ["vip_customers"]
    assert roles["سرپرست VIP"]["pages"] == ["vip_customers"]
    assert roles["مدیر بیزینس"]["pages"] == ["business_managers"]
    assert roles["دستیار بیزینس"]["pages"] == ["business_managers"]
    assert roles["مدیر برنامه‌ریزی کوپا"]["cores"] == ["kg"]
    assert roles["مدیر برنامه‌ریزی کوپا"]["scope_mode"] == "all"
    assert roles["مدیر برنامه‌ریزی کوپا"]["pages"] == [p for p in rbac.PAGES if p not in {"health"}]
    assert roles["مدیرعامل"]["scope_mode"] == "all" and roles["مدیرعامل"]["is_admin"] is False
    assert roles["مدیر شعبه"]["scope_mode"] == "branch"
    assert roles["سرپرست شعبه"]["scope_mode"] == "supervisor"
    # Running it again creates nothing new.
    r2 = client.post("/api/admin/roles/defaults")
    assert r2.json()["created"] == []


def test_helper_queries_respect_scope(client):
    """Visitor profile and inactive-customer helper queries must not leak another branch's data."""
    role = _mkrole(client, "مدیر شعبه ۷", "branch", pages=("visitor", "inactive"))
    _mkuser(client, "manager.helpers", role, branches=["شعبه تهران"])
    c2 = _login(client.app, "manager.helpers")
    # Visitor code 13 only sold in Karaj; a Tehran-scoped manager must see it as not found, not leaked.
    r = c2.get("/api/visitor/13", params={"core": "kg"})
    assert r.status_code == 404
    j = c2.get("/api/inactive-customers", params={"core": "kg", "days": 7}).json()
    assert j["available"] is False or j.get("total_customers", 0) <= 2   # never counts the Karaj customer


def test_old_schema_migrates_branches_into_users(tmp_path, monkeypatch):
    """A pre-scope accounts.sqlite (role-level `branches`, no scope_mode/users.branches) must migrate: a role that had a
    branch list becomes scope `branch` and its existing users inherit that list."""
    data_dir = tmp_path / "data"
    data_dir.mkdir()
    path = data_dir / "accounts.sqlite"
    OLD_SCHEMA = """
    CREATE TABLE roles(
        id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE COLLATE NOCASE, description TEXT NOT NULL DEFAULT '',
        pages TEXT NOT NULL DEFAULT '[]', cores TEXT NOT NULL DEFAULT '[]', branches TEXT NOT NULL DEFAULT '[]',
        is_admin INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE users(
        id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE COLLATE NOCASE, display_name TEXT NOT NULL DEFAULT '',
        password_hash TEXT NOT NULL, role_id INTEGER NOT NULL REFERENCES roles(id), is_active INTEGER NOT NULL DEFAULT 1,
        token_version INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, last_login_at TEXT);
    CREATE TABLE audit_log(
        id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL,
        target_type TEXT NOT NULL DEFAULT '', target TEXT NOT NULL DEFAULT '', detail TEXT NOT NULL DEFAULT '{}',
        ip TEXT NOT NULL DEFAULT '');
    """
    with closing(sqlite3.connect(path)) as con:
        con.executescript(OLD_SCHEMA)
        con.execute("INSERT INTO roles(name, pages, cores, branches, is_admin, created_at, updated_at) "
                    "VALUES ('مدیر شعبه', '[\"overview\"]', '[\"kg\"]', '[\"شعبه تهران\"]', 0, 't', 't')")
        con.execute("INSERT INTO users(username, display_name, password_hash, role_id, created_at, updated_at) "
                    "VALUES ('legacy.mgr', '', 'x', 1, 't', 't')")
        con.commit()

    monkeypatch.setenv("SR_DATA_DIR", str(data_dir))
    import importlib
    from app import config, rbac
    importlib.reload(config)
    importlib.reload(rbac)
    rbac.ensure_store()

    with closing(sqlite3.connect(path)) as con:
        con.row_factory = sqlite3.Row
        role = con.execute("SELECT * FROM roles WHERE name='مدیر شعبه'").fetchone()
        user = con.execute("SELECT * FROM users WHERE username='legacy.mgr'").fetchone()
    assert role["scope_mode"] == "branch"
    assert json.loads(user["branches"]) == ["شعبه تهران"]
    assert json.loads(user["supervisors"]) == []


def test_every_report_route_requires_a_permitted_page(client):
    """Route-coverage: every report endpoint denies a principal without the owning page, and the admin page/report
    split means report access alone never unlocks /api/admin."""
    role = _mkrole(client, "فقط بازگشتی‌ها", "all", pages=("returns",))
    _mkuser(client, "returns.only", role)
    c2 = _login(client.app, "returns.only")
    for path in ("/api/overview", "/api/trend", "/api/monthly", "/api/growth", "/api/pareto", "/api/visitors",
                 "/api/branch", "/api/invoice-bands", "/api/inactive-customers"):
        assert c2.get(path, params={"core": "kg"}).status_code == 403, path
    assert c2.get("/api/returns/summary", params={"core": "kg"}).status_code == 200
    assert c2.get("/api/admin/roles").status_code == 403


def test_audit_log_14_day_retention_policy(client):
    """Audit logs older than 14 days are automatically cleaned up."""
    from datetime import datetime, timedelta
    from app import rbac
    path = rbac.ensure_store()
    with closing(sqlite3.connect(path)) as con:
        old_ts = (datetime.now() - timedelta(days=20)).isoformat(timespec="seconds")
        recent_ts = (datetime.now() - timedelta(days=5)).isoformat(timespec="seconds")
        con.execute("INSERT INTO audit_log(ts, actor, action) VALUES (?, 'old_actor', 'old_action')", (old_ts,))
        con.execute("INSERT INTO audit_log(ts, actor, action) VALUES (?, 'recent_actor', 'recent_action')", (recent_ts,))
        con.commit()

    deleted = rbac.cleanup_audit_logs(days=14)
    assert deleted >= 1
    with closing(sqlite3.connect(path)) as con:
        old_count = con.execute("SELECT COUNT(*) FROM audit_log WHERE actor='old_actor'").fetchone()[0]
        recent_count = con.execute("SELECT COUNT(*) FROM audit_log WHERE actor='recent_actor'").fetchone()[0]
    assert old_count == 0
    assert recent_count == 1


def test_audit_log_default_180_day_retention(client):
    """Default audit retention keeps 60-day logs and prunes 200-day logs."""
    from datetime import datetime, timedelta
    from app import rbac
    assert rbac.AUDIT_RETENTION_DAYS == 180
    path = rbac.ensure_store()
    with closing(sqlite3.connect(path)) as con:
        ancient_ts = (datetime.now() - timedelta(days=200)).isoformat(timespec="seconds")
        mid_ts = (datetime.now() - timedelta(days=60)).isoformat(timespec="seconds")
        con.execute("INSERT INTO audit_log(ts, actor, action) VALUES (?, 'ancient_actor', 'a')", (ancient_ts,))
        con.execute("INSERT INTO audit_log(ts, actor, action) VALUES (?, 'mid_actor', 'b')", (mid_ts,))
        con.commit()

    deleted = rbac.cleanup_audit_logs()
    assert deleted >= 1
    with closing(sqlite3.connect(path)) as con:
        assert con.execute("SELECT COUNT(*) FROM audit_log WHERE actor='ancient_actor'").fetchone()[0] == 0
        assert con.execute("SELECT COUNT(*) FROM audit_log WHERE actor='mid_actor'").fetchone()[0] == 1


def test_admin_options_and_invoice_compare_rbac(client):
    """/api/admin/options exposes admin_only_pages and /api/invoice-compare is granted to the invoice page."""
    opts = client.get("/api/admin/options")
    assert opts.status_code == 200
    assert "health" in opts.json().get("admin_only_pages", [])

    role = _mkrole(client, "فقط فاکتور", "all", pages=("invoice",))
    _mkuser(client, "invoice.only", role)
    c2 = _login(client.app, "invoice.only")
    assert c2.get("/api/invoice-compare", params={"core": "kg"}).status_code != 403


def test_failed_migration_raises(tmp_path, monkeypatch):
    """A migration error must surface (log + raise), never be swallowed: a silent failure leaves roles without
    new pages while ensure_store still marks the store ready."""
    data_dir = tmp_path / "data"
    data_dir.mkdir()
    path = data_dir / "accounts.sqlite"
    with closing(sqlite3.connect(path)) as con:
        con.executescript("""
        CREATE TABLE roles(
            id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE COLLATE NOCASE, description TEXT NOT NULL DEFAULT '',
            pages TEXT NOT NULL DEFAULT '[]', cores TEXT NOT NULL DEFAULT '[]', branches TEXT NOT NULL DEFAULT '[]',
            is_admin INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
        CREATE TABLE users(
            id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE COLLATE NOCASE, display_name TEXT NOT NULL DEFAULT '',
            password_hash TEXT NOT NULL, role_id INTEGER NOT NULL REFERENCES roles(id), is_active INTEGER NOT NULL DEFAULT 1,
            token_version INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, last_login_at TEXT);
        """)
        # malformed pages JSON: json.loads inside _migrate must raise
        con.execute("INSERT INTO roles(name, pages, cores, branches, is_admin, created_at, updated_at) "
                    "VALUES ('خراب', '{not-json', '[\"kg\"]', '[]', 0, 't', 't')")
        con.commit()

    monkeypatch.setenv("SR_DATA_DIR", str(data_dir))
    import importlib
    from app import config, rbac
    importlib.reload(config)
    importlib.reload(rbac)
    with pytest.raises(Exception):
        rbac.ensure_store()
    # and the store must NOT be marked ready after a failed migration
    assert str(path) not in rbac._ready


def test_regional_manager_default_role_in_kg(client):
    """Default roles for kg core include مدیر ناحیه with branch scope, kg-only core, and inventory access."""
    res = client.post("/api/admin/roles/defaults")
    assert res.status_code == 200
    roles = {r["name"]: r for r in client.get("/api/admin/roles").json()}
    assert "مدیر ناحیه" in roles
    rm = roles["مدیر ناحیه"]
    assert rm["cores"] == ["kg"]
    assert rm["scope_mode"] == "branch"
    assert rm["is_admin"] is False
    assert "inventory" in rm["pages"]
    assert "overview" in rm["pages"]
    assert "club_b2b" not in rm["pages"]
    assert "health" not in rm["pages"]

    # Creating a scoped regional manager user with known branch(es) works and enforces branch scope
    kg_branches = client.get("/api/admin/options").json()["scopes_by_core"]["kg"]["branches"]
    assigned = kg_branches[:1]
    u = client.post(
        "/api/admin/users",
        json={
            "username": "regional.north",
            "password": "StrongPassword123",
            "display_name": "مدیر ناحیه شمال",
            "role_id": rm["id"],
            "branches": assigned,
        },
    )
    assert u.status_code == 201
    assert u.json()["role"] == "مدیر ناحیه"
    assert u.json()["cores"] == ["kg"]
    assert u.json()["branches"] == assigned

