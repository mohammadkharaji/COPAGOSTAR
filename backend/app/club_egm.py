"""EGM (Enterprise Gamification Methodology) REST API for Sales Power Club.

Mounted under /api/club/visitor/egm so rbac.PREFIX ("/api/club/visitor" -> club_visitor)
protects every route, and Admin-only mutations enforce `principal.is_admin`.
"""
from __future__ import annotations

from collections import OrderedDict
from datetime import datetime
import json
import threading
from typing import Any, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from . import club, club_egm_engine as engine, club_ladder_report, club_store, rbac
from .config import CORES, DB_PATH, DEFAULT_CORE
from .db import connect
from .jalali import gregorian_to_jalali
from .query_helpers import _redis_client, db_version, require_kg_core

router = APIRouter(prefix="/api/club/visitor/egm")
b2b_router = APIRouter(prefix="/api/club/b2b/egm")
admin_router = APIRouter(prefix="/api/admin/club/visitor")
admin_shared_router = APIRouter(prefix="/api/admin/club")
_EGM_SYNC_MAX = 50_000
_EGM_CACHE_LOCK = threading.Lock()
_EGM_SYNC_CACHE: OrderedDict[tuple, bool] = OrderedDict()
_MEMBER_LOCKS_GUARD = threading.Lock()
_MEMBER_LOCKS: OrderedDict[tuple, threading.Lock] = OrderedDict()


def _egm_redis_key(sync_key: tuple) -> str | None:
    r = _redis_client()
    if r is None:
        return None
    try:
        ver = r.get("sr:egm_cache_ver")
        ver_s = ver.decode() if isinstance(ver, bytes) else (ver or "0")
        import hashlib
        digest = hashlib.sha256(repr(sync_key).encode("utf-8", errors="replace")).hexdigest()
        return f"sr:egm_sync:{ver_s}:{digest}"
    except Exception:
        return None


def _egm_is_synced(sync_key: tuple) -> bool:
    with _EGM_CACHE_LOCK:
        if sync_key in _EGM_SYNC_CACHE:
            _EGM_SYNC_CACHE.move_to_end(sync_key)
            return True
    r = _redis_client()
    if r is not None:
        rk = _egm_redis_key(sync_key)
        if rk:
            try:
                if r.exists(rk):
                    with _EGM_CACHE_LOCK:
                        _EGM_SYNC_CACHE[sync_key] = True
                        _EGM_SYNC_CACHE.move_to_end(sync_key)
                    return True
            except Exception:
                pass
    return False


def _egm_mark_synced(sync_key: tuple) -> None:
    with _EGM_CACHE_LOCK:
        _EGM_SYNC_CACHE[sync_key] = True
        _EGM_SYNC_CACHE.move_to_end(sync_key)
        while len(_EGM_SYNC_CACHE) > _EGM_SYNC_MAX:
            _EGM_SYNC_CACHE.popitem(last=False)
    r = _redis_client()
    if r is not None:
        rk = _egm_redis_key(sync_key)
        if rk:
            try:
                r.set(rk, b"1", ex=43200)
            except Exception:
                pass


def _egm_clear_sync_cache() -> None:
    with _EGM_CACHE_LOCK:
        _EGM_SYNC_CACHE.clear()
    r = _redis_client()
    if r is not None:
        try:
            r.incr("sr:egm_cache_ver")
        except Exception:
            pass


def _member_sync_lock(core_name: str, kind: str, mcode: str) -> threading.Lock:
    key = (core_name, kind, mcode)
    with _MEMBER_LOCKS_GUARD:
        lk = _MEMBER_LOCKS.get(key)
        if lk is None:
            lk = threading.Lock()
            _MEMBER_LOCKS[key] = lk
            while len(_MEMBER_LOCKS) > 10_000:
                _MEMBER_LOCKS.popitem(last=False)
        else:
            _MEMBER_LOCKS.move_to_end(key)
        return lk


def _today_jdate() -> int:
    y, m, d = gregorian_to_jalali(datetime.now().date())
    return y * 10000 + m * 100 + d


