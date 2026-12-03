"""Phase 2 Batch 2B TDD tests: single-member club scoring, EGM sync dedup cache, and WAL-aware db_version."""
from __future__ import annotations

from pathlib import Path

import pytest
from test_api import TEST_PASSWORD, build_client, make_row
from test_phase1_security_and_fixes import _create_role_and_user

from app import club, club_egm, club_egm_engine, club_store, query_helpers

S = "SRSalesProcedure1405"


def test_p2b_club_scores_filters_by_member_code(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    rows = {
        "sr_kg_140508": [
            make_row(S, "1", "C1", "20000000", "2", vcode="V1", vname="اول", date="1405/08/05"),
            make_row(S, "2", "C2", "50000000", "5", vcode="V2", vname="دوم", date="1405/08/06"),
        ]
    }
    admin = build_client(tmp_path, monkeypatch, rows)
    club_store._ready.clear()

    pid = admin.post("/api/club/visitor/plans", json={
        "name": "خطی", "core": "kg", "start_key": 14050801, "end_key": 14050830,
        "rial_per_point": 1000000,
    }).json()["id"]
    plan = next(p for p in club._plans("visitor") if p["id"] == pid)

    single = club._scores(plan, "visitor", member_code="V1")
    assert set(single.keys()) == {"V1"}
    assert single["V1"]["points"] == 20


def test_p2b_egm_profile_skips_redundant_sync_until_db_or_rules_change(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    rows = {"sr_kg_140508": [make_row(S, "i1", "C1", "2000000", "2", vcode="V100", vname="ویزیتور", date="1405/08/15")]}
    admin = build_client(tmp_path, monkeypatch, rows)
    club_store._ready.clear()
    club_egm._EGM_SYNC_CACHE.clear()

    calls = 0
    orig_sync = club_egm_engine.sync_sales_events

    def spy_sync(*args, **kwargs):
        nonlocal calls
        calls += 1
        return orig_sync(*args, **kwargs)

    monkeypatch.setattr(club_egm_engine, "sync_sales_events", spy_sync)

    assert admin.get("/api/club/visitor/egm/profile", params={"code": "V100"}).status_code == 200
    assert calls == 1

    # Second read on unchanged DB & rules must skip full sr.duckdb sync
    assert admin.get("/api/club/visitor/egm/profile", params={"code": "V100"}).status_code == 200
    assert calls == 1

    # Explicit rule mutation clears EGM sync cache so next read re-syncs
    assert admin.post("/api/club/visitor/egm/rules", json={
        "name": "قانون جدید", "event_type": "invoice_sale", "condition": {},
        "xp_delta": 5.0, "coin_delta": 2.0, "multiplier": 1.0,
    }).status_code == 201
    assert admin.get("/api/club/visitor/egm/profile", params={"code": "V100"}).status_code == 200
    assert calls == 2
