"""Inventory extraction and DuckDB staging sync for Koopa (dbo.Remain) and Chain (dbo.TotalRemain)."""
from __future__ import annotations

import logging
from datetime import date
from typing import Any, Dict, Iterable, List, Optional, Tuple

import duckdb
import pyarrow as pa
from sqlalchemy import text

from .jalali import gregorian_to_jalali

logger = logging.getLogger("bi_sync.inventory")

_KG_BRANCH_MAP = {
    "1": ("central", "انبار مرکزی"),
    "2": ("special_old_price", ""),
    "4": ("special_unsellable", ""),
    "5": ("branch", "شعبه اصفهان"),
    "6": ("branch", "شعبه قم"),
    "7": ("branch", "شعبه قزوین"),
    "8": ("branch", "شعبه رشت"),
    "9": ("branch", "شعبه شیراز"),
    "10": ("branch", "شعبه تنکابن"),
}

_CH_WAREHOUSE_MAP = {
    "4": ("factory", ""),
    "13": ("factory", ""),
    "56": ("chain_sales", "زنجیره ای سرمه نگار"),
    "57": ("chain_sales", "زنجیره ای تژبهدان"),
    "61": ("chain_sales", "زنجیره ای آماده لذیذ"),
    "67": ("central_payam", ""),
    "69": ("central_payam", ""),
    "70": ("consignment", "زنجیره ای امانی"),
    "76": ("central_payam", ""),
}


def norm_fa(val: Optional[str]) -> str:
    if not val:
        return ""
    s = str(val)
    for a, b in (
        ("ي", "ی"), ("ى", "ی"), ("ك", "ک"), ("ۀ", "ه"),
        ("ة", "ه"), ("ؤ", "و"), ("إ", "ا"), ("أ", "ا"),
        ("ـ", ""), ("\u200c", " "),
    ):
        s = s.replace(a, b)
    return " ".join(s.split())


def classify_warehouse(core_key: str, warehouse_code: str, warehouse_name: str) -> Tuple[str, str]:
    """Return (warehouse_kind, mapped_sales_branch) for RBAC scoping and reporting."""
    code = (warehouse_code or "").strip()
    name = norm_fa(warehouse_name)
    if core_key == "kg":
        if code in _KG_BRANCH_MAP:
            return _KG_BRANCH_MAP[code]
        if "غیر قابل فروش" in name:
            return ("special_unsellable", "")
        if "قیمت قدیم" in name:
            return ("special_old_price", "")
        if "مرکزی" in name:
            return ("central", "انبار مرکزی")
        if name.startswith("انبار فروش "):
            return ("branch", "شعبه " + name.removeprefix("انبار فروش ").strip())
        return ("other", "")
    if core_key == "ch":
        if code in _CH_WAREHOUSE_MAP:
            return _CH_WAREHOUSE_MAP[code]
        if "کارخانه" in name or "آماده لذیذ1" in name or "آماده لذیذ2" in name:
            return ("factory", "")
        if "امانی" in name:
            return ("consignment", "زنجیره ای امانی")
        if "پیام" in name or "به پخش" in name:
            return ("central_payam", "")
        if "زنجیره ای" in name:
            return ("chain_sales", "")
        return ("other", "")
    return ("other", "")


def ensure_inventory_tables(con: duckdb.DuckDBPyConnection) -> None:
    """Create current and daily-history inventory tables in DuckDB if absent."""
    con.execute("""
        CREATE TABLE IF NOT EXISTS fact_inventory_current (
            core VARCHAR,
            core_key VARCHAR,
            warehouse_code VARCHAR,
            warehouse_name VARCHAR,
            storage_center VARCHAR,
            warehouse_kind VARCHAR,
            branch VARCHAR,
            product_code VARCHAR,
            product_name VARCHAR,
            main_unit VARCHAR,
            product_class VARCHAR,
            brand VARCHAR,
            main_group VARCHAR,
            sub_group VARCHAR,
            target_category VARCHAR,
            unit_multiplier DOUBLE,
            has_multiplier BOOLEAN,
            on_hand DOUBLE,
            reserved DOUBLE,
            sellable DOUBLE,
            on_hand_carton DOUBLE,
            reserved_carton DOUBLE,
            sellable_carton DOUBLE,
            stock_date VARCHAR,
            synced_at VARCHAR
        );
        CREATE TABLE IF NOT EXISTS fact_inventory_history (
            jdate_key INTEGER,
            core VARCHAR,
            core_key VARCHAR,
            warehouse_code VARCHAR,
            warehouse_name VARCHAR,
            warehouse_kind VARCHAR,
            branch VARCHAR,
            product_code VARCHAR,
            on_hand_carton DOUBLE,
            reserved_carton DOUBLE,
            sellable_carton DOUBLE,
            synced_at VARCHAR
        );
    """)


def _today_jdate_key() -> int:
    jy, jm, jd = gregorian_to_jalali(date.today())
    return int(f"{jy}{jm:02d}{jd:02d}")


