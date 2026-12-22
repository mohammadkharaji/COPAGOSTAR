"""Production-grade Automated BI-to-DuckDB Direct Sync Pipeline.

Connects directly to the live BI SQL Server database via SQLAlchemy/pyodbc,
extracts and consolidates the 3 core procedures:
  1. SRSalesProcedure1405 (Gross Sales with VAT) [+]
  2. SRPromotionsProcedure1405 (Active Promotions, excluding 'کل برگشتی') [+]
  3. SRDatedSalesReturnProcedurewithVAT1405 (Dated Sales Returns with VAT) [-]
and performs a zero-downtime atomic staging refresh into data/sr.duckdb and club.duckdb.
"""
from __future__ import annotations

import json
import logging
import math
import os
import re
import shutil
import threading
import time
from datetime import datetime, date
from pathlib import Path
from typing import Any, Dict, List, Optional

import duckdb
import pyarrow as pa
from sqlalchemy import create_engine, text

from . import config, db, ingest, inventory_sync
from .jalali import gregorian_to_jalali
from .schema import NUMERIC, TEXT, PRODUCT_DIMS

logger = logging.getLogger("bi_sync")

_MONTH_RE = re.compile(r"[0-9]{4}(?:0[1-9]|1[0-2])")


_YEAR_RE = re.compile(r"^\d{4}$")


def _bi_year() -> str:
    year = (os.environ.get("SR_BI_YEAR") or str(gregorian_to_jalali(date.today())[0])).strip()
    if not _YEAR_RE.fullmatch(year):
        raise ValueError(f"Invalid SR_BI_YEAR value: {year!r} (expected 4 digits)")
    return year


# File & Table definitions.
# Default view names for callers of SOURCES. A refresh uses each requested month's own year.
BI_YEAR = _bi_year()
SALES_TABLE = f"SRSalesProcedure{BI_YEAR}"
PROMO_TABLE = f"SRPromotionsProcedure{BI_YEAR}"
RETURNS_TABLE = f"SRDatedSalesReturnProcedurewithVAT{BI_YEAR}"
PROMO_EXCLUDED_STATUS = "کل برگشتي"
CORE_KG = "کوپا گستر"
CORE_CH = config.CORES["ch"]
CHAIN_PREFIX = "CHAIN_BI_DB"  # keys in /etc/sr/bi_chain.env; the chain source runs only when CHAIN_BI_DB_HOST is set
_BI_ENV_KEYS = tuple(f"{prefix}_{name}" for prefix in ("BI_DB", CHAIN_PREFIX)
                     for name in ("HOST", "PORT", "NAME", "USER", "PASSWORD", "PASS", "TRUST_CERT"))

STATUS_FILE = config.DATA_DIR / "bi_sync_status.json"
STAGING_DB_PATH = config.DATA_DIR / "sr_staging.duckdb"
STALE_LOCK_TIMEOUT_SECONDS = int(os.environ.get("SR_SYNC_STALE_TIMEOUT_SECONDS", "1800"))
HEARTBEAT_INTERVAL_SECONDS = int(os.environ.get("SR_SYNC_HEARTBEAT_SECONDS", "30"))

_sync_lock = threading.Lock()
_trigger_lock = threading.Lock()
_is_running = False


def _sum(*cols: str) -> str:
    return " + ".join(f"ISNULL({c}, 0)" for c in cols)


# Field mapping specs
_TEXT_FROM_SALES = {
    "product_name": "ProductName", "brand": "Brand", "main_unit": "MainUnit", "invoice_code": "InvoiceCode",
    "year_month": "MonthOfInsert", "invoice_date": "InvoiceInvsertDateTime", "customer_code": "CustomerCode",
    "customer_name": "CustomerName", "visitor": "Visitor", "visitor_code": "VisitorCode", "supervisor": "Superviser",
    "branch": "Branch", "branch_code": "BranchCode", "distributor": "Movaze", "region": "Mantaghe",
    "city_name": "CityName", "state": "State", "guild": "Guild", "sales_point_name": "SalesPointName",
    "group_name": "[GROUP]", "grade": "[گرید بندی]", "account_class": "[طبقه حساب مشتری]", "sales_type": "SalesType",
    "is_formal": "IsFormal", "product_code": "ProductCode", "status": "Status", "record_kind": "RecordKind",
}

SALES_SPEC = {
    **_TEXT_FROM_SALES, "row_id": "ID", "rial_vat": _sum("Total", "Tax", "Toll"), "qty": "Quantity",
    "total": "Total", "tax": "Tax", "toll": "Toll", "total_discount": "TotalDiscount", "discount": "0",
    "settlement_discount": "TotalDiscountBySettlementInInvoiceRecord",
}

PROMO_SPEC = {
    **_TEXT_FROM_SALES, "row_id": "NULL", "rial_vat": "ISNULL(Total, 0)", "qty": "Quantity", "total": "Total",
    "tax": "0", "toll": "0", "total_discount": "TotalDiscount", "discount": "0",
    "settlement_discount": "TotalDiscountBySettlementInInvoiceRecord",
}

