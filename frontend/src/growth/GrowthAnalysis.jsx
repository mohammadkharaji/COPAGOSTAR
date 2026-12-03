import { useMemo, useState } from 'react'
import {
  BarChart,
  Bar,
  ResponsiveContainer,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts'
import { motion, AnimatePresence } from 'motion/react'
import {
  CircleDollarSign,
  TrendingUp,
  TrendingDown,
  RotateCcw,
  Calendar,
  FileText,
  Users,
  ArrowUpRight,
  ArrowDownRight,
  Sparkles,
  Clock,
  CheckCircle2,
  AlertCircle,
  Percent,
  Package,
} from 'lucide-react'
import { useApi } from '../api'
import { useAppearance } from '../AppearanceContext'
import { Status, pct, rial } from '../ui'
import { fa, billions1 } from '../format'

const GROWTH_PERIODS = [
  { id: 'month', label: 'ماهانه (MoM)' },
  { id: 'season', label: 'فصلی (QoQ)' },
  { id: 'half', label: '۶ماهه (نیم‌سال)' },
]

/**
 * Custom Glassmorphic Dark/Light Growth Tooltip
 */
function GrowthChartTooltip({ active, payload, label, isDark, chartMetric = 'sales' }) {
  if (!active || !payload?.length) return null

  const row = payload[0]?.payload
  if (!row) return null

  const current = row.currentRaw || 0
  const previous = row.prevRaw || 0
  const delta = current - previous
  const growth = previous > 0 ? ((delta / previous) * 100) : null
  const curCartons = row.currentCartons || 0
  const prevCartons = row.previousCartons || 0
  const deltaCartons = curCartons - prevCartons
  const growthCartons = prevCartons > 0 ? ((deltaCartons / prevCartons) * 100) : null

  return (
    <div
      dir="rtl"
      className="glass-tooltip rounded-2xl p-3.5 text-right min-w-[220px] transition-all"
    >
      <div className={`flex items-center justify-between pb-2 mb-2 border-b text-xs font-bold ${
        isDark ? 'border-white/[0.08] text-slate-200' : 'border-slate-200/70 text-slate-800'
      }`}>
        <span className="flex items-center gap-1.5">
          <Calendar size={13} className="text-[#0A84FF]" />
          <span>{label}</span>
        </span>
        <span className="text-[10px] font-mono tabular-nums px-2 py-0.5 rounded-full glass-pill text-[var(--text-secondary)]">
          {row.range || ''}
        </span>
      </div>

      <div className="space-y-2 text-xs">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
            <span className="w-2 h-2 rounded-full bg-[#0A84FF] shrink-0" />
            <span>فروش این دوره:</span>
          </span>
          <b className={`font-sans font-bold tabular-nums ${isDark ? 'text-sky-400' : 'text-[#0A84FF]'}`}>
            {fa(current)} <span className="text-[10px] font-normal text-[var(--text-muted)]">ریال</span>
          </b>
        </div>

        {previous > 0 && (
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
              <span className="w-2 h-2 rounded-full bg-slate-400 shrink-0" />
              <span>دوره مقایسه ({row.compareLabel}):</span>
            </span>
            <b className="font-sans font-bold tabular-nums text-[var(--text-primary)]">
              {fa(previous)} <span className="text-[10px] font-normal text-[var(--text-muted)]">ریال</span>
            </b>
          </div>
        )}

        {growth != null && (
          <div className={`flex items-center justify-between gap-3 pt-1.5 border-t text-[11px] ${
            isDark ? 'border-white/[0.06]' : 'border-slate-200/60'
          }`}>
            <span className="text-[var(--text-secondary)]">تغییر و رشد ریالی:</span>
            <span className={`font-sans font-bold tabular-nums flex items-center gap-0.5 ${
              growth >= 0
                ? isDark ? 'text-[#30D158]' : 'text-[#16A34A]'
                : 'text-[#FF453A]'
            }`}>
              {growth >= 0 ? '+' : ''}{pct(growth / 100, 1)}
              <span className="text-[10px] font-normal text-[var(--text-muted)]">
                ({delta >= 0 ? '+' : ''}{billions1(delta)} م. ریال)
              </span>
            </span>
          </div>
        )}

        <div className={`flex items-center justify-between gap-3 pt-1.5 border-t ${
          isDark ? 'border-white/[0.06]' : 'border-slate-200/60'
        }`}>
          <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
            <span className="w-2 h-2 rounded-full bg-[#BF5AF2] shrink-0" />
            <span>تعداد کالای این دوره:</span>
          </span>
          <b className={`font-sans font-bold tabular-nums ${isDark ? 'text-purple-400' : 'text-purple-700'}`}>
            {fa(curCartons)} <span className="text-[10px] font-normal text-[var(--text-muted)]">قلم کالا</span>
          </b>
        </div>
        {prevCartons > 0 && (
          <div className="flex items-center justify-between gap-3">
            <span className="text-[var(--text-secondary)]">تعداد کالای دوره قبل:</span>
            <span className="font-sans font-semibold tabular-nums text-[var(--text-primary)]">
              {fa(prevCartons)} قلم کالا
              {growthCartons != null && (
                <span className={`mr-1.5 font-bold ${growthCartons >= 0 ? (isDark ? 'text-purple-400' : 'text-purple-700') : 'text-[#FF453A]'}`}>
                  ({growthCartons >= 0 ? '+' : ''}{pct(growthCartons / 100, 1)})
                </span>
              )}
            </span>
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * ─────────────────────────────────────────────────────────────
 * GrowthPage (آنالیز رشد و افت فروش) - Executive Dark Bento Theme
 * ─────────────────────────────────────────────────────────────
 */
export default function GrowthPage({ p, branch = '', branches = [], onBranchChange }) {
  const { isDark } = useAppearance()
  const [kind, setKind] = useState('month')
  const [chartMetric, setChartMetric] = useState('sales')
  const r = useApi('/growth', { ...p, kind })

  return (
    <div className="w-full max-w-[1600px] mx-auto space-y-5 sm:space-y-6">
      <Status state={r}>{(j) => {
        const periods = j.periods ?? []
        const last = periods[periods.length - 1]

        const chartData = periods.map((x) => ({
          label: x.label,
          range: `${x.start} تا ${x.end}`,
          current: Number(((x.sales_rial || 0) / 1e9).toFixed(2)),
          currentRaw: x.sales_rial || 0,
          previous: x.compare ? Number(((x.compare.sales_rial || 0) / 1e9).toFixed(2)) : null,
          prevRaw: x.compare ? (x.compare.sales_rial || 0) : 0,
          currentCartons: Math.round(x.sum_qty || 0),
          previousCartons: x.compare ? Math.round(x.compare.sum_qty || 0) : null,
          compareLabel: x.compare?.label ?? 'دوره قبل',
          growth: x.compare?.growth?.sales_rial ?? null,
          growthCartons: x.compare?.growth?.sum_qty ?? null,
        }))

        const latestGrowth = last?.compare?.growth?.sales_rial
        const latestDelta = last?.compare?.delta?.sales_rial
        const latestCartonGrowth = last?.compare?.growth?.sum_qty
        const latestCartonDelta = last?.compare?.delta?.sum_qty

        return (
          <>
            {/* ── 1. Top Segmented Period Control Bar ── */}
            <div className="glass-surface rounded-3xl p-3 sm:px-6 sm:py-4 flex items-center justify-between gap-4 flex-wrap transition-colors">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-xs font-bold text-[var(--text-secondary)]">
                  بازه زمانی مقایسه:
                </span>
                <div className="glass-inset flex items-center gap-1 p-1 rounded-full">
                  {GROWTH_PERIODS.map((item) => {
                    const active = kind === item.id
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setKind(item.id)}
                        className={`relative px-4 py-1.5 rounded-full text-xs font-bold transition-all select-none cursor-pointer ${
                          active
                            ? 'text-white'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="growthPeriodTab"
                            className="absolute inset-0 rounded-full bg-[#0A84FF] shadow-[0_4px_14px_rgba(10,132,255,0.3)]"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          />
                        )}
                        <span className="relative z-10">{item.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {j.last_date && (
                <div className="flex items-center gap-2 flex-wrap">
                  {onBranchChange && branches.length > 0 && (
                    <select
                      aria-label="فیلتر شعبه"
                      value={branch || ''}
                      onChange={(e) => onBranchChange(e.target.value)}
                      className={`text-xs font-semibold px-3.5 py-1.5 rounded-full glass-pill outline-none cursor-pointer transition-all ${
                        branch
                          ? (isDark ? 'border-[#0A84FF]/40 text-sky-300' : 'border-[#0A84FF]/40 text-[#0A84FF]')
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      <option value="" className={isDark ? 'bg-slate-900 text-slate-200' : 'bg-white text-slate-800'}>همه شعب</option>
                      {branches.map((b) => (
                        <option key={b} value={b} className={isDark ? 'bg-slate-900 text-slate-200' : 'bg-white text-slate-800'}>{b}</option>
                      ))}
                    </select>
                  )}
                  <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border tabular-nums ${
                    isDark
                      ? 'bg-[#30D158]/15 border-[#30D158]/30 text-[#30D158]'
                      : 'bg-[#16A34A]/10 border-[#16A34A]/25 text-[#16A34A]'
                  }`}>
                    <span className="w-2 h-2 rounded-full bg-current animate-pulse" />
                    <span>داده تا {j.last_date}</span>
                  </span>
                </div>
              )}
            </div>

            {!periods.length ? (
              <div className="glass-surface rounded-3xl p-12 text-center text-xs text-[var(--text-muted)]">
                دوره‌ای برای مقایسه با فیلترهای انتخابی یافت نشد.
              </div>
            ) : (
              <>
                {/* ── 2. Top 5-Card Bento KPI Strip ── */}
                {last && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 sm:gap-5 w-full">
                    {/* Card 1: Current Period Sales */}
                    <div className="glass-surface rounded-3xl p-5 flex flex-col justify-between transition-all">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-[var(--text-secondary)]">
                          فروش دوره جاری ({last.label})
                        </span>
                        <span className={`w-10 h-10 rounded-2xl glass-inset flex items-center justify-center ${
                          isDark ? 'text-sky-400' : 'text-[#0A84FF]'
                        }`}>
                          <CircleDollarSign size={18} />
                        </span>
                      </div>
                      <div className="my-2.5">
                        <div className="text-2xl font-bold tabular-nums font-sans tracking-tight truncate text-[var(--text-primary)]">
                          {billions1(last.sales_rial)} <span className={`text-xs font-bold ${isDark ? 'text-sky-400' : 'text-[#0A84FF]'}`}>م. ریال</span>
                        </div>
                        <div className="text-[11px] font-mono font-medium tabular-nums mt-1 truncate text-[var(--text-muted)]">
                          {fa(last.sales_rial)} ریال
                        </div>
                      </div>
                      <div className={`flex items-center gap-1.5 text-[11px] font-semibold pt-2.5 border-t ${
                        isDark ? 'border-white/[0.06] text-[#30D158]' : 'border-slate-200/60 text-[#16A34A]'
                      }`}>
                        <CheckCircle2 size={13} />
                        <span>وضعیت: {last.complete ? 'دوره کامل' : 'در جریان (تا امروز)'}</span>
                      </div>
                    </div>

                    {/* Card 2: Previous Compare Period */}
                    <div className="glass-surface rounded-3xl p-5 flex flex-col justify-between transition-all">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-[var(--text-secondary)]">
                          فروش دوره مبنا ({last.compare?.label ?? '—'})
                        </span>
                        <span className="w-10 h-10 rounded-2xl glass-inset flex items-center justify-center text-[var(--text-secondary)]">
                          <RotateCcw size={18} />
                        </span>
                      </div>
                      <div className="my-2.5">
                        <div className="text-2xl font-bold tabular-nums font-sans tracking-tight truncate text-[var(--text-primary)]">
                          {last.compare ? billions1(last.compare.sales_rial) : '—'} <span className="text-xs font-bold text-[var(--text-muted)]">م. ریال</span>
                        </div>
                        <div className="text-[11px] font-mono font-medium tabular-nums mt-1 truncate text-[var(--text-muted)]">
                          {last.compare ? `${fa(last.compare.sales_rial)} ریال` : 'بدون مبنا'}
                        </div>
                      </div>
                      <div className={`flex items-center gap-1.5 text-[11px] font-semibold pt-2.5 border-t tabular-nums text-[var(--text-secondary)] ${
                        isDark ? 'border-white/[0.06]' : 'border-slate-200/60'
                      }`}>
                        <Calendar size={13} />
                        <span>{last.compare ? `${fa(last.compare.sales_days)} روز دارای فروش` : '—'}</span>
                      </div>
                    </div>

                    {/* Card 3: Growth Percentage & Delta */}
                    <div className="glass-surface rounded-3xl p-5 flex flex-col justify-between transition-all">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-[var(--text-secondary)]">نرخ رشد فروش</span>
                        <span className={`w-10 h-10 rounded-2xl glass-inset flex items-center justify-center ${
                          (latestGrowth ?? 0) >= 0
                            ? isDark ? 'text-[#30D158]' : 'text-[#16A34A]'
                            : 'text-[#FF453A]'
                        }`}>
                          {(latestGrowth ?? 0) >= 0 ? <TrendingUp size={18} /> : <TrendingDown size={18} />}
                        </span>
                      </div>
                      <div className="my-2.5">
                        <div className={`text-2xl font-bold tabular-nums font-sans tracking-tight ${
                          (latestGrowth ?? 0) >= 0
                            ? isDark ? 'text-[#30D158]' : 'text-[#16A34A]'
                            : 'text-[#FF453A]'
                        }`}>
                          {latestGrowth != null ? `${latestGrowth >= 0 ? '+' : ''}${pct(latestGrowth, 1)}` : '—'}
                        </div>
                        <div className={`text-[11px] font-bold tabular-nums font-sans mt-1 truncate ${
                          (latestDelta ?? 0) >= 0 ? (isDark ? 'text-[#30D158]' : 'text-[#16A34A]') : 'text-[#FF453A]'
                        }`}>
                          {latestDelta != null ? `${latestDelta >= 0 ? '+' : ''}${billions1(latestDelta)} میلیارد ریال تغییر` : '—'}
                        </div>
                      </div>
                      <div className={`flex items-center gap-1.5 text-[11px] font-semibold pt-2.5 border-t ${
                        isDark ? 'border-white/[0.06]' : 'border-slate-200/60'
                      } ${(latestGrowth ?? 0) >= 0 ? (isDark ? 'text-[#30D158]' : 'text-[#16A34A]') : 'text-[#FF453A]'}`}>
                        {(latestGrowth ?? 0) >= 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
                        <span>{(latestGrowth ?? 0) >= 0 ? 'روند افزایشی مثبت' : 'افت فروش نسبت به دوره قبل'}</span>
                      </div>
                    </div>

                    {/* Card 4: Invoices and Customers Count */}
                    <div className="glass-surface rounded-3xl p-5 flex flex-col justify-between transition-all">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-[var(--text-secondary)]">فاکتور و پوشش خریداران</span>
                        <span className={`w-10 h-10 rounded-2xl glass-inset flex items-center justify-center ${
                          isDark ? 'text-[#FF9F0A]' : 'text-amber-600'
                        }`}>
                          <FileText size={18} />
                        </span>
                      </div>
                      <div className="my-2.5">
                        <div className="text-2xl font-bold tabular-nums font-sans tracking-tight text-[var(--text-primary)]">
                          {fa(last.invoice_count)} <span className="text-xs font-bold text-[var(--text-muted)]">فقره فاکتور</span>
                        </div>
                        <div className="text-[11px] font-medium mt-1 tabular-nums text-[var(--text-secondary)]">
                          {fa(last.active_customers)} مشتری فعال یکتا
                        </div>
                      </div>
                      <div className={`flex items-center gap-1.5 text-[11px] font-semibold pt-2.5 border-t tabular-nums ${
                        isDark ? 'border-white/[0.06] text-[#FF9F0A]' : 'border-slate-200/60 text-amber-600'
                      }`}>
                        <Users size={13} />
                        <span>سرانه: {last.active_customers > 0 ? fa(Math.round(last.invoice_count / last.active_customers * 10) / 10) : '—'} فاکتور/مشتری</span>
                      </div>
                    </div>

                    {/* Card 5: Carton Count & Growth */}
                    <div className="glass-surface rounded-3xl p-5 flex flex-col justify-between transition-all">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-[var(--text-secondary)]">تعداد قلم کالای دوره جاری</span>
                        <span className={`w-10 h-10 rounded-2xl glass-inset flex items-center justify-center ${
                          isDark ? 'text-purple-400' : 'text-[#BF5AF2]'
                        }`}>
                          <Package size={18} />
                        </span>
                      </div>
                      <div className="my-2.5">
                        <div className={`text-2xl font-bold tabular-nums font-sans tracking-tight ${
                          isDark ? 'text-purple-300' : 'text-purple-700'
                        }`}>
                          {fa(Math.round(last.sum_qty || 0))} <span className="text-xs font-bold text-[var(--text-muted)]">قلم کالا</span>
                        </div>
                        <div className={`text-[11px] font-bold tabular-nums font-sans mt-1 truncate ${
                          (latestCartonGrowth ?? 0) >= 0 ? (isDark ? 'text-[#30D158]' : 'text-[#16A34A]') : 'text-[#FF453A]'
                        }`}>
                          {latestCartonGrowth != null
                            ? `${latestCartonGrowth >= 0 ? '+' : ''}${pct(latestCartonGrowth, 1)} (${latestCartonDelta >= 0 ? '+' : ''}${fa(Math.round(latestCartonDelta || 0))} قلم کالا)`
                            : 'بدون دوره مبنا'}
                        </div>
                      </div>
                      <div className={`flex items-center gap-1.5 text-[11px] font-semibold pt-2.5 border-t tabular-nums ${
                        isDark ? 'border-white/[0.06] text-purple-400' : 'border-slate-200/60 text-purple-700'
                      }`}>
                        <Package size={13} />
                        <span>مبنا: {last.compare ? `${fa(Math.round(last.compare.sum_qty || 0))} قلم کالا` : '—'}</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* ── 3. Growth Trend Comparison Glow Bar Chart ── */}
                <div className="glass-surface rounded-3xl p-5 sm:p-7 flex flex-col justify-between transition-colors">
                  <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded-full ${
                          chartMetric === 'cartons'
                            ? `bg-[#BF5AF2] ${isDark ? 'shadow-[0_0_10px_#BF5AF2]' : ''}`
                            : `bg-[#0A84FF] ${isDark ? 'shadow-[0_0_10px_#0A84FF]' : ''}`
                        }`} />
                        <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
                          {chartMetric === 'cartons'
                            ? `نمودار مقایسه تعداد کالا دوره‌ها (${GROWTH_PERIODS.find((x) => x.id === kind)?.label})`
                            : `نمودار مقایسه فروش دوره‌ها (${GROWTH_PERIODS.find((x) => x.id === kind)?.label})`}
                        </h2>
                      </div>
                      <p className="text-xs mt-1 text-[var(--text-secondary)]">
                        {chartMetric === 'cartons'
                          ? 'مقایسه تعداد کالای هر دوره در برابر دورهٔ متناظر قبل'
                          : 'مقایسه فروش عادی هر دوره در برابر دورهٔ متناظر قبل · ارقام به میلیارد ریال'}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 flex-wrap">
                      <div className="glass-inset flex items-center gap-1 p-1 rounded-full">
                        <button
                          type="button"
                          onClick={() => setChartMetric('sales')}
                          className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                            chartMetric === 'sales'
                              ? 'bg-[#0A84FF] text-white shadow-[0_4px_12px_rgba(10,132,255,0.3)]'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          فروش ریالی
                        </button>
                        <button
                          type="button"
                          onClick={() => setChartMetric('cartons')}
                          className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                            chartMetric === 'cartons'
                              ? 'bg-[#BF5AF2] text-white shadow-[0_4px_12px_rgba(191,90,242,0.3)]'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          تعداد قلم کالا
                        </button>
                      </div>

                      <div className="flex items-center gap-4 text-xs font-semibold">
                        <span className={`flex items-center gap-1.5 ${chartMetric === 'cartons' ? (isDark ? 'text-purple-400' : 'text-purple-700') : (isDark ? 'text-sky-400' : 'text-[#0A84FF]')}`}>
                          <span className={`w-2.5 h-2.5 rounded-full ${chartMetric === 'cartons' ? 'bg-[#BF5AF2]' : 'bg-[#0A84FF]'}`} />
                          <span>این دوره</span>
                        </span>
                        <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                          <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
                          <span>دورهٔ قبل</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="h-72 sm:h-80 w-full mt-2" dir="ltr">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={chartData} margin={{ top: 12, right: 12, left: 0, bottom: 0 }} barGap={6}>
                        <defs>
                          <linearGradient id="emeraldGrowthCurrent" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#0A84FF" stopOpacity={0.95} />
                            <stop offset="100%" stopColor="#0A84FF" stopOpacity={0.45} />
                          </linearGradient>
                          <linearGradient id="violetGrowthCurrent" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#BF5AF2" stopOpacity={0.95} />
                            <stop offset="100%" stopColor="#BF5AF2" stopOpacity={0.45} />
                          </linearGradient>
                          <linearGradient id="slateGrowthPrev" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#94A3B8" stopOpacity={0.7} />
                            <stop offset="100%" stopColor="#64748B" stopOpacity={0.35} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid
                          vertical={false}
                          stroke="rgba(148, 163, 184, 0.12)"
                          strokeDasharray="3 3"
                        />
                        <XAxis
                          dataKey="label"
                          reversed
                          tickLine={false}
                          axisLine={false}
                          tick={{ fill: isDark ? '#94A3B8' : '#475569', fontSize: 12, fontFamily: 'Vazirmatn' }}
                        />
                        <YAxis
                          orientation="right"
                          tickFormatter={(v) => fa(v)}
                          tickLine={false}
                          axisLine={false}
                          width={58}
                          tick={{ fill: isDark ? '#94A3B8' : '#475569', fontSize: 11, fontFamily: 'Vazirmatn' }}
                        />
                        <Tooltip
                          content={<GrowthChartTooltip isDark={isDark} chartMetric={chartMetric} />}
                          cursor={{ fill: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(15,23,42,0.03)', radius: 8 }}
                        />
                        <Bar
                          dataKey={chartMetric === 'cartons' ? 'currentCartons' : 'current'}
                          name="این دوره"
                          fill={chartMetric === 'cartons' ? 'url(#violetGrowthCurrent)' : 'url(#emeraldGrowthCurrent)'}
                          radius={[8, 8, 2, 2]}
                          maxBarSize={32}
                        />
                        <Bar
                          dataKey={chartMetric === 'cartons' ? 'previousCartons' : 'previous'}
                          name="دورهٔ قبل"
                          fill="url(#slateGrowthPrev)"
                          radius={[8, 8, 2, 2]}
                          maxBarSize={32}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* ── 4. Detailed Growth Matrix Table ── */}
                <div className="glass-surface rounded-3xl p-5 sm:p-7 overflow-hidden transition-colors">
                  <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                    <div>
                      <h3 className="text-base font-bold text-[var(--text-primary)]">
                        ماتریس تفصیلی رشد و افت دوره‌ها
                      </h3>
                      <p className="text-xs mt-0.5 text-[var(--text-secondary)]">
                        دوره‌های ناقص بر اساس روزهای کاری معادل با هم‌بازهٔ قبلی مقایسه می‌شوند
                      </p>
                    </div>
                    <span className={`px-3 py-1 rounded-full text-xs font-bold border tabular-nums ${
                      isDark
                        ? 'bg-[#0A84FF]/15 border-[#0A84FF]/30 text-sky-300'
                        : 'bg-[#0A84FF]/10 border-[#0A84FF]/25 text-[#0A84FF]'
                    }`}>
                      {fa(periods.length)} دوره ثبت‌شده
                    </span>
                  </div>

                  <div className="w-full overflow-x-auto exec-hover-scrollbar">
                    <table className="w-full text-right text-xs">
                      <thead>
                        <tr className={`border-b ${isDark ? 'border-white/[0.08] text-slate-400' : 'border-slate-200/60 text-slate-500'}`}>
                          <th className="py-3.5 px-4 font-bold">دوره</th>
                          <th className="py-3.5 px-4 font-bold">بازه زمانی</th>
                          <th className="py-3.5 px-4 font-bold">وضعیت</th>
                          <th className="py-3.5 px-4 font-bold">فروش عادی (ریال)</th>
                          <th className="py-3.5 px-4 font-bold">ریال خالص</th>
                          <th className="py-3.5 px-4 font-bold">تعداد قلم کالا</th>
                          <th className="py-3.5 px-4 font-bold">رشد تعداد کالا</th>
                          <th className="py-3.5 px-4 font-bold">تعداد فاکتور</th>
                          <th className="py-3.5 px-4 font-bold">مشتری فعال</th>
                          <th className="py-3.5 px-4 font-bold">دوره مبنا</th>
                          <th className="py-3.5 px-4 font-bold">نرخ رشد</th>
                          <th className="py-3.5 px-4 font-bold">تغییر ریالی</th>
                        </tr>
                      </thead>
                      <tbody className={`divide-y ${isDark ? 'divide-white/[0.05]' : 'divide-slate-200/40'}`}>
                        {periods.map((x) => {
                          const g = x.compare?.growth?.sales_rial
                          const delta = x.compare?.delta?.sales_rial
                          const gc = x.compare?.growth?.sum_qty

                          return (
                            <tr
                              key={x.key}
                              className={`transition-colors ${
                                isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-white/60'
                              }`}
                            >
                              <td className="py-3.5 px-4 font-bold">
                                {x.label}
                              </td>
                              <td className="py-3.5 px-4 font-mono tabular-nums text-[11px] text-[var(--text-secondary)]">
                                {x.start} تا {x.end}
                              </td>
                              <td className="py-3.5 px-4">
                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                  x.complete
                                    ? isDark ? 'bg-[#30D158]/15 text-[#30D158]' : 'bg-[#16A34A]/10 text-[#16A34A]'
                                    : x.full_coverage
                                    ? 'bg-[#FF9F0A]/15 text-[#FF9F0A]'
                                    : 'glass-pill text-[var(--text-muted)]'
                                }`}>
                                  {x.complete ? 'کامل' : x.full_coverage ? 'ناقص' : 'پوشش ناقص'}
                                </span>
                              </td>
                              <td className={`py-3.5 px-4 font-sans font-bold tabular-nums ${isDark ? 'text-sky-400' : 'text-[#0A84FF]'}`}>
                                {fa(x.sales_rial)}
                              </td>
                              <td className="py-3.5 px-4 font-sans font-medium tabular-nums text-[var(--text-primary)]">
                                {fa(x.net_rial)}
                              </td>
                              <td className={`py-3.5 px-4 font-sans font-bold tabular-nums ${isDark ? 'text-purple-400' : 'text-purple-700'}`}>
                                {fa(Math.round(x.sum_qty || 0))}
                              </td>
                              <td className="py-3.5 px-4 font-sans tabular-nums">
                                {gc != null ? (
                                  <span className={`inline-flex items-center gap-0.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                    gc >= 0
                                      ? 'bg-[#BF5AF2]/15 text-[#BF5AF2]'
                                      : 'bg-[#FF453A]/15 text-[#FF453A]'
                                  }`}>
                                    {gc >= 0 ? '+' : ''}{pct(gc, 1)}
                                  </span>
                                ) : (
                                  <span className="text-[var(--text-muted)]">—</span>
                                )}
                              </td>
                              <td className={`py-3.5 px-4 font-sans font-bold tabular-nums ${isDark ? 'text-[#FF9F0A]' : 'text-amber-600'}`}>
                                {fa(x.invoice_count)}
                              </td>
                              <td className={`py-3.5 px-4 font-sans font-bold tabular-nums ${isDark ? 'text-sky-400' : 'text-[#0A84FF]'}`}>
                                {fa(x.active_customers)}
                              </td>
                              <td className="py-3.5 px-4 text-[11px] text-[var(--text-secondary)]">
                                {x.compare ? x.compare.label : '—'}
                              </td>
                              <td className="py-3.5 px-4 font-sans tabular-nums">
                                {g != null ? (
                                  <span className={`inline-flex items-center gap-0.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                    g >= 0
                                      ? isDark ? 'bg-[#30D158]/15 text-[#30D158]' : 'bg-[#16A34A]/10 text-[#16A34A]'
                                      : 'bg-[#FF453A]/15 text-[#FF453A]'
                                  }`}>
                                    {g >= 0 ? '+' : ''}{pct(g, 1)}
                                  </span>
                                ) : (
                                  <span className="text-[var(--text-muted)]">—</span>
                                )}
                              </td>
                              <td className="py-3.5 px-4 font-sans font-bold tabular-nums" dir="ltr">
                                {delta != null ? (
                                  <span className={delta >= 0 ? (isDark ? 'text-[#30D158]' : 'text-[#16A34A]') : 'text-[#FF453A]'}>
                                    {delta >= 0 ? '+' : ''}{billions1(delta)} م. ریال
                                  </span>
                                ) : (
                                  <span className="text-[var(--text-muted)]">—</span>
                                )}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* ── 5. Bottom Glass Callout ── */}
                {last?.compare && (
                  <div className={`glass-surface rounded-2xl p-4 text-xs flex items-center justify-between flex-wrap gap-3 ${
                    (latestGrowth ?? 0) >= 0
                      ? isDark
                        ? 'border-[#30D158]/25 text-emerald-200'
                        : 'border-[#16A34A]/25 text-emerald-950'
                      : isDark
                      ? 'border-[#FF453A]/25 text-rose-200'
                      : 'border-[#FF453A]/25 text-rose-950'
                  }`}>
                    <div className="flex items-center gap-2">
                      <Sparkles size={16} className={(latestGrowth ?? 0) >= 0 ? (isDark ? 'text-[#30D158]' : 'text-[#16A34A]') : 'text-[#FF453A]'} />
                      <span>
                        جمع‌بندی تحلیلی: آخرین دوره (<b>{last.label}</b>) به مبلغ <b className="tabular-nums">{billions1(last.sales_rial)} میلیارد ریال</b> در مقایسه با دوره مبنا (<b>{last.compare.label}</b> با <span className="tabular-nums">{fa(last.compare.sales_days)}</span> روز کاری) به تغییر <b className="tabular-nums">{latestGrowth >= 0 ? '+' : ''}{pct(latestGrowth, 1)}</b> دست یافته است.
                      </span>
                    </div>
                    <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                      (latestGrowth ?? 0) >= 0
                        ? isDark ? 'bg-[#30D158]/20 text-[#30D158]' : 'bg-[#16A34A]/15 text-[#16A34A]'
                        : 'bg-[#FF453A]/20 text-[#FF453A]'
                    }`}>
                      {latestGrowth >= 0 ? 'روند صعودی' : 'هشدار کاهش فروش'}
                    </span>
                  </div>
                )}
              </>
            )}
          </>
        )
      }}</Status>
    </div>
  )
}
