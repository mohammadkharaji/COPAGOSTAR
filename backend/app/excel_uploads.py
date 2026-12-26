"""Server-side Excel (.xlsx) upload, validation, TSV conversion, and DuckDB ingest."""
from __future__ import annotations

import hashlib
import json
import logging
import re
import tempfile
import zipfile
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from decimal import Decimal, InvalidOperation
from pathlib import Path
from xml.etree import ElementTree as ET

from fastapi import HTTPException, Request

from . import config, ingest, rbac
from .config import DEFAULT_CORE
from .jalali import days_in_jalali_month, format_jdate, gregorian_to_jalali
from .normalize import normalize_text
from .query_helpers import _CACHE_LOCK, _READ_CACHE
from .schema import (
    BUSINESS_MANAGER_COLS,
    BUSINESS_MANAGER_FILE,
    CHAIN_TARGET_COLS,
    CUSTOMER_COLS,
    CUSTOMER_FILE,
    PERSONNEL_COLS,
    PERSONNEL_FILE,
    PRODUCT_FILE,
    RETURN_COLS,
    SALESUNIT_FILE,
    TARGET_COLS,
)

logger = logging.getLogger("sr.excel_uploads")

MAX_UPLOAD_BYTES = 100 * 1024 * 1024  # 100 MB cap for Excel workbooks
NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
RELNS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
FS = "\x1f"
RS = "\x1e"

UPLOAD_KINDS = frozenset({"returns", "customers", "targets", "targets_chain", "products", "personnel", "business_managers"})


class UploadError(ValueError):
    """Validation or conversion error surfaced to the admin UI as HTTP 400."""


class UploadConflictError(UploadError):
    """Existing target month file requires explicit overwrite confirmation (HTTP 409)."""


# ---------------------------------------------------------------------------
# Shared XLSX / XML helpers
# ---------------------------------------------------------------------------

_FORBIDDEN_XML_TOKENS = (b"<!doctype", b"<!entity")


class _SafeXmlStream:
    """Wrap a binary XML stream to reject DTD/ENTITY declarations before iterparse."""

    def __init__(self, stream):
        self._stream = stream
        self._tail = b""

    def read(self, size: int = -1) -> bytes:
        chunk = self._stream.read(size)
        if chunk:
            window = (self._tail + chunk).lower()
            if any(tok in window for tok in _FORBIDDEN_XML_TOKENS):
                raise UploadError("ساختار XML غیرمجاز در فایل اکسل شناسایی شد")
            self._tail = window[-16:]
        return chunk


def _load_shared_strings(zf: zipfile.ZipFile) -> list[str]:
    if "xl/sharedStrings.xml" not in zf.namelist():
        return []
    strings: list[str] = []
    with zf.open("xl/sharedStrings.xml") as ss_xml:
        for _, elem in ET.iterparse(_SafeXmlStream(ss_xml), events=("end",)):
            if elem.tag == f"{{{NS}}}si":
                parts = [t.text for t in elem.iter(f"{{{NS}}}t") if t.text]
                strings.append("".join(parts))
                elem.clear()
    return strings


def _col_index(ref: str) -> int:
    idx = 0
    for ch in ref:
        if "A" <= ch <= "Z":
            idx = idx * 26 + (ord(ch) - ord("A") + 1)
        elif "a" <= ch <= "z":
            idx = idx * 26 + (ord(ch) - ord("a") + 1)
        else:
            break
    return idx - 1


def _cell_value(cell: ET.Element, shared: list[str]) -> str:
    c_type = cell.attrib.get("t", "")
    if c_type == "inlineStr":
        is_tag = cell.find(f"{{{NS}}}is")
        return "".join(t.text for t in is_tag.iter(f"{{{NS}}}t") if t.text) if is_tag is not None else ""
    if c_type == "s":
        v_tag = cell.find(f"{{{NS}}}v")
        idx_str = v_tag.text if v_tag is not None and v_tag.text else ""
        return shared[int(idx_str)] if idx_str.isdigit() and int(idx_str) < len(shared) else ""
    is_tag = cell.find(f"{{{NS}}}is")
    if is_tag is not None:
        return "".join(t.text for t in is_tag.iter(f"{{{NS}}}t") if t.text)
    v_tag = cell.find(f"{{{NS}}}v")
    return v_tag.text if v_tag is not None and v_tag.text else ""


MAX_UNCOMPRESSED_BYTES = 500 * 1024 * 1024
MAX_ZIP_MEMBERS = 2000


def _validate_zip_safety(zf: zipfile.ZipFile) -> None:
    """Reject zip bombs and path-traversal members before parsing XML."""
    infos = zf.infolist()
    if len(infos) > MAX_ZIP_MEMBERS:
        raise UploadError("تعداد فایل‌های داخلی اکسل بیش از حد مجاز است")
    total_size = 0
    for info in infos:
        if ".." in info.filename or info.filename.startswith("/"):
            raise UploadError("ساختار فایل اکسل نامعتبر است")
        total_size += max(0, int(info.file_size or 0))
        if total_size > MAX_UNCOMPRESSED_BYTES:
            raise UploadError("حجم بازشده فایل اکسل بیش از سقف مجاز (۵۰۰ مگابایت) است")


def _safe_fromstring(data: bytes) -> ET.Element:
    lowered = data.lower()
    if any(tok in lowered for tok in _FORBIDDEN_XML_TOKENS):
        raise UploadError("ساختار XML غیرمجاز در فایل اکسل شناسایی شد")
    return ET.fromstring(data)


def _resolve_sheets(zf: zipfile.ZipFile) -> dict[str, tuple[str, str]]:
    """Return {sheet_name: (state, zip_member_path)}."""
    _validate_zip_safety(zf)
    wb = _safe_fromstring(zf.read("xl/workbook.xml"))
    rels = _safe_fromstring(zf.read("xl/_rels/workbook.xml.rels"))
    rid_to_target: dict[str, str] = {}
    for rel in rels:
        rid_to_target[rel.attrib.get("Id", "")] = rel.attrib.get("Target", "")
    out: dict[str, tuple[str, str]] = {}
    for s in wb.findall(f".//{{{NS}}}sheet"):
        name = s.attrib.get("name", "")
        state = s.attrib.get("state", "visible")
        rid = s.attrib.get(f"{{{RELNS}}}id") or s.attrib.get("r:id", "")
        target = rid_to_target.get(rid, "").lstrip("/")
        if target and not target.startswith("xl/"):
            target = f"xl/{target}"
        out[name] = (state, target)
    return out


