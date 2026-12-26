"""Invoice value bands, period comparisons, and line-count distribution endpoints."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query, Request

from . import rbac
from .config import DEFAULT_CORE
from .query_helpers import (
    SALES_ONLY,
    _core,
    _dims,
    _range,
    api_cache_get as cache_get,
    api_cache_set as cache_set,
    api_con as _con,
    cache_key,
)

router = APIRouter()

LINE_BUCKET_MAX = 10


@router.get("/api/invoice-bands")
def invoice_bands(
    request: Request,
    core: str = DEFAULT_CORE,
    start: str | None = None,
    end: str | None = None,
    step: float = Query(10_000_000, gt=0),
):
    name = _core(core)
    ck = cache_key("invoice_bands", request, core, extra=(start or "", end or "", step))
    if (cached := cache_get(ck)) is not None:
        return cached
    rng, args = _range(start, end)
    dim, dargs = _dims(request)
    con = _con()
    try:
        rows = con.execute(
            f"""WITH inv AS (SELECT invoice_code, SUM(rial_vat) v, COALESCE(SUM(qty), 0) q FROM fact_sales
                    WHERE core=? AND {SALES_ONLY} AND invoice_code IS NOT NULL{rng}{dim} GROUP BY 1 HAVING SUM(rial_vat) > 0)
                SELECT CAST(FLOOR(v / ?) AS BIGINT) b, COUNT(*), SUM(v), SUM(q) FROM inv GROUP BY 1 ORDER BY 1""",
            [name, *args, *dargs, step],
        ).fetchall()
    finally:
        con.close()
    total_n, total_v, total_q = sum(r[1] for r in rows), sum(r[2] for r in rows), sum(r[3] or 0 for r in rows)
    cum_n = cum_v = 0.0
    out = []
    for b, n, v, q in rows:
        cum_n += n
        cum_v += v
        q_val = q or 0
        out.append({
            "from_rial": b * step, "to_rial": (b + 1) * step, "invoices": n, "sales_rial": v,
            "cartons": q_val, "carton_share": (q_val / total_q) if total_q else 0,
            "invoice_share": n / total_n, "sales_share": v / total_v,
            "cum_invoice_share": cum_n / total_n, "cum_sales_share": cum_v / total_v,
        })
    res = {"step_rial": step, "total_invoices": total_n, "total_rial": total_v, "total_cartons": total_q, "bands": out}
    cache_set(ck, res)
    return res


@router.get("/api/invoice-compare")
def invoice_compare(request: Request, core: str = DEFAULT_CORE, day: str | None = None):
    """Same day-of-month last month vs this month, from day 1: invoices, sales and average invoice (current filters)."""
    name = _core(core)
    ck = cache_key("invoice_compare", request, core, extra=(day or "",))
    if (cached := cache_get(ck)) is not None:
        return cached
    dim, dargs = _dims(request)
    con = _con()
    try:
        if not day:
            scope, sargs = rbac.scope_clause()
            last = con.execute(f"SELECT MAX(jdate_key) FROM fact_sales WHERE core=?{scope}", [name, *sargs]).fetchone()[0]
            if not last:
                return {"available": False}
            day = f"{last // 10000}/{(last // 100) % 100:02d}/{last % 100:02d}"
        digits = day.replace("/", "")
        if not digits.isdigit() or len(digits) != 8:
            raise HTTPException(400, "فرمت تاریخ باید 1405/07/27 باشد")
        y, m, d = int(digits[:4]), int(digits[4:6]), int(digits[6:])
        pm, py = (m - 1, y) if m > 1 else (12, y - 1)
        cur_end, prev_end = y * 10000 + m * 100 + d, py * 10000 + pm * 100 + d
        cur_start, prev_start = y * 10000 + m * 100 + 1, py * 10000 + pm * 100 + 1

        def agg(start: int, end: int) -> dict:
            n, v, q = con.execute(
                f"""SELECT COUNT(DISTINCT invoice_code), COALESCE(SUM(rial_vat), 0), COALESCE(SUM(qty), 0) FROM fact_sales
                    WHERE core=? AND {SALES_ONLY} AND invoice_code IS NOT NULL AND jdate_key BETWEEN ? AND ?{dim}""",
                [name, start, end, *dargs],
            ).fetchone()
            return {
                "invoices": n, "sales_rial": v, "cartons": q,
                "avg_invoice_rial": (v / n) if n else 0,
                "avg_invoice_cartons": (q / n) if n else 0,
            }

        cur, prev = agg(cur_start, cur_end), agg(prev_start, prev_end)
    finally:
        con.close()

    def change(a: float, b: float) -> float | None:
        return (a - b) / b if b else None

    res = {
        "available": True, "day": day,
        "current": {"from": cur_start, "to": cur_end, **cur},
        "previous": {"from": prev_start, "to": prev_end, **prev},
        "change": {k: change(cur[k], prev[k]) for k in ("invoices", "sales_rial", "cartons", "avg_invoice_rial", "avg_invoice_cartons")},
    }
    cache_set(ck, res)
    return res


@router.get("/api/invoice-lines")
def invoice_lines(request: Request, core: str = DEFAULT_CORE, start: str | None = None, end: str | None = None):
    """Invoice lines = fact rows of ordinary sales (no promotion / return rows); one row is one line of an invoice."""
    name = _core(core)
    ck = cache_key("invoice_lines", request, core)
    if (cached := cache_get(ck)) is not None:
        return cached
    rng, args = _range(start, end)
    dim, dargs = _dims(request)
    where = f"core=? AND {SALES_ONLY} AND invoice_code IS NOT NULL{rng}{dim}"
    con = _con()
    try:
        buckets = con.execute(
            f"""WITH inv AS (SELECT invoice_code, COUNT(*) n FROM fact_sales WHERE {where} GROUP BY 1)
                SELECT LEAST(n, {LINE_BUCKET_MAX}) b, COUNT(*), SUM(n) FROM inv GROUP BY 1 ORDER BY 1""",
            [name, *args, *dargs],
        ).fetchall()
        months = con.execute(
            f"""SELECT year_month, COUNT(*), COUNT(DISTINCT invoice_code), COALESCE(SUM(rial_vat), 0), COALESCE(SUM(qty), 0) FROM fact_sales
                WHERE {where} AND year_month IS NOT NULL GROUP BY 1 ORDER BY 1""",
            [name, *args, *dargs],
        ).fetchall()
    finally:
        con.close()
    invoices, lines = sum(r[1] for r in buckets), sum(r[2] for r in buckets)
    sales = sum(r[3] for r in months)
    cartons = sum(r[4] for r in months)
    cum, out = 0.0, []
    for b, n, ln in buckets:
        cum += n
        out.append({
            "lines": b, "open_ended": b == LINE_BUCKET_MAX, "invoices": n, "line_count": ln,
            "invoice_share": n / invoices, "cum_invoice_share": cum / invoices,
        })
    res = {
        "total_invoices": invoices, "total_lines": lines, "sales_rial": sales, "total_cartons": cartons,
        "avg_lines_per_invoice": (lines / invoices) if invoices else None,
        "avg_rial_per_line": (sales / lines) if lines else None,
        "avg_cartons_per_invoice": (cartons / invoices) if invoices else None,
        "avg_cartons_per_line": (cartons / lines) if lines else None,
        "buckets": out,
        "months": [
            {
                "year_month": ym, "lines": ln, "invoices": inv, "sales_rial": v, "cartons": q,
                "avg_lines_per_invoice": (ln / inv) if inv else None,
            }
            for ym, ln, inv, v, q in months
        ],
    }
    cache_set(ck, res)
    return res
