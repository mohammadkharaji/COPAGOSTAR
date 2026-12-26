"""Admin login notifications: sensitivity rules, audit_log alert feed, and async SMTP mailer."""
from __future__ import annotations

import html
import json
import logging
import os
import re
import smtplib
import ssl
import subprocess
import tempfile
import time
from contextlib import closing
from datetime import datetime
from email.message import EmailMessage
from pathlib import Path
from typing import Any
from xml.sax.saxutils import escape as xml_escape

from . import config as app_config
from . import rbac

logger = logging.getLogger("sr.login_alerts")

CONFIG_FILE: Path | None = None
STATE_FILE: Path | None = None

PRIVILEGED_ROLES = frozenset({"مدیرعامل", "معاونت فروش", "مدیر سامانه"})
ALERT_ACTIONS = ("login", "login.blocked", "login.locked", "passkey.otp.request")

_EMAIL_RE = re.compile(r"^[^@\s\r\n]+@[^@\s\r\n]+\.[^@\s\r\n]+$")
_VALID_MODES = frozenset({"all", "sensitive"})
_VALID_SECURITY = frozenset({"starttls", "ssl", "none"})
_VALID_TRANSPORTS = frozenset({"smtp", "exchange_ews"})

EMAIL_FONT_FAMILY = "'B Koodak', 'BKoodak', Tahoma, Arial, sans-serif"

REASON_LABELS: dict[str, str] = {
    "admin_login": "ورود حساب ادمین / سطح بالا",
    "new_device": "دستگاه جدید",
    "new_ip": "IP جدید",
    "login_blocked": "ورود مسدودشده",
    "login_locked": "قفل‌شدن پس از تلاش ناموفق",
    "passkey_otp_request": "درخواست اضطراری OTP / تأیید ورود",
}

ACTION_LABELS: dict[str, str] = {
    "login": "ورود موفق",
    "login.blocked": "ورود مسدودشده",
    "login.locked": "قفل حساب (تلاش ناموفق)",
    "passkey.otp.request": "درخواست ورود اضطراری (OTP)",
}

SEVERITY_LABELS: dict[str, str] = {
    "high": "هشدار امنیتی بالا",
    "warn": "هشدار متوسط",
    "info": "اطلاع‌رسانی عادی",
}


def _config_path() -> Path:
    return CONFIG_FILE if CONFIG_FILE is not None else app_config.DATA_DIR / "login_alerts_config.json"


def _state_path() -> Path:
    return STATE_FILE if STATE_FILE is not None else app_config.DATA_DIR / "login_alerts_state.json"


def _read_json(path: Path) -> dict[str, Any]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def _write_json(path: Path, data: dict[str, Any], restrict: bool = False) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp, path)
    if restrict and os.name != "nt":
        try:
            os.chmod(path, 0o600)
        except OSError:
            pass


def _default_config() -> dict[str, Any]:
    return {
        "in_app_enabled": True,
        "in_app_mode": "all",
        "ignore_self_admin_in_app": False,
        "email_enabled": False,
        "email_transport": "smtp",
        "email_mode": "sensitive",
        "email_recipients": [],
        "smtp_host": "",
        "smtp_port": 587,
        "smtp_security": "starttls",
        "smtp_user": "",
        "smtp_password": "",
        "smtp_from": "",
        "notify_on_admin_login": True,
        "notify_on_new_device": True,
        "notify_on_new_ip": True,
        "notify_on_failed_lockout": True,
        "notify_on_blocked": True,
    }


def _env_str(key: str) -> str:
    return os.environ.get(key, "").strip()


def _effective_config() -> dict[str, Any]:
    """Load config from disk with environment fallbacks for SMTP settings."""
    cfg = _default_config()
    stored = _read_json(_config_path())
    for k in cfg:
        if k in stored and stored[k] is not None:
            cfg[k] = stored[k]

    if not stored.get("email_transport"):
        env_tr = _env_str("SR_EMAIL_TRANSPORT").lower()
        if env_tr in _VALID_TRANSPORTS:
            cfg["email_transport"] = env_tr
    if not cfg["smtp_host"]:
        cfg["smtp_host"] = _env_str("SR_SMTP_HOST")
    if not stored.get("smtp_port"):
        env_port = _env_str("SR_SMTP_PORT")
        if env_port.isdigit() and 1 <= int(env_port) <= 65535:
            cfg["smtp_port"] = int(env_port)
    if not stored.get("smtp_security"):
        env_sec = _env_str("SR_SMTP_SECURITY").lower()
        if env_sec in _VALID_SECURITY:
            cfg["smtp_security"] = env_sec
    if not cfg["smtp_user"]:
        cfg["smtp_user"] = _env_str("SR_SMTP_USER")
    if not cfg["smtp_password"]:
        cfg["smtp_password"] = os.environ.get("SR_SMTP_PASSWORD", "")
    if not cfg["smtp_from"]:
        cfg["smtp_from"] = _env_str("SR_SMTP_FROM") or cfg["smtp_user"]
    return cfg


