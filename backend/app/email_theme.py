"""Unified Executive HTML Email Design System for SR Sales Dashboard (نبض فروش کوپا گستر).

Engineered specifically for Microsoft Outlook Desktop (Word HTML engine),
Exchange OWA, Gmail, and Apple Mail:
- Fixed 680px centered executive canvas via MSO conditional tables (`<!--[if mso]>`).
- 100% solid 6-digit Hex colors + HTML `bgcolor` attributes on every surface
  (zero `rgba(...)`, zero `linear-gradient(...)` that break Outlook backgrounds).
- Every badge, rank medal, status pill, and CTA button is built with real nested
  table cells (`<table><tr><td bgcolor="...">`) so padding and spacing never collapse
  or glue text together in Outlook Desktop.
- Zero `<svg>`, zero `<canvas>`, zero external blocked images.
- Preserves `B Koodak` (`EMAIL_FONT_FAMILY`) across every element.
"""
from __future__ import annotations

import html
from typing import Any

from .login_alerts import EMAIL_FONT_FAMILY

_FA_DIGITS = str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")


def _fa_digits(text: Any) -> str:
    return str(text).translate(_FA_DIGITS)


def _fa_int(val: float | int) -> str:
    return _fa_digits(f"{round(float(val or 0)):,}")


def _fa_billions(rial: float | int) -> str:
    b = float(rial or 0) / 1_000_000_000.0
    if abs(b) >= 100:
        return f"{_fa_digits(f'{b:,.0f}')} م.ر"
    if abs(b) >= 1:
        return f"{_fa_digits(f'{b:,.1f}')} م.ر"
    m = float(rial or 0) / 1_000_000.0
    if abs(m) >= 1:
        return f"{_fa_digits(f'{m:,.1f}')} میلیون ریال"
    return f"{_fa_int(rial)} ریال"


def _fa_pct(val: float) -> str:
    return f"{_fa_digits(f'{float(val or 0):.1f}')}٪"


# ---------- Solid-Hex Outlook-Native Executive Palettes ----------

EMAIL_THEMES: dict[str, dict[str, str]] = {
    "executive_kg": {
        "top_strip": "#D97706",
        "brand_bar": "#022C22",
        "header_bg": "#064E3B",
        "meta_bg": "#0A5C46",
        "meta_border": "#157359",
        "accent": "#059669",
        "accent_dark": "#047857",
        "accent_soft": "#6EE7B7",
        "accent_tint": "#ECFDF5",
        "accent_border": "#A7F3D0",
        "pill_bg": "#0F6B52",
        "pill_text": "#D1FAE5",
        "table_head_bg": "#064E3B",
    },
    "executive_ch": {
        "top_strip": "#38BDF8",
        "brand_bar": "#082F49",
        "header_bg": "#0C4A6E",
        "meta_bg": "#0E5A84",
        "meta_border": "#1D73A3",
        "accent": "#0284C7",
        "accent_dark": "#0369A1",
        "accent_soft": "#7DD3FC",
        "accent_tint": "#F0F9FF",
        "accent_border": "#BAE6FD",
        "pill_bg": "#116694",
        "pill_text": "#E0F2FE",
        "table_head_bg": "#0C4A6E",
    },
    "branch_kg": {
        "top_strip": "#10B981",
        "brand_bar": "#022C22",
        "header_bg": "#064E3B",
        "meta_bg": "#0A5C46",
        "meta_border": "#157359",
        "accent": "#059669",
        "accent_dark": "#047857",
        "accent_soft": "#6EE7B7",
        "accent_tint": "#ECFDF5",
        "accent_border": "#A7F3D0",
        "pill_bg": "#0F6B52",
        "pill_text": "#D1FAE5",
        "table_head_bg": "#064E3B",
    },
    "supervisor_kg": {
        "top_strip": "#60A5FA",
        "brand_bar": "#172554",
        "header_bg": "#1E3A8A",
        "meta_bg": "#2346A6",
        "meta_border": "#3359BF",
        "accent": "#2563EB",
        "accent_dark": "#1D4ED8",
        "accent_soft": "#93C5FD",
        "accent_tint": "#EFF6FF",
        "accent_border": "#BFDBFE",
        "pill_bg": "#274DB3",
        "pill_text": "#DBEAFE",
        "table_head_bg": "#1E3A8A",
    },
    "vip": {
        "top_strip": "#F59E0B",
        "brand_bar": "#1E1B4B",
        "header_bg": "#312E81",
        "meta_bg": "#3B3799",
        "meta_border": "#4F4BB3",
        "accent": "#4F46E5",
        "accent_dark": "#4338CA",
        "accent_soft": "#A5B4FC",
        "accent_tint": "#EEF2FF",
        "accent_border": "#C7D2FE",
        "pill_bg": "#433EA8",
        "pill_text": "#FEF3C7",
        "table_head_bg": "#312E81",
    },
    "business_manager": {
        "top_strip": "#2DD4BF",
        "brand_bar": "#042F2E",
        "header_bg": "#115E59",
        "meta_bg": "#14706A",
        "meta_border": "#1F8A83",
        "accent": "#0D9488",
        "accent_dark": "#0F766E",
        "accent_soft": "#5EEAD4",
        "accent_tint": "#F0FDFA",
        "accent_border": "#99F6E4",
        "pill_bg": "#177A74",
        "pill_text": "#CCFBF1",
        "table_head_bg": "#115E59",
    },
}


