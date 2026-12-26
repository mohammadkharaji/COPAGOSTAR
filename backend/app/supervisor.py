"""Supervisor profiles.

Two kinds of supervisor:
- sales (سرپرست فروش): grouped on `fact_sales.supervisor` (visitor-level sales data).
- trade (سرپرست ترید): exists only in the VIP roster (`dim_vip_customer.trade_supervisor`),
  so every trade report is computed over that roster's customers, with the VIP menu's scope.
"""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request

from . import rbac
from .config import DEFAULT_CORE, PROMO_KALA_SOURCES
from .queries import METRICS_SQL, metrics_dict
from .query_helpers import (
    SALES_ONLY,
    _con,
    _core,
    _dims,
    _range,
    api_cache_get as cache_get,
    api_cache_set as cache_set,
    cache_key,
)
from .returns import supervisor_returns
from .vip import VIP_PRODUCT_GROUPS, _has_vip_table, _vip_scope_clause

router = APIRouter(prefix="/api/supervisor", tags=["supervisor"])

VIS = f"({SALES_ONLY} AND (guild IS NULL OR guild <> 'خرید پرسنلی'))"


def _jdate(key) -> str | None:
    if not key:
        return None
    k = int(key)
    return f"{k // 10000}/{k // 100 % 100:02d}/{k % 100:02d}"


def _f_range(rng: str) -> str:
    return rng.replace("jdate_key", "f.jdate_key")


def _vip_rollup(con, core_name: str, rng: str, rargs: list, group: str | None, where: str, wargs: list):
    """Roster-based totals on the VIP menu's definitions (not promo, date range only, roster scope)."""
    sel = f"v.{group}" if group else "1"
    grp = f"GROUP BY 1" if group else ""
    return con.execute(
        f"""SELECT {sel} AS grp,
                   COUNT(DISTINCT v.customer_code),
                   COUNT(DISTINCT CASE WHEN NOT f.is_return AND f.rial_vat > 0 THEN f.customer_code END),
                   COALESCE(SUM(CASE WHEN NOT f.is_return THEN f.rial_vat ELSE 0 END), 0),
                   COALESCE(ABS(SUM(CASE WHEN f.is_return THEN f.rial_vat ELSE 0 END)), 0),
                   COALESCE(SUM(f.rial_vat), 0),
                   COALESCE(SUM(CASE WHEN NOT f.is_return THEN f.qty ELSE 0 END), 0),
                   COALESCE(ABS(SUM(CASE WHEN f.is_return THEN f.qty ELSE 0 END)), 0),
                   COALESCE(SUM(f.qty), 0)
            FROM dim_vip_customer v
            LEFT JOIN fact_sales f ON f.customer_code = v.customer_code AND f.core = ? AND NOT f.is_promo{_f_range(rng)}
            WHERE {where} {grp}""",
        [core_name, *rargs, *wargs],
    ).fetchall()


