import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  Crown,
  Flame,
  Pause,
  Play,
  ShieldAlert,
  Sparkles,
  Tv,
  X,
} from 'lucide-react'
import { useAppearance } from '../AppearanceContext'
import { billions1, fa } from '../format'
import { SpatialTiltCard } from './AntigravityPrimitives'

function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * AnimatedNumber — Smooth 350ms tabular Persian number roll-up with reduced-motion fallback.
 */
export function AnimatedNumber({ value, format = fa, duration = 360 }) {
  const numeric = typeof value === 'number' && Number.isFinite(value) ? value : null
  const [display, setDisplay] = useState(numeric)
  const prevRef = useRef(numeric)

  useEffect(() => {
    if (numeric == null) {
      prevRef.current = null
      setDisplay(null)
      return
    }
    const from = prevRef.current
    prevRef.current = numeric
    if (from == null || from === numeric || prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
      setDisplay(numeric)
      return
    }
    let rafId = 0
    const start = performance.now()
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      setDisplay(from + (numeric - from) * eased)
      if (t < 1) {
        rafId = requestAnimationFrame(step)
      } else {
        setDisplay(numeric)
      }
    }
    rafId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(rafId)
  }, [numeric, duration])

  if (display == null) return '—'
  return format(Math.round(display))
}

export const BOARDROOM_PAGES = [
  { id: 'overview', label: 'نمای کلی' },
  { id: 'target', label: 'تارگت و بودجه' },
  { id: 'inventory', label: 'موجودی انبارها' },
  { id: 'club_visitor', label: 'باشگاه فروش' },
]

/**
 * BoardroomBar — Floating Liquid Glass controller for Executive Boardroom / TV Mode (Alt+P).
 */
export function BoardroomBar({
  active,
  autoCycle,
  onToggleCycle,
  onExit,
  currentPage,
  onSelectPage,
  allowedPages = null,
  isAdmin = false,
}) {
  const { isDark } = useAppearance()
  if (!active) return null

  const visiblePages = BOARDROOM_PAGES.filter((p) => isAdmin || !allowedPages || allowedPages.includes(p.id))

  return (
    <div
      role="region"
      aria-label="نوار کنترل حالت ارائه هیئت‌مدیره"
      dir="rtl"
      className="fixed bottom-4 inset-x-0 z-50 flex justify-center px-4 pointer-events-none"
    >
      <div
        className={`pointer-events-auto sr-liquid-glass-heavy rounded-full px-3.5 py-2 border shadow-[0_18px_50px_rgba(0,0,0,0.45)] flex items-center flex-wrap gap-2 ${
          isDark ? 'border-white/15 text-slate-100' : 'border-slate-200/90 text-slate-900'
        }`}
      >
        <span className="inline-flex items-center gap-1.5 text-xs font-black text-emerald-400 px-2">
          <Tv size={14} />
          حالت ارائه
        </span>

        <div className={`h-4 w-px ${isDark ? 'bg-white/10' : 'bg-slate-200'}`} />

        <div className="flex items-center gap-1">
          {visiblePages.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectPage?.(p.id)}
              className={`px-2.5 py-1 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                currentPage === p.id
                  ? 'bg-emerald-600 text-white'
                  : isDark
                  ? 'text-slate-300 hover:bg-white/10'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className={`h-4 w-px ${isDark ? 'bg-white/10' : 'bg-slate-200'}`} />

        <button
          type="button"
          onClick={onToggleCycle}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold cursor-pointer transition-colors ${
            autoCycle
              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/35'
              : isDark
              ? 'bg-white/[0.06] text-slate-300 hover:bg-white/10'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          {autoCycle ? <Pause size={12} /> : <Play size={12} />}
          <span>{autoCycle ? 'چرخش خودکار فعال' : 'چرخش ۳۰ث'}</span>
        </button>

        <button
          type="button"
          onClick={onExit}
          aria-label="خروج از حالت ارائه"
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold cursor-pointer transition-colors ${
            isDark ? 'bg-rose-500/15 text-rose-300 hover:bg-rose-500/25' : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
          }`}
        >
          <X size={13} />
          <span>خروج</span>
        </button>
      </div>
    </div>
  )
}

