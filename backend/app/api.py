from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager, suppress
from typing import Annotated
import json
import mimetypes
import subprocess
import sys
import time
from datetime import date, datetime, timedelta, timezone

import os

from fastapi import BackgroundTasks, Body, FastAPI, HTTPException, Query, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from . import auth, login_alerts, network_security, rbac, config, bi_sync_service, bi_scheduler, widget_tokens
from .config import CORES, DEFAULT_CORE, HOLIDAYS, PROMO_KALA_SOURCES, RAW_DIR, ROOT, DB_PATH
from .db import connect
from .jalali import (JALALI_MONTHS, JALALI_WEEKDAYS, days_in_jalali_month, format_jdate, format_month_label,
                     gregorian_to_jalali, jalali_to_gregorian, jalali_weekday, parse_jdate)
from . import analytics_alerts as _analytics_alerts  # noqa: E402
from . import returns as _returns
from . import target as _target
from . import xlsx as _xlsx
from .schema import LIMITATIONS
from .manual_uploads import _manual_uploads_status  # noqa: E402  (re-exported for callers and tests)


@asynccontextmanager
async def lifespan(app: FastAPI):
    rbac.cleanup_audit_logs()
    task = None
    if "PYTEST_CURRENT_TEST" not in os.environ:
        try:
            task = asyncio.create_task(bi_scheduler.run())
        except Exception:
            pass
    try:
        yield
    finally:
        if task is not None:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task


app = FastAPI(title="SR Sales Dashboard API", docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)

PUBLIC_API = {"/api/auth/login"}
limiter = auth.LoginLimiter(store=rbac)


import json as _json
import logging as _logging
import re as _re
import secrets as _secrets
import time as _time

_api_logger = _logging.getLogger("sr.api")
_REQ_ID_RE = _re.compile(r"^[A-Za-z0-9._-]{1,64}$")


@app.middleware("http")
async def require_login(request: Request, call_next):
    path = request.url.path
    raw_req_id = request.headers.get("x-request-id", "")
    req_id = raw_req_id if _REQ_ID_RE.match(raw_req_id) else _secrets.token_hex(6)
    t0 = _time.perf_counter()
    if path.startswith("/api/"):
        ip_addr = network_security.client_ip(request)
        dev_id = network_security.device_id_from_request(request)
        sid = ""
        if path != "/api/health":
            cookie_tok = request.cookies.get(auth.COOKIE)
            parsed = auth.verify_signed(cookie_tok) if cookie_tok else None
            sid = parsed[2] if parsed else ""
            blk_ok, blk_reason = rbac.check_blocklist_only(ip_addr, dev_id, sid=sid)
            if not blk_ok:
                return JSONResponse({"detail": blk_reason}, status_code=403,
                                    headers={"Cache-Control": "no-store", "X-Request-ID": req_id})
        principal = None
        if path not in PUBLIC_API:
            authorization = request.headers.get("authorization", "")
            if authorization:
                if path != "/api/mobile/widget-pulse" or request.method != "GET":
                    return JSONResponse({"detail": "Widget credential is read-only"}, status_code=403,
                                        headers={"Cache-Control": "no-store", "X-Request-ID": req_id})
                if authorization[:7].lower() != "bearer ":
                    return JSONResponse({"detail": "نیاز به ورود"}, status_code=401,
                                        headers={"Cache-Control": "no-store", "X-Request-ID": req_id})
                principal = widget_tokens.resolve(authorization[7:].strip())
            else:
                principal = rbac.principal_from_token(request.cookies.get(auth.COOKIE))
            if principal is None:
                return JSONResponse({"detail": "نیاز به ورود"}, status_code=401,
                                    headers={"Cache-Control": "no-store", "X-Request-ID": req_id})
            net_ok, net_reason = rbac.check_network_access(
                ip_addr, dev_id, sid=sid, bypass_allowlist=(principal.is_admin or principal.ip_exempt)
            )
            if not net_ok:
                return JSONResponse({"detail": net_reason}, status_code=403,
                                    headers={"Cache-Control": "no-store", "X-Request-ID": req_id})
            if not rbac.allowed(principal, request.method, path):
                return JSONResponse({"detail": "دسترسی به این بخش مجاز نیست"}, status_code=403,
                                    headers={"Cache-Control": "no-store", "X-Request-ID": req_id})
        request.state.principal = principal
        request.state.request_id = req_id
        ctx = rbac.CURRENT.set(principal)   # route functions read their core / branch scope from here
        try:
            response = await call_next(request)
        finally:
            rbac.CURRENT.reset(ctx)
        ms = round((_time.perf_counter() - t0) * 1000, 1)
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Request-ID"] = req_id
        _api_logger.info(_json.dumps({
            "req_id": req_id, "method": request.method, "path": path,
            "status": response.status_code, "ms": ms, "user": principal.user if principal else None,
        }, ensure_ascii=False))
        return response
    return await call_next(request)


class LoginBody(BaseModel):
    username: str = Field(max_length=100)
    password: str = Field(max_length=256)
    domain: str = Field("", max_length=120)


def _client_key(request: Request) -> str:
    return network_security.client_ip(request)


def _audit_name(raw: str) -> str:
    """Attacker-controlled login name, safe for the audit log: control characters escaped, 64 chars at most."""
    return "".join(c if c.isprintable() else f"\\x{ord(c):02x}" for c in raw)[:64]


