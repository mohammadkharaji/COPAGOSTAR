"""Comprehensive security & integration tests for WebAuthn/Passkey, QR enrollment, policy, and emergency Admin OTP."""
from __future__ import annotations

import hashlib
import inspect
import json
import sqlite3
from contextlib import closing
from datetime import datetime, timedelta
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from test_api import TEST_PASSWORD, build_client, make_row
from webauthn.helpers import bytes_to_base64url

from app import api, login_alerts, passkey, query_helpers, rbac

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
    passkey.clear_memory_challenges()
    c = build_client(tmp_path, monkeypatch, _sales())
    passkey.clear_memory_challenges()
    return c


def _mkrole(c, name, *, mode="all", pages=("overview",), passkey_policy="optional"):
    r = c.post(
        "/api/admin/roles",
        json={
            "name": name,
            "pages": list(pages),
            "cores": ["kg"],
            "scope_mode": mode,
            "passkey_policy": passkey_policy,
        },
    )
    assert r.status_code == 201, r.text
    return r.json()["id"]


def _mkuser(c, username, role_id, *, display_name="مدیر تست", email=""):
    payload = {
        "username": username,
        "password": TEST_PASSWORD,
        "display_name": display_name,
        "role_id": role_id,
    }
    if email:
        payload["email"] = email
    r = c.post("/api/admin/users", json=payload)
    assert r.status_code == 201, r.text
    return r.json()


def _login(app, username, password=TEST_PASSWORD, *, admin_client=None, user_id=None) -> TestClient:
    if admin_client is not None and user_id is not None:
        assert admin_client.post(f"/api/admin/passkeys/users/{user_id}/bypass", json={"hours": 1}).status_code == 200
    c2 = TestClient(app, base_url="https://testserver")
    r = c2.post("/api/auth/login", json={"username": username, "password": password})
    assert r.status_code == 200, r.text
    if admin_client is not None and user_id is not None:
        assert admin_client.post(f"/api/admin/passkeys/users/{user_id}/bypass", json={"hours": 0}).status_code == 200
    return c2


def _seed_dummy_face(user_id: int) -> None:
    with closing(rbac.connect(create=True)) as con:
        con.execute(
            "INSERT INTO user_faces(user_id, embedding_b64, label, created_at) VALUES (?,?,?,?)",
            (user_id, "AAAA", "چهره تست", rbac.now_iso()),
        )
        con.commit()


def _mock_reg_verified(cred_id_bytes=b"cred-id-0001", pub_key_bytes=b"pub-key-bytes-0001", sign_count=0, backed_up=True):
    return SimpleNamespace(
        credential_id=cred_id_bytes,
        credential_public_key=pub_key_bytes,
        sign_count=sign_count,
        aaguid="00000000-0000-0000-0000-000000000001",
        credential_backed_up=backed_up,
    )


def _mock_auth_verified(new_sign_count=0, backed_up=True):
    return SimpleNamespace(
        new_sign_count=new_sign_count,
        credential_backed_up=backed_up,
    )


def _register_passkey_via_self_api(monkeypatch, user_client: TestClient, *, cred_id=b"cred-id-0001", sign_count=0, label="آیفون مدیر"):
    opt_r = user_client.post("/api/profile/passkeys/register/options")
    assert opt_r.status_code == 200, opt_r.text
    opt_data = opt_r.json()
    assert opt_data["options"]["authenticatorSelection"]["userVerification"] == "required"

    monkeypatch.setattr(
        passkey.webauthn,
        "verify_registration_response",
        lambda **kwargs: _mock_reg_verified(cred_id_bytes=cred_id, sign_count=sign_count),
    )
    cred_b64 = bytes_to_base64url(cred_id)
    ver_r = user_client.post(
        "/api/profile/passkeys/register/verify",
        json={
            "challenge_id": opt_data["challenge_id"],
            "credential": {
                "id": cred_b64,
                "rawId": cred_b64,
                "type": "public-key",
                "response": {"transports": ["hybrid", "internal"]},
            },
            "label": label,
        },
    )
    assert ver_r.status_code == 200, ver_r.text
    return cred_b64, ver_r.json()["passkey"]


# ---------- 1. Migration v7, PG SQL Translation, _SERIAL_TABLES & migrate_sqlite_to_pg ----------

