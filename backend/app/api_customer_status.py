"""Customer database status summary and paginated listing endpoints."""
from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Query, Request

from . import rbac
from .config import DEFAULT_CORE
from .jalali import format_month_label
from .query_helpers import (
    SALES_ONLY,
    _core,
    api_cache_get as cache_get,
    api_cache_set as cache_set,
    api_con as _con,
    cache_key,
)

router = APIRouter()


def _dim_customer_filters(
    branch: str | None = None,
    office: str | None = None,
    region: str | None = None,
    state: str | None = None,
    city: str | None = None,
    status: str | None = None,
    grade: str | None = None,
    sales_line: str | None = None,
) -> tuple[list[str], list]:
    """Build WHERE clauses and bound parameters for `dim_customer d`."""
    where: list[str] = ["1=1"]
    params: list = []
    if branch:
        where.append("d.branch = ?")
        params.append(branch)
    if office:
        where.append("d.account_class = ?")
        params.append(office)
    if state:
        where.append("d.region = ?")
        params.append(state)
    elif region:
        where.append("(d.region = ? OR d.region LIKE ? OR d.region LIKE ?)")
        params.extend([region, f"% {region}-%", f"%-{region}"])
    if city:
        where.append("d.region = ?")
        params.append(city)
    if status:
        where.append("d.status = ?")
        params.append(status)
    if grade:
        where.append("d.grade = ?")
        params.append(grade)
    if sales_line:
        where.append("d.sales_line LIKE ?")
        params.append(f"%{sales_line}%")
    return where, params


def _apply_buying_status(where: list[str], params: list, buying_status: str | None, target_month: str | None) -> None:
    if buying_status == "bought":
        where.append("s.bought_in_month IS TRUE")
    elif buying_status == "added":
        where.append("s.first_month = ?")
        params.append(target_month or "")
    elif buying_status == "churned":
        where.append("s.bought_in_prev IS TRUE AND COALESCE(s.bought_in_month, false) IS FALSE")
    elif buying_status == "never_bought":
        where.append("s.customer_code IS NULL")
    elif buying_status == "dormant_active":
        where.append("d.status = 'فعال' AND COALESCE(s.bought_in_month, false) IS FALSE")


def _sales_summary_cte(scope: str, extra_cols: str = "") -> str:
    return f"""
        WITH sales_summary AS (
            SELECT customer_code,
                   SUM(CASE WHEN year_month = ? THEN rial_vat ELSE 0 END) as month_sales,
                   COUNT(DISTINCT CASE WHEN year_month = ? THEN invoice_code ELSE NULL END) as month_invoices,
                   SUM(rial_vat) as total_sales,
                   COUNT(DISTINCT invoice_code) as total_invoices,
                   MIN(year_month) as first_month,
                   MAX(year_month) as last_month,
                   {extra_cols}
                   BOOL_OR(year_month = ?) as bought_in_month,
                   BOOL_OR(year_month = ?) as bought_in_prev
            FROM fact_sales WHERE core=? AND {SALES_ONLY}{scope}
            GROUP BY customer_code
        )
    """


def _available_months(con, name: str, scope: str, sargs: list, month: str | None):
    months_rows = con.execute(
        f"SELECT DISTINCT year_month FROM fact_sales WHERE core=? AND year_month IS NOT NULL{scope} ORDER BY year_month ASC",
        [name, *sargs],
    ).fetchall()
    all_months = [r[0] for r in months_rows if r[0]]
    target_month = month if (month and month in all_months) else (all_months[-1] if all_months else None)
    earlier = [m for m in all_months if m < target_month] if target_month else []
    prev_month = earlier[-1] if earlier else None
    return all_months, target_month, prev_month


