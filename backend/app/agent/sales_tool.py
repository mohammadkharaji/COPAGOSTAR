"""Typed, read-only, RBAC-scoped Semantic Tools for the BI sales agent (no free-form SQL)."""
from __future__ import annotations

import json
import re
from typing import Literal

from starlette.datastructures import QueryParams

from .. import rbac
from ..config import CORES, DEFAULT_CORE, PROMO_KALA_SOURCES
from ..db import connect
from ..jalali import JALALI_MONTHS
from ..queries import METRICS_SQL, distinct_branches, distinct_months, metrics_dict
from ..query_helpers import SALES_ONLY

MONTH_RE = re.compile(r"\b(14\d{2})(0[1-9]|1[0-2])\b")


def _norm_fa(text: str) -> str:
    t = (text or "").replace("ي", "ی").replace("ك", "ک").replace("\u200c", " ")
    return " ".join(re.sub(r"[؟?!.,،:؛()«»]", " ", t).split())


def _match_rows(rows: list[dict], query: str | None) -> list[dict]:
    q_norm = _norm_fa(query or "")
    if not q_norm:
        return []
    words = q_norm.split()
    bigrams = [" ".join(words[i:i + 2]) for i in range(len(words) - 1)]
    out = []
    for r in rows:
        lbl = _norm_fa(str(r.get("label") or ""))
        if not lbl:
            continue
        if lbl in q_norm or any(bg in lbl for bg in bigrams):
            out.append(r)
    return out


def _detect_core(question: str) -> str:
    q = question or ""
    if any(k in q for k in ("هلدینگ", "تلفیق", "هر دو هسته", "کل شرکت", "kg+ch")):
        return "all"
    if any(k in q for k in ("چیتا", "زنجیره", "ch")):
        return "ch"
    return DEFAULT_CORE


def _detect_month(con, question: str, core_name: str, scope: str, sargs: list) -> str | None:
    q = question or ""
    if m := MONTH_RE.search(q):
        return f"{m.group(1)}{m.group(2)}"
    for idx, mname in enumerate(JALALI_MONTHS, 1):
        if mname in q:
            months = distinct_months(con, core_name, scope, sargs)
            matches = [ym for ym in months if ym.endswith(f"{idx:02d}")]
            if matches:
                return matches[-1]
    months = distinct_months(con, core_name, scope, sargs)
    if not months:
        return None
    if any(k in q for k in ("این ماه", "ماه جاری", "ماه اخیر", "آخرین ماه", "امروز")):
        return months[-1]
    if any(k in q for k in ("فروش کل", "خلاصه فروش کل", "کل سال", "مجموع", "تا الان", "تا امروز", "تجمعی")) or q.strip():
        return "all"
    return months[-1]


def get_sales_overview(
    core: Literal["kg", "ch", "all"] = DEFAULT_CORE,
    month: str | None = None,
    branch: str | None = None,
) -> dict:
    """Return canonical KPIs (net_rial, sum_rial_vat, returns_rial, promo_total_rial, active_customers) scoped by RBAC."""
    p = rbac.require()
    scope, sargs = rbac.scope_clause()
    permitted = [c for c in CORES if c in p.cores]
    target_cores = permitted if core == "all" else ([core] if core in permitted else [])
    if not target_cores:
        return {"available": False, "reason": "هسته درخواستی خارج از دسترسی کاربر است."}

    con = connect(read_only=True)
    try:
        core_names = [CORES[c] for c in target_cores]
        ph = ",".join("?" * len(core_names))
        args: list = [*PROMO_KALA_SOURCES, *core_names]
        where = f"core IN ({ph}){scope}"
        args.extend(sargs)
        months = distinct_months(con, core_names[0], scope, sargs)
        chosen_month = month
        if not chosen_month:
            chosen_month = _detect_month(con, "", core_names[0], scope, sargs)
        if chosen_month and chosen_month != "all":
            where += " AND year_month=?"
            args.append(chosen_month)
        if branch:
            where += " AND branch=?"
            args.append(branch)
        row = con.execute(f"SELECT {METRICS_SQL} FROM fact_sales WHERE {where}", args).fetchone()
        qty_where = where
        qty_args = args[2:]  # skip PROMO_KALA_SOURCES
        qty_net = con.execute(
            f"SELECT COALESCE(SUM(qty) FILTER (WHERE NOT is_promo), 0) FROM fact_sales WHERE {qty_where}",
            qty_args,
        ).fetchone()[0]
    finally:
        con.close()

    m = metrics_dict(row)
    return {
        "tool": "get_sales_overview",
        "available": True,
        "core": core,
        "cores_included": target_cores,
        "month": chosen_month,
        "months_included": months if chosen_month == "all" else ([chosen_month] if chosen_month else []),
        "branch_filter": branch,
        "scope_mode": p.scope_mode,
        **m,
        "sum_qty_net": float(qty_net or 0.0),
    }


