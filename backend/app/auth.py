"""Login for the dashboard: scrypt-hashed password, HMAC-signed session cookie, brute-force lockout.

Credentials of the superadmin come from the environment (never from the repository); other users live in app.rbac:
  SR_AUTH_USER       login name (default: admin)
  SR_AUTH_PASS_HASH  output of `python -m app.auth hash`
  SR_AUTH_SECRET     random string, >= 32 chars, signs session cookies
If the hash or secret is missing, nothing can log in (fail closed).
"""
from __future__ import annotations

import base64
import getpass
import hashlib
import hmac
import os
import secrets
import sys
import time

COOKIE = "sr_session"
SESSION_SECONDS = 12 * 3600
SCRYPT_N, SCRYPT_R, SCRYPT_P = 2**15, 8, 3
MIN_SECRET = 32


def _b64(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def _unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def _scrypt(password: str, salt: bytes, n: int, r: int, p: int) -> bytes:
    # hashlib's default maxmem is 32 MiB, which N=2**15, r=8 would exceed; allow twice the memory the parameters need.
    return hashlib.scrypt(password.encode(), salt=salt, n=n, r=r, p=p, dklen=32, maxmem=2 * 128 * n * r + (1 << 20))


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = _scrypt(password, salt, SCRYPT_N, SCRYPT_R, SCRYPT_P)
    return f"scrypt:{SCRYPT_N}:{SCRYPT_R}:{SCRYPT_P}:{_b64(salt)}:{_b64(digest)}"


def needs_rehash(stored: str) -> bool:
    """True when a stored hash was made with weaker scrypt parameters than the current ones."""
    try:
        _, n, r, p, _, _ = stored.split(":")
        return (int(n), int(r), int(p)) < (SCRYPT_N, SCRYPT_R, SCRYPT_P)
    except ValueError:
        return False


def verify_password(password: str, stored: str) -> bool:
    try:
        scheme, n, r, p, salt, want = stored.split(":")
        if scheme != "scrypt":
            return False
        got = _scrypt(password, _unb64(salt), int(n), int(r), int(p))
        return hmac.compare_digest(got, _unb64(want))
    except (ValueError, TypeError):
        return False


def username() -> str:
    return os.environ.get("SR_AUTH_USER", "admin")


def pass_hash() -> str:
    return os.environ.get("SR_AUTH_PASS_HASH", "")


def secret() -> str:
    return os.environ.get("SR_AUTH_SECRET", "")


def configured() -> bool:
    return bool(pass_hash()) and len(secret()) >= MIN_SECRET


def check_login(user: str, password: str) -> bool:
    """Always runs the password hash so timing does not reveal whether the user name was right."""
    stored = pass_hash() or hash_password("")
    password_ok = verify_password(password, stored)
    user_ok = hmac.compare_digest(user.encode(), username().encode())
    return configured() and user_ok and password_ok


def _sign(payload: str) -> str:
    return _b64(hmac.new(secret().encode(), payload.encode(), hashlib.sha256).digest())


def make_token(user: str, now: float | None = None, version: int | None = None, sid: str = "") -> str:
    """Session token `user|exp|version|sid`. `version` ends a database user's sessions after a password reset or
    deactivation; `sid` names the row in app.rbac's sessions table, which is what the admin can revoke. Widget
    credentials reuse the token without a session row and leave `sid` empty."""
    parts = [user, str(int((now or time.time()) + SESSION_SECONDS)),
             "" if version is None else str(version), sid]
    payload = _b64("|".join(parts).encode())
    return f"{payload}.{_sign(payload)}"


def verify_signed(token: str | None, now: float | None = None) -> tuple[str, int | None, str] | None:
    """(user, version, sid) of a correctly signed, unexpired token, whoever the user is; None otherwise.
    Whether the user and the session still exist is for the caller (app.rbac) to decide."""
    if not token or not configured() or token.count(".") != 1:
        return None
    payload, sig = token.split(".")
    if not hmac.compare_digest(sig.encode(), _sign(payload).encode()):
        return None
    try:
        parts = _unb64(payload).decode().split("|")
        if len(parts) != 4 or int(parts[1]) < (now or time.time()):
            return None
        return parts[0], (int(parts[2]) if parts[2] else None), parts[3]
    except (ValueError, UnicodeDecodeError):
        return None


def device_of(
    user_agent: str | None,
    ch_platform: str | None = None,
    ch_mobile: str | None = None,
) -> str:
    """Coarse device label for the session list and the audit log, from Client Hints and browser User-Agent."""
    ua = (user_agent or "").lower()
    plat = (ch_platform or "").strip().strip('"').strip("'").lower()
    if plat:
        if "android" in plat:
            return "اندروید"
        if "ios" in plat:
            return "آیپد" if "ipad" in ua else "آیفون"
        if "windows" in plat:
            return "ویندوز"
        if "mac" in plat:
            return "مک"
        if "chrome os" in plat or "chromeos" in plat:
            return "کروم‌بوک"
        if "linux" in plat:
            # Chrome on Android in "Desktop site" mode sends X11; Linux UA with Sec-CH-UA-Mobile: ?1
            if (ch_mobile or "").strip() == "?1" or "android" in ua:
                return "اندروید"
            return "لینوکس"
    for needle, label in (("ipad", "آیپد"), ("iphone", "آیفون"), ("android", "اندروید"), ("tablet", "تبلت"),
                          ("windows", "ویندوز"), ("macintosh", "مک"), ("mac os", "مک"), ("linux", "لینوکس")):
        if needle in ua:
            return label
    return "نامشخص" if not ua else "مرورگر"


def verify_token(token: str | None, now: float | None = None) -> str | None:
    """The env superadmin's user name if the token is a valid env-user token, else None."""
    got = verify_signed(token, now)
    if got is None or got[1] is not None:
        return None
    return got[0] if hmac.compare_digest(got[0].encode(), username().encode()) else None


class LoginLimiter:
    """Blocks a key for `lock` seconds after `limit` failed logins within that window. Storage is capped.
    When `store` (e.g. app.rbac) is provided, failure timestamps persist in SQLite across restarts (ADR-08)."""

    MAX_KEYS = 50_000

    def __init__(self, limit: int = 5, lock: int = 900, store=None):
        self.limit, self.lock, self.store = limit, lock, store
        self.failures: dict[str, list[float]] = {}

    def _recent(self, key: str, now: float) -> list[float]:
        if self.store is not None:
            from contextlib import closing
            import json
            con = self.store.connect(create=False)
            if con is None:
                return []
            with closing(con):
                row = con.execute("SELECT attempts FROM login_failures WHERE key=?", (key,)).fetchone()
                return [t for t in (json.loads(row["attempts"]) if row else []) if now - t < self.lock]
        recent = [t for t in self.failures.get(key, []) if now - t < self.lock]
        if recent:
            self.failures[key] = recent
        else:
            self.failures.pop(key, None)
        return recent

    def _prune(self, now: float, con=None) -> None:
        if self.store is not None and con is not None:
            con.execute("DELETE FROM login_failures WHERE updated_at < ?", (now - self.lock,))
            count = con.execute("SELECT COUNT(*) FROM login_failures").fetchone()[0]
            if count > self.MAX_KEYS:
                con.execute("DELETE FROM login_failures WHERE key IN "
                            "(SELECT key FROM login_failures ORDER BY updated_at ASC LIMIT ?)",
                            (self.MAX_KEYS // 10,))
            return
        if len(self.failures) <= self.MAX_KEYS:
            return
        for k in [k for k, v in self.failures.items() if all(now - t >= self.lock for t in v)]:
            del self.failures[k]
        if len(self.failures) > self.MAX_KEYS:   # still full of live keys: drop the oldest tenth in one pass
            for k in list(self.failures)[: self.MAX_KEYS // 10]:
                del self.failures[k]

    def blocked(self, key: str, now: float | None = None) -> bool:
        return len(self._recent(key, now or time.time())) >= self.limit

    def fail(self, key: str, now: float | None = None) -> None:
        now = now or time.time()
        if self.store is not None:
            from contextlib import closing
            import json
            with self.store.write_lock, closing(self.store.connect(create=True)) as con:
                con.execute("BEGIN IMMEDIATE")
                try:
                    row = con.execute("SELECT attempts FROM login_failures WHERE key=?", (key,)).fetchone()
                    recent = [t for t in (json.loads(row["attempts"]) if row else []) if now - t < self.lock]
                    recent.append(now)
                    con.execute(
                        "INSERT INTO login_failures(key, attempts, updated_at) VALUES (?,?,?) "
                        "ON CONFLICT (key) DO UPDATE SET attempts=EXCLUDED.attempts, updated_at=EXCLUDED.updated_at",
                        (key, json.dumps(recent), now),
                    )
                    self._prune(now, con=con)
                    con.execute("COMMIT")
                except Exception:
                    con.execute("ROLLBACK")
                    raise
            return
        recent = self._recent(key, now)
        recent.append(now)
        self.failures[key] = recent
        self._prune(now)

    def ok(self, key: str) -> None:
        if self.store is not None:
            from contextlib import closing
            con = self.store.connect(create=False)
            if con is None:
                return
            with self.store.write_lock, closing(con):
                con.execute("BEGIN IMMEDIATE")
                try:
                    con.execute("DELETE FROM login_failures WHERE key=?", (key,))
                    con.execute("COMMIT")
                except Exception:
                    con.execute("ROLLBACK")
                    raise
            return
        self.failures.pop(key, None)


if __name__ == "__main__":
    if sys.argv[1:] == ["hash"]:
        pw = sys.stdin.readline().rstrip("\n") if not sys.stdin.isatty() else getpass.getpass("Password: ")
        if not pw:
            sys.exit("empty password")
        print(hash_password(pw))
    elif sys.argv[1:] == ["secret"]:
        print(secrets.token_hex(32))
    else:
        sys.exit("usage: python -m app.auth hash|secret")
