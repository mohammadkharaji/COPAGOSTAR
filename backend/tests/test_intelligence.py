"""Unit tests for Phase 3 Predictive Intelligence & Executive Digest APIs."""
from __future__ import annotations

import duckdb
import pytest
from starlette.requests import Request
from app import intelligence
from app import rbac


def _seed_sales_db():
    con = duckdb.connect(":memory:")
    con.execute(
        """
        CREATE TABLE fact_sales (
            core VARCHAR,
            branch VARCHAR,
            customer_code VARCHAR,
            customer_name VARCHAR,
            product_code VARCHAR,
            product_name VARCHAR,
            brand VARCHAR,
            jdate_key BIGINT,
            rial_vat DOUBLE,
            is_return BOOLEAN,
            is_promo BOOLEAN
        )
        """
    )
    # Branch A: 6 historical days of 100M, then latest day drops to 40M (60% drop -> high severity)
    for idx, jk in enumerate([14050801, 14050802, 14050803, 14050804, 14050805, 14050806]):
        con.execute(
            "INSERT INTO fact_sales VALUES ('کوپا گستر','تهران','C1','مشتری ۱','P1','کالا ۱','اوکوپا',?,100000000,FALSE,FALSE)",
            [jk],
        )
    con.execute(
        "INSERT INTO fact_sales VALUES ('کوپا گستر','تهران','C1','مشتری ۱','P1','کالا ۱','اوکوپا',14050807,40000000,FALSE,FALSE)"
    )
    return con


def test_compute_anomalies_detects_branch_drop():
    con = _seed_sales_db()
    try:
        items = intelligence.compute_anomalies(con, "کوپا گستر")
        assert len(items) >= 1
        drop = next(a for a in items if a["kind"] == "sales_drop")
        assert drop["branch"] == "تهران"
        assert drop["severity"] == "high"
        assert drop["metric_pct"] == 60.0
    finally:
        con.close()


def test_sales_drivers_equal_day_and_scope(monkeypatch):
    con = duckdb.connect(":memory:")
    con.execute("""CREATE TABLE fact_sales(core VARCHAR, branch VARCHAR, year_month VARCHAR,
        jdate_key BIGINT, rial_vat DOUBLE, product_code VARCHAR, product_name VARCHAR,
        customer_code VARCHAR, customer_name VARCHAR)""")
    con.executemany("INSERT INTO fact_sales VALUES (?,?,?,?,?,?,?,?,?)", [
        ("کوپا گستر", "east", "140412", 14041202, 100, "P", "کالا", "C", "مشتری"),
        ("کوپا گستر", "east", "140412", 14041203, 50, "P", "کالا", "C", "مشتری"),
        ("کوپا گستر", "east", "140501", 14050102, 40, "P", "کالا", "C", "مشتری"),
        ("کوپا گستر", "west", "140501", 14050102, 10000, "P", "کالا", "C", "مشتری"),
    ])
    monkeypatch.setattr(intelligence, "_con", con.cursor)
    monkeypatch.setattr(intelligence, "gregorian_to_jalali", lambda _: (1405, 2, 2))
    principal = rbac.Principal("user", "test", False, ("overview",), ("kg",), "branch", ("east",))
    request = Request({"type": "http", "query_string": b"core=kg"})
    token = rbac.CURRENT.set(principal)
    try:
        data = intelligence.get_sales_drivers(request, "kg", "140501")
        assert data["available"] is True
        assert data["through_day"] == 2
        assert data["previous_rial"] == 100 and data["current_rial"] == 40
        assert data["delta_rial"] == -60
        assert data["products"][0]["delta_rial"] == -60
        assert data["customers"][0]["delta_rial"] == -60
        assert data["products_other_delta_rial"] == 0
        assert data["customers_other_delta_rial"] == 0
        assert intelligence.get_sales_drivers(request, "kg", "140502")["reason"] == "missing_comparison"
        filtered = Request({"type": "http", "query_string": "core=kg&branch=west".encode()})
        assert intelligence.get_sales_drivers(filtered, "kg", "140501")["reason"] == "missing_comparison"
        with pytest.raises(Exception) as exc:
            intelligence.get_sales_drivers(request, "ch", "140501")
        assert exc.value.status_code == 403
        with pytest.raises(Exception) as exc:
            intelligence.get_sales_drivers(request, "kg", "140513")
        assert exc.value.status_code == 400
    finally:
        rbac.CURRENT.reset(token)
        con.close()


