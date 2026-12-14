import { useEffect } from 'react'
import { Activity, Radar, X } from 'lucide-react'
import { useApi } from '../api'
import { useAppearance } from '../AppearanceContext'
import { fa } from '../format'
import { CalendarStatusBar } from '../overview/OverviewKPICards'
import { DailyBriefingCard } from '../components/Phase2SpatialBI'
import { AnomalyRadarStrip } from '../components/Phase3Intelligence'

/**
 * Trigger pill button for the Collapsible Live Telemetry Drawer.
 */
export function LiveTelemetryButton({ core = 'kg', onClick, open = false }) {
  const { isDark } = useAppearance()
  const res = useApi('/intelligence/anomalies', { core })
  const count = res.data?.anomalies?.length ?? 0

  return (
    <button
      type="button"
      data-telemetry-trigger
      onClick={onClick}
      aria-expanded={open}
      className={`sr-pressable sr-focus-ring h-10 inline-flex items-center gap-2 text-xs font-bold px-3.5 rounded-xl border transition-colors cursor-pointer whitespace-nowrap ${
        open
          ? 'bg-emerald-700 text-white border-emerald-700'
          : isDark
          ? 'bg-[var(--sr-bg-surface)] hover:bg-[var(--sr-bg-surface-2)] border-[var(--sr-border-subtle)] text-slate-200'
          : 'bg-white hover:bg-slate-50 border-slate-200/90 text-slate-800 shadow-xs'
      }`}
    >
      <span className="relative flex h-2 w-2 shrink-0">
        <span className={`relative inline-flex rounded-full h-2 w-2 ${count > 0 ? 'bg-rose-500' : 'bg-emerald-500'}`} />
      </span>
      <Activity size={14} className={open ? 'text-white' : isDark ? 'text-emerald-400' : 'text-emerald-700'} />
      <span>تله‌متری زنده</span>
      {count > 0 && (
        <span
          className={`px-1.5 py-0.5 rounded-full text-[11px] font-black tabular-nums ${
            open
              ? 'bg-white text-emerald-900'
              : 'bg-rose-600 text-white'
          }`}
        >
          {fa(count)}
        </span>
      )}
    </button>
  )
}

/**
 * Slide-over Liquid Glass Drawer hosting Daily Briefing, Anomaly Radar, and Jalali Calendar Timeline.
 */
export default function LiveTelemetryDrawer({
  open,
  onClose,
  core = 'kg',
  cal,
  overview,
  pace,
  target,
  returnsTotal,
  onNavigate,
}) {
  const { isDark } = useAppearance()

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="کشوی تله‌متری زنده"
      data-telemetry-drawer
      dir="rtl"
      onClick={onClose}
      className="fixed inset-0 z-50 flex justify-end bg-black/45"
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className={`sr-liquid-glass-heavy sr-popover-enter w-full max-w-xl h-full border-r p-4 sm:p-6 overflow-y-auto space-y-4 shadow-[0_24px_70px_rgba(0,0,0,0.55)] ${
          isDark ? 'border-white/15 text-slate-100' : 'border-slate-200 text-slate-900'
        }`}
      >
        <div className={`flex items-center justify-between pb-3 border-b ${isDark ? 'border-white/10' : 'border-slate-200/80'}`}>
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-700 dark:text-emerald-400">
              <Radar size={18} />
            </span>
            <div>
              <h2 className="text-sm font-black">تله‌متری و نبض زنده فروش</h2>
              <p className="text-xs text-[var(--sr-text-secondary)]">بریفینگ روزانه، رادار ناهنجاری‌ها و خط زمان کاری</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن کشوی تله‌متری"
            className={`sr-focus-ring min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center cursor-pointer ${
              isDark ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-slate-200/70 text-slate-700'
            }`}
          >
            <X size={18} />
          </button>
        </div>

        {cal && <CalendarStatusBar cal={cal} />}

        <DailyBriefingCard
          overview={overview}
          pace={pace}
          target={target}
          returnsTotal={returnsTotal}
          onNavigate={(pg, arg) => {
            onNavigate?.(pg, arg)
            onClose?.()
          }}
        />

        <AnomalyRadarStrip
          core={core}
          onNavigate={(pg, arg) => {
            onNavigate?.(pg, arg)
            onClose?.()
          }}
        />
      </aside>
    </div>
  )
}