def _iter_sheet_rows(zf: zipfile.ZipFile, member_path: str, shared: list[str]):
    """Yield (row_idx_1based, {col_idx_0based: raw_str}) streamingly."""
    if member_path not in zf.namelist():
        raise UploadError(f"شیت مورد نظر ({member_path}) در فایل اکسل یافت نشد")
    with zf.open(member_path) as sheet_xml:
        for _, elem in ET.iterparse(_SafeXmlStream(sheet_xml), events=("end",)):
            if elem.tag == f"{{{NS}}}row":
                row_idx = int(elem.attrib.get("r", 0) or 0)
                cells: dict[int, str] = {}
                for c in elem.findall(f"{{{NS}}}c"):
                    ref = c.attrib.get("r", "")
                    if not ref:
                        continue
                    col_i = _col_index(ref)
                    if col_i >= 0:
                        val = _cell_value(c, shared)
                        if val != "":
                            cells[col_i] = val
                yield row_idx, cells
                elem.clear()


def _clean_cell(val: str | None) -> str:
    if not val:
        return ""
    s = re.sub(r"[\t\r\n\x1f\x1e]+", " ", str(val))
    return normalize_text(s) or ""


def _atomic_write_text(dest: Path, text: str) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    part = dest.with_name(f"{dest.name}.part")
    part.write_text(text, encoding="utf-8", newline="\n")
    part.replace(dest)


# ---------------------------------------------------------------------------
# 1. Personnel (پرسنل *.xlsx -> personnel.tsv)
# ---------------------------------------------------------------------------

_PERSONNEL_HEADERS = {
    "شعبه": "branch",
    "line": "sales_line",
    "کد ویزیتوری": "visitor_code",
    "vis.vis": "visitor_name",
    "نام سرپرست": "supervisor",
    "رئیس فروش": "sales_chief",
    "مدیر شعبه": "branch_manager",
    "مدیر ناحیه": "regional_manager",
}


def convert_personnel_xlsx(xlsx_path: Path, raw_dir: Path) -> dict:
    with zipfile.ZipFile(xlsx_path, "r") as zf:
        shared = _load_shared_strings(zf)
        sheets = _resolve_sheets(zf)
        sheet_path = next((p for _, (_, p) in sheets.items() if p in zf.namelist()), "xl/worksheets/sheet1.xml")
        rows_iter = _iter_sheet_rows(zf, sheet_path, shared)
        header_map: dict[int, str] = {}
        records: dict[str, dict[str, str]] = {}
        for row_idx, cells in rows_iter:
            if not header_map:
                candidate = {}
                for ci, raw_h in cells.items():
                    key = (normalize_text(raw_h) or "").lower()
                    if key in _PERSONNEL_HEADERS:
                        candidate[ci] = _PERSONNEL_HEADERS[key]
                if "visitor_code" in candidate.values() and "regional_manager" in candidate.values():
                    header_map = candidate
                    continue
                if row_idx > 10:
                    break
                continue

            rec = {col: "" for col in PERSONNEL_COLS}
            for ci, col_name in header_map.items():
                val = _clean_cell(cells.get(ci, ""))
                if col_name == "visitor_code" and val.endswith(".0") and val[:-2].isdigit():
                    val = val[:-2]
                if val == "-" and col_name in ("supervisor", "sales_chief", "branch_manager", "regional_manager"):
                    val = ""
                rec[col_name] = val
            if not rec["visitor_code"]:
                continue
            records[rec["visitor_code"]] = rec

    if not header_map or not records:
        raise UploadError("ساختار فایل پرسنل معتبر نیست؛ ستون‌های شعبه، کد ویزیتوری، سرپرست، مدیر شعبه و مدیر ناحیه باید وجود داشته باشند")

    lines = [FS.join(PERSONNEL_COLS)]
    for rec in records.values():
        lines.append(FS.join(rec[c] for c in PERSONNEL_COLS))
    out_path = raw_dir / PERSONNEL_FILE
    _atomic_write_text(out_path, RS.join(lines) + RS)
    return {
        "file_name": PERSONNEL_FILE,
        "rows": len(records),
        "regional_managers": len({r["regional_manager"] for r in records.values() if r["regional_manager"]}),
        "branch_managers": len({r["branch_manager"] for r in records.values() if r["branch_manager"]}),
    }


# ---------------------------------------------------------------------------
# 1b. Business Managers (مدیر بیزینس.xlsx -> business_managers.tsv)
# ---------------------------------------------------------------------------

_BM_MANAGER_HEADERS = {
    normalize_text(h).lower()
    for h in ("مدیر بیزینس", "نام مدیر بیزینس", "مدیر گروه", "مدیر گروه کالایی")
}
_BM_PRODUCT_HEADERS = {
    normalize_text(h).lower()
    for h in ("نام محصول", "گروه محصول", "گروه کالایی", "گروه کالای اصلی")
}


