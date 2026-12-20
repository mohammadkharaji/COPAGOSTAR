"""Welcome and admin password-reset emails for dashboard users (B Koodak template)."""
from __future__ import annotations

import html
import logging
from contextlib import closing
from typing import Any

from . import login_alerts, passkey, password_policy, rbac

logger = logging.getLogger("sr.welcome_email")

DEFAULT_LOGIN_URL = "https://copadash.amadehlaziz.com/"


def normalize_login_url(origin: str | None) -> str:
    base = (origin or "").strip().rstrip("/")
    if not base:
        return DEFAULT_LOGIN_URL
    return f"{base}/"


def is_mail_configured() -> bool:
    cfg = login_alerts.get_config()
    return bool(str(cfg.get("smtp_host") or "").strip())


def _password_rules_html(font: str) -> str:
    items = "".join(
        f'<li style="margin-bottom:4px;font-family:{font};">{html.escape(rule)}</li>'
        for rule in password_policy.PASSWORD_RULES_FA
    )
    return (
        f'<div style="margin:20px 0;padding:14px 16px;background:#f0f9ff;border:1px solid #bae6fd;border-radius:12px;font-family:{font};">'
        f'<div style="font-size:13px;font-weight:bold;color:#0369a1;margin-bottom:6px;font-family:{font};">'
        f'قوانین انتخاب رمز عبور جدید (الزامی در اولین ورود)'
        f'</div>'
        f'<ul style="margin:0;padding:0 18px 0 0;font-size:13px;line-height:1.95;color:#0c4a6e;font-family:{font};">'
        f'{items}'
        f'</ul>'
        f'</div>'
    )


