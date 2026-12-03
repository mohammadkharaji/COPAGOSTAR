import { useMemo, useRef, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  CircleAlert,
  CircleMinus,
  ExternalLink,
  Info,
  Undo2,
  CircleDollarSign,
  Calendar,
  Users,
  FileText,
  BarChart3,
  PieChart as PieIcon,
  TrendingUp,
  TrendingDown,
  Store,
  Layers,
  Sparkles,
  ArrowUpRight,
  Filter,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react'
import { motion } from 'motion/react'
import { useApi } from './api'
import { useAppearance } from './AppearanceContext'
import { fa, monthName, monthLabel, billions1 } from './format'
import { AppleCard, Table, pct, rial } from './ui'
import ReturnsTable from './returns/ReturnsTable'

/* برگشتی حواله پخش: داده از فایل حواله می‌آید و با ردیف‌های مرجوعی داخل فروش (SR) جمع نمی‌شود. */

const PAGE_SIZE = 50
const VIEWS = [
  ['month', 'تحلیل ماهانه و روند', Calendar],
  ['branch', 'تفکیک شعب', Store],
  ['reason', 'علت‌های برگشت', CircleAlert],
]

const STATUS = {
  full: { label: 'برگشتی کامل', Icon: CircleAlert, color: '#dc2626' },
  partial: { label: 'برگشتی جزئی', Icon: CircleMinus, color: '#d97706' },
}

const IGNORED_LABELS = {
  sales_type: 'کانال فروش',
  region: 'منطقه',
  state: 'منطقه شهرداری',
  city: 'شهر',
  brand: 'برند',
  group: 'لاین',
  grade: 'گرید مشتری',
  main_group: 'گروه کالای اصلی',
  sub_group: 'زیرگروه کالای اصلی',
}

const SCOPE_LABELS = { customer: 'مشتری', visitor: 'ویزیتور' }

export const returnsArg = (by, keys) => `${by}~${[].concat(keys).join('|')}`
function parseScope(arg) {
  const i = (arg ?? '').indexOf('~')
  if (i < 1) return null
  const by = arg.slice(0, i)
  const keys = arg.slice(i + 1).split('|').filter(Boolean)
  return SCOPE_LABELS[by] && keys.length ? { by, keys } : null
}

const DONUT_COLORS = [
  '#0A84FF', // Apple Blue
  '#FF453A', // Apple Red
  '#FF9F0A', // Apple Gold
  '#30D158', // Apple Green
  '#BF5AF2', // Apple Purple
  '#5AC8FA', // Apple Cyan
  '#FF375F', // Apple Pink
  '#64D2FF', // Sky
  '#D97706', // Warm Amber
  '#64748B', // Slate
  '#16A34A', // Green
  '#E11D48', // Deep Rose
  '#3B82F6', // Blue
  '#A855F7', // Violet
  '#059669', // Emerald
  '#475569', // Charcoal Slate
]

function StatusBadge({ s }) {
  const m = STATUS[s]
  if (!m) return <span className="text-xs text-[var(--text-muted)]">بدون برگشتی</span>
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
      s === 'full' ? 'bg-[#FF453A]/15 text-[#FF453A]' : 'bg-[#FF9F0A]/15 text-[#FF9F0A]'
    }`}>
      <m.Icon size={12} aria-hidden="true" />
      <span>{m.label}</span>
    </span>
  )
}

function Note({ children, tone }) {
  const isErr = tone === 'err'
  return (
    <div className={`rounded-2xl p-3.5 text-xs font-medium flex items-center gap-2.5 flex-wrap border ${
      isErr ? 'bg-[#FF453A]/10 border-[#FF453A]/25 text-[#FF453A]' : 'glass-surface border-[#0A84FF]/25 text-[#0A84FF]'
    }`} role={isErr ? 'alert' : 'status'}>
      <Info size={16} aria-hidden="true" className="shrink-0" />
      <div className="flex-1 flex items-center gap-2 flex-wrap">{children}</div>
    </div>
  )
}

const orderCols = (extra = []) => [
  { label: 'تاریخ', render: (r) => <span className="tabular-nums">{r.order_date ?? '—'}</span>, value: (r) => String(r.order_date ?? '') },
  { label: 'شعبه', render: (r) => r.branch ?? '—', value: (r) => String(r.branch ?? '') },
  { label: 'شماره حواله', render: (r) => <span dir="ltr" className="tabular-nums">{r.dispatch_no ?? '—'}</span>, value: (r) => String(r.dispatch_no ?? '') },
  ...extra,
  { label: 'مبلغ حواله (ریال)', render: (r) => <span className="tabular-nums">{rial(r.order_rial)}</span>, value: (r) => r.order_rial },
  { label: 'مبلغ برگشتی (ریال)', render: (r) => <span className="tabular-nums font-bold text-[#FF453A]">{rial(r.return_rial)}</span>, value: (r) => r.return_rial },
  { label: 'وضعیت', render: (r) => <StatusBadge s={r.status} />, value: (r) => STATUS[r.status]?.label ?? 'بدون برگشتی' },
  { label: 'علت برگشت', render: (r) => r.reason ?? 'نامشخص', value: (r) => String(r.reason ?? 'نامشخص') },
]
const customerCol = { label: 'مشتری', render: (r) => (r.customer_code ? `${r.customer_code} · ${r.customer_name ?? ''}` : '—'), value: (r) => `${r.customer_code ?? ''} ${r.customer_name ?? ''}` }

const podiumClass = (i) => (i === 0 ? 'podium-gold' : i === 1 ? 'podium-silver' : i === 2 ? 'podium-bronze' : '')

const aggCols = (first) => [
  first,
  { label: 'تعداد حواله', render: (r) => <span className="tabular-nums">{fa(r.orders)}</span>, value: (r) => r.orders },
  { label: 'حواله برگشتی', render: (r) => <span className="tabular-nums">{fa(r.returned_orders)}</span>, value: (r) => r.returned_orders },
  { label: 'مبلغ حواله (ریال)', render: (r) => <span className="tabular-nums">{rial(r.order_rial)}</span>, value: (r) => r.order_rial },
  { label: 'مبلغ برگشتی (ریال)', render: (r) => <span className="font-bold tabular-nums text-[#FF453A]">{rial(r.return_rial)}</span>, value: (r) => r.return_rial },
  { label: 'درصد برگشتی', render: (r) => <span className="font-bold tabular-nums text-[#FF9F0A]">{pct(r.return_percent, 2)}</span>, value: (r) => r.return_percent * 100, unit: '٪' },
]

/* Dedicated Pixel-Perfect Tooltip for Donut Chart */
function DonutChartTip({ active, payload, total }) {
  const { isDark } = useAppearance()
  if (!active || !payload?.length) return null
  const d = payload[0]
  const val = d.value ?? 0
  const sharePct = total > 0 ? pct(val / total, 1) : '—'
  const fill = d.payload?.fill || d.fill || '#0A84FF'
  return (
    <div className="glass-tooltip rounded-2xl p-3.5 min-w-[210px] text-right pointer-events-none select-none z-50" dir="rtl">
      <div className={`flex items-center justify-between gap-2 pb-2 mb-2 border-b ${isDark ? 'border-white/10' : 'border-slate-200/70'}`}>
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full shrink-0 shadow-2xs" style={{ backgroundColor: fill }} />
          <span className="font-bold text-xs text-[var(--text-primary)] truncate max-w-[130px]">{d.name}</span>
        </div>
        <span className="glass-inset text-[10px] font-black px-2 py-0.5 rounded-full text-[#0A84FF] tabular-nums shrink-0">
          {sharePct} از کل
        </span>
      </div>
      <div className="space-y-1.5 text-xs">
        <div className="flex items-center justify-between text-[var(--text-secondary)] gap-2">
          <span className="text-[11px]">مبلغ برگشتی:</span>
          <span className="font-bold text-[var(--text-primary)] tabular-nums whitespace-nowrap">{rial(val)} <span className="text-[10px] font-normal text-[var(--text-muted)]">ریال</span></span>
        </div>
        <div className="flex items-center justify-between text-[var(--text-secondary)] text-[11px] gap-2">
          <span>معادل همگن:</span>
          <span className="font-extrabold text-[#FF9F0A] tabular-nums whitespace-nowrap">{billions1(val)} میلیارد ریال</span>
        </div>
        {d.payload?.orders > 0 && (
          <div className={`flex items-center justify-between text-[var(--text-muted)] text-[11px] pt-1 border-t ${isDark ? 'border-white/10' : 'border-slate-200/60'}`}>
            <span>تعداد حواله‌ها:</span>
            <span className="font-medium text-[var(--text-primary)] tabular-nums">{fa(d.payload.orders)} حواله</span>
          </div>
        )}
      </div>
    </div>
  )
}

/* Dedicated Tooltip for Monthly Return Trend */
function MonthlyTrendTip({ active, payload, total }) {
  const { isDark } = useAppearance()
  if (!active || !payload?.length) return null
  const d = payload[0]?.payload
  if (!d) return null
  const val = d.returnRial ?? 0
  const share = total > 0 ? (val / total) * 100 : 0
  return (
    <div className="glass-tooltip rounded-2xl p-3.5 min-w-[210px] text-right pointer-events-none select-none z-50" dir="rtl">
      <div className={`flex items-center justify-between gap-2 pb-2 mb-2 border-b ${isDark ? 'border-white/10' : 'border-slate-200/70'}`}>
        <span className="font-bold text-xs text-[var(--text-primary)]">{d.fullMonth}</span>
        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[#FF453A]/15 text-[#FF453A] border border-[#FF453A]/30 tabular-nums">
          {pct(share / 100, 1)} از کل دوره
        </span>
      </div>
      <div className="space-y-1.5 text-xs">
        <div className="flex items-center justify-between text-[var(--text-secondary)] gap-2">
          <span className="text-[11px]">مبلغ برگشتی:</span>
          <span className="font-bold text-[var(--text-primary)] tabular-nums whitespace-nowrap">{rial(val)} <span className="text-[10px] text-[var(--text-muted)] font-normal">ریال</span></span>
        </div>
        <div className="flex items-center justify-between text-[var(--text-secondary)] text-[11px] gap-2">
          <span>معادل همگن:</span>
          <span className="font-extrabold text-[#FF9F0A] tabular-nums whitespace-nowrap">{billions1(val)} میلیارد ریال</span>
        </div>
        {d.returnedOrders > 0 && (
          <div className={`flex items-center justify-between text-[var(--text-muted)] text-[11px] pt-1 border-t ${isDark ? 'border-white/10' : 'border-slate-200/60'}`}>
            <span>تعداد برگشتی:</span>
            <span className="font-medium text-[var(--text-primary)] tabular-nums">{fa(d.returnedOrders)} از {fa(d.orders)} حواله</span>
          </div>
        )}
      </div>
    </div>
  )
}

/* Redesigned Donut Breakdown with Podium Ranks */
function AppleDonutBreakdown({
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
    return <div className="text-center py-8 text-xs text-[var(--text-muted)]">داده‌ای برای نمایش نمودار وجود ندارد.</div>
  }

  return (
    <div className="glass-surface grid grid-cols-1 lg:grid-cols-12 gap-6 items-center rounded-3xl p-5 md:p-6 transition-all">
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
                        transition: 'all 0.25s ease',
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
            <div className="glass-inset w-28 h-28 rounded-full flex flex-col items-center justify-center backdrop-blur-xs shadow-inner">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)] max-w-[100px] truncate mb-0.5">
                {activeItem ? activeItem.name : 'مجموع برگشتی'}
              </span>
              <span className="text-xl md:text-2xl font-black text-[var(--text-primary)] tabular-nums tracking-tight">
                {billions1(activeValue)}
              </span>
              <span className="text-[10px] font-bold mt-0.5">
                {activeItem ? (
                  <span className="text-[#FF453A] font-extrabold px-1.5 py-0.2 rounded-md bg-[#FF453A]/10 tabular-nums">
                    {pct(activePercent / 100, 1)} از کل
                  </span>
                ) : (
                  <span className="text-[var(--text-secondary)]">میلیارد ریال</span>
                )}
              </span>
            </div>
          </div>
        </div>

        {selected && onPick && (
          <button
            type="button"
            onClick={() => onPick('')}
            className="mt-2 text-xs font-bold text-[#0A84FF] hover:opacity-80 underline cursor-pointer transition-colors"
          >
            پاک کردن فیلتر انتخاب ({data.find((d) => d.rawName === selected)?.name})
          </button>
        )}
      </div>

      {/* Left: Ranked Breakdown List with Podium Medals */}
      <div className="lg:col-span-7 flex flex-col h-full justify-center">
        <div className="flex items-center justify-between mb-3 px-1">
          <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
            {title}
          </span>
          <span className="glass-inset text-[11px] text-[var(--text-secondary)] tabular-nums font-semibold px-2.5 py-0.5 rounded-full">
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
                className={`group relative overflow-hidden rounded-2xl px-3.5 py-2.5 text-xs transition-all border ${
                  onPick ? 'cursor-pointer' : 'cursor-default'
                } ${
                  isSelected
                    ? 'bg-[#0A84FF]/15 border-[#0A84FF]/40 text-[#0A84FF] font-bold shadow-sm'
                    : isHovered
                    ? (isDark ? 'bg-white/[0.08] border-white/15 text-[var(--text-primary)]' : 'bg-white/90 border-slate-300/70 text-[var(--text-primary)]')
                    : 'glass-inset text-[var(--text-primary)]'
                }`}
              >
                {/* Glowing Translucent Gradient Track */}
                <div
                  className="absolute inset-y-0 right-0 pointer-events-none transition-all duration-300 rounded-2xl"
                  style={{
                    width: `${barWidth}%`,
                    background: `linear-gradient(to left, ${color}30, ${color}08)`,
                  }}
                />

                <div className="relative flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {/* Rank badge with podium highlight */}
                    {i === 0 ? (
                      <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black bg-[#FF9F0A]/20 text-[#D97706] dark:text-[#FF9F0A] border border-[#FF9F0A]/40 shrink-0 tabular-nums shadow-xs">
                        #{fa(1)}
                      </span>
                    ) : i === 1 ? (
                      <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black bg-[#0A84FF]/20 text-[#0A84FF] dark:text-[#60A5FA] border border-[#0A84FF]/40 shrink-0 tabular-nums shadow-xs">
                        #{fa(2)}
                      </span>
                    ) : i === 2 ? (
                      <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black bg-[#30D158]/20 text-[#16A34A] dark:text-[#30D158] border border-[#30D158]/40 shrink-0 tabular-nums shadow-xs">
                        #{fa(3)}
                      </span>
                    ) : (
                      <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold bg-black/[0.05] dark:bg-white/10 text-[var(--text-muted)] shrink-0 tabular-nums">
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
                    <span className="font-bold text-[var(--text-primary)] whitespace-nowrap">
                      {rial(d.value)}
                      <span className="text-[10px] font-normal text-[var(--text-muted)] mr-1">ریال</span>
                    </span>
                    {/* Share badge */}
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-black min-w-[46px] text-center border"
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
function MonthlyReturnTrend({ rows = [] }) {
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
          <div className="glass-surface p-4 rounded-3xl border-[#FF453A]/25 transition-all flex items-center justify-between">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#FF453A]">
                <TrendingUp size={13} />
                <span>ماه اوج برگشتی</span>
              </div>
              <div className="text-base sm:text-lg font-black text-[var(--text-primary)] mt-1 tabular-nums">
                {stats.peak.fullMonth}
              </div>
              <div className="text-[11px] text-[var(--text-secondary)] mt-0.5 tabular-nums">
                {pct(stats.peak.returnRial / (stats.total || 1), 1)} از کل دوره ۱۸ ماهه
              </div>
            </div>
            <div className="text-left">
              <span className="text-xs sm:text-sm font-black text-[#FF453A] tabular-nums px-3 py-1.5 rounded-2xl bg-[#FF453A]/12 border border-[#FF453A]/25 inline-block whitespace-nowrap">
                {billions1(stats.peak.returnRial)} م.ر
              </span>
            </div>
          </div>

          {/* Card 2: Average Monthly */}
          <div className="glass-surface p-4 rounded-3xl border-[#FF9F0A]/25 transition-all flex items-center justify-between">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#FF9F0A]">
                <BarChart3 size={13} />
                <span>میانگین ماهانه برگشتی</span>
              </div>
              <div className="text-base sm:text-lg font-black text-[var(--text-primary)] mt-1 tabular-nums">
                {billions1(stats.avg)} میلیارد ریال
              </div>
              <div className="text-[11px] text-[var(--text-secondary)] mt-0.5 tabular-nums">
                بر اساس {fa(chartData.length)} ماه ثبت‌شده
              </div>
            </div>
            <div className="text-left">
              <span className="text-xs sm:text-sm font-black text-[#FF9F0A] tabular-nums px-3 py-1.5 rounded-2xl bg-[#FF9F0A]/12 border border-[#FF9F0A]/25 inline-block whitespace-nowrap">
                {fa(chartData.length)} ماه
              </span>
            </div>
          </div>

          {/* Card 3: Latest Month */}
          <div className="glass-surface p-4 rounded-3xl border-[#0A84FF]/25 transition-all flex items-center justify-between">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#0A84FF]">
                <Calendar size={13} />
                <span>آخرین ماه ثبت‌شده</span>
              </div>
              <div className="text-base sm:text-lg font-black text-[var(--text-primary)] mt-1 tabular-nums">
                {stats.latest.fullMonth}
              </div>
              <div className="text-[11px] text-[var(--text-secondary)] mt-0.5 tabular-nums">
                {stats.avg > 0 ? (
                  stats.latest.returnRial < stats.avg
                    ? `${pct((stats.avg - stats.latest.returnRial) / stats.avg, 0)} پایین‌تر از میانگین (بهبود)`
                    : `${pct((stats.latest.returnRial - stats.avg) / stats.avg, 0)} بالاتر از میانگین`
                ) : 'آخرین داده ثبت‌شده'}
              </div>
            </div>
            <div className="text-left">
              <span className="text-xs sm:text-sm font-black text-[#0A84FF] tabular-nums px-3 py-1.5 rounded-2xl bg-[#0A84FF]/12 border border-[#0A84FF]/25 inline-block whitespace-nowrap">
                {billions1(stats.latest.returnRial)} م.ر
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Main Monthly Trend Bar Chart */}
      <div className="glass-surface rounded-3xl p-5 transition-all">
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#FF453A] shadow-xs shadow-[#FF453A]/50" />
            <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
              روند زمانی مبلغ برگشتی به تفکیک ماه (ریال)
            </span>
          </div>
          <span className="glass-pill text-xs text-[var(--text-secondary)] tabular-nums font-medium px-3 py-1 rounded-full">
            از {chartData[0]?.fullMonth} تا {chartData[chartData.length - 1]?.fullMonth}
          </span>
        </div>

        <div className="h-72 w-full" dir="ltr" role="img" aria-label="روند ماهانه برگشتی">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 15, right: 10, left: 10, bottom: 25 }}>
              <defs>
                <linearGradient id="roseBarGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FF453A" stopOpacity={0.95} />
                  <stop offset="100%" stopColor="#E11D48" stopOpacity={0.8} />
                </linearGradient>
                <linearGradient id="peakBarGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FF6961" stopOpacity={1} />
                  <stop offset="100%" stopColor="#FF453A" stopOpacity={1} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.12)" vertical={false} />
              <XAxis
                dataKey="month"
                reversed
                tick={{ fontSize: 11, fill: isDark ? '#94A3B8' : '#64748B' }}
                interval={0}
                angle={-30}
                textAnchor="start"
              />
              <YAxis
                orientation="right"
                tick={{ fontSize: 10, fill: isDark ? '#94A3B8' : '#64748B' }}
                tickFormatter={(v) => `${(v / 1e9).toFixed(0)} م.ر`}
                axisLine={false}
                tickLine={false}
                width={58}
              />
              <Tooltip content={<MonthlyTrendTip total={stats?.total || 0} />} cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(10,132,255,0.05)' }} />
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
                        filter: isPeak ? 'drop-shadow(0 0 10px rgba(255,69,58,0.5))' : 'none',
                        transition: 'all 0.3s ease',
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

function ViewPanel({ view, s, reason, setReason }) {
  const [monthMode, setMonthMode] = useState('trend')
  const [selectedBranch, setSelectedBranch] = useState('')
  const [showTable, setShowTable] = useState(false)
  const { isDark } = useAppearance()

  if (view === 'month') {
    return (
      <div className="space-y-5">
        {/* Sub-toolbar: Switcher + Toggle Table */}
        <div className="flex items-center justify-between pb-1 flex-wrap gap-2">
          <div className="glass-inset inline-flex items-center gap-1 p-1 rounded-full">
            <button
              type="button"
              onClick={() => setMonthMode('trend')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                monthMode === 'trend'
                  ? 'bg-[#0A84FF] text-white shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <BarChart3 size={13} />
              <span>روند زمانی (میله‌ای)</span>
            </button>
            <button
              type="button"
              onClick={() => setMonthMode('donut')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                monthMode === 'donut'
                  ? 'bg-[#0A84FF] text-white shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <PieIcon size={13} />
              <span>سهم ماهانه (دونات)</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowTable((v) => !v)}
            className={`glass-pill flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              showTable
                ? 'bg-[#0A84FF]/15 text-[#0A84FF] border-[#0A84FF]/30'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span>{showTable ? 'بستن جدول جزئیات' : 'نمایش جدول داده‌های ماهانه'}</span>
            {showTable ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>

        {monthMode === 'trend' ? (
          <MonthlyReturnTrend rows={s.months} />
        ) : (
          <AppleDonutBreakdown rows={s.months} nameKey="year_month" labelFn={monthName} title="سهم مبلغ برگشتی به تفکیک ماه" />
        )}

        {showTable && (
          <div className="pt-2">
            <Table name="برگشتی-ماهانه" rows={s.months} columns={aggCols({ label: 'ماه', render: (r) => monthName(r.year_month), value: (r) => r.year_month })} />
          </div>
        )}
      </div>
    )
  }

  if (view === 'branch') {
    return (
      <div className="space-y-5">
        <AppleDonutBreakdown
          rows={s.branches}
          nameKey="branch"
          labelFn={(v) => v || 'سایر شعب'}
          selected={selectedBranch}
          onPick={setSelectedBranch}
          title="سهم و رتبه‌بندی برگشتی شعب"
        />
        <Table
          name="برگشتی-شعبه"
          rows={s.branches}
          highlight={(r) => r.branch === selectedBranch}
          onRow={(r) => setSelectedBranch(selectedBranch === r.branch ? '' : r.branch)}
          columns={aggCols({ label: 'شعبه', render: (r) => r.branch ?? '—', value: (r) => String(r.branch ?? '') })}
        />
      </div>
    )
  }

  const total = s.total.return_rial
  return (
    <div className="space-y-5">
      <AppleDonutBreakdown
        rows={s.reasons}
        nameKey="reason"
        labelFn={(v) => v || 'نامشخص'}
        selected={reason}
        onPick={setReason}
        title="سهم و رتبه‌بندی علت‌های برگشت"
      />
      <Table
        name="برگشتی-علت"
        rows={s.reasons}
        highlight={(r) => r.reason === reason}
        onRow={(r) => setReason(reason === r.reason ? '' : r.reason)}
        columns={[
          { label: 'علت برگشت', render: (r) => r.reason || 'نامشخص', value: (r) => String(r.reason || 'نامشخص') },
          { label: 'تعداد حواله', render: (r) => <span className="tabular-nums">{fa(r.orders)}</span>, value: (r) => r.orders },
          { label: 'مبلغ برگشتی (ریال)', render: (r) => <span className="font-bold tabular-nums text-[#FF453A]">{rial(r.return_rial)}</span>, value: (r) => r.return_rial },
          { label: 'سهم از کل برگشتی', render: (r) => <span className="tabular-nums">{total ? pct(r.return_rial / total, 1) : '—'}</span>, value: (r) => (total ? (r.return_rial / total) * 100 : 0), unit: '٪' },
        ]}
      />
    </div>
  )
}

