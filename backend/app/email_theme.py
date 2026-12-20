"""Unified Executive HTML Email Design System for SR Sales Dashboard (نبض فروش کوپا گستر).

Design principles:
- 100% Outlook Desktop, Exchange OWA, Gmail, and Apple Mail compatible:
  pure table-based layout, inline styles, solid color fallbacks for gradients,
  zero <svg>, zero <canvas>, zero external blocked images.
- Preserves B Koodak (`EMAIL_FONT_FAMILY`) across every element for consistent Persian typography.
- Executive visual hierarchy: rich brand header with monogram & metadata strip,
  elevated white cards on soft canvas, Gold/Silver/Bronze podium ranking badges,
  summary-enriched 7-day column charts, MoM delta tiles, and polished RTL tables.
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


# ---------- Cohesive Executive Palettes ----------

EMAIL_THEMES: dict[str, dict[str, str]] = {
    "executive_kg": {
        "header_bg": "#064E3B",
        "header_grad": "linear-gradient(135deg,#022C22 0%,#064E3B 55%,#065F46 100%)",
        "top_strip": "#F59E0B",
        "accent": "#059669",
        "accent_dark": "#047857",
        "accent_soft": "#34D399",
        "accent_tint": "#ECFDF5",
        "accent_border": "#A7F3D0",
        "pill_bg": "#065F46",
        "pill_text": "#A7F3D0",
    },
    "executive_ch": {
        "header_bg": "#0C4A6E",
        "header_grad": "linear-gradient(135deg,#082F49 0%,#0C4A6E 55%,#075985 100%)",
        "top_strip": "#38BDF8",
        "accent": "#0284C7",
        "accent_dark": "#0369A1",
        "accent_soft": "#38BDF8",
        "accent_tint": "#F0F9FF",
        "accent_border": "#BAE6FD",
        "pill_bg": "#075985",
        "pill_text": "#BAE6FD",
    },
    "branch_kg": {
        "header_bg": "#064E3B",
        "header_grad": "linear-gradient(135deg,#022C22 0%,#064E3B 55%,#047857 100%)",
        "top_strip": "#10B981",
        "accent": "#059669",
        "accent_dark": "#047857",
        "accent_soft": "#34D399",
        "accent_tint": "#ECFDF5",
        "accent_border": "#A7F3D0",
        "pill_bg": "#065F46",
        "pill_text": "#A7F3D0",
    },
    "supervisor_kg": {
        "header_bg": "#1E3A8A",
        "header_grad": "linear-gradient(135deg,#172554 0%,#1E3A8A 55%,#1D4ED8 100%)",
        "top_strip": "#60A5FA",
        "accent": "#2563EB",
        "accent_dark": "#1D4ED8",
        "accent_soft": "#60A5FA",
        "accent_tint": "#EFF6FF",
        "accent_border": "#BFDBFE",
        "pill_bg": "#1E40AF",
        "pill_text": "#BFDBFE",
    },
    "vip": {
        "header_bg": "#312E81",
        "header_grad": "linear-gradient(135deg,#1E1B4B 0%,#312E81 55%,#3730A3 100%)",
        "top_strip": "#F59E0B",
        "accent": "#4F46E5",
        "accent_dark": "#4338CA",
        "accent_soft": "#A5B4FC",
        "accent_tint": "#EEF2FF",
        "accent_border": "#C7D2FE",
        "pill_bg": "#3730A3",
        "pill_text": "#FDE68A",
    },
    "business_manager": {
        "header_bg": "#115E59",
        "header_grad": "linear-gradient(135deg,#042F2E 0%,#115E59 55%,#0F766E 100%)",
        "top_strip": "#2DD4BF",
        "accent": "#0D9488",
        "accent_dark": "#0F766E",
        "accent_soft": "#5EEAD4",
        "accent_tint": "#F0FDFA",
        "accent_border": "#99F6E4",
        "pill_bg": "#0F766E",
        "pill_text": "#99F6E4",
    },
}


def get_theme(key: str) -> dict[str, str]:
    return EMAIL_THEMES.get(key, EMAIL_THEMES["executive_kg"])


# ---------- Shared Structural Helpers ----------


def _section_header_html(
    title: str,
    subtitle: str = "",
    *,
    accent: str = "#059669",
    right_badge_html: str = "",
) -> str:
    sub_div = (
        f'<div style="font-family:{EMAIL_FONT_FAMILY};font-size:11px;color:#64748B;margin-top:2px;line-height:1.6;">'
        f"{html.escape(subtitle)}</div>"
        if subtitle
        else ""
    )
    badge_td = (
        f'<td align="left" valign="middle" style="font-family:{EMAIL_FONT_FAMILY};white-space:nowrap;padding-right:8px;">'
        f"{right_badge_html}</td>"
        if right_badge_html
        else ""
    )
    return f"""
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin-bottom:14px;">
      <tr>
        <td width="4" valign="top" style="background:{accent};border-radius:4px;font-size:1px;line-height:1px;">&nbsp;</td>
        <td valign="middle" style="padding-right:10px;font-family:{EMAIL_FONT_FAMILY};">
          <div style="font-family:{EMAIL_FONT_FAMILY};font-size:15px;font-weight:bold;color:#0F172A;line-height:1.5;">{html.escape(title)}</div>
          {sub_div}
        </td>
        {badge_td}
      </tr>
    </table>"""


def _card_wrap_html(inner_html: str, *, border_color: str = "#E2E8F0", bg: str = "#FFFFFF") -> str:
    return f"""
    <tr>
      <td style="padding:0 22px 16px 22px;font-family:{EMAIL_FONT_FAMILY};">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:{bg};border:1px solid {border_color};border-radius:16px;border-collapse:separate;box-shadow:0 2px 10px rgba(15,23,42,0.04);">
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
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FFFFFF;border:1px solid #E2E8F0;border-right:4px solid {accent};border-radius:12px;">
          <tr>
            <td style="padding:12px 16px;font-family:{EMAIL_FONT_FAMILY};font-size:13px;color:#334155;line-height:1.85;">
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
    return f"""
    <tr>
      <td style="padding:0 22px 16px 22px;font-family:{EMAIL_FONT_FAMILY};">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FFFBEB;border:1px solid #FDE68A;border-right:4px solid #D97706;border-radius:14px;">
          <tr>
            <td style="padding:14px 18px;font-family:{EMAIL_FONT_FAMILY};">
              <div style="margin-bottom:6px;">
                <span style="display:inline-block;padding:2px 10px;border-radius:999px;background:#FEF3C7;color:#92400E;border:1px solid #FCD34D;font-family:{EMAIL_FONT_FAMILY};font-size:11px;font-weight:bold;">یادداشت مدیریتی</span>
              </div>
              <div style="font-family:{EMAIL_FONT_FAMILY};font-size:13px;color:#78350F;line-height:1.9;">
                {html.escape(note_clean)}
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>"""


