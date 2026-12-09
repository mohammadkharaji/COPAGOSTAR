"""Leaderboard and scorecard for visitor achievement-ladder plans.

Reads the sales database read-only and returns JSON-ready dicts. The route layer owns the access checks and the
degradation gates (missing database, unsupported core, nothing loaded), so this module raises no HTTP errors and is
safe to call only once those gates passed.
"""
from __future__ import annotations

from collections import OrderedDict, defaultdict
from datetime import datetime
import hashlib
import json
import threading

from . import club_ladder_data as D
from . import club_store
from .club_ladder import (DEFAULT_BASKET_THRESHOLD, LadderConfig, compute_payout, dense_ranks, grade_for, month_score,
                          prize_for)
from .config import CORES
from .db import connect
from .jalali import days_in_jalali_month

NOTE_NO_TARGET = "برای این ویزیتور در این ماه هدفی ثبت نشده است."
GRADE_WINDOW_MONTHS = 3


def plan_months(plan: dict) -> list[str]:
    """Every whole Jalali month that lies inside [start_key, end_key]."""
    start, end = plan["start_key"], plan["end_key"]
    sy, sm, ey, em = start // 10000, start // 100 % 100, end // 10000, end // 100 % 100
    out, y, m = [], sy, sm
    while (y, m) <= (ey, em):
        days = days_in_jalali_month(y, m)
        first, last = y * 10000 + m * 100 + 1, y * 10000 + m * 100 + days
        if first >= start and last <= end:
            out.append(f"{y:04d}{m:02d}")
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    return out


def _config(plan: dict) -> LadderConfig:
    return LadderConfig.model_validate(plan["config"])


def _basket_threshold(cfg: LadderConfig) -> float:
    return next((k.threshold for k in cfg.kpis if k.metric == "basket"), DEFAULT_BASKET_THRESHOLD)


def _prior_months(start_key: int, count: int = GRADE_WINDOW_MONTHS) -> list[str]:
    """The `count` Jalali months just before the plan's first month, newest first."""
    y, m = start_key // 10000, start_key // 100 % 100
    out = []
    for _ in range(count):
        m -= 1
        if m == 0:
            y, m = y - 1, 12
        out.append(f"{y:04d}{m:02d}")
    return out


def _grade_averages(con, core_name: str, months: list[str]) -> dict[str, float]:
    """visitor code -> average monthly Rial+Vat over the months that hold any sales (promotions included)."""
    if not months:
        return {}
    marks = ",".join("?" * len(months))
    have = con.execute(
        f"SELECT COUNT(DISTINCT year_month) FROM fact_sales WHERE core=? AND year_month IN ({marks})",
        [core_name, *months]).fetchone()[0] or 0
    if not have:
        return {}
    rows = con.execute(
        f"SELECT visitor_code, SUM(rial_vat) FROM fact_sales WHERE core=? AND year_month IN ({marks}) "
        "AND visitor_code IS NOT NULL GROUP BY 1", [core_name, *months]).fetchall()
    return {code: float(rial or 0.0) / have for code, rial in rows}


def _completed(months: list[str], last_sales: int | None) -> dict[str, bool]:
    """A month is complete once the last day with sales lies after its own last day."""
    out = {}
    for month in months:
        y, m = int(month[:4]), int(month[4:])
        last_day = y * 10000 + m * 100 + days_in_jalali_month(y, m)
        out[month] = bool(last_sales) and last_sales > last_day
    return out


