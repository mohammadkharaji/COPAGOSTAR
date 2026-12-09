"""Regression tests for Phase 2 Audit Fixes (P2-04, P2-05, P2-06)."""
from __future__ import annotations

import io
import json
import zipfile

import pytest

from app import api, api_analytics, bi_sync_service, excel_uploads, login_alerts


def test_p2_04_api_analytics_router_registered_and_reexported():
    """P2-04: Extracted api_analytics routes must remain registered and re-exported on app.api."""
    paths = set(api.app.openapi()["paths"].keys())
    for expected in ("/api/breakdown", "/api/branch-offices", "/api/pareto", "/api/growth", "/api/calendar", "/api/pace"):
        assert expected in paths
    assert api.breakdown is api_analytics.breakdown
    assert api.growth is api_analytics.growth
    assert api.calendar is api_analytics.calendar
    assert api.pace is api_analytics.pace


def test_p2_05_bi_sync_status_atomic_write(tmp_path, monkeypatch):
    """P2-05: write_status writes atomically via temp file + os.replace with no leftover .tmp files."""
    status_file = tmp_path / "bi_sync_status.json"
    monkeypatch.setattr(bi_sync_service, "STATUS_FILE", status_file)
    bi_sync_service.write_status("running", progress=42, message="testing")
    assert status_file.is_file()
    data = json.loads(status_file.read_text(encoding="utf-8"))
    assert data["state"] == "running"
    assert data["progress"] == 42
    assert list(tmp_path.glob("*.tmp")) == []


def test_p2_06_excel_uploads_rejects_xxe_and_path_traversal():
    """P2-06: Excel XML parser rejects DOCTYPE/ENTITY and Zip path traversal."""
    with pytest.raises(excel_uploads.UploadError):
        excel_uploads._safe_fromstring(b'<!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><root/>')

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("../evil.xml", "<root/>")
    buf.seek(0)
    with zipfile.ZipFile(buf, "r") as zf:
        with pytest.raises(excel_uploads.UploadError):
            excel_uploads._validate_zip_safety(zf)


def test_p2_06_login_alerts_ssrf_guard_blocks_loopback_allows_corporate(tmp_path, monkeypatch):
    """P2-06: smtp_host blocks loopback/metadata IPs while allowing corporate Exchange hosts."""
    cfg_path = tmp_path / "login_alerts_config.json"
    monkeypatch.setattr(login_alerts, "_config_path", lambda: cfg_path)

    for blocked in ("127.0.0.1", "localhost", "169.254.169.254", "::1", "0.0.0.0"):
        with pytest.raises(ValueError):
            login_alerts.update_config({"smtp_host": blocked})

    saved = login_alerts.update_config({"smtp_host": "mail.amadehlaziz.com"})
    assert saved["smtp_host"] == "mail.amadehlaziz.com"
    saved_ip = login_alerts.update_config({"smtp_host": "192.168.10.25"})
    assert saved_ip["smtp_host"] == "192.168.10.25"
