"""Tests for Client-Hints device detection, login alert feed, sensitivity classification, and SMTP mailer."""
from __future__ import annotations

import smtplib
import subprocess
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from test_api import TEST_PASSWORD, build_client, make_row

from app import auth, login_alerts

S = "SRSalesProcedure1405"


def _sample_sales():
    return {"sr_kg_140507": [
        make_row(S, "1", "A", "1000", "10", vcode="11", vname="علی رضایی", branch="شعبه تهران", sup="سرپرست ۱"),
    ]}


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(login_alerts, "CONFIG_FILE", tmp_path / "login_alerts_config.json")
    monkeypatch.setattr(login_alerts, "STATE_FILE", tmp_path / "login_alerts_state.json")
    return build_client(tmp_path, monkeypatch, _sample_sales())


def test_device_of_client_hints_and_fallback():
    linux_ua = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/158.0.0.0 Safari/537.36"
    # Android Chrome in Desktop Site mode sends Linux UA + Sec-CH-UA-Platform: "Android" (or "Linux" + ?1)
    assert auth.device_of(linux_ua, ch_platform='"Android"', ch_mobile="?0") == "اندروید"
    assert auth.device_of(linux_ua, ch_platform='"Linux"', ch_mobile="?1") == "اندروید"
    # Genuine desktop Linux sends Linux platform + ?0
    assert auth.device_of(linux_ua, ch_platform='"Linux"', ch_mobile="?0") == "لینوکس"
    assert auth.device_of(linux_ua) == "لینوکس"
    assert auth.device_of("Mozilla/5.0", ch_platform='"Windows"') == "ویندوز"
    assert auth.device_of("Mozilla/5.0", ch_platform='"iOS"') == "آیفون"
    assert auth.device_of("Mozilla/5.0 (iPad; CPU OS 17_0)", ch_platform='"iOS"') == "آیپد"


def test_login_alerts_config_persistence_and_masking(tmp_path, monkeypatch):
    monkeypatch.setattr(login_alerts, "CONFIG_FILE", tmp_path / "cfg.json")
    monkeypatch.setattr(login_alerts, "STATE_FILE", tmp_path / "state.json")

    updated = login_alerts.update_config({
        "in_app_enabled": True,
        "in_app_mode": "sensitive",
        "email_enabled": True,
        "email_mode": "sensitive",
        "email_recipients": ["sec@amadehlaziz.com, admin@amadehlaziz.com"],
        "smtp_host": "smtp.example.com",
        "smtp_port": 587,
        "smtp_security": "starttls",
        "smtp_user": "bot@amadehlaziz.com",
        "smtp_password": "super-secret-password",
    })
    assert updated["smtp_password_configured"] is True
    assert updated["smtp_password_masked"] == "••••"
    assert "smtp_password" not in updated
    assert updated["email_recipients"] == ["sec@amadehlaziz.com", "admin@amadehlaziz.com"]

    # Updating other fields without smtp_password preserves existing password
    updated2 = login_alerts.update_config({"smtp_port": 465, "smtp_security": "ssl"})
    assert updated2["smtp_password_configured"] is True
    assert login_alerts.get_config()["smtp_password"] == "super-secret-password"

    # Invalid recipient rejected
    with pytest.raises(ValueError):
        login_alerts.update_config({"email_recipients": ["not-an-email"]})