def test_migration_v7_schema_serial_tables_and_pg_translation(tmp_path, monkeypatch):
    data_dir = tmp_path / "data"
    data_dir.mkdir()
    path = data_dir / "accounts.sqlite"

    # Build a pre-v7 SQLite DB (v6 already applied, no passkey columns/tables yet)
    with closing(sqlite3.connect(path)) as con:
        con.executescript(
            """
            CREATE TABLE roles(
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE COLLATE NOCASE,
                description TEXT NOT NULL DEFAULT '',
                pages TEXT NOT NULL DEFAULT '[]',
                cores TEXT NOT NULL DEFAULT '[]',
                branches TEXT NOT NULL DEFAULT '[]',
                is_admin INTEGER NOT NULL DEFAULT 0,
                scope_mode TEXT NOT NULL DEFAULT 'all',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL);
            CREATE TABLE users(
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL UNIQUE COLLATE NOCASE,
                display_name TEXT NOT NULL DEFAULT '',
                password_hash TEXT NOT NULL,
                role_id INTEGER NOT NULL REFERENCES roles(id),
                is_active INTEGER NOT NULL DEFAULT 1,
                token_version INTEGER NOT NULL DEFAULT 0,
                branches TEXT NOT NULL DEFAULT '[]',
                supervisors TEXT NOT NULL DEFAULT '[]',
                trade_supervisors TEXT NOT NULL DEFAULT '[]',
                business_managers TEXT NOT NULL DEFAULT '[]',
                ip_exempt INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                last_login_at TEXT);
            CREATE TABLE schema_migrations(version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
            INSERT INTO schema_migrations(version, applied_at) VALUES (6, '2026-01-01T00:00:00');
            INSERT INTO roles(name, pages, cores, is_admin, scope_mode, created_at, updated_at)
                VALUES ('مدیر شعبه', '["overview"]', '["kg"]', 0, 'branch', 't', 't');
            INSERT INTO roles(name, pages, cores, is_admin, scope_mode, created_at, updated_at)
                VALUES ('مدیر سامانه', '["overview"]', '["kg","ch"]', 1, 'all', 't', 't');
            INSERT INTO roles(name, pages, cores, is_admin, scope_mode, created_at, updated_at)
                VALUES ('CustomerClub', '["club_b2b"]', '["kg"]', 0, 'all', 't', 't');
            """
        )
        con.commit()

    monkeypatch.setenv("SR_DATA_DIR", str(data_dir))
    import importlib
    from app import config as _cfg
    importlib.reload(_cfg)
    importlib.reload(rbac)

    # First migration run
    rbac.ensure_store()
    # Idempotency: clearing _ready and running again succeeds cleanly
    rbac._ready.clear()
    rbac.ensure_store()

    with closing(sqlite3.connect(path)) as con:
        con.row_factory = sqlite3.Row
        tables = {r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()}
        assert {"user_passkeys", "passkey_enroll_tokens", "passkey_otp_requests"}.issubset(tables)
        migs = {r[0] for r in con.execute("SELECT version FROM schema_migrations").fetchall()}
        assert 7 in migs
        assert 15 in migs
        user_cols = {r[1] for r in con.execute("PRAGMA table_info(users)").fetchall()}
        assert "passkey_bypass_until" in user_cols
        role_rows = {r["name"]: r["passkey_policy"] for r in con.execute("SELECT name, passkey_policy FROM roles").fetchall()}
        assert role_rows["مدیر شعبه"] == "required"
        assert role_rows["مدیر سامانه"] == "required"
        assert role_rows["CustomerClub"] == "required"

    # PG SQL translation: zero BLOB in schema DDL and SERIAL PRIMARY KEY translated
    pg_ddl = rbac._translate_sql(rbac.SCHEMA)
    assert "BLOB" not in pg_ddl.upper()
    assert "INTEGER PRIMARY KEY AUTOINCREMENT" not in pg_ddl
    assert "SERIAL PRIMARY KEY" in pg_ddl

    # All 3 new tables registered in _SERIAL_TABLES and migrate_sqlite_to_pg()
    for tbl in ("user_passkeys", "passkey_enroll_tokens", "passkey_otp_requests"):
        assert tbl in rbac._SERIAL_TABLES
        assert tbl in inspect.getsource(rbac.migrate_sqlite_to_pg)


# ---------- 2. Default Role Policies & Mandatory Face Auth Enforcement ----------

def test_default_roles_all_require_mandatory_face_auth(client):
    r = client.post("/api/admin/roles/defaults")
    assert r.status_code == 200
    roles = {row["name"]: row for row in client.get("/api/admin/roles").json()}
    for name in ("CustomerClub", "Sales Power Club", "دستیار VIP", "مدیرعامل", "مدیر شعبه", "سرپرست شعبه"):
        assert roles[name]["passkey_policy"] == "required", f"role {name} must require face auth"

    # Attempting to create or downgrade a role to 'off' or 'optional' still enforces 'required'
    r_try = client.post(
        "/api/admin/roles",
        json={
            "name": "نقش تست اجباری",
            "pages": ["overview"],
            "cores": ["kg"],
            "scope_mode": "all",
            "is_admin": False,
            "passkey_policy": "off",
        },
    )
    assert r_try.status_code == 201, r_try.text
    assert r_try.json()["passkey_policy"] == "required"

    # Even a CustomerClub user is gated by 2FA on password login (no session cookie without face auth)
    club_user = _mkuser(client, "club.member", roles["CustomerClub"]["id"])
    anon = TestClient(client.app, base_url="https://testserver")
    r_login = anon.post("/api/auth/login", json={"username": "club.member", "password": TEST_PASSWORD})
    assert r_login.status_code == 200, r_login.text
    body = r_login.json()
    assert body["mfa_required"] is True
    assert body["first_time_enrollment"] is True
    assert body["passkey_policy"] == "required"
    assert not anon.cookies.get("sr_session")
    assert club_user["id"] > 0
    assert client.get("/api/admin/passkeys/otp-requests").json()["requests"] == []


# ---------- 3. Registration, Authentication, Replay, Sign Count, Mid-Flow Deactivation, Redis GETDEL ----------