def _load_overrides_and_frozen(plan: dict) -> tuple[dict[str, dict], dict[str, dict[str, dict]], tuple]:
    """Read visitor_overrides (visitor-role plans only) and frozen monthly snapshots from club.duckdb."""
    plan_id = plan.get("id")
    core = plan.get("core", "kg")
    role = plan.get("role_level") or "visitor"
    ccon = club_store.connect()
    try:
        overrides: dict[str, dict] = {}
        ov_rev = ""
        if role == "visitor":   # overrides are keyed by visitor code and only meaningful for the visitor role
            ov_rows = ccon.execute(
                "SELECT visitor_code, grade, channel, custom_coverage_target, updated_at "
                "FROM visitor_overrides WHERE core=?",
                [core],
            ).fetchall()
            overrides = {
                r[0]: {"grade": r[1], "channel": r[2], "custom_coverage_target": r[3]}
                for r in ov_rows
            }
            ov_rev = max((r[4] or "" for r in ov_rows), default="")

        frozen: dict[str, dict[str, dict]] = defaultdict(dict)
        snap_rev = 0
        if plan_id is not None:
            srows = ccon.execute(
                "SELECT month, visitor_code, visitor_name, branch, grade, channel, total_score, "
                "kpis_json, rank_national_month, rank_grade_month, rank_branch_month, snapshot_rev, frozen_at "
                "FROM ladder_monthly_snapshots WHERE plan_id=? AND status='frozen'",
                [plan_id],
            ).fetchall()
            for r in srows:
                frozen[r[0]][r[1]] = {
                    "name": r[2], "branch": r[3], "grade": r[4], "channel": r[5],
                    "total_score": float(r[6] or 0.0),
                    "kpis": json.loads(r[7]) if r[7] else [],
                    "rank_national_month": r[8], "rank_grade_month": r[9], "rank_branch_month": r[10],
                    "snapshot_rev": int(r[11] or 1), "frozen_at": r[12],
                }
                snap_rev = max(snap_rev, int(r[11] or 1))
        return overrides, frozen, (snap_rev, ov_rev)
    finally:
        ccon.close()


def _month_scores(cfg: LadderConfig, vms: list, overrides: dict[str, dict] | None = None) -> dict[tuple[str, str], float]:
    threshold = _basket_threshold(cfg)
    overrides = overrides or {}
    out = {}
    for vm in vms:
        ov = overrides.get(vm.code, {})
        eff_vm = vm
        if ov.get("custom_coverage_target") is not None:
            from dataclasses import replace
            eff_vm = replace(vm, coverage_target=float(ov["custom_coverage_target"]), coverage_fallback_target=None)
        inputs = {k.key: D.kpi_inputs(eff_vm, k) for k in cfg.kpis}
        out[(vm.code, vm.month)] = month_score(
            cfg, inputs, D.basket_groups(eff_vm, threshold),
            new_customers=eff_vm.new_customers_actual, channel=ov.get("channel"),
        )[0]
    return out


def _ranks_if_active(values: dict[str, float]) -> dict[str, int]:
    """Rank all entries when at least one member has a positive score; skip ranking entirely when all scores are zero."""
    return dense_ranks(values) if any(v > 0 for v in values.values()) else {}


def _tie_counts(ranks: dict[str, int], totals: dict[str, float]) -> dict[int, int]:
    """Count positive-score members sharing each dense rank for split-pot payout division."""
    counts: dict[int, int] = defaultdict(int)
    for code, rank in ranks.items():
        if totals.get(code, 0.0) > 0:
            counts[rank] += 1
    return counts


def _plan_scope(cfg: LadderConfig) -> tuple[set[str], set[str]]:
    """Return (product_groups, target_categories) if EVERY KPI in the plan is scoped; else (empty, empty)."""
    if not cfg.kpis or any(not k.product_groups and not k.target_categories for k in cfg.kpis):
        return set(), set()
    groups = {g for k in cfg.kpis for g in (k.product_groups or [])}
    cats = {c for k in cfg.kpis for c in (k.target_categories or [])}
    return groups, cats


