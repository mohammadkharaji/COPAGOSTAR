"""Phase 3 Predictive Intelligence & Executive Digest APIs.

Provides:
- GET  /api/intelligence/anomalies  — Live branch sales drop & return-rate spike detector
- GET  /api/intelligence/churn-nbo  — Customer churn cycle risk + Next-Best-Order peer SKU recommendations
- GET  /api/admin/digest/config               — Scheduled executive email digest settings
- PUT  /api/admin/digest/config               — Update scheduled executive email digest settings
- POST /api/admin/digest/send-now             — Build live DuckDB executive digest & deliver via configured SMTP/EWS
- GET  /api/admin/digest/tiers                — Multi-tier morning digest configs (branch_manager, supervisor)
- PUT  /api/admin/digest/tiers/{tier}         — Update a tier's morning digest settings
- POST /api/admin/digest/tiers/{tier}/send-now — Preview, test-send, or batch-send a tier's scoped morning digest
"""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo
import json
import logging
import re

from fastapi import APIRouter, Body, HTTPException, Query, Request

from . import digest_report, digest_tiers, login_alerts, rbac
from .config import CORES, DATA_DIR, DEFAULT_CORE
from .jalali import gregorian_to_jalali, jalali_to_gregorian
from .query_helpers import SALES_ONLY, _core, _dims, api_con as _con

logger = logging.getLogger("sr.intelligence")
router = APIRouter()


def _jdate_ord(jk: int | None) -> int | None:
    if not jk:
        return None
    try:
        v = int(jk)
        y, m, d = v // 10000, (v // 100) % 100, v % 100
        if y < 1300 or m < 1 or m > 12 or d < 1 or d > 31:
            return None
        return jalali_to_gregorian(y, m, d).toordinal()
    except Exception:
        return None


def _table_exists(con, name: str) -> bool:
    return bool(
        con.execute(
            "SELECT COUNT(*) FROM information_schema.tables WHERE table_name = ?",
            [name],
        ).fetchone()[0]
    )


def _digest_config_path() -> Path:
    return Path(DATA_DIR) / "digest_config.json"


def _default_digest_config() -> dict[str, Any]:
    return {
        "enabled": False,
        "frequency": "daily",
        "schedule_hour": 8,
        "core": DEFAULT_CORE,
        "recipients": [],
        "sections": list(digest_report.DEFAULT_SECTION_IDS),
        "top_n": 5,
        "custom_note": "",
        "last_sent_at": None,
        "last_scheduled_date": None,
        "last_status": "never",
        "last_error": "",
        "retry_date": None,
        "retry_attempts": 0,
        "next_retry_at": None,
    }


def load_digest_config() -> dict[str, Any]:
    path = _digest_config_path()
    base = _default_digest_config()
    if not path.exists():
        return base
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(raw, dict):
            base.update(raw)
    except Exception:
        pass
    return base


def save_digest_config(cfg: dict[str, Any]) -> dict[str, Any]:
    path = _digest_config_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(cfg, ensure_ascii=False, indent=2), encoding="utf-8")
    return cfg


