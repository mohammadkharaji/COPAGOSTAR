"""Tests for the modular EGM Rule Engine, Dual Economy (XP/Coin), Tiers/Decay, Anti-Fraud, and API."""
from __future__ import annotations

from pathlib import Path

from app import club_egm_engine as engine
from app import club_store
from test_api import build_client, make_row


def test_rule_engine_multiplier_cap_and_antifraud():
    rules = [
        engine.RuleSpec(
            id=1, name="ویزیت GPS", event_type="visit_checkin", condition={},
            xp_delta=10.0, coin_delta=5.0, multiplier=1.0, daily_cap=15.0,
            anti_fraud={"min_duration_sec": 120, "max_gps_distance_m": 250}, active=True,
        ),
        engine.RuleSpec(
            id=2, name="کالای استراتژیک", event_type="strategic_product", condition={"brand": "Laziz"},
            xp_delta=15.0, coin_delta=8.0, multiplier=2.0, daily_cap=None,
            anti_fraud={}, active=True,
        ),
        engine.RuleSpec(
            id=3, name="جریمه مرجوعی", event_type="invoice_return", condition={},
            xp_delta=-10.0, coin_delta=-5.0, multiplier=1.0, daily_cap=None,
            anti_fraud={}, active=True,
        ),
    ]

    # Anti-fraud rejects short visit (< 120s)
    st, reason, entries = engine.evaluate_event("visit_checkin", {"duration_sec": 45, "gps_distance_m": 50}, rules, {})
    assert st == "rejected_fraud"
    assert "مدت زمان" in reason
    assert entries == []

    # Valid visit earns 10 XP, 5 Coin; second visit hits daily cap (remaining 5 XP)
    daily = {}
    st1, _, e1 = engine.evaluate_event("visit_checkin", {"duration_sec": 180, "gps_distance_m": 50}, rules, daily)
    assert st1 == "processed" and e1[0]["xp_delta"] == 10.0
    st2, _, e2 = engine.evaluate_event("visit_checkin", {"duration_sec": 180, "gps_distance_m": 50}, rules, daily)
    assert st2 == "processed" and e2[0]["xp_delta"] == 5.0 and e2[0]["coin_delta"] == 2.5

    # Strategic product 2x multiplier + tier coin multiplier 1.25
    st3, _, e3 = engine.evaluate_event("strategic_product", {"brand": "Laziz"}, rules, {}, tier_coin_multiplier=1.25)
    assert st3 == "processed" and e3[0]["xp_delta"] == 30.0 and e3[0]["coin_delta"] == 20.0

    # Return clawback
    st4, _, e4 = engine.evaluate_event("invoice_return", {}, rules, {})
    assert st4 == "processed" and e4[0]["entry_type"] == "clawback" and e4[0]["xp_delta"] == -10.0


def test_tier_and_inactivity_decay():
    tiers = [
        {"tier_key": "bronze", "label": "برنزی", "min_xp": 0.0, "coin_multiplier": 1.0},
        {"tier_key": "silver", "label": "نقره‌ای", "min_xp": 500.0, "coin_multiplier": 1.1},
        {"tier_key": "gold", "label": "طلایی", "min_xp": 1500.0, "coin_multiplier": 1.25},
    ]
    active = engine.compute_tier_and_decay(600.0, 14050801, 14050810, tiers)
    assert active["current_tier"]["tier_key"] == "silver"
    assert active["decay_applied"] is False

    # 35 days inactive -> 10% XP decay drops 520 XP to 468 XP (back to bronze)
    decayed = engine.compute_tier_and_decay(520.0, 14050701, 14050806, tiers)
    assert decayed["decay_applied"] is True
    assert decayed["decay_amount"] == 52.0
    assert decayed["effective_xp"] == 468.0
    assert decayed["current_tier"]["tier_key"] == "bronze"


def test_egm_api_profile_events_and_redeem(tmp_path: Path, monkeypatch):
    rows = [make_row("SRSalesProcedure1405", "i1", "C1", "2000000", "2", vcode="V100", vname="ویزیتور صد", date="1405/08/15")]
    admin = build_client(tmp_path, monkeypatch, {"sr_kg_140508": rows})
    club_store._ready.clear()
    # Pin "today" to the event month: the wall clock would otherwise trigger the 30-day decay.
    monkeypatch.setattr("app.club_egm._today_jdate", lambda: 14050815)

    assert admin.put("/api/club/link", json={"username": "vis1", "kind": "visitor", "code": "V100"}).status_code == 200
    for i in range(1, 10):
        ev = admin.post("/api/club/visitor/egm/events", json={
            "event_id": f"ev-{i}", "visitor_code": "V100", "event_type": "new_customer",
            "jdate_key": 14050815, "payload": {},
        })
        assert ev.status_code == 200 and ev.json()["status"] == "processed"

    prof = admin.get("/api/club/visitor/egm/profile", params={"code": "V100"})
    assert prof.status_code == 200
    body = prof.json()
    # 9 new_customer (450 XP, 225 Coin) + 1 synced invoice_sale from fact_sales (10 XP, 5 Coin)
    assert body["xp"] == 460.0
    assert body["coin"] == 230.0

    # Create a visitor user and redeem a 200-coin voucher
    roles_resp = admin.get("/api/admin/roles").json()
    roles_list = roles_resp if isinstance(roles_resp, list) else roles_resp.get("roles", [])
    role = next((x for x in roles_list if x["name"] == "Sales Power Club"), None)
    if role is None:
        r_res = admin.post("/api/admin/roles", json={"name": "Sales Power Club", "pages": ["club_visitor"], "cores": ["kg"]})
        assert r_res.status_code == 201
        role = r_res.json()
    assert admin.post("/api/admin/users", json={
        "username": "vis1", "display_name": "ویزیتور صد", "password": "secret123", "role_id": role["id"]
    }).status_code == 201
    from fastapi.testclient import TestClient
    from app.api import app
    vis = TestClient(app, base_url="https://testserver")
    assert vis.post("/api/auth/login", json={"username": "vis1", "password": "secret123"}).status_code == 200
    red = vis.post("/api/club/visitor/egm/redeem", json={"reward_id": 2})  # 200 coin voucher
    assert red.status_code == 200 and red.json()["ok"] is True
    prof2 = vis.get("/api/club/visitor/egm/profile").json()
    assert prof2["coin"] == 30.0
    assert len(prof2["redemptions"]) == 1


def test_b2b_customer_club_egm_sync_and_rules(tmp_path: Path, monkeypatch):
    rows = [
        make_row("SRSalesProcedure1405", "b1", "CUST1", "15000000", "10", vcode="V1", vname="علی", date="1405/08/10"),
    ]
    admin = build_client(tmp_path, monkeypatch, {"sr_kg_140508": rows})
    club_store._ready.clear()
    monkeypatch.setattr("app.club_egm._today_jdate", lambda: 14050815)

    rules = admin.get("/api/club/b2b/egm/rules").json()["rules"]
    assert any(r["event_type"] == "basket_diversity" for r in rules)

    prof = admin.get("/api/club/b2b/egm/profile", params={"code": "CUST1"}).json()
    assert prof["kind"] == "b2b"
    assert prof["xp"] >= 10.0
    assert len(prof["rewards"]) == 3