def get_theme(key: str) -> dict[str, str]:
    return EMAIL_THEMES.get(key, EMAIL_THEMES["executive_kg"])


# ---------- Bulletproof Outlook-Safe Primitives ----------


def _pill_table(
    text: str,
    *,
    bg: str,
    fg: str,
    border: str = "",
    font_size: int = 11,
    pad: str = "3px 10px",
) -> str:
    """Render a pill/badge as a real table cell so Outlook never strips padding or glues text."""
    bd_css = f"border:1px solid {border};" if border else ""
    return (
        f'<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="display:inline-table;border-collapse:separate;">'
        f"<tr>"
        f'<td bgcolor="{bg}" align="center" valign="middle" '
        f'style="background-color:{bg};{bd_css}border-radius:12px;padding:{pad};'
        f'font-family:{EMAIL_FONT_FAMILY};font-size:{font_size}px;font-weight:bold;color:{fg};line-height:1.3;white-space:nowrap;">'
        f"{html.escape(text)}"
        f"</td>"
        f"</tr>"
        f"</table>"
    )


def _section_header_html(
    title: str,
    subtitle: str = "",
    *,
    accent: str = "#059669",
    right_badge_html: str = "",
) -> str:
    sub_row = (
        f'<tr><td style="padding-top:2px;font-family:{EMAIL_FONT_FAMILY};font-size:11px;color:#64748B;line-height:1.5;">'
        f"{html.escape(subtitle)}</td></tr>"
        if subtitle
        else ""
    )
    badge_td = (
        f'<td align="left" valign="middle" style="padding-right:10px;white-space:nowrap;">{right_badge_html}</td>'
        if right_badge_html
        else ""
    )
    return f"""
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;border-bottom:1px solid #E2E8F0;margin-bottom:14px;">
      <tr>
        <td style="padding-bottom:10px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
            <tr>
              <td width="4" bgcolor="{accent}" style="background-color:{accent};font-size:1px;line-height:1px;">&nbsp;</td>
              <td width="10" style="font-size:1px;line-height:1px;">&nbsp;</td>
              <td valign="middle">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                  <tr>
                    <td style="font-family:{EMAIL_FONT_FAMILY};font-size:15px;font-weight:bold;color:#0F172A;line-height:1.4;">{html.escape(title)}</td>
                  </tr>
                  {sub_row}
                </table>
              </td>
              {badge_td}
            </tr>
          </table>
        </td>
      </tr>
    </table>"""


def _card_wrap_html(inner_html: str, *, border_color: str = "#CBD5E1", bg: str = "#FFFFFF") -> str:
    return f"""
    <tr>
      <td style="padding:0 22px 16px 22px;font-family:{EMAIL_FONT_FAMILY};">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{bg}" style="background-color:{bg};border:1px solid {border_color};border-radius:10px;border-collapse:separate;">
          <tr>
            <td style="padding:18px 20px;font-family:{EMAIL_FONT_FAMILY};">
              {inner_html}
            </td>
          </tr>
        </table>
      </td>
    </tr>"""


# ---------- Reusable Executive Report Components ----------


def render_greeting_html(recipient_label: str, body_html: str, *, accent: str = "#059669", accent_tint: str = "#ECFDF5") -> str:
    if not recipient_label:
        return ""
    return f"""
    <tr>
      <td style="padding:0 22px 14px 22px;font-family:{EMAIL_FONT_FAMILY};">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="background-color:#FFFFFF;border:1px solid #CBD5E1;border-collapse:collapse;">
          <tr>
            <td width="5" bgcolor="{accent}" style="background-color:{accent};font-size:1px;line-height:1px;">&nbsp;</td>
            <td style="padding:12px 16px;font-family:{EMAIL_FONT_FAMILY};font-size:13px;color:#1E293B;line-height:1.85;">
              {body_html}
            </td>
          </tr>
        </table>
      </td>
    </tr>"""


def render_note_banner(custom_note: str) -> str:
    note_clean = str(custom_note or "").strip()
    if not note_clean:
        return ""
    badge = _pill_table("یادداشت مدیریتی", bg="#FEF3C7", fg="#92400E", border="#F59E0B", font_size=11, pad="2px 10px")
    return f"""
    <tr>
      <td style="padding:0 22px 16px 22px;font-family:{EMAIL_FONT_FAMILY};">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFBEB" style="background-color:#FFFBEB;border:1px solid #FDE68A;border-collapse:collapse;">
          <tr>
            <td width="5" bgcolor="#D97706" style="background-color:#D97706;font-size:1px;line-height:1px;">&nbsp;</td>
            <td style="padding:14px 18px;font-family:{EMAIL_FONT_FAMILY};">
              <div style="margin-bottom:8px;">{badge}</div>
              <div style="font-family:{EMAIL_FONT_FAMILY};font-size:13px;color:#78350F;line-height:1.85;">
                {html.escape(note_clean)}
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>"""


