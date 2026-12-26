"""Load extracted Power Pivot partitions (sr_*.tsv, \x1f/\x1e delimited) into DuckDB, idempotently."""
from __future__ import annotations

import csv
import hashlib
import logging
import math
import re
import shutil
import tempfile
import time
from pathlib import Path

import duckdb
from duckdb import CatalogException

from . import config
from .config import CORES, RAW_DIR
from .db import _STAGED_WRITE_LOCK, connect, safe_replace, staged_connect, sync_file_lock
from .normalize import normalize_text
from .sales_units import apply_units, positive_factor

logger = logging.getLogger("sr.ingest")
from .schema import (BUSINESS_MANAGER_COLS, BUSINESS_MANAGER_FILE, CHAIN_TARGET_COLS, CHAIN_TARGET_GLOB, COLUMN_MAP, CUSTOMER_COLS, CUSTOMER_FILE, NUMERIC, PERSONNEL_COLS, PERSONNEL_FILE, PRODUCT_DIM_COLS, PRODUCT_DIMS, PRODUCT_FILE, PRODUCT_MAP, PRODUCT_OPTIONAL,
                     RETURN_COLS, RETURN_GLOB, RETURN_NUMERIC, RETURN_TEXT,
                     SALESUNIT_COLS, SALESUNIT_FILE, SALESUNIT_MAP, TARGET_COLS, TARGET_GLOB, TEXT)

FACT_DDL = (
    "CREATE TABLE IF NOT EXISTS fact_sales (chunk_id VARCHAR, jdate_key INTEGER, is_promo BOOLEAN, is_return BOOLEAN, "
    + ", ".join(f"{c} VARCHAR" for c in TEXT)
    + ", " + ", ".join(f"{c} DOUBLE" for c in NUMERIC) + ", " + ", ".join(f"{c} VARCHAR" for c in PRODUCT_DIMS)
    + ", unit_multiplier DOUBLE)"
)
PRODUCT_DDL = ("CREATE TABLE IF NOT EXISTS dim_product (unique_product_code VARCHAR, "
               + ", ".join(f"{c} VARCHAR" for c in PRODUCT_DIM_COLS) + ")")
SALESUNIT_DDL = "CREATE TABLE IF NOT EXISTS dim_sales_unit (unit_name VARCHAR, unit_code VARCHAR, factor DOUBLE)"
CUSTOMER_DDL = (
    "CREATE TABLE IF NOT EXISTS dim_customer ("
    + ", ".join(f"{c} VARCHAR" for c in CUSTOMER_COLS)
    + ", PRIMARY KEY (customer_code))"
)
PERSONNEL_DDL = (
    "CREATE TABLE IF NOT EXISTS dim_personnel ("
    + ", ".join(f"{c} VARCHAR" for c in PERSONNEL_COLS)
    + ", PRIMARY KEY (visitor_code))"
)
BUSINESS_MANAGER_DDL = (
    "CREATE TABLE IF NOT EXISTS dim_business_manager ("
    + ", ".join(f"{c} VARCHAR" for c in BUSINESS_MANAGER_COLS)
    + ", PRIMARY KEY (manager_name, product_group))"
)
# One row per visitor x target category for a core and month; chunk_id is the file stem (target_kg_140507).
# target_coverage is NULL for files written before the coverage target existed.
TARGET_TEXT = tuple(c for c in TARGET_COLS if c not in ("target_rial", "target_coverage"))
TARGET_DDL = ("CREATE TABLE IF NOT EXISTS fact_target (chunk_id VARCHAR, core VARCHAR, "
              + ", ".join(f"{c} VARCHAR" for c in TARGET_TEXT) + ", target_rial DOUBLE, target_coverage DOUBLE)")
CHAIN_TARGET_TEXT = tuple(c for c in CHAIN_TARGET_COLS if c not in ("target_qty", "target_rial"))
CHAIN_TARGET_DDL = ("CREATE TABLE IF NOT EXISTS fact_target_chain (chunk_id VARCHAR, core VARCHAR, "
                    + ", ".join(f"{c} VARCHAR" for c in CHAIN_TARGET_TEXT) + ", target_qty DOUBLE, target_rial DOUBLE)")
# One row per distribution (dispatch) order; upserted by (core, branch, dispatch_no, tour_date, customer_code, order_date) from the ret_*.tsv delta files.
RETURNS_DDL = ("CREATE TABLE IF NOT EXISTS fact_returns (core VARCHAR, " + ", ".join(f"{c} VARCHAR" for c in RETURN_TEXT)
               + ", " + ", ".join(f"{c} DOUBLE" for c in RETURN_NUMERIC)
               + ", jdate_key INTEGER, year_month VARCHAR, return_rial DOUBLE, return_status VARCHAR, source_file VARCHAR)")
MANIFEST_DDL = ("CREATE TABLE IF NOT EXISTS ingest_manifest (file_name VARCHAR PRIMARY KEY, sha256 VARCHAR, "
                "row_count BIGINT, loaded_at VARCHAR)")


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def _iter_records(path: Path, sep: str = "\x1e", chunk_size: int = 1 << 20):
    """Yield header, then each non-empty body record separated by `sep`, streamingly."""
    buf = ""
    saw_header = False
    with path.open("r", encoding="utf-8", newline="") as f:
        while True:
            chunk = f.read(chunk_size)
            if not chunk:
                break
            buf += chunk
            parts = buf.split(sep)
            buf = parts.pop()
            for part in parts:
                if not saw_header:
                    saw_header = True
                    yield part
                elif part:
                    yield part
    if not saw_header:
        raise ValueError(f"{path.name}: missing header terminator (truncated extract?)")
    if buf:
        yield buf


