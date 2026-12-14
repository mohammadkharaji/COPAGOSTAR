"""Executive holding aggregation (kg+ch), weighted EOM forecast (N01), and Alert Center (BI-05 / N03-N05)."""
from __future__ import annotations

from collections import defaultdict
from functools import lru_cache

from fastapi import APIRouter, HTTPException, Query, Request

from . import rbac
from .config import CORES, DEFAULT_CORE, HOLIDAYS, PROMO_KALA_SOURCES
from .jalali import days_in_jalali_month, gregorian_to_jalali, is_working_day, jalali_to_gregorian
from .queries import METRICS_SQL, metrics_dict
from .query_helpers import (
    SALES_ONLY,
    _core,
    _dims,
    _range,
    api_cache_get as cache_get,
    api_cache_set as cache_set,
    api_con as _con,
    cache_key,
)

router = APIRouter()


def _table_exists(con, table_name: str) -> bool:
    return bool(
        con.execute("SELECT COUNT(*) FROM information_schema.tables WHERE table_name=?", [table_name]).fetchone()[0]
    )


@lru_cache(maxsize=4096)
def _jdate_ordinal(jk: int) -> int:
    return jalali_to_gregorian(jk // 10000, jk // 100 % 100, jk % 100).toordinal()


def _jdate_span(min_jk: int | None, max_jk: int | None) -> int:
    if not min_jk or not max_jk or min_jk == max_jk:
        return 0
    return max(0, _jdate_ordinal(max_jk) - _jdate_ordinal(min_jk))


def weighted_eom_forecast(
    con,
    core_name: str,
    target_month: str,
    current_actual: float,
    working_days: int,
    elapsed_working_days: int,
    dim_sql: str = "",
    dim_args: list | tuple = (),
) -> dict:
    """Forecast end-of-month total using historical 3-month cumulative working-day curves (N01 / BI-06)."""
    linear = (current_actual / elapsed_working_days * working_days) if elapsed_working_days > 0 else None
    low_confidence = elapsed_working_days < 4
    if elapsed_working_days <= 0 or working_days <= 0:
        return {
            "weighted_projected_rial": None,
            "linear_projected_rial": None,
            "history_months_used": 0,
            "low_confidence": True,
            "historical_cumulative_share": None,
        }
    if elapsed_working_days >= working_days:
        return {
            "weighted_projected_rial": current_actual,
            "linear_projected_rial": current_actual,
            "history_months_used": 0,
            "low_confidence": False,
            "historical_cumulative_share": 1.0,
        }

    prev_months = [
        r[0]
        for r in con.execute(
            f"SELECT DISTINCT year_month FROM fact_sales WHERE core=? AND year_month < ?{dim_sql} ORDER BY 1 DESC LIMIT 3",
            [core_name, target_month, *dim_args],
        ).fetchall()
        if r[0] and str(r[0]).isdigit() and len(str(r[0])) == 6
    ]
    shares: list[float] = []
    if prev_months:
        placeholders = ",".join("?" * len(prev_months))
        day_rows = con.execute(
            f"""SELECT year_month, (jdate_key % 100) AS jd, COALESCE(SUM(rial_vat), 0) AS amt
                FROM fact_sales
                WHERE core=? AND year_month IN ({placeholders}) AND jdate_key IS NOT NULL{dim_sql}
                GROUP BY 1, 2""",
            [core_name, *prev_months, *dim_args],
        ).fetchall()
        by_ym_day: dict[str, dict[int, float]] = defaultdict(dict)
        for ym, jd, amt in day_rows:
            by_ym_day[ym][int(jd)] = float(amt or 0.0)

        for ym in prev_months:
            pjy, pjm = int(ym[:4]), int(ym[4:])
            p_mdays = days_in_jalali_month(pjy, pjm)
            p_work_to = [0] * (p_mdays + 1)
            for d in range(1, p_mdays + 1):
                p_work_to[d] = p_work_to[d - 1] + (1 if is_working_day(pjy, pjm, d, HOLIDAYS) else 0)
            p_total_work = p_work_to[p_mdays]
            if p_total_work <= 0:
                continue
            target_work = min(elapsed_working_days, p_total_work)
            cutoff_day = next((d for d in range(1, p_mdays + 1) if p_work_to[d] >= target_work), p_mdays)
            full_amt = sum(by_ym_day[ym].values())
            part_amt = sum(v for d, v in by_ym_day[ym].items() if d <= cutoff_day)
            if full_amt > 0 and part_amt > 0:
                share = part_amt / full_amt
                if 0.02 <= share <= 1.25:
                    shares.append(share)

    if shares:
        avg_share = sum(shares) / len(shares)
        weighted = current_actual / avg_share
    else:
        avg_share = None
        weighted = linear
    return {
        "weighted_projected_rial": weighted,
        "linear_projected_rial": linear,
        "history_months_used": len(shares),
        "low_confidence": low_confidence,
        "historical_cumulative_share": round(avg_share, 4) if avg_share is not None else None,
    }


def compute_holding_summary(request: Request, start: str | None = None, end: str | None = None) -> dict:
    """Aggregate canonical sales metrics across all sales cores permitted to the caller (N08 / R01)."""
    principal = rbac.require()
    permitted = [c for c in CORES if c in principal.cores]
    ck = cache_key("holding_summary", request, ",".join(permitted))
    if (cached := cache_get(ck)) is not None:
        return cached
    rng, rargs = _range(start, end)
    dim, dargs = _dims(request)
    con = _con()
    per_core = []
    totals = {
        "sum_rial_vat": 0.0,
        "net_rial": 0.0,
        "promo_total_rial": 0.0,
        "returns_rial": 0.0,
        "sum_qty": 0.0,
        "sum_qty_net": 0.0,
        "invoice_count": 0,
        "active_customers": 0,
    }
    try:
        for c in permitted:
            cname = CORES[c]
            row = con.execute(
                f"SELECT {METRICS_SQL} FROM fact_sales WHERE core=?{rng}{dim}",
                [*PROMO_KALA_SOURCES, cname, *rargs, *dargs],
            ).fetchone()
            qty_net = con.execute(
                f"SELECT COALESCE(SUM(qty) FILTER (WHERE NOT is_promo), 0) FROM fact_sales WHERE core=?{rng}{dim}",
                [cname, *rargs, *dargs],
            ).fetchone()[0]
            m = metrics_dict(row)
            has_target = c == "kg"
            entry = {
                "core": c,
                "label": cname,
                "target_available": has_target,
                "target_note": None if has_target else "تارگت رسمی این هسته هنوز بارگذاری نشده است",
                **m,
                "sum_qty_net": qty_net or 0.0,
            }
            per_core.append(entry)
            for k in ("sum_rial_vat", "net_rial", "promo_total_rial", "returns_rial", "sum_qty", "invoice_count"):
                totals[k] += float(m[k] or 0)
            totals["sum_qty_net"] += float(qty_net or 0.0)
        # Distinct customer count across all permitted cores cleanly
        if permitted:
            core_names = [CORES[c] for c in permitted]
            placeholders = ",".join("?" * len(core_names))
            totals["active_customers"] = con.execute(
                f"SELECT COUNT(DISTINCT customer_code) FROM fact_sales WHERE core IN ({placeholders}){rng}{dim}",
                [*core_names, *rargs, *dargs],
            ).fetchone()[0]
    finally:
        con.close()

    total_net = totals["net_rial"]
    for c_row in per_core:
        c_row["net_share"] = (c_row["net_rial"] / total_net) if total_net else 0.0

    totals["promo_percent"] = (totals["promo_total_rial"] / totals["sum_rial_vat"]) if totals["sum_rial_vat"] else 0.0
    totals["return_percent"] = (abs(totals["returns_rial"]) / totals["sum_rial_vat"]) if totals["sum_rial_vat"] else 0.0
    out = {
        "available": bool(permitted),
        "cores_included": permitted,
        **totals,
        "cores": per_core,
    }
    cache_set(ck, out)
    return out


def compute_alerts_center(
    request: Request,
    core: str = DEFAULT_CORE,
    month: str | None = None,
    include_target: bool = True,
    include_vip: bool = True,
) -> dict:
    """Compute actionable sales, VIP, SKU anomaly, churn, and return/promo alerts within caller scope."""
    name = _core(core)
    ck = cache_key("alerts_center", request, core, extra=(month or "", include_target, include_vip))
    if (cached := cache_get(ck)) is not None:
        return cached

    dim, dargs = _dims(request)
    scope, sargs = rbac.scope_clause()
    alerts: list[dict] = []

    con = _con()
    try:
        ym = month
        if not ym:
            ym_row = con.execute(
                f"SELECT MAX(year_month) FROM fact_sales WHERE core=? AND year_month IS NOT NULL{scope}",
                [name, *sargs],
            ).fetchone()
            ym = ym_row[0] if ym_row else None
        if not ym:
            return {"available": False, "reason": "داده‌ای برای تحلیل هشدارها موجود نیست.", "summary": {"total": 0}, "alerts": []}

        last_jk = con.execute(
            f"SELECT MAX(jdate_key) FROM fact_sales WHERE core=? AND year_month=?{scope}",
            [name, ym, *sargs],
        ).fetchone()[0]
        if not last_jk:
            return {"available": False, "reason": "داده‌ای برای این ماه یافت نشد.", "summary": {"total": 0}, "alerts": []}
        as_of_day = last_jk % 100

        prev_months = [
            r[0]
            for r in con.execute(
                f"SELECT DISTINCT year_month FROM fact_sales WHERE core=? AND year_month < ?{scope} ORDER BY 1 DESC LIMIT 3",
                [name, ym, *sargs],
            ).fetchall()
            if r[0]
        ]

        # 1. SKU / Brand velocity anomalies (N04) using same day window across prior 3 months
        if prev_months:
            p_ph = ",".join("?" * len(prev_months))
            n_prev = len(prev_months)
            sku_rows = con.execute(
                f"""WITH cur AS (
                        SELECT product_name, MAX(brand) AS brand, COALESCE(SUM(rial_vat), 0) AS cur_val
                        FROM fact_sales
                        WHERE core=? AND year_month=? AND {SALES_ONLY} AND product_name IS NOT NULL{dim}
                        GROUP BY 1
                    ),
                    prev AS (
                        SELECT product_name, COALESCE(SUM(rial_vat), 0) / ? AS prev_avg
                        FROM fact_sales
                        WHERE core=? AND year_month IN ({p_ph}) AND (jdate_key % 100) <= ?
                              AND {SALES_ONLY} AND product_name IS NOT NULL{dim}
                        GROUP BY 1
                    )
                    SELECT COALESCE(c.product_name, p.product_name),
                           c.brand,
                           COALESCE(c.cur_val, 0) AS cur_val,
                           COALESCE(p.prev_avg, 0) AS prev_avg
                    FROM cur c FULL OUTER JOIN prev p ON c.product_name = p.product_name
                    WHERE COALESCE(p.prev_avg, 0) > 0""",
                [name, ym, *dargs, n_prev, name, *prev_months, as_of_day, *dargs],
            ).fetchall()
            ranked_skus = []
            for pname, brand, cur_v, prev_avg in sku_rows:
                delta = (cur_v - prev_avg) / prev_avg
                if delta <= -0.35 or delta >= 1.0:
                    ranked_skus.append((abs(cur_v - prev_avg), pname, brand, cur_v, prev_avg, delta))
            for _, pname, brand, cur_v, prev_avg, delta in sorted(ranked_skus, reverse=True)[:5]:
                is_drop = delta < 0
                alerts.append({
                    "id": f"sku:{pname}",
                    "category": "sku_anomaly",
                    "severity": "critical" if delta <= -0.55 else "warning" if is_drop else "info",
                    "title": f"{'افت شدید' if is_drop else 'جهش فروش'} کالا: {pname}",
                    "detail": f"تغییر {round(delta * 100, 1)}٪ نسبت به میانگین هم‌بازه ۳ ماه قبل ({brand or '—'})",
                    "entity_code": pname,
                    "entity_name": pname,
                    "metric_value": round(cur_v),
                    "baseline_value": round(prev_avg),
                    "delta_pct": round(delta, 3),
                })

        # 2. VIP Drop Alert (N03)
        if include_vip and _table_exists(con, "dim_vip_customer") and prev_months:
            from .vip import _vip_scope_clause
            vip_scope, vip_sargs = _vip_scope_clause("v")
            p_ph = ",".join("?" * len(prev_months))
            n_prev = len(prev_months)
            vip_rows = con.execute(
                f"""WITH vip_prev AS (
                        SELECT customer_code, COALESCE(SUM(rial_vat), 0) / ? AS prev_avg
                        FROM fact_sales
                        WHERE core=? AND year_month IN ({p_ph}) AND {SALES_ONLY}{scope}
                        GROUP BY 1
                    ),
                    vip_cur AS (
                        SELECT customer_code, COALESCE(SUM(rial_vat), 0) AS cur_val
                        FROM fact_sales
                        WHERE core=? AND year_month=? AND {SALES_ONLY}{scope}
                        GROUP BY 1
                    )
                    SELECT v.customer_code, v.customer_name, v.vip_tier, v.branch,
                           COALESCE(c.cur_val, 0), COALESCE(p.prev_avg, 0)
                    FROM dim_vip_customer v
                    LEFT JOIN vip_prev p ON p.customer_code = v.customer_code
                    LEFT JOIN vip_cur c ON c.customer_code = v.customer_code
                    WHERE COALESCE(p.prev_avg, 0) > 0{vip_scope}""",
                [n_prev, name, *prev_months, *sargs, name, ym, *sargs, *vip_sargs],
            ).fetchall()
            vip_alerts = []
            for vcode, vname, vtier, vbranch, cur_v, prev_avg in vip_rows:
                delta = (cur_v - prev_avg) / prev_avg
                if (cur_v == 0 and as_of_day >= 10) or delta <= -0.4:
                    vip_alerts.append((prev_avg - cur_v, vcode, vname, vtier, vbranch, cur_v, prev_avg, delta))
            for _, vcode, vname, vtier, vbranch, cur_v, prev_avg, delta in sorted(vip_alerts, reverse=True)[:5]:
                alerts.append({
                    "id": f"vip:{vcode}",
                    "category": "vip_drop",
                    "severity": "critical" if cur_v == 0 else "warning",
                    "title": f"افت خرید مشتری VIP: {vname}",
                    "detail": f"شعبه {vbranch} ({vtier}) — {round(delta * 100, 1)}٪ نسبت به میانگین ماهانه",
                    "entity_code": vcode,
                    "entity_name": vname,
                    "metric_value": round(cur_v),
                    "baseline_value": round(prev_avg),
                    "delta_pct": round(delta, 3),
                })

        # 3. Personal-cycle early churn risk (N05)
        cycle_rows = con.execute(
            f"""SELECT customer_code, MAX(customer_name) AS cname, MAX(branch) AS branch,
                       COUNT(DISTINCT invoice_code) AS invs,
                       MIN(jdate_key) AS min_jk, MAX(jdate_key) AS max_jk,
                       COALESCE(SUM(rial_vat), 0) AS total_sales
                FROM fact_sales
                WHERE core=? AND {SALES_ONLY} AND rial_vat > 0 AND customer_code IS NOT NULL
                      AND jdate_key IS NOT NULL{dim}
                GROUP BY 1
                HAVING COUNT(DISTINCT invoice_code) >= 3""",
            [name, *dargs],
        ).fetchall()
        churn_candidates = []
        for ccode, cname, branch, invs, min_jk, max_jk, sales_val in cycle_rows:
            span = _jdate_span(min_jk, max_jk)
            avg_cycle = span / (invs - 1) if invs > 1 else 0
            days_since = _jdate_span(max_jk, last_jk)
            if avg_cycle >= 3 and days_since >= avg_cycle * 2.0:
                ratio = days_since / avg_cycle
                churn_candidates.append((sales_val, ccode, cname, branch, days_since, round(avg_cycle, 1), round(ratio, 2)))
        for sales_val, ccode, cname, branch, days_since, avg_cycle, ratio in sorted(churn_candidates, reverse=True)[:5]:
            alerts.append({
                "id": f"churn:{ccode}",
                "category": "early_churn_risk",
                "severity": "warning" if ratio < 3.0 else "critical",
                "title": f"ریسک ریزش زودهنگام: {cname}",
                "detail": f"شعبه {branch or '—'} — {days_since} روز تاخیر (میانگین چرخه خرید: {avg_cycle} روز)",
                "entity_code": ccode,
                "entity_name": cname,
                "metric_value": days_since,
                "baseline_value": avg_cycle,
                "delta_pct": round(ratio, 2),
            })

        # 4. Branch return or promo spikes
        core_totals = con.execute(
            f"""SELECT COALESCE(SUM(rial_vat), 0),
                       COALESCE(SUM(ABS(rial_vat)) FILTER (WHERE is_return), 0),
                       COALESCE(SUM(total_discount), 0) + COALESCE(SUM(discount), 0)
                FROM fact_sales WHERE core=? AND year_month=?{dim}""",
            [name, ym, *dargs],
        ).fetchone()
        c_gross, c_ret, c_disc = [float(x or 0) for x in core_totals]
        c_ret_rate = (c_ret / c_gross) if c_gross else 0.0
        c_disc_rate = (c_disc / c_gross) if c_gross else 0.0
        br_rows = con.execute(
            f"""SELECT branch,
                       COALESCE(SUM(rial_vat), 0),
                       COALESCE(SUM(ABS(rial_vat)) FILTER (WHERE is_return), 0),
                       COALESCE(SUM(total_discount), 0) + COALESCE(SUM(discount), 0)
                FROM fact_sales
                WHERE core=? AND year_month=? AND branch IS NOT NULL{dim}
                GROUP BY 1 HAVING SUM(rial_vat) > 0""",
            [name, ym, *dargs],
        ).fetchall()
        for br, bgross, bret, bdisc in br_rows:
            ret_r = float(bret or 0) / float(bgross)
            disc_r = float(bdisc or 0) / float(bgross)
            if ret_r > max(c_ret_rate * 1.6, 0.04):
                alerts.append({
                    "id": f"ret:{br}",
                    "category": "return_spike",
                    "severity": "warning",
                    "title": f"نرخ مرجوعی بالا در {br}",
                    "detail": f"نرخ مرجوعی {round(ret_r * 100, 1)}٪ (میانگین هسته: {round(c_ret_rate * 100, 1)}٪)",
                    "entity_code": br,
                    "entity_name": br,
                    "metric_value": round(ret_r * 100, 2),
                    "baseline_value": round(c_ret_rate * 100, 2),
                    "delta_pct": round((ret_r - c_ret_rate), 4),
                })
            if disc_r > max(c_disc_rate * 1.5, 0.14):
                alerts.append({
                    "id": f"promo:{br}",
                    "category": "promo_spike",
                    "severity": "warning",
                    "title": f"فشار پروموشن/تخفیف در {br}",
                    "detail": f"نسبت تخفیف {round(disc_r * 100, 1)}٪ (میانگین هسته: {round(c_disc_rate * 100, 1)}٪)",
                    "entity_code": br,
                    "entity_name": br,
                    "metric_value": round(disc_r * 100, 2),
                    "baseline_value": round(c_disc_rate * 100, 2),
                    "delta_pct": round((disc_r - c_disc_rate), 4),
                })
    finally:
        con.close()

    # 5. Branch / commercial-group behind pace alerts (BI-03 / BI-05)
    if include_target and core in ("kg", "ch"):
        from . import target as _target
        try:
            rep = _target.build_report(core, month=ym, by="branch")
        except HTTPException:
            rep = {"available": False}
        if rep.get("available") and rep.get("elapsed_working_days", 0) >= 4:
            for r in rep.get("rows", []):
                if not r.get("synthetic") and r.get("status") == "behind":
                    pct = round((r.get("achieved_pct") or 0) * 100, 1)
                    exp_pct = round((rep.get("expected_pct") or 0) * 100, 1)
                    alerts.append({
                        "id": f"pace:{r['key']}",
                        "category": "branch_behind_pace",
                        "severity": "critical" if pct < exp_pct * 0.7 else "warning",
                        "title": f"عقب‌ماندگی از برنامه: {r['label']}",
                        "detail": f"تحقق {pct}٪ در برابر انتظار زمانی {exp_pct}٪ (سهمیه روزانه: {round(r.get('needed_per_day_rial') or 0):,} ریال)",
                        "entity_code": r["key"],
                        "entity_name": r["label"],
                        "metric_value": round(r.get("actual_rial") or 0),
                        "baseline_value": round(r.get("expected_rial") or 0),
                        "delta_pct": round((r.get("achieved_pct") or 0) - (rep.get("expected_pct") or 0), 3),
                    })

    severity_rank = {"critical": 0, "warning": 1, "info": 2}
    alerts.sort(key=lambda a: (severity_rank.get(a["severity"], 9), a["category"], a["id"]))
    by_cat: dict[str, int] = defaultdict(int)
    by_sev: dict[str, int] = {"critical": 0, "warning": 0, "info": 0}
    for a in alerts:
        by_cat[a["category"]] += 1
        by_sev[a["severity"]] = by_sev.get(a["severity"], 0) + 1

    res = {
        "available": True,
        "core": core,
        "month": ym,
        "summary": {
            "total": len(alerts),
            **by_sev,
            "by_category": dict(by_cat),
        },
        "alerts": alerts,
    }
    cache_set(ck, res)
    return res


@router.get("/api/holding/summary")
def holding_summary(request: Request, start: str | None = Query(None), end: str | None = Query(None)):
    return compute_holding_summary(request, start=start, end=end)


@router.get("/api/alerts/center")
def alerts_center(request: Request, core: str = DEFAULT_CORE, month: str | None = Query(None)):
    p = rbac.require()
    has_page = lambda pg: p.is_admin or pg in p.pages
    return compute_alerts_center(
        request,
        core=core,
        month=month,
        include_target=has_page("target"),
        include_vip=has_page("vip_customers"),
    )
