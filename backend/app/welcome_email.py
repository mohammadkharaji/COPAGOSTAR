"""Welcome and admin password-reset emails for dashboard users (B Koodak template)."""
from __future__ import annotations

import html
import logging
from contextlib import closing
from typing import Any

from . import login_alerts, passkey, password_policy, rbac
from .email_theme import (
    _card_wrap_html,
    _pill_table,
    _section_header_html,
    render_greeting_html,
    wrap_report_email,
)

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


def _ltr_credential_box(text: str, font: str, *, bg: str = "#F8FAFC", border: str = "#CBD5E1", fg: str = "#0F172A") -> str:
    return (
        f'<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="display:inline-table;border-collapse:collapse;">'
        f"<tr>"
        f'<td dir="ltr" bgcolor="{bg}" style="background-color:{bg};border:1px solid {border};padding:5px 14px;'
        f'font-family:{font};font-size:14px;font-weight:bold;color:{fg};white-space:nowrap;">'
        f"{text}"
        f"</td>"
        f"</tr>"
        f"</table>"
    )


def _credentials_card_html(
    *,
    safe_user: str,
    safe_pass: str,
    safe_url: str,
    pass_label: str,
    font: str,
    safe_role: str = "",
) -> str:
    role_row = ""
    if safe_role:
        role_badge = _pill_table(safe_role, bg="#ECFDF5", fg="#065F46", border="#A7F3D0", font_size=12, pad="3px 12px")
        role_row = f"""
        <tr>
          <td bgcolor="#F8FAFC" style="background-color:#F8FAFC;padding:11px 14px;color:#475569;font-size:13px;font-weight:bold;border-top:1px solid #E2E8F0;border-left:1px solid #E2E8F0;width:165px;font-family:{font};">نقش کاربری</td>
          <td bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:11px 14px;border-top:1px solid #E2E8F0;font-family:{font};">{role_badge}</td>
        </tr>"""

    inner = f"""
    {_section_header_html("اطلاعات ورود به حساب کاربری شما", "برای ورود اولیه به سامانه نبض فروش از مشخصات زیر استفاده کنید", accent="#059669", right_badge_html=_pill_table("محرمانه", bg="#FEF3C7", fg="#92400E", border="#F59E0B", font_size=11, pad="2px 10px"))}
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;border:1px solid #CBD5E1;font-family:{font};">
      <tr>
        <td bgcolor="#F8FAFC" style="background-color:#F8FAFC;padding:11px 14px;color:#475569;font-size:13px;font-weight:bold;border-left:1px solid #E2E8F0;width:165px;font-family:{font};">نام کاربری</td>
        <td bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:11px 14px;font-family:{font};">
          {_ltr_credential_box(safe_user, font)}
        </td>
      </tr>
      <tr>
        <td bgcolor="#F8FAFC" style="background-color:#F8FAFC;padding:11px 14px;color:#475569;font-size:13px;font-weight:bold;border-top:1px solid #E2E8F0;border-left:1px solid #E2E8F0;font-family:{font};">{html.escape(pass_label)}</td>
        <td bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:11px 14px;border-top:1px solid #E2E8F0;font-family:{font};">
          {_ltr_credential_box(safe_pass, font, bg="#ECFDF5", border="#A7F3D0", fg="#065F46")}
        </td>
      </tr>
      {role_row}
      <tr>
        <td bgcolor="#F8FAFC" style="background-color:#F8FAFC;padding:11px 14px;color:#475569;font-size:13px;font-weight:bold;border-top:1px solid #E2E8F0;border-left:1px solid #E2E8F0;font-family:{font};">لینک ورود به سایت</td>
        <td bgcolor="#FFFFFF" style="background-color:#FFFFFF;padding:11px 14px;border-top:1px solid #E2E8F0;font-family:{font};">
          <a href="{safe_url}" dir="ltr" style="color:#047857;font-size:13px;font-weight:bold;text-decoration:none;word-break:break-all;font-family:{font};">{safe_url}</a>
        </td>
      </tr>
    </table>"""
    return _card_wrap_html(inner)