def test_login_alerts_admin_only_and_login_feed(client, monkeypatch):
    # Create a non-admin user
    role_resp = client.post(
        "/api/admin/roles",
        json={"name": "کاربر عادی", "pages": ["overview"], "cores": ["kg"], "scope_mode": "all", "passkey_policy": "off"},
    )
    assert role_resp.status_code == 201
    role_id = role_resp.json()["id"]
    user_resp = client.post(
        "/api/admin/users",
        json={"username": "viewer1", "password": TEST_PASSWORD, "role_id": role_id},
    )
    assert user_resp.status_code == 201

    # Non-admin fails closed (403) on all login-alerts endpoints
    viewer_client = TestClient(client.app, base_url="https://testserver")
    r_login = viewer_client.post(
        "/api/auth/login",
        json={"username": "viewer1", "password": TEST_PASSWORD},
        headers={
            "User-Agent": "Mozilla/5.0 (X11; Linux x86_64)",
            "Sec-CH-UA-Platform": '"Android"',
        },
    )
    assert r_login.status_code == 200
    assert viewer_client.get("/api/admin/login-alerts").status_code == 403
    assert viewer_client.get("/api/admin/login-alerts/config").status_code == 403
    assert viewer_client.put("/api/admin/login-alerts/config", json={"in_app_enabled": False}).status_code == 403
    assert viewer_client.post("/api/admin/login-alerts/test-email", json={}).status_code == 403

    # Admin sees viewer1 login with Client-Hints device = اندروید
    alerts_resp = client.get("/api/admin/login-alerts", params={"since_id": 0, "limit": 20})
    assert alerts_resp.status_code == 200
    body = alerts_resp.json()
    assert body["latest_id"] >= 1
    viewer_events = [e for e in body["events"] if e["actor"] == "viewer1" and e["action"] == "login"]
    assert len(viewer_events) == 1
    assert viewer_events[0]["device"] == "اندروید"
    assert viewer_events[0]["severity"] == "info"

    # Incremental polling with since_id returns only newer events
    prev_id = body["latest_id"]
    sent_messages = []

    class FakeSMTP:
        def __init__(self, host, port, timeout=10):
            self.host = host
            self.port = port

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def starttls(self, context=None):
            return None

        def login(self, user, password):
            return None

        def send_message(self, msg, to_addrs=None):
            sent_messages.append((msg["Subject"], to_addrs))

    monkeypatch.setattr(smtplib, "SMTP", FakeSMTP)

    # Enable email alerts on sensitive logins
    put_resp = client.put(
        "/api/admin/login-alerts/config",
        json={
            "email_enabled": True,
            "email_mode": "sensitive",
            "email_recipients": ["admin@amadehlaziz.com"],
            "smtp_host": "smtp.test.local",
            "smtp_port": 587,
            "smtp_security": "starttls",
            "smtp_user": "alerts@amadehlaziz.com",
            "smtp_password": "secret",
        },
    )
    assert put_resp.status_code == 200
    assert put_resp.json()["smtp_configured"] is True

    # Test email endpoint
    test_resp = client.post("/api/admin/login-alerts/test-email", json={})
    assert test_resp.status_code == 200
    assert test_resp.json()["ok"] is True
    assert len(sent_messages) == 1

    # Now viewer1 logs in again from a NEW device_id (no sr_device_id cookie) -> triggers new_device + email
    viewer2 = TestClient(client.app, base_url="https://testserver")
    r_login2 = viewer2.post(
        "/api/auth/login",
        json={"username": "viewer1", "password": TEST_PASSWORD},
        headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"},
    )
    assert r_login2.status_code == 200
    assert len(sent_messages) == 2

    delta = client.get("/api/admin/login-alerts", params={"since_id": prev_id, "limit": 20}).json()
    assert len(delta["events"]) == 1
    ev = delta["events"][0]
    assert ev["actor"] == "viewer1"
    assert "new_device" in ev["reasons"]
    assert ev["severity"] == "warn"


def test_smtp_error_never_breaks_login(client, monkeypatch):
    def broken_smtp(*args, **kwargs):
        raise OSError("SMTP unreachable")

    monkeypatch.setattr(smtplib, "SMTP", broken_smtp)
    client.put(
        "/api/admin/login-alerts/config",
        json={
            "email_enabled": True,
            "email_mode": "all",
            "email_recipients": ["admin@amadehlaziz.com"],
            "smtp_host": "smtp.broken.local",
            "smtp_port": 587,
            "smtp_security": "starttls",
        },
    )
    # Admin login succeeds even though SMTP fails in background task
    c2 = TestClient(client.app, base_url="https://testserver")
    r = c2.post("/api/auth/login", json={"username": "admin", "password": TEST_PASSWORD})
    assert r.status_code == 200
    cfg_resp = c2.get("/api/admin/login-alerts/config")
    assert cfg_resp.status_code == 200
    cfg = cfg_resp.json()
    assert cfg["last_email_status"]["ok"] is False
    assert "SMTP unreachable" in cfg["last_email_status"]["error"]


