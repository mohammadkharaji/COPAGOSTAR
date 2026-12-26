import { useEffect, useState } from 'react'
import { Compass, History } from 'lucide-react'
import { send, useApi } from '../api'
import { useAppearance } from '../AppearanceContext'
import { fa } from '../format'
import { AppleCard } from '../ui'
import { confirmDialog } from '../components/ConfirmDialog'

export const KNOWN_ACTIONS = [
  'login', 'login.failed', 'login.blocked', 'logout', 'session.revoke',
  'role.create', 'role.update', 'role.delete', 'role.defaults',
  'user.create', 'user.update', 'user.deactivate', 'user.reset_password', 'user.change_own_password',
  'user.welcome_email.sent', 'user.welcome_email.failed', 'user.reset_email.sent', 'user.reset_email.failed',
  'widget_token.revoke', 'widget_token.block', 'widget_token.unblock',
  'ip_range.create', 'ip_range.update', 'ip_range.delete', 'security.block', 'security.unblock',
  'club.plan.create', 'club.plan.delete',
]
const AUDIT_PAGE = 50

export const when = (ts) => {
  const d = new Date(ts)
  return Number.isNaN(d.getTime()) ? ts : d.toLocaleString('fa-IR')
}

export function useAction() {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const run = async (fn, ok) => {
    setBusy(true)
    setMsg(null)
    try {
      const r = await fn()
      setMsg({ tone: 'ok', text: typeof ok === 'function' ? ok(r) : ok })
      return true
    } catch (e) {
      setMsg({ tone: 'err', text: e.message })
      return false
    } finally {
      setBusy(false)
    }
  }
  return { busy, msg, setMsg, run }
}

export function Msg({ msg }) {
  if (!msg) return null
  const ok = msg.tone === 'ok'
  return (
    <div className={`px-4 py-3 rounded-2xl text-xs font-semibold flex items-center justify-between mb-4 ${
      ok ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-800' : 'bg-rose-500/10 border border-rose-500/20 text-rose-800'
    }`} role={ok ? 'status' : 'alert'}>
      <span>{msg.text}</span>
    </div>
  )
}

