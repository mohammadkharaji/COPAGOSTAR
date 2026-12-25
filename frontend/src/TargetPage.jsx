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
  ChevronLeft,
  Sparkles,
  Search,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { useApi } from './api'
import { useAppearance } from './AppearanceContext'
import { billions1, dayLabel, fa, monthLabel } from './format'
import { pct } from './ui'

import {
  BY,
  FILTERS,
  CHAIN_BY,
  STATUS,
  STATUS_CAPSULES,
  TrajectoryTooltip,
  StatusBadge,
  TargetProgressBar,
  bn,
  optLabel,
  optValue,
} from './target/targetPrimitives'
import TargetDrilldownPanel, { INITIAL_DRILL_LEVEL } from './target/TargetDrilldownPanel'
import { TargetSimulatorCard } from './components/Phase2SpatialBI'
import {
  DashboardStatsSkeleton,
  EmptyFiltersState,
  NumberFlowValue,
} from './components/ModernDashboardPrimitives'

export default function TargetPage({ core, selectedMonth, onMonthChange, selectedFilters, onFiltersChange }) {
  const { isDark } = useAppearance()
  const isChainCore = core === 'ch'
  const [targetMonth, setTargetMonth] = useState(selectedMonth || '')
  const [hasFallback, setHasFallback] = useState(false)
  const [by, setBy] = useState(isChainCore ? 'commercial_group' : 'branch')
  const [metricMode, setMetricMode] = useState('rial')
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
  const [simOpen, setSimOpen] = useState(false)
  const [drillTrail, setDrillTrail] = useState([])
  const [drillLevel, setDrillLevel] = useState('office')

  useEffect(() => {
    if (!simOpen) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') setSimOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [simOpen])

  useEffect(() => {
    setBy(core === 'ch' ? 'commercial_group' : 'branch')
    setMetricMode('rial')
    setStatusFilter(null)
    setSearchQuery('')
    setSortBy({ key: null, dir: 'desc' })
    setHasFallback(false)
    setDrillTrail([])
    setDrillLevel(core === 'ch' ? 'csp' : 'office')
  }, [core])

  // Sync if selectedMonth prop changes externally (including external reset to '')
  useEffect(() => {
    setTargetMonth(selectedMonth || '')
    setHasFallback(false)
  }, [selectedMonth])

  const allowedKeys = useMemo(
    () => new Set((isChainCore ? CHAIN_BY : FILTERS).map(([k]) => k)),
    [isChainCore],
  )
  const scopedSel = useMemo(
    () => Object.fromEntries(Object.entries(sel).filter(([k, v]) => v && allowedKeys.has(k))),
    [sel, allowedKeys],
  )

  const activeMonth = hasFallback ? '' : targetMonth
  const params = { core, by, ...(activeMonth && { month: activeMonth }), ...scopedSel }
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
        : { key, dir: key === 'gap_rial' || key === 'gap_qty' ? 'asc' : 'desc' },
    )
  }

  const d = r.data
  const isChain = Boolean(d?.is_chain || isChainCore)
  const isQty = isChain && metricMode === 'qty'
  const activeByList = isChain ? (d?.dimensions?.map((x) => [x.key, x.label]) ?? CHAIN_BY) : BY
  const activeFiltersList = isChain ? (d?.dimensions?.map((x) => [x.key, x.label]) ?? CHAIN_BY) : FILTERS

  const handleDrillDown = (row) => {
    if (row.synthetic || !INITIAL_DRILL_LEVEL[by]) return
    const filterVal = row.key
    if (!filterVal) return
    setDrillTrail([{ level: by, key: filterVal, label: row.label || filterVal }])
    setDrillLevel(INITIAL_DRILL_LEVEL[by])
  }

  const filteredRows = useMemo(() => {
    const rows = (d?.rows ?? []).filter((row) => {
      const st = isQty ? row.qty_status : row.status
      if (statusFilter && st !== statusFilter) return false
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
  }, [d?.rows, statusFilter, searchQuery, sortBy, isQty])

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
          className={`p-6 rounded-2xl border text-xs font-bold text-center ${
            isDark ? 'bg-rose-500/10 border-rose-500/30 text-rose-400' : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
          role="alert"
        >
          <p>دریافت داده‌های تارگت با خطا مواجه شد. لطفاً دوباره تلاش فرمایید.</p>
          <div className="mt-3 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setMonth('')}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer transition-colors shadow-xs"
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
      <div className="w-full max-w-[1600px] mx-auto px-1 sm:px-4 py-4">
        <DashboardStatsSkeleton cards={4} rows={5} />
      </div>
    )
  }

  if (!d) return null

  if (!d.available) {
    return (
      <div className="w-full max-w-[1600px] mx-auto p-4 sm:p-6">
        <div
          className={`rounded-[28px] p-8 text-center space-y-3 border ${
            isDark
              ? 'bg-[var(--sr-bg-surface)] border-white/[0.06] text-slate-400 shadow-[0_8px_32px_rgba(0,0,0,0.4)]'
              : 'bg-white border-slate-200 text-slate-600 shadow-sm'
          }`}
        >
          <AlertTriangle className="mx-auto text-amber-500" size={36} />
          <h3 className={`text-base font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
            داده تارگت برای این دوره در دسترس نیست
          </h3>
          <p className="text-sm max-w-md mx-auto">{d.reason}</p>
        </div>
      </div>
    )
  }

  const s = d.summary
  const exp = d.expected_pct
  const counts = (isQty ? d.qty_status_counts : d.status_counts) ?? {}
  const q = d.quality ?? {}
  const activeMonthMeta = d.months?.find((m) => m.month === d.month)

  const lineChartData = (d.daily ?? []).map((x) =>
    isQty
      ? {
          ...x,
          actual: x.actual_cum_qty == null ? null : Math.round(x.actual_cum_qty),
          expected: Math.round(x.expected_cum_qty ?? 0),
        }
      : {
          ...x,
          actual: x.actual_cum_rial == null ? null : Number((x.actual_cum_rial / 1e9).toFixed(2)),
          expected: Number((x.expected_cum_rial / 1e9).toFixed(2)),
        },
  )

  const mainStatus = isQty ? s.qty_status : s.status
  const mainTarget = isQty ? s.target_qty : s.target_rial
  const mainActual = isQty ? s.actual_qty : s.actual_rial
  const mainTargetedActual = isQty ? s.targeted_actual_qty : s.targeted_actual_rial
  const mainAchievedPct = isQty ? s.qty_achieved_pct : s.achieved_pct
  const mainNeededPerDay = isQty ? s.needed_per_day_qty : s.needed_per_day_rial
  const mainActualPerDay = isQty ? s.actual_per_day_qty : s.actual_per_day_rial
  const mainProjected = isQty ? s.projected_qty : s.projected_rial
  const mainProjectedPct = isQty ? s.projected_qty_pct : s.projected_pct
  const projectedGap = mainProjected == null || !mainTarget ? null : mainProjected - mainTarget
  const fmtMain = (v) => (v == null ? '—' : isQty ? fa(Math.round(v)) : bn(v))
  const mainUnit = isQty ? 'عدد' : 'میلیارد ریال'

  const isTargetAhead = mainStatus === 'ahead'
  const isTargetNear = mainStatus === 'near'
  const cardBorder = isDark ? 'border-white/[0.06]' : 'border-slate-200/80'
  const cardSurface = isDark
    ? 'bg-[var(--sr-bg-surface)] border-white/[0.06] text-slate-100 shadow-[0_4px_20px_rgba(0,0,0,0.25)]'
    : 'bg-white border-slate-200/90 text-slate-900 shadow-sm'
  const canDrill = Boolean(INITIAL_DRILL_LEVEL[by])
  const currentByLabel = activeByList.find(([k]) => k === by)?.[1] || ''

  return (
    <div className={`w-full max-w-[1600px] mx-auto space-y-5 sm:space-y-6 transition-opacity ${r.loading ? 'opacity-70' : ''}`}>
      {r.error && (
        <div
          className={`p-3 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 ${
            isDark ? 'bg-rose-500/10 border-rose-500/30 text-rose-300' : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
          role="alert"
        >
          <span>بروزرسانی با خطا مواجه شد: {r.error}</span>
          <button
            type="button"
            onClick={() => setSel({})}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white text-xs cursor-pointer"
          >
            پاک‌سازی فیلترها
          </button>
        </div>
      )}

      {/* ── 1. Floating Filter Strip ── */}
      <div
        data-tour="target-axes"
        className={`rounded-2xl sm:rounded-3xl p-3.5 sm:p-4 flex flex-col gap-3 transition-colors border ${
          isDark
            ? 'bg-[var(--sr-bg-surface)] border-white/[0.06] text-slate-100 shadow-[0_8px_32px_rgba(0,0,0,0.4)]'
            : 'bg-white border-slate-200/90 text-slate-900 shadow-sm'
        }`}
      >
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex items-center gap-2">
              <span className={`text-xs font-bold shrink-0 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                ماه تارگت:
              </span>
              <select
                value={d.month}
                onChange={(e) => {
                  setMonth(e.target.value)
                  setSel({})
                  setDrillTrail([])
                }}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold sr-focus-ring border transition-colors cursor-pointer ${
                  isDark
                    ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                    : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                }`}
              >
                {d.months.map((m) => (
                  <option
                    key={m.month}
                    value={m.month}
                    className={isDark ? 'bg-[var(--sr-bg-surface)] text-slate-100' : 'bg-white text-slate-900'}
                  >
                    {monthLabel(m.month)}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <span className={`text-xs font-bold shrink-0 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                تفکیک گزارش:
              </span>
              <select
                value={by}
                onChange={(e) => {
                  setBy(e.target.value)
                  setDrillTrail([])
                }}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold sr-focus-ring border transition-colors cursor-pointer ${
                  isDark
                    ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                    : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                }`}
              >
                {activeByList.map(([k, label]) => (
                  <option
                    key={k}
                    value={k}
                    className={isDark ? 'bg-[var(--sr-bg-surface)] text-slate-100' : 'bg-white text-slate-900'}
                  >
                    {label}
                  </option>
                ))}
              </select>
            </div>

            {isChain && (
              <div
                role="group"
                aria-label="نوع شاخص هدف زنجیره‌ای"
                className={`inline-flex items-center gap-1 p-1 rounded-xl border ${
                  isDark ? 'bg-white/[0.04] border-white/[0.08]' : 'bg-slate-100 border-slate-200'
                }`}
              >
                {[
                  ['rial', 'تارگت ریالی'],
                  ['qty', 'تارگت تعدادی'],
                ].map(([mKey, mLabel]) => (
                  <button
                    key={mKey}
                    type="button"
                    aria-pressed={metricMode === mKey}
                    onClick={() => {
                      setMetricMode(mKey)
                      setSortBy({ key: null, dir: 'desc' })
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      metricMode === mKey
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : isDark
                        ? 'text-slate-400 hover:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {mLabel}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs flex-wrap">
            {r.loading && (
              <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                <Sparkles size={13} className="animate-spin" />
                <span>در حال بروزرسانی…</span>
              </span>
            )}
            {activeMonthMeta?.loaded_at && (
              <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>
                بارگذاری تارگت: {String(activeMonthMeta.loaded_at).slice(0, 10)}
              </span>
            )}
            <button
              type="button"
              data-tour="target-simulator"
              onClick={() => setSimOpen(true)}
              className={`sr-pressable sr-focus-ring inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                isDark
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25'
                  : 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
              }`}
            >
              <SlidersHorizontal size={13} />
              <span>شبیه‌ساز What-If</span>
            </button>
          </div>
        </div>

        <div
          className={`pt-2.5 border-t grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 w-full items-center ${cardBorder}`}
        >
          {activeFiltersList.map(([k, label]) => {
            const val = scopedSel[k] ?? d.filters?.[k]?.[0] ?? ''
            const hasVal = Boolean(val)
            return (
              <select
                key={k}
                value={val}
                onChange={(e) => setFilter(k, e.target.value)}
                className={`w-full truncate rounded-xl px-2.5 py-1.5 text-xs transition-colors sr-focus-ring border cursor-pointer ${
                  hasVal
                    ? isDark
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 font-bold'
                      : 'bg-emerald-50 border-emerald-300 text-emerald-900 font-bold'
                    : isDark
                    ? 'bg-white/[0.04] border-white/[0.08] text-slate-300 hover:border-white/20'
                    : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-slate-300'
                }`}
              >
                <option value="" className={isDark ? 'bg-[var(--sr-bg-surface)] text-slate-200' : 'bg-white text-slate-800'}>
                  همه {label}‌ها
                </option>
                {(d.options?.[k] || []).map((o) => (
                  <option
                    key={optValue(o)}
                    value={optValue(o)}
                    className={isDark ? 'bg-[var(--sr-bg-surface)] text-slate-200' : 'bg-white text-slate-800'}
                  >
                    {optLabel(o)}
                  </option>
                ))}
              </select>
            )
          })}

          {Object.keys(scopedSel).length > 0 && (
            <button
              type="button"
              onClick={() => setSel({})}
              className="text-xs font-bold text-rose-400 hover:text-rose-300 px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 transition-colors text-center flex items-center justify-center gap-1 cursor-pointer"
            >
              <RotateCcw size={12} />
              <span>پاک‌سازی</span>
            </button>
          )}
        </div>
      </div>

      {/* ── 2. Top 5-Card Unified Executive KPI Strip ── */}
      <div data-tour="target-kpis" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 sm:gap-2.5 w-full">
        {/* Card 1: Target Month */}
        <div className={`rounded-xl sm:rounded-2xl p-2.5 sm:p-3 flex flex-col justify-between transition-colors border ${cardSurface}`}>
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>هدف کل ماه</span>
            <span
              className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                isDark ? 'bg-emerald-500/15 text-emerald-400' : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              <Target size={13} />
            </span>
          </div>
          <div className="my-1">
            <div
              className={`text-base sm:text-lg font-black tabular-nums font-sans truncate ${
                isDark ? 'text-slate-100' : 'text-slate-900'
              }`}
            >
              {fmtMain(mainTarget)}{' '}
              <span className={`text-xs font-bold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                {mainUnit}
              </span>
            </div>
            <div
              title={isQty ? `${fa(s.target_rial)} ریال` : `${fa(s.target_rial)} ریال`}
              dir="rtl"
              className={`text-xs font-sans font-semibold tabular-nums truncate ${
                isDark ? 'text-slate-300' : 'text-slate-600'
              }`}
            >
              {isQty ? (
                <span>هدف ریالی: {bn(s.target_rial)} م.ر</span>
              ) : (
                <>
                  <span>{fa(s.target_rial)}</span> <span className="text-xs font-normal opacity-75">ریال</span>
                </>
              )}
            </div>
          </div>
          <div
            className={`flex items-center gap-1 text-xs font-medium pt-1.5 border-t truncate ${cardBorder} ${
              isDark ? 'text-emerald-400' : 'text-emerald-700'
            }`}
          >
            <CheckCircle2 size={11} className="shrink-0" />
            <span className="truncate">بودجه مصوب دوره</span>
          </div>
        </div>

        {/* Card 2: Actual Realized */}
        <div className={`rounded-xl sm:rounded-2xl p-2.5 sm:p-3 flex flex-col justify-between transition-colors border ${cardSurface}`}>
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>تحقق تا امروز</span>
            <span
              className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                isDark ? 'bg-teal-500/15 text-teal-400' : 'bg-teal-50 text-teal-700'
              }`}
            >
              <TrendingUp size={13} />
            </span>
          </div>
          <div className="my-1">
            <div
              className={`text-base sm:text-lg font-black tabular-nums font-sans truncate ${
                isDark ? 'text-slate-100' : 'text-slate-900'
              }`}
            >
              <NumberFlowValue
                value={mainActual}
                format={(v) => fmtMain(v)}
                round={isQty}
              />{' '}
              <span className={`text-xs font-bold ${isDark ? 'text-teal-400' : 'text-teal-700'}`}>
                {mainUnit}
              </span>
            </div>
            <div className={`text-xs font-sans font-medium truncate ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
              {d.as_of ? `تا تاریخ ${dayLabel(d.as_of)}` : 'در جریان'}
            </div>
          </div>
          <div
            className={`flex items-center gap-1 text-xs font-medium pt-1.5 border-t truncate ${cardBorder} ${
              isDark ? 'text-teal-400' : 'text-teal-700'
            }`}
          >
            <Sparkles size={11} className="shrink-0" />
            <span className="truncate">
              {mainTargetedActual != null && mainTargetedActual !== mainActual
                ? `سبد تارگتی: ${fmtMain(mainTargetedActual)} ${isQty ? 'عدد' : 'میلیارد'}`
                : isChain && !isQty && s.target_qty != null
                ? `تعدادی: ${fa(Math.round(s.actual_qty ?? 0))} / ${fa(Math.round(s.target_qty))}`
                : 'فروش واقعی ثبت‌شده'}
            </span>
          </div>
        </div>

        {/* Card 3: Achieved vs. Expected Pace */}
        <div className={`rounded-xl sm:rounded-2xl p-2.5 sm:p-3 flex flex-col justify-between transition-colors border ${cardSurface}`}>
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>درصد تحقق هدف</span>
            <span
              className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                isTargetAhead
                  ? isDark
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-emerald-50 text-emerald-700'
                  : isTargetNear
                  ? isDark
                    ? 'bg-amber-500/15 text-amber-400'
                    : 'bg-amber-50 text-amber-700'
                  : isDark
                  ? 'bg-rose-500/15 text-rose-400'
                  : 'bg-rose-50 text-rose-700'
              }`}
            >
              {isTargetAhead ? <ArrowUpRight size={13} /> : <Clock size={13} />}
            </span>
          </div>
          <div className="my-1">
            <div
              className={`text-base sm:text-lg font-black tabular-nums font-sans ${
                isTargetAhead
                  ? isDark
                    ? 'text-emerald-400'
                    : 'text-emerald-700'
                  : isTargetNear
                  ? isDark
                    ? 'text-amber-400'
                    : 'text-amber-700'
                  : isDark
                  ? 'text-rose-400'
                  : 'text-rose-700'
              }`}
            >
              {pct(mainAchievedPct)}
            </div>
            <div className={`text-xs font-sans font-medium flex flex-wrap items-center gap-x-1.5 gap-y-0.5 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
              <span>انتظار تا امروز: <b className="sr-num-inline">{pct(exp)}</b></span>
              <span>(<span className="sr-num-inline">{fa(d.elapsed_working_days)}/{fa(d.working_days)}</span> روز)</span>
            </div>
          </div>
          <div
            className={`flex items-center gap-1 text-xs font-medium pt-1.5 border-t truncate ${cardBorder} ${
              isTargetAhead
                ? isDark
                  ? 'text-emerald-400'
                  : 'text-emerald-700'
                : isTargetNear
                ? isDark
                  ? 'text-amber-400'
                  : 'text-amber-700'
                : isDark
                ? 'text-rose-400'
                : 'text-rose-700'
            }`}
          >
            <span className="truncate">
              {isTargetAhead ? 'جلوتر از برنامه تا امروز' : isTargetNear ? 'نزدیک برنامه تا امروز' : 'عقب‌تر از برنامه تا امروز'}
            </span>
          </div>
        </div>

        {/* Card 4: Required Daily Sales Run-Rate */}
        <div className={`rounded-xl sm:rounded-2xl p-2.5 sm:p-3 flex flex-col justify-between transition-colors border ${cardSurface}`}>
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>فروش روزانه لازم</span>
            <span
              className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                isDark ? 'bg-cyan-500/15 text-cyan-400' : 'bg-cyan-50 text-cyan-700'
              }`}
            >
              <Calendar size={13} />
            </span>
          </div>
          <div className="my-1">
            <div
              className={`text-base sm:text-lg font-black tabular-nums font-sans truncate ${
                isDark ? 'text-slate-100' : 'text-slate-900'
              }`}
            >
              {fmtMain(mainNeededPerDay)}{' '}
              <span className={`text-xs font-bold ${isDark ? 'text-cyan-400' : 'text-cyan-700'}`}>
                {mainUnit}
              </span>
            </div>
            <div className={`text-xs font-sans font-medium flex flex-wrap items-center gap-x-1.5 gap-y-0.5 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
              <span>میانگین فعلی: <b className="sr-num-inline">{fmtMain(mainActualPerDay)}</b></span>
              <span aria-hidden="true">|</span>
              <span><b className="sr-num-inline">{fa(d.remaining_working_days)}</b> روز مانده</span>
            </div>
          </div>
          <div
            className={`flex items-center gap-1 text-xs font-medium pt-1.5 border-t truncate ${cardBorder} ${
              isDark ? 'text-cyan-400' : 'text-cyan-700'
            }`}
          >
            <Clock size={11} className="shrink-0" />
            <span className="truncate">فروش روزانه مورد نیاز تا پایان ماه</span>
          </div>
        </div>

        {/* Card 5: Month-End Projection */}
        <div className={`rounded-xl sm:rounded-2xl p-2.5 sm:p-3 flex flex-col justify-between transition-colors border col-span-2 sm:col-span-1 ${cardSurface}`}>
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>پیش‌بینی پایان ماه</span>
            <span
              className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                isDark ? 'bg-purple-500/15 text-purple-400' : 'bg-purple-50 text-purple-700'
              }`}
            >
              <Award size={13} />
            </span>
          </div>
          <div className="my-1">
            <div
              className={`text-base sm:text-lg font-black tabular-nums font-sans ${
                isDark ? 'text-purple-400' : 'text-purple-700'
              }`}
            >
              {pct(mainProjectedPct)}
            </div>
            <div
              className={`text-xs font-sans font-medium tabular-nums truncate ${
                isDark ? 'text-slate-300' : 'text-slate-600'
              }`}
            >
              تخمین: {fmtMain(mainProjected)} {mainUnit}
            </div>
            {projectedGap != null && (
              <div className="text-xs text-[var(--sr-text-secondary)] leading-5">
                {projectedGap >= 0 ? 'بیش از هدف' : 'فاصله تا هدف'}: {fmtMain(Math.abs(projectedGap))} {mainUnit}
              </div>
            )}
            <div className="text-xs text-[var(--sr-text-secondary)] leading-5">
              بر پایه میانگین فروش روزهای کاری ثبت‌شده
              {s.low_confidence && ' · به‌دلیل کم بودن روزهای ثبت‌شده، برآورد اولیه است'}
            </div>
          </div>
          <div
            className={`flex items-center gap-1 text-xs font-medium pt-1.5 border-t truncate ${cardBorder} ${
              isDark ? 'text-purple-400' : 'text-purple-700'
            }`}
          >
            <Sparkles size={11} className="shrink-0" />
            <span className="truncate">برآورد بر اساس روند فعلی ماه</span>
          </div>
        </div>
      </div>

      {/* ── What-If Target & Promo Simulator Slide-over Drawer ── */}
      {simOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="شبیه‌ساز What-If تارگت"
          dir="rtl"
          onClick={() => setSimOpen(false)}
          className="fixed inset-0 z-50 flex justify-end bg-black/45"
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className={`sr-liquid-glass-heavy sr-popover-enter w-full max-w-lg h-full border-r p-5 overflow-y-auto space-y-4 shadow-[0_24px_70px_rgba(0,0,0,0.55)] ${
              isDark ? 'border-white/15 text-slate-100' : 'border-slate-200 text-slate-900'
            }`}
          >
            <div className={`flex items-center justify-between pb-3 border-b ${isDark ? 'border-white/10' : 'border-slate-200/80'}`}>
              <div className="flex items-center gap-2">
                <SlidersHorizontal size={17} className="text-emerald-600 dark:text-emerald-400" />
                <h2 className="text-sm font-black">شبیه‌ساز فروش و تارگت</h2>
              </div>
              <button
                type="button"
                onClick={() => setSimOpen(false)}
                aria-label="بستن شبیه‌ساز"
                className={`sr-focus-ring min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center cursor-pointer ${
                  isDark ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-slate-200/70 text-slate-700'
                }`}
              >
                <X size={16} />
              </button>
            </div>
            <TargetSimulatorCard summary={r.data?.summary} elapsedWorkingDays={r.data?.elapsed_working_days} workingDays={r.data?.working_days} />
          </aside>
        </div>
      )}

      {/* ── 3. Middle Grid: Trajectory Chart + Status Distribution ── */}
      <div data-tour="target-trajectory" className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch w-full">
        <div
          className={`lg:col-span-8 rounded-[24px] sm:rounded-[28px] p-5 sm:p-7 flex flex-col justify-between transition-colors border ${
            isDark
              ? 'bg-[var(--sr-bg-surface)] border-white/[0.06] text-slate-100 shadow-[0_8px_32px_rgba(0,0,0,0.4)]'
              : 'bg-white border-slate-200/90 text-slate-900 shadow-[0_4px_24px_rgba(15,23,42,0.05)]'
          }`}
        >
          <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
            <div>
              <div className="flex items-center gap-2">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    isDark ? 'bg-emerald-400 shadow-[0_0_10px_#10B981]' : 'bg-emerald-500'
                  }`}
                />
                <h2 className={`text-base sm:text-lg font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                  مسیر تجمعی تحقق در برابر خط انتظار
                </h2>
              </div>
              <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                فروش تجمعی واقعی در برابر مسیر خطی مورد انتظار بر پایه روزهای کاری ماه ({mainUnit})
              </p>
            </div>

            <div className="flex items-center gap-4 text-xs font-semibold">
              <span className={`flex items-center gap-1.5 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                <span>تحقق تجمعی</span>
              </span>
              <span className={`flex items-center gap-1.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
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
                  stroke={isDark ? 'rgba(255,255,255,0.06)' : '#E2E8F0'}
                  strokeDasharray="3 3"
                />
                <XAxis
                  dataKey="date"
                  reversed
                  tickFormatter={dayLabel}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={24}
                  tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11, fontFamily: 'Vazirmatn' }}
                />
                <YAxis
                  orientation="right"
                  tickFormatter={(v) => fa(v)}
                  tickLine={false}
                  axisLine={false}
                  width={52}
                  tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11, fontFamily: 'Vazirmatn' }}
                />
                <Tooltip
                  content={<TrajectoryTooltip isDark={isDark} isQty={isQty} />}
                  cursor={{ stroke: isDark ? 'rgba(16,185,129,0.3)' : 'rgba(16,185,129,0.2)', strokeWidth: 2 }}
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
                  stroke="#10B981"
                  strokeWidth={3}
                  dot={false}
                  connectNulls={false}
                  activeDot={{
                    r: 6,
                    fill: '#10B981',
                    stroke: isDark ? 'var(--sr-bg-surface)' : '#FFFFFF',
                    strokeWidth: 3,
                  }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Status Distribution */}
        <div
          className={`lg:col-span-4 rounded-[24px] sm:rounded-[28px] p-5 sm:p-7 flex flex-col justify-between transition-colors border ${
            isDark
              ? 'bg-[var(--sr-bg-surface)] border-white/[0.06] text-slate-100 shadow-[0_8px_32px_rgba(0,0,0,0.4)]'
              : 'bg-white border-slate-200/90 text-slate-900 shadow-[0_4px_24px_rgba(15,23,42,0.05)]'
          }`}
        >
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <span
                  className={`w-2 h-2 rounded-full ${
                    isDark ? 'bg-cyan-400 shadow-[0_0_8px_#06B6D4]' : 'bg-cyan-500'
                  }`}
                />
                <h3 className={`text-base font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                  وضعیت واحدهای تحت پوشش
                </h3>
              </div>
              <span className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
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
                    className={`w-full p-4 rounded-2xl flex items-center justify-between transition-colors cursor-pointer text-right border ${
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
                      <span className={`text-xs ${isDark ? c.subDark : c.subLight}`}>{c.desc}</span>
                    </div>
                    <div className="flex items-baseline gap-1">
                      <b className={`text-2xl font-black font-sans tabular-nums ${isDark ? c.numDark : c.numLight}`}>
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
              <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>فیلتر وضعیت جدول فعال است</span>
              <button
                type="button"
                onClick={() => setStatusFilter(null)}
                className="text-xs font-bold text-rose-500 hover:text-rose-400 cursor-pointer"
              >
                نمایش همه واحدها
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── 3.5 Interactive Drill-Down Explorer (Branch -> Office -> Brand -> Product -> ...) ── */}
      {drillTrail.length > 0 && (
        <TargetDrilldownPanel
          core={core}
          month={d.month}
          isChain={isChain}
          baseFilters={scopedSel}
          trail={drillTrail}
          level={drillLevel}
          onSelectLevel={setDrillLevel}
          onDrillRow={(row, nextLvl) => {
            setDrillTrail((prev) => [...prev, { level: drillLevel, key: row.key, label: row.label || row.key }])
            setDrillLevel(nextLvl)
          }}
          onJumpTo={(idx) => {
            const targetStep = drillTrail[idx]
            setDrillTrail((prev) => prev.slice(0, idx + 1))
            setDrillLevel(INITIAL_DRILL_LEVEL[targetStep.level] || (isChain ? 'brand' : 'office'))
          }}
          onBack={() => {
            if (drillTrail.length <= 1) {
              setDrillTrail([])
              return
            }
            const lastStep = drillTrail[drillTrail.length - 1]
            setDrillTrail((prev) => prev.slice(0, -1))
            setDrillLevel(lastStep.level)
          }}
          onClose={() => setDrillTrail([])}
        />
      )}

      {/* ── 4. Main Target Ledger Table ── */}
      <div
        data-tour="target-table"
        className={`rounded-[24px] sm:rounded-[28px] p-5 sm:p-7 overflow-hidden transition-colors border ${
          isDark
            ? 'bg-[var(--sr-bg-surface)] border-white/[0.06] text-slate-100 shadow-[0_8px_32px_rgba(0,0,0,0.4)]'
            : 'bg-white border-slate-200/90 text-slate-900 shadow-[0_4px_24px_rgba(15,23,42,0.05)]'
        }`}
      >
        <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
          <div>
            <h3 className={`text-base font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
              جدول تحقق تارگت به تفکیک {currentByLabel}
            </h3>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              خط عمودی داخل نوار پیشرفت، سهم مورد انتظار تا امروز را نشان می‌دهد
              {canDrill ? ' · با کلیک روی هر ردیف، دریل‌داون تفصیلی (دفتر ← برند ← کالا و...) باز می‌شود' : ''}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div
              className={`relative flex items-center rounded-xl border ${
                isDark ? 'bg-white/[0.04] border-white/[0.08]' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <Search size={14} className="mr-3 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`جستجو در ${currentByLabel}‌ها…`}
                className="bg-transparent px-2.5 py-1.5 text-xs sr-focus-ring w-36 sm:w-48 text-right font-medium"
              />
            </div>

            <span
              className={`px-3 py-1 rounded-full text-xs font-bold border ${
                isDark
                  ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              {fa(filteredRows.length)} مورد
            </span>
          </div>
        </div>

        {/* Mobile stacked card view for Target rows */}
        <div className="sm:hidden space-y-2.5 mb-3">
          {filteredRows.length === 0 ? (
            <p className={`text-xs py-6 text-center ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              موردی مطابق با فیلتر یا جستجوی فعلی یافت نشد.
            </p>
          ) : (
            filteredRows.map((x, idx) => {
              const rowTarget = isQty ? x.target_qty : x.target_rial
              const rowActual = isQty ? x.actual_qty : x.actual_rial
              const rowPct = isQty ? x.qty_achieved_pct : x.achieved_pct
              const gap = isQty ? x.gap_qty : x.gap_rial
              const isPositiveGap = gap >= 0
              const rowClickable = canDrill && !x.synthetic
              const CardTag = rowClickable ? 'button' : 'div'
              return (
                <CardTag
                  key={x.key || x.label || idx}
                  type={rowClickable ? 'button' : undefined}
                  onClick={rowClickable ? () => handleDrillDown(x) : undefined}
                  className={`w-full text-right rounded-2xl border p-3.5 space-y-2 transition-colors ${
                    isDark ? 'border-white/10 bg-white/[0.03]' : 'border-slate-200 bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <b className="text-xs font-bold truncate">{x.label}</b>
                    {!(x.synthetic && !rowTarget) && (
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${
                        isPositiveGap
                          ? (isDark ? 'bg-emerald-500/15 text-emerald-400' : 'bg-emerald-50 text-emerald-800')
                          : (isDark ? 'bg-rose-500/15 text-rose-400' : 'bg-rose-50 text-rose-800')
                      }`} dir="ltr">
                        {isPositiveGap ? '+' : ''}{fmtMain(gap)}
                      </span>
                    )}
                  </div>
                  <TargetProgressBar value={rowPct} expected={exp} isDark={isDark} />
                  <div className={`flex items-center justify-between gap-2 text-[11px] tabular-nums ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    <span>تحقق: {fmtMain(rowActual)}</span>
                    <span>هدف: {fmtMain(rowTarget)}</span>
                  </div>
                </CardTag>
              )
            })
          )}
        </div>

        <div className="hidden sm:block w-full overflow-x-auto exec-hover-scrollbar">
          <table className="w-full text-right text-xs">
            <thead>
              <tr className={`border-b ${isDark ? 'border-white/[0.08] text-slate-400' : 'border-slate-200 text-slate-600'}`}>
                <th className="py-3 px-3 font-bold">{currentByLabel}</th>
                {(isQty
                  ? [
                      ['target_qty', 'هدف تعدادی (عدد)'],
                      ['actual_qty', 'تحقق تعدادی (عدد)'],
                      ['qty_achieved_pct', 'درصد تحقق'],
                      ['gap_qty', 'اختلاف تا امروز'],
                      ['needed_per_day_qty', 'لازم در هر روز باقی‌مانده'],
                      ['projected_qty_pct', 'پیش‌بینی پایان ماه'],
                    ]
                  : [
                      ['target_rial', 'هدف ماه (میلیارد ریال)'],
                      ['actual_rial', 'تحقق تا امروز (میلیارد ریال)'],
                      ['achieved_pct', 'درصد تحقق'],
                      ['gap_rial', 'اختلاف تا امروز'],
                      ['needed_per_day_rial', 'لازم در هر روز باقی‌مانده'],
                      ['projected_pct', 'پیش‌بینی پایان ماه'],
                    ]
                ).map(([colKey, colLabel]) => (
                  <th key={colKey} className="py-3 px-3 font-bold">
                    <button
                      type="button"
                      onClick={() => toggleSort(colKey)}
                      className="inline-flex items-center gap-1 cursor-pointer hover:text-emerald-500 transition-colors"
                    >
                      <span>{colLabel}</span>
                      <ArrowUpDown
                        size={11}
                        className={sortBy.key === colKey ? 'text-emerald-500' : 'opacity-40'}
                      />
                    </button>
                  </th>
                ))}
                {isChain && (
                  <th className="py-3 px-3 font-bold">
                    {isQty ? 'تحقق ریالی' : 'تحقق تعدادی'}
                  </th>
                )}
                <th className="py-3 px-3 font-bold">وضعیت</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${isDark ? 'divide-white/[0.04]' : 'divide-slate-100'}`}>
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={isChain ? 9 : 8} className="p-4">
                    <EmptyFiltersState
                      compact
                      variant={searchQuery ? 'search' : 'filter'}
                      title="موردی مطابق با فیلتر یا جستجوی فعلی یافت نشد"
                      description="فیلتر وضعیت یا عبارت جستجو را پاک کنید تا همه ردیف‌های تارگت نمایش داده شوند."
                      actionLabel="نمایش همه ردیف‌ها"
                      onReset={
                        statusFilter || searchQuery
                          ? () => {
                              setStatusFilter(null)
                              setSearchQuery('')
                            }
                          : undefined
                      }
                    />
                  </td>
                </tr>
              ) : (
                filteredRows.map((x, idx) => {
                  const rowTarget = isQty ? x.target_qty : x.target_rial
                  const rowActual = isQty ? x.actual_qty : x.actual_rial
                  const rowPct = isQty ? x.qty_achieved_pct : x.achieved_pct
                  const gap = isQty ? x.gap_qty : x.gap_rial
                  const rowNeeded = isQty ? x.needed_per_day_qty : x.needed_per_day_rial
                  const rowProjPct = isQty ? x.projected_qty_pct : x.projected_pct
                  const rowStatus = isQty ? x.qty_status : x.status
                  const isPositiveGap = gap >= 0
                  const rowClickable = canDrill && !x.synthetic

                  return (
                    <tr
                      key={x.key || x.label || idx}
                      onClick={rowClickable ? () => handleDrillDown(x) : undefined}
                      className={`transition-colors ${rowClickable ? 'cursor-pointer' : ''} ${
                        isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3 px-3 font-bold">
                        <div className="flex items-center gap-1.5">
                          <span>{x.label}</span>
                          {rowClickable && (
                            <ChevronLeft size={13} className="text-emerald-500 shrink-0 opacity-75" />
                          )}
                        </div>
                        {by === 'visitor' && (x.branch || x.supervisor) && (
                          <div className={`text-xs font-normal mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            {[x.branch, x.supervisor].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </td>
                      <td className={`py-3 px-3 font-sans font-medium tabular-nums ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                        {fmtMain(rowTarget)}
                      </td>
                      <td className={`py-3 px-3 font-sans font-bold tabular-nums ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                        {fmtMain(rowActual)}
                      </td>
                      <td className="py-3 px-3 font-sans tabular-nums">
                        <TargetProgressBar value={rowPct} expected={exp} isDark={isDark} />
                      </td>
                      <td className="py-3 px-3 font-sans tabular-nums" dir="ltr">
                        {x.synthetic && !rowTarget ? (
                          <span className={isDark ? 'text-slate-500' : 'text-slate-400'}>—</span>
                        ) : (
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold ${
                              isPositiveGap
                                ? isDark
                                  ? 'bg-emerald-500/15 text-emerald-400'
                                  : 'bg-emerald-50 text-emerald-800'
                                : isDark
                                ? 'bg-rose-500/15 text-rose-400'
                                : 'bg-rose-50 text-rose-800'
                            }`}
                          >
                            {isPositiveGap ? '+' : ''}
                            {fmtMain(gap)}
                          </span>
                        )}
                      </td>
                      <td className={`py-3 px-3 font-sans font-medium tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                        {fmtMain(rowNeeded)}
                      </td>
                      <td className="py-3 px-3 font-sans font-bold tabular-nums">
                        <span
                          className={
                            rowProjPct >= 1
                              ? isDark
                                ? 'text-emerald-400'
                                : 'text-emerald-700'
                              : isDark
                              ? 'text-slate-300'
                              : 'text-slate-700'
                          }
                        >
                          {pct(rowProjPct)}
                        </span>
                      </td>
                      {isChain && (
                        <td className={`py-3 px-3 font-sans text-xs tabular-nums ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                          {isQty ? (
                            <span>{bn(x.actual_rial)} م.ر ({pct(x.achieved_pct)})</span>
                          ) : (
                            <span>{fa(Math.round(x.actual_qty ?? 0))} / {fa(Math.round(x.target_qty ?? 0))} ({pct(x.qty_achieved_pct)})</span>
                          )}
                        </td>
                      )}
                      <td className="py-3 px-3">
                        <StatusBadge status={rowStatus} isDark={isDark} />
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
      <div
        className={`rounded-[24px] sm:rounded-[28px] p-4 sm:p-6 transition-colors border ${
          isDark
            ? 'bg-[var(--sr-bg-surface)] border-white/[0.06] text-slate-100 shadow-[0_8px_32px_rgba(0,0,0,0.4)]'
            : 'bg-white border-slate-200/90 text-slate-900 shadow-[0_4px_24px_rgba(15,23,42,0.05)]'
        }`}
      >
        <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck size={18} className={isDark ? 'text-teal-400' : 'text-teal-600'} />
            <div>
              <h3 className={`text-sm sm:text-base font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                کنترل کیفیت و حاکمیت داده تارگت
              </h3>
              <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {d.method || 'روش تطبیق هوشمند کدهای پرسنلی و دسته‌بندی‌های مصوب فایل بودجه'}
              </p>
            </div>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold ${
              isDark ? 'bg-teal-500/10 text-teal-400 border border-teal-500/20' : 'bg-teal-50 text-teal-800'
            }`}
          >
            سلامت فایل کل ماه
          </span>
        </div>

        <div className={`grid grid-cols-1 ${isChain ? 'md:grid-cols-4' : 'md:grid-cols-3'} gap-3 pt-1`}>
          <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-white/[0.03] border-white/[0.06]' : 'bg-slate-50 border-slate-200'}`}>
            <span className={`text-xs block mb-1 font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              ویزیتورهای فایل تارگت
            </span>
            <b className={`text-base font-bold block ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
              {fa(q.visitors_in_target)} نفر
            </b>
            <span className={`text-xs mt-1 block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              بدون کد سیستمی: {fa(q.visitors_without_code)} نفر ({billions1(q.target_rial_without_code)} میلیارد ریال)
            </span>
          </div>

          {isChain && (
            <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-white/[0.03] border-white/[0.06]' : 'bg-slate-50 border-slate-200'}`}>
              <span className={`text-xs block mb-1 font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                فروشگاه‌های زنجیره‌ای (CSP)
              </span>
              <b className={`text-base font-bold block ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                {fa(q.csp_in_target)} فروشگاه
              </b>
              <span className={`text-xs mt-1 block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                تطبیق‌یافته با فروش: {fa(q.csp_matched_sales)} فروشگاه ({fa(q.commercial_groups_count)} گروه تجاری)
              </span>
            </div>
          )}

          <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-white/[0.03] border-white/[0.06]' : 'bg-slate-50 border-slate-200'}`}>
            <span className={`text-xs block mb-1 font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              فروش خارج از دسته‌های تارگتی
            </span>
            <b className={`text-base font-bold block ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
              {billions1(q.sales_outside_target_categories_rial)} میلیارد ریال
            </b>
            <span className={`text-xs mt-1 block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              در ردیف «سایر» به طور شفاف تفکیک و لحاظ می‌گردد
            </span>
          </div>

          <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-white/[0.03] border-white/[0.06]' : 'bg-slate-50 border-slate-200'}`}>
            <span className={`text-xs block mb-1 font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              دسته‌های کالایی تحت بودجه
            </span>
            <b className={`text-base font-bold block ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
              {fa(q.target_categories)} دسته کالا
            </b>
            <span className={`text-xs mt-1 block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              مطابق با ساختار استاندارد فایل مرجع
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