def compute_anomalies(con, core_name: str, scope_where: str = "", scope_args: list[Any] | None = None) -> list[dict[str, Any]]:
    """Detect branch daily sales drops (>25%) and return-rate spikes (>1.8x baseline)."""
    if not _table_exists(con, "fact_sales"):
        return []

    args = [core_name, *(scope_args or [])]
    extra = f" AND {scope_where}" if scope_where else ""
    anomalies: list[dict[str, Any]] = []

    # 1. Branch daily sales drop vs 14-day average
    rows = con.execute(
        f"""
        WITH daily AS (
            SELECT
                branch,
                CAST(jdate_key AS BIGINT) AS jk,
                SUM(CASE WHEN {SALES_ONLY} THEN COALESCE(rial_vat, 0) ELSE 0 END) AS sales_rial
            FROM fact_sales
            WHERE core = ? AND branch IS NOT NULL AND branch <> '' {extra}
            GROUP BY branch, jk
            HAVING sales_rial > 0
        ),
        ranked AS (
            SELECT
                branch,
                jk,
                sales_rial,
                ROW_NUMBER() OVER (PARTITION BY branch ORDER BY jk DESC) AS rn
            FROM daily
        ),
        agg AS (
            SELECT
                branch,
                MAX(CASE WHEN rn = 1 THEN jk END) AS latest_jk,
                MAX(CASE WHEN rn = 1 THEN sales_rial END) AS latest_rial,
                AVG(CASE WHEN rn BETWEEN 2 AND 15 THEN sales_rial END) AS avg14_rial,
                COUNT(CASE WHEN rn BETWEEN 2 AND 15 THEN 1 END) AS hist_days
            FROM ranked
            GROUP BY branch
        )
        SELECT branch, latest_jk, latest_rial, avg14_rial, hist_days
        FROM agg
        WHERE hist_days >= 4 AND avg14_rial > 0 AND latest_rial < avg14_rial * 0.75
        ORDER BY (latest_rial / avg14_rial) ASC
        LIMIT 8
        """,
        args,
    ).fetchall()

    for branch, latest_jk, latest_rial, avg14_rial, _hist in rows:
        drop_pct = round((1.0 - (float(latest_rial) / float(avg14_rial))) * 100.0, 1)
        b_label = branch if str(branch).strip().startswith("شعبه") else f"شعبه {branch}"
        anomalies.append(
            {
                "id": f"sales_drop:{branch}:{latest_jk}",
                "kind": "sales_drop",
                "severity": "high" if drop_pct >= 40.0 else "medium",
                "branch": branch,
                "date_key": str(latest_jk),
                "metric_pct": drop_pct,
                "latest_rial": round(float(latest_rial), 0),
                "baseline_rial": round(float(avg14_rial), 0),
                "title": f"افت فروش روزانه {b_label} ({drop_pct}٪ پایین‌تر از میانگین ۱۴ روز)",
                "target_page": "branch",
            }
        )

    # 2. Branch return-rate spike (recent 7 days vs overall baseline)
    ret_rows = con.execute(
        f"""
        WITH per_day AS (
            SELECT
                branch,
                CAST(jdate_key AS BIGINT) AS jk,
                SUM(CASE WHEN {SALES_ONLY} THEN COALESCE(rial_vat, 0) ELSE 0 END) AS gross_rial,
                SUM(CASE WHEN COALESCE(is_return, FALSE) THEN ABS(COALESCE(rial_vat, 0)) ELSE 0 END) AS ret_rial
            FROM fact_sales
            WHERE core = ? AND branch IS NOT NULL AND branch <> '' {extra}
            GROUP BY branch, jk
        ),
        ranked AS (
            SELECT *, ROW_NUMBER() OVER (PARTITION BY branch ORDER BY jk DESC) AS rn
            FROM per_day
        ),
        agg AS (
            SELECT
                branch,
                SUM(CASE WHEN rn <= 7 THEN gross_rial ELSE 0 END) AS g7,
                SUM(CASE WHEN rn <= 7 THEN ret_rial ELSE 0 END) AS r7,
                SUM(gross_rial) AS g_all,
                SUM(ret_rial) AS r_all
            FROM ranked
            GROUP BY branch
        )
        SELECT branch, r7 / NULLIF(g7, 0) AS rate7, r_all / NULLIF(g_all, 0) AS rate_all, r7
        FROM agg
        WHERE g7 > 0 AND g_all > 0
          AND (r7 / NULLIF(g7, 0)) > 0.025
          AND (r7 / NULLIF(g7, 0)) > COALESCE(r_all / NULLIF(g_all, 0), 0) * 1.6
        ORDER BY rate7 DESC
        LIMIT 5
        """,
        args,
    ).fetchall()

    for branch, rate7, rate_all, r7 in ret_rows:
        pct7 = round(float(rate7 or 0) * 100.0, 1)
        pct_base = round(float(rate_all or 0) * 100.0, 1)
        anomalies.append(
            {
                "id": f"return_spike:{branch}",
                "kind": "return_spike",
                "severity": "high" if pct7 >= 8.0 else "medium",
                "branch": branch,
                "metric_pct": pct7,
                "baseline_pct": pct_base,
                "latest_rial": round(float(r7 or 0), 0),
                "title": f"جهش نرخ مرجوعی در {branch} ({pct7}٪ در ۷ روز اخیر مقابل میانگین {pct_base}٪)",
                "target_page": "returns",
            }
        )

    anomalies.sort(key=lambda x: (0 if x["severity"] == "high" else 1, -x.get("metric_pct", 0)))
    return anomalies