def render_welcome_email(
    *,
    username: str,
    password: str,
    display_name: str = "",
    role_name: str = "",
    login_url: str = DEFAULT_LOGIN_URL,
    must_change_password: bool = True,
) -> tuple[str, str, str]:
    """Build (subject, plain_text, html_body) for a new-user welcome email using B Koodak font."""
    who = (display_name or "").strip() or username
    role_clean = (role_name or "").strip()
    url = normalize_login_url(login_url)

    subject = "خوش آمدید به سامانه نبض فروش کوپا گستر — اطلاعات ورود به پنل"

    first_login_plain = (
        "توجه: رمز عبور زیر یک رمز تصادفی موقت است و به محض اولین ورود به سامانه، سیستم شما را ملزم به تغییر آن و انتخاب رمز شخصی می‌کند."
        if must_change_password
        else "توصیه می‌شود پس از اولین ورود به پنل، از بخش تنظیمات حساب کاربری، رمز عبور اولیه خود را به یک رمز شخصی و امن تغییر دهید."
    )

    plain_lines = [
        f"سلام و وقت‌به‌خیر {who} عزیز،",
        "",
        "به سامانه هوشمند مدیریت و تحلیل فروش (نبض فروش) شرکت کوپا گستر (هلدینگ آماده لذیذ) خوش آمدید.",
        "حساب کاربری شما با موفقیت در سامانه ایجاد و فعال شد. از طریق این پنل می‌توانید به گزارش‌های تحلیلی فروش، روند عملکرد، اهداف و شاخص‌های کلیدی دسترسی داشته باشید.",
        "",
        "اطلاعات ورود به سامانه:",
        f"• نشانی ورود به سایت: {url}",
        f"• نام کاربری: {username}",
        f"• رمز عبور اولیه (تصادفی): {password}",
    ]
    if role_clean:
        plain_lines.append(f"• نقش کاربری: {role_clean}")
    plain_lines.extend([
        "",
        first_login_plain,
        "",
        "قوانین انتخاب رمز عبور جدید:",
        *[f"• {rule}" for rule in password_policy.PASSWORD_RULES_FA],
        "",
        "نکات امنیتی:",
        "• لطفاً اطلاعات ورود خود را محرمانه نگه دارید و در اختیار دیگران قرار ندهید.",
        "• در صورت نیاز به راهنمایی یا بروز هرگونه مشکل در ورود، می‌توانید از طریق بخش پشتیبانی سامانه یا مدیر سامانه اقدام فرمایید.",
        "",
        "با آرزوی موفقیت،",
        "تیم فناوری اطلاعات و مدیریت فروش شرکت کوپا گستر (هلدینگ آماده لذیذ)",
    ])
    plain_text = "\n".join(plain_lines)

    safe_who = html.escape(who)
    safe_user = html.escape(username)
    safe_pass = html.escape(password)
    safe_role = html.escape(role_clean)
    safe_url = html.escape(url, quote=True)
    font = login_alerts.EMAIL_FONT_FAMILY

    role_row = (
        f'<tr>'
        f'<td style="padding:10px 12px;color:#475569;font-size:13px;border-top:1px solid #e2e8f0;width:155px;font-family:{font};">نقش کاربری:</td>'
        f'<td style="padding:10px 12px;color:#0f172a;font-size:14px;font-weight:bold;border-top:1px solid #e2e8f0;font-family:{font};">{safe_role}</td>'
        f'</tr>'
        if safe_role
        else ""
    )

    first_login_notice = (
        f'<li style="margin-bottom:4px;font-family:{font};"><strong>تغییر اجباری رمز عبور در ورود اول:</strong> رمز عبور ارسال‌شده به‌صورت تصادفی و موقت ساخته شده است؛ به محض اولین ورود به سامانه، سیستم از شما می‌خواهد رمز عبور شخصی و جدید خود را ثبت کنید.</li>'
        if must_change_password
        else f'<li style="margin-bottom:4px;font-family:{font};">توصیه می‌شود پس از اولین ورود، از بخش <strong>تنظیمات حساب کاربری</strong> رمز عبور اولیه خود را به یک رمز شخصی و امن تغییر دهید.</li>'
    )

    html_body = f"""<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  body, table, tr, td, th, div, h1, h2, h3, p, a, span, strong, li, ul, code {{
    font-family: {font} !important;
  }}
</style>
</head>
<body style="margin:0;padding:24px 12px;background:#f4f7f6;font-family:{font};direction:rtl;text-align:right;color:#0f172a;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;font-family:{font};">
    <tr>
      <td style="height:6px;background:linear-gradient(90deg,#047857,#10b981,#f59e0b);font-size:0;line-height:0;">&nbsp;</td>
    </tr>
    <tr>
      <td style="padding:26px 28px 18px 28px;background:#f8fafc;border-bottom:1px solid #e2e8f0;font-family:{font};">
        <div style="font-size:12px;color:#047857;font-weight:bold;margin-bottom:6px;font-family:{font};">
          شرکت کوپا گستر (هلدینگ آماده لذیذ)
        </div>
        <h1 style="margin:0;font-size:20px;line-height:1.6;color:#0f172a;font-family:{font};">
          خوش آمدید به سامانه نبض فروش
        </h1>
      </td>
    </tr>
    <tr>
      <td style="padding:26px 28px;font-family:{font};">
        <p style="margin:0 0 14px 0;font-size:15px;line-height:2;color:#0f172a;font-family:{font};">
          سلام و وقت‌به‌خیر <strong>{safe_who}</strong> عزیز،
        </p>
        <p style="margin:0 0 18px 0;font-size:14px;line-height:2;color:#334155;font-family:{font};">
          به <strong>سامانه هوشمند مدیریت و تحلیل فروش (نبض فروش) کوپا گستر</strong> خوش آمدید.
          حساب کاربری شما با موفقیت در پنل ایجاد و فعال شده است. از این پس می‌توانید به گزارش‌های تحلیلی فروش،
          روند عملکرد، اهداف ماهانه و شاخص‌های کلیدی مدیریتی به‌صورت یکپارچه و لحظه‌ای دسترسی داشته باشید.
        </p>

        <div style="margin:20px 0;background:#f8fafc;border:1px solid #cbd5e1;border-radius:12px;overflow:hidden;font-family:{font};">
          <div style="padding:10px 14px;background:#ecfdf5;border-bottom:1px solid #a7f3d0;font-size:13px;font-weight:bold;color:#065f46;font-family:{font};">
            اطلاعات ورود به حساب کاربری شما
          </div>
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;font-family:{font};">
            <tr>
              <td style="padding:10px 12px;color:#475569;font-size:13px;width:155px;font-family:{font};">نام کاربری:</td>
              <td style="padding:10px 12px;color:#0f172a;font-size:14px;font-weight:bold;font-family:{font};">
                <span dir="ltr" style="display:inline-block;background:#ffffff;border:1px solid #e2e8f0;border-radius:6px;padding:3px 10px;font-family:{font};">{safe_user}</span>
              </td>
            </tr>
            <tr>
              <td style="padding:10px 12px;color:#475569;font-size:13px;border-top:1px solid #e2e8f0;font-family:{font};">رمز عبور اولیه (موقت):</td>
              <td style="padding:10px 12px;color:#0f172a;font-size:14px;font-weight:bold;border-top:1px solid #e2e8f0;font-family:{font};">
                <span dir="ltr" style="display:inline-block;background:#ffffff;border:1px solid #e2e8f0;border-radius:6px;padding:3px 10px;font-family:{font};">{safe_pass}</span>
              </td>
            </tr>
            {role_row}
            <tr>
              <td style="padding:10px 12px;color:#475569;font-size:13px;border-top:1px solid #e2e8f0;font-family:{font};">لینک ورود به سایت:</td>
              <td style="padding:10px 12px;color:#047857;font-size:13px;font-weight:bold;border-top:1px solid #e2e8f0;font-family:{font};">
                <a href="{safe_url}" dir="ltr" style="color:#047857;text-decoration:none;word-break:break-all;font-family:{font};">{safe_url}</a>
              </td>
            </tr>
          </table>
        </div>

        <div style="text-align:center;margin:24px 0 20px 0;font-family:{font};">
          <a href="{safe_url}" style="display:inline-block;padding:12px 30px;background:#047857;color:#ffffff;text-decoration:none;border-radius:12px;font-weight:bold;font-size:15px;font-family:{font};">
            ورود به سامانه نبض فروش
          </a>
        </div>

        {_password_rules_html(font)}

        <div style="margin:20px 0;padding:14px 16px;background:#fffbeb;border:1px solid #fde68a;border-radius:12px;font-family:{font};">
          <div style="font-size:13px;font-weight:bold;color:#92400e;margin-bottom:6px;font-family:{font};">
            نکات امنیتی و راهنمای شروع
          </div>
          <ul style="margin:0;padding:0 18px 0 0;font-size:13px;line-height:1.95;color:#78350f;font-family:{font};">
            {first_login_notice}
            <li style="margin-bottom:4px;font-family:{font};">لطفاً نام کاربری و رمز عبور خود را محرمانه نگه دارید و در اختیار دیگران قرار ندهید.</li>
            <li style="font-family:{font};">در صورت نیاز به راهنمایی یا بروز هرگونه مشکل در ورود، می‌توانید با مدیر سامانه یا بخش پشتیبانی در ارتباط باشید.</li>
          </ul>
        </div>

        <p style="margin:18px 0 6px 0;font-size:12px;color:#64748b;font-family:{font};">
          اگر دکمه ورود بالا عمل نکرد، نشانی زیر را در مرورگر خود کپی و باز کنید:
        </p>
        <p dir="ltr" style="margin:0 0 18px 0;font-size:12px;word-break:break-all;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:10px;color:#0f172a;font-family:{font};">
          {safe_url}
        </p>

        <p style="margin:0;padding-top:16px;border-top:1px solid #e2e8f0;font-size:13px;line-height:1.9;color:#475569;font-family:{font};">
          با آرزوی موفقیت و همراهی پربار،<br/>
          <strong style="color:#0f172a;font-family:{font};">تیم فناوری اطلاعات و مدیریت فروش شرکت کوپا گستر (هلدینگ آماده لذیذ)</strong>
        </p>
      </td>
    </tr>
  </table>
</body>
</html>"""
    return subject, plain_text, html_body