def convert_business_managers_xlsx(xlsx_path: Path, raw_dir: Path) -> dict:
    with zipfile.ZipFile(xlsx_path, "r") as zf:
        shared = _load_shared_strings(zf)
        sheets = _resolve_sheets(zf)
        sheet_path = next(
            (p for _, (st, p) in sheets.items() if st in (None, "visible", "") and p in zf.namelist()),
            next((p for _, (_, p) in sheets.items() if p in zf.namelist()), "xl/worksheets/sheet1.xml"),
        )
        rows_iter = _iter_sheet_rows(zf, sheet_path, shared)
        header_map: dict[int, str] = {}
        records: dict[tuple[str, str], dict[str, str]] = {}
        for row_idx, cells in rows_iter:
            if not header_map:
                candidate: dict[int, str] = {}
                for ci, raw_h in cells.items():
                    key = (normalize_text(raw_h) or "").lower()
                    if key in _BM_MANAGER_HEADERS:
                        candidate[ci] = "manager_name"
                    elif key in _BM_PRODUCT_HEADERS:
                        candidate[ci] = "product_group"
                if "manager_name" in candidate.values() and "product_group" in candidate.values():
                    header_map = candidate
                    continue
                if row_idx > 10:
                    break
                continue

            mgr_ci = next(ci for ci, name in header_map.items() if name == "manager_name")
            pg_ci = next(ci for ci, name in header_map.items() if name == "product_group")
            manager_name = _clean_cell(cells.get(mgr_ci, ""))
            raw_pg = _clean_cell(cells.get(pg_ci, ""))
            if not manager_name and not raw_pg:
                continue
            if not manager_name or not raw_pg:
                raise UploadError(f"ردیف {row_idx}: نام مدیر بیزینس و نام محصول هر دو الزامی هستند")
            if raw_pg.startswith("گروه "):
                main_group = raw_pg
                product_group = raw_pg[len("گروه "):].strip()
            else:
                product_group = raw_pg
                main_group = f"گروه {raw_pg}"
            if not product_group:
                raise UploadError(f"ردیف {row_idx}: نام محصول معتبر نیست")
            records[(manager_name, product_group)] = {
                "manager_name": manager_name,
                "product_group": product_group,
                "main_group": main_group,
            }

    if not header_map or not records:
        raise UploadError("ساختار فایل مدیران بیزینس معتبر نیست؛ ستون‌های «مدیر بیزینس» و «نام محصول» باید وجود داشته باشند")

    lines = [FS.join(BUSINESS_MANAGER_COLS)]
    for rec in records.values():
        lines.append(FS.join(rec[c] for c in BUSINESS_MANAGER_COLS))
    out_path = raw_dir / BUSINESS_MANAGER_FILE
    _atomic_write_text(out_path, RS.join(lines) + RS)
    return {
        "file_name": BUSINESS_MANAGER_FILE,
        "rows": len(records),
        "managers": len({r["manager_name"] for r in records.values()}),
        "product_groups": len({r["product_group"] for r in records.values()}),
    }


# ---------------------------------------------------------------------------
# 2. Customers (اطلاعات کامل مشتریان.xlsx -> customer.tsv)
# ---------------------------------------------------------------------------

_CUSTOMER_COL_LETTERS = {
    "B": "sales_line",
    "C": "exceptional",
    "D": "grade",
    "E": "account_class",
    "F": "introducer",
    "G": "status",
    "H": "branch",
    "I": "route_step",
    "J": "route_no",
    "K": "region",
    "R": "guild",
    "T": "customer_name",
    "U": "customer_code",
    "V": "customer_id",
}
_CUSTOMER_IDX_MAP = {_col_index(k): v for k, v in _CUSTOMER_COL_LETTERS.items()}


def convert_customers_xlsx(xlsx_path: Path, raw_dir: Path) -> dict:
    customers_map: dict[str, dict[str, str]] = {}
    total_raw = 0
    with zipfile.ZipFile(xlsx_path, "r") as zf:
        sheets = _resolve_sheets(zf)
        sheet_target = sheets[0][1] if sheets else "xl/worksheets/sheet1.xml"
        shared = _load_shared_strings(zf)
        for row_idx, cells in _iter_sheet_rows(zf, sheet_target, shared):
            if row_idx <= 1:
                continue
            row_dict = {col_name: _clean_cell(cells.get(ci, "")) for ci, col_name in _CUSTOMER_IDX_MAP.items() if ci in cells}
            code = row_dict.get("customer_code", "")
            if not code:
                continue
            total_raw += 1
            existing = customers_map.get(code)
            if not existing:
                customers_map[code] = row_dict
            else:
                if row_dict.get("status") == "فعال" and existing.get("status") != "فعال":
                    existing["status"] = "فعال"
                curr_line = existing.get("sales_line", "")
                new_line = row_dict.get("sales_line", "")
                if new_line and new_line not in curr_line:
                    existing["sales_line"] = f"{curr_line} / {new_line}" if curr_line else new_line
                for col in CUSTOMER_COLS:
                    if not existing.get(col) and row_dict.get(col):
                        existing[col] = row_dict[col]

    if not customers_map:
        raise UploadError("هیچ رکورد معتبری در فایل مشتریان یافت نشد")

    out_path = raw_dir / CUSTOMER_FILE
    out_path.parent.mkdir(parents=True, exist_ok=True)
    part = out_path.with_name(f"{out_path.name}.part")
    with part.open("w", encoding="utf-8", newline="\n") as f:
        f.write("\t".join(CUSTOMER_COLS) + "\n")
        for c in customers_map.values():
            f.write("\t".join(c.get(col, "") for col in CUSTOMER_COLS) + "\n")
    part.replace(out_path)
    return {"file_name": CUSTOMER_FILE, "rows": len(customers_map), "total_raw": total_raw}


# ---------------------------------------------------------------------------
# 3. Products & SalesUnit (Product.xlsx -> product.tsv + salesunit.tsv)
# ---------------------------------------------------------------------------

_DASHBOARD_GROUPS = frozenset({
    "گروه ویفر", "گروه آرایشی و بهداشتی", "گروه بیسکوییت", "گروه نودالیت",
    "گروه آدامس", "گروه توت سوییت", "گروه قهوه", "گروه عصاره", "گروه سوپ",
    "گروه دراژه", "گروه شکلات صبحانه", "گروه ادویه و چاشنی", "گروه غلات صبحانه",
    "گروه دسر", "گروه تبلیغاتی", "گروه پاستا", "گروه قهوه دان",
    "گروه پرک و بلغور", "گروه پوره سیب زمینی",
})

_PRODUCT_OUTPUT_COLS = [
    ("Product[UniqueProductCode]", "UniqueProductCode"),
    ("Product[ProductCode]", "ProductCode"),
    ("Product[گروه کالای اصلی]", "گروه کالای اصلی"),
    ("Product[ProductCategory]", "ProductCategory"),
    ("Product[TargetCategory]", "TargetCategory"),
    ("Product[Brand]", "Brand"),
    ("Product[ProductType]", "ProductType"),
    ("Product[SalesUnit]", "SalesUnit"),
    ("Product[SalesUnitMultiplyer]", "SalesUnitMultiplyer"),
    ("Product[تعداد در کارتن]", "تعداد در کارتن"),
    ("Product[تعداد در کارتن مادر]", "تعداد در کارتن مادر"),
    ("Product[Packaging]", "Packaging"),
    ("Product[SupplyPackageMultiplier]", "SupplyPackageMultiplier"),
    ("Product[SalesQTY]", "SalesQTY"),
    ("Product[ProductName]", "ProductName"),
    ("Product[SystemName]", "SystemName"),
]