export function AuditTab() {
  const { isDark } = useAppearance()
  const [draft, setDraft] = useState({ actor: '', action: '' })
  const [applied, setApplied] = useState({ actor: '', action: '' })
  const [offset, setOffset] = useState(0)
  const audit = useApi('/admin/audit', { limit: AUDIT_PAGE, offset, actor: applied.actor, action: applied.action })
  const apply = (e) => {
    e.preventDefault()
    const next = { actor: draft.actor.trim(), action: draft.action.trim() }
    setOffset(0)
    setApplied(next)
  }
  const reset = () => { setDraft({ actor: '', action: '' }); setApplied({ actor: '', action: '' }); setOffset(0) }
  const d = audit.data
  const count = d?.count ?? 0
  const last = Math.min(offset + AUDIT_PAGE, count)
  return (
    <AppleCard
      title="گزارش رویدادها (Audit Logs)"
      subtitle="ثبت تمامی ورودها، تغییرات کاربران و نقش‌ها با جزئیات IP و زمان (پالایش خودکار و نگهداری ۱۴ روز اخیر)"
      badge={d ? `${fa(count)} رویداد (۱۴ روز اخیر)` : 'در حال بارگذاری'}
    >
      <div className={`flex items-center gap-2 mb-4 px-3.5 py-2.5 rounded-xl text-xs ${
        isDark ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400' : 'bg-emerald-50 border border-emerald-200 text-emerald-800'
      }`}>
        <History size={15} className="shrink-0" />
        <span>سیاست نگهداری ۱۴ روزه فعال است: رویدادهای قدیمی‌تر از ۲ هفته به‌طور خودکار پالایش و حذف می‌شوند.</span>
      </div>
      <form className="flex items-center gap-3 mb-5 flex-wrap" onSubmit={apply}>
        <div className="flex items-center gap-2">
          <span className={`text-xs font-medium ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>کاربر:</span>
          <input
            dir="ltr"
            value={draft.actor}
            onChange={(e) => setDraft({ ...draft, actor: e.target.value })}
            placeholder="مثلاً admin"
            className={`border rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
              isDark ? 'bg-white/5 border-white/10 text-slate-100 placeholder-slate-500' : 'bg-[#F5F5F7] border-black/[0.06] text-[#1D1D1F]'
            }`}
          />
        </div>
        <div className="flex items-center gap-2">
          <span className={`text-xs font-medium ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>نوع رویداد:</span>
          <input
            dir="ltr"
            list="adm-actions"
            value={draft.action}
            onChange={(e) => setDraft({ ...draft, action: e.target.value })}
            placeholder="مثلاً login"
            className={`border rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
              isDark ? 'bg-white/5 border-white/10 text-slate-100 placeholder-slate-500' : 'bg-[#F5F5F7] border-black/[0.06] text-[#1D1D1F]'
            }`}
          />
          <datalist id="adm-actions">{KNOWN_ACTIONS.map((a) => <option key={a} value={a} />)}</datalist>
        </div>
        <button type="submit" className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white transition-colors shadow-sm shadow-emerald-500/25 cursor-pointer">
          اعمال فیلتر
        </button>
        <button
          type="button"
          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
            isDark ? 'bg-white/10 hover:bg-white/15 text-slate-200' : 'bg-black/[0.05] hover:bg-black/[0.08] text-[#1D1D1F]'
          }`}
          onClick={reset}
        >
          پاک کردن
        </button>
      </form>

      {audit.error && <div className="banner err" role="alert">دریافت گزارش ناموفق بود.</div>}
      {audit.loading && !d && <div className="banner">در حال بارگذاری…</div>}
      {d && (d.rows.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead>
              <tr className={`border-b ${isDark ? 'border-white/10 text-slate-400' : 'border-black/[0.06] text-[#86868B]'}`}>
                <th className="py-3 px-3 font-semibold">زمان</th>
                <th className="py-3 px-3 font-semibold">کاربر</th>
                <th className="py-3 px-3 font-semibold">رویداد</th>
                <th className="py-3 px-3 font-semibold">هدف</th>
                <th className="py-3 px-3 font-semibold">IP</th>
                <th className="py-3 px-3 font-semibold">دستگاه</th>
                <th className="py-3 px-3 font-semibold">جزئیات</th>
              </tr>
            </thead>
            <tbody>
              {d.rows.map((r) => {
                const isBlocked = r.action === 'login.blocked'
                return (
                <tr key={r.id} className={`border-b transition-colors ${
                  isBlocked
                    ? isDark
                      ? 'bg-rose-500/[0.09] border-rose-500/20 hover:bg-rose-500/[0.14]'
                      : 'bg-rose-50/90 border-rose-200/70 hover:bg-rose-100/70'
                    : isDark
                    ? 'border-white/[0.04] hover:bg-white/[0.03]'
                    : 'border-black/[0.03] hover:bg-black/[0.015]'
                }`}>
                  <td className={`py-3 px-3 ${isBlocked ? (isDark ? 'text-rose-300' : 'text-rose-700') : (isDark ? 'text-slate-400' : 'text-[#86868B]')}`} title={r.ts}>{when(r.ts)}</td>
                  <td className={`py-3 px-3 font-bold ${isBlocked ? (isDark ? 'text-rose-300' : 'text-rose-800') : (isDark ? 'text-slate-100' : 'text-[#1D1D1F]')}`} dir="ltr">{r.actor}</td>
                  <td className="py-3 px-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                      isBlocked
                        ? isDark ? 'bg-rose-500/20 text-rose-300 border border-rose-500/35' : 'bg-rose-100 text-rose-800 border border-rose-300'
                        : isDark ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    }`} dir="ltr">
                      {r.action}
                    </span>
                    {isBlocked && r.detail?.reason && (
                      <span className={`block text-xs mt-1 font-semibold ${isDark ? 'text-rose-300' : 'text-rose-700'}`}>
                        {r.detail.reason}
                      </span>
                    )}
                  </td>
                  <td className={`py-3 px-3 ${isBlocked ? (isDark ? 'text-rose-300' : 'text-rose-700') : (isDark ? 'text-slate-400' : 'text-[#86868B]')}`} dir="ltr">{[r.target_type, r.target].filter(Boolean).join(': ') || '—'}</td>
                  <td className={`py-3 px-3 font-mono ${isBlocked ? (isDark ? 'text-rose-300 font-bold' : 'text-rose-800 font-bold') : (isDark ? 'text-slate-400' : 'text-[#86868B]')}`} dir="ltr">{r.ip || '—'}</td>
                  <td className={`py-3 px-3 ${isBlocked ? (isDark ? 'text-rose-200' : 'text-rose-800') : (isDark ? 'text-slate-200' : 'text-[#1D1D1F]')}`}>{r.detail?.device || '—'}</td>
                  <td className="py-3 px-3">
                    {r.detail && Object.keys(r.detail).length ? (
                      <details className={`cursor-pointer ${isBlocked ? (isDark ? 'text-rose-300' : 'text-rose-700') : (isDark ? 'text-emerald-400' : 'text-emerald-700')}`}>
                        <summary className="text-xs font-semibold hover:underline">نمایش JSON</summary>
                        <pre dir="ltr" className="mt-2 p-3 rounded-xl bg-[var(--sr-bg-surface)] border border-emerald-500/20 text-slate-200 text-xs overflow-auto max-w-xs">{JSON.stringify(r.detail, null, 2)}</pre>
                      </details>
                    ) : '—'}
                  </td>
                </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : <div className="text-center py-10 text-xs text-[#86868B]">رویدادی با این فیلتر پیدا نشد.</div>)}

      {d && count > AUDIT_PAGE && (
        <div className={`flex items-center justify-between pt-4 border-t mt-4 ${isDark ? 'border-white/10' : 'border-black/[0.05]'}`}>
          <button
            type="button"
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold disabled:opacity-40 cursor-pointer ${
              isDark ? 'bg-white/10 hover:bg-white/15 text-slate-200' : 'bg-black/[0.05] hover:bg-black/[0.08] text-[#1D1D1F]'
            }`}
            disabled={offset === 0 || audit.loading}
            onClick={() => setOffset(Math.max(0, offset - AUDIT_PAGE))}
          >
            صفحهٔ قبل
          </button>
          <span className={`text-xs ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>
            ردیف {fa(offset + 1)} تا {fa(last)} از {fa(count)}
          </span>
          <button
            type="button"
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold disabled:opacity-40 cursor-pointer ${
              isDark ? 'bg-white/10 hover:bg-white/15 text-slate-200' : 'bg-black/[0.05] hover:bg-black/[0.08] text-[#1D1D1F]'
            }`}
            disabled={offset + AUDIT_PAGE >= count || audit.loading}
            onClick={() => setOffset(offset + AUDIT_PAGE)}
          >
            صفحهٔ بعد
          </button>
        </div>
      )}
    </AppleCard>
  )
}

export function OnlineTab() {
  const { isDark } = useAppearance()
  const [tick, setTick] = useState(0)
  const list = useApi('/admin/sessions', { t: tick })
  const act = useAction()
  useEffect(() => {
    const id = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        setTick((n) => n + 1)
      }
    }, 15000)
    return () => clearInterval(id)
  }, [])
  const d = list.data
  const kick = async (s) => {
    if (!await confirmDialog({ title: 'خروج اجباری کاربر', message: `کاربر «${s.username}» از این دستگاه (${s.device || 'نامشخص'}) خارج شود؟`, confirmLabel: 'خروج کاربر' })) return
    await act.run(() => send('POST', `/admin/sessions/${s.sid}/revoke`), `کاربر «${s.username}» خارج شد.`)
    setTick((n) => n + 1)
  }
  const blockIp = async (s) => {
    if (!s.ip) return
    if (!await confirmDialog({ title: 'مسدودسازی IP', message: `آدرس IP «${s.ip}» مسدود و نشست کاربر «${s.username}» قطع شود؟`, confirmLabel: 'مسدودسازی' })) return
    await act.run(
      () => send('POST', '/admin/blocked', { kind: 'ip', value: s.ip, label: `نشست ${s.username}` }),
      `IP ${s.ip} مسدود شد.`
    )
    setTick((n) => n + 1)
  }
  const allowIp = async (s) => {
    if (!s.ip) return
    if (!await confirmDialog({ title: 'افزودن به IPهای مجاز', message: `آدرس IP «${s.ip}» به لیست رنج‌های IP مجاز اضافه شود؟`, confirmLabel: 'افزودن', tone: 'primary' })) return
    await act.run(
      () => send('POST', '/admin/allowed-ips', { cidr: s.ip, label: `نشست ${s.username}`, is_active: true }),
      `IP ${s.ip} به لیست IPهای مجاز اضافه شد.`
    )
  }
  const blockDevice = async (s) => {
    const target = s.mac || s.device_id
    if (!target) return
    if (!await confirmDialog({ title: 'مسدودسازی دستگاه', message: `دستگاه «${target}» مسدود و نشست کاربر «${s.username}» قطع شود؟`, confirmLabel: 'مسدودسازی' })) return
    await act.run(
      () => send('POST', '/admin/blocked', { kind: 'device', value: target, label: `${s.device || 'دستگاه'} — ${s.username}` }),
      `دستگاه ${target} مسدود شد.`
    )
    setTick((n) => n + 1)
  }
  return (
    <AppleCard
      title="کاربران آنلاین"
      subtitle="همهٔ نشست‌های باز؛ هر کاربر فقط روی یک دستگاه می‌تواند وارد شود و ورود دوباره، دستگاه قبلی را خارج می‌کند."
      badge={d ? `${fa(d.online)} آنلاین از ${fa(d.count)} نشست باز` : 'در حال بارگذاری'}
      action={
        <button
          type="button"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-sm shadow-emerald-500/25 active:scale-95 transition-[background-color,border-color,color,transform,opacity] cursor-pointer"
          onClick={() => setTick((n) => n + 1)}
          disabled={list.loading}
        >
          به‌روزرسانی
        </button>
      }
    >
      <Msg msg={act.msg} />
      {list.error && <div className="banner err" role="alert">دریافت فهرست آنلاین ناموفق بود.</div>}
      {list.loading && !d && <div className="banner">در حال بارگذاری…</div>}
      {d && (d.rows.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead>
              <tr className={`border-b ${isDark ? 'border-white/10 text-slate-400' : 'border-black/[0.06] text-[#86868B]'}`}>
                <th className="py-3 px-3 font-semibold">کاربر</th>
                <th className="py-3 px-3 font-semibold">دستگاه</th>
                <th className="py-3 px-3 font-semibold">MAC دستگاه</th>
                <th className="py-3 px-3 font-semibold">دامین</th>
                <th className="py-3 px-3 font-semibold">IP</th>
                <th className="py-3 px-3 font-semibold">ورود</th>
                <th className="py-3 px-3 font-semibold">آخرین فعالیت</th>
                <th className="py-3 px-3 font-semibold">وضعیت</th>
                <th className="py-3 px-3 font-semibold">عملیات</th>
              </tr>
            </thead>
            <tbody>
              {d.rows.map((s) => (
                <tr key={s.sid} className={`border-b transition-colors ${
                  isDark ? 'border-white/[0.04] hover:bg-white/[0.03]' : 'border-black/[0.03] hover:bg-black/[0.015]'
                }`}>
                  <td className={`py-3 px-3 font-bold ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`} dir="ltr">{s.username}</td>
                  <td className={`py-3 px-3 ${isDark ? 'text-slate-200' : 'text-[#1D1D1F]'}`}>{s.device || '—'}</td>
                  <td className={`py-3 px-3 font-mono text-xs ${isDark ? 'text-slate-300' : 'text-[#1D1D1F]'}`} dir="ltr" title={s.device_id ? `شناسه مرورگر: ${s.device_id}` : undefined}>
                    {s.mac || 'نامشخص (مرورگر)'}
                  </td>
                  <td className="py-3 px-3">
                    {s.domain ? (
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                        isDark ? 'bg-blue-500/15 text-blue-300 border border-blue-500/25' : 'bg-blue-50 text-blue-700 border border-blue-200'
                      }`} dir="ltr">
                        {s.domain}
                      </span>
                    ) : (
                      <span className={isDark ? 'text-slate-500' : 'text-[#86868B]'}>—</span>
                    )}
                  </td>
                  <td className={`py-3 px-3 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`} dir="ltr">{s.ip || '—'}</td>
                  <td className={`py-3 px-3 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`} title={s.created_at}>{when(s.created_at)}</td>
                  <td className={`py-3 px-3 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`} title={s.last_seen_at}>{when(s.last_seen_at)}</td>
                  <td className="py-3 px-3">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                      s.active
                        ? isDark ? 'bg-emerald-500/15 text-emerald-400' : 'bg-emerald-500/15 text-emerald-700'
                        : isDark ? 'bg-white/10 text-slate-400' : 'bg-black/[0.06] text-[#86868B]'
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${s.active ? 'bg-emerald-500' : 'bg-[#86868B]'}`} />
                      {s.active ? 'آنلاین' : 'بی‌فعالیت'}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 transition-colors cursor-pointer"
                        onClick={() => kick(s)}
                        disabled={act.busy}
                      >
                        خروج از پنل
                      </button>
                      {s.ip && (
                        <>
                          <button
                            type="button"
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                              isDark ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300' : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700'
                            }`}
                            onClick={() => allowIp(s)}
                            disabled={act.busy}
                          >
                            افزودن به IP مجاز
                          </button>
                          <button
                            type="button"
                            className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 transition-colors cursor-pointer"
                            onClick={() => blockIp(s)}
                            disabled={act.busy}
                          >
                            بلاک IP
                          </button>
                        </>
                      )}
                      {(s.mac || s.device_id) && (
                        <button
                          type="button"
                          className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-rose-600/15 hover:bg-rose-600/25 text-rose-700 transition-colors cursor-pointer"
                          onClick={() => blockDevice(s)}
                          disabled={act.busy}
                        >
                          بلاک دستگاه
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <div className="text-center py-10 text-xs text-[#86868B]">در حال حاضر هیچ نشست بازی وجود ندارد.</div>)}
    </AppleCard>
  )
}

