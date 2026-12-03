"""Phase 3 & 4 Batch B tests: rank_supervisor, supervisor self-service, next_id EGM sequences."""
from __future__ import annotations

from pathlib import Path

import pytest
from test_phase1_security_and_fixes import _create_role_and_user, _setup_multi_branch_db

from app import club_ladder_report, club_store, db, query_helpers


def test_p4_club_supervisor_peer_rank_and_self_service(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    admin = _setup_multi_branch_db(tmp_path, monkeypatch)
    con = db.connect()
    try:
        con.execute("UPDATE fact_target SET supervisor='سرپرست الف' WHERE core='کوپا گستر' AND month='140508'")
    finally:
        con.close()
    club_ladder_report.clear_cache()

    ladder_cfg = {
        "kpis": [{"key": "rial", "label": "فروش", "metric": "rial", "direction": "asc", "weight": 1.0, "ladder": [[0.5, 10], [1.0, 20]]}],
        "grade_bands": [{"grade": "B", "min_rial": 0}, {"grade": "A", "min_rial": 1000}],
        "prize_table": [{"rank_from": 1, "rank_to": 3, "amount": 5000000}],
    }
    # Create a visitor ladder plan and check leaderboard returns rank_supervisor
    r_plan = admin.post("/api/club/visitor/plans", json={
        "core": "kg", "name": "نردبان سرپرستی تستی", "plan_type": "ladder",
        "role_level": "visitor", "start_key": 14050801, "end_key": 14050830,
        "target_points": 100, "config": ladder_cfg,
    })
    assert r_plan.status_code in (200, 201), r_plan.text
    plan_id = r_plan.json()["id"]
    lb = admin.get("/api/club/visitor/points", params={"plan_id": plan_id}).json()
    assert lb["available"] is True
    assert all("rank_supervisor" in row for row in lb["rows"])

    # Supervisor-scoped user can view supervisor role_level scorecard via /api/club/visitor/team
    r_sup = admin.post("/api/club/visitor/plans", json={
        "core": "kg", "name": "نردبان سرپرست", "plan_type": "ladder",
        "role_level": "supervisor", "start_key": 14050801, "end_key": 14050830,
        "target_points": 100, "config": ladder_cfg,
    })
    assert r_sup.status_code in (200, 201), r_sup.text
    sup_client = _create_role_and_user(
        admin, "سرپرست باشگاه", "supervisor", ["club_visitor"], "sup.club", supervisors=["سرپرست الف"]
    )
    res_team = sup_client.get("/api/club/visitor/team")
    assert res_team.status_code == 200
    assert res_team.json()["code"] == "سرپرست الف"
    assert res_team.json()["plan"]["role_level"] == "supervisor"


def test_p4_club_egm_next_id_never_reuses_deleted_ids_and_exposes_safe_rules(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    admin = _setup_multi_branch_db(tmp_path, monkeypatch)

    r1 = admin.post("/api/club/visitor/egm/rules", json={
        "name": "قانون تست ۱", "event_type": "invoice_posted", "xp_delta": 10, "coin_delta": 5,
        "anti_fraud": {"secret_cap": 999},
    }).json()
    id1 = r1["id"]
    assert admin.delete(f"/api/club/visitor/egm/rules/{id1}").status_code == 200
    r2 = admin.post("/api/club/visitor/egm/rules", json={
        "name": "قانون تست ۲", "event_type": "invoice_posted", "xp_delta": 15, "coin_delta": 8,
    }).json()
    assert r2["id"] > id1  # monotonic even after deletion

    prof = admin.get("/api/club/visitor/egm/profile", params={"code": "V1", "core": "kg"}).json()
    assert "active_rules" in prof
    assert len(prof["active_rules"]) >= 1
    assert "anti_fraud" not in prof["active_rules"][0]

    red_shared = admin.get("/api/admin/club/redemptions", params={"kind": "visitor"})
    assert red_shared.status_code == 200
    assert "redemptions" in red_shared.json()
