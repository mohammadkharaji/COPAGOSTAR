"""Tests for unified executive HTML email theme across all 5 digest report renderers."""
from __future__ import annotations

from app import digest_report, digest_tiers, digest_tiers_vip_bm


def _sample_executive_summary() -> dict:
    return {
        "core_code": "kg",
        "core_label": "کوپا گستر (مویرگی)",
        "last_date_key": "14050825",
        "gross_rial": 48_500_000_000.0,
        "qty_cartons": 12450.0,
        "customers": 1840,
        "invoices": 3420,
        "avg_invoice_rial": 14_181_286.0,
        "returns_rial": 720_000_000.0,
        "return_rate_pct": 1.48,
        "monthly_comparison": {
            "current_ym": "140508",
            "current_label": "آبان ۱۴۰۵",
            "current_rial": 48_500_000_000.0,
            "prev_ym": "140507",
            "prev_label": "مهر ۱۴۰۵",
            "prev_rial": 42_100_000_000.0,
            "growth_pct": 15.2,
        },
        "daily_trend": [
            {"date_key": "14050819", "label": "۰۸/۱۹", "rial": 5_400_000_000.0},
            {"date_key": "14050820", "label": "۰۸/۲۰", "rial": 6_200_000_000.0},
            {"date_key": "14050821", "label": "۰۸/۲۱", "rial": 7_800_000_000.0},
            {"date_key": "14050822", "label": "۰۸/۲۲", "rial": 6_900_000_000.0},
            {"date_key": "14050823", "label": "۰۸/۲۳", "rial": 8_900_000_000.0},
            {"date_key": "14050824", "label": "۰۸/۲۴", "rial": 6_400_000_000.0},
            {"date_key": "14050825", "label": "۰۸/۲۵", "rial": 7_100_000_000.0},
        ],
        "top_branches": [
            {"branch": "تهران", "rial": 18_500_000_000.0, "qty": 4800, "share_pct": 38.1},
            {"branch": "اصفهان", "rial": 11_200_000_000.0, "qty": 2900, "share_pct": 23.1},
            {"branch": "مشهد", "rial": 8_400_000_000.0, "qty": 2100, "share_pct": 17.3},
        ],
        "top_brands": [
            {"brand": "اوکوپا", "rial": 22_000_000_000.0, "qty": 5400, "share_pct": 45.4},
            {"brand": "کوپا", "rial": 15_000_000_000.0, "qty": 3900, "share_pct": 30.9},
        ],
        "top_products": [
            {"product": "ویفر شکلاتی", "brand": "اوکوپا", "rial": 9_100_000_000.0, "qty": 2200, "share_pct": 18.8},
        ],
        "anomalies": [
            {"severity": "high", "title": "افت ۳۵٪ فروش روزانه در شعبه تبریز"},
        ],
        "at_risk_customers": [
            {
                "customer_code": "C1",
                "customer_name": "هایپرمارکت نمونه",
                "branch": "تهران",
                "total_rial": 1_250_000_000.0,
                "days_since_last": 24,
                "overdue_ratio": 2.1,
                "churn_risk": "high",
            }
        ],
    }


def _assert_outlook_safe_and_styled(html_body: str) -> None:
    low = html_body.lower()
    assert "<svg" not in low
    assert "<canvas" not in low
    assert "B Koodak" in html_body
    assert 'dir="rtl"' in html_body
    assert "نبض فروش کوپا گستر" in html_body
    assert "copadash.amadehlaziz.com" in html_body
    # Outlook-native bulletproof guarantees: fixed MSO width, solid bgcolor, no broken linear-gradient/rgba
    assert "bgcolor=" in low
    assert "<!--[if mso]>" in low
    assert "linear-gradient(" not in low
    assert "rgba(" not in low