/* Master Executive Returns Page */
export function ReturnsPage({ p, arg, setArg, openCustomer, onReason }) {
  const [view, setView] = useState('month')
  const reason = p.reason ?? ''
  const setReason = (v) => onReason?.(v || null)
  const [status, setStatus] = useState('')
  const scope = useMemo(() => parseScope(arg), [arg])
  const q = { ...p, ...(scope && { [scope.by]: scope.keys }), ...(status && { status }) }
  const sum = useApi('/returns/summary', q)
  const lastOptions = useRef({})
  if (sum.data?.options) lastOptions.current = sum.data.options
  const reasons = lastOptions.current.reason ?? []

  const { isDark } = useAppearance()

  return (
    <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 space-y-6">
      
      {/* 1. Master Executive Hero Card */}
      {sum.data?.total && (
        <div className="glass-surface relative overflow-hidden rounded-3xl p-6 sm:p-8 transition-all">
          {/* Subtle Ambient Radial Glow */}
          <div className="absolute top-0 right-1/4 w-96 h-96 bg-[#FF453A]/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-1/4 w-96 h-96 bg-[#0A84FF]/10 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
            {/* Right: Giant Hero Metric */}
            <div className="space-y-3">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FF453A] animate-pulse" />
                <span className="text-xs font-bold text-[#FF453A]">
                  وضعیت جامع برگشتی حواله‌های پخش
                </span>
                <span className="glass-pill text-[11px] px-2.5 py-0.5 rounded-full text-[var(--text-secondary)]">
                  مستقل از ردیف‌های مرجوعی فروش (SR)
                </span>
              </div>

              <div>
                <div className="text-xs text-[var(--text-secondary)] font-medium mb-1">
                  مبلغ کل حواله‌های برگشتی ثبت‌شده
                </div>
                <div className="flex items-baseline gap-3 flex-wrap">
                  <span className="text-3xl sm:text-4xl lg:text-5xl font-black tabular-nums tracking-tight text-[var(--text-primary)]">
                    {rial(sum.data.total.return_rial)}
                  </span>
                  <span className="text-sm sm:text-base font-bold text-[var(--text-secondary)]">
                    ریال
                  </span>
                  <span className="text-xs sm:text-sm font-extrabold px-3 py-1 rounded-full bg-[#FF453A]/15 text-[#FF453A] border border-[#FF453A]/25 tabular-nums">
                    {billions1(sum.data.total.return_rial)} میلیارد ریال
                  </span>
                </div>
              </div>

              {/* 3 Frosted Sub-Pills */}
              <div className="flex items-center gap-2.5 flex-wrap pt-1">
                <div className="glass-inset px-3.5 py-1.5 rounded-2xl text-xs flex items-center gap-2">
                  <span className="text-[var(--text-secondary)]">کل حواله‌ها:</span>
                  <span className="font-bold text-[var(--text-primary)] tabular-nums">{fa(sum.data.total.orders)}</span>
                </div>
                <div className="px-3.5 py-1.5 rounded-2xl bg-[#FF453A]/10 border border-[#FF453A]/25 text-xs flex items-center gap-2">
                  <span className="text-[#FF453A]">حواله برگشتی:</span>
                  <span className="font-black text-[#FF453A] tabular-nums">
                    {fa(sum.data.total.returned_orders)} ({pct(sum.data.total.returned_order_percent, 2)})
                  </span>
                </div>
                <div className="glass-inset px-3.5 py-1.5 rounded-2xl text-xs flex items-center gap-2">
                  <span className="text-[var(--text-secondary)]">مشتریان برگشتی:</span>
                  <span className="font-bold text-[var(--text-primary)] tabular-nums">{fa(sum.data.total.returned_customers)} مشتری</span>
                </div>
              </div>
            </div>

            {/* Left: Return Rate Badge / Quality Status */}
            <div className="flex flex-col sm:flex-row lg:flex-col items-start lg:items-end gap-3 shrink-0">
              <div className="glass-inset p-4 rounded-2xl text-right min-w-[200px]">
                <div className="text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                  نرخ ریالی برگشتی
                </div>
                <div className="text-2xl sm:text-3xl font-black text-[#FF9F0A] tabular-nums">
                  {pct(sum.data.total.return_percent, 2)}
                </div>
                <div className="text-[10px] text-[var(--text-muted)] mt-0.5">
                  از کل ارزش ریالی حواله‌ها
                </div>
              </div>

              {sum.data?.quality?.negative_return_orders > 0 && (
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FF9F0A]/12 border border-[#FF9F0A]/25 text-[#FF9F0A] text-[11px] font-semibold">
                  <ShieldAlert size={14} className="shrink-0" />
                  <span>{fa(sum.data.quality.negative_return_orders)} حواله با ثبت منفی (محاسبه شد)</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. Unified Glass Floating Toolbar (Dimension Switcher + Filters) */}
      <div className="glass-surface rounded-3xl p-3.5 sm:p-4 flex items-center justify-between gap-4 flex-wrap transition-all">
        {/* Right: Dimension Segmented Control */}
        <div className="glass-inset inline-flex items-center gap-1 p-1 rounded-full">
          {VIEWS.map(([k, label, Icon]) => {
            const active = view === k
            return (
              <button
                key={k}
                type="button"
                onClick={() => setView(k)}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  active
                    ? 'bg-[#0A84FF] text-white shadow-[0_2px_10px_rgba(10,132,255,0.35)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon size={14} />
                <span>{label}</span>
              </button>
            )
          })}
        </div>

        {/* Left: Filters */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <Filter size={14} className="text-[#0A84FF]" />
            <span className="text-xs font-bold text-[var(--text-secondary)]">علت برگشت:</span>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="glass-input rounded-full px-3.5 py-1.5 text-xs font-medium cursor-pointer"
            >
              <option value="" className={isDark ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-900'}>همه علت‌ها</option>
              {reasons.map((x) => (
                <option key={x} value={x} className={isDark ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-900'}>
                  {x}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[var(--text-secondary)]">وضعیت:</span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="glass-input rounded-full px-3.5 py-1.5 text-xs font-medium cursor-pointer"
            >
              <option value="" className={isDark ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-900'}>همه وضعیت‌ها</option>
              <option value="full" className={isDark ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-900'}>برگشتی کامل</option>
              <option value="partial" className={isDark ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-900'}>برگشتی جزئی</option>
            </select>
          </div>

          {(reason || status) && (
            <button
              className="text-xs font-bold px-3.5 py-1.5 rounded-full transition-colors cursor-pointer bg-[#FF453A]/12 text-[#FF453A] hover:bg-[#FF453A]/20 border border-[#FF453A]/25"
              type="button"
              onClick={() => { setReason(''); setStatus('') }}
            >
              پاک کردن فیلترها
            </button>
          )}
        </div>
      </div>

      {scope && (
        <Note>
          <span>فقط حواله‌های {SCOPE_LABELS[scope.by]}: <b dir="auto">{scope.keys.join('، ')}</b></span>
          <button className="glass-pill px-3 py-1 rounded-full text-xs font-semibold text-[var(--text-primary)] mr-auto transition-colors cursor-pointer" type="button" onClick={() => setArg('')}>حذف محدودیت</button>
        </Note>
      )}

      {sum.error && <div className="rounded-2xl p-4 text-xs font-semibold border bg-[#FF453A]/10 border-[#FF453A]/25 text-[#FF453A]" role="alert">دریافت خلاصه برگشتی ناموفق بود.</div>}
      {sum.loading && !sum.data && <div className="glass-surface rounded-2xl p-4 text-xs font-medium text-[var(--text-secondary)]">در حال بارگذاری…</div>}
      {sum.data && (() => {
        const s = sum.data
        if (s.available === false) return <Note>{s.reason}</Note>
        const ignored = (s.ignored_filters ?? []).map((k) => IGNORED_LABELS[k] ?? k)
        return (
          <>
            {ignored.length > 0 && <Note>فیلتر {ignored.join('، ')} روی حواله پخش قابل اعمال نیست و نادیده گرفته شد.</Note>}
            
            {/* 3. Main Dimensional Analysis Section */}
            <AppleCard
              title={
                view === 'month' ? 'تحلیل روند زمانی و سهم ماهانه برگشتی' :
                view === 'branch' ? 'تحلیل و رتبه‌بندی برگشتی بر تفکیک شعب' :
                'تحلیل سهم و رتبه‌بندی علت‌های برگشت حواله'
              }
              subtitle="مبالغ به ریال · مبالغ بدون پروموشن و مرجوعی داخلی"
            >
              <ViewPanel view={view} s={s} reason={reason} setReason={setReason} />
            </AppleCard>

            {/* 4. Top Return Customers and Visitors */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 w-full items-start">
              {scope?.by !== 'customer' && s.customers.length > 0 && (
                <AppleCard title="مشتریان با بیشترین برگشتی" subtitle="۱۵ مشتری برتر بر پایه مبلغ برگشتی">
                  <Table name="برگشتی-مشتریان" rows={s.customers} rowClassName={(r) => podiumClass(s.customers.indexOf(r))} onRow={openCustomer ? (x) => x.code && openCustomer(x.code) : undefined}
                    columns={aggCols({ label: 'مشتری', render: (x) => `${x.code} · ${x.name ?? ''}`, value: (x) => `${x.code} ${x.name ?? ''}` })} />
                </AppleCard>
              )}
              {scope?.by !== 'visitor' && s.visitors.length > 0 && (
                <AppleCard title="ویزیتورهای دارای برگشتی" subtitle="۱۵ ویزیتور برتر بر پایه مبلغ برگشتی">
                  <Table name="برگشتی-ویزیتورها" rows={s.visitors} rowClassName={(r) => podiumClass(s.visitors.indexOf(r))} columns={aggCols({ label: 'ویزیتور', render: (x) => x.visitor, value: (x) => String(x.visitor) })} />
                </AppleCard>
              )}
            </div>
          </>
        )
      })()}

      {/* 5. Detailed Orders Table */}
      <AppleCard title="فهرست حواله‌های برگشتی" subtitle="جدیدترین حواله‌ها اول">
        <ReturnsTable
          key={JSON.stringify(q)}
          q={q}
          openCustomer={openCustomer}
          columns={orderCols([customerCol, { label: 'ویزیتور', render: (x) => x.visitor ?? '—', value: (x) => String(x.visitor ?? '') }])}
        />
      </AppleCard>
    </div>
  )
}

/* کارت برگشتی در پروفایل مشتری و ویزیتور؛ data همان فیلد dispatch_returns پاسخ API است. */
export function ReturnsProfileCard({ data, onOpen, entity }) {
  const { isDark } = useAppearance()
  const title = 'برگشتی حواله پخش'
  const activeReason = new URLSearchParams(location.hash.split('?')[1] || '').get('reason') || ''
  if (!data?.available) {
    return (
      <AppleCard title={title}>
        <div className="text-center py-8 text-xs text-[var(--text-muted)]" role="status">داده برگشتی حواله هنوز بارگذاری نشده است.</div>
      </AppleCard>
    )
  }
  const t = data.total
  const ambiguous = data.ambiguous_names ?? []
  return (
    <AppleCard
      title={title}
      subtitle={activeReason ? `فیلتر علت: ${activeReason} · مستقل از ردیف‌های مرجوعی فروش (SR)` : `مستقل از ردیف‌های مرجوعی فروش (SR)`}
      action={
        onOpen && (
          <button
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#0A84FF] hover:bg-[#0A84FF]/90 text-white shadow-[0_2px_10px_rgba(10,132,255,0.3)] transition-all cursor-pointer"
            type="button"
            onClick={onOpen}
          >
            <ExternalLink size={13} />
            <span>مشاهده در گزارش برگشتی</span>
          </button>
        )
      }
    >
      {data.note && <Note>{data.note}</Note>}
      {ambiguous.length > 0 && <Note tone="err">نام‌های مشترک بین چند کد ویزیتور در مجموع نیامده‌اند: {ambiguous.join('، ')}</Note>}
      {!t.orders ? <div className="text-center py-8 text-xs text-[var(--text-muted)]" role="status">برای این {entity} حواله‌ای ثبت نشده است.</div> : (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
            <div className="glass-inset p-3.5 rounded-2xl">
              <div className="text-[11px] text-[var(--text-secondary)]">تعداد حواله</div>
              <div className="text-lg font-bold tabular-nums text-[var(--text-primary)] mt-1">{fa(t.orders)}</div>
            </div>
            <div className="p-3.5 rounded-2xl border bg-[#FF453A]/10 border-[#FF453A]/20">
              <div className="text-[11px] text-[#FF453A]">حواله برگشتی</div>
              <div className="text-lg font-bold tabular-nums text-[#FF453A] mt-1">{fa(t.returned_orders)}</div>
            </div>
            <div className="p-3.5 rounded-2xl border bg-[#FF9F0A]/10 border-[#FF9F0A]/20">
              <div className="text-[11px] text-[#FF9F0A]">مبلغ برگشتی</div>
              <div className="text-lg font-bold tabular-nums text-[#FF9F0A] mt-1">{rial(t.return_rial)}</div>
            </div>
            <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-[#30D158]/10 border-[#30D158]/20' : 'bg-[#16A34A]/10 border-[#16A34A]/20'}`}>
              <div className={`text-[11px] ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>درصد برگشتی</div>
              <div className={`text-lg font-bold tabular-nums mt-1 ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>{pct(t.return_percent, 2)}</div>
            </div>
          </div>
          {data.reasons?.length > 0 && (
            <Table name="برگشتی-علت‌ها" rows={data.reasons} columns={[
              { label: 'علت برگشت', render: (r) => r.reason, value: (r) => String(r.reason) },
              { label: 'تعداد حواله', render: (r) => <span className="tabular-nums">{fa(r.orders)}</span>, value: (r) => r.orders },
              { label: 'مبلغ برگشتی (ریال)', render: (r) => <span className="font-bold tabular-nums text-[#FF453A]">{rial(r.return_rial)}</span>, value: (r) => r.return_rial },
            ]} />
          )}
          {data.recent?.length > 0 && (
            <div className="pt-2">
              <h3 className="text-xs font-bold text-[var(--text-primary)] mb-2">آخرین حواله‌های برگشتی</h3>
              <Table name="برگشتی-اخیر" rows={data.recent} columns={orderCols()} />
            </div>
          )}
        </div>
      )}
    </AppleCard>
  )
}
