"""Business Managers (مدیران بیزینس) analytics, product-group RBAC isolation, and health summary."""
from __future__ import annotations

import re
from typing import Any

from fastapi import APIRouter, HTTPException, Query, Request, Response

from . import rbac
from .config import DEFAULT_CORE
from .queries import distinct_branches, distinct_months
from .query_helpers import _range, api_cache_get, api_cache_set, api_con, cache_key
from .xlsx import build_xlsx

router = APIRouter(prefix="/api/business-managers", tags=["business-managers"])

PERSONNEL_GUILD = "خرید پرسنلی"
VIS_LINE = (
    f"NOT is_promo AND NOT is_return AND (guild IS NULL OR guild <> '{PERSONNEL_GUILD}') "
    "AND invoice_code IS NOT NULL AND visitor_code IS NOT NULL AND jdate_key IS NOT NULL"
)
VALID_MODES = frozenset({"managed", "all_basket", "compare"})
_MONTH_RE = re.compile(r"^\d{6}$")


def _table_exists(con, table_name: str) -> bool:
    row = con.execute(
        "SELECT 1 FROM information_schema.tables WHERE table_name = ?",
        [table_name],
    ).fetchone()
    return row is not None


def _has_bm_table(con) -> bool:
    return _table_exists(con, "dim_business_manager")


def _load_bm_mapping(con) -> dict[str, list[tuple[str, str]]]:
    """Return {manager_name: [(product_group, main_group), ...]} sorted deterministically."""
    if not _has_bm_table(con):
        return {}
    rows = con.execute(
        "SELECT manager_name, product_group, main_group "
        "FROM dim_business_manager ORDER BY manager_name, product_group"
    ).fetchall()
    mapping: dict[str, list[tuple[str, str]]] = {}
    for mgr, pg, mg in rows:
        if mgr and pg and mg:
            mapping.setdefault(mgr, []).append((pg, mg))
    return mapping


def _resolve_bm_scope(
    con,
    principal: rbac.Principal,
    requested_manager: str | None = None,
    requested_product_group: str | None = None,
) -> dict[str, Any]:
    """Resolve allowed business managers and product groups for the current principal (fail-closed)."""
    mapping = _load_bm_mapping(con)
    loaded = bool(mapping)

    is_exec_or_admin = bool(
        principal.is_admin
        or principal.superadmin
        or (
            not principal.business_managers
            and principal.role not in ("مدیر بیزینس", "دستیار بیزینس")
            and principal.scope_mode in ("all", "branch", "office", "supervisor")
            and "overview" in principal.pages
        )
    )

    req_mgr = requested_manager.strip() if requested_manager and requested_manager.strip() != "all" else None
    req_pg = (
        requested_product_group.strip()
        if requested_product_group and requested_product_group.strip() != "all"
        else None
    )

    if is_exec_or_admin:
        can_view_all = True
        allowed_managers = sorted(mapping.keys())
        unassigned = False
        if req_mgr:
            if req_mgr not in mapping:
                raise HTTPException(404, "مدیر بیزینس مورد نظر یافت نشد")
            selected_managers = [req_mgr]
        else:
            selected_managers = allowed_managers
    elif principal.business_managers:
        can_view_all = False
        allowed_managers = [m for m in principal.business_managers if m in mapping]
        unassigned = len(allowed_managers) == 0 and loaded
        if req_mgr and req_mgr not in allowed_managers:
            raise HTTPException(403, "دسترسی به گزارش سایر مدیران بیزینس مجاز نیست")
        selected_managers = [req_mgr] if req_mgr else allowed_managers
    else:
        can_view_all = False
        allowed_managers = []
        selected_managers = []
        unassigned = True
        if req_mgr:
            raise HTTPException(403, "دسترسی به گزارش سایر مدیران بیزینس مجاز نیست")

    allowed_pairs: list[tuple[str, str, str]] = []
    seen_pg: set[str] = set()
    for mgr in selected_managers:
        for pg, mg in mapping.get(mgr, []):
            if pg not in seen_pg:
                seen_pg.add(pg)
                allowed_pairs.append((mgr, pg, mg))

    if req_pg:
        matching = [item for item in allowed_pairs if item[1] == req_pg]
        if not matching:
            raise HTTPException(403, "دسترسی به این گروه کالایی مجاز نیست")
        active_pairs = matching
    else:
        active_pairs = allowed_pairs

    return {
        "loaded": loaded,
        "unassigned": unassigned,
        "can_view_all_managers": can_view_all,
        "assigned_managers": list(principal.business_managers),
        "allowed_managers": allowed_managers,
        "selected_managers": selected_managers,
        "allowed_pairs": allowed_pairs,
        "active_pairs": active_pairs,
        "mapping": mapping,
    }


