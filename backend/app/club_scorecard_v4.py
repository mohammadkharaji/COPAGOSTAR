"""Scorecard + EGM v4 Engine: 3 role levels, 6 Phase-1 KPIs, 5 EGM behavioral mechanics, 4-level ranking, payouts."""
from __future__ import annotations

from collections import defaultdict
from datetime import datetime
import json
import math
from typing import Any

from . import club_store
from .club_ladder import dense_ranks
from .config import CORES
from .db import connect
from .jalali import jalali_to_gregorian

GEOMETRIC_LADDER = [[0.60, 8.75], [0.70, 11.38], [0.80, 14.79], [0.90, 19.23], [1.05, 25.00]]
BASKET_LADDER = [[2, 8.75], [3, 11.38], [4, 14.79], [5, 19.23], [6, 25.00]]
DEPTH_LADDER = [[3.0, 8.75], [3.5, 11.38], [4.0, 14.79], [4.5, 19.23], [5.0, 25.00]]

ROLE_COL = {"visitor": "visitor_code", "supervisor": "supervisor", "branch_manager": "branch"}
NAME_COL = {"visitor": "visitor", "supervisor": "supervisor", "branch_manager": "branch"}


def score_step_ladder(ladder: list[list[float]], value: float | None, direction: str = "higher_is_better") -> float:
    if value is None or not math.isfinite(value):
        return 0.0
    if direction == "lower_is_better":
        if value <= 0:
            return 0.0
        for thr, pts in ladder:
            if value <= thr:
                return float(pts)
        return 0.0
    score = 0.0
    for thr, pts in ladder:
        if value >= thr:
            score = float(pts)
    return score


def compute_payout(rank: int | None, payout_cfg: dict[str, Any] | None) -> float:
    if rank is None or not payout_cfg:
        return 0.0
    mode = payout_cfg.get("mode", "linear_decay")
    if mode == "linear_decay":
        max_rank = int(payout_cfg.get("max_rank") or 0)
        if rank < 1 or (max_rank and rank > max_rank):
            return 0.0
        r1 = float(payout_cfg.get("rank_1_amount") or 0.0)
        step = float(payout_cfg.get("step_down_amount") or 0.0)
        return max(0.0, r1 - (rank - 1) * step)
    for band in payout_cfg.get("custom_bands") or []:
        if int(band.get("rank_from", 0)) <= rank <= int(band.get("rank_to", 0)):
            return float(band.get("amount") or 0.0)
    return 0.0


def build_nudge(kpi_row: dict[str, Any]) -> dict[str, Any] | None:
    """Compute exact numeric gap and Persian motivational nudge to reach the next ladder step."""
    ladder = kpi_row.get("ladder") or []
    direction = kpi_row.get("direction", "higher_is_better")
    ratio = float(kpi_row.get("ratio") or 0.0)
    score = float(kpi_row.get("score") or 0.0)
    weight = float(kpi_row.get("weight") or 0.0)
    target = kpi_row.get("target")
    actual = float(kpi_row.get("actual") or 0.0)
    metric = kpi_row.get("metric")

    if direction == "lower_is_better":
        nxt = next(((t, s) for t, s in reversed(ladder) if ratio > t and s > score), None)
        if not nxt or ratio <= 0:
            return None
        delta = max(0.0, ratio - nxt[0])
        gain = round((nxt[1] - score) * weight, 2)
        return {
            "next_threshold": nxt[0],
            "delta_value": round(delta, 2),
            "weighted_gain": gain,
            "message": f"با کاهش {delta:g} در «{kpi_row['label']}»، به پله بعدی می‌رسی و {gain} امتیاز اضافه می‌شود.",
        }

    nxt = next(((t, s) for t, s in ladder if t > ratio and s > score), None)
    if not nxt:
        return None
    gain = round((nxt[1] - score) * weight, 2)
    if metric in ("basket", "invoice_depth"):
        delta = max(0.0, nxt[0] - ratio)
        unit = "گروه کالایی" if metric == "basket" else "قلم در هر فاکتور"
        return {
            "next_threshold": nxt[0],
            "delta_value": round(delta, 2),
            "weighted_gain": gain,
            "message": f"با رسیدن به {nxt[0]:g} {unit} در «{kpi_row['label']}»، {gain} امتیاز اضافه می‌شود.",
        }
    if not target or target <= 0:
        return None
    delta = max(0.0, nxt[0] * float(target) - actual)
    unit = "عدد" if metric == "qty" else "مشتری" if metric == "coverage" else "ریال"
    pct_label = f"{int(round(nxt[0] * 100))}٪"
    return {
        "next_threshold": nxt[0],
        "delta_value": math.ceil(delta),
        "weighted_gain": gain,
        "message": f"با {math.ceil(delta):,} {unit} دیگر در «{kpi_row['label']}»، به پله {pct_label} می‌رسی و {gain} امتیاز اضافه می‌شود.",
    }