def convert_products_xlsx(xlsx_path: Path, raw_dir: Path) -> dict:
    with zipfile.ZipFile(xlsx_path, "r") as zf:
        shared = _load_shared_strings(zf)
        sheets = _resolve_sheets(zf)
        if "Product" not in sheets:
            raise UploadError("شیت Product در فایل کالاها یافت نشد")
        _, prod_path = sheets["Product"]
        prod_rows = list(_iter_sheet_rows(zf, prod_path, shared))
        if not prod_rows:
            raise UploadError("شیت Product خالی است")

        header_cells = prod_rows[0][1]
        header_to_idx = {v.strip(): k for k, v in header_cells.items()}
        col_idx_map = {out_col: header_to_idx.get(xl_hdr) for out_col, xl_hdr in _PRODUCT_OUTPUT_COLS}
        if col_idx_map["Product[UniqueProductCode]"] is None or col_idx_map["Product[ProductCode]"] is None:
            raise UploadError("ستون‌های کلیدی UniqueProductCode یا ProductCode در شیت Product یافت نشد")

        mg_idx = col_idx_map.get("Product[گروه کالای اصلی]")
        out_lines = [FS.join(out_col for out_col, _ in _PRODUCT_OUTPUT_COLS)]
        count = 0
        for _, cells in prod_rows[1:]:
            if mg_idx is not None:
                mg_val = _clean_cell(cells.get(mg_idx, ""))
                if mg_val and mg_val not in _DASHBOARD_GROUPS:
                    continue
            vals = [
                _clean_cell(cells.get(col_idx_map[out_col], "")) if col_idx_map[out_col] is not None else ""
                for out_col, _ in _PRODUCT_OUTPUT_COLS
            ]
            if not any(vals):
                continue
            out_lines.append(FS.join(vals))
            count += 1

        if count == 0:
            raise UploadError("هیچ کالای معتبری در شیت Product یافت نشد")
        _atomic_write_text(raw_dir / PRODUCT_FILE, RS.join(out_lines) + RS)

        su_count = 0
        if "SalesUnit" in sheets:
            _, su_path = sheets["SalesUnit"]
            su_rows = list(_iter_sheet_rows(zf, su_path, shared))
            if len(su_rows) > 1:
                su_hdrs = [
                    "SalesUnit[SalesUnit]", "SalesUnit[SalesUnitCode]", "SalesUnit[Column3]",
                    "SalesUnit[ضریب]", "SalesUnit[Column5]", "SalesUnit[353]",
                ]
                su_lines = [FS.join(su_hdrs)]
                for _, cells in su_rows[1:]:
                    name = _clean_cell(cells.get(0, ""))
                    if not name or name == "SalesUnit":
                        continue
                    su_lines.append(FS.join(_clean_cell(cells.get(i, "")) for i in range(6)))
                    su_count += 1
                if su_count > 0:
                    _atomic_write_text(raw_dir / SALESUNIT_FILE, RS.join(su_lines) + RS)

    return {"file_name": PRODUCT_FILE, "rows": count, "salesunit_rows": su_count}


# ---------------------------------------------------------------------------
# 4. Monthly Targets (Target.MM.xlsx -> target_kg_<YYYYMM>.tsv)
# ---------------------------------------------------------------------------

def _current_target_year() -> str:
    from datetime import date as _date
    from .jalali import gregorian_to_jalali
    return str(gregorian_to_jalali(_date.today())[0])


_TARGET_MONTH_FILE = re.compile(r"Target\.(0[1-9]|1[0-2])\.xlsx", re.IGNORECASE)
_TARGET_YEAR = _current_target_year()
_TARGET_REQUIRED_HEADERS = (
    "شعبه", "Line", "TargetCategory", "گروه", "کد ویزیتوری", "VIS.VIS",
    "هدف ریالی تارگت کتگوری", "نام سرپرست", "نام مدیر",
)


def _resolve_target_month(filename: str, month: str | None) -> str:
    m = _TARGET_MONTH_FILE.fullmatch(Path(filename).name)
    from_name = f"{_current_target_year()}/{m.group(1)}" if m else None
    if not month:
        if not from_name:
            raise UploadError("نام فایل باید به فرمت Target.MM.xlsx (مثلاً Target.09.xlsx) باشد یا ماه را انتخاب کنید")
        return from_name
    cleaned = month.strip()
    if not re.fullmatch(r"14\d{2}/(0[1-9]|1[0-2])", cleaned):
        raise UploadError("فرمت ماه باید 1405/09 باشد")
    if from_name and cleaned != from_name:
        raise UploadError(f"ماه انتخابی ({cleaned}) با نام فایل ({from_name}) مطابقت ندارد")
    return cleaned


