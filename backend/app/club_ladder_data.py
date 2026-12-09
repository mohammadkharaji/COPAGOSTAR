"""Visitor-month targets, actuals and customer coverage for the achievement ladder.

Actuals are the Target page's actuals: Rial+Vat of every row of the month (promotions included,
returns negative), limited to the month's target categories and rolled up from target category to
product group through that month's target file. The club scores every visitor, so `month_sales` is
called without an rbac scope; the route layer decides who may see what.
"""
from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field
import math
from statistics import median

from . import target_sales
from .club_ladder import Kpi

ALL = "__all__"
SALES_ONLY = "NOT is_promo AND NOT is_return"
# v4 roles ported into the ladder: which fact_target / fact_sales column each plan role groups by
ROLE_COL = {"visitor": "visitor_code", "supervisor": "supervisor", "branch_manager": "branch"}
ROLE_NAME_COL = {"visitor": "visitor_name", "supervisor": "supervisor", "branch_manager": "branch"}


@dataclass(frozen=True)
class VisitorMonth:
    code: str
    name: str
    branch: str
    month: str
    rial_targets: dict[str, float]
    rial_actuals: dict[str, float]
    coverage_target: float | None
    coverage_actual: int
    coverage_fallback_target: float | None = None
    new_customers_actual: int = 0
    supervisor: str = ""
    line: str = ""
    category_rial_targets: dict[str, float] = field(default_factory=dict)
    category_rial_actuals: dict[str, float] = field(default_factory=dict)
    group_coverage_actual: dict[str, int] = field(default_factory=dict)
    category_coverage_actual: dict[str, int] = field(default_factory=dict)
    group_coverage_fallback: dict[str, float] = field(default_factory=dict)
    category_coverage_fallback: dict[str, float] = field(default_factory=dict)
    branch_line_group_visitors: dict[str, int] = field(default_factory=dict)
    group_coverage_customers: dict[str, frozenset[str]] = field(default_factory=dict)
    category_coverage_customers: dict[str, frozenset[str]] = field(default_factory=dict)
    branch_line_category_visitors: dict[str, int] = field(default_factory=dict)


def _rolling_prior_months(month: str, count: int = 3) -> list[str]:
    y, m = int(month[:4]), int(month[4:])
    out = []
    for _ in range(count):
        m -= 1
        if m == 0:
            y, m = y - 1, 12
        out.append(f"{y:04d}{m:02d}")
    return out