def _bi_inventory_query(core_key: str) -> str:
    if core_key == "kg":
        return """
            SELECT
                CAST([کد کالا] AS NVARCHAR(64)) AS product_code,
                CAST([نام کالا] AS NVARCHAR(256)) AS product_name,
                CAST([واحد] AS NVARCHAR(256)) AS main_unit,
                CAST([کد انبار] AS NVARCHAR(64)) AS warehouse_code,
                CAST([نام انبار] AS NVARCHAR(128)) AS warehouse_name,
                CAST([مرکز نگهداری] AS NVARCHAR(128)) AS storage_center,
                CAST(ISNULL([موجودی], 0) AS FLOAT) AS on_hand,
                CAST(ISNULL([موجودی رزرو شده], 0) AS FLOAT) AS reserved,
                CAST(ISNULL([قابل فروش], 0) AS FLOAT) AS sellable,
                CAST(NULL AS NVARCHAR(256)) AS product_class,
                CAST([تاریخ موجودی] AS VARCHAR(10)) AS stock_date
            FROM dbo.Remain
        """
    return """
        SELECT
            CAST([کد محصول] AS NVARCHAR(64)) AS product_code,
            CAST([نام محصول] AS NVARCHAR(256)) AS product_name,
            CAST([واحد سنجش اصلی] AS NVARCHAR(256)) AS main_unit,
            CAST([کد انبار] AS NVARCHAR(64)) AS warehouse_code,
            CAST([نام انبار] AS NVARCHAR(128)) AS warehouse_name,
            CAST([مرکز نگهداری] AS NVARCHAR(128)) AS storage_center,
            CAST(ISNULL([موجودی], 0) AS FLOAT) AS on_hand,
            CAST(0.0 AS FLOAT) AS reserved,
            CAST(ISNULL([موجودی], 0) AS FLOAT) AS sellable,
            CAST([طبقه کالا] AS NVARCHAR(256)) AS product_class,
            CAST([تاریخ] AS VARCHAR(10)) AS stock_date
        FROM dbo.TotalRemain
    """


def stage_inventory_rows(
    staging_con: duckdb.DuckDBPyConnection,
    rows: Iterable[Dict[str, Any]],
    core_name: str,
    core_key: str,
    synced_at: str,
) -> int:
    """Stage normalized inventory rows into `fact_inventory_staging` and enrich with dim_product."""
    ensure_inventory_tables(staging_con)
    records: List[Dict[str, Any]] = []
    for r in rows:
        wcode = str(r.get("warehouse_code") or "").strip()
        wname = norm_fa(r.get("warehouse_name"))
        wkind, branch = classify_warehouse(core_key, wcode, wname)
        records.append({
            "core": core_name,
            "core_key": core_key,
            "warehouse_code": wcode,
            "warehouse_name": wname,
            "storage_center": norm_fa(r.get("storage_center")),
            "warehouse_kind": wkind,
            "branch": branch,
            "product_code": str(r.get("product_code") or "").strip(),
            "product_name": norm_fa(r.get("product_name")),
            "main_unit": norm_fa(r.get("main_unit")),
            "product_class": norm_fa(r.get("product_class")) or None,
            "on_hand": float(r.get("on_hand") or 0.0),
            "reserved": float(r.get("reserved") or 0.0),
            "sellable": float(r.get("sellable") or 0.0),
            "stock_date": str(r.get("stock_date") or "").strip(),
            "synced_at": synced_at,
        })
    if not records:
        return 0

    staging_con.execute("""
        CREATE TEMPORARY TABLE IF NOT EXISTS fact_inventory_staging AS
        SELECT * FROM fact_inventory_current WHERE 1=0;
    """)

    tbl = pa.Table.from_pylist(records)
    staging_con.register("inv_raw_arrow", tbl)
    try:
        tables = {
            r[0] for r in staging_con.execute(
                "SELECT table_name FROM information_schema.tables"
            ).fetchall()
        }
        has_dp = "dim_product" in tables
        has_su = "dim_sales_unit" in tables
        if has_dp and has_su:
            staging_con.execute("""
                WITH dp_exact AS (
                    SELECT
                        unique_product_code,
                        ANY_VALUE(brand) AS brand,
                        ANY_VALUE(main_group) AS main_group,
                        ANY_VALUE(sub_group) AS sub_group,
                        ANY_VALUE(target_category) AS target_category,
                        MAX(TRY_CAST(sales_unit_multiplier AS DOUBLE)) AS mult
                    FROM dim_product
                    WHERE unique_product_code IS NOT NULL
                    GROUP BY unique_product_code
                ),
                dp_code AS (
                    SELECT
                        product_code,
                        ANY_VALUE(brand) AS brand,
                        ANY_VALUE(main_group) AS main_group,
                        ANY_VALUE(sub_group) AS sub_group,
                        ANY_VALUE(target_category) AS target_category,
                        MAX(TRY_CAST(sales_unit_multiplier AS DOUBLE)) AS mult
                    FROM dim_product
                    WHERE product_code IS NOT NULL
                    GROUP BY product_code
                ),
                su AS (
                    SELECT unit_name, ANY_VALUE(unit_code) AS unit_code
                    FROM dim_sales_unit
                    GROUP BY unit_name
                ),
                enriched AS (
                    SELECT
                        r.*,
                        COALESCE(de.brand, dc.brand) AS brand,
                        COALESCE(de.main_group, dc.main_group) AS main_group,
                        COALESCE(de.sub_group, dc.sub_group) AS sub_group,
                        COALESCE(de.target_category, dc.target_category) AS target_category,
                        COALESCE(de.mult, dc.mult) AS raw_mult
                    FROM inv_raw_arrow r
                    LEFT JOIN su ON r.main_unit = su.unit_name
                    LEFT JOIN dp_exact de ON (r.product_code || COALESCE(su.unit_code, '')) = de.unique_product_code
                    LEFT JOIN dp_code dc ON r.product_code = dc.product_code
                )
                INSERT INTO fact_inventory_staging
                SELECT
                    core, core_key, warehouse_code, warehouse_name, storage_center,
                    warehouse_kind, branch, product_code, product_name, main_unit, product_class,
                    brand, main_group, sub_group, target_category,
                    COALESCE(NULLIF(raw_mult, 0.0), 1.0) AS unit_multiplier,
                    (raw_mult IS NOT NULL AND raw_mult > 0) AS has_multiplier,
                    on_hand, reserved, sellable,
                    on_hand * COALESCE(NULLIF(raw_mult, 0.0), 1.0) AS on_hand_carton,
                    reserved * COALESCE(NULLIF(raw_mult, 0.0), 1.0) AS reserved_carton,
                    sellable * COALESCE(NULLIF(raw_mult, 0.0), 1.0) AS sellable_carton,
                    stock_date, synced_at
                FROM enriched;
            """)
        else:
            staging_con.execute("""
                INSERT INTO fact_inventory_staging
                SELECT
                    core, core_key, warehouse_code, warehouse_name, storage_center,
                    warehouse_kind, branch, product_code, product_name, main_unit, product_class,
                    NULL AS brand, NULL AS main_group, NULL AS sub_group, NULL AS target_category,
                    1.0 AS unit_multiplier, FALSE AS has_multiplier,
                    on_hand, reserved, sellable,
                    on_hand AS on_hand_carton, reserved AS reserved_carton, sellable AS sellable_carton,
                    stock_date, synced_at
                FROM inv_raw_arrow;
            """)
    finally:
        staging_con.unregister("inv_raw_arrow")
    return len(records)


