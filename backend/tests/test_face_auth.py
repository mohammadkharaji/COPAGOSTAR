"""Unit & integration tests for camera-based Face Recognition, Liveness Detection, and PC-to-Phone QR Face Auth."""
from __future__ import annotations

import base64
import inspect
from contextlib import closing

import numpy as np
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from test_api import TEST_PASSWORD, build_client, make_row

from app import face_auth, passkey, rbac

S = "SRSalesProcedure1405"
DUMMY_FRAME_1 = "data:image/jpeg;base64," + base64.b64encode(b"fake-jpeg-frame-one-0001").decode("ascii")
DUMMY_FRAME_2 = "data:image/jpeg;base64," + base64.b64encode(b"fake-jpeg-frame-two-0002").decode("ascii")


def _unit_vec(seed: int, dim: int = 128) -> np.ndarray:
    rng = np.random.default_rng(seed)
    v = rng.standard_normal(dim).astype(np.float32)
    return v / float(np.linalg.norm(v))


def _orthogonal_vec(base: np.ndarray) -> np.ndarray:
    v = np.zeros_like(base, dtype=np.float32)
    v[0] = -base[1]
    v[1] = base[0]
    norm = float(np.linalg.norm(v))
    if norm <= 1e-8:
        v = np.roll(base, 1)
        v = v - float(np.dot(v, base)) * base
        norm = float(np.linalg.norm(v))
    return (v / norm).astype(np.float32)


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


def _mkrole(c, name, *, passkey_policy="optional"):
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


def _mkuser(c, username, role_id, *, display_name="مدیر چهره"):
    r = c.post(
        "/api/admin/users",
        json={
            "username": username,
            "password": TEST_PASSWORD,
            "display_name": display_name,
            "role_id": role_id,
        },
    )
    assert r.status_code == 201, r.text
    return r.json()


def _login_client(app, username, password=TEST_PASSWORD) -> TestClient:
    c2 = TestClient(app, base_url="https://testserver")
    r = c2.post("/api/auth/login", json={"username": username, "password": password})
    assert r.status_code == 200, r.text
    return c2


def test_migration_v11_and_pg_sync_tables(client):
    con = rbac.connect()
    assert con is not None
    with closing(con):
        row_v11 = con.execute("SELECT version FROM schema_migrations WHERE version=11").fetchone()
        assert row_v11 is not None
        ver = con.execute("SELECT MAX(version) FROM schema_migrations").fetchone()[0]
        assert ver >= 11
        tables = {r["name"] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()}
        assert "user_faces" in tables
        assert "face_sessions" in tables

    assert "user_faces" in rbac._SERIAL_TABLES
    assert "face_sessions" in rbac._SERIAL_TABLES
    mig_src = inspect.getsource(rbac.migrate_sqlite_to_pg)
    assert "user_faces" in mig_src
    assert "face_sessions" in mig_src


