"""Widget regression tests using isolated accounts; no sales ingestion required."""
from contextlib import closing
import hashlib
import time

import pytest
from fastapi.testclient import TestClient

from app import auth, config, rbac, widget, widget_tokens
from app.api import app


@pytest.fixture
def session(tmp_path, monkeypatch):
    import duckdb
    db_file = tmp_path / "sr.duckdb"
    duckdb.connect(str(db_file)).close()
    monkeypatch.setattr(config, "DATA_DIR", tmp_path)
    monkeypatch.setattr(config, "DB_PATH", db_file)
    monkeypatch.setenv("SR_AUTH_USER", "admin")
    monkeypatch.setenv("SR_AUTH_PASS_HASH", auth.hash_password("widget-password"))
    monkeypatch.setenv("SR_AUTH_SECRET", "widget-test-secret-12345678901234567890")
    client = TestClient(app, base_url="https://testserver")
    sid = rbac.start_session(auth.username(), "تست", "127.0.0.1")
    client.cookies.set(auth.COOKIE, auth.make_token(auth.username(), sid=sid))
    monkeypatch.setattr(widget, "_pulse", lambda *args: {"available": True})
    # The widget is paused in production; these tests guard its logic, so they run with it enabled.
    monkeypatch.setattr(widget, "WIDGET_ENABLED", True)
    return client


def test_widget_token_scope_rotation_revocation_and_hash(session):
    result = session.post("/api/mobile/widget-token")
    assert result.status_code == 200
    token = result.json()["token"]
    headers = {"Authorization": "Bearer " + token}
    anon = TestClient(app, base_url="https://testserver")
    assert anon.get("/api/mobile/widget-pulse", headers=headers).status_code == 200
    for method, path in (("GET", "/api/auth/me"), ("POST", "/api/mobile/widget-token"),
                         ("DELETE", "/api/mobile/widget-token"), ("GET", "/api/overview")):
        assert anon.request(method, path, headers=headers).status_code == 403
    with closing(rbac.connect()) as con:
        row = con.execute("SELECT * FROM widget_tokens").fetchone()
        assert row["digest"] == hashlib.sha256(token.encode()).hexdigest()
        assert row["last_used_at"] is not None
    new = session.post("/api/mobile/widget-token").json()["token"]
    assert anon.get("/api/mobile/widget-pulse", headers=headers).status_code == 401
    headers["Authorization"] = "Bearer " + new
    assert session.delete("/api/mobile/widget-token").status_code == 200
    assert anon.get("/api/mobile/widget-pulse", headers=headers).status_code == 401


def test_widget_token_expiry(session):
    token = session.post("/api/mobile/widget-token").json()["token"]
    with closing(rbac.connect()) as con:
        con.execute("UPDATE widget_tokens SET expires_at=?", (time.time() - 1,))
    assert widget_tokens.resolve(token) is None


def test_widget_token_tracks_account_version_and_ownership(session):
    role = session.post('/api/admin/roles', json={
        'name': 'Widget manager', 'pages': ['overview'], 'cores': ['kg'], 'scope_mode': 'all', 'passkey_policy': 'off',
    }).json()['id']
    result = session.post('/api/admin/users', json={
        'username': 'widget.manager', 'password': 'widget-password', 'role_id': role,
    })
    assert result.status_code == 201
    manager = TestClient(session.app, base_url='https://testserver')
    assert manager.post('/api/auth/login', json={
        'username': 'widget.manager', 'password': 'widget-password',
    }).status_code == 200
    token = manager.post('/api/mobile/widget-token').json()['token']
    p = widget_tokens.resolve(token)
    assert p.user == 'widget.manager'
    assert p.pages == ('overview',)
    # Revoking another account's widget must leave this account untouched.
    session.delete('/api/mobile/widget-token')
    assert widget_tokens.resolve(token) is not None
    rbac.revoke_sessions('widget.manager')
    assert widget_tokens.resolve(token) is None


def test_freshness_unknown_and_old_sync(monkeypatch):
    monkeypatch.setattr(widget.bi_sync_service, 'read_status', lambda: {})
    assert widget._freshness()['freshness'] == 'unknown'
    monkeypatch.setattr(widget.bi_sync_service, 'read_status', lambda: {
        'last_successful_sync': '2020-01-01T00:00:00Z',
    })
    assert widget._freshness()['freshness'] == 'stale'


def test_unlinked_club_account_never_gets_executive_data(monkeypatch):
    monkeypatch.setattr(widget, "_visitor_link", lambda user: None)
    ctx = rbac.CURRENT.set(rbac.Principal("visitor", "club", False, ("club_visitor",), ("kg",)))
    try:
        result = widget._pulse()
        assert result["available"] is False
        assert "net_rial_vat" not in result
    finally:
        rbac.CURRENT.reset(ctx)