def _password_rules_html(font: str) -> str:
    rows = []
    for idx, rule in enumerate(password_policy.PASSWORD_RULES_FA):
        divider = "border-bottom:1px solid #E0F2FE;" if idx < len(password_policy.PASSWORD_RULES_FA) - 1 else ""
        rows.append(
            f"""
            <tr>
              <td width="24" valign="top" align="center" style="padding:6px 0 6px 8px;{divider}font-family:{font};font-size:13px;font-weight:bold;color:#0284C7;">✓</td>
              <td valign="top" style="padding:6px 0;{divider}font-family:{font};font-size:13px;color:#0C4A6E;line-height:1.7;">{html.escape(rule)}</td>
            </tr>"""
        )
    inner = f"""
    {_section_header_html("قوانین انتخاب رمز عبور جدید (الزامی در اولین ورود)", "رعایت این موارد برای امنیت حساب مدیریتی شما ضروری است", accent="#0284C7", right_badge_html=_pill_table("استاندارد امنیتی", bg="#E0F2FE", fg="#0369A1", border="#7DD3FC", font_size=11, pad="2px 10px"))}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F0F9FF" style="background-color:#F0F9FF;border:1px solid #BAE6FD;border-collapse:collapse;">
      <tr>
        <td style="padding:10px 14px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
            {''.join(rows)}
          </table>
        </td>
      </tr>
    </table>"""
    return _card_wrap_html(inner, border_color="#BAE6FD")


def _security_notes_card_html(font: str, *, must_change_password: bool, safe_url: str) -> str:
    first_line = (
        "<strong>تغییر اجباری رمز عبور در ورود اول:</strong> رمز عبور ارسال‌شده به‌صورت تصادفی و موقت ساخته شده است؛ به محض اولین ورود به سامانه، سیستم از شما می‌خواهد رمز عبور شخصی و جدید خود را ثبت کنید."
        if must_change_password
        else "توصیه می‌شود پس از اولین ورود، از بخش <strong>تنظیمات حساب کاربری</strong> رمز عبور اولیه خود را به یک رمز شخصی و امن تغییر دهید."
    )
    notes = [
        first_line,
        "لطفاً نام کاربری و رمز عبور خود را محرمانه نگه دارید و در اختیار دیگران قرار ندهید.",
        "در صورت نیاز به راهنمایی یا بروز هرگونه مشکل در ورود، می‌توانید با مدیر سامانه یا بخش پشتیبانی در ارتباط باشید.",
    ]
    rows = []
    for idx, note_html in enumerate(notes):
        divider = "border-bottom:1px solid #FDE68A;" if idx < len(notes) - 1 else ""
        rows.append(
            f"""
            <tr>
              <td width="22" valign="top" align="center" style="padding:6px 0 6px 8px;{divider}font-family:{font};font-size:13px;font-weight:bold;color:#D97706;">◆</td>
              <td valign="top" style="padding:6px 0;{divider}font-family:{font};font-size:13px;color:#78350F;line-height:1.8;">{note_html}</td>
            </tr>"""
        )

    inner = f"""
    {_section_header_html("نکات امنیتی و راهنمای شروع", "لطفاً پیش از اولین ورود به نکات زیر توجه فرمایید", accent="#D97706")}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFBEB" style="background-color:#FFFBEB;border:1px solid #FDE68A;border-collapse:collapse;margin-bottom:14px;">
      <tr>
        <td style="padding:10px 14px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
            {''.join(rows)}
          </table>
        </td>
      </tr>
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F8FAFC" style="background-color:#F8FAFC;border:1px solid #E2E8F0;border-collapse:collapse;">
      <tr>
        <td style="padding:10px 14px;font-family:{font};">
          <div style="font-size:11px;color:#64748B;margin-bottom:4px;font-family:{font};">اگر دکمه ورود عمل نکرد، نشانی زیر را در مرورگر خود کپی و باز کنید:</div>
          <div dir="ltr" style="font-size:12px;font-weight:bold;color:#0F172A;word-break:break-all;font-family:{font};">{safe_url}</div>
        </td>
      </tr>
    </table>"""
    return _card_wrap_html(inner, border_color="#FDE68A")