def _safe_div(num: float | int | None, den: float | int | None) -> float | None:
    if not den:
        return None
    return float(num or 0) / float(den)


def _date_where(month: str | None, start: str | None, end: str | None) -> tuple[str, list]:
    if start or end:
        return _range(start, end)
    if month and month != "all":
        m = month.strip()
        if not _MONTH_RE.fullmatch(m):
            raise HTTPException(400, "فرمت ماه نامعتبر است")
        return " AND year_month = ?", [m]
    return "", []


def _dim_filters(branch: str | None, supervisor: str | None) -> tuple[str, list]:
    sql, args = "", []
    for val, col in ((branch, "branch"), (supervisor, "supervisor")):
        if val and val != "all":
            vals = [x.strip() for x in val.split(",") if x.strip()]
            if vals:
                sql += f" AND {col} IN ({','.join('?' * len(vals))})"
                args.extend(vals)
    scope, sargs = rbac.scope_clause()
    return sql + scope, args + sargs


def _core_name(core: str) -> str:
    from .query_helpers import _core
    return _core(core)


def _ratio_pct(num: float | None, den: float | None) -> float | None:
    if num is None or not den:
        return None
    return (num / den) * 100.0


def _diff(a: float | None, b: float | None) -> float | None:
    if a is None or b is None:
        return None
    return a - b


def _empty_kpis() -> dict[str, Any]:
    return {
        "managed": {
            "avg_lines_per_invoice": None,
            "avg_daily_invoices": None,
            "total_lines": 0,
            "total_invoices": 0,
            "active_visitors": 0,
            "total_visitor_active_days": 0,
            "sales_rial": 0.0,
            "sum_qty": 0.0,
            "buying_customers": 0,
        },
        "all_basket": {
            "avg_lines_per_invoice": None,
            "avg_daily_invoices": None,
            "total_lines": 0,
            "total_invoices": 0,
            "active_visitors": 0,
            "total_visitor_active_days": 0,
        },
        "comparison": {
            "lines_per_invoice_diff": None,
            "lines_per_invoice_ratio_pct": None,
            "daily_invoices_diff": None,
            "daily_invoices_ratio_pct": None,
            "invoice_penetration_pct": None,
            "visitor_penetration_pct": None,
        },
    }


