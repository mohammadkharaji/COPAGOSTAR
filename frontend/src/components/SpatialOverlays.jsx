import { useState } from 'react'
import {
  ArrowUp,
  ExternalLink,
  Loader2,
  Send,
  ShoppingBag,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react'
import { postJson, useApi } from '../api'
import { useAppearance } from '../AppearanceContext'
import { billions1, fa, fa1 } from '../format'

/* ==========================================================================
   1. QuickInspectorSheet — Slide-over Liquid Glass Customer Inspector
   ========================================================================== */
export function QuickInspectorSheet({ core = 'kg', customerCode, onClose, onOpenFullProfile }) {
  const { isDark } = useAppearance()
  const custApi = useApi(
    customerCode ? `/customer/${encodeURIComponent(customerCode)}` : '/customer/none',
    { core },
    Boolean(customerCode),
  )
  const nboApi = useApi(
    '/intelligence/churn-nbo',
    { core, customer_code: customerCode },
    Boolean(customerCode),
  )

  if (!customerCode) return null

  const c = custApi.data?.customer ?? custApi.data ?? {}
  const nbo = nboApi.data?.customer
  const recs = nboApi.data?.recommendations ?? []

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="بازرس سریع پروفایل مشتری"
      dir="rtl"
      onClick={onClose}
      className="fixed inset-0 z-50 flex justify-end bg-black/45"
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className={`sr-liquid-glass-heavy w-full max-w-md h-full border-r p-5 overflow-y-auto space-y-4 shadow-[0_24px_70px_rgba(0,0,0,0.6)] ${
          isDark ? 'border-white/15 text-slate-100' : 'border-slate-200 text-slate-900'
        }`}
      >
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <span className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <UserRound size={17} />
            </span>
            <div>
              <h3 className="text-sm font-black">{c.customer_name || `مشتری ${customerCode}`}</h3>
              <p className="text-xs opacity-70" dir="ltr">{customerCode} · {c.branch || nbo?.branch || '—'}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="بستن بازرس سریع" className="p-1.5 rounded-xl hover:bg-white/10 cursor-pointer">
            <X size={16} />
          </button>
        </div>

        {nbo && (
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl p-3 bg-white/[0.05] border border-white/10">
              <span className="opacity-75 block">چرخه خرید</span>
              <b className="text-sm font-black tabular-nums">هر {fa1(nbo.avg_cycle_days)} روز</b>
            </div>
            <div className="rounded-xl p-3 bg-white/[0.05] border border-white/10">
              <span className="opacity-75 block">وقفه آخرین خرید</span>
              <b className="text-sm font-black tabular-nums text-amber-400">{fa(nbo.days_since_last)} روز</b>
            </div>
            <div className="rounded-xl p-3 bg-white/[0.05] border border-white/10 col-span-2 flex justify-between items-center">
              <span className="opacity-75">فروش کل در سیستم</span>
              <b className="text-sm font-black tabular-nums text-emerald-400">{billions1(nbo.total_rial)} م.ر</b>
            </div>
          </div>
        )}

        {recs.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-bold flex items-center gap-1.5 text-emerald-400">
              <ShoppingBag size={13} />
              <span>پیشنهاد سبد بعدی (NBO):</span>
            </div>
            {recs.map((r) => (
              <div key={r.product_code} className="rounded-xl p-2.5 bg-emerald-500/[0.08] border border-emerald-500/20 text-xs flex justify-between gap-2">
                <span className="font-bold truncate">{r.product_name}</span>
                <span className="tabular-nums text-emerald-400 shrink-0">{fa(r.peer_buyers)} خریدار</span>
              </div>
            ))}
          </div>
        )}

        {onOpenFullProfile && (
          <button
            type="button"
            onClick={() => {
              onOpenFullProfile(customerCode)
              onClose?.()
            }}
            className="w-full py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer inline-flex items-center justify-center gap-1.5"
          >
            <ExternalLink size={14} />
            <span>باز کردن پروفایل کامل مشتری</span>
          </button>
        )}
      </aside>
    </div>
  )
}

/* ==========================================================================
   2. FloatingCoPilotOrb — Context-Aware AI Co-Pilot Available on All Pages
   ========================================================================== */
