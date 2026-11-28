"""Consolidated Meeting Analytical Report API (/api/meetings/report).

Provides a single-pass, RBAC-scoped analytical payload for management meetings:
- Current vs. Previous Period KPIs (Rial + Cartons via pre-normalized `qty`)
- Target achievement & working-day pace (kg core)
- Dispatch returns summary with explicit `ignored_filters` transparency
- Multi-dimensional breakdowns (branch, brand, group, grade, visitor, product, customer)
- Pareto 80/20 concentration metrics
- Deterministic Persian variance & anomaly insights
"""
from __future__ import annotations

from datetime import datetime, timedelta
from fastapi import APIRouter, Query, Request

from . import rbac
from .config import DEFAULT_CORE, HOLIDAYS, PROMO_KALA_SOURCES
from .jalali import days_in_jalali_month, format_jdate, gregorian_to_jalali, jalali_to_gregorian, jalali_weekday
from .queries import METRICS_SQL, metrics_dict
from .query_helpers import BREAKDOWN_BY, DIMS, SALES_ONLY, _con, _core, _dims, _range, cache_get, cache_set, cache_key

router = APIRouter(prefix="/api/meetings")

# Dimensions supported by fact_returns (returns.py); all other DIMS are flagged as ignored_filters.
_RETURNS_DIMS = {"branch": "branch", "visitor": "visitor"}


def _is_working(jy: int, jm: int, d: int) -> bool:
    return jalali_weekday(jalali_to_gregorian(jy, jm, d)) != 6 and format_jdate(jy, jm, d) not in HOLIDAYS


def _month_bounds(ym: str) -> tuple[str, str]:
    jy, jm = int(ym[:4]), int(ym[4:6])
    last_d = days_in_jalali_month(jy, jm)
    return f"{jy:04d}/{jm:02d}/01", f"{jy:04d}/{jm:02d}/{last_d:02d}"


def _prev_month(ym: str) -> str:
    jy, jm = int(ym[:4]), int(ym[4:6])
    return f"{jy - 1:04d}12" if jm == 1 else f"{jy:04d}{jm - 1:02d}"


def _parse_jslash(s: str):
    parts = s.replace("-", "/").split("/")
    jy, jm, jd = int(parts[0]), int(parts[1]), int(parts[2])
    jd = min(jd, days_in_jalali_month(jy, jm))
    return jalali_to_gregorian(jy, jm, jd)


def _fmt_jdate_obj(gdate) -> str:
    jy, jm, jd = gregorian_to_jalali(gdate)
    return f"{jy:04d}/{jm:02d}/{jd:02d}"


def _safe_pct(cur: float, prev: float | None) -> float | None:
    if prev is None or prev == 0:
        return None
    return (cur - prev) / abs(prev)


def _enrich_metrics(row) -> dict:
    m = metrics_dict(row[:9])
    sales_only, returns_rial, sales_qty, return_qty, promo_qty = row[9:14]
    inv = m["invoice_count"] or 0
    m.update(
        sales_rial=sales_only,
        sum_qty_net=m["sum_qty"],
        sales_qty=sales_qty,
        return_qty=return_qty,
        promo_qty=promo_qty,
        return_percent=(-returns_rial / sales_only) if sales_only and returns_rial else 0.0,
        discount_percent=(m["promison_rial"] / sales_only) if sales_only else 0.0,
        avg_invoice_rial=(m["net_rial"] / inv) if inv else 0.0,
    )
    return m


_FULL_METRICS_SQL = f"""
    {METRICS_SQL},
    COALESCE(SUM(rial_vat) FILTER (WHERE {SALES_ONLY}), 0),
    COALESCE(SUM(rial_vat) FILTER (WHERE is_return), 0),
    COALESCE(SUM(qty) FILTER (WHERE {SALES_ONLY}), 0),
    COALESCE(SUM(qty) FILTER (WHERE is_return), 0),
    COALESCE(SUM(qty) FILTER (WHERE is_promo), 0)
"""


