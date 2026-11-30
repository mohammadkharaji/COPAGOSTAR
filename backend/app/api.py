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

from fastapi import FastAPI, HTTPException, Query, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from . import auth, rbac, config, bi_sync_service, bi_scheduler, widget_tokens
from .config import CORES, DEFAULT_CORE, HOLIDAYS, PROMO_KALA_SOURCES, RAW_DIR, ROOT, DB_PATH
from .db import connect
from .jalali import (JALALI_MONTHS, JALALI_WEEKDAYS, days_in_jalali_month, format_jdate, gregorian_to_jalali,
                     jalali_to_gregorian, jalali_weekday, parse_jdate)
from . import returns as _returns
from . import xlsx as _xlsx
from .schema import LIMITATIONS


@asynccontextmanager
async def lifespan(app: FastAPI):
    rbac.cleanup_audit_logs(days=14)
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
import secrets as _secrets
import time as _time

_api_logger = _logging.getLogger("sr.api")


@app.middleware("http")
async def require_login(request: Request, call_next):
    path = request.url.path
    req_id = request.headers.get("x-request-id") or _secrets.token_hex(6)
    t0 = _time.perf_counter()
    if path.startswith("/api/"):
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


def _client_key(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def _audit_name(raw: str) -> str:
    """Attacker-controlled login name, safe for the audit log: control characters escaped, 64 chars at most."""
    return "".join(c if c.isprintable() else f"\\x{ord(c):02x}" for c in raw)[:64]


@app.post("/api/auth/login")
def login(body: LoginBody, request: Request, response: Response):
    if not auth.configured():
        raise HTTPException(503, "ورود پیکربندی نشده است")
    key = _client_key(request)
    pair = f"{key}|{_audit_name(body.username.strip().casefold())}"
    if limiter.blocked(key) or limiter.blocked(pair):
        raise HTTPException(429, "تلاش ناموفق زیاد بود؛ چند دقیقه بعد دوباره امتحان کنید")
    principal = rbac.authenticate(body.username, body.password)
    if principal is None:
        limiter.fail(key)
        limiter.fail(pair)
        rbac.audit(_audit_name(body.username), "login.failed", ip=key)
        time.sleep(0.4)
        raise HTTPException(401, "نام کاربری یا رمز عبور درست نیست")
    limiter.ok(pair)   # the per-address counter is never cleared by a success, so alternating with a valid login cannot reset it
    # One device per user: start_session ends the user's other sessions, so the previous device gets 401 on its next call.
    device = auth.device_of(request.headers.get("user-agent"))
    sid = rbac.start_session(principal.user, device, key)
    rbac.audit(principal.user, "login", ip=key, detail={"device": device})
    response.set_cookie(
        auth.COOKIE, auth.make_token(principal.user, version=principal.token_version, sid=sid),
        max_age=auth.SESSION_SECONDS, httponly=True, samesite="strict",
        secure=os.environ.get("SR_COOKIE_SECURE", "1") != "0", path="/")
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
        rbac.audit(user, "logout", ip=_client_key(request), detail={"device": auth.device_of(request.headers.get("user-agent"))})
    response.delete_cookie(auth.COOKIE, path="/")
    return {"ok": True}

def _expected_kg_months() -> list[str]:
    """Chunks the dashboard expects to have, from فروردین up to the current Jalali month.

    Computed from today's date instead of a fixed list, so a new month is expected the moment it starts; otherwise the
    dashboard reports "up to date" all year while the newest month is missing.
    """
    today = gregorian_to_jalali(date.today())
    return [f"sr_kg_{today[0]}{m:02d}" for m in range(1, today[1] + 1)]


EXPECTED_KG_MONTHS = _expected_kg_months()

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
from .query_helpers import _con, _core, DIMS, _dims, _range, BREAKDOWN_BY, SALES_ONLY, cache_key, cache_get, cache_set
from .carton_units import overview_cartons as _overview_cartons, grouped_cartons as _grouped_cartons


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
    finally:
        con.close()
    missing = [c for c in expected if c not in loaded]
    out = {"status": "ready" if not missing else "partial", "chunks_loaded": len(loaded),
           "last_data_date": f"{last // 10000}/{last // 100 % 100:02d}/{last % 100:02d}" if last else None}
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
def trigger_bi_sync():
    """Admin RBAC protected: triggers an immediate live sync from the BI Server."""
    p = rbac.require()
    if not p.is_admin:
        raise HTTPException(403, "دسترسی به همگام‌سازی مستقیم فقط برای مدیر مجاز است")
    started = bi_sync_service.trigger_sync_background()
    if not started:
        raise HTTPException(409, "همگام‌سازی مستقیم از سرور BI در حال حاضر در حال اجراست")
    return {"status": "started", "message": "همگام‌سازی مستقیم و تجمیع ۳گانه از سرور BI در پس‌زمینه آغاز شد"}


@app.get("/api/admin/bi-sync/status")
@app.get("/api/bi-sync/status")
def bi_sync_status():
    """Returns live BI sync progress, last successful sync timestamp, max invoice date, and total synced Rials/invoices."""
    status = bi_sync_service.read_status()
    if not rbac.require().is_admin:   # company-wide totals, history and raw errors are admin-only
        keep = ("state", "progress", "step", "total_steps", "message", "last_successful_sync", "max_invoice_date")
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
        qty_all, qty_net, sales_qty, return_qty, promo_qty = _overview_cartons(
            con, f"core=?{rng}{dim}", [name, *args, *dargs],
        )
    finally:
        con.close()
    res = {
        "core": core,
        **_metrics(row),
        "sum_qty": qty_all,
        "sum_qty_net": qty_net,
        "sales_qty": sales_qty,
        "return_qty": return_qty,
        "promo_qty": promo_qty,
    }
    cache_set(ck, res)
    return res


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
            f"SELECT year_month, {METRICS_SQL} "
            f"FROM fact_sales WHERE core=? AND year_month IS NOT NULL{rng}{dim} "
            "GROUP BY 1 ORDER BY 1", [*PROMO_KALA_SOURCES, name, *args, *dargs]).fetchall()
        cartons_by_month = _grouped_cartons(
            con, "year_month", f"core=? AND year_month IS NOT NULL{rng}{dim}", [name, *args, *dargs],
        )
    finally:
        con.close()
    out, prev = [], None
    for r in rows:
        m = _metrics(r[1:10])
        c_all, c_net, c_sales = cartons_by_month.get(r[0], (0.0, 0.0, 0.0))
        m["sum_qty"] = c_all
        m["sum_qty_net"] = c_net
        m["sales_qty"] = c_sales
        m["year_month"] = r[0]
        m["invoice_growth"] = (m["invoice_count"] / prev - 1) if prev else None
        prev = m["invoice_count"]
        out.append(m)
    cache_set(ck, out)
    return out


@app.get("/api/trend")
def trend(request: Request, core: str = DEFAULT_CORE, start: str | None = None, end: str | None = None):
    name = _core(core)
    rng, args = _range(start, end)
    dim, dargs = _dims(request)
    con = _con()
    try:
        rows = con.execute(
            f"""SELECT jdate_key, SUM(rial_vat), COUNT(DISTINCT customer_code), COALESCE(SUM(qty), 0)
                FROM fact_sales WHERE core=?{rng}{dim} GROUP BY 1 ORDER BY 1""", [name, *args, *dargs]).fetchall()
    finally:
        con.close()
    return [{"date": f"{k // 10000}/{k // 100 % 100:02d}/{k % 100:02d}", "sum_rial_vat": g or 0, "customers": c, "sum_qty": q or 0}
            for k, g, c, q in rows if k]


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
# Option lists narrowed by other selected filters: geography by branch and each other; sub group only by its main group.
NARROWED_BY = {**{k: ("branch", *(g for g in GEO_KEYS if g != k)) for k in GEO_KEYS},
               "office": ("branch",), "supervisor": ("branch",),
               "main_group": ("brand",), "sub_group": ("brand", "main_group"), "product": ("brand", "main_group", "sub_group")}


@app.get("/api/filters")
def filters(request: Request, core: str = DEFAULT_CORE):
    """Option lists. region/state/city are narrowed by the selected branch and by each other, and sub_group by the
    selected main_group (never by themselves)."""
    name = _core(core)
    scope, sargs = rbac.scope_clause()
    con = _con()
    try:
        branches_param = request.query_params.getlist("branch")
        principal = rbac.require()
        tehran_active = "شعبه تهران" in branches_param or (principal.scope_mode == "branch" and "شعبه تهران" in principal.branches)
        out = {}
        for key, col in DIMS.items():
            if key == "visitor":
                continue
            where, args = "", []
            # Personal purchases (خرید پرسنلی) are excluded from filter options
            where += f" AND (guild IS NULL OR guild <> '{PERSONNEL_GUILD}')"
            if tehran_active and key in TEHRAN_EXCLUDED_GEO:
                ex = TEHRAN_EXCLUDED_GEO[key]
                where += f" AND {col} NOT IN ({','.join('?' * len(ex))})"
                args += list(ex)
            if key in NARROWED_BY:
                for dep in NARROWED_BY[key]:
                    vals = [v for v in request.query_params.getlist(dep) if v]
                    if vals:
                        where += f" AND {DIMS[dep]} IN ({','.join('?' * len(vals))})"
                        args += vals
            # Districts sort by their numeric suffix (منطقه چهار تهران-4 -> 4), cities alphabetically, rest by usage.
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
                f"SELECT {col} FROM fact_sales WHERE core=? AND {col} IS NOT NULL{where}{scope} GROUP BY 1 ORDER BY {order} LIMIT 300",
                [name, *args, *sargs]).fetchall()]
        # Ensure municipal districts from region (if any) are also available in state options
        # while keeping city strictly free of districts
        if not out.get("state") or not any("منطقه" in str(x) for x in out.get("state", [])):
            districts = [r[0] for r in con.execute(
                f"SELECT region FROM fact_sales WHERE core=? AND region IS NOT NULL AND region LIKE '%منطقه%'{scope} GROUP BY 1 ORDER BY 1 LIMIT 300",
                [name, *sargs]).fetchall()]
            if districts:
                out["state"] = sorted(set(out.get("state", []) + districts), key=lambda x: str(x))
        if tehran_active and out.get("state"):
            ex_set = set(TEHRAN_EXCLUDED_GEO.get("state", ()))
            out["state"] = [s for s in out["state"] if s not in ex_set]
        months = [r[0] for r in con.execute(
            f"SELECT DISTINCT year_month FROM fact_sales WHERE core=? AND year_month IS NOT NULL{scope} ORDER BY 1",
            [name, *sargs]).fetchall()]
        # The current Jalali month is offered even before BI has any rows for it, so the month filter rolls over on its
        # own at the start of a month instead of waiting for the first sale to arrive.
        today = gregorian_to_jalali(date.today())
        current = f"{today[0]}{today[1]:02d}"
        if current not in months:
            months = sorted([*months, current])
        out["month"] = months
        mgr_vals = [v for v in request.query_params.getlist("manager") if v]
        mgr_where, mgr_args = "", []
        b_vals = [v for v in branches_param if v]
        if b_vals:
            mgr_where += f" AND branch IN ({','.join('?' * len(b_vals))})"
            mgr_args += b_vals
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