def _compute_report_data(
    con,
    core_name: str,
    scope_info: dict[str, Any],
    month: str | None,
    start: str | None,
    end: str | None,
    branch: str | None,
    supervisor: str | None,
    mode: str,
) -> dict[str, Any]:
    d_sql, d_args = _date_where(month, start, end)
    dim_sql, dim_args = _dim_filters(branch, supervisor)
    base_where = f"core = ? AND {VIS_LINE}{d_sql}{dim_sql}"
    base_args = [core_name, *d_args, *dim_args]

    active_pairs = scope_info["active_pairs"]
    active_main_groups = sorted({mg for _, _, mg in active_pairs})

    if not scope_info["loaded"] or scope_info["unassigned"] or not active_main_groups:
        return {
            "loaded": scope_info["loaded"],
            "unassigned": scope_info["unassigned"],
            "can_view_all_managers": scope_info["can_view_all_managers"],
            "assigned_managers": scope_info["assigned_managers"],
            "selected_managers": scope_info["selected_managers"],
            "mode": mode,
            "active_product_groups": [pg for _, pg, _ in active_pairs],
            "kpis": _empty_kpis(),
            "visitors": [],
            "product_groups": [],
            "branches": [],
            "monthly_trend": [],
        }

    mg_placeholders = ",".join("?" * len(active_main_groups))
    mg_cond = f"main_group IN ({mg_placeholders})"

    # 1. All-basket aggregate KPIs (benchmark only — no sales_rial or other groups exposed)
    all_row = con.execute(
        f"""
        WITH pv AS (
            SELECT visitor_code,
                   COUNT(*) AS lines_cnt,
                   COUNT(DISTINCT invoice_code) AS inv_cnt,
                   COUNT(DISTINCT jdate_key) AS active_days
            FROM fact_sales
            WHERE {base_where}
            GROUP BY visitor_code
        )
        SELECT COALESCE(SUM(lines_cnt), 0),
               (SELECT COUNT(DISTINCT invoice_code) FROM fact_sales WHERE {base_where}),
               COUNT(*),
               COALESCE(SUM(active_days), 0),
               COALESCE(SUM(inv_cnt), 0)
        FROM pv
        """,
        [*base_args, *base_args],
    ).fetchone()
    all_lines = int(all_row[0] or 0)
    all_invoices = int(all_row[1] or 0)
    all_visitors = int(all_row[2] or 0)
    all_vis_days = int(all_row[3] or 0)
    all_vis_inv_sum = int(all_row[4] or 0)
    all_avg_lines = _safe_div(all_lines, all_invoices)
    all_avg_daily = _safe_div(all_vis_inv_sum, all_vis_days)

    # 2. Managed product-group aggregate KPIs
    mgr_args = [*base_args, *active_main_groups]
    mgr_row = con.execute(
        f"""
        WITH pv AS (
            SELECT visitor_code,
                   COUNT(*) AS lines_cnt,
                   COUNT(DISTINCT invoice_code) AS inv_cnt,
                   COUNT(DISTINCT jdate_key) AS active_days
            FROM fact_sales
            WHERE {base_where} AND {mg_cond}
            GROUP BY visitor_code
        ),
        totals AS (
            SELECT COUNT(*) AS lines_cnt,
                   COUNT(DISTINCT invoice_code) AS inv_cnt,
                   COALESCE(SUM(rial_vat), 0) AS sales_rial,
                   COALESCE(SUM(qty), 0) AS sum_qty,
                   COUNT(DISTINCT customer_code) AS buying_customers
            FROM fact_sales
            WHERE {base_where} AND {mg_cond}
        )
        SELECT totals.lines_cnt,
               totals.inv_cnt,
               (SELECT COUNT(*) FROM pv),
               (SELECT COALESCE(SUM(active_days), 0) FROM pv),
               (SELECT COALESCE(SUM(inv_cnt), 0) FROM pv),
               totals.sales_rial,
               totals.sum_qty,
               totals.buying_customers
        FROM totals
        """,
        [*mgr_args, *mgr_args],
    ).fetchone()
    mgr_lines = int(mgr_row[0] or 0)
    mgr_invoices = int(mgr_row[1] or 0)
    mgr_visitors = int(mgr_row[2] or 0)
    mgr_vis_days = int(mgr_row[3] or 0)
    mgr_vis_inv_sum = int(mgr_row[4] or 0)
    mgr_sales = float(mgr_row[5] or 0)
    mgr_qty = float(mgr_row[6] or 0)
    mgr_customers = int(mgr_row[7] or 0)
    mgr_avg_lines = _safe_div(mgr_lines, mgr_invoices)
    mgr_avg_daily = _safe_div(mgr_vis_inv_sum, mgr_vis_days)

    # 3. Per-visitor comparison across ALL distribution visitors
    vis_rows = con.execute(
        f"""
        WITH all_pv AS (
            SELECT visitor_code,
                   MODE(visitor) AS visitor_name,
                   MODE(branch) AS branch,
                   MODE(supervisor) AS supervisor,
                   COUNT(*) AS all_lines,
                   COUNT(DISTINCT invoice_code) AS all_invoices,
                   COUNT(DISTINCT jdate_key) AS all_days
            FROM fact_sales
            WHERE {base_where}
            GROUP BY visitor_code
        ),
        mgr_pv AS (
            SELECT visitor_code,
                   COUNT(*) AS mgr_lines,
                   COUNT(DISTINCT invoice_code) AS mgr_invoices,
                   COUNT(DISTINCT jdate_key) AS mgr_days,
                   COALESCE(SUM(rial_vat), 0) AS mgr_sales_rial,
                   COALESCE(SUM(qty), 0) AS mgr_qty,
                   COUNT(DISTINCT customer_code) AS mgr_customers
            FROM fact_sales
            WHERE {base_where} AND {mg_cond}
            GROUP BY visitor_code
        )
        SELECT a.visitor_code,
               a.visitor_name,
               a.branch,
               a.supervisor,
               COALESCE(m.mgr_lines, 0),
               COALESCE(m.mgr_invoices, 0),
               COALESCE(m.mgr_days, 0),
               COALESCE(m.mgr_sales_rial, 0),
               COALESCE(m.mgr_qty, 0),
               COALESCE(m.mgr_customers, 0),
               a.all_lines,
               a.all_invoices,
               a.all_days
        FROM all_pv a
        LEFT JOIN mgr_pv m ON m.visitor_code = a.visitor_code
        ORDER BY COALESCE(m.mgr_invoices, 0) DESC, a.all_invoices DESC, a.visitor_code
        """,
        [*base_args, *mgr_args],
    ).fetchall()

    visitors = []
    for idx, r in enumerate(vis_rows, 1):
        m_lines, m_inv, m_days = int(r[4] or 0), int(r[5] or 0), int(r[6] or 0)
        a_lines, a_inv, a_days = int(r[10] or 0), int(r[11] or 0), int(r[12] or 0)
        visitors.append({
            "rank": idx,
            "code": r[0],
            "name": r[1] or r[0],
            "branch": r[2] or "—",
            "supervisor": r[3] or "—",
            "managed_lines": m_lines,
            "managed_invoices": m_inv,
            "managed_active_days": m_days,
            "managed_avg_lines": _safe_div(m_lines, m_inv),
            "managed_avg_daily_invoices": _safe_div(m_inv, m_days),
            "managed_sales_rial": float(r[7] or 0),
            "managed_qty": float(r[8] or 0),
            "managed_customers": int(r[9] or 0),
            "all_lines": a_lines,
            "all_invoices": a_inv,
            "all_active_days": a_days,
            "all_avg_lines": _safe_div(a_lines, a_inv),
            "all_avg_daily_invoices": _safe_div(a_inv, a_days),
            "invoice_share_pct": (m_inv / a_inv * 100.0) if a_inv else 0.0,
        })

    # 4. Product groups breakdown (ONLY active managed groups)
    pg_rows = con.execute(
        f"""
        WITH pg_pv AS (
            SELECT main_group,
                   visitor_code,
                   COUNT(DISTINCT invoice_code) AS inv_cnt,
                   COUNT(DISTINCT jdate_key) AS active_days
            FROM fact_sales
            WHERE {base_where} AND {mg_cond}
            GROUP BY main_group, visitor_code
        ),
        pg_vis AS (
            SELECT main_group,
                   COUNT(*) AS active_visitors,
                   COALESCE(SUM(active_days), 0) AS vis_days_sum,
                   COALESCE(SUM(inv_cnt), 0) AS vis_inv_sum
            FROM pg_pv
            GROUP BY main_group
        ),
        pg_tot AS (
            SELECT main_group,
                   COUNT(*) AS lines_cnt,
                   COUNT(DISTINCT invoice_code) AS inv_cnt,
                   COALESCE(SUM(rial_vat), 0) AS sales_rial,
                   COALESCE(SUM(qty), 0) AS sum_qty,
                   COUNT(DISTINCT customer_code) AS buying_customers
            FROM fact_sales
            WHERE {base_where} AND {mg_cond}
            GROUP BY main_group
        )
        SELECT t.main_group,
               t.lines_cnt,
               t.inv_cnt,
               COALESCE(v.active_visitors, 0),
               COALESCE(v.vis_days_sum, 0),
               COALESCE(v.vis_inv_sum, 0),
               t.sales_rial,
               t.sum_qty,
               t.buying_customers
        FROM pg_tot t
        LEFT JOIN pg_vis v ON v.main_group = t.main_group
        """,
        [*mgr_args, *mgr_args],
    ).fetchall()
    pg_map = {r[0]: r for r in pg_rows}
    pg_target_map: dict[str, float] = {}
    if _table_exists(con, "fact_target"):
        t_ym = month
        if not t_ym:
            ym_r = con.execute("SELECT MAX(month) FROM fact_target WHERE core=?", [core_name]).fetchone()
            t_ym = ym_r[0] if ym_r else None
        if t_ym:
            t_where = ["core = ?", "month = ?"]
            t_args: list = [core_name, t_ym]
            if branch and branch != "all":
                t_where.append("branch = ?")
                t_args.append(branch)
            if supervisor and supervisor != "all":
                t_where.append("supervisor = ?")
                t_args.append(supervisor)
            for pg_t, r_t in con.execute(
                f"SELECT product_group, COALESCE(SUM(target_rial), 0) FROM fact_target "
                f"WHERE {' AND '.join(t_where)} AND product_group IS NOT NULL GROUP BY 1",
                t_args,
            ).fetchall():
                pg_target_map[pg_t] = float(r_t or 0)

    product_groups = []
    for mgr_name, pg_name, mg_name in active_pairs:
        r = pg_map.get(mg_name)
        lines_c = int(r[1] or 0) if r else 0
        inv_c = int(r[2] or 0) if r else 0
        act_v = int(r[3] or 0) if r else 0
        v_days = int(r[4] or 0) if r else 0
        v_invs = int(r[5] or 0) if r else 0
        pg_sales = float(r[6] or 0) if r else 0.0
        pg_tgt = pg_target_map.get(pg_name)
        product_groups.append({
            "manager_name": mgr_name,
            "product_group": pg_name,
            "main_group": mg_name,
            "lines": lines_c,
            "invoices": inv_c,
            "active_visitors": act_v,
            "total_visitor_active_days": v_days,
            "avg_lines_per_invoice": _safe_div(lines_c, inv_c),
            "avg_daily_invoices": _safe_div(v_invs, v_days),
            "sales_rial": pg_sales,
            "sum_qty": float(r[7] or 0) if r else 0.0,
            "buying_customers": int(r[8] or 0) if r else 0,
            "target_rial": pg_tgt,
            "achieved_pct": (pg_sales / pg_tgt) if pg_tgt and pg_tgt > 0 else None,
        })
    product_groups.sort(key=lambda x: (-x["sales_rial"], -x["invoices"], x["product_group"]))

    # 5. Branch comparison (managed vs all-basket)
    br_rows = con.execute(
        f"""
        WITH all_pv AS (
            SELECT branch,
                   visitor_code,
                   COUNT(DISTINCT invoice_code) AS inv_cnt,
                   COUNT(DISTINCT jdate_key) AS active_days
            FROM fact_sales
            WHERE {base_where} AND branch IS NOT NULL
            GROUP BY branch, visitor_code
        ),
        all_br_vis AS (
            SELECT branch,
                   COALESCE(SUM(active_days), 0) AS vis_days_sum,
                   COALESCE(SUM(inv_cnt), 0) AS vis_inv_sum
            FROM all_pv
            GROUP BY branch
        ),
        all_br_tot AS (
            SELECT branch,
                   COUNT(*) AS lines_cnt,
                   COUNT(DISTINCT invoice_code) AS inv_cnt
            FROM fact_sales
            WHERE {base_where} AND branch IS NOT NULL
            GROUP BY branch
        ),
        mgr_pv AS (
            SELECT branch,
                   visitor_code,
                   COUNT(DISTINCT invoice_code) AS inv_cnt,
                   COUNT(DISTINCT jdate_key) AS active_days
            FROM fact_sales
            WHERE {base_where} AND branch IS NOT NULL AND {mg_cond}
            GROUP BY branch, visitor_code
        ),
        mgr_br_vis AS (
            SELECT branch,
                   COALESCE(SUM(active_days), 0) AS vis_days_sum,
                   COALESCE(SUM(inv_cnt), 0) AS vis_inv_sum
            FROM mgr_pv
            GROUP BY branch
        ),
        mgr_br_tot AS (
            SELECT branch,
                   COUNT(*) AS lines_cnt,
                   COUNT(DISTINCT invoice_code) AS inv_cnt,
                   COALESCE(SUM(rial_vat), 0) AS sales_rial
            FROM fact_sales
            WHERE {base_where} AND branch IS NOT NULL AND {mg_cond}
            GROUP BY branch
        )
        SELECT a.branch,
               COALESCE(mt.lines_cnt, 0),
               COALESCE(mt.inv_cnt, 0),
               COALESCE(mv.vis_days_sum, 0),
               COALESCE(mv.vis_inv_sum, 0),
               COALESCE(mt.sales_rial, 0),
               a.lines_cnt,
               a.inv_cnt,
               COALESCE(av.vis_days_sum, 0),
               COALESCE(av.vis_inv_sum, 0)
        FROM all_br_tot a
        LEFT JOIN all_br_vis av ON av.branch = a.branch
        LEFT JOIN mgr_br_tot mt ON mt.branch = a.branch
        LEFT JOIN mgr_br_vis mv ON mv.branch = a.branch
        ORDER BY COALESCE(mt.inv_cnt, 0) DESC, a.inv_cnt DESC
        """,
        [*base_args, *base_args, *mgr_args, *mgr_args],
    ).fetchall()
    branches = []
    for r in br_rows:
        ml, mi, mvd, mvi = int(r[1] or 0), int(r[2] or 0), int(r[3] or 0), int(r[4] or 0)
        al, ai, avd, avi = int(r[6] or 0), int(r[7] or 0), int(r[8] or 0), int(r[9] or 0)
        branches.append({
            "branch": r[0],
            "managed_avg_lines": _safe_div(ml, mi),
            "all_avg_lines": _safe_div(al, ai),
            "managed_avg_daily_invoices": _safe_div(mvi, mvd),
            "all_avg_daily_invoices": _safe_div(avi, avd),
            "managed_invoices": mi,
            "all_invoices": ai,
            "invoice_penetration_pct": (mi / ai * 100.0) if ai else 0.0,
            "managed_sales_rial": float(r[5] or 0),
        })

    # 6. Monthly trend (independent of month/start/end, respects dim_where + scope + active_main_groups)
    trend_where = f"core = ? AND {VIS_LINE} AND year_month IS NOT NULL{dim_sql}"
    trend_args = [core_name, *dim_args]
    trend_mgr_args = [*trend_args, *active_main_groups]
    trend_rows = con.execute(
        f"""
        WITH all_pv AS (
            SELECT year_month,
                   visitor_code,
                   COUNT(DISTINCT invoice_code) AS inv_cnt,
                   COUNT(DISTINCT jdate_key) AS active_days
            FROM fact_sales
            WHERE {trend_where}
            GROUP BY year_month, visitor_code
        ),
        all_m_vis AS (
            SELECT year_month,
                   COALESCE(SUM(active_days), 0) AS vis_days_sum,
                   COALESCE(SUM(inv_cnt), 0) AS vis_inv_sum
            FROM all_pv
            GROUP BY year_month
        ),
        all_m_tot AS (
            SELECT year_month,
                   COUNT(*) AS lines_cnt,
                   COUNT(DISTINCT invoice_code) AS inv_cnt
            FROM fact_sales
            WHERE {trend_where}
            GROUP BY year_month
        ),
        mgr_pv AS (
            SELECT year_month,
                   visitor_code,
                   COUNT(DISTINCT invoice_code) AS inv_cnt,
                   COUNT(DISTINCT jdate_key) AS active_days
            FROM fact_sales
            WHERE {trend_where} AND {mg_cond}
            GROUP BY year_month, visitor_code
        ),
        mgr_m_vis AS (
            SELECT year_month,
                   COALESCE(SUM(active_days), 0) AS vis_days_sum,
                   COALESCE(SUM(inv_cnt), 0) AS vis_inv_sum
            FROM mgr_pv
            GROUP BY year_month
        ),
        mgr_m_tot AS (
            SELECT year_month,
                   COUNT(*) AS lines_cnt,
                   COUNT(DISTINCT invoice_code) AS inv_cnt,
                   COALESCE(SUM(rial_vat), 0) AS sales_rial
            FROM fact_sales
            WHERE {trend_where} AND {mg_cond}
            GROUP BY year_month
        )
        SELECT a.year_month,
               COALESCE(mt.lines_cnt, 0),
               COALESCE(mt.inv_cnt, 0),
               COALESCE(mv.vis_days_sum, 0),
               COALESCE(mv.vis_inv_sum, 0),
               COALESCE(mt.sales_rial, 0),
               a.lines_cnt,
               a.inv_cnt,
               COALESCE(av.vis_days_sum, 0),
               COALESCE(av.vis_inv_sum, 0)
        FROM all_m_tot a
        LEFT JOIN all_m_vis av ON av.year_month = a.year_month
        LEFT JOIN mgr_m_tot mt ON mt.year_month = a.year_month
        LEFT JOIN mgr_m_vis mv ON mv.year_month = a.year_month
        ORDER BY a.year_month ASC
        """,
        [*trend_args, *trend_args, *trend_mgr_args, *trend_mgr_args],
    ).fetchall()
    monthly_trend = []
    for r in trend_rows:
        ml, mi, mvd, mvi = int(r[1] or 0), int(r[2] or 0), int(r[3] or 0), int(r[4] or 0)
        al, ai, avd, avi = int(r[6] or 0), int(r[7] or 0), int(r[8] or 0), int(r[9] or 0)
        monthly_trend.append({
            "year_month": r[0],
            "managed_avg_lines": _safe_div(ml, mi),
            "all_avg_lines": _safe_div(al, ai),
            "managed_avg_daily_invoices": _safe_div(mvi, mvd),
            "all_avg_daily_invoices": _safe_div(avi, avd),
            "managed_invoices": mi,
            "all_invoices": ai,
            "managed_sales_rial": float(r[5] or 0),
        })

    return {
        "loaded": True,
        "unassigned": False,
        "can_view_all_managers": scope_info["can_view_all_managers"],
        "assigned_managers": scope_info["assigned_managers"],
        "selected_managers": scope_info["selected_managers"],
        "mode": mode,
        "active_product_groups": [pg for _, pg, _ in active_pairs],
        "kpis": {
            "managed": {
                "avg_lines_per_invoice": mgr_avg_lines,
                "avg_daily_invoices": mgr_avg_daily,
                "total_lines": mgr_lines,
                "total_invoices": mgr_invoices,
                "active_visitors": mgr_visitors,
                "total_visitor_active_days": mgr_vis_days,
                "sales_rial": mgr_sales,
                "sum_qty": mgr_qty,
                "buying_customers": mgr_customers,
            },
            "all_basket": {
                "avg_lines_per_invoice": all_avg_lines,
                "avg_daily_invoices": all_avg_daily,
                "total_lines": all_lines,
                "total_invoices": all_invoices,
                "active_visitors": all_visitors,
                "total_visitor_active_days": all_vis_days,
            },
            "comparison": {
                "lines_per_invoice_diff": _diff(mgr_avg_lines, all_avg_lines),
                "lines_per_invoice_ratio_pct": _ratio_pct(mgr_avg_lines, all_avg_lines),
                "daily_invoices_diff": _diff(mgr_avg_daily, all_avg_daily),
                "daily_invoices_ratio_pct": _ratio_pct(mgr_avg_daily, all_avg_daily),
                "invoice_penetration_pct": _ratio_pct(mgr_invoices, all_invoices),
                "visitor_penetration_pct": _ratio_pct(mgr_visitors, all_visitors),
            },
        },
        "visitors": visitors,
        "product_groups": product_groups,
        "branches": branches,
        "monthly_trend": monthly_trend,
    }