def _table_exists(con, name: str) -> bool:
    return bool(con.execute("SELECT COUNT(*) FROM information_schema.tables WHERE table_name=?", [name]).fetchone()[0])


def _pareto_summary(con, name: str, rng: str, args: list, dim: str, dargs: list, by_col: str, limit: int = 10) -> dict:
    rows = con.execute(
        f"""SELECT {by_col}, COALESCE(SUM(rial_vat) - SUM(total_discount) - SUM(discount) - SUM(settlement_discount), 0) AS net_rial,
                   COALESCE(SUM(qty), 0) AS net_qty
            FROM fact_sales
            WHERE core=? AND {by_col} IS NOT NULL{rng}{dim}
            GROUP BY 1
            HAVING net_rial > 0
            ORDER BY net_rial DESC""",
        [name, *args, *dargs],
    ).fetchall()
    total_net = sum(r[1] for r in rows)
    total_cnt = len(rows)
    if total_cnt == 0 or total_net <= 0:
        return {"total_count": 0, "top80_count": 0, "top80_pct_entities": 0.0, "top_items": []}
    cum = 0.0
    top80 = 0
    for _, net_v, _ in rows:
        cum += net_v
        top80 += 1
        if cum >= total_net * 0.8:
            break
    top_items = [
        {"key": r[0], "net_rial": r[1], "sum_qty_net": r[2], "share": r[1] / total_net}
        for r in rows[:limit]
    ]
    return {
        "total_count": total_cnt,
        "top80_count": top80,
        "top80_pct_entities": top80 / total_cnt,
        "top_items": top_items,
    }


def _build_insights(
    cur: dict,
    prev: dict | None,
    delta_pct: dict,
    target_summary: dict,
    returns_summary: dict,
    by_branch: list[dict],
    by_brand: list[dict],
    pareto_customer: dict,
) -> list[dict]:
    insights: list[dict] = []
    net_delta = delta_pct.get("net_rial")
    if net_delta is not None:
        if net_delta >= 0.05:
            insights.append({
                "type": "positive",
                "code": "sales_growth",
                "text": f"فروش خالص در این برش نسبت به دوره قبل {net_delta * 100:.1f}٪ رشد داشته است.",
            })
        elif net_delta <= -0.05:
            insights.append({
                "type": "risk",
                "code": "sales_decline",
                "text": f"فروش خالص نسبت به دوره قبل {abs(net_delta) * 100:.1f}٪ افت نشان می‌دهد و نیازمند بررسی در جلسه است.",
            })

    if target_summary.get("available"):
        ach = target_summary.get("achievement_pct") or 0.0
        pace = target_summary.get("pace_pct") or 0.0
        status = target_summary.get("status")
        if status == "ahead":
            insights.append({
                "type": "positive",
                "code": "target_ahead",
                "text": f"تحقق تارگت تا این لحظه {ach * 100:.1f}٪ و جلوتر از برنامه روزشمار ({pace * 100:.1f}٪) است.",
            })
        elif status == "behind":
            insights.append({
                "type": "risk",
                "code": "target_behind",
                "text": f"تحقق تارگت ({ach * 100:.1f}٪) از برنامه روزشمار ({pace * 100:.1f}٪) عقب است.",
            })

    if by_branch:
        top_b = by_branch[0]
        insights.append({
            "type": "positive",
            "code": "top_branch",
            "text": f"بیشترین سهم فروش خالص متعلق به «{top_b['key']}» با {(top_b['share'] * 100):.1f}٪ از کل برش است.",
        })

    if by_brand:
        top_br = by_brand[0]
        insights.append({
            "type": "positive",
            "code": "top_brand",
            "text": f"برند پیشتاز در این برش «{top_br['key']}» با سهم {(top_br['share'] * 100):.1f}٪ است.",
        })

    ret_pct = cur.get("return_percent") or 0.0
    if ret_pct >= 0.04:
        insights.append({
            "type": "warning",
            "code": "high_return_rate",
            "text": f"نرخ مرجوعی فروش در این برش {ret_pct * 100:.1f}٪ است که بالاتر از آستانه ۴٪ قرار دارد.",
        })

    promo_pct = cur.get("promo_percent") or 0.0
    if promo_pct >= 0.12:
        insights.append({
            "type": "warning",
            "code": "high_promo_share",
            "text": f"سهم تخفیف و پروموشن {promo_pct * 100:.1f}٪ از فروش ناخالص است؛ حاشیه فروش را کنترل کنید.",
        })

    if pareto_customer.get("total_count", 0) >= 5:
        p_pct = pareto_customer.get("top80_pct_entities", 0.0) * 100
        insights.append({
            "type": "warning" if p_pct < 20 else "positive",
            "code": "pareto_concentration",
            "text": f"۸۰٪ فروش این برش توسط {pareto_customer['top80_count']} مشتری ({p_pct:.1f}٪ از خریداران فعال) ایجاد شده است.",
        })

    return insights[:6]


