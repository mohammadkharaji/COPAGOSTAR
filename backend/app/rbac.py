"""Accounts, roles and audit log (a small writable SQLite file) plus the access rules the API enforces.

The dashboard data stays in sr.duckdb (opened read-only). Accounts live apart, in `<SR_DATA_DIR>/accounts.sqlite`, which
is created on the first admin write. The environment user (SR_AUTH_USER / SR_AUTH_PASS_HASH) is always the superadmin: it
needs no row here, cannot be edited or locked out through the API, and still works if the file is missing or damaged.

A role carries `pages`, `cores`, a `scope_mode` and `is_admin`. The scope mode says which rows of the sales data the role's
users may see: `all`, only their assigned `branch`es, or only their assigned `supervisor`s. The assignment itself is stored
per user, so two users with the same role can hold different branches. A scoped user with nothing assigned sees no rows
(fail closed). Seeing every report (`all`) does not make a user an admin: `is_admin` alone grants /api/admin. The scope of
the current request travels in a ContextVar, so the shared query helpers are scoped without every function taking a user
argument.
"""
from __future__ import annotations

import hmac
import json
import logging
import re
import secrets
import sqlite3
import threading
import time
from contextlib import closing
from contextvars import ContextVar
from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path

from fastapi import HTTPException

from . import auth, config
from .config import CORES

PAGES = ("overview", "trend", "monthly", "growth", "target", "branch", "product", "profile", "pareto", "invoice",
         "customer", "visitor", "supervisor", "returns", "inactive", "health", "quantity", "potential", "customer_status", "customer_metrics", "vip_customers", "club_b2b", "club_visitor",
         "tickets", "chat", "knowledge_base")
USERNAME_RE = re.compile(r"^[A-Za-z0-9_.@-]{3,64}$")
MIN_PASSWORD = 8
SCOPE_MODES = ("all", "branch", "office", "supervisor")

# roles.branches is the legacy role-level branch list: kept only so old files migrate, never read for access any more.
SCHEMA = """
CREATE TABLE IF NOT EXISTS roles(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    description TEXT NOT NULL DEFAULT '',
    pages TEXT NOT NULL DEFAULT '[]',
    cores TEXT NOT NULL DEFAULT '[]',
    branches TEXT NOT NULL DEFAULT '[]',
    is_admin INTEGER NOT NULL DEFAULT 0,
    scope_mode TEXT NOT NULL DEFAULT 'all',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS users(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    display_name TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
    is_active INTEGER NOT NULL DEFAULT 1,
    token_version INTEGER NOT NULL DEFAULT 0,
    branches TEXT NOT NULL DEFAULT '[]',
    supervisors TEXT NOT NULL DEFAULT '[]',
    trade_supervisors TEXT NOT NULL DEFAULT '[]',
    ip_exempt INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    last_login_at TEXT);
CREATE TABLE IF NOT EXISTS audit_log(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ts TEXT NOT NULL,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    target_type TEXT NOT NULL DEFAULT '',
    target TEXT NOT NULL DEFAULT '',
    detail TEXT NOT NULL DEFAULT '{}',
    ip TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS audit_ts ON audit_log(ts);
CREATE TABLE IF NOT EXISTS sessions(
    sid TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    device TEXT NOT NULL DEFAULT '',
    ip TEXT NOT NULL DEFAULT '',
    device_id TEXT NOT NULL DEFAULT '',
    mac TEXT NOT NULL DEFAULT '',
    domain TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(username);
CREATE TABLE IF NOT EXISTS allowed_ip_ranges(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cidr TEXT NOT NULL UNIQUE,
    label TEXT NOT NULL DEFAULT '',
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS blocked_entries(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL,
    value TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    blocked_by TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    UNIQUE(kind, value));
CREATE TABLE IF NOT EXISTS tickets(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subject TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    closed_at TEXT);
CREATE TABLE IF NOT EXISTS ticket_messages(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    author TEXT NOT NULL,
    is_admin INTEGER NOT NULL DEFAULT 0,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS ticket_user ON tickets(user_id, updated_at);
CREATE TABLE IF NOT EXISTS login_failures(
    key TEXT PRIMARY KEY,
    attempts TEXT NOT NULL DEFAULT '[]',
    updated_at REAL NOT NULL);
CREATE INDEX IF NOT EXISTS login_failures_updated ON login_failures(updated_at);
CREATE TABLE IF NOT EXISTS schema_migrations(
    version INTEGER PRIMARY KEY,
    applied_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS kb_articles(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL,
    tags TEXT NOT NULL DEFAULT '[]',
    is_pinned INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 100,
    author TEXT NOT NULL DEFAULT 'system',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS kb_articles_cat ON kb_articles(category, sort_order);
"""

