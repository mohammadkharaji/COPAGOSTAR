"""Warehouse inventory analytics API (strictly separated by core: kg vs ch and user scope)."""
from __future__ import annotations

from datetime import timedelta
from typing import Any, Dict, List, Optional, Tuple

from fastapi import APIRouter, Query

from . import rbac
from .config import DEFAULT_CORE
from .jalali import gregorian_to_jalali, jalali_to_gregorian, parse_jdate
from .query_helpers import _con, _core, cache_get, cache_set, db_version, scope_signature

router = APIRouter(prefix="/api/inventory", tags=["inventory"])


def _has_inventory_table(con) -> bool:
    row = con.execute(
        "SELECT 1 FROM information_schema.tables WHERE table_name = 'fact_inventory_current'"
    ).fetchone()
    return bool(row)


def _inv_scope_clause(alias: str = "", core_name: Optional[str] = None) -> Tuple[str, List[Any]]:
    """Scope `fact_inventory_current` to the branches the current user may see (fail closed)."""
    p = rbac.require()
    prefix = f"{alias}." if alias else ""
    if p.is_admin or p.scope_mode == "all":
        return "", []
    if p.scope_mode == "branch":
        if p.branches:
            return f" AND {prefix}branch IN ({','.join('?' * len(p.branches))})", list(p.branches)
        return " AND 1=0", []
    if p.scope_mode == "office":
        brs = sorted({o.split("|", 1)[0] for o in p.offices if "|" in o})
        if brs:
            return f" AND {prefix}branch IN ({','.join('?' * len(brs))})", brs
        return " AND 1=0", []
    if p.scope_mode == "supervisor":
        if p.supervisors:
            ph = ",".join("?" * len(p.supervisors))
            if core_name:
                return (
                    f" AND {prefix}branch IN ("
                    f"SELECT DISTINCT branch FROM fact_sales WHERE core = ? AND supervisor IN ({ph}) AND branch IS NOT NULL"
                    f")",
                    [core_name, *p.supervisors],
                )
            return (
                f" AND {prefix}branch IN ("
                f"SELECT DISTINCT branch FROM fact_sales WHERE supervisor IN ({ph}) AND branch IS NOT NULL"
                f")",
                list(p.supervisors),
            )
        return " AND 1=0", []
    return " AND 1=0", []


def _base_where(
    core_key: str,
    scope_sql: str,
    scope_args: List[Any],
    warehouse_code: Optional[str] = None,
    warehouse_kind: Optional[str] = None,
    brand: Optional[str] = None,
    main_group: Optional[str] = None,
    product_class: Optional[str] = None,
    search: Optional[str] = None,
    alias: str = "",
) -> Tuple[str, List[Any]]:
    p = f"{alias}." if alias else ""
    clauses = [f"{p}core_key = ?"]
    args: List[Any] = [core_key]
    if warehouse_code:
        clauses.append(f"{p}warehouse_code = ?")
        args.append(warehouse_code.strip())
    if warehouse_kind:
        clauses.append(f"{p}warehouse_kind = ?")
        args.append(warehouse_kind.strip())
    if brand:
        clauses.append(f"{p}brand = ?")
        args.append(brand.strip())
    if main_group:
        clauses.append(f"{p}main_group = ?")
        args.append(main_group.strip())
    if product_class:
        clauses.append(f"{p}product_class = ?")
        args.append(product_class.strip())
    if search and search.strip():
        q = f"%{search.strip()}%"
        clauses.append(f"({p}product_code ILIKE ? OR {p}product_name ILIKE ? OR COALESCE({p}brand, '') ILIKE ?)")
        args.extend([q, q, q])
    sql = " AND ".join(clauses) + scope_sql
    args.extend(scope_args)
    return sql, args


def _sellable_kinds(core_key: str) -> Tuple[str, ...]:
    if core_key == "kg":
        return ("central", "branch")
    return ("chain_sales", "consignment")


def _recent_30d_bounds(con, core_name: str) -> Tuple[int, int, str]:
    """Return (start_jdate_key, end_jdate_key, latest_year_month) for the core's last 30 days."""
    row = con.execute(
        "SELECT MAX(jdate_key), MAX(year_month) FROM fact_sales WHERE core = ? AND jdate_key IS NOT NULL",
        [core_name],
    ).fetchone()
    if not row or not row[0]:
        return 0, 99999999, ""
    max_jdk = int(row[0])
    max_ym = str(row[1] or "")
    s = str(max_jdk)
    try:
        parsed = parse_jdate(f"{s[:4]}/{s[4:6]}/{s[6:8]}")
        if parsed:
            g_end = jalali_to_gregorian(*parsed)
            g_start = g_end - timedelta(days=29)
            jy, jm, jd = gregorian_to_jalali(g_start)
            return int(f"{jy}{jm:02d}{jd:02d}"), max_jdk, max_ym
    except Exception:
        pass
    return max_jdk - 100, max_jdk, max_ym


