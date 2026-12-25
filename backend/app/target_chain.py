"""Monthly chain-store sales target vs actual (core='ch').

Targets are loaded separately from <Month> <YYYY>.xlsx (sheet «اهداف») into `fact_target_chain`
via `target_ch_<YYYYMM>.tsv`. Unlike capillary (`kg`), chain targets carry both Rial (`AhdafeRial`)
and base-unit Quantity (`Sum of AhdafTedadi`) and break down by commercial group, store (`CSPName` /
`sales_point_name`), region, line, zone, supervisors 1 & 2, visitor, brand, product group, and
target category.
"""
from __future__ import annotations

import re
from collections import Counter, defaultdict, namedtuple

from fastapi import HTTPException

from . import config, rbac
from .config import CORES
from .db import connect
from .jalali import days_in_jalali_month, format_jdate, is_working_day
from .normalize import normalize_text

CHAIN_BY = (
    "commercial_group",
    "csp",
    "region",
    "line",
    "zone",
    "supervisor_1",
    "supervisor_2",
    "visitor",
    "brand",
    "group",
    "category",
)
CHAIN_FILTERS = CHAIN_BY
CHAIN_DIMENSIONS = [
    {"key": "commercial_group", "label": "گروه تجاری"},
    {"key": "csp", "label": "فروشگاه"},
    {"key": "region", "label": "منطقه"},
    {"key": "line", "label": "لاین"},
    {"key": "zone", "label": "زون"},
    {"key": "supervisor_1", "label": "سرپرست ۱"},
    {"key": "supervisor_2", "label": "سرپرست ۲"},
    {"key": "visitor", "label": "ویزیتور"},
    {"key": "brand", "label": "برند"},
    {"key": "group", "label": "گروه کالا"},
    {"key": "category", "label": "دسته کالا"},
]

ON_TRACK, WATCH = 1.0, 0.9
NO_CODE = "__no_code__"
OTHER = "__other__"
NO_TARGET = "__no_target__"
UNASSIGNED = "تعیین‌نشده"

CT = namedtuple(
    "CT",
    "csp_code csp_name line region commercial_group visitor_name visitor_code "
    "zone supervisor_1 supervisor_2 brand product_group category qty rial",
)
CA = namedtuple(
    "CA",
    "commercial_group csp_name visitor_code visitor_name brand category product_group day rial qty",
)

_DIACRITICS_RE = re.compile(r"[\u064b-\u065f\u0670\u200c\u200d]")
_BRAND_ALIASES = {
    "ایکس فست": "اکس فست",
}


def _table_exists(con, name: str) -> bool:
    return bool(con.execute("SELECT COUNT(*) FROM information_schema.tables WHERE table_name=?", [name]).fetchone()[0])


def _is_working(jy: int, jm: int, d: int) -> bool:
    return is_working_day(jy, jm, d, config.HOLIDAYS)


def _status(achieved: float, expected: float) -> str | None:
    if expected <= 0:
        return None
    r = achieved / expected
    return "ahead" if r >= ON_TRACK else "near" if r >= WATCH else "behind"


def _norm_key(val: str | None) -> str:
    s = normalize_text(val) or ""
    s = _DIACRITICS_RE.sub("", s)
    s = s.replace("ئ", "ی").replace("ؤ", "و")
    s = re.sub(r"\s*\(\s*", "(", s)
    s = re.sub(r"\s*\)\s*", ") ", s)
    s = re.sub(r"\s*/\s*", "/", s)
    return " ".join(s.split())


def _norm_brand(val: str | None) -> str:
    s = _norm_key(val)
    return _BRAND_ALIASES.get(s, s)


def _compact_persian(val: str | None) -> str:
    s = _norm_key(val).replace("-", " ").replace("آ", "ا")
    # Common spelling differences in Iranian names (الهوردی vs الله وردی, عبدالهی vs عبدالهي)
    s = s.replace("الله", "اله")
    return "".join(s.split())


def _name_tokens(val: str | None) -> list[str]:
    s = _norm_key(val).replace("-", " ")
    return [t for t in s.split() if len(t) >= 2]


