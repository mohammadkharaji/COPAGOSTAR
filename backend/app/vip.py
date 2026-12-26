"""VIP Customers (مشتریان VIP) analytics, roster loader, and API router.

Combines the curated VIP customer roster (`dim_vip_customer` loaded from Excel)
with live invoice/return data from `fact_sales` (`NOT is_promo`), separating
gross sales, returns (`is_return`), and net sales/cartons.
"""
from __future__ import annotations

import io
import json
import logging
import os
import time
import zipfile
import zlib
from datetime import datetime
from pathlib import Path

from fastapi import APIRouter, HTTPException, Query, Request, Response

from . import config, rbac
from .config import DEFAULT_CORE
from .db import staged_connect
from .query_helpers import _CACHE_LOCK, _READ_CACHE, _con, _core, _range, cache_get, cache_key, cache_set, require_kg_core
from .xlsx import build_xlsx

router = APIRouter(prefix="/api/vip", tags=["vip"])
admin_router = APIRouter(prefix="/api/admin/vip", tags=["vip-admin"])

VIP_PRODUCT_GROUPS = (
    "آدامس",
    "بیسکوییت",
    "توت سوییت",
    "دراژه",
    "دسر",
    "شکلات صبحانه",
    "غلات صبحانه",
    "قهوه",
    "قهوه دان",
    "ویفر",
)

VIP_DDL = """
CREATE TABLE IF NOT EXISTS dim_vip_customer (
    customer_code VARCHAR PRIMARY KEY,
    vip_tier VARCHAR NOT NULL,
    branch VARCHAR NOT NULL,
    customer_name VARCHAR NOT NULL,
    trade_supervisor VARCHAR NOT NULL,
    sales_supervisor VARCHAR NOT NULL,
    updated_at VARCHAR
)
"""


def _norm_code(val: object) -> str:
    if val is None:
        return ""
    s = str(val).strip()
    if s.endswith(".0"):
        s = s[:-2]
    return s


def _norm_str(val: object) -> str:
    if val is None:
        return ""
    return " ".join(str(val).strip().split())


def _parse_vip_rows(rows: list[list]) -> dict[str, tuple[str, str, str, str, str]]:
    if not rows:
        return {}
    hdr = [_norm_str(c) for c in rows[0]]
    col_idx = {name: i for i, name in enumerate(hdr)}
    required = ("VIP/VIP+", "شعبه", "نام فروشگاه", "کد مشتری", "سرپرست ترید", "سرپرست فروش")
    missing = [c for c in required if c not in col_idx]
    if missing:
        raise ValueError(f"ستون‌های الزامی در فایل یافت نشد: {', '.join(missing)}")

    roster: dict[str, tuple[str, str, str, str, str]] = {}
    for row in rows[1:]:
        code = _norm_code(row[col_idx["کد مشتری"]])
        if not code or code in roster:
            continue
        tier = _norm_str(row[col_idx["VIP/VIP+"]]) or "VIP"
        branch = _norm_str(row[col_idx["شعبه"]])
        name = _norm_str(row[col_idx["نام فروشگاه"]])
        trade_sup = _norm_str(row[col_idx["سرپرست ترید"]])
        sales_sup = _norm_str(row[col_idx["سرپرست فروش"]])
        roster[code] = (tier, branch, name, trade_sup, sales_sup)
    return roster


def _write_vip_roster(roster: dict[str, tuple[str, str, str, str, str]], db_path: Path | None = None) -> int:
    if not roster:
        raise ValueError("هیچ ردیف معتبری با کد مشتری در فایل یافت نشد")
    target_db = db_path or config.DB_PATH
    now = datetime.now().isoformat(timespec="seconds")
    last_err: Exception | None = None
    for _ in range(5):
        try:
            with staged_connect(target_db) as con:
                con.execute(VIP_DDL)
                con.execute("DELETE FROM dim_vip_customer")
                con.executemany(
                    "INSERT INTO dim_vip_customer (customer_code, vip_tier, branch, customer_name, trade_supervisor, sales_supervisor, updated_at) "
                    "VALUES (?, ?, ?, ?, ?, ?, ?)",
                    [(code, t, b, n, ts, ss, now) for code, (t, b, n, ts, ss) in roster.items()],
                )
            with _CACHE_LOCK:
                _READ_CACHE.clear()
            return len(roster)
        except Exception as exc:
            last_err = exc
            time.sleep(0.2)
    raise last_err  # type: ignore[misc]


def load_vip_from_bytes(data: bytes, db_path: Path | None = None) -> int:
    """Load/refresh `dim_vip_customer` from uploaded .xlsx bytes."""
    from python_calamine import CalamineWorkbook

    wb = CalamineWorkbook.from_filelike(io.BytesIO(data))
    sheet_name = "data" if "data" in wb.sheet_names else wb.sheet_names[0]
    rows = wb.get_sheet_by_name(sheet_name).to_python()
    roster = _parse_vip_rows(rows)
    return _write_vip_roster(roster, db_path=db_path)