def get_config() -> dict[str, Any]:
    return _effective_config()


def _validate_email(raw: str) -> str:
    email = raw.strip()
    if not email or len(email) > 254 or any(c in email for c in ("\r", "\n")) or not _EMAIL_RE.match(email):
        raise ValueError(f"نشانی ایمیل نامعتبر است: {raw}")
    return email


def _normalize_recipients(items: Any) -> list[str]:
    if not isinstance(items, list):
        raise ValueError("فهرست گیرندگان ایمیل نامعتبر است")
    seen: set[str] = set()
    out: list[str] = []
    for raw in items:
        if not isinstance(raw, str):
            continue
        for part in re.split(r"[,;\s]+", raw.strip()):
            if not part:
                continue
            email = _validate_email(part)
            key = email.casefold()
            if key not in seen:
                seen.add(key)
                out.append(email)
            if len(out) > 10:
                raise ValueError("حداکثر ۱۰ گیرنده ایمیل مجاز است")
    return out


def get_public_config() -> dict[str, Any]:
    cfg = _effective_config()
    pw = str(cfg.get("smtp_password") or "")
    has_pw = bool(pw)
    state = _read_json(_state_path())
    last_email = state.get("last_email_status") if isinstance(state.get("last_email_status"), dict) else None
    transport = cfg["email_transport"] if cfg.get("email_transport") in _VALID_TRANSPORTS else "smtp"
    if transport == "exchange_ews":
        smtp_configured = bool(
            str(cfg.get("smtp_host") or "").strip()
            and str(cfg.get("smtp_user") or "").strip()
            and has_pw
            and cfg.get("email_recipients")
        )
    else:
        smtp_configured = bool(
            str(cfg.get("smtp_host") or "").strip()
            and int(cfg.get("smtp_port") or 0) > 0
            and cfg.get("email_recipients")
        )
    return {
        "in_app_enabled": bool(cfg["in_app_enabled"]),
        "in_app_mode": cfg["in_app_mode"] if cfg["in_app_mode"] in _VALID_MODES else "all",
        "ignore_self_admin_in_app": bool(cfg["ignore_self_admin_in_app"]),
        "email_enabled": bool(cfg["email_enabled"]),
        "email_transport": transport,
        "email_mode": cfg["email_mode"] if cfg["email_mode"] in _VALID_MODES else "sensitive",
        "email_recipients": list(cfg["email_recipients"]),
        "smtp_host": str(cfg["smtp_host"] or ""),
        "smtp_port": int(cfg["smtp_port"] or 587),
        "smtp_security": cfg["smtp_security"] if cfg["smtp_security"] in _VALID_SECURITY else "starttls",
        "smtp_user": str(cfg["smtp_user"] or ""),
        "smtp_from": str(cfg["smtp_from"] or ""),
        "smtp_password_configured": has_pw,
        "smtp_password_masked": "••••" if has_pw else "",
        "smtp_configured": smtp_configured,
        "notify_on_admin_login": bool(cfg["notify_on_admin_login"]),
        "notify_on_new_device": bool(cfg["notify_on_new_device"]),
        "notify_on_new_ip": bool(cfg["notify_on_new_ip"]),
        "notify_on_failed_lockout": bool(cfg["notify_on_failed_lockout"]),
        "notify_on_blocked": bool(cfg["notify_on_blocked"]),
        "last_email_status": last_email,
    }


