"""Visitor ranking and individual visitor profile endpoints (kg core only)."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request

from . import rbac, returns as _returns
from .config import DEFAULT_CORE, PROMO_KALA_SOURCES
from .queries import METRICS_SQL, metrics_dict as _metrics
from .query_helpers import (
    SALES_ONLY,
    _core,
    _dims,
    _jdate,
    _range,
    api_cache_get as cache_get,
    api_cache_set as cache_set,
    api_con as _con,
    cache_key,
    require_kg_core,
)

router = APIRouter()

PERSONNEL_GUILD = "خرید پرسنلی"
VISITOR_SALES = f"({SALES_ONLY} AND (guild IS NULL OR guild <> '{PERSONNEL_GUILD}'))"


@router.get("/api/visitors")
def visitors(request: Request, core: str = DEFAULT_CORE, start: str | None = None, end: str | None = None):
    name = _core(core)
    require_kg_core(core)
    ck = cache_key("visitors", request, core)
    if (cached := cache_get(ck)) is not None:
        return cached
    rng, args = _range(start, end)
    dim, dargs = _dims(request)
    con = _con()
    try:
        rows = con.execute(
            f"""SELECT visitor_code, MODE(visitor), COUNT(DISTINCT branch), {METRICS_SQL},
                       COALESCE(SUM(rial_vat) FILTER (WHERE {VISITOR_SALES}), 0), MAX(jdate_key),
                       COALESCE(SUM(rial_vat) FILTER (WHERE guild = '{PERSONNEL_GUILD}'), 0),
                       COUNT(*) FILTER (WHERE {VISITOR_SALES}),
                       COALESCE(SUM(rial_vat), 0),
                       COUNT(*) FILTER (WHERE {VISITOR_SALES} AND invoice_code IS NOT NULL),
                       COUNT(DISTINCT invoice_code) FILTER (WHERE {VISITOR_SALES} AND invoice_code IS NOT NULL),
                       COUNT(DISTINCT jdate_key) FILTER (WHERE {VISITOR_SALES} AND invoice_code IS NOT NULL AND jdate_key IS NOT NULL)
                FROM fact_sales WHERE core=? AND visitor_code IS NOT NULL{rng}{dim}
                GROUP BY 1 ORDER BY SUM(rial_vat) DESC""",
            [*PROMO_KALA_SOURCES, name, *args, *dargs]).fetchall()
    finally:
        con.close()
    regular_codes = {r[0] for r in rows if r[15] > 0}
    personnel_only = [r for r in rows if r[16] > 0 and r[0] not in regular_codes]
    personnel_visitors = len(personnel_only)
    personnel_rial = sum(r[14] for r in personnel_only)
    total_sales = sum(r[12] for r in rows if r[12] > 0)
    out = []
    for rank, r in enumerate(rows, 1):
        if r[0] not in regular_codes:   # personnel-only visitors: counted and summed, never ranked
            personnel_visitors += 0
            continue
        m = _metrics(r[3:12])
        sales_only = r[12]
        v_lines, v_invoices, v_active_days = int(r[17] or 0), int(r[18] or 0), int(r[19] or 0)
        m.update(rank=len(out) + 1, code=r[0], name=r[1], branch_count=r[2], sales_rial=sales_only,
                 sales_lines=v_lines, sales_invoices=v_invoices, active_days=v_active_days,
                 avg_lines_per_invoice=(v_lines / v_invoices) if v_invoices else None,
                 avg_daily_invoices=(v_invoices / v_active_days) if v_active_days else None,
                 share=(sales_only / total_sales) if total_sales and sales_only > 0 else 0,
                 return_percent=(-m["returns_rial"] / sales_only) if sales_only and m["returns_rial"] else 0,
                 discount_percent=(m["promison_rial"] / sales_only) if sales_only else 0,
                 last_sale=_jdate(r[13]))
        out.append(m)
    res = {"visitors": out, "personnel_visitors": personnel_visitors, "personnel_rial": personnel_rial}
    cache_set(ck, res)
    return res


@router.get("/api/visitor/{code}")
def visitor_profile(code: str, request: Request, core: str = DEFAULT_CORE, start: str | None = None,
                    end: str | None = None, day: str | None = None):
    name = _core(core)
    require_kg_core(core)
    ck = cache_key("visitor_profile", request, core, extra=(code, start or "", end or "", day or ""))
    if (cached := cache_get(ck)) is not None:
        return cached
    rng, args = _range(start, end)
    day_filter: int | tuple[int, int] | None = None
    if day:
        if "-" in day:
            parts = day.split("-")
            if len(parts) != 2 or not all(p.isdigit() and 1 <= int(p) <= 31 for p in parts):
                raise HTTPException(400, "بازه روز باید به شکل 01-15 باشد")
            d1, d2 = sorted((int(parts[0]), int(parts[1])))
            if d1 == d2:
                day_filter = d1
                rng += " AND (jdate_key % 100) = ?"
                args.append(d1)
            else:
                day_filter = (d1, d2)
                rng += " AND (jdate_key % 100) BETWEEN ? AND ?"
                args.extend([d1, d2])
        else:
            if not day.isdigit() or not 1 <= int(day) <= 31:
                raise HTTPException(400, "روز باید عددی بین ۰۱ تا ۳۱ باشد")
            day_filter = int(day)
            rng += " AND (jdate_key % 100) = ?"
            args.append(day_filter)
    dim, dargs = _dims(request)
    scope, sargs = rbac.scope_clause()
    con = _con()
    try:
        # Resolve visitor_code if code is passed as visitor name or code
        vrow = con.execute(
            f"SELECT visitor_code FROM fact_sales WHERE core=? AND (visitor_code=? OR visitor=?){scope} "
            f"AND visitor_code IS NOT NULL GROUP BY 1 ORDER BY COUNT(*) DESC LIMIT 1",
            [name, code, code, *sargs]
        ).fetchone()
        if not vrow or vrow[0] is None:
            raise HTTPException(404, "ویزیتور یافت نشد")
        code = str(vrow[0])
        base = f"core=? AND visitor_code=?{rng}{dim}"
        bargs = [name, code, *args, *dargs]
        names = [r[0] for r in con.execute(
            f"SELECT visitor FROM fact_sales WHERE core=? AND visitor_code=? AND visitor IS NOT NULL{scope} "
            "GROUP BY 1 ORDER BY COUNT(*) DESC", [name, code, *sargs]).fetchall()]
        if not con.execute(f"SELECT COUNT(*) FROM fact_sales WHERE core=? AND visitor_code=?{scope}",
                           [name, code, *sargs]).fetchone()[0]:
            raise HTTPException(404, "ویزیتور یافت نشد")
        all_branches = [r[0] for r in con.execute(
            f"SELECT branch FROM fact_sales WHERE core=? AND visitor_code=? AND branch IS NOT NULL{scope} "
            "GROUP BY 1 ORDER BY COUNT(*) DESC", [name, code, *sargs]).fetchall()]
        row = con.execute(
            f"""SELECT {METRICS_SQL},
                       COALESCE(SUM(rial_vat) FILTER (WHERE {VISITOR_SALES}), 0),
                       COUNT(DISTINCT invoice_code) FILTER (WHERE {VISITOR_SALES}),
                       COUNT(DISTINCT customer_code) FILTER (WHERE {VISITOR_SALES}),
                       COUNT(DISTINCT jdate_key) FILTER (WHERE {VISITOR_SALES}),
                       MIN(jdate_key) FILTER (WHERE {VISITOR_SALES}), MAX(jdate_key) FILTER (WHERE {VISITOR_SALES}),
                       COUNT(*) FILTER (WHERE {VISITOR_SALES} AND invoice_code IS NOT NULL)
                FROM fact_sales WHERE {base}""", [*PROMO_KALA_SOURCES, *bargs]).fetchone()
        peers = con.execute(
            f"""SELECT visitor_code, SUM(rial_vat) FROM fact_sales
                WHERE core=? AND {VISITOR_SALES} AND visitor_code IS NOT NULL{rng}{dim} GROUP BY 1""",
            [name, *args, *dargs]).fetchall()
        months = con.execute(
            f"""SELECT year_month, SUM(rial_vat), COUNT(DISTINCT invoice_code), COUNT(DISTINCT customer_code), COALESCE(SUM(qty), 0)
                FROM fact_sales WHERE core=? AND visitor_code=? AND {VISITOR_SALES} AND year_month IS NOT NULL{dim}
                GROUP BY 1 ORDER BY 1""", [name, code, *dargs]).fetchall()
        days = con.execute(
            f"""SELECT jdate_key, SUM(rial_vat), COUNT(DISTINCT customer_code), COALESCE(SUM(qty), 0) FROM fact_sales
                WHERE {base} AND {VISITOR_SALES} AND jdate_key IS NOT NULL GROUP BY 1 ORDER BY 1""", bargs).fetchall()
        splits = {}
        for key, col in (("branches", "branch"), ("brands", "brand"), ("grades", "grade"), ("sales_types", "sales_type")):
            splits[key] = [{"name": n, "sales_rial": v} for n, v in con.execute(
                f"""SELECT {col}, SUM(rial_vat) FROM fact_sales WHERE {base} AND {VISITOR_SALES} AND {col} IS NOT NULL
                    GROUP BY 1 HAVING SUM(rial_vat) > 0 ORDER BY 2 DESC LIMIT 30""", bargs).fetchall()]
        products = con.execute(
            f"""SELECT product_name, SUM(rial_vat), SUM(qty) FROM fact_sales
                WHERE {base} AND {VISITOR_SALES} AND product_name IS NOT NULL
                GROUP BY 1 HAVING SUM(rial_vat) > 0 ORDER BY 2 DESC LIMIT 15""", bargs).fetchall()
        customers = con.execute(
            f"""SELECT customer_code, ANY_VALUE(customer_name), SUM(rial_vat), COUNT(DISTINCT invoice_code)
                FROM fact_sales WHERE {base} AND {VISITOR_SALES} AND customer_code IS NOT NULL
                GROUP BY 1 HAVING SUM(rial_vat) > 0 ORDER BY 3 DESC LIMIT 20""", bargs).fetchall()
        total_subscriptions = con.execute(
            f"""SELECT COUNT(DISTINCT customer_code) FROM fact_sales
                WHERE core=? AND visitor_code=? AND {VISITOR_SALES} AND customer_code IS NOT NULL{dim}""",
            [name, code, *dargs]).fetchone()[0]
        new_subscriptions = con.execute(
            f"""WITH first_buy AS (
                    SELECT customer_code, MIN(jdate_key) AS first_day
                    FROM fact_sales
                    WHERE core=? AND customer_code IS NOT NULL AND {SALES_ONLY}
                    GROUP BY 1
                )
                SELECT COUNT(DISTINCT fact_sales.customer_code)
                FROM fact_sales
                JOIN first_buy fb ON fb.customer_code = fact_sales.customer_code AND fb.first_day = fact_sales.jdate_key
                WHERE {base} AND {VISITOR_SALES}""",
            [name, *bargs]).fetchone()[0]
        dispatch_returns = _returns.visitor_returns(con, name, code, start, end, request.query_params.get("reason") or None, day=day_filter)
    finally:
        con.close()
    m = _metrics(row[:9])
    sales, invoices, buyers, active_days, first, last, lines = row[9:]
    positives = [v for _, v in peers if v and v > 0]
    mine = next((v for c, v in peers if c == code), 0) or 0
    total_sales = sum(positives)
    m.update(
        code=code, name=names[0] if names else None, names=names, all_branches=all_branches,
        sales_rial=sales, sales_invoices=invoices, buying_customers=buyers, active_days=active_days,
        total_subscriptions=total_subscriptions, new_subscriptions=new_subscriptions,
        sales_lines=lines, avg_lines_per_invoice=(lines / invoices) if invoices else None,
        avg_daily_invoices=(invoices / active_days) if active_days else None,
        first_sale=_jdate(first), last_sale=_jdate(last),
        avg_invoice_rial=(sales / invoices) if invoices else None,
        avg_customer_rial=(sales / buyers) if buyers else None,
        avg_active_day_rial=(sales / active_days) if active_days else None,
        return_percent=(-m["returns_rial"] / sales) if sales and m["returns_rial"] else 0,
        discount_percent=(m["promison_rial"] / sales) if sales else 0,
        rank=(1 + sum(1 for v in positives if v > mine)) if mine > 0 else None, visitor_count=len(positives),
        share=(mine / total_sales) if total_sales and mine > 0 else 0,
        months=[{"year_month": ym, "sales_rial": s or 0, "invoices": i, "customers": c, "sum_qty": q or 0} for ym, s, i, c, q in months],
        days=[{"date": _jdate(k), "sales_rial": s or 0, "customers": c, "sum_qty": q or 0} for k, s, c, q in days],
        products=[{"name": n, "sales_rial": s, "qty": q} for n, s, q in products],
        customers=[{"code": c, "name": n, "sales_rial": s, "invoices": i} for c, n, s, i in customers],
        dispatch_returns=dispatch_returns,
        **splits)
    cache_set(ck, m)
    return m
