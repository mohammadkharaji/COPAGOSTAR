"""Tests for Scorecard v3: inverse ladder, channel relaxation, coverage fallback, freeze/unfreeze snapshots, overrides."""
from __future__ import annotations

from pathlib import Path
import pytest

from app import club_ladder, club_ladder_report, club_store
from test_api import build_client, make_row


def test_inverse_ladder_and_channel_relaxation():
    cfg = club_ladder.LadderConfig(
        kpis=[
            club_ladder.Kpi(
                key="collection", label="دوره وصول", metric="collection_days", direction="desc",
                weight=1.0, ladder=[[25, 25.0], [32, 19.23], [40, 14.79], [50, 8.75]],
                channel_relaxation={"هورکا": 1.20},
            )
        ],
        grade_bands=[],
        prize_table=[],
    )
    # Standard channel: 28 days <= 32 -> 19.23; 55 days -> 0; None/0 -> 0 (never 25!)
    assert club_ladder.month_score(cfg, {"collection": (None, 28)}, 0, channel="عمده")[0] == 19.23
    assert club_ladder.month_score(cfg, {"collection": (None, 55)}, 0, channel="عمده")[0] == 0.0
    assert club_ladder.month_score(cfg, {"collection": (None, 0)}, 0, channel="عمده")[0] == 0.0

    # HoReCa 20% relaxation: 25 * 1.20 = 30 days -> 28 days gets full 25.0!
    assert club_ladder.month_score(cfg, {"collection": (None, 28)}, 0, channel="هورکا")[0] == 25.0

    # Invalid ascending scores for desc ladder rejected
    with pytest.raises(ValueError):
        club_ladder.LadderConfig(
            kpis=[club_ladder.Kpi(key="c", label="x", metric="collection_days", direction="desc", weight=1.0, ladder=[[25, 10], [35, 20]])],
            grade_bands=[], prize_table=[],
        )


def test_freeze_unfreeze_and_overrides(tmp_path: Path, monkeypatch):
    sales = {
        "sr_kg_140507": [
            make_row("SRSalesProcedure1405", "i1", "C1", "100000000", "10", vcode="V1", vname="علی", date="1405/07/10"),
            make_row("SRSalesProcedure1405", "i2", "C2", "100000000", "10", vcode="V1", vname="علی", date="1405/07/15"),
        ],
        "sr_kg_140508": [
            make_row("SRSalesProcedure1405", "i3", "C1", "50000000", "5", vcode="V1", vname="علی", date="1405/08/05"),
        ],
    }
    admin = build_client(tmp_path, monkeypatch, sales)
    club_store._ready.clear()
    club_ladder_report.clear_cache()

    # Seed fact_target and dim_product for 140507
    from app.db import connect
    con = connect()
    try:
        con.execute("INSERT INTO dim_product VALUES ('P1', 'P1', 'گروه۱', 'گروه۱', 'گروه۱', 'B1', 'T1', '1', 'کارتن', '1')")
        con.execute("UPDATE fact_sales SET unique_product_code='P1', product_code='P1'")
        con.execute(
            "INSERT INTO fact_target VALUES ('t1', 'کوپا گستر', '140507', 'تهران', 'L1', 'گروه۱', 'گروه۱', 'V1', 'علی', 'S1', 'M1', 200000000, NULL)"
        )
    finally:
        con.close()

    res = admin.post("/api/club/visitor/plans", json={
        "name": "طرح پاییز", "core": "kg", "start_key": 14050701, "end_key": 14050830,
        "plan_type": "ladder",
        "config": {
            "kpis": [
                {"key": "rial", "label": "ریالی", "metric": "rial", "weight": 0.7, "ladder": [[0.6, 8.75], [1.0, 25.0]]},
                {"key": "newc", "label": "مشتری جدید", "metric": "new_customers", "weight": 0.3, "ladder": [[1, 10.0], [2, 25.0]]},
            ],
            "grade_bands": [{"grade": "C", "min_rial": 0}, {"grade": "A", "min_rial": 500000000}],
            "prize_table": [],
        },
    })
    assert res.status_code == 201
    pid = res.json()["id"]

    # Override visitor grade to A and channel to هورکا
    ov = admin.put("/api/admin/club/visitor/overrides", json={"core": "kg", "visitor_code": "V1", "grade": "A", "channel": "هورکا"})
    assert ov.status_code == 200

    # Freeze month 140507
    frz = admin.post("/api/admin/club/visitor/snapshots/freeze", json={"plan_id": pid, "month": "140507"})
    assert frz.status_code == 200 and frz.json()["frozen_count"] == 1

    sc = admin.get("/api/club/visitor/scorecard", params={"plan_id": pid, "code": "V1", "month": "140507"}).json()
    assert sc["month_frozen"] is True
    assert sc["grade"] == "A"
    assert sc["channel"] == "هورکا"
    # 100% rial (25 * 0.7 = 17.5) + 2 new customers (25 * 0.3 = 7.5) = 25.0
    assert sc["months"]["140507"] == 25.0

    # Unfreeze month 140507
    unfrz = admin.post("/api/admin/club/visitor/snapshots/unfreeze", json={"plan_id": pid, "month": "140507", "reason": "اصلاح تارگت"})
    assert unfrz.status_code == 200 and unfrz.json()["removed"] == 1