def update_config(patch: dict[str, Any]) -> dict[str, Any]:
    stored = _default_config()
    stored.update(_read_json(_config_path()))

    bool_keys = (
        "in_app_enabled",
        "ignore_self_admin_in_app",
        "email_enabled",
        "notify_on_admin_login",
        "notify_on_new_device",
        "notify_on_new_ip",
        "notify_on_failed_lockout",
        "notify_on_blocked",
    )
    for k in bool_keys:
        if k in patch and patch[k] is not None:
            stored[k] = bool(patch[k])

    for mode_key in ("in_app_mode", "email_mode"):
        if mode_key in patch and patch[mode_key] is not None:
            val = str(patch[mode_key]).strip().lower()
            if val not in _VALID_MODES:
                raise ValueError(f"مقدار نامعتبر برای {mode_key}")
            stored[mode_key] = val

    if "email_transport" in patch and patch["email_transport"] is not None:
        tr = str(patch["email_transport"]).strip().lower()
        if tr not in _VALID_TRANSPORTS:
            raise ValueError("روش ارسال ایمیل نامعتبر است")
        stored["email_transport"] = tr

    if "email_recipients" in patch and patch["email_recipients"] is not None:
        stored["email_recipients"] = _normalize_recipients(patch["email_recipients"])

    if "smtp_host" in patch and patch["smtp_host"] is not None:
        import ipaddress
        import socket
        host = str(patch["smtp_host"]).strip()
        if any(c in host for c in ("\r", "\n", " ", "/", "@")):
            raise ValueError("آدرس سرور SMTP نامعتبر است")
        low = host.lower().strip("[]")
        if low in ("localhost", "0.0.0.0", "::", "::1") or low.endswith(".localhost"):
            raise ValueError("آدرس سرور SMTP مجاز نیست")
        is_ip_literal = False
        try:
            ip = ipaddress.ip_address(low)
            is_ip_literal = True
            if ip.is_loopback or ip.is_link_local or ip.is_unspecified:
                raise ValueError("آدرس سرور SMTP مجاز نیست")
        except ValueError as exc:
            if "مجاز نیست" in str(exc):
                raise
        if not is_ip_literal and low:
            try:
                for _, _, _, _, sockaddr in socket.getaddrinfo(low, None, type=socket.SOCK_STREAM):
                    resolved = ipaddress.ip_address(sockaddr[0])
                    if resolved.is_loopback or resolved.is_link_local or resolved.is_unspecified:
                        raise ValueError("آدرس سرور SMTP مجاز نیست")
            except OSError:
                pass
        stored["smtp_host"] = host[:200]

    if "smtp_port" in patch and patch["smtp_port"] is not None:
        try:
            port = int(patch["smtp_port"])
        except (TypeError, ValueError) as exc:
            raise ValueError("پورت SMTP باید عدد باشد") from exc
        if not 1 <= port <= 65535:
            raise ValueError("پورت SMTP باید بین ۱ تا ۶۵۵۳۵ باشد")
        stored["smtp_port"] = port

    if "smtp_security" in patch and patch["smtp_security"] is not None:
        sec = str(patch["smtp_security"]).strip().lower()
        if sec not in _VALID_SECURITY:
            raise ValueError("نوع رمزنگاری SMTP نامعتبر است")
        stored["smtp_security"] = sec

    if "smtp_user" in patch and patch["smtp_user"] is not None:
        user = str(patch["smtp_user"]).strip()
        if any(c in user for c in ("\r", "\n")):
            raise ValueError("نام کاربری SMTP نامعتبر است")
        stored["smtp_user"] = user[:200]

    if "smtp_from" in patch and patch["smtp_from"] is not None:
        sender = str(patch["smtp_from"]).strip()
        stored["smtp_from"] = _validate_email(sender) if sender else ""

    if patch.get("clear_smtp_password"):
        stored["smtp_password"] = ""
    elif "smtp_password" in patch and isinstance(patch["smtp_password"], str) and patch["smtp_password"] != "":
        pw = patch["smtp_password"]
        if any(c in pw for c in ("\r", "\n")):
            raise ValueError("رمز عبور SMTP نامعتبر است")
        stored["smtp_password"] = pw

    _write_json(_config_path(), stored, restrict=True)
    return get_public_config()


def check_login_novelty(actor: str, ip: str, device_id: str) -> tuple[bool, bool]:
    """Return (is_new_device, is_new_ip) compared to prior successful logins for `actor`."""
    try:
        con = rbac.connect(create=False)
        if con is None:
            return False, False
        with closing(con):
            rows = con.execute(
                "SELECT ip, detail FROM audit_log WHERE actor=? AND action='login' ORDER BY id DESC LIMIT 100",
                (actor,),
            ).fetchall()
    except Exception:
        return False, False

    if not rows:
        return False, False

    known_ips = {str(r["ip"] or "").strip() for r in rows if str(r["ip"] or "").strip()}
    known_devices: set[str] = set()
    for r in rows:
        try:
            det = json.loads(r["detail"] or "{}")
            did = str(det.get("device_id") or "").strip()
            if did:
                known_devices.add(did)
        except (TypeError, ValueError):
            continue

    clean_ip = (ip or "").strip()
    clean_dev = (device_id or "").strip()
    is_new_ip = bool(clean_ip and known_ips and clean_ip not in known_ips)
    is_new_device = bool(clean_dev and known_devices and clean_dev not in known_devices)
    return is_new_device, is_new_ip