def convert_target_xlsx(xlsx_path: Path, raw_dir: Path, filename: str, month: str | None = None, overwrite: bool = False) -> dict:
    ym_slash = _resolve_target_month(filename, month)
    ym_compact = ym_slash.replace("/", "")
    dest = raw_dir / f"target_{DEFAULT_CORE}_{ym_compact}.tsv"
    if dest.exists() and not overwrite:
        raise UploadConflictError(f"فایل تارگت ماه {ym_slash} روی سرور موجود است؛ برای جایگزینی تایید کنید")

    with zipfile.ZipFile(xlsx_path, "r") as zf:
        shared = _load_shared_strings(zf)
        sheets = _resolve_sheets(zf)
        sheet_info = sheets.get("هدف نهایی")
        if not sheet_info or sheet_info[0] != "visible":
            raise UploadError("شیت قابل مشاهده «هدف نهایی» در فایل تارگت یافت نشد")
        rows_iter = list(_iter_sheet_rows(zf, sheet_info[1], shared))

    if len(rows_iter) < 2:
        raise UploadError("شیت «هدف نهایی» خالی است")

    hdr_cells = rows_iter[0][1]
    hdr_to_idx = {normalize_text(v): k for k, v in hdr_cells.items()}
    missing = [h for h in _TARGET_REQUIRED_HEADERS if normalize_text(h) not in hdr_to_idx]
    if missing:
        raise UploadError(f"ستون‌های الزامی در شیت «هدف نهایی» یافت نشد: {', '.join(missing)}")

    col_idx = {h: hdr_to_idx[normalize_text(h)] for h in _TARGET_REQUIRED_HEADERS}
    cov_idx = hdr_to_idx.get(normalize_text("هدف پوشش"))

    grouped: dict[tuple[str, str, str, str], dict] = {}
    coverage: dict[tuple[str, str], str] = {}
    for row_idx, cells in rows_iter[1:]:
        branch = _clean_cell(cells.get(col_idx["شعبه"], ""))
        line = _clean_cell(cells.get(col_idx["Line"], ""))
        category = _clean_cell(cells.get(col_idx["TargetCategory"], ""))
        group = _clean_cell(cells.get(col_idx["گروه"], ""))
        code = _clean_cell(cells.get(col_idx["کد ویزیتوری"], ""))
        if code.endswith(".0") and code[:-2].isdigit():
            code = code[:-2]
        name = _clean_cell(cells.get(col_idx["VIS.VIS"], ""))
        supervisor = _clean_cell(cells.get(col_idx["نام سرپرست"], ""))
        manager = _clean_cell(cells.get(col_idx["نام مدیر"], ""))
        rial_raw = cells.get(col_idx["هدف ریالی تارگت کتگوری"], "")
        if not any([branch, line, category, group, name, rial_raw]):
            continue
        if not (branch and category and name):
            raise UploadError(f"ردیف {row_idx}: شعبه، TargetCategory و نام ویزیتور الزامی هستند")
        try:
            rial_val = float(str(rial_raw or "0").replace(",", ""))
        except ValueError as exc:
            raise UploadError(f"ردیف {row_idx}: مقدار هدف ریالی نامعتبر است ({rial_raw})") from exc

        if cov_idx is not None and cov_idx in cells:
            cov_raw = str(cells.get(cov_idx, "")).replace(",", "").strip()
            if cov_raw:
                try:
                    coverage[(branch, name)] = f"{float(cov_raw):.0f}"
                except ValueError:
                    pass

        key = (branch, line, category, name)
        if key not in grouped:
            grouped[key] = {
                "branch": branch, "line": line, "category": category, "group": group,
                "code": code, "name": name, "supervisor": supervisor, "manager": manager, "rial": rial_val,
            }
        else:
            grouped[key]["rial"] += rial_val

    if not grouped:
        raise UploadError("هیچ ردیف معتبری در فایل تارگت یافت نشد")

    out_lines = [FS.join(TARGET_COLS)]
    for item in grouped.values():
        cov = coverage.get((item["branch"], item["name"]), "")
        row = [
            ym_compact, item["branch"], item["line"], item["category"], item["group"],
            item["code"], item["name"], item["supervisor"], item["manager"],
            f"{item['rial']:.2f}", cov,
        ]
        out_lines.append(FS.join(row))
    _atomic_write_text(dest, RS.join(out_lines) + RS)
    return {"file_name": dest.name, "rows": len(grouped), "month": ym_slash}


# ---------------------------------------------------------------------------
# 4b. Chain Monthly Targets (<Month> <YYYY>.xlsx -> target_ch_<YYYYMM>.tsv)
# ---------------------------------------------------------------------------

_PERSIAN_MONTHS = {
    normalize_text(name): num
    for name, num in (
        ("فروردین", "01"), ("اردیبهشت", "02"), ("خرداد", "03"), ("تیر", "04"),
        ("مرداد", "05"), ("شهریور", "06"), ("مهر", "07"), ("آبان", "08"),
        ("آذر", "09"), ("دی", "10"), ("بهمن", "11"), ("اسفند", "12"),
    )
}
_CHAIN_MONTH_NUM_RE = re.compile(r"(14\d{2})[/._\- ]?(0[1-9]|1[0-2])(?:\b|[^\d])")
_CHAIN_TARGET_FILE_RE = re.compile(r"Target(?:Chain)?[._\-](0[1-9]|1[0-2])", re.IGNORECASE)
_CHAIN_TARGET_HEADERS = (
    "CSPCode", "CSPName", "لاین", "منطقه", "گروه تجاری", "VisitorName",
    "zone", "سرپرست 1", "سرپرست 2", "برند", "گروه هدف", "TargetCategory",
    "AhdafeRial",
)
_NA_TOKENS = frozenset({"#n/a", "n/a", "#ref!", "#value!", "#name?", "-"})


def _clean_chain_cell(val: str | None, *, zero_is_empty: bool = False) -> str:
    s = _clean_cell(val)
    if not s or s.lower() in _NA_TOKENS:
        return ""
    if zero_is_empty and s == "0":
        return ""
    return s


def _resolve_chain_target_month(filename: str, month: str | None) -> str:
    stem = _ascii_digits(normalize_text(Path(filename).stem) or "")
    from_name: str | None = None
    for m_name, m_num in _PERSIAN_MONTHS.items():
        if m_name and m_name in stem:
            ym_match = re.search(r"(14\d{2})", stem)
            yr = ym_match.group(1) if ym_match else _current_target_year()
            from_name = f"{yr}/{m_num}"
            break
    if not from_name:
        if m := _CHAIN_MONTH_NUM_RE.search(stem):
            from_name = f"{m.group(1)}/{m.group(2)}"
        elif m := _CHAIN_TARGET_FILE_RE.search(stem):
            from_name = f"{_current_target_year()}/{m.group(1)}"

    if not month:
        if not from_name:
            raise UploadError("ماه از نام فایل قابل تشخیص نیست (مثلاً «آذر 1405.xlsx»)؛ لطفاً ماه را از فهرست انتخاب کنید")
        return from_name
    cleaned = month.strip()
    if not re.fullmatch(r"14\d{2}/(0[1-9]|1[0-2])", cleaned):
        raise UploadError("فرمت ماه باید 1405/09 باشد")
    if from_name and cleaned != from_name:
        raise UploadError(f"ماه انتخابی ({cleaned}) با نام فایل ({from_name}) مطابقت ندارد")
    return cleaned