def render_kpi_grid(cards: list[tuple[str, str, str, str, str]]) -> str:
    """Render a 2-column executive KPI scorecard grid.

    Each tuple: (label, primary_value, subtitle, accent_color, soft_tint_bg).
    """
    if not cards:
        return ""
    rows_html = []
    for i in range(0, len(cards), 2):
        pair = cards[i : i + 2]
        tds = []
        for col_idx, (label, val, sub, color, bg) in enumerate(pair):
            pad_cell = "padding:0 0 10px 6px;" if col_idx == 0 else "padding:0 6px 10px 0;"
            tds.append(
                f"""
                <td width="50%" valign="top" style="{pad_cell}font-family:{EMAIL_FONT_FAMILY};">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="background-color:#FFFFFF;border:1px solid #CBD5E1;border-collapse:collapse;">
                    <tr>
                      <td height="4" bgcolor="{color}" style="background-color:{color};height:4px;font-size:1px;line-height:1px;">&nbsp;</td>
                    </tr>
                    <tr>
                      <td style="padding:14px 16px 10px 16px;font-family:{EMAIL_FONT_FAMILY};">
                        <div style="font-family:{EMAIL_FONT_FAMILY};font-size:12px;color:#475569;margin-bottom:6px;">{html.escape(label)}</div>
                        <div style="font-family:{EMAIL_FONT_FAMILY};font-size:21px;font-weight:bold;color:#0F172A;line-height:1.3;">{html.escape(val)}</div>
                      </td>
                    </tr>
                    <tr>
                      <td bgcolor="{bg}" style="background-color:{bg};border-top:1px solid #E2E8F0;padding:7px 16px;font-family:{EMAIL_FONT_FAMILY};font-size:11px;font-weight:bold;color:{color};">
                        {html.escape(sub)}
                      </td>
                    </tr>
                  </table>
                </td>"""
            )
        if len(pair) == 1:
            tds.append('<td width="50%" style="padding:0 6px 10px 0;">&nbsp;</td>')
        rows_html.append(f"<tr>{''.join(tds)}</tr>")

    return f"""
    <tr>
      <td style="padding:0 22px 6px 22px;font-family:{EMAIL_FONT_FAMILY};">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
          {''.join(rows_html)}
        </table>
      </td>
    </tr>"""


def render_monthly_comparison(
    mc: dict[str, Any] | None,
    *,
    accent: str = "#059669",
    accent_tint: str = "#ECFDF5",
    title: str = "مقایسه فروش ماه جاری با ماه قبل",
) -> str:
    if not mc:
        return ""
    cur_r = float(mc.get("current_rial") or 0)
    prev_r = float(mc.get("prev_rial") or 0)
    max_m = max(cur_r, prev_r, 1.0)
    cur_w = max(8, int(round((cur_r / max_m) * 100)))
    prev_w = max(8, int(round((prev_r / max_m) * 100))) if prev_r > 0 else 0
    g = mc.get("growth_pct")
    diff_r = cur_r - prev_r

    if g is not None:
        g_pos = g >= 0
        arrow = "▲" if g_pos else "▼"
        g_badge = _pill_table(
            f"{arrow} {'+' if g_pos else ''}{_fa_pct(g)} {'رشد' if g_pos else 'کاهش'}",
            bg="#DCFCE7" if g_pos else "#FFE4E6",
            fg="#166534" if g_pos else "#9F1239",
            border="#86EFAC" if g_pos else "#FECDD3",
            font_size=12,
            pad="4px 12px",
        )
    else:
        g_badge = ""

    cur_label = str(mc.get("current_label") or "ماه جاری")
    prev_label = str(mc.get("prev_label") or "")

    summary_tiles = f"""
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin-bottom:14px;">
      <tr>
        <td width="49%" valign="top">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{accent_tint}" style="background-color:{accent_tint};border:1px solid {accent};border-collapse:collapse;">
            <tr>
              <td style="padding:12px 14px;font-family:{EMAIL_FONT_FAMILY};">
                <div style="font-family:{EMAIL_FONT_FAMILY};font-size:11px;color:#475569;margin-bottom:4px;">{html.escape(cur_label)} (ماه جاری)</div>
                <div style="font-family:{EMAIL_FONT_FAMILY};font-size:18px;font-weight:bold;color:{accent};">{_fa_billions(cur_r)}</div>
              </td>
            </tr>
          </table>
        </td>
        <td width="2%" style="font-size:1px;line-height:1px;">&nbsp;</td>
        <td width="49%" valign="top">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F8FAFC" style="background-color:#F8FAFC;border:1px solid #CBD5E1;border-collapse:collapse;">
            <tr>
              <td style="padding:12px 14px;font-family:{EMAIL_FONT_FAMILY};">
                <div style="font-family:{EMAIL_FONT_FAMILY};font-size:11px;color:#64748B;margin-bottom:4px;">{html.escape(prev_label or 'ماه قبل')} (ماه قبل)</div>
                <div style="font-family:{EMAIL_FONT_FAMILY};font-size:18px;font-weight:bold;color:#334155;">{_fa_billions(prev_r) if prev_label else '—'}</div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>"""

    prev_bar_html = ""
    if prev_label:
        diff_sign = "+" if diff_r >= 0 else "-"
        diff_color = "#15803D" if diff_r >= 0 else "#BE123C"
        diff_bg = "#F0FDF4" if diff_r >= 0 else "#FFF1F2"
        diff_bd = "#BBF7D0" if diff_r >= 0 else "#FECDD3"
        prev_bar_html = f"""
        <tr>
          <td style="padding-top:12px;font-family:{EMAIL_FONT_FAMILY};font-size:12px;color:#475569;">{html.escape(prev_label)}</td>
          <td align="left" style="padding-top:12px;font-family:{EMAIL_FONT_FAMILY};font-size:12px;font-weight:bold;color:#475569;">{_fa_billions(prev_r)}</td>
        </tr>
        <tr>
          <td colspan="2" style="padding-top:5px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#E2E8F0" style="background-color:#E2E8F0;border-collapse:collapse;">
              <tr>
                <td width="{prev_w}%" height="11" bgcolor="#64748B" style="background-color:#64748B;height:11px;font-size:1px;line-height:1px;">&nbsp;</td>
                <td height="11" style="height:11px;font-size:1px;line-height:1px;">&nbsp;</td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td colspan="2" style="padding-top:12px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{diff_bg}" style="background-color:{diff_bg};border:1px solid {diff_bd};border-collapse:collapse;">
              <tr>
                <td style="padding:8px 12px;font-family:{EMAIL_FONT_FAMILY};font-size:12px;color:#334155;">
                  تغییر خالص نسبت به ماه قبل:
                  <strong style="color:{diff_color};">&nbsp;{diff_sign}{_fa_billions(abs(diff_r))}</strong>
                </td>
              </tr>
            </table>
          </td>
        </tr>"""

    inner = f"""
    {_section_header_html(title, "مقایسه تجمیعی فروش ریالی دوره جاری در برابر دوره قبل", accent=accent, right_badge_html=g_badge)}
    {summary_tiles}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
      <tr>
        <td style="font-family:{EMAIL_FONT_FAMILY};font-size:12px;font-weight:bold;color:#0F172A;">{html.escape(cur_label)} (جاری)</td>
        <td align="left" style="font-family:{EMAIL_FONT_FAMILY};font-size:12px;font-weight:bold;color:{accent};">{_fa_billions(cur_r)}</td>
      </tr>
      <tr>
        <td colspan="2" style="padding-top:5px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{accent_tint}" style="background-color:{accent_tint};border-collapse:collapse;">
            <tr>
              <td width="{cur_w}%" height="11" bgcolor="{accent}" style="background-color:{accent};height:11px;font-size:1px;line-height:1px;">&nbsp;</td>
              <td height="11" style="height:11px;font-size:1px;line-height:1px;">&nbsp;</td>
            </tr>
          </table>
        </td>
      </tr>
      {prev_bar_html}
    </table>"""
    return _card_wrap_html(inner)