def test_webauthn_register_login_replay_sign_count_and_audit(client, monkeypatch):
    role_id = _mkrole(client, "مدیر فروش تست", pages=("overview",), passkey_policy="optional")
    user = _mkuser(client, "mgr.face", role_id, display_name="مدیر چهره")
    with closing(rbac.connect()) as con:
        con.execute("INSERT INTO user_faces(user_id, embedding_b64, label, created_at) VALUES (?,?,?,?)", (user["id"], "AAAA", "seed-face", rbac.now_iso()))
        con.commit()
    c_mgr = _login(client.app, "mgr.face", admin_client=client, user_id=user["id"])

    cred_b64, pk = _register_passkey_via_self_api(monkeypatch, c_mgr, cred_id=b"cred-mgr-001", sign_count=0, label="آیفون ۱۵")
    assert pk["credential_id"] == cred_b64
    assert pk["label"] == "آیفون ۱۵"

    # Verify desktop options include hybrid hint and UV=required
    anon = TestClient(client.app, base_url="https://testserver")
    opt_r = anon.post("/api/auth/passkey/login/options", json={"username": "mgr.face"})
    assert opt_r.status_code == 200, opt_r.text
    opt_json = opt_r.json()
    assert opt_json["options"]["userVerification"] == "required"
    assert "hybrid" in opt_json["options"]["hints"]

    # Mobile UA includes client-device hint
    mob = TestClient(
        client.app,
        base_url="https://testserver",
        headers={"user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)"},
    )
    mob_opt = mob.post("/api/auth/passkey/login/options", json={"username": "mgr.face"})
    assert mob_opt.status_code == 200
    assert "client-device" in mob_opt.json()["options"]["hints"]

    # Synced passkey 0 -> 0 succeeds, updates last_login_at, emits audit_log & login_alerts
    email_events = []
    monkeypatch.setattr(login_alerts, "maybe_send_email_alert", lambda ev: email_events.append(ev))
    monkeypatch.setattr(
        passkey.webauthn,
        "verify_authentication_response",
        lambda **kwargs: _mock_auth_verified(new_sign_count=0),
    )

    ver_r = anon.post(
        "/api/auth/passkey/login/verify",
        json={
            "challenge_id": opt_json["challenge_id"],
            "credential": {"id": cred_b64, "rawId": cred_b64, "type": "public-key", "response": {}},
            "domain": "copadash.amadehlaziz.com",
        },
    )
    assert ver_r.status_code == 200, ver_r.text
    assert "sr_session" in ver_r.cookies
    assert "sr_device" in ver_r.cookies
    assert anon.get("/api/auth/me").status_code == 200
    assert len(email_events) >= 1

    # Check users.last_login_at updated and audit_log has auth_method="passkey"
    with closing(rbac.connect()) as con:
        u_row = con.execute("SELECT last_login_at FROM users WHERE id=?", (user["id"],)).fetchone()
        assert u_row["last_login_at"] is not None
    audits = client.get("/api/admin/audit", params={"actor": "mgr.face", "action": "login"}).json()["rows"]
    assert any(row["detail"].get("auth_method") == "passkey" for row in audits)

    # Challenge single-use replay rejection
    replay_r = anon.post(
        "/api/auth/passkey/login/verify",
        json={
            "challenge_id": opt_json["challenge_id"],
            "credential": {"id": cred_b64, "rawId": cred_b64, "type": "public-key", "response": {}},
        },
    )
    assert replay_r.status_code == 400

    # Sign count increment (0 -> 5) succeeds, then rollback (5 -> 3) is rejected & audited as clone_suspected
    opt2 = anon.post("/api/auth/passkey/login/options", json={"username": "mgr.face"}).json()
    monkeypatch.setattr(
        passkey.webauthn,
        "verify_authentication_response",
        lambda **kwargs: _mock_auth_verified(new_sign_count=5),
    )
    assert anon.post(
        "/api/auth/passkey/login/verify",
        json={"challenge_id": opt2["challenge_id"], "credential": {"id": cred_b64}},
    ).status_code == 200

    opt3 = anon.post("/api/auth/passkey/login/options", json={"username": "mgr.face"}).json()
    monkeypatch.setattr(
        passkey.webauthn,
        "verify_authentication_response",
        lambda **kwargs: _mock_auth_verified(new_sign_count=3),
    )
    rollback_r = anon.post(
        "/api/auth/passkey/login/verify",
        json={"challenge_id": opt3["challenge_id"], "credential": {"id": cred_b64}},
    )
    assert rollback_r.status_code == 401
    clone_audits = client.get("/api/admin/audit", params={"action": "passkey.clone_suspected"}).json()["rows"]
    assert len(clone_audits) >= 1


def test_inactive_user_blocked_on_begin_and_mid_flow_finish(client, monkeypatch):
    role_id = _mkrole(client, "مدیر تست غیرفعال", passkey_policy="optional")
    user = _mkuser(client, "mgr.deact", role_id)
    with closing(rbac.connect()) as con:
        con.execute("INSERT INTO user_faces(user_id, embedding_b64, label, created_at) VALUES (?,?,?,?)", (user["id"], "AAAA", "seed-deact", rbac.now_iso()))
        con.commit()
    c_mgr = _login(client.app, "mgr.deact", admin_client=client, user_id=user["id"])
    cred_b64, _ = _register_passkey_via_self_api(monkeypatch, c_mgr, cred_id=b"cred-deact-1")

    # Start authentication while active
    anon = TestClient(client.app, base_url="https://testserver")
    opt = anon.post("/api/auth/passkey/login/options", json={"username": "mgr.deact"}).json()

    # Deactivate user mid-flow (between begin and finish)
    assert client.post(f"/api/admin/users/{user['id']}/deactivate").status_code == 200

    # Finish authentication must reject with 403
    monkeypatch.setattr(
        passkey.webauthn,
        "verify_authentication_response",
        lambda **kwargs: _mock_auth_verified(new_sign_count=0),
    )
    fin_r = anon.post(
        "/api/auth/passkey/login/verify",
        json={"challenge_id": opt["challenge_id"], "credential": {"id": cred_b64}},
    )
    assert fin_r.status_code == 403

    # Subsequent begin_authentication returns uniform 400 error
    r_begin = anon.post("/api/auth/passkey/login/options", json={"username": "mgr.deact"})
    assert r_begin.status_code == 400
    assert r_begin.json()["detail"] == passkey.UNIFORM_LOGIN_ERROR


def test_redis_challenge_store_uses_set_and_atomic_getdel(client, monkeypatch):
    store: dict[str, bytes] = {}
    calls: list[tuple[str, str]] = []

    class FakeRedis:
        def set(self, key, val, ex=None):
            calls.append(("set", key))
            store[key] = val
            assert ex == passkey.CHALLENGE_TTL_SECONDS

        def getdel(self, key):
            calls.append(("getdel", key))
            return store.pop(key, None)

    monkeypatch.setattr(query_helpers, "_redis_client", lambda: FakeRedis())

    cid = passkey._save_challenge({"challenge": "abc", "kind": "auth", "user_id": 1})
    assert calls[0][0] == "set"
    first = passkey._consume_challenge(cid)
    assert first is not None and first["challenge"] == "abc"
    assert calls[1][0] == "getdel"
    # Second consume returns None (single-use)
    assert passkey._consume_challenge(cid) is None