def _scoped_sales_and_cov(vm, groups_set: set[str], cats_set: set[str]) -> tuple[float, int]:
    if cats_set:
        sales = sum(vm.category_rial_actuals.get(c, 0.0) for c in cats_set)
        cat_custs = getattr(vm, "category_coverage_customers", None)
        if len(cats_set) > 1 and cat_custs:
            cov = len(set().union(*(cat_custs.get(c, ()) for c in cats_set)))
        else:
            cov = sum(vm.category_coverage_actual.get(c, 0) for c in cats_set)
        return float(sales), int(cov)
    if groups_set:
        sales = sum(vm.rial_actuals.get(g, 0.0) for g in groups_set)
        grp_custs = getattr(vm, "group_coverage_customers", None)
        if len(groups_set) > 1 and grp_custs:
            cov = len(set().union(*(grp_custs.get(g, ()) for g in groups_set)))
        else:
            cov = sum(vm.group_coverage_actual.get(g, 0) for g in groups_set)
        return float(sales), int(cov)
    return float(vm.rial_actuals.get(D.ALL, 0.0)), int(vm.coverage_actual)


def _filter_scoped_vms(cfg: LadderConfig, vms: list) -> list:
    groups_set, cats_set = _plan_scope(cfg)
    if not groups_set and not cats_set:
        return vms
    kept = []
    for vm in vms:
        has_target = (
            any(vm.rial_targets.get(g, 0.0) > 0 for g in groups_set)
            or any(vm.category_rial_targets.get(c, 0.0) > 0 for c in cats_set)
        )
        has_actual = (
            any(vm.rial_actuals.get(g, 0.0) != 0 for g in groups_set)
            or any(vm.category_rial_actuals.get(c, 0.0) != 0 for c in cats_set)
            or any(vm.group_coverage_actual.get(g, 0) > 0 for g in groups_set)
            or any(vm.category_coverage_actual.get(c, 0) > 0 for c in cats_set)
        )
        if has_target or has_actual:
            kept.append(vm)
    return kept