def _iter_rows(path: Path):
    records = _iter_records(path)
    header = next(records)
    cols = header.split("\x1f")
    missing = [c for c in COLUMN_MAP if c not in cols]
    if missing:
        raise ValueError(f"{path.name}: missing expected columns {missing}")
    idx = {COLUMN_MAP[c]: cols.index(c) for c in COLUMN_MAP}
    for line in records:
        vals = line.split("\x1f")
        if len(vals) != len(cols):
            raise ValueError(f"{path.name}: row has {len(vals)} fields, expected {len(cols)}")
        yield {k: vals[i] for k, i in idx.items()}


def initialize(con) -> None:
    initialize_sales(con)
    con.execute(TARGET_DDL)
    con.execute(CHAIN_TARGET_DDL)
    try:  # fact_target from before the coverage target existed: add the column, keep the loaded months
        con.execute("ALTER TABLE fact_target ADD COLUMN target_coverage DOUBLE")
    except CatalogException:
        pass
    con.execute(RETURNS_DDL)
    have_cust = {r[0] for r in con.execute(
        "SELECT column_name FROM information_schema.columns WHERE table_name='dim_customer'").fetchall()}
    if have_cust and have_cust != set(CUSTOMER_COLS):
        con.execute("DROP TABLE dim_customer")
        con.execute("DELETE FROM ingest_manifest WHERE file_name=?", [CUSTOMER_FILE])
    con.execute(CUSTOMER_DDL)
    con.execute(PERSONNEL_DDL)
    con.execute(BUSINESS_MANAGER_DDL)


def initialize_sales(con) -> None:
    """Migrate only sales and unit tables on a BI staging copy."""
    base = ["chunk_id", "jdate_key", "is_promo", "is_return", *TEXT, *NUMERIC]
    existing = [r[0] for r in con.execute(
        "SELECT column_name FROM information_schema.columns WHERE table_name='fact_sales' ORDER BY ordinal_position").fetchall()]
    if existing == base:  # database from before product groups existed: add the columns, keep the loaded data
        for c in PRODUCT_DIMS:
            con.execute(f"ALTER TABLE fact_sales ADD COLUMN {c} VARCHAR")
    con.execute(FACT_DDL)
    con.execute(MANIFEST_DDL)
    con.execute(PRODUCT_DDL)
    con.execute(SALESUNIT_DDL)
    have_fs = {r[0] for r in con.execute(
        "SELECT column_name FROM information_schema.columns WHERE table_name='fact_sales'").fetchall()}
    if have_fs and "unit_multiplier" not in have_fs:
        con.execute("ALTER TABLE fact_sales ADD COLUMN unit_multiplier DOUBLE")
    have = {r[0] for r in con.execute(
        "SELECT column_name FROM information_schema.columns WHERE table_name='dim_product'").fetchall()}
    for c in PRODUCT_DIM_COLS:  # product table from before a column existed: add it and force product.tsv to reload
        if c not in have:
            con.execute(f"ALTER TABLE dim_product ADD COLUMN {c} VARCHAR")
            con.execute("DELETE FROM ingest_manifest WHERE file_name=?", [PRODUCT_FILE])


def ingest_file(con, path: Path) -> dict:
    sha = _sha256(path)
    prev = con.execute("SELECT sha256 FROM ingest_manifest WHERE file_name=?", [path.name]).fetchone()
    if prev and prev[0] == sha:
        return {"file": path.name, "status": "skipped", "rows": 0}
    out_cols = ["chunk_id", "jdate_key", "is_promo", "is_return", *TEXT, *NUMERIC]
    n = 0
    with tempfile.NamedTemporaryFile("w", suffix=".csv", delete=False, newline="", encoding="utf-8") as tmp:
        w = csv.writer(tmp)
        for r in _iter_rows(path):
            if normalize_text(r.get("core")) == CORES["ch"] and normalize_text(r.get("branch")) == "داخلی":
                continue
            src = r["source_table"]
            digits = (r["invoice_date"] or "").replace("/", "")
            row = [path.stem, digits if digits.isdigit() else "", "Promotion" in src, "Return" in src]
            row += [normalize_text(r[c]) or "" for c in TEXT]
            row += [r[c] for c in NUMERIC]
            w.writerow(row)
            n += 1
        tmp_name = tmp.name
    try:
        con.execute("BEGIN")
        con.execute("DELETE FROM fact_sales WHERE chunk_id=?", [path.stem])
        con.execute(
            "INSERT INTO fact_sales SELECT chunk_id, TRY_CAST(jdate_key AS INTEGER), is_promo::BOOLEAN, is_return::BOOLEAN, "
            + ", ".join(f"NULLIF({c},'')" for c in TEXT) + ", " + ", ".join(f"TRY_CAST(NULLIF({c},'') AS DOUBLE)" for c in NUMERIC)
            + ", NULL::VARCHAR, NULL::VARCHAR, 1.0::DOUBLE FROM read_csv(?, header=false, all_varchar=true, columns={"
            + ", ".join(f"'{c}': 'VARCHAR'" for c in out_cols)
            + "}) ORDER BY core, year_month, branch, visitor_code, customer_code, TRY_CAST(jdate_key AS INTEGER)",
            [tmp_name],
        )
        con.execute("INSERT OR REPLACE INTO ingest_manifest VALUES (?,?,?,?)",
                    [path.name, sha, n, time.strftime("%Y-%m-%d %H:%M:%S")])
        con.execute("COMMIT")
    except Exception:
        con.execute("ROLLBACK")
        raise
    finally:
        Path(tmp_name).unlink(missing_ok=True)
    return {"file": path.name, "status": "loaded", "rows": n}


