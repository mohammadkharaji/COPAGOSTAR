import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  CircleAlert,
  CircleMinus,
  Info,
  BarChart3,
  PieChart as PieIcon,
  TrendingUp,
  TrendingDown,
  Sparkles,
  Calendar,
} from 'lucide-react'
import { useAppearance } from '../AppearanceContext'
import { fa, monthName, monthLabel, billions1 } from '../format'
import { pct, rial } from '../ui'

const STATUS = {
  full: { label: 'برگشتی کامل', Icon: CircleAlert, color: '#dc2626' },
  partial: { label: 'برگشتی جزئی', Icon: CircleMinus, color: '#d97706' },
}

export const DONUT_COLORS = [
  '#10B981', // Emerald
  '#F43F5E', // Rose
  '#F59E0B', // Amber
  '#06B6D4', // Cyan
  '#8B5CF6', // Purple
  '#EC4899', // Pink
  '#6366F1', // Indigo
  '#14B8A6', // Teal
  '#D97706', // Warm Amber
  '#64748B', // Slate
  '#84CC16', // Lime
  '#E11D48', // Deep Rose
  '#3B82F6', // Sky Blue
  '#A855F7', // Violet
  '#059669', // Dark Emerald
  '#475569', // Charcoal Slate
]

export function StatusBadge({ s }) {
  const m = STATUS[s]
  if (!m) return <span className="text-xs text-[#86868B]">بدون برگشتی</span>
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
      s === 'full' ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
    }`}>
      <m.Icon size={12} aria-hidden="true" />
      <span>{m.label}</span>
    </span>
  )
}

export function Note({ children, tone }) {
  const isErr = tone === 'err'
  return (
    <div className={`rounded-2xl p-3.5 text-xs font-medium flex items-center gap-2.5 flex-wrap ${
      isErr ? 'bg-rose-500/10 border border-rose-500/20 text-rose-800 dark:text-rose-300' : 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400'
    }`} role={isErr ? 'alert' : 'status'}>
      <Info size={16} aria-hidden="true" className="shrink-0" />
      <div className="flex-1 flex items-center gap-2 flex-wrap">{children}</div>
    </div>
  )
}

export const orderCols = (extra = []) => [
  { label: 'تاریخ', render: (r) => r.order_date ?? '—', value: (r) => String(r.order_date ?? '') },
  { label: 'شعبه', render: (r) => r.branch ?? '—', value: (r) => String(r.branch ?? '') },
  { label: 'شماره حواله', render: (r) => <span dir="ltr">{r.dispatch_no ?? '—'}</span>, value: (r) => String(r.dispatch_no ?? '') },
  ...extra,
  { label: 'مبلغ حواله (ریال)', render: (r) => <span className="tabular-nums">{rial(r.order_rial)}</span>, value: (r) => r.order_rial },
  { label: 'مبلغ برگشتی (ریال)', render: (r) => <span className="tabular-nums font-bold text-rose-600 dark:text-rose-400">{rial(r.return_rial)}</span>, value: (r) => r.return_rial },
  { label: 'وضعیت', render: (r) => <StatusBadge s={r.status} />, value: (r) => STATUS[r.status]?.label ?? 'بدون برگشتی' },
  { label: 'علت برگشت', render: (r) => r.reason ?? 'نامشخص', value: (r) => String(r.reason ?? 'نامشخص') },
]
export const customerCol = { label: 'مشتری', render: (r) => (r.customer_code ? `${r.customer_code} · ${r.customer_name ?? ''}` : '—'), value: (r) => `${r.customer_code ?? ''} ${r.customer_name ?? ''}` }

export const podiumClass = (i) => (i === 0 ? 'podium-gold' : i === 1 ? 'podium-silver' : i === 2 ? 'podium-bronze' : '')

export const aggCols = (first) => [
  first,
  { label: 'تعداد حواله', render: (r) => fa(r.orders), value: (r) => r.orders },
  { label: 'حواله برگشتی', render: (r) => fa(r.returned_orders), value: (r) => r.returned_orders },
  { label: 'مبلغ حواله (ریال)', render: (r) => rial(r.order_rial), value: (r) => r.order_rial },
  { label: 'مبلغ برگشتی (ریال)', render: (r) => <span className="font-bold text-rose-600 dark:text-rose-400">{rial(r.return_rial)}</span>, value: (r) => r.return_rial },
  { label: 'درصد برگشتی', render: (r) => <span className="font-bold text-amber-600 dark:text-amber-400">{pct(r.return_percent, 2)}</span>, value: (r) => r.return_percent * 100, unit: '٪' },
]

/* Dedicated Pixel-Perfect Tooltip for Donut Chart */
export function DonutChartTip({ active, payload, total }) {
  if (!active || !payload?.length) return null
  const d = payload[0]
  const val = d.value ?? 0
  const sharePct = total > 0 ? pct(val / total, 1) : '—'
  const fill = d.payload?.fill || d.fill || '#10B981'
  return (
    <div className="backdrop-blur-xl border border-white/10 dark:bg-[#141A18]/95 bg-slate-900/95 text-white rounded-2xl p-3 shadow-2xl min-w-[210px] text-right pointer-events-none select-none z-50">
      <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-white/10">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full shrink-0 shadow-2xs" style={{ backgroundColor: fill }} />
          <span className="font-bold text-xs text-white truncate max-w-[130px]">{d.name}</span>
        </div>
        <span className="text-xs font-black px-2 py-0.5 rounded-full bg-white/10 text-emerald-300 tabular-nums shrink-0">
          {sharePct} از کل
        </span>
      </div>
      <div className="space-y-1.5 text-xs">
        <div className="flex items-center justify-between text-slate-300 gap-2">
          <span className="text-xs">مبلغ برگشتی:</span>
          <span className="font-bold text-white tabular-nums whitespace-nowrap">{rial(val)} <span className="text-xs font-normal text-slate-400">ریال</span></span>
        </div>
        <div className="flex items-center justify-between text-slate-300 text-xs gap-2">
          <span>معادل همگن:</span>
          <span className="font-extrabold text-amber-300 tabular-nums whitespace-nowrap">{billions1(val)} میلیارد ریال</span>
        </div>
        {d.payload?.orders > 0 && (
          <div className="flex items-center justify-between text-slate-400 text-xs pt-1 border-t border-white/5">
            <span>تعداد حواله‌ها:</span>
            <span className="font-medium text-slate-200 tabular-nums">{fa(d.payload.orders)} حواله</span>
          </div>
        )}
      </div>
    </div>
  )
}

/* Dedicated Tooltip for Monthly Return Trend */
export function MonthlyTrendTip({ active, payload, total }) {
  if (!active || !payload?.length) return null
  const d = payload[0]?.payload
  if (!d) return null
  const val = d.returnRial ?? 0
  const share = total > 0 ? (val / total) * 100 : 0
  return (
    <div className="backdrop-blur-xl border border-white/10 dark:bg-[#141A18]/95 bg-slate-900/95 text-white rounded-2xl p-3 shadow-2xl min-w-[210px] text-right pointer-events-none select-none z-50">
      <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-white/10">
        <span className="font-bold text-xs text-white">{d.fullMonth}</span>
        <span className="text-xs font-black px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30 tabular-nums">
          {pct(share / 100, 1)} از کل دوره
        </span>
      </div>
      <div className="space-y-1.5 text-xs">
        <div className="flex items-center justify-between text-slate-300 gap-2">
          <span className="text-xs">مبلغ برگشتی:</span>
          <span className="font-bold text-white tabular-nums whitespace-nowrap">{rial(val)} <span className="text-xs text-slate-400 font-normal">ریال</span></span>
        </div>
        <div className="flex items-center justify-between text-slate-300 text-xs gap-2">
          <span>معادل همگن:</span>
          <span className="font-extrabold text-amber-300 tabular-nums whitespace-nowrap">{billions1(val)} میلیارد ریال</span>
        </div>
        {d.returnedOrders > 0 && (
          <div className="flex items-center justify-between text-slate-400 text-xs pt-1 border-t border-white/5">
            <span>تعداد برگشتی:</span>
            <span className="font-medium text-slate-200 tabular-nums">{fa(d.returnedOrders)} از {fa(d.orders)} حواله</span>
          </div>
        )}
      </div>
    </div>
  )
}

/* Redesigned Donut Breakdown with Podium Ranks */
export function AppleDonutBreakdown({
  rows = [],
  nameKey,
  labelFn = (v) => String(v ?? '—'),
  selected = '',
  onPick,
  title = 'تفکیک و سهم برگشتی',
}) {
  const [hovered, setHovered] = useState(null)
  const { isDark } = useAppearance()

  const data = useMemo(() => {
    return rows
      .map((r) => ({
        name: labelFn(r[nameKey]),
        rawName: r[nameKey],
        value: r.return_rial ?? 0,
        orders: r.orders ?? 0,
        returnedOrders: r.returned_orders ?? 0,
        returnPercent: r.return_percent ?? 0,
      }))
      .filter((r) => r.value > 0)
      .sort((a, b) => b.value - a.value)
  }, [rows, nameKey, labelFn])

  const total = useMemo(() => data.reduce((sum, r) => sum + r.value, 0), [data])
  const maxVal = useMemo(() => (data.length ? data[0].value : 1), [data])

  const activeItem = hovered || (selected ? data.find((d) => d.rawName === selected) : null)
  const activeValue = activeItem ? activeItem.value : total
  const activePercent = total > 0 ? (activeValue / total) * 100 : 0

  if (!data.length) {
    return <div className="text-center py-8 text-xs text-[#86868B]">داده‌ای برای نمایش نمودار وجود ندارد.</div>
  }

  return (
    <div className={`grid grid-cols-1 lg:grid-cols-12 gap-6 items-center border rounded-3xl p-5 md:p-6 transition-colors ${
      isDark
        ? 'bg-[#0E1512]/90 border-emerald-500/15 shadow-[0_4px_25px_rgba(0,0,0,0.35)]'
        : 'bg-[#F9FAFB] border-slate-200/90 shadow-xs'
    }`}>
      {/* Signature Apple Donut with Central Metrics */}
      <div className="lg:col-span-5 flex flex-col items-center justify-center relative min-h-[300px]">
        <div className="w-full h-[280px] relative flex items-center justify-center" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={78}
                outerRadius={118}
                paddingAngle={data.length > 1 ? 3 : 0}
                cornerRadius={6}
                stroke="none"
                onMouseEnter={(_, idx) => setHovered(data[idx])}
                onMouseLeave={() => setHovered(null)}
                onClick={(d) => {
                  const v = d?.payload?.rawName ?? d?.rawName
                  if (onPick && v != null) {
                    onPick(selected === v ? '' : v)
                  }
                }}
                style={{ cursor: onPick ? 'pointer' : 'default' }}
              >
                {data.map((d, i) => {
                  const isSelected = selected && d.rawName === selected
                  const isHovered = hovered && hovered.rawName === d.rawName
                  const isMuted = (selected && !isSelected) || (hovered && !isHovered)
                  return (
                    <Cell
                      key={d.rawName ?? i}
                      fill={DONUT_COLORS[i % DONUT_COLORS.length]}
                      opacity={isMuted ? 0.35 : 1}
                      style={{
                        transition: 'opacity 0.25s ease, filter 0.25s ease',
                        filter: (isSelected || isHovered) ? 'drop-shadow(0 4px 12px rgba(0,0,0,0.3))' : 'none',
                      }}
                    />
                  )
                })}
              </Pie>
              <Tooltip content={<DonutChartTip total={total} />} />
            </PieChart>
          </ResponsiveContainer>

          {/* Central Metric Hole */}
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-4">
            <div className="w-28 h-28 rounded-full flex flex-col items-center justify-center bg-white/[0.04] dark:bg-black/40 border border-white/5 shadow-inner">
              <span className="text-xs font-semibold text-[#86868B] dark:text-[#98989D] max-w-[100px] truncate mb-0.5">
                {activeItem ? activeItem.name : 'مجموع برگشتی'}
              </span>
              <span className="text-xl md:text-2xl font-black text-[#1D1D1F] dark:text-white tabular-nums">
                {billions1(activeValue)}
              </span>
              <span className="text-xs font-bold mt-0.5">
                {activeItem ? (
                  <span className="text-rose-500 dark:text-rose-400 font-extrabold px-1.5 py-0.2 rounded-md bg-rose-500/10">
                    {pct(activePercent / 100, 1)} از کل
                  </span>
                ) : (
                  <span className="text-[#86868B] dark:text-[#98989D]">میلیارد ریال</span>
                )}
              </span>
            </div>
          </div>
        </div>

        {selected && onPick && (
          <button
            type="button"
            onClick={() => onPick('')}
            className="mt-2 text-xs font-bold text-emerald-500 hover:text-emerald-400 underline cursor-pointer transition-colors"
          >
            پاک کردن فیلتر انتخاب ({data.find((d) => d.rawName === selected)?.name})
          </button>
        )}
      </div>

      {/* Left: Ranked Breakdown List with Podium Medals */}
      <div className="lg:col-span-7 flex flex-col h-full justify-center">
        <div className="flex items-center justify-between mb-3 px-1">
          <span className="text-xs sm:text-sm font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
            {title}
          </span>
          <span className="text-xs text-[#86868B] dark:text-[#98989D] tabular-nums font-semibold bg-black/[0.04] dark:bg-white/[0.06] px-2.5 py-0.5 rounded-full">
            {fa(data.length)} مورد
          </span>
        </div>

        <div className="max-h-[300px] overflow-y-auto space-y-2 pr-1 exec-hover-scrollbar">
          {data.map((d, i) => {
            const color = DONUT_COLORS[i % DONUT_COLORS.length]
            const isSelected = selected === d.rawName
            const isHovered = hovered?.rawName === d.rawName
            const share = total > 0 ? (d.value / total) * 100 : 0
            const barWidth = maxVal > 0 ? (d.value / maxVal) * 100 : 0

            return (
              <div
                key={d.rawName ?? i}
                onMouseEnter={() => setHovered(d)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => onPick && onPick(isSelected ? '' : d.rawName)}
                className={`group relative overflow-hidden rounded-2xl px-3.5 py-2.5 text-xs transition-colors border ${
                  onPick ? 'cursor-pointer' : 'cursor-default'
                } ${
                  isSelected
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400 font-bold shadow-sm'
                    : isHovered
                    ? 'bg-black/[0.05] dark:bg-white/[0.08] border-black/[0.08] dark:border-white/10 text-[#1D1D1F] dark:text-white'
                    : 'bg-white/80 dark:bg-black/30 border-black/[0.04] dark:border-white/[0.05] text-[#1D1D1F] dark:text-[#E5E5EA]'
                }`}
              >
                {/* Glowing Translucent Gradient Track */}
                <div
                  className="absolute inset-y-0 right-0 pointer-events-none transition-colors duration-300 rounded-2xl"
                  style={{
                    width: `${barWidth}%`,
                    background: `linear-gradient(to left, ${color}30, ${color}08)`,
                  }}
                />

                <div className="relative flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {/* Rank badge with podium highlight */}
                    {i === 0 ? (
                      <span className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-black bg-amber-500/20 text-amber-600 dark:text-amber-300 border border-amber-400/40 shrink-0 tabular-nums shadow-xs shadow-amber-500/20">
                        #{fa(1)}
                      </span>
                    ) : i === 1 ? (
                      <span className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-black bg-sky-500/20 text-sky-600 dark:text-sky-300 border border-sky-400/40 shrink-0 tabular-nums shadow-xs shadow-sky-500/20">
                        #{fa(2)}
                      </span>
                    ) : i === 2 ? (
                      <span className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-black bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 border border-emerald-400/40 shrink-0 tabular-nums shadow-xs shadow-emerald-500/20">
                        #{fa(3)}
                      </span>
                    ) : (
                      <span className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold bg-black/[0.05] dark:bg-white/10 text-[#86868B] shrink-0 tabular-nums">
                        {fa(i + 1)}
                      </span>
                    )}

                    {/* Color dot */}
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0 shadow-2xs"
                      style={{ backgroundColor: color }}
                    />
                    {/* Name */}
                    <span className="font-semibold truncate max-w-[150px] sm:max-w-[210px]" title={d.name}>
                      {d.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 tabular-nums">
                    {/* Value in Rial */}
                    <span className="font-bold text-[#1D1D1F] dark:text-white whitespace-nowrap">
                      {rial(d.value)}
                      <span className="text-xs font-normal text-[#86868B] mr-1">ریال</span>
                    </span>
                    {/* Share badge */}
                    <span
                      className="px-2 py-0.5 rounded-full text-xs font-black min-w-[46px] text-center border"
                      style={{
                        backgroundColor: `${color}18`,
                        color: color,
                        borderColor: `${color}35`,
                      }}
                    >
                      {pct(share / 100, 1)}
                    </span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

/* Monthly Trend Bar Chart Component with 3 Bento Cards */
export function MonthlyReturnTrend({ rows = [] }) {
  const { isDark } = useAppearance()

  const chartData = useMemo(() => {
    return rows.map((r) => ({
      ym: r.year_month,
      month: monthName(r.year_month),
      fullMonth: monthLabel(r.year_month),
      returnRial: r.return_rial ?? 0,
      orderRial: r.order_rial ?? 0,
      orders: r.orders ?? 0,
      returnedOrders: r.returned_orders ?? 0,
      returnPercent: (r.return_percent ?? 0) * 100,
    }))
  }, [rows])

  const stats = useMemo(() => {
    if (!chartData.length) return null
    const total = chartData.reduce((s, r) => s + r.returnRial, 0)
    const avg = total / chartData.length
    const peak = [...chartData].sort((a, b) => b.returnRial - a.returnRial)[0]
    const latest = chartData[chartData.length - 1]
    return { total, avg, peak, latest }
  }, [chartData])

  if (!chartData.length) return null

  return (
    <div className="space-y-4">
      {/* 3 Executive Highlight KPI Bento Cards - Always 3 Columns on md+ */}
      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {/* Card 1: Peak Month */}
          <div className={`p-4 rounded-3xl border transition-colors flex items-center justify-between ${
            isDark
              ? 'bg-rose-500/[0.08] border-rose-500/25 shadow-xs'
              : 'bg-rose-50/80 border-rose-200 shadow-xs'
          }`}>
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-rose-600 dark:text-rose-400">
                <TrendingUp size={13} />
                <span>ماه اوج برگشتی</span>
              </div>
              <div className="text-base sm:text-lg font-black text-rose-950 dark:text-rose-100 mt-1 tabular-nums">
                {stats.peak.fullMonth}
              </div>
              <div className="text-xs text-rose-700/80 dark:text-rose-300/80 mt-0.5 tabular-nums">
                {pct(stats.peak.returnRial / (stats.total || 1), 1)} از کل دوره ۱۸ ماهه
              </div>
            </div>
            <div className="text-left">
              <span className="text-xs sm:text-sm font-black text-rose-700 dark:text-rose-300 tabular-nums px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/25 inline-block shadow-2xs whitespace-nowrap">
                {billions1(stats.peak.returnRial)} م.ر
              </span>
            </div>
          </div>

          {/* Card 2: Average Monthly */}
          <div className={`p-4 rounded-3xl border transition-colors flex items-center justify-between ${
            isDark
              ? 'bg-amber-500/[0.08] border-amber-500/25 shadow-xs'
              : 'bg-amber-50/80 border-amber-200 shadow-xs'
          }`}>
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-600 dark:text-amber-400">
                <BarChart3 size={13} />
                <span>میانگین ماهانه برگشتی</span>
              </div>
              <div className="text-base sm:text-lg font-black text-amber-950 dark:text-amber-100 mt-1 tabular-nums">
                {billions1(stats.avg)} میلیارد ریال
              </div>
              <div className="text-xs text-amber-700/80 dark:text-amber-300/80 mt-0.5 tabular-nums">
                بر اساس {fa(chartData.length)} ماه ثبت‌شده
              </div>
            </div>
            <div className="text-left">
              <span className="text-xs sm:text-sm font-black text-amber-700 dark:text-amber-300 tabular-nums px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/25 inline-block shadow-2xs whitespace-nowrap">
                {fa(chartData.length)} ماه
              </span>
            </div>
          </div>

          {/* Card 3: Latest Month */}
          <div className={`p-4 rounded-3xl border transition-colors flex items-center justify-between ${
            isDark
              ? 'bg-sky-500/[0.08] border-sky-500/25 shadow-xs'
              : 'bg-sky-50/80 border-sky-200 shadow-xs'
          }`}>
            <div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-sky-600 dark:text-sky-400">
                <Calendar size={13} />
                <span>آخرین ماه ثبت‌شده</span>
              </div>
              <div className="text-base sm:text-lg font-black text-sky-950 dark:text-sky-100 mt-1 tabular-nums">
                {stats.latest.fullMonth}
              </div>
              <div className="text-xs text-sky-700/80 dark:text-sky-300/80 mt-0.5 tabular-nums">
                {stats.avg > 0 ? (
                  stats.latest.returnRial < stats.avg
                    ? `${pct((stats.avg - stats.latest.returnRial) / stats.avg, 0)} پایین‌تر از میانگین (بهبود)`
                    : `${pct((stats.latest.returnRial - stats.avg) / stats.avg, 0)} بالاتر از میانگین`
                ) : 'آخرین داده ثبت‌شده'}
              </div>
            </div>
            <div className="text-left">
              <span className="text-xs sm:text-sm font-black text-sky-700 dark:text-sky-300 tabular-nums px-3 py-1.5 rounded-xl bg-sky-500/15 border border-sky-500/25 inline-block shadow-2xs whitespace-nowrap">
                {billions1(stats.latest.returnRial)} م.ر
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Main Monthly Trend Bar Chart */}
      <div className={`rounded-3xl border p-5 transition-colors ${
        isDark
          ? 'bg-[#0E1512]/90 border-emerald-500/15 shadow-[0_4px_25px_rgba(0,0,0,0.35)]'
          : 'bg-[#F9FAFB] border-slate-200/90 shadow-xs'
      }`}>
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shadow-xs shadow-rose-500/50" />
            <span className="text-xs sm:text-sm font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
              روند زمانی مبلغ برگشتی به تفکیک ماه (ریال)
            </span>
          </div>
          <span className="text-xs text-[#86868B] dark:text-[#98989D] tabular-nums font-medium bg-black/[0.04] dark:bg-white/[0.06] px-2.5 py-1 rounded-xl">
            از {chartData[0]?.fullMonth} تا {chartData[chartData.length - 1]?.fullMonth}
          </span>
        </div>

        {/* Mobile horizontal monthly return bars */}
        <div className="sm:hidden space-y-2 mt-1" role="img" aria-label="روند ماهانه برگشتی">
          {(() => {
            const maxR = Math.max(...chartData.map((d) => d.returnRial || 0), 1)
            return chartData.map((d) => {
              const isPeak = stats && d.ym === stats.peak.ym
              const pctW = Math.max(4, Math.round(((d.returnRial || 0) / maxR) * 100))
              return (
                <div
                  key={d.ym}
                  className={`rounded-xl px-3 py-2 border ${
                    isPeak
                      ? isDark ? 'bg-rose-500/10 border-rose-500/30' : 'bg-rose-50/90 border-rose-200'
                      : isDark ? 'bg-white/[0.02] border-white/[0.06]' : 'bg-slate-50/80 border-slate-200/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                    <span className={`font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                      {d.fullMonth || d.month}
                      {isPeak && <span className="text-[10px] ms-1.5 px-1.5 py-0.5 rounded-full bg-rose-500/20 text-rose-400">اوج</span>}
                    </span>
                    <span className="tabular-nums font-extrabold text-rose-500 whitespace-nowrap">
                      {billions1(d.returnRial)} م.ر
                    </span>
                  </div>
                  <div className={`h-2 w-full rounded-full overflow-hidden ${isDark ? 'bg-white/[0.06]' : 'bg-slate-200/80'}`}>
                    <div
                      className={`h-full rounded-full ${isPeak ? 'bg-gradient-to-l from-rose-300 to-rose-600' : 'bg-gradient-to-l from-rose-400 to-rose-600'}`}
                      style={{ width: `${pctW}%` }}
                    />
                  </div>
                </div>
              )
            })
          })()}
        </div>

        <div className="hidden sm:block h-72 w-full" dir="ltr" role="img" aria-label="روند ماهانه برگشتی">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 15, right: 10, left: 14, bottom: 8 }}>
              <defs>
                <linearGradient id="roseBarGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FB7185" stopOpacity={0.95} />
                  <stop offset="100%" stopColor="#E11D48" stopOpacity={0.8} />
                </linearGradient>
                <linearGradient id="peakBarGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FDA4AF" stopOpacity={1} />
                  <stop offset="100%" stopColor="#E11D48" stopOpacity={1} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)'} vertical={false} />
              <XAxis
                dataKey="month"
                reversed
                tick={{ fontSize: 11, fill: isDark ? '#98989D' : '#64748B', fontFamily: 'Vazirmatn' }}
                interval={0}
                angle={-30}
                textAnchor="end"
                height={65}
              />
              <YAxis
                orientation="right"
                tick={{ fontSize: 10, fill: isDark ? '#98989D' : '#64748B' }}
                tickFormatter={(v) => `${fa(Math.round(v / 1e9))} م.ر`}
                axisLine={false}
                tickLine={false}
                width={58}
              />
              <Tooltip content={<MonthlyTrendTip total={stats?.total || 0} />} cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)' }} />
              <Bar
                dataKey="returnRial"
                name="مبلغ برگشتی"
                radius={[8, 8, 2, 2]}
              >
                {chartData.map((d) => {
                  const isPeak = stats && d.ym === stats.peak.ym
                  return (
                    <Cell
                      key={d.ym}
                      fill={isPeak ? 'url(#peakBarGrad)' : 'url(#roseBarGrad)'}
                      style={{
                        filter: 'none',
                        transition: 'opacity 0.2s ease',
                      }}
                    />
                  )
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  )
}

