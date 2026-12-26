"""Unit tests for multi-tier morning digest reports (branch_manager & supervisor)."""
from __future__ import annotations

from datetime import datetime
import json

import duckdb
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app import digest_tiers, intelligence, login_alerts, rbac


def _seed_multi_branch_db():
    """Create an in-memory DuckDB with two isolated branches, supervisors, visitors, brands, and customers."""
    con = duckdb.connect(":memory:")
    con.execute(
        """
        CREATE TABLE fact_sales (
            core VARCHAR,
            branch VARCHAR,
            supervisor VARCHAR,
            visitor_code VARCHAR,
            visitor VARCHAR,
            customer_code VARCHAR,
            customer_name VARCHAR,
            product_code VARCHAR,
            product_name VARCHAR,
            brand VARCHAR,
            invoice_code VARCHAR,
            year_month BIGINT,
            jdate_key BIGINT,
            rial_vat DOUBLE,
            qty DOUBLE,
            is_return BOOLEAN,
            is_promo BOOLEAN
        )
        """
    )

    rows = [
        # --- تهران / سرپرست الف / ویزیتور علی (brand اوکوپا) ---
        # 5 historical days (14050801..14050805) of 100M, then 14050806 drops to 30M -> anomaly in تهران
        ("کوپا گستر", "تهران", "سرپرست الف", "V1", "ویزیتور علی", "C_TEH_1", "فروشگاه تهران ۱", "P1", "کالا ۱", "اوکوپا", "INV-T1", 140507, 14050720, 80_000_000, 10, False, False),
        ("کوپا گستر", "تهران", "سرپرست الف", "V1", "ویزیتور علی", "C_TEH_1", "فروشگاه تهران ۱", "P1", "کالا ۱", "اوکوپا", "INV-T2", 140508, 14050801, 100_000_000, 12, False, False),
        ("کوپا گستر", "تهران", "سرپرست الف", "V1", "ویزیتور علی", "C_TEH_2", "فروشگاه تهران ۲", "P1", "کالا ۱", "اوکوپا", "INV-T3", 140508, 14050802, 100_000_000, 12, False, False),
        ("کوپا گستر", "تهران", "سرپرست الف", "V1", "ویزیتور علی", "C_TEH_2", "فروشگاه تهران ۲", "P1", "کالا ۱", "اوکوپا", "INV-T4", 140508, 14050803, 100_000_000, 12, False, False),
        ("کوپا گستر", "تهران", "سرپرست الف", "V1", "ویزیتور علی", "C_TEH_2", "فروشگاه تهران ۲", "P1", "کالا ۱", "اوکوپا", "INV-T5", 140508, 14050804, 100_000_000, 12, False, False),
        ("کوپا گستر", "تهران", "سرپرست الف", "V1", "ویزیتور علی", "C_TEH_2", "فروشگاه تهران ۲", "P1", "کالا ۱", "اوکوپا", "INV-T6", 140508, 14050805, 100_000_000, 12, False, False),
        ("کوپا گستر", "تهران", "سرپرست الف", "V1", "ویزیتور علی", "C_TEH_2", "فروشگاه تهران ۲", "P1", "کالا ۱", "اوکوپا", "INV-T7", 140508, 14050825, 30_000_000, 4, False, False),
        # Return in تهران
        ("کوپا گستر", "تهران", "سرپرست الف", "V1", "ویزیتور علی", "C_TEH_1", "فروشگاه تهران ۱", "P1", "کالا ۱", "اوکوپا", "RET-T1", 140508, 14050825, -5_000_000, -1, True, False),
        # --- تهران / سرپرست ب / ویزیتور رضا (brand کوپا) ---
        ("کوپا گستر", "تهران", "سرپرست ب", "V2", "ویزیتور رضا", "C_TEH_3", "فروشگاه تهران ۳", "P2", "کالا ۲", "کوپا", "INV-T8", 140508, 14050810, 50_000_000, 6, False, False),
        ("کوپا گستر", "تهران", "سرپرست ب", "V2", "ویزیتور رضا", "C_TEH_3", "فروشگاه تهران ۳", "P2", "کالا ۲", "کوپا", "INV-T9", 140508, 14050824, 60_000_000, 7, False, False),
        # --- اصفهان / سرپرست ج / ویزیتور سارا (brand الیت) ---
        ("کوپا گستر", "اصفهان", "سرپرست ج", "V3", "ویزیتور سارا", "C_ISF_1", "فروشگاه اصفهان ۱", "P3", "کالا ۳", "الیت", "INV-I1", 140508, 14050805, 200_000_000, 25, False, False),
        ("کوپا گستر", "اصفهان", "سرپرست ج", "V3", "ویزیتور سارا", "C_ISF_1", "فروشگاه اصفهان ۱", "P3", "کالا ۳", "الیت", "INV-I2", 140508, 14050825, 250_000_000, 30, False, False),
    ]
    con.executemany(
        "INSERT INTO fact_sales VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        rows,
    )
    return con