def _resolve_member_code(code: str | None, kind: str = "visitor") -> str:
    p = rbac.require()
    link = club._link_for(p.user)
    if link and link[0] == kind:
        if code and code != link[1] and not p.is_admin:
            raise HTTPException(403, "فقط پروفایل گیمیفیکیشن خودتان")
        return link[1]
    if p.is_admin and code:
        return code
    raise HTTPException(403, "کد عضویت به این حساب متصل نیست")


class RuleBody(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    event_type: str = Field(min_length=2, max_length=60)
    condition: dict[str, Any] = Field(default_factory=dict)
    xp_delta: float = 0.0
    coin_delta: float = 0.0
    multiplier: float = Field(1.0, gt=0)
    daily_cap: float | None = Field(None, ge=0)
    anti_fraud: dict[str, Any] = Field(default_factory=dict)
    active: bool = True


class MissionBody(BaseModel):
    title: str = Field(min_length=2, max_length=120)
    period_type: str = Field(pattern="^(daily|weekly|monthly)$")
    event_type: str = Field(min_length=2, max_length=60)
    target_count: int = Field(ge=1)
    xp_reward: float = Field(ge=0)
    coin_reward: float = Field(ge=0)
    start_key: int = Field(ge=14000101, le=99991231)
    end_key: int = Field(ge=14000101, le=99991231)
    active: bool = True


class RewardBody(BaseModel):
    title: str = Field(min_length=2, max_length=120)
    category: str = Field(min_length=2, max_length=60)
    coin_cost: float = Field(gt=0)
    stock: int = Field(ge=0)
    active: bool = True


class RedeemBody(BaseModel):
    reward_id: int = Field(ge=1)


class EventIngestBody(BaseModel):
    event_id: str = Field(min_length=2, max_length=120)
    visitor_code: str = Field(min_length=1, max_length=40)
    event_type: str = Field(min_length=2, max_length=60)
    jdate_key: int = Field(ge=14000101, le=99991231)
    payload: dict[str, Any] = Field(default_factory=dict)


def _register_egm_routes(rtr: APIRouter, kind: str) -> None:
    @rtr.get("/profile")
    def get_egm_profile(code: str | None = None, core: str = DEFAULT_CORE):
        """Member's EGM profile: XP, Coin, Tier + Decay, Active Missions, Ledger, and Rewards Catalog."""
        require_kg_core(core)
        mcode = _resolve_member_code(code, kind)
        core_name = CORES.get(core, core)
        decay_days = 45 if kind == "b2b" else engine.DEFAULT_DECAY_DAYS
        sync_key = (db_version(), club_store.store_key(), core_name, kind, mcode)
        synced = _egm_is_synced(sync_key)
        if DB_PATH.exists() and not synced:
            with _member_sync_lock(core_name, kind, mcode):
                if not _egm_is_synced(sync_key):
                    with club_store.write_lock:
                        ccon = club_store.connect()
                        scon = connect(read_only=True)
                        try:
                            engine.sync_sales_events(scon, ccon, core_name, mcode, kind=kind)
                        finally:
                            scon.close()
                            ccon.close()
                    _egm_mark_synced(sync_key)

        ccon = club_store.connect()
        try:
            last_row = ccon.execute(
                "SELECT MAX(jdate_key) FILTER (WHERE COALESCE(entry_type, 'earn') NOT IN ('redeem', 'decay', 'refund')) "
                "FROM egm_ledger WHERE COALESCE(kind, 'visitor')=? AND visitor_code=?",
                [kind, mcode],
            ).fetchone()
            tiers = engine.load_tiers(ccon, kind)
            last_act = int(last_row[0]) if last_row and last_row[0] else None
            if last_act and engine.days_between_jdate(last_act, _today_jdate()) >= decay_days:
                ccon.close()
                with club_store.write_lock:
                    wcon = club_store.connect()
                    try:
                        engine.apply_inactivity_decay(
                            wcon, mcode, last_act, _today_jdate(), tiers, decay_days=decay_days, kind=kind
                        )
                    finally:
                        wcon.close()
                ccon = club_store.connect()

            xp_sum, coin_sum, last_jdate = ccon.execute(
                "SELECT COALESCE(SUM(xp_delta), 0), COALESCE(SUM(coin_delta), 0), "
                "MAX(jdate_key) FILTER (WHERE COALESCE(entry_type, 'earn') NOT IN ('redeem', 'decay', 'refund')) "
                "FROM egm_ledger WHERE COALESCE(kind, 'visitor')=? AND visitor_code=?",
                [kind, mcode],
            ).fetchone()
            tier_state = engine.compute_tier_and_decay(
                float(xp_sum or 0.0), int(last_jdate) if last_jdate else None, _today_jdate(), tiers, decay_days=decay_days
            )

            mrows = ccon.execute(
                "SELECT id, title, period_type, event_type, target_count, xp_reward, coin_reward, start_key, end_key "
                "FROM egm_missions WHERE COALESCE(kind, 'visitor')=? AND active=TRUE ORDER BY id",
                [kind],
            ).fetchall()
            missions = []
            if mrows:
                min_sk = min(int(r[7]) for r in mrows)
                max_ek = max(int(r[8]) for r in mrows)
                ev_rows = ccon.execute(
                    "SELECT event_type, jdate_key FROM egm_events "
                    "WHERE COALESCE(kind, 'visitor')=? AND visitor_code=? "
                    "AND status='processed' AND jdate_key>=? AND jdate_key<=?",
                    [kind, mcode, min_sk, max_ek],
                ).fetchall()
                for mid, title, ptype, etype, tgt, xpr, coinr, sk, ek in mrows:
                    sk_i, ek_i = int(sk), int(ek)
                    done_cnt = sum(1 for et, jk in ev_rows if et == etype and sk_i <= int(jk) <= ek_i)
                    missions.append({
                        "id": int(mid), "title": title, "period_type": ptype, "event_type": etype,
                        "target_count": int(tgt), "current_count": int(done_cnt),
                        "progress": min(1.0, round(done_cnt / max(1, int(tgt)), 3)),
                        "xp_reward": float(xpr), "coin_reward": float(coinr),
                        "completed": int(done_cnt) >= int(tgt),
                    })

            lrows = ccon.execute(
                "SELECT id, entry_type, xp_delta, coin_delta, jdate_key, description, created_at "
                "FROM egm_ledger WHERE COALESCE(kind, 'visitor')=? AND visitor_code=? ORDER BY id DESC LIMIT 40",
                [kind, mcode],
            ).fetchall()
            ledger = [
                {"id": int(r[0]), "entry_type": r[1], "xp_delta": float(r[2]), "coin_delta": float(r[3]),
                 "jdate_key": int(r[4] or 0), "description": r[5], "created_at": r[6]}
                for r in lrows
            ]

            rrows = ccon.execute(
                "SELECT id, title, category, coin_cost, stock FROM egm_rewards "
                "WHERE COALESCE(kind, 'visitor')=? AND active=TRUE ORDER BY coin_cost",
                [kind],
            ).fetchall()
            rewards = [
                {"id": int(r[0]), "title": r[1], "category": r[2], "coin_cost": float(r[3]), "stock": int(r[4])}
                for r in rrows
            ]

            red_rows = ccon.execute(
                "SELECT rd.id, rw.title, rd.coin_spent, rd.status, rd.created_at "
                "FROM egm_redemptions rd LEFT JOIN egm_rewards rw ON rw.id = rd.reward_id "
                "WHERE COALESCE(rd.kind, 'visitor')=? AND rd.visitor_code=? ORDER BY rd.id DESC LIMIT 20",
                [kind, mcode],
            ).fetchall()
            redemptions = [
                {"id": int(r[0]), "reward_title": r[1] or "جایزه", "coin_spent": float(r[2]),
                 "status": r[3], "created_at": r[4]}
                for r in red_rows
            ]
            rules_rows = ccon.execute(
                "SELECT id, name, event_type, xp_delta, coin_delta, multiplier "
                "FROM egm_rules WHERE COALESCE(kind, 'visitor')=? AND active=TRUE ORDER BY id",
                [kind],
            ).fetchall()
            active_rules = [
                {"id": int(r[0]), "name": r[1], "event_type": r[2],
                 "xp_delta": float(r[3]), "coin_delta": float(r[4]), "multiplier": float(r[5])}
                for r in rules_rows
            ]
        finally:
            ccon.close()

        return {
            "kind": kind,
            "visitor_code": mcode,
            "xp": tier_state["effective_xp"],
            "raw_xp": tier_state["raw_xp"],
            "coin": round(max(0.0, float(coin_sum or 0.0)), 2),
            "coin_raw": round(float(coin_sum or 0.0), 2),
            "tier": tier_state,
            "tiers": tiers,
            "missions": missions,
            "ledger": ledger,
            "rewards": rewards,
            "redemptions": redemptions,
            "active_rules": active_rules,
        }

    @rtr.post("/redeem")
    def redeem_reward(body: RedeemBody):
        """Spend Coin on an active reward in egm_rewards."""
        mcode = _resolve_member_code(None, kind)
        now = datetime.now().isoformat(timespec="seconds")
        today = _today_jdate()
        with club_store.write_lock:
            ccon = club_store.connect()
            try:
                ccon.execute("BEGIN")
                try:
                    if getattr(ccon, "is_pg", False):
                        ccon.execute("SELECT pg_advisory_xact_lock(hashtext(?))", [f"{kind}:{mcode}"])
                    rw = ccon.execute(
                        "SELECT title, coin_cost, stock, active FROM egm_rewards WHERE id=? AND COALESCE(kind, 'visitor')=?",
                        [body.reward_id, kind],
                    ).fetchone()
                    if not rw or not rw[3]:
                        raise HTTPException(404, "جایزه پیدا نشد یا غیرفعال است")
                    title, cost, stock, _ = rw[0], float(rw[1]), int(rw[2]), rw[3]
                    if stock <= 0:
                        raise HTTPException(400, "موجودی این جایزه به اتمام رسیده است")
                    coin_bal = ccon.execute(
                        "SELECT COALESCE(SUM(coin_delta), 0) FROM egm_ledger WHERE COALESCE(kind, 'visitor')=? AND visitor_code=?",
                        [kind, mcode],
                    ).fetchone()[0] or 0.0
                    if float(coin_bal) < cost:
                        raise HTTPException(400, "موجودی سکه (Coin) کافی نیست")

                    dec = ccon.execute(
                        "UPDATE egm_rewards SET stock = stock - 1 "
                        "WHERE id=? AND COALESCE(kind, 'visitor')=? AND active AND stock > 0 "
                        "RETURNING stock",
                        [body.reward_id, kind],
                    ).fetchone()
                    if dec is None:
                        raise HTTPException(400, "موجودی این جایزه به اتمام رسیده است")

                    lid = club_store.next_id(ccon, "egm_ledger", "egm_ledger")
                    rid = club_store.next_id(ccon, "egm_redemptions", "egm_redemptions")
                    ccon.execute(
                        "INSERT INTO egm_ledger (id, visitor_code, event_id, rule_id, entry_type, xp_delta, coin_delta, jdate_key, description, created_at, kind) "
                        "VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                        [lid, mcode, None, None, "redeem", 0.0, -cost, today, f"درخواست جایزه: {title}", now, kind],
                    )
                    ccon.execute(
                        "INSERT INTO egm_redemptions (id, visitor_code, reward_id, coin_spent, status, created_at, kind) VALUES (?,?,?,?,?,?,?)",
                        [rid, mcode, body.reward_id, cost, "pending", now, kind],
                    )
                    ccon.execute("COMMIT")
                except Exception:
                    try:
                        ccon.execute("ROLLBACK")
                    except Exception:
                        pass
                    raise
            finally:
                ccon.close()
        return {"ok": True, "redemption_id": int(rid), "coin_spent": cost}

    @rtr.post("/redemptions/{rid}/cancel")
    def cancel_own_redemption(rid: int):
        """Allow a member to cancel their own pending reward redemption and refund Coin + stock atomically."""
        mcode = _resolve_member_code(None, kind)
        now = datetime.now().isoformat(timespec="seconds")
        today = _today_jdate()
        with club_store.write_lock:
            ccon = club_store.connect()
            try:
                ccon.execute("BEGIN")
                try:
                    row = ccon.execute(
                        "SELECT reward_id, coin_spent, status FROM egm_redemptions "
                        "WHERE id=? AND COALESCE(kind, 'visitor')=? AND visitor_code=?",
                        [rid, kind, mcode],
                    ).fetchone()
                    if not row:
                        raise HTTPException(404, "درخواست جایزه یافت نشد")
                    reward_id, spent, cur_status = int(row[0]), float(row[1]), row[2]
                    if cur_status != "pending":
                        raise HTTPException(400, "فقط درخواست‌های در انتظار تایید قابل لغو هستند")
                    ccon.execute("UPDATE egm_redemptions SET status='cancelled' WHERE id=? AND status='pending'", [rid])
                    lid = club_store.next_id(ccon, "egm_ledger", "egm_ledger")
                    ccon.execute(
                        "INSERT INTO egm_ledger (id, visitor_code, event_id, rule_id, entry_type, xp_delta, coin_delta, jdate_key, description, created_at, kind) "
                        "VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                        [lid, mcode, None, None, "refund", 0.0, spent, today, f"انصراف عضو از درخواست جایزه #{rid}", now, kind],
                    )
                    ccon.execute("UPDATE egm_rewards SET stock = stock + 1 WHERE id=?", [reward_id])
                    ccon.execute("COMMIT")
                except Exception:
                    try:
                        ccon.execute("ROLLBACK")
                    except Exception:
                        pass
                    raise
            finally:
                ccon.close()
        return {"ok": True, "id": rid, "status": "cancelled", "coin_refunded": spent}

    @rtr.post("/events")
    def ingest_event(body: EventIngestBody):
        """Admin/system ingestion of operational events."""
        p = rbac.require()
        if not p.is_admin:
            raise HTTPException(403, "فقط مدیر می‌تواند رویداد سیستمی ثبت کند")
        with club_store.write_lock:
            ccon = club_store.connect()
            try:
                rules = engine.load_rules(ccon, kind)
                res = engine.record_event(
                    ccon, body.event_id, body.visitor_code, body.event_type, body.jdate_key, body.payload, rules, kind=kind
                )
            finally:
                ccon.close()
        return res

    @rtr.get("/rules")
    def list_rules():
        p = rbac.require()
        ccon = club_store.connect()
        try:
            rows = ccon.execute(
                "SELECT id, name, event_type, condition_json, xp_delta, coin_delta, multiplier, "
                "daily_cap, anti_fraud_json, active, created_at FROM egm_rules WHERE COALESCE(kind, 'visitor')=? ORDER BY id",
                [kind],
            ).fetchall()
        finally:
            ccon.close()
        return {
            "rules": [
                {"id": int(r[0]), "name": r[1], "event_type": r[2],
                 "condition": engine.parse_json_dict(r[3]), "xp_delta": float(r[4]), "coin_delta": float(r[5]),
                 "multiplier": float(r[6]), "daily_cap": float(r[7]) if r[7] is not None else None,
                 "anti_fraud": engine.parse_json_dict(r[8]) if p.is_admin else {},
                 "active": bool(r[9]), "created_at": r[10]}
                for r in rows
            ]
        }

    @rtr.post("/rules", status_code=201)
    def create_rule(body: RuleBody):
        p = rbac.require()
        if not p.is_admin:
            raise HTTPException(403, "فقط مدیر می‌تواند قانون تعریف کند")
        now = datetime.now().isoformat(timespec="seconds")
        with club_store.write_lock:
            ccon = club_store.connect()
            try:
                nid = club_store.next_id(ccon, "egm_rules", "egm_rules")
                ccon.execute(
                    "INSERT INTO egm_rules (id, name, event_type, condition_json, xp_delta, coin_delta, multiplier, daily_cap, anti_fraud_json, active, created_at, kind) "
                    "VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                    [nid, body.name, body.event_type, json.dumps(body.condition, ensure_ascii=False),
                     body.xp_delta, body.coin_delta, body.multiplier, body.daily_cap,
                     json.dumps(body.anti_fraud, ensure_ascii=False), body.active, now, kind],
                )
            finally:
                ccon.close()
        _egm_clear_sync_cache()
        return {"id": int(nid)}

    @rtr.delete("/rules/{rule_id}")
    def delete_rule(rule_id: int):
        p = rbac.require()
        if not p.is_admin:
            raise HTTPException(403, "فقط مدیر می‌تواند قانون را حذف کند")
        with club_store.write_lock:
            ccon = club_store.connect()
            try:
                ccon.execute("DELETE FROM egm_rules WHERE id=? AND COALESCE(kind, 'visitor')=?", [rule_id, kind])
            finally:
                ccon.close()
        _egm_clear_sync_cache()
        return {"ok": True}

    @rtr.get("/missions")
    def list_missions():
        rbac.require()
        ccon = club_store.connect()
        try:
            rows = ccon.execute(
                "SELECT id, title, period_type, event_type, target_count, xp_reward, coin_reward, "
                "start_key, end_key, active FROM egm_missions WHERE COALESCE(kind, 'visitor')=? ORDER BY id",
                [kind],
            ).fetchall()
        finally:
            ccon.close()
        return {
            "missions": [
                {"id": int(r[0]), "title": r[1], "period_type": r[2], "event_type": r[3],
                 "target_count": int(r[4]), "xp_reward": float(r[5]), "coin_reward": float(r[6]),
                 "start_key": int(r[7]), "end_key": int(r[8]), "active": bool(r[9])}
                for r in rows
            ]
        }

    @rtr.post("/missions", status_code=201)
    def create_mission(body: MissionBody):
        p = rbac.require()
        if not p.is_admin:
            raise HTTPException(403, "فقط مدیر می‌تواند ماموریت تعریف کند")
        now = datetime.now().isoformat(timespec="seconds")
        with club_store.write_lock:
            ccon = club_store.connect()
            try:
                nid = club_store.next_id(ccon, "egm_missions", "egm_missions")
                ccon.execute(
                    "INSERT INTO egm_missions (id, title, period_type, event_type, target_count, xp_reward, coin_reward, start_key, end_key, active, created_at, kind) "
                    "VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                    [nid, body.title, body.period_type, body.event_type, body.target_count,
                     body.xp_reward, body.coin_reward, body.start_key, body.end_key, body.active, now, kind],
                )
            finally:
                ccon.close()
        return {"id": int(nid)}

    @rtr.delete("/missions/{mission_id}")
    def delete_mission(mission_id: int):
        p = rbac.require()
        if not p.is_admin:
            raise HTTPException(403, "فقط مدیر می‌تواند ماموریت را حذف کند")
        with club_store.write_lock:
            ccon = club_store.connect()
            try:
                ccon.execute("DELETE FROM egm_missions WHERE id=? AND COALESCE(kind, 'visitor')=?", [mission_id, kind])
            finally:
                ccon.close()
        return {"ok": True}

    @rtr.get("/rewards")
    def list_rewards():
        rbac.require()
        ccon = club_store.connect()
        try:
            rows = ccon.execute(
                "SELECT id, title, category, coin_cost, stock, active FROM egm_rewards "
                "WHERE COALESCE(kind, 'visitor')=? ORDER BY id",
                [kind],
            ).fetchall()
        finally:
            ccon.close()
        return {
            "rewards": [
                {"id": int(r[0]), "title": r[1], "category": r[2], "coin_cost": float(r[3]),
                 "stock": int(r[4]), "active": bool(r[5])}
                for r in rows
            ]
        }

    @rtr.post("/rewards", status_code=201)
    def create_reward(body: RewardBody):
        p = rbac.require()
        if not p.is_admin:
            raise HTTPException(403, "فقط مدیر می‌تواند جایزه تعریف کند")
        now = datetime.now().isoformat(timespec="seconds")
        with club_store.write_lock:
            ccon = club_store.connect()
            try:
                nid = club_store.next_id(ccon, "egm_rewards", "egm_rewards")
                ccon.execute(
                    "INSERT INTO egm_rewards (id, title, category, coin_cost, stock, active, created_at, kind) "
                    "VALUES (?,?,?,?,?,?,?,?)",
                    [nid, body.title, body.category, body.coin_cost, body.stock, body.active, now, kind],
                )
            finally:
                ccon.close()
        return {"id": int(nid)}

    @rtr.delete("/rewards/{reward_id}")
    def delete_reward(reward_id: int):
        p = rbac.require()
        if not p.is_admin:
            raise HTTPException(403, "فقط مدیر می‌تواند جایزه را حذف کند")
        with club_store.write_lock:
            ccon = club_store.connect()
            try:
                ccon.execute("DELETE FROM egm_rewards WHERE id=? AND COALESCE(kind, 'visitor')=?", [reward_id, kind])
            finally:
                ccon.close()
        return {"ok": True}


