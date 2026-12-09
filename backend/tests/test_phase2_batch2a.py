"""Phase 2 Batch 2A TDD tests: READ_CACHE coverage, trade_supervisors cache key,
inactive/potential pagination & slim payloads, and /api/overview/bundle RBAC + parity."""
from __future__ import annotations

import io
import zipfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from starlette.requests import Request
from test_api import TEST_PASSWORD, build_client, make_row
from test_phase1_security_and_fixes import _create_role_and_user, _setup_multi_branch_db

from app import api, query_helpers, rbac, target

S = "SRSalesProcedure1405"


def test_p2a_cache_key_includes_trade_supervisors():
    req = Request({"type": "http", "query_string": b"core=kg&days=60", "headers": []})
    p1 = rbac.Principal(user="u1", role="VIP1", is_admin=False, pages=frozenset({"vip_customers"}),
                        cores=frozenset({"kg"}), scope_mode="all", branches=(), supervisors=(),
                        trade_supervisors=("ترید ۱",))
    p2 = rbac.Principal(user="u2", role="VIP2", is_admin=False, pages=frozenset({"vip_customers"}),
                        cores=frozenset({"kg"}), scope_mode="all", branches=(), supervisors=(),
                        trade_supervisors=("ترید ۲",))
    c1 = rbac.CURRENT.set(p1)
    try:
        k1 = query_helpers.cache_key("vip_summary", req, "kg")
    finally:
        rbac.CURRENT.reset(c1)
    c2 = rbac.CURRENT.set(p2)
    try:
        k2 = query_helpers.cache_key("vip_summary", req, "kg")
    finally:
        rbac.CURRENT.reset(c2)
    assert k1 != k2


