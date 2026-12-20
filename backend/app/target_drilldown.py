"""Interactive multi-level drill-down for the Target page (read-only).

Supports drilling from target dimensions (e.g. branch -> office -> brand -> product -> visitor)
while enforcing RBAC scope_clause and DuckDB hash-join safety.
"""
from __future__ import annotations

import re
from collections import defaultdict

from fastapi import HTTPException

from . import config, rbac
from .config import CORES, DB_PATH
from .db import connect
from .jalali import days_in_jalali_month, format_jdate, is_working_day
from .query_helpers import is_excluded_branch_office

KG_LEVELS = (
    "branch",
    "office",
    "brand",
    "product",
    "group",
    "category",
    "supervisor",
    "visitor",
    "line",
)
CH_LEVELS = (
    "commercial_group",
    "csp",
    "region",
    "brand",
    "product",
    "group",
    "category",
    "visitor",
)

LEVEL_LABELS: dict[str, str] = {
    "branch": "شعبه",
    "office": "دفتر",
    "brand": "برند",
    "product": "کالا",
    "group": "گروه کالا",
    "category": "دسته کالا",
    "supervisor": "سرپرست",
    "visitor": "ویزیتور",
    "line": "لاین",
    "commercial_group": "گروه تجاری",
    "csp": "فروشگاه",
    "region": "منطقه",
}

KG_FILTER_KEYS = (
    "branch",
    "office",
    "brand",
    "product",
    "group",
    "category",
    "supervisor",
    "visitor",
    "line",
    "regional_manager",
    "manager",
)
CH_FILTER_KEYS = (
    "commercial_group",
    "csp",
    "region",
    "brand",
    "product",
    "group",
    "category",
    "visitor",
)

KG_TARGET_LEVELS = frozenset({"branch", "line", "supervisor", "visitor", "group", "category"})
KG_NON_TARGET_FILTERS = frozenset({"office", "brand", "product"})
ON_TRACK, WATCH = 1.0, 0.9
UNSPECIFIED = "نامشخص"


def _table_exists(con, name: str) -> bool:
    return bool(
        con.execute(
            "SELECT COUNT(*) FROM information_schema.tables WHERE table_name=?",
            [name],
        ).fetchone()[0]
    )


def _is_working(jy: int, jm: int, d: int) -> bool:
    return is_working_day(jy, jm, d, config.HOLIDAYS)


def _status(achieved: float, expected: float) -> str | None:
    if expected <= 0:
        return None
    ratio = achieved / expected
    return "ahead" if ratio >= ON_TRACK else "near" if ratio >= WATCH else "behind"


def _target_scope_clause(alias: str = "") -> tuple[str, list]:
    p = rbac.require()
    if p.scope_mode == "office":
        prefix = f"{alias}." if alias else ""
        branches = sorted({o.split("|", 1)[0] for o in p.offices if "|" in o})
        if branches:
            return f" AND {prefix}branch IN ({','.join('?' * len(branches))})", branches
        return " AND 1=0", []
    return rbac.scope_clause(alias)


def _kg_next_levels(level: str, active_filters: dict[str, str]) -> list[str]:
    order = {
        "branch": ["office", "brand", "product", "category", "group", "supervisor", "visitor", "line"],
        "office": ["brand", "product", "category", "group", "supervisor", "visitor", "line"],
        "brand": ["product", "category", "office", "supervisor", "visitor", "line"],
        "product": ["office", "visitor", "supervisor", "line"],
        "group": ["category", "brand", "product", "office", "supervisor", "visitor"],
        "category": ["brand", "product", "office", "visitor", "supervisor"],
        "line": ["branch", "office", "brand", "product", "supervisor", "visitor"],
        "supervisor": ["visitor", "office", "brand", "product", "category"],
        "visitor": ["brand", "product", "category", "office"],
    }.get(level, ["brand", "product", "visitor"])
    used = set(active_filters.keys()) | {level}
    return [k for k in order if k not in used]


def _ch_next_levels(level: str, active_filters: dict[str, str]) -> list[str]:
    order = {
        "commercial_group": ["csp", "brand", "product", "category", "group", "region", "visitor"],
        "csp": ["brand", "product", "category", "group", "visitor"],
        "region": ["commercial_group", "csp", "brand", "product", "category", "visitor"],
        "brand": ["product", "category", "csp", "commercial_group", "visitor"],
        "product": ["csp", "commercial_group", "visitor"],
        "group": ["category", "brand", "product", "csp", "commercial_group"],
        "category": ["brand", "product", "csp", "visitor"],
        "visitor": ["csp", "brand", "product", "category"],
    }.get(level, ["brand", "product", "csp"])
    used = set(active_filters.keys()) | {level}
    return [k for k in order if k not in used]