def load_vip_excel(excel_path: Path, db_path: Path | None = None) -> int:
    """Load/refresh `dim_vip_customer` from the `data` sheet of the VIP Excel workbook."""
    if not excel_path.exists():
        raise FileNotFoundError(f"VIP Excel file not found: {excel_path}")
    return load_vip_from_bytes(excel_path.read_bytes(), db_path=db_path)


def build_vip_template_xlsx(include_current: bool = True) -> bytes:
    """Build a styled RTL .xlsx template (and current VIP roster if loaded) using app.xlsx.build_xlsx."""
    headers = ["VIP/VIP+", "شعبه", "نام فروشگاه", "کد مشتری", "سرپرست ترید", "سرپرست فروش"]
    rows: list[list] = []
    if include_current and config.DB_PATH.exists():
        try:
            with _con() as con:
                if _has_vip_table(con):
                    v_sql, v_args = _vip_scope_clause("") if rbac.CURRENT.get() is not None else ("", [])
                    rows = [
                        list(r)
                        for r in con.execute(
                            f"SELECT vip_tier, branch, customer_name, customer_code, trade_supervisor, sales_supervisor "
                            f"FROM dim_vip_customer WHERE 1=1{v_sql} ORDER BY vip_tier DESC, branch, customer_name",
                            v_args,
                        ).fetchall()
                    ]
        except Exception:
            rows = []

    if not rows:
        rows = [
            ["VIP+", "تهران", "فروشگاه نمونه ۱", "2141263943", "حمید نوری", "رضا زندی"],
            ["VIP", "اصفهان", "فروشگاه نمونه ۲", "425979", "پیمان حیدرزاده", "احمدرضا سبحانی"],
        ]

    guide_headers = ["نام ستون", "الزامی", "توضیح و مقادیر مجاز", "مثال"]
    guide_rows = [
        ["VIP/VIP+", "بله", "سطح مشتری در باشگاه VIP: فقط VIP یا VIP+", "VIP+"],
        ["شعبه", "بله", "نام شعبه توزیع (مطابق نام شعب سیستم)", "تهران"],
        ["نام فروشگاه", "بله", "نام کامل فروشگاه یا مشتری", "فروشگاه نمونه ۱"],
        ["کد مشتری", "بله", "کد یکتای مشتری در سیستم (بدون تکرار)", "2141263943"],
        ["سرپرست ترید", "بله", "نام سرپرست ترید (فقط برای منوی VIP و فیلتر دسترسی)", "حمید نوری"],
        ["سرپرست فروش", "بله", "نام سرپرست فروش شعبه", "رضا زندی"],
    ]

    return build_xlsx([
        ("data", headers, rows, [14, 16, 44, 18, 22, 24]),
        ("راهنما", guide_headers, guide_rows, [18, 10, 52, 22]),
    ])


def _has_vip_table(con) -> bool:
    row = con.execute(
        "SELECT 1 FROM information_schema.tables WHERE table_name = 'dim_vip_customer'"
    ).fetchone()
    return row is not None


def _vip_scope_clause(alias: str = "v") -> tuple[str, list]:
    """Row-level scope for VIP endpoints: normal scope_clause + trade_supervisor filter (VIP menu only)."""
    p = rbac.require()
    prefix = f"{alias}." if alias else ""
    sql_parts: list[str] = []
    args: list = []

    if p.scope_mode == "branch":
        if p.branches:
            sql_parts.append(f" AND {prefix}branch IN ({','.join('?' * len(p.branches))})")
            args.extend(p.branches)
        else:
            sql_parts.append(" AND 1=0")
    elif p.scope_mode == "supervisor":
        if p.supervisors:
            sql_parts.append(f" AND {prefix}sales_supervisor IN ({','.join('?' * len(p.supervisors))})")
            args.extend(p.supervisors)
        else:
            sql_parts.append(" AND 1=0")
    elif p.scope_mode == "office":
        sql_parts.append(" AND 1=0")

    if not p.is_admin and not p.superadmin and p.trade_supervisors:
        sql_parts.append(f" AND {prefix}trade_supervisor IN ({','.join('?' * len(p.trade_supervisors))})")
        args.extend(p.trade_supervisors)

    return "".join(sql_parts), args


def _vip_roster_filters(
    vip_tier: str | None,
    trade_supervisor: str | None,
    branch: str | None,
    sales_supervisor: str | None,
    alias: str = "v",
) -> tuple[str, list]:
    prefix = f"{alias}." if alias else ""
    sql, args = _vip_scope_clause(alias)
    for val, col in (
        (vip_tier, "vip_tier"),
        (trade_supervisor, "trade_supervisor"),
        (branch, "branch"),
        (sales_supervisor, "sales_supervisor"),
    ):
        if val and val != "all":
            vals = [x.strip() for x in val.split(",") if x.strip()]
            if vals:
                sql += f" AND {prefix}{col} IN ({','.join('?' * len(vals))})"
                args.extend(vals)
    return sql, args