write_lock = threading.RLock()   # reentrant lock for SQLite check-then-write operations
_ready: set[str] = set()


def now_iso() -> str:
    return datetime.now().isoformat(timespec="seconds")


# ---------- store ----------

def accounts_path() -> Path:
    return Path(config.DATA_DIR) / "accounts.sqlite"


def _columns(con: sqlite3.Connection, table: str) -> set[str]:
    return {r[1] for r in con.execute(f"PRAGMA table_info({table})")}


def _migrate(con: sqlite3.Connection) -> None:
    """Bring an older accounts file up to date (idempotent). Before per-user scopes a role's branch list limited its users
    and an empty list meant every branch: a role with branches becomes scope `branch` and its users inherit that list; a
    role without becomes scope `all`, exactly as it behaved."""
    if "scope_mode" not in _columns(con, "roles"):
        con.execute("ALTER TABLE roles ADD COLUMN scope_mode TEXT NOT NULL DEFAULT 'all'")
        con.execute("UPDATE roles SET scope_mode='branch' WHERE branches NOT IN ('[]', '') AND is_admin=0")
        legacy = True
    else:
        legacy = False
    if "closed_at" not in _columns(con, "tickets") and _columns(con, "tickets"):
        con.execute("ALTER TABLE tickets ADD COLUMN closed_at TEXT")
    for col in ("branches", "supervisors", "offices", "trade_supervisors"):
        if col not in _columns(con, "users"):
            con.execute(f"ALTER TABLE users ADD COLUMN {col} TEXT NOT NULL DEFAULT '[]'")
    if "ip_exempt" not in _columns(con, "users"):
        con.execute("ALTER TABLE users ADD COLUMN ip_exempt INTEGER NOT NULL DEFAULT 0")
    for col in ("device_id", "mac", "domain"):
        if _columns(con, "sessions") and col not in _columns(con, "sessions"):
            con.execute(f"ALTER TABLE sessions ADD COLUMN {col} TEXT NOT NULL DEFAULT ''")
    if legacy:
        con.execute("UPDATE users SET branches=(SELECT branches FROM roles WHERE roles.id=users.role_id) "
                    "WHERE role_id IN (SELECT id FROM roles WHERE scope_mode='branch')")
    try:
        migrated_v1 = bool(con.execute("SELECT 1 FROM schema_migrations WHERE version=1").fetchone())
        if not migrated_v1:
            full_roles = ("مدیرعامل", "معاونت فروش")
            scoped_roles = ("مدیر شعبه", "سرپرست شعبه")
            scoped_pages = [p for p in PAGES if p not in ADMIN_ONLY_PAGES and p not in ("club_b2b", "club_visitor")]
            rows = con.execute("SELECT id, name, pages, is_admin FROM roles").fetchall()
            for rid, rname, p_json, is_admin in rows:
                p_list = json.loads(p_json or "[]")
                changed = False
                if ("customer" in p_list or "customer_metrics" in p_list or "inactive" in p_list or "overview" in p_list) and "customer_status" not in p_list:
                    p_list.append("customer_status")
                    changed = True
                if ("overview" in p_list or "tickets" in p_list) and "knowledge_base" not in p_list:
                    p_list.append("knowledge_base")
                    changed = True
                if ("overview" in p_list or "customer" in p_list) and "vip_customers" not in p_list and rname not in ("CustomerClub", "Sales Power Club", "VIP"):
                    p_list.append("vip_customers")
                    changed = True
                if ("visitor" in p_list or "overview" in p_list) and "supervisor" not in p_list:
                    p_list.append("supervisor")
                    changed = True
                if rname in full_roles:
                    target_pages = PAGES if is_admin else [p for p in PAGES if p not in ADMIN_ONLY_PAGES]
                    for p in target_pages:
                        if p not in p_list:
                            p_list.append(p)
                            changed = True
                elif rname in scoped_roles:
                    for p in scoped_pages:
                        if p not in p_list:
                            p_list.append(p)
                            changed = True
                if changed:
                    con.execute("UPDATE roles SET pages=?, updated_at=? WHERE id=?", (json.dumps(p_list), now_iso(), rid))
            if rows:
                vip_role_defs = (
                    ("مدیر VIP", "دسترسی کامل به پنل مشتریان VIP"),
                    ("دستیار VIP", "پایش و پیگیری مشتریان VIP در پنل VIP"),
                    ("سرپرست VIP", "پایش مشتریان VIP زیرمجموعه در پنل VIP (با محدودیت سرپرست ترید)"),
                )
                now = now_iso()
                for vname, vdesc in vip_role_defs:
                    if not con.execute("SELECT 1 FROM roles WHERE name=?", (vname,)).fetchone():
                        con.execute(
                            "INSERT INTO roles(name, description, pages, cores, scope_mode, is_admin, created_at, updated_at) "
                            "VALUES (?,?,?,?,?,0,?,?)",
                            (vname, vdesc, json.dumps(["vip_customers"]), json.dumps(list(CORES)), "all", now, now),
                        )
            con.execute("INSERT OR IGNORE INTO schema_migrations(version, applied_at) VALUES (1, ?)", (now_iso(),))
        if not con.execute("SELECT 1 FROM schema_migrations WHERE version=2").fetchone():
            admin_only = set(ADMIN_ONLY_PAGES)
            for rid, p_json in con.execute("SELECT id, pages FROM roles WHERE is_admin=0").fetchall():
                p_list = json.loads(p_json or "[]")
                filtered = [p for p in p_list if p not in admin_only]
                if filtered != p_list:
                    con.execute("UPDATE roles SET pages=?, updated_at=? WHERE id=?", (json.dumps(filtered), now_iso(), rid))
            con.execute("INSERT OR IGNORE INTO schema_migrations(version, applied_at) VALUES (2, ?)", (now_iso(),))
    except Exception:
        # a silent failure here leaves roles without new pages or skips scope backfill,
        # and ensure_store still marks the store ready — surface it, never swallow
        logging.getLogger("sr.rbac").exception("accounts.sqlite migration failed")
        raise


