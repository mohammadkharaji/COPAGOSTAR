"""Club (loyalty points) tables in their own DuckDB file, `<SR_DATA_DIR>/club.duckdb`.

Kept apart from the sales database so club writes never contend with the read-only sales connection, and so the sales
extracts and sync never touch these tables. Single writer per process, guarded by `write_lock`.
"""
from __future__ import annotations

import threading

import duckdb

from . import config

write_lock = threading.RLock()   # reentrant: writers hold it and connect() takes it again for schema setup
_ready: set[str] = set()

DDL = (
    "CREATE TABLE IF NOT EXISTS plans (id INTEGER PRIMARY KEY, kind VARCHAR, name VARCHAR, core VARCHAR, "
    "start_key INTEGER, end_key INTEGER, rial_per_point DOUBLE, active BOOLEAN, created_at VARCHAR, "
    "plan_type VARCHAR, config VARCHAR)",

    # Which login belongs to which customer code (kind b2b) or visitor code (kind visitor). One code per login.
    "CREATE TABLE IF NOT EXISTS member_links(username VARCHAR PRIMARY KEY, kind VARCHAR, code VARCHAR, linked_at VARCHAR)",
    # Snapshot history written by an admin: one row per plan, code and computation time.
    "CREATE TABLE IF NOT EXISTS points (plan_id INTEGER, kind VARCHAR, code VARCHAR, name VARCHAR, "
    "sales_rial DOUBLE, points BIGINT, computed_at VARCHAR)",
    # --- Enterprise Gamification Methodology (EGM) tables ---
    "CREATE TABLE IF NOT EXISTS egm_rules (id INTEGER PRIMARY KEY, name VARCHAR, event_type VARCHAR, "
    "condition_json VARCHAR, xp_delta DOUBLE, coin_delta DOUBLE, multiplier DOUBLE, daily_cap DOUBLE, "
    "anti_fraud_json VARCHAR, active BOOLEAN, created_at VARCHAR)",
    "CREATE TABLE IF NOT EXISTS egm_events (event_id VARCHAR PRIMARY KEY, visitor_code VARCHAR, "
    "event_type VARCHAR, jdate_key INTEGER, payload_json VARCHAR, status VARCHAR, reject_reason VARCHAR, "
    "created_at VARCHAR)",
    "CREATE TABLE IF NOT EXISTS egm_ledger (id INTEGER PRIMARY KEY, visitor_code VARCHAR, event_id VARCHAR, "
    "rule_id INTEGER, entry_type VARCHAR, xp_delta DOUBLE, coin_delta DOUBLE, jdate_key INTEGER, "
    "description VARCHAR, created_at VARCHAR)",
    "CREATE TABLE IF NOT EXISTS egm_tiers (id INTEGER PRIMARY KEY, tier_key VARCHAR UNIQUE, label VARCHAR, "
    "min_xp DOUBLE, coin_multiplier DOUBLE, sort_order INTEGER)",
    "CREATE TABLE IF NOT EXISTS egm_missions (id INTEGER PRIMARY KEY, title VARCHAR, period_type VARCHAR, "
    "event_type VARCHAR, target_count INTEGER, xp_reward DOUBLE, coin_reward DOUBLE, start_key INTEGER, "
    "end_key INTEGER, active BOOLEAN, created_at VARCHAR)",
    "CREATE TABLE IF NOT EXISTS egm_rewards (id INTEGER PRIMARY KEY, title VARCHAR, category VARCHAR, "
    "coin_cost DOUBLE, stock INTEGER, active BOOLEAN, created_at VARCHAR)",
    "CREATE TABLE IF NOT EXISTS egm_redemptions (id INTEGER PRIMARY KEY, visitor_code VARCHAR, "
    "reward_id INTEGER, coin_spent DOUBLE, status VARCHAR, created_at VARCHAR)",
)


