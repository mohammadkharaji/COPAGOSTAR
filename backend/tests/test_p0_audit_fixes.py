"""Regression tests for P0 audit fixes:
- P0-1: Case-insensitive username/role queries & 180-day audit retention on GET /api/admin/audit
- P0-2: Returns `reason` in cache_key, OTP request rate-limiting, direct face MFA 5-attempt cap, proxy client_ip
- P0-3: archive_year() staged_connect import, current-year guard, and archive/hot UNION deduplication
"""
from __future__ import annotations

from contextlib import closing
from datetime import datetime, timedelta
from pathlib import Path
from types import SimpleNamespace

import duckdb
import pytest
from fastapi import HTTPException
from starlette.requests import Request

from app import config, db, face_auth, ingest, passkey, query_helpers, rbac


def _make_request(query: str = "", headers: dict[str, str] | None = None, client_host: str = "127.0.0.1") -> Request:
    raw_headers = [(k.lower().encode(), v.encode()) for k, v in (headers or {}).items()]
    scope = {
        "type": "http",
        "method": "GET",
        "path": "/api/returns/summary",
        "query_string": query.encode(),
        "headers": raw_headers,
        "client": (client_host, 12345),
    }
    return Request(scope)


def test_cache_key_includes_returns_reason():
    principal = rbac.superadmin()
    token = rbac.CURRENT.set(principal)
    try:
        r1 = _make_request("core=kg&reason=damaged")
        r2 = _make_request("core=kg&reason=expired")
        k1 = query_helpers.cache_key("returns_summary", r1, "kg")
        k2 = query_helpers.cache_key("returns_summary", r2, "kg")
        assert k1 != k2
    finally:
        rbac.CURRENT.reset(token)


def test_audit_get_preserves_logs_older_than_14_days(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "DATA_DIR", tmp_path)
    monkeypatch.delenv("SR_AUTH_PG_DSN", raising=False)
    rbac._ready.clear()
    rbac.ensure_store()

    old_ts = (datetime.now() - timedelta(days=30)).isoformat(timespec="seconds")
    with rbac.write_lock, closing(rbac.connect(create=True)) as con:
        con.execute(
            "INSERT INTO audit_log(ts, actor, action, target_type, target, detail, ip) VALUES (?,?,?,?,?,?,?)",
            (old_ts, "admin", "test.retention", "system", "audit", "{}", "10.0.0.1"),
        )
        con.commit()

    from app import admin

    res = admin.audit_log(limit=100, offset=0, actor="admin", action="test.retention")
    assert res["count"] == 1
    assert res["rows"][0]["action"] == "test.retention"


def test_case_insensitive_username_lookup_and_revoke(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "DATA_DIR", tmp_path)
    monkeypatch.delenv("SR_AUTH_PG_DSN", raising=False)
    rbac._ready.clear()
    rbac.ensure_store()

    now = rbac.now_iso()
    with rbac.write_lock, closing(rbac.connect(create=True)) as con:
        con.execute(
            "INSERT INTO roles(name, description, pages, cores, scope_mode, is_admin, created_at, updated_at) "
            "VALUES (?,?,?,?,?,0,?,?)",
            ("MixedRole", "desc", '["overview"]', '["kg"]', "all", now, now),
        )
        rid = con.execute("SELECT id FROM roles WHERE LOWER(name)=LOWER(?)", ("mixedrole",)).fetchone()[0]
        con.execute(
            "INSERT INTO users(username, display_name, password_hash, role_id, is_active, token_version, created_at, updated_at) "
            "VALUES (?,?,?,?,1,0,?,?)",
            ("AliReza", "Ali Reza", "dummyhash", rid, now, now),
        )
        con.commit()

    found = rbac._load("alireza")
    assert found is not None
    assert found[0]["username"] == "AliReza"

    with closing(rbac.connect()) as con:
        u, r = passkey._load_user_role_by_username(con, "ALIREZA")
        assert u is not None and r is not None
        assert u["username"] == "AliReza"

    rbac.revoke_sessions("alireza")
    found_after = rbac._load("ALIREZA")
    assert found_after is not None
    assert int(found_after[0]["token_version"]) == 1