def _seed_rbac_db(tmp_path, monkeypatch):
    """Create a temporary SQLite accounts DB with branch managers, supervisors, and edge-case users."""
    monkeypatch.delenv("SR_AUTH_PG_DSN", raising=False)
    monkeypatch.setattr(rbac, "accounts_path", lambda: tmp_path / "accounts.sqlite")
    con = rbac.connect(create=True)
    now = "2026-12-20T06:00:00Z"
    try:
        con.execute(
            "INSERT INTO roles(name, description, pages, cores, branches, is_admin, scope_mode, created_at, updated_at) "
            "VALUES (?, '', '[\"overview\"]', '[\"kg\"]', '[]', 0, 'branch', ?, ?)",
            ("مدیر شعبه", now, now),
        )
        bm_role_id = con.execute("SELECT id FROM roles WHERE name = ?", ("مدیر شعبه",)).fetchone()[0]

        con.execute(
            "INSERT INTO roles(name, description, pages, cores, branches, is_admin, scope_mode, created_at, updated_at) "
            "VALUES (?, '', '[\"overview\"]', '[\"kg\"]', '[]', 0, 'supervisor', ?, ?)",
            ("سرپرست شعبه", now, now),
        )
        sup_role_id = con.execute("SELECT id FROM roles WHERE name = ?", ("سرپرست شعبه",)).fetchone()[0]

        con.execute(
            "INSERT INTO roles(name, description, pages, cores, branches, is_admin, scope_mode, created_at, updated_at) "
            "VALUES (?, '', '[\"overview\"]', '[\"kg\"]', '[]', 0, 'all', ?, ?)",
            ("مدیرعامل", now, now),
        )
        exec_role_id = con.execute("SELECT id FROM roles WHERE name = ?", ("مدیرعامل",)).fetchone()[0]

        users = [
            # Active branch manager with valid email (تهران)
            ("bm_tehran", "مدیر تهران", "tehran.mgr@amadehlaziz.com", "hash", bm_role_id, 1, json.dumps(["تهران"], ensure_ascii=False), "[]"),
            # Active branch manager WITHOUT email (اصفهان) -> must appear in missing_email_users
            ("bm_isfahan", "مدیر اصفهان", "", "hash", bm_role_id, 1, json.dumps(["اصفهان"], ensure_ascii=False), "[]"),
            # Inactive branch manager -> must be ignored
            ("bm_inactive", "مدیر غیرفعال", "inactive@amadehlaziz.com", "hash", bm_role_id, 0, json.dumps(["شیراز"], ensure_ascii=False), "[]"),
            # Active branch manager with EMPTY branches -> fail closed (ignored)
            ("bm_empty", "مدیر بدون شعبه", "empty.bm@amadehlaziz.com", "hash", bm_role_id, 1, "[]", "[]"),
            # Active supervisor with valid email (سرپرست الف)
            ("sup_a", "سرپرست الف", "sup.a@amadehlaziz.com", "hash", sup_role_id, 1, json.dumps(["تهران"], ensure_ascii=False), json.dumps(["سرپرست الف"], ensure_ascii=False)),
            # Active supervisor WITHOUT email (سرپرست ب) -> must appear in missing_email_users
            ("sup_b", "سرپرست ب", "", "hash", sup_role_id, 1, json.dumps(["تهران"], ensure_ascii=False), json.dumps(["سرپرست ب"], ensure_ascii=False)),
            # Executive (scope_mode='all') -> must NOT appear in branch_manager or supervisor tiers
            ("ceo", "مدیرعامل", "ceo@amadehlaziz.com", "hash", exec_role_id, 1, "[]", "[]"),
        ]
        for username, display_name, email, pw_hash, role_id, is_active, branches_json, sups_json in users:
            con.execute(
                "INSERT INTO users(username, display_name, email, password_hash, role_id, is_active, branches, supervisors, created_at, updated_at) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (username, display_name, email, pw_hash, role_id, is_active, branches_json, sups_json, now, now),
            )
        con.commit()
    finally:
        con.close()