def render_admin_reset_email(
    *,
    username: str,
    password: str,
    display_name: str = "",
    login_url: str = DEFAULT_LOGIN_URL,
    must_change_password: bool = True,
) -> tuple[str, str, str]:
    """Build (subject, plain_text, html_body) when an admin resets a user's password."""
    who = (display_name or "").strip() or username
    url = normalize_login_url(login_url)
    subject = "بازنشانی رمز عبور حساب کاربری — سامانه نبض فروش کوپا گستر"

    plain_lines = [
        f"سلام و وقت‌به‌خیر {who} عزیز،",
        "",
        "رمز عبور حساب کاربری شما در سامانه نبض فروش کوپا گستر توسط مدیر سامانه بازنشانی شد.",
        "",
        "اطلاعات ورود جدید:",
        f"• نشانی ورود به سایت: {url}",
        f"• نام کاربری: {username}",
        f"• رمز عبور جدید: {password}",
        "",
        "به محض ورود بعدی به سامانه، سیستم از شما می‌خواهد رمز عبور شخصی خود را تنظیم کنید."
        if must_change_password
        else "توصیه می‌شود پس از ورود، رمز عبور خود را از بخش تنظیمات حساب کاربری تغییر دهید.",
        "",
        "قوانین انتخاب رمز عبور جدید:",
        *[f"• {rule}" for rule in password_policy.PASSWORD_RULES_FA],
        "",
        "با احترام،",
        "تیم فناوری اطلاعات و مدیریت فروش شرکت کوپا گستر",
    ]
    plain_text = "\n".join(plain_lines)

    safe_who = html.escape(who)
    safe_user = html.escape(username)
    safe_pass = html.escape(password)
    safe_url = html.escape(url, quote=True)
    font = login_alerts.EMAIL_FONT_FAMILY

    html_body = f"""<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
  body, table, tr, td, th, div, h1, h2, h3, p, a, span, strong, li, ul, code {{
    font-family: {font} !important;
  }}
</style>
</head>
<body style="margin:0;padding:24px 12px;background:#f4f7f6;font-family:{font};direction:rtl;text-align:right;color:#0f172a;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;font-family:{font};">
    <tr>
      <td style="height:6px;background:linear-gradient(90deg,#047857,#10b981,#f59e0b);font-size:0;line-height:0;">&nbsp;</td>
    </tr>
    <tr>
      <td style="padding:24px 28px 16px 28px;background:#f8fafc;border-bottom:1px solid #e2e8f0;font-family:{font};">
        <div style="font-size:12px;color:#047857;font-weight:bold;margin-bottom:6px;font-family:{font};">
          شرکت کوپا گستر (هلدینگ آماده لذیذ)
        </div>
        <h1 style="margin:0;font-size:19px;line-height:1.6;color:#0f172a;font-family:{font};">
          بازنشانی رمز عبور حساب کاربری
        </h1>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 28px;font-family:{font};">
        <p style="margin:0 0 14px 0;font-size:15px;line-height:2;color:#0f172a;font-family:{font};">
          سلام و وقت‌به‌خیر <strong>{safe_who}</strong> عزیز،
        </p>
        <p style="margin:0 0 18px 0;font-size:14px;line-height:2;color:#334155;font-family:{font};">
          رمز عبور حساب کاربری شما در <strong>سامانه نبض فروش کوپا گستر</strong> توسط مدیر سامانه بازنشانی شد.
          می‌توانید با اطلاعات زیر وارد پنل شوید:
        </p>

        <div style="margin:18px 0;background:#f8fafc;border:1px solid #cbd5e1;border-radius:12px;overflow:hidden;font-family:{font};">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;font-family:{font};">
            <tr>
              <td style="padding:10px 12px;color:#475569;font-size:13px;width:150px;font-family:{font};">نام کاربری:</td>
              <td style="padding:10px 12px;color:#0f172a;font-size:14px;font-weight:bold;font-family:{font};">
                <span dir="ltr" style="display:inline-block;background:#ffffff;border:1px solid #e2e8f0;border-radius:6px;padding:3px 10px;font-family:{font};">{safe_user}</span>
              </td>
            </tr>
            <tr>
              <td style="padding:10px 12px;color:#475569;font-size:13px;border-top:1px solid #e2e8f0;font-family:{font};">رمز عبور جدید:</td>
              <td style="padding:10px 12px;color:#0f172a;font-size:14px;font-weight:bold;border-top:1px solid #e2e8f0;font-family:{font};">
                <span dir="ltr" style="display:inline-block;background:#ffffff;border:1px solid #e2e8f0;border-radius:6px;padding:3px 10px;font-family:{font};">{safe_pass}</span>
              </td>
            </tr>
            <tr>
              <td style="padding:10px 12px;color:#475569;font-size:13px;border-top:1px solid #e2e8f0;font-family:{font};">لینک ورود به سایت:</td>
              <td style="padding:10px 12px;color:#047857;font-size:13px;font-weight:bold;border-top:1px solid #e2e8f0;font-family:{font};">
                <a href="{safe_url}" dir="ltr" style="color:#047857;text-decoration:none;word-break:break-all;font-family:{font};">{safe_url}</a>
              </td>
            </tr>
          </table>
        </div>

        <div style="text-align:center;margin:22px 0 18px 0;font-family:{font};">
          <a href="{safe_url}" style="display:inline-block;padding:12px 28px;background:#047857;color:#ffffff;text-decoration:none;border-radius:12px;font-weight:bold;font-size:15px;font-family:{font};">
            ورود به سامانه نبض فروش
          </a>
        </div>

        {_password_rules_html(font)}

        <p style="margin:0;padding-top:14px;border-top:1px solid #e2e8f0;font-size:13px;line-height:1.9;color:#475569;font-family:{font};">
          با احترام،<br/>
          <strong style="color:#0f172a;font-family:{font};">تیم فناوری اطلاعات و مدیریت فروش شرکت کوپا گستر</strong>
        </p>
      </td>
    </tr>
  </table>
</body>
</html>"""
    return subject, plain_text, html_body


