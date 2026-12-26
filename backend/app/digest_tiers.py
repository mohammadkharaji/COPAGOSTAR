"""Tiered Morning Digest reports for Branch Managers (مدیران شعب) and Supervisors (سرپرستان شعب).

Provides:
- Scoped DuckDB analytics with strict fail-closed isolation (`branch IN (...)` / `supervisor IN (...)`)
- Outlook-safe table-based HTML email charts using B Koodak (`EMAIL_FONT_FAMILY`)
- Automatic RBAC recipient resolution + optional extra recipients + missing-email diagnostics
- Config persistence in `DATA_DIR / "digest_tiers_config.json"`
- Scheduled morning dispatch (`maybe_send_scheduled_tier_digests`) in Asia/Tehran time
"""
from __future__ import annotations

from contextlib import closing
from datetime import datetime, timedelta, timezone
import html
import json
import logging
import os
from pathlib import Path
import re
from typing import Any
from zoneinfo import ZoneInfo

from . import config as app_config
from . import login_alerts, rbac
from .config import CORES, DEFAULT_CORE
from .digest_report import (
    _bar_section_html,
    _clean_branch_label,
    _daily_trend_chart_html,
    _jdate_ord,
    _table_columns,
    fa_billions,
    fa_digits,
    fa_int,
    fa_pct,
    format_jdate,
    format_ym,
)
from .digest_tiers_vip_bm import (
    BM_ALL_TARGET,
    BM_FIELDS,
    VIP_ALL_TARGET,
    VIP_FIELDS,
    collect_business_manager_data,
    collect_vip_data,
    render_business_manager_email,
    render_vip_email,
)
from .email_theme import (
    get_theme,
    render_anomalies_card,
    render_data_table,
    render_greeting_html,
    render_kpi_grid,
    render_monthly_comparison,
    render_note_banner,
    render_returns_card,
    wrap_report_email,
)
from .login_alerts import EMAIL_FONT_FAMILY
from .query_helpers import CHAIN_REGIONS_SET, SALES_ONLY, api_con, branch_filter_sql

logger = logging.getLogger("sr.digest_tiers")

VALID_TIERS: tuple[str, ...] = ("branch_manager", "supervisor", "vip", "business_manager")

TIER_LABELS: dict[str, str] = {
    "branch_manager": "مدیران شعب",
    "supervisor": "سرپرستان شعب",
    "vip": "واحد VIP",
    "business_manager": "مدیران بیزینس",
}

VIP_TIER_ROLES = frozenset({"مدیر VIP", "دستیار VIP", "سرپرست VIP"})
BM_TIER_ROLES = frozenset({"مدیر بیزینس", "دستیار بیزینس"})

CONFIG_FILE: Path | None = None

_EMAIL_RE = re.compile(r"^[^@\s\r\n]+@[^@\s\r\n]+\.[^@\s\r\n]+$")

TIER_FIELDS: dict[str, list[dict[str, Any]]] = {
    "branch_manager": [
        {
            "id": "kpi_summary",
            "label": "کارت‌های شاخص کلیدی شعبه (KPI)",
            "description": "فروش ناخالص ریالی، کارتن، مشتریان فعال، میانگین فاکتور و تعداد سرپرست/ویزیتور",
            "default": True,
        },
        {
            "id": "monthly_comparison",
            "label": "مقایسه ماه جاری با ماه قبل",
            "description": "نمودار مقایسه‌ای فروش ماه جاری شعبه در برابر ماه قبل و درصد رشد",
            "default": True,
        },
        {
            "id": "daily_trend",
            "label": "نمودار ستونی روند فروش ۷ روز اخیر",
            "description": "نمودار ستونی فروش روزانه شعبه به تفکیک تاریخ شمسی",
            "default": True,
        },
        {
            "id": "supervisors_performance",
            "label": "نمودار میله‌ای عملکرد سرپرستان شعبه",
            "description": "رتبه‌بندی سرپرستان زیرمجموعه با سهم درصدی و مبلغ ریالی",
            "default": True,
        },
        {
            "id": "visitors_performance",
            "label": "عملکرد ویزیتورهای شعبه (برتر و نیازمند پیگیری)",
            "description": "نمودار میله‌ای ویزیتورهای برتر و فهرست ویزیتورهای کم‌فروش یا غیرفعال",
            "default": True,
        },
        {
            "id": "top_brands",
            "label": "نمودار میله‌ای برندهای برتر شعبه",
            "description": "رتبه‌بندی برندهای پرفروش در سبد فروش شعبه",
            "default": True,
        },
        {
            "id": "returns_summary",
            "label": "خلاصه و نرخ مرجوعی شعبه",
            "description": "مبلغ کل مرجوعی شعبه و درصد آن نسبت به فروش ناخالص",
            "default": True,
        },
        {
            "id": "anomalies",
            "label": "رادار هشدارهای ناهنجاری شعبه",
            "description": "هشدارهای افت فروش روزانه و جهش نرخ مرجوعی اختصاصی شعبه",
            "default": True,
        },
    ],
    "supervisor": [
        {
            "id": "kpi_summary",
            "label": "کارت‌های شاخص کلیدی تیم سرپرستی (KPI)",
            "description": "فروش ناخالص تیم، کارتن، مشتریان فعال، تعداد ویزیتور و میانگین فاکتور روزانه",
            "default": True,
        },
        {
            "id": "monthly_comparison",
            "label": "مقایسه ماه جاری با ماه قبل تیم",
            "description": "نمودار مقایسه‌ای فروش ماه جاری تیم در برابر ماه قبل و درصد رشد",
            "default": True,
        },
        {
            "id": "daily_trend",
            "label": "نمودار ستونی روند فروش ۷ روز اخیر تیم",
            "description": "نمودار ستونی فروش روزانه تیم سرپرستی به تفکیک تاریخ شمسی",
            "default": True,
        },
        {
            "id": "visitors_performance",
            "label": "نمودار و جدول کامل عملکرد ویزیتورها",
            "description": "فروش (م.ر)، کارتن، مشتریان فعال، تعداد فاکتور، میانگین فاکتور روزانه و سهم درصدی",
            "default": True,
        },
        {
            "id": "top_brands",
            "label": "نمودار میله‌ای برندهای برتر تیم",
            "description": "رتبه‌بندی برندهای پرفروش در سبد فروش تیم سرپرستی",
            "default": True,
        },
        {
            "id": "returns_summary",
            "label": "خلاصه و نرخ مرجوعی تیم",
            "description": "مبلغ کل مرجوعی تیم و درصد آن نسبت به فروش ناخالص",
            "default": True,
        },
        {
            "id": "at_risk_customers",
            "label": "مشتریان در معرض ریزش تیم",
            "description": "مشتریان باارزش تیم که از چرخه خرید معمول عقب افتاده‌اند",
            "default": True,
        },
    ],
    "vip": VIP_FIELDS,
    "business_manager": BM_FIELDS,
}


def _con():
    return api_con()


def _validate_tier(tier: str) -> str:
    clean = str(tier or "").strip().lower()
    if clean not in VALID_TIERS:
        raise ValueError(f"سطح گزارش نامعتبر است: {tier}")
    return clean


def _is_valid_email(raw: Any) -> bool:
    s = str(raw or "").strip()
    return bool(s and len(s) <= 254 and _EMAIL_RE.match(s))


def normalize_tier_sections(tier: str, raw: Any) -> list[str]:
    t = _validate_tier(tier)
    fields = TIER_FIELDS[t]
    defaults = [f["id"] for f in fields if f.get("default")]
    if not isinstance(raw, list):
        return defaults
    ordered = [f["id"] for f in fields if f["id"] in raw]
    return ordered or defaults


def _config_path() -> Path:
    return CONFIG_FILE if CONFIG_FILE is not None else Path(app_config.DATA_DIR) / "digest_tiers_config.json"


def _default_tier_config(tier: str) -> dict[str, Any]:
    t = _validate_tier(tier)
    return {
        "enabled": False,
        "frequency": "daily",
        "schedule_hour": 8,
        "core": DEFAULT_CORE,
        "sections": [f["id"] for f in TIER_FIELDS[t] if f.get("default")],
        "top_n": 8,
        "custom_note": "",
        "auto_from_rbac": True,
        "excluded_rbac_users": [],
        "extra_recipients": [],
        "last_sent_at": None,
        "last_scheduled_date": None,
        "last_status": "never",
        "last_error": "",
        "last_sent_count": 0,
        "retry_date": None,
        "retry_attempts": 0,
        "next_retry_at": None,
    }


def _normalize_excluded_rbac_users(raw: Any) -> list[str]:
    if not isinstance(raw, list):
        return []
    out: list[str] = []
    seen: set[str] = set()
    for item in raw:
        val = str(item or "").strip().casefold()[:254]
        if not val or val in seen:
            continue
        seen.add(val)
        out.append(val)
        if len(out) >= 500:
            break
    return out


def _normalize_extra_recipients(raw: Any) -> list[dict[str, str]]:
    if not isinstance(raw, list):
        return []
    out: list[dict[str, str]] = []
    seen: set[tuple[str, str]] = set()
    for item in raw:
        if not isinstance(item, dict):
            continue
        target = str(item.get("target") or "").strip()[:120]
        email = str(item.get("email") or "").strip()[:254]
        label = str(item.get("label") or "").strip()[:120]
        if not target or not _is_valid_email(email):
            continue
        key = (target, email.casefold())
        if key in seen:
            continue
        seen.add(key)
        out.append({"target": target, "email": email, "label": label or target})
        if len(out) >= 100:
            break
    return out


def load_tiers_config() -> dict[str, dict[str, Any]]:
    base = {t: _default_tier_config(t) for t in VALID_TIERS}
    path = _config_path()
    if not path.exists():
        return base
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(raw, dict):
            for t in VALID_TIERS:
                sub = raw.get(t)
                if isinstance(sub, dict):
                    merged = _default_tier_config(t)
                    merged.update(sub)
                    merged["sections"] = normalize_tier_sections(t, merged.get("sections"))
                    merged["excluded_rbac_users"] = _normalize_excluded_rbac_users(merged.get("excluded_rbac_users"))
                    merged["extra_recipients"] = _normalize_extra_recipients(merged.get("extra_recipients"))
                    base[t] = merged
    except Exception:
        pass
    return base


def save_tiers_config(cfg: dict[str, dict[str, Any]]) -> dict[str, dict[str, Any]]:
    path = _config_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(cfg, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, path)
    return cfg


def _parse_json_list(raw: Any) -> list[str]:
    if isinstance(raw, list):
        return [str(x).strip() for x in raw if str(x or "").strip()]
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            return [str(x).strip() for x in parsed if str(x or "").strip()]
    except (TypeError, ValueError):
        pass
    return []


