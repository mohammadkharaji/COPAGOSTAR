"""
convert_customer.py - Convert 'اطلاعات کامل مشتریان.xlsx' to customer.tsv
========================================================================
Extracts and standardizes the entire master customer database (85,000+ records)
into data/raw/customer.tsv for DuckDB ingest and the SR executive dashboard.

Columns:
  customer_code      (کد مشتری - کلید اصلی یکتا)
  customer_name      (نام مشتری)
  customer_id        (شناسه مشتری)
  sales_line         (لاین فروش: لاین سوپرمارکت، لاین داروخانه...)
  status             (وضعیت مشتری: فعال، غیرفعال، ثبت موقت، درحال ویرایش)
  grade              (گرید بندی: VIP, A, B, C, D)
  account_class      (طبقه حساب مشتری)
  branch             (نام مرکز فروش / شعبه)
  route_step         (عنوان گام مسیر)
  route_no           (شماره مسیر)
  region             (منطقه جغرافیایی نشانی)
  guild              (صنف مشتری)
  phone              (تلفن)
  mobile             (موبایل)
  address            (آدرس نشانی)
  address_title      (عنوان آدرس)
  longitude          (طول جغرافیایی)
  latitude           (عرض جغرافیایی)
  national_code      (کد ملی)
  exceptional        (مشتریان استثنا)
  introducer         (معرفی کننده)
"""

from __future__ import annotations
import argparse
import os
from pathlib import Path
import re
import shlex
import subprocess
import sys
import tempfile
import time
from xml.etree import ElementTree as ET
import zipfile

NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"

CUSTOMER_COLS = [
    "customer_code",
    "customer_name",
    "customer_id",
    "sales_line",
    "status",
    "grade",
    "account_class",
    "branch",
    "route_step",
    "route_no",
    "region",
    "guild",
    "exceptional",
    "introducer",
]