@app.post("/api/auth/login")
def login(body: LoginBody, request: Request, response: Response, background_tasks: BackgroundTasks):
    if not auth.configured():
        raise HTTPException(503, "ورود پیکربندی نشده است")
    key = _client_key(request)
    device = auth.device_of(
        request.headers.get("user-agent"),
        ch_platform=request.headers.get("sec-ch-ua-platform"),
        ch_mobile=request.headers.get("sec-ch-ua-mobile"),
    )
    # Device identity comes only from the httpOnly cookie set on a previous successful login; a new one is minted otherwise.
    dev_id = network_security.device_id_from_request(request) or network_security.new_device_id()
    mac, domain = network_security.resolve_device_metadata(request, key, explicit_domain=body.domain)
    cfg = login_alerts.get_config()
    blk_ok, blk_reason = rbac.check_blocklist_only(key, dev_id, mac)
    if not blk_ok:
        blk_actor = _audit_name(body.username)
        sev, reasons = login_alerts.classify_event("login.blocked", blk_actor, cfg=cfg)
        rbac.audit(
            blk_actor,
            "login.blocked",
            ip=key,
            detail={
                "reason": blk_reason,
                "device": device,
                "device_id": dev_id,
                "mac": mac,
                "domain": domain,
                "severity": sev,
                "reasons": reasons,
            },
        )
        background_tasks.add_task(
            login_alerts.maybe_send_email_alert,
            {
                "actor": blk_actor,
                "role": "",
                "action": "login.blocked",
                "severity": sev,
                "reasons": reasons,
                "ip": key,
                "device": device,
                "device_id": dev_id,
                "ts": rbac.now_iso(),
            },
        )
        raise HTTPException(403, blk_reason)
    pair = f"{key}|{_audit_name(body.username.strip().casefold())}"
    if limiter.blocked(key) or limiter.blocked(pair):
        raise HTTPException(429, "تلاش ناموفق زیاد بود؛ چند دقیقه بعد دوباره امتحان کنید")
    principal = rbac.authenticate(body.username, body.password)
    if principal is None:
        fail_actor = _audit_name(body.username)
        limiter.fail(key)
        limiter.fail(pair)
        rbac.audit(fail_actor, "login.failed", ip=key)
        if limiter.blocked(key) or limiter.blocked(pair):
            sev, reasons = login_alerts.classify_event("login.locked", fail_actor, cfg=cfg)
            rbac.audit(
                fail_actor,
                "login.locked",
                ip=key,
                detail={"device": device, "device_id": dev_id, "severity": sev, "reasons": reasons},
            )
            background_tasks.add_task(
                login_alerts.maybe_send_email_alert,
                {
                    "actor": fail_actor,
                    "role": "",
                    "action": "login.locked",
                    "severity": sev,
                    "reasons": reasons,
                    "ip": key,
                    "device": device,
                    "device_id": dev_id,
                    "ts": rbac.now_iso(),
                },
            )
        time.sleep(0.4)
        raise HTTPException(401, "نام کاربری یا رمز عبور درست نیست")
    net_ok, net_reason = rbac.check_network_access(
        key, dev_id, mac, bypass_allowlist=(principal.is_admin or principal.ip_exempt)
    )
    if not net_ok:
        sev, reasons = login_alerts.classify_event(
            "login.blocked", principal.user, is_admin=principal.is_admin, role_name=principal.role, cfg=cfg
        )
        rbac.audit(
            principal.user,
            "login.blocked",
            ip=key,
            detail={
                "reason": net_reason,
                "device": device,
                "device_id": dev_id,
                "mac": mac,
                "domain": domain,
                "role": principal.role,
                "severity": sev,
                "reasons": reasons,
            },
        )
        background_tasks.add_task(
            login_alerts.maybe_send_email_alert,
            {
                "actor": principal.user,
                "role": principal.role,
                "action": "login.blocked",
                "severity": sev,
                "reasons": reasons,
                "ip": key,
                "device": device,
                "device_id": dev_id,
                "ts": rbac.now_iso(),
            },
        )
        raise HTTPException(403, net_reason)
    limiter.ok(pair)   # the per-address counter is never cleared by a success, so alternating with a valid login cannot reset it
    is_new_device, is_new_ip = login_alerts.check_login_novelty(principal.user, key, dev_id)
    sev, reasons = login_alerts.classify_event(
        "login",
        principal.user,
        is_admin=principal.is_admin,
        role_name=principal.role,
        is_new_device=is_new_device,
        is_new_ip=is_new_ip,
        cfg=cfg,
    )
    # One device per user: start_session ends the user's other sessions, so the previous device gets 401 on its next call.
    sid = rbac.start_session(principal.user, device, key, device_id=dev_id, mac=mac, domain=domain)
    audit_detail = {"device": device, "role": principal.role, "severity": sev, "reasons": reasons}
    if dev_id:
        audit_detail["device_id"] = dev_id
    if mac:
        audit_detail["mac"] = mac
    if domain:
        audit_detail["domain"] = domain
    rbac.audit(principal.user, "login", ip=key, detail=audit_detail)
    background_tasks.add_task(
        login_alerts.maybe_send_email_alert,
        {
            "actor": principal.user,
            "role": principal.role,
            "action": "login",
            "severity": sev,
            "reasons": reasons,
            "ip": key,
            "device": device,
            "device_id": dev_id,
            "ts": rbac.now_iso(),
        },
    )
    secure_cookie = os.environ.get("SR_COOKIE_SECURE", "1") != "0"
    response.set_cookie(
        auth.COOKIE, auth.make_token(principal.user, version=principal.token_version, sid=sid),
        max_age=auth.SESSION_SECONDS, httponly=True, samesite="strict",
        secure=secure_cookie, path="/")
    response.set_cookie(
        network_security.DEVICE_COOKIE, dev_id,
        max_age=network_security.DEVICE_COOKIE_SECONDS, httponly=True, samesite="strict",
        secure=secure_cookie, path="/")
    return {"ok": True, **principal.me()}


@app.get("/api/auth/me")
def me():
    return rbac.require().me()


@app.post("/api/auth/logout")
def logout(request: Request, response: Response):
    # Ends this browser's session only; the other signed-in device (there is at most one) stays.
    user, _, sid = auth.verify_signed(request.cookies.get(auth.COOKIE)) or (None, None, "")
    if sid:
        rbac.end_session(sid)
    if user:
        device = auth.device_of(
            request.headers.get("user-agent"),
            ch_platform=request.headers.get("sec-ch-ua-platform"),
            ch_mobile=request.headers.get("sec-ch-ua-mobile"),
        )
        rbac.audit(user, "logout", ip=_client_key(request), detail={"device": device})
    response.delete_cookie(auth.COOKIE, path="/")
    return {"ok": True}

def _expected_kg_months() -> list[str]:
    """Chunks the dashboard expects to have, from فروردین up to the current Jalali month.

    Computed from today's date instead of a fixed list, so a new month is expected the moment it starts; otherwise the
    dashboard reports "up to date" all year while the newest month is missing.
    """
    today = gregorian_to_jalali(date.today())
    return [f"sr_kg_{today[0]}{m:02d}" for m in range(1, today[1] + 1)]


CONSOLIDATION_STATUS = {
    "status": "historical_reference",
    "is_live_verification": False,
    "badge_text": "تطبیق تاریخی با اکسل مرجع تا ۱۴۰۵/۰۸/۲۴؛ صحت داده‌های فعلی دوباره بررسی نشده است",
    "formula": "SRSalesProcedure1405 (+) + SRPromotionsProcedure1405 (+) - SRDatedSalesReturnProcedurewithVAT1405 (-)",
    "variance_rial": 0,
    "variance_pct": 0.0,
    "active_procedures": 3,
    "verified_invoices": 20589,
    "verified_net_rial": 2402321437420,
    "sales_vat_rial": 2263514904344,
    "promo_rial": 149852383462,
    "returns_vat_rial": 11045850386,
    "last_cutoff": "1405/08/24",
}

from .queries import METRICS_SQL, metrics_dict as _metrics, distinct_months as _distinct_months
from .query_helpers import _con, _core, DIMS, _dims, _jdate, _range, BREAKDOWN_BY, SALES_ONLY, cache_key, cache_get, cache_set, db_version, scope_signature, require_kg_core


@app.get("/health/live")
def health_live():
    """Lightweight liveness probe (process alive; zero external DB/BI dependency)."""
    return {"status": "alive"}


@app.get("/health/ready")
def health_ready():
    """Readiness probe verifying DuckDB and auth/RBAC store availability."""
    if not DB_PATH.exists():
        return JSONResponse({"status": "not_ready", "reason": "duckdb_missing"}, status_code=503)
    try:
        con = connect(read_only=True)
        try:
            con.execute("SELECT 1").fetchone()
        finally:
            con.close()
        rbac.ensure_store()
    except Exception:
        return JSONResponse({"status": "not_ready", "reason": "store_unavailable"}, status_code=503)
    return {"status": "ready"}


@app.get("/api/health")
def health():
    is_admin = rbac.require().is_admin
    expected = _expected_kg_months()
    if not DB_PATH.exists():
        out = {"status": "not_ready", "chunks_loaded": 0}
        if is_admin:
            out.update(missing_kg_chunks=expected, consolidation=CONSOLIDATION_STATUS)
        return out
    con = connect(read_only=True)
    try:
        loaded = {r[0] for r in con.execute("SELECT DISTINCT chunk_id FROM fact_sales").fetchall()}
        last = con.execute("SELECT MAX(jdate_key) FROM fact_sales").fetchone()[0]
        core_max_rows = con.execute(
            "SELECT core, MAX(jdate_key) FROM fact_sales WHERE core IS NOT NULL GROUP BY core"
        ).fetchall()
    finally:
        con.close()
    core_max_map = {r[0]: r[1] for r in core_max_rows if r[1]}
    last_data_date_by_core = {
        k: (f"{d // 10000}/{d // 100 % 100:02d}/{d % 100:02d}" if (d := core_max_map.get(cname)) else None)
        for k, cname in CORES.items()
    }
    missing = [c for c in expected if c not in loaded]
    out = {"status": "ready" if not missing else "partial", "chunks_loaded": len(loaded),
           "last_data_date": f"{last // 10000}/{last // 100 % 100:02d}/{last % 100:02d}" if last else None,
           "last_data_date_by_core": last_data_date_by_core}
    if is_admin:   # company-wide verified totals and chunk names are not scoped to a core or branch
        out.update(missing_kg_chunks=missing, consolidation=CONSOLIDATION_STATUS)
    return out