def test_branch_manager_strict_isolation_and_font():
    con = _seed_multi_branch_db()
    try:
        all_secs = [f["id"] for f in digest_tiers.TIER_FIELDS["branch_manager"]]
        summary = digest_tiers.collect_branch_manager_data(
            con,
            core_code="kg",
            branches=["تهران"],
            sections=all_secs,
            top_n=8,
            anomalies_fn=intelligence.compute_anomalies,
        )
        # تهران gross = 80 + 5*100 + 30 + 50 + 60 = 720M (اصفهان 450M must NOT be included)
        assert summary["gross_rial"] == 720_000_000.0
        assert summary["returns_rial"] == 5_000_000.0
        assert summary["supervisors_count"] == 2
        assert summary["visitors_count"] == 2

        sup_names = {s["supervisor"] for s in summary["supervisors_performance"]}
        assert sup_names == {"سرپرست الف", "سرپرست ب"}
        assert "سرپرست ج" not in sup_names

        vis_names = {v["visitor"] for v in summary["top_visitors"]}
        assert "ویزیتور سارا" not in vis_names

        brand_names = {b["brand"] for b in summary["top_brands"]}
        assert "الیت" not in brand_names
        assert "اوکوپا" in brand_names

        subject, plain, html_body = digest_tiers.render_branch_manager_email(
            summary,
            sections=all_secs,
            recipient_label="مدیر تهران",
        )
        assert "تهران" in subject
        assert "تهران" in html_body
        assert "اصفهان" not in html_body
        assert "سرپرست ج" not in html_body
        assert "ویزیتور سارا" not in html_body
        assert "الیت" not in html_body
        assert "B Koodak" in html_body
        assert "<svg" not in html_body.lower()
        assert "<canvas" not in html_body.lower()
        assert "اصفهان" not in plain
    finally:
        con.close()


def test_supervisor_strict_isolation_and_font():
    con = _seed_multi_branch_db()
    try:
        all_secs = [f["id"] for f in digest_tiers.TIER_FIELDS["supervisor"]]
        summary = digest_tiers.collect_supervisor_data(
            con,
            core_code="kg",
            supervisors=["سرپرست الف"],
            sections=all_secs,
            top_n=8,
            branches=["تهران"],
        )
        # سرپرست الف gross = 80 + 5*100 + 30 = 610M (سرپرست ب 110M & سرپرست ج 450M excluded)
        assert summary["gross_rial"] == 610_000_000.0
        assert summary["visitors_count"] == 1
        assert [v["visitor"] for v in summary["visitors_performance"]] == ["ویزیتور علی"]

        brand_names = {b["brand"] for b in summary["top_brands"]}
        assert brand_names == {"اوکوپا"}

        at_risk_codes = {c["customer_code"] for c in summary["at_risk_customers"]}
        assert "C_TEH_3" not in at_risk_codes
        assert "C_ISF_1" not in at_risk_codes

        subject, plain, html_body = digest_tiers.render_supervisor_email(
            summary,
            sections=all_secs,
            recipient_label="سرپرست الف",
        )
        assert "سرپرست الف" in subject
        assert "ویزیتور علی" in html_body
        assert "ویزیتور رضا" not in html_body
        assert "ویزیتور سارا" not in html_body
        assert "سرپرست ب" not in html_body
        assert "سرپرست ج" not in html_body
        assert "اصفهان" not in html_body
        assert "B Koodak" in html_body
        assert "<svg" not in html_body.lower()
        assert "<canvas" not in html_body.lower()
        assert "ویزیتور رضا" not in plain
    finally:
        con.close()


