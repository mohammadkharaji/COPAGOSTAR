from __future__ import annotations

from fastapi.testclient import TestClient
from test_api import build_client, make_row

from app import api, diagnostics

S = "SRSalesProcedure1405"


def _sample_sales():
    return {"sr_kg_140507": [make_row(S, "1", "A", "1000", "10", branch="شعبه تهران")]}


def test_diagnostics_endpoint_requires_admin(tmp_path, monkeypatch):
    build_client(tmp_path, monkeypatch, _sample_sales())
    anon = TestClient(api.app)
    res = anon.get("/api/admin/diagnostics/logs")
    assert res.status_code in (401, 403)


def test_diagnostics_endpoint_returns_summary_and_text_report(tmp_path, monkeypatch):
    client = build_client(tmp_path, monkeypatch, _sample_sales())
    res = client.get("/api/admin/diagnostics/logs?lines=50")
    assert res.status_code == 200
    data = res.json()
    assert "generated_at" in data
    assert "db_summary" in data
    assert "fact_sales_by_core" in data["db_summary"]
    assert "issues" in data
    assert "text_report" in data
    assert "SR SALES DASHBOARD - DIAGNOSTIC & LOG REPORT" in data["text_report"]


def test_diagnostics_download_txt_and_json(tmp_path, monkeypatch):
    client = build_client(tmp_path, monkeypatch, _sample_sales())
    txt = client.get("/api/admin/diagnostics/logs/download?format=txt")
    assert txt.status_code == 200
    assert "text/plain" in txt.headers["content-type"]
    assert "attachment;" in txt.headers["content-disposition"]
    assert ".txt" in txt.headers["content-disposition"]
    assert "DIAGNOSTIC & LOG REPORT" in txt.text

    js = client.get("/api/admin/diagnostics/logs/download?format=json")
    assert js.status_code == 200
    assert "application/json" in js.headers["content-type"]
    assert ".json" in js.headers["content-disposition"]
    parsed = js.json()
    assert "db_summary" in parsed


def test_format_text_report_lists_missing_core():
    sample = {
        "generated_at": "2026-11-28T09:00:00",
        "platform": "Linux",
        "python_version": "3.11.0",
        "issues": ["هسته «زنجیره ای» هیچ ردیفی در جدول fact_sales ندارد."],
        "db_summary": {
            "fact_sales_by_core": [{"core": "کوپا گستر", "rows": 100, "min_date": 14050101, "max_date": 14050906, "net_rial": 5000.0}],
            "missing_cores": ["زنجیره ای"],
            "dim_counts": {"dim_customer": 10},
            "bi_sync_logs": [],
        },
        "sync_status": {"state": "ok", "finished_at": "2026-11-28T05:20:30", "rows_loaded": 10, "error": None},
        "bi_sync_status": {"state": "idle", "status": "success", "last_successful_sync": "2026-11-28T05:21:55", "message": "ok"},
        "services": {"sr-api": {"state": "active", "lines": [], "error_lines": []}},
        "nginx_errors": [],
    }
    report = diagnostics.format_text_report(sample)
    assert "MISSING CORES: زنجیره ای" in report
    assert "هسته «زنجیره ای»" in report


def test_detect_service_restart_alert_flags_failed_sync():
    alert = diagnostics.detect_service_restart_alert({"state": "failed", "error": "Timed out waiting for write lock"})
    assert alert is not None
    assert alert["needs_restart"] is True
    assert alert["service"] == "sr-sync"
    assert "نیاز به ریستارت" in alert["message"]


def test_restart_services_endpoint_requires_admin_and_delegates(tmp_path, monkeypatch):
    client = build_client(tmp_path, monkeypatch, _sample_sales())
    anon = TestClient(api.app)
    assert anon.post("/api/admin/diagnostics/restart-services", json={"target": "all"}).status_code in (401, 403)
    monkeypatch.setattr(
        diagnostics,
        "restart_services",
        lambda target="all": {"ok": True, "restarted": ["sr-sync", "sr-api"], "message": "ok"},
    )
    res = client.post("/api/admin/diagnostics/restart-services", json={"target": "all"})
    assert res.status_code == 200
    assert res.json()["ok"] is True
    assert res.json()["restarted"] == ["sr-sync", "sr-api"]
