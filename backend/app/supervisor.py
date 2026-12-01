"""Supervisor profiles (سرپرست فروش / سرپرست ترید) — analytical reports per supervisor.

Sales supervisors are grouped on `fact_sales.supervisor` (visitor-level sales data).
Trade supervisors come from the VIP roster (`dim_vip_customer.trade_supervisor`).
"""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request

from . import rbac
from .config import DEFAULT_CORE, PROMO_KALA_SOURCES
from .queries import METRICS_SQL, metrics_dict
from .query_helpers import _con, _core, _dims, _range, SALES_ONLY
from .returns import visitor_returns

router = APIRouter(prefix="/api/supervisor", tags=["supervisor"])

VIS_SUP_SALES = f"({SALES_ONLY} AND (guild IS NULL OR guild <> 'خرید پرسنلی'))"


def _jdate(key) -> str | None:
    if not key:
        return None
    k = int(key)
    return f"{k // 10000}/{k // 100 % 100:02d}/{k % 100:02d}"


@router.get("/list")
def supervisors(request: Request, core: str = DEFAULT_CORE, start: str | None = None, end: str | None = None):
    """Supervisor list ranked by net visitor sales, with the analytics shown on the profile index."""
    name = _core(core)
    rng, args = _range(start, end)
    dim, dargs = _dims(request)
    scope, sargs = rbac.scope_clause()
    con = _con()
    try:
        rows = con.execute(
            f"""SELECT supervisor, MODE(visitor) AS visitor, COUNT(DISTINCT visitor_code),
                       COUNT(DISTINCT branch), {METRICS_SQL},
                       COUNT(DISTINCT invoice_code) FILTER (WHERE {VIS_SUP_SALES}),
                       COUNT(DISTINCT customer_code) FILTER (WHERE {VIS_SUP_SALES}),
                       COALESCE(SUM(qty) FILTER (WHERE {VIS_SUP_SALES}), 0),
                       MAX(jdate_key) FILTER (WHERE {VIS_SUP_SALES}), MIN(jdate_key) FILTER (WHERE {VIS_SUP_SALES}),
                       COALESCE(SUM(rial_vat) FILTER (WHERE {VIS_SUP_SALES}), 0)
                FROM fact_sales WHERE core=? AND supervisor IS NOT NULL{rng}{dim}{scope}
                GROUP BY 1""",
            [*PROMO_KALA_SOURCES, name, *args, *dargs, *sargs]).fetchall()
        total = sum(r[18] for r in rows if r[18] > 0)
    finally:
        con.close()
    out = []
    for rank, r in enumerate(rows, 1):
        m = metrics_dict(r[4:13])
        sales = r[18]
        m.update(rank=rank, name=r[0], visitor_name=r[1], visitor_count=r[2], branch_count=r[3],
                 sales_rial=sales, invoices=r[13], buying_customers=r[14], sum_qty=r[15],
                 last_sale=_jdate(r[16]), first_sale=_jdate(r[17]),
                 share=(sales / total) if total and sales > 0 else 0,
                 return_percent=(-m["returns_rial"] / sales) if sales and m["returns_rial"] else 0)
        out.append(m)
    out.sort(key=lambda x: -x["sales_rial"])
    for i, x in enumerate(out, 1):
        x["rank"] = i
    return {"supervisors": out}