def test_fail_closed_on_empty_scope():
    con = _seed_multi_branch_db()
    try:
        bm_empty = digest_tiers.collect_branch_manager_data(
            con,
            core_code="kg",
            branches=[],
            sections=["kpi_summary", "supervisors_performance", "visitors_performance", "top_brands"],
        )
        assert bm_empty["gross_rial"] == 0.0
        assert bm_empty["customers"] == 0
        assert bm_empty["supervisors_performance"] == []
        assert bm_empty["top_visitors"] == []
        assert bm_empty["top_brands"] == []

        sup_empty = digest_tiers.collect_supervisor_data(
            con,
            core_code="kg",
            supervisors=[],
            sections=["kpi_summary", "visitors_performance", "top_brands", "at_risk_customers"],
        )
        assert sup_empty["gross_rial"] == 0.0
        assert sup_empty["customers"] == 0
        assert sup_empty["visitors_performance"] == []
        assert sup_empty["top_brands"] == []
        assert sup_empty["at_risk_customers"] == []
    finally:
        con.close()


def test_rbac_auto_discovery_and_missing_email_reporting(tmp_path, monkeypatch):
    monkeypatch.setattr(digest_tiers, "CONFIG_FILE", tmp_path / "digest_tiers_config.json")
    _seed_rbac_db(tmp_path, monkeypatch)

    bm_cfg = digest_tiers.get_tier_config("branch_manager")
    assert len(bm_cfg["resolved_recipients"]) == 1
    assert bm_cfg["resolved_recipients"][0]["username"] == "bm_tehran"
    assert bm_cfg["resolved_recipients"][0]["email"] == "tehran.mgr@amadehlaziz.com"
    assert bm_cfg["resolved_recipients"][0]["targets"] == ["تهران"]

    assert len(bm_cfg["missing_email_users"]) == 1
    assert bm_cfg["missing_email_users"][0]["username"] == "bm_isfahan"
    assert bm_cfg["missing_email_users"][0]["targets"] == ["اصفهان"]

    sup_cfg = digest_tiers.get_tier_config("supervisor")
    assert len(sup_cfg["resolved_recipients"]) == 1
    assert sup_cfg["resolved_recipients"][0]["username"] == "sup_a"
    assert sup_cfg["resolved_recipients"][0]["targets"] == ["سرپرست الف"]

    assert len(sup_cfg["missing_email_users"]) == 1
    assert sup_cfg["missing_email_users"][0]["username"] == "sup_b"
    assert sup_cfg["missing_email_users"][0]["targets"] == ["سرپرست ب"]

    # Adding extra_recipients merges cleanly and turning auto_from_rbac off excludes RBAC users
    updated = digest_tiers.update_tier_config(
        "branch_manager",
        {
            "auto_from_rbac": False,
            "extra_recipients": [{"target": "اصفهان", "email": "isfahan.ext@amadehlaziz.com", "label": "نماینده اصفهان"}],
        },
    )
    assert len(updated["resolved_recipients"]) == 1
    assert updated["resolved_recipients"][0]["source"] == "extra"
    assert updated["resolved_recipients"][0]["email"] == "isfahan.ext@amadehlaziz.com"
    assert updated["missing_email_users"] == []