@router.get("/overview")
def inventory_overview(
    core: str = DEFAULT_CORE,
    warehouse_code: Optional[str] = None,
    warehouse_kind: Optional[str] = None,
    brand: Optional[str] = None,
    main_group: Optional[str] = None,
    product_class: Optional[str] = None,
    search: Optional[str] = None,
):
    core_name = _core(core)
    scope_sql, scope_args = _inv_scope_clause(core_name=core_name)
    ck = (
        "inv_overview", db_version(), scope_signature(), core,
        warehouse_code or "", warehouse_kind or "", brand or "",
        main_group or "", product_class or "", search or "",
    )
    if (hit := cache_get(ck)) is not None:
        return hit

    con = _con()
    try:
        if not _has_inventory_table(con):
            return {"ready": False, "core": core, "message": "جدول موجودی هنوز همگام‌سازی نشده است."}

        # Filter options (scoped to core + user scope)
        opt_where = f"core_key = ?{scope_sql}"
        opt_args = [core, *scope_args]
        warehouses = [
            {
                "warehouse_code": r[0],
                "warehouse_name": r[1],
                "warehouse_kind": r[2],
                "branch": r[3] or "",
            }
            for r in con.execute(
                f"SELECT DISTINCT warehouse_code, warehouse_name, warehouse_kind, branch "
                f"FROM fact_inventory_current WHERE {opt_where} ORDER BY warehouse_kind, warehouse_name",
                opt_args,
            ).fetchall()
        ]
        brands = [
            r[0] for r in con.execute(
                f"SELECT DISTINCT brand FROM fact_inventory_current "
                f"WHERE {opt_where} AND brand IS NOT NULL AND brand <> '' ORDER BY 1",
                opt_args,
            ).fetchall()
        ]
        main_groups = [
            r[0] for r in con.execute(
                f"SELECT DISTINCT main_group FROM fact_inventory_current "
                f"WHERE {opt_where} AND main_group IS NOT NULL AND main_group <> '' ORDER BY 1",
                opt_args,
            ).fetchall()
        ]
        product_classes = [
            r[0] for r in con.execute(
                f"SELECT DISTINCT product_class FROM fact_inventory_current "
                f"WHERE {opt_where} AND product_class IS NOT NULL AND product_class <> '' ORDER BY 1",
                opt_args,
            ).fetchall()
        ]

        where_sql, where_args = _base_where(
            core, scope_sql, scope_args,
            warehouse_code=warehouse_code, warehouse_kind=warehouse_kind,
            brand=brand, main_group=main_group, product_class=product_class,
            search=search, alias="i",
        )
        start_jdk, end_jdk, _ = _recent_30d_bounds(con, core_name)

        # Average selling price per carton (from recent sales of this core)
        price_cte = """
            WITH avg_price AS (
                SELECT
                    product_code,
                    CASE WHEN SUM(qty) > 0 THEN SUM(rial_vat) / SUM(qty) ELSE 0 END AS rial_per_carton
                FROM fact_sales
                WHERE core = ? AND jdate_key BETWEEN ? AND ? AND qty > 0 AND rial_vat > 0 AND NOT is_return
                GROUP BY product_code
            )
        """
        kpi_row = con.execute(
            f"""
            {price_cte}
            SELECT
                COALESCE(SUM(CASE WHEN i.warehouse_kind IN ('central','branch','chain_sales','consignment') THEN i.on_hand_carton ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN i.warehouse_kind IN ('central','branch','chain_sales','consignment') THEN i.reserved_carton ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN i.warehouse_kind IN ('central','branch','chain_sales','consignment') THEN i.sellable_carton ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN i.warehouse_kind IN ('central','branch','chain_sales','consignment') THEN i.sellable_carton * COALESCE(ap.rial_per_carton, 0) ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN i.warehouse_kind = 'special_unsellable' THEN i.on_hand_carton ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN i.warehouse_kind = 'special_old_price' THEN i.sellable_carton ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN i.warehouse_kind = 'factory' THEN i.on_hand_carton ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN i.warehouse_kind = 'central_payam' THEN i.on_hand_carton ELSE 0 END), 0),
                COUNT(DISTINCT CASE WHEN i.sellable > 0 AND i.warehouse_kind IN ('central','branch','chain_sales','consignment') THEN i.product_code END),
                MAX(i.synced_at),
                SUM(CASE WHEN i.on_hand < 0 OR i.sellable < 0 THEN 1 ELSE 0 END),
                COUNT(DISTINCT CASE WHEN i.on_hand > 0 AND NOT i.has_multiplier THEN i.product_code END)
            FROM fact_inventory_current i
            LEFT JOIN avg_price ap ON i.product_code = ap.product_code
            WHERE {where_sql}
            """,
            [core_name, start_jdk, end_jdk, *where_args],
        ).fetchone()

        by_warehouse = [
            {
                "warehouse_code": r[0],
                "warehouse_name": r[1],
                "storage_center": r[2] or "",
                "warehouse_kind": r[3],
                "branch": r[4] or "",
                "sku_count": int(r[5] or 0),
                "on_hand_carton": round(float(r[6] or 0), 1),
                "reserved_carton": round(float(r[7] or 0), 1),
                "sellable_carton": round(float(r[8] or 0), 1),
                "estimated_value_rial": round(float(r[9] or 0), 0),
                "last_stock_date": r[10] or "",
            }
            for r in con.execute(
                f"""
                {price_cte}
                SELECT
                    i.warehouse_code, i.warehouse_name, i.storage_center, i.warehouse_kind, i.branch,
                    COUNT(DISTINCT CASE WHEN i.on_hand > 0 THEN i.product_code END) AS skus,
                    COALESCE(SUM(i.on_hand_carton), 0),
                    COALESCE(SUM(i.reserved_carton), 0),
                    COALESCE(SUM(i.sellable_carton), 0),
                    COALESCE(SUM(i.sellable_carton * COALESCE(ap.rial_per_carton, 0)), 0),
                    MAX(i.stock_date)
                FROM fact_inventory_current i
                LEFT JOIN avg_price ap ON i.product_code = ap.product_code
                WHERE {where_sql}
                GROUP BY i.warehouse_code, i.warehouse_name, i.storage_center, i.warehouse_kind, i.branch
                ORDER BY SUM(i.sellable_carton) DESC
                """,
                [core_name, start_jdk, end_jdk, *where_args],
            ).fetchall()
        ]

        sellable_kinds = _sellable_kinds(core)
        kind_filter = "" if warehouse_kind else f" AND i.warehouse_kind IN ({','.join('?' * len(sellable_kinds))})"
        kind_args = [] if warehouse_kind else list(sellable_kinds)
        by_brand = [
            {
                "brand": r[0] or "نامشخص",
                "sku_count": int(r[1] or 0),
                "on_hand_carton": round(float(r[2] or 0), 1),
                "reserved_carton": round(float(r[3] or 0), 1),
                "sellable_carton": round(float(r[4] or 0), 1),
                "estimated_value_rial": round(float(r[5] or 0), 0),
            }
            for r in con.execute(
                f"""
                {price_cte}
                SELECT
                    COALESCE(NULLIF(i.brand, ''), 'سایر / نامشخص') AS b,
                    COUNT(DISTINCT CASE WHEN i.on_hand > 0 THEN i.product_code END),
                    COALESCE(SUM(i.on_hand_carton), 0),
                    COALESCE(SUM(i.reserved_carton), 0),
                    COALESCE(SUM(i.sellable_carton), 0),
                    COALESCE(SUM(i.sellable_carton * COALESCE(ap.rial_per_carton, 0)), 0)
                FROM fact_inventory_current i
                LEFT JOIN avg_price ap ON i.product_code = ap.product_code
                WHERE {where_sql}{kind_filter}
                GROUP BY b
                ORDER BY SUM(i.sellable_carton) DESC
                LIMIT 20
                """,
                [core_name, start_jdk, end_jdk, *where_args, *kind_args],
            ).fetchall()
        ]

        res = {
            "ready": True,
            "core": core,
            "core_name": core_name,
            "kpis": {
                "on_hand_carton": round(float(kpi_row[0] or 0), 1),
                "reserved_carton": round(float(kpi_row[1] or 0), 1),
                "sellable_carton": round(float(kpi_row[2] or 0), 1),
                "estimated_value_rial": round(float(kpi_row[3] or 0), 0),
                "special_unsellable_carton": round(float(kpi_row[4] or 0), 1),
                "special_old_price_carton": round(float(kpi_row[5] or 0), 1),
                "factory_carton": round(float(kpi_row[6] or 0), 1),
                "central_payam_carton": round(float(kpi_row[7] or 0), 1),
                "sku_count": int(kpi_row[8] or 0),
            },
            "health": {
                "synced_at": kpi_row[9] or "",
                "negative_rows": int(kpi_row[10] or 0),
                "unmapped_multiplier_skus": int(kpi_row[11] or 0),
            },
            "by_warehouse": by_warehouse,
            "by_brand": by_brand,
            "filters": {
                "warehouses": warehouses,
                "brands": brands,
                "main_groups": main_groups,
                "product_classes": product_classes,
            },
        }
        cache_set(ck, res)
        return res
    finally:
        con.close()


