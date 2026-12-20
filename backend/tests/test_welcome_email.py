"""Tests for automatic welcome email, random password generation, forced first-login change, and admin manual reset."""
from __future__ import annotations

from contextlib import closing

import pytest
from fastapi.testclient import TestClient
from test_api import TEST_PASSWORD, build_client, make_row

from app import api, login_alerts, password_policy, rbac, welcome_email

S = "SRSalesProcedure1405"


def _sales():
    return {
        "sr_kg_140507": [
            make_row(S, "1", "A", "1000", "10", vcode="11", vname="علی رضایی", branch="شعبه تهران", sup="سرپرست ۱"),
        ]
    }


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.delenv("SR_REDIS_URL", raising=False)
    monkeypatch.setenv("SR_WEBAUTHN_RP_ID", "copadash.amadehlaziz.com")
    monkeypatch.setenv("SR_WEBAUTHN_ORIGINS", "https://copadash.amadehlaziz.com")
    monkeypatch.setattr(login_alerts, "CONFIG_FILE", tmp_path / "login_alerts_config.json")
    monkeypatch.setattr(login_alerts, "STATE_FILE", tmp_path / "login_alerts_state.json")
    return build_client(tmp_path, monkeypatch, _sales())


def _mkrole(c, name="نقش کاربر جدید", *, passkey_policy="off"):
    r = c.post(
        "/api/admin/roles",
        json={
            "name": name,
            "pages": ["overview"],
            "cores": ["kg"],
            "scope_mode": "all",
            "passkey_policy": passkey_policy,
        },
    )
    assert r.status_code == 201, r.text
    return r.json()["id"]


def test_password_policy_and_random_generator():
    for _ in range(10):
        pw = password_policy.generate_random_password()
        assert len(pw) == 12
        assert password_policy.validate_password_strength(pw) == []

    assert password_policy.validate_password_strength("short1!") != []
    assert password_policy.validate_password_strength("nouppercase1!") != []
    assert password_policy.validate_password_strength("NOLOWERCASE1!") != []
    assert password_policy.validate_password_strength("NoDigitsHere!") != []
    assert password_policy.validate_password_strength("NoSpecial123") != []
    assert password_policy.validate_password_strength("Has Space1A!") != []
    assert password_policy.validate_password_strength("AliReza1!abc", username="alireza") != []
    assert password_policy.validate_password_strength("ValidPass#2026", username="alireza") == []


def test_render_welcome_email_uses_b_koodak_password_rules_and_escapes_html():
    subject, plain_text, html_body = welcome_email.render_welcome_email(
        username="ali.rezaei",
        password="P@ss<word>&123",
        display_name='علی <script>alert(1)</script>',
        role_name="مدیر شعبه",
        login_url="https://copadash.amadehlaziz.com",
        must_change_password=True,
    )

    assert "خوش آمدید" in subject
    assert "ali.rezaei" in plain_text
    assert "P@ss<word>&123" in plain_text
    assert "https://copadash.amadehlaziz.com/" in plain_text
    assert "مدیر شعبه" in plain_text
    assert "قوانین انتخاب رمز عبور جدید" in plain_text
    assert "حرف بزرگ انگلیسی" in plain_text

    assert "'B Koodak'" in html_body
    assert "font-family: 'B Koodak'" in html_body or "font-family:'B Koodak'" in html_body
    assert "ali.rezaei" in html_body
    assert "P@ss&lt;word&gt;&amp;123" in html_body
    assert "<script>" not in html_body
    assert 'href="https://copadash.amadehlaziz.com/"' in html_body
    assert "ورود به سامانه نبض فروش" in html_body
    assert "قوانین انتخاب رمز عبور جدید" in html_body
    assert "عزیز" not in plain_text
    assert "عزیز" not in html_body