@router.get("/list")
def supervisors(request: Request, core: str = DEFAULT_CORE, start: str | None = None, end: str | None = None):
    """Sales supervisors ranked by visitor sales (fact_sales)."""
    name = _core(core)
    ck = cache_key("supervisor_list", request, core, extra=(start or "", end or ""))
    if (cached := cache_get(ck)) is not None:
        return cached
    rng, args = _range(start, end)
    dim, dargs = _dims(request)
    scope, sargs = rbac.scope_clause()
    con = _con()
    try:
        rows = con.execute(
            f"""SELECT supervisor, MODE(visitor), COUNT(DISTINCT visitor_code), COUNT(DISTINCT branch), {METRICS_SQL},
                       COUNT(DISTINCT invoice_code) FILTER (WHERE {VIS}),
                       COUNT(DISTINCT customer_code) FILTER (WHERE {VIS}),
                       COALESCE(SUM(qty) FILTER (WHERE {VIS}), 0),
                       MAX(jdate_key) FILTER (WHERE {VIS}), MIN(jdate_key) FILTER (WHERE {VIS}),
                       COALESCE(SUM(rial_vat) FILTER (WHERE {VIS}), 0),
                       COUNT(*) FILTER (WHERE {VIS} AND invoice_code IS NOT NULL)
                FROM fact_sales WHERE core=? AND supervisor IS NOT NULL{rng}{dim}{scope}
                GROUP BY 1""",
            [*PROMO_KALA_SOURCES, name, *args, *dargs, *sargs]).fetchall()
        pv_rows = con.execute(
            f"""WITH pv AS (
                    SELECT supervisor, visitor_code,
                           COUNT(DISTINCT invoice_code) AS inv_cnt,
                           COUNT(DISTINCT jdate_key) AS active_days
                    FROM fact_sales
                    WHERE core=? AND supervisor IS NOT NULL AND {VIS}
                      AND invoice_code IS NOT NULL AND visitor_code IS NOT NULL AND jdate_key IS NOT NULL{rng}{dim}{scope}
                    GROUP BY 1, 2
                )
                SELECT supervisor, COALESCE(SUM(inv_cnt), 0), COALESCE(SUM(active_days), 0)
                FROM pv GROUP BY 1""",
            [name, *args, *dargs, *sargs],
        ).fetchall()
    finally:
        con.close()
    pv_map = {r[0]: (int(r[1] or 0), int(r[2] or 0)) for r in pv_rows}
    total = sum(r[18] for r in rows if r[18] > 0)
    out = []
    for r in rows:
        m = metrics_dict(r[4:13])
        sales = r[18]
        invoices = int(r[13] or 0)
        sales_lines = int(r[19] or 0)
        pv_inv, pv_days = pv_map.get(r[0], (0, 0))
        m.update(name=r[0], visitor_name=r[1], visitor_count=r[2], branch_count=r[3],
                 sales_rial=sales, invoices=invoices, buying_customers=r[14], sum_qty=r[15],
                 sales_lines=sales_lines,
                 avg_lines_per_invoice=(sales_lines / invoices) if invoices else None,
                 avg_daily_invoices=(pv_inv / pv_days) if pv_days else None,
                 last_sale=_jdate(r[16]), first_sale=_jdate(r[17]),
                 share=(sales / total) if total and sales > 0 else 0,
                 return_percent=(-m["returns_rial"] / sales) if sales and m["returns_rial"] else 0)
        out.append(m)
    out.sort(key=lambda x: -x["sales_rial"])
    for i, x in enumerate(out, 1):
        x["rank"] = i
    res = {"supervisors": out}
    cache_set(ck, res)
    return res


@router.get("/vip-list")
def trade_supervisors(request: Request, core: str = DEFAULT_CORE, start: str | None = None, end: str | None = None):
    """Trade supervisors from the VIP roster, ranked by net sales. Follows the VIP menu's scope and definitions."""
    name = _core(core)
    if core != "kg":
        return {"trade": []}
    ck = cache_key("supervisor_vip_list", request, core, extra=(start or "", end or ""))
    if (cached := cache_get(ck)) is not None:
        return cached
    rng, args = _range(start, end)
    con = _con()
    try:
        if not _has_vip_table(con):
            return {"trade": []}
        v_sql, v_args = _vip_scope_clause("v")
        rows = _vip_rollup(con, name, rng, args, "trade_supervisor", "v.trade_supervisor <> ''" + v_sql, v_args)
    finally:
        con.close()
    out = []
    for g, vips, buying, gross, ret, net, gq, rq, nq in rows:
        out.append({"name": g, "total_vips": vips, "buying_vips": buying,
                    "coverage_pct": (buying / vips * 100) if vips else 0,
                    "gross_rial": float(gross), "return_rial": float(ret), "net_rial": float(net),
                    "gross_qty": float(gq), "return_qty": float(rq), "net_qty": float(nq),
                    "return_pct": (float(ret) / float(gross)) if gross else 0})
    out.sort(key=lambda x: -x["net_rial"])
    for i, x in enumerate(out, 1):
        x["rank"] = i
    res = {"trade": out}
    cache_set(ck, res)
    return res