@app.get("/api/quantity-monthly")
def quantity_monthly(request: Request, core: str = DEFAULT_CORE, product: str | None = None,
                     main_group: str | None = None, sub_group: str | None = None):
    """Net quantity per month (sales minus returns, promotions excluded), optionally for one product or sub group."""
    name = _core(core)
    dim, dargs = _dims(request)  # all months stay visible: no start/end range here
    extra, eargs = "", []
    if product:
        extra, eargs = extra + " AND product_name=?", eargs + [product]
    if main_group:
        extra, eargs = extra + " AND main_group=?", eargs + [main_group]
    if sub_group:
        extra, eargs = extra + " AND sub_group=?", eargs + [sub_group]
    con = _con()
    try:
        rows = con.execute(
            f"""SELECT year_month, SUM(qty) FILTER (WHERE NOT is_promo), SUM(rial_vat) FILTER (WHERE NOT is_promo)
                FROM fact_sales
                WHERE core=? AND year_month IS NOT NULL{extra}{dim}
                GROUP BY 1 ORDER BY 1""",
            [name, *eargs, *dargs]).fetchall()
    finally:
        con.close()
    out = []
    for i, r in enumerate(rows):
        prev = out[-1]["net_qty"] if out else None
        q = r[1] or 0
        out.append({"month": r[0], "net_qty": q, "net_rial": r[2] or 0, "net_cartons": round(q, 1),
                    "change_percent": ((q - prev) / prev) if prev else None})
    return out


@app.get("/api/quantity-split")
def quantity_split(request: Request, core: str = DEFAULT_CORE, main_group: str | None = None, sub_group: str | None = None):
    """Monthly sales quantity (positive) and return quantity (negative), promotion rows excluded."""
    name = _core(core)
    dim, dargs = _dims(request)
    extra, eargs = "", []
    if main_group:
        extra, eargs = extra + " AND main_group=?", eargs + [main_group]
    if sub_group:
        extra, eargs = extra + " AND sub_group=?", eargs + [sub_group]
    con = _con()
    try:
        rows = con.execute(
            f"""SELECT year_month, SUM(qty) FILTER (WHERE NOT is_promo AND NOT is_return),
                       SUM(qty) FILTER (WHERE is_return)
                FROM fact_sales WHERE core=? AND year_month IS NOT NULL{extra}{dim}
                GROUP BY 1 ORDER BY 1""",
            [name, *eargs, *dargs]).fetchall()
    finally:
        con.close()
    return [{"month": r[0], "sales_qty": r[1] or 0, "return_qty": r[2] or 0} for r in rows]


@app.get("/api/quantity")
def quantity(request: Request, core: str = DEFAULT_CORE, start: str | None = None, end: str | None = None,
             limit: int = Query(20, ge=1, le=200)):
    """Net quantity per product: sales rows minus return rows, promotion rows excluded. `net_cartons` uses the
    unified unit_multiplier already applied to fact_sales.qty (ADR-01)."""
    name = _core(core)
    rng, args = _range(start, end)
    dim, dargs = _dims(request)
    con = _con()
    try:
        rows = con.execute(
            f"""SELECT product_name, SUM(qty) FILTER (WHERE NOT is_promo) AS net_qty,
                       SUM(rial_vat) FILTER (WHERE NOT is_promo) AS net_rial, COUNT(DISTINCT invoice_code) AS invoices
                FROM fact_sales
                WHERE core=? AND product_name IS NOT NULL{rng}{dim}
                GROUP BY 1 HAVING net_qty > 0 ORDER BY net_qty DESC LIMIT {limit}""",
            [name, *args, *dargs]).fetchall()
    finally:
        con.close()
    return [{"product": r[0], "net_qty": r[1], "net_rial": r[2], "invoices": r[3],
             "rial_per_unit": (r[2] / r[1]) if r[1] else 0,
             "per_carton": None, "net_cartons": round(r[1], 1) if r[1] else None}
            for r in rows]


@app.get("/api/pareto")
def pareto(request: Request, by: str = "customer", core: str = DEFAULT_CORE, start: str | None = None,
           end: str | None = None, threshold: float = Query(0.8, gt=0, le=1), limit: int = Query(200, ge=1, le=2000)):
    cols = {"customer": ("customer_code", "customer_name"), "product": ("product_code", "product_name"),
            "visitor": ("visitor_code", "visitor"), "branch": ("branch", "branch"), "day": ("jdate_key", "jdate_key")}
    if by not in cols:
        raise HTTPException(400, "بعد پارتو نامعتبر است")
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


def _jdate(key) -> str | None:
    return f"{key // 10000}/{key // 100 % 100:02d}/{key % 100:02d}" if key else None


@app.get("/api/visitors")
def visitors(request: Request, core: str = DEFAULT_CORE, start: str | None = None, end: str | None = None):
    name = _core(core)
    rng, args = _range(start, end)
    dim, dargs = _dims(request)
    con = _con()
    try:
        rows = con.execute(
            f"""SELECT visitor_code, MODE(visitor), COUNT(DISTINCT branch), {METRICS_SQL},
                       COALESCE(SUM(rial_vat) FILTER (WHERE {VISITOR_SALES}), 0), MAX(jdate_key),
                       COALESCE(SUM(rial_vat) FILTER (WHERE guild = '{PERSONNEL_GUILD}'), 0)
                FROM fact_sales WHERE core=? AND visitor_code IS NOT NULL{rng}{dim}
                GROUP BY 1 ORDER BY SUM(rial_vat) DESC""",
            [*PROMO_KALA_SOURCES, name, *args, *dargs]).fetchall()
        per_personnel = con.execute(
            f"""SELECT visitor_code, COALESCE(SUM(rial_vat) FILTER (WHERE guild = '{PERSONNEL_GUILD}'), 0)
                FROM fact_sales WHERE core=? AND visitor_code IS NOT NULL{rng}{dim} GROUP BY 1 HAVING SUM(rial_vat) > 0""",
            [name, *args, *dargs]).fetchall()
        regular_codes = {r[0] for r in con.execute(
            f"""SELECT DISTINCT visitor_code FROM fact_sales
                WHERE core=? AND visitor_code IS NOT NULL AND {VISITOR_SALES}{rng}{dim}""",
            [name, *args, *dargs]).fetchall()}
        personnel_only = [r for r in per_personnel if r[0] not in regular_codes]
        personnel_visitors = len(personnel_only)
        personnel_rial = sum(r[1] for r in personnel_only)
    finally:
        con.close()
    total_sales = sum(r[12] for r in rows if r[12] > 0)
    out = []
    for rank, r in enumerate(rows, 1):
        if r[0] not in regular_codes:   # personnel-only visitors: counted and summed, never ranked
            personnel_visitors += 0
            continue
        m = _metrics(r[3:12])
        sales_only = r[12]
        m.update(rank=len(out) + 1, code=r[0], name=r[1], branch_count=r[2], sales_rial=sales_only,
                 share=(sales_only / total_sales) if total_sales and sales_only > 0 else 0,
                 return_percent=(-m["returns_rial"] / sales_only) if sales_only and m["returns_rial"] else 0,
                 discount_percent=(m["promison_rial"] / sales_only) if sales_only else 0,
                 last_sale=_jdate(r[13]))
        out.append(m)
    return {"visitors": out, "personnel_visitors": personnel_visitors, "personnel_rial": personnel_rial}


