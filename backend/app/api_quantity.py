"""Net quantity and carton analytics endpoints."""
from __future__ import annotations

from fastapi import APIRouter, Query, Request

from .config import DEFAULT_CORE
from .query_helpers import (
    _core,
    _dims,
    _range,
    api_cache_get as cache_get,
    api_cache_set as cache_set,
    api_con as _con,
    cache_key,
)

router = APIRouter()


@router.get("/api/quantity-monthly")
def quantity_monthly(request: Request, core: str = DEFAULT_CORE, product: str | None = None,
                     main_group: str | None = None, sub_group: str | None = None):
    """Net quantity per month (sales minus returns, promotions excluded), optionally for one product or sub group."""
    name = _core(core)
    ck = cache_key("quantity_monthly", request, core, extra=(product or "", main_group or "", sub_group or ""))
    if (hit := cache_get(ck)) is not None:
        return hit
    dim, dargs = _dims(request)  # all months stay visible: no start/end range here
    extra, eargs = "", []
    if product:
        extra, eargs = extra + " AND product_name=?", eargs + [product]
    if main_group:
        extra, eargs = extra + " AND main_group=?", eargs + [main_group]
    if sub_group:
        extra, eargs = extra + " AND sub_group=?", eargs + [sub_group]
    con = _con()
    try:
        rows = con.execute(
            f"""SELECT year_month, SUM(qty) FILTER (WHERE NOT is_promo), SUM(rial_vat) FILTER (WHERE NOT is_promo)
                FROM fact_sales
                WHERE core=? AND year_month IS NOT NULL{extra}{dim}
                GROUP BY 1 ORDER BY 1""",
            [name, *eargs, *dargs]).fetchall()
    finally:
        con.close()
    out = []
    for i, r in enumerate(rows):
        prev = out[-1]["net_qty"] if out else None
        q = r[1] or 0
        out.append({"month": r[0], "net_qty": q, "net_rial": r[2] or 0, "net_cartons": round(q, 1),
                    "change_percent": ((q - prev) / prev) if prev else None})
    cache_set(ck, out)
    return out


@router.get("/api/quantity-split")
def quantity_split(request: Request, core: str = DEFAULT_CORE, main_group: str | None = None, sub_group: str | None = None):
    """Monthly sales quantity (positive) and return quantity (negative), promotion rows excluded."""
    name = _core(core)
    ck = cache_key("quantity_split", request, core, extra=(main_group or "", sub_group or ""))
    if (hit := cache_get(ck)) is not None:
        return hit
    dim, dargs = _dims(request)
    extra, eargs = "", []
    if main_group:
        extra, eargs = extra + " AND main_group=?", eargs + [main_group]
    if sub_group:
        extra, eargs = extra + " AND sub_group=?", eargs + [sub_group]
    con = _con()
    try:
        rows = con.execute(
            f"""SELECT year_month, SUM(qty) FILTER (WHERE NOT is_promo AND NOT is_return),
                       SUM(qty) FILTER (WHERE is_return)
                FROM fact_sales WHERE core=? AND year_month IS NOT NULL{extra}{dim}
                GROUP BY 1 ORDER BY 1""",
            [name, *eargs, *dargs]).fetchall()
    finally:
        con.close()
    res = [{"month": r[0], "sales_qty": r[1] or 0, "return_qty": r[2] or 0} for r in rows]
    cache_set(ck, res)
    return res


@router.get("/api/quantity")
def quantity(request: Request, core: str = DEFAULT_CORE, start: str | None = None, end: str | None = None,
             limit: int = Query(20, ge=1, le=200)):
    """Net quantity per product: sales rows minus return rows, promotion rows excluded. `net_cartons` uses the
    unified unit_multiplier already applied to fact_sales.qty (ADR-01)."""
    name = _core(core)
    ck = cache_key("quantity", request, core, extra=(start or "", end or "", limit))
    if (hit := cache_get(ck)) is not None:
        return hit
    rng, args = _range(start, end)
    dim, dargs = _dims(request)
    con = _con()
    try:
        rows = con.execute(
            f"""SELECT product_name, SUM(qty) FILTER (WHERE NOT is_promo) AS net_qty,
                       SUM(rial_vat) FILTER (WHERE NOT is_promo) AS net_rial, COUNT(DISTINCT invoice_code) AS invoices
                FROM fact_sales
                WHERE core=? AND product_name IS NOT NULL{rng}{dim}
                GROUP BY 1 HAVING net_qty > 0 ORDER BY net_qty DESC LIMIT {limit}""",
            [name, *args, *dargs]).fetchall()
    finally:
        con.close()
    res = [{"product": r[0], "net_qty": r[1], "net_rial": r[2], "invoices": r[3],
            "rial_per_unit": (r[2] / r[1]) if r[1] else 0,
            "per_carton": None, "net_cartons": round(r[1], 1) if r[1] else None}
           for r in rows]
    cache_set(ck, res)
    return res