# ---------- 4. Enrollment QR Token Lifecycle ----------

def test_enroll_qr_token_hashed_single_use_and_expiry(client, monkeypatch):
    role_id = _mkrole(client, "مدیر ثبت QR", passkey_policy="optional")
    user = _mkuser(client, "mgr.qr", role_id, display_name="مدیر موبایل")

    tok_r = client.post(f"/api/admin/passkeys/users/{user['id']}/enroll-token", json={"ttl_seconds": 300})
    assert tok_r.status_code == 200, tok_r.text
    raw_token = tok_r.json()["token"]
    assert f"?passkey_enroll={raw_token}" in tok_r.json()["enroll_url"]

    # DB stores SHA-256 hash only (never plaintext)
    expected_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
    with closing(rbac.connect()) as con:
        row = con.execute("SELECT token_hash, used_at FROM passkey_enroll_tokens WHERE user_id=?", (user["id"],)).fetchone()
        assert row["token_hash"] == expected_hash
        assert row["token_hash"] != raw_token
        assert row["used_at"] is None

    # Validate status via POST JSON body
    anon = TestClient(client.app, base_url="https://testserver")
    st_r = anon.post("/api/auth/passkey/enroll/status", json={"token": raw_token})
    assert st_r.status_code == 200
    assert st_r.json()["valid"] is True
    assert st_r.json()["username"] == "mgr.qr"

    # Complete registration via enroll/options + enroll/verify
    opt_r = anon.post("/api/auth/passkey/enroll/options", json={"token": raw_token})
    assert opt_r.status_code == 200
    cred_id = b"cred-qr-phone-1"
    cred_b64 = bytes_to_base64url(cred_id)
    monkeypatch.setattr(
        passkey.webauthn,
        "verify_registration_response",
        lambda **kwargs: _mock_reg_verified(cred_id_bytes=cred_id),
    )
    ver_r = anon.post(
        "/api/auth/passkey/enroll/verify",
        json={
            "token": raw_token,
            "challenge_id": opt_r.json()["challenge_id"],
            "credential": {"id": cred_b64, "response": {"transports": ["hybrid"]}},
            "label": "آیفون QR",
        },
    )
    assert ver_r.status_code == 200, ver_r.text

    # Single-use: reusing token fails with 410 Gone
    assert anon.post("/api/auth/passkey/enroll/status", json={"token": raw_token}).status_code == 410

    # Expired token fails with 410 Gone
    tok2 = client.post(f"/api/admin/passkeys/users/{user['id']}/enroll-token").json()["token"]
    tok2_hash = hashlib.sha256(tok2.encode("utf-8")).hexdigest()
    past = (datetime.now() - timedelta(minutes=10)).isoformat(timespec="seconds")
    with closing(rbac.connect()) as con:
        con.execute("UPDATE passkey_enroll_tokens SET expires_at=? WHERE token_hash=?", (past, tok2_hash))
        con.commit()
    assert anon.post("/api/auth/passkey/enroll/status", json={"token": tok2}).status_code == 410

    # Inactive user token fails with 403
    tok3 = client.post(f"/api/admin/passkeys/users/{user['id']}/enroll-token").json()["token"]
    client.post(f"/api/admin/users/{user['id']}/deactivate")
    assert anon.post("/api/auth/passkey/enroll/status", json={"token": tok3}).status_code == 403


# ---------- 5. 2FA Step-1 Policy, Bypass & Superadmin Immunity ----------

def test_passkey_required_policy_bypass_and_superadmin_immunity(client, monkeypatch):
    role_id = _mkrole(client, "مدیر الزامی", passkey_policy="required")
    user = _mkuser(client, "mgr.req", role_id, email="Mgr.Req@AmadehLaziz.com")
    assert user["email"] == "mgr.req@amadehlaziz.com"

    # 1. With required policy and no bypass, Step-1 password login returns mfa_required=True without sr_session cookie
    c_mgr = TestClient(client.app, base_url="https://testserver")
    r0 = c_mgr.post("/api/auth/login", json={"username": "mgr.req", "password": TEST_PASSWORD})
    assert r0.status_code == 200, r0.text
    body0 = r0.json()
    assert body0["mfa_required"] is True
    assert body0["has_passkey"] is False
    assert body0["has_email"] is True
    assert body0["masked_email"] == "mg***q@amadehlaziz.com"
    assert "sr_session" not in r0.cookies

    # 2. Admin grants 24h bypass -> password login completes directly and issues session cookie
    bp = client.post(f"/api/admin/passkeys/users/{user['id']}/bypass", json={"hours": 24})
    assert bp.status_code == 200
    assert bp.json()["passkey_bypass_until"] is not None
    r_ok = c_mgr.post("/api/auth/login", json={"username": "mgr.req", "password": TEST_PASSWORD})
    assert r_ok.status_code == 200
    assert "sr_session" in r_ok.cookies
    assert r_ok.json().get("email") == "mgr.req@amadehlaziz.com"

    # Register 1 passkey while logged in under bypass
    _, pk = _register_passkey_via_self_api(monkeypatch, c_mgr, cred_id=b"cred-req-1")

    # User cannot delete their own last passkey when policy == 'required'
    assert c_mgr.delete(f"/api/profile/passkeys/{pk['id']}").status_code == 409

    # Clear bypass -> Step-1 password login returns mfa_required=True with has_passkey=True
    assert client.post(f"/api/admin/passkeys/users/{user['id']}/bypass", json={"hours": 0}).status_code == 200
    c_pw = TestClient(client.app, base_url="https://testserver")
    r_mfa = c_pw.post("/api/auth/login", json={"username": "mgr.req", "password": TEST_PASSWORD})
    assert r_mfa.status_code == 200
    assert r_mfa.json()["mfa_required"] is True
    assert r_mfa.json()["has_passkey"] is True
    assert "sr_session" not in r_mfa.cookies

    # Admin CAN revoke user's last passkey
    assert client.delete(f"/api/admin/passkeys/{pk['id']}").status_code == 200

    # 3. Env superadmin is NEVER gated by 2FA
    c_super = TestClient(client.app, base_url="https://testserver")
    r_sup = c_super.post("/api/auth/login", json={"username": "admin", "password": TEST_PASSWORD})
    assert r_sup.status_code == 200
    assert "sr_session" in r_sup.cookies
    assert r_sup.json().get("mfa_required") is not True