@app.get("/api/visitor/{code}")
def visitor_profile(code: str, request: Request, core: str = DEFAULT_CORE, start: str | None = None,
                    end: str | None = None):
    name = _core(core)
    rng, args = _range(start, end)
    dim, dargs = _dims(request)
    scope, sargs = rbac.scope_clause()
    con = _con()
    try:
        # Resolve visitor_code if code is passed as visitor name or code
        vrow = con.execute(
            f"SELECT visitor_code FROM fact_sales WHERE core=? AND (visitor_code=? OR visitor=?){scope} "
            f"AND visitor_code IS NOT NULL GROUP BY 1 ORDER BY COUNT(*) DESC LIMIT 1",
            [name, code, code, *sargs]
        ).fetchone()
        if not vrow or vrow[0] is None:
            raise HTTPException(404, "ویزیتور یافت نشد")
        code = str(vrow[0])
        base = f"core=? AND visitor_code=?{rng}{dim}"
        bargs = [name, code, *args, *dargs]
        names = [r[0] for r in con.execute(
            f"SELECT visitor FROM fact_sales WHERE core=? AND visitor_code=? AND visitor IS NOT NULL{scope} "
            "GROUP BY 1 ORDER BY COUNT(*) DESC", [name, code, *sargs]).fetchall()]
        if not con.execute(f"SELECT COUNT(*) FROM fact_sales WHERE core=? AND visitor_code=?{scope}",
                           [name, code, *sargs]).fetchone()[0]:
            raise HTTPException(404, "ویزیتور یافت نشد")
        all_branches = [r[0] for r in con.execute(
            f"SELECT branch FROM fact_sales WHERE core=? AND visitor_code=? AND branch IS NOT NULL{scope} "
            "GROUP BY 1 ORDER BY COUNT(*) DESC", [name, code, *sargs]).fetchall()]
        row = con.execute(
            f"""SELECT {METRICS_SQL},
                       COALESCE(SUM(rial_vat) FILTER (WHERE {VISITOR_SALES}), 0),
                       COUNT(DISTINCT invoice_code) FILTER (WHERE {VISITOR_SALES}),
                       COUNT(DISTINCT customer_code) FILTER (WHERE {VISITOR_SALES}),
                       COUNT(DISTINCT jdate_key) FILTER (WHERE {VISITOR_SALES}),
                       MIN(jdate_key) FILTER (WHERE {VISITOR_SALES}), MAX(jdate_key) FILTER (WHERE {VISITOR_SALES}),
                       COUNT(*) FILTER (WHERE {VISITOR_SALES} AND invoice_code IS NOT NULL)
                FROM fact_sales WHERE {base}""", [*PROMO_KALA_SOURCES, *bargs]).fetchone()
        peers = con.execute(
            f"""SELECT visitor_code, SUM(rial_vat) FROM fact_sales
                WHERE core=? AND {VISITOR_SALES} AND visitor_code IS NOT NULL{rng}{dim} GROUP BY 1""",
            [name, *args, *dargs]).fetchall()
        months = con.execute(
            f"""SELECT year_month, SUM(rial_vat), COUNT(DISTINCT invoice_code), COUNT(DISTINCT customer_code), COALESCE(SUM(qty), 0)
                FROM fact_sales WHERE core=? AND visitor_code=? AND {VISITOR_SALES} AND year_month IS NOT NULL{dim}
                GROUP BY 1 ORDER BY 1""", [name, code, *dargs]).fetchall()
        days = con.execute(
            f"""SELECT jdate_key, SUM(rial_vat), COUNT(DISTINCT customer_code), COALESCE(SUM(qty), 0) FROM fact_sales
                WHERE {base} AND {VISITOR_SALES} AND jdate_key IS NOT NULL GROUP BY 1 ORDER BY 1""", bargs).fetchall()
        splits = {}
        for key, col in (("branches", "branch"), ("brands", "brand"), ("grades", "grade"), ("sales_types", "sales_type")):
            splits[key] = [{"name": n, "sales_rial": v} for n, v in con.execute(
                f"""SELECT {col}, SUM(rial_vat) FROM fact_sales WHERE {base} AND {VISITOR_SALES} AND {col} IS NOT NULL
                    GROUP BY 1 HAVING SUM(rial_vat) > 0 ORDER BY 2 DESC LIMIT 30""", bargs).fetchall()]
        products = con.execute(
            f"""SELECT product_name, SUM(rial_vat), SUM(qty) FROM fact_sales
                WHERE {base} AND {VISITOR_SALES} AND product_name IS NOT NULL
                GROUP BY 1 HAVING SUM(rial_vat) > 0 ORDER BY 2 DESC LIMIT 15""", bargs).fetchall()
        customers = con.execute(
            f"""SELECT customer_code, ANY_VALUE(customer_name), SUM(rial_vat), COUNT(DISTINCT invoice_code)
                FROM fact_sales WHERE {base} AND {VISITOR_SALES} AND customer_code IS NOT NULL
                GROUP BY 1 HAVING SUM(rial_vat) > 0 ORDER BY 3 DESC LIMIT 20""", bargs).fetchall()
        dispatch_returns = _returns.visitor_returns(con, name, code, start, end, request.query_params.get("reason") or None)
    finally:
        con.close()
    m = _metrics(row[:9])
    sales, invoices, buyers, active_days, first, last, lines = row[9:]
    positives = [v for _, v in peers if v and v > 0]
    mine = next((v for c, v in peers if c == code), 0) or 0
    total_sales = sum(positives)
    m.update(
        code=code, name=names[0] if names else None, names=names, all_branches=all_branches,
        sales_rial=sales, sales_invoices=invoices, buying_customers=buyers, active_days=active_days,
        sales_lines=lines, avg_lines_per_invoice=(lines / invoices) if invoices else None,
        first_sale=_jdate(first), last_sale=_jdate(last),
        avg_invoice_rial=(sales / invoices) if invoices else None,
        avg_customer_rial=(sales / buyers) if buyers else None,
        avg_active_day_rial=(sales / active_days) if active_days else None,
        return_percent=(-m["returns_rial"] / sales) if sales and m["returns_rial"] else 0,
        discount_percent=(m["promison_rial"] / sales) if sales else 0,
        rank=(1 + sum(1 for v in positives if v > mine)) if mine > 0 else None, visitor_count=len(positives),
        share=(mine / total_sales) if total_sales and mine > 0 else 0,
        months=[{"year_month": ym, "sales_rial": s or 0, "invoices": i, "customers": c, "sum_qty": q or 0} for ym, s, i, c, q in months],
        days=[{"date": _jdate(k), "sales_rial": s or 0, "customers": c, "sum_qty": q or 0} for k, s, c, q in days],
        products=[{"name": n, "sales_rial": s, "qty": q} for n, s, q in products],
        customers=[{"code": c, "name": n, "sales_rial": s, "invoices": i} for c, n, s, i in customers],
        dispatch_returns=dispatch_returns,
        **splits)
    return m


GROWTH_KINDS = {"month": 1, "season": 3, "half": 6}
GROWTH_FIELDS = ("sum_rial_vat", "net_rial", "sales_rial", "invoice_count", "active_customers", "sum_qty", "sum_qty_net")
SEASONS = ("بهار", "تابستان", "پاییز", "زمستان")


def _span_metrics(con, name, dim, dargs, s, e) -> dict:
    row = con.execute(
        f"""SELECT {METRICS_SQL},
                   COALESCE(SUM(rial_vat) FILTER (WHERE {SALES_ONLY}), 0),
                   COUNT(DISTINCT jdate_key) FILTER (WHERE {SALES_ONLY})
            FROM fact_sales WHERE core=? AND jdate_key>=? AND jdate_key<=?{dim}""",
        [*PROMO_KALA_SOURCES, name, s, e, *dargs]).fetchone()
    c_all, c_net, _, _, _ = _overview_cartons(
        con, f"core=? AND jdate_key>=? AND jdate_key<=?{dim}", [name, s, e, *dargs],
    )
    m = _metrics(row[:9])
    m.update(sales_rial=row[9], sales_days=row[10], sum_qty=c_all, sum_qty_net=c_net)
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
    return {"kind": kind, "last_date": _jdate(last), "periods": periods}


PROFILE_BY = {"branch": "branch", "brand": "brand", "group": "group_name", "product": "product_name"}
PROFILE_SPLITS = {"branch": "branch", "brand": "brand", "group": "group_name", "grade": "grade",
                  "region": "region"}