def test_sales_drivers_future_rows_zero_baseline_and_ties(monkeypatch):
    con = duckdb.connect(":memory:")
    con.execute("""CREATE TABLE fact_sales(core VARCHAR, branch VARCHAR, year_month VARCHAR,
        jdate_key BIGINT, rial_vat DOUBLE, product_code VARCHAR, product_name VARCHAR,
        customer_code VARCHAR, customer_name VARCHAR)""")
    con.executemany("INSERT INTO fact_sales VALUES (?,?,?,?,?,?,?,?,?)", [
        ("کوپا گستر", "east", "140501", 14050102, 0, "A", "الف", "C", "مشتری"),
        ("کوپا گستر", "east", "140502", 14050202, -5, "A", "الف", "C", "مشتری"),
        ("کوپا گستر", "east", "140502", 14050202, -5, "B", "ب", "C", "مشتری"),
        ("کوپا گستر", "east", "140502", 14050203, 999, "B", "ب", "C", "مشتری"),
    ])
    monkeypatch.setattr(intelligence, "_con", con.cursor)
    monkeypatch.setattr(intelligence, "gregorian_to_jalali", lambda _: (1405, 2, 2))
    token = rbac.CURRENT.set(rbac.Principal("user", "test", False, ("overview",), ("kg",), "branch", ("east",)))
    try:
        request = Request({"type": "http", "query_string": b"core=kg"})
        data = intelligence.get_sales_drivers(request, "kg", "140502")
        assert data["previous_baseline_zero"] is True
        assert data["current_rial"] == -10 and data["through_day"] == 2
        assert [item["code"] for item in data["products"]] == ["A", "B"]
        assert data["customers"][0]["delta_rial"] == -10
    finally:
        rbac.CURRENT.reset(token)
        con.close()


def test_sales_drivers_reconciles_truncated_decreases_and_increases(monkeypatch):
    con = duckdb.connect(":memory:")
    con.execute("""CREATE TABLE fact_sales(core VARCHAR, branch VARCHAR, year_month VARCHAR,
        jdate_key BIGINT, rial_vat DOUBLE, product_code VARCHAR, product_name VARCHAR,
        customer_code VARCHAR, customer_name VARCHAR)""")
    rows = []
    for i in range(6):
        rows.extend([
            ("کوپا گستر", "east", "140501", 14050101, 10, str(i), str(i), str(i), str(i)),
            ("کوپا گستر", "east", "140502", 14050201, 0, str(i), str(i), str(i), str(i)),
        ])
    rows.append(("کوپا گستر", "east", "140502", 14050201, 20, "growth", "رشد", "growth", "رشد"))
    con.executemany("INSERT INTO fact_sales VALUES (?,?,?,?,?,?,?,?,?)", rows)
    monkeypatch.setattr(intelligence, "_con", con.cursor)
    monkeypatch.setattr(intelligence, "gregorian_to_jalali", lambda _: (1405, 2, 2))
    token = rbac.CURRENT.set(rbac.Principal("user", "test", False, ("overview",), ("kg",), "branch", ("east",)))
    try:
        data = intelligence.get_sales_drivers(Request({"type": "http", "query_string": b"core=kg"}), "kg", "140502")
        assert data["delta_rial"] == -40
        assert len(data["products"]) == 5
        assert data["products_other_delta_rial"] == 10
        assert sum(item["delta_rial"] for item in data["products"]) + data["products_other_delta_rial"] == -40
    finally:
        rbac.CURRENT.reset(token)
        con.close()