def render_welcome_email(
    *,
    username: str,
    password: str,
    display_name: str = "",
    role_name: str = "",
    login_url: str = DEFAULT_LOGIN_URL,
    must_change_password: bool = False,
) -> tuple[str, str, str]:
    """Build (subject, plain_text, html_body) for a new-user welcome email using B Koodak font."""
    who = (display_name or "").strip() or username
    role_clean = (role_name or "").strip()
    url = normalize_login_url(login_url)

    subject = "خوش آمدید به سامانه نبض فروش کوپا گستر — اطلاعات ورود به پنل"

    first_login_plain = (
        "توجه: رمز عبور زیر یک رمز تصادفی موقت است و به محض اولین ورود به سامانه، سیستم شما را ملزم به تغییر آن و انتخاب رمز شخصی می‌کند."
        if must_change_password
        else "توصیه می‌شود در صورت تمایل، از بخش تنظیمات حساب کاربری رمز عبور خود را به یک رمز شخصی و امن تغییر دهید."
    )

    plain_lines = [
        f"سلام و وقت‌به‌خیر {who}،",
        "",
        "به سامانه هوشمند مدیریت و تحلیل فروش (نبض فروش) شرکت کوپا گستر (هلدینگ آماده لذیذ) خوش آمدید.",
        "حساب کاربری شما با موفقیت در سامانه ایجاد و فعال شد. از طریق این پنل می‌توانید به گزارش‌های تحلیلی فروش، روند عملکرد، اهداف و شاخص‌های کلیدی دسترسی داشته باشید.",
        "",
        "اطلاعات ورود به سامانه:",
        f"• نشانی ورود به سایت: {url}",
        f"• نام کاربری: {username}",
        f"• رمز عبور اولیه: {password}",
    ]
    if role_clean:
        plain_lines.append(f"• نقش کاربری: {role_clean}")
    plain_lines.extend([
        "",
        first_login_plain,
    ])
    if must_change_password:
        plain_lines.extend([
            "",
            "قوانین انتخاب رمز عبور جدید:",
            *[f"• {rule}" for rule in password_policy.PASSWORD_RULES_FA],
        ])
    plain_lines.extend([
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

    blocks: list[str] = [
        render_greeting_html(
            who,
            f"سلام و وقت‌به‌خیر <strong style=\"color:#0F172A;\">{safe_who}</strong>،<br/>"
            f"به <strong style=\"color:#047857;\">سامانه هوشمند مدیریت و تحلیل فروش (نبض فروش) کوپا گستر</strong> خوش آمدید. "
            f"حساب کاربری شما با موفقیت ایجاد و فعال شد؛ از این پس می‌توانید به گزارش‌های تحلیلی فروش، روند عملکرد، اهداف ماهانه و شاخص‌های کلیدی مدیریتی به‌صورت یکپارچه و لحظه‌ای دسترسی داشته باشید.",
            accent="#059669",
            accent_tint="#ECFDF5",
        ),
        _credentials_card_html(
            safe_user=safe_user,
            safe_pass=safe_pass,
            safe_url=safe_url,
            pass_label="رمز عبور اولیه (موقت)" if must_change_password else "رمز عبور اولیه",
            font=font,
            safe_role=role_clean,
        ),
    ]
    if must_change_password:
        blocks.append(_password_rules_html(font))
    blocks.append(_security_notes_card_html(font, must_change_password=must_change_password, safe_url=safe_url))

    meta_items: list[tuple[str, str]] = [
        ("نام کاربری", username),
        ("نقش کاربری", role_clean or "کاربر سامانه"),
        ("وضعیت حساب", "فعال و آماده ورود"),
    ]

    html_body = wrap_report_email(
        theme_key="executive_kg",
        edition_badge="خوش‌آمدگویی عضو جدید",
        title="خوش آمدید به سامانه نبض فروش کوپا گستر",
        subtitle="شرکت کوپا گستر (هلدینگ آماده لذیذ) • اطلاعات فعال‌سازی حساب کاربری شما",
        meta_items=meta_items,
        blocks=blocks,
        cta_url=url,
        cta_label="ورود به سامانه نبض فروش",
        preheader=f"حساب کاربری شما ({username}) در سامانه نبض فروش کوپا گستر فعال شد.",
        footer_note="تیم فناوری اطلاعات و مدیریت فروش شرکت کوپا گستر (هلدینگ آماده لذیذ)",
    )
    return subject, plain_text, html_body


def render_admin_reset_email(
    *,
    username: str,
    password: str,
    display_name: str = "",
    login_url: str = DEFAULT_LOGIN_URL,
    must_change_password: bool = False,
) -> tuple[str, str, str]:
    """Build (subject, plain_text, html_body) when an admin resets a user's password."""
    who = (display_name or "").strip() or username
    url = normalize_login_url(login_url)
    subject = "بازنشانی رمز عبور حساب کاربری — سامانه نبض فروش کوپا گستر"

    plain_lines = [
        f"سلام و وقت‌به‌خیر {who}،",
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
        else "در صورت تمایل می‌توانید پس از ورود، رمز عبور خود را از بخش تنظیمات حساب کاربری تغییر دهید.",
    ]
    if must_change_password:
        plain_lines.extend([
            "",
            "قوانین انتخاب رمز عبور جدید:",
            *[f"• {rule}" for rule in password_policy.PASSWORD_RULES_FA],
        ])
    plain_lines.extend([
        "",
        "با احترام،",
        "تیم فناوری اطلاعات و مدیریت فروش شرکت کوپا گستر",
    ])
    plain_text = "\n".join(plain_lines)

    safe_who = html.escape(who)
    safe_user = html.escape(username)
    safe_pass = html.escape(password)
    safe_url = html.escape(url, quote=True)
    font = login_alerts.EMAIL_FONT_FAMILY

    blocks: list[str] = [
        render_greeting_html(
            who,
            f"سلام و وقت‌به‌خیر <strong style=\"color:#0F172A;\">{safe_who}</strong>،<br/>"
            f"رمز عبور حساب کاربری شما در <strong style=\"color:#047857;\">سامانه نبض فروش کوپا گستر</strong> توسط مدیر سامانه بازنشانی شد. می‌توانید با اطلاعات جدید زیر وارد پنل شوید.",
            accent="#059669",
            accent_tint="#ECFDF5",
        ),
        _credentials_card_html(
            safe_user=safe_user,
            safe_pass=safe_pass,
            safe_url=safe_url,
            pass_label="رمز عبور جدید",
            font=font,
        ),
    ]
    if must_change_password:
        blocks.append(_password_rules_html(font))
    blocks.append(_security_notes_card_html(font, must_change_password=must_change_password, safe_url=safe_url))

    html_body = wrap_report_email(
        theme_key="executive_kg",
        edition_badge="بازنشانی رمز عبور",
        title="بازنشانی رمز عبور حساب کاربری",
        subtitle="شرکت کوپا گستر (هلدینگ آماده لذیذ) • اطلاع‌رسانی امنیتی حساب کاربری",
        meta_items=[
            ("نام کاربری", username),
            ("نوع عملیات", "بازنشانی توسط مدیر سامانه"),
            ("تغییر در ورود بعدی", "الزامی" if must_change_password else "توصیه‌شده"),
        ],
        blocks=blocks,
        cta_url=url,
        cta_label="ورود به سامانه نبض فروش",
        preheader=f"رمز عبور حساب کاربری {username} در سامانه نبض فروش بازنشانی شد.",
        footer_note="تیم فناوری اطلاعات و مدیریت فروش شرکت کوپا گستر (هلدینگ آماده لذیذ)",
    )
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
    must_change_password: bool = False,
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
    must_change_password: bool = False,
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
