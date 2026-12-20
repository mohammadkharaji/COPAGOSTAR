"""VIP Unit (واحد VIP) and Business Manager (مدیران بیزینس) morning digest collectors & B Koodak HTML renderers."""
from __future__ import annotations

import html
from typing import Any

from .config import CORES, DEFAULT_CORE
from .digest_report import (
    _bar_section_html,
    _clean_branch_label,
    _daily_trend_chart_html,
    _table_columns,
    fa_billions,
    fa_digits,
    fa_int,
    fa_pct,
    format_jdate,
    format_ym,
)
from .email_theme import (
    get_theme,
    render_data_table,
    render_greeting_html,
    render_kpi_grid,
    render_monthly_comparison,
    render_note_banner,
    render_returns_card,
    wrap_report_email,
)
from .login_alerts import EMAIL_FONT_FAMILY
from .query_helpers import SALES_ONLY

VIP_ALL_TARGET = "کل واحد VIP"
BM_ALL_TARGET = "همه مدیران بیزینس"

VIP_FIELDS: list[dict[str, Any]] = [
    {
        "id": "kpi_summary",
        "label": "کارت‌های شاخص کلیدی واحد VIP (KPI)",
        "description": "فروش ناخالص و خالص ریالی VIP، کارتن، پوشش مشتریان VIP، تعداد فاکتور و میانگین فاکتور",
        "default": True,
    },
    {
        "id": "monthly_comparison",
        "label": "مقایسه ماه جاری با ماه قبل واحد VIP",
        "description": "نمودار مقایسه‌ای فروش ماه جاری مشتریان VIP در برابر ماه قبل و درصد رشد",
        "default": True,
    },
    {
        "id": "daily_trend",
        "label": "نمودار ستونی روند فروش ۷ روز اخیر VIP",
        "description": "نمودار ستونی فروش روزانه واحد VIP به تفکیک تاریخ شمسی",
        "default": True,
    },
    {
        "id": "trade_supervisors_performance",
        "label": "نمودار میله‌ای عملکرد سرپرستان ترید VIP",
        "description": "رتبه‌بندی سرپرستان ترید با مبلغ فروش، کارتن و سهم درصدی",
        "default": True,
    },
    {
        "id": "vip_branches",
        "label": "نمودار میله‌ای عملکرد شعب در فروش VIP",
        "description": "رتبه‌بندی شعب برتر در فروش به مشتریان VIP و VIP+",
        "default": True,
    },
    {
        "id": "top_vip_customers",
        "label": "جدول مشتریان VIP برتر",
        "description": "پرفروش‌ترین مشتریان VIP همراه با سطح، شعبه، سرپرست ترید و مبلغ فروش",
        "default": True,
    },
    {
        "id": "top_brands",
        "label": "نمودار میله‌ای برندهای برتر در سبد VIP",
        "description": "رتبه‌بندی برندهای پرفروش بین مشتریان VIP",
        "default": True,
    },
    {
        "id": "returns_summary",
        "label": "خلاصه و نرخ مرجوعی واحد VIP",
        "description": "مبلغ کل مرجوعی مشتریان VIP و نسبت آن به فروش ناخالص",
        "default": True,
    },
    {
        "id": "at_risk_vip",
        "label": "مشتریان VIP راکد / نیازمند پیگیری",
        "description": "مشتریان VIP دارای سابقه خرید که در ماه جاری هنوز فاکتور نداشته‌اند",
        "default": True,
    },
]

BM_FIELDS: list[dict[str, Any]] = [
    {
        "id": "kpi_summary",
        "label": "کارت‌های شاخص کلیدی گروه‌های تحت مدیریت (KPI)",
        "description": "فروش ریالی، کارتن، سهم از کل سبد، میانگین سطر فاکتور و میانگین فاکتور روزانه ویزیتور",
        "default": True,
    },
    {
        "id": "monthly_comparison",
        "label": "مقایسه ماه جاری با ماه قبل گروه‌های تحت مدیریت",
        "description": "نمودار مقایسه‌ای فروش ماه جاری گروه‌های کالایی تحت مدیریت در برابر ماه قبل و درصد رشد",
        "default": True,
    },
    {
        "id": "daily_trend",
        "label": "نمودار ستونی روند فروش ۷ روز اخیر",
        "description": "نمودار ستونی فروش روزانه گروه‌های کالایی تحت مدیریت به تفکیک تاریخ شمسی",
        "default": True,
    },
    {
        "id": "product_groups_performance",
        "label": "نمودار میله‌ای عملکرد گروه‌های کالایی تحت مدیریت",
        "description": "مقایسه فروش، کارتن و سهم هر گروه کالایی در سبد تحت مدیریت",
        "default": True,
    },
    {
        "id": "top_branches",
        "label": "نمودار میله‌ای شعب برتر در گروه‌های تحت مدیریت",
        "description": "رتبه‌بندی شعب پرفروش برای گروه‌های کالایی مدیر بیزینس",
        "default": True,
    },
    {
        "id": "top_brands",
        "label": "نمودار میله‌ای برندهای برتر",
        "description": "پرفروش‌ترین برندها در گروه‌های کالایی تحت مدیریت",
        "default": True,
    },
    {
        "id": "top_products",
        "label": "نمودار میله‌ای کالاهای پرفروش",
        "description": "رتبه‌بندی پرفروش‌ترین کالاها در گروه‌های کالایی تحت مدیریت",
        "default": True,
    },
    {
        "id": "returns_summary",
        "label": "خلاصه و نرخ مرجوعی گروه‌های تحت مدیریت",
        "description": "مبلغ کل مرجوعی و نسبت آن به فروش ناخالص در گروه‌های تحت مدیریت",
        "default": True,
    },
]


def _table_exists(con, table_name: str) -> bool:
    try:
        row = con.execute(
            "SELECT COUNT(*) FROM information_schema.tables WHERE table_name = ?",
            [table_name],
        ).fetchone()
        return bool(row and row[0])
    except Exception:
        return False


