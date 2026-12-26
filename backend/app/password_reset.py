"""Self-service email password reset with automatic login lockout recovery."""
from __future__ import annotations

import hashlib
import html
import logging
import secrets
from contextlib import closing
from datetime import datetime, timedelta

from fastapi import HTTPException

from . import auth, login_alerts, passkey, rbac

logger = logging.getLogger("sr.password_reset")

RESET_TTL_SECONDS = 30 * 60
DEFAULT_ORIGIN = "https://copadash.amadehlaziz.com"
UNIFORM_REQUEST_MESSAGE = (
    "در صورت ثبت ایمیل معتبر برای این نام کاربری، لینک بازیابی رمز عبور ارسال شد. "
    "لطفاً صندوق ایمیل (و پوشه Spam) خود را بررسی کنید."
)
EXPIRED_OR_USED_MESSAGE = "این لینک بازیابی رمز منقضی شده یا قبلاً استفاده شده است"

# Separate rate limiter from api.limiter so a user locked out by wrong passwords
# can still request a password reset email while still preventing email abuse.
_reset_limiter = auth.LoginLimiter(limit=4, lock=900, store=rbac)


def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def _render_reset_email(display_name: str, username: str, reset_url: str) -> tuple[str, str, str]:
    who = (display_name or username).strip() or username
    subject = "بازیابی رمز عبور — داشبورد نبض فروش کوپا گستر"
    plain_text = (
        f"سلام {who}،\n\n"
        f"درخواست بازیابی رمز عبور برای حساب کاربری ({username}) در داشبورد نبض فروش کوپا گستر ثبت شده است.\n"
        f"برای تعیین رمز عبور جدید، روی لینک زیر کلیک کنید (این لینک فقط ۳۰ دقیقه اعتبار دارد و یک‌بارمصرف است):\n\n"
        f"{reset_url}\n\n"
        f"اگر شما این درخواست را ثبت نکرده‌اید، این ایمیل را نادیده بگیرید؛ رمز عبور فعلی شما تغییری نخواهد کرد.\n"
        f"با احترام،\nداشبورد مدیریت فروش کوپا گستر"
    )
    safe_who = html.escape(who)
    safe_user = html.escape(username)
    safe_url = html.escape(reset_url, quote=True)
    font = login_alerts.EMAIL_FONT_FAMILY
    html_body = f"""<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head><meta charset="utf-8" /><style>body,div,h2,p,a{{font-family:{font} !important;}}</style></head>
<body style="margin:0;padding:24px;background:#f4f7f6;font-family:{font};direction:rtl;text-align:right;color:#0f172a;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;font-family:{font};">
    <div style="height:5px;background:linear-gradient(90deg,#10b981,#14b8a6,#f59e0b);"></div>
    <div style="padding:28px 24px;font-family:{font};">
      <h2 style="margin:0 0 12px 0;font-size:18px;color:#065f46;font-family:{font};">بازیابی رمز عبور — نبض فروش کوپا گستر</h2>
      <p style="margin:0 0 14px 0;font-size:14px;line-height:1.9;color:#334155;font-family:{font};">
        سلام <strong>{safe_who}</strong>،<br/>
        درخواست بازیابی رمز عبور برای حساب کاربری <code dir="ltr" style="background:#f1f5f9;padding:2px 6px;border-radius:6px;">{safe_user}</code> ثبت شد.
      </p>
      <p style="margin:0 0 22px 0;font-size:14px;line-height:1.9;color:#334155;">
        برای تعیین رمز عبور جدید و بازگشایی فوری حساب، روی دکمهٔ زیر کلیک کنید. این لینک به مدت <strong>۳۰ دقیقه</strong> معتبر و یک‌بارمصرف است:
      </p>
      <div style="text-align:center;margin:24px 0;">
        <a href="{safe_url}" style="display:inline-block;padding:12px 26px;background:#047857;color:#ffffff;text-decoration:none;border-radius:12px;font-weight:bold;font-size:14px;">
          تعیین رمز عبور جدید
        </a>
      </div>
      <p style="margin:18px 0 6px 0;font-size:12px;color:#64748b;">اگر دکمه بالا کار نکرد، نشانی زیر را در مرورگر خود کپی کنید:</p>
      <p dir="ltr" style="margin:0 0 18px 0;font-size:12px;word-break:break-all;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:10px;color:#0f172a;">
        {safe_url}
      </p>
      <p style="margin:0;font-size:12px;line-height:1.8;color:#64748b;border-top:1px solid #e2e8f0;padding-top:14px;">
        اگر شما این درخواست را ثبت نکرده‌اید، هیچ اقدامی لازم نیست و رمز عبور فعلی شما بدون تغییر باقی می‌ماند.
      </p>
    </div>
  </div>
</body>
</html>"""
    return subject, plain_text, html_body


