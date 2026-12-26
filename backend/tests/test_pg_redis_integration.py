"""Live PostgreSQL 16 + Redis 7 integration tests (runs in CI via SR_TEST_PG_DSN / SR_TEST_REDIS_URL).

Skips cleanly in local developer runs when PostgreSQL / Redis test services are not configured.
"""
from __future__ import annotations

import os
from contextlib import closing

import pytest

from app import auth, query_helpers, rbac

PG_DSN = os.environ.get("SR_TEST_PG_DSN", "").strip()
REDIS_URL = os.environ.get("SR_TEST_REDIS_URL", "").strip()


@pytest.mark.skipif(not PG_DSN, reason="SR_TEST_PG_DSN not set (runs in CI postgres:16 service)")
def test_pg_auth_store_case_insensitive_login_and_session(monkeypatch):
    monkeypatch.setenv("SR_AUTH_PG_DSN", PG_DSN)
    monkeypatch.setenv("SR_AUTH_SECRET", "ci-test-secret-0123456789-abcdef012345")
    monkeypatch.setenv("SR_AUTH_USER", "ci_superadmin")
    monkeypatch.setenv("SR_AUTH_PASSWORD_HASH", auth.hash_password("CISuper!Pass123"))
    rbac._ready.clear()
    rbac.ensure_store()

    now = rbac.now_iso()
    pw_hash = auth.hash_password("StrongPass!987")
    with rbac.write_lock, closing(rbac.connect(create=True)) as con:
        con.execute("DELETE FROM users WHERE LOWER(username)=LOWER(?)", ("PGMixedUser",))
        con.execute("DELETE FROM roles WHERE LOWER(name)=LOWER(?)", ("PGTestRole",))
        con.execute(
            "INSERT INTO roles(name, description, pages, cores, scope_mode, is_admin, passkey_policy, created_at, updated_at) "
            "VALUES (?,?,?,?,?,0,'required',?,?)",
            ("PGTestRole", "ci role", '["overview"]', '["kg"]', "all", now, now),
        )
        rid = con.execute("SELECT id FROM roles WHERE LOWER(name)=LOWER(?)", ("pgtestrole",)).fetchone()["id"]
        con.execute(
            "INSERT INTO users(username, display_name, password_hash, role_id, is_active, token_version, created_at, updated_at) "
            "VALUES (?,?,?,?,1,0,?,?)",
            ("PGMixedUser", "PG Mixed", pw_hash, rid, now, now),
        )
        con.commit()

    principal = rbac.authenticate("pgmixeduser", "StrongPass!987")
    assert principal is not None
    assert principal.user == "PGMixedUser"

    sid = rbac.start_session("pgmixeduser", "linux", "10.0.0.1")
    assert rbac.touch_session(sid) is True
    rbac.revoke_sessions("PGMIXEDUSER")
    assert rbac.touch_session(sid) is False


@pytest.mark.skipif(not REDIS_URL, reason="SR_TEST_REDIS_URL not set (runs in CI redis:7 service)")
def test_redis_l2_cache_roundtrip_and_isolation(monkeypatch):
    monkeypatch.setenv("SR_REDIS_URL", REDIS_URL)
    query_helpers._READ_CACHE.clear()
    key = ("ci_pg_redis_probe", "kg", "140509")
    payload = {"ok": True, "rial": 123456789}
    query_helpers.cache_set(key, payload)
    # Clear L1 so cache_get must hydrate from Redis L2
    query_helpers._READ_CACHE.clear()
    got = query_helpers.cache_get(key)
    assert got == payload