def load_visitor_months(con, core_name: str, months: list[str], role: str = "visitor") -> list[VisitorMonth]:
    """One entry per (member of `role`, month) that has at least one target row with a code.

    `role` picks the grouping column: visitor_code (default), supervisor, or branch — the v4 three-tier
    roles ported into the ladder. For supervisor/branch the member "name" is the supervisor/branch label
    itself, and `branch` keeps the plan's branch for visitor but the same label for the other roles."""
    role_col = ROLE_COL[role]
    name_col = ROLE_NAME_COL[role]
    months = list(months)
    if not months:
        return []
    marks = ",".join("?" * len(months))
    by_name = target_sales.visitor_codes_by_name(con, core_name) if role == "visitor" else {}
    # target_coverage and line may be absent from minimal/older schemas, so select conditionally.
    ft_cols = {r[0] for r in con.execute(
        "SELECT column_name FROM information_schema.columns WHERE table_name='fact_target'").fetchall()}
    cov_col = "target_coverage" if "target_coverage" in ft_cols else "NULL"
    line_col = "COALESCE(line, '')" if "line" in ft_cols else "''"
    has_dim_product = any(r[0] == "dim_product" for r in con.execute(
        "SELECT table_name FROM information_schema.tables").fetchall())
    rows = con.execute(
        f"""SELECT month, branch, target_category, product_group, {role_col}, {name_col},
                   target_rial, {cov_col}, COALESCE(supervisor, ''), {line_col}
            FROM fact_target WHERE core=? AND month IN ({marks})""", [core_name, *months]).fetchall()
    # Net-positive active buyers per (month, member): excludes 100%-returned invoices
    coverage = {(ym, code): n for ym, code, n in con.execute(
        f"""WITH net_buyers AS (
                SELECT year_month, {role_col} AS member_code, customer_code
                FROM fact_sales
                WHERE core=? AND year_month IN ({marks}) AND {role_col} IS NOT NULL
                  AND customer_code IS NOT NULL AND NOT is_promo
                GROUP BY 1, 2, 3
                HAVING SUM(CASE WHEN is_return THEN -ABS(rial_vat) ELSE ABS(rial_vat) END) > 0
            )
            SELECT year_month, member_code, COUNT(DISTINCT customer_code)
            FROM net_buyers GROUP BY 1, 2""",
        [core_name, *months]).fetchall()}

    # New customers per (month, member): customer's first net-positive purchase in this core falls in that month
    new_cust_rows = con.execute(
        f"""WITH net_cust_month AS (
                SELECT year_month, {role_col} AS member_code, customer_code
                FROM fact_sales
                WHERE core=? AND customer_code IS NOT NULL AND NOT is_promo
                GROUP BY 1, 2, 3
                HAVING SUM(CASE WHEN is_return THEN -ABS(rial_vat) ELSE ABS(rial_vat) END) > 0
            ),
            first_buy AS (
                SELECT customer_code, MIN(year_month) AS first_ym
                FROM net_cust_month
                GROUP BY 1
            )
            SELECT n.year_month, n.member_code, COUNT(DISTINCT n.customer_code)
            FROM net_cust_month n
            JOIN first_buy fb ON fb.customer_code = n.customer_code AND fb.first_ym = n.year_month
            WHERE n.year_month IN ({marks}) AND n.member_code IS NOT NULL
            GROUP BY 1, 2""",
        [core_name, *months]).fetchall()
    new_customers_map = {(ym, code): int(n) for ym, code, n in new_cust_rows}

    # Prior 3-month active buyer counts for coverage fallback (avg of member's active prior months * 1.10)
    prior_needed = sorted({pm for m in months for pm in _rolling_prior_months(m, 3)})
    prior_cov: dict[tuple[str, str], int] = {}
    if prior_needed:
        pmarks = ",".join("?" * len(prior_needed))
        for ym, code, n in con.execute(
            f"""WITH net_buyers AS (
                    SELECT year_month, {role_col} AS member_code, customer_code
                    FROM fact_sales
                    WHERE core=? AND year_month IN ({pmarks}) AND {role_col} IS NOT NULL
                      AND customer_code IS NOT NULL AND NOT is_promo
                    GROUP BY 1, 2, 3
                    HAVING SUM(CASE WHEN is_return THEN -ABS(rial_vat) ELSE ABS(rial_vat) END) > 0
                )
                SELECT year_month, member_code, COUNT(DISTINCT customer_code)
                FROM net_buyers GROUP BY 1, 2""",
            [core_name, *prior_needed]).fetchall():
            prior_cov[(ym, code)] = int(n or 0)

    targets: dict[tuple[str, str], dict] = {}   # (code, month) -> name, branch, line, {group: target}, {cat: target}, coverage
    group_of: dict[str, dict[str, str]] = defaultdict(dict)   # month -> target_category -> product_group
    bl_group_visitors: dict[tuple[str, str, str, str], set[str]] = defaultdict(set)
    bl_cat_visitors: dict[tuple[str, str, str, str], set[str]] = defaultdict(set)
    for month, branch, cat, group, code, name, rial, cov, sup_name, line_val in rows:
        group_of[month][cat] = group
        if role == "visitor":
            code = target_sales.resolve_code(code, name, by_name)
            if not code:
                continue
        if not code:
            continue
        t = targets.setdefault((code, month), {
            "name": name or code, "branch": branch, "supervisor": sup_name or "", "line": line_val or "",
            "groups": defaultdict(float), "categories": defaultdict(float), "coverage": None,
        })
        if sup_name and not t.get("supervisor"):
            t["supervisor"] = sup_name
        if line_val and not t.get("line"):
            t["line"] = line_val
        t["groups"][group] += rial or 0.0
        if cat:
            t["categories"][cat] += rial or 0.0
        eff_line = t.get("line") or line_val or ""
        bl_group_visitors[(month, branch or "", eff_line, group)].add(code)
        bl_group_visitors[(month, branch or "", eff_line, ALL)].add(code)
        if cat:
            bl_cat_visitors[(month, branch or "", eff_line, cat)].add(code)
        if cov is not None:
            t["coverage"] = max(t["coverage"] or 0.0, cov)

    cat_to_group: dict[str, str] = {}
    for m_map in group_of.values():
        cat_to_group.update(m_map)

    group_actual: dict[tuple[str, str, str], float] = defaultdict(float)   # (month, code, group) -> actual rial
    cat_actual: dict[tuple[str, str, str], float] = defaultdict(float)     # (month, code, cat) -> actual rial
    month_actual: dict[tuple[str, str], float] = defaultdict(float)        # (month, code) -> actual of the month's categories
    for month in months:
        if not any(m == month for _, m in targets):
            continue
        for _branch, _line, code, cat, _day, rial in target_sales.month_sales(con, core_name, month, group_col=role_col):
            if cat:
                cat_actual[(month, code, cat)] += rial or 0.0
            group = group_of[month].get(cat)
            if group and (code, month) in targets:
                group_actual[(month, code, group)] += rial or 0.0
                month_actual[(month, code)] += rial or 0.0

    actual_by_code: dict[tuple[str, str], dict[str, float]] = defaultdict(dict)   # (month, code) -> group -> actual
    for (month, code, group), v in group_actual.items():
        actual_by_code[(month, code)][group] = v
    cat_actual_by_code: dict[tuple[str, str], dict[str, float]] = defaultdict(dict)
    for (month, code, cat), v in cat_actual.items():
        cat_actual_by_code[(month, code)][cat] = v

    # Deduplicated distinct customer counts per category and per product group (current + prior months)
    cat_cust_sets: dict[tuple[str, str, str], set[str]] = defaultdict(set)
    grp_cust_sets: dict[tuple[str, str, str], set[str]] = defaultdict(set)
    prior_cat_cust_sets: dict[tuple[str, str, str], set[str]] = defaultdict(set)
    prior_grp_cust_sets: dict[tuple[str, str, str], set[str]] = defaultdict(set)
    if has_dim_product:
        all_cov_months = sorted(set(months) | set(prior_needed))
        if all_cov_months:
            cmarks = ",".join("?" * len(all_cov_months))
            cov_rows = con.execute(
                f"""SELECT s.year_month, s.{role_col},
                           COALESCE(d_u.target_category, d_p.target_category) AS cat,
                           s.customer_code
                    FROM fact_sales s
                    LEFT JOIN dim_product d_u ON s.unique_product_code IS NOT NULL AND d_u.unique_product_code = s.unique_product_code
                    LEFT JOIN (
                        SELECT product_code, FIRST(target_category) AS target_category
                        FROM dim_product
                        WHERE product_code IS NOT NULL AND target_category IS NOT NULL
                        GROUP BY product_code
                    ) d_p ON (s.unique_product_code IS NULL OR d_u.target_category IS NULL)
                         AND s.product_code IS NOT NULL AND d_p.product_code = s.product_code
                    WHERE s.core=? AND s.year_month IN ({cmarks})
                      AND s.{role_col} IS NOT NULL AND s.customer_code IS NOT NULL AND NOT s.is_promo
                    GROUP BY 1, 2, 3, 4
                    HAVING SUM(CASE WHEN s.is_return THEN -ABS(s.rial_vat) ELSE ABS(s.rial_vat) END) > 0""",
                [core_name, *all_cov_months],
            ).fetchall()
            months_set = set(months)
            prior_set = set(prior_needed)
            for ym, code, cat, cust in cov_rows:
                if not cat:
                    continue
                if ym in months_set:
                    cat_cust_sets[(ym, code, cat)].add(cust)
                    grp = group_of[ym].get(cat) or cat_to_group.get(cat)
                    if grp:
                        grp_cust_sets[(ym, code, grp)].add(cust)
                if ym in prior_set:
                    prior_cat_cust_sets[(ym, code, cat)].add(cust)
                    grp = cat_to_group.get(cat)
                    if grp:
                        prior_grp_cust_sets[(ym, code, grp)].add(cust)

    group_cov_by_code: dict[tuple[str, str], dict[str, int]] = defaultdict(dict)
    group_cust_by_code: dict[tuple[str, str], dict[str, frozenset[str]]] = defaultdict(dict)
    for (ym, code, grp), cset in grp_cust_sets.items():
        group_cov_by_code[(ym, code)][grp] = len(cset)
        group_cust_by_code[(ym, code)][grp] = frozenset(cset)
    cat_cov_by_code: dict[tuple[str, str], dict[str, int]] = defaultdict(dict)
    cat_cust_by_code: dict[tuple[str, str], dict[str, frozenset[str]]] = defaultdict(dict)
    for (ym, code, cat), cset in cat_cust_sets.items():
        cat_cov_by_code[(ym, code)][cat] = len(cset)
        cat_cust_by_code[(ym, code)][cat] = frozenset(cset)

    # Compute branch medians for coverage fallback when a new member has 0 active prior months
    raw_fallback: dict[tuple[str, str], float] = {}
    branch_fallbacks: dict[tuple[str, str], list[float]] = defaultdict(list)
    raw_grp_fb: dict[tuple[str, str, str], float] = {}
    branch_grp_fb: dict[tuple[str, str, str], list[float]] = defaultdict(list)
    raw_cat_fb: dict[tuple[str, str, str], float] = {}
    branch_cat_fb: dict[tuple[str, str, str], list[float]] = defaultdict(list)
    for (code, month), t in targets.items():
        p_months = _rolling_prior_months(month, 3)
        if t["coverage"] is None or t["coverage"] <= 0:
            active_counts = [prior_cov[(pm, code)] for pm in p_months if prior_cov.get((pm, code), 0) > 0]
            if active_counts:
                est = float(math.ceil((sum(active_counts) / len(active_counts)) * 1.10))
                raw_fallback[(code, month)] = est
                branch_fallbacks[(month, t["branch"] or "")].append(est)
        for grp in t["groups"]:
            g_counts = [len(prior_grp_cust_sets.get((pm, code, grp), ())) for pm in p_months]
            g_active = [c for c in g_counts if c > 0]
            if g_active:
                est = float(math.ceil((sum(g_active) / len(g_active)) * 1.10))
                raw_grp_fb[(code, month, grp)] = est
                branch_grp_fb[(month, t["branch"] or "", grp)].append(est)
        for cat in t["categories"]:
            c_counts = [len(prior_cat_cust_sets.get((pm, code, cat), ())) for pm in p_months]
            c_active = [c for c in c_counts if c > 0]
            if c_active:
                est = float(math.ceil((sum(c_active) / len(c_active)) * 1.10))
                raw_cat_fb[(code, month, cat)] = est
                branch_cat_fb[(month, t["branch"] or "", cat)].append(est)

    out = []
    for (code, month), t in sorted(targets.items()):
        groups = dict(t["groups"])
        cats = dict(t["categories"])
        cov_tgt = t["coverage"]
        cov_fb = None
        if cov_tgt is None or cov_tgt <= 0:
            est = raw_fallback.get((code, month))
            if est is None:
                b_vals = branch_fallbacks.get((month, t["branch"] or ""), [])
                est = float(math.ceil(median(b_vals))) if b_vals else None
            if est is not None and est > 0:
                cov_fb = est

        grp_fb_map: dict[str, float] = {}
        for grp in groups:
            est = raw_grp_fb.get((code, month, grp))
            if est is None:
                b_vals = branch_grp_fb.get((month, t["branch"] or "", grp), [])
                est = float(math.ceil(median(b_vals))) if b_vals else None
            if est is not None and est > 0:
                grp_fb_map[grp] = est

        cat_fb_map: dict[str, float] = {}
        for cat in cats:
            est = raw_cat_fb.get((code, month, cat))
            if est is None:
                b_vals = branch_cat_fb.get((month, t["branch"] or "", cat), [])
                est = float(math.ceil(median(b_vals))) if b_vals else None
            if est is not None and est > 0:
                cat_fb_map[cat] = est

        line_val = t.get("line", "")
        bl_counts: dict[str, int] = {}
        for key in (*groups.keys(), ALL):
            cnt = len(bl_group_visitors.get((month, t["branch"] or "", line_val, key), ()))
            if cnt > 0:
                bl_counts[key] = cnt
        bl_cat_counts: dict[str, int] = {}
        for cat_key in cats.keys():
            cnt = len(bl_cat_visitors.get((month, t["branch"] or "", line_val, cat_key), ()))
            if cnt > 0:
                bl_cat_counts[cat_key] = cnt

        out.append(VisitorMonth(
            code=code, name=t["name"], branch=t["branch"], month=month,
            rial_targets={**groups, ALL: sum(groups.values())},
            # every targeted group keeps a line (0.0 when nothing sold), and so does every group the
            # member sold without holding a target for it, so the lines add up to __all__ and a sale
            # stays visible to a group-level KPI instead of only moving the total
            rial_actuals={**{g: 0.0 for g in groups}, **actual_by_code[(month, code)],
                          ALL: month_actual.get((month, code), 0.0)},
            coverage_target=cov_tgt,
            coverage_actual=coverage.get((month, code), 0),
            coverage_fallback_target=cov_fb,
            new_customers_actual=new_customers_map.get((month, code), 0),
            supervisor=t.get("supervisor", ""),
            line=line_val,
            category_rial_targets=cats,
            category_rial_actuals={**{c: 0.0 for c in cats}, **cat_actual_by_code[(month, code)]},
            group_coverage_actual=dict(group_cov_by_code[(month, code)]),
            category_coverage_actual=dict(cat_cov_by_code[(month, code)]),
            group_coverage_fallback=grp_fb_map,
            category_coverage_fallback=cat_fb_map,
            branch_line_group_visitors=bl_counts,
            group_coverage_customers=dict(group_cust_by_code[(month, code)]),
            category_coverage_customers=dict(cat_cust_by_code[(month, code)]),
            branch_line_category_visitors=bl_cat_counts,
        ))
    return out