def test_digest_config_roundtrip(tmp_path, monkeypatch):
    monkeypatch.setattr(intelligence, "DATA_DIR", tmp_path)
    cfg = intelligence.update_digest_config(
        {
            "enabled": True,
            "frequency": "weekly",
            "schedule_hour": 9,
            "core": "ch",
            "recipients": "ceo@amadehlaziz.com; sales@amadehlaziz.com",
        }
    )
    assert cfg["enabled"] is True
    assert cfg["frequency"] == "weekly"
    assert cfg["schedule_hour"] == 9
    assert cfg["core"] == "ch"
    assert cfg["recipients"] == ["ceo@amadehlaziz.com", "sales@amadehlaziz.com"]
    reloaded = intelligence.load_digest_config()
    assert reloaded["recipients"] == ["ceo@amadehlaziz.com", "sales@amadehlaziz.com"]


def test_send_digest_now_uses_exchange_ews_when_configured(tmp_path, monkeypatch):
    from app import login_alerts

    monkeypatch.setattr(intelligence, "DATA_DIR", tmp_path)
    monkeypatch.setattr(intelligence, "_con", _seed_sales_db)
    monkeypatch.setattr(
        login_alerts,
        "_effective_config",
        lambda: {
            "email_transport": "exchange_ews",
            "smtp_host": "mail.amadehlaziz.com",
            "smtp_port": 587,
            "smtp_security": "starttls",
            "smtp_user": "DOMAIN\\user",
            "smtp_password": "secret",
            "smtp_from": "noreply@amadehlaziz.com",
        },
    )

    ews_calls = []
    smtp_calls = []
    monkeypatch.setattr(
        login_alerts,
        "_deliver_exchange_ews",
        lambda cfg, recs, subj, body: ews_calls.append((recs, subj, body)),
    )
    monkeypatch.setattr(
        login_alerts,
        "_deliver_smtp",
        lambda cfg, recs, msg: smtp_calls.append((recs, msg)),
    )

    res = intelligence.send_digest_now({"core": "kg", "recipients": "m.kharaji@gmail.com"})
    assert res["ok"] is True
    assert res["delivery"]["sent"] is True
    assert res["summary"]["gross_rial"] == 640000000.0
    assert res["summary"]["customers"] == 1
    assert res["summary"]["top_branches"][0]["branch"] == "تهران"
    assert res["summary"]["top_branches"][0]["rial"] == 640000000.0
    assert len(res["summary"]["anomalies"]) >= 1
    assert len(ews_calls) == 1
    assert ews_calls[0][0] == ["m.kharaji@gmail.com"]
    assert "B Koodak" in ews_calls[0][2]
    assert "تهران" in ews_calls[0][2]
    assert "نمودار روند فروش ۷ روز کاری اخیر" in ews_calls[0][2]
    assert len(smtp_calls) == 0
    assert intelligence.load_digest_config()["last_status"] == "ok"


def test_digest_custom_fields_preview_and_all_email_fonts(tmp_path, monkeypatch):
    from app import login_alerts, passkey, password_reset

    monkeypatch.setattr(intelligence, "DATA_DIR", tmp_path)
    monkeypatch.setattr(intelligence, "_con", _seed_sales_db)

    updated = intelligence.update_digest_config(
        {
            "sections": ["kpi_summary", "top_products"],
            "top_n": 3,
            "custom_note": "جلسه ساعت ۱۰ صبح",
        }
    )
    assert updated["sections"] == ["kpi_summary", "top_products"]
    assert updated["top_n"] == 3
    assert updated["custom_note"] == "جلسه ساعت ۱۰ صبح"
    assert len(updated["available_fields"]) >= 8

    # Preview only should NOT attempt email delivery
    res = intelligence.send_digest_now(
        {
            "core": "kg",
            "sections": ["kpi_summary", "top_products"],
            "custom_note": "جلسه ساعت ۱۰ صبح",
            "preview_only": True,
        }
    )
    assert res["delivery"]["sent"] is True
    assert "جلسه ساعت ۱۰ صبح" in res["preview_html"]
    assert "کالا ۱" in res["preview_html"]
    assert "رادار هشدارهای ناهنجاری شعب" not in res["preview_html"]
    assert "B Koodak" in res["preview_html"]

    # Verify all other email templates also use B Koodak
    _, _, alert_html = login_alerts._render_email_parts({"actor": "admin", "action": "login"})
    assert "B Koodak" in alert_html
    _, _, otp_html = passkey._build_otp_email("مدیر", "admin", "123456")
    assert "B Koodak" in otp_html
    _, _, reset_html = password_reset._render_reset_email("مدیر", "admin", "https://copadash.amadehlaziz.com/reset")
    assert "B Koodak" in reset_html


