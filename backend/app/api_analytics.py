"""Core analytical endpoints: breakdown, branch-offices, pareto, growth, calendar, and pace."""
from __future__ import annotations

from datetime import date

from fastapi import APIRouter, HTTPException, Query, Request

from . import analytics_alerts as _analytics_alerts
from . import rbac
from .config import DEFAULT_CORE, HOLIDAYS, PROMO_KALA_SOURCES
from .jalali import (
    JALALI_MONTHS,
    JALALI_WEEKDAYS,
    days_in_jalali_month,
    format_jdate,
    gregorian_to_jalali,
    jalali_to_gregorian,
    jalali_weekday,
    parse_jdate,
)
from .queries import METRICS_SQL, metrics_dict as _metrics
from .query_helpers import (
    BREAKDOWN_BY,
    SALES_ONLY,
    _core,
    _dims,
    _jdate,
    _range,
    api_cache_get,
    api_cache_set,
    excluded_branch_office_sql,
    api_con,
    cache_key,
)

router = APIRouter()

GROWTH_KINDS = {"month": 1, "season": 3, "half": 6}
GROWTH_FIELDS = ("sum_rial_vat", "net_rial", "sales_rial", "invoice_count", "active_customers", "sum_qty", "sum_qty_net")
SEASONS = ("بهار", "تابستان", "پاییز", "زمستان")


@router.get("/api/breakdown")
def breakdown(request: Request, by: str, core: str = DEFAULT_CORE, start: str | None = None, end: str | None = None,
              limit: int = Query(60, ge=1, le=500)):
    if by not in BREAKDOWN_BY and by != "regional_manager":
        raise HTTPException(400, "بعد گزارش نامعتبر است")
    need = by if by in ("customer", "visitor") else None
    principal = rbac.require()
    if need and not principal.is_admin and need not in principal.pages:
        raise HTTPException(403, "دسترسی به این بخش مجاز نیست")
    name = _core(core)
    ck = cache_key("breakdown", request, core)
    if (cached := api_cache_get(ck)) is not None:
        return cached
    rng, args = _range(start, end)
    dim, dargs = _dims(request)
    con = api_con()
    try:
        if by == "regional_manager":
            if core != "kg":
                api_cache_set(ck, [])
                return []
            has_dp = bool(con.execute(
                "SELECT COUNT(*) FROM information_schema.tables WHERE table_name='dim_personnel'"
            ).fetchone()[0])
            if not has_dp:
                api_cache_set(ck, [])
                return []
            rows = con.execute(
                f"""WITH dp_map AS (
                        SELECT visitor_code, ANY_VALUE(regional_manager) AS rm
                        FROM dim_personnel
                        WHERE visitor_code IS NOT NULL AND regional_manager IS NOT NULL AND regional_manager <> ''
                        GROUP BY 1
                    )
                    SELECT dp_map.rm, {METRICS_SQL},
                           COALESCE(SUM(rial_vat) FILTER (WHERE {SALES_ONLY}), 0),
                           COALESCE(SUM(rial_vat) FILTER (WHERE is_return), 0)
                    FROM fact_sales
                    JOIN dp_map ON dp_map.visitor_code = fact_sales.visitor_code
                    WHERE core=? AND dp_map.rm IS NOT NULL{rng}{dim}
                    GROUP BY 1 ORDER BY 2 DESC LIMIT {limit}""",
                [*PROMO_KALA_SOURCES, name, *args, *dargs]).fetchall()
        else:
            col = BREAKDOWN_BY[by]
            rows = con.execute(
                f"""SELECT {col}, {METRICS_SQL},
                           COALESCE(SUM(rial_vat) FILTER (WHERE {SALES_ONLY}), 0),
                           COALESCE(SUM(rial_vat) FILTER (WHERE is_return), 0)
                    FROM fact_sales WHERE core=? AND {col} IS NOT NULL{rng}{dim}
                    GROUP BY 1 ORDER BY 2 DESC LIMIT {limit}""",
                [*PROMO_KALA_SOURCES, name, *args, *dargs]).fetchall()
    finally:
        con.close()
    out = []
    for r in rows:
        m = _metrics(r[1:10])
        sales_only, returns = r[10], r[11]
        m.update(key=r[0], sales_rial=sales_only,
                 return_percent=(-returns / sales_only) if sales_only and returns else 0,
                 discount_percent=(m["promison_rial"] / sales_only) if sales_only else 0)
        out.append(m)
    if by in ("month", "day"):
        out.sort(key=lambda x: str(x["key"]))
    api_cache_set(ck, out)
    return out