def _sales_period_filters(
    core_val: str,
    month: str | None,
    start: str | None,
    end: str | None,
    main_group: str | None,
    alias: str = "f",
) -> tuple[str, list]:
    prefix = f"{alias}." if alias else ""
    sql = f" AND {prefix}core = ? AND NOT {prefix}is_promo"
    args: list = [core_val]
    if month and month != "all":
        months = [m.strip() for m in month.split(",") if m.strip()]
        if months:
            sql += f" AND {prefix}year_month IN ({','.join('?' * len(months))})"
            args.extend(months)
    r_sql, r_args = _range(start, end)
    if r_sql:
        sql += r_sql.replace("jdate_key", f"{prefix}jdate_key")
        args.extend(r_args)
    if main_group and main_group != "all":
        groups = [g.strip() for g in main_group.split(",") if g.strip()]
        if groups:
            sql += f" AND REPLACE(COALESCE({prefix}main_group, ''), 'گروه ', '') IN ({','.join('?' * len(groups))})"
            args.extend(groups)
    return sql, args


def _pct(num: float, den: float) -> float:
    return round((num / den) * 100.0, 2) if den > 0 else 0.0


@router.get("/filters")
def vip_filters(request: Request, core: str = DEFAULT_CORE):
    require_kg_core(core)
    core_val = _core(core)
    p = rbac.require()
    key = cache_key("vip_filters", request, core_val, (p.trade_supervisors,))
    cached = cache_get(key)
    if cached is not None:
        return cached

    with _con() as con:
        if not _has_vip_table(con):
            return {
                "ready": False,
                "vip_tiers": [],
                "trade_supervisors": [],
                "branches": [],
                "sales_supervisors": [],
                "product_groups": list(VIP_PRODUCT_GROUPS),
                "months": [],
            }
        v_sql, v_args = _vip_scope_clause("v")
        tiers = [r[0] for r in con.execute(f"SELECT DISTINCT v.vip_tier FROM dim_vip_customer v WHERE 1=1{v_sql} ORDER BY 1", v_args).fetchall()]
        trade_sups = [r[0] for r in con.execute(f"SELECT DISTINCT v.trade_supervisor FROM dim_vip_customer v WHERE 1=1{v_sql} ORDER BY 1", v_args).fetchall()]
        branches = [r[0] for r in con.execute(f"SELECT DISTINCT v.branch FROM dim_vip_customer v WHERE 1=1{v_sql} ORDER BY 1", v_args).fetchall()]
        sales_sups = [r[0] for r in con.execute(f"SELECT DISTINCT v.sales_supervisor FROM dim_vip_customer v WHERE 1=1{v_sql} ORDER BY 1", v_args).fetchall()]
        months = [r[0] for r in con.execute("SELECT DISTINCT year_month FROM fact_sales WHERE core = ? AND year_month IS NOT NULL ORDER BY 1", [core_val]).fetchall()]

    out = {
        "ready": True,
        "vip_tiers": tiers,
        "trade_supervisors": trade_sups,
        "branches": branches,
        "sales_supervisors": sales_sups,
        "product_groups": list(VIP_PRODUCT_GROUPS),
        "months": months,
    }
    cache_set(key, out)
    return out