def _rows(cfg: LadderConfig, vms: list, scores: dict, completed: dict, last_month: str | None,
          averages: dict[str, float], overrides: dict[str, dict] | None = None,
          frozen: dict[str, dict[str, dict]] | None = None) -> list[dict]:
    overrides = overrides or {}
    frozen = frozen or {}
    groups_set, cats_set = _plan_scope(cfg)
    meta: dict[str, tuple[str, str, str, str]] = {}          # code -> (latest target month, name, branch, supervisor)
    sales_by_code: dict[str, float] = defaultdict(float)
    for vm in vms:
        current = meta.get(vm.code)
        sup_val = getattr(vm, "supervisor", "") or (current[3] if current else "")
        if current is None or vm.month >= current[0]:
            meta[vm.code] = (vm.month, vm.name, vm.branch, sup_val)
        sc_sales, _ = _scoped_sales_and_cov(vm, groups_set, cats_set)
        sales_by_code[vm.code] += sc_sales
    for m, f_map in frozen.items():
        for code, frow in f_map.items():
            current = meta.get(code)
            sup_val = frow.get("supervisor") or (current[3] if current else "")
            if current is None or m >= current[0]:
                meta[code] = (m, frow["name"], frow["branch"], sup_val)

    months_by_code: dict[str, dict[str, float]] = {code: {} for code in meta}
    frozen_months_set = set(frozen.keys())
    for m, f_map in frozen.items():
        for code, frow in f_map.items():
            if code in months_by_code:
                months_by_code[code][m] = frow["total_score"]
    for (code, month), score in scores.items():
        if month in frozen_months_set:
            continue
        if completed.get(month) and code in months_by_code:
            months_by_code[code][month] = score
    totals = {code: sum(months.values()) for code, months in months_by_code.items()}
    grades = {
        code: overrides.get(code, {}).get("grade") or grade_for(cfg.grade_bands, averages.get(code, 0.0))
        for code in meta
    }
    channels = {code: overrides.get(code, {}).get("channel") or "عمده" for code in meta}
    latest_scores = {
        code: (frozen[last_month][code]["total_score"] if (last_month in frozen and code in frozen[last_month])
               else scores.get((code, last_month), 0.0)) if last_month else 0.0
        for code in meta
    }

    national = _ranks_if_active(totals)
    by_grade: dict[str, dict[str, float]] = defaultdict(dict)
    by_branch: dict[tuple[str, str], dict[str, float]] = defaultdict(dict)
    by_supervisor: dict[tuple[str, str], dict[str, float]] = defaultdict(dict)
    for code, total in totals.items():
        by_grade[grades[code]][code] = total
        by_branch[(meta[code][2] or "", grades[code])][code] = total
        if meta[code][3]:
            by_supervisor[(meta[code][3], grades[code])][code] = total
    rank_grade = {code: rank for group in by_grade.values() for code, rank in _ranks_if_active(group).items()}
    rank_branch = {code: rank for group in by_branch.values() for code, rank in _ranks_if_active(group).items()}
    rank_supervisor = {code: rank for group in by_supervisor.values() for code, rank in _ranks_if_active(group).items()}
    rank_month = _ranks_if_active(latest_scores)

    national_tie_counts = _tie_counts(national, totals)

    rows = []
    for code, (month, name, branch, supervisor) in meta.items():
        months = months_by_code[code]
        tenure = len(months)
        total = totals[code]
        paid_rank = national.get(code) if total > 0 else None
        tie_count = national_tie_counts.get(paid_rank, 1) if paid_rank is not None else 1
        rows.append({
            "code": code, "name": name, "branch": branch, "supervisor": supervisor or None,
            "grade": grades[code], "channel": channels[code],
            "tenure": tenure, "months": months, "total": total, "average": total / tenure if tenure else 0.0,
            "sales_rial": round(sales_by_code.get(code, 0.0), 2),
            "rank_national": national.get(code), "rank_grade": rank_grade.get(code),
            "rank_branch": rank_branch.get(code), "rank_supervisor": rank_supervisor.get(code),
            "rank_month_national": rank_month.get(code),
            "provisional_month": ({"month": last_month, "score": latest_scores[code]}
                                  if last_month and last_month not in frozen_months_set and not completed.get(last_month) else None),
            "prize": prize_for(cfg.prize_table, paid_rank),
            "payout": compute_payout(paid_rank, cfg.payout_table, tie_count=tie_count),
        })
    rows.sort(key=lambda r: (-r["total"], -(r["provisional_month"]["score"] if r["provisional_month"] else 0.0), r["code"]))
    return rows


MAX_CACHE_ENTRIES = 16
_cache_guard = threading.Lock()
_plan_locks: dict[int | str, threading.Lock] = {}
_board_cache: OrderedDict[tuple, dict] = OrderedDict()


def clear_cache() -> None:
    """Drop cached ladder leaderboards (intended for tests)."""
    with _cache_guard:
        _board_cache.clear()


def _plan_lock(plan_id: int | str) -> threading.Lock:
    with _cache_guard:
        lock = _plan_locks.get(plan_id)
        if lock is None:
            lock = threading.Lock()
            _plan_locks[plan_id] = lock
        return lock


def _config_hash(plan: dict) -> str:
    payload = {"start_key": plan.get("start_key"), "end_key": plan.get("end_key"),
               "core": plan.get("core"), "config": plan.get("config")}
    raw = json.dumps(payload, sort_keys=True, ensure_ascii=False, default=str)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:16]


def _freshness_key(con, core_name: str, plan: dict, club_rev: tuple = (0, "")) -> tuple:
    last = D.last_sales_key(con, core_name)
    target_count = con.execute("SELECT COUNT(*) FROM fact_target WHERE core=?", [core_name]).fetchone()[0]
    return (plan.get("id"), last, int(target_count or 0), _config_hash(plan), club_rev)