@router.get("/api/intelligence/anomalies")
def get_anomalies(
    request: Request,
    core: str = Query(DEFAULT_CORE),
):
    core_name = _core(core)
    scope_where, scope_args = rbac.scope_clause()
    con = _con()
    try:
        items = compute_anomalies(con, core_name, scope_where, scope_args)
    finally:
        con.close()
    return {
        "core": core_name,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "count": len(items),
        "anomalies": items,
    }


@router.get("/api/intelligence/sales-drivers")
def get_sales_drivers(request: Request, core: str = Query(DEFAULT_CORE), month: str | None = Query(None)):
    """Compare net sales by product and customer through the same day in consecutive months."""
    core_name = _core(core)
    if month is not None and not re.fullmatch(r"[0-9]{4}(0[1-9]|1[0-2])", month):
        raise HTTPException(400, "ماه نامعتبر است")
    scope, scope_args = _dims(request)
    jy, jm, jd = gregorian_to_jalali(date.today())
    today_key = jy * 10000 + jm * 100 + jd
    con = _con()
    try:
        if not month:
            row = con.execute(
                f"SELECT MAX(year_month) FROM fact_sales WHERE core = ? AND jdate_key <= ?{scope}",
                [core_name, today_key, *scope_args],
            ).fetchone()
            month = row[0] if row else None
        if not month or not re.fullmatch(r"[0-9]{4}(0[1-9]|1[0-2])", str(month)):
            return {"core": core, "available": False, "reason": "no_current_data"}
        year, number = int(month[:4]), int(month[4:])
        previous = f"{year - 1}12" if number == 1 else f"{year}{number - 1:02d}"
        dates = con.execute(
            f"""SELECT year_month, MAX(jdate_key % 100) FROM fact_sales
                WHERE core = ? AND year_month IN (?, ?) AND jdate_key <= ?
                AND CAST(FLOOR(jdate_key / 100) AS BIGINT) = CAST(year_month AS BIGINT){scope}
                GROUP BY year_month""",
            [core_name, month, previous, today_key, *scope_args],
        ).fetchall()
        days = dict(dates)
        if not days.get(month) or not days.get(previous):
            return {"core": core, "month": month, "previous_month": previous,
                    "available": False, "reason": "missing_comparison"}
        cutoff = min(int(days[month]), int(days[previous]))
        params = [month, previous, core_name, month, previous, cutoff, *scope_args]
        totals = con.execute(
            f"""SELECT COALESCE(SUM(CASE WHEN year_month=? THEN rial_vat ELSE 0 END),0),
                       COALESCE(SUM(CASE WHEN year_month=? THEN rial_vat ELSE 0 END),0)
                FROM fact_sales WHERE core=? AND year_month IN (?, ?)
                AND jdate_key % 100 <= ?
                AND CAST(FLOOR(jdate_key / 100) AS BIGINT) = CAST(year_month AS BIGINT){scope}""", params,
        ).fetchone()
        dimensions = {}
        for dimension, code, name in (
            ("products", "product_code", "product_name"),
            ("customers", "customer_code", "customer_name"),
        ):
            rows = con.execute(
                f"""SELECT COALESCE(NULLIF({code},''),'—') AS code,
                           MIN(NULLIF({name},'')) AS name,
                           COALESCE(SUM(CASE WHEN year_month=? THEN rial_vat ELSE 0 END),0) AS current_rial,
                           COALESCE(SUM(CASE WHEN year_month=? THEN rial_vat ELSE 0 END),0) AS previous_rial
                    FROM fact_sales WHERE core=? AND year_month IN (?, ?)
                    AND jdate_key % 100 <= ?
                    AND CAST(FLOOR(jdate_key / 100) AS BIGINT) = CAST(year_month AS BIGINT){scope}
                    GROUP BY 1 ORDER BY current_rial - previous_rial ASC, code ASC LIMIT 5""",
                params,
            ).fetchall()
            dimensions[dimension] = [
                {"code": code_value, "name": label or code_value, "current_rial": current,
                 "previous_rial": prior, "delta_rial": current - prior}
                for code_value, label, current, prior in rows if current < prior
            ]
        delta = totals[0] - totals[1]
        return {
            "core": core, "month": month, "previous_month": previous, "through_day": cutoff,
            "current_last_day": int(days[month]), "previous_last_day": int(days[previous]),
            "available": True, "current_rial": totals[0], "previous_rial": totals[1],
            "previous_baseline_zero": totals[1] == 0,
            "delta_rial": delta,
            "products_other_delta_rial": delta - sum(item["delta_rial"] for item in dimensions["products"]),
            "customers_other_delta_rial": delta - sum(item["delta_rial"] for item in dimensions["customers"]),
            **dimensions,
        }
    finally:
        con.close()


