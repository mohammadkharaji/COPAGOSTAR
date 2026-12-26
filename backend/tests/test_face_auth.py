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


def _login_client(app, username, password=TEST_PASSWORD, *, admin_client=None, user_id=None) -> TestClient:
    if admin_client is not None and user_id is not None:
        assert admin_client.post(f"/api/admin/passkeys/users/{user_id}/bypass", json={"hours": 1}).status_code == 200
    c2 = TestClient(app, base_url="https://testserver")
    r = c2.post("/api/auth/login", json={"username": username, "password": password})
    assert r.status_code == 200, r.text
    if admin_client is not None and user_id is not None:
        assert admin_client.post(f"/api/admin/passkeys/users/{user_id}/bypass", json={"hours": 0}).status_code == 200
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

    # 1. User logs in via temporary bypass to test self-service /api/profile/face/* QR enroll
    uc = _login_client(client.app, "face.qr.user", admin_client=client, user_id=user["id"])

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
    user = _mkuser(client, "face.direct.user", role_id)

    user_emb = _unit_vec(202)
    monkeypatch.setattr(face_auth, "verify_liveness_and_extract", lambda f1, f2, action: user_emb.copy())

    uc = _login_client(client.app, "face.direct.user", admin_client=client, user_id=user["id"])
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
    user = _mkuser(client, "face.lock.user", role_id)

    enrolled_emb = _unit_vec(303)
    wrong_emb = _orthogonal_vec(enrolled_emb)

    monkeypatch.setattr(face_auth, "verify_liveness_and_extract", lambda f1, f2, action: enrolled_emb.copy())
    uc = _login_client(client.app, "face.lock.user", admin_client=client, user_id=user["id"])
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

    uc = _login_client(client.app, "face.admin.del", admin_client=client, user_id=user_id)
    enr1 = uc.post(
        "/api/profile/face/enroll/direct",
        json={"frame1": DUMMY_FRAME_1, "frame2": DUMMY_FRAME_2, "label": "چهره ۱"},
    )
    assert enr1.status_code == 200
    face1_id = enr1.json()["face"]["id"]
    # Self-deleting the last remaining face is forbidden (mandatory face policy)
    assert uc.delete(f"/api/profile/face/{face1_id}").status_code == 400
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


