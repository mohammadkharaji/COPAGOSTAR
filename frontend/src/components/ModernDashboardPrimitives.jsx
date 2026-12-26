import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { FilterX, RotateCcw, SearchX } from 'lucide-react'
import { useAppearance } from '../AppearanceContext'
import { fa } from '../format'

function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

const TONE_HEX = {
  emerald: '#10B981',
  teal: '#14B8A6',
  sky: '#0EA5E9',
  blue: '#3B82F6',
  indigo: '#6366F1',
  violet: '#8B5CF6',
  pink: '#EC4899',
  amber: '#F59E0B',
  red: '#F43F5E',
  rose: '#F43F5E',
}

/**
 * NumberFlowValue — 21st.dev Number Flow inspired tabular Persian numeric transition.
 * Smoothly interpolates numeric values on filter/period changes with reduced-motion fallback.
 */
export function NumberFlowValue({
  value,
  format = fa,
  duration = 320,
  round = true,
  fallback = '—',
  className = '',
}) {
  const numeric = typeof value === 'number' && Number.isFinite(value) ? value : null
  const [display, setDisplay] = useState(numeric)
  const prevRef = useRef(numeric)

  useEffect(() => {
    if (numeric == null) {
      prevRef.current = null
      setDisplay(null)
      return undefined
    }
    const from = prevRef.current
    prevRef.current = numeric
    if (from == null || from === numeric || prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
      setDisplay(numeric)
      return undefined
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

  if (display == null) {
    return <span className={`tabular-nums ${className}`}>{fallback}</span>
  }
  const formatted = format(round ? Math.round(display) : display)
  return <span className={`tabular-nums inline-block ${className}`}>{formatted}</span>
}

function buildSvgPath(values, width, height, padX = 3, padY = 4) {
  const clean = values.map((v) => (Number.isFinite(Number(v)) ? Number(v) : 0))
  const min = Math.min(...clean)
  const max = Math.max(...clean)
  const range = max - min || 1
  const step = clean.length > 1 ? (width - padX * 2) / (clean.length - 1) : 0
  const coords = clean.map((val, idx) => ({
    x: padX + idx * step,
    y: height - padY - ((val - min) / range) * (height - padY * 2),
  }))
  const line = coords
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
    .join(' ')
  const last = coords[coords.length - 1]
  const first = coords[0]
  const area = `${line} L ${last.x.toFixed(1)},${height} L ${first.x.toFixed(1)},${height} Z`
  return { line, area, last, coords }
}

/**
 * InsetSparkline — 21st.dev KPI Card inset inner-well area sparkline.
 */
export function InsetSparkline({ data = [], tone = 'emerald', height = 34, label = '' }) {
  const { isDark } = useAppearance()
  const rawId = useId()
  const gradId = `inset-spark-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`
  const stroke = TONE_HEX[tone] || TONE_HEX.emerald

  const geom = useMemo(() => {
    if (!Array.isArray(data) || data.length < 2) return null
    return buildSvgPath(data, 160, height, 4, 5)
  }, [data, height])

  if (!geom) return null

  return (
    <div
      className={`mt-2.5 rounded-xl px-2 py-1 border overflow-hidden ${
        isDark
          ? 'bg-[var(--sr-bg-surface-2)]/75 border-white/[0.05]'
          : 'bg-slate-50/90 border-slate-200/70'
      }`}
      aria-label={label || undefined}
      aria-hidden={!label || undefined}
    >
      <svg
        className="w-full block overflow-visible"
        style={{ height }}
        viewBox={`0 0 160 ${height}`}
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stroke} stopOpacity={isDark ? '0.32' : '0.24'} />
            <stop offset="100%" stopColor={stroke} stopOpacity="0.0" />
          </linearGradient>
        </defs>
        <path d={geom.area} fill={`url(#${gradId})`} />
        <path
          d={geom.line}
          fill="none"
          stroke={stroke}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle
          cx={geom.last.x}
          cy={geom.last.y}
          r="2.6"
          fill={stroke}
          stroke={isDark ? '#14171D' : '#FFFFFF'}
          strokeWidth="1.2"
        />
      </svg>
    </div>
  )
}

/**
 * InlineSparkline — 21st.dev InlineAnalyticsTable compact row trend sparkline.
 */
export function InlineSparkline({ data = [], width = 76, height = 22, title = '' }) {
  const { isDark } = useAppearance()
  const rawId = useId()
  const gradId = `inline-spark-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`

  const parsed = useMemo(() => {
    if (!Array.isArray(data) || data.length < 2) return null
    const clean = data.map((v) => Number(v ?? 0))
    const first = clean[0]
    const last = clean[clean.length - 1]
    const delta = last - first
    const color = delta > 0 ? '#10B981' : delta < 0 ? '#F43F5E' : '#0EA5E9'
    return { geom: buildSvgPath(clean, width, height, 3, 4), color, delta }
  }, [data, width, height])

  if (!parsed) {
    return <span className={`text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>—</span>
  }

  return (
    <span
      className="inline-flex items-center align-middle"
      title={title || undefined}
      aria-label={title || (parsed.delta >= 0 ? 'روند صعودی' : 'روند نزولی')}
    >
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="overflow-visible shrink-0"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={parsed.color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={parsed.color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={parsed.geom.area} fill={`url(#${gradId})`} />
        <path
          d={parsed.geom.line}
          fill="none"
          stroke={parsed.color}
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle
          cx={parsed.geom.last.x}
          cy={parsed.geom.last.y}
          r="2.2"
          fill={parsed.color}
        />
      </svg>
    </span>
  )
}

/**
 * SegmentedMeter — 21st.dev Segmented Meter for target attainment & threshold bands.
 * Renders discrete pill segments with semantic colors and expected-pace marker.
 */
export function SegmentedMeter({
  value,
  expected = 1,
  segments = 12,
  maxScale = 1.2,
  isDark: isDarkProp,
  label,
  title,
  compact = true,
}) {
  const { isDark: ctxDark } = useAppearance()
  const isDark = isDarkProp ?? ctxDark

  if (value == null || !Number.isFinite(value)) {
    return <span className={`text-xs font-sans tabular-nums ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>—</span>
  }

  const ratio = Math.max(0, Math.min(value / maxScale, 1))
  const filledCount = Math.round(ratio * segments)
  const expRatio = Math.max(0, Math.min((expected ?? 0) / maxScale, 1)) * 100
  const isAhead = value >= (expected ?? 0)
  const isNear = value >= (expected ?? 0) * 0.9

  const activeSegClass = isAhead
    ? isDark
      ? 'bg-emerald-400'
      : 'bg-emerald-600'
    : isNear
    ? isDark
      ? 'bg-amber-400'
      : 'bg-amber-500'
    : isDark
    ? 'bg-rose-400'
    : 'bg-rose-500'

  const idleSegClass = isDark ? 'bg-white/[0.09]' : 'bg-slate-200/90'

  const textClass = isAhead
    ? isDark
      ? 'text-emerald-400'
      : 'text-emerald-700'
    : isNear
    ? isDark
      ? 'text-amber-400'
      : 'text-amber-700'
    : isDark
    ? 'text-rose-400'
    : 'text-rose-700'

  const pctText = label ?? `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }).format(value * 100)}٪`

  return (
    <div
      className="flex items-center gap-2 min-w-0"
      style={{ perspective: '700px', transformStyle: 'preserve-3d' }}
      data-meter-3d=""
    >
      <span
        className={`text-xs font-bold tabular-nums font-sans min-w-[42px] shrink-0 ${textClass}`}
        style={{ transform: 'translateZ(10px)' }}
      >
        {pctText}
      </span>
      <div
        className={`relative flex items-center gap-[2.5px] shrink-0 ${compact ? 'w-28 h-2.5' : 'flex-1 h-3'}`}
        style={{ transformStyle: 'preserve-3d' }}
        title={title}
        role="progressbar"
        aria-valuenow={Math.round(value * 100)}
        aria-valuemin={0}
        aria-valuemax={Math.round(maxScale * 100)}
        aria-label={title || `تحقق ${pctText}`}
      >
        {Array.from({ length: segments }).map((_, i) => (
          <span
            key={i}
            style={{
              transform:
                i < filledCount
                  ? `translateZ(${4 + Math.round((i / Math.max(1, segments - 1)) * 6)}px)`
                  : 'translateZ(0px)',
            }}
            className={`flex-1 h-full rounded-[3px] transition-colors duration-200 ${
              i < filledCount ? activeSegClass : idleSegClass
            }`}
          />
        ))}
        {expected != null && (
          <span
            style={{ right: `${expRatio}%`, transform: 'translateZ(14px)' }}
            aria-hidden="true"
            className={`absolute -top-0.5 -bottom-0.5 w-[2px] rounded-full z-10 pointer-events-none ${
              isDark ? 'bg-white shadow-[0_0_6px_rgba(255,255,255,0.7)]' : 'bg-slate-900'
            }`}
            style={{ right: `${expRatio}%` }}
          />
        )}
      </div>
    </div>
  )
}

/**
 * SlidingTabs — 21st.dev Sliding Tabs with smooth active-pill indicator (RTL-safe, explicit transform/width transitions).
 */
export function SlidingTabs({
  items = [],
  value,
  onChange,
  ariaLabel,
  accent = 'emerald',
  className = '',
  dataAttr = {},
  containerRef: externalRef,
}) {
  const { isDark } = useAppearance()
  const innerRef = useRef(null)
  const listRef = externalRef || innerRef
  const btnRefs = useRef({})
  const [indicator, setIndicator] = useState({ left: 0, width: 0, ready: false })

  useLayoutEffect(() => {
    const measure = () => {
      const container = listRef.current
      const activeBtn = btnRefs.current[value]
      if (!container || !activeBtn) {
        setIndicator((prev) => (prev.ready ? { left: 0, width: 0, ready: false } : prev))
        return
      }
      const left = activeBtn.offsetLeft
      const width = activeBtn.offsetWidth
      if (width > 0) {
        setIndicator({ left, width, ready: true })
      }
    }
    measure()
    if (typeof ResizeObserver === 'undefined' || !listRef.current) return undefined
    const ro = new ResizeObserver(measure)
    ro.observe(listRef.current)
    return () => ro.disconnect()
  }, [value, items, listRef])

  const pillColor = accent === 'sky'
    ? isDark
      ? 'bg-sky-500/20 border border-sky-500/35 shadow-xs'
      : 'bg-sky-700 border border-sky-700 shadow-xs'
    : isDark
      ? 'bg-emerald-500/20 border border-emerald-500/35 shadow-xs'
      : 'bg-emerald-700 border border-emerald-700 shadow-xs'

  const activeText = accent === 'sky'
    ? isDark
      ? 'text-sky-300'
      : 'text-white'
    : isDark
      ? 'text-emerald-300'
      : 'text-white'

  const fallbackActiveBg = !indicator.ready ? pillColor : 'border border-transparent'

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={ariaLabel}
      {...dataAttr}
      className={`relative flex items-center gap-1.5 overflow-x-auto p-1.5 rounded-2xl border [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] ${
        isDark
          ? 'bg-[var(--sr-bg-surface)] border-white/[0.07]'
          : 'bg-white border-slate-200/80 shadow-xs'
      } ${className}`}
    >
      {indicator.ready && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute top-1.5 bottom-1.5 rounded-xl transition-[transform,width] duration-200 ease-[var(--ease-out)] ${pillColor}`}
          style={{
            left: 0,
            width: `${indicator.width}px`,
            transform: `translateX(${indicator.left}px)`,
          }}
        />
      )}
      {items.map((item) => {
        const Icon = item.icon
        const active = item.id === value
        return (
          <button
            key={item.id}
            ref={(el) => {
              if (el) btnRefs.current[item.id] = el
              else delete btnRefs.current[item.id]
            }}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange?.(item.id)}
            className={`relative z-10 sr-pressable sr-focus-ring flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors duration-150 shrink-0 cursor-pointer ${
              active
                ? `${activeText} ${fallbackActiveBg}`
                : isDark
                  ? 'text-slate-300 hover:text-white hover:bg-white/[0.05] border border-transparent'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 border border-transparent'
            }`}
          >
            {Icon && <Icon size={13} />}
            <span>{item.label}</span>
          </button>
        )
      })}
    </div>
  )
}

