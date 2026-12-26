from __future__ import annotations

import copy
import hashlib
import json
import logging
import os
import sys
import threading
import zlib
from collections import OrderedDict
from fastapi import HTTPException, Request

from . import config, rbac
from .config import CORES, DEFAULT_CORE
from .db import connect

logger = logging.getLogger("sr.cache")
_CACHE_LOCK = threading.Lock()
_READ_CACHE: OrderedDict[tuple, object] = OrderedDict()
_MAX_CACHE = 4096
_REDIS_TTL_SECONDS = 6 * 3600
_redis_lock = threading.Lock()
_redis_clients: dict[str, object] = {}


def _redis_client():
    url = os.environ.get("SR_REDIS_URL", "").strip()
    if not url:
        return None
    with _redis_lock:
        client = _redis_clients.get(url)
        if client is None:
            import redis
            client = redis.Redis.from_url(url, decode_responses=False, socket_connect_timeout=1.0, socket_timeout=1.0)
            _redis_clients[url] = client
        return client


def _redis_key(key: tuple) -> str:
    digest = hashlib.sha256(repr(key).encode("utf-8", errors="replace")).hexdigest()
    return f"sr:cache:{digest}"
_CACHE_PARAMS = frozenset({
    "core", "start", "end", "by", "limit", "offset", "month", "status", "grade",
    "sales_line", "buying_status", "target_month", "lookback", "kind",
    "days", "lapse_days", "max_invoices", "include_visitor_items",
    "compare", "top_n",
    "sales_type", "region", "state", "city", "branch", "office", "regional_manager", "manager", "supervisor",
    "brand", "group", "visitor", "main_group", "sub_group", "product",
    "mode", "product_group", "business_manager", "reason",
})


def db_version() -> tuple[int, int, int, int]:
    """O(1) cache-buster key from sr.duckdb (+ .wal) mtime_ns + size."""
    try:
        st = config.DB_PATH.stat()
        wal = config.DB_PATH.with_name(config.DB_PATH.name + ".wal")
        wst = wal.stat() if wal.exists() else None
        return (st.st_mtime_ns, st.st_size, wst.st_mtime_ns if wst else 0, wst.st_size if wst else 0)
    except OSError:
        return (0, 0, 0, 0)


def scope_signature(principal=None) -> tuple:
    """Return a hashable tuple representing the effective data-scope and role of `principal`."""
    p = principal if principal is not None else rbac.require()
    return (
        getattr(p, "scope_mode", "all"),
        tuple(getattr(p, "branches", ()) or ()),
        tuple(getattr(p, "supervisors", ()) or ()),
        tuple(getattr(p, "offices", ()) or ()),
        tuple(getattr(p, "trade_supervisors", ()) or ()),
        tuple(getattr(p, "business_managers", ()) or ()),
        tuple(getattr(p, "cores", ()) or ()),
        getattr(p, "role", ""),
        bool(getattr(p, "is_admin", False)),
    )


def cache_key(endpoint: str, request: Request, core: str, extra: tuple = ()) -> tuple:
    p = rbac.require()
    params = tuple(sorted((k, v) for k, v in request.query_params.multi_items() if k in _CACHE_PARAMS))
    return (db_version(), endpoint, core, scope_signature(p), params, extra)


def api_con():
    """Return a DuckDB connection, honoring any test monkeypatch on `app.api._con`."""
    mod = sys.modules.get("app.api")
    fn = getattr(mod, "_con", None) if mod is not None else None
    return fn() if callable(fn) else _con()


def api_cache_get(key: tuple):
    """Read cache while honoring any test monkeypatch on `app.api.cache_get`."""
    mod = sys.modules.get("app.api")
    fn = getattr(mod, "cache_get", None) if mod is not None else None
    return fn(key) if callable(fn) else cache_get(key)


def api_cache_set(key: tuple, value: object) -> None:
    """Write cache while honoring any test monkeypatch on `app.api.cache_set`."""
    mod = sys.modules.get("app.api")
    fn = getattr(mod, "cache_set", None) if mod is not None else None
    if callable(fn):
        fn(key, value)
    else:
        cache_set(key, value)