def _scoped_coverage_actual(vm: VisitorMonth, kpi: Kpi) -> int:
    if kpi.target_categories:
        if len(kpi.target_categories) > 1 and vm.category_coverage_customers:
            return len(set().union(*(vm.category_coverage_customers.get(c, ()) for c in kpi.target_categories)))
        return sum(vm.category_coverage_actual.get(c, 0) for c in kpi.target_categories)
    if kpi.product_groups:
        if len(kpi.product_groups) > 1 and vm.group_coverage_customers:
            return len(set().union(*(vm.group_coverage_customers.get(g, ()) for g in kpi.product_groups)))
        return sum(vm.group_coverage_actual.get(g, 0) for g in kpi.product_groups)
    return vm.coverage_actual


def kpi_inputs(vm: VisitorMonth, kpi: Kpi) -> tuple[float | None, float]:
    """(target, actual) fed to `club_ladder.month_score` for one KPI of one visitor-month."""
    if kpi.metric == "rial":
        if kpi.target_categories:
            return (sum(vm.category_rial_targets.get(c, 0.0) for c in kpi.target_categories),
                    sum(vm.category_rial_actuals.get(c, 0.0) for c in kpi.target_categories))
        keys = kpi.product_groups or [ALL]
        return (sum(vm.rial_targets.get(k, 0.0) for k in keys),
                sum(vm.rial_actuals.get(k, 0.0) for k in keys))
    if kpi.metric == "coverage_count":
        return (None, float(_scoped_coverage_actual(vm, kpi)))
    if kpi.metric == "coverage":
        actual = _scoped_coverage_actual(vm, kpi)
        is_scoped = bool(kpi.target_categories or kpi.product_groups)
        tgt: float | None = None
        if kpi.branch_line_coverage_targets:
            bl_key = f"{vm.branch}|{vm.line}"
            bl_tgt = kpi.branch_line_coverage_targets.get(bl_key)
            if bl_tgt is not None and bl_tgt > 0:
                if kpi.target_categories and len(kpi.target_categories) == 1:
                    c = kpi.target_categories[0]
                    if (vm.category_rial_targets.get(c, 0.0) > 0
                            or vm.category_rial_actuals.get(c, 0.0) != 0
                            or vm.category_coverage_actual.get(c, 0) > 0):
                        n_visitors = max(1, vm.branch_line_category_visitors.get(c, vm.branch_line_group_visitors.get(ALL, 1)))
                        tgt = float(math.ceil(bl_tgt / n_visitors))
                elif kpi.product_groups and len(kpi.product_groups) == 1:
                    g = kpi.product_groups[0]
                    if vm.rial_targets.get(g, 0.0) > 0 or vm.rial_actuals.get(g, 0.0) != 0 or vm.group_coverage_actual.get(g, 0) > 0:
                        n_visitors = max(1, vm.branch_line_group_visitors.get(g, 1))
                        tgt = float(math.ceil(bl_tgt / n_visitors))
                elif not is_scoped:
                    n_visitors = max(1, vm.branch_line_group_visitors.get(ALL, 1))
                    tgt = float(math.ceil(bl_tgt / n_visitors))
        if (tgt is None or tgt <= 0) and not is_scoped:
            tgt = vm.coverage_target
        if (tgt is None or tgt <= 0) and kpi.coverage_fallback == "avg3m_plus_10pct":
            if kpi.target_categories:
                vals = [vm.category_coverage_fallback.get(c) for c in kpi.target_categories if vm.category_coverage_fallback.get(c)]
                tgt = float(sum(vals)) if vals else None
            elif kpi.product_groups:
                vals = [vm.group_coverage_fallback.get(g) for g in kpi.product_groups if vm.group_coverage_fallback.get(g)]
                tgt = float(sum(vals)) if vals else None
            else:
                tgt = vm.coverage_fallback_target
        return (tgt, float(actual))
    return (None, 0.0)


def basket_groups(vm: VisitorMonth, threshold: float) -> int:
    """Groups with a target where the visitor reached `threshold` of it."""
    return sum(1 for group, target in vm.rial_targets.items()
               if group != ALL and target > 0 and vm.rial_actuals.get(group, 0.0) / target >= threshold)


def near_threshold_groups(vm: VisitorMonth, threshold: float, min_ratio: float = 0.50) -> list[dict]:
    """Targeted groups between min_ratio (50%) and threshold (e.g. 70%) so the visitor knows which groups are closest."""
    out = []
    for group, target in vm.rial_targets.items():
        if group == ALL or target <= 0:
            continue
        actual = vm.rial_actuals.get(group, 0.0)
        ratio = actual / target
        if min_ratio <= ratio < threshold:
            out.append({"group": group, "target": target, "actual": actual, "ratio": round(ratio, 3)})
    out.sort(key=lambda g: -g["ratio"])
    return out


def last_sales_key(con, core_name: str) -> int | None:
    return con.execute("SELECT MAX(jdate_key) FROM fact_sales WHERE core=?", [core_name]).fetchone()[0]