def _migrate(con: duckdb.DuckDBPyConnection) -> None:
    """Additive columns for files created before a field existed; existing rows keep working. DuckDB's PRAGMA can report
    the pre-DDL schema inside one connection, so a duplicate-column error means the column is already there."""
    for col, typ in (("target_points", "BIGINT"), ("tier_points", "VARCHAR"), ("rules", "VARCHAR"),
                     ("plan_type", "VARCHAR"), ("config", "VARCHAR")):
        try:
            con.execute(f"ALTER TABLE plans ADD COLUMN {col} {typ}")
        except duckdb.CatalogException:
            pass
    try:
        con.execute("ALTER TABLE plans ALTER COLUMN tier_points TYPE VARCHAR")
    except duckdb.CatalogException:
        pass
    _seed_egm_defaults(con)


def _seed_egm_defaults(con: duckdb.DuckDBPyConnection) -> None:
    """Seed initial EGM tiers, rules, missions, and rewards once when tables are empty."""
    from datetime import datetime
    now = datetime.now().isoformat(timespec="seconds")
    if con.execute("SELECT COUNT(*) FROM egm_tiers").fetchone()[0] == 0:
        tiers = [
            (1, "bronze", "برنزی", 0.0, 1.0, 1),
            (2, "silver", "نقره‌ای", 500.0, 1.1, 2),
            (3, "gold", "طلایی", 1500.0, 1.25, 3),
            (4, "diamond", "الماس", 3500.0, 1.5, 4),
        ]
        con.executemany("INSERT INTO egm_tiers VALUES (?,?,?,?,?,?)", tiers)
    if con.execute("SELECT COUNT(*) FROM egm_rules").fetchone()[0] == 0:
        rules = [
            (1, "ثبت فاکتور فروش عادی", "invoice_sale", '{"min_rial": 1000000}', 10.0, 5.0, 1.0, 200.0, '{"dedupe_key": "invoice_code"}', True, now),
            (2, "فروش کالای استراتژیک (ضریب ۲x)", "strategic_product", '{"min_cartons": 1}', 15.0, 8.0, 2.0, 300.0, '{"dedupe_key": "invoice_code"}', True, now),
            (3, "جذب مشتری جدید", "new_customer", '{}', 50.0, 25.0, 1.0, 500.0, '{}', True, now),
            (4, "جریمه مرجوعی فاکتور", "invoice_return", '{}', -10.0, -5.0, 1.0, None, '{}', True, now),
            (5, "ثبت ویزیت با لوکیشن تاییدشده", "visit_checkin", '{}', 10.0, 5.0, 1.0, 200.0, '{"min_duration_sec": 120, "max_gps_distance_m": 250}', True, now),
        ]
        con.executemany("INSERT INTO egm_rules VALUES (?,?,?,?,?,?,?,?,?,?,?)", rules)
    if con.execute("SELECT COUNT(*) FROM egm_missions").fetchone()[0] == 0:
        missions = [
            (1, "جذب ۵ مشتری جدید در ماه", "monthly", "new_customer", 5, 250.0, 150.0, 14050101, 14051230, True, now),
            (2, "ثبت ۳۰ فاکتور موفق", "monthly", "invoice_sale", 30, 200.0, 100.0, 14050101, 14051230, True, now),
        ]
        con.executemany("INSERT INTO egm_missions VALUES (?,?,?,?,?,?,?,?,?,?,?)", missions)
    if con.execute("SELECT COUNT(*) FROM egm_rewards").fetchone()[0] == 0:
        rewards = [
            (1, "پورسانت تشویقی نقدی (۵ میلیون ریال)", "cash_bonus", 300.0, 50, True, now),
            (2, "بن خرید رفاهی", "voucher", 200.0, 100, True, now),
            (3, "یک روز مرخصی تشویقی", "time_off", 450.0, 20, True, now),
        ]
        con.executemany("INSERT INTO egm_rewards VALUES (?,?,?,?,?,?,?)", rewards)


def path():
    return config.DATA_DIR / "club.duckdb"


def connect() -> duckdb.DuckDBPyConnection:
    db_path = path()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    key = str(db_path)
    if key in _ready and db_path.exists():
        return duckdb.connect(key)
    # Schema setup writes, so two concurrent requests on a fresh file race in DuckDB ("write-write conflict on
    # alter"); serialize it. Writers already take write_lock, so this only nests harmlessly inside them.
    with write_lock:
        con = duckdb.connect(key)
        if key not in _ready:
            for stmt in DDL:
                con.execute(stmt)
            _migrate(con)
            _ready.add(key)
    return con