/**
 * ReturnsGravityRadar — Visual leakage flow + Top 3 Return Hotspots for ReturnsPage.
 */
export function ReturnsGravityRadar({ summary, onSelectReason }) {
  const { isDark } = useAppearance()
  if (!summary) return null

  const reasons = [...(summary.by_reason ?? summary.reasons ?? [])]
    .sort((a, b) => Number(b.return_rial ?? b.rial ?? b.sum_rial ?? 0) - Number(a.return_rial ?? a.rial ?? a.sum_rial ?? 0))
    .slice(0, 3)

  const branches = [...(summary.by_branch ?? summary.branches ?? [])]
    .sort((a, b) => Number(b.return_rial ?? b.rial ?? b.sum_rial ?? 0) - Number(a.return_rial ?? a.rial ?? a.sum_rial ?? 0))
    .slice(0, 3)

  const hotspots = reasons.length > 0 ? reasons : branches
  if (hotspots.length === 0) return null

  const totalRial = Number(summary.total?.return_rial ?? summary.total?.rial ?? summary.total?.sum_rial ?? 0)
  const isReasonMode = reasons.length > 0

  return (
    <section
      aria-label="رادار نشت فروش و کانون‌های مرجوعی"
      className={`rounded-2xl border p-4 sm:p-5 space-y-3.5 ${
        isDark
          ? 'bg-[var(--sr-bg-surface)] border-rose-500/20 shadow-[0_8px_28px_rgba(0,0,0,0.35)]'
          : 'bg-white border-rose-200/80 shadow-[0_4px_20px_rgba(244,63,94,0.06)]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
            <Flame size={16} />
          </span>
          <div>
            <h3 className={`text-sm font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
              رادار کانون‌های نشت و مرجوعی
            </h3>
            <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              ۳ کانون اصلی بیشترین سهم برگشتی حواله {isReasonMode ? '(کلیک برای فیلتر علت)' : ''}
            </p>
          </div>
        </div>
        {totalRial > 0 && (
          <span className="px-3 py-1 rounded-full text-xs font-extrabold tabular-nums bg-rose-500/15 text-rose-400 border border-rose-500/30">
            کل نشت دوره: {billions1(totalRial)} م.ر
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {hotspots.map((item, idx) => {
          const val = Number(item.return_rial ?? item.rial ?? item.sum_rial ?? 0)
          const share = totalRial > 0 ? Math.min(100, (val / totalRial) * 100) : 0
          const name = item.reason ?? item.branch ?? item.label ?? item.name ?? 'نامشخص'
          const count = item.orders ?? item.count ?? item.invoices ?? item.rows ?? 0

          return (
            <SpatialTiltCard
              key={name + idx}
              glare="rose"
              maxTilt={3}
              onClick={() => isReasonMode && onSelectReason?.(name)}
              className={`rounded-2xl border p-3.5 ${isReasonMode ? 'cursor-pointer' : ''} ${
                isDark
                  ? 'bg-rose-500/[0.05] border-rose-500/20 hover:border-rose-400/40'
                  : 'bg-rose-50/50 border-rose-200/80 hover:border-rose-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="inline-flex items-center gap-1 text-xs font-black text-rose-400">
                  <ShieldAlert size={13} />
                  کانون #{fa(idx + 1)}
                </span>
                <span className="text-xs font-bold tabular-nums text-rose-400">
                  {fa(Number(share.toFixed(1)))}٪ سهم
                </span>
              </div>
              <div className={`text-xs sm:text-sm font-extrabold truncate ${isDark ? 'text-slate-100' : 'text-slate-900'}`} title={name}>
                {name}
              </div>
              <div className="flex items-center justify-between mt-2 text-xs">
                <span className="tabular-nums font-bold text-rose-400">{billions1(val)} م.ر</span>
                <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>{fa(count)} حواله</span>
              </div>
              <div className={`mt-2 h-1.5 rounded-full overflow-hidden ${isDark ? 'bg-white/[0.07]' : 'bg-rose-100'}`}>
                <div
                  className="h-full rounded-full bg-gradient-to-l from-rose-500 to-orange-400 transition-[width] duration-300"
                  style={{ width: `${Math.max(8, share)}%` }}
                />
              </div>
            </SpatialTiltCard>
          )
        })}
      </div>
    </section>
  )
}

/**
 * VipObsidianSpotlight — Obsidian & Gold 3D cards + At-risk VIP ribbon for VipCustomersPage.
 */
export function VipObsidianSpotlight({ customers = [], kpis = {}, onOpenCustomer, onFilterInactive }) {
  const { isDark } = useAppearance()
  const top3 = [...customers]
    .sort((a, b) => Number(b.net_rial ?? 0) - Number(a.net_rial ?? 0))
    .slice(0, 3)

  const inactiveCount = Number(kpis.inactive_vips ?? Math.max(0, (kpis.total_vips ?? 0) - (kpis.active_vips ?? 0)))

  if (top3.length === 0 && inactiveCount <= 0) return null

  return (
    <section aria-label="ویترین مشتریان طلایی VIP" className="space-y-3">
      {inactiveCount > 0 && (
        <div
          className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
            isDark
              ? 'bg-amber-500/[0.08] border-amber-400/30 text-amber-200'
              : 'bg-amber-50 border-amber-300 text-amber-900'
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-bold">
            <AlertTriangle size={15} className="text-amber-400 shrink-0" />
            <span>
              هشدار نبض VIP: <b className="tabular-nums">{fa(inactiveCount)}</b> مشتری ویژه در بازه انتخابی بدون خرید (در آستانه ریزش) هستند.
            </span>
          </div>
          {onFilterInactive && (
            <button
              type="button"
              onClick={onFilterInactive}
              className="px-3 py-1 rounded-xl text-xs font-bold bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
            >
              مشاهده راکدهای VIP
            </button>
          )}
        </div>
      )}

      {top3.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {top3.map((c, idx) => (
            <SpatialTiltCard
              key={c.customer_code || idx}
              glare="amber"
              maxTilt={3.5}
              onClick={() => onOpenCustomer?.(c.customer_code)}
              className={`rounded-2xl border p-4 cursor-pointer ${
                isDark
                  ? 'bg-gradient-to-br from-slate-900/95 via-zinc-900/95 to-amber-950/35 border-amber-400/30 shadow-[0_12px_32px_rgba(0,0,0,0.45)]'
                  : 'bg-gradient-to-br from-amber-50/70 via-white to-orange-50/50 border-amber-300/80 shadow-[0_6px_22px_rgba(245,158,11,0.1)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2 ag-depth-layer-sm">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-500/20 text-amber-400 border border-amber-400/35">
                  <Crown size={12} />
                  {c.vip_tier || `VIP #${fa(idx + 1)}`}
                </span>
                <span className={`text-xs font-semibold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  {c.branch || '—'}
                </span>
              </div>
              <div className={`text-sm font-black truncate ag-depth-layer ${isDark ? 'text-amber-50' : 'text-slate-900'}`} title={c.customer_name}>
                {c.customer_name || c.customer_code}
              </div>
              <div className="flex items-center justify-between mt-3 pt-2 border-t border-amber-500/15 text-xs">
                <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>فروش خالص:</span>
                <b className="tabular-nums font-extrabold text-amber-400">{billions1(c.net_rial ?? 0)} م.ر</b>
              </div>
            </SpatialTiltCard>
          ))}
        </div>
      )}
    </section>
  )
}