@router.get("/coverage")
def inventory_coverage(
    core: str = DEFAULT_CORE,
    warehouse_code: Optional[str] = None,
    brand: Optional[str] = None,
    main_group: Optional[str] = None,
    status: str = Query("all", pattern="^(all|critical|warning|healthy|overstock|dead)$"),
    search: Optional[str] = None,
    limit: int = Query(200, ge=10, le=500),
):
    core_name = _core(core)
    p = rbac.require()
    scope_sql, scope_args = _inv_scope_clause("i", core_name=core_name)
    ck = (
        "inv_coverage", db_version(), scope_signature(), core,
        warehouse_code or "", brand or "", main_group or "", status, search or "", limit,
    )
    if (hit := cache_get(ck)) is not None:
        return hit

    con = _con()
    try:
        if not _has_inventory_table(con):
            return {"ready": False, "core": core, "items": [], "summary": {}, "target_readiness": []}

        start_jdk, end_jdk, latest_ym = _recent_30d_bounds(con, core_name)
        sellable_kinds = _sellable_kinds(core)
        kind_in = ",".join("?" * len(sellable_kinds))

        # Determine if filtering to a single branch warehouse so sales velocity matches that branch
        branch_for_sales: Optional[str] = None
        if warehouse_code:
            wrow = con.execute(
                f"SELECT branch, warehouse_kind FROM fact_inventory_current i WHERE i.core_key = ? AND i.warehouse_code = ?{scope_sql} LIMIT 1",
                [core, warehouse_code.strip(), *scope_args],
            ).fetchone()
            if wrow and wrow[0] and wrow[1] in ("branch", "chain_sales", "consignment"):
                branch_for_sales = wrow[0]

        sales_branch_sql = ""
        sales_args: List[Any] = [core_name, start_jdk, end_jdk]
        if branch_for_sales:
            sales_branch_sql = " AND branch = ?"
            sales_args.append(branch_for_sales)
        elif not (p.is_admin or p.scope_mode == "all"):
            s_sql, s_args = rbac.scope_clause()
            sales_branch_sql = s_sql
            sales_args.extend(s_args)

        where_sql, where_args = _base_where(
            core, scope_sql, scope_args,
            warehouse_code=warehouse_code, brand=brand, main_group=main_group,
            search=search, alias="i",
        )

        # Central warehouse stock visibility (only for kg with scope all/admin)
        show_central = core == "kg" and (p.is_admin or p.scope_mode == "all")
        central_cte = """
            central_stock AS (
                SELECT product_code, COALESCE(SUM(sellable_carton), 0) AS central_sellable
                FROM fact_inventory_current
                WHERE core_key = 'kg' AND warehouse_code = '1'
                GROUP BY product_code
            )
        """ if show_central else """
            central_stock AS (
                SELECT CAST(NULL AS VARCHAR) AS product_code, 0.0 AS central_sellable WHERE 1=0
            )
        """

        rows = con.execute(
            f"""
            WITH inv AS (
                SELECT
                    i.product_code,
                    ANY_VALUE(i.product_name) AS product_name,
                    ANY_VALUE(i.brand) AS brand,
                    ANY_VALUE(i.main_group) AS main_group,
                    ANY_VALUE(i.main_unit) AS main_unit,
                    COALESCE(SUM(i.on_hand_carton), 0) AS on_hand_carton,
                    COALESCE(SUM(i.reserved_carton), 0) AS reserved_carton,
                    COALESCE(SUM(i.sellable_carton), 0) AS sellable_carton,
                    MAX(i.stock_date) AS last_stock_date
                FROM fact_inventory_current i
                WHERE {where_sql} AND i.warehouse_kind IN ({kind_in})
                GROUP BY i.product_code
            ),
            vel AS (
                SELECT
                    product_code,
                    SUM(qty) / 30.0 AS avg_daily_carton,
                    SUM(qty) AS sold_30d_carton,
                    SUM(rial_vat) AS sold_30d_rial
                FROM fact_sales
                WHERE core = ? AND jdate_key BETWEEN ? AND ? AND NOT is_return{sales_branch_sql}
                GROUP BY product_code
            ),
            {central_cte},
            joined AS (
                SELECT
                    inv.product_code, inv.product_name, inv.brand, inv.main_group, inv.main_unit,
                    inv.on_hand_carton, inv.reserved_carton, inv.sellable_carton, inv.last_stock_date,
                    COALESCE(vel.avg_daily_carton, 0.0) AS avg_daily_carton,
                    COALESCE(vel.sold_30d_carton, 0.0) AS sold_30d_carton,
                    COALESCE(vel.sold_30d_rial, 0.0) AS sold_30d_rial,
                    COALESCE(cs.central_sellable, 0.0) AS central_sellable_carton,
                    CASE
                        WHEN inv.sellable_carton > 0 AND COALESCE(vel.avg_daily_carton, 0) <= 0 THEN 'dead'
                        WHEN COALESCE(vel.avg_daily_carton, 0) > 0 AND inv.sellable_carton <= 0 THEN 'critical'
                        WHEN COALESCE(vel.avg_daily_carton, 0) > 0 AND (inv.sellable_carton / vel.avg_daily_carton) < 7 THEN 'critical'
                        WHEN COALESCE(vel.avg_daily_carton, 0) > 0 AND (inv.sellable_carton / vel.avg_daily_carton) < 15 THEN 'warning'
                        WHEN COALESCE(vel.avg_daily_carton, 0) > 0 AND (inv.sellable_carton / vel.avg_daily_carton) > 60 THEN 'overstock'
                        WHEN COALESCE(vel.avg_daily_carton, 0) > 0 THEN 'healthy'
                        ELSE 'healthy'
                    END AS cov_status,
                    CASE
                        WHEN COALESCE(vel.avg_daily_carton, 0) > 0 THEN inv.sellable_carton / vel.avg_daily_carton
                        ELSE NULL
                    END AS days_of_supply
                FROM inv
                LEFT JOIN vel ON inv.product_code = vel.product_code
                LEFT JOIN central_stock cs ON inv.product_code = cs.product_code
                WHERE inv.on_hand_carton > 0 OR COALESCE(vel.sold_30d_carton, 0) > 0
            )
            SELECT * FROM joined
            ORDER BY
                CASE cov_status WHEN 'critical' THEN 1 WHEN 'warning' THEN 2 WHEN 'overstock' THEN 3 WHEN 'dead' THEN 4 ELSE 5 END,
                sold_30d_rial DESC
            """,
            [*where_args, *sellable_kinds, *sales_args],
        ).fetchall()

        counts = {"critical": 0, "warning": 0, "healthy": 0, "overstock": 0, "dead": 0}
        items = []
        for r in rows:
            st = r[13]
            counts[st] = counts.get(st, 0) + 1
            if status != "all" and st != status:
                continue
            if len(items) < limit:
                items.append({
                    "product_code": r[0],
                    "product_name": r[1] or "",
                    "brand": r[2] or "",
                    "main_group": r[3] or "",
                    "main_unit": r[4] or "",
                    "on_hand_carton": round(float(r[5] or 0), 1),
                    "reserved_carton": round(float(r[6] or 0), 1),
                    "sellable_carton": round(float(r[7] or 0), 1),
                    "last_stock_date": r[8] or "",
                    "avg_daily_carton": round(float(r[9] or 0), 2),
                    "sold_30d_carton": round(float(r[10] or 0), 1),
                    "sold_30d_rial": round(float(r[11] or 0), 0),
                    "central_sellable_carton": round(float(r[12] or 0), 1) if show_central else None,
                    "status": st,
                    "days_of_supply": round(float(r[14]), 1) if r[14] is not None else None,
                })

        # Target Readiness for latest_ym (brand-level comparison)
        target_readiness = _compute_target_readiness(con, core, core_name, latest_ym, scope_sql, scope_args)

        res = {
            "ready": True,
            "core": core,
            "latest_ym": latest_ym,
            "branch_for_sales": branch_for_sales,
            "show_central": show_central,
            "summary": counts,
            "items": items,
            "target_readiness": target_readiness,
        }
        cache_set(ck, res)
        return res
    finally:
        con.close()