_TEXT_FROM_RETURNS = {
    "product_name": "Product_Name", "brand": "Brand_Name", "main_unit": "UnitPacking_Name",
    "invoice_code": "InvoiceCode", "year_month": "MonthOfInsert", "invoice_date": "DateFactor",
    "customer_code": "CustomerCode", "customer_name": "CustomerName", "visitor": "Salesman",
    "visitor_code": "SalesmanCode", "supervisor": "Supervisore", "branch": "OperationBranches",
    "branch_code": "MasoulBranch", "distributor": "Movaze", "region": "Mantaghe",
    "city_name": "NULL", "state": "NULL", "guild": "Guild", "sales_point_name": "SalesPointName",
    "group_name": "[GROUP]", "grade": "[گرید بندی]", "account_class": "[طبقه حساب مشتری]",
    "sales_type": "BusinessType", "is_formal": "NULL", "product_code": "Product_Code",
    "status": "N'مرجوعی'", "record_kind": "NULL",
}

RETURNS_SPEC = {
    **_TEXT_FROM_RETURNS, "row_id": "CODE",
    "rial_vat": "- (" + _sum("TotalPrice", "Tax", "Toll") + ")",
    "qty": "- ISNULL(Quantity, 0)", "total": "- ISNULL(TotalPrice, 0)",
    "tax": "- ISNULL(Tax, 0)", "toll": "- ISNULL(Toll, 0)",
    "total_discount": "- ISNULL(DISCOUNT, 0)", "discount": "ISNULL(DISCOUNT, 0)",
    "settlement_discount": "0",
}

SOURCES = {
    SALES_TABLE: (SALES_SPEC, False, False),       # (spec, is_promo, is_return)
    PROMO_TABLE: (PROMO_SPEC, True, False),
    RETURNS_TABLE: (RETURNS_SPEC, False, True),
}


def _read_env() -> Dict[str, str]:
    """Parse credentials from .env files and environment variables safely."""
    env = {}
    search_paths = [
        Path("/etc/sr/auth.env"),
        Path("/etc/sr/bi.env"),
        Path("/etc/sr/bi_chain.env"),
        config.ROOT / ".env",
        config.ROOT / "backend" / ".env",
        config.ROOT / ".evn",
    ]
    for p in reversed(search_paths):
        try:
            if p.is_file():
                with open(p, "r", encoding="utf-8") as f:
                    for line in f:
                        line = line.strip()
                        if not line or line.startswith("#") or "=" not in line:
                            continue
                        k, v = line.split("=", 1)
                        k = k.strip()
                        v = v.strip()
                        if (v.startswith('"') and v.endswith('"')) or (v.startswith("'") and v.endswith("'")):
                            v = v[1:-1]
                        elif "  #" in v:
                            v = v.split("  #", 1)[0].strip()
                        env[k] = v
        except Exception as e:
            logger.debug("Skipping env file %s: %s", p, e)

    for k in (*_BI_ENV_KEYS, "SR_AUTH_USER", "SR_AUTH_PASS_HASH", "SR_AUTH_SECRET"):
        if k in os.environ:
            env[k] = os.environ[k]
    return env


def get_bi_engine(prefix: str = "BI_DB"):
    """Create a SQLAlchemy engine for one BI SQL Server source: BI_DB (kg) or CHAIN_BI_DB (chain)."""
    import urllib.parse
    env = _read_env()
    host = env.get(f"{prefix}_HOST", "")
    port = env.get(f"{prefix}_PORT", "1433")
    db_name = env.get(f"{prefix}_NAME", "")
    user = env.get(f"{prefix}_USER", "")
    password = env.get(f"{prefix}_PASSWORD") or env.get(f"{prefix}_PASS", "")
    missing = [f"{prefix}_{name}" for name, value in (("HOST", host), ("NAME", db_name), ("USER", user),
                                                     ("PASSWORD", password)) if not value]
    if missing:
        raise RuntimeError("BI database is not configured: set " + ", ".join(missing))
    trust_cert = "yes" if env.get(f"{prefix}_TRUST_CERT", "no").strip().lower() in ("1", "yes", "true") else "no"

    server = f"{host},{port}" if ("," not in host and ":" not in host and port) else host

    try:
        import pyodbc
        available = pyodbc.drivers()
    except Exception:
        available = []

    safe_pwd = password.replace("}", "}}")
    if "FreeTDS" in available and prefix == "BI_DB":
        # A DSN entry from odbc.ini sets no TLS option, so require encryption here. BI_DB_TRUST_CERT only relaxes
        # certificate validation, never the encryption itself.
        odbc_conn = f"DSN=BI_SQL;UID={user};PWD={{{safe_pwd}}};Encryption=require;Connection Timeout=20;"
    elif "FreeTDS" in available:
        # The chain server has no odbc.ini entry: connect by host, TDS 7.4, encryption required.
        odbc_conn = (f"DRIVER={{FreeTDS}};SERVER={host};PORT={port};DATABASE={db_name};UID={user};"
                     f"PWD={{{safe_pwd}}};TDS_Version=7.4;Encryption=require;Connection Timeout=20;")
    else:
        preferred = [
            "ODBC Driver 18 for SQL Server",
            "ODBC Driver 17 for SQL Server",
            "ODBC Driver 13 for SQL Server",
            "SQL Server",
        ]
        driver = "SQL Server"
        for drv in preferred:
            if drv in available:
                driver = drv
                break

        odbc_conn = (
            f"DRIVER={{{driver}}};SERVER={server};DATABASE={db_name};UID={user};PWD={{{safe_pwd}}};"
            f"Encrypt=yes;TrustServerCertificate={trust_cert};ApplicationIntent=ReadOnly;Connection Timeout=20;"
        )
    url = f"mssql+pyodbc:///?odbc_connect={urllib.parse.quote_plus(odbc_conn)}"
    return create_engine(url, pool_pre_ping=True)