def test_ews_url_and_exchange_transport(client, monkeypatch):
    assert login_alerts._ews_url("mail.amadehlaziz.com") == "https://mail.amadehlaziz.com/EWS/Exchange.asmx"
    assert login_alerts._ews_url("https://mail.amadehlaziz.com/") == "https://mail.amadehlaziz.com/EWS/Exchange.asmx"
    assert login_alerts._ews_url("https://mail.amadehlaziz.com/EWS/Exchange.asmx") == "https://mail.amadehlaziz.com/EWS/Exchange.asmx"
    with pytest.raises(ValueError):
        login_alerts._ews_url("http://mail.amadehlaziz.com")

    captured = {}

    def fake_run(cmd, input=None, capture_output=True, timeout=20):
        captured["cmd"] = cmd
        captured["input"] = input.decode("utf-8")
        return SimpleNamespace(
            returncode=0,
            stdout=b'<?xml version="1.0"?><s:Envelope><s:Body><m:CreateItemResponse><m:ResponseMessages><m:CreateItemResponseMessage ResponseClass="Success"><m:ResponseCode>NoError</m:ResponseCode></m:CreateItemResponseMessage></m:ResponseMessages></m:CreateItemResponse></s:Body></s:Envelope>\n200',
            stderr=b"",
        )

    monkeypatch.setattr(subprocess, "run", fake_run)

    put_resp = client.put(
        "/api/admin/login-alerts/config",
        json={
            "email_enabled": True,
            "email_transport": "exchange_ews",
            "email_mode": "sensitive",
            "email_recipients": ["m.kharaji@amadehlaziz.com"],
            "smtp_host": "mail.amadehlaziz.com",
            "smtp_user": "m.kharaji@amadehlaziz.com",
            "smtp_password": 'pw"with\\quotes',
        },
    )
    assert put_resp.status_code == 200
    assert put_resp.json()["email_transport"] == "exchange_ews"
    assert put_resp.json()["smtp_configured"] is True

    test_resp = client.post("/api/admin/login-alerts/test-email", json={})
    assert test_resp.status_code == 200
    assert test_resp.json()["ok"] is True
    assert "--ntlm" in captured["cmd"]
    assert "https://mail.amadehlaziz.com/EWS/Exchange.asmx" in captured["cmd"]
    assert "m.kharaji@amadehlaziz.com" in captured["input"]
    assert "<t:BccRecipients>" in captured["input"]
    assert "<t:ToRecipients>" not in captured["input"]

    # Simulate 401 auth failure
    def fake_401(cmd, input=None, capture_output=True, timeout=20):
        return SimpleNamespace(returncode=0, stdout=b"\n401", stderr=b"")

    monkeypatch.setattr(subprocess, "run", fake_401)
    fail_resp = client.post("/api/admin/login-alerts/test-email", json={})
    assert fail_resp.status_code == 200
    assert fail_resp.json()["ok"] is False
    assert "401" in fail_resp.json()["message"]


def test_all_emails_use_bcc_only_never_to(client, monkeypatch):
    # 1. Login alert EmailMessage (SMTP)
    msg = login_alerts._build_email_message(
        {"actor": "admin", "action": "login", "severity": "info", "ip": "1.2.3.4"},
        sender="noreply@amadehlaziz.com",
        recipients=["a@amadehlaziz.com", "b@amadehlaziz.com"],
    )
    assert msg["To"] is None
    assert "a@amadehlaziz.com" in (msg["Bcc"] or "")
    assert "b@amadehlaziz.com" in (msg["Bcc"] or "")

    # 2. Exchange EWS SOAP payload
    soap = login_alerts._build_ews_soap("تست", "<p>سلام</p>", ["a@amadehlaziz.com", "b@amadehlaziz.com"]).decode("utf-8")
    assert "<t:BccRecipients>" in soap
    assert "<t:ToRecipients>" not in soap
    assert "a@amadehlaziz.com" in soap
    assert "b@amadehlaziz.com" in soap

    # 3. send_custom_email over SMTP
    captured_smtp: dict = {}

    def fake_deliver_smtp(cfg, recipients, email_msg):
        captured_smtp["recipients"] = recipients
        captured_smtp["msg"] = email_msg

    monkeypatch.setenv("SR_SMTP_HOST", "mail.amadehlaziz.com")
    monkeypatch.setenv("SR_EMAIL_TRANSPORT", "smtp")
    monkeypatch.setattr(login_alerts, "_deliver_smtp", fake_deliver_smtp)

    login_alerts.send_custom_email(
        ["user1@amadehlaziz.com", "user2@amadehlaziz.com"],
        "موضوع تست",
        "متن ساده",
        "<p>متن HTML</p>",
    )
    assert captured_smtp["recipients"] == ["user1@amadehlaziz.com", "user2@amadehlaziz.com"]
    assert captured_smtp["msg"]["To"] is None
    assert "user1@amadehlaziz.com" in (captured_smtp["msg"]["Bcc"] or "")
    assert "user2@amadehlaziz.com" in (captured_smtp["msg"]["Bcc"] or "")


