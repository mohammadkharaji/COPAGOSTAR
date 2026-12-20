import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowUpDown,
  ChevronLeft,
  Layers,
  Search,
  Sparkles,
  X,
} from 'lucide-react'
import { useApi } from '../api'
import { useAppearance } from '../AppearanceContext'
import { billions1, fa } from '../format'
import { pct } from '../ui'
import { StatusBadge, TargetProgressBar, bn } from './targetPrimitives'

export const DRILL_LEVEL_LABELS = {
  branch: 'شعبه',
  office: 'دفتر',
  brand: 'برند',
  product: 'کالا',
  group: 'گروه کالا',
  category: 'دسته کالا',
  supervisor: 'سرپرست',
  visitor: 'ویزیتور',
  line: 'لاین',
  regional_manager: 'مدیر ناحیه',
  manager: 'مدیر',
  commercial_group: 'گروه تجاری',
  csp: 'فروشگاه',
  region: 'منطقه',
}

export const INITIAL_DRILL_LEVEL = {
  branch: 'office',
  office: 'brand',
  brand: 'product',
  product: 'visitor',
  regional_manager: 'branch',
  manager: 'supervisor',
  supervisor: 'visitor',
  visitor: 'brand',
  line: 'office',
  group: 'category',
  category: 'brand',
  commercial_group: 'csp',
  csp: 'brand',
  region: 'commercial_group',
}

export function nextDrillLevelFor(currentLevel, trail, isChain) {
  const used = new Set([...trail.map((t) => t.level), currentLevel])
  const preferred = isChain
    ? {
        commercial_group: ['csp', 'brand', 'product', 'category', 'group', 'region', 'visitor'],
        csp: ['brand', 'product', 'category', 'group', 'visitor'],
        region: ['commercial_group', 'csp', 'brand', 'product', 'category', 'visitor'],
        brand: ['product', 'category', 'csp', 'commercial_group', 'visitor'],
        product: ['csp', 'commercial_group', 'visitor'],
        group: ['category', 'brand', 'product', 'csp'],
        category: ['brand', 'product', 'csp', 'visitor'],
        visitor: ['csp', 'brand', 'product', 'category'],
      }[currentLevel] || ['brand', 'product', 'csp']
    : {
        branch: ['office', 'brand', 'product', 'category', 'group', 'supervisor', 'visitor', 'line'],
        office: ['brand', 'product', 'category', 'group', 'supervisor', 'visitor', 'line'],
        brand: ['product', 'category', 'office', 'supervisor', 'visitor', 'line'],
        product: ['visitor', 'supervisor', 'office', 'line'],
        group: ['category', 'brand', 'product', 'office', 'supervisor', 'visitor'],
        category: ['brand', 'product', 'office', 'visitor', 'supervisor'],
        line: ['branch', 'office', 'brand', 'product', 'supervisor', 'visitor'],
        supervisor: ['visitor', 'office', 'brand', 'product', 'category'],
        visitor: ['brand', 'product', 'category', 'office'],
      }[currentLevel] || ['brand', 'product', 'visitor']
  return preferred.find((k) => !used.has(k)) || null
}