_register_egm_routes(router, "visitor")
_register_egm_routes(b2b_router, "b2b")


# ---------- Admin Scorecard v3: Monthly Snapshot Freeze/Unfreeze & Visitor Overrides ----------

class SnapshotBody(BaseModel):
    plan_id: int = Field(ge=1)
    month: str = Field(pattern=r"^\d{6}$")
    reason: str = Field("", max_length=240)


class OverrideBody(BaseModel):
    core: str = Field(DEFAULT_CORE, max_length=4)
    visitor_code: str = Field(min_length=1, max_length=40)
    grade: str | None = Field(None, max_length=16)
    channel: str | None = Field(None, pattern="^(عمده|هورکا|VIP)$")
    custom_coverage_target: float | None = Field(None, gt=0)


@admin_router.post("/snapshots/freeze")
def freeze_snapshot(body: SnapshotBody):
    p = rbac.require()
    if not p.is_admin:
        raise HTTPException(403, "فقط مدیر می‌تواند ماه را قفل کند")
    plan = next((x for x in club._plans("visitor") if x["id"] == body.plan_id), None)
    if plan is None or plan.get("plan_type") != "ladder":
        raise HTTPException(404, "طرح نردبانی پیدا نشد")
    if body.month not in club_ladder_report.plan_months(plan):
        raise HTTPException(400, "ماه خارج از بازه طرح است")
    try:
        res = club_ladder_report.freeze_month(plan, body.month, p.user)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    rbac.audit(p.user, "club.snapshot.freeze", "club_plan", str(body.plan_id), {"month": body.month})
    return res