def ensure_store() -> Path:
    path = accounts_path()
    if str(path) not in _ready:
        path.parent.mkdir(parents=True, exist_ok=True)
        with closing(sqlite3.connect(path, timeout=10)) as con:
            con.execute("PRAGMA journal_mode=WAL")
            con.executescript(SCHEMA)   # existing tables are left as they are; _migrate upgrades their columns
            _migrate(con)
            cutoff = (datetime.now() - timedelta(days=14)).isoformat(timespec="seconds")
            con.execute("DELETE FROM audit_log WHERE ts < ?", (cutoff,))
            con.commit()
        _ready.add(str(path))
    return path


def connect(create: bool = False) -> sqlite3.Connection | None:
    """A connection with autocommit off-by-default disabled (explicit transactions), or None when reading and no store."""
    path = accounts_path()
    if not create and not path.exists():
        return None
    ensure_store()
    con = sqlite3.connect(path, timeout=10, isolation_level=None)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys=ON")
    return con


def cleanup_audit_logs(days: int = 14, con: sqlite3.Connection | None = None) -> int:
    """Removes audit log entries older than `days` (default 14-day retention policy)."""
    cutoff = (datetime.now() - timedelta(days=days)).isoformat(timespec="seconds")
    if con is not None:
        try:
            cur = con.execute("DELETE FROM audit_log WHERE ts < ?", (cutoff,))
            return cur.rowcount
        except (sqlite3.Error, OSError):
            return 0

    path = accounts_path()
    if not path.exists():
        return 0
    try:
        with write_lock, closing(sqlite3.connect(path, timeout=10)) as c:
            cur = c.execute("DELETE FROM audit_log WHERE ts < ?", (cutoff,))
            c.commit()
            return cur.rowcount
    except (sqlite3.Error, OSError):
        return 0