def _compute_target_readiness(con, core: str, core_name: str, ym: str, scope_sql: str, scope_args: List[Any]) -> List[Dict[str, Any]]:
    if not ym:
        return []
    tables = {r[0] for r in con.execute("SELECT table_name FROM information_schema.tables").fetchall()}
    sellable_kinds = _sellable_kinds(core)
    kind_in = ",".join("?" * len(sellable_kinds))

    if core == "kg" and "fact_target" in tables:
        t_scope, t_args = rbac.branch_supervisor_scope_clause()
        s_scope, s_args = rbac.scope_clause()
        chunk_id = f"target_kg_{ym}"
        rows = con.execute(
            f"""
            WITH tgt AS (
                SELECT target_category AS grp, SUM(target_rial) AS tgt_rial
                FROM fact_target
                WHERE chunk_id = ? AND target_category IS NOT NULL AND target_category <> ''{t_scope}
                GROUP BY target_category
            ),
            dp AS (
                SELECT product_code, ANY_VALUE(target_category) AS target_category
                FROM dim_product
                WHERE target_category IS NOT NULL
                GROUP BY product_code
            ),
            sls AS (
                SELECT dp.target_category AS grp, SUM(f.rial_vat) AS sold_rial, SUM(f.qty) AS sold_qty
                FROM fact_sales f
                LEFT JOIN dp ON f.product_code = dp.product_code
                WHERE f.core = ? AND f.year_month = ?{s_scope}
                GROUP BY dp.target_category
            ),
            cat_price AS (
                SELECT
                    dp.target_category AS grp,
                    CASE WHEN SUM(f.qty) > 0 THEN SUM(f.rial_vat) / SUM(f.qty) ELSE 0 END AS rial_per_carton
                FROM fact_sales f
                LEFT JOIN dp ON f.product_code = dp.product_code
                WHERE f.core = ? AND f.year_month = ? AND f.qty > 0 AND f.rial_vat > 0 AND NOT f.is_return{s_scope}
                GROUP BY dp.target_category
            ),
            inv AS (
                SELECT target_category AS grp, SUM(sellable_carton) AS stock_qty
                FROM fact_inventory_current
                WHERE core_key = 'kg' AND warehouse_kind IN ({kind_in}){scope_sql}
                GROUP BY target_category
            )
            SELECT
                tgt.grp,
                CASE WHEN COALESCE(cp.rial_per_carton, 0) > 0 THEN tgt.tgt_rial / cp.rial_per_carton ELSE 0 END AS tgt_qty,
                COALESCE(sls.sold_qty, 0) AS sold_qty,
                COALESCE(inv.stock_qty, 0) AS stock_qty
            FROM tgt
            LEFT JOIN sls ON tgt.grp = sls.grp
            LEFT JOIN cat_price cp ON tgt.grp = cp.grp
            LEFT JOIN inv ON tgt.grp = inv.grp
            WHERE COALESCE(tgt.tgt_rial, 0) > 0 AND COALESCE(cp.rial_per_carton, 0) > 0
            ORDER BY tgt.tgt_rial DESC
            LIMIT 15
            """,
            [chunk_id, *t_args, core_name, ym, *s_args, core_name, ym, *s_args, *sellable_kinds, *scope_args],
        ).fetchall()
    elif core == "ch" and "fact_target_chain" in tables:
        p = rbac.require()
        t_scope = ""
        t_args: List[Any] = []
        if not (p.is_admin or p.scope_mode == "all"):
            if p.scope_mode == "branch" and p.branches:
                t_scope = f" AND csp_name IN ({','.join('?' * len(p.branches))})"
                t_args = list(p.branches)
            else:
                t_scope = " AND 1=0"
        s_scope, s_args = rbac.scope_clause()
        rows = con.execute(
            f"""
            WITH tgt AS (
                SELECT target_category AS grp, SUM(target_qty) AS tgt_qty
                FROM fact_target_chain
                WHERE month = ? AND target_category IS NOT NULL AND target_category <> ''{t_scope}
                GROUP BY target_category
            ),
            dp AS (
                SELECT product_code, ANY_VALUE(target_category) AS target_category
                FROM dim_product
                WHERE target_category IS NOT NULL
                GROUP BY product_code
            ),
            sls AS (
                SELECT dp.target_category AS grp, SUM(f.qty) AS sold_qty
                FROM fact_sales f
                LEFT JOIN dp ON f.product_code = dp.product_code
                WHERE f.core = ? AND f.year_month = ?{s_scope}
                GROUP BY dp.target_category
            ),
            inv AS (
                SELECT target_category AS grp, SUM(sellable_carton) AS stock_qty
                FROM fact_inventory_current
                WHERE core_key = 'ch' AND warehouse_kind IN ({kind_in}){scope_sql}
                GROUP BY target_category
            )
            SELECT
                tgt.grp,
                COALESCE(tgt.tgt_qty, 0),
                COALESCE(sls.sold_qty, 0),
                COALESCE(inv.stock_qty, 0)
            FROM tgt
            LEFT JOIN sls ON tgt.grp = sls.grp
            LEFT JOIN inv ON tgt.grp = inv.grp
            WHERE COALESCE(tgt.tgt_qty, 0) > 0
            ORDER BY tgt.tgt_qty DESC
            LIMIT 15
            """,
            [ym, *t_args, core_name, ym, *s_args, *sellable_kinds, *scope_args],
        ).fetchall()
    else:
        return []

    out = []
    for name, tgt_qty, sold_qty, stock_qty in rows:
        rem = max(float(tgt_qty or 0) - float(sold_qty or 0), 0.0)
        stk = float(stock_qty or 0)
        out.append({
            "label": name,
            "target_qty": round(float(tgt_qty or 0), 1),
            "sold_qty": round(float(sold_qty or 0), 1),
            "remaining_target_qty": round(rem, 1),
            "sellable_carton": round(stk, 1),
            "gap_qty": round(stk - rem, 1),
            "sufficient": stk >= rem,
        })
    return out


