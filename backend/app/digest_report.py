"""Visual Executive Digest report builder (DuckDB queries + Outlook-safe HTML charts).

All charts use pure table-based HTML/CSS so they render crisply in Microsoft Outlook,
Exchange OWA, Gmail, and Apple Mail without relying on blocked SVG/canvas/external images.
"""
from __future__ import annotations

import html
from typing import Any

from .config import CORES, DEFAULT_CORE
from .email_theme import (
    get_theme,
    render_anomalies_card,
    render_bar_ranking,
    render_daily_trend,
    render_data_table,
    render_kpi_grid,
    render_monthly_comparison,
    render_note_banner,
    render_returns_card,
    wrap_report_email,
)
from .jalali import jalali_to_gregorian
from .login_alerts import EMAIL_FONT_FAMILY
from .query_helpers import SALES_ONLY

_FA_DIGITS = str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")

_JALALI_MONTHS = {
    1: "فروردین",
    2: "اردیبهشت",
    3: "خرداد",
    4: "تیر",
    5: "مرداد",
    6: "شهریور",
    7: "مهر",
    8: "آبان",
    9: "آذر",
    10: "دی",
    11: "بهمن",
    12: "اسفند",
}

DIGEST_FIELDS: list[dict[str, Any]] = [
    {
        "id": "kpi_summary",
        "label": "کارت‌های شاخص کلیدی (KPI)",
        "description": "فروش ناخالص ریالی، کارتن، مشتریان فعال و میانگین فاکتور",
        "default": True,
    },
    {
        "id": "monthly_comparison",
        "label": "مقایسه ماه جاری با ماه قبل",
        "description": "نمودار مقایسه‌ای فروش ماه جاری در برابر ماه قبل و درصد رشد",
        "default": True,
    },
    {
        "id": "daily_trend",
        "label": "نمودار ستونی روند فروش ۷ روز اخیر",
        "description": "نمودار ستونی فروش روزانه به تفکیک تاریخ شمسی",
        "default": True,
    },
    {
        "id": "top_branches",
        "label": "نمودار میله‌ای شعب برتر",
        "description": "رتبه‌بندی شعب پرفروش با سهم درصدی و مبلغ ریالی",
        "default": True,
    },
    {
        "id": "top_brands",
        "label": "نمودار میله‌ای برندهای برتر",
        "description": "رتبه‌بندی برندهای پرفروش با سهم درصدی",
        "default": True,
    },
    {
        "id": "top_products",
        "label": "نمودار میله‌ای کالاهای پرفروش",
        "description": "پرفروش‌ترین کالاها به همراه برند و حجم فروش",
        "default": False,
    },
    {
        "id": "returns_summary",
        "label": "خلاصه و نرخ مرجوعی",
        "description": "مبلغ کل مرجوعی و درصد آن نسبت به فروش ناخالص",
        "default": True,
    },
    {
        "id": "anomalies",
        "label": "رادار هشدارهای ناهنجاری شعب",
        "description": "هشدارهای افت فروش روزانه و جهش نرخ مرجوعی",
        "default": True,
    },
    {
        "id": "at_risk_customers",
        "label": "مشتریان در معرض ریزش",
        "description": "مشتریان باارزشی که از چرخه خرید معمول عقب افتاده‌اند",
        "default": False,
    },
]

VALID_FIELD_IDS = frozenset(f["id"] for f in DIGEST_FIELDS)
DEFAULT_SECTION_IDS = [f["id"] for f in DIGEST_FIELDS if f["default"]]


def normalize_sections(raw: Any) -> list[str]:
    if not isinstance(raw, list):
        return list(DEFAULT_SECTION_IDS)
    ordered = [f["id"] for f in DIGEST_FIELDS if f["id"] in raw]
    return ordered or list(DEFAULT_SECTION_IDS)


def fa_digits(text: Any) -> str:
    return str(text).translate(_FA_DIGITS)


def fa_int(val: float | int) -> str:
    return fa_digits(f"{round(float(val or 0)):,}")


def fa_billions(rial: float | int) -> str:
    b = float(rial or 0) / 1_000_000_000.0
    if abs(b) >= 100:
        return f"{fa_digits(f'{b:,.0f}')} م.ر"
    if abs(b) >= 1:
        return f"{fa_digits(f'{b:,.1f}')} م.ر"
    m = float(rial or 0) / 1_000_000.0
    if abs(m) >= 1:
        return f"{fa_digits(f'{m:,.1f}')} میلیون ریال"
    return f"{fa_int(rial)} ریال"


