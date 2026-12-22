"""System diagnostics and log export helpers for the Data Health admin view."""
from __future__ import annotations

import json
import os
import platform
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from . import config
from .db import connect as connect_sales

_ERROR_LINE_RE = re.compile(
    r"(error|exception|traceback|failed|500|502|503|connection refused|binder|locked|oom|killed)",
    re.IGNORECASE,
)


def _read_json_file(path: Path) -> dict[str, Any] | None:
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:
        return {"_read_error": str(exc)}


def _tail_file(path: Path, lines: int = 50) -> list[str]:
    if not path.exists():
        return []
    try:
        content = path.read_text(encoding="utf-8", errors="replace").splitlines()
        return content[-lines:]
    except Exception as exc:
        return [f"[unreadable: {exc}]"]


def _read_service_logs(unit: str, lines: int = 120) -> dict[str, Any]:
    """Read systemd unit state and recent journal lines; degrades gracefully off-Linux."""
    state = "unknown"
    log_lines: list[str] = []
    error: str | None = None
    try:
        st_proc = subprocess.run(
            ["systemctl", "is-active", unit],
            capture_output=True,
            text=True,
            timeout=3,
            check=False,
        )
        state = (st_proc.stdout or st_proc.stderr or "unknown").strip()
    except FileNotFoundError:
        return {"unit": unit, "state": "unavailable", "lines": [], "error_lines": [], "note": "systemctl not present"}
    except Exception as exc:
        error = str(exc)

    try:
        j_proc = subprocess.run(
            ["journalctl", "-u", unit, "-n", str(lines), "--no-pager", "-o", "short-iso"],
            capture_output=True,
            text=True,
            timeout=4,
            check=False,
        )
        if j_proc.returncode == 0:
            log_lines = [ln for ln in j_proc.stdout.splitlines() if ln.strip()]
        elif j_proc.stderr:
            error = j_proc.stderr.strip()
    except Exception as exc:
        error = str(exc)

    err_lines = [ln for ln in log_lines if _ERROR_LINE_RE.search(ln)]
    out: dict[str, Any] = {
        "unit": unit,
        "state": state,
        "lines": log_lines,
        "error_lines": err_lines[-40:],
    }
    if error:
        out["note"] = error
    return out


def _collect_db_summary() -> dict[str, Any]:
    """Summarize DuckDB row counts by core, dimensions, and recent bi_sync_logs."""
    summary: dict[str, Any] = {
        "fact_sales_by_core": [],
        "fact_returns_by_core": [],
        "fact_target_by_core": [],
        "dim_counts": {},
        "missing_cores": [],
        "bi_sync_logs": [],
        "db_error": None,
    }
    con = None
    try:
        con = connect_sales(read_only=True)
        sales_rows = con.execute(
            """
            SELECT core, COUNT(*) AS rows, MIN(jdate_key) AS min_date, MAX(jdate_key) AS max_date,
                   COALESCE(SUM(rial_vat), 0) AS net_rial
            FROM fact_sales
            GROUP BY core
            ORDER BY rows DESC
            """
        ).fetchall()
        summary["fact_sales_by_core"] = [
            {"core": r[0], "rows": int(r[1]), "min_date": r[2], "max_date": r[3], "net_rial": float(r[4] or 0)}
            for r in sales_rows
        ]
        present_cores = {r[0] for r in sales_rows if r[1] > 0}
        summary["missing_cores"] = [name for name in config.CORES.values() if name not in present_cores]

        for tbl, key in (("fact_returns", "fact_returns_by_core"), ("fact_target", "fact_target_by_core")):
            try:
                rows = con.execute(f"SELECT core, COUNT(*) FROM {tbl} GROUP BY core").fetchall()
                summary[key] = [{"core": r[0], "rows": int(r[1])} for r in rows]
            except Exception:
                summary[key] = []
        try:
            chain_rows = con.execute("SELECT core, COUNT(*) FROM fact_target_chain GROUP BY core").fetchall()
            if chain_rows:
                by_c = {x["core"]: x["rows"] for x in summary["fact_target_by_core"]}
                for c_name, cnt in chain_rows:
                    by_c[c_name] = by_c.get(c_name, 0) + int(cnt)
                summary["fact_target_by_core"] = [{"core": k, "rows": v} for k, v in by_c.items()]
        except Exception:
            pass

        for tbl in ("dim_customer", "dim_product", "dim_sales_unit", "dim_personnel", "dim_business_manager"):
            try:
                cnt = con.execute(f"SELECT COUNT(*) FROM {tbl}").fetchone()[0]
                summary["dim_counts"][tbl] = int(cnt)
            except Exception:
                summary["dim_counts"][tbl] = None

        try:
            logs = con.execute(
                """
                SELECT id, started_at, completed_at, duration_sec, status, months_synced,
                       total_rows, total_invoices, max_invoice_date, error_message
                FROM bi_sync_logs
                ORDER BY id DESC
                LIMIT 15
                """
            ).fetchall()
            summary["bi_sync_logs"] = [
                {
                    "id": r[0],
                    "started_at": r[1],
                    "completed_at": r[2],
                    "duration_sec": r[3],
                    "status": r[4],
                    "months_synced": r[5],
                    "total_rows": r[6],
                    "total_invoices": r[7],
                    "max_invoice_date": r[8],
                    "error_message": r[9],
                }
                for r in logs
            ]
        except Exception:
            summary["bi_sync_logs"] = []
    except Exception as exc:
        summary["db_error"] = str(exc)
    finally:
        if con is not None:
            con.close()
    return summary