@router.get("/report")
def meeting_report(
    request: Request,
    core: str = DEFAULT_CORE,
    start: str | None = None,
    end: str | None = None,
    month: str | None = None,
    compare: str = Query("prev_period", pattern="^(prev_period|prev_month|none)$"),
    top_n: int = Query(10, ge=1, le=50),
):
    """Consolidated filter-based analytical report for management meetings."""
    name = _core(core)
    principal = rbac.require()
    ck = cache_key("meetings_report", request, core, extra=(compare, top_n))
    if (cached := cache_get(ck)) is not None:
        return cached

    dim, dargs = _dims(request)
    scope, sargs = rbac.scope_clause()
    con = _con()
    try:
        # Resolve effective date range: explicit start/end > month > latest available month
        eff_month = month
        if not start and not end:
            if not eff_month:
                row_m = con.execute(
                    f"SELECT MAX(year_month) FROM fact_sales WHERE core=? AND year_month IS NOT NULL{scope}",
                    [name, *sargs],
                ).fetchone()
                eff_month = row_m[0] if row_m and row_m[0] else None
            if eff_month and len(eff_month) == 6 and eff_month.isdigit():
                start, end = _month_bounds(eff_month)

        rng, args = _range(start, end)

        # 1. Current period KPIs
        cur_row = con.execute(
            f"SELECT {_FULL_METRICS_SQL} FROM fact_sales WHERE core=?{rng}{dim}",
            [*PROMO_KALA_SOURCES, name, *args, *dargs],
        ).fetchone()
        cur = _enrich_metrics(cur_row)

        # 2. Previous period KPIs
        comp_start, comp_end = None, None
        prev = None
        if compare != "none" and start and end:
            if compare == "prev_month" or (eff_month and len(eff_month) == 6):
                pm = _prev_month(eff_month or start.replace("/", "")[:6])
                comp_start, comp_end = _month_bounds(pm)
            else:
                g_start = _parse_jslash(start)
                g_end = _parse_jslash(end)
                span_days = max(1, (g_end - g_start).days + 1)
                g_prev_end = g_start - timedelta(days=1)
                g_prev_start = g_prev_end - timedelta(days=span_days - 1)
                comp_start, comp_end = _fmt_jdate_obj(g_prev_start), _fmt_jdate_obj(g_prev_end)

            prng, pargs = _range(comp_start, comp_end)
            prev_row = con.execute(
                f"SELECT {_FULL_METRICS_SQL} FROM fact_sales WHERE core=?{prng}{dim}",
                [*PROMO_KALA_SOURCES, name, *pargs, *dargs],
            ).fetchone()
            prev = _enrich_metrics(prev_row)

        delta_pct = {
            "net_rial": _safe_pct(cur["net_rial"], prev["net_rial"] if prev else None),
            "sum_qty_net": _safe_pct(cur["sum_qty_net"], prev["sum_qty_net"] if prev else None),
            "invoice_count": _safe_pct(cur["invoice_count"], prev["invoice_count"] if prev else None),
            "active_customers": _safe_pct(cur["active_customers"], prev["active_customers"] if prev else None),
            "avg_invoice_rial": _safe_pct(cur["avg_invoice_rial"], prev["avg_invoice_rial"] if prev else None),
        }

        # 3. Target summary (only available for core == 'kg' and a single month)
        target_summary: dict = {"available": False, "reason": None}
        target_ym = eff_month or (start.replace("/", "")[:6] if start and end and start[:7] == end[:7] else None)
        if core != "kg":
            target_summary["reason"] = "تارگت فقط برای هسته کوپا گستر (kg) تعریف شده است."
        elif not target_ym or not _table_exists(con, "fact_target"):
            target_summary["reason"] = "برای بازه انتخابی جدول تارگت در دسترس نیست."
        else:
            t_where = "core=? AND month=?"
            t_args: list = [name, target_ym]
            branches = [v for v in request.query_params.getlist("branch") if v]
            if branches:
                t_where += f" AND branch IN ({','.join('?' * len(branches))})"
                t_args += branches
            visitors = [v for v in request.query_params.getlist("visitor") if v]
            if visitors:
                t_where += f" AND visitor_name IN ({','.join('?' * len(visitors))})"
                t_args += visitors
            if principal.scope_mode == "branch" and principal.branches:
                t_where += f" AND branch IN ({','.join('?' * len(principal.branches))})"
                t_args += list(principal.branches)
            t_row = con.execute(f"SELECT COALESCE(SUM(target_rial), 0) FROM fact_target WHERE {t_where}", t_args).fetchone()
            target_rial = float(t_row[0] or 0)
            if target_rial > 0:
                jy, jm = int(target_ym[:4]), int(target_ym[4:6])
                last_d = days_in_jalali_month(jy, jm)
                total_w = sum(1 for d in range(1, last_d + 1) if _is_working(jy, jm, d))
                max_day_row = con.execute(
                    f"SELECT MAX(jdate_key) FROM fact_sales WHERE core=? AND year_month=?{scope}",
                    [name, target_ym, *sargs],
                ).fetchone()
                max_jd = int(str(max_day_row[0])[-2:]) if max_day_row and max_day_row[0] else last_d
                elapsed_w = sum(1 for d in range(1, min(max_jd, last_d) + 1) if _is_working(jy, jm, d))
                pace_pct = (elapsed_w / total_w) if total_w > 0 else 1.0
                expected_rial = target_rial * pace_pct
                actual_rial = float(cur["sum_rial_vat"] or 0)
                ach_pct = actual_rial / target_rial
                ratio = (actual_rial / expected_rial) if expected_rial > 0 else 0.0
                target_summary = {
                    "available": True,
                    "month": target_ym,
                    "target_rial": target_rial,
                    "expected_to_date_rial": expected_rial,
                    "actual_rial": actual_rial,
                    "achievement_pct": ach_pct,
                    "pace_pct": pace_pct,
                    "status": "ahead" if ratio >= 1.0 else "near" if ratio >= 0.9 else "behind",
                }
            else:
                target_summary["reason"] = "برای این برش تارگت ثبت نشده است."

        # 4. Dispatch returns summary (explicitly flag ignored_filters)
        returns_summary: dict = {"available": False, "ignored_filters": [], "orders": 0, "return_rial": 0.0}
        if _table_exists(con, "fact_returns"):
            ignored = [
                k for k in DIMS
                if k not in _RETURNS_DIMS and any(v for v in request.query_params.getlist(k) if v)
            ]
            r_where = "core=?"
            r_args: list = [name]
            if start:
                r_where += " AND jdate_key >= ?"
                r_args.append(int(start.replace("/", "")))
            if end:
                r_where += " AND jdate_key <= ?"
                r_args.append(int(end.replace("/", "")))
            for k, col in _RETURNS_DIMS.items():
                vals = [v for v in request.query_params.getlist(k) if v]
                if vals:
                    r_where += f" AND {col} IN ({','.join('?' * len(vals))})"
                    r_args += vals
            if principal.scope_mode == "branch" and principal.branches:
                r_where += f" AND branch IN ({','.join('?' * len(principal.branches))})"
                r_args += list(principal.branches)
            rr = con.execute(
                f"SELECT COUNT(*) FILTER (WHERE return_status <> 'none'), COALESCE(SUM(return_rial), 0) FROM fact_returns WHERE {r_where}",
                r_args,
            ).fetchone()
            returns_summary = {
                "available": True,
                "ignored_filters": ignored,
                "orders": int(rr[0] or 0),
                "return_rial": float(rr[1] or 0),
            }

        # 5. Breakdowns (top N by net_rial)
        def _bd(dim_key: str, lim: int = top_n) -> list[dict]:
            col = BREAKDOWN_BY[dim_key]
            rows = con.execute(
                f"""SELECT {col}, {_FULL_METRICS_SQL}
                    FROM fact_sales WHERE core=? AND {col} IS NOT NULL{rng}{dim}
                    GROUP BY 1 ORDER BY (COALESCE(SUM(rial_vat),0) - COALESCE(SUM(total_discount),0) - COALESCE(SUM(discount),0) - COALESCE(SUM(settlement_discount),0)) DESC
                    LIMIT ?""",
                [*PROMO_KALA_SOURCES, name, *args, *dargs, lim],
            ).fetchall()
            total_net = cur["net_rial"] or 0.0
            out = []
            for r in rows:
                m = _enrich_metrics(r[1:])
                m["key"] = r[0]
                m["share"] = (m["net_rial"] / total_net) if total_net > 0 else 0.0
                out.append(m)
            return out

        breakdowns = {
            "branch": _bd("branch", top_n),
            "office": _bd("office", top_n),
            "brand": _bd("brand", top_n),
            "group": _bd("main_group", top_n),
            "product": _bd("product", top_n),
            "visitor": _bd("visitor", top_n),
            "grade": _bd("grade", top_n),
            "customer": _bd("customer", top_n),
        }

        # 6. Pareto concentration (customers & products)
        pareto = {
            "customer": _pareto_summary(con, name, rng, args, dim, dargs, "customer_name", top_n),
            "product": _pareto_summary(con, name, rng, args, dim, dargs, "product_name", top_n),
        }

        # 7. Trend series (daily if within 1 month, else monthly)
        same_month = bool(start and end and start[:7] == end[:7])
        t_col = "jdate_key" if same_month else "year_month"
        t_rows = con.execute(
            f"""SELECT {t_col},
                       COALESCE(SUM(rial_vat) - SUM(total_discount) - SUM(discount) - SUM(settlement_discount), 0),
                       COALESCE(SUM(qty), 0),
                       COUNT(DISTINCT invoice_code),
                       COUNT(DISTINCT customer_code)
                FROM fact_sales WHERE core=? AND {t_col} IS NOT NULL{rng}{dim}
                GROUP BY 1 ORDER BY 1 ASC""",
            [name, *args, *dargs],
        ).fetchall()
        trend = [
            {
                "period": str(r[0]),
                "net_rial": float(r[1] or 0),
                "sum_qty_net": float(r[2] or 0),
                "invoice_count": int(r[3] or 0),
                "active_customers": int(r[4] or 0),
            }
            for r in t_rows
        ]
    finally:
        con.close()

    active_filters = {
        k: [v for v in request.query_params.getlist(k) if v]
        for k in DIMS
        if any(v for v in request.query_params.getlist(k) if v)
    }

    insights = _build_insights(
        cur, prev, delta_pct, target_summary, returns_summary,
        breakdowns["branch"], breakdowns["brand"], pareto["customer"],
    )

    payload = {
        "meta": {
            "core": core,
            "month": eff_month,
            "start": start,
            "end": end,
            "compare_start": comp_start,
            "compare_end": comp_end,
            "active_filters": active_filters,
            "scope_mode": principal.scope_mode,
            "generated_at": datetime.now().isoformat(timespec="seconds"),
        },
        "kpis": {
            "current": cur,
            "previous": prev,
            "delta_pct": delta_pct,
        },
        "target_summary": target_summary,
        "returns_summary": returns_summary,
        "breakdowns": breakdowns,
        "pareto": pareto,
        "trend": trend,
        "insights": insights,
    }
    cache_set(ck, payload)
    return payload