def ingest_product(con, path: Path) -> dict:
    """Load the product dimension (code -> main group / sub group). Skipped when the file is unchanged."""
    sha = _sha256(path)
    prev = con.execute("SELECT sha256 FROM ingest_manifest WHERE file_name=?", [path.name]).fetchone()
    if prev and prev[0] == sha:
        return {"file": path.name, "status": "skipped", "rows": 0}
    header, sep, body = path.read_text(encoding="utf-8").partition("\x1e")
    cols = header.split("\x1f")
    # The carton factor is optional: an older extract without it still loads, with cartons left unknown.
    missing = [c for c in PRODUCT_MAP if c not in cols and c not in PRODUCT_OPTIONAL]
    if not sep or missing:
        raise ValueError(f"{path.name}: truncated extract or missing expected columns {missing}")
    idx = {PRODUCT_MAP[c]: cols.index(c) for c in PRODUCT_MAP if c in cols}
    seen = {}
    for line in body.split("\x1e"):
        if not line:
            continue
        vals = line.split("\x1f")
        if len(vals) != len(cols):
            raise ValueError(f"{path.name}: row has {len(vals)} fields, expected {len(cols)}")
        code = normalize_text(vals[idx["unique_product_code"]])
        if code:
            row = {c: normalize_text(vals[idx[c]]) or "" for c in idx if c != "unique_product_code"}
            positive_factor(row.get("sales_unit_multiplier"), code)
            combo = f"{row['brand']} {row['product_type']}".strip()
            row["sub_group"] = combo or row["sub_group"]  # fall back to ProductCategory when brand and type are both empty
            record = [code, *(row.get(c, "") for c in PRODUCT_DIM_COLS)]
            if code in seen and seen[code] != record:
                raise ValueError(f"{path.name}: conflicting product records for {code}")
            seen[code] = record
    with tempfile.NamedTemporaryFile("w", suffix=".csv", delete=False, newline="", encoding="utf-8") as tmp:
        csv.writer(tmp).writerows(seen.values())
        tmp_name = tmp.name
    try:
        con.execute("BEGIN")
        con.execute("DELETE FROM dim_product")
        cols_sql = ", ".join(PRODUCT_DIM_COLS)
        con.execute(f"INSERT INTO dim_product (unique_product_code, {cols_sql}) SELECT unique_product_code, "
                    + ", ".join(f"NULLIF({c},'')" for c in PRODUCT_DIM_COLS)
                    + " FROM read_csv(?, header=false, all_varchar=true, columns={'unique_product_code': 'VARCHAR', "
                    + ", ".join(f"'{c}': 'VARCHAR'" for c in PRODUCT_DIM_COLS) + "})", [tmp_name])
        con.execute("INSERT OR REPLACE INTO ingest_manifest VALUES (?,?,?,?)",
                    [path.name, sha, len(seen), time.strftime("%Y-%m-%d %H:%M:%S")])
        con.execute("COMMIT")
    except Exception:
        con.execute("ROLLBACK")
        raise
    finally:
        Path(tmp_name).unlink(missing_ok=True)
    return {"file": path.name, "status": "loaded", "rows": len(seen), "products": len(seen)}