def _sales_and_return_exprs(cols: set[str], alias: str = "") -> tuple[str, str]:
    p = f"{alias}." if alias else ""
    if "is_promo" in cols and "is_return" in cols:
        if not alias:
            return SALES_ONLY, "COALESCE(is_return, FALSE)"
        return f"NOT COALESCE({p}is_promo, FALSE) AND NOT COALESCE({p}is_return, FALSE)", f"COALESCE({p}is_return, FALSE)"
    parts: list[str] = []
    if "is_promo" in cols:
        parts.append(f"NOT COALESCE({p}is_promo, FALSE)")
    if "is_return" in cols:
        parts.append(f"NOT COALESCE({p}is_return, FALSE)")
    sales_cond = " AND ".join(parts) if parts else "TRUE"
    ret_cond = f"COALESCE({p}is_return, FALSE)" if "is_return" in cols else "FALSE"
    return sales_cond, ret_cond


def _latest_and_prev_ym(con, core_val: str) -> tuple[str | None, str | None, str | None]:
    months = [
        str(r[0])
        for r in con.execute(
            "SELECT DISTINCT year_month FROM fact_sales WHERE core = ? AND year_month IS NOT NULL ORDER BY year_month DESC LIMIT 2",
            [core_val],
        ).fetchall()
    ]
    latest_ym = months[0] if months else None
    prev_ym = months[1] if len(months) > 1 else None
    max_jd_row = con.execute(
        "SELECT MAX(jdate_key) FROM fact_sales WHERE core = ? AND jdate_key IS NOT NULL",
        [core_val],
    ).fetchone()
    latest_jd = str(max_jd_row[0]) if max_jd_row and max_jd_row[0] else None
    return latest_ym, prev_ym, latest_jd


_KPI_TINTS: dict[str, str] = {
    "#047857": "#ECFDF5",
    "#059669": "#ECFDF5",
    "#0284c7": "#F0F9FF",
    "#0284C7": "#F0F9FF",
    "#7c3aed": "#F5F3FF",
    "#7C3AED": "#F5F3FF",
    "#d97706": "#FFFBEB",
    "#D97706": "#FFFBEB",
    "#4f46e5": "#EEF2FF",
    "#0d9488": "#F0FDFA",
}


def _kpi_grid_html(cards: list[tuple[str, str, str, str]]) -> str:
    enriched = [(label, val, sub, color, _KPI_TINTS.get(color, "#F8FAFC")) for label, val, sub, color in cards]
    return render_kpi_grid(enriched)


def _monthly_comparison_html(mc: dict[str, Any] | None, *, accent: str = "#047857", accent_tint: str = "#ECFDF5") -> str:
    return render_monthly_comparison(mc, accent=accent, accent_tint=accent_tint, title="مقایسه ماه جاری با ماه قبل")


def _returns_card_html(ret: dict[str, Any] | None, title: str) -> str:
    if not ret:
        return ""
    return render_returns_card(
        float(ret.get("rial") or 0),
        float(ret.get("rate_pct") or 0),
        title=title,
        qty_cartons=float(ret.get("qty") or 0),
    )


def _note_banner_html(custom_note: str) -> str:
    return render_note_banner(custom_note)


# =====================================================================
# 1. VIP UNIT DIGEST (واحد VIP — مدیر VIP، دستیار VIP، سرپرست VIP)
# =====================================================================

