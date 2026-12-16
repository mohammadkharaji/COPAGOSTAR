"""Tests for self-service email password reset with automatic login lockout recovery."""
from __future__ import annotations

import inspect
import re
from contextlib import closing

import pytest
from fastapi.testclient import TestClient
from test_api import TEST_PASSWORD, build_client, make_row

from app import api, login_alerts, password_reset, rbac

S = "SRSalesProcedure1405"


def _sales():
    return {
        "sr_kg_140507": [
            make_row(S, "1", "A", "1000", "10", vcode="11", vname="علی رضایی", branch="شعبه تهران", sup="سرپرست ۱"),
        ]
    }


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.delenv("SR_REDIS_URL", raising=False)
    monkeypatch.setenv("SR_WEBAUTHN_RP_ID", "copadash.amadehlaziz.com")
    monkeypatch.setenv("SR_WEBAUTHN_ORIGINS", "https://copadash.amadehlaziz.com")
    c = build_client(tmp_path, monkeypatch, _sales())
    return c


def _mkrole(c, name="نقش بازیابی", *, passkey_policy="off"):
    r = c.post(
        "/api/admin/roles",
        json={
            "name": name,
            "pages": ["overview"],
            "cores": ["kg"],
            "scope_mode": "all",
            "passkey_policy": passkey_policy,
        },
    )
    assert r.status_code == 201, r.text
    return r.json()["id"]


def _mkuser(c, username, role_id, *, display_name="کاربر تست", email="user@amadehlaziz.com", is_active=True):
    payload = {
        "username": username,
        "password": TEST_PASSWORD,
        "display_name": display_name,
        "email": email,
        "role_id": role_id,
        "is_active": is_active,
    }
    r = c.post("/api/admin/users", json=payload)
    assert r.status_code == 201, r.text
    return r.json()


def test_migration_v13_and_pg_registry(client):
    assert "password_reset_tokens" in rbac._SERIAL_TABLES
    src = inspect.getsource(rbac.migrate_sqlite_to_pg)
    assert '"password_reset_tokens"' in src

    with closing(rbac.connect(create=True)) as con:
        v13 = con.execute("SELECT version FROM schema_migrations WHERE version=13").fetchone()
        assert v13 is not None
        cols = rbac.table_columns(con, "password_reset_tokens")
        assert {"id", "user_id", "token_hash", "ip", "created_at", "expires_at", "used_at"}.issubset(cols)


def test_lockout_recovery_full_flow(client, monkeypatch):
    role_id = _mkrole(client, "نقش بدون دو مرحله‌ای", passkey_policy="off")
    user = _mkuser(client, "locked.user", role_id, display_name="مهدی احمدی", email="mehdi@amadehlaziz.com")

    # Establish an existing session first so we can verify token_version bump revokes it.
    old_session = TestClient(api.app, base_url="https://testserver")
    r_init = old_session.post("/api/auth/login", json={"username": "locked.user", "password": TEST_PASSWORD})
    assert r_init.status_code == 200, r_init.text
    assert old_session.get("/api/auth/me").status_code == 200

    with closing(rbac.connect(create=True)) as con:
        tv_before = int(con.execute("SELECT token_version FROM users WHERE id=?", (user["id"],)).fetchone()["token_version"])

    # Lock out this IP with 5 wrong password attempts.
    anon = TestClient(api.app, base_url="https://testserver")
    monkeypatch.setattr(api.time, "sleep", lambda _s: None)
    for _ in range(5):
        r_bad = anon.post("/api/auth/login", json={"username": "locked.user", "password": "WrongPassword99!"})
        assert r_bad.status_code == 401

    r_locked = anon.post("/api/auth/login", json={"username": "locked.user", "password": TEST_PASSWORD})
    assert r_locked.status_code == 429

    # Even while locked out on login, password-reset request MUST succeed and email a link.
    sent: list[dict] = []

    def fake_send(recipients, subject, plain, html_body):
        sent.append({"recipients": recipients, "subject": subject, "plain": plain, "html": html_body})

    monkeypatch.setattr(login_alerts, "send_custom_email", fake_send)

    r_req = anon.post("/api/auth/password-reset/request", json={"username": "locked.user"})
    assert r_req.status_code == 200, r_req.text
    assert r_req.json()["ok"] is True
    assert len(sent) == 1
    assert sent[0]["recipients"] == ["mehdi@amadehlaziz.com"]

    m = re.search(r"https://copadash\.amadehlaziz\.com/\?password_reset=([A-Za-z0-9_-]+)", sent[0]["plain"])
    assert m is not None, sent[0]["plain"]
    raw_token = m.group(1)
    assert raw_token in sent[0]["html"]

    # Raw token must NEVER appear in audit_log.
    with closing(rbac.connect(create=True)) as con:
        audit_rows = con.execute("SELECT detail FROM audit_log WHERE action='password.reset.request'").fetchall()
        assert len(audit_rows) == 1
        assert raw_token not in str(audit_rows[0]["detail"])

    # Status check returns valid account info without consuming token.
    r_stat = anon.post("/api/auth/password-reset/status", json={"token": raw_token})
    assert r_stat.status_code == 200, r_stat.text
    stat_data = r_stat.json()
    assert stat_data["valid"] is True
    assert stat_data["username"] == "locked.user"
    assert stat_data["display_name"] == "مهدی احمدی"

    # Too-short password rejected with 400 (token remains valid).
    r_short = anon.post("/api/auth/password-reset/confirm", json={"token": raw_token, "new_password": "short"})
    assert r_short.status_code == 400

    # Confirm with valid new password succeeds, bumps token_version, clears lockout.
    new_pw = "BrandNewPass!2026"
    r_conf = anon.post("/api/auth/password-reset/confirm", json={"token": raw_token, "new_password": new_pw})
    assert r_conf.status_code == 200, r_conf.text
    assert r_conf.json()["ok"] is True

    # Replay MUST fail with 410.
    r_replay = anon.post("/api/auth/password-reset/confirm", json={"token": raw_token, "new_password": "AnotherPass!2026"})
    assert r_replay.status_code == 410
    r_stat_after = anon.post("/api/auth/password-reset/status", json={"token": raw_token})
    assert r_stat_after.status_code == 410

    # token_version bumped and old session revoked.
    with closing(rbac.connect(create=True)) as con:
        tv_after = int(con.execute("SELECT token_version FROM users WHERE id=?", (user["id"],)).fetchone()["token_version"])
        assert tv_after == tv_before + 1
    assert old_session.get("/api/auth/me").status_code == 401

    # Login with new password succeeds IMMEDIATELY (lockout cleared!).
    r_login_new = anon.post("/api/auth/login", json={"username": "locked.user", "password": new_pw})
    assert r_login_new.status_code == 200, r_login_new.text
    assert r_login_new.json()["ok"] is True