def render_daily_trend(
    days: list[dict[str, Any]],
    *,
    primary: str = "#059669",
    soft: str = "#6EE7B7",
    title: str = "نمودار روند فروش ۷ روز کاری اخیر",
) -> str:
    if not days:
        return ""
    rials = [float(d.get("rial") or 0) for d in days]
    max_rial = max(rials, default=1.0) or 1.0
    total_rial = sum(rials)
    avg_rial = total_rial / max(1, len(rials))

    col_w = int(100 / max(1, len(days)))
    cols_html = []
    for idx, d in enumerate(days):
        rial = float(d.get("rial") or 0)
        h_px = max(18, int(round((rial / max_rial) * 108)))
        is_peak = rial >= max_rial * 0.999
        is_last = idx == len(days) - 1
        bar_c = primary if (is_peak or is_last) else soft
        val_short = _fa_digits(f"{rial / 1_000_000_000.0:.1f}")
        top_tag = ""
        if is_peak:
            top_tag = f'<div style="margin-bottom:4px;">{_pill_table("اوج", bg="#FEF3C7", fg="#B45309", border="#F59E0B", font_size=10, pad="1px 7px")}</div>'
        elif is_last:
            top_tag = f'<div style="margin-bottom:4px;">{_pill_table("آخرین", bg="#E0F2FE", fg="#0369A1", border="#38BDF8", font_size=10, pad="1px 6px")}</div>'

        cols_html.append(
            f"""
            <td width="{col_w}%" valign="bottom" align="center" style="padding:0 4px;font-family:{EMAIL_FONT_FAMILY};">
              {top_tag}
              <div style="font-family:{EMAIL_FONT_FAMILY};font-size:12px;font-weight:bold;color:{'#0F172A' if (is_peak or is_last) else '#475569'};margin-bottom:5px;">{val_short}</div>
              <table role="presentation" width="72%" cellpadding="0" cellspacing="0" border="0" align="center" style="border-collapse:collapse;">
                <tr>
                  <td height="{h_px}" bgcolor="{bar_c}" style="background-color:{bar_c};height:{h_px}px;font-size:1px;line-height:1px;">&nbsp;</td>
                </tr>
              </table>
            </td>"""
        )

    date_cells = []
    for idx, d in enumerate(days):
        is_last = idx == len(days) - 1
        date_cells.append(
            f'<td width="{col_w}%" align="center" style="padding:7px 2px 2px 2px;border-top:2px solid #CBD5E1;font-family:{EMAIL_FONT_FAMILY};font-size:11px;color:{"#0F172A" if is_last else "#475569"};font-weight:{"bold" if is_last else "normal"};white-space:nowrap;">{html.escape(str(d.get("label") or ""))}</td>'
        )

    unit_badge = _pill_table("میلیارد ریال (م.ر)", bg="#F1F5F9", fg="#334155", border="#CBD5E1", font_size=11, pad="3px 10px")

    stats_strip = f"""
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F8FAFC" style="background-color:#F8FAFC;border:1px solid #CBD5E1;border-collapse:collapse;margin-bottom:14px;">
      <tr>
        <td width="33%" align="center" style="padding:10px 6px;border-left:1px solid #CBD5E1;font-family:{EMAIL_FONT_FAMILY};">
          <div style="font-family:{EMAIL_FONT_FAMILY};font-size:11px;color:#64748B;margin-bottom:3px;">مجموع بازه</div>
          <div style="font-family:{EMAIL_FONT_FAMILY};font-size:14px;font-weight:bold;color:#0F172A;">{_fa_billions(total_rial)}</div>
        </td>
        <td width="33%" align="center" style="padding:10px 6px;border-left:1px solid #CBD5E1;font-family:{EMAIL_FONT_FAMILY};">
          <div style="font-family:{EMAIL_FONT_FAMILY};font-size:11px;color:#64748B;margin-bottom:3px;">میانگین روزانه</div>
          <div style="font-family:{EMAIL_FONT_FAMILY};font-size:14px;font-weight:bold;color:{primary};">{_fa_billions(avg_rial)}</div>
        </td>
        <td width="34%" align="center" style="padding:10px 6px;font-family:{EMAIL_FONT_FAMILY};">
          <div style="font-family:{EMAIL_FONT_FAMILY};font-size:11px;color:#64748B;margin-bottom:3px;">اوج فروش روزانه</div>
          <div style="font-family:{EMAIL_FONT_FAMILY};font-size:14px;font-weight:bold;color:#B45309;">{_fa_billions(max_rial)}</div>
        </td>
      </tr>
    </table>"""

    inner = f"""
    {_section_header_html(title, "ستون پررنگ نشان‌دهنده آخرین روز کاری یا اوج فروش دوره است", accent=primary, right_badge_html=unit_badge)}
    {stats_strip}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F8FAFC" style="background-color:#F8FAFC;border:1px solid #E2E8F0;border-collapse:collapse;">
      <tr>
        <td style="padding:16px 10px 10px 10px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
            <tr>
              {''.join(cols_html)}
            </tr>
            <tr>
              {''.join(date_cells)}
            </tr>
          </table>
        </td>
      </tr>
    </table>"""
    return _card_wrap_html(inner)