@app.get("/api/profile/{by}/{key:path}")
def dimension_profile(by: str, key: str, request: Request, core: str = DEFAULT_CORE, start: str | None = None,
                      end: str | None = None):
    """Performance profile of one branch / brand / line / product (the dimension itself is never filtered twice)."""
    if by not in PROFILE_BY:
        raise HTTPException(400, "بعد گزارش نامعتبر است")
    col = PROFILE_BY[by]
    name = _core(core)
    rng, args = _range(start, end)
    dim, dargs = _dims(request, skip=(by,))
    base = f"core=? AND {col}=?{rng}{dim}"
    bargs = [name, key, *args, *dargs]
    scope, sargs = rbac.scope_clause()
    con = _con()
    try:
        if not con.execute(f"SELECT COUNT(*) FROM fact_sales WHERE core=? AND {col}=?{scope}",
                           [name, key, *sargs]).fetchone()[0]:
            raise HTTPException(404, "مورد یافت نشد")
        last = con.execute(f"SELECT MAX(jdate_key) FROM fact_sales WHERE core=?{scope}", [name, *sargs]).fetchone()[0]
        row = con.execute(
            f"""SELECT {METRICS_SQL},
                       COALESCE(SUM(rial_vat) FILTER (WHERE {SALES_ONLY}), 0),
                       COUNT(DISTINCT invoice_code) FILTER (WHERE {SALES_ONLY}),
                       COUNT(DISTINCT customer_code) FILTER (WHERE {SALES_ONLY}),
                       COUNT(DISTINCT jdate_key) FILTER (WHERE {SALES_ONLY}),
                       MIN(jdate_key) FILTER (WHERE {SALES_ONLY}), MAX(jdate_key) FILTER (WHERE {SALES_ONLY}),
                       COUNT(*) FILTER (WHERE {SALES_ONLY} AND invoice_code IS NOT NULL),
                       COALESCE(SUM(qty) FILTER (WHERE {SALES_ONLY}), 0)
                FROM fact_sales WHERE {base}""", [*PROMO_KALA_SOURCES, *bargs]).fetchone()
        total_sales, total_cartons = con.execute(
            f"SELECT COALESCE(SUM(rial_vat), 0), COALESCE(SUM(qty), 0) FROM fact_sales WHERE core=? AND {SALES_ONLY}{rng}{dim}",
            [name, *args, *dargs]).fetchone()
        months = con.execute(
            f"""SELECT year_month, {METRICS_SQL}, COALESCE(SUM(rial_vat) FILTER (WHERE {SALES_ONLY}), 0),
                       COALESCE(SUM(qty) FILTER (WHERE {SALES_ONLY}), 0)
                FROM fact_sales WHERE core=? AND {col}=? AND year_month IS NOT NULL{dim} GROUP BY 1 ORDER BY 1""",
            [*PROMO_KALA_SOURCES, name, key, *dargs]).fetchall()
        days = con.execute(
            f"""SELECT jdate_key, SUM(rial_vat), COUNT(DISTINCT customer_code), COALESCE(SUM(qty), 0) FROM fact_sales
                WHERE {base} AND {SALES_ONLY} AND jdate_key IS NOT NULL GROUP BY 1 ORDER BY 1""", bargs).fetchall()
        splits = {}
        for sk, scol in PROFILE_SPLITS.items():
            if sk == by:
                continue
            splits[sk] = [{"name": n, "sales_rial": v, "sum_qty": q or 0} for n, v, q in con.execute(
                f"""SELECT {scol}, SUM(rial_vat), COALESCE(SUM(qty), 0) FROM fact_sales WHERE {base} AND {SALES_ONLY} AND {scol} IS NOT NULL
                    GROUP BY 1 HAVING SUM(rial_vat) > 0 ORDER BY 2 DESC LIMIT 30""", bargs).fetchall()]
        products = [] if by == "product" else con.execute(
            f"""SELECT product_name, SUM(rial_vat), SUM(qty) FROM fact_sales
                WHERE {base} AND {SALES_ONLY} AND product_name IS NOT NULL
                GROUP BY 1 HAVING SUM(rial_vat) > 0 ORDER BY 2 DESC LIMIT 15""", bargs).fetchall()
        customers = con.execute(
            f"""SELECT customer_code, ANY_VALUE(customer_name), SUM(rial_vat), COUNT(DISTINCT invoice_code), COALESCE(SUM(qty), 0)
                FROM fact_sales WHERE {base} AND {SALES_ONLY} AND customer_code IS NOT NULL
                GROUP BY 1 HAVING SUM(rial_vat) > 0 ORDER BY 3 DESC LIMIT 20""", bargs).fetchall()
        visitors = con.execute(
            f"""SELECT visitor_code, MODE(visitor), SUM(rial_vat), COUNT(DISTINCT customer_code), COALESCE(SUM(qty), 0)
                FROM fact_sales WHERE {base} AND {SALES_ONLY} AND visitor_code IS NOT NULL
                GROUP BY 1 HAVING SUM(rial_vat) > 0 ORDER BY 3 DESC LIMIT 15""", bargs).fetchall()
    finally:
        con.close()
    m = _metrics(row[:9])
    sales, invoices, buyers, active_days, first, last_sale, lines, sales_cartons = row[9:]
    month_end = lambda ym: int(ym) * 100 + days_in_jalali_month(int(ym) // 100, int(ym) % 100)
    m.update(
        by=by, key=key, sales_rial=sales, sales_cartons=sales_cartons, sales_invoices=invoices, buying_customers=buyers, active_days=active_days,
        sales_lines=lines, avg_lines_per_invoice=(lines / invoices) if invoices else None,
        first_sale=_jdate(first), last_sale=_jdate(last_sale), core_last_date=_jdate(last),
        share=(sales / total_sales) if total_sales > 0 and sales > 0 else 0,
        carton_share=(sales_cartons / total_cartons) if total_cartons > 0 and sales_cartons > 0 else 0,
        avg_invoice_rial=(sales / invoices) if invoices else None,
        avg_invoice_cartons=(sales_cartons / invoices) if invoices else None,
        avg_customer_rial=(sales / buyers) if buyers else None,
        avg_customer_cartons=(sales_cartons / buyers) if buyers else None,
        return_percent=(-m["returns_rial"] / sales) if sales and m["returns_rial"] else 0,
        discount_percent=(m["promison_rial"] / sales) if sales else 0,
        months=[{**_metrics(r[1:10]), "year_month": r[0], "sales_rial": r[10], "sales_cartons": r[11] or 0, "complete": month_end(r[0]) <= (last or 0)}
                for r in months],
        days=[{"date": _jdate(k), "sales_rial": s or 0, "customers": c, "sum_qty": q or 0} for k, s, c, q in days],
        products=[{"name": n, "sales_rial": s, "qty": q} for n, s, q in products],
        customers=[{"code": c, "name": n, "sales_rial": s, "invoices": i, "sum_qty": q or 0} for c, n, s, i, q in customers],
        visitors=[{"code": c, "name": n, "sales_rial": s, "customers": u, "sum_qty": q or 0} for c, n, s, u, q in visitors],
        **{f"split_{k}": v for k, v in splits.items()})
    return m


@app.get("/api/customer/{code}")
def customer_profile(code: str, request: Request, core: str = DEFAULT_CORE):
    name = _core(core)
    scope, sargs = rbac.scope_clause()
    con = _con()
    try:
        head = con.execute(
            f"""SELECT ANY_VALUE(customer_name), ANY_VALUE(branch), ANY_VALUE(sales_point_name), ANY_VALUE(grade),
                      ANY_VALUE(visitor), ANY_VALUE(region), ANY_VALUE(city_name), MAX(jdate_key)
               FROM fact_sales WHERE core=? AND customer_code=?{scope}""", [name, code, *sargs]).fetchone()
        if head is None or head[0] is None and head[7] is None:
            raise HTTPException(404, "مشتری یافت نشد")
        months = con.execute(
            f"""SELECT year_month, SUM(rial_vat) FILTER (WHERE {SALES_ONLY}), COUNT(DISTINCT invoice_code),
                       COALESCE(SUM(total_discount),0)+COALESCE(SUM(discount),0)
                FROM fact_sales WHERE core=? AND customer_code=? AND year_month IS NOT NULL{scope}
                GROUP BY 1 ORDER BY 1""", [name, code, *sargs]).fetchall()
        products = con.execute(
            f"""SELECT product_name, SUM(rial_vat), SUM(qty) FROM fact_sales
                WHERE core=? AND customer_code=? AND {SALES_ONLY}{scope} GROUP BY 1 ORDER BY 2 DESC LIMIT 15""",
            [name, code, *sargs]).fetchall()
        brands = con.execute(
            f"""SELECT brand, SUM(rial_vat) FROM fact_sales WHERE core=? AND customer_code=? AND {SALES_ONLY}
                AND brand IS NOT NULL{scope} GROUP BY 1 ORDER BY 2 DESC""", [name, code, *sargs]).fetchall()
        dispatch_returns = _returns.customer_returns(con, name, code, reason=request.query_params.get("reason") or None)
    finally:
        con.close()
    last = head[7]
    return {
        "code": code, "name": head[0], "branch": head[1], "sales_point": head[2], "grade": head[3], "visitor": head[4],
        "region": head[5], "city": head[6],
        "last_purchase": f"{last // 10000}/{last // 100 % 100:02d}/{last % 100:02d}" if last else None,
        "months": [{"year_month": m, "sales_rial": s or 0, "invoices": i, "discount_rial": d} for m, s, i, d in months],
        "products": [{"name": n, "sales_rial": s, "qty": q} for n, s, q in products],
        "brands": [{"name": n, "sales_rial": s} for n, s in brands],
        "dispatch_returns": dispatch_returns,
    }


def _format_month_label(ym: str | None) -> str:
    if ym and len(ym) == 6 and ym.isdigit():
        m_idx = int(ym[4:6]) - 1
        y = ym[:4]
        if 0 <= m_idx < len(JALALI_MONTHS):
            return f"{JALALI_MONTHS[m_idx]} {y}"
    return ym or ""


def _dim_customer_scope() -> tuple[str, list]:
    """Return RBAC scope SQL fragment and params for dim_customer aliased as `d`."""
    p = rbac.require()
    if p.is_admin or p.scope_mode == "all":
        return "", []
    if p.scope_mode == "branch" and p.branches:
        return f" AND d.branch IN ({','.join('?' * len(p.branches))})", list(p.branches)
    if p.scope_mode == "office" and p.offices:
        brs = sorted({o.split("|", 1)[0] for o in p.offices if "|" in o})
        if brs:
            return f" AND d.branch IN ({','.join('?' * len(brs))})", brs
        return " AND 1=0", []
    return " AND 1=0", []


def _dim_customer_filters(
    branch: str | None = None,
    office: str | None = None,
    region: str | None = None,
    state: str | None = None,
    city: str | None = None,
    status: str | None = None,
    grade: str | None = None,
    sales_line: str | None = None,
) -> tuple[list[str], list]:
    """Build WHERE clauses and bound parameters for `dim_customer d`."""
    where: list[str] = ["1=1"]
    params: list = []
    if branch:
        where.append("d.branch = ?")
        params.append(branch)
    if office:
        where.append("d.account_class = ?")
        params.append(office)
    if state:
        where.append("d.region = ?")
        params.append(state)
    elif region:
        where.append("(d.region = ? OR d.region LIKE ? OR d.region LIKE ?)")
        params.extend([region, f"% {region}-%", f"%-{region}"])
    if city:
        where.append("d.region = ?")
        params.append(city)
    if status:
        where.append("d.status = ?")
        params.append(status)
    if grade:
        where.append("d.grade = ?")
        params.append(grade)
    if sales_line:
        where.append("d.sales_line LIKE ?")
        params.append(f"%{sales_line}%")
    return where, params


@app.get("/api/customer_status/summary")
def customer_status_summary(
    request: Request,
    core: str = DEFAULT_CORE,
    month: str | None = None,
    branch: str | None = None,
    office: str | None = None,
    region: str | None = None,
    state: str | None = None,
    city: str | None = None,
    status: str | None = None,
    grade: str | None = None,
    sales_line: str | None = None,
    buying_status: str | None = None,
):
    name = _core(core)
    ck = cache_key("customer_status_summary", request, core)
    if (cached := cache_get(ck)) is not None:
        return cached
    scope, sargs = rbac.scope_clause()
    cust_scope, cust_sargs = rbac.customer_scope_clause("d")
    con = _con()
    try:
        has_table = con.execute("SELECT 1 FROM information_schema.tables WHERE table_name='dim_customer'").fetchone()
        if not has_table:
            return {"available": False, "reason": "جدول اطلاعات مشتریان هنوز بارگذاری نشده است."}

        # Available months from fact_sales
        months_rows = con.execute(
            f"SELECT DISTINCT year_month FROM fact_sales WHERE core=? AND year_month IS NOT NULL{scope} ORDER BY year_month ASC",
            [name, *sargs]
        ).fetchall()
        all_months = [r[0] for r in months_rows if r[0]]

        target_month = month if (month and month in all_months) else (all_months[-1] if all_months else None)
        earlier = [m for m in all_months if m < target_month] if target_month else []
        prev_month = earlier[-1] if earlier else None

        dim_where, dim_params = _dim_customer_filters(
            branch=branch, office=office, region=region, state=state, city=city,
            status=status, grade=grade, sales_line=sales_line,
        )
        dim_where_sql = " AND ".join(dim_where)
        where = list(dim_where)
        kpi_dim_params = list(dim_params)

        if buying_status == "bought":
            where.append("s.bought_in_month IS TRUE")
        elif buying_status == "added":
            where.append("s.first_month = ?")
            kpi_dim_params.append(target_month or "")
        elif buying_status == "churned":
            where.append("s.bought_in_prev IS TRUE AND COALESCE(s.bought_in_month, false) IS FALSE")
        elif buying_status == "never_bought":
            where.append("s.customer_code IS NULL")
        elif buying_status == "dormant_active":
            where.append("d.status = 'فعال' AND COALESCE(s.bought_in_month, false) IS FALSE")

        where_sql = " AND ".join(where)

        t_m = target_month or ""
        p_m = prev_month or ""
        sales_cte = f"""
            WITH sales_summary AS (
                SELECT customer_code,
                       SUM(CASE WHEN year_month = ? THEN rial_vat ELSE 0 END) as month_sales,
                       COUNT(DISTINCT CASE WHEN year_month = ? THEN invoice_code ELSE NULL END) as month_invoices,
                       SUM(rial_vat) as total_sales,
                       COUNT(DISTINCT invoice_code) as total_invoices,
                       MIN(year_month) as first_month,
                       MAX(year_month) as last_month,
                       BOOL_OR(year_month = ?) as bought_in_month,
                       BOOL_OR(year_month = ?) as bought_in_prev
                FROM fact_sales WHERE core=? AND {SALES_ONLY}{scope}
                GROUP BY customer_code
            )
        """
        cte_params = [t_m, t_m, t_m, p_m, name, *sargs]

        kpi_row = con.execute(f"""
            {sales_cte}
            SELECT
                COUNT(*) as total_customers,
                COUNT(CASE WHEN d.status = 'فعال' THEN 1 END) as active_db,
                COUNT(CASE WHEN d.status = 'ثبت موقت' THEN 1 END) as temp_registered,
                COUNT(CASE WHEN d.status LIKE '%ویرایش%' OR d.status LIKE '%ويرايش%' THEN 1 END) as editing_db,
                COUNT(CASE WHEN d.status IN ('غیرفعال', 'غيرفعال') THEN 1 END) as inactive_db,
                COUNT(CASE WHEN s.bought_in_month THEN 1 END) as buyers_month,
                COUNT(CASE WHEN s.first_month = ? THEN 1 END) as added_month,
                COUNT(CASE WHEN s.bought_in_prev AND NOT COALESCE(s.bought_in_month, false) THEN 1 END) as churned_month,
                COUNT(CASE WHEN d.status = 'فعال' AND NOT COALESCE(s.bought_in_month, false) THEN 1 END) as dormant_active,
                COUNT(CASE WHEN s.customer_code IS NOT NULL THEN 1 END) as total_buyers_all_time,
                COALESCE(SUM(s.month_sales), 0) as month_sales,
                COALESCE(SUM(s.month_invoices), 0) as month_invoices,
                COALESCE(SUM(s.total_sales), 0) as total_sales_all_time
            FROM dim_customer d
            LEFT JOIN sales_summary s ON d.customer_code = s.customer_code
            WHERE {where_sql}{cust_scope}
        """, [*cte_params, t_m, *kpi_dim_params, *cust_sargs]).fetchone()

        (tot, act, temp, edit, inact, buy_m, add_m, churn_m, dorm_act, buy_all,
         sales_m, invs_m, sales_all) = kpi_row

        active_pct = (act / tot * 100.0) if tot else 0.0
        temp_pct = (temp / tot * 100.0) if tot else 0.0
        editing_pct = (edit / tot * 100.0) if tot else 0.0
        inactive_pct = (inact / tot * 100.0) if tot else 0.0
        coverage_pct = (buy_m / act * 100.0) if act else 0.0
        total_db_coverage_pct = (buy_m / tot * 100.0) if tot else 0.0
        year_coverage_pct = (buy_all / act * 100.0) if act else 0.0
        dormant_active_pct = (dorm_act / act * 100.0) if act else 0.0
        never_bought = max(0, tot - buy_all)
        never_bought_pct = (never_bought / tot * 100.0) if tot else 0.0
        avg_sales_per_buyer = (sales_m / buy_m) if buy_m else 0.0
        avg_invoices_per_buyer = (invs_m / buy_m) if buy_m else 0.0
        added_pct = (add_m / buy_m * 100.0) if buy_m else 0.0
        churn_pct = (churn_m / (churn_m + buy_m) * 100.0) if (churn_m + buy_m) else 0.0

        by_status = con.execute(f"""
            SELECT d.status, COUNT(*) as cnt
            FROM dim_customer d
            WHERE d.status IS NOT NULL AND d.status != '' AND ({dim_where_sql}){cust_scope}
            GROUP BY 1 ORDER BY 2 DESC
        """, [*dim_params, *cust_sargs]).fetchall()

        by_branch = con.execute(f"""
            {sales_cte}
            SELECT
                d.branch,
                COUNT(*) as total_customers,
                COUNT(CASE WHEN d.status = 'فعال' THEN 1 END) as active_customers,
                COUNT(CASE WHEN d.status = 'ثبت موقت' THEN 1 END) as temp_customers,
                COUNT(CASE WHEN d.status IN ('غیرفعال', 'غيرفعال') THEN 1 END) as inactive_customers,
                COUNT(CASE WHEN s.bought_in_month THEN 1 END) as buying_customers,
                COUNT(CASE WHEN s.first_month = ? THEN 1 END) as added_customers,
                COUNT(CASE WHEN s.bought_in_prev AND NOT COALESCE(s.bought_in_month, false) THEN 1 END) as churned_customers,
                COALESCE(SUM(s.month_sales), 0) as branch_sales
            FROM dim_customer d
            LEFT JOIN sales_summary s ON d.customer_code = s.customer_code
            WHERE d.branch IS NOT NULL AND d.branch != '' AND ({dim_where_sql}){cust_scope}
            GROUP BY 1 ORDER BY total_customers DESC LIMIT 15
        """, [*cte_params, t_m, *dim_params, *cust_sargs]).fetchall()

        by_grade = con.execute(f"""
            {sales_cte}
            SELECT
                COALESCE(NULLIF(d.grade, ''), 'بدون گرید') as gr,
                COUNT(*) as total_customers,
                COUNT(CASE WHEN s.bought_in_month THEN 1 END) as buying_customers
            FROM dim_customer d
            LEFT JOIN sales_summary s ON d.customer_code = s.customer_code
            WHERE ({dim_where_sql}){cust_scope}
            GROUP BY 1 ORDER BY 2 DESC
        """, [*cte_params, *dim_params, *cust_sargs]).fetchall()

        by_line = con.execute(f"""
            {sales_cte}
            SELECT
                d.sales_line,
                COUNT(*) as total_customers,
                COUNT(CASE WHEN s.bought_in_month THEN 1 END) as buying_customers
            FROM dim_customer d
            LEFT JOIN sales_summary s ON d.customer_code = s.customer_code
            WHERE d.sales_line IS NOT NULL AND d.sales_line != '' AND ({dim_where_sql}){cust_scope}
            GROUP BY 1 ORDER BY 2 DESC LIMIT 10
        """, [*cte_params, *dim_params, *cust_sargs]).fetchall()

        by_guild = con.execute(f"""
            SELECT
                COALESCE(NULLIF(d.guild, ''), 'نامشخص') as g,
                COUNT(*) as total_customers
            FROM dim_customer d
            WHERE ({dim_where_sql}){cust_scope}
            GROUP BY 1 ORDER BY 2 DESC LIMIT 10
        """, [*dim_params, *cust_sargs]).fetchall()

        # Monthly flow (single-query aggregation across all months)
        has_dim_filter = bool(dim_params or cust_sargs)
        flow_dim_filter = (
            f" AND customer_code IN (SELECT customer_code FROM dim_customer d WHERE ({dim_where_sql}){cust_scope})"
            if has_dim_filter else ""
        )
        flow_dim_params = [*dim_params, *cust_sargs] if has_dim_filter else []
        flow_rows = con.execute(f"""
            WITH all_m AS (
                SELECT year_month AS m,
                       LAG(year_month) OVER (ORDER BY year_month) AS prev_m
                FROM (
                    SELECT DISTINCT year_month
                    FROM fact_sales
                    WHERE core=? AND year_month IS NOT NULL{scope}
                )
            ),
            cust_months AS (
                SELECT DISTINCT customer_code, year_month
                FROM fact_sales
                WHERE core=? AND year_month IS NOT NULL AND {SALES_ONLY}{scope}{flow_dim_filter}
            ),
            cust_first AS (
                SELECT customer_code, MIN(year_month) AS first_m
                FROM cust_months
                GROUP BY customer_code
            ),
            buyers_added AS (
                SELECT cm.year_month AS m,
                       COUNT(*) AS buyers,
                       COUNT(*) FILTER (WHERE cf.first_m = cm.year_month) AS added
                FROM cust_months cm
                JOIN cust_first cf ON cf.customer_code = cm.customer_code
                GROUP BY cm.year_month
            ),
            churned AS (
                SELECT am.m,
                       COUNT(*) AS churned
                FROM all_m am
                JOIN cust_months prev_cm ON prev_cm.year_month = am.prev_m
                LEFT JOIN cust_months cur_cm ON cur_cm.year_month = am.m AND cur_cm.customer_code = prev_cm.customer_code
                WHERE am.prev_m IS NOT NULL AND cur_cm.customer_code IS NULL
                GROUP BY am.m
            )
            SELECT am.m,
                   COALESCE(ba.buyers, 0) AS buyers,
                   COALESCE(ba.added, 0) AS added,
                   COALESCE(ch.churned, 0) AS churned
            FROM all_m am
            LEFT JOIN buyers_added ba ON ba.m = am.m
            LEFT JOIN churned ch ON ch.m = am.m
            ORDER BY am.m ASC
        """, [name, *sargs, name, *sargs, *flow_dim_params]).fetchall()
        monthly_flow = [
            {
                "month": m,
                "label": _format_month_label(m),
                "buyers": b_cnt,
                "added": a_cnt,
                "churned": c_cnt,
            }
            for m, b_cnt, a_cnt, c_cnt in flow_rows
        ]

        branches = [r[0] for r in con.execute(f"SELECT DISTINCT branch FROM dim_customer d WHERE d.branch IS NOT NULL AND d.branch != ''{cust_scope} ORDER BY 1", cust_sargs).fetchall()]
        statuses = [r[0] for r in con.execute("SELECT DISTINCT status FROM dim_customer WHERE status IS NOT NULL AND status != '' ORDER BY 1").fetchall()]
        grades = [r[0] for r in con.execute("SELECT DISTINCT grade FROM dim_customer WHERE grade IS NOT NULL AND grade != '' ORDER BY 1").fetchall()]
        sales_lines = [r[0] for r in con.execute("SELECT DISTINCT sales_line FROM dim_customer WHERE sales_line IS NOT NULL AND sales_line != '' ORDER BY 1").fetchall()]

    finally:
        con.close()

    res = {
        "available": True,
        "target_month": target_month,
        "target_month_label": _format_month_label(target_month) if target_month else "",
        "prev_month": prev_month,
        "prev_month_label": _format_month_label(prev_month) if prev_month else "",
        "kpis": {
            "total_customers": tot,
            "active_db": act,
            "temp_registered": temp,
            "editing_db": edit,
            "inactive_db": inact,
            "active_pct": round(active_pct, 1),
            "temp_pct": round(temp_pct, 1),
            "editing_pct": round(editing_pct, 2),
            "inactive_pct": round(inactive_pct, 1),
            "buying_customers": buy_m,
            "added_customers": add_m,
            "churned_customers": churn_m,
            "dormant_active": dorm_act,
            "total_buyers_all_time": buy_all,
            "coverage_pct": round(coverage_pct, 1),
            "total_db_coverage_pct": round(total_db_coverage_pct, 1),
            "year_coverage_pct": round(year_coverage_pct, 1),
            "dormant_active_pct": round(dormant_active_pct, 1),
            "never_bought": never_bought,
            "never_bought_pct": round(never_bought_pct, 1),
            "avg_sales_per_buyer": round(avg_sales_per_buyer, 0),
            "avg_invoices_per_buyer": round(avg_invoices_per_buyer, 2),
            "added_pct": round(added_pct, 1),
            "churn_pct": round(churn_pct, 1),
            "month_sales_rial": sales_m,
            "month_invoices": invs_m,
            "total_sales_rial": sales_all,
        },
        "breakdowns": {
            "by_status": [{"status": s, "count": c, "pct": round(c / tot * 100.0, 1) if tot else 0.0} for s, c in by_status],
            "by_branch": [
                {
                    "branch": b,
                    "total": t,
                    "active": a,
                    "temp": tmp,
                    "inactive": inact_c,
                    "buying": by,
                    "added": ad,
                    "churned": ch,
                    "coverage_pct": round((by / a * 100.0), 1) if a else 0.0,
                    "sales_rial": sr
                }
                for b, t, a, tmp, inact_c, by, ad, ch, sr in by_branch
            ],
            "by_grade": [{"grade": g, "total": t, "buying": by, "coverage_pct": round((by / t * 100.0), 1) if t else 0.0} for g, t, by in by_grade],
            "by_sales_line": [{"line": l, "total": t, "buying": by, "coverage_pct": round((by / t * 100.0), 1) if t else 0.0} for l, t, by in by_line],
            "by_guild": [{"guild": g, "count": c} for g, c in by_guild],
            "monthly_flow": monthly_flow,
        },
        "filter_options": {
            "months": [{"value": m, "label": _format_month_label(m)} for m in all_months],
            "branches": branches,
            "statuses": statuses,
            "grades": grades,
            "sales_lines": sales_lines,
        }
    }
    cache_set(ck, res)
    return res


@app.get("/api/customer_status/list")
def customer_status_list(
    request: Request,
    core: str = DEFAULT_CORE,
    month: str | None = None,
    branch: str | None = None,
    office: str | None = None,
    region: str | None = None,
    state: str | None = None,
    city: str | None = None,
    status: str | None = None,
    grade: str | None = None,
    sales_line: str | None = None,
    buying_status: str | None = None,
    search: str | None = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=200)] = 40,
    sort_by: str = "sales",
    sort_dir: str = "desc",
):
    name = _core(core)
    scope, sargs = rbac.scope_clause()
    cust_scope, cust_sargs = rbac.customer_scope_clause("d")
    con = _con()
    try:
        has_table = con.execute("SELECT 1 FROM information_schema.tables WHERE table_name='dim_customer'").fetchone()
        if not has_table:
            return {"items": [], "total_count": 0, "page": page, "page_size": page_size, "total_pages": 0}

        months_rows = con.execute(
            f"SELECT DISTINCT year_month FROM fact_sales WHERE core=? AND year_month IS NOT NULL{scope} ORDER BY year_month ASC",
            [name, *sargs]
        ).fetchall()
        all_months = [r[0] for r in months_rows if r[0]]
        target_month = month if (month and month in all_months) else (all_months[-1] if all_months else None)
        earlier = [m for m in all_months if m < target_month] if target_month else []
        prev_month = earlier[-1] if earlier else None

        where, dim_params = _dim_customer_filters(
            branch=branch, office=office, region=region, state=state, city=city,
            status=status, grade=grade, sales_line=sales_line,
        )

        if buying_status == "bought":
            where.append("s.bought_in_month IS TRUE")
        elif buying_status == "added":
            where.append("s.first_month = ?")
            dim_params.append(target_month or "")
        elif buying_status == "churned":
            where.append("s.bought_in_prev IS TRUE AND COALESCE(s.bought_in_month, false) IS FALSE")
        elif buying_status == "never_bought":
            where.append("s.customer_code IS NULL")
        elif buying_status == "dormant_active":
            where.append("d.status = 'فعال' AND COALESCE(s.bought_in_month, false) IS FALSE")

        if search:
            search_pattern = f"%{search.strip()}%"
            where.append("(d.customer_name LIKE ? OR d.customer_code LIKE ? OR d.route_no LIKE ?)")
            dim_params.extend([search_pattern] * 3)

        where_sql = " AND ".join(where)

        t_m = target_month or ""
        p_m = prev_month or ""
        sales_cte = f"""
            WITH sales_summary AS (
                SELECT customer_code,
                       SUM(CASE WHEN year_month = ? THEN rial_vat ELSE 0 END) as month_sales,
                       COUNT(DISTINCT CASE WHEN year_month = ? THEN invoice_code ELSE NULL END) as month_invoices,
                       SUM(rial_vat) as total_sales,
                       COUNT(DISTINCT invoice_code) as total_invoices,
                       MIN(year_month) as first_month,
                       MAX(year_month) as last_month,
                       MAX(jdate_key) as last_jdate,
                       BOOL_OR(year_month = ?) as bought_in_month,
                       BOOL_OR(year_month = ?) as bought_in_prev
                FROM fact_sales WHERE core=? AND {SALES_ONLY}{scope}
                GROUP BY customer_code
            )
        """
        cte_params = [t_m, t_m, t_m, p_m, name, *sargs]

        total_count = con.execute(f"""
            {sales_cte}
            SELECT COUNT(*) FROM dim_customer d
            LEFT JOIN sales_summary s ON d.customer_code = s.customer_code
            WHERE {where_sql}{cust_scope}
        """, [*cte_params, *dim_params, *cust_sargs]).fetchone()[0]

        order_dir = "DESC" if sort_dir.lower() == "desc" else "ASC"
        order_cols = {
            "sales": "COALESCE(s.month_sales, 0)",
            "total_sales": "COALESCE(s.total_sales, 0)",
            "invoices": "COALESCE(s.month_invoices, 0)",
            "name": "d.customer_name",
            "code": "d.customer_code",
            "status": "d.status",
            "grade": "d.grade",
            "branch": "d.branch",
            "last_purchase": "s.last_jdate",
        }
        order_expr = f"{order_cols.get(sort_by, 'COALESCE(s.month_sales, 0)')} {order_dir}"

        offset = max(0, (page - 1) * page_size)
        rows = con.execute(f"""
            {sales_cte}
            SELECT
                d.customer_code,
                d.customer_name,
                d.branch,
                d.sales_line,
                d.status,
                d.grade,
                d.guild,
                d.route_no,
                COALESCE(s.month_sales, 0) as month_sales,
                COALESCE(s.month_invoices, 0) as month_invoices,
                COALESCE(s.total_sales, 0) as total_sales,
                COALESCE(s.total_invoices, 0) as total_invoices,
                s.first_month,
                s.last_month,
                s.last_jdate,
                COALESCE(s.bought_in_month, false) as bought_m,
                COALESCE(s.first_month = ?, false) as is_added,
                COALESCE(s.bought_in_prev AND NOT COALESCE(s.bought_in_month, false), false) as is_churned
            FROM dim_customer d
            LEFT JOIN sales_summary s ON d.customer_code = s.customer_code
            WHERE {where_sql}{cust_scope}
            ORDER BY {order_expr}
            LIMIT ? OFFSET ?
        """, [*cte_params, t_m, *dim_params, *cust_sargs, page_size, offset]).fetchall()

        items = []
        for r in rows:
            last = r[14]
            items.append({
                "customer_code": r[0],
                "customer_name": r[1],
                "branch": r[2],
                "sales_line": r[3],
                "status": r[4],
                "grade": r[5],
                "guild": r[6],
                "route_no": r[7],
                "month_sales_rial": r[8],
                "month_invoices": r[9],
                "total_sales_rial": r[10],
                "total_invoices": r[11],
                "first_month": r[12],
                "first_month_label": _format_month_label(r[12]) if r[12] else None,
                "last_month": r[13],
                "last_purchase_date": f"{last // 10000}/{last // 100 % 100:02d}/{last % 100:02d}" if last else None,
                "bought_in_month": bool(r[15]),
                "is_added": bool(r[16]),
                "is_churned": bool(r[17]),
            })

        total_pages = (total_count + page_size - 1) // page_size if page_size else 0
        return {
            "items": items,
            "total_count": total_count,
            "page": page,
            "page_size": page_size,
            "total_pages": total_pages,
            "target_month": target_month,
        }
    finally:
        con.close()