def classify_event(
    action: str,
    actor: str,
    is_admin: bool = False,
    role_name: str = "",
    is_new_device: bool = False,
    is_new_ip: bool = False,
    cfg: dict[str, Any] | None = None,
) -> tuple[str, list[str]]:
    """Compute (severity, reasons) for a login-related audit event."""
    c = cfg if cfg is not None else _effective_config()
    reasons: list[str] = []

    if action == "login.blocked":
        if c.get("notify_on_blocked", True):
            reasons.append("login_blocked")
    elif action == "login.locked":
        if c.get("notify_on_failed_lockout", True):
            reasons.append("login_locked")
    elif action == "passkey.otp.request":
        reasons.append("passkey_otp_request")
    elif action == "login":
        if (is_admin or role_name in PRIVILEGED_ROLES or actor == "admin") and c.get("notify_on_admin_login", True):
            reasons.append("admin_login")
        if is_new_device and c.get("notify_on_new_device", True):
            reasons.append("new_device")
        if is_new_ip and c.get("notify_on_new_ip", True):
            reasons.append("new_ip")

    if "login_blocked" in reasons or "login_locked" in reasons or "passkey_otp_request" in reasons:
        severity = "high"
    elif "admin_login" in reasons and ("new_device" in reasons or "new_ip" in reasons):
        severity = "high"
    elif reasons:
        severity = "warn"
    else:
        severity = "info"
    return severity, reasons


def _record_email_status(ok: bool, error: str = "", recipient_count: int = 0) -> None:
    try:
        state = _read_json(_state_path())
        state["last_email_status"] = {
            "ok": ok,
            "at": rbac.now_iso(),
            "error": error[:300] if error else "",
            "recipient_count": recipient_count,
        }
        _write_json(_state_path(), state, restrict=False)
    except Exception:
        pass


def _render_email_parts(event: dict[str, Any], is_test: bool = False) -> tuple[str, str, str]:
    actor = str(event.get("actor") or "نامشخص")
    role = str(event.get("role") or "")
    action = str(event.get("action") or "login")
    severity = str(event.get("severity") or "info")
    ip = str(event.get("ip") or "—")
    device = str(event.get("device") or "نامشخص")
    device_id = str(event.get("device_id") or "")
    ts = str(event.get("ts") or rbac.now_iso())
    reasons = [str(r) for r in (event.get("reasons") or [])]

    action_fa = ACTION_LABELS.get(action, action)
    severity_fa = SEVERITY_LABELS.get(severity, severity)
    reasons_fa = [REASON_LABELS.get(r, r) for r in reasons]

    if is_test:
        subject = "[نبض فروش کوپا گستر] ایمیل آزمایشی اعلان‌های امنیتی ورود"
    else:
        tag = "هشدار امنیتی" if severity == "high" else ("ورود حساس" if severity == "warn" else "اعلان ورود")
        subject = f"[نبض فروش] {tag}: {actor} ({device})"

    plain_lines = [
        "سامانه نبض فروش شرکت کوپا گستر",
        f"عنوان: {action_fa} ({severity_fa})",
        f"کاربر: {actor}" + (f" ({role})" if role else ""),
        f"دستگاه: {device}",
        f"نشانی IP: {ip}",
        f"زمان: {ts}",
    ]
    if device_id:
        plain_lines.append(f"شناسه دستگاه: {device_id}")
    if reasons_fa:
        plain_lines.append("دلایل حساسیت: " + "، ".join(reasons_fa))
    plain_lines.append("پنل مدیریت: https://copadash.amadehlaziz.com/#admin")

    accent = "#F43F5E" if severity == "high" else ("#F59E0B" if severity == "warn" else "#10B981")
    reasons_html = "".join(
        f'<span style="display:inline-block;margin:2px 0 2px 6px;padding:3px 10px;border-radius:999px;background:#1e293b;color:#f8fafc;font-size:12px;">{html.escape(r)}</span>'
        for r in reasons_fa
    )
    html_body = f"""<!doctype html>
<html lang="fa" dir="rtl">
<head><meta charset="utf-8" /><style>body,table,td,div,h2,a,span{{font-family:{EMAIL_FONT_FAMILY} !important;}}</style></head>
<body style="margin:0;padding:24px;background:#090C0B;font-family:{EMAIL_FONT_FAMILY};color:#e2e8f0;direction:rtl;">
  <div style="max-width:560px;margin:0 auto;background:#0F1412;border:1px solid rgba(255,255,255,0.1);border-radius:16px;overflow:hidden;font-family:{EMAIL_FONT_FAMILY};">
    <div style="height:4px;background:{accent};"></div>
    <div style="padding:20px 24px;font-family:{EMAIL_FONT_FAMILY};">
      <div style="font-size:12px;color:#94a3b8;margin-bottom:6px;font-family:{EMAIL_FONT_FAMILY};">سامانه نبض فروش کوپا گستر</div>
      <h2 style="margin:0 0 14px 0;font-size:17px;color:#ffffff;font-family:{EMAIL_FONT_FAMILY};">{html.escape(action_fa)} — {html.escape(severity_fa)}</h2>
      <table style="width:100%;border-collapse:collapse;font-size:13px;font-family:{EMAIL_FONT_FAMILY};">
        <tr><td style="padding:6px 0;color:#94a3b8;width:120px;">کاربر:</td><td style="padding:6px 0;color:#f8fafc;font-weight:bold;">{html.escape(actor)}{f' ({html.escape(role)})' if role else ''}</td></tr>
        <tr><td style="padding:6px 0;color:#94a3b8;">دستگاه:</td><td style="padding:6px 0;color:#f8fafc;">{html.escape(device)}</td></tr>
        <tr><td style="padding:6px 0;color:#94a3b8;">IP:</td><td style="padding:6px 0;color:#f8fafc;font-family:monospace;">{html.escape(ip)}</td></tr>
        <tr><td style="padding:6px 0;color:#94a3b8;">زمان:</td><td style="padding:6px 0;color:#f8fafc;font-family:monospace;">{html.escape(ts)}</td></tr>
        {f'<tr><td style="padding:6px 0;color:#94a3b8;">شناسه دستگاه:</td><td style="padding:6px 0;color:#cbd5e1;font-family:monospace;font-size:11px;">{html.escape(device_id)}</td></tr>' if device_id else ''}
      </table>
      {f'<div style="margin-top:14px;">{reasons_html}</div>' if reasons_html else ''}
      <div style="margin-top:20px;">
        <a href="https://copadash.amadehlaziz.com/#admin" style="display:inline-block;padding:9px 16px;background:#059669;color:#ffffff;text-decoration:none;border-radius:10px;font-size:13px;font-weight:bold;">بررسی در پنل مدیریت</a>
      </div>
    </div>
  </div>
</body>
</html>"""
    return subject, "\n".join(plain_lines), html_body