def collect_vip_data(
    con,
    *,
    core_code: str = DEFAULT_CORE,
    targets: list[str] | None = None,
    sections: list[str] | None = None,
    top_n: int = 8,
) -> dict[str, Any]:
    db_core = CORES.get(core_code, core_code)
    clean_targets = [str(x).strip() for x in (targets or []) if str(x or "").strip()]
    is_full_unit = not clean_targets or VIP_ALL_TARGET in clean_targets
    scope_label = VIP_ALL_TARGET if is_full_unit else "، ".join(clean_targets)
    sec_set = set(sections or [f["id"] for f in VIP_FIELDS])

    cols = _table_columns(con, "fact_sales")
    has_vip = _table_exists(con, "dim_vip_customer")
    latest_ym, prev_ym, latest_jd = _latest_and_prev_ym(con, db_core) if cols else (None, None, None)

    out: dict[str, Any] = {
        "tier": "vip",
        "core": core_code,
        "core_label": db_core,
        "scope_label": scope_label,
        "targets": clean_targets or [VIP_ALL_TARGET],
        "latest_ym": latest_ym,
        "latest_ym_label": format_ym(latest_ym) if latest_ym else "نامشخص",
        "latest_jdate": latest_jd,
        "latest_jdate_label": format_jdate(latest_jd) if latest_jd else "—",
        "kpis": {
            "gross_rial": 0.0,
            "return_rial": 0.0,
            "net_rial": 0.0,
            "cartons": 0.0,
            "active_vip_customers": 0,
            "total_vip_roster": 0,
            "coverage_pct": 0.0,
            "invoices": 0,
            "avg_invoice_rial": 0.0,
            "trade_supervisors_count": 0,
        },
        "monthly_comparison": None,
        "daily_trend": [],
        "trade_supervisors": [],
        "vip_branches": [],
        "top_vip_customers": [],
        "top_brands": [],
        "returns": {"rial": 0.0, "qty": 0.0, "rate_pct": 0.0},
        "at_risk_vip": [],
    }
    if not cols or not has_vip or not latest_ym:
        return out

    sales_cond, ret_cond = _sales_and_return_exprs(cols, alias="f")
    v_where = ""
    v_args: list[Any] = []
    if not is_full_unit:
        ph = ",".join("?" * len(clean_targets))
        v_where = f" AND v.trade_supervisor IN ({ph})"
        v_args.extend(clean_targets)

    roster_row = con.execute(
        f"""
        SELECT COUNT(DISTINCT v.customer_code),
               COUNT(DISTINCT NULLIF(TRIM(v.trade_supervisor), ''))
        FROM dim_vip_customer v
        WHERE 1=1{v_where}
        """,
        v_args,
    ).fetchone()
    total_roster = int(roster_row[0] or 0) if roster_row else 0
    ts_count = int(roster_row[1] or 0) if roster_row else 0

    kpi_row = con.execute(
        f"""
        SELECT
            COALESCE(SUM(CASE WHEN {sales_cond} THEN f.rial_vat ELSE 0 END), 0),
            COALESCE(SUM(CASE WHEN {ret_cond} THEN ABS(f.rial_vat) ELSE 0 END), 0),
            COALESCE(SUM(CASE WHEN {sales_cond} THEN f.qty ELSE 0 END), 0),
            COALESCE(SUM(CASE WHEN {ret_cond} THEN ABS(f.qty) ELSE 0 END), 0),
            COUNT(DISTINCT CASE WHEN {sales_cond} THEN f.customer_code END),
            COUNT(DISTINCT CASE WHEN {sales_cond} THEN f.invoice_code END)
        FROM dim_vip_customer v
        JOIN fact_sales f ON f.customer_code = v.customer_code
        WHERE f.core = ? AND f.year_month = ?{v_where}
        """,
        [db_core, latest_ym, *v_args],
    ).fetchone()

    gross_r = float(kpi_row[0] or 0)
    ret_r = float(kpi_row[1] or 0)
    cartons = float(kpi_row[2] or 0)
    ret_q = float(kpi_row[3] or 0)
    active_cust = int(kpi_row[4] or 0)
    invoices = int(kpi_row[5] or 0)
    net_r = gross_r - ret_r
    cov_pct = (active_cust / total_roster * 100.0) if total_roster > 0 else 0.0
    ret_rate = (ret_r / gross_r * 100.0) if gross_r > 0 else 0.0

    out["kpis"] = {
        "gross_rial": gross_r,
        "return_rial": ret_r,
        "net_rial": net_r,
        "cartons": cartons,
        "active_vip_customers": active_cust,
        "total_vip_roster": total_roster,
        "coverage_pct": cov_pct,
        "invoices": invoices,
        "avg_invoice_rial": (gross_r / invoices) if invoices > 0 else 0.0,
        "trade_supervisors_count": ts_count,
    }
    out["returns"] = {"rial": ret_r, "qty": ret_q, "rate_pct": ret_rate}

    if "monthly_comparison" in sec_set and prev_ym:
        prev_row = con.execute(
            f"""
            SELECT COALESCE(SUM(CASE WHEN {sales_cond} THEN f.rial_vat ELSE 0 END), 0)
            FROM dim_vip_customer v
            JOIN fact_sales f ON f.customer_code = v.customer_code
            WHERE f.core = ? AND f.year_month = ?{v_where}
            """,
            [db_core, prev_ym, *v_args],
        ).fetchone()
        prev_r = float(prev_row[0] or 0) if prev_row else 0.0
        growth = ((gross_r - prev_r) / prev_r * 100.0) if prev_r > 0 else None
        out["monthly_comparison"] = {
            "current_label": format_ym(latest_ym),
            "prev_label": format_ym(prev_ym),
            "current_rial": gross_r,
            "prev_rial": prev_r,
            "growth_pct": growth,
        }

    if "daily_trend" in sec_set:
        d_rows = con.execute(
            f"""
            SELECT f.jdate_key, COALESCE(SUM(f.rial_vat), 0) AS rial
            FROM dim_vip_customer v
            JOIN fact_sales f ON f.customer_code = v.customer_code
            WHERE f.core = ? AND {sales_cond} AND f.jdate_key IS NOT NULL{v_where}
            GROUP BY f.jdate_key
            ORDER BY f.jdate_key DESC
            LIMIT 7
            """,
            [db_core, *v_args],
        ).fetchall()
        out["daily_trend"] = [
            {"jdate": str(r[0]), "label": format_jdate(str(r[0])), "rial": float(r[1] or 0)}
            for r in reversed(d_rows)
        ]

    if "trade_supervisors_performance" in sec_set:
        ts_rows = con.execute(
            f"""
            SELECT COALESCE(NULLIF(TRIM(v.trade_supervisor), ''), 'نامشخص') AS ts,
                   COALESCE(SUM(f.rial_vat), 0) AS rial,
                   COALESCE(SUM(f.qty), 0) AS qty
            FROM dim_vip_customer v
            JOIN fact_sales f ON f.customer_code = v.customer_code
            WHERE f.core = ? AND f.year_month = ? AND {sales_cond}{v_where}
            GROUP BY 1
            ORDER BY 2 DESC
            LIMIT ?
            """,
            [db_core, latest_ym, *v_args, top_n],
        ).fetchall()
        out["trade_supervisors"] = [
            {
                "name": str(r[0]),
                "rial": float(r[1] or 0),
                "qty": float(r[2] or 0),
                "share_pct": (float(r[1] or 0) / gross_r * 100.0) if gross_r > 0 else 0.0,
            }
            for r in ts_rows
        ]

    if "vip_branches" in sec_set:
        b_rows = con.execute(
            f"""
            SELECT COALESCE(NULLIF(TRIM(v.branch), ''), 'نامشخص') AS br,
                   COALESCE(SUM(f.rial_vat), 0) AS rial,
                   COALESCE(SUM(f.qty), 0) AS qty
            FROM dim_vip_customer v
            JOIN fact_sales f ON f.customer_code = v.customer_code
            WHERE f.core = ? AND f.year_month = ? AND {sales_cond}{v_where}
            GROUP BY 1
            ORDER BY 2 DESC
            LIMIT ?
            """,
            [db_core, latest_ym, *v_args, top_n],
        ).fetchall()
        out["vip_branches"] = [
            {
                "name": _clean_branch_label(str(r[0])),
                "rial": float(r[1] or 0),
                "qty": float(r[2] or 0),
                "share_pct": (float(r[1] or 0) / gross_r * 100.0) if gross_r > 0 else 0.0,
            }
            for r in b_rows
        ]

    if "top_vip_customers" in sec_set:
        c_rows = con.execute(
            f"""
            SELECT v.customer_name, v.vip_tier, v.branch, v.trade_supervisor,
                   COALESCE(SUM(f.rial_vat), 0) AS rial,
                   COALESCE(SUM(f.qty), 0) AS qty
            FROM dim_vip_customer v
            JOIN fact_sales f ON f.customer_code = v.customer_code
            WHERE f.core = ? AND f.year_month = ? AND {sales_cond}{v_where}
            GROUP BY v.customer_name, v.vip_tier, v.branch, v.trade_supervisor
            ORDER BY 5 DESC
            LIMIT ?
            """,
            [db_core, latest_ym, *v_args, top_n],
        ).fetchall()
        out["top_vip_customers"] = [
            {
                "name": str(r[0] or "نامشخص"),
                "tier": str(r[1] or "VIP"),
                "branch": _clean_branch_label(str(r[2] or "")),
                "trade_supervisor": str(r[3] or "—"),
                "rial": float(r[4] or 0),
                "qty": float(r[5] or 0),
            }
            for r in c_rows
        ]

    if "top_brands" in sec_set and "brand" in cols:
        br_rows = con.execute(
            f"""
            SELECT COALESCE(NULLIF(TRIM(f.brand), ''), 'سایر') AS b,
                   COALESCE(SUM(f.rial_vat), 0) AS rial,
                   COALESCE(SUM(f.qty), 0) AS qty
            FROM dim_vip_customer v
            JOIN fact_sales f ON f.customer_code = v.customer_code
            WHERE f.core = ? AND f.year_month = ? AND {sales_cond}{v_where}
            GROUP BY 1
            ORDER BY 2 DESC
            LIMIT ?
            """,
            [db_core, latest_ym, *v_args, top_n],
        ).fetchall()
        out["top_brands"] = [
            {
                "name": str(r[0]),
                "rial": float(r[1] or 0),
                "qty": float(r[2] or 0),
                "share_pct": (float(r[1] or 0) / gross_r * 100.0) if gross_r > 0 else 0.0,
            }
            for r in br_rows
        ]

    if "at_risk_vip" in sec_set:
        risk_rows = con.execute(
            f"""
            WITH cur_buyers AS (
                SELECT DISTINCT f.customer_code
                FROM fact_sales f
                WHERE f.core = ? AND f.year_month = ? AND {sales_cond}
            ),
            hist AS (
                SELECT f.customer_code, COALESCE(SUM(f.rial_vat), 0) AS hist_rial, MAX(f.jdate_key) AS last_jd
                FROM fact_sales f
                WHERE f.core = ? AND {sales_cond}
                GROUP BY f.customer_code
            )
            SELECT v.customer_name, v.vip_tier, v.branch, v.trade_supervisor, h.hist_rial, h.last_jd
            FROM dim_vip_customer v
            JOIN hist h ON h.customer_code = v.customer_code
            LEFT JOIN cur_buyers c ON c.customer_code = v.customer_code
            WHERE c.customer_code IS NULL{v_where}
            ORDER BY h.hist_rial DESC
            LIMIT ?
            """,
            [db_core, latest_ym, db_core, *v_args, min(top_n, 10)],
        ).fetchall()
        out["at_risk_vip"] = [
            {
                "name": str(r[0] or "نامشخص"),
                "tier": str(r[1] or "VIP"),
                "branch": _clean_branch_label(str(r[2] or "")),
                "trade_supervisor": str(r[3] or "—"),
                "hist_rial": float(r[4] or 0),
                "last_jdate": format_jdate(str(r[5])) if r[5] else "—",
            }
            for r in risk_rows
        ]

    return out