INACTIVE_DAYS = 60


def _jtuple(key: int):
    return key // 10000, key // 100 % 100, key % 100


def _inactive_report(request: Request, core: str, days: int) -> dict:
    """Customers with paid sales before the window and none inside it.

    The window is the `days` days ending at the latest date loaded for the core (not today), so a late import does not
    turn everyone inactive. A purchase is a sales row (not promotion, not return) with a positive Rial+Vat.
    """
    name = _core(core)
    dim, dargs = _dims(request)
    con = _con()
    try:
        l_scope, l_args = rbac.scope_clause()
        latest = con.execute(f"SELECT MAX(jdate_key) FROM fact_sales WHERE core=? AND jdate_key IS NOT NULL{l_scope}",
                             [name, *l_args]).fetchone()[0]
        if latest is None:
            return {"available": False, "days": days, "reason": "داده‌ای برای این هسته بارگذاری نشده است."}
        latest_g = jalali_to_gregorian(*_jtuple(latest))
        cutoff_key = int(format_jdate(*gregorian_to_jalali(latest_g - timedelta(days=days - 1))).replace("/", ""))
        rows = con.execute(
            f"""WITH paid AS (
                    SELECT customer_code, customer_name, visitor_code, visitor, branch, city_name, grade, invoice_code,
                           jdate_key, rial_vat,
                           ROW_NUMBER() OVER (PARTITION BY customer_code ORDER BY jdate_key DESC, invoice_code DESC) AS rn
                    FROM fact_sales
                    WHERE core=? AND {SALES_ONLY} AND rial_vat > 0 AND customer_code IS NOT NULL
                          AND jdate_key IS NOT NULL{dim}),
                agg AS (
                    SELECT customer_code, SUM(rial_vat) AS sales, COUNT(DISTINCT invoice_code) AS invoices,
                           MIN(jdate_key) AS first_key, MAX(jdate_key) AS last_key
                    FROM paid GROUP BY 1)
                SELECT a.customer_code, p.customer_name, p.visitor_code, p.visitor, p.branch, p.city_name, p.grade,
                       a.sales, a.invoices, a.first_key, a.last_key
                FROM agg a JOIN paid p ON p.customer_code = a.customer_code AND p.rn = 1
                ORDER BY a.sales DESC, a.customer_code""", [name, *dargs]).fetchall()
    finally:
        con.close()
    total_customers = len(rows)
    inactive = [r for r in rows if r[10] < cutoff_key]
    lost = sum(r[7] for r in inactive)
    items, by_visitor, by_branch = [], {}, {}
    for rank, r in enumerate(inactive, 1):
        code, cname, vcode, vname, branch, city, grade, sales, invoices, first_key, last_key = r
        since = (latest_g - jalali_to_gregorian(*_jtuple(last_key))).days
        items.append({"rank": rank, "code": code, "name": cname, "visitor_code": vcode, "visitor": vname, "branch": branch,
                      "city": city, "grade": grade, "first_purchase": _jdate(first_key), "last_purchase": _jdate(last_key),
                      "days_since": since, "invoices": invoices, "sales_rial": sales,
                      "avg_invoice_rial": (sales / invoices) if invoices else None,
                      "share": (sales / lost) if lost else 0})
        v = by_visitor.setdefault(vcode or "", {"code": vcode, "name": vname, "customers": 0, "sales_rial": 0, "items": []})
        v["customers"] += 1
        v["sales_rial"] += sales
        v["items"].append({"rank": rank, "code": code, "name": cname, "branch": branch, "city": city, "grade": grade, "days_since": since, "invoices": invoices, "sales_rial": sales})
        b = by_branch.setdefault(branch or "", {"name": branch, "customers": 0, "sales_rial": 0})
        b["customers"] += 1
        b["sales_rial"] += sales
    return {
        "available": True, "days": days, "as_of": _jdate(latest), "window_start": _jdate(cutoff_key),
        "total_customers": total_customers, "active_customers": total_customers - len(inactive),
        "inactive_customers": len(inactive), "inactive_percent": (len(inactive) / total_customers) if total_customers else 0,
        "lost_sales_rial": lost, "items": items,
        "by_visitor": sorted(by_visitor.values(), key=lambda x: -x["sales_rial"]),
        "by_branch": sorted(by_branch.values(), key=lambda x: -x["sales_rial"]),
    }