def _build_email_message(event: dict[str, Any], sender: str, recipients: list[str], is_test: bool = False) -> EmailMessage:
    subject, plain_text, html_body = _render_email_parts(event, is_test=is_test)
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = sender
    msg["Bcc"] = ", ".join(recipients)
    msg.set_content(plain_text, charset="utf-8")
    msg.add_alternative(html_body, subtype="html", charset="utf-8")
    return msg


def _ews_url(host: str) -> str:
    raw = (host or "").strip()
    if not raw:
        raise ValueError("نشانی سرور Exchange تنظیم نشده است")
    lower = raw.lower()
    if lower.startswith("http://"):
        raise ValueError("نشانی Exchange باید با HTTPS باشد")
    if lower.startswith("https://"):
        base = raw.rstrip("/")
        return base if lower.endswith(".asmx") else f"{base}/EWS/Exchange.asmx"
    return f"https://{raw.rstrip('/')}/EWS/Exchange.asmx"


def _build_ews_soap(subject: str, html_body: str, recipients: list[str]) -> bytes:
    bcc_xml = "".join(
        f"<t:Mailbox><t:EmailAddress>{xml_escape(r)}</t:EmailAddress></t:Mailbox>"
        for r in recipients
    )
    envelope = (
        '<?xml version="1.0" encoding="utf-8"?>'
        '<soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" '
        'xmlns:m="http://schemas.microsoft.com/exchange/services/2006/messages" '
        'xmlns:t="http://schemas.microsoft.com/exchange/services/2006/types" '
        'xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">'
        "<soap:Header>"
        '<t:RequestServerVersion Version="Exchange2013" />'
        "</soap:Header>"
        "<soap:Body>"
        '<m:CreateItem MessageDisposition="SendAndSaveCopy">'
        "<m:Items>"
        "<t:Message>"
        f"<t:Subject>{xml_escape(subject)}</t:Subject>"
        f'<t:Body BodyType="HTML">{xml_escape(html_body)}</t:Body>'
        f"<t:BccRecipients>{bcc_xml}</t:BccRecipients>"
        "</t:Message>"
        "</m:Items>"
        "</m:CreateItem>"
        "</soap:Body>"
        "</soap:Envelope>"
    )
    return envelope.encode("utf-8")


def _curl_escape(val: str) -> str:
    return val.replace("\\", "\\\\").replace('"', '\\"').replace("\r", "").replace("\n", "")