@router.get("/matrix")
def inventory_matrix(
    core: str = DEFAULT_CORE,
    brand: Optional[str] = None,
    main_group: Optional[str] = None,
    warehouse_kind: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = Query(120, ge=10, le=400),
):
    core_name = _core(core)
    scope_sql, scope_args = _inv_scope_clause(core_name=core_name)
    ck = (
        "inv_matrix", db_version(), scope_signature(), core,
        brand or "", main_group or "", warehouse_kind or "", search or "", limit,
    )
    if (hit := cache_get(ck)) is not None:
        return hit

    con = _con()
    try:
        if not _has_inventory_table(con):
            return {"ready": False, "core": core, "warehouses": [], "rows": [], "special_items": []}

        where_sql, where_args = _base_where(
            core, scope_sql, scope_args,
            warehouse_kind=warehouse_kind, brand=brand, main_group=main_group, search=search,
        )
        wh_rows = con.execute(
            f"SELECT DISTINCT warehouse_code, warehouse_name, warehouse_kind "
            f"FROM fact_inventory_current WHERE {where_sql} ORDER BY warehouse_kind, warehouse_code",
            where_args,
        ).fetchall()
        warehouses = [{"warehouse_code": r[0], "warehouse_name": r[1], "warehouse_kind": r[2]} for r in wh_rows]

        raw_rows = con.execute(
            f"""
            SELECT
                product_code, ANY_VALUE(product_name), ANY_VALUE(brand), ANY_VALUE(main_group),
                warehouse_code, SUM(sellable_carton) AS qty
            FROM fact_inventory_current
            WHERE {where_sql} AND on_hand <> 0
            GROUP BY product_code, warehouse_code
            """,
            where_args,
        ).fetchall()

        by_sku: Dict[str, Dict[str, Any]] = {}
        for pcode, pname, br, grp, wcode, qty in raw_rows:
            entry = by_sku.get(pcode)
            if entry is None:
                entry = {
                    "product_code": pcode,
                    "product_name": pname or "",
                    "brand": br or "",
                    "main_group": grp or "",
                    "total_carton": 0.0,
                    "by_warehouse": {},
                }
                by_sku[pcode] = entry
            val = round(float(qty or 0), 1)
            entry["by_warehouse"][wcode] = val
            entry["total_carton"] += val

        sorted_rows = sorted(by_sku.values(), key=lambda x: x["total_carton"], reverse=True)[:limit]
        for r in sorted_rows:
            r["total_carton"] = round(r["total_carton"], 1)

        special_kinds = (
            ("special_unsellable", "special_old_price") if core == "kg"
            else ("factory", "central_payam", "consignment")
        )
        sp_in = ",".join("?" * len(special_kinds))
        special_items = [
            {
                "warehouse_code": r[0],
                "warehouse_name": r[1],
                "warehouse_kind": r[2],
                "product_code": r[3],
                "product_name": r[4] or "",
                "brand": r[5] or "",
                "main_unit": r[6] or "",
                "on_hand": round(float(r[7] or 0), 1),
                "on_hand_carton": round(float(r[8] or 0), 1),
                "sellable_carton": round(float(r[9] or 0), 1),
                "stock_date": r[10] or "",
            }
            for r in con.execute(
                f"""
                SELECT
                    warehouse_code, warehouse_name, warehouse_kind,
                    product_code, product_name, brand, main_unit,
                    on_hand, on_hand_carton, sellable_carton, stock_date
                FROM fact_inventory_current
                WHERE {where_sql} AND warehouse_kind IN ({sp_in}) AND on_hand <> 0
                ORDER BY warehouse_kind, on_hand_carton DESC
                LIMIT 150
                """,
                [*where_args, *special_kinds],
            ).fetchall()
        ]

        res = {
            "ready": True,
            "core": core,
            "core_name": core_name,
            "warehouses": warehouses,
            "rows": sorted_rows,
            "special_items": special_items,
        }
        cache_set(ck, res)
        return res
    finally:
        con.close()