@router.get("/api/customer_status/summary")
def customer_status_summary(
    request: Request,
    core: str = DEFAULT_CORE,
    month: str | None = None,
    branch: str | None = None,
    office: str | None = None,
    region: str | None = None,
    state: str | None = None,
    city: str | None = None,
    status: str | None = None,
    grade: str | None = None,
    sales_line: str | None = None,
    buying_status: str | None = None,
):
    name = _core(core)
    if core != "kg":
        return {
            "available": False,
            "core": core,
            "reason": "آمار پایگاه داده مشتریان فقط مربوط به هستهٔ کوپا گستر (مویرگی) است و در هستهٔ زنجیره‌ای نمایش داده نمی‌شود.",
        }
    ck = cache_key("customer_status_summary", request, core)
    if (cached := cache_get(ck)) is not None:
        return cached
    scope, sargs = rbac.scope_clause()
    cust_scope, cust_sargs = rbac.customer_scope_clause("d")
    con = _con()
    try:
        has_table = con.execute("SELECT 1 FROM information_schema.tables WHERE table_name='dim_customer'").fetchone()
        if not has_table:
            return {"available": False, "reason": "جدول اطلاعات مشتریان هنوز بارگذاری نشده است."}

        all_months, target_month, prev_month = _available_months(con, name, scope, sargs, month)

        dim_where, dim_params = _dim_customer_filters(
            branch=branch, office=office, region=region, state=state, city=city,
            status=status, grade=grade, sales_line=sales_line,
        )
        dim_where_sql = " AND ".join(dim_where)
        where = list(dim_where)
        kpi_dim_params = list(dim_params)
        _apply_buying_status(where, kpi_dim_params, buying_status, target_month)
        where_sql = " AND ".join(where)

        t_m = target_month or ""
        p_m = prev_month or ""
        sales_cte = _sales_summary_cte(scope)
        cte_params = [t_m, t_m, t_m, p_m, name, *sargs]

        kpi_row = con.execute(f"""
            {sales_cte}
            SELECT
                COUNT(*) as total_customers,
                COUNT(CASE WHEN d.status = 'فعال' THEN 1 END) as active_db,
                COUNT(CASE WHEN d.status = 'ثبت موقت' THEN 1 END) as temp_registered,
                COUNT(CASE WHEN d.status LIKE '%ویرایش%' OR d.status LIKE '%ويرايش%' THEN 1 END) as editing_db,
                COUNT(CASE WHEN d.status IN ('غیرفعال', 'غيرفعال') THEN 1 END) as inactive_db,
                COUNT(CASE WHEN s.bought_in_month THEN 1 END) as buyers_month,
                COUNT(CASE WHEN s.first_month = ? THEN 1 END) as added_month,
                COUNT(CASE WHEN s.bought_in_prev AND NOT COALESCE(s.bought_in_month, false) THEN 1 END) as churned_month,
                COUNT(CASE WHEN d.status = 'فعال' AND NOT COALESCE(s.bought_in_month, false) THEN 1 END) as dormant_active,
                COUNT(CASE WHEN s.customer_code IS NOT NULL THEN 1 END) as total_buyers_all_time,
                COALESCE(SUM(s.month_sales), 0) as month_sales,
                COALESCE(SUM(s.month_invoices), 0) as month_invoices,
                COALESCE(SUM(s.total_sales), 0) as total_sales_all_time
            FROM dim_customer d
            LEFT JOIN sales_summary s ON d.customer_code = s.customer_code
            WHERE {where_sql}{cust_scope}
        """, [*cte_params, t_m, *kpi_dim_params, *cust_sargs]).fetchone()

        (tot, act, temp, edit, inact, buy_m, add_m, churn_m, dorm_act, buy_all,
         sales_m, invs_m, sales_all) = kpi_row

        active_pct = (act / tot * 100.0) if tot else 0.0
        temp_pct = (temp / tot * 100.0) if tot else 0.0
        editing_pct = (edit / tot * 100.0) if tot else 0.0
        inactive_pct = (inact / tot * 100.0) if tot else 0.0
        coverage_pct = (buy_m / act * 100.0) if act else 0.0
        total_db_coverage_pct = (buy_m / tot * 100.0) if tot else 0.0
        year_coverage_pct = (buy_all / act * 100.0) if act else 0.0
        dormant_active_pct = (dorm_act / act * 100.0) if act else 0.0
        never_bought = max(0, tot - buy_all)
        never_bought_pct = (never_bought / tot * 100.0) if tot else 0.0
        avg_sales_per_buyer = (sales_m / buy_m) if buy_m else 0.0
        avg_invoices_per_buyer = (invs_m / buy_m) if buy_m else 0.0
        added_pct = (add_m / buy_m * 100.0) if buy_m else 0.0
        churn_pct = (churn_m / (churn_m + buy_m) * 100.0) if (churn_m + buy_m) else 0.0

        by_status = con.execute(f"""
            SELECT d.status, COUNT(*) as cnt
            FROM dim_customer d
            WHERE d.status IS NOT NULL AND d.status != '' AND ({dim_where_sql}){cust_scope}
            GROUP BY 1 ORDER BY 2 DESC
        """, [*dim_params, *cust_sargs]).fetchall()

        by_branch = con.execute(f"""
            {sales_cte}
            SELECT
                d.branch,
                COUNT(*) as total_customers,
                COUNT(CASE WHEN d.status = 'فعال' THEN 1 END) as active_customers,
                COUNT(CASE WHEN d.status = 'ثبت موقت' THEN 1 END) as temp_customers,
                COUNT(CASE WHEN d.status IN ('غیرفعال', 'غيرفعال') THEN 1 END) as inactive_customers,
                COUNT(CASE WHEN s.bought_in_month THEN 1 END) as buying_customers,
                COUNT(CASE WHEN s.first_month = ? THEN 1 END) as added_customers,
                COUNT(CASE WHEN s.bought_in_prev AND NOT COALESCE(s.bought_in_month, false) THEN 1 END) as churned_customers,
                COALESCE(SUM(s.month_sales), 0) as branch_sales
            FROM dim_customer d
            LEFT JOIN sales_summary s ON d.customer_code = s.customer_code
            WHERE d.branch IS NOT NULL AND d.branch != '' AND ({dim_where_sql}){cust_scope}
            GROUP BY 1 ORDER BY total_customers DESC LIMIT 15
        """, [*cte_params, t_m, *dim_params, *cust_sargs]).fetchall()

        by_grade = con.execute(f"""
            {sales_cte}
            SELECT
                COALESCE(NULLIF(d.grade, ''), 'بدون گرید') as gr,
                COUNT(*) as total_customers,
                COUNT(CASE WHEN s.bought_in_month THEN 1 END) as buying_customers
            FROM dim_customer d
            LEFT JOIN sales_summary s ON d.customer_code = s.customer_code
            WHERE ({dim_where_sql}){cust_scope}
            GROUP BY 1 ORDER BY 2 DESC
        """, [*cte_params, *dim_params, *cust_sargs]).fetchall()

        by_line = con.execute(f"""
            {sales_cte}
            SELECT
                d.sales_line,
                COUNT(*) as total_customers,
                COUNT(CASE WHEN s.bought_in_month THEN 1 END) as buying_customers
            FROM dim_customer d
            LEFT JOIN sales_summary s ON d.customer_code = s.customer_code
            WHERE d.sales_line IS NOT NULL AND d.sales_line != '' AND ({dim_where_sql}){cust_scope}
            GROUP BY 1 ORDER BY 2 DESC LIMIT 10
        """, [*cte_params, *dim_params, *cust_sargs]).fetchall()

        by_guild = con.execute(f"""
            SELECT
                COALESCE(NULLIF(d.guild, ''), 'نامشخص') as g,
                COUNT(*) as total_customers
            FROM dim_customer d
            WHERE ({dim_where_sql}){cust_scope}
            GROUP BY 1 ORDER BY 2 DESC LIMIT 10
        """, [*dim_params, *cust_sargs]).fetchall()

        by_route = con.execute(f"""
            {sales_cte}
            SELECT
                d.route_no,
                COUNT(*) as total_customers,
                COUNT(CASE WHEN d.status = 'فعال' THEN 1 END) as active_customers,
                COUNT(CASE WHEN s.bought_in_month THEN 1 END) as buying_customers,
                COALESCE(SUM(s.month_sales), 0) as route_sales
            FROM dim_customer d
            LEFT JOIN sales_summary s ON d.customer_code = s.customer_code
            WHERE d.route_no IS NOT NULL AND d.route_no != '' AND ({dim_where_sql}){cust_scope}
            GROUP BY 1 ORDER BY active_customers DESC, buying_customers DESC LIMIT 20
        """, [*cte_params, *dim_params, *cust_sargs]).fetchall()

        # Monthly flow (single-query aggregation across all months)
        has_dim_filter = bool(dim_params or cust_sargs)
        flow_dim_filter = (
            f" AND customer_code IN (SELECT customer_code FROM dim_customer d WHERE ({dim_where_sql}){cust_scope})"
            if has_dim_filter else ""
        )
        flow_dim_params = [*dim_params, *cust_sargs] if has_dim_filter else []
        flow_rows = con.execute(f"""
            WITH all_m AS (
                SELECT year_month AS m,
                       LAG(year_month) OVER (ORDER BY year_month) AS prev_m
                FROM (
                    SELECT DISTINCT year_month
                    FROM fact_sales
                    WHERE core=? AND year_month IS NOT NULL{scope}
                )
            ),
            cust_months AS (
                SELECT DISTINCT customer_code, year_month
                FROM fact_sales
                WHERE core=? AND year_month IS NOT NULL AND {SALES_ONLY}{scope}{flow_dim_filter}
            ),
            cust_first AS (
                SELECT customer_code, MIN(year_month) AS first_m
                FROM cust_months
                GROUP BY customer_code
            ),
            buyers_added AS (
                SELECT cm.year_month AS m,
                       COUNT(*) AS buyers,
                       COUNT(*) FILTER (WHERE cf.first_m = cm.year_month) AS added
                FROM cust_months cm
                JOIN cust_first cf ON cf.customer_code = cm.customer_code
                GROUP BY cm.year_month
            ),
            churned AS (
                SELECT am.m,
                       COUNT(*) AS churned
                FROM all_m am
                JOIN cust_months prev_cm ON prev_cm.year_month = am.prev_m
                LEFT JOIN cust_months cur_cm ON cur_cm.year_month = am.m AND cur_cm.customer_code = prev_cm.customer_code
                WHERE am.prev_m IS NOT NULL AND cur_cm.customer_code IS NULL
                GROUP BY am.m
            )
            SELECT am.m,
                   COALESCE(ba.buyers, 0) AS buyers,
                   COALESCE(ba.added, 0) AS added,
                   COALESCE(ch.churned, 0) AS churned
            FROM all_m am
            LEFT JOIN buyers_added ba ON ba.m = am.m
            LEFT JOIN churned ch ON ch.m = am.m
            ORDER BY am.m ASC
        """, [name, *sargs, name, *sargs, *flow_dim_params]).fetchall()
        monthly_flow = [
            {
                "month": m,
                "label": format_month_label(m),
                "buyers": b_cnt,
                "added": a_cnt,
                "churned": c_cnt,
            }
            for m, b_cnt, a_cnt, c_cnt in flow_rows
        ]

        branches = [r[0] for r in con.execute(f"SELECT DISTINCT branch FROM dim_customer d WHERE d.branch IS NOT NULL AND d.branch != ''{cust_scope} ORDER BY 1", cust_sargs).fetchall()]
        statuses = [r[0] for r in con.execute("SELECT DISTINCT status FROM dim_customer WHERE status IS NOT NULL AND status != '' ORDER BY 1").fetchall()]
        grades = [r[0] for r in con.execute("SELECT DISTINCT grade FROM dim_customer WHERE grade IS NOT NULL AND grade != '' ORDER BY 1").fetchall()]
        sales_lines = [r[0] for r in con.execute("SELECT DISTINCT sales_line FROM dim_customer WHERE sales_line IS NOT NULL AND sales_line != '' ORDER BY 1").fetchall()]

    finally:
        con.close()

    res = {
        "available": True,
        "target_month": target_month,
        "target_month_label": format_month_label(target_month) if target_month else "",
        "prev_month": prev_month,
        "prev_month_label": format_month_label(prev_month) if prev_month else "",
        "kpis": {
            "total_customers": tot,
            "active_db": act,
            "temp_registered": temp,
            "editing_db": edit,
            "inactive_db": inact,
            "active_pct": round(active_pct, 1),
            "temp_pct": round(temp_pct, 1),
            "editing_pct": round(editing_pct, 2),
            "inactive_pct": round(inactive_pct, 1),
            "buying_customers": buy_m,
            "added_customers": add_m,
            "churned_customers": churn_m,
            "dormant_active": dorm_act,
            "total_buyers_all_time": buy_all,
            "coverage_pct": round(coverage_pct, 1),
            "total_db_coverage_pct": round(total_db_coverage_pct, 1),
            "year_coverage_pct": round(year_coverage_pct, 1),
            "dormant_active_pct": round(dormant_active_pct, 1),
            "never_bought": never_bought,
            "never_bought_pct": round(never_bought_pct, 1),
            "avg_sales_per_buyer": round(avg_sales_per_buyer, 0),
            "avg_invoices_per_buyer": round(avg_invoices_per_buyer, 2),
            "added_pct": round(added_pct, 1),
            "churn_pct": round(churn_pct, 1),
            "month_sales_rial": sales_m,
            "month_invoices": invs_m,
            "total_sales_rial": sales_all,
        },
        "breakdowns": {
            "by_status": [{"status": s, "count": c, "pct": round(c / tot * 100.0, 1) if tot else 0.0} for s, c in by_status],
            "by_branch": [
                {
                    "branch": b,
                    "total": t,
                    "active": a,
                    "temp": tmp,
                    "inactive": inact_c,
                    "buying": by,
                    "added": ad,
                    "churned": ch,
                    "coverage_pct": round((by / a * 100.0), 1) if a else 0.0,
                    "sales_rial": sr,
                }
                for b, t, a, tmp, inact_c, by, ad, ch, sr in by_branch
            ],
            "by_grade": [{"grade": g, "total": t, "buying": by, "coverage_pct": round((by / t * 100.0), 1) if t else 0.0} for g, t, by in by_grade],
            "by_sales_line": [{"line": l, "total": t, "buying": by, "coverage_pct": round((by / t * 100.0), 1) if t else 0.0} for l, t, by in by_line],
            "by_guild": [{"guild": g, "count": c} for g, c in by_guild],
            "by_route": [
                {
                    "route_no": rno,
                    "total": t,
                    "active": a,
                    "buying": by,
                    "penetration_pct": round((by / a * 100.0), 1) if a else 0.0,
                    "sales_rial": rs,
                }
                for rno, t, a, by, rs in by_route
            ],
            "monthly_flow": monthly_flow,
        },
        "filter_options": {
            "months": [{"value": m, "label": format_month_label(m)} for m in all_months],
            "branches": branches,
            "statuses": statuses,
            "grades": grades,
            "sales_lines": sales_lines,
        },
    }
    cache_set(ck, res)
    return res


