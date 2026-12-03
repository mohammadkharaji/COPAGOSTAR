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
    "plan_type VARCHAR, config VARCHAR, role_level VARCHAR DEFAULT 'visitor')",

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
    # --- Scorecard v3: Immutable Monthly Snapshots & Visitor Grade/Channel Overrides ---
    "CREATE TABLE IF NOT EXISTS ladder_monthly_snapshots (plan_id INTEGER, month VARCHAR, visitor_code VARCHAR, "
    "visitor_name VARCHAR, branch VARCHAR, grade VARCHAR, channel VARCHAR, total_score DOUBLE, "
    "kpis_json VARCHAR, rank_national_month INTEGER, rank_grade_month INTEGER, rank_branch_month INTEGER, "
    "status VARCHAR, snapshot_rev INTEGER, frozen_at VARCHAR, frozen_by VARCHAR, data_cutoff INTEGER, "
    "PRIMARY KEY (plan_id, month, visitor_code))",
    "CREATE TABLE IF NOT EXISTS visitor_overrides (core VARCHAR, visitor_code VARCHAR, grade VARCHAR, "
    "channel VARCHAR, custom_coverage_target DOUBLE, updated_by VARCHAR, updated_at VARCHAR, "
    "PRIMARY KEY (core, visitor_code))",
    # --- Scorecard + EGM v4 tables ---
    "CREATE TABLE IF NOT EXISTS club_plans (id INTEGER PRIMARY KEY, name VARCHAR NOT NULL, "
    "core VARCHAR NOT NULL DEFAULT 'kg', role_level VARCHAR NOT NULL DEFAULT 'visitor', "
    "start_key INTEGER NOT NULL, end_key INTEGER NOT NULL, config_json VARCHAR NOT NULL, "
    "active BOOLEAN NOT NULL DEFAULT TRUE, created_by VARCHAR, created_at VARCHAR NOT NULL)",
    "CREATE TABLE IF NOT EXISTS club_rules (id INTEGER PRIMARY KEY, plan_id INTEGER, "
    "rule_type VARCHAR NOT NULL, name VARCHAR NOT NULL, rule_json VARCHAR NOT NULL, "
    "active BOOLEAN NOT NULL DEFAULT TRUE, created_at VARCHAR NOT NULL)",
    "CREATE TABLE IF NOT EXISTS club_ledger (id INTEGER PRIMARY KEY, plan_id INTEGER, "
    "core VARCHAR NOT NULL, role_level VARCHAR NOT NULL, member_code VARCHAR NOT NULL, "
    "year_month VARCHAR NOT NULL, jdate_key INTEGER NOT NULL, entry_type VARCHAR NOT NULL, "
    "ref_id VARCHAR, points_delta DOUBLE NOT NULL, description VARCHAR NOT NULL, created_at VARCHAR NOT NULL)",
    "CREATE TABLE IF NOT EXISTS club_monthly_snapshots (plan_id INTEGER NOT NULL, year_month VARCHAR NOT NULL, "
    "role_level VARCHAR NOT NULL, member_code VARCHAR NOT NULL, member_name VARCHAR, branch VARCHAR, "
    "supervisor VARCHAR, grade VARCHAR, base_score DOUBLE NOT NULL, egm_bonus_score DOUBLE NOT NULL DEFAULT 0, "
    "sprint_score DOUBLE NOT NULL DEFAULT 0, total_score DOUBLE NOT NULL, kpis_json VARCHAR NOT NULL, "
    "rank_national INTEGER, rank_grade INTEGER, rank_branch INTEGER, rank_supervisor INTEGER, "
    "payout_rial DOUBLE DEFAULT 0, status VARCHAR NOT NULL DEFAULT 'frozen', "
    "snapshot_rev INTEGER NOT NULL DEFAULT 1, frozen_by VARCHAR, frozen_at VARCHAR NOT NULL, "
    "PRIMARY KEY (plan_id, year_month, role_level, member_code))",
    "CREATE TABLE IF NOT EXISTS club_flash_sprints (id INTEGER PRIMARY KEY, core VARCHAR NOT NULL DEFAULT 'kg', "
    "role_level VARCHAR NOT NULL DEFAULT 'visitor', title VARCHAR NOT NULL, start_key INTEGER NOT NULL, "
    "end_key INTEGER NOT NULL, target_json VARCHAR NOT NULL, bonus_points DOUBLE NOT NULL, "
    "active BOOLEAN NOT NULL DEFAULT TRUE, created_at VARCHAR NOT NULL)",
    "CREATE TABLE IF NOT EXISTS club_grades (core VARCHAR NOT NULL DEFAULT 'kg', "
    "role_level VARCHAR NOT NULL DEFAULT 'visitor', member_code VARCHAR NOT NULL, grade VARCHAR NOT NULL, "
    "custom_coverage_target DOUBLE, updated_by VARCHAR, updated_at VARCHAR NOT NULL, "
    "PRIMARY KEY (core, role_level, member_code))",
    "CREATE TABLE IF NOT EXISTS club_sequences (name VARCHAR PRIMARY KEY, last_id INTEGER NOT NULL)",
)