def ingest_salesunit(con, path: Path) -> dict:
    """Load sales unit dimension (unit_name, unit_code, factor). Skipped when unchanged."""
    sha = _sha256(path)
    prev = con.execute("SELECT sha256 FROM ingest_manifest WHERE file_name=?", [path.name]).fetchone()
    if prev and prev[0] == sha:
        return {"file": path.name, "status": "skipped", "rows": 0}
    header, sep, body = path.read_text(encoding="utf-8").partition("\x1e")
    cols = header.split("\x1f")
    missing = [c for c in SALESUNIT_MAP if c not in cols and c != "SalesUnit[ضریب]"]
    if not sep or missing:
        raise ValueError(f"{path.name}: truncated extract or missing expected columns {missing}")
    idx = {SALESUNIT_MAP[c]: cols.index(c) for c in SALESUNIT_MAP if c in cols}
    seen = {}
    for line in body.split("\x1e"):
        if not line:
            continue
        vals = line.split("\x1f")
        if len(vals) != len(cols):
            raise ValueError(f"{path.name}: row has {len(vals)} fields, expected {len(cols)}")
        name = normalize_text(vals[idx["unit_name"]])
        code = normalize_text(vals[idx["unit_code"]]) if "unit_code" in idx else ""
        factor_str = vals[idx["factor"]].strip() if "factor" in idx else ""
        factor = positive_factor(factor_str, code) or 1.0
        if name:
            key = (name, code)
            if key in seen and seen[key][2] != factor:
                raise ValueError(f"{path.name}: conflicting multipliers for {code}")
            seen[key] = [name, code, factor]
    with tempfile.NamedTemporaryFile("w", suffix=".csv", delete=False, newline="", encoding="utf-8") as tmp:
        csv.writer(tmp).writerows(seen.values())
        tmp_name = tmp.name
    try:
        con.execute("BEGIN")
        con.execute(SALESUNIT_DDL)
        con.execute("DELETE FROM dim_sales_unit")
        con.execute("INSERT INTO dim_sales_unit SELECT column0, column1, CAST(column2 AS DOUBLE) FROM read_csv(?, header=false, all_varchar=true)", [tmp_name])
        con.execute("INSERT OR REPLACE INTO ingest_manifest VALUES (?,?,?,?)",
                    [path.name, sha, len(seen), time.strftime("%Y-%m-%d %H:%M:%S")])
        con.execute("COMMIT")
    except Exception:
        con.execute("ROLLBACK")
        raise
    finally:
        Path(tmp_name).unlink(missing_ok=True)
    return {"file": path.name, "status": "loaded", "rows": len(seen), "units": len(seen)}


def apply_product_groups(con, chunk_ids: list[str] | None = None) -> None:
    """Copy main_group/sub_group, unique_product_code and sales_unit_multiplier onto fact rows."""
    try:
        apply_units(con, "fact_sales", chunk_ids)
    except Exception:
        logger.exception("Failed to populate unique_product_code and apply sales unit multipliers")
        raise


def ingest_target(con, path: Path) -> dict:
    """Load one monthly target file (target_<core>_<YYYYMM>.tsv); re-loading a month replaces it."""
    m = re.fullmatch(r"target_([a-z]+)_(\d{6})", path.stem)
    if not m or m.group(1) not in CORES:
        raise ValueError(f"{path.name}: unexpected target file name (expected target_<core>_<YYYYMM>.tsv)")
    core, ym = CORES[m.group(1)], m.group(2)
    if not 1 <= int(ym[4:]) <= 12:
        raise ValueError(f"{path.name}: invalid Jalali month {ym!r}")
    sha = _sha256(path)
    prev = con.execute("SELECT sha256 FROM ingest_manifest WHERE file_name=?", [path.name]).fetchone()
    if prev and prev[0] == sha:
        return {"file": path.name, "status": "skipped", "rows": 0}
    header, sep, body = path.read_text(encoding="utf-8").partition("\x1e")
    cols = header.split("\x1f")
    # target_coverage is optional: files written before it existed have 10 columns and load unchanged
    if not sep or sorted(cols) not in (sorted(TARGET_COLS), sorted(TARGET_TEXT + ("target_rial",))):
        raise ValueError(f"{path.name}: truncated extract or unexpected columns {cols}")
    idx = {c: cols.index(c) for c in cols}
    out = []
    for line in body.split("\x1e"):
        if not line:
            continue
        vals = line.split("\x1f")
        if len(vals) != len(cols):
            raise ValueError(f"{path.name}: row has {len(vals)} fields, expected {len(cols)}")
        r = {c: (normalize_text(vals[idx[c]]) or "") if c in idx else "" for c in TARGET_COLS if c != "target_rial"}
        if r["month"] != ym:
            raise ValueError(f"{path.name}: row month {r['month']!r} does not match the file name")
        rial = float(vals[idx["target_rial"]])
        if not (r["branch"] and r["line"] and r["target_category"] and r["visitor_name"]) or not math.isfinite(rial) or rial < 0:
            raise ValueError(f"{path.name}: incomplete or negative target row {r}")
        out.append([path.stem, core, *(repr(rial) if c == "target_rial" else r[c] for c in TARGET_COLS)])
    if not out:
        raise ValueError(f"{path.name}: no target rows")
    with tempfile.NamedTemporaryFile("w", suffix=".csv", delete=False, newline="", encoding="utf-8") as tmp:
        csv.writer(tmp).writerows(out)
        tmp_name = tmp.name
    names = ["chunk_id", "core", *TARGET_COLS]
    try:
        con.execute("BEGIN")
        con.execute("DELETE FROM fact_target WHERE chunk_id=?", [path.stem])
        con.execute("INSERT INTO fact_target (" + ", ".join(names) + ") SELECT " + ", ".join(
            f"TRY_CAST({c} AS DOUBLE)" if c in ("target_rial", "target_coverage") else f"NULLIF({c},'')" for c in names)
            + " FROM read_csv(?, header=false, all_varchar=true, columns={"
            + ", ".join(f"'{c}': 'VARCHAR'" for c in names) + "})", [tmp_name])
        con.execute("INSERT OR REPLACE INTO ingest_manifest VALUES (?,?,?,?)",
                    [path.name, sha, len(out), time.strftime("%Y-%m-%d %H:%M:%S")])
        con.execute("COMMIT")
    except Exception:
        con.execute("ROLLBACK")
        raise
    finally:
        Path(tmp_name).unlink(missing_ok=True)
    return {"file": path.name, "status": "loaded", "rows": len(out), "target_rows": len(out)}