def test_face_direct_login_caps_attempts_and_invalidates_mfa_token(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "DATA_DIR", tmp_path)
    monkeypatch.delenv("SR_AUTH_PG_DSN", raising=False)
    rbac._ready.clear()
    rbac.ensure_store()

    now = rbac.now_iso()
    with rbac.write_lock, closing(rbac.connect(create=True)) as con:
        con.execute(
            "INSERT INTO roles(name, description, pages, cores, scope_mode, is_admin, passkey_policy, created_at, updated_at) "
            "VALUES (?,?,?,?,?,0,'required',?,?)",
            ("FaceRole", "desc", '["overview"]', '["kg"]', "all", now, now),
        )
        rid = con.execute("SELECT id FROM roles WHERE LOWER(name)=LOWER(?)", ("facerole",)).fetchone()[0]
        con.execute(
            "INSERT INTO users(username, display_name, password_hash, role_id, is_active, token_version, created_at, updated_at) "
            "VALUES (?,?,?,?,1,0,?,?)",
            ("faceuser", "Face User", "dummyhash", rid, now, now),
        )
        uid = con.execute("SELECT id FROM users WHERE LOWER(username)=LOWER(?)", ("faceuser",)).fetchone()[0]
        con.execute(
            "INSERT INTO user_faces(user_id, embedding_b64, label, created_at) VALUES (?,?,?,?)",
            (uid, "AAAA", "cam", now),
        )
        con.commit()

    principal = rbac.principal_for("faceuser", 0)
    assert principal is not None
    mfa_token = passkey.create_mfa_challenge(principal)

    monkeypatch.setattr(face_auth, "decode_b64_image", lambda _: "img")
    monkeypatch.setattr(face_auth, "verify_liveness_and_extract", lambda f1, f2, act: b"\x01" * 16)
    monkeypatch.setattr(face_auth, "_match_embedding", lambda con, uid, emb: (False, None, 0.12))

    # First 4 failed attempts raise 401
    for _ in range(face_auth.SESSION_MAX_ATTEMPTS - 1):
        with pytest.raises(HTTPException) as exc:
            face_auth.verify_face_direct_login(mfa_token, "a", "b", ip="1.2.3.4")
        assert exc.value.status_code == 401

    # 5th failed attempt exhausts and consumes the mfa_token (400)
    with pytest.raises(HTTPException) as exc5:
        face_auth.verify_face_direct_login(mfa_token, "a", "b", ip="1.2.3.4")
    assert exc5.value.status_code == 400

    # Subsequent attempt sees consumed/invalid token (401)
    with pytest.raises(HTTPException) as exc6:
        face_auth.verify_face_direct_login(mfa_token, "a", "b", ip="1.2.3.4")
    assert exc6.value.status_code == 401


def test_archive_year_imports_staged_connect_guards_current_year_and_dedups(tmp_path, monkeypatch):
    db_path = tmp_path / "sr.duckdb"
    monkeypatch.setattr(config, "DB_PATH", db_path)

    con = duckdb.connect(str(db_path))
    try:
        con.execute(ingest.FACT_DDL)
        con.execute(
            "INSERT INTO fact_sales (chunk_id, jdate_key, is_promo, is_return, core, year_month, branch, visitor_code, customer_code, rial_vat, qty) "
            "VALUES "
            "('c1', 14030110, false, false, 'کوپا گستر', '140301', 'تهران', 'V1', 'C1', 1000, 10),"
            "('c2', 14050110, false, false, 'کوپا گستر', '140501', 'تهران', 'V1', 'C1', 2000, 20)"
        )
    finally:
        con.close()

    # Refuses current/future Jalali year without force=True
    with pytest.raises(ValueError, match="Cannot archive current or future"):
        ingest.archive_year("1405", db_path=db_path)

    # Archives closed year 1403 cleanly
    res = ingest.archive_year("1403", db_path=db_path)
    assert res["status"] == "archived"
    assert res["rows"] == 1
    assert Path(res["file"]).exists()

    # Read-only connect sees both hot (140501) and archived (140301) rows
    ro = db.connect(read_only=True)
    try:
        rows = ro.execute("SELECT year_month, rial_vat FROM fact_sales ORDER BY year_month").fetchall()
        assert rows == [("140301", 1000.0), ("140501", 2000.0)]
    finally:
        ro.close()

    # Re-inserting 140301 into hot DB shadows the archive slice instead of duplicating
    rw = duckdb.connect(str(db_path))
    try:
        rw.execute(
            "INSERT INTO fact_sales (chunk_id, jdate_key, is_promo, is_return, core, year_month, branch, visitor_code, customer_code, rial_vat, qty) "
            "VALUES ('c1-new', 14030110, false, false, 'کوپا گستر', '140301', 'تهران', 'V1', 'C1', 1500, 15)"
        )
    finally:
        rw.close()

    ro2 = db.connect(read_only=True)
    try:
        rows2 = ro2.execute("SELECT year_month, rial_vat FROM fact_sales ORDER BY year_month").fetchall()
        assert rows2 == [("140301", 1500.0), ("140501", 2000.0)]
    finally:
        ro2.close()