_EWS_CONNECT_TIMEOUT_SECONDS = 8
_EWS_MAX_TIME_SECONDS = 25
_EWS_SUBPROCESS_TIMEOUT_SECONDS = 30
_EWS_RETRY_DELAYS_SECONDS = (2.0, 5.0)
_TRANSIENT_CURL_EXIT_CODES = frozenset({6, 7, 28, 35, 52, 56})
_TRANSIENT_HTTP_CODES = frozenset({"429", "502", "503", "504"})

_PERMANENT_ERROR_RE = re.compile(
    r"(?:\b401\b|\b403\b|احراز هویت|نام کاربری و رمز عبور|الزامی است)",
    re.IGNORECASE,
)
_TRANSIENT_ERROR_RE = re.compile(
    r"(?:curl:\s*\((?:6|7|28|35|52|56)\)|"
    r"resolving timed out|could not resolve host|"
    r"temporary failure in name resolution|name or service not known|"
    r"connection timed out|operation timed out|timed out|"
    r"failed to connect|connection reset|connection refused|"
    r"network is unreachable|empty reply from server|"
    r"http\s*(?:429|502|503|504)\b)",
    re.IGNORECASE,
)


def is_transient_email_error(exc: Exception | str) -> bool:
    """Return True when an email delivery failure looks like a transient DNS/network error."""
    if isinstance(exc, ValueError):
        return False
    if isinstance(exc, (TimeoutError, ConnectionError, subprocess.TimeoutExpired)):
        return True
    text = str(exc or "").strip()
    if not text:
        return False
    if _PERMANENT_ERROR_RE.search(text):
        return False
    return bool(_TRANSIENT_ERROR_RE.search(text))


def _deliver_exchange_ews(cfg: dict[str, Any], recipients: list[str], subject: str, html_body: str) -> None:
    url = _ews_url(str(cfg.get("smtp_host") or ""))
    user = str(cfg.get("smtp_user") or "").strip()
    password = str(cfg.get("smtp_password") or "")
    if not user or not password:
        raise ValueError("نام کاربری و رمز عبور Exchange برای ارسال EWS الزامی است")

    soap_bytes = _build_ews_soap(subject, html_body, recipients)
    total_attempts = 1 + len(_EWS_RETRY_DELAYS_SECONDS)
    cfg_path: str | None = None
    try:
        fd, cfg_path = tempfile.mkstemp(suffix=".curlcfg")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as tf:
                tf.write(f'user = "{_curl_escape(user)}:{_curl_escape(password)}"\n')
        except Exception:
            try:
                os.close(fd)
            except OSError:
                pass
            raise

        cmd = [
            "curl",
            "--silent",
            "--show-error",
            "--connect-timeout",
            str(_EWS_CONNECT_TIMEOUT_SECONDS),
            "--max-time",
            str(_EWS_MAX_TIME_SECONDS),
            "--http1.1",
            "--ntlm",
            "-K",
            cfg_path,
            "-H",
            "Content-Type: text/xml; charset=utf-8",
            "--data-binary",
            "@-",
            "-w",
            "\n%{http_code}",
            url,
        ]

        for attempt in range(total_attempts):
            try:
                proc = subprocess.run(
                    cmd,
                    input=soap_bytes,
                    capture_output=True,
                    timeout=_EWS_SUBPROCESS_TIMEOUT_SECONDS,
                )
            except subprocess.TimeoutExpired as exc:
                if attempt < len(_EWS_RETRY_DELAYS_SECONDS):
                    delay = _EWS_RETRY_DELAYS_SECONDS[attempt]
                    logger.warning(
                        "Exchange EWS attempt %d/%d timed out; retrying in %.1fs",
                        attempt + 1,
                        total_attempts,
                        delay,
                    )
                    time.sleep(delay)
                    continue
                raise RuntimeError("تایم‌اوت در اتصال HTTPS به Exchange (timed out)") from exc

            out_text = (proc.stdout or b"").decode("utf-8", errors="replace")
            err_text = (proc.stderr or b"").decode("utf-8", errors="replace").strip()
            lines = out_text.rstrip().rsplit("\n", 1)
            body = lines[0] if len(lines) == 2 else ""
            code = lines[-1].strip() if lines else ""

            if code == "401":
                raise RuntimeError("احراز هویت Exchange ناموفق بود (401) — نام کاربری (یا DOMAIN\\user) و رمز عبور را بررسی کنید.")
            if proc.returncode != 0:
                if proc.returncode in _TRANSIENT_CURL_EXIT_CODES and attempt < len(_EWS_RETRY_DELAYS_SECONDS):
                    delay = _EWS_RETRY_DELAYS_SECONDS[attempt]
                    logger.warning(
                        "Exchange EWS attempt %d/%d failed (curl exit %d: %s); retrying in %.1fs",
                        attempt + 1,
                        total_attempts,
                        proc.returncode,
                        err_text,
                        delay,
                    )
                    time.sleep(delay)
                    continue
                raise RuntimeError(err_text or f"خطا در اتصال HTTPS به Exchange (کد خروج {proc.returncode})")
            if code != "200" or 'ResponseClass="Success"' not in body:
                if code in _TRANSIENT_HTTP_CODES and attempt < len(_EWS_RETRY_DELAYS_SECONDS):
                    delay = _EWS_RETRY_DELAYS_SECONDS[attempt]
                    logger.warning(
                        "Exchange EWS attempt %d/%d returned HTTP %s; retrying in %.1fs",
                        attempt + 1,
                        total_attempts,
                        code,
                        delay,
                    )
                    time.sleep(delay)
                    continue
                m = re.search(r"<(?:\w+:)?MessageText[^>]*>(.*?)</(?:\w+:)?MessageText>", body, re.DOTALL)
                detail = html.unescape(m.group(1).strip()) if m else f"پاسخ HTTP {code or 'نامشخص'}"
                raise RuntimeError(f"خطای Exchange EWS: {detail}")
            return
    finally:
        if cfg_path:
            try:
                os.unlink(cfg_path)
            except OSError:
                pass


