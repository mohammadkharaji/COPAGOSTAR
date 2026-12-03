"""Visitor-month targets, actuals and customer coverage for the achievement ladder.

Actuals are the Target page's actuals: Rial+Vat of every row of the month (promotions included,
returns negative), limited to the month's target categories and rolled up from target category to
product group through that month's target file. The club scores every visitor, so `month_sales` is
called without an rbac scope; the route layer decides who may see what.
"""
from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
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
    # target_coverage arrived with the coverage KPI and is absent from databases built before it, so it is
    # selected only when the column exists; a missing column means "this month has no coverage target"
    has_cov = any(r[0] == "target_coverage" for r in con.execute(
        "SELECT column_name FROM information_schema.columns WHERE table_name='fact_target'").fetchall())
    cov_col = "target_coverage" if has_cov else "NULL"
    rows = con.execute(
        f"""SELECT month, branch, target_category, product_group, {role_col}, {name_col},
                   target_rial, {cov_col}, COALESCE(supervisor, '')
            FROM fact_target WHERE core=? AND month IN ({marks})""", [core_name, *months]).fetchall()
    coverage = {(ym, code): n for ym, code, n in con.execute(
        f"""SELECT year_month, {role_col}, COUNT(DISTINCT customer_code) FROM fact_sales
            WHERE core=? AND year_month IN ({marks}) AND {role_col} IS NOT NULL AND {SALES_ONLY} GROUP BY 1, 2""",
        [core_name, *months]).fetchall()}

    # New customers per (month, member): customer's first active purchase in this core falls in that month
    new_cust_rows = con.execute(
        f"""WITH first_buy AS (
                SELECT customer_code, MIN(year_month) AS first_ym
                FROM fact_sales
                WHERE core=? AND customer_code IS NOT NULL AND {SALES_ONLY}
                GROUP BY 1
            )
            SELECT s.year_month, s.{role_col}, COUNT(DISTINCT s.customer_code)
            FROM fact_sales s
            JOIN first_buy fb ON fb.customer_code = s.customer_code AND fb.first_ym = s.year_month
            WHERE s.core=? AND s.year_month IN ({marks}) AND s.{role_col} IS NOT NULL AND {SALES_ONLY}
            GROUP BY 1, 2""",
        [core_name, core_name, *months]).fetchall()
    new_customers_map = {(ym, code): int(n) for ym, code, n in new_cust_rows}

    # Prior 3-month active buyer counts for coverage fallback (avg of member's active prior months * 1.10)
    prior_needed = sorted({pm for m in months for pm in _rolling_prior_months(m, 3)})
    prior_cov: dict[tuple[str, str], int] = {}
    if prior_needed:
        pmarks = ",".join("?" * len(prior_needed))
        for ym, code, n in con.execute(
            f"""SELECT year_month, {role_col}, COUNT(DISTINCT customer_code) FROM fact_sales
                WHERE core=? AND year_month IN ({pmarks}) AND {role_col} IS NOT NULL AND {SALES_ONLY}
                GROUP BY 1, 2""",
            [core_name, *prior_needed]).fetchall():
            prior_cov[(ym, code)] = int(n or 0)

    targets: dict[tuple[str, str], dict] = {}   # (code, month) -> name, branch, {group: target}, coverage
    group_of: dict[str, dict[str, str]] = defaultdict(dict)   # month -> target_category -> product_group
    for month, branch, cat, group, code, name, rial, cov, sup_name in rows:
        group_of[month][cat] = group
        if role == "visitor":
            code = target_sales.resolve_code(code, name, by_name)
            if not code:
                continue
        if not code:
            continue
        t = targets.setdefault((code, month), {"name": name or code, "branch": branch, "supervisor": sup_name or "",
                                               "groups": defaultdict(float), "coverage": None})
        if sup_name and not t.get("supervisor"):
            t["supervisor"] = sup_name
        t["groups"][group] += rial or 0.0
        if cov is not None:
            t["coverage"] = max(t["coverage"] or 0.0, cov)

    group_actual: dict[tuple[str, str, str], float] = defaultdict(float)   # (month, code, group) -> actual rial
    month_actual: dict[tuple[str, str], float] = defaultdict(float)        # (month, code) -> actual of the month's categories
    for month in months:
        if not any(m == month for _, m in targets):
            continue
        for _branch, _line, code, cat, _day, rial in target_sales.month_sales(con, core_name, month, group_col=role_col):
            group = group_of[month].get(cat)
            if group and (code, month) in targets:
                group_actual[(month, code, group)] += rial or 0.0
                month_actual[(month, code)] += rial or 0.0

    actual_by_code: dict[tuple[str, str], dict[str, float]] = defaultdict(dict)   # (month, code) -> group -> actual
    for (month, code, group), v in group_actual.items():
        actual_by_code[(month, code)][group] = v

    # Compute branch medians for coverage fallback when a new member has 0 active prior months
    raw_fallback: dict[tuple[str, str], float] = {}
    branch_fallbacks: dict[tuple[str, str], list[float]] = defaultdict(list)
    for (code, month), t in targets.items():
        if t["coverage"] is None or t["coverage"] <= 0:
            active_counts = [prior_cov[(pm, code)] for pm in _rolling_prior_months(month, 3) if prior_cov.get((pm, code), 0) > 0]
            if active_counts:
                est = float(math.ceil((sum(active_counts) / len(active_counts)) * 1.10))
                raw_fallback[(code, month)] = est
                branch_fallbacks[(month, t["branch"] or "")].append(est)

    out = []
    for (code, month), t in sorted(targets.items()):
        groups = dict(t["groups"])
        cov_tgt = t["coverage"]
        cov_fb = None
        if cov_tgt is None or cov_tgt <= 0:
            est = raw_fallback.get((code, month))
            if est is None:
                b_vals = branch_fallbacks.get((month, t["branch"] or ""), [])
                est = float(math.ceil(median(b_vals))) if b_vals else None
            if est is not None and est > 0:
                cov_fb = est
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
        ))
    return out


def kpi_inputs(vm: VisitorMonth, kpi: Kpi) -> tuple[float | None, float]:
    """(target, actual) fed to `club_ladder.month_score` for one KPI of one visitor-month."""
    if kpi.metric == "rial":
        keys = kpi.product_groups or [ALL]
        return (sum(vm.rial_targets.get(k, 0.0) for k in keys),
                sum(vm.rial_actuals.get(k, 0.0) for k in keys))
    if kpi.metric == "coverage":
        tgt = vm.coverage_target
        if (tgt is None or tgt <= 0) and kpi.coverage_fallback == "avg3m_plus_10pct":
            tgt = vm.coverage_fallback_target
        return (tgt, float(vm.coverage_actual))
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