@app.get("/api/inactive-customers")
def inactive_customers(request: Request, core: str = DEFAULT_CORE, days: int = Query(INACTIVE_DAYS, ge=7, le=365)):
    return _inactive_report(request, core, days)


@app.get("/api/inactive-customers/export")
def inactive_customers_export(request: Request, core: str = DEFAULT_CORE, days: int = Query(INACTIVE_DAYS, ge=7, le=365)):
    j = _inactive_report(request, core, days)
    if not j["available"]:
        raise HTTPException(404, j["reason"])
    header = ["رتبه", "کد مشتری", "نام مشتری", "کد ویزیتور", "ویزیتور", "شعبه", "شهر", "گرید", "اولین خرید", "آخرین خرید",
              "روز بدون خرید", "تعداد فاکتور", "فروش قبلی (ریال)", "میانگین فاکتور (ریال)", "سهم از فروش از دست‌رفته (٪)"]
    rows = [[i["rank"], i["code"], i["name"], i["visitor_code"], i["visitor"], i["branch"], i["city"], i["grade"],
             i["first_purchase"], i["last_purchase"], i["days_since"], i["invoices"], round(i["sales_rial"]),
             round(i["avg_invoice_rial"]) if i["avg_invoice_rial"] is not None else None, round(i["share"] * 100, 2)]
            for i in j["items"]]
    summary = [["هسته", CORES[core] if core in CORES else core], ["بازه بدون خرید (روز)", j["days"]],
               ["آخرین تاریخ دادهٔ بارگذاری‌شده", j["as_of"]], ["شروع بازه", j["window_start"]],
               ["مشتریان دارای سابقهٔ خرید", j["total_customers"]], ["مشتریان فعال در بازه", j["active_customers"]],
               ["مشتریان غیرفعال", j["inactive_customers"]], ["درصد غیرفعال (٪)", round(j["inactive_percent"] * 100, 2)],
               ["فروش قبلی مشتریان غیرفعال (ریال)", round(j["lost_sales_rial"])],
               ["تعریف خرید", "ردیف فروش عادی با مبلغ مثبت؛ پروموشن و مرجوعی خرید حساب نمی‌شود"]]
    body = _xlsx.build_xlsx([
        ("مشتریان غیرفعال", header, rows, [7, 14, 30, 12, 22, 18, 14, 10, 13, 13, 12, 11, 20, 20, 16]),
        ("خلاصه", ["شاخص", "مقدار"], summary, [40, 60])])
    stamp = (j["as_of"] or "").replace("/", "-")
    return Response(body, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    headers={"Content-Disposition": f'attachment; filename="inactive-customers-{core}-{stamp}.xlsx"'})