@router.get("/summary")
def vip_summary(
    request: Request,
    core: str = DEFAULT_CORE,
    month: str | None = None,
    start: str | None = None,
    end: str | None = None,
    vip_tier: str | None = None,
    trade_supervisor: str | None = None,
    branch: str | None = None,
    sales_supervisor: str | None = None,
    main_group: str | None = None,
    group_by: str = Query("trade_supervisor", pattern="^(trade_supervisor|branch|sales_supervisor)$"),
):
    core_val = _core(core)
    require_kg_core(core)
    p = rbac.require()
    key = cache_key(
        "vip_summary",
        request,
        core_val,
        (p.trade_supervisors, month, start, end, vip_tier, trade_supervisor, branch, sales_supervisor, main_group, group_by),
    )
    cached = cache_get(key)
    if cached is not None:
        return cached

    with _con() as con:
        if not _has_vip_table(con):
            raise HTTPException(503, "جدول مشتریان VIP هنوز بارگذاری نشده است")

        v_sql, v_args = _vip_roster_filters(vip_tier, trade_supervisor, branch, sales_supervisor, "v")
        s_sql, s_args = _sales_period_filters(core_val, month, start, end, main_group, "f")

        # 1. Roster totals (denominator never inflates across months or product groups)
        roster_row = con.execute(
            f"""
            SELECT
                COUNT(DISTINCT v.customer_code) AS total_vips,
                COUNT(DISTINCT CASE WHEN v.vip_tier = 'VIP' THEN v.customer_code END) AS vip_count,
                COUNT(DISTINCT CASE WHEN v.vip_tier = 'VIP+' THEN v.customer_code END) AS vip_plus_count
            FROM dim_vip_customer v
            WHERE 1=1{v_sql}
            """,
            v_args,
        ).fetchone()
        total_vips = int(roster_row[0] or 0)
        vip_count = int(roster_row[1] or 0)
        vip_plus_count = int(roster_row[2] or 0)

        # 2. Overall sales & returns KPIs
        sales_row = con.execute(
            f"""
            SELECT
                COUNT(DISTINCT CASE WHEN NOT f.is_return AND f.rial_vat > 0 THEN f.customer_code END) AS buying_vips,
                COALESCE(SUM(CASE WHEN NOT f.is_return THEN f.rial_vat ELSE 0 END), 0) AS gross_rial,
                COALESCE(ABS(SUM(CASE WHEN f.is_return THEN f.rial_vat ELSE 0 END)), 0) AS return_rial,
                COALESCE(SUM(f.rial_vat), 0) AS net_rial,
                COALESCE(SUM(CASE WHEN NOT f.is_return THEN f.qty ELSE 0 END), 0) AS gross_qty,
                COALESCE(ABS(SUM(CASE WHEN f.is_return THEN f.qty ELSE 0 END)), 0) AS return_qty,
                COALESCE(SUM(f.qty), 0) AS net_qty
            FROM dim_vip_customer v
            JOIN fact_sales f ON f.customer_code = v.customer_code
            WHERE 1=1{v_sql}{s_sql}
            """,
            v_args + s_args,
        ).fetchone()

        buying_vips = int(sales_row[0] or 0)
        gross_rial = float(sales_row[1] or 0)
        return_rial = float(sales_row[2] or 0)
        net_rial = float(sales_row[3] or 0)
        gross_qty = float(sales_row[4] or 0)
        return_qty = float(sales_row[5] or 0)
        net_qty = float(sales_row[6] or 0)

        kpis = {
            "total_vips": total_vips,
            "vip_count": vip_count,
            "vip_plus_count": vip_plus_count,
            "buying_vips": buying_vips,
            "non_buying_vips": max(total_vips - buying_vips, 0),
            "coverage_pct": _pct(buying_vips, total_vips),
            "gross_rial": gross_rial,
            "return_rial": return_rial,
            "net_rial": net_rial,
            "gross_qty": gross_qty,
            "return_qty": return_qty,
            "net_qty": net_qty,
            "return_pct": _pct(return_rial, gross_rial),
        }

        # 3. Tier split (VIP vs VIP+) & Trade supervisor split
        def _dim_breakdown(dim_col: str) -> list[dict]:
            rows = con.execute(
                f"""
                WITH roster AS (
                    SELECT {dim_col} AS grp, COUNT(DISTINCT customer_code) AS total_vips
                    FROM dim_vip_customer v
                    WHERE 1=1{v_sql}
                    GROUP BY {dim_col}
                ),
                sales AS (
                    SELECT
                        v.{dim_col} AS grp,
                        COUNT(DISTINCT CASE WHEN NOT f.is_return AND f.rial_vat > 0 THEN f.customer_code END) AS buying_vips,
                        COALESCE(SUM(CASE WHEN NOT f.is_return THEN f.rial_vat ELSE 0 END), 0) AS gross_rial,
                        COALESCE(ABS(SUM(CASE WHEN f.is_return THEN f.rial_vat ELSE 0 END)), 0) AS return_rial,
                        COALESCE(SUM(f.rial_vat), 0) AS net_rial,
                        COALESCE(SUM(CASE WHEN NOT f.is_return THEN f.qty ELSE 0 END), 0) AS gross_qty,
                        COALESCE(ABS(SUM(CASE WHEN f.is_return THEN f.qty ELSE 0 END)), 0) AS return_qty,
                        COALESCE(SUM(f.qty), 0) AS net_qty
                    FROM dim_vip_customer v
                    JOIN fact_sales f ON f.customer_code = v.customer_code
                    WHERE 1=1{v_sql}{s_sql}
                    GROUP BY v.{dim_col}
                )
                SELECT
                    r.grp,
                    r.total_vips,
                    COALESCE(s.buying_vips, 0),
                    COALESCE(s.gross_rial, 0),
                    COALESCE(s.return_rial, 0),
                    COALESCE(s.net_rial, 0),
                    COALESCE(s.gross_qty, 0),
                    COALESCE(s.return_qty, 0),
                    COALESCE(s.net_qty, 0)
                FROM roster r
                LEFT JOIN sales s ON s.grp = r.grp
                ORDER BY COALESCE(s.net_rial, 0) DESC, r.total_vips DESC
                """,
                v_args + v_args + s_args,
            ).fetchall()
            out_list = []
            for r in rows:
                tv, bv = int(r[1] or 0), int(r[2] or 0)
                gr, rr = float(r[3] or 0), float(r[4] or 0)
                out_list.append({
                    "name": r[0] or "نامشخص",
                    "total_vips": tv,
                    "buying_vips": bv,
                    "coverage_pct": _pct(bv, tv),
                    "gross_rial": gr,
                    "return_rial": rr,
                    "net_rial": float(r[5] or 0),
                    "gross_qty": float(r[6] or 0),
                    "return_qty": float(r[7] or 0),
                    "net_qty": float(r[8] or 0),
                    "return_pct": _pct(rr, gr),
                })
            return out_list

        tier_split = _dim_breakdown("vip_tier")
        trade_split = _dim_breakdown("trade_supervisor")
        matrix = _dim_breakdown(group_by)

        # 4. Matrix × Product Group breakdown (for expandable rows / cross-tab)
        pg_placeholders = ",".join("?" * len(VIP_PRODUCT_GROUPS))
        pg_matrix_rows = con.execute(
            f"""
            SELECT
                v.{group_by} AS grp,
                REPLACE(COALESCE(f.main_group, ''), 'گروه ', '') AS pg,
                COUNT(DISTINCT CASE WHEN NOT f.is_return AND f.rial_vat > 0 THEN f.customer_code END) AS buying_vips,
                COALESCE(SUM(CASE WHEN NOT f.is_return THEN f.rial_vat ELSE 0 END), 0) AS gross_rial,
                COALESCE(ABS(SUM(CASE WHEN f.is_return THEN f.rial_vat ELSE 0 END)), 0) AS return_rial,
                COALESCE(SUM(f.rial_vat), 0) AS net_rial,
                COALESCE(SUM(CASE WHEN NOT f.is_return THEN f.qty ELSE 0 END), 0) AS gross_qty,
                COALESCE(ABS(SUM(CASE WHEN f.is_return THEN f.qty ELSE 0 END)), 0) AS return_qty,
                COALESCE(SUM(f.qty), 0) AS net_qty
            FROM dim_vip_customer v
            JOIN fact_sales f ON f.customer_code = v.customer_code
            WHERE 1=1{v_sql}{s_sql}
              AND REPLACE(COALESCE(f.main_group, ''), 'گروه ', '') IN ({pg_placeholders})
            GROUP BY v.{group_by}, REPLACE(COALESCE(f.main_group, ''), 'گروه ', '')
            """,
            v_args + s_args + list(VIP_PRODUCT_GROUPS),
        ).fetchall()

        pg_by_grp: dict[str, dict[str, dict]] = {}
        for r in pg_matrix_rows:
            gname = r[0] or "نامشخص"
            pg = r[1]
            pg_by_grp.setdefault(gname, {})[pg] = {
                "product_group": pg,
                "buying_vips": int(r[2] or 0),
                "gross_rial": float(r[3] or 0),
                "return_rial": float(r[4] or 0),
                "net_rial": float(r[5] or 0),
                "gross_qty": float(r[6] or 0),
                "return_qty": float(r[7] or 0),
                "net_qty": float(r[8] or 0),
            }
        for row in matrix:
            tv = row["total_vips"]
            grp_pgs = pg_by_grp.get(row["name"], {})
            row["product_groups"] = [
                {
                    **grp_pgs.get(pg, {
                        "product_group": pg,
                        "buying_vips": 0,
                        "gross_rial": 0.0,
                        "return_rial": 0.0,
                        "net_rial": 0.0,
                        "gross_qty": 0.0,
                        "return_qty": 0.0,
                        "net_qty": 0.0,
                    }),
                    "coverage_pct": _pct(grp_pgs.get(pg, {}).get("buying_vips", 0), tv),
                }
                for pg in VIP_PRODUCT_GROUPS
            ]

        # 5. Product group summary across all selected VIPs
        pg_rows = con.execute(
            f"""
            SELECT
                REPLACE(COALESCE(f.main_group, ''), 'گروه ', '') AS pg,
                COUNT(DISTINCT CASE WHEN NOT f.is_return AND f.rial_vat > 0 THEN f.customer_code END) AS buying_vips,
                COALESCE(SUM(CASE WHEN NOT f.is_return THEN f.rial_vat ELSE 0 END), 0) AS gross_rial,
                COALESCE(ABS(SUM(CASE WHEN f.is_return THEN f.rial_vat ELSE 0 END)), 0) AS return_rial,
                COALESCE(SUM(f.rial_vat), 0) AS net_rial,
                COALESCE(SUM(CASE WHEN NOT f.is_return THEN f.qty ELSE 0 END), 0) AS gross_qty,
                COALESCE(ABS(SUM(CASE WHEN f.is_return THEN f.qty ELSE 0 END)), 0) AS return_qty,
                COALESCE(SUM(f.qty), 0) AS net_qty
            FROM dim_vip_customer v
            JOIN fact_sales f ON f.customer_code = v.customer_code
            WHERE 1=1{v_sql}{s_sql}
              AND REPLACE(COALESCE(f.main_group, ''), 'گروه ', '') IN ({pg_placeholders})
            GROUP BY REPLACE(COALESCE(f.main_group, ''), 'گروه ', '')
            """,
            v_args + s_args + list(VIP_PRODUCT_GROUPS),
        ).fetchall()
        pg_map = {r[0]: r for r in pg_rows}
        product_groups = []
        for pg in VIP_PRODUCT_GROUPS:
            r = pg_map.get(pg)
            bv = int(r[1] or 0) if r else 0
            gr = float(r[2] or 0) if r else 0.0
            rr = float(r[3] or 0) if r else 0.0
            product_groups.append({
                "product_group": pg,
                "total_vips": total_vips,
                "buying_vips": bv,
                "coverage_pct": _pct(bv, total_vips),
                "gross_rial": gr,
                "return_rial": rr,
                "net_rial": float(r[4] or 0) if r else 0.0,
                "gross_qty": float(r[5] or 0) if r else 0.0,
                "return_qty": float(r[6] or 0) if r else 0.0,
                "net_qty": float(r[7] or 0) if r else 0.0,
                "return_pct": _pct(rr, gr),
            })
        product_groups.sort(key=lambda x: x["net_rial"], reverse=True)

        # 6. Monthly trend (ignoring `month` filter so trend always shows full trajectory)
        t_sql, t_args = _sales_period_filters(core_val, None, start, end, main_group, "f")
        trend_rows = con.execute(
            f"""
            SELECT
                f.year_month,
                COUNT(DISTINCT CASE WHEN NOT f.is_return AND f.rial_vat > 0 THEN f.customer_code END) AS buying_vips,
                COALESCE(SUM(CASE WHEN NOT f.is_return THEN f.rial_vat ELSE 0 END), 0) AS gross_rial,
                COALESCE(ABS(SUM(CASE WHEN f.is_return THEN f.rial_vat ELSE 0 END)), 0) AS return_rial,
                COALESCE(SUM(f.rial_vat), 0) AS net_rial,
                COALESCE(SUM(f.qty), 0) AS net_qty
            FROM dim_vip_customer v
            JOIN fact_sales f ON f.customer_code = v.customer_code
            WHERE 1=1{v_sql}{t_sql} AND f.year_month IS NOT NULL
            GROUP BY f.year_month
            ORDER BY f.year_month
            """,
            v_args + t_args,
        ).fetchall()
        monthly_trend = [
            {
                "year_month": r[0],
                "total_vips": total_vips,
                "buying_vips": int(r[1] or 0),
                "coverage_pct": _pct(int(r[1] or 0), total_vips),
                "gross_rial": float(r[2] or 0),
                "return_rial": float(r[3] or 0),
                "net_rial": float(r[4] or 0),
                "net_qty": float(r[5] or 0),
            }
            for r in trend_rows
        ]

    out = {
        "kpis": kpis,
        "tier_split": tier_split,
        "trade_split": trade_split,
        "matrix": matrix,
        "product_groups": product_groups,
        "monthly_trend": monthly_trend,
    }
    cache_set(key, out)
    return out