def build_drilldown(
    core: str = "kg",
    month: str | None = None,
    level: str = "office",
    filters: dict[str, str] | None = None,
) -> dict:
    """Build multi-level drill-down breakdown for TargetPage."""
    if core not in CORES:
        raise HTTPException(400, "هسته فروش نامعتبر است")
    rbac.check_core(core)

    valid_levels = CH_LEVELS if core == "ch" else KG_LEVELS
    if level not in valid_levels:
        raise HTTPException(400, "سطح دریل‌داون نامعتبر است")
    if month is not None and (not re.fullmatch(r"\d{6}", month) or not 1 <= int(month[4:]) <= 12):
        raise HTTPException(400, "ماه باید به شکل 140507 باشد")
    if not DB_PATH.exists():
        raise HTTPException(503, "پایگاه داده هنوز ساخته نشده است")

    name = CORES[core]
    raw_filters = filters or {}
    valid_filter_keys = set(CH_FILTER_KEYS if core == "ch" else KG_FILTER_KEYS)
    flt: dict[str, str] = {k: v for k, v in raw_filters.items() if k in valid_filter_keys and v}

    con = connect(read_only=True)
    try:
        ym = month
        if not ym:
            tbl = "fact_target_chain" if core == "ch" else "fact_target"
            if _table_exists(con, tbl):
                row_m = con.execute(
                    f"SELECT MAX(month) FROM {tbl}" + (" WHERE core=?" if core != "ch" else ""),
                    [] if core == "ch" else [name],
                ).fetchone()
                ym = row_m[0] if row_m else None
            if not ym:
                row_s = con.execute("SELECT MAX(year_month) FROM fact_sales WHERE core=?", [name]).fetchone()
                ym = row_s[0] if row_s else None
        if not ym:
            return {
                "available": False,
                "core": core,
                "level": level,
                "level_label": LEVEL_LABELS.get(level, level),
                "rows": [],
            }

        s_scope, s_sargs = rbac.scope_clause("s")
        plain_s_scope, plain_s_args = rbac.scope_clause()

        # Map target_category -> product_group from fact_target (so group matches Target page)
        cat_to_group: dict[str, str] = {}
        group_to_cats: dict[str, set[str]] = defaultdict(set)
        if core == "kg" and _table_exists(con, "fact_target"):
            for tc, pg in con.execute(
                "SELECT DISTINCT target_category, product_group FROM fact_target "
                "WHERE core=? AND month=? AND target_category IS NOT NULL AND product_group IS NOT NULL",
                [name, ym],
            ).fetchall():
                cat_to_group[tc] = pg
                group_to_cats[pg].add(tc)
        elif core == "ch" and _table_exists(con, "fact_target_chain"):
            for tc, pg in con.execute(
                "SELECT DISTINCT target_category, product_group FROM fact_target_chain "
                "WHERE month=? AND target_category IS NOT NULL AND product_group IS NOT NULL",
                [ym],
            ).fetchall():
                cat_to_group[tc] = pg
                group_to_cats[pg].add(tc)

        # Resolve regional_manager / manager filter to matching branches/visitors if provided (kg)
        extra_where: list[str] = []
        extra_args: list = []

        if core == "kg":
            if "regional_manager" in flt and _table_exists(con, "dim_personnel"):
                rm_rows = con.execute(
                    "SELECT DISTINCT visitor_code, branch FROM dim_personnel WHERE regional_manager = ?",
                    [flt["regional_manager"]],
                ).fetchall()
                rm_vcs = sorted({str(r[0]) for r in rm_rows if r[0]})
                rm_brs = sorted({str(r[1]) for r in rm_rows if r[1]})
                if rm_vcs:
                    extra_where.append(f"s.visitor_code IN ({','.join('?' * len(rm_vcs))})")
                    extra_args.extend(rm_vcs)
                elif rm_brs:
                    extra_where.append(f"s.branch IN ({','.join('?' * len(rm_brs))})")
                    extra_args.extend(rm_brs)
                else:
                    extra_where.append("1=0")

            if "manager" in flt and _table_exists(con, "fact_target"):
                mg_rows = con.execute(
                    "SELECT DISTINCT branch, line FROM fact_target WHERE core=? AND month=? AND manager=?",
                    [name, ym, flt["manager"]],
                ).fetchall()
                if mg_rows:
                    pairs_sql = " OR ".join("(s.branch = ? AND s.group_name = ?)" for _ in mg_rows)
                    extra_where.append(f"({pairs_sql})")
                    for br, ln in mg_rows:
                        extra_args.extend([br, ln])
                else:
                    extra_where.append("1=0")

        # Expressions for sales dimensions (hash-join safe via d_u and aggregated d_p)
        cat_expr = "COALESCE(d_u.target_category, d_p.target_category)"
        brand_expr = "COALESCE(NULLIF(TRIM(s.brand), ''), NULLIF(TRIM(d_u.brand), ''), NULLIF(TRIM(d_p.brand), ''), 'نامشخص')"
        prod_expr = "COALESCE(NULLIF(TRIM(s.product_name), ''), s.product_code, 'نامشخص')"
        group_expr = "COALESCE(NULLIF(TRIM(d_u.main_group), ''), NULLIF(TRIM(d_p.main_group), ''), NULLIF(TRIM(s.main_group), ''), 'نامشخص')"

        filter_col_map: dict[str, str] = {
            "branch": "s.branch",
            "office": "s.account_class",
            "brand": brand_expr,
            "product": prod_expr,
            "category": cat_expr,
            "supervisor": "s.supervisor",
            "visitor": "s.visitor_code",
            "line": "s.group_name",
            "commercial_group": "s.group_name",
            "csp": "s.sales_point_name",
            "region": "COALESCE(NULLIF(TRIM(s.region), ''), s.branch)",
        }

        for fk, fv in flt.items():
            if fk in ("regional_manager", "manager"):
                continue
            if fk == "group":
                cats_for_group = sorted(group_to_cats.get(fv, set()))
                if cats_for_group:
                    extra_where.append(f"{cat_expr} IN ({','.join('?' * len(cats_for_group))})")
                    extra_args.extend(cats_for_group)
                else:
                    extra_where.append(f"{group_expr} = ?")
                    extra_args.append(fv)
            elif fk in filter_col_map:
                extra_where.append(f"{filter_col_map[fk]} = ?")
                extra_args.append(fv)

        where_sql = f"WHERE s.core = ? AND s.year_month = ?{s_scope}"
        if extra_where:
            where_sql += " AND " + " AND ".join(extra_where)
        base_args = [name, ym, *s_sargs, *extra_args]

        dim_join = """
            LEFT JOIN dim_product d_u
              ON d_u.unique_product_code = s.unique_product_code
            LEFT JOIN (
                SELECT product_code,
                       FIRST(target_category) AS target_category,
                       FIRST(brand) AS brand,
                       FIRST(main_group) AS main_group
                FROM dim_product
                WHERE product_code IS NOT NULL
                GROUP BY product_code
            ) d_p
              ON d_p.product_code = s.product_code
        """

        if level == "office":
            key_sql = "COALESCE(NULLIF(TRIM(s.account_class), ''), 'نامشخص')"
            label_sql = key_sql
            extra_sel = "ANY_VALUE(s.branch)"
        elif level == "branch":
            key_sql = "COALESCE(NULLIF(TRIM(s.branch), ''), 'نامشخص')"
            label_sql = key_sql
            extra_sel = "NULL"
        elif level == "brand":
            key_sql = brand_expr
            label_sql = brand_expr
            extra_sel = "COUNT(DISTINCT s.product_code)"
        elif level == "product":
            key_sql = prod_expr
            label_sql = prod_expr
            extra_sel = f"ANY_VALUE(s.product_code) || '||' || ANY_VALUE({brand_expr})"
        elif level == "category":
            key_sql = f"COALESCE({cat_expr}, 'سایر (بدون دسته تارگتی)')"
            label_sql = key_sql
            extra_sel = f"ANY_VALUE({brand_expr})"
        elif level == "group":
            key_sql = f"COALESCE({cat_expr}, '__none__')"
            label_sql = group_expr
            extra_sel = "NULL"
        elif level == "supervisor":
            key_sql = "COALESCE(NULLIF(TRIM(s.supervisor), ''), 'نامشخص')"
            label_sql = key_sql
            extra_sel = "ANY_VALUE(s.branch)"
        elif level == "visitor":
            key_sql = "COALESCE(NULLIF(TRIM(s.visitor_code), ''), 'نامشخص')"
            label_sql = "COALESCE(NULLIF(TRIM(ANY_VALUE(s.visitor)), ''), COALESCE(NULLIF(TRIM(s.visitor_code), ''), 'نامشخص'))"
            extra_sel = "ANY_VALUE(s.supervisor)"
        elif level == "line":
            key_sql = "COALESCE(NULLIF(TRIM(s.group_name), ''), 'نامشخص')"
            label_sql = key_sql
            extra_sel = "NULL"
        elif level == "commercial_group":
            key_sql = "COALESCE(NULLIF(TRIM(s.group_name), ''), 'نامشخص')"
            label_sql = key_sql
            extra_sel = "NULL"
        elif level == "csp":
            key_sql = "COALESCE(NULLIF(TRIM(s.sales_point_name), ''), 'نامشخص')"
            label_sql = key_sql
            extra_sel = "ANY_VALUE(s.group_name)"
        elif level == "region":
            key_sql = "COALESCE(NULLIF(TRIM(s.region), ''), NULLIF(TRIM(s.branch), ''), 'نامشخص')"
            label_sql = key_sql
            extra_sel = "NULL"
        else:
            raise HTTPException(400, "سطح دریل‌داون نامعتبر است")

        group_by_cols = "1, 2" if level == "group" else "1"
        raw_rows = con.execute(
            f"""SELECT {key_sql} AS k,
                       {label_sql} AS lbl,
                       COALESCE(SUM(s.rial_vat), 0) AS actual_rial,
                       COALESCE(SUM(CASE WHEN NOT s.is_promo THEN s.rial_vat ELSE 0 END), 0) AS net_rial,
                       COALESCE(SUM(s.qty), 0) AS qty,
                       COUNT(DISTINCT s.invoice_code) AS invoice_count,
                       COUNT(DISTINCT s.customer_code) AS customer_count,
                       {extra_sel} AS meta
                FROM fact_sales s
                {dim_join}
                {where_sql}
                GROUP BY {group_by_cols}
                ORDER BY actual_rial DESC""",
            base_args,
        ).fetchall()

        # Working-day pace metadata
        last = con.execute(
            f"SELECT MAX(jdate_key) FROM fact_sales WHERE core=?{plain_s_scope}",
            [name, *plain_s_args],
        ).fetchone()[0]

        # Optional target enrichment (kg when no non-target filter is active)
        can_enrich_target = (
            core == "kg"
            and level in KG_TARGET_LEVELS
            and not (set(flt.keys()) & KG_NON_TARGET_FILTERS)
            and _table_exists(con, "fact_target")
        )
        target_by_key: dict[str, float] = {}
        parent_target_rial: float | None = None

        if core == "kg" and not (set(flt.keys()) & KG_NON_TARGET_FILTERS) and _table_exists(con, "fact_target"):
            t_scope, t_sargs = _target_scope_clause()
            t_where = [f"core = ?", "month = ?"]
            t_args: list = [name, ym]
            t_col_map = {
                "branch": "branch",
                "line": "line",
                "supervisor": "supervisor",
                "visitor": "visitor_code",
                "group": "product_group",
                "category": "target_category",
                "manager": "manager",
            }
            for fk, fv in flt.items():
                if fk in t_col_map:
                    t_where.append(f"{t_col_map[fk]} = ?")
                    t_args.append(fv)
            t_where_sql = " AND ".join(t_where) + t_scope
            t_args.extend(t_sargs)

            pt_row = con.execute(
                f"SELECT COALESCE(SUM(target_rial), 0) FROM fact_target WHERE {t_where_sql}",
                t_args,
            ).fetchone()
            if pt_row and pt_row[0] > 0:
                parent_target_rial = float(pt_row[0])

            if can_enrich_target:
                t_grp_col = t_col_map[level]
                for tk, tr in con.execute(
                    f"SELECT {t_grp_col}, COALESCE(SUM(target_rial), 0) FROM fact_target "
                    f"WHERE {t_where_sql} AND {t_grp_col} IS NOT NULL GROUP BY 1",
                    t_args,
                ).fetchall():
                    target_by_key[str(tk)] = float(tr or 0.0)
    finally:
        con.close()

    # Post-process rows (re-aggregate `group` via cat_to_group, filter excluded offices)
    if level == "group":
        grouped: dict[str, list] = {}
        for k, lbl, act, net, qty, inv, cust, _ in raw_rows:
            gname = cat_to_group.get(k) or lbl or UNSPECIFIED
            cur = grouped.get(gname)
            if cur is None:
                grouped[gname] = [gname, gname, float(act), float(net), float(qty), int(inv), int(cust), None]
            else:
                cur[2] += float(act)
                cur[3] += float(net)
                cur[4] += float(qty)
                cur[5] += int(inv)
                cur[6] = max(cur[6], int(cust))
        processed = sorted(grouped.values(), key=lambda x: -x[2])
    else:
        processed = []
        for k, lbl, act, net, qty, inv, cust, meta in raw_rows:
            if level == "office" and core == "kg":
                br = flt.get("branch") or (str(meta) if meta else "")
                if is_excluded_branch_office(br, str(k)):
                    continue
            processed.append([str(k), str(lbl), float(act), float(net), float(qty), int(inv), int(cust), meta])

    # Working-day pace for expected_pct
    jy, jm = int(ym[:4]), int(ym[4:])
    month_days = days_in_jalali_month(jy, jm)
    last_ym, last_day = (last // 100, last % 100) if last else (0, 0)
    raw_as_of = last_day if int(ym) == last_ym else month_days if int(ym) < last_ym else 0
    as_of_day = max(0, min(raw_as_of, month_days))
    working = sum(_is_working(jy, jm, d) for d in range(1, month_days + 1))
    elapsed = sum(_is_working(jy, jm, d) for d in range(1, as_of_day + 1))
    exp_pct = elapsed / working if working else 0.0

    total_actual = sum(r[2] for r in processed)
    total_net = sum(r[3] for r in processed)
    total_qty = sum(r[4] for r in processed)
    total_invoices = sum(r[5] for r in processed)

    has_target = bool(can_enrich_target and target_by_key)
    rows_out: list[dict] = []
    seen_keys: set[str] = set()

    for k, lbl, act, net, qty, inv, cust, meta in processed:
        seen_keys.add(k)
        item: dict = {
            "key": k,
            "label": lbl,
            "actual_rial": act,
            "net_rial": net,
            "qty": qty,
            "invoice_count": inv,
            "customer_count": cust,
            "share_pct": (act / total_actual) if total_actual > 0 else 0.0,
        }
        if level == "product" and meta and "||" in str(meta):
            pcode, pbrand = str(meta).split("||", 1)
            item["product_code"] = pcode
            item["brand"] = pbrand
        elif level == "brand" and meta is not None:
            item["product_count"] = int(meta)
        elif level in ("supervisor", "visitor") and meta:
            item["sub_label"] = str(meta)
        elif level == "csp" and meta:
            item["sub_label"] = str(meta)

        if has_target:
            t_rial = target_by_key.get(k, 0.0)
            exp_rial = t_rial * exp_pct
            item["target_rial"] = t_rial
            item["achieved_pct"] = (act / t_rial) if t_rial > 0 else None
            item["expected_rial"] = exp_rial
            item["gap_rial"] = act - exp_rial
            item["status"] = _status(act, exp_rial) if t_rial > 0 else None
        rows_out.append(item)

    if has_target:
        for tk, tr in target_by_key.items():
            if tk not in seen_keys and tr > 0:
                exp_rial = tr * exp_pct
                rows_out.append({
                    "key": tk,
                    "label": tk,
                    "actual_rial": 0.0,
                    "net_rial": 0.0,
                    "qty": 0.0,
                    "invoice_count": 0,
                    "customer_count": 0,
                    "share_pct": 0.0,
                    "target_rial": tr,
                    "achieved_pct": 0.0,
                    "expected_rial": exp_rial,
                    "gap_rial": -exp_rial,
                    "status": _status(0.0, exp_rial),
                })
        rows_out.sort(key=lambda r: (-(r.get("target_rial") or 0.0), -r["actual_rial"]))

    next_levels = _ch_next_levels(level, flt) if core == "ch" else _kg_next_levels(level, flt)

    return {
        "available": True,
        "core": core,
        "month": ym,
        "as_of": format_jdate(jy, jm, as_of_day) if as_of_day else None,
        "expected_pct": exp_pct,
        "level": level,
        "level_label": LEVEL_LABELS.get(level, level),
        "filters": flt,
        "has_target": has_target,
        "next_levels": [{"key": k, "label": LEVEL_LABELS.get(k, k)} for k in next_levels],
        "summary": {
            "actual_rial": total_actual,
            "net_rial": total_net,
            "qty": total_qty,
            "invoice_count": total_invoices,
            "row_count": len(rows_out),
            "target_rial": parent_target_rial,
            "achieved_pct": (total_actual / parent_target_rial) if parent_target_rial else None,
        },
        "rows": rows_out,
    }