def _bm_product_groups_map() -> dict[str, list[str]]:
    """Return {manager_name: [product_group, ...]} from dim_business_manager (best-effort)."""
    try:
        con = _con()
    except Exception:
        return {}
    try:
        if not _table_exists(con, "dim_business_manager"):
            return {}
        rows = con.execute(
            "SELECT DISTINCT TRIM(manager_name), TRIM(product_group) "
            "FROM dim_business_manager "
            "WHERE manager_name IS NOT NULL AND TRIM(manager_name) <> '' "
            "AND product_group IS NOT NULL AND TRIM(product_group) <> '' "
            "ORDER BY 1, 2"
        ).fetchall()
        out: dict[str, list[str]] = {}
        for mgr, pg in rows:
            out.setdefault(str(mgr), []).append(str(pg))
        return out
    except Exception:
        return {}
    finally:
        try:
            con.close()
        except Exception:
            pass


def _resolve_tier_recipients_with_excluded(
    tier: str,
    tier_cfg: dict[str, Any] | None = None,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]]]:
    """Resolve (resolved_recipients, missing_email_users, excluded_recipients) from RBAC + extra_recipients."""
    t = _validate_tier(tier)
    cfg = tier_cfg if tier_cfg is not None else load_tiers_config()[t]
    core_code = cfg.get("core") if cfg.get("core") in CORES else DEFAULT_CORE
    auto_from_rbac = bool(cfg.get("auto_from_rbac", True))
    excluded_set = set(_normalize_excluded_rbac_users(cfg.get("excluded_rbac_users")))
    bm_pg_map = _bm_product_groups_map() if t == "business_manager" else {}

    resolved: list[dict[str, Any]] = []
    missing: list[dict[str, Any]] = []
    excluded: list[dict[str, Any]] = []
    seen_keys: set[tuple[str, tuple[str, ...]]] = set()

    if auto_from_rbac:
        try:
            con = rbac.connect(create=False)
        except Exception:
            con = None
        if con is not None:
            with closing(con):
                try:
                    u_cols = rbac.table_columns(con, "users")
                    r_cols = rbac.table_columns(con, "roles")
                except Exception:
                    u_cols, r_cols = set(), set()

                if "users" and u_cols and r_cols:
                    email_sel = "u.email" if "email" in u_cols else "'' AS email"
                    sup_sel = "u.supervisors" if "supervisors" in u_cols else "'[]' AS supervisors"
                    br_sel = "u.branches" if "branches" in u_cols else "'[]' AS branches"
                    ts_sel = "u.trade_supervisors" if "trade_supervisors" in u_cols else "'[]' AS trade_supervisors"
                    bm_sel = "u.business_managers" if "business_managers" in u_cols else "'[]' AS business_managers"
                    disp_sel = "u.display_name" if "display_name" in u_cols else "'' AS display_name"
                    scope_sel = "r.scope_mode" if "scope_mode" in r_cols else "'all' AS scope_mode"
                    cores_sel = "r.cores" if "cores" in r_cols else "'[\"kg\"]' AS cores"
                    pages_sel = "r.pages" if "pages" in r_cols else "'[]' AS pages"
                    admin_sel = "r.is_admin" if "is_admin" in r_cols else "0 AS is_admin"
                    rows = con.execute(
                        f"""
                        SELECT
                            u.username,
                            {disp_sel},
                            {email_sel},
                            {br_sel},
                            {sup_sel},
                            r.name AS role_name,
                            {scope_sel},
                            {cores_sel},
                            {ts_sel},
                            {bm_sel},
                            {pages_sel},
                            {admin_sel}
                        FROM users u
                        JOIN roles r ON r.id = u.role_id
                        WHERE u.is_active = 1
                        ORDER BY u.username ASC
                        """
                    ).fetchall()

                    for row in rows:
                        username = str(row[0] or "").strip()
                        display_name = str(row[1] or "").strip()
                        email = str(row[2] or "").strip()
                        branches = _parse_json_list(row[3])
                        supervisors = _parse_json_list(row[4])
                        role_name = str(row[5] or "").strip()
                        scope_mode = str(row[6] or "").strip().lower()
                        role_cores = _parse_json_list(row[7])
                        trade_supervisors = _parse_json_list(row[8])
                        business_managers = _parse_json_list(row[9])
                        role_pages = _parse_json_list(row[10])
                        is_admin_role = bool(row[11])

                        if role_cores and core_code not in role_cores:
                            continue

                        if t == "branch_manager":
                            if scope_mode != "branch" or not branches:
                                continue
                            targets = branches
                            scoped_branches = branches
                        elif t == "supervisor":
                            if scope_mode != "supervisor" or not supervisors:
                                continue
                            targets = supervisors
                            scoped_branches = branches
                        elif t == "vip":
                            is_vip_role = role_name in VIP_TIER_ROLES or (
                                "vip_customers" in role_pages
                                and not is_admin_role
                                and "overview" not in role_pages
                            )
                            if not is_vip_role:
                                continue
                            # Managers and assistants (مدیر VIP، دستیار VIP) receive full manager-level VIP report
                            # unless explicitly restricted to specific trade_supervisors.
                            targets = trade_supervisors if trade_supervisors else [VIP_ALL_TARGET]
                            scoped_branches = branches
                        else:  # business_manager
                            is_bm_role = role_name in BM_TIER_ROLES or (
                                bool(business_managers) and not is_admin_role
                            )
                            if not is_bm_role or not business_managers:
                                continue
                            # Both مدیر بیزینس and دستیار بیزینس receive the full manager-level report for their assigned managers.
                            targets = business_managers
                            scoped_branches = []

                        is_excluded = bool(
                            (username and username.casefold() in excluded_set)
                            or (email and email.casefold() in excluded_set)
                        )
                        if is_excluded:
                            rec_pgs: list[str] = []
                            if t == "business_manager":
                                for m in targets:
                                    for pg in bm_pg_map.get(m, []):
                                        if pg not in rec_pgs:
                                            rec_pgs.append(pg)
                            excluded.append(
                                {
                                    "source": "rbac",
                                    "username": username,
                                    "display_name": display_name or username,
                                    "role": role_name,
                                    "email": email,
                                    "targets": targets,
                                    "product_groups": rec_pgs,
                                }
                            )
                            continue

                        if not _is_valid_email(email):
                            missing.append(
                                {
                                    "username": username,
                                    "display_name": display_name or username,
                                    "role": role_name,
                                    "targets": targets,
                                }
                            )
                            continue

                        dedupe_key = (email.casefold(), tuple(targets))
                        if dedupe_key in seen_keys:
                            continue
                        seen_keys.add(dedupe_key)
                        rec_pgs = []
                        if t == "business_manager":
                            for m in targets:
                                for pg in bm_pg_map.get(m, []):
                                    if pg not in rec_pgs:
                                        rec_pgs.append(pg)
                        resolved.append(
                            {
                                "source": "rbac",
                                "username": username,
                                "display_name": display_name or username,
                                "role": role_name,
                                "email": email,
                                "targets": targets,
                                "branches": scoped_branches,
                                "label": display_name or "، ".join(targets),
                                **({"product_groups": rec_pgs} if t == "business_manager" else {}),
                            }
                        )

    for extra in _normalize_extra_recipients(cfg.get("extra_recipients")):
        targets = [extra["target"]]
        dedupe_key = (extra["email"].casefold(), tuple(targets))
        if dedupe_key in seen_keys:
            continue
        seen_keys.add(dedupe_key)
        rec_pgs = []
        if t == "business_manager":
            for m in targets:
                for pg in bm_pg_map.get(m, []):
                    if pg not in rec_pgs:
                        rec_pgs.append(pg)
        resolved.append(
            {
                "source": "extra",
                "username": "",
                "display_name": extra["label"],
                "role": TIER_LABELS[t],
                "email": extra["email"],
                "targets": targets,
                "branches": targets if t == "branch_manager" else [],
                "label": extra["label"],
                **({"product_groups": rec_pgs} if t == "business_manager" else {}),
            }
        )

    return resolved, missing, excluded