def cache_get(key: tuple):
    with _CACHE_LOCK:
        val = _READ_CACHE.get(key)
        if val is not None:
            _READ_CACHE.move_to_end(key)
            return copy.deepcopy(val)
    r = _redis_client()
    if r is not None:
        try:
            raw = r.get(_redis_key(key))
            if raw is not None:
                val = json.loads(zlib.decompress(raw).decode("utf-8"))
                with _CACHE_LOCK:
                    _READ_CACHE[key] = val
                    _READ_CACHE.move_to_end(key)
                    while len(_READ_CACHE) > _MAX_CACHE:
                        _READ_CACHE.popitem(last=False)
                return copy.deepcopy(val)
        except Exception as exc:
            logger.debug("Redis cache_get fallback: %s", exc)
    return None


def cache_set(key: tuple, value: object) -> None:
    snapshot = copy.deepcopy(value)
    with _CACHE_LOCK:
        _READ_CACHE[key] = snapshot
        _READ_CACHE.move_to_end(key)
        while len(_READ_CACHE) > _MAX_CACHE:
            _READ_CACHE.popitem(last=False)
    r = _redis_client()
    if r is not None:
        try:
            encoded = json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
            payload = zlib.compress(encoded, level=1)
            r.set(_redis_key(key), payload, ex=_REDIS_TTL_SECONDS)
        except Exception as exc:
            logger.debug("Redis cache_set skipped: %s", exc)


def _con():
    if not config.DB_PATH.exists():
        raise HTTPException(503, "پایگاه داده هنوز ساخته نشده است")
    return connect(read_only=True)


def _core(core: str) -> str:
    if core not in CORES:
        raise HTTPException(400, "هسته فروش نامعتبر است")
    rbac.check_core(core)
    return CORES[core]


KG_ONLY_DETAIL = "این بخش فقط برای هسته کوپا گستر فعال است"


def require_kg_core(core: str) -> None:
    """Club and visitor/seller features exist only for kg; the chain core (ch) is a separate unit without them."""
    if core == "ch":
        raise HTTPException(400, KG_ONLY_DETAIL)


CHAIN_REGIONS = (
    "آذربایجان",
    "البرز و حومه",
    "تهران",
    "جنوب/بخش پاسارگاد",
    "جنوب/بخش ماهان",
    "شرق ایران",
    "شمال ایران",
    "غرب ایران/ اورامان",
    "غرب ایران/ بیستون",
    "مرکز ایران",
    "دیسکانت",
    "سایر",
)
CHAIN_REGIONS_SET = frozenset(CHAIN_REGIONS)

# Stray cross-branch (branch, account_class) pairings from ERP/BI invoices that are NOT real sub-offices.
# Underlying rows remain in fact_sales for exact financial reconciliation, while sub-office listings,
# branch profile office switchers, cascading office filters, and admin office scope options exclude them.
EXCLUDED_BRANCH_OFFICES: dict[str, frozenset[str]] = {
    "شعبه تهران": frozenset({"شعبه کرج"}),
    "شعبه کرج": frozenset({"شعبه غرب تهران"}),
    "شعبه شهرکرد": frozenset({"شعبه اصفهان", "شعبه کاشان"}),
    "شعبه تالش": frozenset({"شعبه رشت"}),
}


def is_excluded_branch_office(branch: str | None, office: str | None) -> bool:
    """Return True if (branch, office) is a known stray cross-branch pairing."""
    if not branch or not office:
        return False
    excluded = EXCLUDED_BRANCH_OFFICES.get(branch)
    return bool(excluded and office in excluded)


def excluded_branch_office_sql(
    branch_col: str = "branch",
    office_col: str = "account_class",
) -> tuple[str, list]:
    """Return (SQL predicate with leading AND, params) excluding stray (branch, office) pairs."""
    if not EXCLUDED_BRANCH_OFFICES:
        return "", []
    clauses: list[str] = []
    params: list[str] = []
    for br, offs in EXCLUDED_BRANCH_OFFICES.items():
        sorted_offs = sorted(offs)
        placeholders = ",".join("?" * len(sorted_offs))
        clauses.append(f"({branch_col} = ? AND {office_col} IN ({placeholders}))")
        params.append(br)
        params.extend(sorted_offs)
    return " AND NOT (" + " OR ".join(clauses) + ")", params


def branch_filter_sql(core: str, vals: list[str]) -> tuple[str, list]:
    """Return (SQL predicate without leading AND, params) for filtering `branch` in `fact_sales`."""
    placeholders = ",".join("?" * len(vals))
    if core == "ch" and any(v in CHAIN_REGIONS_SET for v in vals):
        return (
            f"sales_point_name IN (SELECT DISTINCT csp_name FROM fact_target_chain "
            f"WHERE region IN ({placeholders}) AND csp_name IS NOT NULL)",
            list(vals),
        )
    return f"branch IN ({placeholders})", list(vals)