def test_first_time_login_otp_then_qr_face_enroll_completes_login(client, monkeypatch):
    role_id = _mkrole(client, "مدیران ورود اول QR", passkey_policy="optional")
    _mkuser(client, "first.qr.user", role_id, display_name="کاربر ورود اول")

    emb = _unit_vec(808)
    monkeypatch.setattr(face_auth, "verify_liveness_and_extract", lambda f1, f2, action: emb.copy())

    # Step 1: Password login -> mfa_required=True, first_time_enrollment=True, NO sr_session cookie!
    pc = TestClient(client.app, base_url="https://testserver")
    s1 = pc.post("/api/auth/login", json={"username": "first.qr.user", "password": TEST_PASSWORD})
    assert s1.status_code == 200, s1.text
    s1_body = s1.json()
    assert s1_body["mfa_required"] is True
    assert s1_body["first_time_enrollment"] is True
    assert s1_body["has_face"] is False
    assert "sr_session" not in s1.cookies
    assert pc.get("/api/auth/me").status_code == 401
    mfa_token = s1_body["mfa_token"]

    # Step 2: Admin OTP request -> Admin approves OTP -> OTP verify returns enroll_required (STILL NO cookie!)
    req_r = pc.post("/api/auth/passkey/otp/request", json={"username": "first.qr.user", "reason": "ورود اول"})
    assert req_r.status_code == 200
    req_token = req_r.json()["request_token"]
    req_id = client.get("/api/admin/passkeys/otp-requests").json()["requests"][0]["id"]
    otp_code = client.post(f"/api/admin/passkeys/otp-requests/{req_id}/approve-otp").json()["otp"]

    ver_r = pc.post(
        "/api/auth/passkey/otp/verify",
        json={"request_token": req_token, "otp": otp_code, "mfa_token": mfa_token},
    )
    assert ver_r.status_code == 200, ver_r.text
    ver_body = ver_r.json()
    assert ver_body["enroll_required"] is True
    assert ver_body["username"] == "first.qr.user"
    enroll_mfa_token = ver_body["enroll_mfa_token"]
    assert enroll_mfa_token
    assert "sr_session" not in ver_r.cookies
    assert pc.get("/api/auth/me").status_code == 401

    # Step 3: Mandatory Face Enrollment via QR -> phone submits -> PC poll issues sr_session!
    qr_r = pc.post("/api/auth/face/enroll-mfa/qr", json={"enroll_mfa_token": enroll_mfa_token})
    assert qr_r.status_code == 200, qr_r.text
    qr_data = qr_r.json()
    assert qr_data["kind"] == "enroll"
    assert "/?face_auth=" in qr_data["qr_url"]

    # Poll before phone submits -> pending, NO cookie
    p0 = pc.post("/api/auth/face/enroll-mfa/poll", json={"poll_token": qr_data["poll_token"]})
    assert p0.status_code == 200
    assert p0.json()["status"] == "pending"
    assert "sr_session" not in p0.cookies

    # Phone submits face frames
    phone = TestClient(client.app, base_url="https://testserver")
    sub_r = phone.post(
        "/api/auth/face/session/submit",
        json={"qr_token": qr_data["qr_token"], "frame1": DUMMY_FRAME_1, "frame2": DUMMY_FRAME_2, "label": "گوشی ورود اول"},
    )
    assert sub_r.status_code == 200, sub_r.text
    assert sub_r.json()["status"] == "verified"

    # PC polls -> approved + sr_session cookie issued!
    p1 = pc.post("/api/auth/face/enroll-mfa/poll", json={"poll_token": qr_data["poll_token"]})
    assert p1.status_code == 200, p1.text
    assert p1.json()["status"] == "approved"
    assert p1.json()["ok"] is True
    assert p1.json()["user"] == "first.qr.user"
    assert "sr_session" in p1.cookies

    me = pc.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["user"] == "first.qr.user"
    assert me.json()["face_count"] == 1

    audits = client.get("/api/admin/audit", params={"actor": "first.qr.user", "action": "login"}).json()["rows"]
    assert any(row["detail"].get("auth_method") == "otp_then_face_qr_enroll" for row in audits)

    # Replay poll -> used, NO new session
    pc2 = TestClient(client.app, base_url="https://testserver")
    p2 = pc2.post("/api/auth/face/enroll-mfa/poll", json={"poll_token": qr_data["poll_token"]})
    assert p2.status_code == 200
    assert p2.json()["status"] == "used"
    assert "sr_session" not in p2.cookies


def test_first_time_login_direct_approve_then_direct_face_enroll_completes_login(client, monkeypatch):
    role_id = _mkrole(client, "مدیران ورود اول مستقیم", passkey_policy="optional")
    _mkuser(client, "first.dir.user", role_id, display_name="کاربر مستقیم")

    emb = _unit_vec(909)
    monkeypatch.setattr(face_auth, "verify_liveness_and_extract", lambda f1, f2, action: emb.copy())

    pc = TestClient(client.app, base_url="https://testserver")
    s1 = pc.post("/api/auth/login", json={"username": "first.dir.user", "password": TEST_PASSWORD})
    assert s1.status_code == 200
    assert s1.json()["mfa_required"] is True
    assert s1.json()["first_time_enrollment"] is True
    assert "sr_session" not in s1.cookies

    # Admin direct approval -> otp/poll returns status='enroll_required' + enroll_mfa_token (NO cookie!)
    req_tok = pc.post("/api/auth/passkey/otp/request", json={"username": "first.dir.user"}).json()["request_token"]
    req_id = client.get("/api/admin/passkeys/otp-requests").json()["requests"][0]["id"]
    assert client.post(f"/api/admin/passkeys/otp-requests/{req_id}/approve-direct").status_code == 200

    poll_r = pc.post("/api/auth/passkey/otp/poll", json={"request_token": req_tok})
    assert poll_r.status_code == 200, poll_r.text
    poll_body = poll_r.json()
    assert poll_body["status"] == "enroll_required"
    assert poll_body["enroll_required"] is True
    enroll_mfa_token = poll_body["enroll_mfa_token"]
    assert "sr_session" not in poll_r.cookies
    assert pc.get("/api/auth/me").status_code == 401

    # Direct camera face enrollment completes login and issues sr_session!
    enr_r = pc.post(
        "/api/auth/face/enroll-mfa/direct",
        json={
            "enroll_mfa_token": enroll_mfa_token,
            "frame1_b64": DUMMY_FRAME_1,
            "frame2_b64": DUMMY_FRAME_2,
            "label": "وب‌کم مستقیم",
        },
    )
    assert enr_r.status_code == 200, enr_r.text
    assert enr_r.json()["ok"] is True
    assert "sr_session" in enr_r.cookies

    me = pc.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["user"] == "first.dir.user"
    assert me.json()["face_count"] == 1

    audits = client.get("/api/admin/audit", params={"actor": "first.dir.user", "action": "login"}).json()["rows"]
    assert any(row["detail"].get("auth_method") == "otp_then_face_enroll" for row in audits)

    # Single-use enroll_mfa_token cannot be reused
    replay = pc.post(
        "/api/auth/face/enroll-mfa/direct",
        json={
            "enroll_mfa_token": enroll_mfa_token,
            "frame1_b64": DUMMY_FRAME_1,
            "frame2_b64": DUMMY_FRAME_2,
        },
    )
    assert replay.status_code == 401