def _deliver_smtp(cfg: dict[str, Any], recipients: list[str], msg: EmailMessage) -> None:
    host = str(cfg.get("smtp_host") or "").strip()
    port = int(cfg.get("smtp_port") or 587)
    sec = str(cfg.get("smtp_security") or "starttls").lower()
    user = str(cfg.get("smtp_user") or "").strip()
    password = str(cfg.get("smtp_password") or "")
    if not host:
        raise ValueError("سرور SMTP تنظیم نشده است")

    ctx = ssl.create_default_context()
    if sec == "ssl":
        with smtplib.SMTP_SSL(host, port, timeout=10, context=ctx) as server:
            if user:
                server.login(user, password)
            server.send_message(msg, to_addrs=recipients)
    else:
        with smtplib.SMTP(host, port, timeout=10) as server:
            if sec == "starttls":
                server.starttls(context=ctx)
            if user:
                server.login(user, password)
            server.send_message(msg, to_addrs=recipients)


def _send_via_configured_transport(cfg: dict[str, Any], event: dict[str, Any], recipients: list[str], is_test: bool = False) -> None:
    transport = cfg.get("email_transport") if cfg.get("email_transport") in _VALID_TRANSPORTS else "smtp"
    if transport == "exchange_ews":
        subject, _, html_body = _render_email_parts(event, is_test=is_test)
        _deliver_exchange_ews(cfg, recipients, subject, html_body)
        return
    sender = str(cfg.get("smtp_from") or cfg.get("smtp_user") or "noreply@amadehlaziz.com").strip()
    msg = _build_email_message(event, sender=sender, recipients=recipients, is_test=is_test)
    _deliver_smtp(cfg, recipients, msg)


def send_custom_email(recipients: list[str], subject: str, plain_text: str, html_body: str) -> None:
    """Deliver a custom email (e.g. 2FA OTP) via configured SMTP or Exchange EWS without requiring alert toggles."""
    clean_recipients = _normalize_recipients(recipients)
    if not clean_recipients:
        raise ValueError("گیرنده ایمیل مشخص نشده است")
    cfg = _effective_config()
    host = str(cfg.get("smtp_host") or "").strip()
    if not host:
        raise ValueError("سرور ایمیل در تنظیمات سامانه پیکربندی نشده است")
    transport = cfg.get("email_transport") if cfg.get("email_transport") in _VALID_TRANSPORTS else "smtp"
    if transport == "exchange_ews":
        _deliver_exchange_ews(cfg, clean_recipients, subject, html_body)
        return
    sender = str(cfg.get("smtp_from") or cfg.get("smtp_user") or "noreply@amadehlaziz.com").strip()
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = sender
    msg["Bcc"] = ", ".join(clean_recipients)
    msg.set_content(plain_text, charset="utf-8")
    msg.add_alternative(html_body, subtype="html", charset="utf-8")
    _deliver_smtp(cfg, clean_recipients, msg)