# Standard Excel column positions in 'اطلاعات کامل مشتریان.xlsx' (PII columns excluded per ADR-02):
COL_MAP = {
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


def clean_val(val: str | None) -> str:
    if not val:
        return ""
    # Standardize Persian characters
    s = str(val).strip()
    s = s.replace("ي", "ی").replace("ك", "ک")
    # Replace tabs and newlines with spaces to protect TSV formatting
    s = re.sub(r"[\t\r\n]+", " ", s)
    return s.strip()


def _load_shared_strings(z: zipfile.ZipFile) -> list[str]:
    if "xl/sharedStrings.xml" not in z.namelist():
        return []
    strings: list[str] = []
    with z.open("xl/sharedStrings.xml") as ss_xml:
        for _, elem in ET.iterparse(ss_xml, events=("end",)):
            if elem.tag == f"{{{NS}}}si":
                parts = [t.text for t in elem.iter(f"{{{NS}}}t") if t.text]
                strings.append("".join(parts))
                elem.clear()
    return strings


def parse_customers_stream(xlsx_path: Path):
    """Memory-efficient streaming parser for large Customer XLSX files."""
    with zipfile.ZipFile(xlsx_path, "r") as z:
        # Check sheet existence
        sheet_file = "xl/worksheets/sheet1.xml"
        if sheet_file not in z.namelist():
            raise ValueError(f"Expected worksheet {sheet_file} not found in {xlsx_path.name}")
        shared_strings = _load_shared_strings(z)

        with z.open(sheet_file) as sheet_xml:
            for event, elem in ET.iterparse(sheet_xml, events=("end",)):
                if elem.tag == f"{{{NS}}}row":
                    row_idx = int(elem.attrib.get("r", 0))
                    if row_idx > 1:  # Skip header row 1
                        row_dict = {}
                        for c in elem.findall(f"{{{NS}}}c"):
                            ref = c.attrib.get("r", "")
                            col_letter = "".join([ch for ch in ref if ch.isalpha()])
                            if col_letter in COL_MAP:
                                c_type = c.attrib.get("t", "")
                                if c_type == "inlineStr":
                                    is_tag = c.find(f"{{{NS}}}is")
                                    val = "".join(t.text for t in is_tag.iter(f"{{{NS}}}t") if t.text) if is_tag is not None else ""
                                elif c_type == "s":
                                    v_tag = c.find(f"{{{NS}}}v")
                                    idx_str = v_tag.text if v_tag is not None and v_tag.text else ""
                                    val = shared_strings[int(idx_str)] if idx_str.isdigit() and int(idx_str) < len(shared_strings) else ""
                                else:
                                    is_tag = c.find(f"{{{NS}}}is")
                                    if is_tag is not None:
                                        t_tag = is_tag.find(f"{{{NS}}}t")
                                        val = t_tag.text if t_tag is not None and t_tag.text else ""
                                    else:
                                        v_tag = c.find(f"{{{NS}}}v")
                                        val = v_tag.text if v_tag is not None and v_tag.text else ""
                                row_dict[COL_MAP[col_letter]] = clean_val(val)

                        # Only yield if row has customer_code
                        code = row_dict.get("customer_code", "")
                        if code:
                            yield row_dict

                    elem.clear()


def process_customers(xlsx_path: Path, out_path: Path | None = None) -> dict:
    """Read XLSX, deduplicate intelligently, and write to clean customer.tsv."""
    start_time = time.time()
    total_raw = 0
    customers_map = {}

    status_counts = {}
    branch_counts = {}
    grade_counts = {}
    line_counts = {}

    for row in parse_customers_stream(xlsx_path):
        total_raw += 1
        code = row["customer_code"]
        existing = customers_map.get(code)

        if not existing:
            customers_map[code] = row
        else:
            # Merge / deduplicate logic:
            # 1. Prioritize active status
            if row.get("status") == "فعال" and existing.get("status") != "فعال":
                existing["status"] = "فعال"

            # 2. If different sales lines, combine them (e.g. "لاین سوپرمارکت / لاین داروخانه")
            curr_line = existing.get("sales_line", "")
            new_line = row.get("sales_line", "")
            if new_line and new_line not in curr_line:
                existing["sales_line"] = f"{curr_line} / {new_line}" if curr_line else new_line

            # 3. Fill in missing fields
            for f in CUSTOMER_COLS:
                if not existing.get(f) and row.get(f):
                    existing[f] = row[f]

    # Collect stats
    for c in customers_map.values():
        st = c.get("status") or "نامشخص"
        status_counts[st] = status_counts.get(st, 0) + 1

        br = c.get("branch") or "نامشخص"
        branch_counts[br] = branch_counts.get(br, 0) + 1

        gr = c.get("grade") or "بدون گرید"
        grade_counts[gr] = grade_counts.get(gr, 0) + 1

        sl = c.get("sales_line") or "سایر"
        line_counts[sl] = line_counts.get(sl, 0) + 1

    elapsed = time.time() - start_time

    # Write output if requested
    if out_path:
        out_path.parent.mkdir(parents=True, exist_ok=True)
        with open(out_path, "w", encoding="utf-8", newline="\n") as f:
            # Header
            f.write("\t".join(CUSTOMER_COLS) + "\n")
            for c in customers_map.values():
                row_str = "\t".join(c.get(col, "") for col in CUSTOMER_COLS)
                f.write(row_str + "\n")

    return {
        "total_raw": total_raw,
        "unique_customers": len(customers_map),
        "status_counts": status_counts,
        "branch_counts": branch_counts,
        "grade_counts": grade_counts,
        "line_counts": line_counts,
        "elapsed": elapsed,
    }


def upload(path: Path, server: str, key: str | None, remote: str, port: int | None = None) -> None:
    """Upload customer.tsv to <remote>/raw/ atomically."""
    ssh = ["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=20"] + (["-i", key] if key else [])
    scp = ["scp", "-o", "BatchMode=yes", "-o", "ConnectTimeout=20"] + (["-i", key] if key else [])
    if port:
        ssh += ["-p", str(port)]
        scp += ["-P", str(port)]

    dest = f"{remote.rstrip('/')}/raw/{path.name}"
    q = shlex.quote(dest)
    print(f"Uploading {path.name} ({path.stat().st_size:,} bytes) to {server}:{dest} ...")
    subprocess.run(scp + [str(path), f"{server}:{dest}.part"], check=True)
    subprocess.run(ssh + [server, f"chown sr:sr {q}.part && mv -f {q}.part {q}"], check=True)
    print(f"[OK] Uploaded successfully to {server}:{dest}")

    # Trigger staged atomic ingest with zero API downtime (uses sync.lock + staged_connect)
    print("Triggering DuckDB customer staged ingest on the server...")
    remote_script = (
        "su -s /bin/sh sr -c '"
        "cd /opt/sr/backend && "
        "/opt/sr/backend/.venv/bin/python -c \""
        "from pathlib import Path; "
        "from app.db import staged_connect; "
        "from app.ingest import ingest_customer; "
        "cm = staged_connect(Path(\"/opt/sr/data/sr.duckdb\")); "
        "con = cm.__enter__(); "
        "res = ingest_customer(con, Path(\"/opt/sr/data/raw/customer.tsv\")); "
        "print(\"Ingest result:\", res); "
        "cm.__exit__(None, None, None)"
        "\"'"
    )
    subprocess.run(ssh + [server, remote_script], check=True)


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description="Convert master Customer XLSX to customer.tsv for the SR dashboard")
    p.add_argument("xlsx", nargs="?", default="اطلاعات کامل مشتریان.xlsx", help="path to Customer XLSX file")
    p.add_argument("--out", default=None, help="output TSV path (default: data/raw/customer.tsv)")
    mode = p.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="validate the workbook only")
    mode.add_argument("--dry-run", action="store_true", help="parse and show report without saving")
    mode.add_argument("--upload-only", action="store_true", help="upload existing customer.tsv without re-converting XLSX")
    p.add_argument("--upload", metavar="USER@HOST", default=None, help="upload customer.tsv to this server")
    p.add_argument("--key", default=None, help="SSH private key path")
    p.add_argument("--port", type=int, default=2222, help="SSH port (default 2222)")
    p.add_argument("--remote-data", default="/opt/sr/data", help="data directory on the server")
    return p


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    if args.out:
        out_path = Path(args.out)
    else:
        root_dir = Path(__file__).resolve().parent.parent.parent
        out_path = root_dir / "data" / "raw" / "customer.tsv"

    if args.upload_only:
        if not args.upload:
            print("[ERROR] --upload-only requires --upload USER@HOST", file=sys.stderr)
            return 1
        if not out_path.is_file():
            print(f"[ERROR] Existing TSV not found: {out_path}", file=sys.stderr)
            return 1
        try:
            upload(out_path, args.upload, args.key, args.remote_data, args.port)
        except subprocess.CalledProcessError as exc:
            print(f"[ERROR] Upload failed with code {exc.returncode}", file=sys.stderr)
            return 1
        return 0

    xlsx_path = Path(args.xlsx)
    if not xlsx_path.is_file():
        # Search in project root
        root_candidate = Path(__file__).resolve().parent.parent.parent / args.xlsx
        if root_candidate.is_file():
            xlsx_path = root_candidate
        else:
            print(f"[ERROR] Customer workbook not found: {xlsx_path}", file=sys.stderr)
            return 1

    print(f"Reading and analyzing: {xlsx_path.name} ({xlsx_path.stat().st_size:,} bytes)...")

    if args.check:
        try:
            res = process_customers(xlsx_path, None)
            print(f"[OK] Workbook is valid: {res['total_raw']:,} raw rows, {res['unique_customers']:,} unique customers.")
            return 0
        except Exception as e:
            print(f"[ERROR] Validation failed: {e}", file=sys.stderr)
            return 1

    if args.dry_run:
        try:
            res = process_customers(xlsx_path, None)
            print(f"\n[REPORT] Parsed in {res['elapsed']:.1f}s:")
            print(f"  Total raw rows: {res['total_raw']:,}")
            print(f"  Unique customer codes: {res['unique_customers']:,}")
            print("  Statuses:", res["status_counts"])
            print("  Top Branches:", sorted(res["branch_counts"].items(), key=lambda x: x[1], reverse=True)[:5])
            print("  Grades:", res["grade_counts"])
            return 0
        except Exception as e:
            print(f"[ERROR] Dry run failed: {e}", file=sys.stderr)
            return 1

    # Normal conversion
    if args.out:
        out_path = Path(args.out)
    else:
        root_dir = Path(__file__).resolve().parent.parent.parent
        out_path = root_dir / "data" / "raw" / "customer.tsv"

    print(f"Converting to: {out_path} ...")
    res = process_customers(xlsx_path, out_path)
    print(f"[OK] Successfully exported {res['unique_customers']:,} unique customers to {out_path} in {res['elapsed']:.1f}s.")
    print(f"File size: {out_path.stat().st_size:,} bytes.")

    if args.upload:
        try:
            upload(out_path, args.upload, args.key, args.remote_data, args.port)
        except subprocess.CalledProcessError as exc:
            print(f"[ERROR] Upload failed with code {exc.returncode}", file=sys.stderr)
            return 1

    return 0


if __name__ == "__main__":
    sys.exit(main())