def test_p2a_filters_visitors_trend_growth_pace_target_use_cache(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    admin = _setup_multi_branch_db(tmp_path, monkeypatch)
    query_helpers._READ_CACHE.clear()

    assert admin.get("/api/filters", params={"core": "kg"}).status_code == 200
    assert admin.get("/api/visitors", params={"core": "kg"}).status_code == 200
    assert admin.get("/api/trend", params={"core": "kg"}).status_code == 200
    assert admin.get("/api/growth", params={"core": "kg", "kind": "month"}).status_code == 200
    assert admin.get("/api/pace", params={"core": "kg"}).status_code == 200
    assert admin.get("/api/invoice-lines", params={"core": "kg"}).status_code == 200
    assert admin.get("/api/target", params={"core": "kg"}).status_code == 200

    cached_endpoints = {k[1] for k in query_helpers._READ_CACHE}
    for ep in ("filters", "visitors", "trend", "growth", "pace", "invoice_lines", "target"):
        assert ep in cached_endpoints, f"{ep} not found in _READ_CACHE keys: {cached_endpoints}"


def test_p2a_inactive_and_potential_pagination_and_slim_by_visitor(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    rows = {
        "sr_kg_140501": [
            make_row(S, "1", "C1", "5000", "5", date="1405/01/10", vcode="11", vname="V1"),
            make_row(S, "2", "C2", "4000", "4", date="1405/01/15", vcode="11", vname="V1"),
            make_row(S, "3", "C3", "3000", "3", date="1405/01/20", vcode="11", vname="V1"),
            make_row(S, "4", "C4", "2000", "2", date="1405/01/25", vcode="12", vname="V2"),
        ],
        "sr_kg_140507": [
            make_row(S, "5", "C5", "1000", "1", date="1405/07/18", vcode="11", vname="V1"),
        ],
    }
    admin = build_client(tmp_path, monkeypatch, rows)

    # Default response omits bloated nested items inside by_visitor
    full_res = admin.get("/api/inactive-customers", params={"core": "kg", "days": 60})
    assert full_res.status_code == 200
    j_full = full_res.json()
    assert j_full["total_items"] == 4
    assert j_full["has_more"] is False
    assert all("items" not in v for v in j_full["by_visitor"])

    # Paginated slice returns exact window with pagination metadata
    paged = admin.get("/api/inactive-customers", params={"core": "kg", "days": 60, "limit": 2, "offset": 1}).json()
    assert [i["code"] for i in paged["items"]] == ["C2", "C3"]
    assert paged["total_items"] == 4
    assert paged["has_more"] is True
    assert paged["limit"] == 2 and paged["offset"] == 1

    # Excel export must still contain all 4 inactive rows regardless of pagination params
    exp = admin.get("/api/inactive-customers/export", params={"core": "kg", "days": 60})
    assert exp.status_code == 200
    sheet = zipfile.ZipFile(io.BytesIO(exp.content)).read("xl/worksheets/sheet1.xml").decode()
    assert sheet.count("<row ") == 5

    # Potential customers supports pagination too
    pot = admin.get("/api/potential-customers", params={"core": "kg", "days": 60, "lapse_days": 200, "limit": 1, "offset": 0}).json()
    assert len(pot["lapsed"]["items"]) == 1
    assert pot["lapsed"]["total_items"] == 4 and pot["lapsed"]["has_more"] is True


def test_p2a_overview_bundle_parity_and_rbac(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    admin = _setup_multi_branch_db(tmp_path, monkeypatch)

    r_bundle = admin.get("/api/overview/bundle", params={"core": "kg", "month": "140508"})
    assert r_bundle.status_code == 200, r_bundle.text
    b = r_bundle.json()
    assert b["overview"]["net_rial"] == admin.get("/api/overview", params={"core": "kg", "start": "1405/08/01", "end": "1405/08/30"}).json()["net_rial"]
    assert b["returns_summary"]["available"] is True
    assert b["target"]["available"] is True
    assert isinstance(b["monthly"], list) and len(b["monthly"]) >= 1
    assert b["growth"]["kind"] == "month"
    assert b["pace"]["available"] is True
    assert isinstance(b["trend"], list)
    assert "buckets" in b["invoice_lines"]

    # Overview-only user gets allowed blocks without unauthorized target/returns/trend/invoice leaks
    ov_only = _create_role_and_user(admin, "فقط نمای کلی", "all", ["overview"], "ov.only")
    r_ov = ov_only.get("/api/overview/bundle", params={"core": "kg", "month": "140508"})
    assert r_ov.status_code == 200
    bo = r_ov.json()
    assert bo["overview"]["net_rial"] > 0
    assert bo["target"] is None
    assert bo["returns_summary"] is None
    assert bo["invoice_lines"] is None
    assert bo["trend"] is None

    # User without 'overview' is rejected 403
    ret_only = _create_role_and_user(admin, "فقط مرجوعی", "all", ["returns"], "ret.only")
    assert ret_only.get("/api/overview/bundle", params={"core": "kg"}).status_code == 403


def test_p2c_api_modularization_routes_and_reexports():
    from pathlib import Path
    from app import api, api_customer_status, api_inactive, api_invoice, api_quantity, api_visitors, api_profile

    def _collect_paths(routes):
        out = set()
        for r in routes:
            if hasattr(r, "path"):
                out.add(r.path)
            elif hasattr(r, "original_router"):
                out.update(_collect_paths(r.original_router.routes))
        return out

    paths = _collect_paths(api.app.routes)
    expected = {
        "/api/customer_status/summary",
        "/api/customer_status/list",
        "/api/inactive-customers",
        "/api/inactive-customers/export",
        "/api/potential-customers",
        "/api/invoice-bands",
        "/api/invoice-compare",
        "/api/invoice-lines",
    }
    assert expected.issubset(paths)
    assert api.customer_status_summary is api_customer_status.customer_status_summary
    assert api.customer_status_list is api_customer_status.customer_status_list
    assert api._inactive_report is api_inactive._inactive_report
    assert api.inactive_customers is api_inactive.inactive_customers
    assert api.potential_customers is api_inactive.potential_customers
    assert api.invoice_bands is api_invoice.invoice_bands
    assert api.invoice_compare is api_invoice.invoice_compare
    assert api.invoice_lines is api_invoice.invoice_lines
    assert api.quantity is api_quantity.quantity
    assert api.visitors is api_visitors.visitors
    assert api.dimension_profile is api_profile.dimension_profile
    assert api.customer_profile is api_profile.customer_profile
    assert "/health/live" in paths
    assert "/health/ready" in paths

    api_lines = len((Path(api.__file__).resolve()).read_text(encoding="utf-8").splitlines())
    assert api_lines < 1400


def test_health_live_and_ready_probes(tmp_path, monkeypatch):
    from fastapi.testclient import TestClient
    from test_api import build_client, make_row
    from app import api

    c = build_client(tmp_path, monkeypatch, {"sr_kg_140507": [make_row("SRSalesProcedure1405", "1", "A", "1000", "10")]})
    anon = TestClient(api.app, base_url="https://testserver")

    live = anon.get("/health/live")
    assert live.status_code == 200 and live.json()["status"] == "alive"

    ready = anon.get("/health/ready")
    assert ready.status_code == 200 and ready.json()["status"] == "ready"