def extract_inventory_from_bi(
    bi_conn,
    staging_con: duckdb.DuckDBPyConnection,
    core_name: str,
    core_key: str,
    synced_at: str,
) -> int:
    """Fetch dbo.Remain (kg) or dbo.TotalRemain (ch) from SQL Server into staging."""
    sql = _bi_inventory_query(core_key)
    res = bi_conn.execute(text(sql))
    cols = list(res.keys())
    rows = [dict(zip(cols, row)) for row in res.fetchall()]
    return stage_inventory_rows(staging_con, rows, core_name, core_key, synced_at)


def commit_staged_inventory(
    staging_con: duckdb.DuckDBPyConnection,
    core_keys: Iterable[str],
    synced_at: str,
) -> None:
    """Swap staged inventory rows into `fact_inventory_current` and upsert today's history."""
    tables = {
        r[0] for r in staging_con.execute(
            "SELECT table_name FROM information_schema.tables"
        ).fetchall()
    }
    if "fact_inventory_staging" not in tables:
        return
    jdate_key = _today_jdate_key()
    for ck in core_keys:
        cnt = staging_con.execute(
            "SELECT COUNT(*) FROM fact_inventory_staging WHERE core_key = ?", [ck]
        ).fetchone()[0]
        if not cnt:
            continue
        staging_con.execute("DELETE FROM fact_inventory_current WHERE core_key = ?", [ck])
        staging_con.execute(
            "INSERT INTO fact_inventory_current SELECT * FROM fact_inventory_staging WHERE core_key = ?",
            [ck],
        )
        staging_con.execute(
            "DELETE FROM fact_inventory_history WHERE core_key = ? AND jdate_key = ?",
            [ck, jdate_key],
        )
        staging_con.execute(
            """
            INSERT INTO fact_inventory_history
            SELECT
                ? AS jdate_key, core, core_key, warehouse_code, warehouse_name,
                warehouse_kind, branch, product_code,
                on_hand_carton, reserved_carton, sellable_carton, ? AS synced_at
            FROM fact_inventory_staging
            WHERE core_key = ?
            """,
            [jdate_key, synced_at, ck],
        )
