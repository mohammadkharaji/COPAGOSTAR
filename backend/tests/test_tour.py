"""RBAC, user isolation, and SQLite/PG syntax tests for onboarding tour sync (`/api/tour/*`)."""
from __future__ import annotations

from fastapi.testclient import TestClient

from test_api import TEST_PASSWORD, build_client, make_row

S = "SRSalesProcedure1405"


def _login(app, username: str) -> TestClient:
    c = TestClient(app, base_url="https://testserver")
    r = c.post("/api/auth/login", json={"username": username, "password": TEST_PASSWORD})
    assert r.status_code == 200, r.text
    return c


def test_tour_state_rbac_and_per_user_isolation(tmp_path, monkeypatch):
    admin = build_client(
        tmp_path,
        monkeypatch,
        {"sr_kg_140507": [make_row(S, "1", "C1", "1000", "10", branch="شعبه تهران", sup="سرپرست ۱")]},
    )

    # Create two non-admin users (one B2B club user, one branch-scoped analyst)
    r_b2b = admin.post(
        "/api/admin/roles",
        json={"name": "باشگاه تست", "pages": ["club_b2b"], "cores": ["kg"], "scope_mode": "all", "passkey_policy": "off"},
    )
    assert r_b2b.status_code == 201, r_b2b.text
    assert admin.post(
        "/api/admin/users",
        json={"username": "b2b.tour", "display_name": "مشتری تست", "password": TEST_PASSWORD, "role_id": r_b2b.json()["id"]},
    ).status_code == 201

    r_branch = admin.post(
        "/api/admin/roles",
        json={"name": "تحلیل‌گر شعبه", "pages": ["overview", "target"], "cores": ["kg"], "scope_mode": "branch", "passkey_policy": "off"},
    )
    assert r_branch.status_code == 201, r_branch.text
    assert admin.post(
        "/api/admin/users",
        json={
            "username": "mgr.tour",
            "display_name": "مدیر شعبه تست",
            "password": TEST_PASSWORD,
            "role_id": r_branch.json()["id"],
            "branches": ["شعبه تهران"],
        },
    ).status_code == 201

    # Unauthenticated client must get 401
    anon = TestClient(admin.app, base_url="https://testserver")
    assert anon.get("/api/tour/state").status_code == 401

    u1 = _login(admin.app, "b2b.tour")
    u2 = _login(admin.app, "mgr.tour")

    # Initial empty state for u1
    r1 = u1.get("/api/tour/state")
    assert r1.status_code == 200
    assert r1.json()["tours"] == {}

    # u1 saves completed welcome tour; u2 must NOT see u1's progress
    save1 = u1.post(
        "/api/tour/state",
        json={"tour_id": "welcome", "status": "completed", "version": 1, "last_step": 3},
    )
    assert save1.status_code == 200, save1.text
    assert save1.json()["tour"]["status"] == "completed"

    assert u1.get("/api/tour/state").json()["tours"]["welcome"]["status"] == "completed"
    assert u2.get("/api/tour/state").json()["tours"] == {}

    # u2 skips welcome and completes overview
    assert u2.post(
        "/api/tour/state",
        json={"tour_id": "welcome", "status": "skipped", "version": 1, "last_step": 1},
    ).status_code == 200
    assert u2.post(
        "/api/tour/state",
        json={"tour_id": "overview", "status": "completed", "version": 1, "last_step": 4},
    ).status_code == 200

    # Non-admin must be blocked (403) from /api/admin/tour/stats
    assert u1.get("/api/admin/tour/stats").status_code == 403
    assert u2.get("/api/admin/tour/stats").status_code == 403

    # Admin can inspect aggregate adoption stats
    stats = admin.get("/api/admin/tour/stats")
    assert stats.status_code == 200, stats.text
    body = stats.json()
    assert body["active_users"] == 2
    assert body["welcome_completed"] == 1
    assert body["welcome_skipped"] == 1
    assert body["welcome_completion_rate"] == 50.0
    by_id = {row["tour_id"]: row for row in body["by_tour"]}
    assert by_id["welcome"]["completed"] == 1
    assert by_id["welcome"]["skipped"] == 1
    assert by_id["overview"]["completed"] == 1

    # u1 resets only welcome tour -> u2 stays intact
    res = u1.post("/api/tour/reset", json={"tour_id": "welcome"})
    assert res.status_code == 200
    assert u1.get("/api/tour/state").json()["tours"] == {}
    assert u2.get("/api/tour/state").json()["tours"]["welcome"]["status"] == "skipped"

    # Invalid tour_id is rejected
    bad = u1.post("/api/tour/state", json={"tour_id": "bad id!", "status": "completed"})
    assert bad.status_code == 400


def test_tour_labels_cover_all_rbac_pages():
    from app import rbac, tour

    missing = [pid for pid in rbac.PAGES if pid not in tour._TOUR_LABELS]
    assert missing == [], f"Missing _TOUR_LABELS entries for pages: {missing}"
    assert "welcome" in tour._TOUR_LABELS
    assert "whats_new" in tour._TOUR_LABELS