def fa_pct(val: float) -> str:
    return f"{fa_digits(f'{float(val or 0):.1f}')}٪"


def format_jdate(jk: int | str | None, short: bool = False) -> str:
    s = str(jk or "").strip()
    if len(s) == 8 and s.isdigit():
        if short:
            return fa_digits(f"{s[4:6]}/{s[6:8]}")
        return fa_digits(f"{s[0:4]}/{s[4:6]}/{s[6:8]}")
    return fa_digits(s or "—")


def format_ym(ym: int | str | None) -> str:
    s = str(ym or "").strip()
    if len(s) == 6 and s.isdigit():
        y = s[:4]
        m = int(s[4:6])
        return f"{_JALALI_MONTHS.get(m, s[4:6])} {fa_digits(y)}"
    return fa_digits(s or "—")


def _clean_branch_label(branch: str) -> str:
    b = str(branch or "").strip()
    return b if b.startswith("شعبه") else f"شعبه {b}"


def _table_columns(con, table_name: str) -> set[str]:
    try:
        rows = con.execute(
            "SELECT column_name FROM information_schema.columns WHERE table_name = ?",
            [table_name],
        ).fetchall()
        return {str(r[0]).lower() for r in rows}
    except Exception:
        return set()


def _jdate_ord(jk: int | None) -> int | None:
    if not jk:
        return None
    try:
        v = int(jk)
        y, m, d = v // 10000, (v // 100) % 100, v % 100
        if y < 1300 or m < 1 or m > 12 or d < 1 or d > 31:
            return None
        return jalali_to_gregorian(y, m, d).toordinal()
    except Exception:
        return None