export function WidgetTokensTab() {
  const { isDark } = useAppearance()
  const [tick, setTick] = useState(0)
  const list = useApi('/admin/widget-tokens', { t: tick })
  const act = useAction()
  const d = list.data
  const reload = () => setTick((n) => n + 1)

  const revoke = async (t) => {
    if (!await confirmDialog({ title: 'ابطال توکن ویجت', message: `توکن «${t.username}» روی دستگاه ${t.device} باطل شود؟ ویجت آن دستگاه تا صدور توکن تازه به‌روز نمی‌شود.`, confirmLabel: 'ابطال توکن' })) return
    await act.run(() => send('POST', `/admin/widget-tokens/${t.id}/revoke`), 'توکن باطل شد.')
    reload()
  }
  const setBlocked = async (username, blocked) => {
    const q = blocked ? `صدور توکن ویجت برای «${username}» بسته شود؟ توکن‌های موجود هم باطل می‌شوند.` : `صدور توکن ویجت برای «${username}» دوباره باز شود؟`
    if (!await confirmDialog({ title: blocked ? 'بستن صدور توکن' : 'باز کردن صدور توکن', message: q, confirmLabel: blocked ? 'بستن' : 'باز کردن', tone: blocked ? 'danger' : 'primary' })) return
    await act.run(() => send('POST', '/admin/widget-tokens/block', { username, blocked }), blocked ? 'صدور توکن بسته شد.' : 'صدور توکن باز شد.')
    reload()
  }

  const fmt = (ts) => (ts ? when(new Date(ts * 1000).toISOString()) : '—')

  return (
    <AppleCard
      title="توکن‌های ویجت"
      subtitle="هر توکن فقط روی همان دستگاهی کار می‌کند که صادر شده؛ ادمین می‌تواند هر توکن را باطل کند یا صدور توکن یک حساب را ببندد."
      badge={d ? `${fa(d.tokens.length)} توکن فعال` : 'در حال بارگذاری'}
      action={
        <button type="button" onClick={reload} disabled={list.loading}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-sm shadow-emerald-500/25 active:scale-95 transition-[background-color,border-color,color,transform,opacity] cursor-pointer">
          به‌روزرسانی
        </button>
      }
    >
      <Msg msg={act.msg} />
      {list.error && <div className="banner err" role="alert">دریافت فهرست توکن‌ها ناموفق بود.</div>}
      {list.loading && !d && <div className="banner">در حال بارگذاری…</div>}

      {d && d.tokens.length > 0 && (
        <div className="overflow-x-auto mb-6">
          <table className="w-full text-right text-xs">
            <thead>
              <tr className={`border-b ${isDark ? 'border-white/10 text-slate-400' : 'border-black/[0.06] text-[#86868B]'}`}>
                <th className="py-3 px-3 font-semibold">کاربر</th>
                <th className="py-3 px-3 font-semibold">دستگاه</th>
                <th className="py-3 px-3 font-semibold">IP</th>
                <th className="py-3 px-3 font-semibold">شناسه</th>
                <th className="py-3 px-3 font-semibold">صدور</th>
                <th className="py-3 px-3 font-semibold">آخرین استفاده</th>
                <th className="py-3 px-3 font-semibold">وضعیت</th>
                <th className="py-3 px-3 font-semibold">عملیات</th>
              </tr>
            </thead>
            <tbody>
              {d.tokens.map((t) => (
                <tr key={t.id} className={`border-b ${isDark ? 'border-white/[0.04] hover:bg-white/[0.03]' : 'border-black/[0.03] hover:bg-black/[0.015]'}`}>
                  <td className={`py-3 px-3 font-bold ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`} dir="ltr">{t.username}</td>
                  <td className={`py-3 px-3 ${isDark ? 'text-slate-200' : 'text-[#1D1D1F]'}`}>{t.device}</td>
                  <td className={`py-3 px-3 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`} dir="ltr">{t.ip || '—'}</td>
                  <td className={`py-3 px-3 font-mono ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`} dir="ltr">{t.id}…</td>
                  <td className={`py-3 px-3 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>{fmt(t.created_at)}</td>
                  <td className={`py-3 px-3 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>{fmt(t.last_used_at)}</td>
                  <td className="py-3 px-3">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                      t.expired ? (isDark ? 'bg-white/10 text-slate-400' : 'bg-black/[0.06] text-[#86868B]') : (isDark ? 'bg-emerald-500/15 text-emerald-400' : 'bg-emerald-500/15 text-emerald-700')
                    }`}>{t.expired ? 'منقضی' : 'فعال'}</span>
                  </td>
                  <td className="py-3 px-3">
                    <button type="button" onClick={() => revoke(t)} disabled={act.busy}
                      className="px-3 py-1 rounded-lg text-xs font-semibold bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 transition-colors cursor-pointer disabled:opacity-50">
                      ابطال توکن
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {d && d.tokens.length === 0 && <div className="text-center py-6 text-xs text-[#86868B]">هنوز هیچ توکنی صادر نشده است.</div>}

      {d && (
        <div className={`mt-2 pt-5 border-t ${isDark ? 'border-white/10' : 'border-black/[0.06]'}`}>
          <h4 className={`text-xs font-bold mb-3 ${isDark ? 'text-slate-200' : 'text-[#1D1D1F]'}`}>کنترل صدور توکن</h4>
          {d.blocked.length === 0 ? (
            <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>صدور توکن برای همهٔ حساب‌ها باز است.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {d.blocked.map((b) => (
                <span key={b.username} className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs ${
                  isDark ? 'bg-rose-500/15 text-rose-300' : 'bg-rose-500/10 text-rose-700'
                }`}>
                  <span dir="ltr" className="font-bold">{b.username}</span>
                  <span>صدورش بسته است</span>
                  <button type="button" onClick={() => setBlocked(b.username, false)} disabled={act.busy}
                    className="underline hover:no-underline font-semibold cursor-pointer disabled:opacity-50">باز کردن</button>
                </span>
              ))}
            </div>
          )}
          <p className={`mt-3 text-xs ${isDark ? 'text-slate-500' : 'text-[#86868B]'}`}>
            برای بستن صدور یک حساب، از تب «کاربران» یا از دکمهٔ زیر روی نام کاربر (بدون فاصله) استفاده کنید.
          </p>
        </div>
      )}
    </AppleCard>
  )
}