def test_executive_digest_luxury_theme_and_xss_escaping():
    summary = _sample_executive_summary()
    all_secs = [f["id"] for f in digest_report.DIGEST_FIELDS]
    subject, plain, html_body = digest_report.render_digest_email(
        summary,
        sections=all_secs,
        custom_note='تمرکز ویژه روی <script>alert(1)</script> "تهران"',
    )
    assert "مویرگی" in subject
    assert "۴۸.۵ م.ر" in plain
    assert "تهران" in html_body
    _assert_outlook_safe_and_styled(html_body)
    # New executive visual components
    assert "میانگین روزانه" in html_body
    assert "اوج فروش روزانه" in html_body
    assert "تغییر خالص نسبت به ماه قبل" in html_body
    assert "وضعیت مطلوب" in html_body
    # Gold podium badge for #1
    assert "#FEF3C7" in html_body
    # XSS safety
    assert "<script>" not in html_body
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in html_body


def test_branch_and_supervisor_emails_use_unified_theme():
    bm_summary = {
        "core_code": "kg",
        "core_label": "کوپا گستر (مویرگی)",
        "scope_label": "شعبه تهران",
        "last_date_key": "14050825",
        "gross_rial": 18_500_000_000.0,
        "qty_cartons": 4800.0,
        "customers": 620,
        "invoices": 1240,
        "avg_invoice_rial": 14_919_355.0,
        "returns_rial": 410_000_000.0,
        "return_rate_pct": 2.22,
        "supervisors_count": 4,
        "visitors_count": 18,
        "monthly_comparison": _sample_executive_summary()["monthly_comparison"],
        "daily_trend": _sample_executive_summary()["daily_trend"],
        "supervisors_performance": [
            {"supervisor": "سرپرست الف", "meta": "۵ ویزیتور", "rial": 9_200_000_000.0, "qty": 2400, "share_pct": 49.7}
        ],
        "top_visitors": [
            {"visitor": "علی رضایی", "supervisor": "سرپرست الف", "rial": 3_100_000_000.0, "qty": 820, "share_pct": 16.8}
        ],
        "low_visitors": [
            {"visitor": "رضا محمدی", "supervisor": "سرپرست ب", "rial": 120_000_000.0, "days_since_last": 9}
        ],
        "top_brands": _sample_executive_summary()["top_brands"],
        "anomalies": [],
    }
    _, _, bm_html = digest_tiers.render_branch_manager_email(
        bm_summary,
        sections=[f["id"] for f in digest_tiers.TIER_FIELDS["branch_manager"]],
        recipient_label="مدیر تهران",
    )
    _assert_outlook_safe_and_styled(bm_html)
    assert "مدیر تهران" in bm_html
    assert "گزارش مدیران شعب" in bm_html
    assert "نیازمند توجه" in bm_html

    sup_summary = {
        "core_code": "kg",
        "core_label": "کوپا گستر (مویرگی)",
        "scope_label": "سرپرست الف",
        "last_date_key": "14050825",
        "gross_rial": 9_200_000_000.0,
        "qty_cartons": 2400.0,
        "customers": 280,
        "invoices": 610,
        "avg_invoice_rial": 15_081_967.0,
        "avg_daily_invoices": 14.3,
        "visitors_count": 5,
        "returns_rial": 520_000_000.0,
        "return_rate_pct": 5.65,
        "monthly_comparison": _sample_executive_summary()["monthly_comparison"],
        "daily_trend": _sample_executive_summary()["daily_trend"],
        "visitors_performance": [
            {
                "visitor": "علی رضایی",
                "rial": 3_100_000_000.0,
                "qty": 820,
                "customers": 95,
                "invoices": 210,
                "avg_daily_invoices": 15.0,
                "share_pct": 33.7,
            }
        ],
        "top_brands": _sample_executive_summary()["top_brands"],
        "at_risk_customers": [
            {
                "customer_name": "فروشگاه البرز",
                "visitor": "علی رضایی",
                "total_rial": 450_000_000.0,
                "days_since_last": 19,
                "churn_risk": "high",
            }
        ],
    }
    _, _, sup_html = digest_tiers.render_supervisor_email(
        sup_summary,
        sections=[f["id"] for f in digest_tiers.TIER_FIELDS["supervisor"]],
        recipient_label="سرپرست الف",
    )
    _assert_outlook_safe_and_styled(sup_html)
    assert "گزارش سرپرستان فروش" in sup_html
    assert "هشدار بالا" in sup_html