def request_password_reset(username: str, *, ip: str = "", origin: str = "", background_tasks=None) -> dict:
    """Create a one-time password reset token and send it via email.

    Always returns a uniform response to prevent user enumeration.
    """
    limit_key = f"pwreset:{ip or 'unknown'}"
    if _reset_limiter.blocked(limit_key):
        raise HTTPException(429, "تعداد درخواست‌های بازیابی رمز زیاد است؛ لطفاً ۱۵ دقیقه دیگر دوباره تلاش کنید")
    _reset_limiter.fail(limit_key)

    uniform = {"ok": True, "message": UNIFORM_REQUEST_MESSAGE}
    clean_user = (username or "").strip()
    if not clean_user or rbac._is_env_user(clean_user):
        return uniform

    con = rbac.connect(create=False)
    if con is None:
        return uniform
    with closing(con):
        row = con.execute(
            "SELECT id, username, display_name, email, is_active FROM users WHERE LOWER(username)=LOWER(?)",
            (clean_user,),
        ).fetchone()
    if row is None or int(row["is_active"] or 0) != 1:
        return uniform

    email = (row["email"] or "").strip() if "email" in row.keys() else ""
    if not email or "@" not in email:
        return uniform

    user_id = int(row["id"])
    db_username = str(row["username"])
    display_name = str(row["display_name"] or "")
    raw_token = secrets.token_urlsafe(32)
    token_hash = _hash_token(raw_token)
    now_dt = datetime.now()
    now_s = now_dt.isoformat(timespec="seconds")
    exp_s = (now_dt + timedelta(seconds=RESET_TTL_SECONDS)).isoformat(timespec="seconds")

    token_id: int | None = None
    with rbac.write_lock, closing(rbac.connect(create=True)) as wcon:
        wcon.execute("BEGIN IMMEDIATE")
        try:
            wcon.execute(
                "UPDATE password_reset_tokens SET used_at=? WHERE user_id=? AND used_at IS NULL",
                (now_s, user_id),
            )
            cur = wcon.execute(
                "INSERT INTO password_reset_tokens(user_id, token_hash, ip, created_at, expires_at) VALUES (?,?,?,?,?)",
                (user_id, token_hash, ip or "", now_s, exp_s),
            )
            token_id = cur.lastrowid
            rbac.audit_row(
                wcon,
                db_username,
                "password.reset.request",
                "user",
                db_username,
                {"user_id": user_id, "email_masked": passkey.mask_email(email)},
                ip or "",
            )
            wcon.execute("COMMIT")
        except Exception:
            wcon.execute("ROLLBACK")
            raise

    base_origin = (origin or "").strip().rstrip("/") or DEFAULT_ORIGIN
    reset_url = f"{base_origin}/?password_reset={raw_token}"
    subject, plain_text, html_body = _render_reset_email(display_name, db_username, reset_url)

    def _deliver() -> None:
        try:
            login_alerts.send_custom_email([email], subject, plain_text, html_body)
        except Exception as exc:
            logger.warning("Failed to send password reset email for user %s: %s", db_username, exc)
            if token_id is not None:
                try:
                    with rbac.write_lock, closing(rbac.connect(create=True)) as ccon:
                        ccon.execute("BEGIN IMMEDIATE")
                        try:
                            ccon.execute(
                                "UPDATE password_reset_tokens SET used_at=? WHERE id=? AND used_at IS NULL",
                                (rbac.now_iso(), token_id),
                            )
                            ccon.execute("COMMIT")
                        except Exception:
                            ccon.execute("ROLLBACK")
                except rbac.DB_AND_OS_ERRORS:
                    pass

    if background_tasks is not None:
        background_tasks.add_task(_deliver)
    else:
        _deliver()
    return uniform