def convert_chain_target_xlsx(xlsx_path: Path, raw_dir: Path, filename: str, month: str | None = None, overwrite: bool = False) -> dict:
    ym_slash = _resolve_chain_target_month(filename, month)
    ym_compact = ym_slash.replace("/", "")
    dest = raw_dir / f"target_ch_{ym_compact}.tsv"
    if dest.exists() and not overwrite:
        raise UploadConflictError(f"فایل تارگت زنجیره‌ای ماه {ym_slash} روی سرور موجود است؛ برای جایگزینی تایید کنید")

    with zipfile.ZipFile(xlsx_path, "r") as zf:
        shared = _load_shared_strings(zf)
        sheets = _resolve_sheets(zf)
        sheet_info = next(
            (info for name, info in sheets.items() if normalize_text(name) == "اهداف" and info[0] in (None, "visible", "")),
            None,
        )
        if not sheet_info:
            raise UploadError("شیت قابل مشاهده «اهداف» در فایل تارگت زنجیره‌ای یافت نشد")

        hdr_to_idx: dict[str, int] = {}
        col_idx: dict[str, int] = {}
        qty_idx: int | None = None
        grouped: dict[tuple[str, ...], dict] = {}
        for row_idx, cells in _iter_sheet_rows(zf, sheet_info[1], shared):
            if not col_idx:
                hdr_to_idx = {normalize_text(v): k for k, v in cells.items() if v}
                missing = [h for h in _CHAIN_TARGET_HEADERS if normalize_text(h) not in hdr_to_idx]
                qty_idx = hdr_to_idx.get(normalize_text("Sum of AhdafTedadi"))
                if qty_idx is None:
                    qty_idx = hdr_to_idx.get(normalize_text("AhdafTedadi"))
                if qty_idx is None:
                    missing.append("Sum of AhdafTedadi")
                if missing:
                    raise UploadError(f"ستون‌های الزامی در شیت «اهداف» یافت نشد: {', '.join(missing)}")
                col_idx = {h: hdr_to_idx[normalize_text(h)] for h in _CHAIN_TARGET_HEADERS}
                continue

            csp_code = _clean_chain_cell(cells.get(col_idx["CSPCode"], ""))
            if csp_code.endswith(".0") and csp_code[:-2].isdigit():
                csp_code = csp_code[:-2]
            csp_name = _clean_chain_cell(cells.get(col_idx["CSPName"], ""))
            line = _clean_chain_cell(cells.get(col_idx["لاین"], ""))
            region = _clean_chain_cell(cells.get(col_idx["منطقه"], ""))
            commercial_group = _clean_chain_cell(cells.get(col_idx["گروه تجاری"], ""))
            visitor_name = _clean_chain_cell(cells.get(col_idx["VisitorName"], ""), zero_is_empty=True)
            zone = _clean_chain_cell(cells.get(col_idx["zone"], ""))
            sup1 = _clean_chain_cell(cells.get(col_idx["سرپرست 1"], ""))
            sup2 = _clean_chain_cell(cells.get(col_idx["سرپرست 2"], ""))
            brand = _clean_chain_cell(cells.get(col_idx["برند"], ""))
            product_group = _clean_chain_cell(cells.get(col_idx["گروه هدف"], ""))
            category = _clean_chain_cell(cells.get(col_idx["TargetCategory"], ""))
            qty_raw = cells.get(qty_idx, "") if qty_idx is not None else ""
            rial_raw = cells.get(col_idx["AhdafeRial"], "")
            if not any([csp_name, commercial_group, category, qty_raw, rial_raw]):
                continue
            if not (category and (commercial_group or csp_name)):
                raise UploadError(f"ردیف {row_idx}: گروه تجاری/نام فروشگاه و TargetCategory الزامی هستند")
            try:
                qty_val = float(str(qty_raw or "0").replace(",", ""))
                rial_val = float(str(rial_raw or "0").replace(",", ""))
            except ValueError as exc:
                raise UploadError(f"ردیف {row_idx}: مقدار عددی هدف تعدادی یا ریالی نامعتبر است") from exc
            if qty_val < 0 or rial_val < 0:
                raise UploadError(f"ردیف {row_idx}: مقدار هدف نمی‌تواند منفی باشد")

            key = (csp_name, line, region, commercial_group, visitor_name, zone, sup1, sup2, brand, category)
            item = grouped.get(key)
            if item is None:
                grouped[key] = {
                    "csp_code": csp_code,
                    "csp_name": csp_name,
                    "line": line,
                    "region": region,
                    "commercial_group": commercial_group,
                    "visitor_name": visitor_name,
                    "visitor_code": "",
                    "zone": zone,
                    "supervisor_1": sup1,
                    "supervisor_2": sup2,
                    "brand": brand,
                    "product_group": product_group,
                    "target_category": category,
                    "target_qty": qty_val,
                    "target_rial": rial_val,
                }
            else:
                if not item["csp_code"] and csp_code:
                    item["csp_code"] = csp_code
                if not item["product_group"] and product_group:
                    item["product_group"] = product_group
                item["target_qty"] += qty_val
                item["target_rial"] += rial_val

    if not col_idx or not grouped:
        raise UploadError("هیچ ردیف معتبری در شیت «اهداف» فایل تارگت زنجیره‌ای یافت نشد")

    out_lines = [FS.join(CHAIN_TARGET_COLS)]
    for item in grouped.values():
        row = [
            ym_compact,
            item["csp_code"],
            item["csp_name"],
            item["line"],
            item["region"],
            item["commercial_group"],
            item["visitor_name"],
            item["visitor_code"],
            item["zone"],
            item["supervisor_1"],
            item["supervisor_2"],
            item["brand"],
            item["product_group"],
            item["target_category"],
            f"{item['target_qty']:.4f}",
            f"{item['target_rial']:.2f}",
        ]
        out_lines.append(FS.join(row))
    _atomic_write_text(dest, RS.join(out_lines) + RS)
    return {"file_name": dest.name, "rows": len(grouped), "month": ym_slash}


# ---------------------------------------------------------------------------
# 5. Daily Returns (40614*.xlsx -> ret_kg_<YYYYMMDD>_<HHMM>.tsv + state)
# ---------------------------------------------------------------------------

_RETURNS_HEADERS = [
    "مرکز فروش", "شماره حواله پخش", "شماره تور", "تاریخ تور", "کد مشتری",
    "نام مشتری", "سوپروایزر", "ویزیتور", "موزع", "راننده",
    "زمان تایید درخواست", "شماره حواله", "تاریخ حواله", "مبلغ حواله", "شماره فاکتور",
    "زمان ثبت فاکتور", "مبلغ فاکتور", "روش تسویه", "ريال کل برگشتی", "ريال جز برگشتی", "دلیل برگشتی",
]
_RETURNS_STATE_VERSION = 1
_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
_DATE_RE = re.compile(r"(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})(?!\d)")
_COMPACT_DATE_RE = re.compile(r"(\d{4})(\d{2})(\d{2})")