POTENTIAL_LAPSE_DAYS = 120
POTENTIAL_MAX_INVOICES = 2


def _key_of(g: date) -> int:
    return int(format_jdate(*gregorian_to_jalali(g)).replace("/", ""))


def _potential_report(request: Request, core: str, days: int, lapse_days: int, max_invoices: int) -> dict:
    """Two groups of customers from paid sales, measured against the same window as the inactive report.

    lapsed: last purchase before the window, but no earlier than `lapse_days` before the window starts (recoverable).
    low_frequency: bought inside the window on at most `max_invoices` invoices.
    """
    name = _core(core)
    dim, dargs = _dims(request)
    con = _con()
    try:
        l_scope, l_args = rbac.scope_clause()
        latest = con.execute(f"SELECT MAX(jdate_key) FROM fact_sales WHERE core=? AND jdate_key IS NOT NULL{l_scope}",
                             [name, *l_args]).fetchone()[0]
        if latest is None:
            return {"available": False, "days": days, "reason": "داده‌ای برای این هسته بارگذاری نشده است."}
        latest_g = jalali_to_gregorian(*_jtuple(latest))
        cutoff_key = _key_of(latest_g - timedelta(days=days - 1))
        lapse_key = _key_of(latest_g - timedelta(days=days - 1 + lapse_days))
        rows = con.execute(
            f"""WITH paid AS (
                    SELECT customer_code, customer_name, visitor_code, visitor, branch, city_name, grade, invoice_code,
                           jdate_key, rial_vat,
                           ROW_NUMBER() OVER (PARTITION BY customer_code ORDER BY jdate_key DESC, invoice_code DESC) AS rn
                    FROM fact_sales
                    WHERE core=? AND {SALES_ONLY} AND rial_vat > 0 AND customer_code IS NOT NULL
                          AND jdate_key IS NOT NULL{dim}),
                agg AS (
                    SELECT customer_code, SUM(rial_vat) AS sales, COUNT(DISTINCT invoice_code) AS invoices,
                           MIN(jdate_key) AS first_key, MAX(jdate_key) AS last_key,
                           COALESCE(SUM(rial_vat) FILTER (WHERE jdate_key >= ?), 0) AS win_sales,
                           COUNT(DISTINCT invoice_code) FILTER (WHERE jdate_key >= ?) AS win_invoices
                    FROM paid GROUP BY 1)
                SELECT a.customer_code, p.customer_name, p.visitor_code, p.visitor, p.branch, p.city_name, p.grade,
                       a.sales, a.invoices, a.first_key, a.last_key, a.win_sales, a.win_invoices
                FROM agg a JOIN paid p ON p.customer_code = a.customer_code AND p.rn = 1
                ORDER BY a.sales DESC, a.customer_code""", [name, *dargs, cutoff_key, cutoff_key]).fetchall()
    finally:
        con.close()
    lapsed = [r for r in rows if lapse_key <= r[10] < cutoff_key]
    low = [r for r in rows if 1 <= r[12] <= max_invoices]

    def item(rank: int, r: tuple) -> dict:
        code, cname, vcode, vname, branch, city, grade, sales, invoices, first_key, last_key, win_sales, win_invoices = r
        return {"rank": rank, "code": code, "name": cname, "visitor_code": vcode, "visitor": vname, "branch": branch,
                "city": city, "grade": grade, "first_purchase": _jdate(first_key), "last_purchase": _jdate(last_key),
                "days_since": (latest_g - jalali_to_gregorian(*_jtuple(last_key))).days, "invoices": invoices,
                "sales_rial": sales, "window_invoices": win_invoices, "window_sales_rial": win_sales,
                "avg_invoice_rial": (sales / invoices) if invoices else None}

    lapsed_items = [item(i, r) for i, r in enumerate(lapsed, 1)]
    low_items = [item(i, r) for i, r in enumerate(low, 1)]
    return {
        "available": True, "days": days, "lapse_days": lapse_days, "max_invoices": max_invoices,
        "as_of": _jdate(latest), "window_start": _jdate(cutoff_key), "lapse_start": _jdate(lapse_key),
        "total_customers": len(rows),
        "lapsed": {"count": len(lapsed_items), "sales_rial": sum(i["sales_rial"] for i in lapsed_items), "items": lapsed_items},
        "low_frequency": {"count": len(low_items), "sales_rial": sum(i["window_sales_rial"] for i in low_items), "items": low_items},
    }


@app.get("/api/potential-customers")
def potential_customers(request: Request, core: str = DEFAULT_CORE, days: int = Query(INACTIVE_DAYS, ge=7, le=365),
                        lapse_days: int = Query(POTENTIAL_LAPSE_DAYS, ge=30, le=365),
                        max_invoices: int = Query(POTENTIAL_MAX_INVOICES, ge=1, le=10)):
    return _potential_report(request, core, days, lapse_days, max_invoices)


@app.get("/api/invoice-bands")
def invoice_bands(request: Request, core: str = DEFAULT_CORE, start: str | None = None, end: str | None = None,
                  step: float = Query(10_000_000, gt=0)):
    name = _core(core)
    rng, args = _range(start, end)
    dim, dargs = _dims(request)
    con = _con()
    try:
        rows = con.execute(
            f"""WITH inv AS (SELECT invoice_code, SUM(rial_vat) v, COALESCE(SUM(qty), 0) q FROM fact_sales
                    WHERE core=? AND {SALES_ONLY} AND invoice_code IS NOT NULL{rng}{dim} GROUP BY 1 HAVING SUM(rial_vat) > 0)
                SELECT CAST(FLOOR(v / ?) AS BIGINT) b, COUNT(*), SUM(v), SUM(q) FROM inv GROUP BY 1 ORDER BY 1""",
            [name, *args, *dargs, step]).fetchall()
    finally:
        con.close()
    total_n, total_v, total_q = sum(r[1] for r in rows), sum(r[2] for r in rows), sum(r[3] or 0 for r in rows)
    cum_n = cum_v = 0.0
    out = []
    for b, n, v, q in rows:
        cum_n += n
        cum_v += v
        q_val = q or 0
        out.append({"from_rial": b * step, "to_rial": (b + 1) * step, "invoices": n, "sales_rial": v,
                    "cartons": q_val, "carton_share": (q_val / total_q) if total_q else 0,
                    "invoice_share": n / total_n, "sales_share": v / total_v,
                    "cum_invoice_share": cum_n / total_n, "cum_sales_share": cum_v / total_v})
    return {"step_rial": step, "total_invoices": total_n, "total_rial": total_v, "total_cartons": total_q, "bands": out}