def render_kpi_grid(cards: list[tuple[str, str, str, str, str]]) -> str:
    """Render a 2-column executive KPI grid.

    Each tuple: (label, primary_value, subtitle, accent_color, soft_tint_bg).
    """
    if not cards:
        return ""
    rows_html = []
    for i in range(0, len(cards), 2):
        pair = cards[i : i + 2]
        tds = []
        for label, val, sub, color, bg in pair:
            tds.append(
                f"""
                <td width="50%" valign="top" style="padding:5px;font-family:{EMAIL_FONT_FAMILY};">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FFFFFF;border:1px solid #E2E8F0;border-radius:14px;overflow:hidden;border-collapse:separate;box-shadow:0 2px 8px rgba(15,23,42,0.03);">
                    <tr>
                      <td style="height:4px;background:{color};font-size:1px;line-height:1px;">&nbsp;</td>
                    </tr>
                    <tr>
                      <td style="padding:14px 15px 13px 15px;font-family:{EMAIL_FONT_FAMILY};">
                        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                          <tr>
                            <td style="font-family:{EMAIL_FONT_FAMILY};font-size:12px;color:#475569;padding-bottom:6px;">
                              <span style="display:inline-block;width:7px;height:7px;border-radius:999px;background:{color};margin-left:6px;vertical-align:middle;">&nbsp;</span>{html.escape(label)}
                            </td>
                          </tr>
                          <tr>
                            <td style="font-family:{EMAIL_FONT_FAMILY};font-size:20px;font-weight:bold;color:#0F172A;padding-bottom:7px;line-height:1.3;">
                              {html.escape(val)}
                            </td>
                          </tr>
                          <tr>
                            <td style="font-family:{EMAIL_FONT_FAMILY};">
                              <span style="display:inline-block;padding:2px 9px;border-radius:999px;background:{bg};color:{color};font-family:{EMAIL_FONT_FAMILY};font-size:11px;font-weight:bold;">
                                {html.escape(sub)}
                              </span>
                            </td>
                          </tr>
                        </table>
                      </td>
                    </tr>
                  </table>
                </td>"""
            )
        if len(pair) == 1:
            tds.append('<td width="50%" style="padding:5px;">&nbsp;</td>')
        rows_html.append(f"<tr>{''.join(tds)}</tr>")

    return f"""
    <tr>
      <td style="padding:0 17px 14px 17px;font-family:{EMAIL_FONT_FAMILY};">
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
        g_bg = "#DCFCE7" if g_pos else "#FFE4E6"
        g_fg = "#166534" if g_pos else "#9F1239"
        g_bd = "#86EFAC" if g_pos else "#FECDD3"
        g_badge = (
            f'<span style="display:inline-block;padding:4px 11px;border-radius:999px;'
            f"background:{g_bg};color:{g_fg};border:1px solid {g_bd};"
            f'font-size:12px;font-weight:bold;font-family:{EMAIL_FONT_FAMILY};">'
            f"{arrow} {'+' if g_pos else ''}{_fa_pct(g)} {'رشد' if g_pos else 'کاهش'}</span>"
        )
    else:
        g_badge = ""

    cur_label = str(mc.get("current_label") or "ماه جاری")
    prev_label = str(mc.get("prev_label") or "")

    summary_tiles = f"""
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;margin-bottom:14px;">
      <tr>
        <td width="50%" valign="top" style="padding-left:6px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:{accent_tint};border:1px solid {accent};border-radius:12px;">
            <tr>
              <td style="padding:11px 13px;font-family:{EMAIL_FONT_FAMILY};">
                <div style="font-family:{EMAIL_FONT_FAMILY};font-size:11px;color:#475569;margin-bottom:3px;">{html.escape(cur_label)} (ماه جاری)</div>
                <div style="font-family:{EMAIL_FONT_FAMILY};font-size:17px;font-weight:bold;color:{accent};">{_fa_billions(cur_r)}</div>
              </td>
            </tr>
          </table>
        </td>
        <td width="50%" valign="top" style="padding-right:6px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;">
            <tr>
              <td style="padding:11px 13px;font-family:{EMAIL_FONT_FAMILY};">
                <div style="font-family:{EMAIL_FONT_FAMILY};font-size:11px;color:#64748B;margin-bottom:3px;">{html.escape(prev_label or 'ماه قبل')} (ماه قبل)</div>
                <div style="font-family:{EMAIL_FONT_FAMILY};font-size:17px;font-weight:bold;color:#334155;">{_fa_billions(prev_r) if prev_label else '—'}</div>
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
        prev_bar_html = f"""
        <tr>
          <td style="padding-top:10px;font-family:{EMAIL_FONT_FAMILY};font-size:12px;color:#64748B;">{html.escape(prev_label)}</td>
          <td align="left" style="padding-top:10px;font-family:{EMAIL_FONT_FAMILY};font-size:12px;font-weight:bold;color:#475569;">{_fa_billions(prev_r)}</td>
        </tr>
        <tr>
          <td colspan="2" style="padding-top:5px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F1F5F9;border-radius:999px;height:10px;">
              <tr>
                <td width="{prev_w}%" style="background:#94A3B8;height:10px;border-radius:999px;font-size:1px;line-height:1px;">&nbsp;</td>
                <td style="height:10px;font-size:1px;line-height:1px;">&nbsp;</td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td colspan="2" style="padding-top:10px;font-family:{EMAIL_FONT_FAMILY};font-size:11px;color:#64748B;">
            تغییر خالص نسبت به ماه قبل:
            <strong style="color:{diff_color};">{diff_sign}{_fa_billions(abs(diff_r))}</strong>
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
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:{accent_tint};border-radius:999px;height:11px;">
            <tr>
              <td width="{cur_w}%" style="background:{accent};height:11px;border-radius:999px;font-size:1px;line-height:1px;">&nbsp;</td>
              <td style="height:11px;font-size:1px;line-height:1px;">&nbsp;</td>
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
        h_px = max(16, int(round((rial / max_rial) * 102)))
        is_peak = rial >= max_rial * 0.999
        is_last = idx == len(days) - 1
        bar_c = primary if (is_peak or is_last) else soft
        val_short = _fa_digits(f"{rial / 1_000_000_000.0:.1f}")
        top_tag = ""
        if is_peak:
            top_tag = (
                f'<div style="margin-bottom:3px;"><span style="display:inline-block;padding:1px 6px;border-radius:999px;'
                f'background:#FEF3C7;color:#B45309;font-family:{EMAIL_FONT_FAMILY};font-size:9px;font-weight:bold;">اوج</span></div>'
            )
        elif is_last:
            top_tag = (
                f'<div style="margin-bottom:3px;"><span style="display:inline-block;padding:1px 6px;border-radius:999px;'
                f'background:#E0F2FE;color:#0369A1;font-family:{EMAIL_FONT_FAMILY};font-size:9px;font-weight:bold;">آخرین</span></div>'
            )

        cols_html.append(
            f"""
            <td width="{col_w}%" valign="bottom" align="center" style="padding:0 4px;font-family:{EMAIL_FONT_FAMILY};">
              {top_tag}
              <div style="font-family:{EMAIL_FONT_FAMILY};font-size:11px;font-weight:bold;color:{'#0F172A' if (is_peak or is_last) else '#475569'};margin-bottom:5px;">{val_short}</div>
              <table role="presentation" width="68%" cellpadding="0" cellspacing="0" border="0" align="center" style="border-collapse:collapse;">
                <tr>
                  <td height="{h_px}" style="background:{bar_c};height:{h_px}px;border-radius:7px 7px 2px 2px;font-size:1px;line-height:1px;">&nbsp;</td>
                </tr>
              </table>
              <div style="font-family:{EMAIL_FONT_FAMILY};font-size:10px;color:{'#0F172A' if is_last else '#64748B'};font-weight:{'bold' if is_last else 'normal'};margin-top:7px;white-space:nowrap;">{html.escape(str(d.get('label') or ''))}</div>
            </td>"""
        )

    unit_badge = (
        f'<span style="display:inline-block;padding:3px 10px;border-radius:999px;background:#F1F5F9;color:#475569;'
        f'font-family:{EMAIL_FONT_FAMILY};font-size:11px;font-weight:bold;">میلیارد ریال (م.ر)</span>'
    )

    stats_strip = f"""
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;margin-bottom:14px;">
      <tr>
        <td width="33%" align="center" style="padding:9px 6px;border-left:1px solid #E2E8F0;font-family:{EMAIL_FONT_FAMILY};">
          <div style="font-family:{EMAIL_FONT_FAMILY};font-size:10px;color:#64748B;margin-bottom:2px;">مجموع بازه</div>
          <div style="font-family:{EMAIL_FONT_FAMILY};font-size:13px;font-weight:bold;color:#0F172A;">{_fa_billions(total_rial)}</div>
        </td>
        <td width="33%" align="center" style="padding:9px 6px;border-left:1px solid #E2E8F0;font-family:{EMAIL_FONT_FAMILY};">
          <div style="font-family:{EMAIL_FONT_FAMILY};font-size:10px;color:#64748B;margin-bottom:2px;">میانگین روزانه</div>
          <div style="font-family:{EMAIL_FONT_FAMILY};font-size:13px;font-weight:bold;color:{primary};">{_fa_billions(avg_rial)}</div>
        </td>
        <td width="34%" align="center" style="padding:9px 6px;font-family:{EMAIL_FONT_FAMILY};">
          <div style="font-family:{EMAIL_FONT_FAMILY};font-size:10px;color:#64748B;margin-bottom:2px;">اوج فروش روزانه</div>
          <div style="font-family:{EMAIL_FONT_FAMILY};font-size:13px;font-weight:bold;color:#B45309;">{_fa_billions(max_rial)}</div>
        </td>
      </tr>
    </table>"""

    inner = f"""
    {_section_header_html(title, "ستون پررنگ نشان‌دهنده آخرین روز کاری یا اوج فروش دوره است", accent=primary, right_badge_html=unit_badge)}
    {stats_strip}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FAFBFD;border:1px solid #F1F5F9;border-radius:12px;">
      <tr>
        <td style="padding:14px 8px 10px 8px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
            <tr>
              {''.join(cols_html)}
            </tr>
          </table>
        </td>
      </tr>
    </table>"""
    return _card_wrap_html(inner)


def _rank_badge_style(idx: int, default_bg: str, default_fg: str) -> tuple[str, str, str]:
    if idx == 1:
        return "#FEF3C7", "#B45309", "#FCD34D"
    if idx == 2:
        return "#F1F5F9", "#334155", "#CBD5E1"
    if idx == 3:
        return "#FFEDD5", "#C2410C", "#FDBA74"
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
        qty_pill = (
            f'<span style="color:#64748B;font-size:11px;margin-left:6px;">{_fa_int(qty)} کارتن</span>'
            if qty is not None and float(qty or 0) > 0
            else ""
        )
        divider = "border-bottom:1px solid #F1F5F9;" if idx < len(items) else ""

        rows_html.append(
            f"""
            <tr>
              <td style="padding:10px 0;{divider}font-family:{EMAIL_FONT_FAMILY};">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
                  <tr>
                    <td style="font-family:{EMAIL_FONT_FAMILY};font-size:13px;font-weight:bold;color:#0F172A;padding-bottom:6px;">
                      <span style="display:inline-block;width:22px;height:22px;line-height:22px;text-align:center;border-radius:7px;background:{r_bg};color:{r_fg};border:1px solid {r_bd};font-size:11px;font-weight:bold;margin-left:8px;">{_fa_digits(idx)}</span>{name}{sub_label}
                    </td>
                    <td align="left" style="font-family:{EMAIL_FONT_FAMILY};font-size:12px;color:#334155;white-space:nowrap;padding-bottom:6px;">
                      {qty_pill}
                      <strong style="color:#0F172A;font-size:13px;">{_fa_billions(rial)}</strong>
                      <span style="display:inline-block;margin-right:6px;padding:2px 8px;border-radius:999px;background:{bar_bg};color:{badge_color};font-size:11px;font-weight:bold;">{_fa_pct(share)}</span>
                    </td>
                  </tr>
                  <tr>
                    <td colspan="2" style="padding:0;">
                      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:{bar_bg};border-radius:999px;overflow:hidden;height:9px;">
                        <tr>
                          <td width="{width_pct}%" style="background:{bar_color};height:9px;border-radius:999px;font-size:1px;line-height:1px;">&nbsp;</td>
                          <td style="height:9px;font-size:1px;line-height:1px;">&nbsp;</td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>"""
        )

    count_badge = (
        f'<span style="display:inline-block;padding:3px 10px;border-radius:999px;background:{bar_bg};color:{badge_color};'
        f'font-family:{EMAIL_FONT_FAMILY};font-size:11px;font-weight:bold;">{_fa_digits(len(items))} مورد برتر</span>'
    )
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
    status_badge = (
        f'<span style="display:inline-block;padding:3px 11px;border-radius:999px;background:{badge_bg};color:{badge_fg};'
        f'border:1px solid {border};font-family:{EMAIL_FONT_FAMILY};font-size:11px;font-weight:bold;">{status_label}</span>'
    )

    qty_cell = ""
    col_w = "50%"
    if qty_cartons is not None:
        col_w = "33%"
        qty_cell = f"""
        <td width="34%" style="padding:10px 12px;border-right:1px solid {border};font-family:{EMAIL_FONT_FAMILY};">
          <div style="font-family:{EMAIL_FONT_FAMILY};font-size:11px;color:#64748B;margin-bottom:2px;">حجم مرجوعی</div>
          <div style="font-family:{EMAIL_FONT_FAMILY};font-size:15px;font-weight:bold;color:#0F172A;">{_fa_int(qty_cartons)} کارتن</div>
        </td>"""

    inner = f"""
    {_section_header_html(title, "نسبت ریالی کالاهای برگشتی به کل فروش ناخالص دوره", accent=color, right_badge_html=status_badge)}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:{bg};border:1px solid {border};border-radius:12px;margin-bottom:12px;">
      <tr>
        <td width="{col_w}" style="padding:10px 12px;font-family:{EMAIL_FONT_FAMILY};">
          <div style="font-family:{EMAIL_FONT_FAMILY};font-size:11px;color:#64748B;margin-bottom:2px;">مبلغ کل مرجوعی</div>
          <div style="font-family:{EMAIL_FONT_FAMILY};font-size:15px;font-weight:bold;color:#0F172A;">{_fa_billions(returns_rial)}</div>
        </td>
        <td width="{col_w}" style="padding:10px 12px;border-right:1px solid {border};font-family:{EMAIL_FONT_FAMILY};">
          <div style="font-family:{EMAIL_FONT_FAMILY};font-size:11px;color:#64748B;margin-bottom:2px;">نرخ مرجوعی</div>
          <div style="font-family:{EMAIL_FONT_FAMILY};font-size:16px;font-weight:bold;color:{color};">{_fa_pct(rate)}</div>
        </td>
        {qty_cell}
      </tr>
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F1F5F9;border-radius:999px;height:10px;">
      <tr>
        <td width="{ret_w}%" style="background:{color};height:10px;border-radius:999px;font-size:1px;line-height:1px;">&nbsp;</td>
        <td style="height:10px;font-size:1px;line-height:1px;">&nbsp;</td>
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
        badge_bg = "#FFE4E6" if high_cnt > 0 else "#FEF3C7"
        badge_fg = "#9F1239" if high_cnt > 0 else "#92400E"
        badge_html = (
            f'<span style="display:inline-block;padding:3px 10px;border-radius:999px;background:{badge_bg};color:{badge_fg};'
            f'font-family:{EMAIL_FONT_FAMILY};font-size:11px;font-weight:bold;">{_fa_digits(len(anomalies))} هشدار فعال</span>'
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
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:{bg_col};border:1px solid {bd_col};border-right:4px solid {b_col};border-radius:10px;">
                      <tr>
                        <td style="padding:10px 13px;font-family:{EMAIL_FONT_FAMILY};font-size:13px;color:#0F172A;line-height:1.75;">
                          <span style="display:inline-block;padding:1px 9px;border-radius:999px;background:{b_col};color:#FFFFFF;font-size:11px;font-weight:bold;margin-left:8px;">{tag}</span>{title_fa}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>"""
            )
        body = f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">{"".join(rows)}</table>'
    else:
        accent = "#059669"
        badge_html = (
            f'<span style="display:inline-block;padding:3px 10px;border-radius:999px;background:#DCFCE7;color:#166534;'
            f'font-family:{EMAIL_FONT_FAMILY};font-size:11px;font-weight:bold;">وضعیت پایدار</span>'
        )
        body = (
            f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ECFDF5;border:1px solid #A7F3D0;border-radius:10px;">'
            f'<tr><td style="padding:11px 14px;font-family:{EMAIL_FONT_FAMILY};font-size:13px;color:#065F46;font-weight:bold;">'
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
    header_bg: str = "#F1F5F9",
    header_fg: str = "#334155",
    border_color: str = "#E2E8F0",
    count_label: str = "",
) -> str:
    if not rows_html:
        return ""
    th_cells = "".join(
        f'<th align="right" style="padding:9px 10px;font-family:{EMAIL_FONT_FAMILY};font-size:11px;font-weight:bold;color:{header_fg};border-bottom:2px solid {border_color};white-space:nowrap;">{html.escape(h)}</th>'
        for h in headers
    )
    badge = (
        f'<span style="display:inline-block;padding:3px 10px;border-radius:999px;background:{header_bg};color:{header_fg};'
        f'font-family:{EMAIL_FONT_FAMILY};font-size:11px;font-weight:bold;">{html.escape(count_label)}</span>'
        if count_label
        else ""
    )
    inner = f"""
    {_section_header_html(title, subtitle, accent=accent, right_badge_html=badge)}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;border:1px solid {border_color};border-radius:10px;overflow:hidden;">
      <tr style="background:{header_bg};">
        {th_cells}
      </tr>
      {''.join(rows_html)}
    </table>"""
    return _card_wrap_html(inner, border_color=border_color)


# ---------- Unified Luxury Email Shell ----------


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
    """Wrap report blocks in the unified executive HTML email shell."""
    th = get_theme(theme_key)
    body_rows = "\n".join(b for b in blocks if b)
    safe_cta = html.escape(cta_url, quote=True)

    preheader_html = ""
    if preheader:
        preheader_html = (
            f'<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;font-size:1px;line-height:1px;">'
            f"{html.escape(preheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>"
        )

    # Metadata bar inside hero header
    meta_tds = []
    m_len = max(1, len(meta_items))
    m_w = int(100 / m_len)
    for idx, (m_label, m_val) in enumerate(meta_items):
        b_right = "border-right:1px solid rgba(255,255,255,0.16);" if idx > 0 else ""
        meta_tds.append(
            f"""
            <td width="{m_w}%" valign="top" style="padding:8px 12px;{b_right}font-family:{EMAIL_FONT_FAMILY};">
              <div style="font-family:{EMAIL_FONT_FAMILY};font-size:10px;color:{th['pill_text']};margin-bottom:2px;">{html.escape(m_label)}</div>
              <div style="font-family:{EMAIL_FONT_FAMILY};font-size:12px;font-weight:bold;color:#FFFFFF;">{html.escape(m_val)}</div>
            </td>"""
        )

    meta_strip = ""
    if meta_tds:
        meta_strip = f"""
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:16px;background:rgba(255,255,255,0.09);border:1px solid rgba(255,255,255,0.16);border-radius:12px;border-collapse:separate;">
          <tr>{''.join(meta_tds)}</tr>
        </table>"""

    return f"""<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <style>
    body, table, tr, td, th, div, p, span, h1, h2, h3, a, strong {{
      font-family: {EMAIL_FONT_FAMILY} !important;
    }}
  </style>
</head>
<body dir="rtl" style="margin:0;padding:26px 12px;background:#EEF2F6;font-family:{EMAIL_FONT_FAMILY};color:#0F172A;direction:rtl;text-align:right;">
  {preheader_html}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:700px;margin:0 auto;background:#F6F8FB;border:1px solid #CBD5E1;border-radius:20px;overflow:hidden;border-collapse:separate;box-shadow:0 12px 32px rgba(15,23,42,0.10);font-family:{EMAIL_FONT_FAMILY};">
    <!-- Top Luxury Accent Hairline -->
    <tr>
      <td style="height:4px;background:{th['top_strip']};font-size:1px;line-height:1px;">&nbsp;</td>
    </tr>
    <!-- Executive Hero Header -->
    <tr>
      <td bgcolor="{th['header_bg']}" style="background-color:{th['header_bg']};background:{th['header_grad']};padding:24px 26px 22px 26px;font-family:{EMAIL_FONT_FAMILY};">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:14px;">
          <tr>
            <td valign="middle" style="font-family:{EMAIL_FONT_FAMILY};">
              <span style="display:inline-block;padding:4px 12px;border-radius:999px;background:{th['pill_bg']};border:1px solid rgba(255,255,255,0.22);color:{th['pill_text']};font-family:{EMAIL_FONT_FAMILY};font-size:11px;font-weight:bold;">
                ◆ نبض فروش کوپا گستر
              </span>
            </td>
            <td align="left" valign="middle" style="font-family:{EMAIL_FONT_FAMILY};">
              <span style="display:inline-block;padding:4px 11px;border-radius:999px;background:rgba(255,255,255,0.12);color:#FFFFFF;font-family:{EMAIL_FONT_FAMILY};font-size:11px;font-weight:bold;">
                {html.escape(edition_badge)}
              </span>
            </td>
          </tr>
        </table>
        <h1 style="margin:0 0 6px 0;font-family:{EMAIL_FONT_FAMILY};font-size:21px;font-weight:bold;color:#FFFFFF;line-height:1.45;">
          {html.escape(title)}
        </h1>
        <div style="font-family:{EMAIL_FONT_FAMILY};font-size:12px;color:#CBD5E1;line-height:1.7;">
          {html.escape(subtitle)}
        </div>
        {meta_strip}
      </td>
    </tr>
    <tr><td style="height:18px;font-size:1px;line-height:1px;">&nbsp;</td></tr>
    {body_rows}
    <!-- Elevated CTA Card -->
    <tr>
      <td style="padding:4px 22px 20px 22px;font-family:{EMAIL_FONT_FAMILY};">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;">
          <tr>
            <td align="center" style="padding:20px 20px 18px 20px;font-family:{EMAIL_FONT_FAMILY};">
              <div style="font-family:{EMAIL_FONT_FAMILY};font-size:13px;color:#475569;margin-bottom:12px;">
                برای تحلیل تعاملی، فیلترهای پیشرفته و مشاهده جزئیات لحظه‌ای وارد داشبورد شوید
              </div>
              <a href="{safe_cta}" style="display:inline-block;padding:12px 30px;background-color:{th['accent']};background:linear-gradient(135deg,{th['accent']} 0%,{th['accent_dark']} 100%);color:#FFFFFF;text-decoration:none;border-radius:12px;font-family:{EMAIL_FONT_FAMILY};font-size:14px;font-weight:bold;box-shadow:0 4px 12px rgba(15,23,42,0.14);">
                {html.escape(cta_label)} ←
              </a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <!-- Corporate Footer -->
    <tr>
      <td style="padding:14px 24px 18px 24px;background:#EEF2F6;border-top:1px solid #E2E8F0;text-align:center;font-family:{EMAIL_FONT_FAMILY};">
        <div style="font-family:{EMAIL_FONT_FAMILY};font-size:11px;font-weight:bold;color:#475569;margin-bottom:3px;">
          {html.escape(footer_note)}
        </div>
        <div style="font-family:{EMAIL_FONT_FAMILY};font-size:10px;color:#64748B;">
          copadash.amadehlaziz.com • محرمانه و اختصاصی مدیران
        </div>
      </td>
    </tr>
  </table>
</body>
</html>"""