def get_dimension_ranking(
    by: Literal["branch", "brand", "main_group", "supervisor", "visitor", "product"] = "branch",
    core: Literal["kg", "ch"] = DEFAULT_CORE,
    month: str | None = None,
    limit: int = 8,
) -> dict:
    """Rank top entities on one dimension using canonical net_rial & active_customers inside caller RBAC scope."""
    p = rbac.require()
    if by == "visitor" and not p.is_admin and "visitor" not in p.pages:
        return {"tool": "get_dimension_ranking", "available": False, "reason": "دسترسی به جزئیات ویزیتورها مجاز نیست."}
    if core not in p.cores or core not in CORES:
        return {"tool": "get_dimension_ranking", "available": False, "reason": "هسته خارج از دسترسی است."}
    col_map = {
        "branch": "branch",
        "brand": "brand",
        "main_group": "main_group",
        "supervisor": "supervisor",
        "visitor": "visitor",
        "product": "product_name",
    }
    col = col_map[by]
    scope, sargs = rbac.scope_clause()
    core_name = CORES[core]
    con = connect(read_only=True)
    try:
        chosen_month = month or _detect_month(con, "", core_name, scope, sargs)
        where = f"core=? AND {col} IS NOT NULL{scope}"
        params: list = [*PROMO_KALA_SOURCES, core_name, *sargs]
        if chosen_month and chosen_month != "all":
            where += " AND year_month=?"
            params.append(chosen_month)
        rows = con.execute(
            f"SELECT {col}, {METRICS_SQL} FROM fact_sales WHERE {where} GROUP BY 1 ORDER BY 2 DESC LIMIT ?",
            [*params, max(1, min(limit, 20))],
        ).fetchall()
    finally:
        con.close()
    items = [{"name": r[0], **metrics_dict(r[1:])} for r in rows]
    return {"tool": "get_dimension_ranking", "available": True, "core": core, "month": chosen_month, "by": by, "items": items}


def compare_periods(core: Literal["kg", "ch"] = DEFAULT_CORE, month_a: str | None = None, month_b: str | None = None) -> dict:
    """Compare two Jalali months using canonical net_rial and active_customers."""
    p = rbac.require()
    if core not in p.cores or core not in CORES:
        return {"tool": "compare_periods", "available": False, "reason": "هسته خارج از دسترسی است."}
    scope, sargs = rbac.scope_clause()
    core_name = CORES[core]
    con = connect(read_only=True)
    try:
        months = distinct_months(con, core_name, scope, sargs)
        if not months:
            return {"tool": "compare_periods", "available": False, "reason": "داده‌ای برای مقایسه موجود نیست."}
        cur_m = month_b or months[-1]
        prev_m = month_a or (months[-2] if len(months) >= 2 else months[-1])

        def _fetch(ym: str) -> dict:
            r = con.execute(
                f"SELECT {METRICS_SQL} FROM fact_sales WHERE core=? AND year_month=?{scope}",
                [*PROMO_KALA_SOURCES, core_name, ym, *sargs],
            ).fetchone()
            return {"month": ym, **metrics_dict(r)}

        cur, prev = _fetch(cur_m), _fetch(prev_m)
    finally:
        con.close()
    p_net, c_net = prev["net_rial"], cur["net_rial"]
    pct = ((c_net - p_net) / p_net * 100.0) if p_net else None
    return {"tool": "compare_periods", "available": True, "core": core, "previous": prev, "current": cur, "net_rial_change_pct": round(pct, 2) if pct is not None else None}


