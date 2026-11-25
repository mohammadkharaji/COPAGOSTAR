"""Tests for Scorecard + EGM v4: 6 KPIs, pacing_bonus, return_clawback, win_back, flash_sprints, nudge, 4-level rank, payout."""
from __future__ import annotations

from pathlib import Path
from app import club_store
from test_api import build_client, make_row


def test_scorecard_v4_full_flow(tmp_path: Path, monkeypatch):
    sales = {
        "sr_kg_140505": [
            make_row("SRSalesProcedure1405", "old1", "C_DORMANT", "5000000", "5", vcode="V1", vname="علی", date="1405/05/01"),
        ],
        "sr_kg_140508": [
            # Early month (day 10 <= 15) -> hits >= 45% of 100M target -> pacing_bonus!
            make_row("SRSalesProcedure1405", "i1", "C1", "60000000", "60", vcode="V1", vname="علی", date="1405/08/10"),
            # Dormant win-back (> 60 days since 1405/05/01)
            make_row("SRSalesProcedure1405", "i2", "C_DORMANT", "50000000", "50", vcode="V1", vname="علی", date="1405/08/18"),
            # Cross-month return -> clawback!
            make_row("SRDatedSalesReturnProcedurewithVAT1405", "r1", "C1", "-5000000", "-5", vcode="V1", vname="علی", date="1405/08/20"),
        ],
    }
    admin = build_client(tmp_path, monkeypatch, sales)
    club_store._ready.clear()

    # Upload quantitative + rial targets via Admin API
    up = admin.post("/api/admin/club/visitor/v4/targets/upload", json={
        "core": "kg", "year_month": "140508",
        "rows": [{"branch": "تهران", "visitor_code": "V1", "visitor_name": "علی", "supervisor": "S1",
                  "target_rial": 100000000, "target_qty": 120, "target_coverage": 2}],
    })
    assert up.status_code == 200 and up.json()["rows_inserted"] == 1

    # Create v4 plan with linear_decay payout
    p_res = admin.post("/api/admin/club/visitor/v4/plans", json={
        "name": "نردبان جامع ۱۴۰۵", "core": "kg", "role_level": "visitor",
        "start_key": 14050801, "end_key": 14050830,
        "config": {
            "kpis": [
                {"key": "rial", "label": "ریالی کل", "metric": "rial", "weight": 0.5, "ladder": [[0.6, 8.75], [1.05, 25.0]]},
                {"key": "qty", "label": "تعدادی", "metric": "qty", "weight": 0.3, "ladder": [[0.6, 8.75], [0.9, 19.23], [1.05, 25.0]]},
                {"key": "cov", "label": "پوشش", "metric": "coverage", "weight": 0.2, "ladder": [[0.6, 8.75], [1.0, 25.0]]},
            ],
            "payout_table": {"mode": "linear_decay", "rank_1_amount": 100000000, "step_down_amount": 2000000, "max_rank": 20},
        },
    })
    assert p_res.status_code == 201
    pid = p_res.json()["id"]

    # Add 3 EGM behavioral rules
    assert admin.post("/api/admin/club/visitor/v4/rules", json={
        "plan_id": pid, "rule_type": "pacing_bonus", "name": "بونوس ضد دامپینگ",
        "rule": {"cutoff_day": 15, "min_target_pct": 0.45, "bonus_value": 1.5},
    }).status_code == 201
    assert admin.post("/api/admin/club/visitor/v4/rules", json={
        "plan_id": pid, "rule_type": "return_clawback", "name": "کسر مرجوعی",
        "rule": {"min_return_rial": 100000, "clawback_rate": 1.0},
    }).status_code == 201
    assert admin.post("/api/admin/club/visitor/v4/rules", json={
        "plan_id": pid, "rule_type": "win_back", "name": "احیای مشتری خاموش",
        "rule": {"dormant_days": 60, "min_invoice_rial": 1000000, "points_per_customer": 2.0, "monthly_cap": 10.0},
    }).status_code == 201

    # Add Flash Sprint
    assert admin.post("/api/admin/club/visitor/v4/sprints", json={
        "core": "kg", "role_level": "visitor", "title": "اسپرینت هفتگی",
        "start_key": 14050801, "end_key": 14050825, "target": {"target_value": 50}, "bonus_points": 3.0,
    }).status_code == 201

    # Assign Grade A
    assert admin.put("/api/admin/club/visitor/v4/grades", json={
        "core": "kg", "role_level": "visitor", "member_code": "V1", "grade": "A",
    }).status_code == 200

    # Check Scorecard + Nudge
    sc = admin.get("/api/club/visitor/v4/scorecard", params={"year_month": "140508", "code": "V1", "plan_id": pid}).json()
    assert sc["grade"] == "A"
    assert sc["rank_national"] == 1 and sc["rank_grade"] == 1 and sc["rank_branch"] == 1 and sc["rank_supervisor"] == 1
    assert sc["payout_rial"] == 100000000.0
    assert sc["sprint_score"] == 3.0
    assert sc["egm_bonus_score"] > 0  # +1.5 pacing +2.0 win_back -0.1 clawback

    nudge = admin.get("/api/club/visitor/v4/nudge", params={"year_month": "140508", "code": "V1", "plan_id": pid}).json()
    assert len(nudge["nudges"]) >= 1
    assert "پله" in nudge["nudges"][0]["message"]

    # Freeze snapshot
    frz = admin.post("/api/admin/club/visitor/v4/snapshots/freeze", json={"plan_id": pid, "year_month": "140508"})
    assert frz.status_code == 200 and frz.json()["frozen_count"] == 1