# ---------- 6. Emergency Admin OTP & Direct-Approval Flows + Cascade Delete ----------

def test_emergency_otp_flow_verify_lockout_expiry_and_no_enumeration(client, monkeypatch):
    role_id = _mkrole(client, "مدیر OTP", passkey_policy="required")
    user = _mkuser(client, "mgr.otp", role_id)
    email_events = []
    monkeypatch.setattr(login_alerts, "maybe_send_email_alert", lambda ev: email_events.append(ev))

    anon = TestClient(client.app, base_url="https://testserver")

    # Unknown user -> uniform synthetic token, NO DB row, poll returns pending (no enumeration)
    unk = anon.post("/api/auth/passkey/otp/request", json={"username": "nobody.here", "reason": "lost phone"})
    assert unk.status_code == 200
    synth_tok = unk.json()["request_token"]
    assert len(synth_tok) >= 16
    assert client.get("/api/admin/passkeys/otp-requests").json()["requests"] == []
    assert anon.post("/api/auth/passkey/otp/poll", json={"request_token": synth_tok}).json() == {"status": "pending"}

    # Valid user -> creates pending row + emits passkey.otp.request alert
    req_r = anon.post("/api/auth/passkey/otp/request", json={"username": "mgr.otp", "reason": "بلوتوث قطع است"})
    assert req_r.status_code == 200
    req_token = req_r.json()["request_token"]
    assert any(ev.get("action") == "passkey.otp.request" for ev in email_events)

    reqs = client.get("/api/admin/passkeys/otp-requests").json()["requests"]
    assert len(reqs) == 1
    req_id = reqs[0]["id"]
    assert reqs[0]["status"] == "pending"
    assert "request_token_hash" not in reqs[0]
    assert "otp_hash" not in reqs[0]

    # Admin approves with 6-digit OTP (stored hashed, returned once)
    app_r = client.post(f"/api/admin/passkeys/otp-requests/{req_id}/approve-otp")
    assert app_r.status_code == 200, app_r.text
    otp_code = app_r.json()["otp"]
    assert len(otp_code) == 6 and otp_code.isdigit()

    # Double approve returns 409 Conflict
    assert client.post(f"/api/admin/passkeys/otp-requests/{req_id}/approve-otp").status_code == 409

    # DB stores hashed OTP (not plaintext)
    with closing(rbac.connect()) as con:
        db_row = con.execute("SELECT otp_hash FROM passkey_otp_requests WHERE id=?", (req_id,)).fetchone()
        assert db_row["otp_hash"] == hashlib.sha256(otp_code.encode("utf-8")).hexdigest()
        assert db_row["otp_hash"] != otp_code

    # Poll shows otp_issued
    assert anon.post("/api/auth/passkey/otp/poll", json={"request_token": req_token}).json() == {"status": "otp_issued"}

    # Verify OTP for user with face_count == 0 returns enroll_required (NO sr_session cookie yet!)
    ver_r = anon.post("/api/auth/passkey/otp/verify", json={"request_token": req_token, "otp": otp_code})
    assert ver_r.status_code == 200, ver_r.text
    assert ver_r.json()["enroll_required"] is True
    assert ver_r.json()["enroll_mfa_token"]
    assert "sr_session" not in ver_r.cookies
    assert anon.get("/api/auth/me").status_code == 401

    # Replay verify fails with 401
    assert anon.post("/api/auth/passkey/otp/verify", json={"request_token": req_token, "otp": otp_code}).status_code == 401

    # Once user HAS a registered face, OTP verify completes login, sets cookie, updates last_login_at, audits auth_method="admin_otp"
    _seed_dummy_face(user["id"])
    req_f_tok = anon.post("/api/auth/passkey/otp/request", json={"username": "mgr.otp"}).json()["request_token"]
    req_f_id = client.get("/api/admin/passkeys/otp-requests").json()["requests"][0]["id"]
    otp_f = client.post(f"/api/admin/passkeys/otp-requests/{req_f_id}/approve-otp").json()["otp"]
    ver_f = anon.post("/api/auth/passkey/otp/verify", json={"request_token": req_f_tok, "otp": otp_f})
    assert ver_f.status_code == 200, ver_f.text
    assert "sr_session" in ver_f.cookies
    assert anon.get("/api/auth/me").status_code == 200
    with closing(rbac.connect()) as con:
        assert con.execute("SELECT last_login_at FROM users WHERE id=?", (user["id"],)).fetchone()["last_login_at"] is not None
    audits = client.get("/api/admin/audit", params={"actor": "mgr.otp", "action": "login"}).json()["rows"]
    assert any(row["detail"].get("auth_method") == "admin_otp" for row in audits)

    # 5 wrong attempts lock out / expire OTP
    req2_tok = anon.post("/api/auth/passkey/otp/request", json={"username": "mgr.otp"}).json()["request_token"]
    req2_id = client.get("/api/admin/passkeys/otp-requests").json()["requests"][0]["id"]
    otp2 = client.post(f"/api/admin/passkeys/otp-requests/{req2_id}/approve-otp").json()["otp"]
    wrong_otp = "000000" if otp2 != "000000" else "999999"
    for _ in range(5):
        # Reset IP rate limiter between attempts so we specifically test the 5-attempt OTP lockout
        api.limiter._attempts.clear() if hasattr(api.limiter, "_attempts") else None
        with closing(rbac.connect()) as con:
            con.execute("DELETE FROM login_failures")
            con.commit()
        assert anon.post("/api/auth/passkey/otp/verify", json={"request_token": req2_tok, "otp": wrong_otp}).status_code == 401
    # Even the correct OTP now fails because status became 'expired'
    assert anon.post("/api/auth/passkey/otp/verify", json={"request_token": req2_tok, "otp": otp2}).status_code == 401
    with closing(rbac.connect()) as con:
        st = con.execute("SELECT status, attempts FROM passkey_otp_requests WHERE id=?", (req2_id,)).fetchone()
        assert st["status"] == "expired" and st["attempts"] == 5

    # Expired OTP rejected
    req3_tok = anon.post("/api/auth/passkey/otp/request", json={"username": "mgr.otp"}).json()["request_token"]
    req3_id = client.get("/api/admin/passkeys/otp-requests").json()["requests"][0]["id"]
    otp3 = client.post(f"/api/admin/passkeys/otp-requests/{req3_id}/approve-otp").json()["otp"]
    past = (datetime.now() - timedelta(minutes=15)).isoformat(timespec="seconds")
    with closing(rbac.connect()) as con:
        con.execute("UPDATE passkey_otp_requests SET expires_at=? WHERE id=?", (past, req3_id))
        con.commit()
    assert anon.post("/api/auth/passkey/otp/verify", json={"request_token": req3_tok, "otp": otp3}).status_code == 401