def _cached_leaderboard(plan: dict) -> dict:
    """Return {"board": ..., "vm_by_key": ..., "overrides": ..., "frozen": ...} from bounded single-flight cache."""
    cfg = _config(plan)
    months = plan_months(plan)
    core_name = CORES[plan["core"]]
    overrides, frozen, club_rev = _load_overrides_and_frozen(plan)
    con = connect(read_only=True)
    try:
        key = _freshness_key(con, core_name, plan, club_rev)
        with _cache_guard:
            entry = _board_cache.get(key)
            if entry is not None:
                _board_cache.move_to_end(key)
                return entry
    finally:
        con.close()

    with _plan_lock(plan.get("id") or _config_hash(plan)):
        overrides, frozen, club_rev = _load_overrides_and_frozen(plan)
        con = connect(read_only=True)
        try:
            key = _freshness_key(con, core_name, plan, club_rev)
            with _cache_guard:
                entry = _board_cache.get(key)
                if entry is not None:
                    _board_cache.move_to_end(key)
                    return entry
            last = key[1]
            vms = D.load_visitor_months(con, core_name, months, role=plan.get("role_level") or "visitor")
            vms = _filter_scoped_vms(cfg, vms)
            averages = _grade_averages(con, core_name, _prior_months(plan["start_key"]))
        finally:
            con.close()

        scores = _month_scores(cfg, vms, overrides)
        completed = _completed(months, last)
        latest_loaded = max((vm.month for vm in vms), default=None)
        rows = _rows(cfg, vms, scores, completed, latest_loaded, averages, overrides, frozen)
        board = {"available": True, "plan": plan,
                 "last_sales_key": last,
                 "months": [{"month": m, "completed": completed[m], "frozen": m in frozen} for m in months], "rows": rows}
        entry = {"board": board, "vm_by_key": {(vm.code, vm.month): vm for vm in vms},
                 "overrides": overrides, "frozen": frozen}
        with _cache_guard:
            _board_cache[key] = entry
            _board_cache.move_to_end(key)
            while len(_board_cache) > MAX_CACHE_ENTRIES:
                _board_cache.popitem(last=False)
        return entry


def leaderboard(plan: dict) -> dict:
    """Scores, grades, ranks and prizes for every visitor with a target row inside the plan window."""
    return _cached_leaderboard(plan)["board"]


def _month_kpis(cfg: LadderConfig, vm, ov: dict | None = None) -> list[dict]:
    ov = ov or {}
    eff_vm = vm
    if ov.get("custom_coverage_target") is not None:
        from dataclasses import replace
        eff_vm = replace(vm, coverage_target=float(ov["custom_coverage_target"]), coverage_fallback_target=None)
    inputs = {k.key: D.kpi_inputs(eff_vm, k) for k in cfg.kpis}
    rows = month_score(
        cfg, inputs, D.basket_groups(eff_vm, _basket_threshold(cfg)),
        new_customers=eff_vm.new_customers_actual, channel=ov.get("channel"),
    )[1]
    for row in rows:
        metric = row["metric"]
        direction = row.get("direction", "asc")
        is_count = metric in ("basket", "new_customers", "coverage_count")
        missing = (not is_count and direction == "asc") and (row["target"] is None or row["target"] <= 0)
        if direction == "desc":
            rel = row.get("relaxation", 1.0)
            nxt = next(((t, s) for t, s in reversed(row["ladder"]) if row["ratio"] > t * rel and s > row["score"]), None)
            row["next_step"] = None if row["ratio"] <= 0 or nxt is None else {
                "threshold": nxt[0],
                "additional": max(0.0, row["ratio"] - nxt[0] * rel),
                "remaining_pct": None,
                "weighted_gain": (nxt[1] - row["score"]) * row["weight"],
            }
        else:
            nxt = next(((t, s) for t, s in row["ladder"] if t > row["ratio"] and s > row["score"]), None)
            row["next_step"] = None if missing or nxt is None else {
                "threshold": nxt[0],
                "additional": max(0.0, nxt[0] - row["ratio"]) if is_count else max(0.0, nxt[0] * row["target"] - row["actual"]),
                "remaining_pct": None if is_count else round((nxt[0] - row["ratio"]) * 100, 1),
                "weighted_gain": (nxt[1] - row["score"]) * row["weight"],
            }
        row["target_missing"] = missing
        if metric == "coverage":
            row["target_estimated"] = bool((eff_vm.coverage_target is None or eff_vm.coverage_target <= 0) and row["target"] is not None)
        if metric == "basket":
            row["near_threshold_groups"] = D.near_threshold_groups(eff_vm, row.get("threshold", DEFAULT_BASKET_THRESHOLD))
    return rows