def test_qr_enroll_qr_login_and_atomic_poll_auto_login(client, monkeypatch):
    role_id = _mkrole(client, "مدیران چهره QR", passkey_policy="optional")
    user = _mkuser(client, "face.qr.user", role_id, display_name="کاربر QR چهره")

    user_emb = _unit_vec(101)
    monkeypatch.setattr(face_auth, "verify_liveness_and_extract", lambda f1, f2, action: user_emb.copy())

    # 1. User logs in (no face/passkey yet -> direct login)
    uc = _login_client(client.app, "face.qr.user")

    # 2. User generates Face Enroll QR on PC
    qr_r = uc.post("/api/profile/face/enroll/qr", json={"ttl_seconds": 300})
    assert qr_r.status_code == 200, qr_r.text
    qr_data = qr_r.json()
    assert qr_data["kind"] == "enroll"
    assert "/?face_auth=" in qr_data["qr_url"]
    qr_token = qr_data["qr_token"]
    poll_token = qr_data["poll_token"]

    # 3. Phone checks session status (public endpoint)
    phone = TestClient(client.app, base_url="https://testserver")
    st_r = phone.post("/api/auth/face/session/status", json={"qr_token": qr_token})
    assert st_r.status_code == 200, st_r.text
    st_data = st_r.json()
    assert st_data["kind"] == "enroll"
    assert st_data["status"] == "pending"
    assert st_data["username"] == "face.qr.user"

    # PC poll before submit -> pending
    p0 = uc.post("/api/profile/face/enroll/poll", json={"poll_token": poll_token})
    assert p0.status_code == 200
    assert p0.json()["status"] == "pending"
    assert p0.json()["face_count"] == 0

    # 4. Phone submits frames to enroll
    sub_r = phone.post(
        "/api/auth/face/session/submit",
        json={"qr_token": qr_token, "frame1": DUMMY_FRAME_1, "frame2": DUMMY_FRAME_2, "label": "گوشی اندروید"},
    )
    assert sub_r.status_code == 200, sub_r.text
    assert sub_r.json()["ok"] is True
    assert sub_r.json()["kind"] == "enroll"
    assert sub_r.json()["face"]["label"] == "گوشی اندروید"

    # 5. PC poll after submit -> verified & face_count == 1
    p1 = uc.post("/api/profile/face/enroll/poll", json={"poll_token": poll_token})
    assert p1.status_code == 200
    assert p1.json()["status"] == "verified"
    assert p1.json()["face_count"] == 1

    # 6. Fresh login requires 2FA with has_face=True
    pc = TestClient(client.app, base_url="https://testserver")
    step1 = pc.post("/api/auth/login", json={"username": "face.qr.user", "password": TEST_PASSWORD})
    assert step1.status_code == 200, step1.text
    s1_body = step1.json()
    assert s1_body["mfa_required"] is True
    assert s1_body["has_face"] is True
    mfa_token = s1_body["mfa_token"]

    # 7. PC starts QR Face login
    start_r = pc.post("/api/auth/face/login/start", json={"mfa_token": mfa_token})
    assert start_r.status_code == 200, start_r.text
    login_qr = start_r.json()
    assert login_qr["kind"] == "login"

    # Poll before phone verifies -> pending
    lp0 = pc.post("/api/auth/face/login/poll", json={"poll_token": login_qr["poll_token"]})
    assert lp0.status_code == 200
    assert lp0.json()["status"] == "pending"

    # 8. Phone submits matching face
    lsub = phone.post(
        "/api/auth/face/session/submit",
        json={"qr_token": login_qr["qr_token"], "frame1": DUMMY_FRAME_1, "frame2": DUMMY_FRAME_2},
    )
    assert lsub.status_code == 200, lsub.text
    assert lsub.json()["status"] == "verified"

    # 9. PC polls -> approved + session cookie set!
    lp1 = pc.post("/api/auth/face/login/poll", json={"poll_token": login_qr["poll_token"]})
    assert lp1.status_code == 200, lp1.text
    assert lp1.json()["status"] == "approved"
    assert lp1.json()["ok"] is True

    me_r = pc.get("/api/auth/me")
    assert me_r.status_code == 200
    assert me_r.json()["user"] == "face.qr.user"
    assert me_r.json()["face_count"] == 1

    # 10. Replay poll MUST NOT succeed (atomic cur.rowcount == 1 -> status == 'used')
    lp2 = pc.post("/api/auth/face/login/poll", json={"poll_token": login_qr["poll_token"]})
    assert lp2.status_code == 200
    assert lp2.json()["status"] == "used"


def test_direct_face_enroll_and_direct_login_with_mfa_token(client, monkeypatch):
    role_id = _mkrole(client, "مدیران وب‌کم", passkey_policy="optional")
    _mkuser(client, "face.direct.user", role_id)

    user_emb = _unit_vec(202)
    monkeypatch.setattr(face_auth, "verify_liveness_and_extract", lambda f1, f2, action: user_emb.copy())

    uc = _login_client(client.app, "face.direct.user")
    enr = uc.post(
        "/api/profile/face/enroll/direct",
        json={"frame1": DUMMY_FRAME_1, "frame2": DUMMY_FRAME_2, "label": "وب‌کم لپ‌تاپ"},
    )
    assert enr.status_code == 200, enr.text
    assert enr.json()["ok"] is True

    # Fresh login -> mfa_token -> direct face verify
    pc = TestClient(client.app, base_url="https://testserver")
    s1 = pc.post("/api/auth/login", json={"username": "face.direct.user", "password": TEST_PASSWORD})
    assert s1.status_code == 200
    mfa_token = s1.json()["mfa_token"]

    d_r = pc.post(
        "/api/auth/face/login/direct",
        json={"mfa_token": mfa_token, "frame1": DUMMY_FRAME_1, "frame2": DUMMY_FRAME_2},
    )
    assert d_r.status_code == 200, d_r.text
    assert d_r.json()["ok"] is True

    me = pc.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["user"] == "face.direct.user"


def test_face_mismatch_rejection_and_five_attempt_lockout(client, monkeypatch):
    role_id = _mkrole(client, "مدیران تست قفل", passkey_policy="optional")
    _mkuser(client, "face.lock.user", role_id)

    enrolled_emb = _unit_vec(303)
    wrong_emb = _orthogonal_vec(enrolled_emb)

    monkeypatch.setattr(face_auth, "verify_liveness_and_extract", lambda f1, f2, action: enrolled_emb.copy())
    uc = _login_client(client.app, "face.lock.user")
    enr = uc.post(
        "/api/profile/face/enroll/direct",
        json={"frame1": DUMMY_FRAME_1, "frame2": DUMMY_FRAME_2, "label": "اصلی"},
    )
    assert enr.status_code == 200

    # Start QR login session
    pc = TestClient(client.app, base_url="https://testserver")
    s1 = pc.post("/api/auth/login", json={"username": "face.lock.user", "password": TEST_PASSWORD})
    mfa_token = s1.json()["mfa_token"]
    qr = pc.post("/api/auth/face/login/start", json={"mfa_token": mfa_token}).json()

    # Switch mock to wrong person embedding & bypass IP limiter so we test session 5-attempt lockout directly
    from app import api as _api

    monkeypatch.setattr(_api.limiter, "blocked", lambda key: False)
    monkeypatch.setattr(face_auth, "verify_liveness_and_extract", lambda f1, f2, action: wrong_emb.copy())

    phone = TestClient(client.app, base_url="https://testserver")
    for attempt in range(5):
        r = phone.post(
            "/api/auth/face/session/submit",
            json={"qr_token": qr["qr_token"], "frame1": DUMMY_FRAME_1, "frame2": DUMMY_FRAME_2},
        )
        assert r.status_code == 401, f"attempt {attempt + 1} expected 401, got {r.status_code}: {r.text}"

    # After 5 failed attempts, session must be expired/locked even for the right face!
    monkeypatch.setattr(face_auth, "verify_liveness_and_extract", lambda f1, f2, action: enrolled_emb.copy())
    r6 = phone.post(
        "/api/auth/face/session/submit",
        json={"qr_token": qr["qr_token"], "frame1": DUMMY_FRAME_1, "frame2": DUMMY_FRAME_2},
    )
    assert r6.status_code == 400
    st = phone.post("/api/auth/face/session/status", json={"qr_token": qr["qr_token"]}).json()
    assert st["status"] == "expired"