def test_emergency_direct_approve_reject_and_delete_user_cleanup(client, monkeypatch):
    role_id = _mkrole(client, "مدیر مستقیم", passkey_policy="optional")
    user = _mkuser(client, "mgr.direct", role_id)
    _seed_dummy_face(user["id"])
    c_mgr = _login(client.app, "mgr.direct", admin_client=client, user_id=user["id"])
    _register_passkey_via_self_api(monkeypatch, c_mgr, cred_id=b"cred-dir-1")
    client.post(f"/api/admin/passkeys/users/{user['id']}/enroll-token")

    anon = TestClient(client.app, base_url="https://testserver")
    req_tok = anon.post("/api/auth/passkey/otp/request", json={"username": "mgr.direct"}).json()["request_token"]
    req_id = client.get("/api/admin/passkeys/otp-requests").json()["requests"][0]["id"]

    # Direct approve
    assert client.post(f"/api/admin/passkeys/otp-requests/{req_id}/approve-direct").status_code == 200

    # Wrong request_token does NOT consume
    wrong_poll = anon.post("/api/auth/passkey/otp/poll", json={"request_token": "x" * 32})
    assert wrong_poll.status_code == 200
    assert wrong_poll.json() == {"status": "pending"}

    # Correct request_token consumes atomically once and issues session cookie
    poll_ok = anon.post("/api/auth/passkey/otp/poll", json={"request_token": req_tok})
    assert poll_ok.status_code == 200, poll_ok.text
    assert poll_ok.json()["status"] == "approved"
    assert "sr_session" in poll_ok.cookies
    assert anon.get("/api/auth/me").status_code == 200
    audits = client.get("/api/admin/audit", params={"actor": "mgr.direct", "action": "login"}).json()["rows"]
    assert any(row["detail"].get("auth_method") == "admin_direct_approve" for row in audits)

    # Second poll does not issue another login
    anon2 = TestClient(client.app, base_url="https://testserver")
    poll_again = anon2.post("/api/auth/passkey/otp/poll", json={"request_token": req_tok})
    assert poll_again.json()["status"] == "expired"
    assert "sr_session" not in poll_again.cookies

    # Reject flow + 409 on double action
    req2_tok = anon2.post("/api/auth/passkey/otp/request", json={"username": "mgr.direct"}).json()["request_token"]
    req2_id = client.get("/api/admin/passkeys/otp-requests").json()["requests"][0]["id"]
    assert client.post(f"/api/admin/passkeys/otp-requests/{req2_id}/reject").status_code == 200
    assert client.post(f"/api/admin/passkeys/otp-requests/{req2_id}/approve-otp").status_code == 409
    assert client.post(f"/api/admin/passkeys/otp-requests/{req2_id}/approve-direct").status_code == 409
    assert anon2.post("/api/auth/passkey/otp/poll", json={"request_token": req2_tok}).json() == {"status": "rejected"}

    # Hard delete user cleans up all 3 passkey tables
    assert client.delete(f"/api/admin/users/{user['id']}").status_code == 200
    with closing(rbac.connect()) as con:
        assert con.execute("SELECT COUNT(*) FROM user_passkeys WHERE user_id=?", (user["id"],)).fetchone()[0] == 0
        assert con.execute("SELECT COUNT(*) FROM passkey_enroll_tokens WHERE user_id=?", (user["id"],)).fetchone()[0] == 0
        assert con.execute("SELECT COUNT(*) FROM passkey_otp_requests WHERE user_id=?", (user["id"],)).fetchone()[0] == 0


# ---------- 7. RBAC SHELL_PREFIXES, Isolation & Rate Limiting ----------

