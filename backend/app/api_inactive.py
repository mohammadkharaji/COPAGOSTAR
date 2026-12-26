"""Inactive and potential (lapsed / low-frequency) customer endpoints."""
from __future__ import annotations

from datetime import date, timedelta

from fastapi import APIRouter, HTTPException, Query, Request, Response

from . import rbac, xlsx as _xlsx
from .config import CORES, DEFAULT_CORE
from .jalali import format_jdate, gregorian_to_jalali, jalali_to_gregorian
from .query_helpers import (
    SALES_ONLY,
    _core,
    _dims,
    _jdate,
    api_cache_get as cache_get,
    api_cache_set as cache_set,
    api_con as _con,
    cache_key,
)

router = APIRouter()

INACTIVE_DAYS = 60
POTENTIAL_LAPSE_DAYS = 120
POTENTIAL_MAX_INVOICES = 2


def _jtuple(key: int) -> tuple[int, int, int]:
    return key // 10000, key // 100 % 100, key % 100


def _key_of(g: date) -> int:
    return int(format_jdate(*gregorian_to_jalali(g)).replace("/", ""))


def _paginate_list(items: list, limit: int | None, offset: int) -> tuple[list, int, bool]:
    total = len(items)
    if limit is None:
        return items[offset:] if offset else items, total, False
    sliced = items[offset:offset + limit]
    return sliced, total, (offset + len(sliced)) < total


def _customer_routes(con, core: str = "kg") -> dict[str, str]:
    if core != "kg":
        return {}
    has_dim = con.execute("SELECT COUNT(*) FROM information_schema.tables WHERE table_name='dim_customer'").fetchone()[0]
    if not has_dim:
        return {}
    return {
        r[0]: r[1]
        for r in con.execute(
            "SELECT customer_code, route_no FROM dim_customer WHERE customer_code IS NOT NULL AND route_no IS NOT NULL AND route_no != ''"
        ).fetchall()
    }