@router.get("/api/customer_status/list")
def customer_status_list(
    request: Request,
    core: str = DEFAULT_CORE,
    month: str | None = None,
    branch: str | None = None,
    office: str | None = None,
    region: str | None = None,
    state: str | None = None,
    city: str | None = None,
    status: str | None = None,
    grade: str | None = None,
    sales_line: str | None = None,
    buying_status: str | None = None,
    search: str | None = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=200)] = 40,
    sort_by: str = "sales",
    sort_dir: str = "desc",
):
    name = _core(core)
    if core != "kg":
        return {"available": False, "items": [], "total_count": 0, "page": page, "page_size": page_size, "total_pages": 0}
    scope, sargs = rbac.scope_clause()
    cust_scope, cust_sargs = rbac.customer_scope_clause("d")
    con = _con()
    try:
        has_table = con.execute("SELECT 1 FROM information_schema.tables WHERE table_name='dim_customer'").fetchone()
        if not has_table:
            return {"items": [], "total_count": 0, "page": page, "page_size": page_size, "total_pages": 0}

        _, target_month, prev_month = _available_months(con, name, scope, sargs, month)

        where, dim_params = _dim_customer_filters(
            branch=branch, office=office, region=region, state=state, city=city,
            status=status, grade=grade, sales_line=sales_line,
        )
        _apply_buying_status(where, dim_params, buying_status, target_month)

        if search and search.strip():
            norm_q = search.strip().replace("ي", "ی").replace("ك", "ک")
            search_pattern = f"%{norm_q}%"
            where.append(
                "(REPLACE(REPLACE(COALESCE(d.customer_name, ''), 'ي', 'ی'), 'ك', 'ک') ILIKE ? "
                "OR COALESCE(d.customer_code, '') ILIKE ? "
                "OR COALESCE(d.route_no, '') ILIKE ?)"
            )
            dim_params.extend([search_pattern] * 3)

        where_sql = " AND ".join(where)

        t_m = target_month or ""
        p_m = prev_month or ""
        sales_cte = _sales_summary_cte(scope, extra_cols="MAX(jdate_key) as last_jdate,")
        cte_params = [t_m, t_m, t_m, p_m, name, *sargs]

        total_count = con.execute(f"""
            {sales_cte}
            SELECT COUNT(*) FROM dim_customer d
            LEFT JOIN sales_summary s ON d.customer_code = s.customer_code
            WHERE {where_sql}{cust_scope}
        """, [*cte_params, *dim_params, *cust_sargs]).fetchone()[0]

        order_dir = "DESC" if sort_dir.lower() == "desc" else "ASC"
        order_cols = {
            "sales": "COALESCE(s.month_sales, 0)",
            "total_sales": "COALESCE(s.total_sales, 0)",
            "invoices": "COALESCE(s.month_invoices, 0)",
            "name": "d.customer_name",
            "code": "d.customer_code",
            "status": "d.status",
            "grade": "d.grade",
            "branch": "d.branch",
            "last_purchase": "s.last_jdate",
        }
        order_expr = f"{order_cols.get(sort_by, 'COALESCE(s.month_sales, 0)')} {order_dir}"

        offset = max(0, (page - 1) * page_size)
        rows = con.execute(f"""
            {sales_cte}
            SELECT
                d.customer_code,
                d.customer_name,
                d.branch,
                d.sales_line,
                d.status,
                d.grade,
                d.guild,
                d.route_no,
                COALESCE(s.month_sales, 0) as month_sales,
                COALESCE(s.month_invoices, 0) as month_invoices,
                COALESCE(s.total_sales, 0) as total_sales,
                COALESCE(s.total_invoices, 0) as total_invoices,
                s.first_month,
                s.last_month,
                s.last_jdate,
                COALESCE(s.bought_in_month, false) as bought_m,
                COALESCE(s.first_month = ?, false) as is_added,
                COALESCE(s.bought_in_prev AND NOT COALESCE(s.bought_in_month, false), false) as is_churned
            FROM dim_customer d
            LEFT JOIN sales_summary s ON d.customer_code = s.customer_code
            WHERE {where_sql}{cust_scope}
            ORDER BY {order_expr}
            LIMIT ? OFFSET ?
        """, [*cte_params, t_m, *dim_params, *cust_sargs, page_size, offset]).fetchall()

        items = []
        for r in rows:
            last = r[14]
            items.append({
                "customer_code": r[0],
                "customer_name": r[1],
                "branch": r[2],
                "sales_line": r[3],
                "status": r[4],
                "grade": r[5],
                "guild": r[6],
                "route_no": r[7],
                "month_sales_rial": r[8],
                "month_invoices": r[9],
                "total_sales_rial": r[10],
                "total_invoices": r[11],
                "first_month": r[12],
                "first_month_label": format_month_label(r[12]) if r[12] else None,
                "last_month": r[13],
                "last_purchase_date": f"{last // 10000}/{last // 100 % 100:02d}/{last % 100:02d}" if last else None,
                "bought_in_month": bool(r[15]),
                "is_added": bool(r[16]),
                "is_churned": bool(r[17]),
            })

        total_pages = (total_count + page_size - 1) // page_size if page_size else 0
        return {
            "items": items,
            "total_count": total_count,
            "page": page,
            "page_size": page_size,
            "total_pages": total_pages,
            "target_month": target_month,
        }
    finally:
        con.close()