def test_profile_passkeys_shell_access_admin_isolation_and_rate_limit(client, monkeypatch):
    # Role WITHOUT analytics 'profile' page can still access /api/profile/passkeys* (SHELL / SHELL_PREFIXES)
    role_id = _mkrole(client, "فقط نمای کلی", pages=("overview",), passkey_policy="optional")
    u_a = _mkuser(client, "mgr.a", role_id)
    u_b = _mkuser(client, "mgr.b", role_id)
    c_a = _login(client.app, "mgr.a", admin_client=client, user_id=u_a["id"])
    c_b = _login(client.app, "mgr.b", admin_client=client, user_id=u_b["id"])

    # Without face registered (and no active bypass), middleware enforces face enrollment (403) on non-face APIs
    blocked = c_a.get("/api/profile/passkeys")
    assert blocked.status_code == 403
    assert blocked.json()["code"] == "face_enrollment_required"
    assert c_a.get("/api/profile/face").status_code == 200

    # Once a face is registered for u_a and u_b, /api/profile/passkeys works without 'profile' page
    con = rbac.connect()
    with closing(con):
        now = rbac.now_iso()
        con.execute("INSERT INTO user_faces(user_id, embedding_b64, label, created_at) VALUES (?,?,?,?)", (u_a["id"], "AAAA", "seed-a", now))
        con.execute("INSERT INTO user_faces(user_id, embedding_b64, label, created_at) VALUES (?,?,?,?)", (u_b["id"], "AAAA", "seed-b", now))
        con.commit()

    assert c_a.get("/api/profile/passkeys").status_code == 200
    _, pk_a = _register_passkey_via_self_api(monkeypatch, c_a, cred_id=b"cred-iso-a")

    # Non-admin cannot access /api/admin/passkeys*
    assert c_a.get("/api/admin/passkeys").status_code == 403
    assert c_a.get("/api/admin/passkeys/otp-requests").status_code == 403
    assert c_b.delete(f"/api/admin/passkeys/{pk_a['id']}").status_code == 403

    # User B cannot revoke User A's passkey
    assert c_b.delete(f"/api/profile/passkeys/{pk_a['id']}").status_code == 404

    # Normal pending otp/poll never triggers 429 even after many polls
    anon = TestClient(client.app, base_url="https://testserver")
    req_tok = anon.post("/api/auth/passkey/otp/request", json={"username": "mgr.a"}).json()["request_token"]
    for _ in range(15):
        r = anon.post("/api/auth/passkey/otp/poll", json={"request_token": req_tok})
        assert r.status_code == 200
        assert r.json()["status"] == "pending"

    # Repeated failed passkey login options trigger 429 rate limit
    statuses = [
        anon.post("/api/auth/passkey/login/options", json={"username": "unknown.user"}).status_code
        for _ in range(12)
    ]
    assert 429 in statuses


# ---------- 8. DB Admin Default Optional Policy & /api/auth/me passkey_bypass_active ----------

def test_db_admin_role_default_required_policy_and_me_bypass_active(client):
    # Creating a DB admin role (is_admin=True) without passkey_policy defaults to 'required'
    r_adm = client.post(
        "/api/admin/roles",
        json={
            "name": "ادمین جدید تست",
            "pages": ["overview"],
            "cores": ["kg", "ch"],
            "scope_mode": "all",
            "is_admin": True,
        },
    )
    assert r_adm.status_code == 201, r_adm.text
    assert r_adm.json()["passkey_policy"] == "required"

    # Env superadmin stays immune and reports passkey_bypass_active == False
    me_super = client.get("/api/auth/me").json()
    assert me_super["superadmin"] is True
    assert me_super["passkey_policy"] == "off"
    assert me_super["passkey_bypass_active"] is False

    # DB user under 'required' policy: passkey_bypass_active toggles accurately with bypass grants
    req_role_id = _mkrole(client, "مدیر الزام بایپس", passkey_policy="required")
    u = _mkuser(client, "mgr.bypass", req_role_id)

    # Grant bypass so user can sign in with password directly and inspect /api/auth/me
    assert client.post(f"/api/admin/passkeys/users/{u['id']}/bypass", json={"hours": 24}).status_code == 200
    c_u = _login(client.app, "mgr.bypass")
    me1 = c_u.get("/api/auth/me").json()
    assert me1["passkey_policy"] == "required"
    assert me1["passkey_bypass_active"] is True

    assert client.post(f"/api/admin/passkeys/users/{u['id']}/bypass", json={"hours": 0}).status_code == 200
    me2 = c_u.get("/api/auth/me").json()
    assert me2["passkey_bypass_active"] is False


# ---------- 9. 2FA Flow, Desktop Hybrid-Only Fix, Email OTP, Admin Auto-Email & Bulk Revoke ----------