const TOUR_STATUS_BADGE = {
  completed: { label: 'تکمیل‌شده', dark: 'bg-emerald-500/15 text-emerald-300', light: 'bg-emerald-50 text-emerald-800' },
  skipped: { label: 'ردشده', dark: 'bg-amber-500/15 text-amber-300', light: 'bg-amber-50 text-amber-800' },
  in_progress: { label: 'در جریان', dark: 'bg-sky-500/15 text-sky-300', light: 'bg-sky-50 text-sky-800' },
}

export function TourStatsTab() {
  const { isDark } = useAppearance()
  const stats = useApi('/admin/tour/stats', {})
  const d = stats.data

  return (
    <AppleCard
      title="آمار و وضعیت تور آموزشی کاربران"
      subtitle="پایش میزان آشنایی کاربران با سامانه، نرخ تکمیل تور خوش‌آمدگویی و راهنماهای هر صفحه"
      badge={d ? `${fa(d.welcome_completion_rate ?? 0)}٪ تکمیل خوش‌آمدگویی` : 'در حال بارگذاری'}
    >
      {stats.error && <div className="banner err" role="alert">دریافت آمار تور ناموفق بود: {stats.error}</div>}
      {stats.loading && !d && <div className="banner" role="status">در حال بارگذاری…</div>}
      {d && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: 'کاربران فعال سامانه', value: fa(d.active_users ?? 0), cls: isDark ? 'text-slate-100' : 'text-slate-900' },
              { label: 'تکمیل تور خوش‌آمدگویی', value: fa(d.welcome_completed ?? 0), cls: 'text-emerald-600 dark:text-emerald-400' },
              { label: 'نرخ تکمیل خوش‌آمدگویی', value: `${fa(d.welcome_completion_rate ?? 0)}٪`, cls: 'text-sky-600 dark:text-sky-400' },
              { label: 'ردشده / بسته‌شده', value: fa(d.welcome_skipped ?? 0), cls: 'text-amber-600 dark:text-amber-400' },
            ].map((k) => (
              <div
                key={k.label}
                className={`rounded-2xl p-4 border ${
                  isDark ? 'bg-white/[0.03] border-white/[0.08]' : 'bg-slate-50 border-slate-200/80'
                }`}
              >
                <div className={`text-xs font-semibold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>{k.label}</div>
                <div className={`text-xl font-black tabular-nums mt-1 ${k.cls}`}>{k.value}</div>
              </div>
            ))}
          </div>

          <div>
            <h4 className={`text-xs font-bold mb-3 flex items-center gap-1.5 ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
              <Compass size={14} className="text-emerald-500" />
              <span>تفکیک به ازای هر تور و راهنمای صفحه</span>
            </h4>
            {(d.by_tour ?? []).length === 0 ? (
              <div className="text-center py-6 text-xs text-[var(--sr-text-secondary)]">هنوز هیچ کاربری تور آموزشی را شروع نکرده است.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead>
                    <tr className={`border-b ${isDark ? 'border-white/10 text-slate-400' : 'border-black/[0.06] text-[#86868B]'}`}>
                      <th className="py-2.5 px-3 font-semibold">عنوان راهنما</th>
                      <th className="py-2.5 px-3 font-semibold">تکمیل‌شده</th>
                      <th className="py-2.5 px-3 font-semibold">ردشده</th>
                      <th className="py-2.5 px-3 font-semibold">در حال اجرا</th>
                      <th className="py-2.5 px-3 font-semibold">مجموع</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.by_tour.map((row) => (
                      <tr key={row.tour_id} className={`border-b ${isDark ? 'border-white/[0.04]' : 'border-black/[0.03]'}`}>
                        <td className="py-2.5 px-3 font-bold">{row.label}</td>
                        <td className="py-2.5 px-3 tabular-nums text-emerald-600 dark:text-emerald-400 font-bold">{fa(row.completed)}</td>
                        <td className="py-2.5 px-3 tabular-nums text-amber-600 dark:text-amber-400">{fa(row.skipped)}</td>
                        <td className="py-2.5 px-3 tabular-nums text-sky-600 dark:text-sky-400">{fa(row.in_progress)}</td>
                        <td className="py-2.5 px-3 tabular-nums font-semibold">{fa(row.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {(d.recent ?? []).length > 0 && (
            <div>
              <h4 className={`text-xs font-bold mb-3 ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>آخرین فعالیت‌های کاربران</h4>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead>
                    <tr className={`border-b ${isDark ? 'border-white/10 text-slate-400' : 'border-black/[0.06] text-[#86868B]'}`}>
                      <th className="py-2.5 px-3 font-semibold">کاربر</th>
                      <th className="py-2.5 px-3 font-semibold">بخش آموزشی</th>
                      <th className="py-2.5 px-3 font-semibold">وضعیت</th>
                      <th className="py-2.5 px-3 font-semibold">زمان</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.recent.map((item, idx) => {
                      const badge = TOUR_STATUS_BADGE[item.status] || TOUR_STATUS_BADGE.in_progress
                      return (
                        <tr key={`${item.username}-${item.tour_id}-${idx}`} className={`border-b ${isDark ? 'border-white/[0.04]' : 'border-black/[0.03]'}`}>
                          <td className="py-2.5 px-3 font-semibold">{item.display_name || item.username}</td>
                          <td className="py-2.5 px-3">{item.tour_label}</td>
                          <td className="py-2.5 px-3">
                            <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${isDark ? badge.dark : badge.light}`}>
                              {badge.label}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-[var(--sr-text-secondary)]">{when(item.updated_at)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </AppleCard>
  )
}