def audit_row(con: sqlite3.Connection, actor: str, action: str, target_type: str = "", target: str = "",
              detail: dict | None = None, ip: str = "") -> None:
    now = now_iso()
    con.execute("INSERT INTO audit_log(ts, actor, action, target_type, target, detail, ip) VALUES (?,?,?,?,?,?,?)",
                (now, actor, action, target_type, str(target), json.dumps(detail or {}, ensure_ascii=False), ip))
    # 14-day retention cleanup on audit row insertion
    cutoff = (datetime.now() - timedelta(days=14)).isoformat(timespec="seconds")
    con.execute("DELETE FROM audit_log WHERE ts < ?", (cutoff,))


def audit(actor: str, action: str, target_type: str = "", target: str = "", detail: dict | None = None,
          ip: str = "") -> None:
    """Best-effort audit entry outside an admin transaction (logins). Never raises: an audit failure must not block login."""
    try:
        with write_lock, closing(connect(create=True)) as con:
            audit_row(con, actor, action, target_type, target, detail, ip)
    except (sqlite3.Error, OSError):
        pass


def role_dict(row: sqlite3.Row) -> dict:
    # Pages retired from PAGES can still sit in old rows. Drop them here so the
    # editor never sends them back and a save is not rejected as "صفحه ناشناخته"; access already ignores them.
    stored_pages = [p for p in json.loads(row["pages"]) if p in PAGES]
    return {"id": row["id"], "name": row["name"], "description": row["description"], "pages": stored_pages,
            "cores": json.loads(row["cores"]), "scope_mode": row["scope_mode"], "is_admin": bool(row["is_admin"]),
            "created_at": row["created_at"], "updated_at": row["updated_at"]}


# ---------- principal ----------

@dataclass(frozen=True)
class Principal:
    user: str
    role: str
    is_admin: bool
    pages: tuple[str, ...]
    cores: tuple[str, ...]
    scope_mode: str = "all"               # all | branch | office | supervisor; anything else sees no rows
    branches: tuple[str, ...] = ()        # assigned branches (used when scope_mode == "branch")
    supervisors: tuple[str, ...] = ()     # assigned supervisors (used when scope_mode == "supervisor")
    offices: tuple[str, ...] = ()         # assigned offices as "branch|office" (used when scope_mode == "office")
    trade_supervisors: tuple[str, ...] = ()  # assigned trade supervisors (applied ONLY in VIP menu)
    superadmin: bool = False
    display_name: str = ""
    token_version: int | None = None      # None for the environment superadmin
    ip_exempt: bool = False

    def me(self) -> dict:
        return {"user": self.user, "display_name": self.display_name, "role": self.role, "is_admin": self.is_admin,
                "superadmin": self.superadmin, "ip_exempt": self.ip_exempt, "pages": list(self.pages), "cores": list(self.cores),
                "scope_mode": self.scope_mode, "branches": list(self.branches), "supervisors": list(self.supervisors),
                "offices": list(self.offices), "trade_supervisors": list(self.trade_supervisors),
                "all_branches": self.scope_mode == "all"}


def superadmin() -> Principal:
    return Principal(auth.username(), "superadmin", True, PAGES, tuple(CORES), "all", superadmin=True, ip_exempt=True)