@router.get("/api/branch-offices")
def branch_offices(request: Request, core: str = DEFAULT_CORE, start: str | None = None, end: str | None = None):
    """Per-branch office (دفتر) totals: account_class is the office a sale is booked under."""
    name = _core(core)
    rng, args = _range(start, end)
    dim, dargs = _dims(request)
    ex_office_sql, ex_office_args = excluded_branch_office_sql()
    con = api_con()
    try:
        rows = con.execute(
            f"""SELECT branch, COALESCE(NULLIF(account_class, ''), 'بدون دفتر'), {METRICS_SQL}
                FROM fact_sales WHERE core=? AND branch IS NOT NULL{rng}{dim}{ex_office_sql}
                GROUP BY 1, 2 ORDER BY 1, 3 DESC""",
            [*PROMO_KALA_SOURCES, name, *args, *dargs, *ex_office_args]).fetchall()
    finally:
        con.close()
    offices: dict[str, list] = {}
    for r in rows:
        offices.setdefault(r[0], []).append({"office": r[1], **_metrics(r[2:11])})
    return [{"branch": b, "office_count": len(v), "offices": v} for b, v in offices.items()]


@router.get("/api/pareto")
def pareto(request: Request, by: str = "customer", core: str = DEFAULT_CORE, start: str | None = None,
           end: str | None = None, metric: str = Query("sales", pattern="^(sales|net|cartons)$"),
           threshold: float = Query(0.8, gt=0, le=1), limit: int = Query(200, ge=1, le=2000)):
    cols = {"customer": ("customer_code", "customer_name"), "product": ("product_code", "product_name"),
            "visitor": ("visitor_code", "visitor"), "branch": ("branch", "branch"), "day": ("jdate_key", "jdate_key")}
    if by not in cols:
        raise HTTPException(400, "بعد پارتو نامعتبر است")
    need = by if by in ("customer", "visitor") else None
    principal = rbac.require()
    if need and not principal.is_admin and need not in principal.pages:
        raise HTTPException(403, "دسترسی به این بخش مجاز نیست")
    code, label = cols[by]
    name = _core(core)
    rng, args = _range(start, end)
    dim, dargs = _dims(request)
    val_expr = {
        "sales": "SUM(rial_vat)",
        "net": "SUM(rial_vat) - (COALESCE(SUM(total_discount), 0) + COALESCE(SUM(discount), 0) + COALESCE(SUM(settlement_discount), 0))",
        "cartons": "SUM(qty)",
    }[metric]
    con = api_con()
    try:
        rows = con.execute(
            f"""SELECT {code}, ANY_VALUE({label}), {val_expr} v FROM fact_sales
                WHERE core=? AND {SALES_ONLY} AND {code} IS NOT NULL{rng}{dim}
                GROUP BY 1 HAVING {val_expr} > 0 ORDER BY v DESC""", [name, *args, *dargs]).fetchall()
    finally:
        con.close()
    if by == "day":
        rows = [(_jdate(c), _jdate(c), v) for c, _, v in rows]
    total = sum(r[2] for r in rows)
    cum, items, pareto_count = 0.0, [], 0
    for i, (c, n, v) in enumerate(rows, 1):
        before = cum / total if total else 0
        cum += v
        if before < threshold:
            pareto_count = i
        if i <= limit:
            items.append({"rank": i, "code": c, "name": n, "sales_rial": v,
                          "share": v / total if total else 0, "cum_share": cum / total if total else 0})
    return {"total_rial": total, "metric": metric, "count": len(rows), "pareto_count": pareto_count,
            "pareto_count_percent": pareto_count / len(rows) if rows else 0, "threshold": threshold, "items": items}


def _span_metrics(con, name, dim, dargs, s, e) -> dict:
    row = con.execute(
        f"""SELECT {METRICS_SQL},
                   COALESCE(SUM(rial_vat) FILTER (WHERE {SALES_ONLY}), 0),
                   COUNT(DISTINCT jdate_key) FILTER (WHERE {SALES_ONLY}),
                   COALESCE(SUM(qty) FILTER (WHERE NOT is_promo), 0)
            FROM fact_sales WHERE core=? AND jdate_key>=? AND jdate_key<=?{dim}""",
        [*PROMO_KALA_SOURCES, name, s, e, *dargs]).fetchone()
    m = _metrics(row[:9])
    m.update(sales_rial=row[9], sales_days=row[10], sum_qty_net=row[11])
    return m