def get_target_and_pace(
    core: Literal["kg", "ch"] = DEFAULT_CORE,
    month: str | None = None,
    by: Literal["branch", "supervisor", "manager", "group"] = "branch",
    query: str | None = None,
) -> dict:
    """Return RBAC-scoped target achievement, weighted EOM forecast, and remaining daily quota."""
    p = rbac.require()
    if not p.is_admin and "target" not in p.pages:
        return {"tool": "get_target_and_pace", "available": False, "reason": "دسترسی به گزارش تارگت مجاز نیست."}
    from .. import target as _target
    if core not in _target.TARGET_CORES:
        return {"tool": "get_target_and_pace", "available": False, "core": core, "reason": f"تارگت هسته {core} هنوز بارگذاری نشده است."}
    rep = _target.build_report(core, month=month, by=by)
    if not rep.get("available"):
        return {"tool": "get_target_and_pace", **rep}
    rows = rep["rows"]
    matched = _match_rows(rows, query)
    return {
        "tool": "get_target_and_pace",
        "available": True,
        "core": core,
        "by": by,
        "month": rep["month"],
        "as_of": rep["as_of"],
        "expected_pct": rep["expected_pct"],
        "summary": rep["summary"],
        "matched_rows": matched,
        "top_rows": [] if matched else rows[:15],
    }


def get_entity_breakdown(
    core: Literal["kg", "ch"] = DEFAULT_CORE,
    month: str | None = None,
    entity_by: Literal["supervisor", "branch"] = "supervisor",
    entity_value: str = "",
) -> dict:
    """Return RBAC-scoped brand, main_group, and visitor breakdown for a matched supervisor or branch."""
    p = rbac.require()
    if core not in p.cores or core not in CORES or not entity_value:
        return {"tool": "get_entity_breakdown", "available": False}
    scope, sargs = rbac.scope_clause()
    core_name = CORES[core]
    col = "supervisor" if entity_by == "supervisor" else "branch"
    con = connect(read_only=True)
    try:
        chosen_month = month
        if not chosen_month or chosen_month == "all":
            months = distinct_months(con, core_name, scope, sargs)
            chosen_month = months[-1] if months else None
        where = f"core=? AND {col}=?{scope}"
        base_args: list = [core_name, entity_value, *sargs]
        if chosen_month:
            where += " AND year_month=?"
            base_args.append(chosen_month)

        def _top(dim_col: str, limit: int = 5, asc: bool = False) -> list[dict]:
            order = "ASC" if asc else "DESC"
            rows = con.execute(
                f"SELECT {dim_col}, {METRICS_SQL} FROM fact_sales WHERE {where} AND {dim_col} IS NOT NULL GROUP BY 1 ORDER BY 2 {order} LIMIT ?",
                [*PROMO_KALA_SOURCES, *base_args, limit],
            ).fetchall()
            return [{"name": r[0], "net_rial": metrics_dict(r[1:])["net_rial"], "returns_rial": metrics_dict(r[1:])["returns_rial"], "active_customers": metrics_dict(r[1:])["active_customers"]} for r in rows]

        brands = _top("brand", 5)
        groups = _top("main_group", 5)
        visitors = _top("visitor", 5, asc=True) if (p.is_admin or "visitor" in p.pages) else []
    finally:
        con.close()
    return {
        "tool": "get_entity_breakdown",
        "available": True,
        "core": core,
        "month": chosen_month,
        "entity_by": entity_by,
        "entity_value": entity_value,
        "top_brands": brands,
        "top_groups": groups,
        "lowest_visitors": visitors,
    }


def get_customer_health_and_alerts(core: Literal["kg", "ch"] = DEFAULT_CORE, month: str | None = None) -> dict:
    """Return RBAC-scoped active/churn alerts and risk summary."""
    p = rbac.require()
    if core not in p.cores or core not in CORES:
        return {"tool": "get_customer_health_and_alerts", "available": False, "reason": "هسته خارج از دسترسی است."}
    from ..analytics_alerts import compute_alerts_center

    class _DummyReq:
        query_params = QueryParams()

    has_page = lambda pg: p.is_admin or pg in p.pages
    return {
        "tool": "get_customer_health_and_alerts",
        **compute_alerts_center(
            _DummyReq(),
            core=core,
            month=month,
            include_target=has_page("target"),
            include_vip=has_page("vip_customers"),
        ),
    }