# Query-parameter name -> fact_sales column. Only these may be used as filters (allow-list; values are bound params).
DIMS = {
    "sales_type": "sales_type", "region": "region", "state": "state", "city": "city_name", "branch": "branch",
    "office": "account_class", "supervisor": "supervisor",
    "brand": "brand", "group": "group_name", "grade": "grade", "visitor": "visitor",
    "main_group": "main_group", "sub_group": "sub_group", "product": "product_name",
}


def _dims(request: Request, skip: tuple[str, ...] = ()) -> tuple[str, list]:
    sql, args = "", []
    req_core = request.query_params.get("core") or DEFAULT_CORE
    for key, col in DIMS.items():
        if key in skip:
            continue
        vals = [v for v in request.query_params.getlist(key) if v]
        if vals:
            if key == "state":
                placeholders = ",".join("?" * len(vals))
                sql += f" AND (state IN ({placeholders}) OR region IN ({placeholders}))"
                args += vals + vals
            elif key == "branch":
                cond, bargs = branch_filter_sql(req_core, vals)
                sql += f" AND {cond}"
                args += bargs
            else:
                sql += f" AND {col} IN ({','.join('?' * len(vals))})"
                args += vals
    reg_vals = [v for v in request.query_params.getlist("regional_manager") if v]
    if req_core == "kg" and "regional_manager" not in skip and reg_vals:
        placeholders = ",".join("?" * len(reg_vals))
        sql += (
            f" AND EXISTS (SELECT 1 FROM dim_personnel dp"
            f" WHERE dp.regional_manager IN ({placeholders})"
            f" AND (dp.visitor_code = fact_sales.visitor_code"
            f" OR (dp.branch = fact_sales.branch AND dp.supervisor = fact_sales.supervisor)))"
        )
        args += reg_vals
    mgr_vals = [v for v in request.query_params.getlist("manager") if v]
    if req_core == "kg" and "manager" not in skip and mgr_vals:
        placeholders = ",".join("?" * len(mgr_vals))
        sql += (
            f" AND (EXISTS (SELECT 1 FROM dim_personnel dp"
            f" WHERE COALESCE(NULLIF(dp.sales_chief, ''), dp.branch_manager) IN ({placeholders})"
            f" AND (dp.visitor_code = fact_sales.visitor_code"
            f" OR (dp.branch = fact_sales.branch AND dp.supervisor = fact_sales.supervisor)))"
            f" OR EXISTS (SELECT 1 FROM fact_target ft WHERE ft.core = fact_sales.core"
            f" AND ft.manager IN ({placeholders})"
            f" AND ft.branch = fact_sales.branch"
            f" AND (ft.supervisor = fact_sales.supervisor OR ft.visitor_code = fact_sales.visitor_code)))"
        )
        args += mgr_vals + mgr_vals
    scope, sargs = rbac.scope_clause()  # the user's branch scope, applied even when `branch` is skipped
    p = rbac.require()
    bm_sql, bm_args = "", []
    if not (p.is_admin or p.superadmin):
        role_norm = " ".join((p.role or "").strip().split())
        if p.business_managers:
            ph = ",".join("?" * len(p.business_managers))
            bm_sql = (
                f" AND main_group IN ("
                f"SELECT DISTINCT main_group FROM dim_business_manager WHERE TRIM(manager_name) IN ({ph})"
                f")"
            )
            bm_args = [str(m).strip() for m in p.business_managers]
        elif role_norm in ("مدیر بیزینس", "دستیار بیزینس"):
            bm_sql = " AND 1=0"
    return sql + scope + bm_sql, args + sargs + bm_args


def _range(start: str | None, end: str | None) -> tuple[str, list]:
    sql, args = "", []
    for val, op in ((start, ">="), (end, "<=")):
        if val:
            digits = val.replace("/", "")
            if not digits.isdigit() or len(digits) != 8:
                raise HTTPException(400, "فرمت تاریخ باید 1405/07/18 باشد")
            sql += f" AND jdate_key {op} ?"
            args.append(int(digits))
    return sql, args


BREAKDOWN_BY = {**DIMS, "month": "year_month", "day": "jdate_key", "product": "product_name", "customer": "customer_name"}
SALES_ONLY = "NOT is_promo AND NOT is_return"


def _jdate(key) -> str | None:
    return f"{key // 10000}/{key // 100 % 100:02d}/{key % 100:02d}" if key else None