def render_vip_email(
    summary: dict[str, Any],
    *,
    sections: list[str] | None = None,
    recipient_label: str = "",
    custom_note: str = "",
) -> tuple[str, str, str]:
    sec_set = set(sections or [f["id"] for f in VIP_FIELDS])
    k = summary["kpis"]
    scope = summary["scope_label"]
    ym_label = summary["latest_ym_label"]
    who = (recipient_label or "").strip() or scope

    subject = f"گزارش صبحگاهی واحد VIP ({scope}) — {ym_label} | نبض فروش کوپا گستر"

    plain_lines = [
        f"گزارش صبحگاهی واحد VIP — {scope} ({ym_label})",
        f"گیرنده: {who}",
        f"فروش ناخالص VIP: {fa_billions(k['gross_rial'])} | فروش خالص: {fa_billions(k['net_rial'])}",
        f"حجم فروش: {fa_int(k['cartons'])} کارتن | پوشش مشتریان VIP: {fa_int(k['active_vip_customers'])} از {fa_int(k['total_vip_roster'])} ({fa_pct(k['coverage_pct'])})",
        f"تعداد فاکتور: {fa_int(k['invoices'])} | نرخ مرجوعی: {fa_pct(summary['returns']['rate_pct'])}",
        "داشبورد زنده: https://copadash.amadehlaziz.com/#vip_customers",
    ]
    if custom_note:
        plain_lines.insert(2, f"یادداشت مدیریتی: {custom_note}")

    th = get_theme("vip")
    blocks: list[str] = []
    if recipient_label:
        blocks.append(
            render_greeting_html(
                recipient_label,
                f"سلام و صبح بخیر <strong style=\"color:#0F172A;\">{html.escape(recipient_label)}</strong> گرامی؛ خلاصه عملکرد اختصاصی <strong style=\"color:{th['accent_dark']};\">{html.escape(scope)}</strong> برای دوره {html.escape(ym_label)} آماده شده است:",
                accent=th["accent"],
                accent_tint=th["accent_tint"],
            )
        )
    blocks.append(_note_banner_html(custom_note))
    if "kpi_summary" in sec_set:
        blocks.append(
            _kpi_grid_html([
                ("فروش ناخالص VIP", fa_billions(k["gross_rial"]), f"خالص: {fa_billions(k['net_rial'])}", "#047857"),
                ("پوشش مشتریان VIP", f"{fa_int(k['active_vip_customers'])} از {fa_int(k['total_vip_roster'])}", f"نرخ پوشش: {fa_pct(k['coverage_pct'])}", "#0284c7"),
                ("حجم فروش (کارتن)", f"{fa_int(k['cartons'])} کارتن", f"سرپرستان ترید: {fa_int(k['trade_supervisors_count'])}", "#7c3aed"),
                ("تعداد فاکتور VIP", fa_int(k["invoices"]), f"میانگین فاکتور: {fa_billions(k['avg_invoice_rial'])}", "#d97706"),
            ])
        )
    if "monthly_comparison" in sec_set:
        blocks.append(_monthly_comparison_html(summary.get("monthly_comparison"), accent=th["accent"], accent_tint=th["accent_tint"]))
    if "daily_trend" in sec_set and summary.get("daily_trend"):
        blocks.append(_daily_trend_chart_html(summary["daily_trend"], "#4f46e5", "#a5b4fc"))
    if "trade_supervisors_performance" in sec_set and summary.get("trade_supervisors"):
        blocks.append(
            _bar_section_html(
                "عملکرد سرپرستان ترید واحد VIP",
                "رتبه‌بندی بر اساس فروش ناخالص ریالی و سهم درصدی",
                summary["trade_supervisors"],
                "name",
                "#4f46e5",
                "#eef2ff",
                "#e0e7ff",
                "#3730a3",
            )
        )
    if "vip_branches" in sec_set and summary.get("vip_branches"):
        blocks.append(
            _bar_section_html(
                "شعب برتر در فروش VIP",
                "مبلغ فروش ناخالص و سهم هر شعبه در واحد VIP",
                summary["vip_branches"],
                "name",
                "#047857",
                "#ecfdf5",
                "#d1fae5",
                "#065f46",
            )
        )
    if "top_vip_customers" in sec_set and summary.get("top_vip_customers"):
        rows_html = []
        for idx, c in enumerate(summary["top_vip_customers"]):
            row_bg = "#F8FAFC" if idx % 2 == 1 else "#FFFFFF"
            is_plus = "+" in str(c.get("tier") or "")
            t_bg = "#FEF3C7" if is_plus else "#EEF2FF"
            t_fg = "#B45309" if is_plus else "#4338CA"
            rows_html.append(
                f"""<tr style="background:{row_bg};">
                  <td style="padding:9px 10px;font-family:{EMAIL_FONT_FAMILY};font-size:12px;font-weight:bold;color:#0F172A;border-bottom:1px solid #F1F5F9;">{html.escape(c['name'])}</td>
                  <td style="padding:9px 10px;font-family:{EMAIL_FONT_FAMILY};font-size:11px;border-bottom:1px solid #F1F5F9;white-space:nowrap;">
                    <span style="display:inline-block;padding:2px 8px;border-radius:999px;background:{t_bg};color:{t_fg};font-weight:bold;">{html.escape(c['tier'])}</span>
                  </td>
                  <td style="padding:9px 10px;font-family:{EMAIL_FONT_FAMILY};font-size:12px;color:#475569;border-bottom:1px solid #F1F5F9;">{html.escape(c['branch'])}</td>
                  <td style="padding:9px 10px;font-family:{EMAIL_FONT_FAMILY};font-size:12px;font-weight:bold;color:#047857;border-bottom:1px solid #F1F5F9;white-space:nowrap;">{fa_billions(c['rial'])}</td>
                </tr>"""
            )
        blocks.append(
            render_data_table(
                title="مشتریان VIP برتر ماه جاری",
                subtitle="پرفروش‌ترین مشتریان کلیدی واحد VIP به تفکیک سطح و شعبه",
                headers=["نام مشتری", "سطح", "شعبه", "فروش"],
                rows_html=rows_html,
                accent="#4F46E5",
                header_bg="#EEF2FF",
                header_fg="#3730A3",
                border_color="#C7D2FE",
                count_label=f"{fa_digits(len(rows_html))} مشتری",
            )
        )
    if "top_brands" in sec_set and summary.get("top_brands"):
        blocks.append(
            _bar_section_html(
                "برندهای پرفروش در سبد VIP",
                "سهم برندها از فروش واحد VIP",
                summary["top_brands"],
                "name",
                "#0284c7",
                "#f0f9ff",
                "#e0f2fe",
                "#075985",
            )
        )
    if "returns_summary" in sec_set:
        blocks.append(_returns_card_html(summary.get("returns"), "خلاصه مرجوعی واحد VIP"))
    if "at_risk_vip" in sec_set and summary.get("at_risk_vip"):
        r_html = []
        for idx, c in enumerate(summary["at_risk_vip"]):
            row_bg = "#F8FAFC" if idx % 2 == 1 else "#FFFFFF"
            r_html.append(
                f"""<tr style="background:{row_bg};">
                  <td style="padding:9px 10px;font-family:{EMAIL_FONT_FAMILY};font-size:12px;font-weight:bold;color:#0F172A;border-bottom:1px solid #F1F5F9;">{html.escape(c['name'])}</td>
                  <td style="padding:9px 10px;font-family:{EMAIL_FONT_FAMILY};font-size:12px;color:#475569;border-bottom:1px solid #F1F5F9;">{html.escape(c['trade_supervisor'])}</td>
                  <td style="padding:9px 10px;font-family:{EMAIL_FONT_FAMILY};font-size:12px;font-weight:bold;color:#0F172A;border-bottom:1px solid #F1F5F9;white-space:nowrap;">{fa_billions(c['hist_rial'])}</td>
                  <td style="padding:9px 10px;font-family:{EMAIL_FONT_FAMILY};font-size:11px;border-bottom:1px solid #F1F5F9;white-space:nowrap;">
                    <span style="display:inline-block;padding:2px 8px;border-radius:999px;background:#FFE4E6;color:#BE123C;font-weight:bold;">{html.escape(c['last_jdate'])}</span>
                  </td>
                </tr>"""
            )
        blocks.append(
            render_data_table(
                title="مشتریان VIP بدون خرید در ماه جاری (نیازمند پیگیری)",
                subtitle="مشتریان VIP دارای سابقه خرید که در ماه جاری هنوز فاکتور نداشته‌اند",
                headers=["نام مشتری", "سرپرست ترید", "سابقه خرید", "آخرین فاکتور"],
                rows_html=r_html,
                accent="#E11D48",
                header_bg="#FFF1F2",
                header_fg="#9F1239",
                border_color="#FECDD3",
                count_label=f"{fa_digits(len(r_html))} مشتری",
            )
        )

    preheader = f"واحد VIP ({scope}) • فروش ناخالص {fa_billions(k['gross_rial'])} • پوشش {fa_pct(k['coverage_pct'])}"
    html_body = wrap_report_email(
        theme_key="vip",
        edition_badge="گزارش واحد VIP",
        title=f"خلاصه عملکرد واحد VIP — {scope}",
        subtitle="گزارش اختصاصی صبحگاهی مدیریت مشتریان کلیدی (VIP) • سامانه نبض فروش",
        meta_items=[
            ("محدوده گزارش", scope),
            ("دوره مالی", ym_label),
            ("آخرین تاریخ داده", str(summary["latest_jdate_label"])),
        ],
        blocks=blocks,
        cta_url="https://copadash.amadehlaziz.com/#vip_customers",
        cta_label="مشاهده پنل مشتریان VIP در داشبورد",
        preheader=preheader,
        footer_note="ارسال خودکار صبحگاهی سامانه نبض فروش شرکت کوپا گستر (هلدینگ آماده لذیذ)",
    )
    return subject, "\n".join(plain_lines), html_body