@router.get("/api/intelligence/churn-nbo")
def get_churn_and_nbo(
    request: Request,
    core: str = Query(DEFAULT_CORE),
    customer_code: str | None = Query(None),
    limit: int = Query(20, ge=1, le=100),
):
    """Compute customer inter-purchase churn risk and Next-Best-Order peer SKU suggestions."""
    core_name = _core(core)
    scope_where, scope_args = rbac.scope_clause()
    extra = f" AND {scope_where}" if scope_where else ""

    con = _con()
    try:
        if not _table_exists(con, "fact_sales"):
            return {"core": core_name, "customer": None, "at_risk": [], "recommendations": []}

        max_jk_row = con.execute(
            "SELECT MAX(CAST(jdate_key AS BIGINT)) FROM fact_sales WHERE core = ?",
            [core_name],
        ).fetchone()
        max_jk = max_jk_row[0] if max_jk_row else None
        max_ord = _jdate_ord(max_jk) or 0

        if customer_code:
            code = customer_code.strip()
            c_rows = con.execute(
                f"""
                SELECT
                    MIN(CAST(jdate_key AS BIGINT)) AS first_jk,
                    MAX(CAST(jdate_key AS BIGINT)) AS last_jk,
                    COUNT(DISTINCT CAST(jdate_key AS BIGINT)) AS order_days,
                    SUM(CASE WHEN {SALES_ONLY} THEN COALESCE(rial_vat, 0) ELSE 0 END) AS total_rial,
                    ANY_VALUE(branch) AS branch
                FROM fact_sales
                WHERE core = ? AND customer_code = ? {extra}
                """,
                [core_name, code, *scope_args],
            ).fetchone()

            if not c_rows or not c_rows[2]:
                return {"core": core_name, "customer": None, "recommendations": [], "at_risk": []}

            first_jk, last_jk, order_days, total_rial, branch = c_rows
            first_ord = _jdate_ord(first_jk) or max_ord
            last_ord = _jdate_ord(last_jk) or max_ord
            days_since = max(0, max_ord - last_ord)
            span = max(1, last_ord - first_ord)
            avg_cycle = round(span / max(1, int(order_days) - 1), 1) if int(order_days) > 1 else 21.0
            ratio = round(days_since / max(7.0, avg_cycle), 2)
            risk = "high" if ratio >= 1.8 else ("medium" if ratio >= 1.25 else "low")

            # Next-Best-Order: Top 3 peer products in same branch not bought by this customer
            nbo_rows = con.execute(
                f"""
                WITH bought AS (
                    SELECT DISTINCT product_code
                    FROM fact_sales
                    WHERE core = ? AND customer_code = ? AND product_code IS NOT NULL
                )
                SELECT
                    f.product_code,
                    ANY_VALUE(COALESCE(f.product_name, f.product_code)) AS product_name,
                    ANY_VALUE(COALESCE(f.brand, '')) AS brand,
                    COUNT(DISTINCT f.customer_code) AS peer_buyers,
                    SUM(CASE WHEN {SALES_ONLY} THEN COALESCE(f.rial_vat, 0) ELSE 0 END) AS peer_rial
                FROM fact_sales f
                WHERE f.core = ? AND f.branch = ? AND f.product_code IS NOT NULL
                  AND f.product_code NOT IN (SELECT product_code FROM bought)
                GROUP BY f.product_code
                ORDER BY peer_buyers DESC, peer_rial DESC
                LIMIT 3
                """,
                [core_name, code, core_name, branch],
            ).fetchall()

            recs = [
                {
                    "product_code": r[0],
                    "product_name": r[1],
                    "brand": r[2],
                    "peer_buyers": int(r[3] or 0),
                    "peer_rial": round(float(r[4] or 0), 0),
                }
                for r in nbo_rows
            ]

            return {
                "core": core_name,
                "customer": {
                    "customer_code": code,
                    "branch": branch,
                    "order_days": int(order_days),
                    "total_rial": round(float(total_rial or 0), 0),
                    "last_order_date": str(last_jk),
                    "days_since_last": days_since,
                    "avg_cycle_days": avg_cycle,
                    "overdue_ratio": ratio,
                    "churn_risk": risk,
                },
                "recommendations": recs,
                "at_risk": [],
            }

        # Top at-risk customers across allowed scope
        rows = con.execute(
            f"""
            SELECT
                customer_code,
                ANY_VALUE(COALESCE(customer_name, customer_code)) AS customer_name,
                ANY_VALUE(branch) AS branch,
                MIN(CAST(jdate_key AS BIGINT)) AS first_jk,
                MAX(CAST(jdate_key AS BIGINT)) AS last_jk,
                COUNT(DISTINCT CAST(jdate_key AS BIGINT)) AS order_days,
                SUM(CASE WHEN {SALES_ONLY} THEN COALESCE(rial_vat, 0) ELSE 0 END) AS total_rial
            FROM fact_sales
            WHERE core = ? AND customer_code IS NOT NULL AND customer_code <> '' {extra}
            GROUP BY customer_code
            HAVING order_days >= 2 AND total_rial > 0
            ORDER BY total_rial DESC
            LIMIT 400
            """,
            [core_name, *scope_args],
        ).fetchall()

        at_risk = []
        for code, name, branch, first_jk, last_jk, order_days, total_rial in rows:
            first_ord = _jdate_ord(first_jk) or max_ord
            last_ord = _jdate_ord(last_jk) or max_ord
            days_since = max(0, max_ord - last_ord)
            span = max(1, last_ord - first_ord)
            avg_cycle = round(span / max(1, int(order_days) - 1), 1)
            if days_since >= max(14, avg_cycle * 1.45):
                ratio = round(days_since / max(7.0, avg_cycle), 2)
                at_risk.append(
                    {
                        "customer_code": code,
                        "customer_name": name,
                        "branch": branch,
                        "order_days": int(order_days),
                        "total_rial": round(float(total_rial or 0), 0),
                        "last_order_date": str(last_jk),
                        "days_since_last": days_since,
                        "avg_cycle_days": avg_cycle,
                        "overdue_ratio": ratio,
                        "churn_risk": "high" if ratio >= 1.8 else "medium",
                    }
                )
        at_risk.sort(key=lambda x: (-x["total_rial"], -x["overdue_ratio"]))
        return {
            "core": core_name,
            "customer": None,
            "recommendations": [],
            "at_risk": at_risk[:limit],
        }
    finally:
        con.close()