@app.get("/api/invoice-compare")
def invoice_compare(request: Request, core: str = DEFAULT_CORE, day: str | None = None):
    """Same day-of-month last month vs this month, from day 1: invoices, sales and average invoice (current filters)."""
    name = _core(core)
    dim, dargs = _dims(request)
    con = _con()
    try:
        if not day:
            scope, sargs = rbac.scope_clause()
            last = con.execute(f"SELECT MAX(jdate_key) FROM fact_sales WHERE core=?{scope}", [name, *sargs]).fetchone()[0]
            if not last:
                return {"available": False}
            day = f"{last // 10000}/{(last // 100) % 100:02d}/{last % 100:02d}"
        digits = day.replace("/", "")
        if not digits.isdigit() or len(digits) != 8:
            raise HTTPException(400, "فرمت تاریخ باید 1405/07/27 باشد")
        y, m, d = int(digits[:4]), int(digits[4:6]), int(digits[6:])
        pm, py = (m - 1, y) if m > 1 else (12, y - 1)
        cur_end, prev_end = y * 10000 + m * 100 + d, py * 10000 + pm * 100 + d
        cur_start, prev_start = y * 10000 + m * 100 + 1, py * 10000 + pm * 100 + 1

        def agg(start: int, end: int) -> dict:
            n, v, q = con.execute(
                f"""SELECT COUNT(DISTINCT invoice_code), COALESCE(SUM(rial_vat), 0), COALESCE(SUM(qty), 0) FROM fact_sales
                    WHERE core=? AND {SALES_ONLY} AND invoice_code IS NOT NULL AND jdate_key BETWEEN ? AND ?{dim}""",
                [name, start, end, *dargs]).fetchone()
            return {"invoices": n, "sales_rial": v, "cartons": q,
                    "avg_invoice_rial": (v / n) if n else 0,
                    "avg_invoice_cartons": (q / n) if n else 0}

        cur, prev = agg(cur_start, cur_end), agg(prev_start, prev_end)
    finally:
        con.close()

    def change(a: float, b: float) -> float | None:
        return (a - b) / b if b else None

    return {"available": True, "day": day, "current": {"from": cur_start, "to": cur_end, **cur},
            "previous": {"from": prev_start, "to": prev_end, **prev},
            "change": {k: change(cur[k], prev[k]) for k in ("invoices", "sales_rial", "cartons", "avg_invoice_rial", "avg_invoice_cartons")}}


LINE_BUCKET_MAX = 10


@app.get("/api/invoice-lines")
def invoice_lines(request: Request, core: str = DEFAULT_CORE, start: str | None = None, end: str | None = None):
    """Invoice lines = fact rows of ordinary sales (no promotion / return rows); one row is one line of an invoice."""
    name = _core(core)
    rng, args = _range(start, end)
    dim, dargs = _dims(request)
    where = f"core=? AND {SALES_ONLY} AND invoice_code IS NOT NULL{rng}{dim}"
    con = _con()
    try:
        buckets = con.execute(
            f"""WITH inv AS (SELECT invoice_code, COUNT(*) n FROM fact_sales WHERE {where} GROUP BY 1)
                SELECT LEAST(n, {LINE_BUCKET_MAX}) b, COUNT(*), SUM(n) FROM inv GROUP BY 1 ORDER BY 1""",
            [name, *args, *dargs]).fetchall()
        months = con.execute(
            f"""SELECT year_month, COUNT(*), COUNT(DISTINCT invoice_code), COALESCE(SUM(rial_vat), 0), COALESCE(SUM(qty), 0) FROM fact_sales
                WHERE {where} AND year_month IS NOT NULL GROUP BY 1 ORDER BY 1""",
            [name, *args, *dargs]).fetchall()
    finally:
        con.close()
    invoices, lines = sum(r[1] for r in buckets), sum(r[2] for r in buckets)
    sales = sum(r[3] for r in months)
    cartons = sum(r[4] for r in months)
    cum, out = 0.0, []
    for b, n, ln in buckets:
        cum += n
        out.append({"lines": b, "open_ended": b == LINE_BUCKET_MAX, "invoices": n, "line_count": ln,
                    "invoice_share": n / invoices, "cum_invoice_share": cum / invoices})
    return {
        "total_invoices": invoices, "total_lines": lines, "sales_rial": sales, "total_cartons": cartons,
        "avg_lines_per_invoice": (lines / invoices) if invoices else None,
        "avg_rial_per_line": (sales / lines) if lines else None,
        "avg_cartons_per_invoice": (cartons / invoices) if invoices else None,
        "avg_cartons_per_line": (cartons / lines) if lines else None,
        "buckets": out,
        "months": [{"year_month": ym, "lines": ln, "invoices": inv, "sales_rial": v, "cartons": q,
                    "avg_lines_per_invoice": (ln / inv) if inv else None} for ym, ln, inv, v, q in months],
    }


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
    return {
        "jalali_date": format_jdate(jy, jm, jd),
        "weekday_name": JALALI_WEEKDAYS[weekday],
        "month_name": JALALI_MONTHS[jm - 1],
        "year": jy, "month": jm, "day": jd,
        "month_days": month_days,
        "working_days": working,
        "days_passed": passed,
        "days_remaining": working - passed,
        "today_is_working": is_working(jd),
        "rule": "جمعه‌ها و تعطیلات تعریف‌شده در SR_HOLIDAYS غیرکاری‌اند؛ روز رفته = روزهای کاری قبل از امروز",
    }


@app.get("/api/pace")
def pace(request: Request, core: str = DEFAULT_CORE, month: str | None = None):
    name = _core(core)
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
        qty_all, qty_net, _, _, _ = _overview_cartons(
            con, f"core=? AND jdate_key>=? AND jdate_key<=?{dim}", [name, last // 100 * 100 + 1, last, *dargs],
        )
    finally:
        con.close()
    jy, jm, jd = last // 10000, last // 100 % 100, last % 100

    def is_working(day: int) -> bool:
        return jalali_weekday(jalali_to_gregorian(jy, jm, day)) != 6 and format_jdate(jy, jm, day) not in HOLIDAYS

    working = sum(is_working(d) for d in range(1, days_in_jalali_month(jy, jm) + 1))
    elapsed = sum(is_working(d) for d in range(1, jd + 1))
    m = _metrics(row)
    project = lambda v: v / elapsed * working if elapsed else None
    return {
        "available": True, "year_month": f"{jy}{jm:02d}", "last_date": format_jdate(jy, jm, jd), "last_day": jd,
        "month_days": days_in_jalali_month(jy, jm), "working_days": working, "elapsed_working_days": elapsed, "remaining_working_days": working - elapsed,
        "sum_rial_vat": m["sum_rial_vat"], "net_rial": m["net_rial"],
        "projected_sum_rial_vat": project(m["sum_rial_vat"]), "projected_net_rial": project(m["net_rial"]),
        "sum_qty": qty_all, "sum_qty_net": qty_net,
        "projected_sum_qty": project(qty_all), "projected_sum_qty_net": project(qty_net),
        "method": "میانگین فروش هر روز کاری تا آخرین روز دارای داده، ضرب در کل روزهای کاری ماه",
    }


def _classify_manual_file(name: str) -> tuple[str, str]:
    if name == "customer.tsv":
        return ("customers", "اطلاعات مشتریان")
    if name == "product.tsv":
        return ("products", "اطلاعات کالاها")
    if name == "salesunit.tsv":
        return ("salesunit", "واحدهای فروش")
    if name.startswith("ret_") and name.endswith(".tsv"):
        return ("returns", "فایل مرجوعی")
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


def _manual_uploads_status(con) -> list[dict]:
    manifest_rows = []
    has_manifest = con.execute(
        "SELECT 1 FROM information_schema.tables WHERE table_name='ingest_manifest'"
    ).fetchone()
    if has_manifest:
        manifest_rows = con.execute(
            "SELECT file_name, row_count, loaded_at FROM ingest_manifest ORDER BY loaded_at DESC"
        ).fetchall()

    items: dict[str, dict] = {}
    for file_name, row_count, loaded_at in manifest_rows:
        if file_name.startswith("sr_") and file_name.endswith(".tsv"):
            continue
        cat, label = _classify_manual_file(file_name)
        loaded_iso, loaded_epoch = _parse_manifest_ts(loaded_at)
        disk_path = RAW_DIR / file_name
        file_exists = disk_path.is_file()
        file_size = None
        file_mtime = None
        status = "loaded"
        if file_exists:
            st = disk_path.stat()
            file_size = st.st_size
            file_mtime = datetime.fromtimestamp(st.st_mtime, tz=timezone.utc).isoformat()
            if loaded_epoch is not None and st.st_mtime > loaded_epoch + 2:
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

    if RAW_DIR.is_dir():
        patterns = ("customer.tsv", "product.tsv", "salesunit.tsv", "ret_*.tsv", "target_*.tsv")
        for pat in patterns:
            for p in RAW_DIR.glob(pat):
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
    return ordered


@app.get("/api/data-health")
def data_health():
    c_sql, c_args = rbac.core_clause()
    b_sql, b_args = rbac.scope_clause()
    scope, sargs = c_sql + b_sql, [*c_args, *b_args]    # counts cover only what the user may see
    con = _con()
    try:
        q = lambda s: con.execute(f"SELECT COUNT(*) FROM fact_sales WHERE 1=1{scope}{s}", sargs).fetchone()[0]
        return {
            "rows": q(""),
            "null_customer_code": q(" AND customer_code IS NULL"),
            "null_invoice_date": q(" AND jdate_key IS NULL"),
            "negative_rows_non_return": q(" AND rial_vat<0 AND NOT is_return"),
            "limitations": LIMITATIONS,
            "consolidation": CONSOLIDATION_STATUS,
            "manual_uploads": _manual_uploads_status(con),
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
from . import club_scorecard_v4_api as _club_v4  # noqa: E402
app.include_router(_club_v4.router)
app.include_router(_club_v4.admin_router)
from . import widget as _widget  # noqa: E402  (mobile widget & PWA pulse endpoint)
app.include_router(_widget.router)
from . import analytics_metrics as _analytics_metrics  # noqa: E402  (customer and product metrics)
app.include_router(_analytics_metrics.router)
from . import meetings as _meetings  # noqa: E402  (meeting analytical report)
app.include_router(_meetings.router)
from . import vip as _vip  # noqa: E402  (VIP customer sales, coverage & returns; rbac.PREFIX gates them)
app.include_router(_vip.router)
app.include_router(_vip.admin_router)
customer_metrics = _analytics_metrics.customer_metrics
product_metrics = _analytics_metrics.product_metrics


# ---------- AI sales agent ----------

class ChatBody(BaseModel):
    question: str = Field(min_length=1, max_length=2000)


@app.post("/api/chat")
def chat(body: ChatBody):
    """Runs the LangGraph sales agent. Requires Superadmin/admin + ENABLE_EXPERIMENTAL_AGENT (ADR-04)."""
    p = rbac.require()
    if not p.is_admin:
        raise HTTPException(403, "دسترسی دستیار هوشمند فقط برای مدیر سیستم مجاز است.")
    if not config.ENABLE_EXPERIMENTAL_AGENT:
        raise HTTPException(404, "سرویس آزمایشی دستیار هوشمند در این محیط غیرفعال است.")
    from .agent.graph import run as agent_run   # local import: langgraph loads on first use, not at server start
    try:
        result = agent_run(body.question)
    except RuntimeError as exc:   # LLM env vars missing
        raise HTTPException(503, str(exc))
    return {"answer": result["answer"], "used_memory": result.get("used_memory", False),
            "used_db": result.get("used_db", False)}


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