def test_face_probe_auth_guards_and_yunet_guidance(client, monkeypatch):
    role_id = _mkrole(client, "مدیران پروب زنده", passkey_policy="optional")
    user = _mkuser(client, "face.probe.user", role_id, display_name="کاربر پروب")

    # 1. Unauthenticated / invalid-token calls MUST be rejected with 401
    anon = TestClient(client.app, base_url="https://testserver")
    r_unauth = anon.post("/api/auth/face/probe", json={"frame_b64": DUMMY_FRAME_1, "step": 1})
    assert r_unauth.status_code == 401
    r_bad_tok = anon.post(
        "/api/auth/face/probe",
        json={"frame_b64": DUMMY_FRAME_1, "step": 1, "mfa_token": "not-a-valid-mfa-token"},
    )
    assert r_bad_tok.status_code == 401

    # Mock YuNet detector (skipping real ONNX & SFace) to exercise real probe_frame() geometry
    detected_faces: list = []

    class FakeDetector:
        def setInputSize(self, size):
            self.size = size

        def detect(self, img):
            if not detected_faces:
                return 1, None
            return 1, np.asarray(detected_faces, dtype=np.float32)

    class FakeCv2:
        IMREAD_COLOR = 1
        INTER_AREA = 3

        @staticmethod
        def imdecode(buf, flags):
            return np.zeros((240, 320, 3), dtype=np.uint8)

        @staticmethod
        def resize(img, size, interpolation=None):
            return np.zeros((size[1], size[0], 3), dtype=np.uint8)

    monkeypatch.setattr(face_auth, "_load_detector", lambda: (FakeCv2, FakeDetector()))

    # 2. Valid mfa_token -> step 1 frontal OK
    s1 = anon.post("/api/auth/login", json={"username": "face.probe.user", "password": TEST_PASSWORD})
    assert s1.status_code == 200
    mfa_token = s1.json()["mfa_token"]

    # No face
    detected_faces[:] = []
    r0 = anon.post(
        "/api/auth/face/probe",
        json={"frame_b64": DUMMY_FRAME_1, "step": 1, "mfa_token": mfa_token},
    )
    assert r0.status_code == 200, r0.text
    assert r0.json()["ok"] is False
    assert r0.json()["face_count"] == 0
    assert "چهره‌ای در کادر نیست" in r0.json()["hint"]

    # Centered frontal face: x=100, y=50, w=120, h=140; right_eye_x=135, left_eye_x=185, nose_x=160 -> yaw=0.5
    detected_faces[:] = [[100, 50, 120, 140, 135, 95, 185, 95, 160, 120, 140, 150, 180, 150, 0.98]]
    r1 = anon.post(
        "/api/auth/face/probe",
        json={"frame_b64": DUMMY_FRAME_1, "step": 1, "mfa_token": mfa_token},
    )
    assert r1.status_code == 200, r1.text
    b1 = r1.json()
    assert b1["ok"] is True
    assert b1["face_count"] == 1
    assert b1["yaw"] == pytest.approx(0.5, abs=0.01)
    assert "ثبت خودکار" in b1["hint"]

    # Step 2 with no head turn (same yaw=0.5 vs base_yaw=0.5) -> ok=False
    r2_still = anon.post(
        "/api/auth/face/probe",
        json={"frame_b64": DUMMY_FRAME_2, "step": 2, "base_yaw": b1["yaw"], "mfa_token": mfa_token},
    )
    assert r2_still.status_code == 200
    assert r2_still.json()["ok"] is False
    assert "بچرخانید" in r2_still.json()["hint"]

    # Step 2 with head turn (nose_x=175 -> yaw=0.8, delta=0.3 >= 0.075) -> ok=True
    detected_faces[:] = [[100, 50, 120, 140, 135, 95, 185, 95, 175, 120, 140, 150, 180, 150, 0.98]]
    r2_turn = anon.post(
        "/api/auth/face/probe",
        json={"frame_b64": DUMMY_FRAME_2, "step": 2, "base_yaw": b1["yaw"], "mfa_token": mfa_token},
    )
    assert r2_turn.status_code == 200
    assert r2_turn.json()["ok"] is True
    assert "تأیید شد" in r2_turn.json()["hint"]

    # 3. Valid enroll_mfa_token -> authorized (200)
    req_tok = anon.post("/api/auth/passkey/otp/request", json={"username": "face.probe.user"}).json()["request_token"]
    req_id = client.get("/api/admin/passkeys/otp-requests").json()["requests"][0]["id"]
    otp_code = client.post(f"/api/admin/passkeys/otp-requests/{req_id}/approve-otp").json()["otp"]
    enroll_tok = anon.post(
        "/api/auth/passkey/otp/verify",
        json={"request_token": req_tok, "otp": otp_code},
    ).json()["enroll_mfa_token"]
    r_enr = anon.post(
        "/api/auth/face/probe",
        json={"frame_b64": DUMMY_FRAME_1, "step": 1, "enroll_mfa_token": enroll_tok},
    )
    assert r_enr.status_code == 200

    # 4. Authenticated session cookie -> authorized (200)
    uc = _login_client(client.app, "face.probe.user", admin_client=client, user_id=user["id"])
    r_sess = uc.post("/api/auth/face/probe", json={"frame_b64": DUMMY_FRAME_1, "step": 1})
    assert r_sess.status_code == 200
    assert r_sess.json()["face_count"] == 1