def _resolve_chain_visitors(
    target_names: set[str],
    sales_visitors: list[tuple[str, str]],
) -> dict[str, str]:
    """Map chain target VisitorName (often 'Last - First') to fact_sales.visitor_code."""
    if not target_names or not sales_visitors:
        return {}

    by_exact: dict[str, set[str]] = defaultdict(set)
    by_compact: dict[str, set[str]] = defaultdict(set)
    sales_list: list[tuple[str, str, str, list[str]]] = []
    for vname, vcode in sales_visitors:
        if not vname or not vcode:
            continue
        nk = _norm_key(vname)
        ck = _compact_persian(vname)
        toks = _name_tokens(vname)
        by_exact[nk].add(str(vcode))
        by_compact[ck].add(str(vcode))
        sales_list.append((str(vcode), nk, ck, toks))

    resolved: dict[str, str] = {}
    for tname in target_names:
        if not tname:
            continue
        candidates: list[str] = [_norm_key(tname)]
        if "-" in tname:
            parts = [p.strip() for p in tname.split("-", 1)]
            if len(parts) == 2 and parts[0] and parts[1]:
                candidates.insert(0, _norm_key(f"{parts[1]} {parts[0]}"))
                candidates.append(_norm_key(f"{parts[0]} {parts[1]}"))

        matched_code: str | None = None
        for cand in candidates:
            codes = by_exact.get(cand)
            if codes and len(codes) == 1:
                matched_code = next(iter(codes))
                break
            ccodes = by_compact.get(_compact_persian(cand))
            if ccodes and len(ccodes) == 1:
                matched_code = next(iter(ccodes))
                break

        if not matched_code:
            t_toks = _name_tokens(tname)
            if len(t_toks) >= 2:
                tok_matches: set[str] = set()
                for vcode, _, ck, s_toks in sales_list:
                    # All target tokens appear in sales name tokens or compact string
                    if all(any(t == st or (len(t) >= 3 and (t in st or st in t)) for st in s_toks) for t in t_toks):
                        tok_matches.add(vcode)
                    elif all(_compact_persian(t) in ck for t in t_toks):
                        tok_matches.add(vcode)
                if len(tok_matches) == 1:
                    matched_code = next(iter(tok_matches))

        if matched_code:
            resolved[tname] = matched_code
    return resolved


def _chain_target_scope_clause() -> tuple[str, list]:
    """Scope clause for fact_target_chain when caller has a supervisor-level scope."""
    p = rbac.require()
    if p.scope_mode == "all":
        return "", []
    if p.scope_mode == "supervisor":
        if p.supervisors:
            marks = ",".join("?" * len(p.supervisors))
            vals = list(p.supervisors)
            return f" AND (supervisor_1 IN ({marks}) OR supervisor_2 IN ({marks}) OR zone IN ({marks}))", [*vals, *vals, *vals]
        return " AND 1=0", []
    if p.scope_mode == "branch":
        return "", []
    return " AND 1=0", []