def check_reset_token(raw_token: str) -> dict:
    """Validate a reset token without consuming it."""
    tok = (raw_token or "").strip()
    if len(tok) < 16:
        raise HTTPException(410, EXPIRED_OR_USED_MESSAGE)
    th = _hash_token(tok)
    con = rbac.connect(create=False)
    if con is None:
        raise HTTPException(410, EXPIRED_OR_USED_MESSAGE)
    with closing(con):
        row = con.execute(
            "SELECT t.expires_at, t.used_at, u.username, u.display_name, u.is_active "
            "FROM password_reset_tokens t JOIN users u ON u.id = t.user_id "
            "WHERE t.token_hash=?",
            (th,),
        ).fetchone()
    now_s = rbac.now_iso()
    if (
        row is None
        or row["used_at"] is not None
        or not row["expires_at"]
        or str(row["expires_at"]) <= now_s
        or int(row["is_active"] or 0) != 1
    ):
        raise HTTPException(410, EXPIRED_OR_USED_MESSAGE)
    return {
        "valid": True,
        "username": str(row["username"]),
        "display_name": str(row["display_name"] or ""),
        "expires_at": str(row["expires_at"]),
    }


def confirm_password_reset(raw_token: str, new_password: str, *, ip: str = "") -> dict:
    """Atomically consume a reset token, update password, revoke sessions, and clear login lockout."""
    if not isinstance(new_password, str) or len(new_password) < rbac.MIN_PASSWORD:
        raise HTTPException(400, f"رمز عبور دست‌کم {rbac.MIN_PASSWORD} نویسه باشد")
    tok = (raw_token or "").strip()
    if len(tok) < 16:
        raise HTTPException(410, EXPIRED_OR_USED_MESSAGE)

    th = _hash_token(tok)
    now_s = rbac.now_iso()
    pw_hash = auth.hash_password(new_password)
    username = ""
    req_ip = ""

    with rbac.write_lock, closing(rbac.connect(create=True)) as con:
        con.execute("BEGIN IMMEDIATE")
        try:
            row = con.execute(
                "SELECT t.id, t.user_id, t.ip AS req_ip, u.username, u.is_active "
                "FROM password_reset_tokens t JOIN users u ON u.id = t.user_id "
                "WHERE t.token_hash=?",
                (th,),
            ).fetchone()
            if row is None or int(row["is_active"] or 0) != 1:
                con.execute("ROLLBACK")
                raise HTTPException(410, EXPIRED_OR_USED_MESSAGE)

            cur = con.execute(
                "UPDATE password_reset_tokens SET used_at=? WHERE id=? AND used_at IS NULL AND expires_at > ?",
                (now_s, row["id"], now_s),
            )
            if cur.rowcount != 1:
                con.execute("ROLLBACK")
                raise HTTPException(410, EXPIRED_OR_USED_MESSAGE)

            user_id = int(row["user_id"])
            username = str(row["username"])
            req_ip = str(row["req_ip"] or "")
            con.execute(
                "UPDATE users SET password_hash=?, must_change_password=0, token_version=token_version+1, updated_at=? WHERE id=?",
                (pw_hash, now_s, user_id),
            )
            con.execute("DELETE FROM sessions WHERE LOWER(username)=LOWER(?)", (username,))
            rbac.audit_row(
                con,
                username,
                "password.reset.complete",
                "user",
                username,
                {"user_id": user_id},
                ip or "",
            )
            con.execute("COMMIT")
        except HTTPException:
            raise
        except Exception:
            con.execute("ROLLBACK")
            raise

    # Clear login lockout for the user's IP(s) and IP|username pair so login succeeds immediately.
    from . import api as _api

    uname_norm = _api._audit_name(username.strip().casefold())
    for addr in {x for x in (ip, req_ip) if x}:
        _api.limiter.ok(addr)
        _api.limiter.ok(f"{addr}|{uname_norm}")

    return {
        "ok": True,
        "username": username,
        "message": "رمز عبور با موفقیت تغییر کرد. اکنون می‌توانید با رمز جدید وارد شوید.",
    }