/**
 * EmptyFiltersState — 21st.dev Cnippet Empty (Filters) composable zero-result state.
 */
export function EmptyFiltersState({
  title = 'داده‌ای برای این فیلترها یافت نشد',
  description = 'محدودیت جستجو یا فیلترهای فعال را تغییر دهید تا نتایج دوباره نمایش داده شوند.',
  actionLabel = 'پاک کردن فیلترها',
  onReset,
  variant = 'filter',
  compact = false,
}) {
  const { isDark } = useAppearance()
  const Icon = variant === 'search' ? SearchX : FilterX

  return (
    <div
      role="status"
      className={`w-full flex flex-col items-center justify-center text-center rounded-2xl border border-dashed ${
        compact ? 'py-7 px-4' : 'py-10 px-6'
      } ${
        isDark
          ? 'bg-[var(--sr-bg-surface-2)]/40 border-white/[0.1] text-slate-200'
          : 'bg-slate-50/70 border-slate-200 text-slate-800'
      }`}
    >
      <div
        className={`w-11 h-11 rounded-2xl flex items-center justify-center mb-3 border ${
          isDark
            ? 'bg-white/[0.05] border-white/[0.08] text-slate-300'
            : 'bg-white border-slate-200 text-slate-600 shadow-xs'
        }`}
      >
        <Icon size={20} />
      </div>
      <h3 className={`text-sm font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
        {title}
      </h3>
      {description && (
        <p className={`text-xs mt-1 max-w-md leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
          {description}
        </p>
      )}
      {onReset && (
        <button
          type="button"
          onClick={onReset}
          className={`mt-3.5 sr-pressable sr-focus-ring inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
            isDark
              ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/30'
              : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
          }`}
        >
          <RotateCcw size={13} />
          <span>{actionLabel}</span>
        </button>
      )}
    </div>
  )
}