@router.get("/aging")
def inventory_aging(
    core: str = DEFAULT_CORE,
    warehouse_code: Optional[str] = None,
    brand: Optional[str] = None,
    main_group: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = Query(300, ge=20, le=1000),
):
    """Slow-moving stock: for each SKU x warehouse, how long since its last sale and how much capital is frozen."""
    core_name = _core(core)
    scope_sql, scope_args = _inv_scope_clause(core_name=core_name)
    ck = (
        "inv_aging", db_version(), scope_signature(), core, _today_key(),
        warehouse_code or "", brand or "", main_group or "", search or "", limit,
    )
    if (hit := cache_get(ck)) is not None:
        return hit

    con = _con()
    try:
        if not _has_inventory_table(con):
            return {"ready": False, "core": core, "buckets": [], "items": [], "by_brand": [], "summary": {}}

        sellable_kinds = _sellable_kinds(core)
        kind_in = ",".join("?" * len(sellable_kinds))
        start_jdk, end_jdk, _ = _recent_30d_bounds(con, core_name)

        where_sql, where_args = _base_where(
            core, scope_sql, scope_args,
            warehouse_code=warehouse_code, brand=brand, main_group=main_group,
            search=search, alias="i",
        )

        price_cte = """
            WITH avg_price AS (
                SELECT product_code,
                    CASE WHEN SUM(qty) > 0 THEN SUM(rial_vat) / SUM(qty) ELSE 0 END AS rial_per_carton
                FROM fact_sales
                WHERE core = ? AND jdate_key BETWEEN ? AND ? AND qty > 0 AND rial_vat > 0 AND NOT is_return
                GROUP BY product_code
            ),
            last_sale AS (
                SELECT product_code, MAX(jdate_key) AS last_jdk
                FROM fact_sales
                WHERE core = ? AND NOT is_return AND jdate_key IS NOT NULL
                GROUP BY product_code
            )
        """
        rows = con.execute(
            f"""
            {price_cte}
            SELECT
                i.product_code,
                ANY_VALUE(i.product_name) AS product_name,
                ANY_VALUE(i.brand) AS brand,
                ANY_VALUE(i.main_group) AS main_group,
                i.warehouse_code,
                ANY_VALUE(i.warehouse_name) AS warehouse_name,
                ANY_VALUE(i.warehouse_kind) AS warehouse_kind,
                COALESCE(SUM(i.on_hand_carton), 0) AS on_hand_carton,
                COALESCE(SUM(i.sellable_carton), 0) AS sellable_carton,
                COALESCE(SUM(i.sellable_carton * COALESCE(ap.rial_per_carton, 0)), 0) AS value_rial,
                MAX(ls.last_jdk) AS last_sale_jdk,
                MAX(i.stock_date) AS stock_date
            FROM fact_inventory_current i
            LEFT JOIN avg_price ap ON i.product_code = ap.product_code
            LEFT JOIN last_sale ls ON i.product_code = ls.product_code
            WHERE {where_sql} AND i.warehouse_kind IN ({kind_in}) AND i.sellable_carton > 0
            GROUP BY i.product_code, i.warehouse_code
            """,
            [core_name, start_jdk, end_jdk, core_name, *where_args, *sellable_kinds],
        ).fetchall()

        today_j = parse_jdate(f"{str(_today_key())[:4]}/{str(_today_key())[4:6]}/{str(_today_key())[6:8]}")
        items = []
        buckets = {
            "active": {"key": "active", "label": "فعال (فروش در ۳۰ روز)", "carton": 0.0, "value_rial": 0.0, "rows": 0},
            "slow_30_60": {"key": "slow_30_60", "label": "کندگردش (۳۱ تا ۶۰ روز)", "carton": 0.0, "value_rial": 0.0, "rows": 0},
            "slow_60_90": {"key": "slow_60_90", "label": "کندگردش (۶۱ تا ۹۰ روز)", "carton": 0.0, "value_rial": 0.0, "rows": 0},
            "dead_90_180": {"key": "dead_90_180", "label": "راکد (۹۱ تا ۱۸۰ روز)", "carton": 0.0, "value_rial": 0.0, "rows": 0},
            "dead_180p": {"key": "dead_180p", "label": "راکد شدید (بیش از ۱۸۰ روز)", "carton": 0.0, "value_rial": 0.0, "rows": 0},
            "no_sale": {"key": "no_sale", "label": "بدون هیچ فروش ثبت‌شده", "carton": 0.0, "value_rial": 0.0, "rows": 0},
        }

        for r in rows:
            pcode = r[0]
            last_jdk = int(r[10]) if r[10] is not None else None
            age_days = None
            if last_jdk and today_j:
                lv = parse_jdate(f"{str(last_jdk)[:4]}/{str(last_jdk)[4:6]}/{str(last_jdk)[6:8]}")
                if lv:
                    age_days = max((jalali_to_gregorian(*today_j) - jalali_to_gregorian(*lv)).days, 0)
            if age_days is None:
                bucket = "no_sale"
                age_days = None
            elif age_days <= 30:
                bucket = "active"
            elif age_days <= 60:
                bucket = "slow_30_60"
            elif age_days <= 90:
                bucket = "slow_60_90"
            elif age_days <= 180:
                bucket = "dead_90_180"
            else:
                bucket = "dead_180p"

            carton = round(float(r[8] or 0), 1)
            value = round(float(r[9] or 0), 0)
            items.append({
                "product_code": pcode,
                "product_name": r[1] or "",
                "brand": r[2] or "",
                "main_group": r[3] or "",
                "warehouse_code": r[4],
                "warehouse_name": r[5] or "",
                "warehouse_kind": r[6] or "",
                "on_hand_carton": round(float(r[7] or 0), 1),
                "sellable_carton": carton,
                "value_rial": value,
                "last_sale_jdate": f"{str(last_jdk)[:4]}/{str(last_jdk)[4:6]}/{str(last_jdk)[6:8]}" if last_jdk else None,
                "age_days": age_days,
                "bucket": bucket,
            })
            b = buckets[bucket]
            b["carton"] = round(b["carton"] + carton, 1)
            b["value_rial"] = round(b["value_rial"] + value, 0)
            b["rows"] += 1

        # Only slow/dead rows are the actionable list; active stock is not "aging".
        slow_items = [it for it in items if it["bucket"] not in ("active",)]
        slow_items.sort(key=lambda x: (-x["value_rial"], -(x["age_days"] or 10**6)))
        slow_items = slow_items[:limit]

        # Brand-level frozen capital for the slow/dead buckets
        by_brand_map: Dict[str, Dict[str, Any]] = {}
        for it in items:
            if it["bucket"] == "active":
                continue
            key = it["brand"] or "نامشخص"
            e = by_brand_map.setdefault(key, {"brand": key, "carton": 0.0, "value_rial": 0.0, "skus": set()})
            e["carton"] += it["sellable_carton"]
            e["value_rial"] += it["value_rial"]
            e["skus"].add(it["product_code"])
        by_brand = sorted(
            (
                {"brand": v["brand"], "carton": round(v["carton"], 1), "value_rial": round(v["value_rial"], 0), "sku_count": len(v["skus"])}
                for v in by_brand_map.values()
            ),
            key=lambda x: -x["value_rial"],
        )[:15]

        total_slow_value = sum(b["value_rial"] for k, b in buckets.items() if k != "active")
        total_value = sum(b["value_rial"] for b in buckets.values())
        res = {
            "ready": True,
            "core": core,
            "core_name": core_name,
            "buckets": [
                {k: (v if k != "value_rial" else round(v, 0)) for k, v in b.items()}
                for b in buckets.values()
            ],
            "summary": {
                "total_slow_value_rial": round(total_slow_value, 0),
                "total_value_rial": round(total_value, 0),
                "slow_share_pct": round(total_slow_value / total_value * 100, 1) if total_value > 0 else 0.0,
                "dead_carton": round(buckets["dead_90_180"]["carton"] + buckets["dead_180p"]["carton"] + buckets["no_sale"]["carton"], 1),
            },
            "items": slow_items,
            "by_brand": by_brand,
            "filters": {
                "warehouses": [
                    {"warehouse_code": wr[0], "warehouse_name": wr[1], "warehouse_kind": wr[2]}
                    for wr in con.execute(
                        f"SELECT DISTINCT warehouse_code, warehouse_name, warehouse_kind FROM fact_inventory_current "
                        f"WHERE core_key = ?{scope_sql} ORDER BY warehouse_kind, warehouse_name",
                        [core, *scope_args],
                    ).fetchall()
                ],
                "brands": [
                    br[0] for br in con.execute(
                        f"SELECT DISTINCT brand FROM fact_inventory_current WHERE core_key = ? AND brand IS NOT NULL AND brand <> ''{scope_sql} ORDER BY 1",
                        [core, *scope_args],
                    ).fetchall()
                ],
            },
        }
        cache_set(ck, res)
        return res
    finally:
        con.close()