def _audit_delivery(
    *,
    actor: str,
    username: str,
    user_id: int,
    email: str,
    ok: bool,
    action_prefix: str = "user.welcome_email",
    ip: str = "",
    error: str = "",
) -> None:
    """Record delivery outcome in audit_log without ever storing the plaintext password."""
    try:
        with rbac.write_lock, closing(rbac.connect(create=True)) as con:
            con.execute("BEGIN IMMEDIATE")
            try:
                detail: dict[str, Any] = {
                    "user_id": user_id,
                    "email_masked": passkey.mask_email(email),
                }
                if not ok and error:
                    detail["error"] = error[:300]
                rbac.audit_row(
                    con,
                    actor,
                    f"{action_prefix}.sent" if ok else f"{action_prefix}.failed",
                    "user",
                    username,
                    detail,
                    ip or "",
                )
                con.execute("COMMIT")
            except Exception:
                con.execute("ROLLBACK")
                raise
    except Exception as exc:
        logger.warning("Failed to record %s audit for %s: %s", action_prefix, username, exc)


def send_welcome_email(
    *,
    email: str,
    username: str,
    password: str,
    display_name: str = "",
    role_name: str = "",
    login_url: str = DEFAULT_LOGIN_URL,
    must_change_password: bool = True,
    actor: str = "admin",
    user_id: int = 0,
    ip: str = "",
) -> bool:
    """Send welcome email via configured SMTP or Exchange EWS. Safe to run in BackgroundTasks."""
    target = (email or "").strip()
    if not target or "@" not in target:
        return False

    subject, plain_text, html_body = render_welcome_email(
        username=username,
        password=password,
        display_name=display_name,
        role_name=role_name,
        login_url=login_url,
        must_change_password=must_change_password,
    )
    try:
        login_alerts.send_custom_email([target], subject, plain_text, html_body)
        _audit_delivery(actor=actor, username=username, user_id=user_id, email=target, ok=True, ip=ip)
        return True
    except Exception as exc:
        logger.warning("Failed to send welcome email to new user %s: %s", username, exc)
        _audit_delivery(actor=actor, username=username, user_id=user_id, email=target, ok=False, ip=ip, error=str(exc))
        return False


def send_admin_reset_email(
    *,
    email: str,
    username: str,
    password: str,
    display_name: str = "",
    login_url: str = DEFAULT_LOGIN_URL,
    must_change_password: bool = True,
    actor: str = "admin",
    user_id: int = 0,
    ip: str = "",
) -> bool:
    """Send admin password-reset email via configured SMTP or Exchange EWS."""
    target = (email or "").strip()
    if not target or "@" not in target:
        return False

    subject, plain_text, html_body = render_admin_reset_email(
        username=username,
        password=password,
        display_name=display_name,
        login_url=login_url,
        must_change_password=must_change_password,
    )
    try:
        login_alerts.send_custom_email([target], subject, plain_text, html_body)
        _audit_delivery(
            actor=actor,
            username=username,
            user_id=user_id,
            email=target,
            ok=True,
            action_prefix="user.reset_email",
            ip=ip,
        )
        return True
    except Exception as exc:
        logger.warning("Failed to send admin reset email to user %s: %s", username, exc)
        _audit_delivery(
            actor=actor,
            username=username,
            user_id=user_id,
            email=target,
            ok=False,
            action_prefix="user.reset_email",
            ip=ip,
            error=str(exc),
        )
        return False