def resolve_tier_recipients(
    tier: str,
    tier_cfg: dict[str, Any] | None = None,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Resolve (resolved_recipients, missing_email_users) from RBAC + extra_recipients."""
    resolved, missing, _excluded = _resolve_tier_recipients_with_excluded(tier, tier_cfg)
    return resolved, missing


def get_tier_config(tier: str) -> dict[str, Any]:
    t = _validate_tier(tier)
    cfg = load_tiers_config()[t]
    resolved, missing, excluded = _resolve_tier_recipients_with_excluded(t, cfg)
    return {
        **cfg,
        "tier": t,
        "tier_label": TIER_LABELS[t],
        "sections": normalize_tier_sections(t, cfg.get("sections")),
        "excluded_rbac_users": _normalize_excluded_rbac_users(cfg.get("excluded_rbac_users")),
        "available_fields": TIER_FIELDS[t],
        "resolved_recipients": resolved,
        "excluded_recipients": excluded,
        "missing_email_users": missing,
    }


def update_tier_config(tier: str, payload: dict[str, Any]) -> dict[str, Any]:
    t = _validate_tier(tier)
    all_cfg = load_tiers_config()
    cfg = all_cfg[t]

    if "enabled" in payload:
        cfg["enabled"] = bool(payload["enabled"])
    if "frequency" in payload and payload["frequency"] in ("daily", "weekly"):
        cfg["frequency"] = payload["frequency"]
    if "schedule_hour" in payload:
        try:
            cfg["schedule_hour"] = max(0, min(23, int(payload["schedule_hour"])))
        except (TypeError, ValueError):
            pass
    if "core" in payload and payload["core"] in CORES:
        cfg["core"] = payload["core"]
    if "sections" in payload:
        cfg["sections"] = normalize_tier_sections(t, payload["sections"])
    if "top_n" in payload:
        try:
            cfg["top_n"] = max(3, min(15, int(payload["top_n"])))
        except (TypeError, ValueError):
            pass
    if "custom_note" in payload:
        cfg["custom_note"] = str(payload["custom_note"] or "").strip()[:300]
    if "auto_from_rbac" in payload:
        cfg["auto_from_rbac"] = bool(payload["auto_from_rbac"])
    if "excluded_rbac_users" in payload:
        cfg["excluded_rbac_users"] = _normalize_excluded_rbac_users(payload["excluded_rbac_users"])
    if "extra_recipients" in payload:
        cfg["extra_recipients"] = _normalize_extra_recipients(payload["extra_recipients"])

    all_cfg[t] = cfg
    save_tiers_config(all_cfg)
    return get_tier_config(t)


def list_tier_targets(con, tier: str, core_code: str = DEFAULT_CORE) -> list[str]:
    """Return available target names for preview dropdowns across all digest tiers."""
    t = _validate_tier(tier)
    if t == "vip":
        out = [VIP_ALL_TARGET]
        if _table_exists(con, "dim_vip_customer"):
            rows = con.execute(
                "SELECT DISTINCT trade_supervisor FROM dim_vip_customer "
                "WHERE trade_supervisor IS NOT NULL AND TRIM(trade_supervisor) <> '' ORDER BY 1 ASC"
            ).fetchall()
            out.extend(str(r[0]).strip() for r in rows if str(r[0] or "").strip())
        return out
    if t == "business_manager":
        if not _table_exists(con, "dim_business_manager"):
            return []
        rows = con.execute(
            "SELECT DISTINCT manager_name FROM dim_business_manager "
            "WHERE manager_name IS NOT NULL AND TRIM(manager_name) <> '' ORDER BY 1 ASC"
        ).fetchall()
        names = [str(r[0]).strip() for r in rows if str(r[0] or "").strip()]
        return [*names, BM_ALL_TARGET] if names else []
    db_core = CORES.get(core_code, core_code)
    cols = _table_columns(con, "fact_sales")
    if not cols:
        return []
    col = "branch" if t == "branch_manager" else "supervisor"
    if col not in cols:
        return []
    rows = con.execute(
        f"""
        SELECT DISTINCT {col}
        FROM fact_sales
        WHERE core = ? AND {col} IS NOT NULL AND TRIM(CAST({col} AS VARCHAR)) <> ''
        ORDER BY {col} ASC
        """,
        [db_core],
    ).fetchall()
    return [str(r[0]).strip() for r in rows if str(r[0] or "").strip()]


def _table_exists(con, table_name: str) -> bool:
    try:
        row = con.execute(
            "SELECT COUNT(*) FROM information_schema.tables WHERE table_name = ?",
            [table_name],
        ).fetchone()
        return bool(row and row[0])
    except Exception:
        return False


def _sales_and_return_exprs(cols: set[str]) -> tuple[str, str]:
    if "is_promo" in cols and "is_return" in cols:
        return SALES_ONLY, "COALESCE(is_return, FALSE)"
    parts: list[str] = []
    if "is_promo" in cols:
        parts.append("NOT COALESCE(is_promo, FALSE)")
    if "is_return" in cols:
        parts.append("NOT COALESCE(is_return, FALSE)")
    sales_cond = " AND ".join(parts) if parts else "TRUE"
    ret_cond = "COALESCE(is_return, FALSE)" if "is_return" in cols else "FALSE"
    return sales_cond, ret_cond


def _visitor_sql_cols(cols: set[str]) -> tuple[str | None, str | None]:
    name_col = "visitor" if "visitor" in cols else ("visitor_name" if "visitor_name" in cols else None)
    code_col = "visitor_code" if "visitor_code" in cols else None
    return code_col, name_col


def _branch_predicate(con, core_code: str, branches: list[str]) -> tuple[str, list[Any]]:
    if (
        core_code == "ch"
        and any(b in CHAIN_REGIONS_SET for b in branches)
        and _table_exists(con, "fact_target_chain")
    ):
        return branch_filter_sql(core_code, branches)
    placeholders = ",".join("?" for _ in branches)
    return f"branch IN ({placeholders})", list(branches)


def _query_monthly_comparison(
    con,
    where_sql: str,
    where_args: list[Any],
    sales_cond: str,
    has_ym: bool,
) -> dict[str, Any] | None:
    ym_expr = "CAST(year_month AS VARCHAR)" if has_ym else "CAST(CAST(jdate_key AS BIGINT) / 100 AS VARCHAR)"
    m_rows = con.execute(
        f"""
        SELECT
            {ym_expr} AS ym,
            SUM(CASE WHEN {sales_cond} THEN COALESCE(rial_vat, 0) ELSE 0 END) AS s
        FROM fact_sales
        WHERE {where_sql} AND jdate_key IS NOT NULL
        GROUP BY ym
        HAVING s > 0
        ORDER BY ym DESC
        LIMIT 2
        """,
        where_args,
    ).fetchall()
    if not m_rows:
        return None
    cur_ym, cur_s = str(m_rows[0][0]), round(float(m_rows[0][1] or 0), 0)
    prev_ym, prev_s = (
        (str(m_rows[1][0]), round(float(m_rows[1][1] or 0), 0))
        if len(m_rows) > 1
        else (None, 0.0)
    )
    growth_pct = round(((cur_s - prev_s) / prev_s) * 100.0, 1) if prev_s > 0 else None
    return {
        "current_ym": cur_ym,
        "current_label": format_ym(cur_ym),
        "current_rial": cur_s,
        "prev_ym": prev_ym,
        "prev_label": format_ym(prev_ym) if prev_ym else None,
        "prev_rial": prev_s,
        "growth_pct": growth_pct,
    }


def _query_daily_trend(
    con,
    where_sql: str,
    where_args: list[Any],
    sales_cond: str,
) -> list[dict[str, Any]]:
    d_rows = con.execute(
        f"""
        SELECT
            CAST(jdate_key AS BIGINT) AS jk,
            SUM(CASE WHEN {sales_cond} THEN COALESCE(rial_vat, 0) ELSE 0 END) AS s
        FROM fact_sales
        WHERE {where_sql} AND jdate_key IS NOT NULL
        GROUP BY jk
        HAVING s > 0
        ORDER BY jk DESC
        LIMIT 7
        """,
        where_args,
    ).fetchall()
    d_rows.reverse()
    return [
        {"date_key": str(jk), "label": format_jdate(jk, short=True), "rial": round(float(s or 0), 0)}
        for jk, s in d_rows
    ]


def _query_top_brands(
    con,
    where_sql: str,
    where_args: list[Any],
    sales_cond: str,
    qty_expr: str,
    gross: float,
    limit: int,
) -> list[dict[str, Any]]:
    br_rows = con.execute(
        f"""
        SELECT
            brand,
            SUM(CASE WHEN {sales_cond} THEN COALESCE(rial_vat, 0) ELSE 0 END) AS s,
            {qty_expr} AS q
        FROM fact_sales
        WHERE {where_sql} AND brand IS NOT NULL AND brand <> ''
        GROUP BY brand
        HAVING s > 0
        ORDER BY s DESC
        LIMIT ?
        """,
        [*where_args, limit],
    ).fetchall()
    return [
        {
            "brand": str(b),
            "rial": round(float(s or 0), 0),
            "qty": round(float(q or 0), 0),
            "share_pct": round((float(s or 0) / gross) * 100.0, 1) if gross > 0 else 0.0,
        }
        for b, s, q in br_rows
    ]


def _query_visitors_metrics(
    con,
    where_sql: str,
    where_args: list[Any],
    sales_cond: str,
    cols: set[str],
    gross: float,
    max_ord: int,
) -> list[dict[str, Any]]:
    code_col, name_col = _visitor_sql_cols(cols)
    if not code_col and not name_col:
        return []
    key_col = code_col or name_col
    label_expr = f"ANY_VALUE(COALESCE(NULLIF(TRIM(CAST({name_col} AS VARCHAR)), ''), CAST({code_col} AS VARCHAR)))" if (code_col and name_col) else f"CAST({key_col} AS VARCHAR)"
    sup_expr = "ANY_VALUE(COALESCE(supervisor, ''))" if "supervisor" in cols else "''"
    qty_expr = f"SUM(CASE WHEN {sales_cond} THEN COALESCE(qty, 0) ELSE 0 END)" if "qty" in cols else "0.0"
    cust_expr = f"COUNT(DISTINCT CASE WHEN {sales_cond} THEN customer_code END)" if "customer_code" in cols else "0"
    inv_expr = f"COUNT(DISTINCT CASE WHEN {sales_cond} THEN invoice_code END)" if "invoice_code" in cols else "0"
    days_expr = (
        f"COUNT(DISTINCT CASE WHEN {sales_cond} AND jdate_key IS NOT NULL THEN CAST(jdate_key AS BIGINT) END)"
        if "jdate_key" in cols
        else "0"
    )
    last_jk_expr = (
        f"MAX(CASE WHEN {sales_cond} THEN CAST(jdate_key AS BIGINT) END)"
        if "jdate_key" in cols
        else "NULL"
    )

    rows = con.execute(
        f"""
        SELECT
            CAST({key_col} AS VARCHAR) AS vkey,
            {label_expr} AS vname,
            {sup_expr} AS sup,
            SUM(CASE WHEN {sales_cond} THEN COALESCE(rial_vat, 0) ELSE 0 END) AS s,
            {qty_expr} AS q,
            {cust_expr} AS custs,
            {inv_expr} AS invs,
            {days_expr} AS active_days,
            {last_jk_expr} AS last_jk
        FROM fact_sales
        WHERE {where_sql} AND {key_col} IS NOT NULL AND TRIM(CAST({key_col} AS VARCHAR)) <> ''
        GROUP BY vkey
        ORDER BY s DESC
        """,
        where_args,
    ).fetchall()

    items: list[dict[str, Any]] = []
    for vkey, vname, sup, s, q, custs, invs, active_days, last_jk in rows:
        sales_val = round(float(s or 0), 0)
        inv_i = int(invs or 0)
        days_i = int(active_days or 0)
        l_ord = _jdate_ord(int(last_jk)) if last_jk else None
        days_since = max(0, max_ord - l_ord) if (max_ord > 0 and l_ord is not None) else None
        items.append(
            {
                "visitor_code": str(vkey),
                "visitor": str(vname or vkey),
                "supervisor": str(sup or ""),
                "rial": sales_val,
                "qty": round(float(q or 0), 0),
                "customers": int(custs or 0),
                "invoices": inv_i,
                "active_days": days_i,
                "avg_daily_invoices": round(inv_i / days_i, 1) if days_i > 0 else 0.0,
                "share_pct": round((sales_val / gross) * 100.0, 1) if gross > 0 else 0.0,
                "last_date_key": str(last_jk) if last_jk else None,
                "days_since_last": days_since,
            }
        )
    return items


def collect_branch_manager_data(
    con,
    core_code: str,
    branches: list[str],
    sections: list[str],
    top_n: int = 8,
    anomalies_fn=None,
) -> dict[str, Any]:
    """Collect strictly branch-scoped analytics for a Branch Manager digest (fail closed)."""
    clean_branches = [str(b).strip() for b in (branches or []) if str(b or "").strip()]
    db_core = CORES.get(core_code, core_code)
    sec_set = set(normalize_tier_sections("branch_manager", sections))
    limit = max(3, min(15, int(top_n or 8)))

    summary: dict[str, Any] = {
        "tier": "branch_manager",
        "core_code": core_code,
        "core_label": "فروشگاه‌های زنجیره‌ای" if core_code == "ch" else "کوپا گستر (مویرگی)",
        "branches": clean_branches,
        "scope_label": "، ".join(_clean_branch_label(b) for b in clean_branches) if clean_branches else "—",
        "last_date_key": None,
        "gross_rial": 0.0,
        "qty_cartons": 0.0,
        "customers": 0,
        "invoices": 0,
        "avg_invoice_rial": 0.0,
        "supervisors_count": 0,
        "visitors_count": 0,
        "returns_rial": 0.0,
        "return_rate_pct": 0.0,
        "monthly_comparison": None,
        "daily_trend": [],
        "supervisors_performance": [],
        "top_visitors": [],
        "low_visitors": [],
        "top_brands": [],
        "anomalies": [],
    }

    # Fail closed if branch scope is empty
    if not clean_branches:
        return summary

    cols = _table_columns(con, "fact_sales")
    if not cols or "branch" not in cols:
        return summary

    sales_cond, ret_cond = _sales_and_return_exprs(cols)
    br_cond, br_args = _branch_predicate(con, core_code, clean_branches)
    where_sql = f"core = ? AND {br_cond}"
    where_args: list[Any] = [db_core, *br_args]

    has_qty = "qty" in cols
    has_inv = "invoice_code" in cols
    has_ym = "year_month" in cols
    has_sup = "supervisor" in cols
    code_col, name_col = _visitor_sql_cols(cols)
    vis_key_col = code_col or name_col

    qty_expr = f"SUM(CASE WHEN {sales_cond} THEN COALESCE(qty, 0) ELSE 0 END)" if has_qty else "0.0"
    cust_expr = f"COUNT(DISTINCT CASE WHEN {sales_cond} THEN customer_code END)" if "customer_code" in cols else "0"
    inv_expr = f"COUNT(DISTINCT CASE WHEN {sales_cond} THEN invoice_code END)" if has_inv else "0"
    sup_cnt_expr = (
        f"COUNT(DISTINCT CASE WHEN {sales_cond} AND supervisor IS NOT NULL AND supervisor <> '' THEN supervisor END)"
        if has_sup
        else "0"
    )
    vis_cnt_expr = (
        f"COUNT(DISTINCT CASE WHEN {sales_cond} AND {vis_key_col} IS NOT NULL AND TRIM(CAST({vis_key_col} AS VARCHAR)) <> '' THEN {vis_key_col} END)"
        if vis_key_col
        else "0"
    )
    jk_expr = "MAX(CAST(jdate_key AS BIGINT))" if "jdate_key" in cols else "NULL"

    row = con.execute(
        f"""
        SELECT
            SUM(CASE WHEN {sales_cond} THEN COALESCE(rial_vat, 0) ELSE 0 END),
            {qty_expr},
            {cust_expr},
            {inv_expr},
            SUM(CASE WHEN {ret_cond} THEN ABS(COALESCE(rial_vat, 0)) ELSE 0 END),
            {jk_expr},
            {sup_cnt_expr},
            {vis_cnt_expr}
        FROM fact_sales
        WHERE {where_sql}
        """,
        where_args,
    ).fetchone()

    gross = round(float(row[0] or 0), 0)
    qty_c = round(float(row[1] or 0), 0)
    customers = int(row[2] or 0)
    invoices = int(row[3] or 0)
    ret_rial = round(float(row[4] or 0), 0)
    last_jk = row[5]
    sup_cnt = int(row[6] or 0)
    vis_cnt = int(row[7] or 0)
    max_ord = _jdate_ord(int(last_jk)) if last_jk else 0

    summary["gross_rial"] = gross
    summary["qty_cartons"] = qty_c
    summary["customers"] = customers
    summary["invoices"] = invoices
    summary["avg_invoice_rial"] = round(gross / invoices, 0) if invoices > 0 else 0.0
    summary["returns_rial"] = ret_rial
    summary["return_rate_pct"] = round((ret_rial / gross) * 100.0, 2) if gross > 0 else 0.0
    summary["last_date_key"] = str(last_jk) if last_jk else None
    summary["supervisors_count"] = sup_cnt
    summary["visitors_count"] = vis_cnt

    if "monthly_comparison" in sec_set and "jdate_key" in cols:
        summary["monthly_comparison"] = _query_monthly_comparison(con, where_sql, where_args, sales_cond, has_ym)

    if "daily_trend" in sec_set and "jdate_key" in cols:
        summary["daily_trend"] = _query_daily_trend(con, where_sql, where_args, sales_cond)

    if "supervisors_performance" in sec_set and has_sup:
        sup_vis_expr = (
            f"COUNT(DISTINCT CASE WHEN {sales_cond} THEN {vis_key_col} END)" if vis_key_col else "0"
        )
        s_rows = con.execute(
            f"""
            SELECT
                supervisor,
                SUM(CASE WHEN {sales_cond} THEN COALESCE(rial_vat, 0) ELSE 0 END) AS s,
                {qty_expr} AS q,
                {sup_vis_expr} AS vcnt,
                {cust_expr} AS ccnt
            FROM fact_sales
            WHERE {where_sql} AND supervisor IS NOT NULL AND TRIM(CAST(supervisor AS VARCHAR)) <> ''
            GROUP BY supervisor
            HAVING s > 0
            ORDER BY s DESC
            LIMIT ?
            """,
            [*where_args, limit],
        ).fetchall()
        summary["supervisors_performance"] = [
            {
                "supervisor": str(sup),
                "rial": round(float(s or 0), 0),
                "qty": round(float(q or 0), 0),
                "visitors": int(vcnt or 0),
                "customers": int(ccnt or 0),
                "share_pct": round((float(s or 0) / gross) * 100.0, 1) if gross > 0 else 0.0,
                "meta": f"{fa_int(vcnt)} ویزیتور" if int(vcnt or 0) > 0 else "",
            }
            for sup, s, q, vcnt, ccnt in s_rows
        ]

    if "visitors_performance" in sec_set:
        all_vis = _query_visitors_metrics(con, where_sql, where_args, sales_cond, cols, gross, max_ord or 0)
        active_vis = [v for v in all_vis if v["rial"] > 0]
        summary["top_visitors"] = active_vis[:limit]

        # Identify low-performing or inactive visitors (bottom performers or >= 7 days without sale)
        if len(all_vis) > 1:
            top_codes = {v["visitor_code"] for v in summary["top_visitors"][: max(1, min(3, len(all_vis) - 1))]}
            inactive_or_low = [
                v for v in all_vis
                if v["visitor_code"] not in top_codes
                and (v["rial"] <= 0 or (v["days_since_last"] is not None and v["days_since_last"] >= 7))
            ]
            if not inactive_or_low:
                # Fallback to lowest-selling visitors outside the top slice
                tail = [v for v in reversed(all_vis) if v["visitor_code"] not in top_codes]
                inactive_or_low = tail[: min(5, limit)]
            else:
                inactive_or_low.sort(key=lambda x: (x["rial"], -(x["days_since_last"] or 0)))
                inactive_or_low = inactive_or_low[: min(5, limit)]
            summary["low_visitors"] = inactive_or_low

    if "top_brands" in sec_set and "brand" in cols:
        summary["top_brands"] = _query_top_brands(con, where_sql, where_args, sales_cond, qty_expr, gross, limit)

    if "anomalies" in sec_set:
        fn = anomalies_fn
        if fn is None:
            try:
                from . import intelligence as _intel
                fn = _intel.compute_anomalies
            except Exception:
                fn = None
        if fn is not None:
            try:
                raw_anoms = fn(con, db_core, scope_where=br_cond, scope_args=br_args)[:6]
                cleaned = []
                for a in raw_anoms:
                    item = dict(a)
                    item["title"] = str(item.get("title", "")).replace("شعبه شعبه ", "شعبه ")
                    cleaned.append(item)
                summary["anomalies"] = cleaned
            except Exception:
                summary["anomalies"] = []

    return summary


def collect_supervisor_data(
    con,
    core_code: str,
    supervisors: list[str],
    sections: list[str],
    top_n: int = 8,
    branches: list[str] | None = None,
) -> dict[str, Any]:
    """Collect strictly supervisor-scoped analytics for a Supervisor digest (fail closed)."""
    clean_sups = [str(s).strip() for s in (supervisors or []) if str(s or "").strip()]
    clean_branches = [str(b).strip() for b in (branches or []) if str(b or "").strip()]
    db_core = CORES.get(core_code, core_code)
    sec_set = set(normalize_tier_sections("supervisor", sections))
    limit = max(3, min(15, int(top_n or 8)))

    summary: dict[str, Any] = {
        "tier": "supervisor",
        "core_code": core_code,
        "core_label": "فروشگاه‌های زنجیره‌ای" if core_code == "ch" else "کوپا گستر (مویرگی)",
        "supervisors": clean_sups,
        "branches": clean_branches,
        "scope_label": "، ".join(clean_sups) if clean_sups else "—",
        "last_date_key": None,
        "gross_rial": 0.0,
        "qty_cartons": 0.0,
        "customers": 0,
        "invoices": 0,
        "avg_invoice_rial": 0.0,
        "avg_daily_invoices": 0.0,
        "visitors_count": 0,
        "returns_rial": 0.0,
        "return_rate_pct": 0.0,
        "monthly_comparison": None,
        "daily_trend": [],
        "visitors_performance": [],
        "top_brands": [],
        "at_risk_customers": [],
    }

    # Fail closed if supervisor scope is empty
    if not clean_sups:
        return summary

    cols = _table_columns(con, "fact_sales")
    if not cols or "supervisor" not in cols:
        return summary

    sales_cond, ret_cond = _sales_and_return_exprs(cols)
    sup_placeholders = ",".join("?" for _ in clean_sups)
    where_sql = f"core = ? AND supervisor IN ({sup_placeholders})"
    where_args: list[Any] = [db_core, *clean_sups]

    if clean_branches and "branch" in cols:
        br_cond, br_args = _branch_predicate(con, core_code, clean_branches)
        where_sql += f" AND {br_cond}"
        where_args.extend(br_args)

    has_qty = "qty" in cols
    has_inv = "invoice_code" in cols
    has_ym = "year_month" in cols
    code_col, name_col = _visitor_sql_cols(cols)
    vis_key_col = code_col or name_col

    qty_expr = f"SUM(CASE WHEN {sales_cond} THEN COALESCE(qty, 0) ELSE 0 END)" if has_qty else "0.0"
    cust_expr = f"COUNT(DISTINCT CASE WHEN {sales_cond} THEN customer_code END)" if "customer_code" in cols else "0"
    inv_expr = f"COUNT(DISTINCT CASE WHEN {sales_cond} THEN invoice_code END)" if has_inv else "0"
    vis_cnt_expr = (
        f"COUNT(DISTINCT CASE WHEN {sales_cond} AND {vis_key_col} IS NOT NULL AND TRIM(CAST({vis_key_col} AS VARCHAR)) <> '' THEN {vis_key_col} END)"
        if vis_key_col
        else "0"
    )
    jk_expr = "MAX(CAST(jdate_key AS BIGINT))" if "jdate_key" in cols else "NULL"

    row = con.execute(
        f"""
        SELECT
            SUM(CASE WHEN {sales_cond} THEN COALESCE(rial_vat, 0) ELSE 0 END),
            {qty_expr},
            {cust_expr},
            {inv_expr},
            SUM(CASE WHEN {ret_cond} THEN ABS(COALESCE(rial_vat, 0)) ELSE 0 END),
            {jk_expr},
            {vis_cnt_expr}
        FROM fact_sales
        WHERE {where_sql}
        """,
        where_args,
    ).fetchone()

    gross = round(float(row[0] or 0), 0)
    qty_c = round(float(row[1] or 0), 0)
    customers = int(row[2] or 0)
    invoices = int(row[3] or 0)
    ret_rial = round(float(row[4] or 0), 0)
    last_jk = row[5]
    vis_cnt = int(row[6] or 0)
    max_ord = _jdate_ord(int(last_jk)) if last_jk else 0

    summary["gross_rial"] = gross
    summary["qty_cartons"] = qty_c
    summary["customers"] = customers
    summary["invoices"] = invoices
    summary["avg_invoice_rial"] = round(gross / invoices, 0) if invoices > 0 else 0.0
    summary["returns_rial"] = ret_rial
    summary["return_rate_pct"] = round((ret_rial / gross) * 100.0, 2) if gross > 0 else 0.0
    summary["last_date_key"] = str(last_jk) if last_jk else None
    summary["visitors_count"] = vis_cnt

    # Always compute visitor metrics when visitors_performance or kpi_summary is enabled
    all_vis = _query_visitors_metrics(con, where_sql, where_args, sales_cond, cols, gross, max_ord or 0)
    tot_vis_inv = sum(v["invoices"] for v in all_vis)
    tot_vis_days = sum(v["active_days"] for v in all_vis)
    summary["avg_daily_invoices"] = round(tot_vis_inv / tot_vis_days, 1) if tot_vis_days > 0 else 0.0

    if "visitors_performance" in sec_set:
        summary["visitors_performance"] = all_vis

    if "monthly_comparison" in sec_set and "jdate_key" in cols:
        summary["monthly_comparison"] = _query_monthly_comparison(con, where_sql, where_args, sales_cond, has_ym)

    if "daily_trend" in sec_set and "jdate_key" in cols:
        summary["daily_trend"] = _query_daily_trend(con, where_sql, where_args, sales_cond)

    if "top_brands" in sec_set and "brand" in cols:
        summary["top_brands"] = _query_top_brands(con, where_sql, where_args, sales_cond, qty_expr, gross, limit)

    if "at_risk_customers" in sec_set and last_jk and "customer_code" in cols and max_ord:
        cname_expr = "ANY_VALUE(COALESCE(customer_name, customer_code))" if "customer_name" in cols else "customer_code"
        v_expr = (
            f"ANY_VALUE(COALESCE({name_col}, '—'))"
            if name_col
            else ("ANY_VALUE(COALESCE(branch, '—'))" if "branch" in cols else "'—'")
        )
        c_rows = con.execute(
            f"""
            SELECT
                customer_code,
                {cname_expr} AS cname,
                {v_expr} AS owner_label,
                MIN(CAST(jdate_key AS BIGINT)) AS first_jk,
                MAX(CAST(jdate_key AS BIGINT)) AS last_jk,
                COUNT(DISTINCT CAST(jdate_key AS BIGINT)) AS order_days,
                SUM(CASE WHEN {sales_cond} THEN COALESCE(rial_vat, 0) ELSE 0 END) AS total_rial
            FROM fact_sales
            WHERE {where_sql} AND customer_code IS NOT NULL AND customer_code <> ''
            GROUP BY customer_code
            HAVING order_days >= 2 AND total_rial > 0
            ORDER BY total_rial DESC
            LIMIT 250
            """,
            where_args,
        ).fetchall()

        at_risk: list[dict[str, Any]] = []
        for code, cname, owner_label, first_jk, c_last_jk, order_days, total_rial in c_rows:
            f_ord = _jdate_ord(first_jk) or max_ord
            l_ord = _jdate_ord(c_last_jk) or max_ord
            days_since = max(0, max_ord - l_ord)
            span = max(1, l_ord - f_ord)
            avg_cycle = round(span / max(1, int(order_days) - 1), 1)
            if days_since >= max(14, avg_cycle * 1.45):
                ratio = round(days_since / max(7.0, avg_cycle), 2)
                at_risk.append(
                    {
                        "customer_code": str(code),
                        "customer_name": str(cname),
                        "visitor": str(owner_label or "—"),
                        "total_rial": round(float(total_rial or 0), 0),
                        "days_since_last": days_since,
                        "overdue_ratio": ratio,
                        "churn_risk": "high" if ratio >= 1.8 else "medium",
                    }
                )
        at_risk.sort(key=lambda x: (-x["total_rial"], -x["overdue_ratio"]))
        summary["at_risk_customers"] = at_risk[:limit]

    return summary


# ---------- Outlook-safe HTML rendering ----------


def _note_block_html(custom_note: str) -> str:
    return render_note_banner(custom_note)


def _kpi_strip_html(kpi_cards: list[tuple[str, str, str, str, str]]) -> str:
    return render_kpi_grid(kpi_cards)


def _monthly_comparison_html(mc: dict[str, Any] | None, accent: str, accent_tint: str, title: str) -> str:
    return render_monthly_comparison(mc, accent=accent, accent_tint=accent_tint, title=title)


def _returns_block_html(returns_rial: float, rate: float, title: str) -> str:
    return render_returns_card(returns_rial, rate, title=title)


def _low_visitors_table_html(items: list[dict[str, Any]]) -> str:
    if not items:
        return ""
    rows_html = []
    for idx, v in enumerate(items):
        row_bg = "#FFFBF5" if idx % 2 == 0 else "#FFFFFF"
        days_s = v.get("days_since_last")
        days_label = f"{fa_digits(days_s)} روز" if days_s is not None else "—"
        is_crit = v["rial"] <= 0 or (days_s is not None and days_s >= 7)
        p_bg = "#FFE4E6" if is_crit else "#FEF3C7"
        p_fg = "#BE123C" if is_crit else "#B45309"
        rows_html.append(
            f"""
            <tr style="background:{row_bg};">
              <td style="padding:9px 10px;font-family:{EMAIL_FONT_FAMILY};font-size:12px;font-weight:bold;color:#0F172A;border-bottom:1px solid #F1F5F9;">{html.escape(v['visitor'])}</td>
              <td style="padding:9px 10px;font-family:{EMAIL_FONT_FAMILY};font-size:12px;color:#475569;border-bottom:1px solid #F1F5F9;">{html.escape(v.get('supervisor') or '—')}</td>
              <td style="padding:9px 10px;font-family:{EMAIL_FONT_FAMILY};font-size:12px;font-weight:bold;color:#0F172A;border-bottom:1px solid #F1F5F9;white-space:nowrap;">{fa_billions(v['rial'])}</td>
              <td style="padding:9px 10px;font-family:{EMAIL_FONT_FAMILY};font-size:11px;border-bottom:1px solid #F1F5F9;white-space:nowrap;">
                <span style="display:inline-block;padding:2px 8px;border-radius:999px;background:{p_bg};color:{p_fg};font-weight:bold;">{days_label}</span>
              </td>
            </tr>"""
        )
    return render_data_table(
        title="ویزیتورهای کم‌فروش یا نیازمند پیگیری",
        subtitle="پایش ویزیتورها با کمترین فروش یا وقفه طولانی از آخرین فاکتور",
        headers=["ویزیتور", "سرپرست", "فروش (م.ر)", "فاصله از آخرین فروش"],
        rows_html=rows_html,
        accent="#D97706",
        header_bg="#FFF7ED",
        header_fg="#9A3412",
        border_color="#FED7AA",
        count_label=f"{fa_digits(len(rows_html))} نفر",
    )


def _supervisor_visitors_table_html(items: list[dict[str, Any]]) -> str:
    if not items:
        return ""
    rows_html = []
    for idx, v in enumerate(items, start=1):
        row_bg = "#F8FAFC" if idx % 2 == 0 else "#FFFFFF"
        rows_html.append(
            f"""
            <tr style="background:{row_bg};">
              <td style="padding:9px 8px;font-family:{EMAIL_FONT_FAMILY};font-size:12px;font-weight:bold;color:#0F172A;border-bottom:1px solid #F1F5F9;">{fa_digits(idx)}. {html.escape(v['visitor'])}</td>
              <td style="padding:9px 8px;font-family:{EMAIL_FONT_FAMILY};font-size:12px;font-weight:bold;color:#1D4ED8;border-bottom:1px solid #F1F5F9;white-space:nowrap;">{fa_billions(v['rial'])}</td>
              <td style="padding:9px 8px;font-family:{EMAIL_FONT_FAMILY};font-size:12px;color:#334155;border-bottom:1px solid #F1F5F9;">{fa_int(v['qty'])}</td>
              <td style="padding:9px 8px;font-family:{EMAIL_FONT_FAMILY};font-size:12px;color:#334155;border-bottom:1px solid #F1F5F9;">{fa_int(v['customers'])}</td>
              <td style="padding:9px 8px;font-family:{EMAIL_FONT_FAMILY};font-size:12px;color:#334155;border-bottom:1px solid #F1F5F9;">{fa_int(v['invoices'])}</td>
              <td style="padding:9px 8px;font-family:{EMAIL_FONT_FAMILY};font-size:12px;color:#047857;font-weight:bold;border-bottom:1px solid #F1F5F9;">{fa_digits(f"{float(v.get('avg_daily_invoices') or 0):.1f}")}</td>
              <td style="padding:9px 8px;font-family:{EMAIL_FONT_FAMILY};font-size:11px;border-bottom:1px solid #F1F5F9;">
                <span style="display:inline-block;padding:2px 7px;border-radius:999px;background:#EFF6FF;color:#1E40AF;font-weight:bold;">{fa_pct(v['share_pct'])}</span>
              </td>
            </tr>"""
        )
    return render_data_table(
        title="جدول جامع عملکرد ویزیتورهای تیم",
        subtitle="جزئیات فروش، کارتن، مشتریان فعال، فاکتور و میانگین فاکتور روزانه",
        headers=["ویزیتور", "فروش", "کارتن", "مشتری", "فاکتور", "میانگین/روز", "سهم"],
        rows_html=rows_html,
        accent="#2563EB",
        header_bg="#EFF6FF",
        header_fg="#1E40AF",
        border_color="#BFDBFE",
        count_label=f"{fa_digits(len(rows_html))} ویزیتور",
    )


def render_branch_manager_email(
    summary: dict[str, Any],
    sections: list[str],
    recipient_label: str = "",
    custom_note: str = "",
) -> tuple[str, str, str]:
    """Return (subject, plain_text, html_body) for a Branch Manager morning digest."""
    sec_set = set(normalize_tier_sections("branch_manager", sections))
    core_code = summary.get("core_code") or DEFAULT_CORE
    is_chain = core_code == "ch"
    scope_label = str(summary.get("scope_label") or "شعبه")
    subject = f"گزارش صبحگاهی مدیریت {scope_label} — نبض فروش کوپا گستر"

    theme_key = "executive_ch" if is_chain else "branch_kg"
    th = get_theme(theme_key)

    last_date_fa = format_jdate(summary.get("last_date_key"))
    blocks: list[str] = []

    if recipient_label:
        blocks.append(
            render_greeting_html(
                recipient_label,
                f"سلام و صبح بخیر <strong style=\"color:#0F172A;\">{html.escape(recipient_label)}</strong> گرامی؛ خلاصه عملکرد اختصاصی <strong style=\"color:{th['accent_dark']};\">{html.escape(scope_label)}</strong> به شرح زیر آماده شده است:",
                accent=th["accent"],
                accent_tint=th["accent_tint"],
            )
        )

    note_html = _note_block_html(custom_note)
    if note_html:
        blocks.append(note_html)

    if "kpi_summary" in sec_set:
        kpi_cards = [
            ("فروش ناخالص شعبه", fa_billions(summary["gross_rial"]), f"{fa_int(summary['gross_rial'])} ریال", "#059669", "#ECFDF5"),
            (
                "فروش تعدادی (کارتن)",
                f"{fa_int(summary['qty_cartons'])} کارتن",
                f"{fa_int(summary.get('supervisors_count', 0))} سرپرست • {fa_int(summary.get('visitors_count', 0))} ویزیتور",
                "#7C3AED",
                "#F5F3FF",
            ),
            ("مشتریان فعال شعبه", f"{fa_int(summary['customers'])} مشتری", "خریداران یکتا", "#0284C7", "#F0F9FF"),
            (
                "میانگین فاکتور",
                fa_billions(summary["avg_invoice_rial"]) if summary["invoices"] else "—",
                f"{fa_int(summary['invoices'])} فاکتور فروش" if summary["invoices"] else "بر اساس داده‌های موجود",
                "#D97706",
                "#FFFBEB",
            ),
        ]
        blocks.append(_kpi_strip_html(kpi_cards))

    if "monthly_comparison" in sec_set and summary.get("monthly_comparison"):
        blocks.append(
            _monthly_comparison_html(
                summary["monthly_comparison"],
                accent=th["accent"],
                accent_tint=th["accent_tint"],
                title="مقایسه فروش ماه جاری شعبه با ماه قبل",
            )
        )

    if "daily_trend" in sec_set and summary.get("daily_trend"):
        blocks.append(_daily_trend_chart_html(summary["daily_trend"], primary=th["accent"], soft=th["accent_soft"]))

    if "supervisors_performance" in sec_set and summary.get("supervisors_performance"):
        blocks.append(
            _bar_section_html(
                title=f"عملکرد {fa_digits(len(summary['supervisors_performance']))} سرپرست زیرمجموعه",
                subtitle="سهم هر سرپرست از کل فروش ناخالص شعبه",
                items=summary["supervisors_performance"],
                name_key="supervisor",
                extra_key="meta",
                bar_color="#059669",
                bar_bg="#ECFDF5",
                badge_bg="#D1FAE5",
                badge_color="#047857",
            )
        )

    if "visitors_performance" in sec_set:
        if summary.get("top_visitors"):
            blocks.append(
                _bar_section_html(
                    title=f"{fa_digits(len(summary['top_visitors']))} ویزیتور برتر شعبه",
                    subtitle="رتبه‌بندی ویزیتورهای پرفروش شعبه به همراه سرپرست",
                    items=summary["top_visitors"],
                    name_key="visitor",
                    extra_key="supervisor",
                    bar_color="#0284C7",
                    bar_bg="#F0F9FF",
                    badge_bg="#E0F2FE",
                    badge_color="#0369A1",
                )
            )
        if summary.get("low_visitors"):
            blocks.append(_low_visitors_table_html(summary["low_visitors"]))

    if "top_brands" in sec_set and summary.get("top_brands"):
        blocks.append(
            _bar_section_html(
                title=f"{fa_digits(len(summary['top_brands']))} برند برتر شعبه",
                subtitle="سهم برندهای پرفروش در سبد فروش شعبه",
                items=summary["top_brands"],
                name_key="brand",
                bar_color="#7C3AED",
                bar_bg="#F5F3FF",
                badge_bg="#EDE9FE",
                badge_color="#6D28D9",
            )
        )

    if "returns_summary" in sec_set:
        blocks.append(
            _returns_block_html(
                float(summary.get("returns_rial") or 0),
                float(summary.get("return_rate_pct") or 0),
                title="وضعیت و نرخ مرجوعی شعبه",
            )
        )

    if "anomalies" in sec_set:
        blocks.append(
            render_anomalies_card(
                summary.get("anomalies") or [],
                title="رادار هشدارهای ناهنجاری شعبه",
                empty_message="ناهنجاری بحرانی در این شعبه گزارش نشده است.",
            )
        )

    preheader = f"{scope_label} • فروش ناخالص {fa_billions(summary['gross_rial'])} • تا {last_date_fa}"
    html_body = wrap_report_email(
        theme_key=theme_key,
        edition_badge="گزارش مدیران شعب",
        title=subject,
        subtitle="گزارش اختصاصی صبحگاهی مدیران شعب • سامانه هوش تجاری نبض فروش",
        meta_items=[
            ("محدوده گزارش", scope_label),
            ("آخرین تاریخ داده", last_date_fa),
            ("هسته فروش", str(summary["core_label"])),
        ],
        blocks=blocks,
        cta_url="https://copadash.amadehlaziz.com/#branch",
        cta_label="مشاهده جزئیات زنده در داشبورد نبض فروش",
        preheader=preheader,
        footer_note="ارسال خودکار صبحگاهی سامانه نبض فروش شرکت کوپا گستر (هلدینگ آماده لذیذ)",
    )

    plain_lines = [
        subject,
        f"محدوده: {scope_label}",
        f"آخرین تاریخ داده: {last_date_fa}",
        f"فروش ناخالص شعبه: {fa_billions(summary['gross_rial'])} ({fa_int(summary['gross_rial'])} ریال)",
        f"فروش تعدادی: {fa_int(summary['qty_cartons'])} کارتن",
        f"مشتریان فعال: {fa_int(summary['customers'])}",
        f"نرخ مرجوعی: {fa_pct(summary['return_rate_pct'])}",
        "داشبورد زنده: https://copadash.amadehlaziz.com/#branch",
    ]
    return subject, "\n".join(plain_lines), html_body


def render_supervisor_email(
    summary: dict[str, Any],
    sections: list[str],
    recipient_label: str = "",
    custom_note: str = "",
) -> tuple[str, str, str]:
    """Return (subject, plain_text, html_body) for a Supervisor morning digest."""
    sec_set = set(normalize_tier_sections("supervisor", sections))
    core_code = summary.get("core_code") or DEFAULT_CORE
    is_chain = core_code == "ch"
    scope_label = str(summary.get("scope_label") or "تیم سرپرستی")
    subject = f"گزارش صبحگاهی تیم سرپرستی {scope_label} — نبض فروش کوپا گستر"

    theme_key = "executive_ch" if is_chain else "supervisor_kg"
    th = get_theme(theme_key)

    last_date_fa = format_jdate(summary.get("last_date_key"))
    blocks: list[str] = []

    if recipient_label:
        blocks.append(
            render_greeting_html(
                recipient_label,
                f"سلام و صبح بخیر <strong style=\"color:#0F172A;\">{html.escape(recipient_label)}</strong> گرامی؛ گزارش عملکرد تیم سرپرستی <strong style=\"color:{th['accent_dark']};\">{html.escape(scope_label)}</strong> به شرح زیر آماده شده است:",
                accent=th["accent"],
                accent_tint=th["accent_tint"],
            )
        )

    note_html = _note_block_html(custom_note)
    if note_html:
        blocks.append(note_html)

    if "kpi_summary" in sec_set:
        avg_daily_val = float(summary.get("avg_daily_invoices") or 0)
        kpi_cards = [
            ("فروش ناخالص تیم", fa_billions(summary["gross_rial"]), f"{fa_int(summary['gross_rial'])} ریال", "#2563EB", "#EFF6FF"),
            (
                "فروش تعدادی تیم",
                f"{fa_int(summary['qty_cartons'])} کارتن",
                f"{fa_int(summary.get('visitors_count', 0))} ویزیتور فعال",
                "#7C3AED",
                "#F5F3FF",
            ),
            (
                "مشتریان فعال تیم",
                f"{fa_int(summary['customers'])} مشتری",
                f"{fa_int(summary['invoices'])} فاکتور فروش",
                "#059669",
                "#ECFDF5",
            ),
            (
                "میانگین فاکتور روزانه",
                f"{fa_digits(f'{avg_daily_val:.1f}')} فاکتور/روز",
                f"میانگین هر فاکتور: {fa_billions(summary['avg_invoice_rial'])}" if summary["invoices"] else "بر اساس داده‌های موجود",
                "#D97706",
                "#FFFBEB",
            ),
        ]
        blocks.append(_kpi_strip_html(kpi_cards))

    if "monthly_comparison" in sec_set and summary.get("monthly_comparison"):
        blocks.append(
            _monthly_comparison_html(
                summary["monthly_comparison"],
                accent=th["accent"],
                accent_tint=th["accent_tint"],
                title="مقایسه فروش ماه جاری تیم با ماه قبل",
            )
        )

    if "daily_trend" in sec_set and summary.get("daily_trend"):
        blocks.append(_daily_trend_chart_html(summary["daily_trend"], primary=th["accent"], soft=th["accent_soft"]))

    if "visitors_performance" in sec_set and summary.get("visitors_performance"):
        vis_list = summary["visitors_performance"]
        blocks.append(
            _bar_section_html(
                title=f"نمودار عملکرد ویزیتورهای تیم ({fa_digits(len(vis_list))} نفر)",
                subtitle="سهم فروش هر ویزیتور از کل فروش تیم سرپرستی",
                items=vis_list[:15],
                name_key="visitor",
                bar_color="#2563EB",
                bar_bg="#EFF6FF",
                badge_bg="#DBEAFE",
                badge_color="#1D4ED8",
            )
        )
        blocks.append(_supervisor_visitors_table_html(vis_list))

    if "top_brands" in sec_set and summary.get("top_brands"):
        blocks.append(
            _bar_section_html(
                title=f"{fa_digits(len(summary['top_brands']))} برند برتر تیم",
                subtitle="سهم برندهای پرفروش در سبد فروش تیم سرپرستی",
                items=summary["top_brands"],
                name_key="brand",
                bar_color="#7C3AED",
                bar_bg="#F5F3FF",
                badge_bg="#EDE9FE",
                badge_color="#6D28D9",
            )
        )

    if "returns_summary" in sec_set:
        blocks.append(
            _returns_block_html(
                float(summary.get("returns_rial") or 0),
                float(summary.get("return_rate_pct") or 0),
                title="وضعیت و نرخ مرجوعی تیم",
            )
        )

    if "at_risk_customers" in sec_set and summary.get("at_risk_customers"):
        c_rows_html = []
        for idx, c in enumerate(summary["at_risk_customers"]):
            row_bg = "#F8FAFC" if idx % 2 == 1 else "#FFFFFF"
            is_hi = c.get("churn_risk") == "high"
            p_bg = "#FFE4E6" if is_hi else "#FEF3C7"
            p_fg = "#BE123C" if is_hi else "#B45309"
            c_rows_html.append(
                f"""
                <tr style="background:{row_bg};">
                  <td style="padding:9px 10px;font-family:{EMAIL_FONT_FAMILY};font-size:12px;font-weight:bold;color:#0F172A;border-bottom:1px solid #F1F5F9;">{html.escape(c['customer_name'])}</td>
                  <td style="padding:9px 10px;font-family:{EMAIL_FONT_FAMILY};font-size:12px;color:#475569;border-bottom:1px solid #F1F5F9;">{html.escape(c.get('visitor') or '—')}</td>
                  <td style="padding:9px 10px;font-family:{EMAIL_FONT_FAMILY};font-size:12px;font-weight:bold;color:#0F172A;border-bottom:1px solid #F1F5F9;white-space:nowrap;">{fa_billions(c['total_rial'])}</td>
                  <td style="padding:9px 10px;font-family:{EMAIL_FONT_FAMILY};font-size:11px;border-bottom:1px solid #F1F5F9;white-space:nowrap;">
                    <span style="display:inline-block;padding:2px 8px;border-radius:999px;background:{p_bg};color:{p_fg};font-weight:bold;">{fa_digits(c['days_since_last'])} روز</span>
                  </td>
                </tr>"""
            )
        blocks.append(
            render_data_table(
                title="مشتریان کلیدی در معرض ریزش تیم",
                subtitle="مشتریان باارزش تیم که از چرخه خرید معمول خود عقب افتاده‌اند",
                headers=["نام مشتری", "ویزیتور", "ارزش خرید", "تأخیر خرید"],
                rows_html=c_rows_html,
                accent="#E11D48",
                header_bg="#FFF1F2",
                header_fg="#9F1239",
                border_color="#FECDD3",
                count_label=f"{fa_digits(len(c_rows_html))} مشتری",
            )
        )

    preheader = f"تیم {scope_label} • فروش ناخالص {fa_billions(summary['gross_rial'])} • تا {last_date_fa}"
    html_body = wrap_report_email(
        theme_key=theme_key,
        edition_badge="گزارش سرپرستان فروش",
        title=subject,
        subtitle="گزارش اختصاصی صبحگاهی سرپرستان شعب • سامانه هوش تجاری نبض فروش",
        meta_items=[
            ("تیم سرپرستی", scope_label),
            ("آخرین تاریخ داده", last_date_fa),
            ("هسته فروش", str(summary["core_label"])),
        ],
        blocks=blocks,
        cta_url="https://copadash.amadehlaziz.com/#supervisor",
        cta_label="مشاهده جزئیات زنده در داشبورد نبض فروش",
        preheader=preheader,
        footer_note="ارسال خودکار صبحگاهی سامانه نبض فروش شرکت کوپا گستر (هلدینگ آماده لذیذ)",
    )

    plain_lines = [
        subject,
        f"تیم سرپرستی: {scope_label}",
        f"آخرین تاریخ داده: {last_date_fa}",
        f"فروش ناخالص تیم: {fa_billions(summary['gross_rial'])} ({fa_int(summary['gross_rial'])} ریال)",
        f"فروش تعدادی: {fa_int(summary['qty_cartons'])} کارتن",
        f"مشتریان فعال: {fa_int(summary['customers'])}",
        f"تعداد ویزیتور فعال: {fa_int(summary['visitors_count'])}",
        f"نرخ مرجوعی: {fa_pct(summary['return_rate_pct'])}",
        "داشبورد زنده: https://copadash.amadehlaziz.com/#supervisor",
    ]
    return subject, "\n".join(plain_lines), html_body


# ---------- Sending & Scheduling ----------


def _build_for_scope(
    con,
    tier: str,
    core_code: str,
    targets: list[str],
    sections: list[str],
    top_n: int,
    recipient_label: str,
    custom_note: str,
    branches: list[str] | None = None,
) -> tuple[dict[str, Any], str, str, str]:
    if tier == "branch_manager":
        summary = collect_branch_manager_data(
            con,
            core_code=core_code,
            branches=targets,
            sections=sections,
            top_n=top_n,
        )
        subject, plain_text, html_body = render_branch_manager_email(
            summary,
            sections=sections,
            recipient_label=recipient_label,
            custom_note=custom_note,
        )
        return summary, subject, plain_text, html_body

    if tier == "vip":
        summary = collect_vip_data(
            con,
            core_code=core_code,
            targets=targets,
            sections=sections,
            top_n=top_n,
        )
        subject, plain_text, html_body = render_vip_email(
            summary,
            sections=sections,
            recipient_label=recipient_label,
            custom_note=custom_note,
        )
        return summary, subject, plain_text, html_body

    if tier == "business_manager":
        summary = collect_business_manager_data(
            con,
            core_code=core_code,
            managers=targets,
            sections=sections,
            top_n=top_n,
        )
        subject, plain_text, html_body = render_business_manager_email(
            summary,
            sections=sections,
            recipient_label=recipient_label,
            custom_note=custom_note,
        )
        return summary, subject, plain_text, html_body

    summary = collect_supervisor_data(
        con,
        core_code=core_code,
        supervisors=targets,
        sections=sections,
        top_n=top_n,
        branches=branches,
    )
    subject, plain_text, html_body = render_supervisor_email(
        summary,
        sections=sections,
        recipient_label=recipient_label,
        custom_note=custom_note,
    )
    return summary, subject, plain_text, html_body


def _resolve_single_target(
    con,
    tier: str,
    core_code: str,
    raw_target: Any,
    resolved_recipients: list[dict[str, Any]],
) -> tuple[list[str], list[str], str]:
    if isinstance(raw_target, list):
        targets = [str(x).strip() for x in raw_target if str(x or "").strip()]
        if targets:
            return targets, [], "، ".join(targets)
    elif isinstance(raw_target, str) and raw_target.strip():
        t_str = raw_target.strip()
        for rec in resolved_recipients:
            if t_str in rec["targets"]:
                return [t_str], list(rec.get("branches") or []), rec["label"]
        return [t_str], [], t_str

    if resolved_recipients:
        first = resolved_recipients[0]
        return list(first["targets"]), list(first.get("branches") or []), first["label"]

    available = list_tier_targets(con, tier, core_code=core_code)
    if available:
        return [available[0]], [], available[0]
    return [], [], ""


def send_tier_digest(tier: str, payload: dict[str, Any] | None = None) -> dict[str, Any]:
    """Build and optionally send scoped morning digests for `branch_manager` or `supervisor`."""
    t = _validate_tier(tier)
    all_cfg = load_tiers_config()
    cfg = all_cfg[t]
    body = payload or {}

    core_code = body.get("core") if body.get("core") in CORES else (cfg.get("core") or DEFAULT_CORE)
    sections = normalize_tier_sections(t, body["sections"] if "sections" in body else cfg.get("sections"))
    try:
        top_n = max(3, min(15, int(body.get("top_n") or cfg.get("top_n") or 8)))
    except (TypeError, ValueError):
        top_n = 8
    custom_note = str(body["custom_note"] if "custom_note" in body else (cfg.get("custom_note") or "")).strip()[:300]
    preview_only = bool(body.get("preview_only"))
    test_recipient = str(body.get("test_recipient") or "").strip()

    effective_cfg = {**cfg, "core": core_code}
    if "auto_from_rbac" in body and body["auto_from_rbac"] is not None:
        effective_cfg["auto_from_rbac"] = bool(body["auto_from_rbac"])
    if "excluded_rbac_users" in body and body["excluded_rbac_users"] is not None:
        effective_cfg["excluded_rbac_users"] = _normalize_excluded_rbac_users(body["excluded_rbac_users"])
    if "extra_recipients" in body and body["extra_recipients"] is not None:
        effective_cfg["extra_recipients"] = _normalize_extra_recipients(body["extra_recipients"])
    resolved_recipients, _missing = resolve_tier_recipients(t, effective_cfg)

    con = _con()
    try:
        # Mode 1: Preview only (single target)
        if preview_only:
            targets, branches, rec_label = _resolve_single_target(
                con, t, core_code, body.get("target"), resolved_recipients
            )
            if not targets:
                return {
                    "ok": True,
                    "tier": t,
                    "core": core_code,
                    "target": None,
                    "targets": [],
                    "sections": sections,
                    "summary": None,
                    "delivery": {
                        "sent": False,
                        "mode": "preview",
                        "detail": "هیچ شعبه یا سرپرستی برای پیش‌نمایش در داده‌ها یافت نشد.",
                    },
                    "preview_html": "",
                }
            summary, _subject, _plain, html_body = _build_for_scope(
                con, t, core_code, targets, sections, top_n, rec_label, custom_note, branches=branches
            )
            return {
                "ok": True,
                "tier": t,
                "core": core_code,
                "target": summary["scope_label"],
                "targets": targets,
                "sections": sections,
                "summary": summary,
                "delivery": {
                    "sent": True,
                    "mode": "preview",
                    "detail": f"پیش‌نمایش گزارش برای {summary['scope_label']} آماده شد.",
                },
                "preview_html": html_body,
            }

        # Mode 2: Single test email to admin/specified address without emailing all managers/supervisors
        if test_recipient:
            if not _is_valid_email(test_recipient):
                return {
                    "ok": False,
                    "tier": t,
                    "core": core_code,
                    "target": None,
                    "targets": [],
                    "sections": sections,
                    "summary": None,
                    "delivery": {
                        "sent": False,
                        "mode": "test",
                        "recipient": test_recipient,
                        "detail": f"نشانی ایمیل آزمایشی نامعتبر است: {test_recipient}",
                    },
                    "preview_html": "",
                }
            targets, branches, rec_label = _resolve_single_target(
                con, t, core_code, body.get("target"), resolved_recipients
            )
            if not targets:
                return {
                    "ok": False,
                    "tier": t,
                    "core": core_code,
                    "target": None,
                    "targets": [],
                    "sections": sections,
                    "summary": None,
                    "delivery": {
                        "sent": False,
                        "mode": "test",
                        "recipient": test_recipient,
                        "detail": "محدوده‌ای (شعبه/سرپرست) برای ارسال ایمیل آزمایشی یافت نشد.",
                    },
                    "preview_html": "",
                }
            summary, subject, plain_text, html_body = _build_for_scope(
                con, t, core_code, targets, sections, top_n, rec_label, custom_note, branches=branches
            )
            try:
                login_alerts.send_custom_email([test_recipient], f"[آزمایشی] {subject}", plain_text, html_body)
                delivery = {
                    "sent": True,
                    "mode": "test",
                    "recipient": test_recipient,
                    "detail": f"ایمیل آزمایشی ({summary['scope_label']}) با موفقیت به {test_recipient} ارسال شد.",
                }
            except Exception as exc:
                delivery = {
                    "sent": False,
                    "mode": "test",
                    "recipient": test_recipient,
                    "detail": f"خطا در ارسال ایمیل آزمایشی: {exc}",
                }
            return {
                "ok": bool(delivery["sent"]),
                "tier": t,
                "core": core_code,
                "target": summary["scope_label"],
                "targets": targets,
                "sections": sections,
                "summary": summary,
                "delivery": delivery,
                "preview_html": html_body,
            }

        # Mode 3: Full batch send — personalized scoped email for every resolved recipient
        if not resolved_recipients:
            return {
                "ok": True,
                "tier": t,
                "core": core_code,
                "target": None,
                "targets": [],
                "sections": sections,
                "summary": None,
                "delivery": {
                    "sent": False,
                    "mode": "batch",
                    "total": 0,
                    "sent_count": 0,
                    "failed_count": 0,
                    "results": [],
                    "detail": "هیچ گیرنده معتبری با ایمیل ثبت‌شده برای این سطح یافت نشد.",
                },
                "preview_html": "",
            }

        results: list[dict[str, Any]] = []
        sent_count = 0
        failed_count = 0
        first_summary: dict[str, Any] | None = None
        first_html = ""
        last_err = ""

        for rec in resolved_recipients:
            targets = list(rec.get("targets") or [])
            branches = list(rec.get("branches") or [])
            email = str(rec.get("email") or "").strip()
            label = str(rec.get("label") or "").strip()
            if not targets or not _is_valid_email(email):
                continue

            summary, subject, plain_text, html_body = _build_for_scope(
                con, t, core_code, targets, sections, top_n, label, custom_note, branches=branches
            )
            if first_summary is None:
                first_summary = summary
                first_html = html_body

            try:
                login_alerts.send_custom_email([email], subject, plain_text, html_body)
                sent_count += 1
                results.append(
                    {
                        "email": email,
                        "label": label,
                        "targets": targets,
                        "sent": True,
                        "error": "",
                    }
                )
            except Exception as exc:
                failed_count += 1
                last_err = str(exc)
                results.append(
                    {
                        "email": email,
                        "label": label,
                        "targets": targets,
                        "sent": False,
                        "error": last_err,
                    }
                )
    finally:
        con.close()

    total = len(results)
    if sent_count > 0 and failed_count == 0:
        status = "ok"
        detail = f"با موفقیت به {sent_count} گیرنده ارسال شد."
    elif sent_count > 0:
        status = "partial"
        detail = f"{sent_count} از {total} ایمیل ارسال شد ({failed_count} ناموفق)."
    else:
        status = "error"
        detail = f"ارسال ناموفق برای همه {total} گیرنده: {last_err}"

    # Persist execution status
    latest_all = load_tiers_config()
    latest_cfg = latest_all[t]
    latest_cfg["last_sent_at"] = datetime.now(timezone.utc).isoformat()
    latest_cfg["last_sent_count"] = sent_count
    latest_cfg["last_status"] = status
    latest_cfg["last_error"] = "" if status == "ok" else last_err[:300]
    latest_all[t] = latest_cfg
    save_tiers_config(latest_all)

    return {
        "ok": sent_count > 0,
        "tier": t,
        "core": core_code,
        "target": None,
        "targets": [],
        "sections": sections,
        "summary": first_summary,
        "delivery": {
            "sent": sent_count > 0,
            "mode": "batch",
            "total": total,
            "sent_count": sent_count,
            "failed_count": failed_count,
            "results": results,
            "detail": detail,
        },
        "preview_html": first_html,
    }


TIER_MAX_RETRY_ATTEMPTS = 3
TIER_RETRY_INTERVAL_MINUTES = 10


def _now_utc_for(dt: datetime) -> datetime:
    if dt.tzinfo is not None:
        return dt.astimezone(timezone.utc)
    return dt.replace(tzinfo=timezone.utc)


def _parse_iso_utc(raw: Any) -> datetime | None:
    s = str(raw or "").strip()
    if not s:
        return None
    try:
        dt = datetime.fromisoformat(s)
    except ValueError:
        return None
    return _now_utc_for(dt)


def _tehran_now() -> datetime:
    try:
        return datetime.now(ZoneInfo("Asia/Tehran"))
    except Exception:
        return datetime.now()


def maybe_send_scheduled_tier_digests(now: datetime | None = None) -> dict[str, Any]:
    """Check all digest tiers and send each once per due day in Asia/Tehran time.

    Retries transient DNS/network failures (only when zero emails were delivered for
    that tier so no recipient receives duplicates) up to `TIER_MAX_RETRY_ATTEMPTS` times
    within the same hour spaced by `TIER_RETRY_INTERVAL_MINUTES`.
    """
    current = now if now is not None else _tehran_now()
    now_utc = _now_utc_for(current)
    today_str = current.strftime("%Y-%m-%d")
    outcomes: dict[str, Any] = {t: None for t in VALID_TIERS}

    for t in VALID_TIERS:
        all_cfg = load_tiers_config()
        cfg = all_cfg[t]
        if not cfg.get("enabled"):
            continue
        if cfg.get("last_scheduled_date") == today_str:
            continue

        try:
            target_hour = max(0, min(23, int(cfg.get("schedule_hour", 8))))
        except (TypeError, ValueError):
            target_hour = 8
        if current.hour != target_hour:
            continue

        freq = str(cfg.get("frequency") or "daily").lower()
        # Weekly digest runs on Saturdays (Python weekday(): Mon=0 .. Sat=5, Sun=6)
        if freq == "weekly" and current.weekday() != 5:
            continue

        prev_attempts = int(cfg.get("retry_attempts") or 0) if cfg.get("retry_date") == today_str else 0
        if prev_attempts >= TIER_MAX_RETRY_ATTEMPTS:
            continue
        if cfg.get("retry_date") == today_str:
            next_retry_dt = _parse_iso_utc(cfg.get("next_retry_at"))
            if next_retry_dt is not None and now_utc < next_retry_dt:
                continue

        resolved, _missing = resolve_tier_recipients(t, cfg)
        if not resolved:
            continue

        attempt = prev_attempts + 1
        next_retry_iso = (now_utc + timedelta(minutes=TIER_RETRY_INTERVAL_MINUTES)).isoformat()

        # Reserve attempt slot before sending to prevent duplicate rapid triggers
        cfg["retry_date"] = today_str
        cfg["retry_attempts"] = attempt
        cfg["next_retry_at"] = next_retry_iso
        all_cfg[t] = cfg
        save_tiers_config(all_cfg)

        logger.info(
            "Running scheduled tier digest (tier=%s, core=%s, freq=%s, hour=%s, recipients=%d, attempt=%d/%d)",
            t,
            cfg.get("core"),
            freq,
            target_hour,
            len(resolved),
            attempt,
            TIER_MAX_RETRY_ATTEMPTS,
        )
        res = send_tier_digest(t, None)

        latest_all = load_tiers_config()
        latest_cfg = latest_all[t]
        delivery = res.get("delivery", {})
        sent_count = int(delivery.get("sent_count") or 0)
        outcomes[t] = res

        if sent_count > 0:
            # Never auto-retry once at least one recipient received their digest
            latest_cfg["last_scheduled_date"] = today_str
            latest_cfg["retry_date"] = None
            latest_cfg["retry_attempts"] = 0
            latest_cfg["next_retry_at"] = None
            latest_all[t] = latest_cfg
            save_tiers_config(latest_all)
            logger.info("Scheduled tier digest (%s) delivered: %s", t, delivery.get("detail"))
        else:
            detail = str(delivery.get("detail") or "")
            err_text = str(latest_cfg.get("last_error") or detail)
            transient = login_alerts.is_transient_email_error(err_text)
            if transient and attempt < TIER_MAX_RETRY_ATTEMPTS:
                latest_cfg["retry_date"] = today_str
                latest_cfg["retry_attempts"] = attempt
                latest_cfg["next_retry_at"] = next_retry_iso
                latest_all[t] = latest_cfg
                save_tiers_config(latest_all)
                logger.warning(
                    "Scheduled tier digest (%s) attempt %d/%d failed transiently (%s); next retry at %s",
                    t,
                    attempt,
                    TIER_MAX_RETRY_ATTEMPTS,
                    detail,
                    next_retry_iso,
                )
            else:
                latest_cfg["last_scheduled_date"] = today_str
                latest_cfg["retry_date"] = today_str
                latest_cfg["retry_attempts"] = attempt
                latest_cfg["next_retry_at"] = None
                latest_all[t] = latest_cfg
                save_tiers_config(latest_all)
                logger.warning(
                    "Scheduled tier digest (%s) failed permanently after attempt %d/%d: %s",
                    t,
                    attempt,
                    TIER_MAX_RETRY_ATTEMPTS,
                    detail,
                )

    return outcomes