def _principal(user: sqlite3.Row, role: sqlite3.Row) -> Principal:
    r = role_dict(role)
    if r["is_admin"]:
        pages, cores, mode = PAGES, tuple(CORES), "all"
    else:
        pages = tuple(p for p in PAGES if p in r["pages"] and p not in ADMIN_ONLY_PAGES)
        cores = tuple(c for c in CORES if c in r["cores"])
        mode = r["scope_mode"]
    return Principal(user["username"], r["name"], r["is_admin"], pages, cores, mode,
                     tuple(json.loads(user["branches"])), tuple(json.loads(user["supervisors"])),
                     display_name=user["display_name"], token_version=user["token_version"],
                     offices=tuple(json.loads(user["offices"])) if "offices" in user.keys() else (),
                     trade_supervisors=tuple(json.loads(user["trade_supervisors"])) if "trade_supervisors" in user.keys() else (),
                     ip_exempt=bool(user["ip_exempt"]) if "ip_exempt" in user.keys() else False)


def _is_env_user(name: str) -> bool:
    return hmac.compare_digest(name.encode(), auth.username().encode())


def _load(username: str) -> tuple[sqlite3.Row, sqlite3.Row] | None:
    try:
        con = connect()
        if con is None:
            return None
        with closing(con):
            user = con.execute("SELECT * FROM users WHERE username=?", (username,)).fetchone()
            role = user and con.execute("SELECT * FROM roles WHERE id=?", (user["role_id"],)).fetchone()
    except sqlite3.Error:
        return None
    return (user, role) if user and role else None


_dummy_hash: str | None = None


def authenticate(username: str, password: str) -> Principal | None:
    """Env user -> superadmin; otherwise an active database user. One scrypt run either way, so timing does not reveal
    which user names exist."""
    global _dummy_hash
    if _is_env_user(username):
        return superadmin() if auth.check_login(username, password) else None
    found = _load(username)
    if _dummy_hash is None:
        _dummy_hash = auth.hash_password("dummy")
    password_ok = auth.verify_password(password, found[0]["password_hash"] if found else _dummy_hash)
    if not (auth.configured() and found and password_ok and found[0]["is_active"]):
        return None
    principal = _principal(*found)
    try:
        with write_lock, closing(connect(create=True)) as con:
            con.execute("UPDATE users SET last_login_at=? WHERE id=?", (now_iso(), found[0]["id"]))
            if auth.needs_rehash(found[0]["password_hash"]):   # upgrade old scrypt parameters; sessions stay valid
                con.execute("UPDATE users SET password_hash=? WHERE id=?",
                            (auth.hash_password(password), found[0]["id"]))
    except (sqlite3.Error, OSError):
        pass
    return principal


def revoke_sessions(username: str) -> None:
    """Sign a database user out everywhere by bumping token_version. The env superadmin has no row to bump."""
    if _is_env_user(username):
        return
    try:
        with write_lock, closing(connect(create=True)) as con:
            con.execute("UPDATE users SET token_version=token_version+1 WHERE username=?", (username,))
    except (sqlite3.Error, OSError):
        pass
    end_sessions(username)


# ---------- open sessions ----------
#
# One row per browser session, deleted when it ends for any reason. Login deletes the user's other rows first, so a
# second device signs the first one out at its next request; the admin can delete a row to sign a user out at once.
# Rows untouched for a session lifetime past the token's own expiry are pruned on login (e.g. a deleted browser).

def _prune_sessions(con: sqlite3.Connection) -> None:
    cutoff = time.time() - 2 * auth.SESSION_SECONDS
    con.execute("DELETE FROM sessions WHERE created_at < ?", (datetime.fromtimestamp(cutoff).isoformat(timespec="seconds"),))


def start_session(
    user: str,
    device: str,
    ip: str,
    device_id: str = "",
    mac: str = "",
    domain: str = "",
) -> str:
    """Begin a new session for `user`, ending their other sessions, and return its id for the token."""
    sid = secrets.token_hex(16)
    try:
        with write_lock, closing(connect(create=True)) as con:
            con.execute("BEGIN IMMEDIATE")
            con.execute("DELETE FROM sessions WHERE username=?", (user,))
            _prune_sessions(con)
            con.execute(
                "INSERT INTO sessions(sid, username, device, ip, device_id, mac, domain, created_at, last_seen_at) "
                "VALUES (?,?,?,?,?,?,?,?,?)",
                (sid, user, device, ip, device_id, mac, domain, now_iso(), now_iso()),
            )
            con.commit()
    except (sqlite3.Error, OSError):
        pass
    return sid