@router.get("/{kind}/{name}")
def supervisor_profile(kind: str, name: str, request: Request, core: str = DEFAULT_CORE,
                       start: str | None = None, end: str | None = None):
    """One supervisor's analytical profile. kind: `sales` (فروش) or `vip` (ترید, from the VIP roster)."""
    if kind not in ("sales", "vip"):
        raise HTTPException(400, "نوع سرپرست نامعتبر است")
    core_name = _core(core)
    ck = cache_key("supervisor_profile", request, core, extra=(kind, name, start or "", end or ""))
    if (cached := cache_get(ck)) is not None:
        return cached
    rng, args = _range(start, end)
    con = _con()
    try:
        if kind == "vip":
            if not _has_vip_table(con):
                raise HTTPException(404, "فهرست VIP بارگذاری نشده است")
            v_sql, v_args = _vip_scope_clause("v")
            members = f"SELECT v.customer_code FROM dim_vip_customer v WHERE v.trade_supervisor = ?{v_sql}"
            if not con.execute(f"SELECT COUNT(*) FROM dim_vip_customer v WHERE v.trade_supervisor = ?{v_sql}",
                               [name, *v_args]).fetchone()[0]:
                raise HTTPException(404, "سرپرست یافت نشد")
            scope, sargs = rbac.scope_clause()
            pred, pargs, dim, dargs = f"customer_code IN ({members})", [name, *v_args], "", []
        else:
            scope, sargs = rbac.scope_clause()
            if not con.execute(f"SELECT COUNT(*) FROM fact_sales WHERE core=? AND supervisor=?{scope}",
                               [core_name, name, *sargs]).fetchone()[0]:
                raise HTTPException(404, "سرپرست یافت نشد")
            dim, dargs = _dims(request)
            pred, pargs = "supervisor = ?", [name]

        base = f"core=? AND {pred}{rng}{dim}{scope}"
        bargs = [core_name, *pargs, *args, *dargs, *sargs]

        row = con.execute(
            f"""SELECT {METRICS_SQL},
                       COALESCE(SUM(rial_vat) FILTER (WHERE {VIS}), 0),
                       COUNT(DISTINCT invoice_code) FILTER (WHERE {VIS}),
                       COUNT(DISTINCT customer_code) FILTER (WHERE {VIS}),
                       COUNT(DISTINCT jdate_key) FILTER (WHERE {VIS}),
                       MIN(jdate_key) FILTER (WHERE {VIS}), MAX(jdate_key) FILTER (WHERE {VIS}),
                       COUNT(DISTINCT visitor_code) FILTER (WHERE {VIS}),
                       COALESCE(SUM(qty) FILTER (WHERE {VIS}), 0),
                       COUNT(*) FILTER (WHERE {VIS} AND invoice_code IS NOT NULL)
                FROM fact_sales WHERE {base}""", [*PROMO_KALA_SOURCES, *bargs]).fetchone()
        months = con.execute(
            f"""SELECT year_month, SUM(rial_vat), COUNT(DISTINCT invoice_code), COUNT(DISTINCT customer_code),
                       COALESCE(SUM(qty), 0)
                FROM fact_sales WHERE {base} AND {VIS} AND year_month IS NOT NULL
                GROUP BY 1 ORDER BY 1""", bargs).fetchall()
        days = con.execute(
            f"""SELECT jdate_key, SUM(rial_vat), COUNT(DISTINCT customer_code), COALESCE(SUM(qty), 0)
                FROM fact_sales WHERE {base} AND {VIS} AND jdate_key IS NOT NULL
                GROUP BY 1 ORDER BY 1""", bargs).fetchall()
        visitors = con.execute(
            f"""SELECT visitor_code, ANY_VALUE(visitor),
                       COUNT(DISTINCT invoice_code) FILTER (WHERE invoice_code IS NOT NULL),
                       COUNT(DISTINCT customer_code), SUM(rial_vat), COALESCE(SUM(qty), 0),
                       MAX(jdate_key),
                       COUNT(*) FILTER (WHERE invoice_code IS NOT NULL),
                       COUNT(DISTINCT jdate_key) FILTER (WHERE invoice_code IS NOT NULL AND jdate_key IS NOT NULL)
                FROM fact_sales WHERE {base} AND {VIS} AND visitor_code IS NOT NULL
                GROUP BY 1 HAVING SUM(rial_vat) > 0 ORDER BY 5 DESC""", bargs).fetchall()

        def split(col: str):
            return [{"name": n, "sales_rial": v} for n, v in con.execute(
                f"""SELECT {col}, SUM(rial_vat) FROM fact_sales WHERE {base} AND {VIS} AND {col} IS NOT NULL
                    GROUP BY 1 HAVING SUM(rial_vat) > 0 ORDER BY 2 DESC LIMIT 30""", bargs).fetchall()]

        branches, brands, grades = split("branch"), split("brand"), split("grade")
        products = con.execute(
            f"""SELECT product_name, SUM(rial_vat), SUM(qty) FROM fact_sales
                WHERE {base} AND {VIS} AND product_name IS NOT NULL
                GROUP BY 1 HAVING SUM(rial_vat) > 0 ORDER BY 2 DESC LIMIT 15""", bargs).fetchall()
        customers = con.execute(
            f"""SELECT customer_code, ANY_VALUE(customer_name), SUM(rial_vat), COUNT(DISTINCT invoice_code), MAX(jdate_key)
                FROM fact_sales WHERE {base} AND {VIS} AND customer_code IS NOT NULL
                GROUP BY 1 HAVING SUM(rial_vat) > 0 ORDER BY 3 DESC LIMIT 30""", bargs).fetchall()

        vip_block = None
        sales_sups, product_groups = [], []
        if kind == "vip":
            where = f"v.trade_supervisor = ?{v_sql}"
            vr = _vip_rollup(con, core_name, rng, args, None, where, [name, *v_args])[0]
            vip_block = {"vips": int(vr[1] or 0), "buying_vips": int(vr[2] or 0), "gross_rial": float(vr[3] or 0),
                         "return_rial": float(vr[4] or 0), "net_rial": float(vr[5] or 0)}
            sales_sups = [{"name": g, "total_vips": int(vips), "buying_vips": int(buying), "sales_rial": float(net),
                           "return_rial": float(ret)}
                          for g, vips, buying, _gross, ret, net, *_q in
                          _vip_rollup(con, core_name, rng, args, "sales_supervisor", where, [name, *v_args])]
            sales_sups.sort(key=lambda x: -x["sales_rial"])
            pg_rows = {pg: (buy, net, ret, nq) for pg, buy, net, ret, nq in con.execute(
                f"""SELECT REPLACE(COALESCE(f.main_group, ''), 'گروه ', '') AS pg,
                           COUNT(DISTINCT CASE WHEN NOT f.is_return AND f.rial_vat > 0 THEN f.customer_code END),
                           COALESCE(SUM(f.rial_vat), 0),
                           COALESCE(ABS(SUM(CASE WHEN f.is_return THEN f.rial_vat ELSE 0 END)), 0),
                           COALESCE(SUM(f.qty), 0)
                    FROM dim_vip_customer v
                    JOIN fact_sales f ON f.customer_code = v.customer_code AND f.core = ? AND NOT f.is_promo{_f_range(rng)}
                    WHERE {where}
                      AND REPLACE(COALESCE(f.main_group, ''), 'گروه ', '') IN ({','.join('?' * len(VIP_PRODUCT_GROUPS))})
                    GROUP BY 1""",
                [core_name, *args, name, *v_args, *VIP_PRODUCT_GROUPS]).fetchall()}
            total = vip_block["vips"]
            for pg in VIP_PRODUCT_GROUPS:
                buy, net, ret, nq = pg_rows.get(pg, (0, 0, 0, 0))
                product_groups.append({"name": pg, "total_vips": total, "buying_vips": int(buy),
                                       "coverage_pct": (buy / total * 100) if total else 0,
                                       "net_rial": float(net), "return_rial": float(ret), "net_qty": float(nq)})

        dispatch_returns = supervisor_returns(con, core_name, name, start, end, request.query_params.get("reason") or None) \
            if kind == "sales" else None
    finally:
        con.close()

    m = metrics_dict(row[:9])
    sales, invoices, buyers, active_days, first, last, visitor_count, qty, sales_lines = row[9:]
    visitor_items = []
    tot_vis_inv = 0
    tot_vis_days = 0
    for c, n, i, cu, s, q, lk, v_lines, v_days in visitors:
        inv_i = int(i or 0)
        lines_i = int(v_lines or 0)
        days_i = int(v_days or 0)
        tot_vis_inv += inv_i
        tot_vis_days += days_i
        visitor_items.append({
            "code": c, "name": n, "invoices": inv_i, "customers": cu, "sales_rial": s or 0, "qty": q or 0,
            "lines": lines_i, "active_days": days_i,
            "avg_lines_per_invoice": (lines_i / inv_i) if inv_i else None,
            "avg_daily_invoices": (inv_i / days_i) if days_i else None,
            "last_sale": _jdate(lk),
        })
    target_summary = None
    if kind == "sales" and core == "kg":
        try:
            from . import target as _target
            ym_hint = str(months[-1]["year_month"]) if months else None
            trep = _target.build_report(core, month=ym_hint, by="supervisor", filters={"supervisor": {name}})
            if trep.get("available") and trep.get("rows"):
                row_t = trep["rows"][0]
                target_summary = {
                    "available": True,
                    "month": trep.get("month"),
                    "target_rial": row_t.get("target_rial"),
                    "actual_rial": row_t.get("actual_rial"),
                    "achieved_pct": row_t.get("achieved_pct"),
                    "expected_pct": trep.get("expected_pct"),
                    "status": row_t.get("status"),
                    "needed_per_day_rial": row_t.get("needed_per_day_rial"),
                }
        except Exception:
            target_summary = None

    m.update(
        kind=kind, name=name, sales_rial=sales, invoices=invoices, buying_customers=buyers,
        active_days=active_days, first_sale=_jdate(first), last_sale=_jdate(last),
        visitor_count=visitor_count, sum_qty=qty,
        sales_lines=int(sales_lines or 0),
        avg_lines_per_invoice=(int(sales_lines or 0) / invoices) if invoices else None,
        avg_daily_invoices=(tot_vis_inv / tot_vis_days) if tot_vis_days else None,
        avg_invoice_rial=(sales / invoices) if invoices else None,
        avg_customer_rial=(sales / buyers) if buyers else None,
        return_percent=(-m["returns_rial"] / sales) if sales and m["returns_rial"] else 0,
        months=[{"year_month": ym, "sales_rial": s or 0, "invoices": i, "customers": c, "sum_qty": q or 0}
                for ym, s, i, c, q in months],
        days=[{"date": _jdate(k), "sales_rial": s or 0, "customers": c, "sum_qty": q or 0}
              for k, s, c, q in days],
        visitors=visitor_items if kind == "sales" else [],
        branches=branches, brands=brands, grades=grades,
        products=[{"name": n, "sales_rial": s, "qty": q} for n, s, q in products],
        customers=[{"code": c, "name": n, "sales_rial": s, "invoices": i, "last_sale": _jdate(lk)}
                   for c, n, s, i, lk in customers],
        vip_summary=vip_block,
        sales_supervisors=sales_sups,
        product_groups=product_groups,
        dispatch_returns=dispatch_returns,
        target_summary=target_summary)
    cache_set(ck, m)
    return m