def _inactive_report(request: Request, core: str, days: int) -> dict:
    """Customers with paid sales before the window and none inside it.

    The window is the `days` days ending at the latest date loaded for the core (not today), so a late import does not
    turn everyone inactive. A purchase is a sales row (not promotion, not return) with a positive Rial+Vat.
    """
    name = _core(core)
    ck = cache_key("inactive_customers", request, core, extra=(days,))
    if (cached := cache_get(ck)) is not None:
        return cached
    dim, dargs = _dims(request)
    con = _con()
    try:
        l_scope, l_args = rbac.scope_clause()
        latest = con.execute(
            f"SELECT MAX(jdate_key) FROM fact_sales WHERE core=? AND jdate_key IS NOT NULL{l_scope}",
            [name, *l_args],
        ).fetchone()[0]
        if latest is None:
            return {"available": False, "days": days, "reason": "داده‌ای برای این هسته بارگذاری نشده است."}
        latest_g = jalali_to_gregorian(*_jtuple(latest))
        cutoff_key = _key_of(latest_g - timedelta(days=days - 1))
        rows = con.execute(
            f"""WITH paid AS (
                    SELECT customer_code, customer_name, visitor_code, visitor, branch, city_name, grade, invoice_code,
                           jdate_key, rial_vat,
                           ROW_NUMBER() OVER (PARTITION BY customer_code ORDER BY jdate_key DESC, invoice_code DESC) AS rn
                    FROM fact_sales
                    WHERE core=? AND {SALES_ONLY} AND rial_vat > 0 AND customer_code IS NOT NULL
                          AND jdate_key IS NOT NULL{dim}),
                agg AS (
                    SELECT customer_code, SUM(rial_vat) AS sales, COUNT(DISTINCT invoice_code) AS invoices,
                           MIN(jdate_key) AS first_key, MAX(jdate_key) AS last_key
                    FROM paid GROUP BY 1)
                SELECT a.customer_code, p.customer_name, p.visitor_code, p.visitor, p.branch, p.city_name, p.grade,
                       a.sales, a.invoices, a.first_key, a.last_key
                FROM agg a JOIN paid p ON p.customer_code = a.customer_code AND p.rn = 1
                ORDER BY a.sales DESC, a.customer_code""",
            [name, *dargs],
        ).fetchall()
        route_map = _customer_routes(con, core)
    finally:
        con.close()
    total_customers = len(rows)
    inactive = [r for r in rows if r[10] < cutoff_key]
    lost = sum(r[7] for r in inactive)
    items, by_visitor, by_branch, by_route = [], {}, {}, {}
    for rank, r in enumerate(inactive, 1):
        code, cname, vcode, vname, branch, city, grade, sales, invoices, first_key, last_key = r
        route_no = route_map.get(code)
        since = (latest_g - jalali_to_gregorian(*_jtuple(last_key))).days
        items.append({
            "rank": rank, "code": code, "name": cname, "visitor_code": vcode, "visitor": vname, "branch": branch,
            "city": city, "grade": grade, "route_no": route_no,
            "first_purchase": _jdate(first_key), "last_purchase": _jdate(last_key),
            "days_since": since, "invoices": invoices, "sales_rial": sales,
            "avg_invoice_rial": (sales / invoices) if invoices else None,
            "share": (sales / lost) if lost else 0,
        })
        v = by_visitor.setdefault(vcode or "", {"code": vcode, "name": vname, "customers": 0, "sales_rial": 0, "items": []})
        v["customers"] += 1
        v["sales_rial"] += sales
        v["items"].append({
            "rank": rank, "code": code, "name": cname, "branch": branch, "city": city, "grade": grade, "route_no": route_no,
            "days_since": since, "invoices": invoices, "sales_rial": sales,
        })
        b = by_branch.setdefault(branch or "", {"name": branch, "customers": 0, "sales_rial": 0})
        b["customers"] += 1
        b["sales_rial"] += sales
        if route_no:
            rt = by_route.setdefault(route_no, {"route_no": route_no, "customers": 0, "sales_rial": 0})
            rt["customers"] += 1
            rt["sales_rial"] += sales
    out = {
        "available": True, "days": days, "as_of": _jdate(latest), "window_start": _jdate(cutoff_key),
        "total_customers": total_customers, "active_customers": total_customers - len(inactive),
        "inactive_customers": len(inactive), "inactive_percent": (len(inactive) / total_customers) if total_customers else 0,
        "lost_sales_rial": lost, "items": items,
        "by_visitor": sorted(by_visitor.values(), key=lambda x: -x["sales_rial"]),
        "by_branch": sorted(by_branch.values(), key=lambda x: -x["sales_rial"]),
        "by_route": sorted(by_route.values(), key=lambda x: -x["sales_rial"]),
    }
    cache_set(ck, out)
    return out


@router.get("/api/inactive-customers")
def inactive_customers(
    request: Request,
    core: str = DEFAULT_CORE,
    days: int = Query(INACTIVE_DAYS, ge=7, le=365),
    limit: int = Query(500, ge=1, le=5000),
    offset: int = Query(0, ge=0),
    include_visitor_items: bool = False,
):
    rep = _inactive_report(request, core, days)
    if not rep.get("available"):
        return rep
    sliced, total_items, has_more = _paginate_list(rep["items"], limit, offset)
    visitors_out = rep["by_visitor"] if include_visitor_items else [
        {k: val for k, val in v.items() if k != "items"} for v in rep["by_visitor"]
    ]
    return {
        **rep,
        "items": sliced,
        "total_items": total_items,
        "limit": limit,
        "offset": offset,
        "has_more": has_more,
        "by_visitor": visitors_out,
    }


