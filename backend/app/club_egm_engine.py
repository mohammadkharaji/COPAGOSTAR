"""Modular JSON-driven Enterprise Gamification Methodology (EGM) Rule Engine.

Evaluates incoming or synced sales/operational events against configurable JSON rules,
enforces anti-fraud guards and daily caps, manages Dual Economy (XP + Coin) ledger
entries, tracks missions, and computes Tiers + Inactivity Decay.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
import json
from typing import Any

from .jalali import jalali_to_gregorian

DEFAULT_DECAY_DAYS = 30
DEFAULT_DECAY_PCT = 0.10


@dataclass(frozen=True)
class RuleSpec:
    id: int
    name: str
    event_type: str
    condition: dict[str, Any]
    xp_delta: float
    coin_delta: float
    multiplier: float
    daily_cap: float | None
    anti_fraud: dict[str, Any]
    active: bool


def parse_json_dict(raw: str | dict | None) -> dict[str, Any]:
    if isinstance(raw, dict):
        return raw
    if not raw:
        return {}
    try:
        val = json.loads(raw)
        return val if isinstance(val, dict) else {}
    except Exception:
        return {}


def check_anti_fraud(payload: dict[str, Any], anti_fraud: dict[str, Any]) -> str | None:
    """Return a Persian rejection reason if an event violates anti-fraud rules, else None."""
    min_dur = anti_fraud.get("min_duration_sec")
    if min_dur is not None:
        dur = payload.get("duration_sec")
        if dur is None or float(dur) < float(min_dur):
            return f"مدت زمان ویزیت کمتر از حداقل مجاز ({int(min_dur)} ثانیه) است"
    max_dist = anti_fraud.get("max_gps_distance_m")
    if max_dist is not None:
        dist = payload.get("gps_distance_m")
        if dist is None or float(dist) > float(max_dist):
            return f"فاصله GPS خارج از شعاع مجاز ({int(max_dist)} متر) است"
    return None


def matches_condition(payload: dict[str, Any], condition: dict[str, Any]) -> bool:
    """Evaluate JSON rule predicates against an event payload."""
    if not condition:
        return True
    if "brand" in condition and condition["brand"]:
        if str(payload.get("brand") or "").strip() != str(condition["brand"]).strip():
            return False
    if "main_group" in condition and condition["main_group"]:
        if str(payload.get("main_group") or "").strip() != str(condition["main_group"]).strip():
            return False
    if "min_rial" in condition and condition["min_rial"] is not None:
        if float(payload.get("rial_vat") or 0.0) < float(condition["min_rial"]):
            return False
    if "min_cartons" in condition and condition["min_cartons"] is not None:
        if float(payload.get("cartons") or 0.0) < float(condition["min_cartons"]):
            return False
    if "min_distinct_groups" in condition and condition["min_distinct_groups"] is not None:
        if int(payload.get("group_count") or 0) < int(condition["min_distinct_groups"]):
            return False
    if condition.get("on_time") is True and not payload.get("on_time"):
        return False
    return True


def evaluate_event(
    event_type: str,
    payload: dict[str, Any],
    rules: list[RuleSpec],
    daily_xp_by_rule: dict[int, float],
    tier_coin_multiplier: float = 1.0,
) -> tuple[str, str | None, list[dict[str, Any]]]:
    """Evaluate one event against active rules.

    Returns (status, reject_reason, ledger_entries).
    """
    matching = [r for r in rules if r.active and r.event_type == event_type and matches_condition(payload, r.condition)]
    if not matching:
        return "skipped", None, []

    entries: list[dict[str, Any]] = []
    for rule in matching:
        fraud_reason = check_anti_fraud(payload, rule.anti_fraud)
        if fraud_reason:
            return "rejected_fraud", fraud_reason, []

        raw_xp = rule.xp_delta * rule.multiplier
        raw_coin = rule.coin_delta * rule.multiplier * (tier_coin_multiplier if rule.coin_delta > 0 else 1.0)

        if rule.daily_cap is not None and raw_xp > 0:
            used = daily_xp_by_rule.get(rule.id, 0.0)
            remaining = max(0.0, float(rule.daily_cap) - used)
            if remaining <= 0:
                continue
            if raw_xp > remaining:
                scale = remaining / raw_xp
                raw_xp = remaining
                raw_coin = raw_coin * scale

        entry_type = "clawback" if (raw_xp < 0 or raw_coin < 0) else "earn"
        entries.append({
            "rule_id": rule.id,
            "entry_type": entry_type,
            "xp_delta": round(raw_xp, 2),
            "coin_delta": round(raw_coin, 2),
            "description": rule.name,
        })
        if raw_xp > 0:
            daily_xp_by_rule[rule.id] = daily_xp_by_rule.get(rule.id, 0.0) + raw_xp

    if not entries:
        return "skipped", "سقف روزانه امتیاز تکمیل شده است", []
    return "processed", None, entries


def days_between_jdate(j1: int, j2: int) -> int:
    """Calendar days between two YYYYMMDD Jalali keys (j2 - j1)."""
    try:
        d1 = jalali_to_gregorian(j1 // 10000, j1 // 100 % 100, j1 % 100)
        d2 = jalali_to_gregorian(j2 // 10000, j2 // 100 % 100, j2 % 100)
        return (d2 - d1).days
    except Exception:
        return 0


def compute_tier_and_decay(
    total_xp: float,
    last_activity_jdate: int | None,
    today_jdate: int,
    tiers: list[dict[str, Any]],
    decay_days: int = DEFAULT_DECAY_DAYS,
    decay_pct: float = DEFAULT_DECAY_PCT,
) -> dict[str, Any]:
    """Determine current tier, next tier, progress, and inactivity decay status."""
    ordered = sorted(tiers, key=lambda t: t["min_xp"])
    effective_xp = max(0.0, float(total_xp))
    inactive_days = days_between_jdate(last_activity_jdate, today_jdate) if last_activity_jdate else 0
    decay_applied = False
    decay_amount = 0.0
    if last_activity_jdate and inactive_days >= decay_days and effective_xp > 0:
        decay_amount = round(effective_xp * decay_pct, 2)
        effective_xp = max(0.0, effective_xp - decay_amount)
        decay_applied = True

    current = ordered[0] if ordered else {"tier_key": "bronze", "label": "برنزی", "min_xp": 0.0, "coin_multiplier": 1.0}
    nxt = None
    for t in ordered:
        if effective_xp >= t["min_xp"]:
            current = t
        elif nxt is None:
            nxt = t

    if nxt is not None:
        span = max(1.0, nxt["min_xp"] - current["min_xp"])
        progress = min(1.0, max(0.0, (effective_xp - current["min_xp"]) / span))
        xp_needed = max(0.0, round(nxt["min_xp"] - effective_xp, 2))
    else:
        progress = 1.0
        xp_needed = 0.0

    return {
        "effective_xp": round(effective_xp, 2),
        "raw_xp": round(max(0.0, float(total_xp)), 2),
        "current_tier": current,
        "next_tier": nxt,
        "progress": round(progress, 3),
        "xp_needed": xp_needed,
        "inactive_days": max(0, inactive_days),
        "decay_applied": decay_applied,
        "decay_amount": decay_amount,
    }


def load_rules(club_con, kind: str = "visitor") -> list[RuleSpec]:
    rows = club_con.execute(
        "SELECT id, name, event_type, condition_json, xp_delta, coin_delta, multiplier, "
        "daily_cap, anti_fraud_json, active FROM egm_rules WHERE COALESCE(kind, 'visitor')=? ORDER BY id",
        [kind],
    ).fetchall()
    return [
        RuleSpec(
            id=int(r[0]), name=r[1], event_type=r[2],
            condition=parse_json_dict(r[3]), xp_delta=float(r[4] or 0.0),
            coin_delta=float(r[5] or 0.0), multiplier=float(r[6] or 1.0),
            daily_cap=float(r[7]) if r[7] is not None else None,
            anti_fraud=parse_json_dict(r[8]), active=bool(r[9]),
        )
        for r in rows
    ]


def load_tiers(club_con, kind: str = "visitor") -> list[dict[str, Any]]:
    rows = club_con.execute(
        "SELECT id, tier_key, label, min_xp, coin_multiplier, sort_order FROM egm_tiers "
        "WHERE COALESCE(kind, 'visitor')=? ORDER BY sort_order",
        [kind],
    ).fetchall()
    return [
        {"id": int(r[0]), "tier_key": r[1], "label": r[2], "min_xp": float(r[3]),
         "coin_multiplier": float(r[4]), "sort_order": int(r[5])}
        for r in rows
    ]


def record_event(
    club_con,
    event_id: str,
    visitor_code: str,
    event_type: str,
    jdate_key: int,
    payload: dict[str, Any],
    rules: list[RuleSpec],
    tier_coin_multiplier: float = 1.0,
    kind: str = "visitor",
) -> dict[str, Any]:
    """Idempotently ingest one event into egm_events and write resulting egm_ledger rows."""
    exists = club_con.execute("SELECT status FROM egm_events WHERE event_id=?", [event_id]).fetchone()
    if exists:
        return {"event_id": event_id, "status": "duplicate"}

    daily_rows = club_con.execute(
        "SELECT rule_id, COALESCE(SUM(xp_delta), 0) FROM egm_ledger "
        "WHERE COALESCE(kind, 'visitor')=? AND visitor_code=? AND jdate_key=? AND xp_delta > 0 AND rule_id IS NOT NULL GROUP BY 1",
        [kind, visitor_code, jdate_key],
    ).fetchall()
    daily_map = {int(r[0]): float(r[1]) for r in daily_rows}

    status, reason, entries = evaluate_event(event_type, payload, rules, daily_map, tier_coin_multiplier)
    now = datetime.now().isoformat(timespec="seconds")
    club_con.execute(
        "INSERT INTO egm_events (event_id, visitor_code, event_type, jdate_key, payload_json, status, reject_reason, created_at, kind) "
        "VALUES (?,?,?,?,?,?,?,?,?)",
        [event_id, visitor_code, event_type, jdate_key, json.dumps(payload, ensure_ascii=False), status, reason, now, kind],
    )
    next_id = club_con.execute("SELECT COALESCE(MAX(id), 0) + 1 FROM egm_ledger").fetchone()[0]
    for e in entries:
        club_con.execute(
            "INSERT INTO egm_ledger (id, visitor_code, event_id, rule_id, entry_type, xp_delta, coin_delta, jdate_key, description, created_at, kind) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?)",
            [next_id, visitor_code, event_id, e["rule_id"], e["entry_type"],
             e["xp_delta"], e["coin_delta"], jdate_key, e["description"], now, kind],
        )
        next_id += 1
    return {"event_id": event_id, "status": status, "reject_reason": reason, "entries_written": len(entries)}


def sync_sales_events(sales_con, club_con, core_name: str, member_code: str, limit_days: int = 30, kind: str = "visitor") -> int:
    """Derive idempotent EGM events from sr.duckdb fact_sales for a visitor or B2B customer."""
    col = "customer_code" if kind == "b2b" else "visitor_code"
    max_key = sales_con.execute(
        f"SELECT MAX(jdate_key) FROM fact_sales WHERE core=? AND {col}=?", [core_name, member_code]
    ).fetchone()[0]
    if not max_key:
        return 0
    rules = load_rules(club_con, kind)
    tiers = load_tiers(club_con, kind)
    cur_xp = club_con.execute(
        "SELECT COALESCE(SUM(xp_delta), 0) FROM egm_ledger WHERE COALESCE(kind, 'visitor')=? AND visitor_code=?",
        [kind, member_code],
    ).fetchone()[0] or 0.0
    tier_info = compute_tier_and_decay(float(cur_xp), int(max_key), int(max_key), tiers, decay_days=45 if kind == "b2b" else DEFAULT_DECAY_DAYS)
    coin_mult = float(tier_info["current_tier"]["coin_multiplier"])

    rows = sales_con.execute(
        f"""
        SELECT invoice_code, jdate_key, is_return,
               COALESCE(SUM(ABS(rial_vat)), 0) AS rial_vat,
               COALESCE(SUM(ABS(qty)), 0) AS cartons,
               COUNT(DISTINCT main_group) AS group_count,
               ANY_VALUE(brand) AS brand,
               ANY_VALUE(main_group) AS main_group,
               COALESCE(SUM(ABS(qty)) FILTER (WHERE brand = 'کوپا'), 0) AS copa_cartons
        FROM fact_sales
        WHERE core=? AND {col}=? AND NOT is_promo AND invoice_code IS NOT NULL AND jdate_key IS NOT NULL
        GROUP BY 1, 2, 3
        ORDER BY jdate_key DESC
        LIMIT 200
        """,
        [core_name, member_code],
    ).fetchall()

    existing_ids = {
        r[0] for r in club_con.execute(
            "SELECT event_id FROM egm_events WHERE COALESCE(kind, 'visitor')=? AND visitor_code=?",
            [kind, member_code],
        ).fetchall()
    }
    written = 0
    for inv, jkey, is_ret, rial, cartons, grp_cnt, brand, mgrp, copa_cartons in rows:
        if is_ret:
            etypes = ["invoice_return"]
        elif kind == "b2b":
            etypes = ["purchase_rial"]
            if int(grp_cnt or 0) >= 4:
                etypes.append("basket_diversity")
            if float(copa_cartons or 0) >= 5:
                etypes.append("strategic_brand")
        else:
            etypes = ["invoice_sale"]
            if int(grp_cnt or 0) >= 3:
                etypes.append("strategic_product")
        for etype in etypes:
            ev_id = f"{kind}:{etype}:{core_name}:{member_code}:{inv}:{jkey}"
            if ev_id in existing_ids:
                continue
            row_brand = "کوپا" if etype == "strategic_brand" else brand
            row_cartons = float(copa_cartons or 0) if etype == "strategic_brand" else float(cartons or 0)
            payload = {"invoice_code": inv, "rial_vat": float(rial or 0), "cartons": row_cartons,
                       "group_count": int(grp_cnt or 0), "brand": row_brand, "main_group": mgrp}
            res = record_event(club_con, ev_id, member_code, etype, int(jkey), payload, rules, coin_mult, kind=kind)
            existing_ids.add(ev_id)
            if res["status"] == "processed":
                written += 1
    return written