def dispatch_question(question: str) -> tuple[list[dict], str]:
    """Deterministically route question to read-only semantic tools and return structured JSON."""
    p = rbac.require()
    q = question or ""
    core = _detect_core(q)
    single_core = DEFAULT_CORE if core == "all" else core
    if single_core not in p.cores and p.cores:
        single_core = next(iter(p.cores))

    scope, sargs = rbac.scope_clause()
    core_name = CORES.get(single_core, CORES[DEFAULT_CORE])
    con = connect(read_only=True)
    try:
        ym = _detect_month(con, q, core_name, scope, sargs)
        q_norm = _norm_fa(q)
        branches = distinct_branches(con, core_name, scope, sargs)
        matched_branch = next((b for b in sorted(branches, key=len, reverse=True) if _norm_fa(b) in q_norm), None)
    finally:
        con.close()

    monthly_ym = None if ym == "all" else ym
    results: list[dict] = []
    if any(k in q for k in ("تارگت", "هدف", "بودجه", "پیش‌بینی", "پیش بینی", "عقب", "تحقق", "محقق", "عملکرد", "وضعیت", "چند درصد")):
        if "سرپرست" in q:
            results.append(get_target_and_pace(core=single_core, month=monthly_ym, by="supervisor", query=q))
        elif "مدیر" in q:
            results.append(get_target_and_pace(core=single_core, month=monthly_ym, by="manager", query=q))
        else:
            sup_res = get_target_and_pace(core=single_core, month=monthly_ym, by="supervisor", query=q)
            if sup_res.get("matched_rows"):
                results.append(sup_res)
            else:
                mgr_res = get_target_and_pace(core=single_core, month=monthly_ym, by="manager", query=q)
                if mgr_res.get("matched_rows"):
                    results.append(mgr_res)
                else:
                    results.append(get_target_and_pace(core=single_core, month=monthly_ym, by="branch", query=q))
        last_tgt = results[-1] if results and results[-1].get("tool") == "get_target_and_pace" else None
        if last_tgt and last_tgt.get("matched_rows") and last_tgt.get("by") in ("supervisor", "branch"):
            results.append(get_entity_breakdown(
                core=single_core,
                month=last_tgt.get("month"),
                entity_by=last_tgt["by"],
                entity_value=last_tgt["matched_rows"][0]["label"],
            ))
    if any(k in q for k in ("شعبه", "شعب", "برند", "گروه", "محصول", "کالا", "برتر", "سرپرست", "ویزیتور")):
        dim: Literal["branch", "brand", "main_group", "supervisor", "visitor", "product"] = (
            "brand" if "برند" in q else
            "product" if any(k in q for k in ("کالا", "محصول")) else
            "supervisor" if "سرپرست" in q else
            "visitor" if "ویزیتور" in q else
            "main_group" if "گروه" in q else "branch"
        )
        results.append(get_dimension_ranking(by=dim, core=single_core, month=ym, limit=8))
    if any(k in q for k in ("مقایسه", "رشد", "افت", "ماه قبل", "نسبت به")):
        results.append(compare_periods(core=single_core, month_b=monthly_ym))
    if any(k in q for k in ("هشدار", "ریزش", "راکد", "مرجوعی", "vip", "VIP")):
        results.append(get_customer_health_and_alerts(core=single_core, month=monthly_ym))

    matched_person = any(r.get("tool") == "get_target_and_pace" and r.get("matched_rows") for r in results)
    if not results or (not matched_person and (any(k in q for k in ("فروش", "خالص", "نمای کلی", "چند", "چقدر", "مشتری")) or matched_branch)):
        results.insert(0, get_sales_overview(core=core if core in ("kg", "ch", "all") else single_core, month=ym, branch=matched_branch))
        if matched_branch and not any(r.get("tool") == "get_entity_breakdown" for r in results):
            results.append(get_entity_breakdown(core=single_core, month=ym, entity_by="branch", entity_value=matched_branch))

    return results, json.dumps(results, ensure_ascii=False)


def query_sales_db(question: str) -> str:
    """Read-only semantic entry point returning JSON output of RBAC-scoped sales tools."""
    _, payload = dispatch_question(question)
    return payload