@router.get("/{kind}/{name}")
def supervisor_profile(kind: str, name: str, request: Request, core: str = DEFAULT_CORE,
                      start: str | None = None, end: str | None = None):
    """One supervisor's full analytical profile. kind: `sales` (فروش) or `vip` (ترید از لیست VIP)."""
    if kind not in ("sales", "vip"):
        raise HTTPException(400, "نوع سرپرست نامعتبر است")
    core_name = _core(core)
    rng, args = _range(start, end)
    scope, sargs = rbac.scope_clause()
    con = _con()
    try:
        if kind == "vip":
            if not con.execute("SELECT 1 FROM information_schema.tables WHERE table_name='dim_vip_customer'").fetchone():
                raise HTTPException(404, "فهرست VIP بارگذاری نشده است")
            vip_sql, vip_args = " AND trade_supervisor=?", [name]
            base_col = "customer_code"
        else:
            vip_sql, vip_args = "", []
            base_col = "supervisor"

        if not con.execute(
            f"SELECT COUNT(*) FROM fact_sales WHERE core=? AND {base_col}=?{rng}{scope}",
            [core_name, name, *args, *sargs]).fetchone()[0]:
            raise HTTPException(404, "سرپرست یافت نشد")

        base = f"core=? AND {base_col}=?{rng}{scope}"
        bargs = [core_name, name, *args, *sargs]
        vis_base = base + (" AND " + vip_sql.lstrip(" AND ") if vip_sql else "")
        vis_args = bargs + vip_args

        row = con.execute(
            f"""SELECT {METRICS_SQL},
                       COALESCE(SUM(rial_vat) FILTER (WHERE {VIS_SUP_SALES}), 0),
                       COUNT(DISTINCT invoice_code) FILTER (WHERE {VIS_SUP_SALES}),
                       COUNT(DISTINCT customer_code) FILTER (WHERE {VIS_SUP_SALES}),
                       COUNT(DISTINCT jdate_key) FILTER (WHERE {VIS_SUP_SALES}),
                       MIN(jdate_key) FILTER (WHERE {VIS_SUP_SALES}), MAX(jdate_key) FILTER (WHERE {VIS_SUP_SALES}),
                       COUNT(DISTINCT visitor_code) FILTER (WHERE {VIS_SUP_SALES}),
                       COALESCE(SUM(qty) FILTER (WHERE {VIS_SUP_SALES}), 0)
                FROM fact_sales WHERE {vis_base}""",
            [*PROMO_KALA_SOURCES, *vis_args]).fetchone()
        months = con.execute(
            f"""SELECT year_month, SUM(rial_vat), COUNT(DISTINCT invoice_code), COUNT(DISTINCT customer_code),
                       COALESCE(SUM(qty) FILTER (WHERE {VIS_SUP_SALES}), 0)
                FROM fact_sales WHERE {vis_base} AND {VIS_SUP_SALES} AND year_month IS NOT NULL{scope}
                GROUP BY 1 ORDER BY 1""", vis_args).fetchall()
        days = con.execute(
            f"""SELECT jdate_key, SUM(rial_vat), COUNT(DISTINCT customer_code),
                       COALESCE(SUM(qty) FILTER (WHERE {VIS_SUP_SALES}), 0)
                FROM fact_sales WHERE {vis_base} AND {VIS_SUP_SALES} AND jdate_key IS NOT NULL{scope}
                GROUP BY 1 ORDER BY 1""", vis_args).fetchall()
        visitors = con.execute(
            f"""SELECT visitor_code, ANY_VALUE(visitor), COUNT(DISTINCT invoice_code),
                       COUNT(DISTINCT customer_code), SUM(rial_vat), COALESCE(SUM(qty) FILTER (WHERE {VIS_SUP_SALES}), 0),
                       MAX(jdate_key) FILTER (WHERE {VIS_SUP_SALES})
                FROM fact_sales WHERE {vis_base} AND {VIS_SUP_SALES}
                GROUP BY 1 ORDER BY 5 DESC LIMIT 60""", vis_args).fetchall()
        branches = [{"name": n, "sales_rial": v} for n, v in con.execute(
            f"""SELECT branch, SUM(rial_vat) FROM fact_sales WHERE {vis_base} AND {VIS_SUP_SALES} AND branch IS NOT NULL
                GROUP BY 1 HAVING SUM(rial_vat) > 0 ORDER BY 2 DESC LIMIT 30""", vis_args).fetchall()]
        brands = [{"name": n, "sales_rial": v} for n, v in con.execute(
            f"""SELECT brand, SUM(rial_vat) FROM fact_sales WHERE {vis_base} AND {VIS_SUP_SALES} AND brand IS NOT NULL
                GROUP BY 1 HAVING SUM(rial_vat) > 0 ORDER BY 2 DESC LIMIT 30""", vis_args).fetchall()]
        grades = [{"name": n, "sales_rial": v} for n, v in con.execute(
            f"""SELECT grade, SUM(rial_vat) FROM fact_sales WHERE {vis_base} AND {VIS_SUP_SALES} AND grade IS NOT NULL
                GROUP BY 1 HAVING SUM(rial_vat) > 0 ORDER BY 2 DESC LIMIT 30""", vis_args).fetchall()]
        products = con.execute(
            f"""SELECT product_name, SUM(rial_vat), SUM(qty) FROM fact_sales
                WHERE {vis_base} AND {VIS_SUP_SALES} AND product_name IS NOT NULL
                GROUP BY 1 HAVING SUM(rial_vat) > 0 ORDER BY 2 DESC LIMIT 15""", vis_args).fetchall()
        customers = con.execute(
            f"""SELECT customer_code, ANY_VALUE(customer_name), SUM(rial_vat), COUNT(DISTINCT invoice_code), MAX(jdate_key)
                FROM fact_sales WHERE {vis_base} AND {VIS_SUP_SALES} AND customer_code IS NOT NULL
                GROUP BY 1 HAVING SUM(rial_vat) > 0 ORDER BY 3 DESC LIMIT 30""", vis_args).fetchall()
        # VIP scope (trade supervisors) overlaps with visitor sales via the roster's customer codes
        vip_summary = None
        if kind == "vip":
            vip_summary = con.execute(
                """SELECT COUNT(*), COALESCE(SUM(gross_rial), 0), COALESCE(SUM(net_rial), 0), COALESCE(SUM(return_rial), 0)
                   FROM (SELECT f.customer_code, SUM(CASE WHEN NOT f.is_return THEN f.rial_vat ELSE 0 END) AS gross_rial,
                                SUM(f.rial_vat) AS net_rial,
                                ABS(SUM(CASE WHEN f.is_return THEN f.rial_vat ELSE 0 END)) AS return_rial
                         FROM fact_sales f JOIN dim_vip_customer v ON v.customer_code=f.customer_code
                         WHERE f.core=? AND NOT f.is_promo AND v.trade_supervisor=?{rng}{scope}
                         GROUP BY f.customer_code)""",
                [core_name, name, *args, *sargs]).fetchone()
        dispatch_returns = visitor_returns(con, core_name, name, start, end, None) if kind == "sales" else None
    finally:
        con.close()

    m = metrics_dict(row[:9])
    sales, invoices, buyers, active_days, first, last, visitor_count, qty = row[9:]
    m.update(
        kind=kind, name=name, sales_rial=sales, invoices=invoices, buying_customers=buyers,
        active_days=active_days, first_sale=_jdate(first), last_sale=_jdate(last),
        visitor_count=visitor_count, sum_qty=qty,
        avg_invoice_rial=(sales / invoices) if invoices else None,
        avg_customer_rial=(sales / buyers) if buyers else None,
        return_percent=(-m["returns_rial"] / sales) if sales and m["returns_rial"] else 0,
        months=[{"year_month": ym, "sales_rial": s or 0, "invoices": i, "customers": c, "sum_qty": q or 0}
                for ym, s, i, c, q in months],
        days=[{"date": _jdate(k), "sales_rial": s or 0, "customers": c, "sum_qty": q or 0}
              for k, s, c, q in days],
        visitors=[{"code": c, "name": n, "invoices": i, "customers": cu, "sales_rial": s or 0, "qty": q or 0,
                   "last_sale": _jdate(lk)} for c, n, i, cu, s, q, lk in visitors],
        branches=branches, brands=brands, grades=grades,
        products=[{"name": n, "sales_rial": s, "qty": q} for n, s, q in products],
        customers=[{"code": c, "name": n, "sales_rial": s, "invoices": i, "last_sale": _jdate(lk)}
                   for c, n, s, i, lk in customers],
        vip_summary=({"vips": int(vip_summary[0] or 0), "gross_rial": float(vip_summary[1] or 0),
                      "net_rial": float(vip_summary[2] or 0), "return_rial": float(vip_summary[3] or 0)}
                     if vip_summary else None),
        dispatch_returns=dispatch_returns)
    return m