def _rank_badge_style(idx: int, default_bg: str, default_fg: str) -> tuple[str, str, str]:
    if idx == 1:
        return "#FEF3C7", "#92400E", "#F59E0B"
    if idx == 2:
        return "#E2E8F0", "#334155", "#94A3B8"
    if idx == 3:
        return "#FFEDD5", "#9A3412", "#FB923C"
    return default_bg, default_fg, default_bg


def render_bar_ranking(
    title: str,
    subtitle: str,
    items: list[dict[str, Any]],
    name_key: str,
    bar_color: str,
    bar_bg: str,
    badge_bg: str,
    badge_color: str,
    extra_key: str | None = None,
) -> str:
    if not items:
        return ""
    max_rial = max((float(x.get("rial") or 0) for x in items), default=1.0) or 1.0
    rows_html = []
    for idx, item in enumerate(items, start=1):
        name = html.escape(str(item.get(name_key) or "—"))
        extra = html.escape(str(item.get(extra_key) or "")) if extra_key else ""
        rial = float(item.get("rial") or 0)
        qty = item.get("qty")
        share = float(item.get("share_pct") or 0)
        width_pct = max(6, min(100, int(round((rial / max_rial) * 100))))

        r_bg, r_fg, r_bd = _rank_badge_style(idx, badge_bg, badge_color)
        sub_label = f' <span style="color:#64748B;font-size:11px;font-weight:normal;">({extra})</span>' if extra else ""
        qty_text = f"{_fa_int(qty)} کارتن" if qty is not None and float(qty or 0) > 0 else ""
        share_pill = _pill_table(_fa_pct(share), bg=bar_bg, fg=badge_color, border=badge_bg, font_size=11, pad="2px 8px")
        divider = "border-bottom:1px solid #E2E8F0;" if idx < len(items) else ""

        rows_html.append(
            f"""
            <tr>
              <td style="padding:11px 0;{divider}font-family:{EMAIL_FONT_FAMILY};">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                  <tr>
                    <td width="28" valign="middle" align="center" bgcolor="{r_bg}" style="background-color:{r_bg};border:1px solid {r_bd};width:28px;height:26px;font-family:{EMAIL_FONT_FAMILY};font-size:12px;font-weight:bold;color:{r_fg};">
                      {_fa_digits(idx)}
                    </td>
                    <td width="10" style="font-size:1px;line-height:1px;">&nbsp;</td>
                    <td valign="middle" style="font-family:{EMAIL_FONT_FAMILY};font-size:13px;font-weight:bold;color:#0F172A;line-height:1.5;">
                      {name}{sub_label}
                    </td>
                    <td align="left" valign="middle" style="padding-right:8px;white-space:nowrap;">
                      <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="left" style="border-collapse:collapse;">
                        <tr>
                          {f'<td style="padding-left:10px;font-family:{EMAIL_FONT_FAMILY};font-size:11px;color:#64748B;white-space:nowrap;">{qty_text}</td>' if qty_text else ''}
                          <td style="padding-left:8px;font-family:{EMAIL_FONT_FAMILY};font-size:13px;font-weight:bold;color:#0F172A;white-space:nowrap;">{_fa_billions(rial)}</td>
                          <td>{share_pill}</td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin-top:7px;">
                  <tr>
                    <td bgcolor="{bar_bg}" style="background-color:{bar_bg};">
                      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                        <tr>
                          <td width="{width_pct}%" height="9" bgcolor="{bar_color}" style="background-color:{bar_color};height:9px;font-size:1px;line-height:1px;">&nbsp;</td>
                          <td height="9" style="height:9px;font-size:1px;line-height:1px;">&nbsp;</td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>"""
        )

    count_badge = _pill_table(f"{_fa_digits(len(items))} مورد برتر", bg=bar_bg, fg=badge_color, border=badge_bg, font_size=11, pad="3px 10px")
    inner = f"""
    {_section_header_html(title, subtitle, accent=bar_color, right_badge_html=count_badge)}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
      {''.join(rows_html)}
    </table>"""
    return _card_wrap_html(inner)