def test_vip_and_business_manager_emails_use_unified_theme():
    vip_summary = {
        "tier": "vip",
        "core": "kg",
        "core_label": "کوپا گستر",
        "scope_label": "کل واحد VIP",
        "latest_ym": "140508",
        "latest_ym_label": "آبان ۱۴۰۵",
        "latest_jdate": "14050825",
        "latest_jdate_label": "۱۴۰۵/۰۸/۲۵",
        "kpis": {
            "gross_rial": 12_400_000_000.0,
            "return_rial": 180_000_000.0,
            "net_rial": 12_220_000_000.0,
            "cartons": 3100.0,
            "active_vip_customers": 84,
            "total_vip_roster": 100,
            "coverage_pct": 84.0,
            "invoices": 420,
            "avg_invoice_rial": 29_523_809.0,
            "trade_supervisors_count": 3,
        },
        "monthly_comparison": _sample_executive_summary()["monthly_comparison"],
        "daily_trend": _sample_executive_summary()["daily_trend"],
        "trade_supervisors": [{"name": "سرپرست ترید الف", "rial": 6_200_000_000.0, "qty": 1550, "share_pct": 50.0}],
        "vip_branches": [{"name": "شعبه تهران", "rial": 7_400_000_000.0, "qty": 1850, "share_pct": 59.7}],
        "top_vip_customers": [{"name": "فروشگاه ستاره", "tier": "VIP+", "branch": "شعبه تهران", "rial": 2_100_000_000.0}],
        "top_brands": [{"name": "اوکوپا", "rial": 5_800_000_000.0, "qty": 1400, "share_pct": 46.8}],
        "returns": {"rial": 180_000_000.0, "qty": 45.0, "rate_pct": 1.45},
        "at_risk_vip": [
            {
                "name": "فروشگاه الماس",
                "tier": "VIP",
                "branch": "شعبه اصفهان",
                "trade_supervisor": "سرپرست ترید ب",
                "hist_rial": 1_800_000_000.0,
                "last_jdate": "۱۴۰۵/۰۷/۱۸",
            }
        ],
    }
    _, _, vip_html = digest_tiers_vip_bm.render_vip_email(vip_summary, recipient_label="مدیر VIP")
    _assert_outlook_safe_and_styled(vip_html)
    assert "گزارش واحد VIP" in vip_html
    assert "فروشگاه ستاره" in vip_html
    assert "حجم مرجوعی" in vip_html

    bm_summary = {
        "tier": "business_manager",
        "core": "kg",
        "core_label": "کوپا گستر",
        "scope_label": "مدیر بیزینس الف",
        "managed_product_groups": ["شکلات و ویفر", "بیسکویت"],
        "latest_ym": "140508",
        "latest_ym_label": "آبان ۱۴۰۵",
        "latest_jdate": "14050825",
        "latest_jdate_label": "۱۴۰۵/۰۸/۲۵",
        "kpis": {
            "gross_rial": 16_800_000_000.0,
            "cartons": 4200.0,
            "portfolio_share_pct": 34.6,
            "active_customers": 1120,
            "invoices": 1950,
            "avg_lines_per_invoice": 3.45,
            "portfolio_avg_lines": 2.91,
            "avg_daily_invoices": 8.6,
            "product_groups_count": 2,
        },
        "monthly_comparison": _sample_executive_summary()["monthly_comparison"],
        "daily_trend": _sample_executive_summary()["daily_trend"],
        "product_groups": [{"name": "شکلات و ویفر", "rial": 10_200_000_000.0, "qty": 2500, "share_pct": 60.7}],
        "top_branches": [{"name": "شعبه تهران", "rial": 6_100_000_000.0, "qty": 1500, "share_pct": 36.3}],
        "top_brands": [{"name": "اوکوپا", "rial": 9_400_000_000.0, "qty": 2300, "share_pct": 56.0}],
        "top_products": [{"name": "ویفر شکلاتی", "rial": 4_200_000_000.0, "qty": 1050, "share_pct": 25.0}],
        "returns": {"rial": 210_000_000.0, "qty": 52.0, "rate_pct": 1.25},
    }
    _, _, bm_html = digest_tiers_vip_bm.render_business_manager_email(bm_summary, recipient_label="مدیر بیزینس الف")
    _assert_outlook_safe_and_styled(bm_html)
    assert "گزارش مدیران بیزینس" in bm_html
    assert "شکلات و ویفر" in bm_html