@admin_router.post("/snapshots/unfreeze")
def unfreeze_snapshot(body: SnapshotBody):
    p = rbac.require()
    if not p.is_admin:
        raise HTTPException(403, "فقط مدیر می‌تواند قفل ماه را باز کند")
    res = club_ladder_report.unfreeze_month({"id": body.plan_id}, body.month)
    rbac.audit(p.user, "club.snapshot.unfreeze", "club_plan", str(body.plan_id),
               {"month": body.month, "reason": body.reason})
    return res


@admin_router.get("/overrides")
def list_overrides(core: str = DEFAULT_CORE):
    p = rbac.require()
    if not p.is_admin:
        raise HTTPException(403, "فقط مدیر دسترسی دارد")
    if core not in CORES:
        raise HTTPException(400, "هسته نامعتبر است")
    require_kg_core(core)
    ccon = club_store.connect()
    try:
        rows = ccon.execute(
            "SELECT core, visitor_code, grade, channel, custom_coverage_target, updated_by, updated_at "
            "FROM visitor_overrides WHERE core=? ORDER BY visitor_code",
            [core],
        ).fetchall()
    finally:
        ccon.close()
    return {
        "overrides": [
            {"core": r[0], "visitor_code": r[1], "grade": r[2], "channel": r[3],
             "custom_coverage_target": r[4], "updated_by": r[5], "updated_at": r[6]}
            for r in rows
        ]
    }