def check_blocklist_only(ip_str: str, device_id: str = "", mac: str = "", sid: str = "") -> tuple[bool, str]:
    """Check only explicit IP/device blocklist (used pre-auth so the login page stays open)."""
    from . import network_security

    try:
        con = connect()
        if con is None:
            return True, ""
        with closing(con):
            sess_dev, sess_mac = device_id, mac
            if sid:
                row = con.execute("SELECT device_id, mac FROM sessions WHERE sid=?", (sid,)).fetchone()
                if row is not None:
                    sess_dev = sess_dev or row["device_id"]
                    sess_mac = sess_mac or row["mac"]
            return network_security.check_blocklist(con, ip_str, sess_dev, sess_mac)
    except (sqlite3.Error, OSError):
        return True, ""


def check_network_access(
    ip_str: str,
    device_id: str = "",
    mac: str = "",
    sid: str = "",
    bypass_allowlist: bool = False,
) -> tuple[bool, str]:
    """Check IP/device blocklist and (unless `bypass_allowlist`) active IP allowlist."""
    from . import network_security

    try:
        con = connect()
        if con is None:
            return True, ""
        with closing(con):
            sess_dev, sess_mac = device_id, mac
            if sid:
                row = con.execute("SELECT device_id, mac FROM sessions WHERE sid=?", (sid,)).fetchone()
                if row is not None:
                    sess_dev = sess_dev or row["device_id"]
                    sess_mac = sess_mac or row["mac"]
            return network_security.check_access(con, ip_str, sess_dev, sess_mac, bypass_allowlist=bypass_allowlist)
    except (sqlite3.Error, OSError):
        return True, ""


def touch_session(sid: str) -> bool:
    """Record activity and say whether the session is still open (fail closed on store error).

    Debounces writes to once per 60 seconds so read-heavy traffic does not contend on SQLite's write lock.
    """
    try:
        con = connect()
        if con is None:
            return False
        with closing(con):
            row = con.execute("SELECT last_seen_at FROM sessions WHERE sid=?", (sid,)).fetchone()
            if row is None:
                return False
            last_seen = row[0]
            needs_update = True
            if last_seen:
                try:
                    needs_update = (datetime.now() - datetime.fromisoformat(last_seen)).total_seconds() >= 60
                except ValueError:
                    needs_update = True
            if needs_update:
                with write_lock:
                    con.execute("UPDATE sessions SET last_seen_at=? WHERE sid=?", (now_iso(), sid))
            return True
    except (sqlite3.Error, OSError):
        return False


def end_session(sid: str) -> None:
    try:
        con = connect()
        if con is None:
            return
        with closing(con):
            con.execute("DELETE FROM sessions WHERE sid=?", (sid,))
    except (sqlite3.Error, OSError):
        pass


def end_sessions(user: str) -> None:
    try:
        con = connect()
        if con is None:
            return
        with closing(con):
            con.execute("DELETE FROM sessions WHERE username=?", (user,))
    except (sqlite3.Error, OSError):
        pass


def online_sessions() -> dict:
    """Everyone signed in right now. A device counts as online when it made a request in the last five minutes; the row
    itself lives for the whole session, so `sessions` lists every open session and `online` only the active ones."""
    try:
        con = connect()
        if con is None:
            return {"online": 0, "rows": [], "count": 0}
        with closing(con):
            rows = con.execute("SELECT * FROM sessions ORDER BY last_seen_at DESC").fetchall()
    except (sqlite3.Error, OSError):
        return {"online": 0, "rows": [], "count": 0}
    now = datetime.now()
    out = [{**dict(r), "active": (now - datetime.fromisoformat(r["last_seen_at"])).total_seconds() < 300} for r in rows]
    return {"online": sum(1 for r in out if r["active"]), "rows": out, "count": len(out)}


def principal_from_token(token: str | None) -> Principal | None:
    got = auth.verify_signed(token)
    if got is None:
        return None
    user, version, sid = got
    if not sid or not touch_session(sid):   # a revoked session, or a token without a row (widget), is not a session
        return None
    return principal_for(user, version)