def _age_seconds(iso_ts: str | None) -> float | None:
    if not iso_ts:
        return None
    try:
        dt = datetime.fromisoformat(str(iso_ts))
        now = datetime.now(dt.tzinfo) if dt.tzinfo else datetime.now()
        return (now - dt).total_seconds()
    except ValueError:
        return None


def detect_service_restart_alert(
    sync_status: dict[str, Any] | None,
    services: dict[str, Any] | None = None,
    manual_uploads: list[dict[str, Any]] | None = None,
) -> dict[str, Any] | None:
    """Return a structured restart warning when sr-sync or sr-api appears stuck, failed, or inactive."""
    if services:
        for svc_name, svc in services.items():
            state = svc.get("state")
            if state not in ("active", "unavailable"):
                return {
                    "needs_restart": True,
                    "service": svc_name,
                    "message": f"سرویس {svc_name} در وضعیت {state} قرار دارد و نیاز به ریستارت دارد.",
                    "detail": str(state),
                }

    if sync_status:
        if sync_status.get("state") == "failed" or sync_status.get("error"):
            return {
                "needs_restart": True,
                "service": "sr-sync",
                "message": "سرویس همگام‌سازی فایل‌ها (sr-sync) دچار خطا شده و نیاز به ریستارت دارد.",
                "detail": str(sync_status.get("error") or "sync failed"),
            }
        if sync_status.get("state") == "running":
            age = _age_seconds(sync_status.get("started_at"))
            if age is not None and age > 300:
                return {
                    "needs_restart": True,
                    "service": "sr-sync",
                    "message": "سرویس همگام‌سازی فایل‌ها (sr-sync) بیش از ۵ دقیقه در حالت اجرا متوقف مانده و نیاز به ریستارت دارد.",
                    "detail": f"started_at: {sync_status.get('started_at')}",
                }

    if manual_uploads:
        stale_pending = []
        for item in manual_uploads:
            if item.get("status") == "pending":
                age = _age_seconds(item.get("file_mtime"))
                if age is None or age > 180:
                    stale_pending.append(str(item.get("file_name") or ""))
        if stale_pending:
            return {
                "needs_restart": True,
                "service": "sr-sync",
                "message": "فایل دستی در انتظار اعمال باقی مانده است؛ سرویس همگام‌سازی (sr-sync) نیاز به ریستارت دارد.",
                "detail": ", ".join(stale_pending),
            }

    return None