def _period_label(kind: str, a: int) -> str:
    y, m = a // 12, a % 12 + 1
    if kind == "month":
        return f"{JALALI_MONTHS[m - 1]} {y}"
    if kind == "season":
        return f"{SEASONS[(m - 1) // 3]} {y}"
    return f"نیمهٔ {'اول' if m == 1 else 'دوم'} {y}"


@router.get("/api/growth")
def growth(request: Request, kind: str = "month", core: str = DEFAULT_CORE, start: str | None = None, end: str | None = None):
    """Period-over-period growth. An unfinished period is compared with the same elapsed span of the previous period."""
    if kind not in GROWTH_KINDS:
        raise HTTPException(400, "نوع دوره نامعتبر است")
    if start or end:
        _range(start, end)
    filter_start, filter_end = start, end
    length = GROWTH_KINDS[kind]
    name = _core(core)
    ck = cache_key("growth", request, core, extra=(kind,))
    if (cached := api_cache_get(ck)) is not None:
        return cached
    dim, dargs = _dims(request)
    scope, sargs = rbac.scope_clause()
    con = api_con()
    try:
        first, last = con.execute(
            f"SELECT MIN(jdate_key), MAX(jdate_key) FROM fact_sales WHERE core=? AND jdate_key IS NOT NULL{scope}",
            [name, *sargs]).fetchone()
        if not last:
            return {"kind": kind, "last_date": None, "periods": []}
        mi = lambda k: (k // 10000) * 12 + (k // 100 % 100 - 1)
        key = lambda i, d: (i // 12) * 10000 + (i % 12 + 1) * 100 + d
        month_days = lambda i: days_in_jalali_month(i // 12, i % 12 + 1)
        first_mi, last_mi, last_day = mi(first), mi(last), last % 100
        periods = []
        for a in range(first_mi - first_mi % length, last_mi + 1, length):
            b = a + length - 1
            end_full = key(b, month_days(b))
            complete = end_full <= last
            start, end = key(a, 1), (end_full if complete else last)
            cur = _span_metrics(con, name, dim, dargs, start, end)
            item = {"key": f"{a // 12}{a % 12 + 1:02d}", "label": _period_label(kind, a), "start": _jdate(start),
                    "end": _jdate(end), "complete": complete, "full_coverage": a >= first_mi, **cur, "compare": None}
            pa = a - length
            if a >= first_mi and pa >= first_mi:
                if complete:
                    pend = key(b - length, month_days(b - length))
                else:
                    pm = pa + (last_mi - a)
                    pend = key(pm, min(last_day, month_days(pm)))
                prev = _span_metrics(con, name, dim, dargs, key(pa, 1), pend)
                item["compare"] = {
                    "label": _period_label(kind, pa), "start": _jdate(key(pa, 1)), "end": _jdate(pend), **prev,
                    "growth": {k: ((cur[k] - prev[k]) / prev[k]) if prev[k] > 0 else None for k in GROWTH_FIELDS},
                    "delta": {k: cur[k] - prev[k] for k in GROWTH_FIELDS},
                }
            periods.append(item)
    finally:
        con.close()
    if filter_start or filter_end:
        periods = [
            it for it in periods
            if (not filter_start or it["end"] >= filter_start) and (not filter_end or it["start"] <= filter_end)
        ]
    res = {"kind": kind, "last_date": _jdate(last), "periods": periods}
    api_cache_set(ck, res)
    return res


@router.get("/api/calendar")
def calendar(on: str | None = Query(None, description="تاریخ شمسی، مثل 1405/07/19؛ پیش‌فرض امروز")):
    if on:
        parsed = parse_jdate(on)
        if not parsed:
            raise HTTPException(400, "فرمت تاریخ باید 1405/07/19 باشد")
        jy, jm, jd = parsed
        today = jalali_to_gregorian(jy, jm, jd)
    else:
        today = date.today()
        jy, jm, jd = gregorian_to_jalali(today)
    weekday = jalali_weekday(today)
    month_days = days_in_jalali_month(jy, jm)
    holidays = set(HOLIDAYS)

    def is_working(day: int) -> bool:
        g = jalali_to_gregorian(jy, jm, day)
        return jalali_weekday(g) != 6 and format_jdate(jy, jm, day) not in holidays

    working = sum(is_working(d) for d in range(1, month_days + 1))
    passed = sum(is_working(d) for d in range(1, jd))
    passed_inclusive = passed + (1 if is_working(jd) else 0)
    return {
        "jalali_date": format_jdate(jy, jm, jd),
        "weekday_name": JALALI_WEEKDAYS[weekday],
        "month_name": JALALI_MONTHS[jm - 1],
        "year": jy, "month": jm, "day": jd,
        "month_days": month_days,
        "working_days": working,
        "days_passed": passed,
        "days_remaining": working - passed,
        "days_passed_inclusive": passed_inclusive,
        "days_remaining_inclusive": working - passed_inclusive,
        "today_is_working": is_working(jd),
        "rule": "جمعه‌ها و تعطیلات تعریف‌شده در SR_HOLIDAYS غیرکاری‌اند؛ روز رفته = روزهای کاری قبل از امروز (days_passed_inclusive شامل خودِ روز جاری جهت تطبیق با Pace/Target)",
    }


@router.get("/api/pace")
def pace(request: Request, core: str = DEFAULT_CORE, month: str | None = None):
    name = _core(core)
    ck = cache_key("pace", request, core, extra=(month or "",))
    if (cached := api_cache_get(ck)) is not None:
        return cached
    dim, dargs = _dims(request)
    scope, sargs = rbac.scope_clause()
    con = api_con()
    try:
        if month and month.isdigit() and len(month) == 6:
            last = con.execute(
                f"SELECT MAX(jdate_key) FROM fact_sales WHERE core=? AND year_month=?{scope}",
                [name, month, *sargs],
            ).fetchone()[0]
        else:
            last = con.execute(f"SELECT MAX(jdate_key) FROM fact_sales WHERE core=?{scope}", [name, *sargs]).fetchone()[0]
        if not last:
            return {"available": False}
        row = con.execute(
            f"SELECT {METRICS_SQL} FROM fact_sales WHERE core=? AND jdate_key>=? AND jdate_key<=?{dim}",
            [*PROMO_KALA_SOURCES, name, last // 100 * 100 + 1, last, *dargs]).fetchone()
        qty_net = con.execute(
            f"SELECT COALESCE(SUM(qty) FILTER (WHERE NOT is_promo), 0) FROM fact_sales WHERE core=? AND jdate_key>=? AND jdate_key<=?{dim}",
            [name, last // 100 * 100 + 1, last, *dargs],
        ).fetchone()[0]
        jy, jm, jd = last // 10000, last // 100 % 100, last % 100

        def is_working(day: int) -> bool:
            return jalali_weekday(jalali_to_gregorian(jy, jm, day)) != 6 and format_jdate(jy, jm, day) not in HOLIDAYS

        working = sum(is_working(d) for d in range(1, days_in_jalali_month(jy, jm) + 1))
        elapsed = sum(is_working(d) for d in range(1, jd + 1))
        m = _metrics(row)
        eom_net = _analytics_alerts.weighted_eom_forecast(
            con, name, f"{jy}{jm:02d}", m["net_rial"], working, elapsed, dim_sql=dim, dim_args=dargs
        )
    finally:
        con.close()
    project = lambda v: v / elapsed * working if elapsed else None
    res = {
        "available": True, "year_month": f"{jy}{jm:02d}", "last_date": format_jdate(jy, jm, jd), "last_day": jd,
        "month_days": days_in_jalali_month(jy, jm), "working_days": working, "elapsed_working_days": elapsed, "remaining_working_days": working - elapsed,
        "sum_rial_vat": m["sum_rial_vat"], "net_rial": m["net_rial"],
        "projected_sum_rial_vat": project(m["sum_rial_vat"]), "projected_net_rial": project(m["net_rial"]),
        "weighted_projected_net_rial": eom_net["weighted_projected_rial"],
        "forecast_history_months": eom_net["history_months_used"],
        "low_confidence": eom_net["low_confidence"],
        "sum_qty": m["sum_qty"], "sum_qty_net": qty_net,
        "projected_sum_qty": project(m["sum_qty"]), "projected_sum_qty_net": project(qty_net),
        "method": "میانگین فروش هر روز کاری تا آخرین روز دارای داده، ضرب در کل روزهای کاری ماه (به همراه پیش‌بینی وزن‌دار ۳ ماه اخیر)",
    }
    api_cache_set(ck, res)
    return res