def test_ews_connect_timeout_and_transient_retry(monkeypatch):
    assert login_alerts.is_transient_email_error("curl: (28) Resolving timed out after 8001 milliseconds") is True
    assert login_alerts.is_transient_email_error("curl: (6) Could not resolve host: mail.amadehlaziz.com") is True
    assert login_alerts.is_transient_email_error("HTTP 503 Service Unavailable") is True
    assert login_alerts.is_transient_email_error("احراز هویت Exchange ناموفق بود (401)") is False
    assert login_alerts.is_transient_email_error(ValueError("missing password")) is False

    sleeps: list[float] = []
    calls: list[list[str]] = []
    monkeypatch.setattr(login_alerts.time, "sleep", lambda s: sleeps.append(s))

    def fake_flaky_run(cmd, input=None, capture_output=True, timeout=30):
        calls.append(cmd)
        if len(calls) == 1:
            return SimpleNamespace(
                returncode=28,
                stdout=b"\n000",
                stderr=b"curl: (28) Resolving timed out after 8001 milliseconds",
            )
        return SimpleNamespace(
            returncode=0,
            stdout=b'<s:Envelope><m:CreateItemResponseMessage ResponseClass="Success"/></s:Envelope>\n200',
            stderr=b"",
        )

    monkeypatch.setattr(subprocess, "run", fake_flaky_run)
    cfg = {
        "smtp_host": "mail.amadehlaziz.com",
        "smtp_user": "m.kharaji@amadehlaziz.com",
        "smtp_password": "secret",
    }
    login_alerts._deliver_exchange_ews(cfg, ["a@amadehlaziz.com"], "تست", "<p>سلام</p>")

    assert len(calls) == 2
    assert sleeps == [2.0]
    assert "--connect-timeout" in calls[0]
    assert calls[0][calls[0].index("--connect-timeout") + 1] == "8"
    assert "--max-time" in calls[0]
    assert calls[0][calls[0].index("--max-time") + 1] == "25"

    # Permanent 401 must NOT retry
    calls.clear()
    sleeps.clear()
    monkeypatch.setattr(
        subprocess,
        "run",
        lambda cmd, input=None, capture_output=True, timeout=30: (
            calls.append(cmd) or SimpleNamespace(returncode=0, stdout=b"\n401", stderr=b"")
        ),
    )
    with pytest.raises(RuntimeError, match="401"):
        login_alerts._deliver_exchange_ews(cfg, ["a@amadehlaziz.com"], "تست", "<p>سلام</p>")
    assert len(calls) == 1
    assert sleeps == []

    # Exhausting 3 transient attempts raises curl error
    calls.clear()
    sleeps.clear()
    monkeypatch.setattr(
        subprocess,
        "run",
        lambda cmd, input=None, capture_output=True, timeout=30: (
            calls.append(cmd)
            or SimpleNamespace(
                returncode=28,
                stdout=b"\n000",
                stderr=b"curl: (28) Resolving timed out after 8001 milliseconds",
            )
        ),
    )
    with pytest.raises(RuntimeError, match="Resolving timed out"):
        login_alerts._deliver_exchange_ews(cfg, ["a@amadehlaziz.com"], "تست", "<p>سلام</p>")
    assert len(calls) == 3
    assert sleeps == [2.0, 5.0]