def _ascii_digits(s: str) -> str:
    return s.translate(_DIGITS)


def _number_text(raw: str) -> str:
    try:
        d = Decimal(raw)
    except InvalidOperation:
        return raw
    if d == d.to_integral_value():
        return str(int(d))
    return format(d.normalize(), "f")


def _parse_jalali_date(raw: str) -> str | None:
    s = _ascii_digits(_clean_cell(raw)).strip()
    if not s:
        return None
    if re.fullmatch(r"\d+(\.\d+)?", s) and 20000 <= float(s) <= 90000:
        return format_jdate(*gregorian_to_jalali(date(1899, 12, 30) + timedelta(days=int(float(s)))))
    m = _DATE_RE.match(s) or (_COMPACT_DATE_RE.fullmatch(s) if s.isdigit() else None)
    if not m:
        return None
    y, mo, d = (int(g) for g in m.groups())
    try:
        if 1300 <= y <= 1499:
            if not 1 <= mo <= 12 or not 1 <= d <= days_in_jalali_month(y, mo):
                return None
            return format_jdate(y, mo, d)
        if 1900 <= y <= 2100:
            return format_jdate(*gregorian_to_jalali(date(y, mo, d)))
    except ValueError:
        return None
    return None


def _parse_decimal_str(val: str) -> str:
    s = _ascii_digits(str(val or "0")).replace(",", "").replace("٬", "").replace("٫", ".").replace(" ", "").strip()
    if not s:
        return "0"
    try:
        d = Decimal(s)
    except InvalidOperation as exc:
        raise UploadError(f"مقدار عددی نامعتبر در فایل مرجوعی: {val}") from exc
    if not d.is_finite():
        raise UploadError(f"مقدار عددی نامعتبر در فایل مرجوعی: {val}")
    return str(int(d)) if d == d.to_integral_value() else format(d.normalize(), "f")


def convert_returns_xlsx(xlsx_path: Path, raw_dir: Path, state_path: Path) -> dict:
    with zipfile.ZipFile(xlsx_path, "r") as zf:
        shared = _load_shared_strings(zf)
        sheets = _resolve_sheets(zf)
        sheet_path = next((p for _, (st, p) in sheets.items() if st in (None, "visible", "") and p in zf.namelist()), "xl/worksheets/sheet1.xml")
        rows_iter = list(_iter_sheet_rows(zf, sheet_path, shared))

    if len(rows_iter) < 2:
        raise UploadError("فایل مرجوعی خالی است")

    hdr_cells = rows_iter[0][1]
    hdr_list = [_clean_cell(hdr_cells.get(i, "")) for i in range(len(_RETURNS_HEADERS))]
    expected = [normalize_text(h) for h in _RETURNS_HEADERS]
    if hdr_list != expected:
        raise UploadError("ساختار ستون‌های A تا U در فایل مرجوعی با فرمت استاندارد (گزارش جامع توزیع) مطابقت ندارد")

    records: list[dict] = []
    seen_keys: set[tuple[str, str, str, str, str]] = set()
    for row_idx, cells in rows_iter[1:]:
        raw_vals = [cells.get(i, "") for i in range(len(_RETURNS_HEADERS))]
        if not any(str(v).strip() for v in raw_vals):
            continue
        branch = _clean_cell(raw_vals[0])
        dispatch_no = _ascii_digits(_clean_cell(_number_text(raw_vals[11])))
        tour_no = _ascii_digits(_clean_cell(_number_text(raw_vals[2])))
        tour_date = _parse_jalali_date(raw_vals[3]) or ""
        cust_code = _ascii_digits(_clean_cell(_number_text(raw_vals[4])))
        cust_name = _clean_cell(raw_vals[5])
        supervisor = _clean_cell(raw_vals[6])
        visitor = _clean_cell(raw_vals[7])
        distributor = _clean_cell(raw_vals[8])
        driver = _clean_cell(raw_vals[9])
        order_date = _parse_jalali_date(raw_vals[12])
        invoice_no = _ascii_digits(_clean_cell(_number_text(raw_vals[14])))
        settle_method = _clean_cell(raw_vals[17])
        return_reason = _clean_cell(raw_vals[20])

        order_rial = _parse_decimal_str(raw_vals[13])
        invoice_rial = _parse_decimal_str(raw_vals[16])
        full_ret = _parse_decimal_str(raw_vals[18])
        part_ret = _parse_decimal_str(raw_vals[19])

        if not branch or not dispatch_no or not order_date:
            raise UploadError(f"ردیف {row_idx}: مرکز فروش، شماره حواله (ستون L) یا تاریخ حواله (ستون M) نامعتبر است")
        if Decimal(order_rial) <= 0:
            raise UploadError(f"ردیف {row_idx}: مبلغ حواله باید بزرگ‌تر از صفر باشد")

        dup_key = (branch, dispatch_no, tour_date, cust_code, order_date)
        if dup_key in seen_keys:
            continue
        seen_keys.add(dup_key)

        values = [
            branch, dispatch_no, tour_no, tour_date, cust_code, cust_name,
            supervisor, visitor, distributor, driver, order_date, invoice_no,
            settle_method, return_reason, order_rial, invoice_rial, full_ret, part_ret,
        ]
        h = hashlib.sha256(FS.join(values).encode("utf-8")).hexdigest()
        records.append({
            "branch": branch,
            "dispatch_no": dispatch_no,
            "order_date": order_date,
            "values": values,
            "hash": h,
        })

    if not records:
        raise UploadError("هیچ ردیف معتبری در فایل مرجوعی یافت نشد")

    shared_counts = Counter((x["branch"], x["dispatch_no"]) for x in records)
    for x in records:
        x["state_key"] = (
            x["dispatch_no"] if shared_counts[(x["branch"], x["dispatch_no"])] == 1
            else f"{x['dispatch_no']}@{x['order_date']}"
        )

    state: dict[str, dict[str, str]] = {}
    if state_path.exists():
        try:
            loaded = json.loads(state_path.read_text(encoding="utf-8"))
            if loaded.get("version") == _RETURNS_STATE_VERSION and loaded.get("core") == DEFAULT_CORE:
                state = loaded.get("orders", {})
        except Exception as exc:
            raise UploadError(f"فایل وضعیت مرجوعی روی سرور خواندنی نیست: {exc}") from exc

    delta = []
    counts = Counter()
    for x in records:
        prev = state.get(x["branch"], {}).get(x["state_key"])
        kind = "new" if prev is None else "changed" if prev != x["hash"] else "unchanged"
        counts[kind] += 1
        if kind != "unchanged":
            delta.append(x)

    if not delta:
        return {
            "file_name": None,
            "rows": 0,
            "new": 0,
            "changed": 0,
            "unchanged": counts["unchanged"],
            "new_state": None,
        }

    now = datetime.now()
    while True:
        d = format_jdate(*gregorian_to_jalali(now.date())).replace("/", "")
        dest = raw_dir / f"ret_{DEFAULT_CORE}_{d}_{now:%H%M}.tsv"
        if not dest.exists():
            break
        now += timedelta(minutes=1)

    lines = [FS.join(RETURN_COLS)] + [FS.join(x["values"]) for x in delta]
    _atomic_write_text(dest, RS.join(lines) + RS)

    new_state = {b: dict(d) for b, d in state.items()}
    for x in delta:
        new_state.setdefault(x["branch"], {})[x["state_key"]] = x["hash"]

    return {
        "file_name": dest.name,
        "rows": len(delta),
        "new": counts["new"],
        "changed": counts["changed"],
        "unchanged": counts["unchanged"],
        "new_state": new_state,
    }