@admin_router.put("/overrides")
def upsert_override(body: OverrideBody):
    p = rbac.require()
    if not p.is_admin:
        raise HTTPException(403, "فقط مدیر دسترسی دارد")
    if body.core not in CORES:
        raise HTTPException(400, "هسته نامعتبر است")
    require_kg_core(body.core)
    now = datetime.now().isoformat(timespec="seconds")
    with club_store.write_lock:
        ccon = club_store.connect()
        try:
            ccon.execute(
                "INSERT INTO visitor_overrides (core, visitor_code, grade, channel, custom_coverage_target, updated_by, updated_at) "
                "VALUES (?,?,?,?,?,?,?) ON CONFLICT (core, visitor_code) DO UPDATE SET "
                "grade=EXCLUDED.grade, channel=EXCLUDED.channel, custom_coverage_target=EXCLUDED.custom_coverage_target, "
                "updated_by=EXCLUDED.updated_by, updated_at=EXCLUDED.updated_at",
                [body.core, body.visitor_code, body.grade, body.channel, body.custom_coverage_target, p.user, now],
            )
        finally:
            ccon.close()
    club_ladder_report.clear_cache()
    rbac.audit(p.user, "club.visitor.override", "visitor", body.visitor_code,
               {"core": body.core, "grade": body.grade, "channel": body.channel})
    return {"ok": True}


