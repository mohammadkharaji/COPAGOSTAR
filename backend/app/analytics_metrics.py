from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query, Request, Response

from . import rbac
from .config import CORES, DEFAULT_CORE
from .jalali import format_month_label, jalali_to_gregorian
from .xlsx import build_xlsx


def _jdate_span(min_jk: int | None, max_jk: int | None) -> int:
    """Exact elapsed days between two YYYYMMDD Jalali keys, accurate across Jalali years and leap years."""
    if not min_jk or not max_jk or max_jk <= min_jk:
        return 0
    d1 = jalali_to_gregorian(min_jk // 10000, (min_jk // 100) % 100, min_jk % 100)
    d2 = jalali_to_gregorian(max_jk // 10000, (max_jk // 100) % 100, max_jk % 100)
    return max(0, (d2 - d1).days)
from .queries import distinct_branches as _distinct_branches, distinct_months as _distinct_months
from .query_helpers import _con, _core, _dims, _range, BREAKDOWN_BY, SALES_ONLY, CHAIN_REGIONS, branch_filter_sql, cache_key, cache_get, cache_set

router = APIRouter()

RFM_SEGMENTS = ("Champions", "Loyal", "Potential", "AtRisk", "Hibernating")


def _compute_rfm_and_churn(con, name: str, dim: str, dargs: list):
    """Classify active customers into RFM segments and extract early churn risk rows."""
    last_jk = con.execute(
        f"SELECT MAX(jdate_key) FROM fact_sales WHERE core=? AND jdate_key IS NOT NULL{dim}",
        [name, *dargs],
    ).fetchone()[0]
    rfm_rows = con.execute(
        f"""SELECT customer_code, MAX(customer_name), MAX(branch),
                   COUNT(DISTINCT invoice_code) AS freq,
                   COALESCE(SUM(rial_vat), 0) AS mon,
                   MIN(jdate_key) AS min_jk,
                   MAX(jdate_key) AS max_jk
            FROM fact_sales
            WHERE core=? AND NOT is_promo AND NOT is_return AND rial_vat > 0
                  AND customer_code IS NOT NULL AND jdate_key IS NOT NULL{dim}
            GROUP BY 1""",
        [name, *dargs],
    ).fetchall()
    rfm_counts = {s: [0, 0.0] for s in RFM_SEGMENTS}
    rfm_by_segment: dict[str, list[dict]] = {s: [] for s in RFM_SEGMENTS}
    early_churn_risk = []
    if rfm_rows and last_jk:
        recs = [_jdate_span(r[6], last_jk) for r in rfm_rows]
        sorted_r = sorted(recs)
        sorted_f = sorted(r[3] for r in rfm_rows)
        sorted_m = sorted(r[4] for r in rfm_rows)
        med_r = sorted_r[len(sorted_r) // 2]
        med_f = max(2, sorted_f[len(sorted_f) // 2])
        med_m = sorted_m[len(sorted_m) // 2]
        for ccode, cname, br, freq, mon, min_jk, max_jk in rfm_rows:
            rec = _jdate_span(max_jk, last_jk)
            if rec <= med_r and freq >= med_f and mon >= med_m:
                seg = "Champions"
            elif rec <= max(30, med_r * 1.2) and freq >= med_f:
                seg = "Loyal"
            elif rec <= max(35, med_r):
                seg = "Potential"
            elif freq >= 2 and rec > max(45, med_r):
                seg = "AtRisk"
            else:
                seg = "Hibernating"
            sales_val = float(mon or 0.0)
            rfm_counts[seg][0] += 1
            rfm_counts[seg][1] += sales_val
            rfm_by_segment[seg].append({
                "customer_code": ccode,
                "customer_name": cname,
                "branch": br,
                "invoices": int(freq),
                "days_since_last": rec,
                "sales_rial": round(sales_val),
            })
            if freq >= 3:
                avg_cycle = _jdate_span(min_jk, max_jk) / (freq - 1)
                if avg_cycle >= 3 and rec >= avg_cycle * 2.0:
                    early_churn_risk.append({
                        "customer_code": ccode,
                        "customer_name": cname,
                        "branch": br,
                        "invoices": int(freq),
                        "days_since_last": rec,
                        "avg_cycle_days": round(avg_cycle, 1),
                        "risk_ratio": round(rec / avg_cycle, 2),
                        "total_sales_rial": sales_val,
                    })
        for seg_rows in rfm_by_segment.values():
            seg_rows.sort(key=lambda x: (-x["sales_rial"], -x["invoices"]))
        early_churn_risk.sort(key=lambda x: (-x["total_sales_rial"], -x["risk_ratio"]))
        early_churn_risk = early_churn_risk[:500]

    tot_rfm_cust = len(rfm_rows)
    rfm_segments = [
        {
            "segment": seg,
            "count": cnt,
            "pct": round(cnt / tot_rfm_cust * 100.0, 1) if tot_rfm_cust else 0.0,
            "sales_rial": round(val),
        }
        for seg, (cnt, val) in rfm_counts.items()
    ]
    return rfm_segments, early_churn_risk, rfm_by_segment


def _compute_declining_customers(con, name: str, target_month: str, lookback_months: list[str], dim: str, dargs: list) -> list[dict]:
    """Identify large customers with >= 40% sales drop vs lookback baseline before complete churn."""
    if not lookback_months:
        return []
    n_prev = len(lookback_months)
    p_ph = ",".join("?" * n_prev)
    rows = con.execute(
        f"""WITH base AS (
                SELECT customer_code,
                       MAX(customer_name) AS cname,
                       MAX(branch) AS branch,
                       COALESCE(SUM(rial_vat), 0) / ? AS baseline_rial,
                       COUNT(DISTINCT year_month) AS active_prev_months
                FROM fact_sales
                WHERE core=? AND year_month IN ({p_ph}) AND {SALES_ONLY}
                      AND rial_vat > 0 AND customer_code IS NOT NULL{dim}
                GROUP BY 1
                HAVING COALESCE(SUM(rial_vat), 0) / ? > 0
            ),
            cur AS (
                SELECT customer_code, COALESCE(SUM(rial_vat), 0) AS current_rial
                FROM fact_sales
                WHERE core=? AND year_month=? AND {SALES_ONLY}
                      AND rial_vat > 0 AND customer_code IS NOT NULL{dim}
                GROUP BY 1
            )
            SELECT b.customer_code, b.cname, b.branch, b.baseline_rial,
                   COALESCE(c.current_rial, 0) AS current_rial, b.active_prev_months
            FROM base b
            LEFT JOIN cur c ON c.customer_code = b.customer_code
            WHERE COALESCE(c.current_rial, 0) < b.baseline_rial * 0.6
            ORDER BY (b.baseline_rial - COALESCE(c.current_rial, 0)) DESC
            LIMIT 200""",
        [n_prev, name, *lookback_months, *dargs, n_prev, name, target_month, *dargs],
    ).fetchall()
    out = []
    for ccode, cname, br, base_v, cur_v, active_pm in rows:
        base_f, cur_f = float(base_v or 0), float(cur_v or 0)
        drop_rial = max(0.0, base_f - cur_f)
        drop_pct = round((drop_rial / base_f) * 100.0, 1) if base_f else 0.0
        out.append({
            "customer_code": ccode,
            "customer_name": cname,
            "branch": br,
            "baseline_rial": round(base_f),
            "current_rial": round(cur_f),
            "drop_rial": round(drop_rial),
            "drop_pct": drop_pct,
            "active_prev_months": int(active_pm or 0),
        })
    return out


@router.get("/api/analytics/customer-metrics")
def customer_metrics(request: Request, core: str = DEFAULT_CORE, target_month: str | None = None,
                     lookback: str = "prev_1m", branch: str | None = None):
    """Calculates all 13 customer purchase, retention, churn, CLV and invoice metrics across cohort windows."""
    name = _core(core)
    ck = cache_key("customer_metrics", request, core, extra=(target_month, lookback, branch))
    if (cached := cache_get(ck)) is not None:
        return cached
    dim, dargs = _dims(request)
    if branch:
        cond, bargs = branch_filter_sql(core, [branch])
        dim += f" AND {cond}"
        dargs = list(dargs) + bargs

    con = _con()
    try:
        l_scope, l_args = rbac.scope_clause()
        all_months = _distinct_months(con, name, l_scope, l_args)
        if not all_months:
            return {"available": False, "reason": "داده‌ای برای این هسته بارگذاری نشده است."}

        if not target_month or target_month not in all_months:
            target_month = all_months[-1]

        earlier = [m for m in all_months if m < target_month]
        if lookback == "prev_1m":
            lookback_months = earlier[-1:] if earlier else []
            lookback_label = f"ماه قبل ({format_month_label(lookback_months[0])})" if lookback_months else "ماه قبل"
        elif lookback == "prev_2m":
            lookback_months = earlier[-2:] if earlier else []
            if len(lookback_months) >= 2:
                lookback_label = f"۲ ماه قبل ({format_month_label(lookback_months[0])} تا {format_month_label(lookback_months[-1])})"
            elif lookback_months:
                lookback_label = f"ماه قبل ({format_month_label(lookback_months[0])})"
            else:
                lookback_label = "۲ ماه قبل"
        elif lookback == "ytd":
            lookback_months = [m for m in earlier if m.startswith(target_month[:4])]
            if lookback_months:
                lookback_label = f"کل سال تا قبل از ماه جاری ({format_month_label(lookback_months[0])} تا {format_month_label(lookback_months[-1])})"
            else:
                lookback_label = "کل سال تا قبل از ماه جاری"
        else:
            lookback_months = earlier[-1:] if earlier else []
            lookback_label = f"ماه قبل ({format_month_label(lookback_months[0])})" if lookback_months else "ماه قبل"

        # 0. Total registered / purchasing customer base
        total_cust_row = con.execute(
            f"""SELECT COUNT(DISTINCT customer_code)
                FROM fact_sales
                WHERE core=? AND {SALES_ONLY} AND rial_vat > 0 AND customer_code IS NOT NULL{dim}""",
            [name, *dargs],
        ).fetchone()
        total_customers = total_cust_row[0] if total_cust_row and total_cust_row[0] else 0

        # Master customer database stats (from dim_customer; Kopa-only)
        has_dim_cust = con.execute("SELECT 1 FROM information_schema.tables WHERE table_name='dim_customer'").fetchone()
        db_total_customers = 0
        db_active_customers = 0
        db_inactive_customers = 0
        db_temp_customers = 0
        db_editing_customers = 0
        if has_dim_cust and core == "kg":
            cust_scope, cust_sargs = rbac.customer_scope_clause("")
            dim_c_where = [f"1=1{cust_scope}"]
            dim_c_params = list(cust_sargs)
            qp = request.query_params
            eff_branch = branch or qp.get("branch")
            if eff_branch:
                dim_c_where.append("branch = ?")
                dim_c_params.append(eff_branch)
            if qp.get("office"):
                dim_c_where.append("account_class = ?")
                dim_c_params.append(qp.get("office"))
            if qp.get("state"):
                dim_c_where.append("region = ?")
                dim_c_params.append(qp.get("state"))
            elif qp.get("region"):
                reg = qp.get("region")
                dim_c_where.append("(region = ? OR region LIKE ? OR region LIKE ?)")
                dim_c_params.extend([reg, f"% {reg}-%", f"%-{reg}"])
            if qp.get("city"):
                dim_c_where.append("region = ?")
                dim_c_params.append(qp.get("city"))
            if qp.get("grade"):
                dim_c_where.append("grade = ?")
                dim_c_params.append(qp.get("grade"))
            dc_row = con.execute(f"""
                SELECT
                    COUNT(*),
                    COUNT(CASE WHEN status = 'فعال' THEN 1 END),
                    COUNT(CASE WHEN status IN ('غیرفعال', 'غيرفعال') THEN 1 END),
                    COUNT(CASE WHEN status = 'ثبت موقت' THEN 1 END),
                    COUNT(CASE WHEN status LIKE '%ویرایش%' OR status LIKE '%ويرايش%' THEN 1 END)
                FROM dim_customer
                WHERE {' AND '.join(dim_c_where)}
            """, dim_c_params).fetchone()
            if dc_row:
                db_total_customers, db_active_customers, db_inactive_customers, db_temp_customers, db_editing_customers = dc_row

        # 1. Target month customer set and stats
        curr_cust_rows = con.execute(
            f"""SELECT customer_code,
                       SUM(qty) AS qty,
                       SUM(rial_vat) AS rial_vat,
                       COUNT(DISTINCT invoice_code) AS invoices,
                       COUNT(DISTINCT COALESCE(NULLIF(brand, ''), 'نامشخص')) AS distinct_brands
                FROM fact_sales
                WHERE core=? AND year_month=? AND {SALES_ONLY} AND rial_vat > 0 AND customer_code IS NOT NULL{dim}
                GROUP BY customer_code""",
            [name, target_month, *dargs],
        ).fetchall()

        curr_cust_map = {r[0]: (r[1], r[2], r[3], r[4]) for r in curr_cust_rows}
        curr_custs = set(curr_cust_map.keys())

        # 2. Lookback period customer set
        if lookback_months:
            placeholders = ",".join("?" * len(lookback_months))
            prev_rows = con.execute(
                f"""SELECT DISTINCT customer_code
                    FROM fact_sales
                    WHERE core=? AND year_month IN ({placeholders}) AND {SALES_ONLY} AND rial_vat > 0 AND customer_code IS NOT NULL{dim}""",
                [name, *lookback_months, *dargs],
            ).fetchall()
            prev_custs = {r[0] for r in prev_rows if r[0]}
        else:
            prev_custs = set()

        # 3. Overall target month invoice metrics
        inv_row = con.execute(
            f"""SELECT COUNT(DISTINCT invoice_code),
                       COALESCE(SUM(qty), 0),
                       COALESCE(SUM(rial_vat), 0),
                       COUNT(DISTINCT invoice_code || '_' || product_code),
                       COUNT(DISTINCT invoice_code || '_' || COALESCE(NULLIF(brand, ''), 'نامشخص'))
                FROM fact_sales
                WHERE core=? AND year_month=? AND {SALES_ONLY} AND rial_vat > 0 AND invoice_code IS NOT NULL{dim}""",
            [name, target_month, *dargs],
        ).fetchone()

        total_invoices, total_qty, total_rial, total_skus, total_inv_brands = inv_row or (0, 0, 0, 0, 0)

        # Calculate 13 metrics
        active_customers = len(curr_custs)
        prev_active_customers = len(prev_custs)
        new_customers = len(curr_custs - prev_custs)
        returning_customers = len(curr_custs & prev_custs)
        returning_rate = round((returning_customers / prev_active_customers * 100), 2) if prev_active_customers else 0.0
        churned_customers = len(prev_custs - curr_custs)
        churn_rate = round((churned_customers / prev_active_customers * 100), 2) if prev_active_customers else 0.0

        clv_qty = round(total_qty / active_customers, 2) if active_customers else 0.0
        clv_rial = round(total_rial / active_customers) if active_customers else 0
        total_customer_brands = sum(r[3] for r in curr_cust_map.values())
        avg_cat_per_customer = round(total_customer_brands / active_customers, 2) if active_customers else 0.0

        avg_order_size = round(total_qty / total_invoices, 2) if total_invoices else 0.0
        avg_sku_per_invoice = round(total_skus / total_invoices, 2) if total_invoices else 0.0
        avg_cat_per_invoice = round(total_inv_brands / total_invoices, 2) if total_invoices else 0.0

        # 4. Brand Breakdown
        brand_curr_rows = con.execute(
            f"""SELECT COALESCE(NULLIF(brand, ''), 'نامشخص') AS brand,
                       COUNT(DISTINCT customer_code) AS active_custs,
                       COUNT(DISTINCT invoice_code) AS invoices,
                       COALESCE(SUM(qty), 0) AS total_qty,
                       COALESCE(SUM(rial_vat), 0) AS total_rial,
                       COUNT(DISTINCT invoice_code || '_' || product_code) AS total_skus
                FROM fact_sales
                WHERE core=? AND year_month=? AND {SALES_ONLY} AND rial_vat > 0 AND customer_code IS NOT NULL{dim}
                GROUP BY 1
                ORDER BY active_custs DESC""",
            [name, target_month, *dargs],
        ).fetchall()

        brand_ret_map = {}
        if lookback_months:
            pl_b = ",".join("?" * len(lookback_months))
            b_ret_rows = con.execute(
                f"""WITH curr AS (
                        SELECT DISTINCT COALESCE(NULLIF(brand, ''), 'نامشخص') AS brand, customer_code
                        FROM fact_sales
                        WHERE core=? AND year_month=? AND {SALES_ONLY} AND rial_vat > 0 AND customer_code IS NOT NULL{dim}
                    ),
                    prev AS (
                        SELECT DISTINCT COALESCE(NULLIF(brand, ''), 'نامشخص') AS brand, customer_code
                        FROM fact_sales
                        WHERE core=? AND year_month IN ({pl_b}) AND {SALES_ONLY} AND rial_vat > 0 AND customer_code IS NOT NULL{dim}
                    )
                    SELECT p.brand,
                           COUNT(DISTINCT p.customer_code) AS prev_custs,
                           COUNT(DISTINCT c.customer_code) AS ret_custs
                    FROM prev p
                    LEFT JOIN curr c ON p.brand = c.brand AND p.customer_code = c.customer_code
                    GROUP BY 1""",
                [name, target_month, *dargs, name, *lookback_months, *dargs],
            ).fetchall()
            brand_ret_map = {r[0]: (r[1], r[2]) for r in b_ret_rows}

        b_cross_rows = con.execute(
            f"""WITH cust_total AS (
                    SELECT customer_code, COUNT(DISTINCT COALESCE(NULLIF(brand, ''), 'نامشخص')) AS brand_cnt
                    FROM fact_sales
                    WHERE core=? AND year_month=? AND {SALES_ONLY} AND rial_vat > 0 AND customer_code IS NOT NULL{dim}
                    GROUP BY 1
                ),
                brand_custs AS (
                    SELECT DISTINCT brand, customer_code
                    FROM fact_sales
                    WHERE core=? AND year_month=? AND {SALES_ONLY} AND rial_vat > 0 AND customer_code IS NOT NULL{dim}
                )
                SELECT f.brand, AVG(ct.brand_cnt)
                FROM brand_custs f
                JOIN cust_total ct ON f.customer_code = ct.customer_code
                GROUP BY 1""",
            [name, target_month, *dargs, name, target_month, *dargs],
        ).fetchall()
        b_cross_map = {r[0]: r[1] for r in b_cross_rows}

        breakdown_brand = []
        for r in brand_curr_rows:
            b_name, b_active, b_invs, b_qty, b_rial, b_skus = r
            b_prev, b_ret = brand_ret_map.get(b_name, (0, 0))
            b_churn = max(0, b_prev - b_ret)
            b_ret_rate = round((b_ret / b_prev * 100), 1) if b_prev else 0.0
            b_churn_rate = round((b_churn / b_prev * 100), 1) if b_prev else 0.0
            b_clv_qty = round(b_qty / b_active, 1) if b_active else 0.0
            b_avg_order = round(b_qty / b_invs, 1) if b_invs else 0.0
            b_avg_sku = round(b_skus / b_invs, 1) if b_invs else 0.0
            b_avg_cat = round(b_cross_map.get(b_name, 1.0), 1)
            breakdown_brand.append({
                "name": b_name,
                "active_custs": b_active,
                "prev_custs": b_prev,
                "churned_custs": b_churn,
                "returning_custs": b_ret,
                "churn_rate": b_churn_rate,
                "returning_rate": b_ret_rate,
                "clv_qty": b_clv_qty,
                "avg_order_size": b_avg_order,
                "avg_sku": b_avg_sku,
                "avg_category": b_avg_cat,
                "total_rial": b_rial,
                "total_qty": b_qty,
            })

        # 5. Product Group (Category) Breakdown
        tables_res = {r[0].lower() for r in con.execute("SHOW TABLES").fetchall()}
        has_dim_prod = "dim_product" in tables_res
        fs_cols = {c[0].lower() for c in con.execute("DESCRIBE fact_sales").fetchall()}
        has_fs_main_group = "main_group" in fs_cols

        pdim_cte = ""
        pdim_join = ""
        if has_dim_prod and has_fs_main_group:
            pdim_cte = """pdim AS (
                    SELECT SUBSTRING(unique_product_code, 1, 10) AS pcode,
                           FIRST(main_group) AS main_group
                    FROM dim_product
                    WHERE main_group IS NOT NULL
                    GROUP BY 1
                ),"""
            pdim_join = "LEFT JOIN pdim p ON f.product_code = p.pcode"
            cat_expr = "TRIM(REPLACE(COALESCE(NULLIF(f.main_group, ''), p.main_group, 'سایر'), 'گروه', ''))"
        elif has_dim_prod:
            pdim_cte = """pdim AS (
                    SELECT SUBSTRING(unique_product_code, 1, 10) AS pcode,
                           FIRST(main_group) AS main_group
                    FROM dim_product
                    WHERE main_group IS NOT NULL
                    GROUP BY 1
                ),"""
            pdim_join = "LEFT JOIN pdim p ON f.product_code = p.pcode"
            cat_expr = "TRIM(REPLACE(COALESCE(p.main_group, 'سایر'), 'گروه', ''))"
        elif has_fs_main_group:
            cat_expr = "TRIM(REPLACE(COALESCE(NULLIF(f.main_group, ''), 'سایر'), 'گروه', ''))"
        else:
            cat_expr = "'سایر'"

        cat_curr_rows = con.execute(
            f"""WITH {pdim_cte}
                scat AS (
                    SELECT f.customer_code,
                           f.invoice_code,
                           f.product_code,
                           f.qty,
                           f.rial_vat,
                           {cat_expr} AS category_name
                    FROM fact_sales f
                    {pdim_join}
                    WHERE f.core=? AND f.year_month=? AND {SALES_ONLY} AND f.rial_vat > 0 AND f.customer_code IS NOT NULL{dim}
                )
                SELECT category_name,
                       COUNT(DISTINCT customer_code) AS active_custs,
                       COUNT(DISTINCT invoice_code) AS invoices,
                       COALESCE(SUM(qty), 0) AS total_qty,
                       COALESCE(SUM(rial_vat), 0) AS total_rial,
                       COUNT(DISTINCT invoice_code || '_' || product_code) AS total_skus
                FROM scat
                WHERE category_name != '' AND category_name != 'سایر'
                GROUP BY 1
                ORDER BY active_custs DESC""",
            [name, target_month, *dargs],
        ).fetchall()

        cat_ret_map = {}
        if lookback_months:
            pl_c = ",".join("?" * len(lookback_months))
            c_ret_rows = con.execute(
                f"""WITH {pdim_cte}
                    curr AS (
                        SELECT DISTINCT
                               {cat_expr} AS category_name,
                               f.customer_code
                        FROM fact_sales f
                        {pdim_join}
                        WHERE f.core=? AND f.year_month=? AND {SALES_ONLY} AND f.rial_vat > 0 AND f.customer_code IS NOT NULL{dim}
                    ),
                    prev AS (
                        SELECT DISTINCT
                               {cat_expr} AS category_name,
                               f.customer_code
                        FROM fact_sales f
                        {pdim_join}
                        WHERE f.core=? AND f.year_month IN ({pl_c}) AND {SALES_ONLY} AND f.rial_vat > 0 AND f.customer_code IS NOT NULL{dim}
                    )
                    SELECT p.category_name,
                           COUNT(DISTINCT p.customer_code) AS prev_custs,
                           COUNT(DISTINCT c.customer_code) AS ret_custs
                    FROM prev p
                    LEFT JOIN curr c ON p.category_name = c.category_name AND p.customer_code = c.customer_code
                    WHERE p.category_name != '' AND p.category_name != 'سایر'
                    GROUP BY 1""",
                [name, target_month, *dargs, name, *lookback_months, *dargs],
            ).fetchall()
            cat_ret_map = {r[0]: (r[1], r[2]) for r in c_ret_rows}

        c_cross_rows = con.execute(
            f"""WITH {pdim_cte}
                cust_total AS (
                    SELECT f.customer_code,
                           COUNT(DISTINCT COALESCE(NULLIF(f.brand, ''), 'نامشخص')) AS brand_cnt
                    FROM fact_sales f
                    WHERE f.core=? AND f.year_month=? AND {SALES_ONLY} AND f.rial_vat > 0 AND f.customer_code IS NOT NULL{dim}
                    GROUP BY 1
                )
                SELECT {cat_expr} AS category_name,
                       AVG(ct.brand_cnt)
                FROM fact_sales f
                {pdim_join}
                JOIN cust_total ct ON f.customer_code = ct.customer_code
                WHERE f.core=? AND f.year_month=? AND {SALES_ONLY} AND f.rial_vat > 0 AND f.customer_code IS NOT NULL{dim}
                GROUP BY 1""",
                [name, target_month, *dargs, name, target_month, *dargs],
        ).fetchall()
        c_cross_map = {r[0]: r[1] for r in c_cross_rows}

        breakdown_category = []
        for r in cat_curr_rows:
            c_name, c_active, c_invs, c_qty, c_rial, c_skus = r
            c_prev, c_ret = cat_ret_map.get(c_name, (0, 0))
            c_churn = max(0, c_prev - c_ret)
            c_ret_rate = round((c_ret / c_prev * 100), 1) if c_prev else 0.0
            c_churn_rate = round((c_churn / c_prev * 100), 1) if c_prev else 0.0
            c_clv_qty = round(c_qty / c_active, 1) if c_active else 0.0
            c_avg_order = round(c_qty / c_invs, 1) if c_invs else 0.0
            c_avg_sku = round(c_skus / c_invs, 1) if c_invs else 0.0
            c_avg_cat = round(c_cross_map.get(c_name, 1.0), 1)
            breakdown_category.append({
                "name": c_name,
                "active_custs": c_active,
                "prev_custs": c_prev,
                "churned_custs": c_churn,
                "returning_custs": c_ret,
                "churn_rate": c_churn_rate,
                "returning_rate": c_ret_rate,
                "clv_qty": c_clv_qty,
                "avg_order_size": c_avg_order,
                "avg_sku": c_avg_sku,
                "avg_category": c_avg_cat,
                "total_rial": c_rial,
                "total_qty": c_qty,
            })

        # 6. Branch Breakdown
        branch_curr_rows = con.execute(
            f"""SELECT COALESCE(NULLIF(branch, ''), 'نامشخص') AS branch,
                       COUNT(DISTINCT customer_code) AS active_custs,
                       COUNT(DISTINCT invoice_code) AS invoices,
                       COALESCE(SUM(qty), 0) AS total_qty,
                       COALESCE(SUM(rial_vat), 0) AS total_rial,
                       COUNT(DISTINCT invoice_code || '_' || product_code) AS total_skus,
                       COUNT(DISTINCT invoice_code || '_' || COALESCE(NULLIF(brand, ''), 'نامشخص')) AS total_brands
                FROM fact_sales
                WHERE core=? AND year_month=? AND {SALES_ONLY} AND rial_vat > 0 AND customer_code IS NOT NULL{dim}
                GROUP BY 1
                ORDER BY active_custs DESC""",
            [name, target_month, *dargs],
        ).fetchall()

        branch_ret_map = {}
        if lookback_months:
            pl_br = ",".join("?" * len(lookback_months))
            br_ret_rows = con.execute(
                f"""WITH curr AS (
                        SELECT DISTINCT COALESCE(NULLIF(branch, ''), 'نامشخص') AS branch, customer_code
                        FROM fact_sales
                        WHERE core=? AND year_month=? AND {SALES_ONLY} AND rial_vat > 0 AND customer_code IS NOT NULL{dim}
                    ),
                    prev AS (
                        SELECT DISTINCT COALESCE(NULLIF(branch, ''), 'نامشخص') AS branch, customer_code
                        FROM fact_sales
                        WHERE core=? AND year_month IN ({pl_br}) AND {SALES_ONLY} AND rial_vat > 0 AND customer_code IS NOT NULL{dim}
                    )
                    SELECT p.branch,
                           COUNT(DISTINCT p.customer_code) AS prev_custs,
                           COUNT(DISTINCT c.customer_code) AS ret_custs
                    FROM prev p
                    LEFT JOIN curr c ON p.branch = c.branch AND p.customer_code = c.customer_code
                    GROUP BY 1""",
                [name, target_month, *dargs, name, *lookback_months, *dargs],
            ).fetchall()
            branch_ret_map = {r[0]: (r[1], r[2]) for r in br_ret_rows}

        breakdown_branch = []
        for r in branch_curr_rows:
            br_name, br_active, br_invs, br_qty, br_rial, br_skus, br_brands = r
            br_prev, br_ret = branch_ret_map.get(br_name, (0, 0))
            br_churn = max(0, br_prev - br_ret)
            br_ret_rate = round((br_ret / br_prev * 100), 1) if br_prev else 0.0
            br_churn_rate = round((br_churn / br_prev * 100), 1) if br_prev else 0.0
            br_clv_qty = round(br_qty / br_active, 1) if br_active else 0.0
            br_avg_order = round(br_qty / br_invs, 1) if br_invs else 0.0
            br_avg_sku = round(br_skus / br_invs, 1) if br_invs else 0.0
            br_avg_cat = round(br_brands / br_invs, 1) if br_invs else 0.0
            breakdown_branch.append({
                "name": br_name,
                "active_custs": br_active,
                "prev_custs": br_prev,
                "churned_custs": br_churn,
                "returning_custs": br_ret,
                "churn_rate": br_churn_rate,
                "returning_rate": br_ret_rate,
                "clv_qty": br_clv_qty,
                "avg_order_size": br_avg_order,
                "avg_sku": br_avg_sku,
                "avg_category": br_avg_cat,
                "total_rial": br_rial,
                "total_qty": br_qty,
            })

        # 6. Region Breakdown
        region_curr_rows = con.execute(
            f"""SELECT COALESCE(NULLIF(region, ''), 'نامشخص') AS region,
                       COUNT(DISTINCT customer_code) AS active_custs,
                       COUNT(DISTINCT invoice_code) AS invoices,
                       COALESCE(SUM(qty), 0) AS total_qty,
                       COALESCE(SUM(rial_vat), 0) AS total_rial,
                       COUNT(DISTINCT invoice_code || '_' || product_code) AS total_skus,
                       COUNT(DISTINCT invoice_code || '_' || COALESCE(NULLIF(brand, ''), 'نامشخص')) AS total_brands
                FROM fact_sales
                WHERE core=? AND year_month=? AND {SALES_ONLY} AND rial_vat > 0 AND customer_code IS NOT NULL{dim}
                GROUP BY 1
                ORDER BY active_custs DESC""",
            [name, target_month, *dargs],
        ).fetchall()

        region_ret_map = {}
        if lookback_months:
            pl_rg = ",".join("?" * len(lookback_months))
            rg_ret_rows = con.execute(
                f"""WITH curr AS (
                        SELECT DISTINCT COALESCE(NULLIF(region, ''), 'نامشخص') AS region, customer_code
                        FROM fact_sales
                        WHERE core=? AND year_month=? AND {SALES_ONLY} AND rial_vat > 0 AND customer_code IS NOT NULL{dim}
                    ),
                    prev AS (
                        SELECT DISTINCT COALESCE(NULLIF(region, ''), 'نامشخص') AS region, customer_code
                        FROM fact_sales
                        WHERE core=? AND year_month IN ({pl_rg}) AND {SALES_ONLY} AND rial_vat > 0 AND customer_code IS NOT NULL{dim}
                    )
                    SELECT p.region,
                           COUNT(DISTINCT p.customer_code) AS prev_custs,
                           COUNT(DISTINCT c.customer_code) AS ret_custs
                    FROM prev p
                    LEFT JOIN curr c ON p.region = c.region AND p.customer_code = c.customer_code
                    GROUP BY 1""",
                [name, target_month, *dargs, name, *lookback_months, *dargs],
            ).fetchall()
            region_ret_map = {r[0]: (r[1], r[2]) for r in rg_ret_rows}

        breakdown_region = []
        for r in region_curr_rows:
            rg_name, rg_active, rg_invs, rg_qty, rg_rial, rg_skus, rg_brands = r
            rg_prev, rg_ret = region_ret_map.get(rg_name, (0, 0))
            rg_churn = max(0, rg_prev - rg_ret)
            rg_ret_rate = round((rg_ret / rg_prev * 100), 1) if rg_prev else 0.0
            rg_churn_rate = round((rg_churn / rg_prev * 100), 1) if rg_prev else 0.0
            rg_clv_qty = round(rg_qty / rg_active, 1) if rg_active else 0.0
            rg_avg_order = round(rg_qty / rg_invs, 1) if rg_invs else 0.0
            rg_avg_sku = round(rg_skus / rg_invs, 1) if rg_invs else 0.0
            rg_avg_cat = round(rg_brands / rg_invs, 1) if rg_invs else 0.0
            breakdown_region.append({
                "name": rg_name,
                "active_custs": rg_active,
                "prev_custs": rg_prev,
                "churned_custs": rg_churn,
                "returning_custs": rg_ret,
                "churn_rate": rg_churn_rate,
                "returning_rate": rg_ret_rate,
                "clv_qty": rg_clv_qty,
                "avg_order_size": rg_avg_order,
                "avg_sku": rg_avg_sku,
                "avg_category": rg_avg_cat,
                "total_rial": rg_rial,
                "total_qty": rg_qty,
            })

        available_months_list = [
            {"value": m, "label": format_month_label(m)} for m in reversed(all_months)
        ]

        available_branches = list(CHAIN_REGIONS) if core == "ch" else _distinct_branches(con, name, l_scope, l_args)

        # Phase 4: Cohort Retention Matrix, RFM Segments & Personal-Cycle Early Churn Risk (R06 / N05)
        cohort_rows = con.execute(
            f"""WITH cm AS (
                    SELECT DISTINCT customer_code, year_month
                    FROM fact_sales
                    WHERE core=? AND NOT is_promo AND NOT is_return AND rial_vat > 0
                          AND customer_code IS NOT NULL AND year_month IS NOT NULL{dim}
                ),
                first_m AS (
                    SELECT customer_code, MIN(year_month) AS cohort_month
                    FROM cm GROUP BY 1
                )
                SELECT f.cohort_month, cm.year_month, COUNT(DISTINCT cm.customer_code)
                FROM cm JOIN first_m f ON f.customer_code = cm.customer_code
                GROUP BY 1, 2 ORDER BY 1 ASC, 2 ASC""",
            [name, *dargs],
        ).fetchall()
        month_pos = {m: i for i, m in enumerate(all_months)}
        cohort_map: dict[str, dict[int, int]] = {}
        for cm_month, act_month, cnt in cohort_rows:
            if cm_month in month_pos and act_month in month_pos:
                offset = month_pos[act_month] - month_pos[cm_month]
                if offset >= 0:
                    cohort_map.setdefault(cm_month, {})[offset] = int(cnt)
        cohort_retention = []
        for cm_month in sorted(cohort_map.keys())[-6:]:
            size = cohort_map[cm_month].get(0, 0)
            if size <= 0:
                continue
            cohort_retention.append({
                "cohort_month": cm_month,
                "cohort_label": format_month_label(cm_month),
                "size": size,
                "periods": [
                    {"offset": off, "buyers": cnt, "retention_pct": round(cnt / size * 100.0, 1)}
                    for off, cnt in sorted(cohort_map[cm_month].items()) if off <= 6
                ],
            })

        rfm_segments, early_churn_risk, rfm_by_segment = _compute_rfm_and_churn(con, name, dim, dargs)
        declining_customers = _compute_declining_customers(con, name, target_month, lookback_months, dim, dargs)
        rfm_ck = cache_key(
            "rfm_segments_detail",
            Request({"type": "http", "method": "GET", "path": "/", "query_string": b"", "headers": []}),
            core,
            extra=(branch or "",),
        )
        cache_set(rfm_ck, rfm_by_segment)

        res = {
            "available": True,
            "core": core,
            "core_label": CORES.get(core, core),
            "target_month": target_month,
            "target_month_label": format_month_label(target_month),
            "lookback": lookback,
            "lookback_label": lookback_label,
            "lookback_months": lookback_months,
            "selected_branch": branch,
            "available_months": available_months_list,
            "available_branches": available_branches,
            "metrics": {
                "total_customers": total_customers,
                "db_total_customers": db_total_customers or total_customers,
                "db_active_customers": db_active_customers,
                "db_inactive_customers": db_inactive_customers,
                "db_temp_customers": db_temp_customers,
                "db_editing_customers": db_editing_customers,
                "active_customers": active_customers,
                "prev_active_customers": prev_active_customers,
                "new_customers": new_customers,
                "returning_customers": returning_customers,
                "returning_rate": returning_rate,
                "churned_customers": churned_customers,
                "churn_rate": churn_rate,
                "clv_qty": clv_qty,
                "clv_rial": clv_rial,
                "avg_cat_per_customer": avg_cat_per_customer,
                "avg_order_size": avg_order_size,
                "avg_sku_per_invoice": avg_sku_per_invoice,
                "avg_cat_per_invoice": avg_cat_per_invoice,
                "total_qty": total_qty,
                "total_rial": total_rial,
                "total_invoices": total_invoices,
            },
            "breakdown_brand": breakdown_brand,
            "breakdown_category": breakdown_category,
            "breakdown_branch": breakdown_branch,
            "breakdown_region": breakdown_region,
            "by_brand": breakdown_brand,
            "by_category": breakdown_category,
            "by_branch": breakdown_branch,
            "by_region": breakdown_region,
            "cohort_retention": cohort_retention,
            "rfm_segments": rfm_segments,
            "early_churn_risk": early_churn_risk,
            "declining_customers": declining_customers,
        }
        cache_set(ck, res)
        return res
    finally:
        con.close()


@router.get("/api/analytics/churn-export")
def churn_export(request: Request, core: str = DEFAULT_CORE, target_month: str | None = None,
                 lookback: str = "prev_1m", branch: str | None = None):
    """Export full early-churn-risk and declining-customers lists to an Excel (.xlsx) workbook."""
    data = customer_metrics(request, core=core, target_month=target_month, lookback=lookback, branch=branch)
    early_rows = [
        [r["customer_code"], r["customer_name"], r.get("branch") or "", r["invoices"],
         r["avg_cycle_days"], r["days_since_last"], r["risk_ratio"], round(r["total_sales_rial"])]
        for r in data.get("early_churn_risk", [])
    ]
    declining_rows = [
        [r["customer_code"], r["customer_name"], r.get("branch") or "", r["baseline_rial"],
         r["current_rial"], r["drop_rial"], r["drop_pct"]]
        for r in data.get("declining_customers", [])
    ]
    content = build_xlsx([
        ("ریسک ریزش زودهنگام",
         ["کد مشتری", "نام مشتری", "شعبه", "تعداد فاکتور", "چرخه میانگین (روز)", "تاخیر فعلی (روز)", "نسبت ریسک", "فروش تجمعی (ریال)"],
         early_rows, [14, 28, 16, 12, 16, 14, 12, 20]),
        ("مشتریان در حال افت خرید",
         ["کد مشتری", "نام مشتری", "شعبه", "میانگین دوره قبل (ریال)", "خرید دوره جاری (ریال)", "مبلغ افت (ریال)", "درصد افت"],
         declining_rows, [14, 28, 16, 22, 22, 22, 12]),
    ])
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="churn-and-declining-customers.xlsx"'},
    )


@router.get("/api/analytics/rfm-customers")
def rfm_customers(
    request: Request,
    segment: str,
    core: str = DEFAULT_CORE,
    branch: str | None = None,
    q: str | None = None,
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
):
    """Returns RBAC-scoped customer list for a selected RFM segment."""
    if segment not in RFM_SEGMENTS:
        raise HTTPException(400, "بخش RFM نامعتبر است")
    name = _core(core)
    rfm_ck = cache_key(
        "rfm_segments_detail",
        Request({"type": "http", "method": "GET", "path": "/", "query_string": b"", "headers": []}),
        core,
        extra=(branch or "",),
    )
    rfm_by_segment = cache_get(rfm_ck)
    if rfm_by_segment is None:
        dim, dargs = _dims(request)
        if branch:
            cond, bargs = branch_filter_sql(core, [branch])
            dim += f" AND {cond}"
            dargs = list(dargs) + bargs
        con = _con()
        try:
            _, _, rfm_by_segment = _compute_rfm_and_churn(con, name, dim, dargs)
        finally:
            con.close()
        cache_set(rfm_ck, rfm_by_segment)

    items = rfm_by_segment.get(segment, [])
    if q and q.strip():
        needle = q.strip().lower()
        items = [
            r for r in items
            if needle in str(r.get("customer_code") or "").lower()
            or needle in str(r.get("customer_name") or "").lower()
            or needle in str(r.get("branch") or "").lower()
        ]
    return {
        "available": True,
        "segment": segment,
        "total": len(items),
        "items": items[offset : offset + limit],
    }


@router.get("/api/analytics/product-metrics")
def product_metrics(
    request: Request,
    core: str = DEFAULT_CORE,
    by: str = "brand",
    item_key: str | None = None,
    start: str | None = None,
    end: str | None = None,
):
    """Calculates summary KPIs, customer frequency patterns, monthly purchase/discount trends,
    and average repurchase cycles for Product and Brand analysis."""
    if by not in BREAKDOWN_BY:
        col = "brand"
    else:
        col = BREAKDOWN_BY[by]

    name = _core(core)
    rng, rargs = _range(start, end)
    dim, dargs = _dims(request)

    item_sql = ""
    item_args = []
    if item_key:
        item_sql = f" AND {col} = ?"
        item_args = [item_key]

    con = _con()
    try:
        where_scoped = f"WHERE core=? AND NOT is_promo AND NOT is_return AND rial_vat > 0{item_sql}{dim}{rng}"
        scoped_args = [name, *item_args, *dargs, *rargs]

        # 1. Top 5 Summary KPIs
        kpi_row = con.execute(
            f"""SELECT 
                COALESCE(NULLIF(SUM(qty) FILTER (WHERE NOT is_promo AND NOT is_return), 0), SUM(qty), 0),
                COALESCE(NULLIF(SUM(rial_vat) FILTER (WHERE NOT is_promo AND NOT is_return), 0), SUM(rial_vat), 0),
                COALESCE(NULLIF(COUNT(DISTINCT customer_code) FILTER (WHERE NOT is_promo AND NOT is_return), 0), COUNT(DISTINCT customer_code), 0),
                COALESCE(NULLIF(COUNT(DISTINCT visitor) FILTER (WHERE NOT is_promo AND NOT is_return AND visitor IS NOT NULL), 0), COUNT(DISTINCT visitor), 0),
                COALESCE(MAX(invoice_date) FILTER (WHERE NOT is_promo AND NOT is_return), MAX(invoice_date))
            FROM fact_sales
            WHERE core=?{item_sql}{dim}{rng}""",
            [name, *item_args, *dargs, *rargs],
        ).fetchone()

        kpis = {
            "total_cartons": float(kpi_row[0] or 0),
            "total_rial": float(kpi_row[1] or 0),
            "unique_customers": int(kpi_row[2] or 0),
            "unique_sellers": int(kpi_row[3] or 0),
            "last_purchase_date": str(kpi_row[4]) if kpi_row[4] else "—",
        }

        # 2. Customer Purchase Frequency Pattern (الگوی تناوب خرید مشتریان)
        freq_rows = con.execute(
            f"""SELECT customer_code, COUNT(DISTINCT invoice_code), MIN(jdate_key), MAX(jdate_key)
                FROM fact_sales
                {where_scoped} AND customer_code IS NOT NULL
                GROUP BY customer_code""",
            scoped_args,
        ).fetchall()

        freq_dict: dict[str, int] = {}
        for _, inv_count, min_jk, max_jk in freq_rows:
            span = _jdate_span(min_jk, max_jk)
            if inv_count <= 1 or span == 0:
                bucket = "تک خرید"
            else:
                avg_gap = span / (inv_count - 1)
                if avg_gap < 7:
                    bucket = "کمتر از ۷ روز"
                elif avg_gap <= 14:
                    bucket = "۷ تا ۱۴ روز"
                else:
                    bucket = "۱۵ تا ۳۰ روز"
            freq_dict[bucket] = freq_dict.get(bucket, 0) + 1
        total_freq_custs = sum(freq_dict.values()) or 1
        frequency_pattern = [
            {
                "interval": "کمتر از ۷ روز",
                "key": "under_7",
                "count": freq_dict.get("کمتر از ۷ روز", 0),
                "percent": round((freq_dict.get("کمتر از ۷ روز", 0) / total_freq_custs) * 100, 1),
                "color": "#10B981",
            },
            {
                "interval": "۷ تا ۱۴ روز",
                "key": "7_to_14",
                "count": freq_dict.get("۷ تا ۱۴ روز", 0),
                "percent": round((freq_dict.get("۷ تا ۱۴ روز", 0) / total_freq_custs) * 100, 1),
                "color": "#06B6D4",
            },
            {
                "interval": "۱۵ تا ۳۰ روز",
                "key": "15_to_30",
                "count": freq_dict.get("۱۵ تا ۳۰ روز", 0),
                "percent": round((freq_dict.get("۱۵ تا ۳۰ روز", 0) / total_freq_custs) * 100, 1),
                "color": "#F59E0B",
            },
            {
                "interval": "تک خرید",
                "key": "single",
                "count": freq_dict.get("تک خرید", 0),
                "percent": round((freq_dict.get("تک خرید", 0) / total_freq_custs) * 100, 1),
                "color": "#8B5CF6",
            },
        ]

        # 3 & 4. Monthly Purchase Trend and Monthly Discount Pattern
        monthly_rows = con.execute(
            f"""SELECT 
                year_month,
                COUNT(DISTINCT customer_code) FILTER (WHERE NOT is_promo AND NOT is_return AND rial_vat > 0),
                COALESCE(SUM(qty) FILTER (WHERE NOT is_promo AND NOT is_return), 0),
                COALESCE(SUM(total_discount + discount), 0),
                COALESCE(SUM(settlement_discount + total_discount + discount), 0),
                COALESCE(SUM(rial_vat), 0)
            FROM fact_sales
            WHERE core=? AND year_month IS NOT NULL{item_sql}{dim}
            GROUP BY year_month
            ORDER BY year_month ASC""",
            [name, *item_args, *dargs],
        ).fetchall()

        monthly_trend = []
        monthly_discount = []
        for mr in monthly_rows:
            ym = mr[0]
            m_label = format_month_label(ym)
            u_custs = mr[1] or 0
            cartons = mr[2] or 0
            discounts = mr[3] or 0
            promos = mr[4] or 0
            gross = mr[5] or 0

            monthly_trend.append({
                "month": ym,
                "month_label": m_label,
                "unique_customers": u_custs,
                "carton_qty": round(cartons, 1),
            })

            disc_pct = round((discounts / gross * 100), 2) if gross else 0.0
            promo_pct = round((promos / gross * 100), 2) if gross else 0.0
            monthly_discount.append({
                "month": ym,
                "month_label": m_label,
                "discount_pct": disc_pct,
                "promo_pct": promo_pct,
            })

        # 5. Item average repurchase cycle
        item_cycle_rows = con.execute(
            f"""SELECT {col}, COUNT(DISTINCT invoice_code), MIN(jdate_key), MAX(jdate_key)
                FROM fact_sales
                WHERE core=? AND NOT is_promo AND NOT is_return AND rial_vat > 0 AND {col} IS NOT NULL{dim}{rng}
                GROUP BY {col}, customer_code""",
            [name, *dargs, *rargs],
        ).fetchall()

        item_cycles_acc: dict[str, list[float]] = {}
        for itm, inv_count, min_jk, max_jk in item_cycle_rows:
            if itm is None or inv_count <= 1:
                continue
            span = _jdate_span(min_jk, max_jk)
            if span > 0:
                item_cycles_acc.setdefault(str(itm), []).append(span / (inv_count - 1))
        item_cycles = {k: round(sum(v) / len(v), 1) for k, v in item_cycles_acc.items()}

        # Overall summary cycle
        summary_cycles = [
            _jdate_span(min_jk, max_jk) / (inv_count - 1)
            for _, inv_count, min_jk, max_jk in freq_rows
            if inv_count > 1 and _jdate_span(min_jk, max_jk) > 0
        ]
        summary_cycle = round(sum(summary_cycles) / len(summary_cycles), 1) if summary_cycles else None

        # 6. SKU / Item velocity anomalies (N04) & Market Basket co-occurrence (N07 / R06)
        sku_anomalies = []
        latest_prod_jk = con.execute(
            f"SELECT MAX(jdate_key) FROM fact_sales WHERE core=? AND jdate_key IS NOT NULL{dim}{rng}",
            [name, *dargs, *rargs],
        ).fetchone()[0]
        if latest_prod_jk:
            cur_ym = str(latest_prod_jk // 100)
            as_of_d = latest_prod_jk % 100
            prev_pms = [
                r[0]
                for r in con.execute(
                    f"SELECT DISTINCT year_month FROM fact_sales WHERE core=? AND year_month < ?{dim} ORDER BY 1 DESC LIMIT 3",
                    [name, cur_ym, *dargs],
                ).fetchall()
                if r[0]
            ]
            if prev_pms:
                ph = ",".join("?" * len(prev_pms))
                arows = con.execute(
                    f"""WITH cur AS (
                            SELECT product_name, MAX(brand) AS brand, COALESCE(SUM(rial_vat), 0) AS cv
                            FROM fact_sales
                            WHERE core=? AND year_month=? AND NOT is_promo AND NOT is_return AND product_name IS NOT NULL{dim}
                            GROUP BY 1
                        ),
                        prev AS (
                            SELECT product_name, COALESCE(SUM(rial_vat), 0) / ? AS pv
                            FROM fact_sales
                            WHERE core=? AND year_month IN ({ph}) AND (jdate_key % 100) <= ?
                                  AND NOT is_promo AND NOT is_return AND product_name IS NOT NULL{dim}
                            GROUP BY 1
                        )
                        SELECT COALESCE(c.product_name, p.product_name), c.brand, COALESCE(c.cv, 0), COALESCE(p.pv, 0)
                        FROM cur c FULL OUTER JOIN prev p ON c.product_name = p.product_name
                        WHERE COALESCE(p.pv, 0) > 0""",
                    [name, cur_ym, *dargs, len(prev_pms), name, *prev_pms, as_of_d, *dargs],
                ).fetchall()
                for pname, pbrand, cv, pv in arows:
                    delta = (cv - pv) / pv
                    if delta <= -0.3 or delta >= 1.0:
                        sku_anomalies.append({
                            "product_name": pname,
                            "brand": pbrand,
                            "current_rial": round(cv),
                            "baseline_rial": round(pv),
                            "delta_pct": round(delta * 100.0, 1),
                            "direction": "drop" if delta < 0 else "spike",
                        })
                sku_anomalies.sort(key=lambda x: -abs(x["current_rial"] - x["baseline_rial"]))
                sku_anomalies = sku_anomalies[:12]

        basket_col = "main_group" if by in ("brand", "main_group", "sub_group", "product") else col
        total_baskets = con.execute(
            f"SELECT COUNT(DISTINCT invoice_code) FROM fact_sales WHERE core=? AND NOT is_promo AND NOT is_return AND invoice_code IS NOT NULL AND {basket_col} IS NOT NULL{dim}{rng}",
            [name, *dargs, *rargs],
        ).fetchone()[0]
        market_basket = []
        if total_baskets:
            pair_rows = con.execute(
                f"""WITH inv_items AS (
                        SELECT DISTINCT invoice_code, {basket_col} AS grp
                        FROM fact_sales
                        WHERE core=? AND NOT is_promo AND NOT is_return AND invoice_code IS NOT NULL AND {basket_col} IS NOT NULL{dim}{rng}
                    ),
                    counts AS (SELECT grp, COUNT(*) AS c FROM inv_items GROUP BY 1)
                    SELECT a.grp, b.grp, COUNT(*) AS both_cnt, ca.c, cb.c
                    FROM inv_items a
                    JOIN inv_items b ON a.invoice_code = b.invoice_code AND a.grp < b.grp
                    JOIN counts ca ON ca.grp = a.grp
                    JOIN counts cb ON cb.grp = b.grp
                    GROUP BY 1, 2, 4, 5
                    ORDER BY both_cnt DESC
                    LIMIT 12""",
                [name, *dargs, *rargs],
            ).fetchall()
            for ga, gb, both_c, ca_c, cb_c in pair_rows:
                support = both_c / total_baskets
                conf = both_c / ca_c if ca_c else 0.0
                prob_b = cb_c / total_baskets
                lift = (conf / prob_b) if prob_b else 0.0
                market_basket.append({
                    "item_a": ga,
                    "item_b": gb,
                    "co_invoices": int(both_c),
                    "support_pct": round(support * 100.0, 1),
                    "confidence_pct": round(conf * 100.0, 1),
                    "lift": round(lift, 2),
                })

        return {
            "available": True,
            "core": core,
            "by": by,
            "item_key": item_key,
            "kpis": kpis,
            "frequency_pattern": frequency_pattern,
            "monthly_trend": monthly_trend,
            "monthly_discount": monthly_discount,
            "item_cycles": item_cycles,
            "summary_cycle": summary_cycle,
            "sku_anomalies": sku_anomalies,
            "market_basket": market_basket,
        }
    finally:
        con.close()
