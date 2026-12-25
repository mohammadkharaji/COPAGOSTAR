"""Monthly sales target vs actual (read-only). Targets are loaded from target_<core>_<YYYYMM>.tsv by app.ingest.

Actual = Rial+Vat of every row of the month, promotions included and returns counted negatively, whose product's
TargetCategory is one of the month's target categories. The expected share of the month is the same working-day rule
the dashboard's pace card uses: working days up to the last day with data / working days of the month (Fridays and
SR_HOLIDAYS are off).
"""
from __future__ import annotations

import re
from collections import defaultdict, namedtuple

from fastapi import APIRouter, HTTPException, Query, Request

from . import rbac, target_chain, target_drilldown, target_sales
from .config import CORES, DB_PATH, HOLIDAYS
from .db import connect
from .jalali import days_in_jalali_month, format_jdate, is_working_day
from .query_helpers import cache_get, cache_key, cache_set

router = APIRouter(prefix="/api/target")

TARGET_CORES = ("kg", "ch")
BY = ("branch", "regional_manager", "manager", "supervisor", "visitor", "line", "group", "category")
FILTERS = ("branch", "line", "regional_manager", "manager", "supervisor", "group", "category", "visitor")
# achieved / expected-to-date: at or above ON_TRACK is on plan, at or above WATCH is slightly behind, below is behind
ON_TRACK, WATCH = 1.0, 0.9
NO_CODE = "__no_code__"      # target rows of visitors that cannot be matched to a visitor code
OTHER = "__other__"          # sales of visitors that have no target
NO_SUPERVISOR, NO_MANAGER, NO_REG_MANAGER = "بدون سرپرست در فایل تارگت", "بدون مدیر در فایل تارگت", "بدون مدیر ناحیه در اطلاعات پرسنل"
NO_TARGET = "__no_target__"  # sales of products whose category has no target (counted in actual, shown apart)

T = namedtuple("T", "branch line category group code name supervisor manager rial coverage", defaults=(0.0,))
A = namedtuple("A", "branch line code category day amount customer")


def _table_exists(con, name: str) -> bool:
    return bool(con.execute("SELECT COUNT(*) FROM information_schema.tables WHERE table_name=?", [name]).fetchone()[0])


def _is_working(jy: int, jm: int, d: int) -> bool:
    return is_working_day(jy, jm, d, HOLIDAYS)


def _target_scope_clause(alias: str = "") -> tuple[str, list]:
    """Scope clause for fact_target (which has branch & supervisor, but no account_class)."""
    p = rbac.require()
    if p.scope_mode == "office":
        prefix = f"{alias}." if alias else ""
        branches = sorted({o.split("|", 1)[0] for o in p.offices if "|" in o})
        if branches:
            return f" AND {prefix}branch IN ({','.join('?' * len(branches))})", branches
        return " AND 1=0", []
    return rbac.scope_clause(alias)


def _status(achieved: float, expected: float) -> str | None:
    if expected <= 0:
        return None
    r = achieved / expected
    return "ahead" if r >= ON_TRACK else "near" if r >= WATCH else "behind"


def _filters(request: Request, core: str = "kg") -> dict[str, set[str]]:
    keys = target_chain.CHAIN_FILTERS if core == "ch" else FILTERS
    out = {}
    for k in keys:
        vals = {v for v in request.query_params.getlist(k) if v}
        if vals:
            out[k] = vals
    if core == "ch":
        branch_vals = {v for v in request.query_params.getlist("branch") if v}
        if branch_vals:
            out.setdefault("region", set()).update(branch_vals)
    return out


@router.get("")
def target_report(request: Request, core: str = "kg", month: str | None = Query(None), by: str = "branch"):
    rbac.check_core(core) if core in CORES else None
    flt = _filters(request, core)
    extra = (month or "", by, tuple(sorted((k, tuple(sorted(flt[k]))) for k in flt)), tuple(HOLIDAYS))
    ck = cache_key("target", request, core, extra=extra)
    if (cached := cache_get(ck)) is not None:
        return cached
    res = build_report(core, month, by, flt)
    cache_set(ck, res)
    return res