def scorecard(plan: dict, code: str, month: str | None = None) -> dict:
    """One visitor's leaderboard row plus the chosen month's KPI breakdown."""
    cached = _cached_leaderboard(plan)
    board = cached["board"]
    cfg = _config(plan)
    months = [m["month"] for m in board["months"]]
    loaded_months = sorted({m for r in board["rows"] for m in r["months"]} |
                           {r["provisional_month"]["month"] for r in board["rows"] if r.get("provisional_month")})
    chosen = month or (loaded_months[-1] if loaded_months else months[0] if months else None)
    vm = cached["vm_by_key"].get((code, chosen)) if chosen else None
    frozen_entry = cached["frozen"].get(chosen, {}).get(code) if chosen else None
    ov = cached["overrides"].get(code, {})
    row = next((r for r in board["rows"] if r["code"] == code), None) or {
        "code": code, "name": code, "branch": None, "grade": None, "channel": "عمده", "tenure": 0, "months": {}, "total": 0.0,
        "average": 0.0, "rank_national": None, "rank_grade": None, "rank_branch": None,
        "rank_month_national": None, "provisional_month": None, "prize": None, "payout": 0.0}
    history = [{"month": m, "points": round(v, 2), "provisional": False, "frozen": m in cached["frozen"]}
               for m, v in sorted(row["months"].items())]
    if row.get("provisional_month"):
        history.append({"month": row["provisional_month"]["month"],
                        "points": round(row["provisional_month"]["score"], 2), "provisional": True, "frozen": False})
    kpis = frozen_entry["kpis"] if frozen_entry else (_month_kpis(cfg, vm, ov) if vm else [])
    groups_set, cats_set = _plan_scope(cfg)
    sc_sales, sc_cov = _scoped_sales_and_cov(vm, groups_set, cats_set) if vm else (None, None)
    return {**row, "month": chosen, "history": history, "kpis": kpis,
            "month_provisional": chosen not in row["months"],
            "month_frozen": bool(frozen_entry),
            "ranking_note": "رتبه متراکم بر اساس جمع ماه‌های پایان‌یافته؛ رتبه شعبه در همان درجه است. جایزه برآوردی است، نه پرداخت تأییدشده.",
            "data_cutoff": board["last_sales_key"],
            "sales_rial": sc_sales,
            "customers_count": sc_cov,
            "note": None if (vm or frozen_entry) else NOTE_NO_TARGET,
            "ladder_max": sum(max(points for _, points in k.ladder) * k.weight for k in cfg.kpis)}