def test_auto_generated_password_welcome_email_and_forced_first_login_change(client, monkeypatch):
    monkeypatch.setenv("SR_SMTP_HOST", "mail.amadehlaziz.com")
    sent: list[dict] = []

    def fake_send(recipients, subject, plain_text, html_body):
        sent.append({
            "recipients": recipients,
            "subject": subject,
            "plain_text": plain_text,
            "html_body": html_body,
        })

    monkeypatch.setattr(login_alerts, "send_custom_email", fake_send)

    role_id = _mkrole(client, "مدیر منطقه", passkey_policy="off")
    r = client.post(
        "/api/admin/users",
        headers={"Origin": "https://evil.example.com"},
        json={
            "username": "new.manager",
            "password": "",
            "display_name": "سارا محمدی",
            "email": "sara@amadehlaziz.com",
            "role_id": role_id,
            "is_active": True,
        },
    )
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["welcome_email_status"] == "queued"
    assert body["must_change_password"] is True
    gen_pw = body["generated_password"]
    assert password_policy.validate_password_strength(gen_pw) == []

    # FastAPI TestClient executes BackgroundTasks before returning.
    assert len(sent) == 1
    msg = sent[0]
    assert msg["recipients"] == ["sara@amadehlaziz.com"]
    assert "خوش آمدید" in msg["subject"]
    assert "new.manager" in msg["plain_text"]
    assert gen_pw in msg["plain_text"]
    assert "قوانین انتخاب رمز عبور جدید" in msg["plain_text"]
    assert "https://copadash.amadehlaziz.com/" in msg["plain_text"]
    assert "evil.example.com" not in msg["html_body"]
    assert "'B Koodak'" in msg["html_body"]

    # Audit log must never leak the generated password.
    with closing(rbac.connect(create=True)) as con:
        rows = con.execute(
            "SELECT action, detail FROM audit_log WHERE target='new.manager' ORDER BY id ASC"
        ).fetchall()
    actions = [row["action"] for row in rows]
    assert "user.create" in actions
    assert "user.welcome_email.sent" in actions
    for row in rows:
        assert gen_pw not in (row["detail"] or "")

    # First login with generated password -> must_change_password blocks /api/overview until changed.
    user_client = TestClient(api.app, base_url="https://testserver")
    r_login = user_client.post("/api/auth/login", json={"username": "new.manager", "password": gen_pw})
    assert r_login.status_code == 200, r_login.text

    r_me = user_client.get("/api/auth/me")
    assert r_me.status_code == 200
    assert r_me.json()["must_change_password"] is True

    r_blocked = user_client.get("/api/overview")
    assert r_blocked.status_code == 403
    assert r_blocked.json()["code"] == "must_change_password"

    # Weak password rejected by policy.
    r_weak = user_client.post(
        "/api/admin/me/password",
        json={"current_password": gen_pw, "new_password": "weakpassword"},
    )
    assert r_weak.status_code == 400

    # Strong password accepted, clears must_change_password, and keeps current session valid.
    strong_pw = "MyNewStrong#2026"
    r_change = user_client.post(
        "/api/admin/me/password",
        json={"current_password": gen_pw, "new_password": strong_pw},
    )
    assert r_change.status_code == 200, r_change.text
    assert r_change.json()["must_change_password"] is False

    r_me2 = user_client.get("/api/auth/me")
    assert r_me2.status_code == 200
    assert r_me2.json()["must_change_password"] is False

    r_ok = user_client.get("/api/overview")
    assert r_ok.status_code == 200, r_ok.text