@router.get("/customers")
def vip_customers(
    request: Request,
    core: str = DEFAULT_CORE,
    month: str | None = None,
    start: str | None = None,
    end: str | None = None,
    vip_tier: str | None = None,
    trade_supervisor: str | None = None,
    branch: str | None = None,
    sales_supervisor: str | None = None,
    main_group: str | None = None,
    buying_status: str = Query("all", pattern="^(all|buying|non_buying|has_returns)$"),
    search: str | None = None,
    sort: str = Query("net_rial", pattern="^(net_rial|gross_rial|net_qty|return_rial|last_purchase|active_groups)$"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
):
    core_val = _core(core)
    require_kg_core(core)
    p = rbac.require()
    key = cache_key(
        "vip_customers",
        request,
        core_val,
        (p.trade_supervisors, month, start, end, vip_tier, trade_supervisor, branch, sales_supervisor, main_group, buying_status, search, sort, limit, offset),
    )
    cached = cache_get(key)
    if cached is not None:
        return cached

    with _con() as con:
        if not _has_vip_table(con):
            raise HTTPException(503, "جدول مشتریان VIP هنوز بارگذاری نشده است")

        v_sql, v_args = _vip_roster_filters(vip_tier, trade_supervisor, branch, sales_supervisor, "v")
        if search and search.strip():
            q = f"%{search.strip()}%"
            v_sql += " AND (v.customer_name LIKE ? OR v.customer_code LIKE ?)"
            v_args.extend([q, q])

        s_sql, s_args = _sales_period_filters(core_val, month, start, end, main_group, "f")
        pg_placeholders = ",".join("?" * len(VIP_PRODUCT_GROUPS))

        status_having = ""
        if buying_status == "buying":
            status_having = "WHERE COALESCE(s.gross_rial, 0) > 0"
        elif buying_status == "non_buying":
            status_having = "WHERE COALESCE(s.gross_rial, 0) <= 0"
        elif buying_status == "has_returns":
            status_having = "WHERE COALESCE(s.return_rial, 0) > 0"

        order_map = {
            "net_rial": "net_rial DESC, v.customer_code",
            "gross_rial": "gross_rial DESC, v.customer_code",
            "net_qty": "net_qty DESC, v.customer_code",
            "return_rial": "return_rial DESC, v.customer_code",
            "last_purchase": "COALESCE(last_purchase_date, 0) DESC, net_rial DESC",
            "active_groups": "active_groups_count DESC, net_rial DESC",
        }
        order_sql = order_map[sort]

        base_cte = f"""
            WITH agg AS (
                SELECT
                    f.customer_code,
                    MAX(CASE WHEN NOT f.is_return AND f.rial_vat > 0 THEN f.jdate_key END) AS last_purchase_date,
                    COUNT(DISTINCT CASE
                        WHEN NOT f.is_return AND f.rial_vat > 0
                             AND REPLACE(COALESCE(f.main_group, ''), 'گروه ', '') IN ({pg_placeholders})
                        THEN REPLACE(COALESCE(f.main_group, ''), 'گروه ', '')
                    END) AS active_groups_count,
                    COUNT(DISTINCT CASE WHEN NOT f.is_return THEN f.invoice_code END) AS invoice_count,
                    COALESCE(SUM(CASE WHEN NOT f.is_return THEN f.rial_vat ELSE 0 END), 0) AS gross_rial,
                    COALESCE(ABS(SUM(CASE WHEN f.is_return THEN f.rial_vat ELSE 0 END)), 0) AS return_rial,
                    COALESCE(SUM(f.rial_vat), 0) AS net_rial,
                    COALESCE(SUM(CASE WHEN NOT f.is_return THEN f.qty ELSE 0 END), 0) AS gross_qty,
                    COALESCE(ABS(SUM(CASE WHEN f.is_return THEN f.qty ELSE 0 END)), 0) AS return_qty,
                    COALESCE(SUM(f.qty), 0) AS net_qty
                FROM fact_sales f
                JOIN dim_vip_customer v ON v.customer_code = f.customer_code
                WHERE 1=1{v_sql}{s_sql}
                GROUP BY f.customer_code
            )
        """
        cte_args = list(VIP_PRODUCT_GROUPS) + v_args + s_args

        total_count = int(
            con.execute(
                f"{base_cte} SELECT COUNT(*) FROM dim_vip_customer v LEFT JOIN agg s ON s.customer_code = v.customer_code {status_having}"
                + (" AND " if status_having else " WHERE ")
                + f"1=1{v_sql}",
                cte_args + v_args,
            ).fetchone()[0]
        )

        rows = con.execute(
            f"""
            {base_cte}
            SELECT
                v.customer_code,
                v.customer_name,
                v.vip_tier,
                v.branch,
                v.trade_supervisor,
                v.sales_supervisor,
                s.last_purchase_date,
                COALESCE(s.active_groups_count, 0) AS active_groups_count,
                COALESCE(s.invoice_count, 0) AS invoice_count,
                COALESCE(s.gross_rial, 0) AS gross_rial,
                COALESCE(s.return_rial, 0) AS return_rial,
                COALESCE(s.net_rial, 0) AS net_rial,
                COALESCE(s.gross_qty, 0) AS gross_qty,
                COALESCE(s.return_qty, 0) AS return_qty,
                COALESCE(s.net_qty, 0) AS net_qty
            FROM dim_vip_customer v
            LEFT JOIN agg s ON s.customer_code = v.customer_code
            {status_having}
            {"AND" if status_having else "WHERE"} 1=1{v_sql}
            ORDER BY {order_sql}
            LIMIT ? OFFSET ?
            """,
            cte_args + v_args + [limit, offset],
        ).fetchall()

    items = [
        {
            "customer_code": r[0],
            "customer_name": r[1],
            "vip_tier": r[2],
            "branch": r[3],
            "trade_supervisor": r[4],
            "sales_supervisor": r[5],
            "last_purchase_date": int(r[6]) if r[6] else None,
            "active_groups_count": int(r[7] or 0),
            "invoice_count": int(r[8] or 0),
            "gross_rial": float(r[9] or 0),
            "return_rial": float(r[10] or 0),
            "net_rial": float(r[11] or 0),
            "gross_qty": float(r[12] or 0),
            "return_qty": float(r[13] or 0),
            "net_qty": float(r[14] or 0),
        }
        for r in rows
    ]
    out = {"total": total_count, "items": items}
    cache_set(key, out)
    return out


@admin_router.get("/template")
def download_vip_template():
    data = build_vip_template_xlsx()
    return Response(
        content=data,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": 'attachment; filename="vip_template.xlsx"'},
    )


@router.get("/template")
def download_vip_template_roster():
    """Template download for VIP-menu roles (دستیار VIP و...) — gated by vip_customers page."""
    return download_vip_template()


VIP_UPLOAD_ROLES = frozenset({"مدیر VIP", "دستیار VIP"})
VIP_UPLOAD_LIMIT_BYTES = 25 * 1024 * 1024
VIP_XLSX_UNPACKED_LIMIT_BYTES = 200 * 1024 * 1024
VIP_UPLOAD_TOO_LARGE_MESSAGE = "حجم فایل نباید بیشتر از ۲۵ مگابایت باشد"
VIP_XLSX_UNPACKED_MESSAGE = "حجم داخلی فایل اکسل بیش از حد مجاز است"
_UNPACK_CHUNK_BYTES = 64 * 1024


async def _read_vip_upload(request: Request) -> bytes:
    """Read the upload body, stopping once it passes the cap so an oversized POST is never fully buffered."""
    declared = (request.headers.get("content-length") or "").strip()
    if declared.isdigit() and int(declared) > VIP_UPLOAD_LIMIT_BYTES:
        raise HTTPException(400, VIP_UPLOAD_TOO_LARGE_MESSAGE)
    chunks: list[bytes] = []
    received = 0
    async for chunk in request.stream():
        received += len(chunk)
        if received > VIP_UPLOAD_LIMIT_BYTES:
            raise HTTPException(400, VIP_UPLOAD_TOO_LARGE_MESSAGE)
        chunks.append(chunk)
    return b"".join(chunks)


def _check_xlsx_unpacked_size(data: bytes) -> None:
    """Refuse a workbook whose parts inflate past the cap (zip bomb). Counts real decompressed bytes, not declared sizes.

    Non-zip or corrupt input returns without error: the parser rejects it with its own 400."""
    try:
        archive = zipfile.ZipFile(io.BytesIO(data))
    except zipfile.BadZipFile:
        return
    total = 0
    try:
        with archive:
            for info in archive.infolist():
                with archive.open(info) as member:
                    while block := member.read(_UNPACK_CHUNK_BYTES):
                        total += len(block)
                        if total > VIP_XLSX_UNPACKED_LIMIT_BYTES:
                            raise HTTPException(400, VIP_XLSX_UNPACKED_MESSAGE)
    except (zipfile.BadZipFile, zlib.error, NotImplementedError, RuntimeError):
        return


@router.post("/upload")
async def upload_vip_excel_roster(request: Request, filename: str = Query("vip_roster.xlsx", max_length=200)):
    """Excel upload for VIP manager/assistant roles (مدیر VIP, دستیار VIP) or admin only."""
    p = rbac.require()
    if not (p.is_admin or p.role in VIP_UPLOAD_ROLES):
        raise HTTPException(403, "بارگذاری اکسل VIP فقط برای مدیر سیستم، مدیر VIP یا دستیار VIP مجاز است")
    return await upload_vip_excel(request, filename=filename)


@admin_router.post("/upload")
async def upload_vip_excel(request: Request, filename: str = Query("vip_roster.xlsx", max_length=200)):
    p = rbac.require()
    data = await _read_vip_upload(request)
    if not data or len(data) < 100:
        raise HTTPException(400, "فایل اکسل خالی یا نامعتبر است")
    _check_xlsx_unpacked_size(data)
    try:
        count = load_vip_from_bytes(data)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    except Exception as exc:
        logging.getLogger("sr.vip").exception("vip excel upload failed")
        raise HTTPException(400, "خطا در خواندن فایل اکسل؛ ساختار و فرمت فایل را بررسی کنید") from exc
    raw_name = filename if isinstance(filename, str) else "vip_roster.xlsx"
    clean_name = Path(raw_name).name.strip() or "vip_roster.xlsx"
    meta_path = config.DATA_DIR / "vip_upload_meta.json"
    try:
        meta_path.write_text(
            json.dumps(
                {
                    "file_name": clean_name,
                    "file_size": len(data),
                    "row_count": count,
                    "loaded_at": datetime.now().isoformat(timespec="seconds"),
                    "uploaded_by": p.user,
                },
                ensure_ascii=False,
            ),
            encoding="utf-8",
        )
    except OSError:
        pass
    from . import network_security

    ip = network_security.client_ip(request)
    rbac.audit(p.user, "vip.upload", "dim_vip_customer", "excel", {"count": count, "file_name": clean_name}, ip=ip)
    return {"ok": True, "count": count}


if __name__ == "__main__":
    import sys

    xlsx = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(os.environ.get("VIP_EXCEL_PATH", "Copa Gostar VIP- sales target achievement-14050906.xlsx"))
    count = load_vip_excel(xlsx)
    print(f"Loaded {count} VIP customers into {config.DB_PATH}")