def test_preview_only_and_test_recipient_never_email_real_managers(tmp_path, monkeypatch):
    monkeypatch.setattr(digest_tiers, "CONFIG_FILE", tmp_path / "digest_tiers_config.json")
    monkeypatch.setattr(digest_tiers, "_con", _seed_multi_branch_db)
    _seed_rbac_db(tmp_path, monkeypatch)

    sent_emails: list[tuple[list[str], str, str]] = []
    monkeypatch.setattr(
        login_alerts,
        "send_custom_email",
        lambda recs, subj, plain, html_body: sent_emails.append((list(recs), subj, html_body)),
    )

    # 1. preview_only=True must NOT send any email
    prev = digest_tiers.send_tier_digest(
        "branch_manager",
        {"preview_only": True, "target": "تهران", "custom_note": "بررسی تارگت هفته"},
    )
    assert prev["ok"] is True
    assert prev["delivery"]["mode"] == "preview"
    assert prev["delivery"]["sent"] is True
    assert "تهران" in prev["preview_html"]
    assert "اصفهان" not in prev["preview_html"]
    assert "بررسی تارگت هفته" in prev["preview_html"]
    assert "B Koodak" in prev["preview_html"]
    assert len(sent_emails) == 0

    # 2. test_recipient override must send ONLY to test_recipient, never to tehran.mgr@amadehlaziz.com
    test_res = digest_tiers.send_tier_digest(
        "branch_manager",
        {"test_recipient": "admin.test@amadehlaziz.com", "target": "اصفهان"},
    )
    assert test_res["ok"] is True
    assert test_res["delivery"]["mode"] == "test"
    assert test_res["delivery"]["sent"] is True
    assert len(sent_emails) == 1
    assert sent_emails[0][0] == ["admin.test@amadehlaziz.com"]
    assert sent_emails[0][1].startswith("[آزمایشی]")
    assert "اصفهان" in sent_emails[0][2]
    assert "تهران" not in sent_emails[0][2]

    # 3. Full batch send delivers personalized scoped emails to each resolved recipient
    digest_tiers.update_tier_config(
        "branch_manager",
        {"extra_recipients": [{"target": "اصفهان", "email": "isfahan.mgr@amadehlaziz.com", "label": "مدیر اصفهان"}]},
    )
    batch_res = digest_tiers.send_tier_digest("branch_manager", {})
    assert batch_res["ok"] is True
    assert batch_res["delivery"]["mode"] == "batch"
    assert batch_res["delivery"]["sent_count"] == 2
    assert batch_res["delivery"]["failed_count"] == 0
    assert len(sent_emails) == 3

    by_email = {recs[0]: html_body for recs, _subj, html_body in sent_emails[1:]}
    assert "تهران" in by_email["tehran.mgr@amadehlaziz.com"]
    assert "اصفهان" not in by_email["tehran.mgr@amadehlaziz.com"]
    assert "اصفهان" in by_email["isfahan.mgr@amadehlaziz.com"]
    assert "تهران" not in by_email["isfahan.mgr@amadehlaziz.com"]


def test_scheduled_tier_digests_daily_and_weekly_saturday(tmp_path, monkeypatch):
    monkeypatch.setattr(digest_tiers, "CONFIG_FILE", tmp_path / "digest_tiers_config.json")
    monkeypatch.setattr(digest_tiers, "_con", _seed_multi_branch_db)
    _seed_rbac_db(tmp_path, monkeypatch)

    sent: list[tuple[list[str], str]] = []
    monkeypatch.setattr(
        login_alerts,
        "send_custom_email",
        lambda recs, subj, plain, html_body: sent.append((list(recs), subj)),
    )

    # Both disabled -> nothing sent
    out0 = digest_tiers.maybe_send_scheduled_tier_digests(datetime(2026, 12, 20, 8, 0))
    assert all(v is None for v in out0.values())
    assert len(sent) == 0

    # Enable branch_manager daily at 08:00, supervisor weekly (Saturday) at 08:00
    digest_tiers.update_tier_config(
        "branch_manager",
        {"enabled": True, "frequency": "daily", "schedule_hour": 8, "core": "kg"},
    )
    digest_tiers.update_tier_config(
        "supervisor",
        {"enabled": True, "frequency": "weekly", "schedule_hour": 8, "core": "kg"},
    )

    # Wrong hour (07:59) -> neither sends
    out_wrong = digest_tiers.maybe_send_scheduled_tier_digests(datetime(2026, 12, 20, 7, 59))
    assert all(v is None for v in out_wrong.values())
    assert len(sent) == 0

    # Sunday 2026-12-20 08:00 (weekday=6): daily branch_manager sends, weekly supervisor skipped
    out_sun = digest_tiers.maybe_send_scheduled_tier_digests(datetime(2026, 12, 20, 8, 0))
    assert out_sun["branch_manager"] is not None
    assert out_sun["branch_manager"]["delivery"]["sent"] is True
    assert out_sun["supervisor"] is None
    assert len(sent) == 1
    assert sent[0][0] == ["tehran.mgr@amadehlaziz.com"]

    # Same day 5 minutes later -> must NOT double-send
    out_dup = digest_tiers.maybe_send_scheduled_tier_digests(datetime(2026, 12, 20, 8, 5))
    assert all(v is None for v in out_dup.values())
    assert len(sent) == 1

    # Saturday 2026-12-26 08:00 (weekday=5): BOTH daily branch_manager AND weekly supervisor send
    out_sat = digest_tiers.maybe_send_scheduled_tier_digests(datetime(2026, 12, 26, 8, 0))
    assert out_sat["branch_manager"] is not None and out_sat["branch_manager"]["delivery"]["sent"] is True
    assert out_sat["supervisor"] is not None and out_sat["supervisor"]["delivery"]["sent"] is True
    assert len(sent) == 3
    assert {s[0][0] for s in sent[1:]} == {"tehran.mgr@amadehlaziz.com", "sup.a@amadehlaziz.com"}