def get_data_health_service_alert(manual_uploads: list[dict[str, Any]] | None = None) -> dict[str, Any] | None:
    """Lightweight check for /api/data-health without reading full journalctl logs."""
    sync_status = _read_json_file(config.DATA_DIR / "sync_status.json")
    return detect_service_restart_alert(sync_status, manual_uploads=manual_uploads)


def _restart_unit(unit: str) -> None:
    """Restart a systemd unit via polkit-authorized systemctl (compatible with NoNewPrivileges=true),
    falling back to scoped sudo -n only if polkit is unavailable."""
    direct = subprocess.run(
        ["/usr/bin/systemctl", "--no-ask-password", "restart", unit],
        capture_output=True,
        text=True,
        timeout=20,
        check=False,
    )
    if direct.returncode == 0:
        return

    fallback = subprocess.run(
        ["sudo", "-n", "/usr/bin/systemctl", "restart", unit],
        capture_output=True,
        text=True,
        timeout=20,
        check=False,
    )
    if fallback.returncode == 0:
        return

    direct_err = (direct.stderr or direct.stdout or "").strip()
    fb_err = (fallback.stderr or fallback.stdout or "").strip()
    err = direct_err or fb_err or f"exit {direct.returncode}"
    raise RuntimeError(f"خطا در ریستارت سرویس {unit}: {err}")