@admin_router.delete("/overrides/{core}/{visitor_code}")
def delete_override(core: str, visitor_code: str):
    p = rbac.require()
    if not p.is_admin:
        raise HTTPException(403, "فقط مدیر دسترسی دارد")
    require_kg_core(core)
    with club_store.write_lock:
        ccon = club_store.connect()
        try:
            ccon.execute("DELETE FROM visitor_overrides WHERE core=? AND visitor_code=?", [core, visitor_code])
        finally:
            ccon.close()
    club_ladder_report.clear_cache()
    return {"ok": True}


class RedemptionStatusBody(BaseModel):
    status: Literal["fulfilled", "cancelled"]
    note: str = Field("", max_length=240)


@admin_shared_router.get("/redemptions")
@admin_router.get("/redemptions")
def list_redemptions_admin(kind: str = "visitor"):
    p = rbac.require()
    if not p.is_admin:
        raise HTTPException(403, "فقط مدیر به لیست درخواست‌های جایزه دسترسی دارد")
    if kind not in ("visitor", "b2b"):
        raise HTTPException(400, "نوع باشگاه نامعتبر است")
    ccon = club_store.connect()
    try:
        rows = ccon.execute(
            "SELECT rd.id, rd.visitor_code, COALESCE(rw.title, 'جایزه'), rd.coin_spent, rd.status, rd.created_at, rd.reward_id "
            "FROM egm_redemptions rd LEFT JOIN egm_rewards rw ON rw.id = rd.reward_id "
            "WHERE COALESCE(rd.kind, 'visitor')=? ORDER BY rd.id DESC LIMIT 200",
            [kind],
        ).fetchall()
    finally:
        ccon.close()
    return {
        "redemptions": [
            {"id": int(r[0]), "member_code": r[1], "reward_title": r[2], "coin_spent": float(r[3]),
             "status": r[4], "created_at": r[5], "reward_id": int(r[6]) if r[6] is not None else None}
            for r in rows
        ]
    }