def chain_configured() -> bool:
    """The chain source is optional: it syncs only once CHAIN_BI_DB_HOST is set (/etc/sr/bi_chain.env)."""
    return bool(_read_env().get(f"{CHAIN_PREFIX}_HOST"))


def _chain_spec(spec: dict, is_return: bool) -> dict:
    """The chain tables lack the grade and account-class columns (and GROUP in returns): those fields read as NULL."""
    absent = ("grade", "account_class", "group_name") if is_return else ("grade", "account_class")
    return {**spec, **{field: "NULL" for field in absent}}


def _bi_where_clause(ym: str, table: str, promo_table: str, branch_col: str, core_key: str) -> str:
    """Build SQL Server WHERE clause for BI extraction; chain (`ch`) excludes internal (`داخلی`) sales."""
    where_clause = f"WHERE MonthOfInsert = '{ym}'"
    if table == promo_table:
        where_clause += f" AND Status <> N'{PROMO_EXCLUDED_STATUS}'"
    if core_key == "ch":
        where_clause += (
            f" AND LTRIM(RTRIM(REPLACE(REPLACE(ISNULL({branch_col}, N''), N'ي', N'ی'), N'ى', N'ی'))) <> N'داخلی'"
        )
    return where_clause


def _core_sources(kg_sources: dict, only: Optional[str] = None) -> list:
    """(core name, chunk key, engine, sources) per BI source: kg and chain, or just `only` ('kg' / 'ch')."""
    chain_on = chain_configured()
    if only == "ch" and not chain_on:
        raise RuntimeError("Chain BI is not configured: set CHAIN_BI_DB_HOST in /etc/sr/bi_chain.env")
    cores = []
    if only in (None, "kg"):
        cores.append((CORE_KG, "kg", get_bi_engine(), kg_sources))
    if chain_on and only in (None, "ch"):
        chain_sources = {table: (_chain_spec(spec, is_return), is_promo, is_return)
                         for table, (spec, is_promo, is_return) in kg_sources.items()}
        cores.append((CORE_CH, "ch", get_bi_engine(CHAIN_PREFIX), chain_sources))
    return cores


def init_sync_tables(con: duckdb.DuckDBPyConnection) -> None:
    """Initialize bi_sync_logs table in DuckDB."""
    con.execute("""
        CREATE SEQUENCE IF NOT EXISTS seq_bi_sync_id START 1;
        CREATE TABLE IF NOT EXISTS bi_sync_logs (
            id INTEGER PRIMARY KEY DEFAULT nextval('seq_bi_sync_id'),
            started_at VARCHAR,
            completed_at VARCHAR,
            duration_sec DOUBLE,
            status VARCHAR,
            months_synced VARCHAR,
            total_rows BIGINT,
            total_invoices BIGINT,
            total_net_rial DOUBLE,
            sales_vat_rial DOUBLE,
            promo_rial DOUBLE,
            returns_vat_rial DOUBLE,
            max_invoice_date VARCHAR,
            error_message VARCHAR
        );
    """)


def get_current_jalali_months() -> List[str]:
    """Return the previous and current Jalali month keys (e.g. ['140507', '140508'])."""
    jy, jm, _ = gregorian_to_jalali(date.today())
    prev_y, prev_m = (jy - 1, 12) if jm == 1 else (jy, jm - 1)
    return [f"{prev_y}{prev_m:02d}", f"{jy}{jm:02d}"]


def _previous_cores() -> Dict[str, Any]:
    """Per-core blocks (`kg`, `ch`) from the last status file, so intermediate writes never drop them."""
    try:
        if STATUS_FILE.is_file():
            return json.loads(STATUS_FILE.read_text(encoding="utf-8")).get("cores") or {}
    except (OSError, ValueError):
        pass
    return {}


_STATUS_LOCK = threading.Lock()