def test_admin_manual_and_random_password_reset(client, monkeypatch):
    monkeypatch.setenv("SR_SMTP_HOST", "mail.amadehlaziz.com")
    sent: list[dict] = []
    monkeypatch.setattr(
        login_alerts,
        "send_custom_email",
        lambda recipients, subject, plain, html_body: sent.append(
            {"recipients": recipients, "subject": subject, "plain": plain, "html": html_body}
        ),
    )

    role_id = _mkrole(client, "کارشناس فروش", passkey_policy="off")
    r_u = client.post(
        "/api/admin/users",
        json={
            "username": "reset.target",
            "password": TEST_PASSWORD,
            "display_name": "رضا کریمی",
            "email": "reza@amadehlaziz.com",
            "role_id": role_id,
        },
    )
    assert r_u.status_code == 201, r_u.text
    uid = r_u.json()["id"]
    sent.clear()

    # 1. Admin resets with random password + send_email=True + must_change_password=True
    r_rand = client.post(
        f"/api/admin/users/{uid}/reset-password",
        json={"generate_random": True, "must_change_password": True, "send_email": True},
    )
    assert r_rand.status_code == 200, r_rand.text
    rand_body = r_rand.json()
    assert rand_body["ok"] is True
    assert rand_body["must_change_password"] is True
    assert rand_body["email_status"] == "queued"
    rand_pw = rand_body["generated_password"]
    assert password_policy.validate_password_strength(rand_pw) == []
    assert len(sent) == 1
    assert rand_pw in sent[0]["plain"]
    assert "'B Koodak'" in sent[0]["html"]

    # 2. Admin resets manually with a chosen password and must_change_password=False
    r_man = client.post(
        f"/api/admin/users/{uid}/reset-password",
        json={"password": "ManualSet#2026", "generate_random": False, "must_change_password": False, "send_email": False},
    )
    assert r_man.status_code == 200, r_man.text
    assert "generated_password" not in r_man.json()
    assert r_man.json()["must_change_password"] is False
    assert r_man.json()["email_status"] == "skipped_disabled"

    u_client = TestClient(api.app, base_url="https://testserver")
    assert u_client.post("/api/auth/login", json={"username": "reset.target", "password": "ManualSet#2026"}).status_code == 200
    assert u_client.get("/api/overview").status_code == 200


def test_create_user_skips_welcome_email_when_no_email_or_not_configured(client, monkeypatch):
    called = []
    monkeypatch.setattr(login_alerts, "send_custom_email", lambda *a, **kw: called.append((a, kw)))
    monkeypatch.delenv("SR_SMTP_HOST", raising=False)

    role_id = _mkrole(client, "کارشناس بدون ایمیل")

    r1 = client.post(
        "/api/admin/users",
        json={
            "username": "no.email.user",
            "password": "",
            "display_name": "بدون ایمیل",
            "email": "",
            "role_id": role_id,
        },
    )
    assert r1.status_code == 201, r1.text
    assert r1.json()["welcome_email_status"] == "skipped_no_email"
    assert r1.json()["must_change_password"] is True
    assert len(r1.json()["generated_password"]) >= 12

    r2 = client.post(
        "/api/admin/users",
        json={
            "username": "unconfigured.smtp",
            "password": TEST_PASSWORD,
            "display_name": "ایمیل بدون سرور",
            "email": "test@amadehlaziz.com",
            "role_id": role_id,
        },
    )
    assert r2.status_code == 201, r2.text
    assert r2.json()["welcome_email_status"] == "skipped_not_configured"
    assert called == []


def test_create_user_succeeds_and_audits_when_email_delivery_fails(client, monkeypatch):
    monkeypatch.setenv("SR_SMTP_HOST", "mail.amadehlaziz.com")

    def boom(*_args, **_kwargs):
        raise RuntimeError("SMTP connection refused")

    monkeypatch.setattr(login_alerts, "send_custom_email", boom)

    role_id = _mkrole(client, "سرپرست")
    r = client.post(
        "/api/admin/users",
        json={
            "username": "mail.fail.user",
            "password": "",
            "display_name": "تست خطا",
            "email": "fail@amadehlaziz.com",
            "role_id": role_id,
        },
    )
    assert r.status_code == 201, r.text
    gen_pw = r.json()["generated_password"]
    assert r.json()["welcome_email_status"] == "queued"

    with closing(rbac.connect(create=True)) as con:
        row = con.execute(
            "SELECT action, detail FROM audit_log WHERE target='mail.fail.user' AND action='user.welcome_email.failed'"
        ).fetchone()
    assert row is not None
    assert "SMTP connection refused" in (row["detail"] or "")
    assert gen_pw not in (row["detail"] or "")
