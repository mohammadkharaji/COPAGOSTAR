"""Revocable, hashed-at-rest widget credentials.

A widget token is issued once per account+device, bound to that device's label, and stored only as a
SHA-256 digest. An admin can list every issued token (with the device that uses it), revoke any one,
or close issuing for an account entirely.
"""
from contextlib import closing
import hashlib
import secrets
import time

from . import auth, rbac

# Extended in place; older databases get the extra columns added on first use.
DDL = """CREATE TABLE IF NOT EXISTS widget_tokens(
    digest TEXT PRIMARY KEY, username TEXT NOT NULL, version INTEGER,
    expires_at REAL NOT NULL, created_at REAL NOT NULL, last_used_at REAL)"""
EXTRA = (
    ("device", "TEXT NOT NULL DEFAULT ''"),
    ("ip", "TEXT NOT NULL DEFAULT ''"),
    ("label", "TEXT NOT NULL DEFAULT ''"),
    ("revoked_at", "REAL"),
)

# Account-level switch: when a row exists, widget tokens cannot be issued for that username.
BLOCK_DDL = """CREATE TABLE IF NOT EXISTS widget_token_block(
    username TEXT PRIMARY KEY, blocked_by TEXT NOT NULL, blocked_at REAL NOT NULL)"""

TOKEN_TTL = 90 * 86400
_migrated: set[str] = set()


def _migrate(con):
    key = rbac.store_key()
    if key in _migrated:
        return
    con.execute(DDL)
    con.execute(BLOCK_DDL)
    have = rbac.table_columns(con, "widget_tokens")
    for name, ddl in EXTRA:
        if name not in have:
            con.execute(f"ALTER TABLE widget_tokens ADD COLUMN {name} {ddl}")
    _migrated.add(key)


def blocked(username: str) -> bool:
    with rbac.write_lock, closing(rbac.connect(create=True)) as con:
        _migrate(con)
        return con.execute("SELECT 1 FROM widget_token_block WHERE LOWER(username)=LOWER(?)", (username,)).fetchone() is not None


def issue(p, device: str = "", ip: str = "", label: str = ""):
    """Issue a new token for this account on this device, replacing the account's tokens for that device only.
    Tokens for other devices stay valid, so one phone does not silently break another."""
    token = "srw_" + secrets.token_urlsafe(32)
    now = time.time()
    with rbac.write_lock, closing(rbac.connect(create=True)) as con:
        _migrate(con)
        if con.execute("SELECT 1 FROM widget_token_block WHERE LOWER(username)=LOWER(?)", (p.user,)).fetchone():
            return {"error": "blocked"}
        con.execute("BEGIN IMMEDIATE")
        con.execute("DELETE FROM widget_tokens WHERE LOWER(username)=LOWER(?) AND (device=? OR expires_at<=?)",
                    (p.user, device, now))
        con.execute(
            "INSERT INTO widget_tokens(digest, username, version, expires_at, created_at, last_used_at, device, ip, label)"
            " VALUES(?,?,?,?,?,NULL,?,?,?)",
            (hashlib.sha256(token.encode()).hexdigest(), p.user, p.token_version, now + TOKEN_TTL, now,
             device, ip, label))
        con.commit()
    return {"token": token, "expires_at": now + TOKEN_TTL}


def revoke(username: str, device: str | None = None):
    """Revoke this account's tokens — only the one bound to `device` when given, else every device."""
    with rbac.write_lock, closing(rbac.connect(create=True)) as con:
        _migrate(con)
        if device is None:
            con.execute("DELETE FROM widget_tokens WHERE LOWER(username)=LOWER(?)", (username,))
        else:
            con.execute("DELETE FROM widget_tokens WHERE LOWER(username)=LOWER(?) AND device=?", (username, device))


def revoke_digest(digest_prefix: str, con=None) -> str | None:
    """Admin side: revoke one token by its digest prefix. Returns the username it belonged to, or None.

    `con` lets the caller pass the connection of an already-open admin transaction: taking the global write lock again
    inside one would deadlock (it is not reentrant), and a second connection would block on SQLite's own write lock."""
    def run(c):
        row = c.execute("SELECT username, digest FROM widget_tokens WHERE digest LIKE ?",
                        (digest_prefix.replace("%", "") + "%",)).fetchone()
        if row is None:
            return None
        c.execute("DELETE FROM widget_tokens WHERE digest=?", (row["digest"],))
        return row["username"]

    if con is not None:
        _migrate(con)
        return run(con)
    with rbac.write_lock, closing(rbac.connect(create=True)) as own:
        _migrate(own)
        return run(own)


def set_blocked(username: str, blocked_flag: bool, actor: str, con=None):
    """Admin switch: stop (or resume) issuing widget tokens for an account."""
    def run(c):
        if blocked_flag:
            c.execute(
                "INSERT INTO widget_token_block (username, blocked_by, blocked_at) VALUES (?,?,?) "
                "ON CONFLICT (username) DO UPDATE SET blocked_by=EXCLUDED.blocked_by, blocked_at=EXCLUDED.blocked_at",
                (username, actor, time.time()),
            )
        else:
            c.execute("DELETE FROM widget_token_block WHERE LOWER(username)=LOWER(?)", (username,))

    if con is not None:
        _migrate(con)
        return run(con)
    with rbac.write_lock, closing(rbac.connect(create=True)) as own:
        _migrate(own)
        run(own)


def is_blocked(username: str) -> bool:
    with rbac.write_lock, closing(rbac.connect(create=True)) as con:
        _migrate(con)
        return con.execute("SELECT 1 FROM widget_token_block WHERE LOWER(username)=LOWER(?)", (username,)).fetchone() is not None


def listing():
    """Admin view: every issued token, newest first. Never exposes a token — only a short digest prefix."""
    now = time.time()
    with rbac.write_lock, closing(rbac.connect(create=True)) as con:
        _migrate(con)
        rows = con.execute(
            "SELECT digest, username, device, ip, label, created_at, last_used_at, expires_at FROM widget_tokens"
            " ORDER BY created_at DESC").fetchall()
        blocks = {r[0]: {"blocked_by": r[1], "blocked_at": r[2]}
                  for r in con.execute("SELECT * FROM widget_token_block").fetchall()}
    tokens = [{
        "id": r["digest"][:12], "username": r["username"], "device": r["device"] or "نامشخص",
        "ip": r["ip"] or "", "label": r["label"] or "", "created_at": r["created_at"],
        "last_used_at": r["last_used_at"], "expires_at": r["expires_at"],
        "expired": (r["expires_at"] or 0) <= now,
    } for r in rows]
    return {"tokens": tokens,
            "blocked": [{"username": u, **v} for u, v in sorted(blocks.items())]}


def resolve(token):
    if not token or not token.startswith("srw_") or len(token) > 128:
        return None
    now = time.time()
    digest = hashlib.sha256(token.encode()).hexdigest()
    key = rbac.store_key()
    if key not in _migrated:
        with rbac.write_lock, closing(rbac.connect(create=True)) as con:
            _migrate(con)
    with closing(rbac.connect(create=True)) as con:
        row = con.execute(
            "SELECT username, version, last_used_at FROM widget_tokens WHERE digest=? AND expires_at>?",
            (digest, now),
        ).fetchone()
        if row is None:
            return None
        # Re-resolve current role, scopes, active flag and password/session version on every request.
        p = rbac.principal_for(row["username"], row["version"])
        if p is not None and (row["last_used_at"] is None or now - row["last_used_at"] >= 60):
            with rbac.write_lock:
                con.execute("UPDATE widget_tokens SET last_used_at=? WHERE digest=?", (now, digest))
        return p