def test_fastapi_tier_endpoints_and_admin_rbac(tmp_path, monkeypatch):
    monkeypatch.setattr(digest_tiers, "CONFIG_FILE", tmp_path / "digest_tiers_config.json")
    monkeypatch.setattr(digest_tiers, "_con", _seed_multi_branch_db)
    monkeypatch.setattr(intelligence, "_con", _seed_multi_branch_db)
    _seed_rbac_db(tmp_path, monkeypatch)

    # Verify RBAC enforces admin-only access on all three routes
    assert rbac.access_for("GET", "/api/admin/digest/tiers") == ("admin", ())
    assert rbac.access_for("PUT", "/api/admin/digest/tiers/branch_manager") == ("admin", ())
    assert rbac.access_for("POST", "/api/admin/digest/tiers/supervisor/send-now") == ("admin", ())

    app = FastAPI()
    app.include_router(intelligence.router)
    client = TestClient(app)

    # GET /api/admin/digest/tiers
    resp = client.get("/api/admin/digest/tiers")
    assert resp.status_code == 200
    data = resp.json()
    assert set(data.keys()) == {"branch_manager", "supervisor", "vip", "business_manager"}
    assert "available_fields" in data["branch_manager"]
    assert "resolved_recipients" in data["branch_manager"]
    assert "missing_email_users" in data["branch_manager"]
    assert set(data["branch_manager"]["available_targets"]) == {"تهران", "اصفهان"}
    assert set(data["supervisor"]["available_targets"]) == {"سرپرست الف", "سرپرست ب", "سرپرست ج"}

    # PUT /api/admin/digest/tiers/{tier} — valid & invalid
    put_ok = client.put(
        "/api/admin/digest/tiers/branch_manager",
        json={"enabled": True, "schedule_hour": 7, "frequency": "daily", "top_n": 6},
    )
    assert put_ok.status_code == 200
    put_body = put_ok.json()
    assert put_body["enabled"] is True
    assert put_body["schedule_hour"] == 7
    assert put_body["top_n"] == 6
    assert set(put_body["available_targets"]) == {"تهران", "اصفهان"}

    put_bad = client.put("/api/admin/digest/tiers/invalid_tier", json={"enabled": True})
    assert put_bad.status_code == 400

    # POST /api/admin/digest/tiers/{tier}/send-now — valid preview & invalid tier
    post_ok = client.post(
        "/api/admin/digest/tiers/supervisor/send-now",
        json={"preview_only": True, "target": "سرپرست الف"},
    )
    assert post_ok.status_code == 200
    post_body = post_ok.json()
    assert post_body["ok"] is True
    assert post_body["tier"] == "supervisor"
    assert "ویزیتور علی" in post_body["preview_html"]
    assert "ویزیتور رضا" not in post_body["preview_html"]
    assert "B Koodak" in post_body["preview_html"]

    post_bad = client.post("/api/admin/digest/tiers/unknown/send-now", json={"preview_only": True})
    assert post_bad.status_code == 400