def ingest_chain_target(con, path: Path) -> dict:
    """Load one monthly chain target file (target_ch_<YYYYMM>.tsv); re-loading a month replaces it."""
    m = re.fullmatch(r"target_ch_(\d{6})", path.stem)
    if not m:
        raise ValueError(f"{path.name}: unexpected chain target file name (expected target_ch_<YYYYMM>.tsv)")
    core, ym = CORES["ch"], m.group(1)
    if not 1 <= int(ym[4:]) <= 12:
        raise ValueError(f"{path.name}: invalid Jalali month {ym!r}")
    sha = _sha256(path)
    prev = con.execute("SELECT sha256 FROM ingest_manifest WHERE file_name=?", [path.name]).fetchone()
    if prev and prev[0] == sha:
        return {"file": path.name, "status": "skipped", "rows": 0}
    header, sep, body = path.read_text(encoding="utf-8").partition("\x1e")
    cols = header.split("\x1f")
    if not sep or sorted(cols) != sorted(CHAIN_TARGET_COLS):
        raise ValueError(f"{path.name}: truncated extract or unexpected columns {cols}")
    idx = {c: cols.index(c) for c in cols}
    out = []
    for line in body.split("\x1e"):
        if not line:
            continue
        vals = line.split("\x1f")
        if len(vals) != len(cols):
            raise ValueError(f"{path.name}: row has {len(vals)} fields, expected {len(cols)}")
        r = {c: (normalize_text(vals[idx[c]]) or "") for c in CHAIN_TARGET_COLS if c not in ("target_qty", "target_rial")}
        if r["month"] != ym:
            raise ValueError(f"{path.name}: row month {r['month']!r} does not match the file name")
        qty = float(vals[idx["target_qty"]] or 0)
        rial = float(vals[idx["target_rial"]] or 0)
        if not (r["target_category"] and (r["commercial_group"] or r["csp_name"])) or not math.isfinite(rial) or not math.isfinite(qty) or rial < 0 or qty < 0:
            raise ValueError(f"{path.name}: incomplete or negative chain target row {r}")
        out.append([
            path.stem, core,
            *(repr(qty) if c == "target_qty" else repr(rial) if c == "target_rial" else r[c] for c in CHAIN_TARGET_COLS),
        ])
    if not out:
        raise ValueError(f"{path.name}: no chain target rows")
    with tempfile.NamedTemporaryFile("w", suffix=".csv", delete=False, newline="", encoding="utf-8") as tmp:
        csv.writer(tmp).writerows(out)
        tmp_name = tmp.name
    names = ["chunk_id", "core", *CHAIN_TARGET_COLS]
    try:
        con.execute("BEGIN")
        con.execute("DELETE FROM fact_target_chain WHERE chunk_id=?", [path.stem])
        con.execute(
            "INSERT INTO fact_target_chain (" + ", ".join(names) + ") SELECT "
            + ", ".join(
                f"TRY_CAST({c} AS DOUBLE)" if c in ("target_qty", "target_rial") else f"NULLIF({c},'')"
                for c in names
            )
            + " FROM read_csv(?, header=false, all_varchar=true, columns={"
            + ", ".join(f"'{c}': 'VARCHAR'" for c in names) + "})",
            [tmp_name],
        )
        con.execute(
            "INSERT OR REPLACE INTO ingest_manifest VALUES (?,?,?,?)",
            [path.name, sha, len(out), time.strftime("%Y-%m-%d %H:%M:%S")],
        )
        con.execute("COMMIT")
    except Exception:
        con.execute("ROLLBACK")
        raise
    finally:
        Path(tmp_name).unlink(missing_ok=True)
    return {"file": path.name, "status": "loaded", "rows": len(out), "target_rows": len(out)}