def test_2fa_passkey_desktop_hybrid_only_email_otp_and_bulk_revoke(client, monkeypatch):
    role_id = _mkrole(client, "مدیر ۲FA", passkey_policy="optional")

    # Invalid email rejected on user create/update
    bad_u = client.post(
        "/api/admin/users",
        json={"username": "bad.mail", "password": TEST_PASSWORD, "role_id": role_id, "email": "not-an-email"},
    )
    assert bad_u.status_code == 400

    user = _mkuser(client, "mgr.2fa", role_id, display_name="مدیر دو مرحله‌ای", email="Mgr.2FA@AmadehLaziz.com")
    assert user["email"] == "mgr.2fa@amadehlaziz.com"

    # Optional policy with 0 faces -> strict first-time login requires MFA (NO direct login!)
    first_c = TestClient(client.app, base_url="https://testserver")
    first_r = first_c.post("/api/auth/login", json={"username": "mgr.2fa", "password": TEST_PASSWORD})
    assert first_r.status_code == 200
    assert first_r.json()["mfa_required"] is True
    assert first_r.json()["first_time_enrollment"] is True
    assert "sr_session" not in first_r.cookies

    # Log in via temporary bypass to register passkeys & seed a face for 2FA tests
    c_u = _login(client.app, "mgr.2fa", admin_client=client, user_id=user["id"])
    assert c_u.get("/api/auth/me").json()["email"] == "mgr.2fa@amadehlaziz.com"
    _seed_dummy_face(user["id"])

    # Register a phone-enrolled passkey (transports includes "hybrid") AND a Windows Hello passkey (no "hybrid")
    phone_cred_b64, _ = _register_passkey_via_self_api(monkeypatch, c_u, cred_id=b"cred-phone-hybrid", label="گوشی اندروید")

    opt_win = c_u.post("/api/profile/passkeys/register/options").json()
    monkeypatch.setattr(
        passkey.webauthn,
        "verify_registration_response",
        lambda **kwargs: _mock_reg_verified(cred_id_bytes=b"cred-win-internal"),
    )
    win_cred_b64 = bytes_to_base64url(b"cred-win-internal")
    assert c_u.post(
        "/api/profile/passkeys/register/verify",
        json={
            "challenge_id": opt_win["challenge_id"],
            "credential": {"id": win_cred_b64, "rawId": win_cred_b64, "type": "public-key", "response": {"transports": ["internal"]}},
            "label": "ویندوز هلو",
        },
    ).status_code == 200

    # Step 1: password login now triggers 2FA (mfa_required=True, NO sr_session cookie)
    anon = TestClient(client.app, base_url="https://testserver")
    step1 = anon.post("/api/auth/login", json={"username": "mgr.2fa", "password": TEST_PASSWORD})
    assert step1.status_code == 200
    s1 = step1.json()
    assert s1["mfa_required"] is True
    assert s1["has_passkey"] is True
    assert s1["has_email"] is True
    assert s1["masked_email"] == "mg***a@amadehlaziz.com"
    assert "sr_session" not in step1.cookies
    mfa_token = s1["mfa_token"]

    # Desktop options: phone-enrolled credential MUST have transports == ["hybrid"] ONLY (no "internal")
    opt_r = anon.post("/api/auth/passkey/login/options", json={"username": "mgr.2fa", "mfa_token": mfa_token})
    assert opt_r.status_code == 200, opt_r.text
    allow_map = {c["id"]: c.get("transports") for c in opt_r.json()["options"]["allowCredentials"]}
    assert allow_map[phone_cred_b64] == ["hybrid"]
    assert allow_map[win_cred_b64] == ["internal"]

    # Step 2a: Passkey 2FA verify consumes mfa_token and logs auth_method="passkey_2fa"
    monkeypatch.setattr(
        passkey.webauthn,
        "verify_authentication_response",
        lambda **kwargs: _mock_auth_verified(new_sign_count=0),
    )
    ver_r = anon.post(
        "/api/auth/passkey/login/verify",
        json={
            "challenge_id": opt_r.json()["challenge_id"],
            "credential": {"id": phone_cred_b64, "rawId": phone_cred_b64, "type": "public-key", "response": {}},
            "mfa_token": mfa_token,
        },
    )
    assert ver_r.status_code == 200, ver_r.text
    assert "sr_session" in ver_r.cookies
    audits = client.get("/api/admin/audit", params={"actor": "mgr.2fa", "action": "login"}).json()["rows"]
    assert any(row["detail"].get("auth_method") == "passkey_2fa" for row in audits)

    # Step 2b: Self-service /api/auth/passkey/otp/send-email is REMOVED (strict admin-approval-only OTP)
    sent_emails: list[dict] = []

    def fake_send_email(recipients, subject, plain_text, html_body):
        sent_emails.append({"recipients": recipients, "subject": subject, "plain": plain_text, "html": html_body})

    monkeypatch.setattr(login_alerts, "send_custom_email", fake_send_email)

    anon2 = TestClient(client.app, base_url="https://testserver")
    mfa2 = anon2.post("/api/auth/login", json={"username": "mgr.2fa", "password": TEST_PASSWORD}).json()["mfa_token"]
    assert "/api/auth/passkey/otp/send-email" not in api.PUBLIC_API
    assert not any(getattr(r, "path", "") == "/api/auth/passkey/otp/send-email" for r in client.app.routes)
    # Route no longer exists (SPA GET catch-all returns 404/405 for authenticated POST; unauthenticated gets 401)
    assert client.post("/api/auth/passkey/otp/send-email", json={"mfa_token": mfa2}).status_code in (404, 405)
    assert anon2.post("/api/auth/passkey/otp/send-email", json={"mfa_token": mfa2}).status_code in (401, 404, 405)
    assert len(sent_emails) == 0

    # Requesting OTP creates a pending request and NEVER auto-emails an OTP on its own
    req_tok = anon2.post("/api/auth/passkey/otp/request", json={"username": "mgr.2fa"}).json()["request_token"]
    assert req_tok
    assert len(sent_emails) == 0

    # Admin approve-otp generates 6-digit OTP and auto-emails user ONLY after admin approval
    req_id = client.get("/api/admin/passkeys/otp-requests").json()["requests"][0]["id"]
    app_r = client.post(f"/api/admin/passkeys/otp-requests/{req_id}/approve-otp")
    assert app_r.status_code == 200
    assert app_r.json()["email_sent"] is True
    assert app_r.json()["email_to"] == "mgr.2fa@amadehlaziz.com"
    assert app_r.json()["email_error"] is None
    assert len(sent_emails) == 1
    assert sent_emails[0]["recipients"] == ["mgr.2fa@amadehlaziz.com"]

    # Extract 6-digit OTP from emailed subject and verify login succeeds
    import re
    m = re.search(r"(\d{6})", sent_emails[0]["subject"])
    assert m is not None
    code = m.group(1)
    assert code == app_r.json()["otp"]
    ver_em = anon2.post(
        "/api/auth/passkey/otp/verify",
        json={"request_token": req_tok, "otp": code, "mfa_token": mfa2},
    )
    assert ver_em.status_code == 200, ver_em.text
    assert "sr_session" in ver_em.cookies
    audits2 = client.get("/api/admin/audit", params={"actor": "mgr.2fa", "action": "login"}).json()["rows"]
    assert any(row["detail"].get("auth_method") == "admin_otp" for row in audits2)

    # Admin bulk revoke all user passkeys
    del_all = client.delete(f"/api/admin/passkeys/user/{user['id']}")
    assert del_all.status_code == 200
    assert del_all.json()["deleted"] == 2
    assert client.get(f"/api/admin/passkeys/users/{user['id']}").json()["passkeys"] == []
    rev_audits = client.get("/api/admin/audit", params={"action": "passkey.admin_revoke_all"}).json()["rows"]
    assert any(r["detail"].get("deleted") == 2 for r in rev_audits)