def principal_for(user: str, version: int | None) -> Principal | None:
    """Resolve a name and token version to the user as they are now, with no session row (widget credentials)."""
    if _is_env_user(user):
        return superadmin() if version is None else None
    found = _load(user)
    if not found or version is None or not found[0]["is_active"] or found[0]["token_version"] != version:
        return None
    return _principal(*found)


# ---------- the current request's scope ----------

CURRENT: ContextVar[Principal | None] = ContextVar("sr_principal", default=None)


def require() -> Principal:
    p = CURRENT.get()
    if p is None:
        raise HTTPException(401, "نیاز به ورود")
    return p


def check_core(key: str) -> None:
    if key not in require().cores:
        raise HTTPException(403, "دسترسی به این هسته مجاز نیست")


def scope_clause(alias: str = "") -> tuple[str, list]:
    """` AND ...` limiting a query to the rows the user may see, on `[alias.]branch` / `[alias.]supervisor` / office.

    An office is stored as "branch|office" because the office name alone repeats across branches (every branch has a
    غرب), so matching on the pair is what keeps a Tehran-غرب manager out of another branch's غرب.

    Empty only for scope `all`. A scoped user with nothing assigned, or an unknown scope mode, gets a clause that matches
    nothing: access is never widened by missing data."""
    p = require()
    prefix = f"{alias}." if alias else ""
    if p.scope_mode == "all":
        return "", []
    if p.scope_mode == "branch":
        if p.branches:
            return f" AND {prefix}branch IN ({','.join('?' * len(p.branches))})", list(p.branches)
        return " AND 1=0", []
    if p.scope_mode == "supervisor":
        if p.supervisors:
            return f" AND {prefix}supervisor IN ({','.join('?' * len(p.supervisors))})", list(p.supervisors)
        return " AND 1=0", []
    if p.scope_mode == "office":
        pairs = [o.split("|", 1) for o in p.offices if "|" in o]
        if pairs:
            clause = " OR ".join(f"({prefix}branch=? AND {prefix}account_class=?)" for _ in pairs)
            return f" AND ({clause})", [v for pair in pairs for v in pair]
        return " AND 1=0", []
    return " AND 1=0", []


def customer_scope_clause(alias: str = "d") -> tuple[str, list]:
    """` AND ...` limiting a `dim_customer` query to branches the user may see.

    `dim_customer` carries `branch` (not `supervisor` or `account_class`), so `branch` and `office`
    (matched by branch prefix) are scoped to their branches, and any narrower/unknown mode fails closed (`1=0`)."""
    p = require()
    prefix = f"{alias}." if alias else ""
    if p.is_admin or p.scope_mode == "all":
        return "", []
    if p.scope_mode == "branch":
        if p.branches:
            return f" AND {prefix}branch IN ({','.join('?' * len(p.branches))})", list(p.branches)
        return " AND 1=0", []
    if p.scope_mode == "office":
        brs = sorted({o.split("|", 1)[0] for o in p.offices if "|" in o})
        if brs:
            return f" AND {prefix}branch IN ({','.join('?' * len(brs))})", brs
        return " AND 1=0", []
    return " AND 1=0", []


def branch_supervisor_scope_clause(alias: str = "") -> tuple[str, list]:
    """Scope clause for tables carrying `branch` & `supervisor` (no `account_class`), e.g. `fact_target`, `fact_returns`."""
    p = require()
    if p.scope_mode == "office":
        prefix = f"{alias}." if alias else ""
        brs = sorted({o.split("|", 1)[0] for o in p.offices if "|" in o})
        if brs:
            return f" AND {prefix}branch IN ({','.join('?' * len(brs))})", brs
        return " AND 1=0", []
    return scope_clause(alias)


def core_clause(col: str = "core") -> tuple[str, list]:
    """` AND col IN (...)` for queries that do not filter one core themselves."""
    cores = require().cores
    if set(cores) >= set(CORES):
        return "", []
    if not cores:
        return " AND 1=0", []
    return f" AND {col} IN ({','.join('?' * len(cores))})", [CORES[c] for c in cores]