def test_uniform_response_no_user_enumeration(client, monkeypatch):
    role_id = _mkrole(client, "نقش عادی")
    _mkuser(client, "inactive.user", role_id, email="inactive@amadehlaziz.com", is_active=False)
    _mkuser(client, "noemail.user", role_id, email="")

    sent: list[dict] = []
    monkeypatch.setattr(login_alerts, "send_custom_email", lambda *a, **kw: sent.append({"a": a}))

    anon = TestClient(api.app, base_url="https://testserver")
    responses = []
    for uname in ("nonexistent.user", "inactive.user", "noemail.user", "admin"):
        r = anon.post("/api/auth/password-reset/request", json={"username": uname})
        assert r.status_code == 200, r.text
        responses.append(r.json())

    assert len(sent) == 0
    assert all(res == responses[0] for res in responses)
    assert responses[0]["ok"] is True

    # 5th request from same IP hits separate _reset_limiter (limit=4) -> 429.
    r_5th = anon.post("/api/auth/password-reset/request", json={"username": "nonexistent.user"})
    assert r_5th.status_code == 429


def test_email_delivery_failure_invalidates_token(client, monkeypatch):
    role_id = _mkrole(client, "نقش خطای ایمیل")
    user = _mkuser(client, "mailfail.user", role_id, email="fail@amadehlaziz.com")

    def boom(*_args, **_kwargs):
        raise RuntimeError("SMTP unreachable")

    monkeypatch.setattr(login_alerts, "send_custom_email", boom)

    anon = TestClient(api.app, base_url="https://testserver")
    r = anon.post("/api/auth/password-reset/request", json={"username": "mailfail.user"})
    assert r.status_code == 200
    assert r.json()["ok"] is True

    with closing(rbac.connect(create=True)) as con:
        rows = con.execute("SELECT used_at FROM password_reset_tokens WHERE user_id=?", (user["id"],)).fetchall()
        assert len(rows) == 1
        assert rows[0]["used_at"] is not None


def test_delete_user_cleans_up_password_reset_tokens(client, monkeypatch):
    role_id = _mkrole(client, "نقش حذف کاربر")
    user = _mkuser(client, "delete.me", role_id, email="delete.me@amadehlaziz.com")
    monkeypatch.setattr(login_alerts, "send_custom_email", lambda *_a, **_kw: None)

    anon = TestClient(api.app, base_url="https://testserver")
    assert anon.post("/api/auth/password-reset/request", json={"username": "delete.me"}).status_code == 200

    with closing(rbac.connect(create=True)) as con:
        before = con.execute("SELECT COUNT(*) FROM password_reset_tokens WHERE user_id=?", (user["id"],)).fetchone()[0]
        assert before == 1

    r_del = client.delete(f"/api/admin/users/{user['id']}")
    assert r_del.status_code == 200, r_del.text

    with closing(rbac.connect(create=True)) as con:
        after = con.execute("SELECT COUNT(*) FROM password_reset_tokens WHERE user_id=?", (user["id"],)).fetchone()[0]
        assert after == 0