def test_basket_uses_achieved_groups_and_shared_plan_order(monkeypatch):
    monkeypatch.setattr(widget, "_visitor_link", lambda user: "11")
    monkeypatch.setattr(widget.club, "_plans", lambda kind: [
        {"id": 1, "plan_type": "ladder", "active": True, "start_key": 14000101, "end_key": 14000131},
        {"id": 2, "plan_type": "ladder", "active": True, "start_key": 14000101, "end_key": 14991229}])
    monkeypatch.setattr(widget.club_ladder_report, "scorecard", lambda plan, code, month: {
        "kpis": [{"metric": "basket", "actual": 9999, "target": 9000, "ratio": 2,
                  "ladder": [[0, 0], [5, 100]]}]})
    ctx = rbac.CURRENT.set(rbac.superadmin())
    try:
        result = widget._pulse()
        assert result["plan_id"] == 2
        assert result["basket"] == {"achieved_groups": 2, "target_groups": 5, "progress_pct": 40}
        assert result["rings"]["basket"] == 40
    finally:
        rbac.CURRENT.reset(ctx)

def test_widget_is_for_managers_only(session):
    """A viewer with no `overview` page gets no widget token; a scoped manager does."""
    viewer_role = session.post('/api/admin/roles', json={
        'name': 'Plain viewer', 'pages': ['tickets'], 'cores': ['kg'], 'scope_mode': 'all', 'passkey_policy': 'off',
    }).json()['id']
    session.post('/api/admin/users', json={
        'username': 'plain.viewer', 'password': 'widget-password', 'role_id': viewer_role,
    })
    viewer = TestClient(session.app, base_url='https://testserver')
    assert viewer.post('/api/auth/login', json={
        'username': 'plain.viewer', 'password': 'widget-password',
    }).status_code == 200
    assert viewer.post('/api/mobile/widget-token').status_code == 403


def test_office_scope_limits_rows_to_the_assigned_office():
    """Office scope matches on branch+office, so a Tehran-غرب manager never sees another branch's غرب."""
    from app.rbac import Principal
    p = Principal('office.manager', 'branch manager', False, ('overview',), ('kg',), 'office',
                  offices=('شعبه تهران|غرب',))
    ctx = rbac.CURRENT.set(p)
    try:
        clause, args = rbac.scope_clause()
    finally:
        rbac.CURRENT.reset(ctx)
    assert 'branch=?' in clause and 'account_class=?' in clause
    assert args == ['شعبه تهران', 'غرب']
    # A second office in the same branch adds a second OR group.
    p2 = Principal('m2', 'r', False, ('overview',), ('kg',), 'office', offices=('شعبه تهران|غرب', 'شعبه تهران|شرق'))
    ctx = rbac.CURRENT.set(p2)
    try:
        clause2, args2 = rbac.scope_clause()
    finally:
        rbac.CURRENT.reset(ctx)
    assert clause2.count(' OR ') == 1
    assert args2 == ['شعبه تهران', 'غرب', 'شعبه تهران', 'شرق']
    # An office user with nothing assigned sees no rows rather than everything.
    p3 = Principal('m3', 'r', False, ('overview',), ('kg',), 'office', offices=())
    ctx = rbac.CURRENT.set(p3)
    try:
        assert rbac.scope_clause() == (' AND 1=0', [])
    finally:
        rbac.CURRENT.reset(ctx)


def test_admin_revoke_does_not_deadlock(session):
    """Revoking a token inside the admin transaction must not take the global write lock a second time.

    `rbac.write_lock` is a plain Lock, so nesting it blocks forever — and because every authenticated request touches
    the sessions table under that lock, one such call froze the whole dashboard for every user.
    """
    import threading
    from app.admin import _Tx
    token = session.post("/api/mobile/widget-token").json()["token"]
    token_id = widget_tokens.listing()["tokens"][0]["id"]
    done = []

    def worker():
        with _Tx() as con:
            owner = widget_tokens.revoke_digest(token_id, con=con)
        done.append(owner)

    thread = threading.Thread(target=worker, daemon=True)
    thread.start()
    thread.join(timeout=10)
    assert done == [auth.username()], "revoking inside the admin transaction deadlocked"
    assert widget_tokens.resolve(token) is None


def test_widget_pulse_builds_the_report_once(monkeypatch):
    """The default report is already grouped by branch, so the podium reuses it instead of scanning the month twice."""
    calls = []

    def fake_build_report(core, month=None, by="branch", filters=None, **kwargs):
        calls.append(by)
        return {"available": True, "by": by, "summary": {"actual_rial": 1, "target_rial": 2, "achieved_pct": 0.5,
                "projected_rial": 3},
                "month": "140508", "jalali_month": "1405/08", "as_of": None, "months": [], "filters": {},
                "active_customers_count": 1, "working_days": 30, "elapsed_working_days": 10,
                "rows": [{"label": "شعبه تهران", "actual_rial": 100, "achieved_pct": 0.9, "synthetic": False}]}

    from app import target
    monkeypatch.setattr(target, "build_report", fake_build_report)
    monkeypatch.setattr(target, "_filters", lambda request: {})
    ctx = rbac.CURRENT.set(rbac.superadmin())
    try:
        result = widget._pulse()
    finally:
        rbac.CURRENT.reset(ctx)
    assert calls == ["branch"], f"build_report called {len(calls)} times: {calls}"
    assert result["top_branches"][0]["name"] == "شعبه تهران"


def test_widget_paused_blocks_token_issuing(session, monkeypatch):
    monkeypatch.setattr(widget, "WIDGET_ENABLED", False)
    assert session.post("/api/mobile/widget-token").status_code == 503