@router.get("/drilldown")
def target_drilldown_report(
    request: Request,
    core: str = "kg",
    month: str | None = Query(None),
    level: str = "office",
):
    rbac.check_core(core) if core in CORES else None
    keys = target_drilldown.CH_FILTER_KEYS if core == "ch" else target_drilldown.KG_FILTER_KEYS
    flt = {k: request.query_params.get(k, "").strip() for k in keys if request.query_params.get(k, "").strip()}
    extra = (month or "", level, tuple(sorted(flt.items())), tuple(HOLIDAYS))
    ck = cache_key("target_drilldown", request, core, extra=extra)
    if (cached := cache_get(ck)) is not None:
        return cached
    res = target_drilldown.build_drilldown(core=core, month=month, level=level, filters=flt)
    cache_set(ck, res)
    return res


def build_report(core: str, month: str | None = None, by: str = "branch",
                 filters: dict[str, set[str]] | None = None,
                 include_customers: bool = False):
    """Single source of truth for target-page and widget metrics, selection and RBAC."""
    if core not in CORES:
        raise HTTPException(400, "هسته فروش نامعتبر است")
    if core == "ch":
        return target_chain.build_chain_report(
            month=month,
            by=by,
            filters=filters,
            include_customers=include_customers,
        )
    if by not in BY:
        raise HTTPException(400, "بعد گزارش نامعتبر است")
    if month is not None and (not re.fullmatch(r"\d{6}", month) or not 1 <= int(month[4:]) <= 12):
        raise HTTPException(400, "ماه باید به شکل 140507 باشد")
    rbac.check_core(core)
    if core not in TARGET_CORES:
        return {"available": False, "core": core, "months": [], "reason": "تارگت این هسته هنوز تعریف نشده است."}
    if not DB_PATH.exists():
        raise HTTPException(503, "پایگاه داده هنوز ساخته نشده است")
    name = CORES[core]
    filters = filters or {}
    con = connect(read_only=True)
    try:
        if not _table_exists(con, "fact_target"):
            return {"available": False, "core": core, "months": [], "reason": "هنوز هیچ تارگتی بارگذاری نشده است."}
        t_scope, t_sargs = _target_scope_clause("t")
        months = [{"month": m, "rows": n, "target_rial": s, "loaded_at": at} for m, n, s, at in con.execute(
            f"""SELECT t.month, COUNT(*), SUM(t.target_rial), MAX(m.loaded_at) FROM fact_target t
               LEFT JOIN ingest_manifest m ON m.file_name = t.chunk_id || '.tsv'
               WHERE t.core=?{t_scope} GROUP BY 1 ORDER BY 1 DESC""", [name, *t_sargs]).fetchall()]
        if not months:
            return {"available": False, "core": core, "months": [], "reason": "هنوز هیچ تارگتی بارگذاری نشده است."}
        ym = month or months[0]["month"]
        if ym not in {m["month"] for m in months}:
            raise HTTPException(404, "تارگت این ماه بارگذاری نشده است")
        if not 1 <= int(ym[4:]) <= 12:
            raise HTTPException(400, "ماه تارگت نامعتبر است")
        b_scope, b_sargs = _target_scope_clause()
        trows = [T(*r) for r in con.execute(
            f"""SELECT branch, line, target_category, product_group, visitor_code, visitor_name, supervisor, manager,
                       target_rial, COALESCE(target_coverage, 0)
               FROM fact_target WHERE core=? AND month=?{b_scope}""", [name, ym, *b_sargs]).fetchall()]
        s_scope, s_sargs = rbac.scope_clause("s")
        plain_s_scope, plain_s_args = rbac.scope_clause()
        by_name = target_sales.visitor_codes_by_name(con, name, plain_s_scope, plain_s_args)
        sales = target_sales.month_sales(con, name, ym, s_scope, s_sargs, include_customer=include_customers)
        last = con.execute(
            f"SELECT MAX(jdate_key) FROM fact_sales WHERE core=?{plain_s_scope}", [name, *plain_s_args]
        ).fetchone()[0]
        reg_by_visitor: dict[str, str] = {}
        reg_by_bs: dict[tuple[str, str], str] = {}
        reg_by_branch_sets: dict[str, set[str]] = defaultdict(set)
        if _table_exists(con, "dim_personnel"):
            for vc, br, sup, reg in con.execute(
                "SELECT visitor_code, branch, supervisor, regional_manager FROM dim_personnel "
                "WHERE regional_manager IS NOT NULL AND regional_manager <> ''"
            ).fetchall():
                if vc:
                    reg_by_visitor[str(vc)] = reg
                if br and sup:
                    reg_by_bs[(str(br), str(sup))] = reg
                if br:
                    reg_by_branch_sets[str(br)].add(reg)
        reg_by_branch = {b: next(iter(s)) for b, s in reg_by_branch_sets.items() if len(s) == 1}
        from .analytics_alerts import weighted_eom_forecast
        eom_preview_actual = sum(r[5] or 0 for r in sales)
        jy_tmp, jm_tmp = int(ym[:4]), int(ym[4:])
        md_tmp = days_in_jalali_month(jy_tmp, jm_tmp)
        l_ym, l_day = (last // 100, last % 100) if last else (0, 0)
        as_of_tmp = max(0, min(l_day if int(ym) == l_ym else md_tmp if int(ym) < l_ym else 0, md_tmp))
        w_tot = sum(_is_working(jy_tmp, jm_tmp, d) for d in range(1, md_tmp + 1))
        w_el = sum(_is_working(jy_tmp, jm_tmp, d) for d in range(1, as_of_tmp + 1))
        eom_forecast = weighted_eom_forecast(
            con, name, ym, eom_preview_actual, w_tot, w_el, dim_sql=plain_s_scope, dim_args=plain_s_args
        )
    finally:
        con.close()

    trows = [t._replace(code=target_sales.resolve_code(t.code, t.name, by_name)) for t in trows]
    cats = {t.category for t in trows}
    mgr_sets: dict[tuple[str, str], set[str]] = defaultdict(set)
    for t in trows:
        if t.manager:
            mgr_sets[(t.branch, t.line)].add(t.manager)
    manager_of = {k: next(iter(v)) for k, v in mgr_sets.items() if len(v) == 1}
    group_of = {t.category: t.group for t in trows}
    codes: dict[str, dict] = {}
    for t in trows:
        if t.code:
            c = codes.setdefault(t.code, {"name": t.name, "supervisor": t.supervisor, "branch": t.branch, "rial": 0.0})
            c["rial"] += t.rial
    outside = sum(r[5] or 0 for r in sales if r[3] not in cats)
    arows = [A(r[0], r[1], r[2], r[3] if r[3] in cats else NO_TARGET, r[4], r[5] or 0.0, r[6] if include_customers else None)
             for r in sales]

    def reg_of(code, branch, supervisor):
        if code and code in reg_by_visitor:
            return reg_by_visitor[code]
        if branch and supervisor and (branch, supervisor) in reg_by_bs:
            return reg_by_bs[(branch, supervisor)]
        return reg_by_branch.get(branch or "")

    def t_attrs(t):
        return {"branch": t.branch, "line": t.line, "regional_manager": reg_of(t.code, t.branch, t.supervisor),
                "manager": t.manager, "supervisor": t.supervisor, "group": t.group,
                "category": t.category, "visitor": t.code}

    def a_attrs(a):
        sup = codes[a.code]["supervisor"] if a.code in codes else None
        return {"branch": a.branch, "line": a.line, "regional_manager": reg_of(a.code, a.branch, sup),
                "manager": manager_of.get((a.branch, a.line)), "supervisor": sup,
                "group": group_of.get(a.category, NO_TARGET), "category": a.category, "visitor": a.code}

    def keep(attrs, skip=None):
        return all(attrs[k] in v for k, v in filters.items() if k != skip)

    t_with_attrs = [(t, t_attrs(t)) for t in trows]
    options = {}
    for k in FILTERS:
        vals = {at[k] for _, at in t_with_attrs if keep(at, skip=k) and at[k]}
        options[k] = ([{"value": c, "label": codes[c]["name"]} for c in sorted(vals, key=lambda c: codes[c]["name"])]
                      if k == "visitor" else sorted(vals))
    tsel = [t for t, at in t_with_attrs if keep(at)]
    asel = [(a, at) for a, at in ((a, a_attrs(a)) for a in arows) if keep(at)]

    jy, jm = int(ym[:4]), int(ym[4:])
    month_days = days_in_jalali_month(jy, jm)
    last_ym, last_day = (last // 100, last % 100) if last else (0, 0)
    raw_as_of = last_day if int(ym) == last_ym else month_days if int(ym) < last_ym else 0
    as_of_day = max(0, min(raw_as_of, month_days))
    elapsed_to = [0] * (month_days + 1)
    for d in range(1, month_days + 1):
        elapsed_to[d] = elapsed_to[d - 1] + _is_working(jy, jm, d)
    working, elapsed = elapsed_to[month_days], elapsed_to[as_of_day]
    exp_pct = elapsed / working if working else 0.0
    remaining = working - elapsed

    def label(key):
        if by == "visitor":
            return ("ویزیتورهای بدون کد (هدف فقط در شعبه/سرپرست/مدیر لحاظ شده)" if key == NO_CODE
                    else "سایر ویزیتورها (بدون تارگت)" if key == OTHER else codes[key]["name"])
        return "سایر (بدون تارگت)" if key == NO_TARGET else key

    def key_t(t):
        return {"branch": t.branch, "line": t.line, "regional_manager": reg_of(t.code, t.branch, t.supervisor) or NO_REG_MANAGER,
                "manager": t.manager, "supervisor": t.supervisor, "group": t.group,
                "category": t.category, "visitor": t.code or NO_CODE}[by]

    def key_a(a, at):
        return {"branch": a.branch or "—", "line": a.line or "—", "regional_manager": at["regional_manager"] or NO_REG_MANAGER,
                "manager": at["manager"] or NO_MANAGER, "supervisor": at["supervisor"] or NO_SUPERVISOR,
                "group": at["group"], "category": a.category,
                "visitor": a.code if a.code in codes else OTHER}[by]

    agg: dict[str, list[float]] = defaultdict(lambda: [0.0, 0.0, 0.0])
    for t in tsel:
        agg[key_t(t)][0] += t.rial
        agg[key_t(t)][2] += float(t.coverage or 0.0)
    for a, at in asel:
        agg[key_a(a, at)][1] += a.amount

    hist_share = eom_forecast.get("historical_cumulative_share")
    low_confidence = bool(elapsed < 4)

    def metrics(target, actual):
        expected = target * exp_pct
        linear_proj = actual / elapsed * working if elapsed else None
        weighted_proj = (actual / hist_share) if (elapsed and hist_share) else linear_proj
        return {
            "target_rial": target, "actual_rial": actual, "achieved_pct": actual / target if target else None,
            "expected_rial": expected, "gap_rial": actual - expected,
            "actual_per_day_rial": (actual / elapsed) if elapsed else None,
            "needed_per_day_rial": (max(target - actual, 0) / remaining) if remaining > 0 and target else None,
            "projected_rial": linear_proj,
            "weighted_projected_rial": weighted_proj,
            "forecast_method": ("completed" if elapsed >= working else "historical_share" if hist_share else "working_day_pace") if elapsed else None,
            "forecast_gap_rial": (weighted_proj - target) if weighted_proj is not None and target else None,
            "projected_pct": (linear_proj / target) if linear_proj is not None and target else None,
            "weighted_projected_pct": (weighted_proj / target) if weighted_proj is not None and target else None,
            "low_confidence": low_confidence,
            "status": _status(actual, expected) if target else None,
        }

    rows = []
    for key, (target, actual, cov_target) in sorted(agg.items(), key=lambda kv: (-kv[1][0], -kv[1][1])):
        row = {"key": key, "label": label(key), "synthetic": key in (NO_CODE, OTHER, NO_TARGET, NO_SUPERVISOR, NO_MANAGER, NO_REG_MANAGER),
               "target_coverage": round(cov_target, 1) if cov_target else None,
               **metrics(target, actual)}
        if row["synthetic"]:
            row["status"] = None
        if by == "visitor" and key in codes:
            row.update(code=key, branch=codes[key]["branch"], supervisor=codes[key]["supervisor"])
        rows.append(row)

    total_target = sum(t.rial for t in tsel)
    total_actual = sum(a.amount for a, _ in asel)
    targeted_actual = sum(a.amount for a, _ in asel if a.category != NO_TARGET)
    summary = {
        **metrics(total_target, total_actual),
        "targeted_actual_rial": targeted_actual,
        "targeted_achieved_pct": (targeted_actual / total_target) if total_target else None,
        "target_coverage_total": sum(float(t.coverage or 0.0) for t in tsel) or None,
        "forecast_history_months": eom_forecast.get("history_months_used", 0),
        "historical_cumulative_share": hist_share,
    }
    by_day: dict[int, float] = defaultdict(float)
    for a, _ in asel:
        if a.day:
            by_day[a.day] += a.amount
    daily, cum = [], 0.0
    for d in range(1, month_days + 1):
        has = d <= as_of_day
        cum += by_day.get(d, 0.0) if has else 0.0
        daily.append({"date": format_jdate(jy, jm, d), "day": d, "working": _is_working(jy, jm, d),
                      "actual_rial": by_day.get(d, 0.0) if has else None, "actual_cum_rial": cum if has else None,
                      "expected_cum_rial": total_target * elapsed_to[d] / working if working else 0.0,
                      "achieved_cum_pct": (cum / total_target) if has and total_target else None})
    no_code = {t.name for t in trows if not t.code}
    counts = defaultdict(int)
    for r in rows:
        if r["status"]:
            counts[r["status"]] += 1
    return {
        "available": True, "core": core, "month": ym, "jalali_month": f"{jy}/{jm:02d}", "by": by, "months": months,
        "as_of": format_jdate(jy, jm, as_of_day) if as_of_day else None, "month_days": month_days,
        "working_days": working, "elapsed_working_days": elapsed, "remaining_working_days": remaining, "expected_pct": exp_pct,
        "summary": summary, "status_counts": dict(counts), "rows": rows, "daily": daily,
        "active_customers_count": len({a.customer for a, _ in asel if a.customer is not None}) if include_customers else None,
        "options": options, "filters": {k: sorted(v) for k, v in filters.items()},
        "quality": {
            "visitors_in_target": len({t.name for t in trows}), "visitors_without_code": len(no_code),
            "target_rial_without_code": sum(t.rial for t in trows if not t.code),
            "sales_outside_target_categories_rial": outside,
            "target_categories": len(cats),
        },
        "thresholds": {"on_track": ON_TRACK, "watch": WATCH},
        "method": "تحقق = کل فروش ثبت‌شده (Rial+Vat، شامل ردیف‌های پروموشن و با کسر مرجوعی)، همان عدد نمای کلی داشبورد؛ فروش کالاهایی که دسته تارگتی ندارند در ردیف «سایر (بدون تارگت)» جدا نشان داده می‌شود. درصد انتظار = روزهای کاری تا آخرین روز دارای داده ÷ روزهای کاری ماه؛ همان قاعدهٔ کارت پیش‌بینی داشبورد (جمعه و SR_HOLIDAYS غیرکاری).",
    }