def test_scheduled_tier_digest_retries_only_total_transient_failure(tmp_path, monkeypatch):
    monkeypatch.setattr(digest_tiers, "CONFIG_FILE", tmp_path / "digest_tiers_config.json")
    monkeypatch.setattr(digest_tiers, "_con", _seed_multi_branch_db)
    _seed_rbac_db(tmp_path, monkeypatch)

    digest_tiers.update_tier_config(
        "branch_manager",
        {
            "enabled": True,
            "frequency": "daily",
            "schedule_hour": 8,
            "core": "kg",
            "extra_recipients": [
                {"target": "اصفهان", "email": "isfahan.mgr@amadehlaziz.com", "label": "مدیر اصفهان"},
            ],
        },
    )

    calls: list[str] = []

    def total_transient_then_ok(recs, subj, plain, html_body):
        calls.append(recs[0])
        if len(calls) <= 2:
            raise RuntimeError("curl: (28) Resolving timed out after 8001 milliseconds")

    monkeypatch.setattr(login_alerts, "send_custom_email", total_transient_then_ok)

    # Attempt 1 at 08:00: both fail transiently -> retry scheduled
    out1 = digest_tiers.maybe_send_scheduled_tier_digests(datetime(2026, 12, 26, 8, 0))
    assert out1["branch_manager"]["delivery"]["sent_count"] == 0
    cfg1 = digest_tiers.load_tiers_config()["branch_manager"]
    assert cfg1["last_scheduled_date"] is None
    assert cfg1["retry_attempts"] == 1
    assert cfg1["next_retry_at"] is not None

    # 5 minutes later -> inside backoff window
    out_wait = digest_tiers.maybe_send_scheduled_tier_digests(datetime(2026, 12, 26, 8, 5))
    assert out_wait["branch_manager"] is None
    assert len(calls) == 2

    # 10 minutes later -> retry succeeds and clears retry state
    out2 = digest_tiers.maybe_send_scheduled_tier_digests(datetime(2026, 12, 26, 8, 10))
    assert out2["branch_manager"]["delivery"]["sent_count"] == 2
    cfg2 = digest_tiers.load_tiers_config()["branch_manager"]
    assert cfg2["last_scheduled_date"] == "2026-12-26"
    assert cfg2["retry_attempts"] == 0
    assert cfg2["next_retry_at"] is None

    # Partial failure on next day -> must NOT auto-retry (avoid spamming manager who received it)
    calls.clear()

    def partial_failure(recs, subj, plain, html_body):
        calls.append(recs[0])
        if len(calls) == 2:
            raise RuntimeError("curl: (28) Resolving timed out after 8001 milliseconds")

    monkeypatch.setattr(login_alerts, "send_custom_email", partial_failure)
    out_part = digest_tiers.maybe_send_scheduled_tier_digests(datetime(2026, 12, 27, 8, 0))
    assert out_part["branch_manager"]["delivery"]["sent_count"] == 1
    assert out_part["branch_manager"]["delivery"]["failed_count"] == 1
    cfg_part = digest_tiers.load_tiers_config()["branch_manager"]
    assert cfg_part["last_scheduled_date"] == "2026-12-27"
    assert cfg_part["next_retry_at"] is None
    out_no_dup = digest_tiers.maybe_send_scheduled_tier_digests(datetime(2026, 12, 27, 8, 15))
    assert out_no_dup["branch_manager"] is None
    assert len(calls) == 2

    # Permanent 401 failure on next day -> must NOT retry
    calls.clear()
    monkeypatch.setattr(
        login_alerts,
        "send_custom_email",
        lambda recs, subj, plain, html_body: (
            calls.append(recs[0])
            or (_ for _ in ()).throw(RuntimeError("احراز هویت Exchange ناموفق بود (401)"))
        ),
    )
    out_perm = digest_tiers.maybe_send_scheduled_tier_digests(datetime(2026, 12, 28, 8, 0))
    assert out_perm["branch_manager"]["delivery"]["sent_count"] == 0
    assert digest_tiers.load_tiers_config()["branch_manager"]["last_scheduled_date"] == "2026-12-28"
    assert digest_tiers.maybe_send_scheduled_tier_digests(datetime(2026, 12, 28, 8, 15))["branch_manager"] is None
    assert len(calls) == 2