def restart_services(target: str = "all") -> dict[str, Any]:
    """Restart sr-sync (and optionally sr-api) via polkit-authorized systemctl (with sudo fallback)."""
    if target not in ("sync", "all"):
        raise ValueError("target must be 'sync' or 'all'")
    if os.name == "nt":
        raise RuntimeError("ریستارت سرویس‌های systemd فقط روی سرور لینوکسی پشتیبانی می‌شود.")

    _restart_unit("sr-sync")

    restarted = ["sr-sync"]
    if target == "all":
        # Delay sr-api restart slightly so this HTTP response reaches the browser cleanly.
        subprocess.Popen(
            [
                "/bin/sh",
                "-c",
                "sleep 0.6 && (/usr/bin/systemctl --no-ask-password restart sr-api || sudo -n /usr/bin/systemctl restart sr-api)",
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
        )
        restarted.append("sr-api")

    return {
        "ok": True,
        "restarted": restarted,
        "message": (
            "سرویس‌های sr-sync و sr-api با موفقیت در حال ریستارت هستند."
            if target == "all"
            else "سرویس sr-sync با موفقیت ریستارت شد."
        ),
    }


def collect_diagnostics(log_lines: int = 120) -> dict[str, Any]:
    """Gather system health, database core counts, sync statuses, and recent service logs."""
    sync_status = _read_json_file(config.DATA_DIR / "sync_status.json")
    bi_sync_status = _read_json_file(config.DATA_DIR / "bi_sync_status.json")
    db_summary = _collect_db_summary()
    services = {
        "sr-api": _read_service_logs("sr-api", lines=log_lines),
        "sr-sync": _read_service_logs("sr-sync", lines=log_lines),
    }
    nginx_errors = _tail_file(Path("/var/log/nginx/error.log"), lines=40)

    issues: list[str] = []
    if db_summary.get("db_error"):
        issues.append(f"خطای دیتابیس DuckDB: {db_summary['db_error']}")
    for core_name in db_summary.get("missing_cores", []):
        issues.append(f"هسته «{core_name}» هیچ ردیفی در جدول fact_sales ندارد.")
    if sync_status and sync_status.get("error"):
        issues.append(f"خطای همگام‌سازی فایل‌ها (sr-sync): {sync_status['error']}")
    if bi_sync_status and bi_sync_status.get("status") == "failed":
        issues.append(f"خطای همگام‌سازی BI: {bi_sync_status.get('message') or bi_sync_status.get('error')}")
    for svc_name, svc in services.items():
        if svc.get("state") not in ("active", "unavailable"):
            issues.append(f"وضعیت سرویس {svc_name}: {svc.get('state')}")
        if svc.get("error_lines"):
            issues.append(f"{len(svc['error_lines'])} خطا/هشدار در لاگ اخیر {svc_name}")
    if nginx_errors:
        issues.append(f"{len(nginx_errors)} خطای اخیر در nginx error.log")

    restart_alert = detect_service_restart_alert(sync_status, services=services)
    if restart_alert:
        issues.insert(0, restart_alert["message"])

    payload: dict[str, Any] = {
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "platform": platform.platform(),
        "python_version": sys.version.split()[0],
        "issues": issues,
        "needs_restart": bool(restart_alert),
        "restart_alert": restart_alert,
        "db_summary": db_summary,
        "sync_status": sync_status,
        "bi_sync_status": bi_sync_status,
        "services": services,
        "nginx_errors": nginx_errors,
    }
    payload["text_report"] = format_text_report(payload)
    return payload


def format_text_report(data: dict[str, Any]) -> str:
    """Render a plain-text diagnostic report suitable for sharing and quick triage."""
    lines = [
        "=" * 72,
        "SR SALES DASHBOARD - DIAGNOSTIC & LOG REPORT",
        f"Generated At : {data.get('generated_at')}",
        f"Platform     : {data.get('platform')}",
        f"Python       : {data.get('python_version')}",
        "=" * 72,
        "",
        "--- DETECTED ISSUES ---",
    ]
    issues = data.get("issues") or []
    if issues:
        lines.extend(f"  [!] {item}" for item in issues)
    else:
        lines.append("  [OK] No critical issues detected.")

    db = data.get("db_summary") or {}
    lines.extend(["", "--- DUCKDB SUMMARY (fact_sales by core) ---"])
    if db.get("db_error"):
        lines.append(f"  ERROR: {db['db_error']}")
    for row in db.get("fact_sales_by_core") or []:
        lines.append(
            f"  * {row['core']}: rows={row['rows']:,} | range={row['min_date']}..{row['max_date']} | net_rial={row['net_rial']:,.0f}"
        )
    if db.get("missing_cores"):
        lines.append(f"  MISSING CORES: {', '.join(db['missing_cores'])}")
    lines.append(f"  Dimensions: {json.dumps(db.get('dim_counts') or {}, ensure_ascii=False)}")

    lines.extend(["", "--- BI SYNC STATUS & RECENT RUNS ---"])
    bi = data.get("bi_sync_status") or {}
    lines.append(f"  State: {bi.get('state')} | Status: {bi.get('status')} | Last: {bi.get('last_successful_sync')} | Msg: {bi.get('message')}")
    for run in (db.get("bi_sync_logs") or [])[:10]:
        lines.append(
            f"  #{run['id']} [{run['status']}] {run['started_at']} ({run['duration_sec']}s) rows={run['total_rows']} err={run['error_message'] or '-'}"
        )

    sync = data.get("sync_status") or {}
    lines.extend(["", "--- FILE SYNC STATUS (sr-sync) ---"])
    lines.append(f"  State: {sync.get('state')} | Finished: {sync.get('finished_at')} | Rows: {sync.get('rows_loaded')} | Error: {sync.get('error')}")

    for svc_name, svc in (data.get("services") or {}).items():
        lines.extend(["", f"--- SERVICE: {svc_name} (state={svc.get('state')}) ---"])
        if svc.get("note"):
            lines.append(f"  Note: {svc['note']}")
        err_lines = svc.get("error_lines") or []
        if err_lines:
            lines.append("  [Filtered Errors/Warnings]")
            lines.extend(f"    {ln}" for ln in err_lines)
        recent = (svc.get("lines") or [])[-40:]
        if recent:
            lines.append("  [Recent Tail]")
            lines.extend(f"    {ln}" for ln in recent)

    nginx_errs = data.get("nginx_errors") or []
    if nginx_errs:
        lines.extend(["", "--- NGINX ERROR LOG (tail) ---"])
        lines.extend(f"  {ln}" for ln in nginx_errs)

    return "\n".join(lines) + "\n"