# ---------- which page an endpoint belongs to ----------

# Open to every logged-in user: the app shell (sidebar, filter bar, data freshness, calendar, sync state). Anything about
# sales numbers in them is still limited to the user's cores and branches.
SHELL = {"/api/auth/me", "/api/auth/logout", "/api/admin/me/password", "/api/health", "/api/meta",
         "/api/calendar", "/api/sync-status", "/api/filters", "/api/bi-sync/status", "/api/mobile/widget-pulse",
         "/api/mobile/widget-token"}
# Pages only an admin role may hold. `health` reads /api/data-health, which exposes data-quality and row counts across
# the whole dataset; it is not a per-core report, so it cannot be narrowed by scope and is admin-only instead.
ADMIN_ONLY_PAGES = frozenset({"health", "chat"})
# Endpoint -> pages that may use it (several pages share some endpoints, e.g. /overview is also on the visitor page).
EXACT = {
    "/api/overview": ("overview", "visitor"), "/api/overview/bundle": ("overview",), "/api/holding/summary": ("overview",), "/api/alerts/center": ("overview",), "/api/monthly": ("monthly", "overview"), "/api/growth": ("growth", "overview"),
    "/api/trend": ("trend",), "/api/pace": ("overview",), "/api/pareto": ("pareto",), "/api/visitors": ("visitor",),
    "/api/breakdown": ("overview", "branch", "product", "profile"),
    "/api/branch-offices": ("branch", "overview"),
    "/api/invoice-bands": ("invoice",), "/api/invoice-lines": ("invoice",), "/api/invoice-compare": ("invoice",),
    "/api/quantity": ("quantity",), "/api/quantity-monthly": ("quantity",), "/api/quantity-split": ("quantity",),
    "/api/tickets": ("tickets",), "/api/chat": ("chat",), "/api/knowledge-base": ("knowledge_base",), "/api/data-health": ("health",),
    "/api/supervisor/list": ("supervisor",), "/api/supervisor/vip-list": ("vip_customers",),
}
PREFIX = (("/api/visitor", ("visitor",)), ("/api/supervisor/vip", ("vip_customers",)), ("/api/supervisor", ("supervisor",)), ("/api/customer", ("customer",)), ("/api/profile", ("profile",)),
          ("/api/returns", ("returns",)), ("/api/target", ("target",)), ("/api/inactive-customers", ("inactive",)),
          ("/api/potential-customers", ("potential",)), ("/api/customer_status", ("customer_status", "overview")),
          ("/api/analytics/customer-metrics", ("customer_metrics", "overview")),
          ("/api/analytics/rfm-customers", ("customer_metrics", "overview")),
          ("/api/analytics/product-metrics", ("product", "overview")), ("/api/vip", ("vip_customers",)), ("/api/club/b2b", ("club_b2b",)),
          ("/api/club/visitor", ("club_visitor",)), ("/api/club/me", ("club_b2b", "club_visitor")), ("/api/club/visitor/team", ("club_visitor",)),
          ("/api/tickets", ("tickets",)), ("/api/knowledge-base", ("knowledge_base",)))


def access_for(method: str, path: str) -> tuple[str, tuple[str, ...]]:
    """('shell' | 'admin' | 'pages', pages). Anything not listed is admin-only (fail closed)."""
    if path in SHELL:
        return "shell", ()
    if path == "/api/admin" or path.startswith("/api/admin/") or (path == "/api/sync" and method != "GET"):
        return "admin", ()
    if path in EXACT:
        return "pages", EXACT[path]
    for prefix, pages in PREFIX:
        if path.startswith(prefix + "/"):
            return "pages", pages
    if path in dict(PREFIX):
        return "pages", dict(PREFIX)[path]
    return "admin", ()


def allowed(p: Principal, method: str, path: str) -> bool:
    kind, pages = access_for(method, path)
    if kind == "shell":
        return True
    return p.is_admin or (kind == "pages" and any(pg in p.pages for pg in pages))