def _today_key() -> int:
    from datetime import date as _date
    from .jalali import gregorian_to_jalali as _g2j
    jy, jm, jd = _g2j(_date.today())
    return int(f"{jy}{jm:02d}{jd:02d}")


@router.get("/history")
def inventory_history(core: str = DEFAULT_CORE, warehouse_code: Optional[str] = None):
    core_name = _core(core)
    scope_sql, scope_args = _inv_scope_clause(core_name=core_name)
    con = _con()
    try:
        has_hist = bool(con.execute(
            "SELECT 1 FROM information_schema.tables WHERE table_name = 'fact_inventory_history'"
        ).fetchone())
        if not has_hist:
            return {"ready": False, "points": []}
        wh_sql = " AND warehouse_code = ?" if warehouse_code else ""
        wh_args = [warehouse_code.strip()] if warehouse_code else []
        sellable_kinds = _sellable_kinds(core)
        kind_in = ",".join("?" * len(sellable_kinds))
        rows = con.execute(
            f"""
            SELECT
                jdate_key,
                COALESCE(SUM(on_hand_carton), 0),
                COALESCE(SUM(reserved_carton), 0),
                COALESCE(SUM(sellable_carton), 0)
            FROM fact_inventory_history
            WHERE core_key = ? AND warehouse_kind IN ({kind_in}){wh_sql}{scope_sql}
            GROUP BY jdate_key
            ORDER BY jdate_key
            LIMIT 90
            """,
            [core, *sellable_kinds, *wh_args, *scope_args],
        ).fetchall()
        return {
            "ready": True,
            "points": [
                {
                    "jdate_key": int(r[0]),
                    "on_hand_carton": round(float(r[1] or 0), 1),
                    "reserved_carton": round(float(r[2] or 0), 1),
                    "sellable_carton": round(float(r[3] or 0), 1),
                }
                for r in rows
            ],
        }
    finally:
        con.close()