def _write_status_atomic(payload: dict) -> None:
    STATUS_FILE.parent.mkdir(parents=True, exist_ok=True)
    tmp = STATUS_FILE.with_name(f"{STATUS_FILE.name}.{os.getpid()}.{threading.get_ident()}.tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, STATUS_FILE)


def write_status(state: str, **kwargs) -> None:
    """Persist sync status to JSON atomically for real-time polling by the frontend."""
    try:
        with _STATUS_LOCK:
            payload = {
                "state": state,
                "updated_at": datetime.now().isoformat(timespec="seconds"),
                "cores": _previous_cores(),
                **kwargs,
            }
            if state == "failed":
                for key in payload.get("attempted_cores") or []:
                    payload["cores"].setdefault(key, {})["last_attempt_failed"] = True
            _write_status_atomic(payload)
    except Exception as e:
        logger.warning("Could not write sync status: %s", e)


CORE_KEYS = {CORE_KG: "kg", CORE_CH: "ch"}


def _staged_core_blocks(con, max_date_by_core: Dict[str, str]) -> Dict[str, Dict[str, Any]]:
    """Rows, invoices, net rial and latest invoice date of the staged facts, one block per core (kg and ch never summed)."""
    blocks: Dict[str, Dict[str, Any]] = {}
    for core_name, n_rows, n_invs, net in con.execute(
        "SELECT core, COUNT(*), COUNT(DISTINCT invoice_code), SUM(rial_vat) FROM fact_sales_staging GROUP BY core"
    ).fetchall():
        key = CORE_KEYS.get(core_name)
        if key is None:
            continue
        blocks[key] = {
            "rows": int(n_rows or 0),
            "invoices": int(n_invs or 0),
            "net_rial": float(net or 0.0),
            "max_invoice_date": max_date_by_core.get(key, ""),
        }
    return blocks


def _touch_heartbeat() -> None:
    """Update heartbeat_at in STATUS_FILE atomically while a long sync is active."""
    try:
        with _STATUS_LOCK:
            if not STATUS_FILE.is_file():
                return
            data = json.loads(STATUS_FILE.read_text(encoding="utf-8"))
            if data.get("state") not in ("running", "staging"):
                return
            now_iso = datetime.now().isoformat(timespec="seconds")
            data["heartbeat_at"] = now_iso
            data["updated_at"] = now_iso
            _write_status_atomic(data)
    except Exception:
        pass


def _check_and_recover_stale_lock() -> bool:
    """If sync has been 'running' or 'staging' and the worker thread died, auto-recover."""
    global _is_running
    st = read_status(skip_stale_check=True)
    state = st.get("state")
    if state not in ("running", "staging"):
        return False

    last_activity_str = st.get("heartbeat_at") or st.get("updated_at") or st.get("started_at")
    started_at_str = st.get("started_at") or last_activity_str
    is_timed_out = False
    if last_activity_str:
        try:
            last_dt = datetime.fromisoformat(last_activity_str)
            elapsed = (datetime.now() - last_dt).total_seconds()
            if elapsed > STALE_LOCK_TIMEOUT_SECONDS:
                is_timed_out = True
        except Exception:
            is_timed_out = True

    has_active_worker = any(
        t.name == "bi-sync-worker" and t.is_alive() for t in threading.enumerate()
    )

    if not has_active_worker and is_timed_out:
        logger.warning(
            "Auto-recovering stale BI sync lock (timed_out=%s, active_thread=%s, last_activity=%s)",
            is_timed_out, has_active_worker, last_activity_str
        )
        _is_running = False
        try:
            if _sync_lock.locked():
                _sync_lock.release()
        except RuntimeError:
            pass

        write_status(
            "failed",
            started_at=started_at_str,
            attempted_cores=st.get("attempted_cores"),
            error="عملیات همگام‌سازی بیش از حد مجاز بدون heartbeat متوقف ماند (تایم‌اوت خودکار و آزادسازی قفل).",
            stale_recovered=True,
        )
        return True
    return False


def read_status(skip_stale_check: bool = True) -> Dict[str, Any]:
    """Read the latest persisted sync status."""
    if not skip_stale_check:
        _check_and_recover_stale_lock()

    defaults = {
        "state": "idle",
        "last_successful_sync": None,
        "max_invoice_date": None,
        "accuracy": None,
        "formula": f"{SALES_TABLE} (+) + {PROMO_TABLE} (+) - {RETURNS_TABLE} (-)",
    }
    if not STATUS_FILE.is_file():
        return defaults
    try:
        return {**defaults, **json.loads(STATUS_FILE.read_text(encoding="utf-8"))}
    except Exception:
        return defaults


_safe_replace = db.safe_replace


def acquire_file_lock(lock_name: str = "sync.lock"):
    """Acquire a non-blocking OS-level file lock under DATA_DIR (returns open handle or None)."""
    config.DATA_DIR.mkdir(parents=True, exist_ok=True)
    f = open(config.DATA_DIR / lock_name, "a+b")
    try:
        if os.name == "nt":
            import msvcrt
            f.seek(0)
            msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        f.close()
        return None
    return f


def _acquire_file_lock():
    """Shared OS-level lock with scripts/sync.py so both sync pipelines never mutate sr.duckdb concurrently."""
    return acquire_file_lock("sync.lock")


def _verify_partitions(con, months, controls):
    """Compare each staged slice to BI independently, before any live rows are removed."""
    placeholders = ", ".join("?" for _ in months)
    previous = set(con.execute(f"""
        SELECT DISTINCT core, year_month, coalesce(is_promo, false), coalesce(is_return, false)
        FROM fact_sales WHERE year_month IN ({placeholders})
    """, months).fetchall())
    staged = {
        (core, ym, table): (count, total)
        for core, ym, table, count, total in con.execute("""
            SELECT core, year_month, source_table, count(*), sum(rial_vat)
            FROM fact_sales_staging GROUP BY core, year_month, source_table
        """).fetchall()
    }
    for key, (expected, amount, promo, returned) in controls.items():
        core, ym, table = key
        count, total = staged.pop(key, (0, 0))
        if count != expected or not math.isclose(total, amount, rel_tol=0, abs_tol=1):
            raise ValueError(f"BI reconciliation failed for {core}/{ym}/{table}: "
                             f"expected {expected} rows, {amount} rial, staged {count} rows, {total} rial")
        # New periods and sparse promotion/return streams may be legitimately empty.
        # A previously populated stream disappearing needs explicit investigation.
        if not count and (core, ym, promo, returned) in previous:
            raise ValueError(f"Previously populated BI source now empty: {core}/{ym}/{table}")
    if staged:
        raise ValueError(f"Unexpected BI partitions: {list(staged)}")


def execute_bi_sync(months: Optional[List[str]] = None, only: Optional[str] = None) -> Dict[str, Any]:
    """Execute direct extraction and atomic refresh from BI SQL Server to DuckDB using PyArrow staging."""
    global _is_running
    months = list(dict.fromkeys(str(ym) for ym in (months or get_current_jalali_months())))
    for ym in months:
        if not _MONTH_RE.fullmatch(ym):
            raise ValueError(f"Invalid Jalali year_month: {ym!r}")
    years = list(dict.fromkeys(ym[:4] for ym in months))
    _check_and_recover_stale_lock()

    if not _sync_lock.acquire(blocking=False):
        raise RuntimeError("Another BI sync is currently running.")

    file_lock = _acquire_file_lock()
    if file_lock is None:
        _sync_lock.release()
        raise RuntimeError("Another sync process (scripts/sync.py) is currently running.")

    _is_running = True
    start_time = time.time()
    started_at = datetime.now().isoformat(timespec="seconds")
    staging_duck_con: Optional[duckdb.DuckDBPyConnection] = None

    stop_hb = threading.Event()

    def _heartbeat_loop():
        while not stop_hb.wait(HEARTBEAT_INTERVAL_SECONDS):
            _touch_heartbeat()

    hb_thread = threading.Thread(target=_heartbeat_loop, daemon=True, name="bi-sync-heartbeat")
    hb_thread.start()

    attempted_cores = [only] if only else ["kg"]
    try:
        if not only and chain_configured():
            attempted_cores.append("ch")
        write_status(
            "running",
            attempted_cores=attempted_cores,
            step=1,
            total_steps=4,
            progress=5,
            started_at=started_at,
            months=months,
            message="گام ۱/۴: برقراری اتصال به سرور مرکزی BI و آماده‌سازی دیتابیس واسط (Staging)...",
        )

        # 1. Prepare Staging DuckDB file
        active_db = config.DB_PATH
        if STAGING_DB_PATH.exists():
            try:
                STAGING_DB_PATH.unlink()
            except Exception:
                pass

        if active_db.exists():
            shutil.copy2(active_db, STAGING_DB_PATH)
            # Remove any stale wal for staging
            Path(str(STAGING_DB_PATH) + ".wal").unlink(missing_ok=True)
        else:
            active_db.parent.mkdir(parents=True, exist_ok=True)

        staging_duck_con = duckdb.connect(str(STAGING_DB_PATH), read_only=False)
        has_fact = staging_duck_con.execute(
            "SELECT 1 FROM information_schema.tables WHERE table_name = 'fact_sales'"
        ).fetchone()
        if not has_fact:
            ingest.initialize(staging_duck_con)
        init_sync_tables(staging_duck_con)

        # Vectorized Persian normalization macro in DuckDB C++
        staging_duck_con.execute("""
            CREATE OR REPLACE MACRO fa_norm(s) AS (
                trim(regexp_replace(
                    replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(
                        COALESCE(s, ''),
                        'ي', 'ی'), 'ى', 'ی'), 'ك', 'ک'), 'ۀ', 'ه'), 'ة', 'ه'), 'ؤ', 'و'), 'إ', 'ا'), 'أ', 'ا'), 'ـ', ''), '‌', ' '),
                    '\\s+', ' ', 'g'
                ))
            );
        """)

        # Temporary staging table matching exact fact_sales structure
        staging_duck_con.execute("DROP TABLE IF EXISTS fact_sales_staging;")
        staging_duck_con.execute("""
            CREATE TEMPORARY TABLE fact_sales_staging AS 
            SELECT * FROM fact_sales WHERE 1=0;
        """)

        cores = _core_sources(SOURCES, only)
        controls = {}

        sales_vat_total = 0.0
        promo_total = 0.0
        returns_vat_total = 0.0
        max_date = ""
        max_date_by_core: Dict[str, str] = {}
        inventory_rows_by_core: Dict[str, int] = {}
        total_extracted_rows = 0

        for core_name, core_key, engine, core_sources in cores:
            # Step configuration for UI feedback
            steps_info = [
                (SALES_TABLE, 1, "گام ۱/۴: استخراج فروش با مالیات..."),
                (PROMO_TABLE, 2, "گام ۲/۴: استخراج پروموشن‌ها..."),
                (RETURNS_TABLE, 3, "گام ۳/۴: استخراج مرجوعی‌ها..."),
            ]

            with engine.connect() as bi_conn:
                # Optimize ODBC fetch buffer size
                raw_connection = bi_conn.connection
                cursor = raw_connection.cursor()
                cursor.arraysize = 10000

                for template, step_num, step_label in steps_info:
                    spec, is_p, is_r = core_sources[template]
                    progress_pct = 10 + (step_num - 1) * 25
                    write_status(
                        "running",
                        attempted_cores=attempted_cores,
                        step=step_num,
                        total_steps=4,
                        progress=progress_pct,
                        started_at=started_at,
                        months=months,
                        message=step_label,
                        total_rows=total_extracted_rows,
                    )

                    select_exprs = [f"({expr}) AS {field}" for field, expr in spec.items()]
                    select_sql = ", ".join(select_exprs)

                    for ym in months:
                        table = template.removesuffix(BI_YEAR) + ym[:4]
                        promo_table = PROMO_TABLE.removesuffix(BI_YEAR) + ym[:4]
                        where_clause = _bi_where_clause(ym, table, promo_table, spec["branch"], core_key)
                        source = f"FROM dbo.{table} {where_clause}"
                        cursor.execute(
                            f"SELECT COUNT_BIG(*), COALESCE(SUM(CAST(({spec['rial_vat']}) AS decimal(38, 6))), 0) {source}"
                        )
                        control = cursor.fetchone()
                        if control is None or control[0] is None or control[1] is None:
                            raise ValueError(f"Missing BI control for {core_key}/{ym}/{table}")
                        controls[core_name, ym, table] = (int(control[0]), float(control[1]), is_p, is_r)
                        query = f"SELECT {select_sql} {source}"
                        cursor.execute(query)
                        col_names = [d[0] for d in cursor.description]
                        inv_date_idx = col_names.index("invoice_date")
                        r_vat_idx = col_names.index("rial_vat")
                        while True:
                            fetched_rows = cursor.fetchmany(50_000)
                            if not fetched_rows:
                                break

                            # Transpose to columnar format for PyArrow
                            num_rows = len(fetched_rows)
                            total_extracted_rows += num_rows

                            col_dict = {col: [r[i] for r in fetched_rows] for i, col in enumerate(col_names)}

                            # Convert dates and numbers if needed
                            for r in fetched_rows:
                                inv_d = str(r[inv_date_idx] or "").strip()
                                if inv_d > max_date:
                                    max_date = inv_d
                                if inv_d > max_date_by_core.get(core_key, ""):
                                    max_date_by_core[core_key] = inv_d

                            # Accumulate totals
                            for r in fetched_rows:
                                val = float(r[r_vat_idx] or 0.0)
                                if is_p:
                                    promo_total += val
                                elif is_r:
                                    returns_vat_total += abs(val)
                                else:
                                    sales_vat_total += val

                            # Build PyArrow Table for zero-copy DuckDB registration
                            arrow_dict = {}
                            for col, values in col_dict.items():
                                if col in NUMERIC:
                                    arrow_dict[col] = [float(v) if v is not None else 0.0 for v in values]
                                else:
                                    arrow_dict[col] = [str(v) if v is not None else "" for v in values]

                            arrow_tbl = pa.Table.from_pydict(arrow_dict)
                            staging_duck_con.register("raw_step_arrow", arrow_tbl)

                            staging_duck_con.execute(f"""
                                INSERT INTO fact_sales_staging (
                                    chunk_id, jdate_key, is_promo, is_return, row_id,
                                    product_name, brand, main_unit, invoice_code, year_month, invoice_date,
                                    customer_code, customer_name, visitor, visitor_code, supervisor,
                                    branch, branch_code, distributor, region, city_name, state, guild,
                                    sales_point_name, group_name, grade, account_class, sales_type,
                                    is_formal, unique_product_code, product_code, status, source_table,
                                    record_kind, core,
                                    rial_vat, qty, total, tax, toll, total_discount, discount, settlement_discount,
                                    main_group, sub_group
                                )
                                SELECT
                                    'sr_{core_key}_{ym}' AS chunk_id,
                                    TRY_CAST(replace(substr(invoice_date, 1, 10), '/', '') AS INTEGER) AS jdate_key,
                                    {str(is_p).lower()}::BOOLEAN AS is_promo,
                                    {str(is_r).lower()}::BOOLEAN AS is_return,
                                    row_id,
                                    fa_norm(product_name),
                                    fa_norm(brand),
                                    fa_norm(main_unit),
                                    trim(invoice_code),
                                    trim(year_month),
                                    trim(invoice_date),
                                    trim(customer_code),
                                    fa_norm(customer_name),
                                    fa_norm(visitor),
                                    trim(visitor_code),
                                    fa_norm(supervisor),
                                    fa_norm(branch),
                                    trim(branch_code),
                                    fa_norm(distributor),
                                    fa_norm(region),
                                    fa_norm(city_name),
                                    fa_norm(state),
                                    fa_norm(guild),
                                    fa_norm(sales_point_name),
                                    fa_norm(group_name),
                                    fa_norm(grade),
                                    fa_norm(account_class),
                                    fa_norm(sales_type),
                                    fa_norm(is_formal),
                                    NULL AS unique_product_code,
                                    trim(product_code),
                                    fa_norm(status),
                                    '{table}' AS source_table,
                                    fa_norm(record_kind),
                                    '{core_name}' AS core,
                                    rial_vat::DOUBLE,
                                    qty::DOUBLE,
                                    total::DOUBLE,
                                    tax::DOUBLE,
                                    toll::DOUBLE,
                                    total_discount::DOUBLE,
                                    discount::DOUBLE,
                                    settlement_discount::DOUBLE,
                                    NULL AS main_group,
                                    NULL AS sub_group
                                FROM raw_step_arrow;
                            """)
                            staging_duck_con.unregister("raw_step_arrow")

                cursor.close()
                try:
                    inv_cnt = inventory_sync.extract_inventory_from_bi(
                        bi_conn, staging_duck_con, core_name, core_key, started_at
                    )
                    inventory_rows_by_core[core_key] = inv_cnt
                    logger.info("Staged %s inventory rows for core=%s", inv_cnt, core_key)
                except Exception as inv_err:
                    logger.warning("Inventory extraction skipped for core=%s: %s", core_key, inv_err)

        if total_extracted_rows == 0:
            raise ValueError(f"No rows were returned from BI SQL Server for months: {months}")

        # Step 4: Staging validation and atomic swap
        write_status(
            "staging",
            attempted_cores=attempted_cores,
            step=4,
            total_steps=4,
            progress=90,
            started_at=started_at,
            total_rows=total_extracted_rows,
            message="گام ۴/۴: به‌روزرسانی ابعاد کالا، تطبیق فرمول تجمیع و جایگزینی اتمیک DuckDB...",
        )

        # Update product dimensions, unique_product_code and sales_unit_multiplier from dim_product
        existing_dims = {
            r[0] for r in staging_duck_con.execute(
                "SELECT table_name FROM information_schema.tables WHERE table_schema = 'main'"
            ).fetchall()
        }
        if "dim_sales_unit" in existing_dims:
            staging_duck_con.execute("""
                UPDATE fact_sales_staging
                SET unique_product_code = fact_sales_staging.product_code || COALESCE(su.unit_code, '')
                FROM dim_sales_unit su
                WHERE fact_sales_staging.main_unit = su.unit_name
                  AND (fact_sales_staging.unique_product_code IS NULL OR fact_sales_staging.unique_product_code = '');
            """)
        if "dim_product" in existing_dims:
            staging_duck_con.execute("""
                UPDATE fact_sales_staging
                SET main_group = p.main_group,
                    sub_group = p.sub_group,
                    qty = (fact_sales_staging.qty / COALESCE(NULLIF(fact_sales_staging.unit_multiplier, 0.0), 1.0)) * COALESCE(TRY_CAST(p.sales_unit_multiplier AS DOUBLE), 1.0),
                    unit_multiplier = COALESCE(TRY_CAST(p.sales_unit_multiplier AS DOUBLE), 1.0)
                FROM dim_product p
                WHERE fact_sales_staging.unique_product_code = p.unique_product_code;
            """)
            staging_duck_con.execute("""
                UPDATE fact_sales_staging
                SET main_group = p.main_group,
                    sub_group = p.sub_group
                FROM (
                    SELECT product_code,
                           FIRST(main_group) AS main_group,
                           FIRST(sub_group) AS sub_group
                    FROM dim_product
                    WHERE main_group IS NOT NULL
                    GROUP BY 1
                ) p
                WHERE fact_sales_staging.main_group IS NULL
                  AND fact_sales_staging.product_code = p.product_code;
            """)
        else:
            logger.warning("dim_product table absent in staging DB; defaulting unit_multiplier to 1.0")
        staging_duck_con.execute("""
            UPDATE fact_sales_staging
            SET unit_multiplier = 1.0
            WHERE unit_multiplier IS NULL;
        """)

        # Verification of staging data BEFORE atomic swap
        _verify_partitions(staging_duck_con, months, controls)
        staging_stats = staging_duck_con.execute("""
            SELECT 
                COUNT(*) as rows,
                COUNT(DISTINCT invoice_code) as invs,
                SUM(rial_vat) as net_rial
            FROM fact_sales_staging;
        """).fetchone()

        stg_rows, stg_invs, stg_net_rial = staging_stats
        if stg_rows == 0:
            raise ValueError("Staging verification failed: 0 rows in staging table.")

        net_combined_rial = sales_vat_total + promo_total - returns_vat_total
        reconciliation_diff = round(float(stg_net_rial or 0) - float(net_combined_rial), 2)
        if abs(reconciliation_diff) > 1.0:
            raise ValueError(
                f"Staging financial reconciliation failed before swap: "
                f"staging={float(stg_net_rial or 0):,.2f}, expected={float(net_combined_rial):,.2f}, diff={reconciliation_diff:,.2f}"
            )

        # Per-core totals of what this run staged: the chain card reads only its own block.
        by_core = _staged_core_blocks(staging_duck_con, max_date_by_core)

        # Atomic swap inside staging database
        staging_duck_con.execute("BEGIN TRANSACTION;")
        placeholders = ", ".join("?" for _ in months)
        for core_name, _core_key, _engine, _sources in cores:
            staging_duck_con.execute(
                f"DELETE FROM fact_sales WHERE core = ? AND year_month IN ({placeholders});",
                [core_name, *months],
            )
            if core_name == CORE_CH:
                staging_duck_con.execute(
                    "DELETE FROM fact_sales WHERE core = ? AND branch = 'داخلی';",
                    [CORE_CH],
                )
        staging_duck_con.execute(
            "INSERT INTO fact_sales SELECT * FROM fact_sales_staging "
            "ORDER BY core, year_month, branch, visitor_code, customer_code, jdate_key;"
        )
        inventory_sync.commit_staged_inventory(
            staging_duck_con, inventory_rows_by_core.keys(), started_at
        )
        staging_duck_con.execute("COMMIT;")

        duration = time.time() - start_time
        completed_at = datetime.now().isoformat(timespec="seconds")

        # Log into bi_sync_logs inside staging
        staging_duck_con.execute("""
            INSERT INTO bi_sync_logs (
                started_at, completed_at, duration_sec, status, months_synced,
                total_rows, total_invoices, total_net_rial, sales_vat_rial,
                promo_rial, returns_vat_rial, max_invoice_date, error_message
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
        """, [
            started_at, completed_at, duration, "SUCCESS", ",".join(months),
            stg_rows, stg_invs, net_combined_rial, sales_vat_total,
            promo_total, returns_vat_total, max_date, None
        ])

        # Close staging connection cleanly to flush WAL and release file lock
        staging_duck_con.close()
        staging_duck_con = None

        # Clean staging wal if any
        Path(str(STAGING_DB_PATH) + ".wal").unlink(missing_ok=True)

        # Atomic OS rename / replace onto active database
        _safe_replace(STAGING_DB_PATH, active_db)

        # Clean active wal if leftover
        Path(str(active_db) + ".wal").unlink(missing_ok=True)

        # Refresh club loyalty points in club.duckdb if available
        try:
            from . import club
            club.recompute_active_plans()
        except Exception as e:
            logger.warning("Club points refresh skipped: %s", e)

        result_data = {
            "status": "success",
            "started_at": started_at,
            "completed_at": completed_at,
            "duration_sec": round(duration, 2),
            "months_synced": months,
            "total_rows": stg_rows,
            "total_invoices": stg_invs,
            "total_net_rial": net_combined_rial,
            "sales_vat_rial": sales_vat_total,
            "promo_rial": promo_total,
            "returns_vat_rial": returns_vat_total,
            "max_invoice_date": max_date,
            "reconciliation_diff_rial": round(float(stg_net_rial or 0) - float(net_combined_rial), 2),
            "reconciliation_verified": abs(float(stg_net_rial or 0) - float(net_combined_rial)) <= 1.0,
            "formula": " + ".join(
                f"SRSalesProcedure{year} (+) + SRPromotionsProcedure{year} (+) - SRDatedSalesReturnProcedurewithVAT{year} (-)"
                for year in years
            ),
        }

        cores_state = dict(_previous_cores())
        for key in attempted_cores:
            cores_state.get(key, {}).pop("last_attempt_failed", None)
        for key, block in by_core.items():
            cores_state[key] = {**block, "last_successful_sync": completed_at}

        write_status(
            "idle",
            attempted_cores=attempted_cores,
            **result_data,
            last_successful_sync=completed_at,
            cores=cores_state,
            progress=100,
            step=4,
            total_steps=4,
            message="همگام‌سازی مستقیم با موفقیت کامل انجام شد.",
        )
        return result_data

    except Exception as exc:
        duration = time.time() - start_time
        err_msg = str(exc)
        logger.error("BI sync failed: %s", err_msg, exc_info=True)

        if staging_duck_con is not None:
            try:
                staging_duck_con.close()
            except Exception:
                pass

        if STAGING_DB_PATH.exists():
            try:
                STAGING_DB_PATH.unlink()
            except Exception:
                pass

        # Never open active sr.duckdb read_only=False inside sr-api while readers hold read_only=True.
        # Persist the failure details to bi_sync_status.json instead.
        write_status(
            "failed",
            attempted_cores=attempted_cores,
            started_at=started_at,
            completed_at=datetime.now().isoformat(timespec="seconds"),
            duration_sec=round(duration, 2),
            months_synced=months or [],
            error=err_msg,
            message="همگام‌سازی ناموفق بود.",
        )
        raise

    finally:
        stop_hb.set()
        _is_running = False
        try:
            file_lock.close()
        except Exception:
            pass
        try:
            if _sync_lock.locked():
                _sync_lock.release()
        except Exception:
            pass


def trigger_sync_background(months: Optional[List[str]] = None, only: Optional[str] = None) -> bool:
    """Trigger the sync in a detached background daemon thread."""
    with _trigger_lock:
        _check_and_recover_stale_lock()

        if _is_running or _sync_lock.locked():
            return False

        thread = threading.Thread(target=execute_bi_sync, args=(months, only), daemon=True, name="bi-sync-worker")
        thread.start()
        return True


def get_sync_history(limit: int = 10) -> List[Dict[str, Any]]:
    """Retrieve recent sync logs from bi_sync_logs table."""
    try:
        con = db.connect(read_only=True)
        try:
            rows = con.execute("""
                SELECT id, started_at, completed_at, duration_sec, status,
                       months_synced, total_rows, total_invoices, total_net_rial,
                       sales_vat_rial, promo_rial, returns_vat_rial, max_invoice_date, error_message
                FROM bi_sync_logs
                ORDER BY id DESC
                LIMIT ?
            """, [limit]).fetchall()

            cols = [
                "id", "started_at", "completed_at", "duration_sec", "status",
                "months_synced", "total_rows", "total_invoices", "total_net_rial",
                "sales_vat_rial", "promo_rial", "returns_vat_rial", "max_invoice_date", "error_message"
            ]
            return [dict(zip(cols, r)) for r in rows]
        finally:
            con.close()
    except Exception as e:
        logger.warning("Could not read bi_sync_logs: %s", e)
        return []


def get_bi_sync_status(limit: int = 10) -> Dict[str, Any]:
    """Convenience getter combining read_status() and recent sync history."""
    status = read_status()
    logs = get_sync_history(limit=limit)
    return {**status, "recent_logs": logs}