def bm_health_summary(con) -> dict[str, Any]:
    """Summarize dim_business_manager coverage vs fact_sales main_group for /api/data-health."""
    mapping = _load_bm_mapping(con)
    if not mapping:
        return {
            "loaded": False,
            "total_rows": 0,
            "managers_count": 0,
            "product_groups_count": 0,
            "unmapped_sales_groups": [],
            "ad_group_unmapped": False,
            "mapped_without_sales": [],
            "managers": [],
        }

    all_pairs = [(mgr, pg, mg) for mgr, items in mapping.items() for pg, mg in items]
    mapped_main_groups = {mg for _, _, mg in all_pairs}
    sales_main_groups = {
        r[0]
        for r in con.execute(
            "SELECT DISTINCT main_group FROM fact_sales "
            "WHERE main_group IS NOT NULL AND NOT is_promo AND NOT is_return"
        ).fetchall()
        if r[0]
    }
    ad_group_unmapped = "گروه تبلیغاتی" in sales_main_groups and "گروه تبلیغاتی" not in mapped_main_groups
    unmapped_sales_groups = sorted(
        mg for mg in sales_main_groups if mg not in mapped_main_groups and mg != "گروه تبلیغاتی"
    )
    mapped_without_sales = sorted(
        {pg for _, pg, mg in all_pairs if mg not in sales_main_groups}
    )

    return {
        "loaded": True,
        "total_rows": len(all_pairs),
        "managers_count": len(mapping),
        "product_groups_count": len({pg for _, pg, _ in all_pairs}),
        "unmapped_sales_groups": unmapped_sales_groups,
        "ad_group_unmapped": ad_group_unmapped,
        "mapped_without_sales": mapped_without_sales,
        "managers": [
            {"name": mgr, "product_groups": [pg for pg, _ in items]}
            for mgr, items in sorted(mapping.items())
        ],
    }


