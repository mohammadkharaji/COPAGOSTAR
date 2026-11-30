"""Convert fact_sales quantities from base/sales units to real cartons using Product.xlsx."""
from __future__ import annotations

import threading
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path
from typing import Any

from .config import DB_PATH

_NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
_CACHE_LOCK = threading.Lock()
_CACHE: tuple[str, int, dict[tuple[str, str], float]] | None = None


def _default_product_xlsx() -> Path:
    return DB_PATH.parent / "product_incoming" / "Product.xlsx"


def _parse_product_xlsx(path: Path) -> dict[tuple[str, str], float]:
    """Read (product_code, sales_unit) -> qty_per_carton from sheet2 of Product.xlsx."""
    mapping: dict[tuple[str, str], float] = {}
    with zipfile.ZipFile(path) as zf:
        shared: list[str] = []
        if "xl/sharedStrings.xml" in zf.namelist():
            root = ET.fromstring(zf.read("xl/sharedStrings.xml"))
            for si in root.findall("m:si", _NS):
                shared.append("".join(t.text or "" for t in si.iter(f"{{{_NS['m']}}}t")))
        sheet_name = "xl/worksheets/sheet2.xml" if "xl/worksheets/sheet2.xml" in zf.namelist() else "xl/worksheets/sheet1.xml"
        sheet = ET.fromstring(zf.read(sheet_name))
        headers: dict[str, str] = {}
        col_p = col_pk = col_su = col_cc = ""
        for idx, row in enumerate(sheet.findall(".//m:row", _NS)):
            vals: dict[str, str] = {}
            for cell in row.findall("m:c", _NS):
                ref = cell.attrib.get("r", "")
                col = "".join(ch for ch in ref if ch.isalpha())
                v = cell.find("m:v", _NS)
                if v is None or v.text is None:
                    val = ""
                elif cell.attrib.get("t") == "s":
                    val = shared[int(v.text)]
                else:
                    val = v.text
                vals[col] = val.strip()
            if idx == 0:
                headers = {name: col for col, name in vals.items() if name}
                col_p = headers.get("ProductCode", "")
                col_pk = headers.get("کد همکاران", "")
                col_su = headers.get("SalesUnit", "")
                col_cc = headers.get("تعداد در کارتن", "")
                if not col_su or not col_cc or (not col_p and not col_pk):
                    return mapping
                continue
            su = vals.get(col_su, "")
            raw_cc = vals.get(col_cc, "")
            if not su or not raw_cc:
                continue
            try:
                cc = float(raw_cc)
            except ValueError:
                continue
            if cc <= 0:
                continue
            for code_col in (col_p, col_pk):
                if code_col:
                    code = vals.get(code_col, "")
                    if code:
                        mapping[(code, su)] = cc
    return mapping


def load_carton_map(path: Path | None = None) -> dict[tuple[str, str], float]:
    """Return cached (product_code, main_unit) -> qty_per_carton map."""
    global _CACHE
    target = path or _default_product_xlsx()
    try:
        mtime = target.stat().st_mtime_ns
    except OSError:
        return {}
    key = str(target)
    with _CACHE_LOCK:
        if _CACHE is not None and _CACHE[0] == key and _CACHE[1] == mtime:
            return _CACHE[2]
    parsed = _parse_product_xlsx(target)
    with _CACHE_LOCK:
        _CACHE = (key, mtime, parsed)
    return parsed


def _raw_qty_expr(con) -> str:
    cols = {r[0] for r in con.execute("DESCRIBE fact_sales").fetchall()}
    if "unit_multiplier" in cols:
        return "(qty / COALESCE(NULLIF(unit_multiplier, 0), 1.0))"
    return "qty"


def _factor(cmap: dict[tuple[str, str], float], product_code: str | None, main_unit: str | None) -> float:
    if not cmap or not product_code or not main_unit:
        return 1.0
    return cmap.get((product_code, main_unit), 1.0)


def overview_cartons(
    con,
    where_sql: str,
    params: list[Any],
    carton_map: dict[tuple[str, str], float] | None = None,
) -> tuple[float, float, float, float, float]:
    """Return (sum_qty, sum_qty_net, sales_qty, return_qty, promo_qty) in real cartons."""
    cmap = load_carton_map() if carton_map is None else carton_map
    qexpr = _raw_qty_expr(con)
    rows = con.execute(
        f"""SELECT product_code, main_unit,
                   COALESCE(SUM({qexpr}), 0),
                   COALESCE(SUM({qexpr}) FILTER (WHERE NOT is_promo), 0),
                   COALESCE(SUM({qexpr}) FILTER (WHERE NOT is_promo AND NOT is_return), 0),
                   COALESCE(SUM({qexpr}) FILTER (WHERE is_return), 0),
                   COALESCE(SUM({qexpr}) FILTER (WHERE is_promo), 0)
            FROM fact_sales
            WHERE {where_sql}
            GROUP BY 1, 2""",
        params,
    ).fetchall()
    tot = net = sales = ret = promo = 0.0
    for pcode, munit, q_all, q_net, q_sales, q_ret, q_promo in rows:
        div = _factor(cmap, pcode, munit)
        tot += (q_all or 0.0) / div
        net += (q_net or 0.0) / div
        sales += (q_sales or 0.0) / div
        ret += (q_ret or 0.0) / div
        promo += (q_promo or 0.0) / div
    return tot, net, sales, ret, promo


def grouped_cartons(
    con,
    group_expr: str,
    where_sql: str,
    params: list[Any],
    carton_map: dict[tuple[str, str], float] | None = None,
) -> dict[Any, tuple[float, float, float]]:
    """Return {group_key: (sum_qty, sum_qty_net, sales_qty)} in real cartons."""
    cmap = load_carton_map() if carton_map is None else carton_map
    qexpr = _raw_qty_expr(con)
    rows = con.execute(
        f"""SELECT {group_expr}, product_code, main_unit,
                   COALESCE(SUM({qexpr}), 0),
                   COALESCE(SUM({qexpr}) FILTER (WHERE NOT is_promo), 0),
                   COALESCE(SUM({qexpr}) FILTER (WHERE NOT is_promo AND NOT is_return), 0)
            FROM fact_sales
            WHERE {where_sql}
            GROUP BY 1, 2, 3""",
        params,
    ).fetchall()
    out: dict[Any, list[float]] = {}
    for gkey, pcode, munit, q_all, q_net, q_sales in rows:
        div = _factor(cmap, pcode, munit)
        acc = out.setdefault(gkey, [0.0, 0.0, 0.0])
        acc[0] += (q_all or 0.0) / div
        acc[1] += (q_net or 0.0) / div
        acc[2] += (q_sales or 0.0) / div
    return {k: (v[0], v[1], v[2]) for k, v in out.items()}