# ---------------------------------------------------------------------------
# Request streaming & orchestrator
# ---------------------------------------------------------------------------

async def _save_upload_stream(request: Request) -> Path:
    total = 0
    tmp = tempfile.NamedTemporaryFile(suffix=".xlsx", delete=False)
    tmp_path = Path(tmp.name)
    try:
        async for chunk in request.stream():
            if not chunk:
                continue
            total += len(chunk)
            if total > MAX_UPLOAD_BYTES:
                raise HTTPException(413, "حجم فایل اکسل از حد مجاز (۱۰۰ مگابایت) بیشتر است")
            tmp.write(chunk)
        tmp.flush()
    except Exception:
        tmp.close()
        tmp_path.unlink(missing_ok=True)
        raise
    tmp.close()
    if total == 0:
        tmp_path.unlink(missing_ok=True)
        raise HTTPException(400, "فایل اکسل خالی است")
    return tmp_path


async def handle_excel_upload(
    kind: str,
    request: Request,
    filename: str = "upload.xlsx",
    month: str | None = None,
    overwrite: bool = False,
) -> dict:
    if kind not in UPLOAD_KINDS:
        raise HTTPException(400, f"نوع فایل نامعتبر است: {kind}")

    p = rbac.require()
    if not p.is_admin:
        raise HTTPException(403, "فقط مدیر سامانه مجاز به بارگزاری فایل اکسل است")
    from . import network_security

    ip = network_security.client_ip(request)
    tmp_path = await _save_upload_stream(request)
    try:
        raw_dir = config.RAW_DIR
        raw_dir.mkdir(parents=True, exist_ok=True)
        state_path = config.DATA_DIR / f"returns_state_{DEFAULT_CORE}.json"

        from starlette.concurrency import run_in_threadpool

        def _convert_sync():
            if kind == "personnel":
                return convert_personnel_xlsx(tmp_path, raw_dir)
            if kind == "business_managers":
                return convert_business_managers_xlsx(tmp_path, raw_dir)
            if kind == "customers":
                return convert_customers_xlsx(tmp_path, raw_dir)
            if kind == "products":
                return convert_products_xlsx(tmp_path, raw_dir)
            if kind == "targets":
                return convert_target_xlsx(tmp_path, raw_dir, filename, month=month, overwrite=overwrite)
            if kind == "targets_chain":
                return convert_chain_target_xlsx(tmp_path, raw_dir, filename, month=month, overwrite=overwrite)
            return convert_returns_xlsx(tmp_path, raw_dir, state_path)

        try:
            conv = await run_in_threadpool(_convert_sync)
        except UploadConflictError as exc:
            raise HTTPException(409, str(exc)) from exc
        except UploadError as exc:
            raise HTTPException(400, str(exc)) from exc
        except zipfile.BadZipFile as exc:
            raise HTTPException(400, "فایل ارسالی یک فایل اکسل (.xlsx) معتبر نیست") from exc

        if kind == "returns" and conv["rows"] == 0:
            return {
                "ok": True,
                "kind": kind,
                "status": "unchanged",
                "file_name": None,
                "rows": 0,
                "message": f"تغییری نسبت به بارگزاری قبلی وجود ندارد ({conv['unchanged']} حواله بدون تغییر).",
                "details": {k: v for k, v in conv.items() if k != "new_state"},
            }

        try:
            ingest_results = await run_in_threadpool(ingest.ingest_all, raw_dir)
        except Exception as exc:
            if kind == "returns" and conv.get("file_name"):
                (raw_dir / conv["file_name"]).unlink(missing_ok=True)
            logger.exception("excel upload ingest failed for %s", kind)
            raise HTTPException(400, f"خطا در اعمال فایل در پایگاه داده: {exc}") from exc
        if kind == "returns" and conv.get("new_state") is not None:
            state_path.parent.mkdir(parents=True, exist_ok=True)
            part = state_path.with_name(f"{state_path.name}.part")
            part.write_text(
                json.dumps({"version": _RETURNS_STATE_VERSION, "core": DEFAULT_CORE, "orders": conv["new_state"]},
                           ensure_ascii=False, indent=1, sort_keys=True),
                encoding="utf-8",
            )
            part.replace(state_path)

        with _CACHE_LOCK:
            _READ_CACHE.clear()

        loaded_rows = sum(r["rows"] for r in ingest_results if r.get("file") == conv["file_name"] and r.get("status") == "loaded")
        final_rows = loaded_rows or conv["rows"]
        clean_name = Path(filename).name[:120]
        rbac.audit(p.user, f"upload.{kind}", conv["file_name"] or kind, "excel", {"rows": final_rows, "source": clean_name}, ip=ip)

        return {
            "ok": True,
            "kind": kind,
            "status": "loaded",
            "file_name": conv["file_name"],
            "rows": final_rows,
            "message": f"فایل با موفقیت تبدیل و در پایگاه داده اعمال شد ({final_rows} ردیف).",
            "details": {k: v for k, v in conv.items() if k != "new_state"},
        }
    finally:
        tmp_path.unlink(missing_ok=True)