@router.get("/filters")
def bm_filters(
    request: Request,
    core: str = DEFAULT_CORE,
    branch: str | None = None,
):
    core_name = _core_name(core)
    scope, sargs = rbac.scope_clause()
    con = api_con()
    try:
        scope_info = _resolve_bm_scope(con, rbac.require())
        months = distinct_months(con, core_name, scope, sargs)
        branches = distinct_branches(con, core_name, scope, sargs)
        sup_sql = f"SELECT DISTINCT supervisor FROM fact_sales WHERE core=? AND supervisor IS NOT NULL{scope}"
        sup_args: list = [core_name, *sargs]
        if branch and branch != "all":
            bvals = [x.strip() for x in branch.split(",") if x.strip()]
            if bvals:
                sup_sql += f" AND branch IN ({','.join('?' * len(bvals))})"
                sup_args.extend(bvals)
        sup_sql += " ORDER BY 1"
        supervisors = [r[0] for r in con.execute(sup_sql, sup_args).fetchall() if r[0]]
    finally:
        con.close()

    managers_out = [
        {
            "name": mgr,
            "product_groups": [pg for pg, _ in scope_info["mapping"][mgr]],
            "main_groups": [mg for _, mg in scope_info["mapping"][mgr]],
        }
        for mgr in scope_info["allowed_managers"]
    ]
    return {
        "loaded": scope_info["loaded"],
        "unassigned": scope_info["unassigned"],
        "can_view_all_managers": scope_info["can_view_all_managers"],
        "assigned_managers": scope_info["assigned_managers"],
        "managers": managers_out,
        "months": months,
        "branches": branches,
        "supervisors": supervisors,
    }