def test_scheduled_digest_daily_once_per_day_and_weekly_saturday(tmp_path, monkeypatch):
    from datetime import datetime
    from app import login_alerts

    monkeypatch.setattr(intelligence, "DATA_DIR", tmp_path)
    monkeypatch.setattr(intelligence, "_con", _seed_sales_db)

    sent = []
    monkeypatch.setattr(
        login_alerts,
        "send_custom_email",
        lambda recs, subj, plain, html_body: sent.append((recs, subj)),
    )

    # Disabled -> does not send
    intelligence.update_digest_config(
        {
            "enabled": False,
            "frequency": "daily",
            "schedule_hour": 8,
            "core": "kg",
            "recipients": ["ceo@amadehlaziz.com"],
        }
    )
    assert intelligence.maybe_send_scheduled_digest(datetime(2026, 12, 20, 8, 5)) is None
    assert len(sent) == 0

    # Enabled daily at hour 8: wrong hour -> does not send
    intelligence.update_digest_config({"enabled": True})
    assert intelligence.maybe_send_scheduled_digest(datetime(2026, 12, 20, 7, 59)) is None
    assert len(sent) == 0

    # Exact hour -> sends once
    res = intelligence.maybe_send_scheduled_digest(datetime(2026, 12, 20, 8, 0))
    assert res is not None and res["delivery"]["sent"] is True
    assert len(sent) == 1

    # Same day 5 minutes later -> must NOT double-send
    assert intelligence.maybe_send_scheduled_digest(datetime(2026, 12, 20, 8, 5)) is None
    assert len(sent) == 1

    # Next day at 08:00 -> sends again
    res2 = intelligence.maybe_send_scheduled_digest(datetime(2026, 12, 21, 8, 0))
    assert res2 is not None and res2["delivery"]["sent"] is True
    assert len(sent) == 2

    # Weekly frequency: Sunday (2026-12-27, weekday=6) skipped, Saturday (2026-12-26, weekday=5) sent
    intelligence.update_digest_config({"frequency": "weekly"})
    assert intelligence.maybe_send_scheduled_digest(datetime(2026, 12, 27, 8, 0)) is None
    assert len(sent) == 2
    res3 = intelligence.maybe_send_scheduled_digest(datetime(2026, 12, 26, 8, 1))
    assert res3 is not None and res3["delivery"]["sent"] is True
    assert len(sent) == 3


def test_send_digest_now_uses_smtp_when_configured(tmp_path, monkeypatch):
    from app import login_alerts

    monkeypatch.setattr(intelligence, "DATA_DIR", tmp_path)
    monkeypatch.setattr(intelligence, "_con", _seed_sales_db)
    monkeypatch.setattr(
        login_alerts,
        "_effective_config",
        lambda: {
            "email_transport": "smtp",
            "smtp_host": "smtp.example.com",
            "smtp_port": 587,
            "smtp_security": "starttls",
            "smtp_user": "user@example.com",
            "smtp_password": "secret",
            "smtp_from": "noreply@amadehlaziz.com",
        },
    )

    smtp_calls = []
    monkeypatch.setattr(
        login_alerts,
        "_deliver_smtp",
        lambda cfg, recs, msg: smtp_calls.append((recs, msg)),
    )

    res = intelligence.send_digest_now({"core": "kg", "recipients": "m.kharaji@gmail.com"})
    assert res["ok"] is True
    assert res["delivery"]["sent"] is True
    assert len(smtp_calls) == 1
    assert smtp_calls[0][0] == ["m.kharaji@gmail.com"]


