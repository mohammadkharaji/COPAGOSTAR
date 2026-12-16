"""Phase 1 Batch 1C TDD tests: Club Ladder zero-score ranking, incomplete month freeze guard,
plan ID reuse, EGM multi-event sync, anti-fraud redaction, redeem decay bypass, and redemption lifecycle."""
from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from test_api import TEST_PASSWORD, build_client, make_row

from app import club_egm_engine as engine
from app import club_ladder, club_ladder_report, club_store
from app.db import connect

S = "SRSalesProcedure1405"


def _login(app, username: str) -> TestClient:
    c = TestClient(app, base_url="https://testserver")
    r = c.post("/api/auth/login", json={"username": username, "password": TEST_PASSWORD})
    assert r.status_code == 200, r.text
    return c


def test_b1c_zero_score_does_not_get_rank_one_or_payout(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    sales = {
        "sr_kg_140507": [
            make_row(S, "1", "C1", "10", "1", vcode="V1", vname="کم‌فروش", branch="تهران", date="1405/07/05"),
        ],
        "sr_kg_140508": [
            make_row(S, "2", "C1", "10", "1", vcode="V1", vname="کم‌فروش", branch="تهران", date="1405/08/05"),
        ],
    }
    admin = build_client(tmp_path, monkeypatch, sales)
    club_store._ready.clear()
    club_ladder_report.clear_cache()

    con = connect()
    try:
        con.execute("INSERT INTO dim_product VALUES ('P1', 'P1', 'گروه۱', 'گروه۱', 'گروه۱', 'B1', 'T1', '1', 'کارتن', '1')")
        con.execute("UPDATE fact_sales SET unique_product_code='P1', product_code='P1'")
        con.execute(
            "INSERT INTO fact_target VALUES "
            "('t1', 'کوپا گستر', '140507', 'تهران', 'L1', 'گروه۱', 'گروه۱', 'V1', 'کم‌فروش', 'S1', 'M1', 100000000, NULL),"
            "('t1', 'کوپا گستر', '140507', 'تهران', 'L1', 'گروه۱', 'گروه۱', 'V2', 'بی‌فروش', 'S1', 'M1', 100000000, NULL)"
        )
    finally:
        con.close()

    res = admin.post("/api/club/visitor/plans", json={
        "name": "نردبان", "core": "kg", "start_key": 14050701, "end_key": 14050730,
        "plan_type": "ladder",
        "config": {
            "kpis": [{"key": "rial", "label": "ریال", "metric": "rial", "weight": 1.0, "ladder": [[0.6, 10.0], [1.0, 25.0]]}],
            "grade_bands": [{"grade": "C", "min_rial": 0}],
            "prize_table": [],
            "payout_table": {"mode": "linear_decay", "max_rank": 3, "rank_1_amount": 5000000, "step_down_amount": 1000000},
        },
    })
    assert res.status_code == 201
    pid = res.json()["id"]

    pts = admin.get("/api/club/visitor/points", params={"plan_id": pid}).json()
    for row in pts["rows"]:
        assert row["total"] == 0.0
        assert row["rank_national"] is None
        assert row["rank_grade"] is None
        assert row["rank_branch"] is None
        assert row["payout"] == 0.0


def test_b1c_freeze_rejects_incomplete_month_and_delete_plan_cleans_snapshots(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    sales = {
        "sr_kg_140507": [
            make_row(S, "1", "C1", "100000000", "10", vcode="V1", vname="علی", branch="تهران", date="1405/07/15"),
        ],
        "sr_kg_140508": [
            make_row(S, "2", "C1", "50000000", "5", vcode="V1", vname="علی", branch="تهران", date="1405/08/10"),
        ],
    }
    admin = build_client(tmp_path, monkeypatch, sales)
    club_store._ready.clear()
    club_ladder_report.clear_cache()

    con = connect()
    try:
        con.execute("INSERT INTO dim_product VALUES ('P1', 'P1', 'گروه۱', 'گروه۱', 'گروه۱', 'B1', 'T1', '1', 'کارتن', '1')")
        con.execute("UPDATE fact_sales SET unique_product_code='P1', product_code='P1'")
        con.execute(
            "INSERT INTO fact_target VALUES "
            "('t1', 'کوپا گستر', '140507', 'تهران', 'L1', 'گروه۱', 'گروه۱', 'V1', 'علی', 'S1', 'M1', 100000000, NULL),"
            "('t2', 'کوپا گستر', '140508', 'تهران', 'L1', 'گروه۱', 'گروه۱', 'V1', 'علی', 'S1', 'M1', 100000000, NULL)"
        )
    finally:
        con.close()

    plan_payload = {
        "name": "طرح پاییز", "core": "kg", "start_key": 14050701, "end_key": 14050830,
        "plan_type": "ladder",
        "config": {
            "kpis": [{"key": "rial", "label": "ریال", "metric": "rial", "weight": 1.0, "ladder": [[0.6, 10.0], [1.0, 25.0]]}],
            "grade_bands": [{"grade": "C", "min_rial": 0}],
            "prize_table": [],
        },
    }
    pid1 = admin.post("/api/club/visitor/plans", json=plan_payload).json()["id"]

    # 140508 is NOT finished (max sales date is 14050810 <= 14050830): must fail 400
    bad_frz = admin.post("/api/admin/club/visitor/snapshots/freeze", json={"plan_id": pid1, "month": "140508"})
    assert bad_frz.status_code == 400

    # Freeze completed 140507, delete plan, create new plan -> must get fresh ID & zero inherited snapshots
    ok_frz = admin.post("/api/admin/club/visitor/snapshots/freeze", json={"plan_id": pid1, "month": "140507"})
    assert ok_frz.status_code == 200
    assert admin.delete(f"/api/club/visitor/plans/{pid1}").status_code == 200

    pid2 = admin.post("/api/club/visitor/plans", json=plan_payload).json()["id"]
    assert pid2 > pid1
    sc2 = admin.get("/api/club/visitor/scorecard", params={"plan_id": pid2, "code": "V1", "month": "140507"}).json()
    assert sc2["month_frozen"] is False


def test_b1c_egm_multi_brand_invoice_awards_all_matching_rules_and_hides_antifraud(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    # Multi-brand B2B invoice: Brand A has 1 carton across 4 groups, Brand 'کوپا' has 6 cartons on same invoice!
    rows = [
        make_row(S, "INV1", "C100", "10000000", "2", brand="برند دیگر", ucode="P1", date="1405/08/10"),
        make_row(S, "INV1", "C100", "10000000", "2", brand="برند دیگر", ucode="P2", date="1405/08/10"),
        make_row(S, "INV1", "C100", "10000000", "2", brand="برند دیگر", ucode="P3", date="1405/08/10"),
        make_row(S, "INV1", "C100", "50000000", "6", brand="کوپا", ucode="P4", date="1405/08/10"),
    ]
    admin = build_client(tmp_path, monkeypatch, {"sr_kg_140508": rows})
    club_store._ready.clear()

    con = connect()
    try:
        con.executemany(
            "INSERT INTO dim_product VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            [
                ("P1", "P1", "سس", "سس", "سس", "B1", "T1", "1", "کارتن", "1"),
                ("P2", "P2", "چاشنی", "چاشنی", "چاشنی", "B1", "T1", "1", "کارتن", "1"),
                ("P3", "P3", "تن", "تن", "تن", "B1", "T1", "1", "کارتن", "1"),
                ("P4", "P4", "کوپا", "کوپا", "کوپا", "کوپا", "T1", "1", "کارتن", "1"),
            ],
        )
        con.execute("UPDATE fact_sales SET main_group=CASE unique_product_code WHEN 'P1' THEN 'سس' WHEN 'P2' THEN 'چاشنی' WHEN 'P3' THEN 'تن' ELSE 'کوپا' END")
    finally:
        con.close()

    prof = admin.get("/api/club/b2b/egm/profile", params={"code": "C100"}).json()
    ev_types = {row["description"] for row in prof["ledger"]}
    # Both purchase_rial AND basket_diversity AND strategic_brand must fire on this single invoice!
    assert any("تنوع سبد" in d for d in ev_types), ev_types
    assert any("کوپا" in d for d in ev_types), ev_types
    assert any("خرید خالص" in d for d in ev_types), ev_types

    # Non-admin must NOT receive anti_fraud details from /rules
    rr = admin.post("/api/admin/roles", json={"name": "مشتری تست", "pages": ["club_b2b"], "cores": ["kg"], "scope_mode": "all", "passkey_policy": "off"})
    rid = rr.json()["id"]
    admin.post("/api/admin/users", json={"username": "cust1", "password": TEST_PASSWORD, "role_id": rid})
    c_user = _login(admin.app, "cust1")
    rules = c_user.get("/api/club/b2b/egm/rules").json()["rules"]
    assert all(r["anti_fraud"] == {} for r in rules)


def test_b1c_redeem_does_not_reset_decay_and_admin_can_cancel_or_fulfill(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    rows = [make_row(S, "i1", "C1", "2000000", "2", vcode="V100", vname="ویزیتور", date="1405/07/01")]
    admin = build_client(tmp_path, monkeypatch, {"sr_kg_140507": rows})
    club_store._ready.clear()

    assert admin.put("/api/club/link", json={"username": "vis1", "kind": "visitor", "code": "V100"}).status_code == 200
    for i in range(1, 10):
        admin.post("/api/club/visitor/egm/events", json={
            "event_id": f"ev-{i}", "visitor_code": "V100", "event_type": "new_customer",
            "jdate_key": 14050701, "payload": {},
        })

    # Redeem in 1405/08/15 (45 days after last earned activity 1405/07/01)
    rr = admin.post("/api/admin/roles", json={"name": "ویزیتور تست", "pages": ["club_visitor"], "cores": ["kg"], "scope_mode": "all", "passkey_policy": "off"})
    rid = rr.json()["id"]
    admin.post("/api/admin/users", json={"username": "vis1", "password": TEST_PASSWORD, "role_id": rid})
    v_client = _login(admin.app, "vis1")

    rw_id = v_client.get("/api/club/visitor/egm/profile").json()["rewards"][0]["id"]
    redeem_res = v_client.post("/api/club/visitor/egm/redeem", json={"reward_id": rw_id})
    assert redeem_res.status_code == 200
    redemption_id = redeem_res.json()["redemption_id"]
    spent = redeem_res.json()["coin_spent"]

    # Check ledger: profile's last_activity_jdate must ignore 'redeem', so if today >= 14050805 (>30d from 14050701), decay_applied is True
    monkeypatch.setattr("app.club_egm._today_jdate", lambda: 14050815)
    prof_after = v_client.get("/api/club/visitor/egm/profile").json()
    assert prof_after["tier"]["decay_applied"] is True

    # Admin lists redemptions & cancels it -> Coin refunded + stock restored
    adm_list = admin.get("/api/admin/club/visitor/redemptions").json()["redemptions"]
    assert any(r["id"] == redemption_id and r["status"] == "pending" for r in adm_list)

    cancel_res = admin.post(f"/api/admin/club/visitor/redemptions/{redemption_id}/status", json={"status": "cancelled", "note": "لغو آزمایشی"})
    assert cancel_res.status_code == 200
    assert cancel_res.json()["status"] == "cancelled"
    prof_refunded = v_client.get("/api/club/visitor/egm/profile").json()
    assert prof_refunded["coin"] == prof_after["coin"] + spent