@admin_shared_router.post("/redemptions/{rid}/status")
@admin_router.post("/redemptions/{rid}/status")
def update_redemption_status(rid: int, body: RedemptionStatusBody, kind: str = "visitor"):
    p = rbac.require()
    if not p.is_admin:
        raise HTTPException(403, "فقط مدیر می‌تواند وضعیت درخواست جایزه را تغییر دهد")
    if kind not in ("visitor", "b2b"):
        raise HTTPException(400, "نوع باشگاه نامعتبر است")
    now = datetime.now().isoformat(timespec="seconds")
    today = _today_jdate()
    with club_store.write_lock:
        ccon = club_store.connect()
        try:
            row = ccon.execute(
                "SELECT visitor_code, reward_id, coin_spent, status FROM egm_redemptions WHERE id=? AND COALESCE(kind, 'visitor')=?",
                [rid, kind],
            ).fetchone()
            if not row:
                raise HTTPException(404, "درخواست جایزه یافت نشد")
            mcode, reward_id, spent, cur_status = row[0], int(row[1]), float(row[2]), row[3]
            if cur_status != "pending":
                raise HTTPException(400, f"درخواست قبلاً در وضعیت {cur_status} نهایی شده است")
            ccon.execute("UPDATE egm_redemptions SET status=? WHERE id=?", [body.status, rid])
            if body.status == "cancelled":
                lid = club_store.next_id(ccon, "egm_ledger", "egm_ledger")
                desc = f"بازگشت سکه لغو جایزه #{rid}" + (f" ({body.note})" if body.note else "")
                ccon.execute(
                    "INSERT INTO egm_ledger (id, visitor_code, event_id, rule_id, entry_type, xp_delta, coin_delta, jdate_key, description, created_at, kind) "
                    "VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                    [lid, mcode, None, None, "refund", 0.0, spent, today, desc, now, kind],
                )
                ccon.execute("UPDATE egm_rewards SET stock = stock + 1 WHERE id=?", [reward_id])
        finally:
            ccon.close()
    rbac.audit(p.user, f"club.redemption.{body.status}", "egm_redemption", str(rid), {"kind": kind, "note": body.note})
    return {"ok": True, "id": rid, "status": body.status}