def test_static_photo_and_no_head_turn_rejection(monkeypatch):
    emb = _unit_vec(404)
    gray_same = _unit_vec(505, dim=1024)
    gray_diff = _unit_vec(606, dim=1024)

    # 1. Static photo (identical gray_vec -> correlation == 1.0 >= 0.996)
    monkeypatch.setattr(
        face_auth,
        "analyze_frame",
        lambda raw: {
            "embedding": emb.copy(),
            "gray_vec": gray_same.copy(),
            "gray_valid": True,
            "yaw_ratio": 0.50 if raw == b"f1" else 0.70,
            "score": 0.99,
        },
    )
    with pytest.raises(HTTPException) as exc1:
        face_auth.verify_liveness_and_extract(b"f1", b"f2", "turn_right")
    assert exc1.value.status_code == 400
    assert "تصویر ثابت" in str(exc1.value.detail)

    # 2. Different pixel noise, but no head turn (|yaw2 - yaw1| < 0.06)
    monkeypatch.setattr(
        face_auth,
        "analyze_frame",
        lambda raw: {
            "embedding": emb.copy(),
            "gray_vec": gray_same.copy() if raw == b"f1" else gray_diff.copy(),
            "gray_valid": True,
            "yaw_ratio": 0.50 if raw == b"f1" else 0.51,
            "score": 0.99,
        },
    )
    with pytest.raises(HTTPException) as exc2:
        face_auth.verify_liveness_and_extract(b"f1", b"f2", "turn_right")
    assert exc2.value.status_code == 400
    assert "حرکت سر" in str(exc2.value.detail)


def test_admin_revoke_all_user_faces_and_delete_user_cleanup(client, monkeypatch):
    role_id = _mkrole(client, "مدیران حذف چهره", passkey_policy="optional")
    user = _mkuser(client, "face.admin.del", role_id)
    user_id = user["id"]

    emb = _unit_vec(707)
    monkeypatch.setattr(face_auth, "verify_liveness_and_extract", lambda f1, f2, action: emb.copy())

    uc = _login_client(client.app, "face.admin.del")
    assert uc.post(
        "/api/profile/face/enroll/direct",
        json={"frame1": DUMMY_FRAME_1, "frame2": DUMMY_FRAME_2, "label": "چهره ۱"},
    ).status_code == 200
    assert uc.post("/api/profile/face/enroll/qr", json={"ttl_seconds": 300}).status_code == 200

    # Admin revokes all faces
    rev = client.delete(f"/api/admin/face/user/{user_id}")
    assert rev.status_code == 200, rev.text
    assert rev.json()["ok"] is True
    assert rev.json()["deleted_count"] == 1

    # Pending sessions should be expired and user_faces empty
    con = rbac.connect()
    with closing(con):
        assert con.execute("SELECT COUNT(*) FROM user_faces WHERE user_id=?", (user_id,)).fetchone()[0] == 0
        pending = con.execute(
            "SELECT COUNT(*) FROM face_sessions WHERE user_id=? AND status='pending'",
            (user_id,),
        ).fetchone()[0]
        assert pending == 0

    # Re-enroll and create a session, then delete_user() should clean up both tables
    assert uc.post(
        "/api/profile/face/enroll/direct",
        json={"frame1": DUMMY_FRAME_1, "frame2": DUMMY_FRAME_2, "label": "چهره ۲"},
    ).status_code == 200
    assert uc.post("/api/profile/face/enroll/qr", json={"ttl_seconds": 300}).status_code == 200

    del_r = client.delete(f"/api/admin/users/{user_id}")
    assert del_r.status_code == 200, del_r.text

    con2 = rbac.connect()
    with closing(con2):
        assert con2.execute("SELECT COUNT(*) FROM user_faces WHERE user_id=?", (user_id,)).fetchone()[0] == 0
        assert con2.execute("SELECT COUNT(*) FROM face_sessions WHERE user_id=?", (user_id,)).fetchone()[0] == 0