def render_returns_card(
    returns_rial: float,
    rate_pct: float,
    *,
    title: str = "وضعیت و نرخ مرجوعی",
    qty_cartons: float | None = None,
) -> str:
    rate = float(rate_pct or 0)
    if rate >= 5.0:
        status_label = "هشدار بالا"
        color = "#E11D48"
        bg = "#FFF1F2"
        border = "#FECDD3"
        badge_bg = "#FFE4E6"
        badge_fg = "#9F1239"
    elif rate >= 2.0:
        status_label = "نیازمند توجه"
        color = "#D97706"
        bg = "#FFFBEB"
        border = "#FDE68A"
        badge_bg = "#FEF3C7"
        badge_fg = "#92400E"
    else:
        status_label = "وضعیت مطلوب"
        color = "#059669"
        bg = "#ECFDF5"
        border = "#A7F3D0"
        badge_bg = "#DCFCE7"
        badge_fg = "#166534"

    ret_w = max(5, min(100, int(round(rate * 8))))
    status_badge = _pill_table(status_label, bg=badge_bg, fg=badge_fg, border=border, font_size=11, pad="3px 11px")

    qty_cell = ""
    col_w = "50%"
    if qty_cartons is not None:
        col_w = "33%"
        qty_cell = f"""
        <td width="34%" style="padding:12px 14px;border-right:1px solid {border};font-family:{EMAIL_FONT_FAMILY};">
          <div style="font-family:{EMAIL_FONT_FAMILY};font-size:11px;color:#64748B;margin-bottom:3px;">حجم مرجوعی</div>
          <div style="font-family:{EMAIL_FONT_FAMILY};font-size:16px;font-weight:bold;color:#0F172A;">{_fa_int(qty_cartons)} کارتن</div>
        </td>"""

    inner = f"""
    {_section_header_html(title, "نسبت ریالی کالاهای برگشتی به کل فروش ناخالص دوره", accent=color, right_badge_html=status_badge)}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{bg}" style="background-color:{bg};border:1px solid {border};border-collapse:collapse;margin-bottom:12px;">
      <tr>
        <td width="{col_w}" style="padding:12px 14px;font-family:{EMAIL_FONT_FAMILY};">
          <div style="font-family:{EMAIL_FONT_FAMILY};font-size:11px;color:#64748B;margin-bottom:3px;">مبلغ کل مرجوعی</div>
          <div style="font-family:{EMAIL_FONT_FAMILY};font-size:16px;font-weight:bold;color:#0F172A;">{_fa_billions(returns_rial)}</div>
        </td>
        <td width="{col_w}" style="padding:12px 14px;border-right:1px solid {border};font-family:{EMAIL_FONT_FAMILY};">
          <div style="font-family:{EMAIL_FONT_FAMILY};font-size:11px;color:#64748B;margin-bottom:3px;">نرخ مرجوعی</div>
          <div style="font-family:{EMAIL_FONT_FAMILY};font-size:17px;font-weight:bold;color:{color};">{_fa_pct(rate)}</div>
        </td>
        {qty_cell}
      </tr>
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#E2E8F0" style="background-color:#E2E8F0;border-collapse:collapse;">
      <tr>
        <td width="{ret_w}%" height="10" bgcolor="{color}" style="background-color:{color};height:10px;font-size:1px;line-height:1px;">&nbsp;</td>
        <td height="10" style="height:10px;font-size:1px;line-height:1px;">&nbsp;</td>
      </tr>
    </table>"""
    return _card_wrap_html(inner)


