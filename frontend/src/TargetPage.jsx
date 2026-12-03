import { useState, useMemo, useEffect } from 'react'
import {
  LineChart,
  Line,
  ResponsiveContainer,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'
import {
  Target,
  TrendingUp,
  Calendar,
  CheckCircle2,
  Award,
  Clock,
  AlertTriangle,
  ArrowUpRight,
  ArrowUpDown,
  Sparkles,
  Search,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react'
import { useApi } from './api'
import { useAppearance } from './AppearanceContext'
import { billions1, dayLabel, fa, monthLabel } from './format'
import { pct } from './ui'

const BY = [
  ['branch', 'شعبه'],
  ['manager', 'مدیر'],
  ['supervisor', 'سرپرست'],
  ['visitor', 'ویزیتور'],
  ['line', 'لاین'],
  ['group', 'گروه کالا'],
  ['category', 'دسته کالا'],
]

const FILTERS = [
  ['branch', 'شعبه'],
  ['line', 'لاین'],
  ['manager', 'مدیر'],
  ['supervisor', 'سرپرست'],
  ['group', 'گروه کالا'],
  ['category', 'دسته کالا'],
  ['visitor', 'ویزیتور'],
]

const DRILL_NEXT = {
  branch: 'supervisor',
  manager: 'supervisor',
  supervisor: 'visitor',
  line: 'branch',
  group: 'category',
  category: 'visitor',
}

const STATUS = {
  ahead: ['در مسیر یا جلوتر', 'ahead'],
  near: ['کمی عقب‌تر', 'near'],
  behind: ['عقب‌تر از مسیر', 'behind'],
}

const STATUS_CAPSULES = [
  {
    key: 'ahead',
    title: 'در مسیر یا جلوتر',
    desc: '۱۰۰٪ یا بیشتر از برنامه تا امروز',
    activeDark: 'bg-[#30D158]/20 border-[#30D158]/50 shadow-[0_0_16px_rgba(48,209,88,0.22)]',
    activeLight: 'bg-[#16A34A]/15 border-[#16A34A]/45 shadow-sm',
    idleDark: 'bg-[#30D158]/10 border-[#30D158]/20 hover:bg-[#30D158]/15',
    idleLight: 'bg-[#16A34A]/5 border-[#16A34A]/20 hover:bg-[#16A34A]/10',
    titleDark: 'text-[#30D158]',
    titleLight: 'text-[#16A34A]',
    subDark: 'text-emerald-300/80',
    subLight: 'text-emerald-700',
    numDark: 'text-[#30D158]',
    numLight: 'text-[#16A34A]',
  },
  {
    key: 'near',
    title: 'کمی عقب‌تر',
    desc: '۹۰٪ تا ۱۰۰٪ برنامه تا امروز',
    activeDark: 'bg-[#FF9F0A]/20 border-[#FF9F0A]/50 shadow-[0_0_16px_rgba(255,159,10,0.22)]',
    activeLight: 'bg-[#FF9F0A]/15 border-[#FF9F0A]/45 shadow-sm',
    idleDark: 'bg-[#FF9F0A]/10 border-[#FF9F0A]/20 hover:bg-[#FF9F0A]/15',
    idleLight: 'bg-[#FF9F0A]/5 border-[#FF9F0A]/20 hover:bg-[#FF9F0A]/10',
    titleDark: 'text-[#FF9F0A]',
    titleLight: 'text-amber-700',
    subDark: 'text-amber-300/80',
    subLight: 'text-amber-700',
    numDark: 'text-[#FF9F0A]',
    numLight: 'text-amber-700',
  },
  {
    key: 'behind',
    title: 'عقب‌تر از مسیر',
    desc: 'کمتر از ۹۰٪ برنامه تا امروز',
    activeDark: 'bg-[#FF453A]/20 border-[#FF453A]/50 shadow-[0_0_16px_rgba(255,69,58,0.22)]',
    activeLight: 'bg-[#FF453A]/15 border-[#FF453A]/45 shadow-sm',
    idleDark: 'bg-[#FF453A]/10 border-[#FF453A]/20 hover:bg-[#FF453A]/15',
    idleLight: 'bg-[#FF453A]/5 border-[#FF453A]/20 hover:bg-[#FF453A]/10',
    titleDark: 'text-[#FF453A]',
    titleLight: 'text-rose-700',
    subDark: 'text-rose-300/80',
    subLight: 'text-rose-700',
    numDark: 'text-[#FF453A]',
    numLight: 'text-rose-700',
  },
]

const bn = (v) => (v == null ? '—' : billions1(v))
const optLabel = (o) => (typeof o === 'string' ? o : o.label)
const optValue = (o) => (typeof o === 'string' ? o : o.value)

/**
 * Custom Glassmorphic Dark/Light Chart Tooltip
 */
function TrajectoryTooltip({ active, payload, label, isDark }) {
  if (!active || !payload?.length) return null

  const row = payload[0]?.payload
  if (!row) return null

  const actual = row.actual != null ? row.actual : null
  const expected = row.expected != null ? row.expected : null
  const delta = actual != null && expected != null ? actual - expected : null

  return (
    <div
      dir="rtl"
      className="glass-tooltip rounded-2xl p-3.5 text-right min-w-[210px] transition-all"
    >
      <div
        className={`flex items-center justify-between pb-2 mb-2 border-b text-xs font-bold ${
          isDark ? 'border-white/[0.08] text-slate-200' : 'border-slate-200/70 text-slate-800'
        }`}
      >
        <span className="flex items-center gap-1.5">
          <Calendar size={13} className="text-[#0A84FF]" />
          <span>{dayLabel(label)}</span>
        </span>
        <span className="text-[10px] font-mono tabular-nums px-2 py-0.5 rounded-full glass-pill text-[var(--text-secondary)]">
          {label}
        </span>
      </div>

      <div className="space-y-2 text-xs">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
            <span className="w-2 h-2 rounded-full bg-[#0A84FF] shrink-0" />
            <span>تحقق تجمعی:</span>
          </span>
          <b className={`font-sans font-bold tabular-nums ${isDark ? 'text-sky-400' : 'text-[#0A84FF]'}`}>
            {actual != null ? `${fa(actual)} میلیارد ریال` : '—'}
          </b>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
            <span className="w-2 h-2 rounded-full bg-slate-400 shrink-0" />
            <span>مسیر مورد انتظار:</span>
          </span>
          <b className="font-sans font-bold tabular-nums text-[var(--text-primary)]">
            {expected != null ? `${fa(expected)} میلیارد ریال` : '—'}
          </b>
        </div>

        {delta != null && (
          <div
            className={`flex items-center justify-between gap-3 pt-1.5 border-t text-[11px] ${
              isDark ? 'border-white/[0.06]' : 'border-slate-200/60'
            }`}
          >
            <span className="text-[var(--text-secondary)]">اختلاف تجمعی:</span>
            <span
              className={`font-sans font-bold tabular-nums ${
                delta >= 0
                  ? isDark
                    ? 'text-[#30D158]'
                    : 'text-[#16A34A]'
                  : 'text-[#FF453A]'
              }`}
            >
              {delta >= 0 ? '+' : ''}
              {fa(Number(delta.toFixed(2)))} میلیارد ریال
            </span>
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * Status Badge Component
 */
function StatusBadge({ status, isDark }) {
  if (!status) return <span className="text-xs text-[var(--text-muted)]">—</span>

  const isAhead = status === 'ahead'
  const isNear = status === 'near'
  const [text] = STATUS[status] ?? ['—', '']

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
        isAhead
          ? isDark
            ? 'bg-[#30D158]/15 border border-[#30D158]/30 text-[#30D158]'
            : 'bg-[#16A34A]/10 border border-[#16A34A]/25 text-[#16A34A]'
          : isNear
          ? 'bg-[#FF9F0A]/15 border border-[#FF9F0A]/30 text-[#FF9F0A]'
          : 'bg-[#FF453A]/15 border border-[#FF453A]/30 text-[#FF453A]'
      }`}
    >
      {text}
    </span>
  )
}

/**
 * Target Progress Mini-Bar with Expected Pace Marker
 */
function TargetProgressBar({ value, expected, isDark }) {
  if (value == null) {
    return <span className="text-xs font-sans tabular-nums text-[var(--text-muted)]">—</span>
  }

  const w = Math.min(value / 1.2, 1) * 100
  const expW = Math.min((expected ?? 0) / 1.2, 1) * 100

  const isAhead = value >= (expected ?? 0)
  const isNear = value >= (expected ?? 0) * 0.9

  return (
    <div className="flex items-center gap-2">
      <span
        className={`text-xs font-bold tabular-nums font-sans min-w-[42px] ${
          isAhead
            ? isDark
              ? 'text-[#30D158]'
              : 'text-[#16A34A]'
            : isNear
            ? 'text-[#FF9F0A]'
            : 'text-[#FF453A]'
        }`}
      >
        {pct(value)}
      </span>
      <div
        className={`relative w-24 h-2 rounded-full overflow-hidden shrink-0 ${isDark ? 'bg-white/10' : 'bg-slate-200/80'}`}
        title={`تحقق: ${pct(value)} · انتظار تا امروز: ${pct(expected)}`}
      >
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            isAhead
              ? 'bg-[#30D158] shadow-[0_0_8px_rgba(48,209,88,0.45)]'
              : isNear
              ? 'bg-[#FF9F0A]'
              : 'bg-[#FF453A]'
          }`}
          style={{ width: `${w}%` }}
        />
        <div
          className={`absolute top-0 bottom-0 w-0.5 z-10 ${isDark ? 'bg-white shadow-[0_0_4px_#FFF]' : 'bg-slate-900'}`}
          style={{ right: `${expW}%` }}
        />
      </div>
    </div>
  )
}

/**
 * TargetPage (تحقق تارگت و بودجه)
 */
export default function TargetPage({ core, selectedMonth, onMonthChange, selectedFilters, onFiltersChange }) {
  const { isDark } = useAppearance()
  const [targetMonth, setTargetMonth] = useState(selectedMonth || '')
  const [hasFallback, setHasFallback] = useState(false)
  const [by, setBy] = useState('branch')
  const [localSel, setLocalSel] = useState({})
  const sel = selectedFilters ?? localSel
  const setSel = (update) => {
    const next = typeof update === 'function' ? update(sel) : update
    if (onFiltersChange) onFiltersChange(next)
    else setLocalSel(next)
  }
  const [statusFilter, setStatusFilter] = useState(null) // null | 'ahead' | 'near' | 'behind'
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState({ key: null, dir: 'desc' })

  // Sync if selectedMonth prop changes externally (including external reset to '')
  useEffect(() => {
    setTargetMonth(selectedMonth || '')
    setHasFallback(false)
  }, [selectedMonth])

  const activeMonth = hasFallback ? '' : targetMonth
  const params = { core, by, ...(activeMonth && { month: activeMonth }), ...sel }
  const r = useApi('/target', params)

  // Only fallback locally on 404 (missing month in target DB), without mutating global App month
  useEffect(() => {
    if (r.error && r.errorStatus === 404 && activeMonth && !hasFallback) {
      setHasFallback(true)
      setTargetMonth('')
    }
  }, [r.error, r.errorStatus, activeMonth, hasFallback])

  // Prune any active filter value that no longer exists in cascading options
  useEffect(() => {
    const opts = r.data?.options
    if (!opts) return
    const staleKeys = Object.keys(sel).filter((k) => {
      const allowed = opts[k]
      return Array.isArray(allowed) && !allowed.some((o) => optValue(o) === sel[k])
    })
    if (staleKeys.length > 0) {
      setSel((prev) => {
        const next = { ...prev }
        staleKeys.forEach((k) => delete next[k])
        return next
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r.data?.options])

  const setMonth = (m) => {
    setHasFallback(false)
    setTargetMonth(m)
    if (onMonthChange) onMonthChange(m)
  }

  const setFilter = (k, v) =>
    setSel((s) => {
      const n = { ...s }
      if (v) n[k] = v
      else delete n[k]
      return n
    })

  const toggleSort = (key) => {
    setSortBy((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' }
        : { key, dir: key === 'gap_rial' ? 'asc' : 'desc' },
    )
  }

  const handleDrillDown = (row) => {
    if (row.synthetic || !DRILL_NEXT[by]) return
    const filterKey = by
    const filterVal = row.key
    if (!filterVal) return
    setFilter(filterKey, filterVal)
    setBy(DRILL_NEXT[by])
    setStatusFilter(null)
    setSearchQuery('')
  }

  const d = r.data
  const filteredRows = useMemo(() => {
    const rows = (d?.rows ?? []).filter((row) => {
      if (statusFilter && row.status !== statusFilter) return false
      if (searchQuery.trim() && !row.label?.toLowerCase().includes(searchQuery.toLowerCase())) return false
      return true
    })
    if (!sortBy.key) return rows
    const k = sortBy.key
    const mult = sortBy.dir === 'asc' ? 1 : -1
    return [...rows].sort((a, b) => {
      const av = a[k]
      const bv = b[k]
      if (av == null && bv == null) return 0
      if (av == null) return 1
      if (bv == null) return -1
      return (av - bv) * mult
    })
  }, [d?.rows, statusFilter, searchQuery, sortBy])

  if (r.error && !r.data) {
    if (r.errorStatus === 404 && activeMonth && !hasFallback) {
      return (
        <div className="flex items-center justify-center p-16 text-xs text-slate-400 gap-2">
          <Sparkles size={16} className="animate-spin text-emerald-400" />
          <span>در حال دریافت آخرین ماه تارگت بارگذاری‌شده…</span>
        </div>
      )
    }
    return (
      <div className="w-full max-w-[1600px] mx-auto p-4 sm:p-6">
        <div
          className="glass-surface border border-[#FF453A]/30 p-6 rounded-2xl text-xs font-bold text-center text-[#FF453A]"
          role="alert"
        >
          <p>دریافت داده‌های تارگت با خطا مواجه شد. لطفاً دوباره تلاش فرمایید.</p>
          <div className="mt-3 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setMonth('')}
              className="px-4 py-2 rounded-full bg-[#0A84FF] hover:opacity-90 text-white font-bold text-xs cursor-pointer transition-all shadow-sm"
            >
              مشاهده آخرین ماه تارگت موجود
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (r.loading && !r.data) {
    return (
      <div className="flex items-center justify-center p-16 text-xs text-[var(--text-secondary)] gap-2">
        <Sparkles size={16} className="animate-spin text-[#0A84FF]" />
        <span>در حال بارگذاری اطلاعات تارگت و تحلیل تحقق…</span>
      </div>
    )
  }

  if (!d) return null

  if (!d.available) {
    return (
      <div className="w-full max-w-[1600px] mx-auto p-4 sm:p-6">
        <div className="glass-surface rounded-3xl p-8 text-center space-y-3 text-[var(--text-secondary)]">
          <AlertTriangle className="mx-auto text-[#FF9F0A]" size={36} />
          <h3 className="text-base font-bold text-[var(--text-primary)]">
            داده تارگت برای این دوره در دسترس نیست
          </h3>
          <p className="text-sm max-w-md mx-auto">{d.reason}</p>
        </div>
      </div>
    )
  }

  const s = d.summary
  const exp = d.expected_pct
  const counts = d.status_counts ?? {}
  const q = d.quality ?? {}
  const activeMonthMeta = d.months?.find((m) => m.month === d.month)

  const lineChartData = (d.daily ?? []).map((x) => ({
    ...x,
    actual: x.actual_cum_rial == null ? null : Number((x.actual_cum_rial / 1e9).toFixed(2)),
    expected: Number((x.expected_cum_rial / 1e9).toFixed(2)),
  }))

  const isTargetAhead = s.status === 'ahead'
  const isTargetNear = s.status === 'near'
  const cardBorder = isDark ? 'border-white/[0.06]' : 'border-slate-200/60'
  const cardSurface = 'glass-surface text-[var(--text-primary)]'
  const canDrill = Boolean(DRILL_NEXT[by])
  const currentByLabel = BY.find(([k]) => k === by)?.[1]

  return (
    <div className={`w-full max-w-[1600px] mx-auto space-y-5 sm:space-y-6 transition-opacity ${r.loading ? 'opacity-70' : ''}`}>
      {r.error && (
        <div
          className="glass-surface border border-[#FF453A]/30 p-3 rounded-2xl text-xs font-bold flex items-center justify-between gap-2 text-[#FF453A]"
          role="alert"
        >
          <span>بروزرسانی با خطا مواجه شد: {r.error}</span>
          <button
            type="button"
            onClick={() => setSel({})}
            className="px-3 py-1 rounded-full bg-[#FF453A] text-white text-[11px] cursor-pointer"
          >
            پاک‌سازی فیلترها
          </button>
        </div>
      )}

      {/* ── 1. Floating Filter Strip ── */}
      <div className="glass-surface rounded-3xl p-4 sm:p-5 flex flex-col gap-3 transition-colors">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold shrink-0 text-[var(--text-secondary)]">
                ماه تارگت:
              </span>
              <select
                value={d.month}
                onChange={(e) => {
                  setMonth(e.target.value)
                  setSel({})
                }}
                className={`rounded-full glass-pill px-3.5 py-1.5 text-xs font-bold outline-none transition-all cursor-pointer ${
                  isDark ? 'text-sky-300 border-[#0A84FF]/40' : 'text-[#0A84FF] border-[#0A84FF]/30'
                }`}
              >
                {d.months.map((m) => (
                  <option
                    key={m.month}
                    value={m.month}
                    className={isDark ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-900'}
                  >
                    {monthLabel(m.month)}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-bold shrink-0 text-[var(--text-secondary)]">
                تفکیک گزارش:
              </span>
              <select
                value={by}
                onChange={(e) => setBy(e.target.value)}
                className={`rounded-full glass-pill px-3.5 py-1.5 text-xs font-bold outline-none transition-all cursor-pointer ${
                  isDark ? 'text-sky-300 border-[#0A84FF]/40' : 'text-[#0A84FF] border-[#0A84FF]/30'
                }`}
              >
                {BY.map(([k, label]) => (
                  <option
                    key={k}
                    value={k}
                    className={isDark ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-900'}
                  >
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px]">
            {r.loading && (
              <span className="flex items-center gap-1 text-[#0A84FF] font-medium">
                <Sparkles size={13} className="animate-spin" />
                <span>در حال بروزرسانی…</span>
              </span>
            )}
            {activeMonthMeta?.loaded_at && (
              <span className="text-[var(--text-secondary)] tabular-nums">
                بارگذاری تارگت: {String(activeMonthMeta.loaded_at).slice(0, 10)}
              </span>
            )}
          </div>
        </div>

        <div
          className={`pt-2.5 border-t grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2 w-full items-center ${cardBorder}`}
        >
          {FILTERS.map(([k, label]) => {
            const val = sel[k] ?? d.filters?.[k]?.[0] ?? ''
            const hasVal = Boolean(val)
            return (
              <select
                key={k}
                value={val}
                onChange={(e) => setFilter(k, e.target.value)}
                className={`w-full truncate rounded-full glass-pill px-3 py-1.5 text-xs transition-all outline-none cursor-pointer ${
                  hasVal
                    ? isDark
                      ? 'border-[#0A84FF]/50 text-sky-300 font-bold'
                      : 'border-[#0A84FF]/40 text-[#0A84FF] font-bold'
                    : 'text-[var(--text-primary)]'
                }`}
              >
                <option value="" className={isDark ? 'bg-slate-900 text-slate-200' : 'bg-white text-slate-800'}>
                  همه {label}‌ها
                </option>
                {(d.options?.[k] || []).map((o) => (
                  <option
                    key={optValue(o)}
                    value={optValue(o)}
                    className={isDark ? 'bg-slate-900 text-slate-200' : 'bg-white text-slate-800'}
                  >
                    {optLabel(o)}
                  </option>
                ))}
              </select>
            )
          })}

          {Object.keys(sel).length > 0 && (
            <button
              type="button"
              onClick={() => setSel({})}
              className="text-xs font-bold text-[#FF453A] px-3 py-1.5 rounded-full bg-[#FF453A]/10 hover:bg-[#FF453A]/20 border border-[#FF453A]/25 transition-all text-center flex items-center justify-center gap-1 cursor-pointer"
            >
              <RotateCcw size={12} />
              <span>پاک‌سازی</span>
            </button>
          )}
        </div>
      </div>

      {/* ── 2. Top 5-Card Unified Bento KPI Strip ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4 w-full">
        {/* Card 1: Target Month */}
        <div className={`rounded-3xl p-4 sm:p-5 flex flex-col justify-between transition-all ${cardSurface}`}>
          <div className="flex items-center justify-between text-[11px] font-semibold">
            <span className="text-[var(--text-secondary)]">هدف کل ماه</span>
            <span className={`w-8 h-8 rounded-xl glass-inset flex items-center justify-center shrink-0 ${
              isDark ? 'text-sky-400' : 'text-[#0A84FF]'
            }`}>
              <Target size={15} />
            </span>
          </div>
          <div className="my-1.5">
            <div className="text-lg sm:text-xl font-bold tabular-nums font-sans tracking-tight truncate text-[var(--text-primary)]">
              {bn(s.target_rial)}{' '}
              <span className={`text-[10px] font-bold ${isDark ? 'text-sky-400' : 'text-[#0A84FF]'}`}>
                میلیارد ریال
              </span>
            </div>
            <div
              title={`${fa(s.target_rial)} ریال`}
              dir="rtl"
              className="text-[11px] font-sans font-semibold tabular-nums truncate text-[var(--text-secondary)]"
            >
              <span>{fa(s.target_rial)}</span> <span className="text-[10px] font-normal opacity-75">ریال</span>
            </div>
          </div>
          <div className={`flex items-center gap-1 text-[10px] font-medium pt-2 border-t truncate ${cardBorder} ${
            isDark ? 'text-sky-400' : 'text-[#0A84FF]'
          }`}>
            <CheckCircle2 size={11} className="shrink-0" />
            <span className="truncate">بودجه مصوب دوره</span>
          </div>
        </div>

        {/* Card 2: Actual Realized */}
        <div className={`rounded-3xl p-4 sm:p-5 flex flex-col justify-between transition-all ${cardSurface}`}>
          <div className="flex items-center justify-between text-[11px] font-semibold">
            <span className="text-[var(--text-secondary)]">تحقق تا امروز</span>
            <span className={`w-8 h-8 rounded-xl glass-inset flex items-center justify-center shrink-0 ${
              isDark ? 'text-[#30D158]' : 'text-[#16A34A]'
            }`}>
              <TrendingUp size={15} />
            </span>
          </div>
          <div className="my-1.5">
            <div className="text-lg sm:text-xl font-bold tabular-nums font-sans tracking-tight truncate text-[var(--text-primary)]">
              {bn(s.actual_rial)}{' '}
              <span className={`text-[10px] font-bold ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>
                میلیارد ریال
              </span>
            </div>
            <div className="text-[11px] font-sans font-medium truncate text-[var(--text-secondary)]">
              {d.as_of ? `تا تاریخ ${dayLabel(d.as_of)}` : 'در جریان'}
            </div>
          </div>
          <div className={`flex items-center gap-1 text-[10px] font-medium pt-2 border-t truncate ${cardBorder} ${
            isDark ? 'text-[#30D158]' : 'text-[#16A34A]'
          }`}>
            <Sparkles size={11} className="shrink-0" />
            <span className="truncate">
              {s.targeted_actual_rial != null && s.targeted_actual_rial !== s.actual_rial
                ? `سبد تارگتی: ${bn(s.targeted_actual_rial)} میلیارد`
                : 'فروش واقعی ثبت‌شده'}
            </span>
          </div>
        </div>

        {/* Card 3: Achieved vs. Expected Pace */}
        <div className={`rounded-3xl p-4 sm:p-5 flex flex-col justify-between transition-all ${cardSurface}`}>
          <div className="flex items-center justify-between text-[11px] font-semibold">
            <span className="text-[var(--text-secondary)]">درصد تحقق هدف</span>
            <span
              className={`w-8 h-8 rounded-xl glass-inset flex items-center justify-center shrink-0 ${
                isTargetAhead
                  ? isDark ? 'text-[#30D158]' : 'text-[#16A34A]'
                  : isTargetNear
                  ? 'text-[#FF9F0A]'
                  : 'text-[#FF453A]'
              }`}
            >
              {isTargetAhead ? <ArrowUpRight size={15} /> : <Clock size={15} />}
            </span>
          </div>
          <div className="my-1.5">
            <div
              className={`text-lg sm:text-xl font-bold tabular-nums font-sans tracking-tight ${
                isTargetAhead
                  ? isDark ? 'text-[#30D158]' : 'text-[#16A34A]'
                  : isTargetNear
                  ? 'text-[#FF9F0A]'
                  : 'text-[#FF453A]'
              }`}
            >
              {pct(s.achieved_pct)}
            </div>
            <div className="text-[11px] font-sans font-medium truncate tabular-nums text-[var(--text-secondary)]">
              انتظار تا امروز: <b>{pct(exp)}</b> ({fa(d.elapsed_working_days)}/{fa(d.working_days)} روز)
            </div>
          </div>
          <div
            className={`flex items-center gap-1 text-[10px] font-medium pt-2 border-t truncate ${cardBorder} ${
              isTargetAhead
                ? isDark ? 'text-[#30D158]' : 'text-[#16A34A]'
                : isTargetNear
                ? 'text-[#FF9F0A]'
                : 'text-[#FF453A]'
            }`}
          >
            <span className="truncate">
              {isTargetAhead ? 'جلوتر از برنامه تا امروز' : isTargetNear ? 'نزدیک برنامه تا امروز' : 'عقب‌تر از برنامه تا امروز'}
            </span>
          </div>
        </div>

        {/* Card 4: Required Daily Sales Run-Rate */}
        <div className={`rounded-3xl p-4 sm:p-5 flex flex-col justify-between transition-all ${cardSurface}`}>
          <div className="flex items-center justify-between text-[11px] font-semibold">
            <span className="text-[var(--text-secondary)]">فروش روزانه لازم</span>
            <span className={`w-8 h-8 rounded-xl glass-inset flex items-center justify-center shrink-0 ${
              isDark ? 'text-sky-400' : 'text-[#0A84FF]'
            }`}>
              <Calendar size={15} />
            </span>
          </div>
          <div className="my-1.5">
            <div className="text-lg sm:text-xl font-bold tabular-nums font-sans tracking-tight truncate text-[var(--text-primary)]">
              {bn(s.needed_per_day_rial)}{' '}
              <span className={`text-[10px] font-bold ${isDark ? 'text-sky-400' : 'text-[#0A84FF]'}`}>
                میلیارد ریال
              </span>
            </div>
            <div className="text-[11px] font-sans font-medium truncate tabular-nums text-[var(--text-secondary)]">
              میانگین فعلی: <b>{bn(s.actual_per_day_rial)}</b> · {fa(d.remaining_working_days)} روز مانده
            </div>
          </div>
          <div className={`flex items-center gap-1 text-[10px] font-medium pt-2 border-t truncate ${cardBorder} ${
            isDark ? 'text-sky-400' : 'text-[#0A84FF]'
          }`}>
            <Clock size={11} className="shrink-0" />
            <span className="truncate">فروش روزانه مورد نیاز تا پایان ماه</span>
          </div>
        </div>

        {/* Card 5: Month-End Projection */}
        <div className={`rounded-3xl p-4 sm:p-5 flex flex-col justify-between transition-all col-span-2 sm:col-span-1 ${cardSurface}`}>
          <div className="flex items-center justify-between text-[11px] font-semibold">
            <span className="text-[var(--text-secondary)]">پیش‌بینی پایان ماه</span>
            <span className={`w-8 h-8 rounded-xl glass-inset flex items-center justify-center shrink-0 ${
              isDark ? 'text-purple-400' : 'text-[#BF5AF2]'
            }`}>
              <Award size={15} />
            </span>
          </div>
          <div className="my-1.5">
            <div className={`text-lg sm:text-xl font-bold tabular-nums font-sans tracking-tight ${
              isDark ? 'text-purple-400' : 'text-purple-700'
            }`}>
              {pct(s.projected_pct)}
            </div>
            <div className="text-[11px] font-sans font-medium tabular-nums truncate text-[var(--text-secondary)]">
              تخمین: {bn(s.projected_rial)} میلیارد ریال
            </div>
          </div>
          <div className={`flex items-center gap-1 text-[10px] font-medium pt-2 border-t truncate ${cardBorder} ${
            isDark ? 'text-purple-400' : 'text-purple-700'
          }`}>
            <Sparkles size={11} className="shrink-0" />
            <span className="truncate">برآورد بر اساس روند فعلی ماه</span>
          </div>
        </div>
      </div>

      {/* ── 3. Middle Grid: Trajectory Chart + Status Distribution ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch w-full">
        <div className="lg:col-span-8 glass-surface rounded-3xl p-5 sm:p-7 flex flex-col justify-between transition-colors">
          <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className={`w-2.5 h-2.5 rounded-full bg-[#0A84FF] ${isDark ? 'shadow-[0_0_10px_#0A84FF]' : ''}`} />
                <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
                  مسیر تجمعی تحقق در برابر خط انتظار
                </h2>
              </div>
              <p className="text-xs mt-1 text-[var(--text-secondary)]">
                فروش تجمعی واقعی در برابر مسیر خطی مورد انتظار بر پایه روزهای کاری ماه (میلیارد ریال)
              </p>
            </div>

            <div className="flex items-center gap-4 text-xs font-semibold">
              <span className={`flex items-center gap-1.5 ${isDark ? 'text-sky-400' : 'text-[#0A84FF]'}`}>
                <span className="w-2.5 h-2.5 rounded-full bg-[#0A84FF]" />
                <span>تحقق تجمعی</span>
              </span>
              <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                <span className="w-3 h-0.5 bg-slate-400" />
                <span>مسیر مورد انتظار</span>
              </span>
            </div>
          </div>

          <div className="h-72 sm:h-80 w-full mt-2" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={lineChartData} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid
                  vertical={false}
                  stroke="rgba(148, 163, 184, 0.12)"
                  strokeDasharray="3 3"
                />
                <XAxis
                  dataKey="date"
                  reversed
                  tickFormatter={dayLabel}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={24}
                  tick={{ fill: isDark ? '#94A3B8' : '#475569', fontSize: 11, fontFamily: 'Vazirmatn' }}
                />
                <YAxis
                  orientation="right"
                  tickFormatter={(v) => fa(v)}
                  tickLine={false}
                  axisLine={false}
                  width={52}
                  tick={{ fill: isDark ? '#94A3B8' : '#475569', fontSize: 11, fontFamily: 'Vazirmatn' }}
                />
                <Tooltip
                  content={<TrajectoryTooltip isDark={isDark} />}
                  cursor={{ stroke: 'rgba(10,132,255,0.3)', strokeWidth: 2 }}
                />
                <Line
                  type="monotone"
                  dataKey="expected"
                  name="مسیر مورد انتظار"
                  stroke={isDark ? '#64748B' : '#94A3B8'}
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="actual"
                  name="تحقق تجمعی"
                  stroke="#0A84FF"
                  strokeWidth={2.5}
                  dot={false}
                  connectNulls={false}
                  activeDot={{
                    r: 6,
                    fill: '#0A84FF',
                    stroke: isDark ? '#07090E' : '#FFFFFF',
                    strokeWidth: 3,
                  }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Status Distribution */}
        <div className="lg:col-span-4 glass-surface rounded-3xl p-5 sm:p-7 flex flex-col justify-between transition-colors">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full bg-[#30D158] ${isDark ? 'shadow-[0_0_8px_#30D158]' : ''}`} />
                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  وضعیت واحدهای تحت پوشش
                </h3>
              </div>
              <span className="text-xs text-[var(--text-secondary)]">
                بر اساس {currentByLabel}
              </span>
            </div>

            <div className="space-y-3">
              {STATUS_CAPSULES.map((c) => {
                const active = statusFilter === c.key
                return (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => setStatusFilter((cur) => (cur === c.key ? null : c.key))}
                    className={`w-full p-4 rounded-2xl flex items-center justify-between transition-all cursor-pointer text-right border backdrop-blur-md ${
                      active
                        ? isDark
                          ? c.activeDark
                          : c.activeLight
                        : isDark
                        ? c.idleDark
                        : c.idleLight
                    }`}
                  >
                    <div>
                      <span className={`text-xs font-bold block ${isDark ? c.titleDark : c.titleLight}`}>
                        {c.title}
                      </span>
                      <span className={`text-[11px] ${isDark ? c.subDark : c.subLight}`}>{c.desc}</span>
                    </div>
                    <div className="flex items-baseline gap-1">
                      <b className={`text-2xl font-bold font-sans tabular-nums ${isDark ? c.numDark : c.numLight}`}>
                        {fa(counts[c.key] ?? 0)}
                      </b>
                      <span className={`text-xs ${isDark ? c.subDark : c.subLight}`}>واحد</span>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {statusFilter && (
            <div className={`pt-3 mt-3 border-t flex items-center justify-between text-xs ${cardBorder}`}>
              <span className="text-[var(--text-secondary)]">فیلتر وضعیت جدول فعال است</span>
              <button
                type="button"
                onClick={() => setStatusFilter(null)}
                className="text-xs font-bold text-[#FF453A] hover:opacity-80 cursor-pointer"
              >
                نمایش همه واحدها
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── 4. Main Target Ledger Table ── */}
      <div className="glass-surface rounded-3xl p-5 sm:p-7 overflow-hidden transition-colors">
        <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
          <div>
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              جدول تحقق تارگت به تفکیک {currentByLabel}
            </h3>
            <p className="text-xs mt-0.5 text-[var(--text-secondary)]">
              خط عمودی داخل نوار پیشرفت، سهم مورد انتظار تا امروز را نشان می‌دهد
              {canDrill ? ' · برای ریز شدن در هر ردیف کلیک کنید' : ''}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="glass-inset relative flex items-center rounded-full px-1">
              <Search size={14} className="mr-2.5 text-[var(--text-muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`جستجو در ${currentByLabel}‌ها…`}
                className="bg-transparent px-2.5 py-1.5 text-xs outline-none w-36 sm:w-48 text-right font-medium text-[var(--text-primary)]"
              />
            </div>

            <span
              className={`px-3 py-1 rounded-full text-xs font-bold border tabular-nums ${
                isDark
                  ? 'bg-[#0A84FF]/15 border-[#0A84FF]/30 text-sky-300'
                  : 'bg-[#0A84FF]/10 border-[#0A84FF]/25 text-[#0A84FF]'
              }`}
            >
              {fa(filteredRows.length)} مورد
            </span>
          </div>
        </div>

        <div className="w-full overflow-x-auto exec-hover-scrollbar">
          <table className="w-full text-right text-xs">
            <thead>
              <tr className={`border-b ${isDark ? 'border-white/[0.08] text-slate-400' : 'border-slate-200/60 text-slate-500'}`}>
                <th className="py-3.5 px-4 font-bold">{currentByLabel}</th>
                {[
                  ['target_rial', 'هدف ماه (میلیارد ریال)'],
                  ['actual_rial', 'تحقق تا امروز (میلیارد ریال)'],
                  ['achieved_pct', 'درصد تحقق'],
                  ['gap_rial', 'اختلاف تا امروز'],
                  ['needed_per_day_rial', 'لازم در هر روز باقی‌مانده'],
                  ['projected_pct', 'پیش‌بینی پایان ماه'],
                ].map(([colKey, colLabel]) => (
                  <th key={colKey} className="py-3.5 px-4 font-bold">
                    <button
                      type="button"
                      onClick={() => toggleSort(colKey)}
                      className="inline-flex items-center gap-1 cursor-pointer hover:text-[#0A84FF] transition-colors"
                    >
                      <span>{colLabel}</span>
                      <ArrowUpDown
                        size={11}
                        className={sortBy.key === colKey ? 'text-[#0A84FF]' : 'opacity-40'}
                      />
                    </button>
                  </th>
                ))}
                <th className="py-3.5 px-4 font-bold">وضعیت</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isDark ? 'divide-white/[0.05]' : 'divide-slate-200/40'}`}>
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center">
                    <p className="text-xs mb-3 text-[var(--text-secondary)]">
                      موردی مطابق با فیلتر یا جستجوی فعلی یافت نشد.
                    </p>
                    {(statusFilter || searchQuery) && (
                      <button
                        type="button"
                        onClick={() => {
                          setStatusFilter(null)
                          setSearchQuery('')
                        }}
                        className="px-4 py-1.5 rounded-full bg-[#0A84FF] hover:opacity-90 text-white text-xs font-bold cursor-pointer"
                      >
                        نمایش همه ردیف‌ها
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredRows.map((x, idx) => {
                  const gap = x.gap_rial
                  const isPositiveGap = gap >= 0
                  const rowClickable = canDrill && !x.synthetic

                  return (
                    <tr
                      key={x.key || x.label || idx}
                      onClick={rowClickable ? () => handleDrillDown(x) : undefined}
                      className={`transition-colors ${rowClickable ? 'cursor-pointer' : ''} ${
                        isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-white/60'
                      }`}
                    >
                      <td className="py-3.5 px-4 font-bold">
                        <div>{x.label}</div>
                        {by === 'visitor' && (x.branch || x.supervisor) && (
                          <div className="text-[10px] font-normal mt-0.5 text-[var(--text-secondary)]">
                            {[x.branch, x.supervisor].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-sans font-medium tabular-nums text-[var(--text-primary)]">
                        {bn(x.target_rial)}
                      </td>
                      <td className={`py-3.5 px-4 font-sans font-bold tabular-nums ${isDark ? 'text-sky-400' : 'text-[#0A84FF]'}`}>
                        {bn(x.actual_rial)}
                      </td>
                      <td className="py-3.5 px-4 font-sans tabular-nums">
                        <TargetProgressBar value={x.achieved_pct} expected={exp} isDark={isDark} />
                      </td>
                      <td className="py-3.5 px-4 font-sans tabular-nums" dir="ltr">
                        {x.synthetic && !x.target_rial ? (
                          <span className="text-[var(--text-muted)]">—</span>
                        ) : (
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              isPositiveGap
                                ? isDark
                                  ? 'bg-[#30D158]/15 text-[#30D158]'
                                  : 'bg-[#16A34A]/10 text-[#16A34A]'
                                : 'bg-[#FF453A]/15 text-[#FF453A]'
                            }`}
                          >
                            {isPositiveGap ? '+' : ''}
                            {bn(gap)}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-sans font-medium tabular-nums text-[var(--text-secondary)]">
                        {bn(x.needed_per_day_rial)}
                      </td>
                      <td className="py-3.5 px-4 font-sans font-bold tabular-nums">
                        <span
                          className={
                            x.projected_pct >= 1
                              ? isDark
                                ? 'text-[#30D158]'
                                : 'text-[#16A34A]'
                              : 'text-[var(--text-primary)]'
                          }
                        >
                          {pct(x.projected_pct)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={x.status} isDark={isDark} />
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── 5. Compact Data Governance & Quality Control ── */}
      <div className="glass-surface rounded-3xl p-4 sm:p-6 transition-colors">
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck size={18} className="text-[#0A84FF]" />
            <div>
              <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                کنترل کیفیت و حاکمیت داده تارگت
              </h3>
              <p className="text-xs mt-0.5 text-[var(--text-secondary)]">
                {d.method || 'روش تطبیق هوشمند کدهای پرسنلی و دسته‌بندی‌های مصوب فایل بودجه'}
              </p>
            </div>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold border ${
              isDark ? 'bg-[#30D158]/15 text-[#30D158] border-[#30D158]/25' : 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/20'
            }`}
          >
            سلامت فایل کل ماه
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
          <div className="glass-inset p-3.5 rounded-2xl">
            <span className="text-xs block mb-1 font-medium text-[var(--text-secondary)]">
              ویزیتورهای فایل تارگت
            </span>
            <b className="text-base font-bold block tabular-nums text-[var(--text-primary)]">
              {fa(q.visitors_in_target)} نفر
            </b>
            <span className="text-[11px] mt-1 block tabular-nums text-[var(--text-secondary)]">
              بدون کد سیستمی: {fa(q.visitors_without_code)} نفر ({billions1(q.target_rial_without_code)} میلیارد ریال)
            </span>
          </div>

          <div className="glass-inset p-3.5 rounded-2xl">
            <span className="text-xs block mb-1 font-medium text-[var(--text-secondary)]">
              فروش خارج از دسته‌های تارگتی
            </span>
            <b className="text-base font-bold block tabular-nums text-[var(--text-primary)]">
              {billions1(q.sales_outside_target_categories_rial)} میلیارد ریال
            </b>
            <span className="text-[11px] mt-1 block text-[var(--text-secondary)]">
              در ردیف «سایر» به طور شفاف تفکیک و لحاظ می‌گردد
            </span>
          </div>

          <div className="glass-inset p-3.5 rounded-2xl">
            <span className="text-xs block mb-1 font-medium text-[var(--text-secondary)]">
              دسته‌های کالایی تحت بودجه
            </span>
            <b className="text-base font-bold block tabular-nums text-[var(--text-primary)]">
              {fa(q.target_categories)} دسته کالا
            </b>
            <span className="text-[11px] mt-1 block text-[var(--text-secondary)]">
              مطابق با ساختار استاندارد فایل مرجع
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