@router.get("/api/inactive-customers/export")
def inactive_customers_export(request: Request, core: str = DEFAULT_CORE, days: int = Query(INACTIVE_DAYS, ge=7, le=365)):
    j = _inactive_report(request, core, days)
    if not j["available"]:
        raise HTTPException(404, j["reason"])
    header = [
        "رتبه", "کد مشتری", "نام مشتری", "کد ویزیتور", "ویزیتور", "شعبه", "شهر", "گرید", "اولین خرید", "آخرین خرید",
        "روز بدون خرید", "تعداد فاکتور", "فروش قبلی (ریال)", "میانگین فاکتور (ریال)", "سهم از فروش از دست‌رفته (٪)",
    ]
    rows = [
        [
            i["rank"], i["code"], i["name"], i["visitor_code"], i["visitor"], i["branch"], i["city"], i["grade"],
            i["first_purchase"], i["last_purchase"], i["days_since"], i["invoices"], round(i["sales_rial"]),
            round(i["avg_invoice_rial"]) if i["avg_invoice_rial"] is not None else None, round(i["share"] * 100, 2),
        ]
        for i in j["items"]
    ]
    summary = [
        ["هسته", CORES[core] if core in CORES else core],
        ["بازه بدون خرید (روز)", j["days"]],
        ["آخرین تاریخ دادهٔ بارگذاری‌شده", j["as_of"]],
        ["شروع بازه", j["window_start"]],
        ["مشتریان دارای سابقهٔ خرید", j["total_customers"]],
        ["مشتریان فعال در بازه", j["active_customers"]],
        ["مشتریان غیرفعال", j["inactive_customers"]],
        ["درصد غیرفعال (٪)", round(j["inactive_percent"] * 100, 2)],
        ["فروش قبلی مشتریان غیرفعال (ریال)", round(j["lost_sales_rial"])],
        ["تعریف خرید", "ردیف فروش عادی با مبلغ مثبت؛ پروموشن و مرجوعی خرید حساب نمی‌شود"],
    ]
    body = _xlsx.build_xlsx([
        ("مشتریان غیرفعال", header, rows, [7, 14, 30, 12, 22, 18, 14, 10, 13, 13, 12, 11, 20, 20, 16]),
        ("خلاصه", ["شاخص", "مقدار"], summary, [40, 60]),
    ])
    stamp = (j["as_of"] or "").replace("/", "-")
    return Response(
        body,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="inactive-customers-{core}-{stamp}.xlsx"'},
    )