def ingest_returns(con, path: Path) -> dict:
    """Upsert one returns delta file (ret_<core>_<YYYYMMDD>_<HHMM>.tsv) by (core, branch, dispatch_no).

    Files hold only new or changed orders, so rows already loaded and absent from the file are kept. A bad file is
    rejected as a whole and leaves the loaded data untouched."""
    m = re.fullmatch(r"ret_([a-z]+)_(\d{8})_(\d{4})", path.stem)
    if not m or m.group(1) not in CORES:
        raise ValueError(f"{path.name}: unexpected returns file name (expected ret_<core>_<YYYYMMDD>_<HHMM>.tsv)")
    core = CORES[m.group(1)]
    sha = _sha256(path)
    prev = con.execute("SELECT sha256 FROM ingest_manifest WHERE file_name=?", [path.name]).fetchone()
    if prev and prev[0] == sha:
        return {"file": path.name, "status": "skipped", "rows": 0}
    header, sep, body = path.read_text(encoding="utf-8").partition("")
    cols = header.split("")
    if not sep or sorted(cols) != sorted(RETURN_COLS):
        raise ValueError(f"{path.name}: truncated extract or unexpected columns {cols}")
    idx = {c: cols.index(c) for c in RETURN_COLS}
    out, seen = [], set()
    for line in body.split(""):
        if not line:
            continue
        vals = line.split("")
        if len(vals) != len(cols):
            raise ValueError(f"{path.name}: row has {len(vals)} fields, expected {len(cols)}")
        r = {c: normalize_text(vals[idx[c]]) or "" for c in RETURN_TEXT}
        if core == CORES["ch"] and r["branch"] == "داخلی":
            continue
        try:
            n = {c: float(vals[idx[c]] or 0) for c in RETURN_NUMERIC}
        except ValueError:
            raise ValueError(f"{path.name}: non-numeric amount in dispatch order {r['dispatch_no']!r}") from None
        date = r["order_date"]
        if not (r["branch"] and r["dispatch_no"] and re.fullmatch(r"\d{4}/\d{2}/\d{2}", date)) or n["order_rial"] <= 0:
            raise ValueError(f"{path.name}: incomplete or invalid returns row {r['branch']!r}/{r['dispatch_no']!r}")
        key = (r["branch"], r["dispatch_no"], r["tour_date"], r["customer_code"], date)
        if key in seen:
            raise ValueError(f"{path.name}: duplicate dispatch order {key}")
        seen.add(key)
        jdate = int(date.replace("/", ""))
        total = n["full_return_rial"] + n["part_return_rial"]
        status = "full" if n["full_return_rial"] > 0 else "partial" if n["part_return_rial"] != 0 else "none"
        out.append([core, *(r[c] for c in RETURN_TEXT), *(repr(n[c]) for c in RETURN_NUMERIC),
                    jdate, str(jdate // 100), repr(total), status, path.name])
    if not out:
        raise ValueError(f"{path.name}: no returns rows")
    names = ["core", *RETURN_TEXT, *RETURN_NUMERIC, "jdate_key", "year_month", "return_rial", "return_status", "source_file"]
    with tempfile.NamedTemporaryFile("w", suffix=".csv", delete=False, newline="", encoding="utf-8") as tmp:
        csv.writer(tmp).writerows(out)
        tmp_name = tmp.name
    typed = {c: "TRY_CAST({0} AS DOUBLE)" for c in (*RETURN_NUMERIC, "return_rial")}
    typed["jdate_key"] = "TRY_CAST(jdate_key AS INTEGER)"
    select = ", ".join((typed[c].format(c) if c in typed else f"NULLIF({c},'')") + f" AS {c}" for c in names)
    try:
        con.execute("BEGIN")
        con.execute("CREATE TEMP TABLE _ret_in AS SELECT " + select + " FROM read_csv(?, header=false, all_varchar=true, columns={"
                    + ", ".join(f"'{c}': 'VARCHAR'" for c in names) + "})", [tmp_name])
        con.execute("DELETE FROM fact_returns USING _ret_in i WHERE i.core=fact_returns.core "
                    "AND i.branch=fact_returns.branch AND i.dispatch_no=fact_returns.dispatch_no "
                    "AND i.tour_date=fact_returns.tour_date AND i.customer_code IS NOT DISTINCT FROM fact_returns.customer_code "
                    "AND i.order_date=fact_returns.order_date")
        con.execute("INSERT INTO fact_returns SELECT " + ", ".join(names) + " FROM _ret_in")
        con.execute("DROP TABLE _ret_in")
        con.execute("INSERT OR REPLACE INTO ingest_manifest VALUES (?,?,?,?)",
                    [path.name, sha, len(out), time.strftime("%Y-%m-%d %H:%M:%S")])
        con.execute("COMMIT")
    except Exception:
        con.execute("ROLLBACK")
        raise
    finally:
        Path(tmp_name).unlink(missing_ok=True)
    return {"file": path.name, "status": "loaded", "rows": len(out), "return_rows": len(out)}


def ingest_customer(con, path: Path) -> dict:
    """Load master customer database (customer.tsv); reloading replaces it."""
    sha = _sha256(path)
    prev = con.execute("SELECT sha256 FROM ingest_manifest WHERE file_name=?", [path.name]).fetchone()
    if prev and prev[0] == sha:
        return {"file": path.name, "status": "skipped", "rows": 0}

    con.execute(CUSTOMER_DDL)
    con.execute(PERSONNEL_DDL)
    con.execute(BUSINESS_MANAGER_DDL)
    con.execute("BEGIN")
    try:
        con.execute("DELETE FROM dim_customer")
        cols_sql = ", ".join(CUSTOMER_COLS)
        con.execute(
            f"INSERT INTO dim_customer ({cols_sql}) "
            f"SELECT {cols_sql} FROM read_csv(?, header=true, delim='\\t', all_varchar=true)",
            [str(path)]
        )
        count = con.execute("SELECT COUNT(*) FROM dim_customer").fetchone()[0]
        con.execute("INSERT OR REPLACE INTO ingest_manifest VALUES (?,?,?,?)",
                    [path.name, sha, count, time.strftime("%Y-%m-%d %H:%M:%S")])
        con.execute("COMMIT")
        return {"file": path.name, "status": "loaded", "rows": count}
    except Exception:
        con.execute("ROLLBACK")
        raise


def ingest_personnel(con, path: Path) -> dict:
    """Load personnel hierarchy (personnel.tsv, \\x1f/\\x1e delimited); reloading replaces dim_personnel."""
    sha = _sha256(path)
    prev = con.execute("SELECT sha256 FROM ingest_manifest WHERE file_name=?", [path.name]).fetchone()
    if prev and prev[0] == sha:
        return {"file": path.name, "status": "skipped", "rows": 0}

    header, sep, body = path.read_text(encoding="utf-8").partition("\x1e")
    if not sep:
        raise ValueError(f"{path.name}: missing header terminator")
    cols = header.split("\x1f")
    missing = [c for c in PERSONNEL_COLS if c not in cols]
    if missing:
        raise ValueError(f"{path.name}: missing expected columns {missing}")
    idx = [cols.index(c) for c in PERSONNEL_COLS]
    rows: list[tuple[str, ...]] = []
    seen: set[str] = set()
    for line in body.split("\x1e"):
        if not line:
            continue
        vals = line.split("\x1f")
        if len(vals) != len(cols):
            raise ValueError(f"{path.name}: row has {len(vals)} fields, expected {len(cols)}")
        row = tuple(normalize_text(vals[i]) for i in idx)
        vcode = row[PERSONNEL_COLS.index("visitor_code")]
        if not vcode or vcode in seen:
            continue
        seen.add(vcode)
        rows.append(row)

    con.execute(PERSONNEL_DDL)
    con.execute("BEGIN")
    try:
        con.execute("DELETE FROM dim_personnel")
        if rows:
            placeholders = ", ".join("?" * len(PERSONNEL_COLS))
            cols_sql = ", ".join(PERSONNEL_COLS)
            con.executemany(f"INSERT INTO dim_personnel ({cols_sql}) VALUES ({placeholders})", rows)
        count = con.execute("SELECT COUNT(*) FROM dim_personnel").fetchone()[0]
        con.execute("INSERT OR REPLACE INTO ingest_manifest VALUES (?,?,?,?)",
                    [path.name, sha, count, time.strftime("%Y-%m-%d %H:%M:%S")])
        con.execute("COMMIT")
        return {"file": path.name, "status": "loaded", "rows": count}
    except Exception:
        con.execute("ROLLBACK")
        raise


def ingest_business_managers(con, path: Path) -> dict:
    """Load business manager -> product group mapping (business_managers.tsv); reloading replaces dim_business_manager."""
    sha = _sha256(path)
    prev = con.execute("SELECT sha256 FROM ingest_manifest WHERE file_name=?", [path.name]).fetchone()
    if prev and prev[0] == sha:
        return {"file": path.name, "status": "skipped", "rows": 0}

    header, sep, body = path.read_text(encoding="utf-8").partition("\x1e")
    if not sep:
        raise ValueError(f"{path.name}: missing header terminator")
    cols = header.split("\x1f")
    missing = [c for c in BUSINESS_MANAGER_COLS if c not in cols]
    if missing:
        raise ValueError(f"{path.name}: missing expected columns {missing}")
    idx = [cols.index(c) for c in BUSINESS_MANAGER_COLS]
    rows: list[tuple[str, ...]] = []
    seen: set[tuple[str, str]] = set()
    for line in body.split("\x1e"):
        if not line:
            continue
        vals = line.split("\x1f")
        if len(vals) != len(cols):
            raise ValueError(f"{path.name}: row has {len(vals)} fields, expected {len(cols)}")
        row = tuple(normalize_text(vals[i]) for i in idx)
        mgr = row[BUSINESS_MANAGER_COLS.index("manager_name")]
        pg = row[BUSINESS_MANAGER_COLS.index("product_group")]
        if not mgr or not pg or (mgr, pg) in seen:
            continue
        seen.add((mgr, pg))
        rows.append(row)

    con.execute(BUSINESS_MANAGER_DDL)
    con.execute("BEGIN")
    try:
        con.execute("DELETE FROM dim_business_manager")
        if rows:
            placeholders = ", ".join("?" * len(BUSINESS_MANAGER_COLS))
            cols_sql = ", ".join(BUSINESS_MANAGER_COLS)
            con.executemany(f"INSERT INTO dim_business_manager ({cols_sql}) VALUES ({placeholders})", rows)
        count = con.execute("SELECT COUNT(*) FROM dim_business_manager").fetchone()[0]
        con.execute("INSERT OR REPLACE INTO ingest_manifest VALUES (?,?,?,?)",
                    [path.name, sha, count, time.strftime("%Y-%m-%d %H:%M:%S")])
        con.execute("COMMIT")
        return {"file": path.name, "status": "loaded", "rows": count}
    except Exception:
        con.execute("ROLLBACK")
        raise


def ingest_all(raw_dir: Path = RAW_DIR) -> list[dict]:
    active_db = config.DB_PATH
    active_db.parent.mkdir(parents=True, exist_ok=True)
    with _STAGED_WRITE_LOCK, sync_file_lock(active_db.parent / "sync.lock"):
        staging_db = active_db.with_name(f"{active_db.stem}_ingest_staging{active_db.suffix}")
        staging_wal = Path(str(staging_db) + ".wal")
        staging_db.unlink(missing_ok=True)
        staging_wal.unlink(missing_ok=True)
        if active_db.exists():
            shutil.copy2(active_db, staging_db)

        con = duckdb.connect(str(staging_db), read_only=False)
        try:
            initialize(con)
            results = []
            customer = raw_dir / CUSTOMER_FILE
            if customer.exists():
                cust_res = ingest_customer(con, customer)
                results.append(cust_res)
            personnel = raw_dir / PERSONNEL_FILE
            if personnel.exists():
                pers_res = ingest_personnel(con, personnel)
                results.append(pers_res)
            bm_file = raw_dir / BUSINESS_MANAGER_FILE
            if bm_file.exists():
                bm_res = ingest_business_managers(con, bm_file)
                results.append(bm_res)
            salesunit = raw_dir / SALESUNIT_FILE
            # Manifests predate alias-aware resolution. Rebuild once even for unchanged TSVs.
            migrate_units = not con.execute(
                "SELECT 1 FROM information_schema.tables WHERE table_name='sales_unit_mapping_v2'"
            ).fetchone()
            if migrate_units:
                # The file might be restored after this migration with its original checksum.
                con.execute("DELETE FROM ingest_manifest WHERE file_name=?", [SALESUNIT_FILE])
                con.execute("CREATE TABLE sales_unit_mapping_v2 AS SELECT true AS applied")
            salesunit_changed = False
            if salesunit.exists():
                su_res = ingest_salesunit(con, salesunit)
                results.append(su_res)
                salesunit_changed = su_res["status"] == "loaded"
            product = raw_dir / PRODUCT_FILE
            product_changed = False
            if product.exists():
                prod_res = ingest_product(con, product)
                results.append(prod_res)
                product_changed = prod_res["status"] == "loaded"
            sales = [ingest_file(con, p) for p in sorted(raw_dir.glob("sr_*.tsv"))]
            results += sales
            results += [ingest_target(con, p) for p in sorted(raw_dir.glob(TARGET_GLOB))]
            results += [ingest_chain_target(con, p) for p in sorted(raw_dir.glob(CHAIN_TARGET_GLOB))]
            results += [ingest_returns(con, p) for p in sorted(raw_dir.glob(RETURN_GLOB))]
            reapply_all = migrate_units or product_changed or salesunit_changed
            apply_product_groups(con, None if reapply_all else [Path(r["file"]).stem for r in sales if r["status"] == "loaded"])
        except Exception:
            con.close()
            staging_db.unlink(missing_ok=True)
            staging_wal.unlink(missing_ok=True)
            raise

        con.close()
        staging_wal.unlink(missing_ok=True)
        any_changed = reapply_all or any(r.get("status") == "loaded" for r in results)
        if active_db.exists() and not any_changed:
            staging_db.unlink(missing_ok=True)
        else:
            safe_replace(staging_db, active_db)
            Path(str(active_db) + ".wal").unlink(missing_ok=True)
        return results


def archive_year(year: str, archive_dir: Path | None = None, db_path: Path | None = None, *, force: bool = False) -> dict:
    """Export a closed Jalali year from fact_sales to ZSTD Parquet and remove it from hot sr.duckdb."""
    if not year.isdigit() or len(year) != 4:
        raise ValueError(f"Invalid Jalali year {year!r} (expected 4 digits)")
    if not force:
        from datetime import date as _date
        from .jalali import gregorian_to_jalali
        current_jyear = gregorian_to_jalali(_date.today())[0]
        if int(year) >= current_jyear:
            raise ValueError(f"Cannot archive current or future Jalali year {year} (current year is {current_jyear}); pass force=True to override")
    target_db = db_path or config.DB_PATH
    out_dir = archive_dir or (target_db.parent / "archive")
    out_dir.mkdir(parents=True, exist_ok=True)
    out_file = out_dir / f"fact_sales_{year}.parquet"
    tmp_file = out_dir / f".fact_sales_{year}.parquet.tmp"
    like_pat = f"{year}%"
    with staged_connect(target_db) as con:
        cnt = int(con.execute("SELECT COUNT(*) FROM fact_sales WHERE year_month LIKE ?", [like_pat]).fetchone()[0] or 0)
        if cnt == 0:
            return {"year": year, "status": "empty", "rows": 0, "file": str(out_file)}
        escaped_tmp = str(tmp_file).replace("'", "''")
        try:
            con.execute(
                f"COPY (SELECT * FROM fact_sales WHERE year_month LIKE ? "
                f"ORDER BY core, year_month, branch, visitor_code, customer_code, jdate_key) "
                f"TO '{escaped_tmp}' (FORMAT PARQUET, COMPRESSION ZSTD)",
                [like_pat],
            )
            exported = int(con.execute(f"SELECT COUNT(*) FROM read_parquet('{escaped_tmp}')").fetchone()[0] or 0)
            if exported != cnt:
                raise RuntimeError(f"Archive verification failed for {year}: expected {cnt}, got {exported}")
            safe_replace(tmp_file, out_file)
        except Exception:
            tmp_file.unlink(missing_ok=True)
            raise
        con.execute("DELETE FROM fact_sales WHERE year_month LIKE ?", [like_pat])
        con.execute("CHECKPOINT")
    return {"year": year, "status": "archived", "rows": cnt, "file": str(out_file)}


if __name__ == "__main__":
    import sys
    if len(sys.argv) >= 3 and sys.argv[1] == "archive-year":
        print(archive_year(sys.argv[2]))
    else:
        for r in ingest_all():
            print(r)
