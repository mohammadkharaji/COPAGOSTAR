"""Manual upload status (customer/product/salesunit/returns/targets/VIP files) for the data-health page."""
from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

from . import config


def _file_sha256(path: Path) -> str | None:
    try:
        h = hashlib.sha256()
        with path.open("rb") as f:
            for chunk in iter(lambda: f.read(65536), b""):
                h.update(chunk)
        return h.hexdigest()
    except OSError:
        return None


def _classify_manual_file(name: str) -> tuple[str, str]:
    if name == "customer.tsv":
        return ("customers", "اطلاعات مشتریان")
    if name == "product.tsv":
        return ("products", "اطلاعات کالاها")
    if name == "salesunit.tsv":
        return ("salesunit", "واحدهای فروش")
    if name == "personnel.tsv":
        return ("personnel", "پرسنل فروش")
    if name == "business_managers.tsv":
        return ("business_managers", "مدیران بیزینس")
    if name.startswith("ret_") and name.endswith(".tsv"):
        return ("returns", "فایل مرجوعی")
    if name.startswith("target_ch_") and name.endswith(".tsv"):
        return ("targets_chain", "تارگت ماهانه زنجیره‌ای")
    if name.startswith("target_") and name.endswith(".tsv"):
        return ("targets", "تارگت ماهانه")
    return ("other", "سایر")


def _parse_manifest_ts(ts_str: str | None) -> tuple[str | None, float | None]:
    if not ts_str:
        return None, None
    try:
        dt = datetime.strptime(ts_str, "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc)
        return dt.isoformat(), dt.timestamp()
    except ValueError:
        try:
            dt = datetime.fromisoformat(ts_str)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return dt.isoformat(), dt.timestamp()
        except ValueError:
            return ts_str, None


def upload_manifest_rows(con):
    manifest_rows = []
    has_manifest = con.execute(
        "SELECT 1 FROM information_schema.tables WHERE table_name='ingest_manifest'"
    ).fetchone()
    if has_manifest:
        manifest_rows = con.execute(
            "SELECT file_name, row_count, loaded_at, sha256 FROM ingest_manifest ORDER BY loaded_at DESC"
        ).fetchall()

    has_vip = con.execute(
        "SELECT 1 FROM information_schema.tables WHERE table_name='dim_vip_customer'"
    ).fetchone()
    vip_row = None
    if has_vip:
        vip_row = con.execute(
            "SELECT COUNT(*), MAX(updated_at) FROM dim_vip_customer"
        ).fetchone()
    return manifest_rows, vip_row


def _manual_uploads_status(con) -> list[dict]:
    return manual_uploads_status_from_rows(*upload_manifest_rows(con))


def manual_uploads_status_from_rows(manifest_rows, vip_row) -> list[dict]:
    items: dict[str, dict] = {}
    for file_name, row_count, loaded_at, manifest_sha in manifest_rows:
        if file_name.startswith("sr_") and file_name.endswith(".tsv"):
            continue
        cat, label = _classify_manual_file(file_name)
        loaded_iso, loaded_epoch = _parse_manifest_ts(loaded_at)
        disk_path = config.RAW_DIR / file_name
        file_exists = disk_path.is_file()
        file_size = None
        file_mtime = None
        status = "loaded"
        if file_exists:
            st = disk_path.stat()
            file_size = st.st_size
            file_mtime = datetime.fromtimestamp(st.st_mtime, tz=timezone.utc).isoformat()
            if loaded_epoch is not None and st.st_mtime > loaded_epoch + 2:
                disk_sha = _file_sha256(disk_path) if manifest_sha else None
                if not manifest_sha or disk_sha != manifest_sha:
                    status = "pending"
        items[file_name] = {
            "file_name": file_name,
            "category": cat,
            "label": label,
            "row_count": int(row_count) if row_count is not None else None,
            "loaded_at": loaded_iso,
            "file_exists": file_exists,
            "file_size": file_size,
            "file_mtime": file_mtime,
            "status": status,
            "_sort": loaded_epoch or 0.0,
        }

    if config.RAW_DIR.is_dir():
        patterns = ("customer.tsv", "product.tsv", "salesunit.tsv", "personnel.tsv", "business_managers.tsv", "ret_*.tsv", "target_*.tsv")
        for pat in patterns:
            for p in config.RAW_DIR.glob(pat):
                if not p.is_file() or p.name in items:
                    continue
                cat, label = _classify_manual_file(p.name)
                st = p.stat()
                items[p.name] = {
                    "file_name": p.name,
                    "category": cat,
                    "label": label,
                    "row_count": None,
                    "loaded_at": None,
                    "file_exists": True,
                    "file_size": st.st_size,
                    "file_mtime": datetime.fromtimestamp(st.st_mtime, tz=timezone.utc).isoformat(),
                    "status": "pending",
                    "_sort": st.st_mtime,
                }

    ordered = sorted(items.values(), key=lambda x: x["_sort"], reverse=True)
    for it in ordered:
        it.pop("_sort", None)

    if vip_row:
        vip_count = int(vip_row[0] or 0) if vip_row else 0
        if vip_count > 0:
            vip_meta_path = config.DATA_DIR / "vip_upload_meta.json"
            vip_meta = {}
            if vip_meta_path.is_file():
                try:
                    vip_meta = json.loads(vip_meta_path.read_text(encoding="utf-8"))
                except Exception:
                    vip_meta = {}
            vip_name = vip_meta.get("file_name") or "vip_roster.xlsx"
            vip_loaded_iso, _ = _parse_manifest_ts(vip_meta.get("loaded_at") or (vip_row[1] if vip_row else None))
            vip_disk = config.DATA_DIR / "vip_roster.xlsx"
            vip_size = vip_meta.get("file_size") or (vip_disk.stat().st_size if vip_disk.is_file() else None)
            vip_mtime = (
                vip_loaded_iso
                or (datetime.fromtimestamp(vip_disk.stat().st_mtime, tz=timezone.utc).isoformat() if vip_disk.is_file() else None)
            )
            ordered.insert(0, {
                "file_name": vip_name,
                "category": "vip",
                "label": "مشتریان VIP",
                "row_count": vip_count,
                "loaded_at": vip_loaded_iso,
                "file_exists": bool(vip_meta) or vip_disk.is_file(),
                "file_size": vip_size,
                "file_mtime": vip_mtime,
                "status": "loaded",
            })

    return ordered