# =====================================================================
# 2. BUSINESS MANAGER DIGEST (مدیران و دستیاران بیزینس)
# =====================================================================

def collect_business_manager_data(
    con,
    *,
    core_code: str = DEFAULT_CORE,
    managers: list[str] | None = None,
    sections: list[str] | None = None,
    top_n: int = 8,
) -> dict[str, Any]:
    db_core = CORES.get(core_code, core_code)
    clean_mgrs = [str(x).strip() for x in (managers or []) if str(x or "").strip()]
    is_all = not clean_mgrs or BM_ALL_TARGET in clean_mgrs
    scope_label = BM_ALL_TARGET if is_all else "، ".join(clean_mgrs)
    sec_set = set(sections or [f["id"] for f in BM_FIELDS])

    cols = _table_columns(con, "fact_sales")
    has_bm = _table_exists(con, "dim_business_manager")
    latest_ym, prev_ym, latest_jd = _latest_and_prev_ym(con, db_core) if cols else (None, None, None)

    out: dict[str, Any] = {
        "tier": "business_manager",
        "core": core_code,
        "core_label": db_core,
        "scope_label": scope_label,
        "targets": clean_mgrs or [BM_ALL_TARGET],
        "latest_ym": latest_ym,
        "latest_ym_label": format_ym(latest_ym) if latest_ym else "نامشخص",
        "latest_jdate": latest_jd,
        "latest_jdate_label": format_jdate(latest_jd) if latest_jd else "—",
        "kpis": {
            "gross_rial": 0.0,
            "cartons": 0.0,
            "portfolio_share_pct": 0.0,
            "active_customers": 0,
            "invoices": 0,
            "avg_lines_per_invoice": 0.0,
            "portfolio_avg_lines": 0.0,
            "avg_daily_invoices": 0.0,
            "product_groups_count": 0,
        },
        "monthly_comparison": None,
        "daily_trend": [],
        "managed_product_groups": [],
        "product_groups": [],
        "top_branches": [],
        "top_brands": [],
        "top_products": [],
        "returns": {"rial": 0.0, "qty": 0.0, "rate_pct": 0.0},
    }
    if not cols or not has_bm or not latest_ym:
        return out

    if is_all:
        bm_rows = con.execute(
            "SELECT DISTINCT TRIM(product_group), TRIM(main_group) FROM dim_business_manager"
        ).fetchall()
    else:
        ph = ",".join("?" * len(clean_mgrs))
        bm_rows = con.execute(
            f"SELECT DISTINCT TRIM(product_group), TRIM(main_group) FROM dim_business_manager WHERE TRIM(manager_name) IN ({ph})",
            clean_mgrs,
        ).fetchall()

    mg_to_pg: dict[str, str] = {}
    for pg, mg in bm_rows:
        if mg:
            mg_to_pg[str(mg).strip()] = str(pg or mg).strip()
    main_groups = sorted(mg_to_pg.keys())
    out["managed_product_groups"] = sorted({mg_to_pg[m] for m in main_groups})
    if not main_groups:
        return out

    sales_cond, ret_cond = _sales_and_return_exprs(cols)
    mg_ph = ",".join("?" * len(main_groups))
    mg_where = f" AND main_group IN ({mg_ph})"

    tot_row = con.execute(
        f"""
        SELECT
            COALESCE(SUM(CASE WHEN {sales_cond} THEN rial_vat ELSE 0 END), 0),
            COUNT(CASE WHEN {sales_cond} THEN 1 END),
            COUNT(DISTINCT CASE WHEN {sales_cond} THEN invoice_code END)
        FROM fact_sales
        WHERE core = ? AND year_month = ?
        """,
        [db_core, latest_ym],
    ).fetchone()
    total_portfolio_rial = float(tot_row[0] or 0) if tot_row else 0.0
    total_lines_all = int(tot_row[1] or 0) if tot_row else 0
    total_inv_all = int(tot_row[2] or 0) if tot_row else 0

    kpi_row = con.execute(
        f"""
        SELECT
            COALESCE(SUM(CASE WHEN {sales_cond} THEN rial_vat ELSE 0 END), 0),
            COALESCE(SUM(CASE WHEN {ret_cond} THEN ABS(rial_vat) ELSE 0 END), 0),
            COALESCE(SUM(CASE WHEN {sales_cond} THEN qty ELSE 0 END), 0),
            COALESCE(SUM(CASE WHEN {ret_cond} THEN ABS(qty) ELSE 0 END), 0),
            COUNT(DISTINCT CASE WHEN {sales_cond} THEN customer_code END),
            COUNT(DISTINCT CASE WHEN {sales_cond} THEN invoice_code END),
            COUNT(CASE WHEN {sales_cond} THEN 1 END),
            COUNT(DISTINCT CASE WHEN {sales_cond} THEN CONCAT(COALESCE(visitor_code, ''), '|', CAST(jdate_key AS VARCHAR)) END)
        FROM fact_sales
        WHERE core = ? AND year_month = ?{mg_where}
        """,
        [db_core, latest_ym, *main_groups],
    ).fetchone()

    gross_r = float(kpi_row[0] or 0)
    ret_r = float(kpi_row[1] or 0)
    cartons = float(kpi_row[2] or 0)
    ret_q = float(kpi_row[3] or 0)
    active_cust = int(kpi_row[4] or 0)
    invoices = int(kpi_row[5] or 0)
    lines_cnt = int(kpi_row[6] or 0)
    v_days = int(kpi_row[7] or 0)

    out["kpis"] = {
        "gross_rial": gross_r,
        "cartons": cartons,
        "portfolio_share_pct": (gross_r / total_portfolio_rial * 100.0) if total_portfolio_rial > 0 else 0.0,
        "active_customers": active_cust,
        "invoices": invoices,
        "avg_lines_per_invoice": (lines_cnt / invoices) if invoices > 0 else 0.0,
        "portfolio_avg_lines": (total_lines_all / total_inv_all) if total_inv_all > 0 else 0.0,
        "avg_daily_invoices": (invoices / v_days) if v_days > 0 else 0.0,
        "product_groups_count": len(main_groups),
    }
    out["returns"] = {
        "rial": ret_r,
        "qty": ret_q,
        "rate_pct": (ret_r / gross_r * 100.0) if gross_r > 0 else 0.0,
    }

    if "monthly_comparison" in sec_set and prev_ym:
        prev_row = con.execute(
            f"""
            SELECT COALESCE(SUM(CASE WHEN {sales_cond} THEN rial_vat ELSE 0 END), 0)
            FROM fact_sales
            WHERE core = ? AND year_month = ?{mg_where}
            """,
            [db_core, prev_ym, *main_groups],
        ).fetchone()
        prev_r = float(prev_row[0] or 0) if prev_row else 0.0
        growth = ((gross_r - prev_r) / prev_r * 100.0) if prev_r > 0 else None
        out["monthly_comparison"] = {
            "current_label": format_ym(latest_ym),
            "prev_label": format_ym(prev_ym),
            "current_rial": gross_r,
            "prev_rial": prev_r,
            "growth_pct": growth,
        }

    if "daily_trend" in sec_set:
        d_rows = con.execute(
            f"""
            SELECT jdate_key, COALESCE(SUM(rial_vat), 0) AS rial
            FROM fact_sales
            WHERE core = ? AND {sales_cond} AND jdate_key IS NOT NULL{mg_where}
            GROUP BY jdate_key
            ORDER BY jdate_key DESC
            LIMIT 7
            """,
            [db_core, *main_groups],
        ).fetchall()
        out["daily_trend"] = [
            {"jdate": str(r[0]), "label": format_jdate(str(r[0])), "rial": float(r[1] or 0)}
            for r in reversed(d_rows)
        ]

    if "product_groups_performance" in sec_set:
        pg_rows = con.execute(
            f"""
            SELECT main_group, COALESCE(SUM(rial_vat), 0) AS rial, COALESCE(SUM(qty), 0) AS qty
            FROM fact_sales
            WHERE core = ? AND year_month = ? AND {sales_cond}{mg_where}
            GROUP BY 1
            ORDER BY 2 DESC
            LIMIT ?
            """,
            [db_core, latest_ym, *main_groups, top_n],
        ).fetchall()
        out["product_groups"] = [
            {
                "name": mg_to_pg.get(str(r[0]), str(r[0])),
                "rial": float(r[1] or 0),
                "qty": float(r[2] or 0),
                "share_pct": (float(r[1] or 0) / gross_r * 100.0) if gross_r > 0 else 0.0,
            }
            for r in pg_rows
        ]

    if "top_branches" in sec_set and "branch" in cols:
        b_rows = con.execute(
            f"""
            SELECT COALESCE(NULLIF(TRIM(branch), ''), 'نامشخص'),
                   COALESCE(SUM(rial_vat), 0), COALESCE(SUM(qty), 0)
            FROM fact_sales
            WHERE core = ? AND year_month = ? AND {sales_cond}{mg_where}
            GROUP BY 1
            ORDER BY 2 DESC
            LIMIT ?
            """,
            [db_core, latest_ym, *main_groups, top_n],
        ).fetchall()
        out["top_branches"] = [
            {
                "name": _clean_branch_label(str(r[0])),
                "rial": float(r[1] or 0),
                "qty": float(r[2] or 0),
                "share_pct": (float(r[1] or 0) / gross_r * 100.0) if gross_r > 0 else 0.0,
            }
            for r in b_rows
        ]

    if "top_brands" in sec_set and "brand" in cols:
        br_rows = con.execute(
            f"""
            SELECT COALESCE(NULLIF(TRIM(brand), ''), 'سایر'),
                   COALESCE(SUM(rial_vat), 0), COALESCE(SUM(qty), 0)
            FROM fact_sales
            WHERE core = ? AND year_month = ? AND {sales_cond}{mg_where}
            GROUP BY 1
            ORDER BY 2 DESC
            LIMIT ?
            """,
            [db_core, latest_ym, *main_groups, top_n],
        ).fetchall()
        out["top_brands"] = [
            {
                "name": str(r[0]),
                "rial": float(r[1] or 0),
                "qty": float(r[2] or 0),
                "share_pct": (float(r[1] or 0) / gross_r * 100.0) if gross_r > 0 else 0.0,
            }
            for r in br_rows
        ]

    if "top_products" in sec_set and "product_name" in cols:
        p_rows = con.execute(
            f"""
            SELECT COALESCE(NULLIF(TRIM(product_name), ''), 'نامشخص'),
                   COALESCE(SUM(rial_vat), 0), COALESCE(SUM(qty), 0)
            FROM fact_sales
            WHERE core = ? AND year_month = ? AND {sales_cond}{mg_where}
            GROUP BY 1
            ORDER BY 2 DESC
            LIMIT ?
            """,
            [db_core, latest_ym, *main_groups, top_n],
        ).fetchall()
        out["top_products"] = [
            {
                "name": str(r[0]),
                "rial": float(r[1] or 0),
                "qty": float(r[2] or 0),
                "share_pct": (float(r[1] or 0) / gross_r * 100.0) if gross_r > 0 else 0.0,
            }
            for r in p_rows
        ]

    return out