export default function TargetDrilldownPanel({
  core,
  month,
  isChain,
  baseFilters = {},
  trail,
  level,
  onSelectLevel,
  onDrillRow,
  onJumpTo,
  onBack,
  onClose,
}) {
  const { isDark } = useAppearance()
  const panelRef = useRef(null)
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState({ key: 'actual_rial', dir: 'desc' })

  useEffect(() => {
    setSearch('')
    setSortBy({ key: 'actual_rial', dir: 'desc' })
  }, [level, trail])

  useEffect(() => {
    if (panelRef.current && typeof panelRef.current.scrollIntoView === 'function') {
      panelRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  }, [trail.length])

  const params = useMemo(() => {
    const p = { core, level }
    if (month) p.month = month
    for (const [k, v] of Object.entries(baseFilters)) {
      if (v) p[k] = v
    }
    for (const step of trail) {
      if (step.level && step.key) p[step.level] = step.key
    }
    return p
  }, [core, month, level, baseFilters, trail])

  const r = useApi('/target/drilldown', params)
  const d = r.data

  const tabOptions = useMemo(() => {
    const used = new Set(trail.map((t) => t.level))
    const allLevels = isChain
      ? ['commercial_group', 'csp', 'brand', 'product', 'category', 'group', 'region', 'visitor']
      : ['office', 'brand', 'product', 'category', 'group', 'supervisor', 'visitor', 'line']
    return allLevels
      .filter((k) => !used.has(k))
      .map((k) => ({ key: k, label: DRILL_LEVEL_LABELS[k] || k }))
  }, [trail, isChain])

  const nextLevel = useMemo(
    () => nextDrillLevelFor(level, trail, isChain),
    [level, trail, isChain],
  )

  const filteredRows = useMemo(() => {
    const rows = (d?.rows ?? []).filter((row) => {
      if (!search.trim()) return true
      const q = search.trim().toLowerCase()
      return (
        row.label?.toLowerCase().includes(q) ||
        row.product_code?.toLowerCase().includes(q) ||
        row.brand?.toLowerCase().includes(q) ||
        row.sub_label?.toLowerCase().includes(q)
      )
    })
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
  }, [d?.rows, search, sortBy])

  const toggleSort = (key) => {
    setSortBy((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' }
        : { key, dir: 'desc' },
    )
  }

  const levelLabel = DRILL_LEVEL_LABELS[level] || level
  const hasTarget = Boolean(d?.has_target)
  const summary = d?.summary ?? {}
  const exp = d?.expected_pct ?? 0
  const cardBorder = isDark ? 'border-white/[0.08]' : 'border-slate-200'

  return (
    <section
      ref={panelRef}
      aria-label="بخش دریل‌داون تارگت"
      data-testid="target-drilldown-panel"
      className={`rounded-[24px] sm:rounded-[28px] p-5 sm:p-6 transition-colors border space-y-4 ${
        isDark
          ? 'bg-[var(--sr-bg-surface)] border-emerald-500/30 text-slate-100 shadow-[0_8px_32px_rgba(0,0,0,0.45)]'
          : 'bg-white border-emerald-300 text-slate-900 shadow-[0_6px_28px_rgba(16,185,129,0.08)]'
      }`}
    >
      {/* Header & Breadcrumb */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="space-y-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
                isDark ? 'bg-emerald-500/15 text-emerald-400' : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              <Layers size={15} />
            </span>
            <h3 className={`text-sm sm:text-base font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
              دریل‌داون تحلیلی تارگت · تفکیک {levelLabel}
            </h3>
            {r.loading && (
              <span className="inline-flex items-center gap-1 text-xs text-emerald-500 font-medium">
                <Sparkles size={12} className="animate-spin" />
                <span>در حال بارگذاری…</span>
              </span>
            )}
          </div>

          {/* Interactive Breadcrumb Trail */}
          <nav aria-label="مسیر دریل‌داون" className="flex items-center gap-1.5 flex-wrap text-xs">
            <button
              type="button"
              onClick={onClose}
              className={`px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer border ${
                isDark
                  ? 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/10'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              همه
            </button>
            {trail.map((step, idx) => (
              <span key={`${step.level}-${step.key}`} className="inline-flex items-center gap-1.5">
                <ChevronLeft size={13} className="text-slate-400 shrink-0" />
                <button
                  type="button"
                  onClick={() => onJumpTo(idx)}
                  className={`px-2.5 py-1 rounded-lg font-bold transition-colors cursor-pointer border ${
                    isDark
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                  }`}
                >
                  <span className="opacity-75 font-medium">{DRILL_LEVEL_LABELS[step.level] || step.level}: </span>
                  <span>{step.label}</span>
                </button>
              </span>
            ))}
            <span className="inline-flex items-center gap-1.5">
              <ChevronLeft size={13} className="text-slate-400 shrink-0" />
              <span
                className={`px-2.5 py-1 rounded-lg font-bold border ${
                  isDark
                    ? 'bg-white/[0.06] border-white/15 text-slate-100'
                    : 'bg-slate-100 border-slate-300 text-slate-900'
                }`}
              >
                {levelLabel}
              </span>
            </span>
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {trail.length > 1 && (
            <button
              type="button"
              onClick={onBack}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                isDark
                  ? 'bg-white/[0.05] border-white/10 text-slate-200 hover:bg-white/10'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <ArrowRight size={13} />
              <span>مرحله قبل</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن دریل‌داون"
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
              isDark
                ? 'bg-rose-500/10 border-rose-500/25 text-rose-300 hover:bg-rose-500/20'
                : 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
            }`}
          >
            <X size={13} />
            <span>بستن</span>
          </button>
        </div>
      </div>

      {/* Dimension Switcher Pills */}
      <div className={`flex items-center justify-between gap-3 flex-wrap pt-3 border-t ${cardBorder}`}>
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className={`text-xs font-semibold ml-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            نمایش بر اساس:
          </span>
          {tabOptions.map((tab) => {
            const active = tab.key === level
            return (
              <button
                key={tab.key}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectLevel(tab.key)}
                className={`px-3 py-1 rounded-xl text-xs font-bold transition-colors cursor-pointer border ${
                  active
                    ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                    : isDark
                    ? 'bg-white/[0.04] border-white/[0.08] text-slate-300 hover:bg-white/[0.08]'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-2">
          <div
            className={`relative flex items-center rounded-xl border ${
              isDark ? 'bg-white/[0.04] border-white/[0.08]' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <Search size={13} className="mr-2.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`جستجو در ${levelLabel}‌ها…`}
              className="bg-transparent px-2 py-1 text-xs sr-focus-ring w-36 sm:w-44 text-right font-medium"
            />
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
              isDark
                ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            {fa(filteredRows.length)} مورد
          </span>
        </div>
      </div>

      {/* Summary Strip */}
      {d?.available && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className={`rounded-xl p-3 border ${isDark ? 'bg-white/[0.03] border-white/[0.06]' : 'bg-slate-50 border-slate-200'}`}>
            <span className={`text-xs block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>فروش واقعی (تحقق)</span>
            <b className={`text-sm font-black tabular-nums ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
              {bn(summary.actual_rial)} م.ر
            </b>
          </div>
          {summary.target_rial != null ? (
            <div className={`rounded-xl p-3 border ${isDark ? 'bg-white/[0.03] border-white/[0.06]' : 'bg-slate-50 border-slate-200'}`}>
              <span className={`text-xs block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>هدف سطح انتخابی</span>
              <b className={`text-sm font-black tabular-nums ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                {bn(summary.target_rial)} م.ر{' '}
                {summary.achieved_pct != null && (
                  <span className={`text-xs font-bold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                    ({pct(summary.achieved_pct)})
                  </span>
                )}
              </b>
            </div>
          ) : (
            <div className={`rounded-xl p-3 border ${isDark ? 'bg-white/[0.03] border-white/[0.06]' : 'bg-slate-50 border-slate-200'}`}>
              <span className={`text-xs block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>فروش خالص</span>
              <b className={`text-sm font-black tabular-nums ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                {bn(summary.net_rial)} م.ر
              </b>
            </div>
          )}
          <div className={`rounded-xl p-3 border ${isDark ? 'bg-white/[0.03] border-white/[0.06]' : 'bg-slate-50 border-slate-200'}`}>
            <span className={`text-xs block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>حجم فروش</span>
            <b className={`text-sm font-black tabular-nums ${isDark ? 'text-violet-400' : 'text-violet-700'}`}>
              {fa(Math.round(summary.qty ?? 0))} کارتن
            </b>
          </div>
          <div className={`rounded-xl p-3 border ${isDark ? 'bg-white/[0.03] border-white/[0.06]' : 'bg-slate-50 border-slate-200'}`}>
            <span className={`text-xs block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>تعداد فاکتور</span>
            <b className={`text-sm font-black tabular-nums ${isDark ? 'text-cyan-400' : 'text-cyan-700'}`}>
              {fa(summary.invoice_count ?? 0)}
            </b>
          </div>
        </div>
      )}

      {/* Error State */}
      {r.error && (
        <div
          role="alert"
          className={`p-3 rounded-xl border text-xs font-bold ${
            isDark ? 'bg-rose-500/10 border-rose-500/30 text-rose-300' : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          خطا در دریافت داده‌های دریل‌داون: {r.error}
        </div>
      )}

      {/* Drill-Down Table */}
      <div className="w-full overflow-x-auto exec-hover-scrollbar">
        <table className="w-full text-right text-xs">
          <thead>
            <tr className={`border-b ${isDark ? 'border-white/[0.08] text-slate-400' : 'border-slate-200 text-slate-600'}`}>
              <th className="py-2.5 px-3 font-bold">{levelLabel}</th>
              {hasTarget && (
                <th className="py-2.5 px-3 font-bold">
                  <button type="button" onClick={() => toggleSort('target_rial')} className="inline-flex items-center gap-1 cursor-pointer hover:text-emerald-500">
                    <span>هدف ماه (م.ر)</span>
                    <ArrowUpDown size={11} className={sortBy.key === 'target_rial' ? 'text-emerald-500' : 'opacity-40'} />
                  </button>
                </th>
              )}
              <th className="py-2.5 px-3 font-bold">
                <button type="button" onClick={() => toggleSort('actual_rial')} className="inline-flex items-center gap-1 cursor-pointer hover:text-emerald-500">
                  <span>{hasTarget ? 'تحقق (م.ر)' : 'فروش واقعی (م.ر)'}</span>
                  <ArrowUpDown size={11} className={sortBy.key === 'actual_rial' ? 'text-emerald-500' : 'opacity-40'} />
                </button>
              </th>
              {hasTarget ? (
                <th className="py-2.5 px-3 font-bold">
                  <button type="button" onClick={() => toggleSort('achieved_pct')} className="inline-flex items-center gap-1 cursor-pointer hover:text-emerald-500">
                    <span>درصد تحقق</span>
                    <ArrowUpDown size={11} className={sortBy.key === 'achieved_pct' ? 'text-emerald-500' : 'opacity-40'} />
                  </button>
                </th>
              ) : (
                <th className="py-2.5 px-3 font-bold">
                  <button type="button" onClick={() => toggleSort('net_rial')} className="inline-flex items-center gap-1 cursor-pointer hover:text-emerald-500">
                    <span>فروش خالص (م.ر)</span>
                    <ArrowUpDown size={11} className={sortBy.key === 'net_rial' ? 'text-emerald-500' : 'opacity-40'} />
                  </button>
                </th>
              )}
              <th className="py-2.5 px-3 font-bold">
                <button type="button" onClick={() => toggleSort('share_pct')} className="inline-flex items-center gap-1 cursor-pointer hover:text-emerald-500">
                  <span>سهم از کل</span>
                  <ArrowUpDown size={11} className={sortBy.key === 'share_pct' ? 'text-emerald-500' : 'opacity-40'} />
                </button>
              </th>
              <th className="py-2.5 px-3 font-bold">
                <button type="button" onClick={() => toggleSort('qty')} className="inline-flex items-center gap-1 cursor-pointer hover:text-emerald-500">
                  <span>حجم (کارتن)</span>
                  <ArrowUpDown size={11} className={sortBy.key === 'qty' ? 'text-emerald-500' : 'opacity-40'} />
                </button>
              </th>
              <th className="py-2.5 px-3 font-bold">
                <button type="button" onClick={() => toggleSort('invoice_count')} className="inline-flex items-center gap-1 cursor-pointer hover:text-emerald-500">
                  <span>فاکتور</span>
                  <ArrowUpDown size={11} className={sortBy.key === 'invoice_count' ? 'text-emerald-500' : 'opacity-40'} />
                </button>
              </th>
              <th className="py-2.5 px-3 font-bold">
                <button type="button" onClick={() => toggleSort('customer_count')} className="inline-flex items-center gap-1 cursor-pointer hover:text-emerald-500">
                  <span>مشتری</span>
                  <ArrowUpDown size={11} className={sortBy.key === 'customer_count' ? 'text-emerald-500' : 'opacity-40'} />
                </button>
              </th>
              {hasTarget && <th className="py-2.5 px-3 font-bold">وضعیت</th>}
            </tr>
          </thead>
          <tbody className={`divide-y ${isDark ? 'divide-white/[0.04]' : 'divide-slate-100'}`}>
            {!r.loading && filteredRows.length === 0 ? (
              <tr>
                <td colSpan={hasTarget ? 9 : 7} className={`py-8 text-center text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  داده‌ای برای این سطح دریل‌داون یافت نشد.
                </td>
              </tr>
            ) : (
              filteredRows.map((row, idx) => {
                const clickable = Boolean(nextLevel && row.key && row.key !== 'نامشخص')
                const shareWidth = Math.min(Math.max((row.share_pct ?? 0) * 100, 0), 100)
                return (
                  <tr
                    key={row.key || row.label || idx}
                    onClick={clickable ? () => onDrillRow(row, nextLevel) : undefined}
                    className={`transition-colors ${clickable ? 'cursor-pointer' : ''} ${
                      isDark ? 'hover:bg-white/[0.04]' : 'hover:bg-emerald-50/40'
                    }`}
                  >
                    <td className="py-2.5 px-3 font-bold">
                      <div className="flex items-center gap-1.5">
                        <span>{row.label}</span>
                        {clickable && (
                          <ChevronLeft size={13} className="text-emerald-500 shrink-0 opacity-75" />
                        )}
                      </div>
                      {(row.product_code || row.brand || row.sub_label || row.product_count != null) && (
                        <div className={`text-[11px] font-normal mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                          {[
                            row.product_code && `کد ${row.product_code}`,
                            row.brand,
                            row.sub_label,
                            row.product_count != null && `${fa(row.product_count)} قلم کالا`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      )}
                    </td>
                    {hasTarget && (
                      <td className={`py-2.5 px-3 tabular-nums font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                        {bn(row.target_rial)}
                      </td>
                    )}
                    <td className={`py-2.5 px-3 tabular-nums font-bold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                      {billions1(row.actual_rial)}
                    </td>
                    {hasTarget ? (
                      <td className="py-2.5 px-3 tabular-nums">
                        <TargetProgressBar value={row.achieved_pct} expected={exp} isDark={isDark} />
                      </td>
                    ) : (
                      <td className={`py-2.5 px-3 tabular-nums font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                        {billions1(row.net_rial)}
                      </td>
                    )}
                    <td className="py-2.5 px-3 tabular-nums min-w-[110px]">
                      <div className="flex items-center gap-2">
                        <div className={`flex-1 h-1.5 rounded-full overflow-hidden ${isDark ? 'bg-white/[0.08]' : 'bg-slate-200'}`}>
                          <div
                            className="h-full rounded-full bg-emerald-500"
                            style={{ width: `${shareWidth}%` }}
                          />
                        </div>
                        <span className={`text-[11px] font-semibold w-10 text-left ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                          {pct(row.share_pct ?? 0)}
                        </span>
                      </div>
                    </td>
                    <td className={`py-2.5 px-3 tabular-nums font-medium ${isDark ? 'text-violet-300' : 'text-violet-700'}`}>
                      {fa(Math.round(row.qty ?? 0))}
                    </td>
                    <td className={`py-2.5 px-3 tabular-nums ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                      {fa(row.invoice_count ?? 0)}
                    </td>
                    <td className={`py-2.5 px-3 tabular-nums ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                      {fa(row.customer_count ?? 0)}
                    </td>
                    {hasTarget && (
                      <td className="py-2.5 px-3">
                        <StatusBadge status={row.status} isDark={isDark} />
                      </td>
                    )}
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {nextLevel && (
        <p className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
          با کلیک روی هر ردیف {levelLabel}، وارد سطح بعدی ({DRILL_LEVEL_LABELS[nextLevel] || nextLevel}) می‌شوید.
        </p>
      )}
    </section>
  )
}