def _require_admin() -> None:
    actor = rbac.CURRENT.get()
    if actor is not None and not actor.is_admin:
        raise HTTPException(403, "فقط مدیر سامانه مجاز به انجام این عملیات است")


@router.get("/api/admin/digest/config")
def get_digest_config():
    _require_admin()
    cfg = load_digest_config()
    cfg["sections"] = digest_report.normalize_sections(cfg.get("sections"))
    cfg["available_fields"] = digest_report.DIGEST_FIELDS
    return cfg


@router.put("/api/admin/digest/config")
def update_digest_config(payload: dict[str, Any] = Body(...)):
    _require_admin()
    cfg = load_digest_config()
    if "enabled" in payload:
        cfg["enabled"] = bool(payload["enabled"])
    if "frequency" in payload and payload["frequency"] in ("daily", "weekly"):
        cfg["frequency"] = payload["frequency"]
    if "schedule_hour" in payload:
        try:
            cfg["schedule_hour"] = max(0, min(23, int(payload["schedule_hour"])))
        except (TypeError, ValueError):
            pass
    if "core" in payload and payload["core"] in ("kg", "ch"):
        cfg["core"] = payload["core"]
    if "recipients" in payload:
        raw_rec = payload["recipients"]
        if isinstance(raw_rec, str):
            raw_rec = [x.strip() for x in raw_rec.replace(";", ",").split(",") if x.strip()]
        if isinstance(raw_rec, list):
            cfg["recipients"] = [str(x).strip() for x in raw_rec if "@" in str(x)][:20]
    if "sections" in payload:
        cfg["sections"] = digest_report.normalize_sections(payload["sections"])
    if "top_n" in payload:
        try:
            cfg["top_n"] = max(3, min(10, int(payload["top_n"])))
        except (TypeError, ValueError):
            pass
    if "custom_note" in payload:
        cfg["custom_note"] = str(payload["custom_note"] or "").strip()[:300]
    saved = save_digest_config(cfg)
    saved["available_fields"] = digest_report.DIGEST_FIELDS
    return saved