def test_scheduled_digest_retries_transient_errors_and_stops_on_permanent(tmp_path, monkeypatch):
    from datetime import datetime
    from app import login_alerts

    monkeypatch.setattr(intelligence, "DATA_DIR", tmp_path)
    monkeypatch.setattr(intelligence, "_con", _seed_sales_db)
    intelligence.update_digest_config(
        {
            "enabled": True,
            "frequency": "daily",
            "schedule_hour": 8,
            "core": "kg",
            "recipients": ["ceo@amadehlaziz.com"],
        }
    )

    attempts: list[str] = []

    def flaky_send(recs, subj, plain, html_body):
        attempts.append(subj)
        if len(attempts) == 1:
            raise RuntimeError("curl: (28) Resolving timed out after 8001 milliseconds")

    monkeypatch.setattr(login_alerts, "send_custom_email", flaky_send)

    # Attempt 1 at 08:00 fails transiently -> must NOT lock out today
    r1 = intelligence.maybe_send_scheduled_digest(datetime(2026, 12, 26, 8, 0))
    assert r1 is not None and r1["delivery"]["sent"] is False
    cfg1 = intelligence.load_digest_config()
    assert cfg1["last_scheduled_date"] is None
    assert cfg1["retry_attempts"] == 1
    assert cfg1["next_retry_at"] is not None

    # 5 minutes later -> still inside backoff window
    assert intelligence.maybe_send_scheduled_digest(datetime(2026, 12, 26, 8, 5)) is None
    assert len(attempts) == 1

    # 10 minutes later -> retry succeeds and clears retry state
    r2 = intelligence.maybe_send_scheduled_digest(datetime(2026, 12, 26, 8, 10))
    assert r2 is not None and r2["delivery"]["sent"] is True
    cfg2 = intelligence.load_digest_config()
    assert cfg2["last_scheduled_date"] == "2026-12-26"
    assert cfg2["retry_attempts"] == 0
    assert cfg2["next_retry_at"] is None
    assert len(attempts) == 2

    # Permanent 401 failure on next day -> locks out immediately without retry
    attempts.clear()
    monkeypatch.setattr(
        login_alerts,
        "send_custom_email",
        lambda recs, subj, plain, html_body: (
            attempts.append(subj)
            or (_ for _ in ()).throw(RuntimeError("احراز هویت Exchange ناموفق بود (401)"))
        ),
    )
    r_perm = intelligence.maybe_send_scheduled_digest(datetime(2026, 12, 27, 8, 0))
    assert r_perm is not None and r_perm["delivery"]["sent"] is False
    cfg_perm = intelligence.load_digest_config()
    assert cfg_perm["last_scheduled_date"] == "2026-12-27"
    assert cfg_perm["next_retry_at"] is None
    assert intelligence.maybe_send_scheduled_digest(datetime(2026, 12, 27, 8, 15)) is None
    assert len(attempts) == 1

    # Exhausting max transient retries (3) on next day -> stops after 3rd attempt
    attempts.clear()
    monkeypatch.setattr(
        login_alerts,
        "send_custom_email",
        lambda recs, subj, plain, html_body: (
            attempts.append(subj)
            or (_ for _ in ()).throw(RuntimeError("curl: (6) Could not resolve host"))
        ),
    )
    assert intelligence.maybe_send_scheduled_digest(datetime(2026, 12, 28, 8, 0)) is not None
    assert intelligence.maybe_send_scheduled_digest(datetime(2026, 12, 28, 8, 10)) is not None
    assert intelligence.maybe_send_scheduled_digest(datetime(2026, 12, 28, 8, 20)) is not None
    assert intelligence.maybe_send_scheduled_digest(datetime(2026, 12, 28, 8, 30)) is None
    assert len(attempts) == 3
    assert intelligence.load_digest_config()["last_scheduled_date"] == "2026-12-28"