export function FloatingCoPilotOrb({ page = 'overview', core = 'kg', month = '', dims = {}, onOpenFullChat }) {
  const { isDark } = useAppearance()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [answer, setAnswer] = useState('')
  const [busy, setBusy] = useState(false)

  if (page === 'chat') return null

  const contextTags = [dims?.branch, month, core === 'ch' ? 'زنجیره‌ای' : 'مویرگی'].filter(Boolean).join(' · ')

  const askOrb = async (text) => {
    const prompt = (text ?? q).trim()
    if (!prompt || busy) return
    setBusy(true)
    setAnswer('')
    try {
      const contextual = `[زمینه فعلی کاربر: صفحه ${page} | ${contextTags}] ${prompt}`
      const res = await postJson('/chat', { question: contextual })
      setAnswer(res?.answer || 'پاسخی دریافت نشد.')
      setQ('')
    } catch (e) {
      setAnswer(`خطا در ارتباط با دستیار: ${e?.message || 'ناموفق'}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div data-tour="copilot-orb" className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-6 left-3 sm:left-6 z-[38]" dir="rtl">
      {open && (
        <div
          role="dialog"
          aria-label="همیار هوشمند صفحه"
          className={`sr-liquid-glass-heavy mb-3 w-[min(22rem,calc(100vw-1.5rem))] sm:w-96 rounded-3xl border p-4 space-y-3 shadow-[0_24px_70px_rgba(0,0,0,0.5)] ${
            isDark ? 'border-white/15 text-slate-100' : 'border-slate-200 text-slate-900'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles size={15} className="text-emerald-400" />
              <span className="text-xs font-black">همیار هوشمند نبض فروش</span>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="بستن همیار" className="p-1 rounded-lg hover:bg-white/10 cursor-pointer">
              <X size={14} />
            </button>
          </div>

          <div className="text-[11px] opacity-75">
            کانتکست فعال: <b className="text-emerald-400">{contextTags}</b>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {['تحلیل وضعیت این بخش', 'کدام شعبه بیشترین رشد را دارد؟'].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => askOrb(preset)}
                className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/12 border border-emerald-500/25 text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
              >
                {preset}
              </button>
            ))}
          </div>

          {(busy || answer) && (
            <div className={`rounded-2xl p-3 text-xs leading-relaxed max-h-44 overflow-y-auto border ${
              isDark ? 'bg-black/30 border-white/10' : 'bg-white/80 border-slate-200'
            }`}>
              {busy ? (
                <span className="inline-flex items-center gap-2 text-emerald-400">
                  <Loader2 size={14} className="animate-spin" />
                  در حال تحلیل…
                </span>
              ) : (
                <p className="whitespace-pre-wrap">{answer}</p>
              )}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault()
              askOrb()
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="سؤال درباره این صفحه بپرسید…"
              className={`flex-1 rounded-xl border px-3 py-2 text-xs sr-focus-ring ${
                isDark ? 'bg-black/35 border-white/15 text-white' : 'bg-white border-slate-200 text-slate-900'
              }`}
            />
            <button
              type="submit"
              disabled={busy || !q.trim()}
              aria-label="ارسال به همیار"
              className="w-8 h-8 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center cursor-pointer disabled:opacity-40"
            >
              <ArrowUp size={15} />
            </button>
          </form>

          {onOpenFullChat && (
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                onOpenFullChat()
              }}
              className="w-full text-[11px] font-bold text-emerald-400 hover:underline text-center cursor-pointer"
            >
              باز کردن صفحه کامل دستیار هوشمند ←
            </button>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="باز کردن همیار هوشمند"
        title="همیار هوشمند صفحه"
        className="ag-copilot-orb w-12 h-12 rounded-full bg-gradient-to-tr from-emerald-600 to-teal-400 text-white shadow-[0_12px_32px_rgba(16,185,129,0.45)] flex items-center justify-center cursor-pointer border border-white/25"
      >
        <Sparkles size={20} />
      </button>
    </div>
  )
}

/* ==========================================================================
   3. TripleTelemetryRings — Apple-Fitness-Style Visitor Performance Rings
   ========================================================================== */
export function TripleTelemetryRings({
  salesPct = 75,
  coveragePct = 65,
  pointsPct = 80,
  salesLabel = 'تحقق فروش',
  coverageLabel = 'پوشش مشتریان',
  pointsLabel = 'امتیاز باشگاه',
}) {
  const { isDark } = useAppearance()
  const rings = [
    { r: 44, pct: Math.min(100, Math.max(0, salesPct)), color: '#10B981', label: salesLabel },
    { r: 33, pct: Math.min(100, Math.max(0, coveragePct)), color: '#8B5CF6', label: coverageLabel },
    { r: 22, pct: Math.min(100, Math.max(0, pointsPct)), color: '#F59E0B', label: pointsLabel },
  ]

  return (
    <section
      aria-label="حلقه‌های سه‌گانه عملکرد ویزیتور"
      className={`rounded-2xl sm:rounded-3xl border p-4 sm:p-5 flex flex-wrap items-center gap-5 ${
        isDark ? 'bg-[var(--sr-bg-surface)] border-white/[0.06]' : 'bg-white border-slate-200/90 shadow-xs'
      }`}
    >
      <svg viewBox="0 0 110 110" className="w-28 h-28 shrink-0 -rotate-90" aria-hidden="true">
        {rings.map((ring) => {
          const circ = 2 * Math.PI * ring.r
          const offset = circ * (1 - ring.pct / 100)
          return (
            <g key={ring.label}>
              <circle
                cx="55"
                cy="55"
                r={ring.r}
                fill="none"
                stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)'}
                strokeWidth="7.5"
              />
              <circle
                cx="55"
                cy="55"
                r={ring.r}
                fill="none"
                stroke={ring.color}
                strokeWidth="7.5"
                strokeLinecap="round"
                strokeDasharray={circ}
                strokeDashoffset={offset}
                style={{ transition: 'stroke-dashoffset 0.6s ease' }}
              />
            </g>
          )
        })}
      </svg>

      <div className="flex-1 min-w-[200px] space-y-2 text-xs">
        <div className={`font-black text-sm ${isDark ? 'text-white' : 'text-slate-900'}`}>
          حلقه‌های انرژی عملکرد ویزیتور
        </div>
        {rings.map((ring) => (
          <div key={ring.label} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: ring.color }} />
              <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>{ring.label}</span>
            </span>
            <b className="tabular-nums font-extrabold">{fa(Math.round(ring.pct))}٪</b>
          </div>
        ))}
      </div>
    </section>
  )
}