def test_embedding_encryption_roundtrip_and_legacy_fallback(monkeypatch):
    from cryptography.fernet import Fernet

    vec = _unit_vec(77)

    # 1. Legacy plaintext mode when SR_FACE_ENC_KEY is unset
    monkeypatch.delenv("SR_FACE_ENC_KEY", raising=False)
    plain_b64 = face_auth.encode_embedding(vec)
    assert not plain_b64.startswith("enc:v1:")
    assert float(np.dot(face_auth.decode_embedding(plain_b64), vec)) == pytest.approx(1.0, abs=1e-5)

    # 2. Encrypted mode with SR_FACE_ENC_KEY set
    key1 = Fernet.generate_key().decode("ascii")
    monkeypatch.setenv("SR_FACE_ENC_KEY", key1)
    enc = face_auth.encode_embedding(vec)
    assert enc.startswith("enc:v1:")
    assert float(np.dot(face_auth.decode_embedding(enc), vec)) == pytest.approx(1.0, abs=1e-5)
    # Legacy plaintext rows remain readable even after encryption is enabled
    assert float(np.dot(face_auth.decode_embedding(plain_b64), vec)) == pytest.approx(1.0, abs=1e-5)

    # 3. Missing or wrong key fails loudly with HTTP 500 instead of silently corrupting vectors
    monkeypatch.delenv("SR_FACE_ENC_KEY", raising=False)
    with pytest.raises(HTTPException) as missing_exc:
        face_auth.decode_embedding(enc)
    assert missing_exc.value.status_code == 500

    monkeypatch.setenv("SR_FACE_ENC_KEY", Fernet.generate_key().decode("ascii"))
    with pytest.raises(HTTPException) as wrong_exc:
        face_auth.decode_embedding(enc)
    assert wrong_exc.value.status_code == 500

