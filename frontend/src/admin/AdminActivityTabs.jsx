import { useEffect, useState } from 'react'
import { History } from 'lucide-react'
import { send, useApi } from '../api'
import { useAppearance } from '../AppearanceContext'
import { fa } from '../format'
import { AppleCard } from '../ui'

export const KNOWN_ACTIONS = [
  'login', 'login.failed', 'logout', 'session.revoke',
  'role.create', 'role.update', 'role.delete', 'role.defaults',
  'user.create', 'user.update', 'user.deactivate', 'user.reset_password', 'user.change_own_password',
  'widget_token.revoke', 'widget_token.block', 'widget_token.unblock',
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
    <div className={`glass-inset px-4 py-3 rounded-2xl text-xs font-semibold flex items-center justify-between mb-4 border ${
      ok ? 'border-[#30D158]/30 text-[#30D158]' : 'border-[#FF453A]/30 text-[#FF453A]'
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
      <div className={`glass-inset flex items-center gap-2 mb-4 px-3.5 py-2.5 rounded-2xl text-xs border ${
        isDark ? 'border-[#0A84FF]/25 text-sky-300' : 'border-[#0A84FF]/20 text-[#0A84FF]'
      }`}>
        <History size={15} className="shrink-0" />
        <span>سیاست نگهداری ۱۴ روزه فعال است: رویدادهای قدیمی‌تر از ۲ هفته به‌طور خودکار پالایش و حذف می‌شوند.</span>
      </div>
      <form className="flex items-center gap-3 mb-5 flex-wrap" onSubmit={apply}>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-[var(--text-secondary)]">کاربر:</span>
          <input
            dir="ltr"
            value={draft.actor}
            onChange={(e) => setDraft({ ...draft, actor: e.target.value })}
            placeholder="مثلاً admin"
            className="glass-input rounded-2xl px-3 py-1.5 text-xs"
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-[var(--text-secondary)]">نوع رویداد:</span>
          <input
            dir="ltr"
            list="adm-actions"
            value={draft.action}
            onChange={(e) => setDraft({ ...draft, action: e.target.value })}
            placeholder="مثلاً login"
            className="glass-input rounded-2xl px-3 py-1.5 text-xs"
          />
          <datalist id="adm-actions">{KNOWN_ACTIONS.map((a) => <option key={a} value={a} />)}</datalist>
        </div>
        <button type="submit" className="px-4 py-1.5 rounded-full text-xs font-semibold bg-[#0A84FF] hover:opacity-90 text-white transition-all shadow-[0_4px_12px_rgba(10,132,255,0.3)] cursor-pointer">
          اعمال فیلتر
        </button>
        <button
          type="button"
          className="glass-pill px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer text-[var(--text-primary)]"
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
              <tr className={`border-b ${isDark ? 'border-white/10 text-slate-400' : 'border-slate-200/60 text-slate-500'}`}>
                <th className="py-3.5 px-4 font-semibold">زمان</th>
                <th className="py-3.5 px-4 font-semibold">کاربر</th>
                <th className="py-3.5 px-4 font-semibold">رویداد</th>
                <th className="py-3.5 px-4 font-semibold">هدف</th>
                <th className="py-3.5 px-4 font-semibold">IP</th>
                <th className="py-3.5 px-4 font-semibold">دستگاه</th>
                <th className="py-3.5 px-4 font-semibold">جزئیات</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isDark ? 'divide-white/[0.05]' : 'divide-slate-200/40'}`}>
              {d.rows.map((r) => (
                <tr key={r.id} className={`transition-colors ${
                  isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-white/60'
                }`}>
                  <td className="py-3.5 px-4 text-[var(--text-secondary)] tabular-nums" title={r.ts}>{when(r.ts)}</td>
                  <td className="py-3.5 px-4 font-bold text-[var(--text-primary)]" dir="ltr">{r.actor}</td>
                  <td className="py-3.5 px-4">
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                      isDark ? 'bg-[#0A84FF]/15 text-sky-300 border-[#0A84FF]/25' : 'bg-[#0A84FF]/10 text-[#0A84FF] border-[#0A84FF]/20'
                    }`} dir="ltr">
                      {r.action}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-[var(--text-secondary)]" dir="ltr">{[r.target_type, r.target].filter(Boolean).join(': ') || '—'}</td>
                  <td className="py-3.5 px-4 text-[var(--text-secondary)] tabular-nums" dir="ltr">{r.ip || '—'}</td>
                  <td className="py-3.5 px-4 text-[var(--text-primary)]">{r.detail?.device || '—'}</td>
                  <td className="py-3.5 px-4">
                    {r.detail && Object.keys(r.detail).length ? (
                      <details className={`cursor-pointer ${isDark ? 'text-sky-400' : 'text-[#0A84FF]'}`}>
                        <summary className="text-[11px] font-semibold hover:underline">نمایش JSON</summary>
                        <pre dir="ltr" className="glass-elevated mt-2 p-3 rounded-2xl text-[var(--text-primary)] text-[10px] overflow-auto max-w-xs">{JSON.stringify(r.detail, null, 2)}</pre>
                      </details>
                    ) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <div className="text-center py-10 text-xs text-[var(--text-muted)]">رویدادی با این فیلتر پیدا نشد.</div>)}

      {d && count > AUDIT_PAGE && (
        <div className={`flex items-center justify-between pt-4 border-t mt-4 ${isDark ? 'border-white/10' : 'border-slate-200/60'}`}>
          <button
            type="button"
            className="glass-pill px-3.5 py-1.5 rounded-full text-xs font-semibold disabled:opacity-40 cursor-pointer text-[var(--text-primary)]"
            disabled={offset === 0 || audit.loading}
            onClick={() => setOffset(Math.max(0, offset - AUDIT_PAGE))}
          >
            صفحهٔ قبل
          </button>
          <span className="text-xs text-[var(--text-secondary)] tabular-nums">
            ردیف {fa(offset + 1)} تا {fa(last)} از {fa(count)}
          </span>
          <button
            type="button"
            className="glass-pill px-3.5 py-1.5 rounded-full text-xs font-semibold disabled:opacity-40 cursor-pointer text-[var(--text-primary)]"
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
    const id = setInterval(() => setTick((n) => n + 1), 15000)
    return () => clearInterval(id)
  }, [])
  const d = list.data
  const kick = async (s) => {
    if (!window.confirm(`کاربر «${s.username}» از این دستگاه (${s.device || 'نامشخص'}) خارج شود؟`)) return
    await act.run(() => send('POST', `/admin/sessions/${s.sid}/revoke`), `کاربر «${s.username}» خارج شد.`)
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
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-[#0A84FF] hover:opacity-90 text-white shadow-[0_4px_12px_rgba(10,132,255,0.3)] active:scale-95 transition-all cursor-pointer"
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
              <tr className={`border-b ${isDark ? 'border-white/10 text-slate-400' : 'border-slate-200/60 text-slate-500'}`}>
                <th className="py-3.5 px-4 font-semibold">کاربر</th>
                <th className="py-3.5 px-4 font-semibold">دستگاه</th>
                <th className="py-3.5 px-4 font-semibold">IP</th>
                <th className="py-3.5 px-4 font-semibold">ورود</th>
                <th className="py-3.5 px-4 font-semibold">آخرین فعالیت</th>
                <th className="py-3.5 px-4 font-semibold">وضعیت</th>
                <th className="py-3.5 px-4 font-semibold">عملیات</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isDark ? 'divide-white/[0.05]' : 'divide-slate-200/40'}`}>
              {d.rows.map((s) => (
                <tr key={s.sid} className={`transition-colors ${
                  isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-white/60'
                }`}>
                  <td className="py-3.5 px-4 font-bold text-[var(--text-primary)]" dir="ltr">{s.username}</td>
                  <td className="py-3.5 px-4 text-[var(--text-primary)]">{s.device || '—'}</td>
                  <td className="py-3.5 px-4 text-[var(--text-secondary)] tabular-nums" dir="ltr">{s.ip || '—'}</td>
                  <td className="py-3.5 px-4 text-[var(--text-secondary)] tabular-nums" title={s.created_at}>{when(s.created_at)}</td>
                  <td className="py-3.5 px-4 text-[var(--text-secondary)] tabular-nums" title={s.last_seen_at}>{when(s.last_seen_at)}</td>
                  <td className="py-3.5 px-4">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                      s.active
                        ? isDark ? 'bg-[#30D158]/15 text-[#30D158]' : 'bg-[#16A34A]/10 text-[#16A34A]'
                        : 'glass-pill text-[var(--text-muted)]'
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${s.active ? (isDark ? 'bg-[#30D158]' : 'bg-[#16A34A]') : 'bg-[var(--text-muted)]'}`} />
                      {s.active ? 'آنلاین' : 'بی‌فعالیت'}
                    </span>
                  </td>
                  <td className="py-3.5 px-4">
                    <button
                      type="button"
                      className="px-3 py-1 rounded-full text-xs font-semibold bg-[#FF453A]/15 hover:bg-[#FF453A]/25 text-[#FF453A] transition-colors cursor-pointer"
                      onClick={() => kick(s)}
                      disabled={act.busy}
                    >
                      خروج از پنل
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <div className="text-center py-10 text-xs text-[var(--text-muted)]">در حال حاضر هیچ نشست بازی وجود ندارد.</div>)}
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
    if (!window.confirm(`توکن «${t.username}» روی دستگاه ${t.device} باطل شود؟ ویجت آن دستگاه تا صدور توکن تازه به‌روز نمی‌شود.`)) return
    await act.run(() => send('POST', `/admin/widget-tokens/${t.id}/revoke`), 'توکن باطل شد.')
    reload()
  }
  const setBlocked = async (username, blocked) => {
    const q = blocked ? `صدور توکن ویجت برای «${username}» بسته شود؟ توکن‌های موجود هم باطل می‌شوند.` : `صدور توکن ویجت برای «${username}» دوباره باز شود؟`
    if (!window.confirm(q)) return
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
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-[#0A84FF] hover:opacity-90 text-white shadow-[0_4px_12px_rgba(10,132,255,0.3)] active:scale-95 transition-all cursor-pointer">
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
              <tr className={`border-b ${isDark ? 'border-white/10 text-slate-400' : 'border-slate-200/60 text-slate-500'}`}>
                <th className="py-3.5 px-4 font-semibold">کاربر</th>
                <th className="py-3.5 px-4 font-semibold">دستگاه</th>
                <th className="py-3.5 px-4 font-semibold">IP</th>
                <th className="py-3.5 px-4 font-semibold">شناسه</th>
                <th className="py-3.5 px-4 font-semibold">صدور</th>
                <th className="py-3.5 px-4 font-semibold">آخرین استفاده</th>
                <th className="py-3.5 px-4 font-semibold">وضعیت</th>
                <th className="py-3.5 px-4 font-semibold">عملیات</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isDark ? 'divide-white/[0.05]' : 'divide-slate-200/40'}`}>
              {d.tokens.map((t) => (
                <tr key={t.id} className={`transition-colors ${isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-white/60'}`}>
                  <td className="py-3.5 px-4 font-bold text-[var(--text-primary)]" dir="ltr">{t.username}</td>
                  <td className="py-3.5 px-4 text-[var(--text-primary)]">{t.device}</td>
                  <td className="py-3.5 px-4 text-[var(--text-secondary)] tabular-nums" dir="ltr">{t.ip || '—'}</td>
                  <td className="py-3.5 px-4 font-mono text-[var(--text-secondary)] tabular-nums" dir="ltr">{t.id}…</td>
                  <td className="py-3.5 px-4 text-[var(--text-secondary)] tabular-nums">{fmt(t.created_at)}</td>
                  <td className="py-3.5 px-4 text-[var(--text-secondary)] tabular-nums">{fmt(t.last_used_at)}</td>
                  <td className="py-3.5 px-4">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                      t.expired ? 'glass-pill text-[var(--text-muted)]' : (isDark ? 'bg-[#30D158]/15 text-[#30D158]' : 'bg-[#16A34A]/10 text-[#16A34A]')
                    }`}>{t.expired ? 'منقضی' : 'فعال'}</span>
                  </td>
                  <td className="py-3.5 px-4">
                    <button type="button" onClick={() => revoke(t)} disabled={act.busy}
                      className="px-3 py-1 rounded-full text-xs font-semibold bg-[#FF453A]/15 hover:bg-[#FF453A]/25 text-[#FF453A] transition-colors cursor-pointer disabled:opacity-50">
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
          <p className={`mt-3 text-[11px] ${isDark ? 'text-slate-500' : 'text-[#86868B]'}`}>
            برای بستن صدور یک حساب، از تب «کاربران» یا از دکمهٔ زیر روی نام کاربر (بدون فاصله) استفاده کنید.
          </p>
        </div>
      )}
    </AppleCard>
  )
}