def _potential_report(request: Request, core: str, days: int, lapse_days: int, max_invoices: int) -> dict:
    """Two groups of customers from paid sales, measured against the same window as the inactive report.

    lapsed: last purchase before the window, but no earlier than `lapse_days` before the window starts (recoverable).
    low_frequency: bought inside the window on at most `max_invoices` invoices.
    """
    name = _core(core)
    ck = cache_key("potential_customers", request, core, extra=(days, lapse_days, max_invoices))
    if (cached := cache_get(ck)) is not None:
        return cached
    dim, dargs = _dims(request)
    con = _con()
    try:
        l_scope, l_args = rbac.scope_clause()
        latest = con.execute(
            f"SELECT MAX(jdate_key) FROM fact_sales WHERE core=? AND jdate_key IS NOT NULL{l_scope}",
            [name, *l_args],
        ).fetchone()[0]
        if latest is None:
            return {"available": False, "days": days, "reason": "داده‌ای برای این هسته بارگذاری نشده است."}
        latest_g = jalali_to_gregorian(*_jtuple(latest))
        cutoff_key = _key_of(latest_g - timedelta(days=days - 1))
        lapse_key = _key_of(latest_g - timedelta(days=days - 1 + lapse_days))
        rows = con.execute(
            f"""WITH paid AS (
                    SELECT customer_code, customer_name, visitor_code, visitor, branch, city_name, grade, invoice_code,
                           jdate_key, rial_vat,
                           ROW_NUMBER() OVER (PARTITION BY customer_code ORDER BY jdate_key DESC, invoice_code DESC) AS rn
                    FROM fact_sales
                    WHERE core=? AND {SALES_ONLY} AND rial_vat > 0 AND customer_code IS NOT NULL
                          AND jdate_key IS NOT NULL{dim}),
                agg AS (
                    SELECT customer_code, SUM(rial_vat) AS sales, COUNT(DISTINCT invoice_code) AS invoices,
                           MIN(jdate_key) AS first_key, MAX(jdate_key) AS last_key,
                           COALESCE(SUM(rial_vat) FILTER (WHERE jdate_key >= ?), 0) AS win_sales,
                           COUNT(DISTINCT invoice_code) FILTER (WHERE jdate_key >= ?) AS win_invoices
                    FROM paid GROUP BY 1)
                SELECT a.customer_code, p.customer_name, p.visitor_code, p.visitor, p.branch, p.city_name, p.grade,
                       a.sales, a.invoices, a.first_key, a.last_key, a.win_sales, a.win_invoices
                FROM agg a JOIN paid p ON p.customer_code = a.customer_code AND p.rn = 1
                ORDER BY a.sales DESC, a.customer_code""",
            [name, *dargs, cutoff_key, cutoff_key],
        ).fetchall()
        route_map = _customer_routes(con, core)
    finally:
        con.close()
    lapsed = [r for r in rows if lapse_key <= r[10] < cutoff_key]
    low = [r for r in rows if 1 <= r[12] <= max_invoices]

    def item(rank: int, r: tuple) -> dict:
        code, cname, vcode, vname, branch, city, grade, sales, invoices, first_key, last_key, win_sales, win_invoices = r
        return {
            "rank": rank, "code": code, "name": cname, "visitor_code": vcode, "visitor": vname, "branch": branch,
            "city": city, "grade": grade, "route_no": route_map.get(code),
            "first_purchase": _jdate(first_key), "last_purchase": _jdate(last_key),
            "days_since": (latest_g - jalali_to_gregorian(*_jtuple(last_key))).days, "invoices": invoices,
            "sales_rial": sales, "window_invoices": win_invoices, "window_sales_rial": win_sales,
            "avg_invoice_rial": (sales / invoices) if invoices else None,
        }

    lapsed_items = [item(i, r) for i, r in enumerate(lapsed, 1)]
    low_items = [item(i, r) for i, r in enumerate(low, 1)]
    out = {
        "available": True, "days": days, "lapse_days": lapse_days, "max_invoices": max_invoices,
        "as_of": _jdate(latest), "window_start": _jdate(cutoff_key), "lapse_start": _jdate(lapse_key),
        "total_customers": len(rows),
        "lapsed": {"count": len(lapsed_items), "sales_rial": sum(i["sales_rial"] for i in lapsed_items), "items": lapsed_items},
        "low_frequency": {"count": len(low_items), "sales_rial": sum(i["window_sales_rial"] for i in low_items), "items": low_items},
    }
    cache_set(ck, out)
    return out


@router.get("/api/potential-customers")
def potential_customers(
    request: Request,
    core: str = DEFAULT_CORE,
    days: int = Query(INACTIVE_DAYS, ge=7, le=365),
    lapse_days: int = Query(POTENTIAL_LAPSE_DAYS, ge=30, le=365),
    max_invoices: int = Query(POTENTIAL_MAX_INVOICES, ge=1, le=10),
    limit: int = Query(500, ge=1, le=5000),
    offset: int = Query(0, ge=0),
):
    rep = _potential_report(request, core, days, lapse_days, max_invoices)
    if not rep.get("available"):
        return rep
    lapsed_slice, lapsed_total, lapsed_more = _paginate_list(rep["lapsed"]["items"], limit, offset)
    low_slice, low_total, low_more = _paginate_list(rep["low_frequency"]["items"], limit, offset)
    return {
        **rep,
        "limit": limit,
        "offset": offset,
        "lapsed": {**rep["lapsed"], "items": lapsed_slice, "total_items": lapsed_total, "has_more": lapsed_more},
        "low_frequency": {**rep["low_frequency"], "items": low_slice, "total_items": low_total, "has_more": low_more},
    }