@router.get("/report")
def bm_report(
    request: Request,
    core: str = DEFAULT_CORE,
    month: str | None = None,
    start: str | None = None,
    end: str | None = None,
    manager: str | None = None,
    product_group: str | None = None,
    branch: str | None = None,
    supervisor: str | None = None,
    mode: str = "compare",
):
    if mode not in VALID_MODES:
        raise HTTPException(400, "حالت نمایش نامعتبر است")
    core_name = _core_name(core)
    ck = cache_key(
        "business_managers_report",
        request,
        core,
        extra=(manager or "", product_group or "", branch or "", supervisor or "", mode),
    )
    if (cached := api_cache_get(ck)) is not None:
        return cached

    con = api_con()
    try:
        scope_info = _resolve_bm_scope(con, rbac.require(), manager, product_group)
        data = _compute_report_data(
            con, core_name, scope_info, month, start, end, branch, supervisor, mode
        )
    finally:
        con.close()

    api_cache_set(ck, data)
    return data


@router.get("/export")
def bm_export(
    request: Request,
    core: str = DEFAULT_CORE,
    month: str | None = None,
    start: str | None = None,
    end: str | None = None,
    manager: str | None = None,
    product_group: str | None = None,
    branch: str | None = None,
    supervisor: str | None = None,
    mode: str = "compare",
):
    if mode not in VALID_MODES:
        raise HTTPException(400, "حالت نمایش نامعتبر است")
    core_name = _core_name(core)
    con = api_con()
    try:
        scope_info = _resolve_bm_scope(con, rbac.require(), manager, product_group)
        data = _compute_report_data(
            con, core_name, scope_info, month, start, end, branch, supervisor, mode
        )
    finally:
        con.close()

    def _round2(v):
        return round(v, 2) if v is not None else ""

    vis_headers = [
        "رتبه", "کد ویزیتور", "نام ویزیتور", "شعبه", "سرپرست",
        "میانگین سطر فاکتور (گروه من)", "میانگین سطر فاکتور (کل سبد)",
        "میانگین فاکتور روزانه (گروه من)", "میانگین فاکتور روزانه (کل سبد)",
        "فاکتورهای گروه من", "کل فاکتورهای پخش", "درصد نفوذ فاکتور",
        "روزهای فعال گروه من", "روزهای فعال کل سبد",
        "سطرهای گروه من", "فروش عادی گروه من (ریال)", "تعداد کارتن گروه من",
    ]
    vis_rows = [
        [
            v["rank"], v["code"], v["name"], v["branch"], v["supervisor"],
            _round2(v["managed_avg_lines"]), _round2(v["all_avg_lines"]),
            _round2(v["managed_avg_daily_invoices"]), _round2(v["all_avg_daily_invoices"]),
            v["managed_invoices"], v["all_invoices"], _round2(v["invoice_share_pct"]),
            v["managed_active_days"], v["all_active_days"],
            v["managed_lines"], round(v["managed_sales_rial"]), round(v["managed_qty"]),
        ]
        for v in data["visitors"]
    ]

    pg_headers = [
        "مدیر بیزینس", "گروه کالایی", "سطرهای کالا", "تعداد فاکتور",
        "ویزیتورهای فعال", "میانگین سطر فاکتور", "میانگین فاکتور روزانه ویزیتور",
        "فروش عادی (ریال)", "حجم (کارتن)", "مشتریان خریدار",
    ]
    pg_rows = [
        [
            g["manager_name"], g["product_group"], g["lines"], g["invoices"],
            g["active_visitors"], _round2(g["avg_lines_per_invoice"]), _round2(g["avg_daily_invoices"]),
            round(g["sales_rial"]), round(g["sum_qty"]), g["buying_customers"],
        ]
        for g in data["product_groups"]
    ]

    content = build_xlsx([
        ("عملکرد ویزیتورها", vis_headers, vis_rows, [8, 14, 24, 16, 20, 22, 22, 24, 24, 16, 16, 16, 18, 18, 16, 22, 16]),
        ("خلاصه گروه‌های کالایی", pg_headers, pg_rows, [22, 24, 14, 14, 16, 20, 24, 22, 14, 16]),
    ])
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="business-managers-report.xlsx"'},
    )