@router.post("/api/admin/digest/send-now")
def send_digest_now(payload: dict[str, Any] | None = Body(default=None)):
    _require_admin()
    cfg = load_digest_config()
    body = payload or {}
    core_code = body.get("core") or cfg.get("core") or DEFAULT_CORE
    sections = digest_report.normalize_sections(
        body["sections"] if "sections" in body else cfg.get("sections")
    )
    try:
        top_n = max(3, min(10, int(body.get("top_n") or cfg.get("top_n") or 5)))
    except (TypeError, ValueError):
        top_n = 5
    custom_note = str(
        body["custom_note"] if "custom_note" in body else (cfg.get("custom_note") or "")
    ).strip()[:300]
    preview_only = bool(body.get("preview_only"))

    recipients = body.get("recipients") if "recipients" in body else (cfg.get("recipients") or [])
    if isinstance(recipients, str):
        recipients = [x.strip() for x in recipients.replace(";", ",").split(",") if "@" in x]

    con = _con()
    try:
        summary = digest_report.collect_digest_data(
            con,
            core_code=core_code,
            sections=sections,
            top_n=top_n,
            anomalies_fn=compute_anomalies,
        )
    finally:
        con.close()

    subject, plain_text, html_body = digest_report.render_digest_email(
        summary,
        sections=sections,
        custom_note=custom_note,
    )

    delivery = {"sent": False, "detail": "گیرنده‌ای ثبت نشده است (فقط پیش‌نمایش ساخته شد)."}
    if preview_only:
        delivery = {"sent": True, "detail": "پیش‌نمایش گزارش آماده شد."}
    elif recipients:
        try:
            login_alerts.send_custom_email(recipients, subject, plain_text, html_body)
            delivery = {"sent": True, "detail": f"با موفقیت به {len(recipients)} گیرنده ارسال شد."}
            cfg["last_status"] = "ok"
            cfg["last_error"] = ""
        except Exception as exc:
            delivery = {"sent": False, "detail": f"خطا در ارسال ایمیل: {exc}"}
            cfg["last_status"] = "error"
            cfg["last_error"] = str(exc)
        cfg["last_sent_at"] = datetime.now(timezone.utc).isoformat()
        save_digest_config(cfg)

    return {
        "ok": True,
        "core": core_code,
        "sections": sections,
        "summary": summary,
        "delivery": delivery,
        "preview_html": html_body,
    }


def _require_valid_tier(tier: str) -> str:
    clean = str(tier or "").strip().lower()
    if clean not in digest_tiers.VALID_TIERS:
        raise HTTPException(status_code=400, detail=f"سطح گزارش نامعتبر است: {tier}")
    return clean


def _list_targets_safe(con, tier: str, core_code: str) -> list[str]:
    if con is None:
        return []
    try:
        return digest_tiers.list_tier_targets(con, tier, core_code=core_code)
    except Exception:
        logger.warning("Failed to list available targets for digest tier=%s", tier, exc_info=True)
        return []


@router.get("/api/admin/digest/tiers")
def get_digest_tiers():
    _require_admin()
    result: dict[str, Any] = {}
    con = None
    try:
        con = _con()
    except Exception:
        logger.warning("Could not open DuckDB for digest tier targets", exc_info=True)
    try:
        for t in digest_tiers.VALID_TIERS:
            cfg = digest_tiers.get_tier_config(t)
            cfg["available_targets"] = _list_targets_safe(con, t, cfg.get("core") or DEFAULT_CORE)
            result[t] = cfg
    finally:
        if con is not None:
            con.close()
    return result


@router.put("/api/admin/digest/tiers/{tier}")
def update_digest_tier(tier: str, payload: dict[str, Any] = Body(...)):
    _require_admin()
    t = _require_valid_tier(tier)
    updated = digest_tiers.update_tier_config(t, payload)
    con = None
    try:
        con = _con()
    except Exception:
        logger.warning("Could not open DuckDB for digest tier targets", exc_info=True)
    try:
        updated["available_targets"] = _list_targets_safe(con, t, updated.get("core") or DEFAULT_CORE)
    finally:
        if con is not None:
            con.close()
    return updated


@router.post("/api/admin/digest/tiers/{tier}/send-now")
def send_digest_tier_now(tier: str, payload: dict[str, Any] | None = Body(default=None)):
    _require_admin()
    t = _require_valid_tier(tier)
    return digest_tiers.send_tier_digest(t, payload)