def render_anomalies_card(
    anomalies: list[dict[str, Any]],
    *,
    title: str = "رادار هشدارهای ناهنجاری شعب",
    empty_message: str = "ناهنجاری بحرانی در شعب گزارش نشده است.",
) -> str:
    if anomalies:
        high_cnt = sum(1 for a in anomalies if a.get("severity") == "high")
        accent = "#E11D48" if high_cnt > 0 else "#D97706"
        badge_html = _pill_table(
            f"{_fa_digits(len(anomalies))} هشدار فعال",
            bg="#FFE4E6" if high_cnt > 0 else "#FEF3C7",
            fg="#9F1239" if high_cnt > 0 else "#92400E",
            border="#FECDD3" if high_cnt > 0 else "#FDE68A",
            font_size=11,
            pad="3px 10px",
        )
        rows = []
        for a in anomalies:
            is_high = a.get("severity") == "high"
            b_col = "#E11D48" if is_high else "#D97706"
            bg_col = "#FFF1F2" if is_high else "#FFFBEB"
            bd_col = "#FECDD3" if is_high else "#FDE68A"
            tag = "بحرانی" if is_high else "متوسط"
            title_fa = _fa_digits(html.escape(str(a.get("title") or "")))
            rows.append(
                f"""
                <tr>
                  <td style="padding-bottom:8px;font-family:{EMAIL_FONT_FAMILY};">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{bg_col}" style="background-color:{bg_col};border:1px solid {bd_col};border-collapse:collapse;">
                      <tr>
                        <td width="4" bgcolor="{b_col}" style="background-color:{b_col};font-size:1px;line-height:1px;">&nbsp;</td>
                        <td width="72" valign="middle" align="center" style="padding:10px 8px;">
                          {_pill_table(tag, bg=b_col, fg="#FFFFFF", font_size=11, pad="3px 10px")}
                        </td>
                        <td valign="middle" style="padding:10px 4px 10px 14px;font-family:{EMAIL_FONT_FAMILY};font-size:13px;color:#0F172A;line-height:1.7;">
                          {title_fa}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>"""
            )
        body = f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">{"".join(rows)}</table>'
    else:
        accent = "#059669"
        badge_html = _pill_table("وضعیت پایدار", bg="#DCFCE7", fg="#166534", border="#86EFAC", font_size=11, pad="3px 10px")
        body = (
            f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ECFDF5" style="background-color:#ECFDF5;border:1px solid #A7F3D0;border-collapse:collapse;">'
            f'<tr><td style="padding:12px 16px;font-family:{EMAIL_FONT_FAMILY};font-size:13px;color:#065F46;font-weight:bold;">'
            f"✓ {html.escape(empty_message)}</td></tr></table>"
        )

    inner = f"""
    {_section_header_html(title, "پایش خودکار افت غیرعادی فروش روزانه و جهش مرجوعی", accent=accent, right_badge_html=badge_html)}
    {body}"""
    return _card_wrap_html(inner)


def render_data_table(
    *,
    title: str,
    subtitle: str = "",
    headers: list[str],
    rows_html: list[str],
    accent: str = "#059669",
    header_bg: str = "#1E293B",
    header_fg: str = "#FFFFFF",
    border_color: str = "#CBD5E1",
    count_label: str = "",
) -> str:
    if not rows_html:
        return ""
    # Use crisp executive dark slate header when light tint was passed, for high contrast in Outlook
    dark_head_bg = "#1E293B" if header_bg.upper() in {"#F1F5F9", "#F8FAFC", "#FFF1F2", "#FFF7ED", "#EFF6FF", "#EEF2FF"} else header_bg
    dark_head_fg = "#FFFFFF" if dark_head_bg == "#1E293B" else header_fg

    th_cells = "".join(
        f'<th align="right" bgcolor="{dark_head_bg}" style="background-color:{dark_head_bg};padding:10px 10px;font-family:{EMAIL_FONT_FAMILY};font-size:12px;font-weight:bold;color:{dark_head_fg};white-space:nowrap;">{html.escape(h)}</th>'
        for h in headers
    )
    badge = _pill_table(count_label, bg="#F1F5F9", fg="#334155", border="#CBD5E1", font_size=11, pad="3px 10px") if count_label else ""
    inner = f"""
    {_section_header_html(title, subtitle, accent=accent, right_badge_html=badge)}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;border:1px solid {border_color};">
      <tr>
        {th_cells}
      </tr>
      {''.join(rows_html)}
    </table>"""
    return _card_wrap_html(inner, border_color=border_color)


# ---------- Unified Outlook-Native Executive Email Shell ----------