def next_id(con: duckdb.DuckDBPyConnection, name: str, table: str | None = None) -> int:
    """Strictly monotonic ID generator backed by club_sequences so deleted plan/rule IDs are never reused."""
    con.execute("CREATE TABLE IF NOT EXISTS club_sequences (name VARCHAR PRIMARY KEY, last_id INTEGER NOT NULL)")
    cur = con.execute("SELECT last_id FROM club_sequences WHERE name=?", [name]).fetchone()
    last = int(cur[0]) if cur else 0
    if table:
        tbl_max = con.execute(f"SELECT COALESCE(MAX(id), 0) FROM {table}").fetchone()[0] or 0
        last = max(last, int(tbl_max))
    nxt = last + 1
    con.execute("INSERT OR REPLACE INTO club_sequences (name, last_id) VALUES (?, ?)", [name, nxt])
    return nxt


def _migrate(con: duckdb.DuckDBPyConnection) -> None:
    """Additive columns for files created before a field existed; existing rows keep working. DuckDB's PRAGMA can report
    the pre-DDL schema inside one connection, so a duplicate-column error means the column is already there."""
    for col, typ in (("target_points", "BIGINT"), ("tier_points", "VARCHAR"), ("rules", "VARCHAR"),
                     ("plan_type", "VARCHAR"), ("config", "VARCHAR"), ("role_level", "VARCHAR DEFAULT 'visitor'")):
        try:
            con.execute(f"ALTER TABLE plans ADD COLUMN {col} {typ}")
        except duckdb.CatalogException:
            pass
    for col, typ in (("payout", "DOUBLE DEFAULT 0"), ("role_level", "VARCHAR DEFAULT 'visitor'")):
        try:
            con.execute(f"ALTER TABLE ladder_monthly_snapshots ADD COLUMN {col} {typ}")
        except duckdb.CatalogException:
            pass
    try:
        con.execute("ALTER TABLE plans ALTER COLUMN tier_points TYPE VARCHAR")
    except duckdb.CatalogException:
        pass
    for tbl in ("egm_rules", "egm_events", "egm_ledger", "egm_tiers", "egm_missions", "egm_rewards", "egm_redemptions"):
        try:
            con.execute(f"ALTER TABLE {tbl} ADD COLUMN kind VARCHAR DEFAULT 'visitor'")
        except duckdb.CatalogException:
            pass
    _seed_egm_defaults(con)
    _seed_b2b_defaults(con)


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
        con.executemany("INSERT INTO egm_tiers (id, tier_key, label, min_xp, coin_multiplier, sort_order) VALUES (?,?,?,?,?,?)", tiers)
    if con.execute("SELECT COUNT(*) FROM egm_rules").fetchone()[0] == 0:
        rules = [
            (1, "ثبت فاکتور فروش عادی", "invoice_sale", '{"min_rial": 1000000}', 10.0, 5.0, 1.0, 200.0, '{"dedupe_key": "invoice_code"}', True, now),
            (2, "فروش کالای استراتژیک (ضریب ۲x)", "strategic_product", '{"min_cartons": 1}', 15.0, 8.0, 2.0, 300.0, '{"dedupe_key": "invoice_code"}', True, now),
            (3, "جذب مشتری جدید", "new_customer", '{}', 50.0, 25.0, 1.0, 500.0, '{}', True, now),
            (4, "جریمه مرجوعی فاکتور", "invoice_return", '{}', -10.0, -5.0, 1.0, None, '{}', True, now),
            (5, "ثبت ویزیت با لوکیشن تاییدشده", "visit_checkin", '{}', 10.0, 5.0, 1.0, 200.0, '{"min_duration_sec": 120, "max_gps_distance_m": 250}', True, now),
        ]
        con.executemany("INSERT INTO egm_rules (id, name, event_type, condition_json, xp_delta, coin_delta, multiplier, daily_cap, anti_fraud_json, active, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)", rules)
    if con.execute("SELECT COUNT(*) FROM egm_missions").fetchone()[0] == 0:
        missions = [
            (1, "جذب ۵ مشتری جدید در ماه", "monthly", "new_customer", 5, 250.0, 150.0, 14050101, 14051230, True, now),
            (2, "ثبت ۳۰ فاکتور موفق", "monthly", "invoice_sale", 30, 200.0, 100.0, 14050101, 14051230, True, now),
        ]
        con.executemany("INSERT INTO egm_missions (id, title, period_type, event_type, target_count, xp_reward, coin_reward, start_key, end_key, active, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)", missions)
    if con.execute("SELECT COUNT(*) FROM egm_rewards").fetchone()[0] == 0:
        rewards = [
            (1, "پورسانت تشویقی نقدی (۵ میلیون ریال)", "cash_bonus", 300.0, 50, True, now),
            (2, "بن خرید رفاهی", "voucher", 200.0, 100, True, now),
            (3, "یک روز مرخصی تشویقی", "time_off", 450.0, 20, True, now),
        ]
        con.executemany("INSERT INTO egm_rewards (id, title, category, coin_cost, stock, active, created_at) VALUES (?,?,?,?,?,?,?)", rewards)