SYNC_STALE_SECONDS = 3600
_sync_proc: subprocess.Popen | None = None


def _read_sync() -> dict:
    try:
        return json.loads((DB_PATH.parent / "sync_status.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def _sync_running() -> bool:
    if _sync_proc is not None and _sync_proc.poll() is None:
        return True
    s = _read_sync()
    if s.get("state") != "running" or not s.get("started_at"):
        return False
    try:
        age = time.time() - datetime.fromisoformat(s["started_at"]).timestamp()
    except ValueError:
        return False
    return age < SYNC_STALE_SECONDS


@app.get("/api/sync-status")
def sync_status():
    s = _read_sync()
    if not s:
        return {"state": "never"}
    out = {k: s.get(k) for k in ("state", "finished_at", "started_at", "rows_loaded", "error", "months")}
    if out["state"] == "running" and not _sync_running():
        out["state"] = "failed"
        out["error"] = "فرایند به‌روزرسانی ناتمام مانده است"
    if not rbac.require().is_admin:   # raw driver/path text and row counts stay admin-only
        out["error"] = "failed" if out.get("error") else None
        out.pop("rows_loaded", None)
    return out


@app.post("/api/sync", status_code=202)
def start_sync():
    global _sync_proc
    if _sync_running():
        raise HTTPException(409, "به‌روزرسانی در حال انجام است")
    if not any(RAW_DIR.glob("sr_*.tsv")):
        raise HTTPException(404, "فایل داده در پوشهٔ raw پیدا نشد")
    status_path = DB_PATH.parent / "sync_status.json"
    status_path.parent.mkdir(parents=True, exist_ok=True)
    status_path.write_text(json.dumps(
        {**_read_sync(), "state": "running", "started_at": datetime.now().isoformat(timespec="seconds"), "error": None},
        ensure_ascii=False, indent=2), encoding="utf-8")
    _sync_proc = subprocess.Popen(
        [sys.executable, "-X", "utf8", str(ROOT / "scripts" / "sync.py"), "--once", "--force"],
        cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return {"state": "running"}


@app.post("/api/admin/bi-sync/trigger", status_code=202)
def trigger_bi_sync(payload: dict = Body(default_factory=dict)):
    """Admin RBAC protected: triggers an immediate live sync from the BI Server. Body {"core": "kg" | "ch"} limits it to one core."""
    p = rbac.require()
    if not p.is_admin:
        raise HTTPException(403, "دسترسی به همگام‌سازی مستقیم فقط برای مدیر مجاز است")
    only = payload.get("core") or None
    if only not in (None, "kg", "ch"):
        raise HTTPException(400, "core must be 'kg' or 'ch'")
    if only == "ch" and not bi_sync_service.chain_configured():
        raise HTTPException(409, "سرور BI زنجیره‌ای تنظیم نشده است (CHAIN_BI_DB_HOST در /etc/sr/bi_chain.env)")
    started = bi_sync_service.trigger_sync_background(only=only)
    if not started:
        raise HTTPException(409, "همگام‌سازی مستقیم از سرور BI در حال حاضر در حال اجراست")
    label = "زنجیره‌ای" if only == "ch" else "کوپا گستر" if only == "kg" else "هر دو هسته"
    return {"status": "started", "message": f"همگام‌سازی مستقیم و تجمیع ۳گانه ({label}) از سرور BI در پس‌زمینه آغاز شد"}


@app.get("/api/admin/bi-sync/status")
@app.get("/api/bi-sync/status")
def bi_sync_status(core: str | None = Query(None, max_length=8)):
    """Live BI sync progress. With `core`, last sync and latest invoice date come from that core's own block only."""
    status = bi_sync_service.read_status()
    if core is not None:
        if core not in CORES:
            raise HTTPException(400, "هسته نامعتبر است")
        rbac.check_core(core)
        block = (status.get("cores") or {}).get(core, {})
        configured = bi_sync_service.chain_configured() if core == "ch" else True
        status = {**status, "core": core, "core_stats": block, "configured": configured,
                  "last_successful_sync": block.get("last_successful_sync"),
                  "max_invoice_date": block.get("max_invoice_date")}
    if not rbac.require().is_admin:   # company-wide totals, history and raw errors are admin-only
        keep = ("state", "progress", "step", "total_steps", "message", "last_successful_sync", "max_invoice_date",
                "core", "core_stats", "configured")
        return {k: status.get(k) for k in keep if k in status}
    logs = bi_sync_service.get_sync_history(limit=5)
    return {**status, "recent_logs": logs}


@app.get("/api/meta")
def meta():
    cores = {k: v for k, v in CORES.items() if k in rbac.require().cores}
    default = DEFAULT_CORE if DEFAULT_CORE in cores else next(iter(cores), DEFAULT_CORE)
    return {"currency": "rial", "cores": cores, "default_core": default, "limitations": LIMITATIONS}


@app.get("/api/overview")
def overview(request: Request, core: str = DEFAULT_CORE, start: str | None = Query(None), end: str | None = Query(None)):
    name = _core(core)
    ck = cache_key("overview", request, core)
    if (cached := cache_get(ck)) is not None:
        return cached
    rng, args = _range(start, end)
    dim, dargs = _dims(request)
    con = _con()
    try:
        row = con.execute(f"SELECT {METRICS_SQL} FROM fact_sales WHERE core=?{rng}{dim}",
                          [*PROMO_KALA_SOURCES, name, *args, *dargs]).fetchone()
        qrow = con.execute(
            f"""SELECT COALESCE(SUM(qty) FILTER (WHERE NOT is_promo), 0),
                       COALESCE(SUM(qty) FILTER (WHERE NOT is_promo AND NOT is_return), 0),
                       COALESCE(SUM(qty) FILTER (WHERE is_return), 0),
                       COALESCE(SUM(qty) FILTER (WHERE is_promo), 0)
                FROM fact_sales WHERE core=?{rng}{dim}""",
            [name, *args, *dargs],
        ).fetchone()
    finally:
        con.close()
    qty_net, sales_qty, return_qty, promo_qty = qrow
    m = _metrics(row)
    net_rial = m["net_rial"]
    invoices = m["invoice_count"]
    customers = m["active_customers"]
    res = {
        "core": core,
        **m,
        "sum_qty_net": qty_net,
        "sales_qty": sales_qty,
        "return_qty": return_qty,
        "promo_qty": promo_qty,
        "aov_rial": round(net_rial / invoices) if invoices else None,
        "arpu_rial": round(net_rial / customers) if customers else None,
        "avg_cartons_per_invoice": (qty_net / invoices) if invoices else None,
        "avg_cartons_per_customer": (qty_net / customers) if customers else None,
        "avg_unit_rial": round(net_rial / qty_net) if qty_net and qty_net > 0 else None,
    }
    cache_set(ck, res)
    return res


def _sub_request(
    request: Request,
    drop_keys: tuple[str, ...] = (),
    set_params: dict[str, str] | None = None,
) -> Request:
    """Create a synthetic Request inheriting headers/scope while omitting/overriding query keys."""
    from urllib.parse import urlencode
    drop = set(drop_keys) | (set(set_params) if set_params else set())
    pairs = [(k, v) for k, v in request.query_params.multi_items() if k not in drop]
    if set_params:
        for k, v in set_params.items():
            if v is not None:
                pairs.append((k, v))
    scope = dict(request.scope)
    scope["query_string"] = urlencode(pairs, doseq=True).encode("utf-8")
    return Request(scope)


@app.get("/api/overview/bundle")
def overview_bundle(
    request: Request,
    core: str = DEFAULT_CORE,
    month: str | None = None,
    start: str | None = None,
    end: str | None = None,
):
    """Single-roundtrip dashboard bundle combining overview + sub-panels according to caller RBAC."""
    _core(core)
    principal = rbac.require()
    if month and not (start or end) and month.isdigit() and len(month) == 6:
        jy, jm = int(month[:4]), int(month[4:6])
        if 1 <= jm <= 12:
            start = f"{jy:04d}/{jm:02d}/01"
            end = f"{jy:04d}/{jm:02d}/{days_in_jalali_month(jy, jm):02d}"

    range_params = {k: v for k, v in (("start", start), ("end", end)) if v}
    req_ranged = _sub_request(request, drop_keys=("month",), set_params=range_params or None)
    req_dims = _sub_request(request, drop_keys=("month", "start", "end"))

    has_page = lambda pg: principal.is_admin or pg in principal.pages
    branch_targets_res = _target.target_report(req_dims, core=core, month=month, by="branch") if has_page("target") else None
    return {
        "overview": overview(req_ranged, core=core, start=start, end=end),
        "holding": None,
        "alerts": None,
        "monthly": monthly(req_dims, core=core),
        "growth": growth(req_dims, kind="month", core=core),
        "pace": pace(req_dims, core=core, month=month),
        "trend": trend(req_ranged, core=core, start=start, end=end) if has_page("trend") else None,
        "invoice_lines": invoice_lines(req_ranged, core=core, start=start, end=end) if has_page("invoice") else None,
        "target": branch_targets_res,
        "branch_targets": branch_targets_res,
        "returns_summary": _returns.summary(req_ranged, core=core, start=start, end=end) if has_page("returns") else None,
    }


@app.get("/api/monthly")
def monthly(request: Request, core: str = DEFAULT_CORE, start: str | None = None, end: str | None = None):
    name = _core(core)
    ck = cache_key("monthly", request, core)
    if (cached := cache_get(ck)) is not None:
        return cached
    rng, args = _range(start, end)
    dim, dargs = _dims(request)
    con = _con()
    try:
        rows = con.execute(
            f"SELECT year_month, {METRICS_SQL}, "
            "COALESCE(SUM(qty) FILTER (WHERE NOT is_promo), 0), "
            "COALESCE(SUM(qty) FILTER (WHERE NOT is_promo AND NOT is_return), 0) "
            f"FROM fact_sales WHERE core=? AND year_month IS NOT NULL{rng}{dim} "
            "GROUP BY 1 ORDER BY 1", [*PROMO_KALA_SOURCES, name, *args, *dargs]).fetchall()
    finally:
        con.close()
    out, prev = [], None
    for r in rows:
        m = _metrics(r[1:10])
        m["sum_qty_net"] = r[10]
        m["sales_qty"] = r[11]
        m["year_month"] = r[0]
        m["invoice_growth"] = (m["invoice_count"] / prev - 1) if prev else None
        prev = m["invoice_count"]
        out.append(m)
    cache_set(ck, out)
    return out


@app.get("/api/trend")
def trend(request: Request, core: str = DEFAULT_CORE, start: str | None = None, end: str | None = None):
    name = _core(core)
    ck = cache_key("trend", request, core)
    if (cached := cache_get(ck)) is not None:
        return cached
    rng, args = _range(start, end)
    dim, dargs = _dims(request)
    con = _con()
    try:
        rows = con.execute(
            f"""SELECT jdate_key, SUM(rial_vat), COUNT(DISTINCT customer_code), COALESCE(SUM(qty), 0)
                FROM fact_sales WHERE core=?{rng}{dim} GROUP BY 1 ORDER BY 1""", [name, *args, *dargs]).fetchall()
    finally:
        con.close()
    out = [{"date": f"{k // 10000}/{k // 100 % 100:02d}/{k % 100:02d}", "sum_rial_vat": g or 0, "customers": c, "sum_qty": q or 0}
           for k, g, c, q in rows if k]
    cache_set(ck, out)
    return out


# Personal purchases (خرید پرسنلی in the Guild column) are not visitor sales: one total, not per-visitor ranks.
PERSONNEL_GUILD = "خرید پرسنلی"
# Brand values that are not ours and must never be offered as a filter option (the rows stay in the data).
HIDDEN_BRANDS = ("دومینو", "TBS", "متفرقه", "آروما")
VISITOR_SALES = f"({SALES_ONLY} AND (guild IS NULL OR guild <> '{PERSONNEL_GUILD}'))"


GEO_KEYS = ("region", "state", "city")
# Geo values outside Tehran province that should never be offered under Tehran branch filters
TEHRAN_EXCLUDED_GEO = {
    "region": ("استان مرکزی", "استان البرز", "شهرستان اصفهان", "شهرستان بویر احمد", "شهرستان خفر", "شهرستان نظرآباد"),
    "city": ("استان البرز", "شهرستان ساوه", "کرج", "یاسوج", "نظر آباد"),
    "state": ("استان البرز", "شهرستان ساوه", "کرج", "یاسوج", "نظر آباد"),
}
@app.get("/api/filters")
def filters(request: Request, core: str = DEFAULT_CORE):
    """Cascading option lists: every filter is narrowed by all other currently selected filters."""
    name = _core(core)
    today = gregorian_to_jalali(date.today())
    current = f"{today[0]}{today[1]:02d}"
    ck = cache_key("filters", request, core, extra=(current,))
    if (cached := cache_get(ck)) is not None:
        return cached
    scope, sargs = rbac.scope_clause()
    con = _con()
    try:
        branches_param = [v for v in request.query_params.getlist("branch") if v]
        principal = rbac.require()
        tehran_active = "شعبه تهران" in branches_param or (principal.scope_mode == "branch" and "شعبه تهران" in principal.branches)
        out = {}
        for key, col in DIMS.items():
            if key == "visitor":
                continue
            dim_where, dim_args = _dims(request, skip=(key,))
            where = f" AND (guild IS NULL OR guild <> '{PERSONNEL_GUILD}')"
            args: list = []
            if tehran_active and key in TEHRAN_EXCLUDED_GEO:
                ex = TEHRAN_EXCLUDED_GEO[key]
                where += f" AND {col} NOT IN ({','.join('?' * len(ex))})"
                args += list(ex)
            if key == "state":
                order = r"CAST(NULLIF(regexp_extract(" + col + r", '-(\d+)$', 1), '') AS INTEGER) NULLS LAST, " + col
            elif key == "region":
                order = f"{col}"
            elif key == "city":
                order = f"{col} ASC"
            else:
                order = "COUNT(*) DESC"
            if key == "city":
                where += f" AND {col} NOT LIKE '%منطقه%'"
            if key == "brand":
                where += f" AND {col} NOT IN ({','.join('?' * len(HIDDEN_BRANDS))})"
                args += list(HIDDEN_BRANDS)
            out[key] = [r[0] for r in con.execute(
                f"SELECT {col} FROM fact_sales WHERE core=? AND {col} IS NOT NULL{where}{dim_where} GROUP BY 1 ORDER BY {order} LIMIT 300",
                [name, *args, *dim_args]).fetchall()]

        # Ensure municipal districts from region (if any) are also available in state options
        # while keeping city strictly free of districts
        if not out.get("state") or not any("منطقه" in str(x) for x in out.get("state", [])):
            state_dim_where, state_dim_args = _dims(request, skip=("state", "region"))
            districts = [r[0] for r in con.execute(
                f"SELECT region FROM fact_sales WHERE core=? AND region IS NOT NULL AND region LIKE '%منطقه%'{state_dim_where} GROUP BY 1 ORDER BY 1 LIMIT 300",
                [name, *state_dim_args]).fetchall()]
            if districts:
                out["state"] = sorted(set(out.get("state", []) + districts), key=lambda x: str(x))
        if tehran_active and out.get("state"):
            ex_set = set(TEHRAN_EXCLUDED_GEO.get("state", ()))
            out["state"] = [s for s in out["state"] if s not in ex_set]

        months = [r[0] for r in con.execute(
            f"SELECT DISTINCT year_month FROM fact_sales WHERE core=? AND year_month IS NOT NULL{scope} ORDER BY 1",
            [name, *sargs]).fetchall()]
        if current not in months:
            months = sorted([*months, current])
        out["month"] = months

        # Personnel hierarchy (regional_manager -> manager -> supervisor) from dim_personnel when loaded
        has_personnel = False
        try:
            has_personnel = bool(con.execute(
                "SELECT 1 FROM information_schema.tables WHERE table_name='dim_personnel'"
            ).fetchone()) and con.execute("SELECT COUNT(*) FROM dim_personnel").fetchone()[0] > 0
        except Exception:
            has_personnel = False

        reg_vals = [v for v in request.query_params.getlist("regional_manager") if v]
        mgr_vals = [v for v in request.query_params.getlist("manager") if v]
        sup_vals = [v for v in request.query_params.getlist("supervisor") if v]

        if core != "kg":   # dim_personnel / fact_target managers are kg staff; chain has no manager hierarchy
            out["regional_manager"], out["manager"], out["manager_branches"] = [], [], {}
        elif has_personnel:
            def _personnel_options(col_expr: str, skip_keys: tuple[str, ...]) -> list[str]:
                p_where, p_args = "", []
                if "branch" not in skip_keys and branches_param:
                    p_where += f" AND dp.branch IN ({','.join('?' * len(branches_param))})"
                    p_args += branches_param
                if "regional_manager" not in skip_keys and reg_vals:
                    p_where += f" AND dp.regional_manager IN ({','.join('?' * len(reg_vals))})"
                    p_args += reg_vals
                if "manager" not in skip_keys and mgr_vals:
                    p_where += f" AND COALESCE(NULLIF(dp.sales_chief, ''), dp.branch_manager) IN ({','.join('?' * len(mgr_vals))})"
                    p_args += mgr_vals
                if "supervisor" not in skip_keys and sup_vals:
                    p_where += f" AND dp.supervisor IN ({','.join('?' * len(sup_vals))})"
                    p_args += sup_vals
                # Also narrow by any active sales/product/geo filters via fact_sales
                fs_where, fs_args = _dims(request, skip=(*skip_keys, "regional_manager", "manager"))
                has_extra_fs = any(
                    request.query_params.getlist(k)
                    for k in DIMS
                    if k not in ("branch", "supervisor", "visitor") and k not in skip_keys
                )
                if has_extra_fs:
                    p_where += (
                        f" AND EXISTS (SELECT 1 FROM fact_sales WHERE core=?"
                        f" AND (dp.visitor_code = fact_sales.visitor_code"
                        f" OR (dp.branch = fact_sales.branch AND dp.supervisor = fact_sales.supervisor)){fs_where})"
                    )
                    p_args += [name, *fs_args]
                else:
                    # Still enforce RBAC scope on branch/supervisor when no extra fact_sales filter is active
                    if principal.scope_mode == "branch" and principal.branches:
                        p_where += f" AND dp.branch IN ({','.join('?' * len(principal.branches))})"
                        p_args += list(principal.branches)
                    elif principal.scope_mode == "supervisor" and principal.supervisors:
                        p_where += f" AND dp.supervisor IN ({','.join('?' * len(principal.supervisors))})"
                        p_args += list(principal.supervisors)
                return [r[0] for r in con.execute(
                    f"SELECT DISTINCT {col_expr} FROM dim_personnel dp"
                    f" WHERE {col_expr} IS NOT NULL AND {col_expr} <> ''{p_where} ORDER BY 1",
                    p_args,
                ).fetchall()]

            mgr_expr = "COALESCE(NULLIF(dp.sales_chief, ''), dp.branch_manager)"
            out["regional_manager"] = _personnel_options("dp.regional_manager", ("regional_manager",))
            out["manager"] = _personnel_options(mgr_expr, ("manager",))
            mgr_branch_rows = con.execute(
                "SELECT DISTINCT COALESCE(NULLIF(sales_chief, ''), branch_manager), branch FROM dim_personnel"
                " WHERE COALESCE(NULLIF(sales_chief, ''), branch_manager) IS NOT NULL"
                " AND COALESCE(NULLIF(sales_chief, ''), branch_manager) <> '' AND branch IS NOT NULL ORDER BY 1"
            ).fetchall()
            out["manager_branches"] = {m: b for m, b in mgr_branch_rows}
        else:
            out["regional_manager"] = []
            mgr_where, mgr_args = "", []
            if branches_param:
                mgr_where += f" AND branch IN ({','.join('?' * len(branches_param))})"
                mgr_args += branches_param
            try:
                out["manager"] = [r[0] for r in con.execute(
                    f"SELECT DISTINCT manager FROM fact_target WHERE core=? AND manager IS NOT NULL AND manager <> ''{mgr_where}{scope} ORDER BY 1",
                    [name, *mgr_args, *sargs]).fetchall()]
                mgr_branch_rows = con.execute(
                    f"SELECT DISTINCT manager, branch FROM fact_target WHERE core=? AND manager IS NOT NULL AND manager <> '' AND branch IS NOT NULL{scope} ORDER BY 1",
                    [name, *sargs]).fetchall()
                out["manager_branches"] = {m: b for m, b in mgr_branch_rows}
                if mgr_vals:
                    sup_rows = con.execute(
                        f"SELECT DISTINCT supervisor FROM fact_target WHERE core=? AND manager IN ({','.join('?' * len(mgr_vals))}) AND supervisor IS NOT NULL AND supervisor <> ''{mgr_where}{scope} ORDER BY 1",
                        [name, *mgr_vals, *mgr_args, *sargs]).fetchall()
                    allowed_sups = {r[0] for r in sup_rows}
                    if allowed_sups:
                        out["supervisor"] = [s for s in out.get("supervisor", []) if s in allowed_sups]
            except Exception:
                out["manager"] = []
                out["manager_branches"] = {}

        sup_branch_rows = con.execute(
            f"SELECT DISTINCT supervisor, branch FROM fact_sales WHERE core=? AND supervisor IS NOT NULL AND supervisor <> '' AND branch IS NOT NULL{scope} ORDER BY 1, 2",
            [name, *sargs]).fetchall()
        sup_branches: dict[str, list[str]] = {}
        for s, b in sup_branch_rows:
            sup_branches.setdefault(s, []).append(b)
        out["supervisor_branches"] = sup_branches
    finally:
        con.close()
    cache_set(ck, out)
    return out


@app.get("/api/breakdown")
def breakdown(request: Request, by: str, core: str = DEFAULT_CORE, start: str | None = None, end: str | None = None,
              limit: int = Query(60, ge=1, le=500)):
    if by not in BREAKDOWN_BY:
        raise HTTPException(400, "بعد گزارش نامعتبر است")
    need = by if by in ("customer", "visitor") else None
    principal = rbac.require()
    if need and not principal.is_admin and need not in principal.pages:
        raise HTTPException(403, "دسترسی به این بخش مجاز نیست")
    col = BREAKDOWN_BY[by]
    name = _core(core)
    ck = cache_key("breakdown", request, core)
    if (cached := cache_get(ck)) is not None:
        return cached
    rng, args = _range(start, end)
    dim, dargs = _dims(request)
    con = _con()
    try:
        rows = con.execute(
            f"""SELECT {col}, {METRICS_SQL},
                       COALESCE(SUM(rial_vat) FILTER (WHERE {SALES_ONLY}), 0),
                       COALESCE(SUM(rial_vat) FILTER (WHERE is_return), 0)
                FROM fact_sales WHERE core=? AND {col} IS NOT NULL{rng}{dim}
                GROUP BY 1 ORDER BY 2 DESC LIMIT {limit}""",
            [*PROMO_KALA_SOURCES, name, *args, *dargs]).fetchall()
    finally:
        con.close()
    out = []
    for r in rows:
        m = _metrics(r[1:10])
        sales_only, returns = r[10], r[11]
        m.update(key=r[0], sales_rial=sales_only,
                 return_percent=(-returns / sales_only) if sales_only and returns else 0,
                 discount_percent=(m["promison_rial"] / sales_only) if sales_only else 0)
        out.append(m)
    if by in ("month", "day"):
        out.sort(key=lambda x: str(x["key"]))
    cache_set(ck, out)
    return out


@app.get("/api/branch-offices")
def branch_offices(request: Request, core: str = DEFAULT_CORE, start: str | None = None, end: str | None = None):
    """Per-branch office (دفتر) totals: account_class is the office a sale is booked under, so a branch like تهران
    splits into غرب/شرق/جنوب/حومه offices. Branches with one office report that one row."""
    name = _core(core)
    rng, args = _range(start, end)
    dim, dargs = _dims(request)
    con = _con()
    try:
        rows = con.execute(
            f"""SELECT branch, COALESCE(NULLIF(account_class, ''), 'بدون دفتر'), {METRICS_SQL}
                FROM fact_sales WHERE core=? AND branch IS NOT NULL{rng}{dim}
                GROUP BY 1, 2 ORDER BY 1, 3 DESC""",
            [*PROMO_KALA_SOURCES, name, *args, *dargs]).fetchall()
    finally:
        con.close()
    offices: dict[str, list] = {}
    for r in rows:
        offices.setdefault(r[0], []).append({"office": r[1], **_metrics(r[2:11])})
    return [{"branch": b, "office_count": len(v), "offices": v} for b, v in offices.items()]


@app.get("/api/pareto")
def pareto(request: Request, by: str = "customer", core: str = DEFAULT_CORE, start: str | None = None,
           end: str | None = None, threshold: float = Query(0.8, gt=0, le=1), limit: int = Query(200, ge=1, le=2000)):
    cols = {"customer": ("customer_code", "customer_name"), "product": ("product_code", "product_name"),
            "visitor": ("visitor_code", "visitor"), "branch": ("branch", "branch"), "day": ("jdate_key", "jdate_key")}
    if by not in cols:
        raise HTTPException(400, "بعد پارتو نامعتبر است")
    need = by if by in ("customer", "visitor") else None
    principal = rbac.require()
    if need and not principal.is_admin and need not in principal.pages:
        raise HTTPException(403, "دسترسی به این بخش مجاز نیست")
    code, label = cols[by]
    name = _core(core)
    rng, args = _range(start, end)
    dim, dargs = _dims(request)
    con = _con()
    try:
        rows = con.execute(
            f"""SELECT {code}, ANY_VALUE({label}), SUM(rial_vat) v FROM fact_sales
                WHERE core=? AND {SALES_ONLY} AND {code} IS NOT NULL{rng}{dim}
                GROUP BY 1 HAVING SUM(rial_vat) > 0 ORDER BY v DESC""", [name, *args, *dargs]).fetchall()
    finally:
        con.close()
    if by == "day":
        rows = [(_jdate(c), _jdate(c), v) for c, _, v in rows]
    total = sum(r[2] for r in rows)
    cum, items, pareto_count = 0.0, [], 0
    for i, (c, n, v) in enumerate(rows, 1):
        before = cum / total if total else 0
        cum += v
        if before < threshold:
            pareto_count = i
        if i <= limit:
            items.append({"rank": i, "code": c, "name": n, "sales_rial": v,
                          "share": v / total if total else 0, "cum_share": cum / total if total else 0})
    return {"total_rial": total, "count": len(rows), "pareto_count": pareto_count,
            "pareto_count_percent": pareto_count / len(rows) if rows else 0, "threshold": threshold, "items": items}


GROWTH_KINDS = {"month": 1, "season": 3, "half": 6}
GROWTH_FIELDS = ("sum_rial_vat", "net_rial", "sales_rial", "invoice_count", "active_customers", "sum_qty", "sum_qty_net")
SEASONS = ("بهار", "تابستان", "پاییز", "زمستان")


def _span_metrics(con, name, dim, dargs, s, e) -> dict:
    row = con.execute(
        f"""SELECT {METRICS_SQL},
                   COALESCE(SUM(rial_vat) FILTER (WHERE {SALES_ONLY}), 0),
                   COUNT(DISTINCT jdate_key) FILTER (WHERE {SALES_ONLY}),
                   COALESCE(SUM(qty) FILTER (WHERE NOT is_promo), 0)
            FROM fact_sales WHERE core=? AND jdate_key>=? AND jdate_key<=?{dim}""",
        [*PROMO_KALA_SOURCES, name, s, e, *dargs]).fetchone()
    m = _metrics(row[:9])
    m.update(sales_rial=row[9], sales_days=row[10], sum_qty_net=row[11])
    return m


def _period_label(kind: str, a: int) -> str:
    y, m = a // 12, a % 12 + 1
    if kind == "month":
        return f"{JALALI_MONTHS[m - 1]} {y}"
    if kind == "season":
        return f"{SEASONS[(m - 1) // 3]} {y}"
    return f"نیمهٔ {'اول' if m == 1 else 'دوم'} {y}"


@app.get("/api/growth")
def growth(request: Request, kind: str = "month", core: str = DEFAULT_CORE, start: str | None = None, end: str | None = None):
    """Period-over-period growth. An unfinished period is compared with the same elapsed span of the previous period."""
    if kind not in GROWTH_KINDS:
        raise HTTPException(400, "نوع دوره نامعتبر است")
    if start or end:
        _range(start, end)
    filter_start, filter_end = start, end
    length = GROWTH_KINDS[kind]
    name = _core(core)
    ck = cache_key("growth", request, core, extra=(kind,))
    if (cached := cache_get(ck)) is not None:
        return cached
    dim, dargs = _dims(request)
    scope, sargs = rbac.scope_clause()
    con = _con()
    try:
        first, last = con.execute(
            f"SELECT MIN(jdate_key), MAX(jdate_key) FROM fact_sales WHERE core=? AND jdate_key IS NOT NULL{scope}",
            [name, *sargs]).fetchone()
        if not last:
            return {"kind": kind, "last_date": None, "periods": []}
        mi = lambda k: (k // 10000) * 12 + (k // 100 % 100 - 1)
        key = lambda i, d: (i // 12) * 10000 + (i % 12 + 1) * 100 + d
        month_days = lambda i: days_in_jalali_month(i // 12, i % 12 + 1)
        first_mi, last_mi, last_day = mi(first), mi(last), last % 100
        periods = []
        for a in range(first_mi - first_mi % length, last_mi + 1, length):
            b = a + length - 1
            end_full = key(b, month_days(b))
            complete = end_full <= last
            start, end = key(a, 1), (end_full if complete else last)
            cur = _span_metrics(con, name, dim, dargs, start, end)
            item = {"key": f"{a // 12}{a % 12 + 1:02d}", "label": _period_label(kind, a), "start": _jdate(start),
                    "end": _jdate(end), "complete": complete, "full_coverage": a >= first_mi, **cur, "compare": None}
            pa = a - length
            if a >= first_mi and pa >= first_mi:
                if complete:
                    pend = key(b - length, month_days(b - length))
                else:
                    pm = pa + (last_mi - a)
                    pend = key(pm, min(last_day, month_days(pm)))
                prev = _span_metrics(con, name, dim, dargs, key(pa, 1), pend)
                item["compare"] = {
                    "label": _period_label(kind, pa), "start": _jdate(key(pa, 1)), "end": _jdate(pend), **prev,
                    "growth": {k: ((cur[k] - prev[k]) / prev[k]) if prev[k] > 0 else None for k in GROWTH_FIELDS},
                    "delta": {k: cur[k] - prev[k] for k in GROWTH_FIELDS},
                }
            periods.append(item)
    finally:
        con.close()
    if filter_start or filter_end:
        periods = [
            it for it in periods
            if (not filter_start or it["end"] >= filter_start) and (not filter_end or it["start"] <= filter_end)
        ]
    res = {"kind": kind, "last_date": _jdate(last), "periods": periods}
    cache_set(ck, res)
    return res


@app.get("/api/calendar")
def calendar(on: str | None = Query(None, description="تاریخ شمسی، مثل 1405/07/19؛ پیش‌فرض امروز")):
    if on:
        parsed = parse_jdate(on)
        if not parsed:
            raise HTTPException(400, "فرمت تاریخ باید 1405/07/19 باشد")
        jy, jm, jd = parsed
        today = jalali_to_gregorian(jy, jm, jd)
    else:
        today = date.today()
        jy, jm, jd = gregorian_to_jalali(today)
    weekday = jalali_weekday(today)
    month_days = days_in_jalali_month(jy, jm)
    holidays = set(HOLIDAYS)

    def is_working(day: int) -> bool:
        g = jalali_to_gregorian(jy, jm, day)
        return jalali_weekday(g) != 6 and format_jdate(jy, jm, day) not in holidays

    working = sum(is_working(d) for d in range(1, month_days + 1))
    passed = sum(is_working(d) for d in range(1, jd))
    passed_inclusive = passed + (1 if is_working(jd) else 0)
    return {
        "jalali_date": format_jdate(jy, jm, jd),
        "weekday_name": JALALI_WEEKDAYS[weekday],
        "month_name": JALALI_MONTHS[jm - 1],
        "year": jy, "month": jm, "day": jd,
        "month_days": month_days,
        "working_days": working,
        "days_passed": passed,
        "days_remaining": working - passed,
        "days_passed_inclusive": passed_inclusive,
        "days_remaining_inclusive": working - passed_inclusive,
        "today_is_working": is_working(jd),
        "rule": "جمعه‌ها و تعطیلات تعریف‌شده در SR_HOLIDAYS غیرکاری‌اند؛ روز رفته = روزهای کاری قبل از امروز (days_passed_inclusive شامل خودِ روز جاری جهت تطبیق با Pace/Target)",
    }


@app.get("/api/pace")
def pace(request: Request, core: str = DEFAULT_CORE, month: str | None = None):
    name = _core(core)
    ck = cache_key("pace", request, core, extra=(month or "",))
    if (cached := cache_get(ck)) is not None:
        return cached
    dim, dargs = _dims(request)
    scope, sargs = rbac.scope_clause()
    con = _con()
    try:
        if month and month.isdigit() and len(month) == 6:
            last = con.execute(
                f"SELECT MAX(jdate_key) FROM fact_sales WHERE core=? AND year_month=?{scope}",
                [name, month, *sargs],
            ).fetchone()[0]
        else:
            last = con.execute(f"SELECT MAX(jdate_key) FROM fact_sales WHERE core=?{scope}", [name, *sargs]).fetchone()[0]
        if not last:
            return {"available": False}
        row = con.execute(
            f"SELECT {METRICS_SQL} FROM fact_sales WHERE core=? AND jdate_key>=? AND jdate_key<=?{dim}",
            [*PROMO_KALA_SOURCES, name, last // 100 * 100 + 1, last, *dargs]).fetchone()
        qty_net = con.execute(
            f"SELECT COALESCE(SUM(qty) FILTER (WHERE NOT is_promo), 0) FROM fact_sales WHERE core=? AND jdate_key>=? AND jdate_key<=?{dim}",
            [name, last // 100 * 100 + 1, last, *dargs],
        ).fetchone()[0]
        jy, jm, jd = last // 10000, last // 100 % 100, last % 100

        def is_working(day: int) -> bool:
            return jalali_weekday(jalali_to_gregorian(jy, jm, day)) != 6 and format_jdate(jy, jm, day) not in HOLIDAYS

        working = sum(is_working(d) for d in range(1, days_in_jalali_month(jy, jm) + 1))
        elapsed = sum(is_working(d) for d in range(1, jd + 1))
        m = _metrics(row)
        eom_net = _analytics_alerts.weighted_eom_forecast(
            con, name, f"{jy}{jm:02d}", m["net_rial"], working, elapsed, dim_sql=dim, dim_args=dargs
        )
    finally:
        con.close()
    project = lambda v: v / elapsed * working if elapsed else None
    res = {
        "available": True, "year_month": f"{jy}{jm:02d}", "last_date": format_jdate(jy, jm, jd), "last_day": jd,
        "month_days": days_in_jalali_month(jy, jm), "working_days": working, "elapsed_working_days": elapsed, "remaining_working_days": working - elapsed,
        "sum_rial_vat": m["sum_rial_vat"], "net_rial": m["net_rial"],
        "projected_sum_rial_vat": project(m["sum_rial_vat"]), "projected_net_rial": project(m["net_rial"]),
        "weighted_projected_net_rial": eom_net["weighted_projected_rial"],
        "forecast_history_months": eom_net["history_months_used"],
        "low_confidence": eom_net["low_confidence"],
        "sum_qty": m["sum_qty"], "sum_qty_net": qty_net,
        "projected_sum_qty": project(m["sum_qty"]), "projected_sum_qty_net": project(qty_net),
        "method": "میانگین فروش هر روز کاری تا آخرین روز دارای داده، ضرب در کل روزهای کاری ماه (به همراه پیش‌بینی وزن‌دار ۳ ماه اخیر)",
    }
    cache_set(ck, res)
    return res


@app.get("/api/data-health")
def data_health(core: str | None = Query(None, max_length=8)):
    p = rbac.require()
    if core is not None:
        if core not in CORES:
            raise HTTPException(400, "هسته نامعتبر است")
        rbac.check_core(core)
    ck = (db_version(), "data_health_counts", scope_signature(p), core)
    counts = cache_get(ck)
    c_sql, c_args = rbac.core_clause()
    b_sql, b_args = rbac.scope_clause()
    scope, sargs = c_sql + b_sql, [*c_args, *b_args]    # counts cover only what the user may see
    if core is not None:
        scope, sargs = scope + " AND core = ?", [*sargs, CORES[core]]
    con = _con()
    try:
        if counts is None:
            row = con.execute(
                f"""SELECT COUNT(*),
                           COUNT(*) FILTER (WHERE customer_code IS NULL),
                           COUNT(*) FILTER (WHERE jdate_key IS NULL),
                           COUNT(*) FILTER (WHERE rial_vat < 0 AND NOT is_return)
                    FROM fact_sales WHERE 1=1{scope}""",
                sargs,
            ).fetchone()
            counts = {
                "rows": row[0],
                "null_customer_code": row[1],
                "null_invoice_date": row[2],
                "negative_rows_non_return": row[3],
            }
            cache_set(ck, counts)
        manual_uploads = _manual_uploads_status(con)
        from . import business_managers as _business_managers
        from . import diagnostics as _diagnostics
        return {
            **counts,
            "limitations": LIMITATIONS,
            "consolidation": CONSOLIDATION_STATUS,
            "manual_uploads": manual_uploads,
            "business_managers_health": _business_managers.bm_health_summary(con),
            "service_alert": _diagnostics.get_data_health_service_alert(manual_uploads),
            **({"bi_core": bi_sync_service.read_status().get("cores", {}).get(core, {})} if core else {}),
        }
    finally:
        con.close()


from . import target as _target  # noqa: E402  (monthly sales target vs actual; routes under /api/target)
app.include_router(_target.router)
app.include_router(_returns.router)

from . import admin as _admin  # noqa: E402  (users, roles, audit log; admin-only, see rbac.access_for)
app.include_router(_admin.router)
from . import tickets as _tickets  # noqa: E402  (support tickets; every signed-in user, admins answer)
app.include_router(_tickets.router)
from . import knowledge_base as _knowledge_base  # noqa: E402  (project knowledge base; read for allowed roles, write for admins)
app.include_router(_knowledge_base.router)
from . import club as _club  # noqa: E402  (loyalty clubs: plans and points; rbac.PREFIX gates them)
app.include_router(_club.router)
from . import club_egm as _club_egm  # noqa: E402
app.include_router(_club_egm.router)
app.include_router(_club_egm.b2b_router)
app.include_router(_club_egm.admin_router)
app.include_router(_club_egm.admin_shared_router)
from . import widget as _widget  # noqa: E402  (mobile widget & PWA pulse endpoint)
app.include_router(_widget.router)
from . import analytics_metrics as _analytics_metrics  # noqa: E402  (customer and product metrics)
app.include_router(_analytics_metrics.router)
from . import vip as _vip  # noqa: E402  (VIP customer sales, coverage & returns; rbac.PREFIX gates them)
app.include_router(_vip.router)
app.include_router(_vip.admin_router)
from . import supervisor as _supervisor  # noqa: E402  (supervisor profiles: sales & trade/VIP; rbac.PREFIX gates them)
app.include_router(_supervisor.router)
from . import business_managers as _business_managers  # noqa: E402  (business manager product-group reports; rbac.PREFIX gates them)
app.include_router(_business_managers.router)
from . import api_customer_status as _api_customer_status  # noqa: E402
app.include_router(_api_customer_status.router)
from . import api_inactive as _api_inactive  # noqa: E402
app.include_router(_api_inactive.router)
from . import api_invoice as _api_invoice  # noqa: E402
app.include_router(_api_invoice.router)
from . import api_quantity as _api_quantity  # noqa: E402
app.include_router(_api_quantity.router)
from . import api_visitors as _api_visitors  # noqa: E402
app.include_router(_api_visitors.router)
from . import api_profile as _api_profile  # noqa: E402
app.include_router(_api_profile.router)
app.include_router(_analytics_alerts.router)
customer_metrics = _analytics_metrics.customer_metrics
product_metrics = _analytics_metrics.product_metrics
_dim_customer_filters = _api_customer_status._dim_customer_filters
customer_status_summary = _api_customer_status.customer_status_summary
customer_status_list = _api_customer_status.customer_status_list
INACTIVE_DAYS = _api_inactive.INACTIVE_DAYS
POTENTIAL_LAPSE_DAYS = _api_inactive.POTENTIAL_LAPSE_DAYS
POTENTIAL_MAX_INVOICES = _api_inactive.POTENTIAL_MAX_INVOICES
_inactive_report = _api_inactive._inactive_report
inactive_customers = _api_inactive.inactive_customers
inactive_customers_export = _api_inactive.inactive_customers_export
_potential_report = _api_inactive._potential_report
potential_customers = _api_inactive.potential_customers
LINE_BUCKET_MAX = _api_invoice.LINE_BUCKET_MAX
invoice_bands = _api_invoice.invoice_bands
invoice_compare = _api_invoice.invoice_compare
invoice_lines = _api_invoice.invoice_lines
quantity_monthly = _api_quantity.quantity_monthly
quantity_split = _api_quantity.quantity_split
quantity = _api_quantity.quantity
visitors = _api_visitors.visitors
visitor_profile = _api_visitors.visitor_profile
PROFILE_BY = _api_profile.PROFILE_BY
PROFILE_SPLITS = _api_profile.PROFILE_SPLITS
dimension_profile = _api_profile.dimension_profile
customer_profile = _api_profile.customer_profile


# ---------- AI sales agent ----------

class ChatBody(BaseModel):
    question: str = Field(min_length=1, max_length=2000)
    model: str | None = None


@app.get("/api/chat/models")
def chat_models():
    """Return configured agent models and default model for the Chat UI."""
    rbac.require()
    from .agent import llm as agent_llm
    status = agent_llm.get_agent_status()
    return {"models": status["models"], "default_model": status["default_model"]}


@app.post("/api/chat")
def chat(body: ChatBody):
    """Runs the LangGraph sales agent. Requires `chat` page permission (or admin) + ENABLE_EXPERIMENTAL_AGENT (ADR-04)."""
    rbac.require()
    if not config.ENABLE_EXPERIMENTAL_AGENT:
        raise HTTPException(404, "سرویس آزمایشی دستیار هوشمند در این محیط غیرفعال است.")
    from .agent.graph import run as agent_run   # local import: langgraph loads on first use, not at server start
    try:
        result = agent_run(body.question, model=body.model) if body.model is not None else agent_run(body.question)
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    except RuntimeError as exc:   # LLM env vars missing
        raise HTTPException(503, str(exc))
    except TimeoutError:
        raise HTTPException(504, "زمان پاسخ‌گویی مدل هوشمند به پایان رسید؛ لطفاً دوباره تلاش کنید.")
    except Exception:
        raise HTTPException(502, "خطا در ارتباط با سرویس مدل هوشمند")
    return {"answer": result["answer"], "used_memory": result.get("used_memory", False),
            "used_db": result.get("used_db", False), "tools_used": result.get("tools_used", [])}


@app.post("/api/admin/uploads/{kind}")
async def upload_excel_file(
    kind: str,
    request: Request,
    filename: str = Query("upload.xlsx", max_length=200),
    month: str | None = Query(None, max_length=10),
    overwrite: bool = Query(False),
):
    """Upload an Excel (.xlsx) workbook directly to the server, convert to TSV, and ingest into DuckDB."""
    from . import excel_uploads
    return await excel_uploads.handle_excel_upload(kind, request, filename=filename, month=month, overwrite=overwrite)


DIST = ROOT / "frontend" / "dist"
if DIST.is_dir():
    from fastapi.staticfiles import StaticFiles
    from fastapi.responses import FileResponse

    index_html = DIST / "index.html"

    # Python's mimetypes has no entry for these; without them the browser gets octet-stream/JS and refuses the install.
    mimetypes.add_type("application/vnd.android.package-archive", ".apk")
    mimetypes.add_type("application/manifest+json", ".webmanifest")

    @app.get("/")
    @app.get("/index.html")
    async def serve_index():
        return FileResponse(
            index_html,
            headers={
                "Cache-Control": "no-cache, no-store, must-revalidate",
                "Pragma": "no-cache",
                "Expires": "0",
            },
        )

    app.mount("/", StaticFiles(directory=DIST, html=True), name="frontend")