def render_business_manager_email(
    summary: dict[str, Any],
    *,
    sections: list[str] | None = None,
    recipient_label: str = "",
    custom_note: str = "",
) -> tuple[str, str, str]:
    sec_set = set(sections or [f["id"] for f in BM_FIELDS])
    k = summary["kpis"]
    scope = summary["scope_label"]
    ym_label = summary["latest_ym_label"]
    who = (recipient_label or "").strip() or scope

    subject = f"گزارش صبحگاهی مدیر بیزینس ({scope}) — {ym_label} | نبض فروش کوپا گستر"

    plain_lines = [
        f"گزارش صبحگاهی مدیران بیزینس — {scope} ({ym_label})",
        f"گیرنده: {who}",
        f"فروش ناخالص گروه‌های تحت مدیریت: {fa_billions(k['gross_rial'])} (سهم از کل سبد: {fa_pct(k['portfolio_share_pct'])})",
        f"حجم فروش: {fa_int(k['cartons'])} کارتن | مشتریان فعال: {fa_int(k['active_customers'])}",
        f"میانگین سطر فاکتور: {fa_digits(round(k['avg_lines_per_invoice'], 2))} (کل سبد: {fa_digits(round(k['portfolio_avg_lines'], 2))})",
        f"میانگین فاکتور روزانه ویزیتور: {fa_digits(round(k['avg_daily_invoices'], 2))}",
        "داشبورد زنده: https://copadash.amadehlaziz.com/#business_managers",
    ]
    if custom_note:
        plain_lines.insert(2, f"یادداشت مدیریتی: {custom_note}")

    th = get_theme("business_manager")
    blocks: list[str] = []
    if recipient_label:
        blocks.append(
            render_greeting_html(
                recipient_label,
                f"سلام و صبح بخیر <strong style=\"color:#0F172A;\">{html.escape(recipient_label)}</strong> گرامی؛ خلاصه عملکرد گروه‌های کالایی تحت مدیریت <strong style=\"color:{th['accent_dark']};\">{html.escape(scope)}</strong> در دوره {html.escape(ym_label)} به شرح زیر است:",
                accent=th["accent"],
                accent_tint=th["accent_tint"],
            )
        )
    blocks.append(_note_banner_html(custom_note))
    if "kpi_summary" in sec_set:
        blocks.append(
            _kpi_grid_html([
                ("فروش ناخالص تحت مدیریت", fa_billions(k["gross_rial"]), f"سهم از کل سبد: {fa_pct(k['portfolio_share_pct'])}", "#047857"),
                ("حجم فروش (کارتن)", f"{fa_int(k['cartons'])} کارتن", f"مشتریان فعال: {fa_int(k['active_customers'])}", "#7c3aed"),
                ("میانگین سطر فاکتور", fa_digits(round(k["avg_lines_per_invoice"], 2)), f"میانگین کل سبد: {fa_digits(round(k['portfolio_avg_lines'], 2))}", "#0284c7"),
                ("میانگین فاکتور روزانه ویزیتور", fa_digits(round(k["avg_daily_invoices"], 2)), f"تعداد گروه‌های کالایی: {fa_int(k['product_groups_count'])}", "#d97706"),
            ])
        )
    if "monthly_comparison" in sec_set:
        blocks.append(_monthly_comparison_html(summary.get("monthly_comparison"), accent=th["accent"], accent_tint=th["accent_tint"]))
    if "daily_trend" in sec_set and summary.get("daily_trend"):
        blocks.append(_daily_trend_chart_html(summary["daily_trend"], "#0d9488", "#5eead4"))
    if "product_groups_performance" in sec_set and summary.get("product_groups"):
        blocks.append(
            _bar_section_html(
                "عملکرد گروه‌های کالایی تحت مدیریت",
                "مبلغ فروش ناخالص و سهم هر گروه کالایی",
                summary["product_groups"],
                "name",
                "#0d9488",
                "#f0fdfa",
                "#ccfbf1",
                "#115e59",
            )
        )
    if "top_branches" in sec_set and summary.get("top_branches"):
        blocks.append(
            _bar_section_html(
                "شعب برتر در گروه‌های کالایی تحت مدیریت",
                "رتبه‌بندی شعب بر اساس فروش ناخالص ریالی",
                summary["top_branches"],
                "name",
                "#047857",
                "#ecfdf5",
                "#d1fae5",
                "#065f46",
            )
        )
    if "top_brands" in sec_set and summary.get("top_brands"):
        blocks.append(
            _bar_section_html(
                "برندهای برتر در گروه‌های تحت مدیریت",
                "سهم برندها از فروش گروه‌های تحت مدیریت",
                summary["top_brands"],
                "name",
                "#0284c7",
                "#f0f9ff",
                "#e0f2fe",
                "#075985",
            )
        )
    if "top_products" in sec_set and summary.get("top_products"):
        blocks.append(
            _bar_section_html(
                "کالاهای پرفروش",
                "پرفروش‌ترین کالاها در گروه‌های کالایی تحت مدیریت",
                summary["top_products"],
                "name",
                "#7c3aed",
                "#f5f3ff",
                "#ede9fe",
                "#5b21b6",
            )
        )
    if "returns_summary" in sec_set:
        blocks.append(_returns_card_html(summary.get("returns"), "خلاصه مرجوعی گروه‌های کالایی تحت مدیریت"))

    pg_list = summary.get("managed_product_groups") or []
    pg_subtitle = f" • گروه‌های کالایی: {'، '.join(pg_list)}" if pg_list else ""
    preheader = f"مدیر بیزینس ({scope}) • فروش {fa_billions(k['gross_rial'])} • سهم از سبد {fa_pct(k['portfolio_share_pct'])}"
    html_body = wrap_report_email(
        theme_key="business_manager",
        edition_badge="گزارش مدیران بیزینس",
        title=f"خلاصه عملکرد مدیر بیزینس — {scope}",
        subtitle=f"گزارش اختصاصی صبحگاهی مدیران و دستیاران بیزینس{pg_subtitle}",
        meta_items=[
            ("مدیر بیزینس", scope),
            ("دوره مالی", ym_label),
            ("آخرین تاریخ داده", str(summary["latest_jdate_label"])),
        ],
        blocks=blocks,
        cta_url="https://copadash.amadehlaziz.com/#business_managers",
        cta_label="مشاهده پنل مدیران بیزینس در داشبورد",
        preheader=preheader,
        footer_note="ارسال خودکار صبحگاهی سامانه نبض فروش شرکت کوپا گستر (هلدینگ آماده لذیذ)",
    )
    return subject, "\n".join(plain_lines), html_body