def build_chain_report(
    month: str | None = None,
    by: str = "commercial_group",
    filters: dict[str, set[str]] | None = None,
    include_customers: bool = False,
):
    """Target vs actual report for the chain-store core (`ch`)."""
    core = "ch"
    if by == "branch":
        by = "commercial_group"
    if by not in CHAIN_BY:
        raise HTTPException(400, "بعد گزارش نامعتبر است")
    if month is not None and (not re.fullmatch(r"\d{6}", month) or not 1 <= int(month[4:]) <= 12):
        raise HTTPException(400, "ماه باید به شکل 140507 باشد")
    rbac.check_core(core)
    if not config.DB_PATH.exists():
        raise HTTPException(503, "پایگاه داده هنوز ساخته نشده است")

    name = CORES[core]
    filters = filters or {}
    con = connect(read_only=True)
    try:
        if not _table_exists(con, "fact_target_chain"):
            return {"available": False, "core": core, "is_chain": True, "months": [], "reason": "هنوز هیچ تارگت زنجیره‌ای بارگذاری نشده است."}

        t_scope, t_sargs = _chain_target_scope_clause()
        months = [
            {"month": m, "rows": n, "target_rial": sr, "target_qty": sq, "loaded_at": at}
            for m, n, sr, sq, at in con.execute(
                f"""SELECT t.month, COUNT(*), SUM(t.target_rial), SUM(t.target_qty), MAX(m.loaded_at)
                    FROM fact_target_chain t
                    LEFT JOIN ingest_manifest m ON m.file_name = t.chunk_id || '.tsv'
                    WHERE t.core=?{t_scope}
                    GROUP BY 1 ORDER BY 1 DESC""",
                [name, *t_sargs],
            ).fetchall()
        ]
        if not months:
            return {"available": False, "core": core, "is_chain": True, "months": [], "reason": "هنوز هیچ تارگت زنجیره‌ای بارگذاری نشده است."}

        ym = month or months[0]["month"]
        if ym not in {m["month"] for m in months}:
            raise HTTPException(404, "تارگت زنجیره‌ای این ماه بارگذاری نشده است")

        trows = [
            CT(*r)
            for r in con.execute(
                f"""SELECT csp_code, csp_name, line, region, commercial_group, visitor_name, visitor_code,
                           zone, supervisor_1, supervisor_2, brand, product_group, target_category,
                           COALESCE(target_qty, 0), COALESCE(target_rial, 0)
                    FROM fact_target_chain
                    WHERE core=? AND month=?{t_scope}""",
                [name, ym, *t_sargs],
            ).fetchall()
        ]

        s_scope, s_sargs = rbac.scope_clause("s")
        plain_s_scope, plain_s_args = rbac.scope_clause()
        sales_visitors = con.execute(
            f"SELECT DISTINCT visitor, visitor_code FROM fact_sales WHERE core=? AND visitor IS NOT NULL AND visitor_code IS NOT NULL{plain_s_scope}",
            [name, *plain_s_args],
        ).fetchall()

        cat_to_group: dict[str, str] = {}
        if _table_exists(con, "dim_product"):
            for tc, mg in con.execute(
                "SELECT target_category, MODE(main_group) FROM dim_product "
                "WHERE target_category IS NOT NULL AND main_group IS NOT NULL GROUP BY 1"
            ).fetchall():
                cat_to_group[tc] = mg

        sales_raw = con.execute(
            f"""SELECT s.group_name, s.sales_point_name, s.visitor_code, s.visitor, s.brand,
                       COALESCE(d_u.target_category, d_p.target_category) AS target_category,
                       s.main_group,
                       COALESCE(s.jdate_key, 0) % 100 AS day,
                       SUM(s.rial_vat) AS rial_vat,
                       SUM(s.qty) AS raw_qty
                FROM fact_sales s
                LEFT JOIN dim_product d_u
                  ON d_u.unique_product_code = s.unique_product_code
                LEFT JOIN (
                    SELECT product_code, FIRST(target_category) AS target_category
                    FROM dim_product
                    WHERE product_code IS NOT NULL AND target_category IS NOT NULL
                    GROUP BY product_code
                ) d_p
                  ON d_p.product_code = s.product_code
                WHERE s.core=? AND s.year_month=?{s_scope}
                GROUP BY 1, 2, 3, 4, 5, 6, 7, 8""",
            [name, ym, *s_sargs],
        ).fetchall()

        last = con.execute(
            f"SELECT MAX(jdate_key) FROM fact_sales WHERE core=?{plain_s_scope}",
            [name, *plain_s_args],
        ).fetchone()[0]

        from .analytics_alerts import weighted_eom_forecast

        eom_preview_actual = sum(r[8] or 0.0 for r in sales_raw)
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

    # Resolve VisitorName -> visitor_code
    name_to_code = _resolve_chain_visitors({t.visitor_name for t in trows if t.visitor_name and not t.visitor_code}, sales_visitors)
    resolved_trows: list[CT] = []
    for t in trows:
        vc = t.visitor_code or name_to_code.get(t.visitor_name or "", "")
        pg = cat_to_group.get(t.category) or t.product_group
        resolved_trows.append(t._replace(visitor_code=vc, product_group=pg))
    trows = resolved_trows

    # Build lookup indexes from target rows to enrich sales rows with chain hierarchy
    cats = {t.category for t in trows if t.category}
    group_of_cat = {t.category: t.product_group for t in trows if t.category and t.product_group}
    brand_display: dict[str, str] = {}
    csp_display: dict[str, str] = {}
    csp_brand_meta: dict[tuple[str, str], Counter] = defaultdict(Counter)
    csp_meta: dict[str, Counter] = defaultdict(Counter)
    cg_meta: dict[str, Counter] = defaultdict(Counter)
    visitor_meta: dict[str, Counter] = defaultdict(Counter)
    visitor_display: dict[str, str] = {}
    visitor_cg: dict[str, str] = {}

    for t in trows:
        nb = _norm_brand(t.brand)
        if nb and nb not in brand_display:
            brand_display[nb] = t.brand
        nc = _norm_key(t.csp_name)
        if nc and nc not in csp_display:
            csp_display[nc] = t.csp_name
        meta_tup = (t.line or "", t.region or "", t.zone or "", t.supervisor_1 or "", t.supervisor_2 or "")
        if nc and nb:
            csp_brand_meta[(nc, nb)][meta_tup] += 1
        if nc:
            csp_meta[nc][meta_tup] += 1
        if t.commercial_group:
            cg_meta[t.commercial_group][meta_tup] += 1
        if t.visitor_code:
            visitor_meta[t.visitor_code][meta_tup] += 1
            if t.visitor_name and t.visitor_code not in visitor_display:
                visitor_display[t.visitor_code] = t.visitor_name
            if t.commercial_group and t.visitor_code not in visitor_cg:
                visitor_cg[t.visitor_code] = t.commercial_group

    csp_brand_best = {k: cnt.most_common(1)[0][0] for k, cnt in csp_brand_meta.items()}
    csp_best = {k: cnt.most_common(1)[0][0] for k, cnt in csp_meta.items()}
    cg_best = {k: cnt.most_common(1)[0][0] for k, cnt in cg_meta.items()}
    visitor_best = {k: cnt.most_common(1)[0][0] for k, cnt in visitor_meta.items()}
    target_csp_keys = set(csp_display.keys())
    target_visitor_codes = set(visitor_display.keys())

    # Convert sales rows into CA
    arows: list[CA] = []
    outside_rial = 0.0
    outside_qty = 0.0
    matched_csp_keys: set[str] = set()
    for r in sales_raw:
        cg, sp_name, vc, vn, br, tc, mg, day, rial_val, qty_val = r
        rial_f = float(rial_val or 0.0)
        qty_f = float(qty_val or 0.0)
        cat = tc if tc in cats else NO_TARGET
        if cat == NO_TARGET:
            outside_rial += rial_f
            outside_qty += qty_f
        nb = _norm_brand(br)
        brand_lbl = brand_display.get(nb, br or UNASSIGNED)
        nc = _norm_key(sp_name)
        if nc in target_csp_keys:
            matched_csp_keys.add(nc)
        csp_lbl = csp_display.get(nc, sp_name or UNASSIGNED)
        pg = group_of_cat.get(cat, mg or NO_TARGET) if cat != NO_TARGET else NO_TARGET
        arows.append(CA(cg or UNASSIGNED, csp_lbl, str(vc) if vc else "", vn or "", brand_lbl, cat, pg, int(day or 0), rial_f, qty_f))

    def t_attrs(t: CT) -> dict[str, str]:
        return {
            "commercial_group": t.commercial_group or UNASSIGNED,
            "csp": _norm_key(t.csp_name) or UNASSIGNED,
            "region": t.region or UNASSIGNED,
            "line": t.line or UNASSIGNED,
            "zone": t.zone or UNASSIGNED,
            "supervisor_1": t.supervisor_1 or UNASSIGNED,
            "supervisor_2": t.supervisor_2 or UNASSIGNED,
            "visitor": t.visitor_code or NO_CODE,
            "brand": brand_display.get(_norm_brand(t.brand), t.brand or UNASSIGNED),
            "group": t.product_group or UNASSIGNED,
            "category": t.category or UNASSIGNED,
        }

    def a_attrs(a: CA) -> dict[str, str]:
        nc = _norm_key(a.csp_name)
        nb = _norm_brand(a.brand)
        meta = (
            csp_brand_best.get((nc, nb))
            or csp_best.get(nc)
            or (visitor_best.get(a.visitor_code) if a.visitor_code in visitor_best else None)
            or cg_best.get(a.commercial_group)
            or ("", "", "", "", "")
        )
        return {
            "commercial_group": a.commercial_group,
            "csp": nc or UNASSIGNED,
            "region": meta[1] or UNASSIGNED,
            "line": meta[0] or UNASSIGNED,
            "zone": meta[2] or UNASSIGNED,
            "supervisor_1": meta[3] or UNASSIGNED,
            "supervisor_2": meta[4] or UNASSIGNED,
            "visitor": a.visitor_code if a.visitor_code in target_visitor_codes else OTHER,
            "brand": a.brand,
            "group": a.product_group,
            "category": a.category,
        }

    def keep(attrs: dict[str, str], skip: str | None = None) -> bool:
        return all(attrs[k] in v for k, v in filters.items() if k != skip)

    t_with_attrs = [(t, t_attrs(t)) for t in trows]
    options: dict[str, list] = {}
    for k in CHAIN_FILTERS:
        vals = {at[k] for _, at in t_with_attrs if keep(at, skip=k) and at[k] and at[k] not in (NO_CODE, UNASSIGNED)}
        if k == "visitor":
            options[k] = [
                {"value": c, "label": visitor_display.get(c, c)}
                for c in sorted(vals, key=lambda c: visitor_display.get(c, c))
            ]
        elif k == "csp":
            options[k] = [
                {"value": c, "label": csp_display.get(c, c)}
                for c in sorted(vals, key=lambda c: csp_display.get(c, c))
            ]
        else:
            options[k] = sorted(vals)

    tsel = [(t, at) for t, at in t_with_attrs if keep(at)]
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

    def label_of(key: str) -> str:
        if by == "visitor":
            if key == NO_CODE:
                return "ویزیتورهای بدون کد (تطبیق‌نشده با فروش)"
            if key == OTHER:
                return "سایر ویزیتورها (بدون تارگت)"
            return visitor_display.get(key, key)
        if by == "csp":
            return csp_display.get(key, key)
        if key == NO_TARGET:
            return "سایر (بدون تارگت)"
        return key

    agg: dict[str, list[float]] = defaultdict(lambda: [0.0, 0.0, 0.0, 0.0])  # t_rial, a_rial, t_qty, a_qty
    for t, at in tsel:
        k = at[by]
        agg[k][0] += t.rial
        agg[k][2] += t.qty
    for a, at in asel:
        k = at[by]
        agg[k][1] += a.rial
        agg[k][3] += a.qty

    hist_share = eom_forecast.get("historical_cumulative_share")
    low_confidence = bool(elapsed < 4)

    def metrics(target_r: float, actual_r: float, target_q: float, actual_q: float) -> dict:
        expected_r = target_r * exp_pct
        linear_proj_r = actual_r / elapsed * working if elapsed else None
        weighted_proj_r = (actual_r / hist_share) if (elapsed and hist_share) else linear_proj_r

        expected_q = target_q * exp_pct
        linear_proj_q = actual_q / elapsed * working if elapsed else None

        return {
            "target_rial": target_r,
            "actual_rial": actual_r,
            "achieved_pct": actual_r / target_r if target_r else None,
            "expected_rial": expected_r,
            "gap_rial": actual_r - expected_r,
            "actual_per_day_rial": (actual_r / elapsed) if elapsed else None,
            "needed_per_day_rial": (max(target_r - actual_r, 0) / remaining) if remaining > 0 and target_r else None,
            "projected_rial": linear_proj_r,
            "weighted_projected_rial": weighted_proj_r,
            "forecast_method": ("completed" if elapsed >= working else "historical_share" if hist_share else "working_day_pace") if elapsed else None,
            "forecast_gap_rial": (weighted_proj_r - target_r) if weighted_proj_r is not None and target_r else None,
            "projected_pct": (linear_proj_r / target_r) if linear_proj_r is not None and target_r else None,
            "weighted_projected_pct": (weighted_proj_r / target_r) if weighted_proj_r is not None and target_r else None,
            "low_confidence": low_confidence,
            "status": _status(actual_r, expected_r) if target_r else None,
            "target_qty": target_q,
            "actual_qty": actual_q,
            "qty_achieved_pct": actual_q / target_q if target_q else None,
            "expected_qty": expected_q,
            "gap_qty": actual_q - expected_q,
            "actual_per_day_qty": (actual_q / elapsed) if elapsed else None,
            "needed_per_day_qty": (max(target_q - actual_q, 0) / remaining) if remaining > 0 and target_q else None,
            "projected_qty": linear_proj_q,
            "forecast_gap_qty": (linear_proj_q - target_q) if linear_proj_q is not None and target_q else None,
            "projected_qty_pct": (linear_proj_q / target_q) if linear_proj_q is not None and target_q else None,
            "qty_status": _status(actual_q, expected_q) if target_q else None,
        }

    synthetic_keys = {NO_CODE, OTHER, NO_TARGET, UNASSIGNED}
    rows = []
    for key, (t_r, a_r, t_q, a_q) in sorted(agg.items(), key=lambda kv: (-kv[1][0], -kv[1][1])):
        row = {
            "key": key,
            "label": label_of(key),
            "synthetic": key in synthetic_keys,
            **metrics(t_r, a_r, t_q, a_q),
        }
        if row["synthetic"]:
            row["status"] = None
            row["qty_status"] = None
        if by == "visitor" and key in visitor_display:
            meta = visitor_best.get(key, ("", "", "", "", ""))
            row.update(code=key, branch=visitor_cg.get(key, ""), supervisor=meta[3] or meta[2] or "")
        rows.append(row)

    total_t_rial = sum(t.rial for t, _ in tsel)
    total_a_rial = sum(a.rial for a, _ in asel)
    targeted_a_rial = sum(a.rial for a, _ in asel if a.category != NO_TARGET)
    total_t_qty = sum(t.qty for t, _ in tsel)
    total_a_qty = sum(a.qty for a, _ in asel)
    targeted_a_qty = sum(a.qty for a, _ in asel if a.category != NO_TARGET)

    summary = {
        **metrics(total_t_rial, total_a_rial, total_t_qty, total_a_qty),
        "targeted_actual_rial": targeted_a_rial,
        "targeted_achieved_pct": (targeted_a_rial / total_t_rial) if total_t_rial else None,
        "targeted_actual_qty": targeted_a_qty,
        "targeted_qty_achieved_pct": (targeted_a_qty / total_t_qty) if total_t_qty else None,
        "forecast_history_months": eom_forecast.get("history_months_used", 0),
        "historical_cumulative_share": hist_share,
    }

    by_day_r: dict[int, float] = defaultdict(float)
    by_day_q: dict[int, float] = defaultdict(float)
    for a, _ in asel:
        if a.day:
            by_day_r[a.day] += a.rial
            by_day_q[a.day] += a.qty

    daily, cum_r, cum_q = [], 0.0, 0.0
    for d in range(1, month_days + 1):
        has = d <= as_of_day
        cum_r += by_day_r.get(d, 0.0) if has else 0.0
        cum_q += by_day_q.get(d, 0.0) if has else 0.0
        daily.append({
            "date": format_jdate(jy, jm, d),
            "day": d,
            "working": _is_working(jy, jm, d),
            "actual_rial": by_day_r.get(d, 0.0) if has else None,
            "actual_cum_rial": cum_r if has else None,
            "expected_cum_rial": total_t_rial * elapsed_to[d] / working if working else 0.0,
            "achieved_cum_pct": (cum_r / total_t_rial) if has and total_t_rial else None,
            "actual_qty": by_day_q.get(d, 0.0) if has else None,
            "actual_cum_qty": cum_q if has else None,
            "expected_cum_qty": total_t_qty * elapsed_to[d] / working if working else 0.0,
            "achieved_cum_qty_pct": (cum_q / total_t_qty) if has and total_t_qty else None,
        })

    no_code_names = {t.visitor_name for t in trows if t.visitor_name and not t.visitor_code}
    counts_r = defaultdict(int)
    counts_q = defaultdict(int)
    for r in rows:
        if r["status"]:
            counts_r[r["status"]] += 1
        if r["qty_status"]:
            counts_q[r["qty_status"]] += 1

    return {
        "available": True,
        "is_chain": True,
        "core": core,
        "month": ym,
        "jalali_month": f"{jy}/{jm:02d}",
        "by": by,
        "dimensions": CHAIN_DIMENSIONS,
        "months": months,
        "as_of": format_jdate(jy, jm, as_of_day) if as_of_day else None,
        "month_days": month_days,
        "working_days": working,
        "elapsed_working_days": elapsed,
        "remaining_working_days": remaining,
        "expected_pct": exp_pct,
        "summary": summary,
        "status_counts": dict(counts_r),
        "qty_status_counts": dict(counts_q),
        "rows": rows,
        "daily": daily,
        "active_customers_count": len(matched_csp_keys) if include_customers else None,
        "options": options,
        "filters": {k: sorted(v) for k, v in filters.items()},
        "quality": {
            "visitors_in_target": len({t.visitor_name for t in trows if t.visitor_name}),
            "visitors_without_code": len(no_code_names),
            "target_rial_without_code": sum(t.rial for t in trows if not t.visitor_code),
            "sales_outside_target_categories_rial": outside_rial,
            "sales_outside_target_categories_qty": outside_qty,
            "target_categories": len(cats),
            "csp_in_target": len(target_csp_keys),
            "csp_matched_sales": len(matched_csp_keys),
            "commercial_groups_count": len({t.commercial_group for t in trows if t.commercial_group}),
        },
        "thresholds": {"on_track": ON_TRACK, "watch": WATCH},
        "method": "تارگت زنجیره‌ای به‌صورت مستقل از فایل‌های ماهانه زنجیره (شیت «اهداف») بارگذاری می‌شود؛ تحقق ریالی برابر SUM(rial_vat) و تحقق تعدادی برابر SUM(qty) (هم‌راستا با نمای کلی داشبورد و AhdafTedadi) است و بر اساس گروه تجاری، فروشگاه (CSPName ↔ sales_point_name) و TargetCategory با فروش تطبیق داده می‌شود.",
    }