def freeze_month(plan: dict, month: str, actor: str, force: bool = False) -> dict:
    """Compute and freeze immutable monthly scores for completed `month` in ladder_monthly_snapshots."""
    cfg = _config(plan)
    core_name = CORES[plan["core"]]
    overrides, _, _ = _load_overrides_and_frozen(plan)
    con = connect(read_only=True)
    try:
        last = D.last_sales_key(con, core_name)
        if not force and not _completed([month], last).get(month):
            raise ValueError(f"ماه {month} هنوز به پایان نرسیده است و قابل قفل کردن نیست")
        vms = D.load_visitor_months(con, core_name, [month], role=plan.get("role_level") or "visitor")
        vms = _filter_scoped_vms(cfg, vms)
        averages = _grade_averages(con, core_name, _prior_months(plan["start_key"]))
    finally:
        con.close()

    scores = _month_scores(cfg, vms, overrides)
    totals = {vm.code: scores.get((vm.code, month), 0.0) for vm in vms}
    grades = {vm.code: overrides.get(vm.code, {}).get("grade") or grade_for(cfg.grade_bands, averages.get(vm.code, 0.0)) for vm in vms}
    channels = {vm.code: overrides.get(vm.code, {}).get("channel") or "عمده" for vm in vms}
    rank_nat = _ranks_if_active(totals)
    by_grade: dict[str, dict[str, float]] = defaultdict(dict)
    by_branch: dict[tuple[str, str], dict[str, float]] = defaultdict(dict)
    for vm in vms:
        by_grade[grades[vm.code]][vm.code] = totals[vm.code]
        by_branch[(vm.branch or "", grades[vm.code])][vm.code] = totals[vm.code]
    rank_grade = {c: r for grp in by_grade.values() for c, r in _ranks_if_active(grp).items()}
    rank_branch = {c: r for grp in by_branch.values() for c, r in _ranks_if_active(grp).items()}
    nat_tie_counts = _tie_counts(rank_nat, totals)
    payouts = {
        c: compute_payout(r if totals.get(c, 0.0) > 0 else None, cfg.payout_table, tie_count=nat_tie_counts.get(r, 1))
        for c, r in rank_nat.items()
    }

    now = datetime.now().isoformat(timespec="seconds")
    plan_id = plan["id"]
    with club_store.write_lock:
        ccon = club_store.connect()
        try:
            prev_rev = ccon.execute(
                "SELECT COALESCE(MAX(snapshot_rev), 0) FROM ladder_monthly_snapshots WHERE plan_id=? AND month=?",
                [plan_id, month],
            ).fetchone()[0] or 0
            new_rev = int(prev_rev) + 1
            ccon.execute("DELETE FROM ladder_monthly_snapshots WHERE plan_id=? AND month=?", [plan_id, month])
            for vm in vms:
                kpis = _month_kpis(cfg, vm, overrides.get(vm.code))
                # Named columns: _migrate appends payout/role_level to snapshot files created before they existed.
                ccon.execute(
                    "INSERT INTO ladder_monthly_snapshots (plan_id, month, visitor_code, visitor_name, branch, grade, "
                    "channel, total_score, kpis_json, rank_national_month, rank_grade_month, rank_branch_month, "
                    "status, snapshot_rev, frozen_at, frozen_by, data_cutoff, payout, role_level) "
                    "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    [plan_id, month, vm.code, vm.name, vm.branch, grades[vm.code], channels[vm.code],
                     totals[vm.code], json.dumps(kpis, ensure_ascii=False),
                     rank_nat.get(vm.code), rank_grade.get(vm.code), rank_branch.get(vm.code),
                     "frozen", new_rev, now, actor, last or 0,
                     payouts.get(vm.code, 0.0), plan.get("role_level") or "visitor"],
                )
        finally:
            ccon.close()
    clear_cache()
    return {"plan_id": plan_id, "month": month, "frozen_count": len(vms), "snapshot_rev": new_rev}


def unfreeze_month(plan: dict, month: str) -> dict:
    """Remove frozen snapshots for `month` so late sales/returns can be re-scored."""
    plan_id = plan["id"]
    with club_store.write_lock:
        ccon = club_store.connect()
        try:
            cnt = ccon.execute(
                "SELECT COUNT(*) FROM ladder_monthly_snapshots WHERE plan_id=? AND month=?",
                [plan_id, month],
            ).fetchone()[0] or 0
            ccon.execute("DELETE FROM ladder_monthly_snapshots WHERE plan_id=? AND month=?", [plan_id, month])
        finally:
            ccon.close()
    clear_cache()
    return {"plan_id": plan_id, "month": month, "removed": int(cnt)}