/**
 * DashboardStatsSkeleton — 21st.dev geometry-matched KPI & chart loading skeleton (prevents CLS).
 */
export function DashboardStatsSkeleton({ cards = 4, showHero = false, rows = 3 }) {
  const { isDark } = useAppearance()
  const barBg = isDark ? 'bg-white/[0.08]' : 'bg-black/[0.06]'
  const barSoft = isDark ? 'bg-white/[0.05]' : 'bg-black/[0.04]'

  return (
    <div className="space-y-4 w-full" role="status" aria-label="در حال بارگذاری…">
      {showHero && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 sr-surface-card rounded-[24px] p-6 min-h-[240px] flex flex-col justify-between animate-pulse">
            <div className="flex items-center justify-between">
              <div className={`h-6 w-36 rounded-full ${barBg}`} />
              <div className={`h-6 w-20 rounded-full ${barSoft}`} />
            </div>
            <div className={`h-10 w-56 rounded-xl ${barBg}`} />
            <div className="grid grid-cols-3 gap-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className={`h-16 rounded-2xl ${barSoft}`} />
              ))}
            </div>
          </div>
          <div className="lg:col-span-4 sr-surface-card rounded-[24px] p-6 min-h-[240px] flex flex-col justify-between animate-pulse">
            <div className={`h-5 w-40 rounded-lg ${barBg}`} />
            <div className="flex items-center gap-4">
              <div className={`w-20 h-20 rounded-full shrink-0 ${barSoft}`} />
              <div className="flex-1 space-y-2">
                <div className={`h-4 w-28 rounded-md ${barBg}`} />
                <div className={`h-6 w-36 rounded-md ${barSoft}`} />
              </div>
            </div>
            <div className={`h-3 w-full rounded-md ${barSoft}`} />
          </div>
        </div>
      )}

      <div className={`grid grid-cols-2 ${cards === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'} gap-3.5`}>
        {Array.from({ length: cards }).map((_, i) => (
          <div
            key={i}
            className="sr-surface-card rounded-2xl p-4 min-h-[124px] flex flex-col justify-between animate-pulse"
          >
            <div className="flex items-center justify-between gap-2">
              <div className={`h-3 w-24 rounded-md ${barBg}`} />
              <div className={`w-8 h-8 rounded-xl ${barSoft}`} />
            </div>
            <div className={`h-6 w-28 rounded-lg ${barBg}`} />
            <div className={`h-7 w-full rounded-xl ${barSoft}`} />
          </div>
        ))}
      </div>

      {rows > 0 && (
        <div className="sr-surface-card rounded-3xl p-5 space-y-3 animate-pulse">
          <div className="flex items-center justify-between">
            <div className={`h-4 w-40 rounded-md ${barBg}`} />
            <div className={`h-6 w-24 rounded-full ${barSoft}`} />
          </div>
          {Array.from({ length: rows }).map((_, idx) => (
            <div key={idx} className={`h-10 w-full rounded-xl ${barSoft}`} />
          ))}
        </div>
      )}
    </div>
  )
}