def collect_digest_data(
    con,
    core_code: str,
    sections: list[str],
    top_n: int = 5,
    anomalies_fn=None,
) -> dict[str, Any]:
    """Run targeted DuckDB queries for all enabled digest sections."""
    db_core = CORES.get(core_code, core_code)
    sec_set = set(normalize_sections(sections))
    limit = max(3, min(10, int(top_n or 5)))

    summary: dict[str, Any] = {
        "core_code": core_code,
        "core_label": "فروشگاه‌های زنجیره‌ای" if core_code == "ch" else "کوپا گستر (مویرگی)",
        "last_date_key": None,
        "gross_rial": 0.0,
        "qty_cartons": 0.0,
        "customers": 0,
        "invoices": 0,
        "avg_invoice_rial": 0.0,
        "returns_rial": 0.0,
        "return_rate_pct": 0.0,
        "monthly_comparison": None,
        "daily_trend": [],
        "top_branches": [],
        "top_brands": [],
        "top_products": [],
        "anomalies": [],
        "at_risk_customers": [],
    }

    cols = _table_columns(con, "fact_sales")
    if not cols:
        return summary

    has_qty = "qty" in cols
    has_inv = "invoice_code" in cols
    has_ym = "year_month" in cols

    qty_expr = f"SUM(CASE WHEN {SALES_ONLY} THEN COALESCE(qty, 0) ELSE 0 END)" if has_qty else "0.0"
    inv_expr = f"COUNT(DISTINCT CASE WHEN {SALES_ONLY} THEN invoice_code END)" if has_inv else "0"

    row = con.execute(
        f"""
        SELECT
            SUM(CASE WHEN {SALES_ONLY} THEN COALESCE(rial_vat, 0) ELSE 0 END),
            {qty_expr},
            COUNT(DISTINCT CASE WHEN {SALES_ONLY} THEN customer_code END),
            {inv_expr},
            SUM(CASE WHEN COALESCE(is_return, FALSE) THEN ABS(COALESCE(rial_vat, 0)) ELSE 0 END),
            MAX(CAST(jdate_key AS BIGINT))
        FROM fact_sales
        WHERE core = ?
        """,
        [db_core],
    ).fetchone()

    gross = round(float(row[0] or 0), 0)
    qty_c = round(float(row[1] or 0), 0)
    customers = int(row[2] or 0)
    invoices = int(row[3] or 0)
    ret_rial = round(float(row[4] or 0), 0)
    last_jk = row[5]

    summary["gross_rial"] = gross
    summary["qty_cartons"] = qty_c
    summary["customers"] = customers
    summary["invoices"] = invoices
    summary["avg_invoice_rial"] = round(gross / invoices, 0) if invoices > 0 else 0.0
    summary["returns_rial"] = ret_rial
    summary["return_rate_pct"] = round((ret_rial / gross) * 100.0, 2) if gross > 0 else 0.0
    summary["last_date_key"] = str(last_jk) if last_jk else None

    # Monthly comparison (latest 2 months)
    if "monthly_comparison" in sec_set:
        ym_expr = "CAST(year_month AS VARCHAR)" if has_ym else "CAST(CAST(jdate_key AS BIGINT) / 100 AS VARCHAR)"
        m_rows = con.execute(
            f"""
            SELECT
                {ym_expr} AS ym,
                SUM(CASE WHEN {SALES_ONLY} THEN COALESCE(rial_vat, 0) ELSE 0 END) AS s
            FROM fact_sales
            WHERE core = ? AND jdate_key IS NOT NULL
            GROUP BY ym
            HAVING s > 0
            ORDER BY ym DESC
            LIMIT 2
            """,
            [db_core],
        ).fetchall()
        if m_rows:
            cur_ym, cur_s = str(m_rows[0][0]), round(float(m_rows[0][1] or 0), 0)
            prev_ym, prev_s = (
                (str(m_rows[1][0]), round(float(m_rows[1][1] or 0), 0))
                if len(m_rows) > 1
                else (None, 0.0)
            )
            growth_pct = round(((cur_s - prev_s) / prev_s) * 100.0, 1) if prev_s > 0 else None
            summary["monthly_comparison"] = {
                "current_ym": cur_ym,
                "current_label": format_ym(cur_ym),
                "current_rial": cur_s,
                "prev_ym": prev_ym,
                "prev_label": format_ym(prev_ym) if prev_ym else None,
                "prev_rial": prev_s,
                "growth_pct": growth_pct,
            }

    # Daily trend (latest 7 active days)
    if "daily_trend" in sec_set:
        d_rows = con.execute(
            f"""
            SELECT
                CAST(jdate_key AS BIGINT) AS jk,
                SUM(CASE WHEN {SALES_ONLY} THEN COALESCE(rial_vat, 0) ELSE 0 END) AS s
            FROM fact_sales
            WHERE core = ? AND jdate_key IS NOT NULL
            GROUP BY jk
            HAVING s > 0
            ORDER BY jk DESC
            LIMIT 7
            """,
            [db_core],
        ).fetchall()
        d_rows.reverse()
        summary["daily_trend"] = [
            {"date_key": str(jk), "label": format_jdate(jk, short=True), "rial": round(float(s or 0), 0)}
            for jk, s in d_rows
        ]

    # Top branches
    if "top_branches" in sec_set:
        b_rows = con.execute(
            f"""
            SELECT
                branch,
                SUM(CASE WHEN {SALES_ONLY} THEN COALESCE(rial_vat, 0) ELSE 0 END) AS s,
                {qty_expr} AS q
            FROM fact_sales
            WHERE core = ? AND branch IS NOT NULL AND branch <> ''
            GROUP BY branch
            HAVING s > 0
            ORDER BY s DESC
            LIMIT ?
            """,
            [db_core, limit],
        ).fetchall()
        summary["top_branches"] = [
            {
                "branch": str(b),
                "rial": round(float(s or 0), 0),
                "qty": round(float(q or 0), 0),
                "share_pct": round((float(s or 0) / gross) * 100.0, 1) if gross > 0 else 0.0,
            }
            for b, s, q in b_rows
        ]

    # Top brands
    if "top_brands" in sec_set and "brand" in cols:
        br_rows = con.execute(
            f"""
            SELECT
                brand,
                SUM(CASE WHEN {SALES_ONLY} THEN COALESCE(rial_vat, 0) ELSE 0 END) AS s,
                {qty_expr} AS q
            FROM fact_sales
            WHERE core = ? AND brand IS NOT NULL AND brand <> ''
            GROUP BY brand
            HAVING s > 0
            ORDER BY s DESC
            LIMIT ?
            """,
            [db_core, limit],
        ).fetchall()
        summary["top_brands"] = [
            {
                "brand": str(b),
                "rial": round(float(s or 0), 0),
                "qty": round(float(q or 0), 0),
                "share_pct": round((float(s or 0) / gross) * 100.0, 1) if gross > 0 else 0.0,
            }
            for b, s, q in br_rows
        ]

    # Top products
    if "top_products" in sec_set and "product_name" in cols:
        p_rows = con.execute(
            f"""
            SELECT
                COALESCE(product_name, product_code) AS pname,
                ANY_VALUE(COALESCE(brand, '')) AS br,
                SUM(CASE WHEN {SALES_ONLY} THEN COALESCE(rial_vat, 0) ELSE 0 END) AS s,
                {qty_expr} AS q
            FROM fact_sales
            WHERE core = ? AND COALESCE(product_name, product_code) IS NOT NULL
            GROUP BY pname
            HAVING s > 0
            ORDER BY s DESC
            LIMIT ?
            """,
            [db_core, limit],
        ).fetchall()
        summary["top_products"] = [
            {
                "product": str(p),
                "brand": str(br or ""),
                "rial": round(float(s or 0), 0),
                "qty": round(float(q or 0), 0),
                "share_pct": round((float(s or 0) / gross) * 100.0, 1) if gross > 0 else 0.0,
            }
            for p, br, s, q in p_rows
        ]

    # Anomalies
    if "anomalies" in sec_set and anomalies_fn is not None:
        raw_anoms = anomalies_fn(con, db_core)[:6]
        cleaned = []
        for a in raw_anoms:
            item = dict(a)
            item["title"] = str(item.get("title", "")).replace("شعبه شعبه ", "شعبه ")
            cleaned.append(item)
        summary["anomalies"] = cleaned

    # At-risk customers
    if "at_risk_customers" in sec_set and last_jk:
        max_ord = _jdate_ord(int(last_jk)) or 0
        if max_ord > 0:
            c_rows = con.execute(
                f"""
                SELECT
                    customer_code,
                    ANY_VALUE(COALESCE(customer_name, customer_code)) AS cname,
                    ANY_VALUE(COALESCE(branch, '—')) AS br,
                    MIN(CAST(jdate_key AS BIGINT)) AS first_jk,
                    MAX(CAST(jdate_key AS BIGINT)) AS last_jk,
                    COUNT(DISTINCT CAST(jdate_key AS BIGINT)) AS order_days,
                    SUM(CASE WHEN {SALES_ONLY} THEN COALESCE(rial_vat, 0) ELSE 0 END) AS total_rial
                FROM fact_sales
                WHERE core = ? AND customer_code IS NOT NULL AND customer_code <> ''
                GROUP BY customer_code
                HAVING order_days >= 2 AND total_rial > 0
                ORDER BY total_rial DESC
                LIMIT 250
                """,
                [db_core],
            ).fetchall()
            at_risk = []
            for code, cname, br, first_jk, c_last_jk, order_days, total_rial in c_rows:
                f_ord = _jdate_ord(first_jk) or max_ord
                l_ord = _jdate_ord(c_last_jk) or max_ord
                days_since = max(0, max_ord - l_ord)
                span = max(1, l_ord - f_ord)
                avg_cycle = round(span / max(1, int(order_days) - 1), 1)
                if days_since >= max(14, avg_cycle * 1.45):
                    ratio = round(days_since / max(7.0, avg_cycle), 2)
                    at_risk.append(
                        {
                            "customer_code": str(code),
                            "customer_name": str(cname),
                            "branch": str(br),
                            "total_rial": round(float(total_rial or 0), 0),
                            "days_since_last": days_since,
                            "overdue_ratio": ratio,
                            "churn_risk": "high" if ratio >= 1.8 else "medium",
                        }
                    )
            at_risk.sort(key=lambda x: (-x["total_rial"], -x["overdue_ratio"]))
            summary["at_risk_customers"] = at_risk[:limit]

    return summary


