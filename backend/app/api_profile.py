"""Dimension and individual customer profile endpoints."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request

from . import rbac, returns as _returns
from .config import DEFAULT_CORE, PROMO_KALA_SOURCES
from .jalali import days_in_jalali_month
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
    excluded_branch_office_sql,
)

router = APIRouter()

PROFILE_BY = {"branch": "branch", "brand": "brand", "group": "group_name", "product": "product_name"}
PROFILE_SPLITS = {"branch": "branch", "brand": "brand", "group": "group_name", "grade": "grade",
                  "region": "region"}


@router.get("/api/profile/{by}/{key:path}")
def dimension_profile(by: str, key: str, request: Request, core: str = DEFAULT_CORE, start: str | None = None,
                      end: str | None = None, office: str | None = None):
    """Performance profile of one branch / brand / line / product (the dimension itself is never filtered twice)."""
    if by not in PROFILE_BY:
        raise HTTPException(400, "بعد گزارش نامعتبر است")
    col = PROFILE_BY[by]
    name = _core(core)
    selected_office = (office or "").strip() or None if by == "branch" else None
    ck = cache_key("dimension_profile", request, core, extra=(by, key, start or "", end or "", selected_office or ""))
    if (cached := cache_get(ck)) is not None:
        return cached
    rng, args = _range(start, end)
    skip_dims = ("branch", "office") if by == "branch" else (by,)
    dim_no_office, dargs_no_office = _dims(request, skip=skip_dims)
    if selected_office:
        if selected_office == "بدون دفتر":
            office_sql, office_args = " AND (account_class IS NULL OR account_class = '')", []
        else:
            office_sql, office_args = " AND account_class = ?", [selected_office]
    else:
        office_sql, office_args = "", []
    base = f"core=? AND {col}=?{rng}{dim_no_office}{office_sql}"
    bargs = [name, key, *args, *dargs_no_office, *office_args]
    scope, sargs = rbac.scope_clause()
    con = _con()
    try:
        if not con.execute(f"SELECT COUNT(*) FROM fact_sales WHERE core=? AND {col}=?{scope}",
                           [name, key, *sargs]).fetchone()[0]:
            raise HTTPException(404, "مورد یافت نشد")
        last = con.execute(f"SELECT MAX(jdate_key) FROM fact_sales WHERE core=?{scope}", [name, *sargs]).fetchone()[0]
        row = con.execute(
            f"""SELECT {METRICS_SQL},
                       COALESCE(SUM(rial_vat) FILTER (WHERE {SALES_ONLY}), 0),
                       COUNT(DISTINCT invoice_code) FILTER (WHERE {SALES_ONLY}),
                       COUNT(DISTINCT customer_code) FILTER (WHERE {SALES_ONLY}),
                       COUNT(DISTINCT jdate_key) FILTER (WHERE {SALES_ONLY}),
                       MIN(jdate_key) FILTER (WHERE {SALES_ONLY}), MAX(jdate_key) FILTER (WHERE {SALES_ONLY}),
                       COUNT(*) FILTER (WHERE {SALES_ONLY} AND invoice_code IS NOT NULL),
                       COALESCE(SUM(qty) FILTER (WHERE {SALES_ONLY}), 0)
                FROM fact_sales WHERE {base}""", [*PROMO_KALA_SOURCES, *bargs]).fetchone()
        total_sales, total_cartons = con.execute(
            f"SELECT COALESCE(SUM(rial_vat), 0), COALESCE(SUM(qty), 0) FROM fact_sales WHERE core=? AND {SALES_ONLY}{rng}{dim_no_office}",
            [name, *args, *dargs_no_office]).fetchone()
        months = con.execute(
            f"""SELECT year_month, {METRICS_SQL}, COALESCE(SUM(rial_vat) FILTER (WHERE {SALES_ONLY}), 0),
                       COALESCE(SUM(qty) FILTER (WHERE {SALES_ONLY}), 0)
                FROM fact_sales WHERE core=? AND {col}=? AND year_month IS NOT NULL{dim_no_office}{office_sql} GROUP BY 1 ORDER BY 1""",
            [*PROMO_KALA_SOURCES, name, key, *dargs_no_office, *office_args]).fetchall()
        days = con.execute(
            f"""SELECT jdate_key, SUM(rial_vat), COUNT(DISTINCT customer_code), COALESCE(SUM(qty), 0) FROM fact_sales
                WHERE {base} AND {SALES_ONLY} AND jdate_key IS NOT NULL GROUP BY 1 ORDER BY 1""", bargs).fetchall()
        splits = {}
        for sk, scol in PROFILE_SPLITS.items():
            if sk == by:
                continue
            splits[sk] = [{"name": n, "sales_rial": v, "sum_qty": q or 0} for n, v, q in con.execute(
                f"""SELECT {scol}, SUM(rial_vat), COALESCE(SUM(qty), 0) FROM fact_sales WHERE {base} AND {SALES_ONLY} AND {scol} IS NOT NULL
                    GROUP BY 1 HAVING SUM(rial_vat) > 0 ORDER BY 2 DESC LIMIT 30""", bargs).fetchall()]
        products = [] if by == "product" else con.execute(
            f"""SELECT product_name, SUM(rial_vat), SUM(qty) FROM fact_sales
                WHERE {base} AND {SALES_ONLY} AND product_name IS NOT NULL
                GROUP BY 1 HAVING SUM(rial_vat) > 0 ORDER BY 2 DESC LIMIT 15""", bargs).fetchall()
        customers = con.execute(
            f"""SELECT customer_code, ANY_VALUE(customer_name), SUM(rial_vat), COUNT(DISTINCT invoice_code), COALESCE(SUM(qty), 0)
                FROM fact_sales WHERE {base} AND {SALES_ONLY} AND customer_code IS NOT NULL
                GROUP BY 1 HAVING SUM(rial_vat) > 0 ORDER BY 3 DESC LIMIT 20""", bargs).fetchall()
        if by == "branch" and selected_office:
            branch_args = [name, key, *args, *dargs_no_office]
            visitors = con.execute(
                f"""WITH vis_off AS (
                        SELECT visitor_code,
                               COALESCE(NULLIF(account_class, ''), 'بدون دفتر') AS off,
                               SUM(rial_vat) AS s
                        FROM fact_sales
                        WHERE core=? AND branch=?{rng}{dim_no_office} AND {SALES_ONLY} AND visitor_code IS NOT NULL
                        GROUP BY 1, 2
                    ),
                    vis_primary AS (
                        SELECT visitor_code
                        FROM vis_off
                        GROUP BY 1
                        HAVING ARG_MAX(off, s) = ?
                    )
                    SELECT visitor_code, MODE(visitor), SUM(rial_vat), COUNT(DISTINCT customer_code), COALESCE(SUM(qty), 0)
                    FROM fact_sales
                    WHERE {base} AND {SALES_ONLY} AND visitor_code IS NOT NULL
                      AND visitor_code IN (SELECT visitor_code FROM vis_primary)
                    GROUP BY 1 HAVING SUM(rial_vat) > 0 ORDER BY 3 DESC LIMIT 15""",
                [*branch_args, selected_office, *bargs],
            ).fetchall()
            if not visitors:
                visitors = con.execute(
                    f"""SELECT visitor_code, MODE(visitor), SUM(rial_vat), COUNT(DISTINCT customer_code), COALESCE(SUM(qty), 0)
                        FROM fact_sales WHERE {base} AND {SALES_ONLY} AND visitor_code IS NOT NULL
                        GROUP BY 1 HAVING SUM(rial_vat) > 0 ORDER BY 3 DESC LIMIT 15""",
                    bargs,
                ).fetchall()
        else:
            visitors = con.execute(
                f"""SELECT visitor_code, MODE(visitor), SUM(rial_vat), COUNT(DISTINCT customer_code), COALESCE(SUM(qty), 0)
                    FROM fact_sales WHERE {base} AND {SALES_ONLY} AND visitor_code IS NOT NULL
                    GROUP BY 1 HAVING SUM(rial_vat) > 0 ORDER BY 3 DESC LIMIT 15""",
                bargs,
            ).fetchall()
        branch_total_sales, branch_total_cartons = 0, 0
        offices_rows = []
        supervisor_rows = []
        if by == "branch":
            branch_total_sales, branch_total_cartons = con.execute(
                f"SELECT COALESCE(SUM(rial_vat), 0), COALESCE(SUM(qty), 0) FROM fact_sales WHERE core=? AND branch=? AND {SALES_ONLY}{rng}{dim_no_office}",
                [name, key, *args, *dargs_no_office],
            ).fetchone()
            ex_office_sql, ex_office_args = excluded_branch_office_sql()
            offices_rows = con.execute(
                f"""SELECT COALESCE(NULLIF(account_class, ''), 'بدون دفتر') AS off,
                           {METRICS_SQL},
                           COALESCE(SUM(rial_vat) FILTER (WHERE {SALES_ONLY}), 0) AS sales_rial,
                           COALESCE(SUM(qty) FILTER (WHERE {SALES_ONLY}), 0) AS sales_cartons
                    FROM fact_sales
                    WHERE core=? AND branch=?{rng}{dim_no_office}{ex_office_sql}
                    GROUP BY 1
                    ORDER BY sales_rial DESC""",
                [*PROMO_KALA_SOURCES, name, key, *args, *dargs_no_office, *ex_office_args],
            ).fetchall()
            if selected_office:
                branch_args = [name, key, *args, *dargs_no_office]
                supervisor_rows = con.execute(
                    f"""WITH sup_off AS (
                            SELECT supervisor,
                                   COALESCE(NULLIF(account_class, ''), 'بدون دفتر') AS off,
                                   SUM(rial_vat) AS s
                            FROM fact_sales
                            WHERE core=? AND branch=?{rng}{dim_no_office} AND {SALES_ONLY} AND supervisor IS NOT NULL AND supervisor <> ''
                            GROUP BY 1, 2
                        ),
                        sup_primary AS (
                            SELECT supervisor
                            FROM sup_off
                            GROUP BY 1
                            HAVING ARG_MAX(off, s) = ?
                        )
                        SELECT supervisor, SUM(rial_vat), COUNT(DISTINCT customer_code), COUNT(DISTINCT visitor_code), COALESCE(SUM(qty), 0)
                        FROM fact_sales
                        WHERE {base} AND {SALES_ONLY} AND supervisor IS NOT NULL AND supervisor <> ''
                          AND supervisor IN (SELECT supervisor FROM sup_primary)
                        GROUP BY 1 HAVING SUM(rial_vat) > 0 ORDER BY 2 DESC LIMIT 20""",
                    [*branch_args, selected_office, *bargs],
                ).fetchall()
                if not supervisor_rows:
                    office_sales = row[9] or 0
                    min_share_sales = office_sales * 0.05 if office_sales > 0 else 0
                    supervisor_rows = con.execute(
                        f"""SELECT supervisor, SUM(rial_vat), COUNT(DISTINCT customer_code), COUNT(DISTINCT visitor_code), COALESCE(SUM(qty), 0)
                            FROM fact_sales
                            WHERE {base} AND {SALES_ONLY} AND supervisor IS NOT NULL AND supervisor <> ''
                            GROUP BY 1 HAVING SUM(rial_vat) > ? ORDER BY 2 DESC LIMIT 20""",
                        [*bargs, min_share_sales],
                    ).fetchall()
            else:
                supervisor_rows = con.execute(
                    f"""SELECT supervisor, SUM(rial_vat), COUNT(DISTINCT customer_code), COUNT(DISTINCT visitor_code), COALESCE(SUM(qty), 0)
                        FROM fact_sales
                        WHERE {base} AND {SALES_ONLY} AND supervisor IS NOT NULL AND supervisor <> ''
                        GROUP BY 1 HAVING SUM(rial_vat) > 0 ORDER BY 2 DESC LIMIT 20""",
                    bargs,
                ).fetchall()
    finally:
        con.close()
    m = _metrics(row[:9])
    sales, invoices, buyers, active_days, first, last_sale, lines, sales_cartons = row[9:]
    month_end = lambda ym: int(ym) * 100 + days_in_jalali_month(int(ym) // 100, int(ym) % 100)
    offices_list = [
        {
            "office": r[0],
            **_metrics(r[1:10]),
            "sales_rial": r[10],
            "sales_cartons": r[11] or 0,
            "share": (r[10] / branch_total_sales) if branch_total_sales > 0 and r[10] > 0 else 0,
        }
        for r in offices_rows
    ]
    supervisors_list = [
        {"name": n, "sales_rial": s, "customers": u, "visitors": v, "sum_qty": q or 0}
        for n, s, u, v, q in supervisor_rows
    ]
    if by == "branch":
        if selected_office:
            branch_share = (sales / branch_total_sales) if branch_total_sales > 0 and sales > 0 else 0
            branch_carton_share = (sales_cartons / branch_total_cartons) if branch_total_cartons > 0 and sales_cartons > 0 else 0
        else:
            branch_share = 1.0 if sales > 0 else 0
            branch_carton_share = 1.0 if sales_cartons > 0 else 0
    else:
        branch_share = 0
        branch_carton_share = 0
    m.update(
        by=by, key=key, selected_office=selected_office,
        offices=offices_list, office_count=len(offices_list),
        branch_share=branch_share, branch_carton_share=branch_carton_share,
        supervisors=supervisors_list,
        sales_rial=sales, sales_cartons=sales_cartons, sales_invoices=invoices, buying_customers=buyers, active_days=active_days,
        sales_lines=lines, avg_lines_per_invoice=(lines / invoices) if invoices else None,
        first_sale=_jdate(first), last_sale=_jdate(last_sale), core_last_date=_jdate(last),
        share=(sales / total_sales) if total_sales > 0 and sales > 0 else 0,
        carton_share=(sales_cartons / total_cartons) if total_cartons > 0 and sales_cartons > 0 else 0,
        avg_invoice_rial=(sales / invoices) if invoices else None,
        avg_invoice_cartons=(sales_cartons / invoices) if invoices else None,
        avg_customer_rial=(sales / buyers) if buyers else None,
        avg_customer_cartons=(sales_cartons / buyers) if buyers else None,
        return_percent=(-m["returns_rial"] / sales) if sales and m["returns_rial"] else 0,
        discount_percent=(m["promison_rial"] / sales) if sales else 0,
        months=[{**_metrics(r[1:10]), "year_month": r[0], "sales_rial": r[10], "sales_cartons": r[11] or 0, "complete": month_end(r[0]) <= (last or 0)}
                for r in months],
        days=[{"date": _jdate(k), "sales_rial": s or 0, "customers": c, "sum_qty": q or 0} for k, s, c, q in days],
        products=[{"name": n, "sales_rial": s, "qty": q} for n, s, q in products],
        customers=[{"code": c, "name": n, "sales_rial": s, "invoices": i, "sum_qty": q or 0} for c, n, s, i, q in customers],
        visitors=[{"code": c, "name": n, "sales_rial": s, "customers": u, "sum_qty": q or 0} for c, n, s, u, q in visitors],
        **{f"split_{k}": v for k, v in splits.items()})
    cache_set(ck, m)
    return m


@router.get("/api/customer/{code}")
def customer_profile(code: str, request: Request, core: str = DEFAULT_CORE):
    name = _core(core)
    ck = cache_key("customer_profile", request, core, extra=(code,))
    if (cached := cache_get(ck)) is not None:
        return cached
    scope, sargs = rbac.scope_clause()
    con = _con()
    try:
        head = con.execute(
            f"""SELECT ANY_VALUE(customer_name), ANY_VALUE(branch), ANY_VALUE(sales_point_name), ANY_VALUE(grade),
                      ANY_VALUE(visitor), ANY_VALUE(region), ANY_VALUE(city_name), MAX(jdate_key)
               FROM fact_sales WHERE core=? AND customer_code=?{scope}""", [name, code, *sargs]).fetchone()
        if head is None or head[0] is None and head[7] is None:
            raise HTTPException(404, "مشتری یافت نشد")
        months = con.execute(
            f"""SELECT year_month, SUM(rial_vat) FILTER (WHERE {SALES_ONLY}), COUNT(DISTINCT invoice_code),
                       COALESCE(SUM(total_discount),0)+COALESCE(SUM(discount),0)
                FROM fact_sales WHERE core=? AND customer_code=? AND year_month IS NOT NULL{scope}
                GROUP BY 1 ORDER BY 1""", [name, code, *sargs]).fetchall()
        products = con.execute(
            f"""SELECT product_name, SUM(rial_vat), SUM(qty) FROM fact_sales
                WHERE core=? AND customer_code=? AND {SALES_ONLY}{scope} GROUP BY 1 ORDER BY 2 DESC LIMIT 15""",
            [name, code, *sargs]).fetchall()
        brands = con.execute(
            f"""SELECT brand, SUM(rial_vat) FROM fact_sales WHERE core=? AND customer_code=? AND {SALES_ONLY}
                AND brand IS NOT NULL{scope} GROUP BY 1 ORDER BY 2 DESC""", [name, code, *sargs]).fetchall()
        dispatch_returns = _returns.customer_returns(con, name, code, reason=request.query_params.get("reason") or None)
    finally:
        con.close()
    last = head[7]
    res = {
        "code": code, "name": head[0], "branch": head[1], "sales_point": head[2], "grade": head[3], "visitor": head[4],
        "region": head[5], "city": head[6],
        "last_purchase": f"{last // 10000}/{last // 100 % 100:02d}/{last % 100:02d}" if last else None,
        "months": [{"year_month": m, "sales_rial": s or 0, "invoices": i, "discount_rial": d} for m, s, i, d in months],
        "products": [{"name": n, "sales_rial": s, "qty": q} for n, s, q in products],
        "brands": [{"name": n, "sales_rial": s} for n, s in brands],
        "dispatch_returns": dispatch_returns,
    }
    cache_set(ck, res)
    return res