def wrap_report_email(
    *,
    theme_key: str,
    edition_badge: str,
    title: str,
    subtitle: str,
    meta_items: list[tuple[str, str]],
    blocks: list[str],
    cta_url: str,
    cta_label: str,
    preheader: str = "",
    footer_note: str = "ارسال خودکار از سامانه هوش تجاری نبض فروش شرکت کوپا گستر (هلدینگ آماده لذیذ)",
) -> str:
    """Wrap report blocks in the Outlook-native 680px executive HTML email shell."""
    th = get_theme(theme_key)
    body_rows = "\n".join(b for b in blocks if b)
    safe_cta = html.escape(cta_url, quote=True)

    # Preheader hidden in both modern clients and Outlook Desktop
    preheader_html = ""
    if preheader:
        preheader_html = (
            "<!--[if !mso]><!-->"
            f'<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;font-size:0;line-height:0;color:transparent;">'
            f"{html.escape(preheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>"
            "<!--<![endif]-->"
        )

    # Structured 3-column metadata strip with solid hex colors (no rgba!)
    meta_tds = []
    m_len = max(1, len(meta_items))
    m_w = int(100 / m_len)
    for idx, (m_label, m_val) in enumerate(meta_items):
        b_right = f"border-right:1px solid {th['meta_border']};" if idx > 0 else ""
        meta_tds.append(
            f"""
            <td width="{m_w}%" valign="top" bgcolor="{th['meta_bg']}" style="background-color:{th['meta_bg']};padding:10px 14px;{b_right}font-family:{EMAIL_FONT_FAMILY};">
              <div style="font-family:{EMAIL_FONT_FAMILY};font-size:10px;color:{th['pill_text']};margin-bottom:3px;">{html.escape(m_label)}</div>
              <div style="font-family:{EMAIL_FONT_FAMILY};font-size:13px;font-weight:bold;color:#FFFFFF;">{html.escape(m_val)}</div>
            </td>"""
        )

    meta_strip = ""
    if meta_tds:
        meta_strip = f"""
        <tr>
          <td bgcolor="{th['meta_bg']}" style="background-color:{th['meta_bg']};border-top:1px solid {th['meta_border']};padding:0;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
              <tr>{''.join(meta_tds)}</tr>
            </table>
          </td>
        </tr>"""

    edition_pill = _pill_table(edition_badge, bg=th["pill_bg"], fg=th["pill_text"], border=th["meta_border"], font_size=11, pad="3px 12px")

    return f"""<!doctype html>
<html lang="fa" dir="rtl" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <!--[if gte mso 9]>
  <xml>
    <o:OfficeDocumentSettings>
      <o:AllowPNG/>
      <o:PixelsPerInch>96</o:PixelsPerInch>
    </o:OfficeDocumentSettings>
  </xml>
  <![endif]-->
  <style>
    body, table, tr, td, th, div, p, span, h1, h2, h3, a, strong {{
      font-family: {EMAIL_FONT_FAMILY} !important;
    }}
  </style>
</head>
<body dir="rtl" bgcolor="#E2E8F0" style="margin:0;padding:0;background-color:#E2E8F0;font-family:{EMAIL_FONT_FAMILY};color:#0F172A;direction:rtl;text-align:right;">
  {preheader_html}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#E2E8F0" style="background-color:#E2E8F0;border-collapse:collapse;">
    <tr>
      <td align="center" style="padding:24px 12px;">
        <!--[if mso]>
        <table role="presentation" align="center" width="680" cellpadding="0" cellspacing="0" border="0" style="width:680px;border-collapse:collapse;">
          <tr><td>
        <![endif]-->
        <table role="presentation" width="680" cellpadding="0" cellspacing="0" border="0" bgcolor="#F1F5F9" style="width:100%;max-width:680px;margin:0 auto;background-color:#F1F5F9;border:1px solid #CBD5E1;border-collapse:collapse;font-family:{EMAIL_FONT_FAMILY};">
          <!-- Top Accent Bar -->
          <tr>
            <td height="5" bgcolor="{th['top_strip']}" style="background-color:{th['top_strip']};height:5px;font-size:1px;line-height:1px;">&nbsp;</td>
          </tr>
          <!-- Tier 1: Brand Top Bar -->
          <tr>
            <td bgcolor="{th['brand_bar']}" style="background-color:{th['brand_bar']};padding:12px 24px;font-family:{EMAIL_FONT_FAMILY};">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                <tr>
                  <td valign="middle" style="font-family:{EMAIL_FONT_FAMILY};font-size:13px;font-weight:bold;color:#FFFFFF;">
                    ◆ &nbsp;نبض فروش کوپا گستر
                  </td>
                  <td align="left" valign="middle">
                    {edition_pill}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Tier 2: Executive Title Masthead -->
          <tr>
            <td bgcolor="{th['header_bg']}" style="background-color:{th['header_bg']};padding:22px 24px 20px 24px;font-family:{EMAIL_FONT_FAMILY};">
              <h1 style="margin:0 0 6px 0;font-family:{EMAIL_FONT_FAMILY};font-size:21px;font-weight:bold;color:#FFFFFF;line-height:1.45;">
                {html.escape(title)}
              </h1>
              <div style="font-family:{EMAIL_FONT_FAMILY};font-size:12px;color:{th['pill_text']};line-height:1.7;">
                {html.escape(subtitle)}
              </div>
            </td>
          </tr>
          <!-- Tier 3: Structured Metadata Strip -->
          {meta_strip}
          <tr><td height="18" style="height:18px;font-size:1px;line-height:1px;">&nbsp;</td></tr>
          {body_rows}
          <!-- Bulletproof CTA Card -->
          <tr>
            <td style="padding:2px 22px 20px 22px;font-family:{EMAIL_FONT_FAMILY};">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#FFFFFF" style="background-color:#FFFFFF;border:1px solid #CBD5E1;border-collapse:collapse;">
                <tr>
                  <td align="center" style="padding:20px 20px 22px 20px;font-family:{EMAIL_FONT_FAMILY};">
                    <div style="font-family:{EMAIL_FONT_FAMILY};font-size:13px;color:#475569;margin-bottom:14px;">
                      برای تحلیل تعاملی، فیلترهای پیشرفته و مشاهده جزئیات لحظه‌ای وارد داشبورد شوید
                    </div>
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="border-collapse:collapse;">
                      <tr>
                        <td align="center" bgcolor="{th['accent']}" style="background-color:{th['accent']};border:1px solid {th['accent_dark']};border-radius:8px;">
                          <a href="{safe_cta}" target="_blank" style="display:inline-block;padding:12px 30px;font-family:{EMAIL_FONT_FAMILY};font-size:14px;font-weight:bold;color:#FFFFFF;text-decoration:none;">
                            {html.escape(cta_label)} &nbsp;←
                          </a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Corporate Footer -->
          <tr>
            <td bgcolor="#E2E8F0" style="background-color:#E2E8F0;border-top:1px solid #CBD5E1;padding:14px 24px 18px 24px;text-align:center;font-family:{EMAIL_FONT_FAMILY};">
              <div style="font-family:{EMAIL_FONT_FAMILY};font-size:11px;font-weight:bold;color:#334155;margin-bottom:4px;">
                {html.escape(footer_note)}
              </div>
              <div style="font-family:{EMAIL_FONT_FAMILY};font-size:10px;color:#64748B;">
                copadash.amadehlaziz.com • محرمانه و اختصاصی مدیران
              </div>
            </td>
          </tr>
        </table>
        <!--[if mso]>
          </td></tr>
        </table>
        <![endif]-->
      </td>
    </tr>
  </table>
</body>
</html>"""