def _seed_b2b_defaults(con: duckdb.DuckDBPyConnection) -> None:
    """Seed B2B Customer Club EGM tiers, rules, missions, and rewards once."""
    from datetime import datetime
    now = datetime.now().isoformat(timespec="seconds")
    if con.execute("SELECT COUNT(*) FROM egm_tiers WHERE kind='b2b'").fetchone()[0] == 0:
        nid = con.execute("SELECT COALESCE(MAX(id), 0) + 1 FROM egm_tiers").fetchone()[0]
        tiers = [
            (nid, "b2b_bronze", "برنزی", 0.0, 1.0, 1, "b2b"),
            (nid + 1, "b2b_silver", "نقره‌ای", 1000.0, 1.15, 2, "b2b"),
            (nid + 2, "b2b_gold", "طلایی", 3000.0, 1.30, 3, "b2b"),
            (nid + 3, "b2b_diamond", "الماس", 7500.0, 1.50, 4, "b2b"),
        ]
        con.executemany("INSERT INTO egm_tiers (id, tier_key, label, min_xp, coin_multiplier, sort_order, kind) VALUES (?,?,?,?,?,?,?)", tiers)
    if con.execute("SELECT COUNT(*) FROM egm_rules WHERE kind='b2b'").fetchone()[0] == 0:
        nid = con.execute("SELECT COALESCE(MAX(id), 0) + 1 FROM egm_rules").fetchone()[0]
        rules = [
            (nid, "خرید خالص فاکتور", "purchase_rial", '{"min_rial": 5000000}', 10.0, 5.0, 1.0, 500.0, '{"dedupe_key": "invoice_code"}', True, now, "b2b"),
            (nid + 1, "تنوع سبد کالا (≥۴ گروه)", "basket_diversity", '{"min_distinct_groups": 4, "min_rial": 10000000}', 25.0, 15.0, 1.5, 300.0, '{"dedupe_key": "invoice_code"}', True, now, "b2b"),
            (nid + 2, "خرید برند استراتژیک (کوپا)", "strategic_brand", '{"brand": "کوپا", "min_cartons": 5}', 15.0, 10.0, 1.5, 400.0, '{"dedupe_key": "invoice_code"}', True, now, "b2b"),
            (nid + 3, "تداوم خرید ۳ ماه متوالی", "reorder_streak", '{}', 100.0, 50.0, 1.0, 100.0, '{}', True, now, "b2b"),
            (nid + 4, "کسر امتیاز مرجوعی فاکتور", "invoice_return", '{"min_rial": 500000}', -10.0, -5.0, 1.0, None, '{}', True, now, "b2b"),
        ]
        con.executemany("INSERT INTO egm_rules (id, name, event_type, condition_json, xp_delta, coin_delta, multiplier, daily_cap, anti_fraud_json, active, created_at, kind) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", rules)
    if con.execute("SELECT COUNT(*) FROM egm_missions WHERE kind='b2b'").fetchone()[0] == 0:
        nid = con.execute("SELECT COALESCE(MAX(id), 0) + 1 FROM egm_missions").fetchone()[0]
        missions = [
            (nid, "تکمیل ۴ سفارش خرید در ماه جاری", "monthly", "purchase_rial", 4, 150.0, 80.0, 14050101, 14051230, True, now, "b2b"),
            (nid + 1, "ثبت ۳ فاکتور با تنوع ≥۴ گروه کالایی", "monthly", "basket_diversity", 3, 200.0, 120.0, 14050101, 14051230, True, now, "b2b"),
        ]
        con.executemany("INSERT INTO egm_missions (id, title, period_type, event_type, target_count, xp_reward, coin_reward, start_key, end_key, active, created_at, kind) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", missions)
    if con.execute("SELECT COUNT(*) FROM egm_rewards WHERE kind='b2b'").fetchone()[0] == 0:
        nid = con.execute("SELECT COALESCE(MAX(id), 0) + 1 FROM egm_rewards").fetchone()[0]
        rewards = [
            (nid, "تخفیف اعتباری ۳٪ روی فاکتور بعدی", "invoice_discount", 500.0, 50, True, now, "b2b"),
            (nid + 1, "کالای اشانتیون (۱ کارتن محصول منتخب)", "free_goods", 300.0, 100, True, now, "b2b"),
            (nid + 2, "اولویت ارسال و بارگیری ویژه", "priority_delivery", 150.0, 100, True, now, "b2b"),
        ]
        con.executemany("INSERT INTO egm_rewards (id, title, category, coin_cost, stock, active, created_at, kind) VALUES (?,?,?,?,?,?,?,?)", rewards)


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