def maybe_send_email_alert(event: dict[str, Any]) -> None:
    """Send an email alert in a background task if enabled and matching configured sensitivity."""
    try:
        cfg = _effective_config()
        if not cfg.get("email_enabled"):
            return
        recipients = list(cfg.get("email_recipients") or [])
        if not recipients or not str(cfg.get("smtp_host") or "").strip():
            return
        if cfg.get("email_mode", "sensitive") == "sensitive" and not event.get("reasons"):
            return
        _send_via_configured_transport(cfg, event, recipients, is_test=False)
        _record_email_status(True, recipient_count=len(recipients))
    except Exception as exc:
        logger.warning("Failed to send login alert email: %s", exc)
        _record_email_status(False, error=str(exc))


def test_smtp_connection(recipient: str | None = None) -> dict[str, Any]:
    """Send a test email immediately using saved SMTP or Exchange EWS config."""
    cfg = _effective_config()
    targets = [_validate_email(recipient)] if (recipient and recipient.strip()) else list(cfg.get("email_recipients") or [])
    if not targets:
        return {"ok": False, "message": "حداقل یک ایمیل گیرنده وارد یا ذخیره کنید.", "latency_ms": 0}
    if not str(cfg.get("smtp_host") or "").strip():
        return {"ok": False, "message": "نشانی سرور ایمیل (Host) وارد نشده است.", "latency_ms": 0}

    sample_event = {
        "actor": "admin",
        "role": "مدیر سامانه",
        "action": "login",
        "severity": "warn",
        "ip": "127.0.0.1",
        "device": "آزمایش سامانه",
        "device_id": "test-email",
        "reasons": ["admin_login"],
        "ts": rbac.now_iso(),
    }
    t0 = time.monotonic()
    try:
        _send_via_configured_transport(cfg, sample_event, targets, is_test=True)
        ms = int((time.monotonic() - t0) * 1000)
        _record_email_status(True, recipient_count=len(targets))
        return {"ok": True, "message": f"ایمیل آزمایشی با موفقیت به {', '.join(targets)} ارسال شد.", "latency_ms": ms}
    except Exception as exc:
        ms = int((time.monotonic() - t0) * 1000)
        _record_email_status(False, error=str(exc))
        return {"ok": False, "message": f"خطا در ارسال ایمیل: {exc}", "latency_ms": ms}


def list_login_alerts(since_id: int = 0, limit: int = 30) -> dict[str, Any]:
    """Fetch recent login / blocked / locked events from audit_log for admin header alerts."""
    cfg = _effective_config()
    events: list[dict[str, Any]] = []
    latest_id = max(0, int(since_id))
    placeholders = ",".join("?" for _ in ALERT_ACTIONS)

    con = rbac.connect(create=False)
    if con is not None:
        with closing(con):
            if since_id > 0:
                rows = con.execute(
                    f"SELECT id, ts, actor, action, detail, ip FROM audit_log "
                    f"WHERE action IN ({placeholders}) AND id > ? ORDER BY id ASC LIMIT ?",
                    [*ALERT_ACTIONS, since_id, limit],
                ).fetchall()
                rows = list(reversed(rows))
            else:
                rows = con.execute(
                    f"SELECT id, ts, actor, action, detail, ip FROM audit_log "
                    f"WHERE action IN ({placeholders}) ORDER BY id DESC LIMIT ?",
                    [*ALERT_ACTIONS, limit],
                ).fetchall()

        for r in rows:
            rid = int(r["id"])
            if rid > latest_id:
                latest_id = rid
            try:
                det = json.loads(r["detail"] or "{}")
                if not isinstance(det, dict):
                    det = {}
            except (TypeError, ValueError):
                det = {}

            action = str(r["action"] or "")
            default_sev = "high" if action in ("login.blocked", "login.locked", "passkey.otp.request") else "info"
            severity = str(det.get("severity") or default_sev)
            reasons = det.get("reasons")
            if not isinstance(reasons, list):
                if action == "login.blocked":
                    reasons = ["login_blocked"]
                elif action == "login.locked":
                    reasons = ["login_locked"]
                elif action == "passkey.otp.request":
                    reasons = ["passkey_otp_request"]
                else:
                    reasons = []

            events.append({
                "id": rid,
                "ts": r["ts"],
                "actor": r["actor"],
                "action": action,
                "ip": r["ip"],
                "device": str(det.get("device") or ("نامشخص" if action == "login" else "—")),
                "device_id": str(det.get("device_id") or ""),
                "role": str(det.get("role") or ""),
                "severity": severity,
                "reasons": [str(x) for x in reasons],
                "detail": det,
            })

    return {
        "latest_id": latest_id,
        "events": events,
        "config": {
            "in_app_enabled": bool(cfg["in_app_enabled"]),
            "in_app_mode": cfg["in_app_mode"] if cfg["in_app_mode"] in _VALID_MODES else "all",
            "ignore_self_admin_in_app": bool(cfg["ignore_self_admin_in_app"]),
        },
    }