def _prior_3_months(ym: str) -> list[str]:
    y, m = int(ym[:4]), int(ym[4:])
    out = []
    for _ in range(3):
        m -= 1
        if m == 0:
            y, m = y - 1, 12
        out.append(f"{y:04d}{m:02d}")
    return out


def _apply_egm_rules_to_ledger(
    scon, ccon, plan_id: int, core: str, core_name: str, role_level: str, ym: str,
    member_riel: dict[str, tuple[float, float]]
) -> None:
    """Evaluate active club_rules (pacing_bonus, return_clawback, win_back) idempotently into club_ledger."""
    rules = ccon.execute(
        "SELECT id, rule_type, name, rule_json FROM club_rules WHERE active=TRUE AND (plan_id IS NULL OR plan_id=?)",
        [plan_id],
    ).fetchall()
    if not rules:
        return
    m_col = ROLE_COL[role_level]
    now = datetime.now().isoformat(timespec="seconds")
    next_id = ccon.execute("SELECT COALESCE(MAX(id), 0) + 1 FROM club_ledger").fetchone()[0]

    def _write_once(code: str, jkey: int, etype: str, ref_id: str, pts: float, desc: str) -> None:
        nonlocal next_id
        if pts == 0:
            return
        exists = ccon.execute(
            "SELECT 1 FROM club_ledger WHERE core=? AND member_code=? AND entry_type=? AND ref_id=?",
            [core, code, etype, ref_id],
        ).fetchone()
        if exists:
            return
        ccon.execute(
            "INSERT INTO club_ledger VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
            [next_id, plan_id, core, role_level, code, ym, jkey, etype, ref_id, round(pts, 2), desc, now],
        )
        next_id += 1

    for _rid, rtype, rname, rjson_raw in rules:
        rj = json.loads(rjson_raw) if rjson_raw else {}
        if rtype == "pacing_bonus":
            cutoff_day = int(rj.get("cutoff_day", 15))
            min_pct = float(rj.get("min_target_pct", 0.45))
            bonus = float(rj.get("bonus_value", 1.5))
            cutoff_key = int(ym) * 100 + cutoff_day
            rows = scon.execute(
                f"SELECT {m_col}, COALESCE(SUM(CASE WHEN is_return THEN -ABS(rial_vat) ELSE ABS(rial_vat) END), 0) "
                f"FROM fact_sales WHERE core=? AND year_month=? AND NOT is_promo AND jdate_key<=? AND {m_col} IS NOT NULL GROUP BY 1",
                [core_name, ym, cutoff_key],
            ).fetchall()
            for code, early_rial in rows:
                tgt = member_riel.get(code, (0.0, 0.0))[0]
                if tgt > 0 and float(early_rial or 0.0) / tgt >= min_pct:
                    _write_once(code, cutoff_key, "pacing_bonus", f"pace:{plan_id}:{ym}:{code}", bonus, rname)

        elif rtype == "return_clawback":
            min_ret = float(rj.get("min_return_rial", 100000))
            rate = float(rj.get("clawback_rate", 1.0))
            ret_rows = scon.execute(
                f"SELECT {m_col}, invoice_code, MAX(jdate_key), COALESCE(SUM(ABS(rial_vat)), 0) "
                f"FROM fact_sales WHERE core=? AND year_month=? AND is_return=TRUE AND {m_col} IS NOT NULL AND invoice_code IS NOT NULL "
                f"GROUP BY 1, 2 HAVING COALESCE(SUM(ABS(rial_vat)), 0) >= ?",
                [core_name, ym, min_ret],
            ).fetchall()
            for code, inv, jkey, ret_rial in ret_rows:
                penalty = -round(min(5.0, (float(ret_rial) / 50_000_000.0) * rate), 2)
                if penalty < 0:
                    _write_once(code, int(jkey), "return_clawback", f"clawback:{inv}:{ym}", penalty, f"{rname} ({inv})")

        elif rtype == "win_back":
            dormant_days = int(rj.get("dormant_days", 60))
            min_inv = float(rj.get("min_invoice_rial", 1000000))
            pts_per = float(rj.get("points_per_customer", 2.0))
            cap = float(rj.get("monthly_cap", 10.0))
            y, m = int(ym[:4]), int(ym[4:])
            first_greg = jalali_to_gregorian(y, m, 1)
            cur_rows = scon.execute(
                f"SELECT {m_col}, customer_code, MIN(jdate_key), COALESCE(SUM(rial_vat), 0) "
                f"FROM fact_sales WHERE core=? AND year_month=? AND NOT is_promo AND NOT is_return "
                f"AND {m_col} IS NOT NULL AND customer_code IS NOT NULL GROUP BY 1, 2 HAVING COALESCE(SUM(rial_vat), 0) >= ?",
                [core_name, ym, min_inv],
            ).fetchall()
            prev_rows = scon.execute(
                "SELECT customer_code, MAX(jdate_key) FROM fact_sales WHERE core=? AND year_month < ? AND NOT is_promo AND NOT is_return "
                "AND customer_code IS NOT NULL GROUP BY 1",
                [core_name, ym],
            ).fetchall()
            prev_map = {c: int(jk) for c, jk in prev_rows if jk}
            earned_by_member: dict[str, float] = defaultdict(float)
            for code, cust, jkey, _ in cur_rows:
                prev_jk = prev_map.get(cust)
                if not prev_jk:
                    continue
                try:
                    prev_g = jalali_to_gregorian(prev_jk // 10000, prev_jk // 100 % 100, prev_jk % 100)
                    if (first_greg - prev_g).days >= dormant_days and earned_by_member[code] + pts_per <= cap:
                        _write_once(code, int(jkey), "win_back", f"winback:{ym}:{cust}", pts_per, f"{rname} ({cust})")
                        earned_by_member[code] += pts_per
                except Exception:
                    continue


def evaluate_month_board(plan: dict, ym: str) -> dict[str, Any]:
    """Compute monthly scorecard rows (or read frozen snapshots) + 4-level rankings + payouts."""
    plan_id = int(plan["id"])
    core = plan["core"]
    core_name = CORES.get(core, core)
    role_level = plan.get("role_level", "visitor")
    cfg = json.loads(plan["config_json"]) if isinstance(plan["config_json"], str) else plan["config_json"]
    kpis_cfg = cfg.get("kpis") or []
    payout_cfg = cfg.get("payout_table")

    ccon = club_store.connect()
    try:
        frozen_rows = ccon.execute(
            "SELECT member_code, member_name, branch, supervisor, grade, base_score, egm_bonus_score, "
            "sprint_score, total_score, kpis_json, rank_national, rank_grade, rank_branch, rank_supervisor, payout_rial "
            "FROM club_monthly_snapshots WHERE plan_id=? AND year_month=? AND role_level=? AND status='frozen'",
            [plan_id, ym, role_level],
        ).fetchall()
        if frozen_rows:
            rows = [
                {
                    "code": r[0], "name": r[1], "branch": r[2], "supervisor": r[3], "grade": r[4],
                    "base_score": float(r[5]), "egm_bonus_score": float(r[6]), "sprint_score": float(r[7]),
                    "total_score": float(r[8]), "kpis": json.loads(r[9]) if r[9] else [],
                    "rank_national": r[10], "rank_grade": r[11], "rank_branch": r[12], "rank_supervisor": r[13],
                    "payout_rial": float(r[14] or 0.0), "frozen": True,
                }
                for r in frozen_rows
            ]
            rows.sort(key=lambda x: (-x["total_score"], x["code"]))
            return {"plan": plan, "year_month": ym, "frozen": True, "rows": rows}
    finally:
        ccon.close()

    m_col = ROLE_COL[role_level]
    n_col = NAME_COL[role_level]
    scon = connect(read_only=True)
    try:
        has_qty_tgt = any(r[0] == "target_qty" for r in scon.execute(
            "SELECT column_name FROM information_schema.columns WHERE table_name='fact_target'").fetchall())
        qty_col = "target_qty" if has_qty_tgt else "0"
        t_rows = scon.execute(
            f"SELECT {m_col}, MAX(branch), MAX(supervisor), SUM(COALESCE(target_rial, 0)), "
            f"MAX(COALESCE(target_coverage, 0)), SUM(COALESCE({qty_col}, 0)) "
            f"FROM fact_target WHERE core=? AND month=? AND {m_col} IS NOT NULL GROUP BY 1",
            [core_name, ym],
        ).fetchall()
        member_meta = {r[0]: {"branch": r[1] or "", "supervisor": r[2] or "", "t_rial": float(r[3] or 0),
                              "t_cov": float(r[4] or 0), "t_qty": float(r[5] or 0)} for r in t_rows}

        s_rows = scon.execute(
            f"SELECT {m_col}, MODE({n_col}), MAX(branch), MAX(supervisor), "
            f"COALESCE(SUM(CASE WHEN is_return THEN -ABS(rial_vat) ELSE ABS(rial_vat) END), 0), "
            f"COALESCE(SUM(CASE WHEN is_return THEN -ABS(qty) ELSE ABS(qty) END), 0), "
            f"COUNT(DISTINCT CASE WHEN NOT is_return THEN customer_code END), "
            f"COUNT(DISTINCT CASE WHEN NOT is_return THEN invoice_code END), "
            f"COUNT(DISTINCT CASE WHEN NOT is_return THEN invoice_code || '|' || COALESCE(unique_product_code, product_code) END) "
            f"FROM fact_sales WHERE core=? AND year_month=? AND NOT is_promo AND {m_col} IS NOT NULL GROUP BY 1",
            [core_name, ym],
        ).fetchall()
        sales_map = {}
        for code, name, br, sup, rial, qty, cov, inv_cnt, inv_sku_cnt in s_rows:
            sales_map[code] = {
                "name": name or code, "branch": br or "", "supervisor": sup or "",
                "rial": float(rial or 0), "qty": float(qty or 0), "cov": int(cov or 0),
                "depth": (float(inv_sku_cnt) / float(inv_cnt)) if inv_cnt else 0.0,
            }
            if code not in member_meta:
                member_meta[code] = {"branch": br or "", "supervisor": sup or "", "t_rial": 0.0, "t_cov": 0.0, "t_qty": 0.0}

        # Brand-filtered qty for qty_core_brand / qty_other_brands
        brand_qty: dict[tuple[str, str], float] = defaultdict(float)
        for code, brd, q in scon.execute(
            f"SELECT {m_col}, COALESCE(brand, ''), COALESCE(SUM(CASE WHEN is_return THEN -ABS(qty) ELSE ABS(qty) END), 0) "
            f"FROM fact_sales WHERE core=? AND year_month=? AND NOT is_promo AND {m_col} IS NOT NULL GROUP BY 1, 2",
            [core_name, ym],
        ).fetchall():
            brand_qty[(code, brd)] += float(q or 0)

        # Group-level rial for basket_ladder
        grp_targets: dict[tuple[str, str], float] = defaultdict(float)
        for code, grp, tr in scon.execute(
            f"SELECT {m_col}, COALESCE(product_group, ''), SUM(COALESCE(target_rial, 0)) "
            f"FROM fact_target WHERE core=? AND month=? AND {m_col} IS NOT NULL GROUP BY 1, 2",
            [core_name, ym],
        ).fetchall():
            grp_targets[(code, grp)] += float(tr or 0)
        grp_actuals: dict[tuple[str, str], float] = defaultdict(float)
        for code, grp, ar in scon.execute(
            f"SELECT {m_col}, COALESCE(main_group, ''), COALESCE(SUM(CASE WHEN is_return THEN -ABS(rial_vat) ELSE ABS(rial_vat) END), 0) "
            f"FROM fact_sales WHERE core=? AND year_month=? AND NOT is_promo AND {m_col} IS NOT NULL GROUP BY 1, 2",
            [core_name, ym],
        ).fetchall():
            grp_actuals[(code, grp)] += float(ar or 0)

        # 3-month prior coverage fallback
        p3 = _prior_3_months(ym)
        pmarks = ",".join("?" * len(p3))
        prior_cov: dict[str, list[int]] = defaultdict(list)
        for code, _pm, ccnt in scon.execute(
            f"SELECT {m_col}, year_month, COUNT(DISTINCT customer_code) FROM fact_sales "
            f"WHERE core=? AND year_month IN ({pmarks}) AND NOT is_promo AND NOT is_return AND {m_col} IS NOT NULL GROUP BY 1, 2",
            [core_name, *p3],
        ).fetchall():
            if ccnt and ccnt > 0:
                prior_cov[code].append(int(ccnt))

        # Sync EGM ledger rules + flash sprints
        with club_store.write_lock:
            ccon = club_store.connect()
            try:
                _apply_egm_rules_to_ledger(
                    scon, ccon, plan_id, core, core_name, role_level, ym,
                    {c: (m["t_rial"], sales_map.get(c, {}).get("rial", 0.0)) for c, m in member_meta.items()},
                )
                grades_rows = ccon.execute(
                    "SELECT member_code, grade, custom_coverage_target FROM club_grades WHERE core=? AND role_level=?",
                    [core, role_level],
                ).fetchall()
                grade_map = {r[0]: (r[1], r[2]) for r in grades_rows}
                ledger_sums = {
                    r[0]: float(r[1] or 0)
                    for r in ccon.execute(
                        "SELECT member_code, SUM(points_delta) FROM club_ledger WHERE core=? AND role_level=? AND year_month=? GROUP BY 1",
                        [core, role_level, ym],
                    ).fetchall()
                }
                sprints = ccon.execute(
                    "SELECT id, title, start_key, end_key, target_json, bonus_points FROM club_flash_sprints "
                    "WHERE active=TRUE AND core=? AND role_level=?",
                    [core, role_level],
                ).fetchall()
            finally:
                ccon.close()

        sprint_scores: dict[str, float] = defaultdict(float)
        for _sid, _stitle, sk, ek, tj_raw, bpts in sprints:
            tj = json.loads(tj_raw) if tj_raw else {}
            where = " AND brand = ?" if tj.get("brand") else ""
            args = [core_name, int(sk), int(ek)] + ([tj["brand"]] if tj.get("brand") else [])
            for code, q in scon.execute(
                f"SELECT {m_col}, COALESCE(SUM(CASE WHEN is_return THEN -ABS(qty) ELSE ABS(qty) END), 0) "
                f"FROM fact_sales WHERE core=? AND NOT is_promo AND jdate_key>=? AND jdate_key<=? AND {m_col} IS NOT NULL{where} GROUP BY 1",
                args,
            ).fetchall():
                if float(q or 0) >= float(tj.get("target_value") or 0):
                    sprint_scores[code] += float(bpts or 0)
    finally:
        scon.close()

    rows = []
    for code, meta in member_meta.items():
        s = sales_map.get(code, {"name": code, "branch": meta["branch"], "supervisor": meta["supervisor"], "rial": 0.0, "qty": 0.0, "cov": 0, "depth": 0.0})
        g_info = grade_map.get(code, ("عمده", None))
        grade = g_info[0]
        if grade == "عدم حضور":
            continue

        base_score = 0.0
        kpi_rows = []
        for k in kpis_cfg:
            metric = k["metric"]
            flt = k.get("filter") or {}
            tgt = None
            act = 0.0
            ratio = 0.0
            if metric == "rial":
                tgt, act = meta["t_rial"], s["rial"]
                ratio = (act / tgt) if tgt > 0 else 0.0
            elif metric == "qty":
                tgt = meta["t_qty"] if meta["t_qty"] > 0 else None
                if flt.get("brand"):
                    act = brand_qty.get((code, flt["brand"]), 0.0)
                elif flt.get("exclude_brand"):
                    act = sum(v for (c, b), v in brand_qty.items() if c == code and b != flt["exclude_brand"])
                else:
                    act = s["qty"]
                ratio = (act / tgt) if (tgt and tgt > 0) else 0.0
            elif metric == "coverage":
                tgt = g_info[1] if g_info[1] is not None else (meta["t_cov"] if meta["t_cov"] > 0 else None)
                if tgt is None and k.get("fallback") == "avg3m_plus_10pct" and prior_cov.get(code):
                    tgt = float(math.ceil((sum(prior_cov[code]) / len(prior_cov[code])) * 1.10))
                act = float(s["cov"])
                ratio = (act / tgt) if (tgt and tgt > 0) else 0.0
            elif metric == "basket":
                gthr = float(k.get("group_threshold", 0.70))
                b_cnt = sum(1 for (c, g), tr in grp_targets.items() if c == code and tr > 0 and grp_actuals.get((code, g), 0.0) / tr >= gthr)
                act, ratio = float(b_cnt), float(b_cnt)
            elif metric == "invoice_depth":
                act, ratio = round(s["depth"], 2), s["depth"]

            sc = score_step_ladder(k["ladder"], ratio, k.get("direction", "higher_is_better"))
            w = float(k["weight"])
            w_sc = round(sc * w, 2)
            base_score += w_sc
            kr = {
                "key": k["key"], "label": k["label"], "metric": metric, "direction": k.get("direction", "higher_is_better"),
                "target": tgt, "actual": act, "ratio": round(ratio, 4), "score": sc, "weight": w, "weighted": w_sc,
                "ladder": k["ladder"],
            }
            kr["nudge"] = build_nudge(kr)
            kpi_rows.append(kr)

        egm_bonus = round(ledger_sums.get(code, 0.0), 2)
        spr_pts = round(sprint_scores.get(code, 0.0), 2)
        total = round(base_score + egm_bonus + spr_pts, 2)
        rows.append({
            "code": code, "name": s["name"], "branch": s["branch"] or meta["branch"],
            "supervisor": s["supervisor"] or meta["supervisor"], "grade": grade,
            "base_score": round(base_score, 2), "egm_bonus_score": egm_bonus, "sprint_score": spr_pts,
            "total_score": total, "kpis": kpi_rows, "frozen": False,
        })

    # 4-Level Ranking: National, Grade, Branch, Supervisor
    totals_map = {r["code"]: r["total_score"] for r in rows}
    nat_ranks = dense_ranks(totals_map)
    by_grade: dict[str, dict[str, float]] = defaultdict(dict)
    by_branch: dict[str, dict[str, float]] = defaultdict(dict)
    by_sup: dict[str, dict[str, float]] = defaultdict(dict)
    for r in rows:
        by_grade[r["grade"]][r["code"]] = r["total_score"]
        by_branch[r["branch"]][r["code"]] = r["total_score"]
        by_sup[r["supervisor"]][r["code"]] = r["total_score"]
    g_ranks = {c: rk for grp in by_grade.values() for c, rk in dense_ranks(grp).items()}
    b_ranks = {c: rk for grp in by_branch.values() for c, rk in dense_ranks(grp).items()}
    s_ranks = {c: rk for grp in by_sup.values() for c, rk in dense_ranks(grp).items()}
    for r in rows:
        r["rank_national"] = nat_ranks.get(r["code"])
        r["rank_grade"] = g_ranks.get(r["code"])
        r["rank_branch"] = b_ranks.get(r["code"])
        r["rank_supervisor"] = s_ranks.get(r["code"])
        r["payout_rial"] = compute_payout(r["rank_national"], payout_cfg)
    rows.sort(key=lambda x: (-x["total_score"], x["code"]))
    return {"plan": plan, "year_month": ym, "frozen": False, "rows": rows}