def _bar_section_html(
    title: str,
    subtitle: str,
    items: list[dict[str, Any]],
    name_key: str,
    bar_color: str,
    bar_bg: str,
    badge_bg: str,
    badge_color: str,
    extra_key: str | None = None,
) -> str:
    return render_bar_ranking(
        title=title,
        subtitle=subtitle,
        items=items,
        name_key=name_key,
        bar_color=bar_color,
        bar_bg=bar_bg,
        badge_bg=badge_bg,
        badge_color=badge_color,
        extra_key=extra_key,
    )


def _daily_trend_chart_html(days: list[dict[str, Any]], primary: str, soft: str) -> str:
    return render_daily_trend(days, primary=primary, soft=soft)


def render_digest_email(
    summary: dict[str, Any],
    sections: list[str],
    custom_note: str = "",
) -> tuple[str, str, str]:
    """Return (subject, plain_text, html_body) for the Executive Digest email."""
    sec_set = set(normalize_sections(sections))
    core_code = summary.get("core_code") or DEFAULT_CORE
    is_chain = core_code == "ch"
    core_short = "زنجیره‌ای" if is_chain else "مویرگی"
    subject = f"گزارش خلاصه مدیریتی نبض فروش کوپا گستر ({core_short})"

    theme_key = "executive_ch" if is_chain else "executive_kg"
    th = get_theme(theme_key)
    last_date_fa = format_jdate(summary.get("last_date_key"))

    blocks: list[str] = []

    # Optional custom executive note
    note_html = render_note_banner(custom_note)
    if note_html:
        blocks.append(note_html)

    # 1. KPI Summary Strip
    if "kpi_summary" in sec_set:
        kpi_cards = [
            ("فروش ناخالص کل", fa_billions(summary["gross_rial"]), f"{fa_int(summary['gross_rial'])} ریال", "#059669", "#ECFDF5"),
            ("فروش تعدادی (کارتن)", f"{fa_int(summary['qty_cartons'])} کارتن", "حجم فروش رسمی", "#7C3AED", "#F5F3FF"),
            ("مشتریان فعال", f"{fa_int(summary['customers'])} مشتری", "خریداران یکتا", "#0284C7", "#F0F9FF"),
            (
                "میانگین فاکتور",
                fa_billions(summary["avg_invoice_rial"]) if summary["invoices"] else "—",
                f"{fa_int(summary['invoices'])} فاکتور فروش" if summary["invoices"] else "بر اساس داده‌های موجود",
                "#D97706",
                "#FFFBEB",
            ),
        ]
        blocks.append(render_kpi_grid(kpi_cards))

    # 2. Monthly Comparison
    mc = summary.get("monthly_comparison")
    if "monthly_comparison" in sec_set and mc:
        blocks.append(
            render_monthly_comparison(
                mc,
                accent=th["accent"],
                accent_tint=th["accent_tint"],
                title="مقایسه فروش ماه جاری با ماه قبل",
            )
        )

    # 3. Daily Trend Column Chart
    if "daily_trend" in sec_set and summary.get("daily_trend"):
        blocks.append(_daily_trend_chart_html(summary["daily_trend"], primary=th["accent"], soft=th["accent_soft"]))

    # 4. Top Branches Horizontal Bar Chart
    if "top_branches" in sec_set and summary.get("top_branches"):
        blocks.append(
            _bar_section_html(
                title=f"نمودار {fa_digits(len(summary['top_branches']))} شعبه برتر",
                subtitle="سهم هر شعبه از کل فروش ناخالص",
                items=summary["top_branches"],
                name_key="branch",
                bar_color="#059669",
                bar_bg="#ECFDF5",
                badge_bg="#D1FAE5",
                badge_color="#047857",
            )
        )

    # 5. Top Brands Horizontal Bar Chart
    if "top_brands" in sec_set and summary.get("top_brands"):
        blocks.append(
            _bar_section_html(
                title=f"نمودار {fa_digits(len(summary['top_brands']))} برند برتر",
                subtitle="سهم برندهای پرفروش در سبد فروش",
                items=summary["top_brands"],
                name_key="brand",
                bar_color="#7C3AED",
                bar_bg="#F5F3FF",
                badge_bg="#EDE9FE",
                badge_color="#6D28D9",
            )
        )

    # 6. Top Products Horizontal Bar Chart
    if "top_products" in sec_set and summary.get("top_products"):
        blocks.append(
            _bar_section_html(
                title=f"نمودار {fa_digits(len(summary['top_products']))} کالای پرفروش",
                subtitle="پرفروش‌ترین اقلام به تفکیک مبلغ ریالی",
                items=summary["top_products"],
                name_key="product",
                extra_key="brand",
                bar_color="#0284C7",
                bar_bg="#F0F9FF",
                badge_bg="#E0F2FE",
                badge_color="#0369A1",
            )
        )

    # 7. Returns Summary
    if "returns_summary" in sec_set:
        blocks.append(
            render_returns_card(
                float(summary.get("returns_rial") or 0),
                float(summary.get("return_rate_pct") or 0),
                title="وضعیت و نرخ مرجوعی",
            )
        )

    # 8. Anomalies Radar
    if "anomalies" in sec_set:
        blocks.append(
            render_anomalies_card(
                summary.get("anomalies") or [],
                title="رادار هشدارهای ناهنجاری شعب",
                empty_message="ناهنجاری بحرانی در شعب گزارش نشده است.",
            )
        )

    # 9. At-Risk Customers Table
    if "at_risk_customers" in sec_set and summary.get("at_risk_customers"):
        c_rows_html = []
        for idx, c in enumerate(summary["at_risk_customers"]):
            row_bg = "#F8FAFC" if idx % 2 == 1 else "#FFFFFF"
            is_hi = c.get("churn_risk") == "high"
            p_bg = "#FFE4E6" if is_hi else "#FEF3C7"
            p_fg = "#BE123C" if is_hi else "#B45309"
            c_rows_html.append(
                f"""
                <tr style="background:{row_bg};">
                  <td style="padding:9px 10px;font-family:{EMAIL_FONT_FAMILY};font-size:12px;font-weight:bold;color:#0F172A;border-bottom:1px solid #F1F5F9;">{html.escape(c['customer_name'])}</td>
                  <td style="padding:9px 10px;font-family:{EMAIL_FONT_FAMILY};font-size:12px;color:#475569;border-bottom:1px solid #F1F5F9;">{html.escape(c['branch'])}</td>
                  <td style="padding:9px 10px;font-family:{EMAIL_FONT_FAMILY};font-size:12px;font-weight:bold;color:#0F172A;border-bottom:1px solid #F1F5F9;white-space:nowrap;">{fa_billions(c['total_rial'])}</td>
                  <td style="padding:9px 10px;font-family:{EMAIL_FONT_FAMILY};font-size:11px;border-bottom:1px solid #F1F5F9;white-space:nowrap;">
                    <span style="display:inline-block;padding:2px 8px;border-radius:999px;background:{p_bg};color:{p_fg};font-weight:bold;">{fa_digits(c['days_since_last'])} روز</span>
                  </td>
                </tr>"""
            )
        blocks.append(
            render_data_table(
                title="مشتریان کلیدی در معرض ریزش",
                subtitle="مشتریان باارزشی که از چرخه خرید معمول خود عقب افتاده‌اند",
                headers=["نام مشتری", "شعبه", "ارزش خرید", "تأخیر خرید"],
                rows_html=c_rows_html,
                accent="#E11D48",
                header_bg="#FFF1F2",
                header_fg="#9F1239",
                border_color="#FECDD3",
                count_label=f"{fa_digits(len(c_rows_html))} مشتری",
            )
        )

    preheader = f"فروش ناخالص {fa_billions(summary['gross_rial'])} • {fa_int(summary['customers'])} مشتری فعال • تا {last_date_fa}"
    html_body = wrap_report_email(
        theme_key=theme_key,
        edition_badge=f"گزارش اجرایی • {core_short}",
        title=subject,
        subtitle="سامانه هوش تجاری نبض فروش • هلدینگ آماده لذیذ",
        meta_items=[
            ("آخرین تاریخ داده", last_date_fa),
            ("هسته فروش", str(summary["core_label"])),
            ("فروش ناخالص کل", fa_billions(summary["gross_rial"])),
        ],
        blocks=blocks,
        cta_url="https://copadash.amadehlaziz.com/",
        cta_label="ورود به داشبورد زنده نبض فروش",
        preheader=preheader,
    )

    plain_lines = [
        subject,
        f"آخرین تاریخ داده: {last_date_fa}",
        f"فروش ناخالص کل: {fa_billions(summary['gross_rial'])} ({fa_int(summary['gross_rial'])} ریال)",
        f"مشتریان فعال: {fa_int(summary['customers'])}",
        "داشبورد زنده: https://copadash.amadehlaziz.com/",
    ]
    return subject, "\n".join(plain_lines), html_body