DIGEST_MAX_RETRY_ATTEMPTS = 3
DIGEST_RETRY_INTERVAL_MINUTES = 10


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


def maybe_send_scheduled_digest(now: datetime | None = None) -> dict[str, Any] | None:
    """Check digest_config.json and send the scheduled Executive Digest once per due day.

    Called periodically by the single-leader `bi_scheduler` loop (every ~30s).
    Uses Tehran local time so `schedule_hour` matches what admins configure in the UI,
    persists `last_scheduled_date` upon final success (or permanent failure) so restarts
    never double-send, and retries transient DNS/network failures up to
    `DIGEST_MAX_RETRY_ATTEMPTS` times within the same hour spaced by
    `DIGEST_RETRY_INTERVAL_MINUTES`.
    """
    cfg = load_digest_config()
    if not cfg.get("enabled"):
        return None
    recipients = cfg.get("recipients") or []
    if not recipients:
        return None

    current = now if now is not None else _tehran_now()
    now_utc = _now_utc_for(current)
    today_str = current.strftime("%Y-%m-%d")
    if cfg.get("last_scheduled_date") == today_str:
        return None

    try:
        target_hour = max(0, min(23, int(cfg.get("schedule_hour", 8))))
    except (TypeError, ValueError):
        target_hour = 8
    if current.hour != target_hour:
        return None

    freq = str(cfg.get("frequency") or "daily").lower()
    # Weekly digest runs on Saturdays (Python weekday(): Mon=0 .. Sat=5, Sun=6)
    if freq == "weekly" and current.weekday() != 5:
        return None

    prev_attempts = int(cfg.get("retry_attempts") or 0) if cfg.get("retry_date") == today_str else 0
    if prev_attempts >= DIGEST_MAX_RETRY_ATTEMPTS:
        return None
    if cfg.get("retry_date") == today_str:
        next_retry_dt = _parse_iso_utc(cfg.get("next_retry_at"))
        if next_retry_dt is not None and now_utc < next_retry_dt:
            return None

    attempt = prev_attempts + 1
    next_retry_iso = (now_utc + timedelta(minutes=DIGEST_RETRY_INTERVAL_MINUTES)).isoformat()

    # Reserve attempt slot before sending to prevent duplicate rapid triggers across ticks/restarts
    cfg["retry_date"] = today_str
    cfg["retry_attempts"] = attempt
    cfg["next_retry_at"] = next_retry_iso
    save_digest_config(cfg)

    logger.info(
        "Running scheduled Executive Digest (core=%s, freq=%s, hour=%s, recipients=%d, attempt=%d/%d)",
        cfg.get("core"),
        freq,
        target_hour,
        len(recipients),
        attempt,
        DIGEST_MAX_RETRY_ATTEMPTS,
    )
    res = send_digest_now(None)
    latest = load_digest_config()
    delivery = res.get("delivery", {})
    if delivery.get("sent"):
        latest["last_scheduled_date"] = today_str
        latest["retry_date"] = None
        latest["retry_attempts"] = 0
        latest["next_retry_at"] = None
        save_digest_config(latest)
        logger.info("Scheduled Executive Digest delivered: %s", delivery.get("detail"))
    else:
        detail = str(delivery.get("detail") or "")
        err_text = str(latest.get("last_error") or detail)
        transient = login_alerts.is_transient_email_error(err_text)
        if transient and attempt < DIGEST_MAX_RETRY_ATTEMPTS:
            latest["retry_date"] = today_str
            latest["retry_attempts"] = attempt
            latest["next_retry_at"] = next_retry_iso
            save_digest_config(latest)
            logger.warning(
                "Scheduled Executive Digest attempt %d/%d failed transiently (%s); next retry at %s",
                attempt,
                DIGEST_MAX_RETRY_ATTEMPTS,
                detail,
                next_retry_iso,
            )
        else:
            latest["last_scheduled_date"] = today_str
            latest["retry_date"] = today_str
            latest["retry_attempts"] = attempt
            latest["next_retry_at"] = None
            save_digest_config(latest)
            logger.warning(
                "Scheduled Executive Digest failed permanently after attempt %d/%d: %s",
                attempt,
                DIGEST_MAX_RETRY_ATTEMPTS,
                detail,
            )
    return res
