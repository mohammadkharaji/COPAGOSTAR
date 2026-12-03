import { useMemo, useState } from 'react'
import {
  BarChart,
  Bar,
  AreaChart,
  Area,
  ResponsiveContainer,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts'
import { motion, AnimatePresence } from 'motion/react'
import {
  CircleDollarSign,
  Calendar,
  TrendingUp,
  Award,
  FileText,
  Users,
  Percent,
  ArrowUpRight,
  BarChart3,
  Sparkles,
  Layers,
  ArrowDownRight,
} from 'lucide-react'
import { useApi } from '../api'
import { useAppearance } from '../AppearanceContext'
import { Status, pct, rial } from '../ui'
import { fa, monthName, monthLabel, billions1 } from '../format'

const PIE_OPTIONS = [
  ['month', 'ماه'],
  ['branch', 'شعبه'],
  ['region', 'منطقه'],
  ['brand', 'برند'],
  ['main_group', 'گروه کالا'],
  ['grade', 'گرید مشتری'],
]

const PALETTE = [
  '#10B981', // emerald
  '#06B6D4', // cyan
  '#3B82F6', // blue
  '#8B5CF6', // purple
  '#EC4899', // pink
  '#F59E0B', // amber
  '#14B8A6', // teal
  '#6366F1', // indigo
  '#64748B', // slate
]

/**
 * Custom Glassmorphic Dark/Light Monthly Chart Tooltip
 */
function MonthlyChartTooltip({ active, payload, label, isDark, chartMetric = 'amount' }) {
  if (!active || !payload?.length) return null

  const row = payload[0]?.payload
  if (!row) return null

  const promoAmount = Math.max(0, (row.sum_rial_vat || 0) - (row.net_rial || 0))
  const promoPct = row.sum_rial_vat > 0 ? (promoAmount / row.sum_rial_vat) : 0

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
          <span>{monthName(label)}</span>
        </span>
        <span className="text-[10px] font-mono tabular-nums px-2 py-0.5 rounded-full glass-pill text-[var(--text-secondary)]">
          {monthLabel(label)}
        </span>
      </div>

      <div className="space-y-2 text-xs">
        {chartMetric === 'qty' && row.sum_qty > 0 && (
          <div className="p-2 rounded-xl mb-1 flex items-center justify-between border border-[#BF5AF2]/25 bg-[#BF5AF2]/10">
            <span className={`flex items-center gap-1.5 font-bold ${isDark ? 'text-purple-300' : 'text-purple-800'}`}>
              <span className="w-2 h-2 rounded-full bg-[#BF5AF2] shrink-0" />
              <span>تعداد کل کالا:</span>
            </span>
            <b className={`font-sans font-black tabular-nums text-sm ${isDark ? 'text-purple-200' : 'text-purple-900'}`}>
              {fa(row.sum_qty)} <span className="text-[10px] font-normal opacity-75">عدد</span>
            </b>
          </div>
        )}

        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
            <span className="w-2 h-2 rounded-full bg-[#0A84FF] shrink-0" />
            <span>فروش ناخالص:</span>
          </span>
          <b className={`font-sans font-bold tabular-nums ${isDark ? 'text-sky-400' : 'text-[#0A84FF]'}`}>
            {fa(row.sum_rial_vat)} <span className="text-[10px] font-normal text-[var(--text-muted)]">ریال</span>
          </b>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
            <span className="w-2 h-2 rounded-full bg-[#30D158] shrink-0" />
            <span>ریال خالص:</span>
          </span>
          <b className={`font-sans font-bold tabular-nums ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>
            {fa(row.net_rial)} <span className="text-[10px] font-normal text-[var(--text-muted)]">ریال</span>
          </b>
        </div>

        {chartMetric !== 'qty' && row.sum_qty > 0 && (
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
              <span className="w-2 h-2 rounded-full bg-[#BF5AF2] shrink-0" />
              <span>تعداد کالا:</span>
            </span>
            <b className={`font-sans font-bold tabular-nums ${isDark ? 'text-purple-400' : 'text-purple-700'}`}>
              {fa(row.sum_qty)} <span className="text-[10px] font-normal text-[var(--text-muted)]">عدد</span>
            </b>
          </div>
        )}

        {promoAmount > 0 && (
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
              <span className="w-2 h-2 rounded-full bg-[#FF453A] shrink-0" />
              <span>مبلغ پروموشن:</span>
            </span>
            <span className="font-sans font-semibold tabular-nums text-[#FF453A]">
              {fa(promoAmount)} ریال ({pct(promoPct)})
            </span>
          </div>
        )}

        {row.invoice_count > 0 && (
          <div className={`flex items-center justify-between gap-3 pt-1.5 border-t text-[11px] text-[var(--text-secondary)] ${
            isDark ? 'border-white/[0.06]' : 'border-slate-200/60'
          }`}>
            <span>تعداد فاکتورها:</span>
            <span className={`font-sans font-semibold tabular-nums ${isDark ? 'text-[#FF9F0A]' : 'text-amber-600'}`}>
              {fa(row.invoice_count)} فاکتور
            </span>
          </div>
        )}

        {row.active_customers > 0 && (
          <div className="flex items-center justify-between gap-3 text-[11px]">
            <span className="text-[var(--text-secondary)]">مشتریان فعال:</span>
            <span className={`font-sans font-semibold tabular-nums ${isDark ? 'text-sky-400' : 'text-[#0A84FF]'}`}>
              {fa(row.active_customers)} خریدار یکتا
            </span>
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * Modern Executive Monthly Share Donut Card
 */
function MonthlyShareDonut({ p, defaultBy = 'month' }) {
  const { isDark } = useAppearance()
  const [by, setBy] = useState(defaultBy)
  const r = useApi('/breakdown', { ...p, by, limit: 40 })

  return (
    <div className="glass-surface rounded-3xl p-5 sm:p-6 flex flex-col justify-between h-full transition-colors">
      <div>
        <div className="flex items-center justify-between mb-3 gap-2">
          <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full bg-[#0A84FF] ${isDark ? 'shadow-[0_0_8px_#0A84FF]' : ''}`} />
            <h2 className="text-base font-bold text-[var(--text-primary)]">سهم از فروش</h2>
          </div>
          <span className="text-[11px] text-[var(--text-muted)]">۸ مورد برتر + سایر</span>
        </div>

        {/* Dimension Selector Pills */}
        <div className="glass-inset flex items-center gap-1 p-1 rounded-2xl overflow-x-auto no-scrollbar mb-3" role="tablist">
          {PIE_OPTIONS.map(([k, label]) => {
            const active = by === k
            return (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setBy(k)}
                className={`relative shrink-0 px-2.5 py-1 rounded-xl text-xs font-semibold transition-all select-none cursor-pointer ${
                  active
                    ? 'text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={`monthlyPieFilter-${defaultBy}`}
                    className="absolute inset-0 rounded-xl bg-[#0A84FF] shadow-[0_4px_14px_rgba(10,132,255,0.3)]"
                    transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                  />
                )}
                <span className="relative z-10">{label}</span>
              </button>
            )
          })}
        </div>

        <Status state={r}>{(rows) => {
          const pos = rows.filter((x) => x.sum_rial_vat > 0).sort((a, b) => b.sum_rial_vat - a.sum_rial_vat)
          const label = (x) => (by === 'month' ? monthName(String(x.key)) : String(x.key))
          const top = pos.slice(0, 8).map((x) => ({ name: label(x), value: x.sum_rial_vat }))
          const rest = pos.slice(8).reduce((s, x) => s + x.sum_rial_vat, 0)
          if (rest > 0) top.push({ name: 'سایر', value: rest })
          const total = top.reduce((s, x) => s + x.value, 0)

          if (!top.length) {
            return (
              <div className={`text-center py-12 text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                داده‌ای برای این فیلترها وجود ندارد.
              </div>
            )
          }

          return (
            <>
              {/* Donut Chart */}
              <div className="relative w-full h-44 my-2">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={top}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius="64%"
                      outerRadius="88%"
                      paddingAngle={3}
                      stroke="none"
                    >
                      {top.map((s, i) => (
                        <Cell key={s.name} fill={PALETTE[i % PALETTE.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(v, n) => [`${fa(v)} ریال (${pct(v / total)})`, n]}
                      contentStyle={{
                        background: isDark ? 'rgba(22, 27, 38, 0.88)' : 'rgba(255, 255, 255, 0.92)',
                        backdropFilter: 'blur(20px)',
                        borderRadius: '16px',
                        border: isDark ? '1px solid rgba(255,255,255,0.12)' : '1px solid rgba(15,23,42,0.08)',
                        color: isDark ? '#F8FAFC' : '#0F172A',
                        fontSize: '12px',
                        direction: 'rtl',
                        fontFamily: 'Vazirmatn, sans-serif',
                        boxShadow: isDark ? '0 16px 36px rgba(0,0,0,0.45)' : '0 12px 28px rgba(15,23,42,0.08)',
                      }}
                      itemStyle={{ color: isDark ? '#F8FAFC' : '#0F172A' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                  <span className={`text-[10px] font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>مجموع سهم</span>
                  <span className={`text-base font-extrabold tabular-nums font-sans mt-0.5 ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                    {fa(Math.round(total / 1e9))}
                  </span>
                  <span className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>میلیارد ریال</span>
                </div>
              </div>

              {/* Breakdown List with Hover Scrollbar */}
              <ul className={`space-y-2 mt-3 pt-3 border-t max-h-44 overflow-y-auto exec-hover-scrollbar w-full px-1 pl-2 ${
                isDark ? 'border-white/[0.06]' : 'border-slate-100'
              }`}>
                {top.map((s, i) => (
                  <li key={s.name} className="flex items-center justify-between gap-2 text-xs w-full px-1">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: PALETTE[i % PALETTE.length] }} />
                      <span className={`text-xs font-medium truncate ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                        {s.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`text-xs font-semibold tabular-nums font-sans ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                        {pct(s.value / total)}
                      </span>
                      <span aria-hidden="true" className={`w-12 h-1.5 rounded-full overflow-hidden shrink-0 ${isDark ? 'bg-white/[0.06]' : 'bg-slate-200'}`}>
                        <span
                          className="block h-full rounded-full"
                          style={{
                            width: `${(s.value / total) * 100}%`,
                            background: PALETTE[i % PALETTE.length],
                          }}
                        />
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )
        }}</Status>
      </div>
    </div>
  )
}

/**
 * ─────────────────────────────────────────────────────────────
 * MonthlyTrendPage (روند ماهانه فروش) - Redesigned Executive Dark Theme
 * ─────────────────────────────────────────────────────────────
 */
export default function MonthlyTrendPage({ p, branch = '', branches = [], onBranchChange }) {
  const { isDark } = useAppearance()
  const m = useApi('/monthly', p)
  const [chartMetric, setChartMetric] = useState('amount') // 'amount' | 'qty'

  return (
    <Status state={m}>{(rows) => {
      const d = rows.map((r) => {
        const gross = Number(((r.sum_rial_vat || 0) / 1e9).toFixed(2))
        const net = Number(((r.net_rial || 0) / 1e9).toFixed(2))
        const promoAmount = Math.max(0, (r.sum_rial_vat || 0) - (r.net_rial || 0))
        const promoGross = Number((promoAmount / 1e9).toFixed(2))
        const invoiceCount = Number(r.invoice_count || 0)
        const activeCust = Number(r.active_customers || 0)
        const aov = invoiceCount > 0 ? Math.round((r.net_rial || r.sum_rial_vat) / invoiceCount) : 0
        const growth = r.invoice_growth != null ? Number(r.invoice_growth) : null
        const sumQty = Number(r.sum_qty || 0)
        const qtyMillion = Number((sumQty / 1e6).toFixed(2))

        return {
          ...r,
          gross,
          net,
          promoGross,
          invoiceCount,
          activeCust,
          aov,
          growth,
          sum_qty: sumQty,
          qtyMillion,
        }
      })

      const totalGross = rows.reduce((s, r) => s + (r.sum_rial_vat || 0), 0)
      const totalNet = rows.reduce((s, r) => s + (r.net_rial || 0), 0)
      const totalInvoices = rows.reduce((s, r) => s + (r.invoice_count || 0), 0)
      const totalQty = rows.reduce((s, r) => s + (r.sum_qty || 0), 0)
      const avgMonthlyQty = rows.length ? Math.round(totalQty / rows.length) : 0
      const totalPromo = Math.max(0, totalGross - totalNet)
      const overallPromoPct = totalGross > 0 ? (totalPromo / totalGross) : 0
      const avgMonthlySales = rows.length ? totalGross / rows.length : 0
      const bestMonth = rows.reduce((a, r) => (r.sum_rial_vat > (a?.sum_rial_vat ?? -Infinity) ? r : a), null)

      return (
        <div className="w-full max-w-[1600px] mx-auto space-y-5 sm:space-y-6">
          {/* ── 1. Top 4-Card Bento KPI Strip ── */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 w-full">
            {/* Card 1: Total Gross Sales */}
            <div className="glass-surface rounded-3xl p-5 sm:p-6 flex flex-col justify-between transition-all">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-[var(--text-secondary)]">مجموع ناخالص دوره</span>
                <span className={`w-10 h-10 rounded-2xl glass-inset flex items-center justify-center ${
                  isDark ? 'text-sky-400' : 'text-[#0A84FF]'
                }`}>
                  <CircleDollarSign size={18} />
                </span>
              </div>
              <div className="my-2.5">
                <div className="text-2xl sm:text-3xl font-bold tabular-nums font-sans tracking-tight truncate text-[var(--text-primary)]">
                  {billions1(totalGross)} <span className={`text-xs font-bold ${isDark ? 'text-sky-400' : 'text-[#0A84FF]'}`}>م. ریال</span>
                </div>
                <div className="text-[11px] font-mono font-medium tabular-nums mt-1 truncate text-[var(--text-muted)]">
                  {fa(totalGross)} ریال
                </div>
              </div>
              <div className={`flex items-center gap-1.5 text-[11px] font-semibold pt-2.5 border-t ${
                isDark ? 'border-white/[0.06] text-sky-400' : 'border-slate-200/60 text-[#0A84FF]'
              }`}>
                <ArrowUpRight size={13} />
                <span>شامل مالیات و عوارض (Rial+Vat)</span>
              </div>
            </div>

            {/* Card 2: Net Sales */}
            <div className="glass-surface rounded-3xl p-5 sm:p-6 flex flex-col justify-between transition-all">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-[var(--text-secondary)]">فروش خالص دوره</span>
                <span className={`w-10 h-10 rounded-2xl glass-inset flex items-center justify-center ${
                  isDark ? 'text-[#30D158]' : 'text-[#16A34A]'
                }`}>
                  <TrendingUp size={18} />
                </span>
              </div>
              <div className="my-2.5">
                <div className="text-2xl sm:text-3xl font-bold tabular-nums font-sans tracking-tight truncate text-[var(--text-primary)]">
                  {billions1(totalNet)} <span className={`text-xs font-bold ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>م. ریال</span>
                </div>
                <div className="text-[11px] font-medium mt-1 tabular-nums text-[var(--text-secondary)]">
                  پروموشن کل: {pct(overallPromoPct)} ({billions1(totalPromo)} م. ریال)
                </div>
              </div>
              <div className={`flex items-center gap-1.5 text-[11px] font-semibold pt-2.5 border-t ${
                isDark ? 'border-white/[0.06] text-[#30D158]' : 'border-slate-200/60 text-[#16A34A]'
              }`}>
                <Percent size={13} />
                <span>خالص پس از کسر پروموشن</span>
              </div>
            </div>

            {/* Card 3: Monthly Run-Rate */}
            <div className="glass-surface rounded-3xl p-5 sm:p-6 flex flex-col justify-between transition-all">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-[var(--text-secondary)]">میانگین فروش ماهانه</span>
                <span className={`w-10 h-10 rounded-2xl glass-inset flex items-center justify-center ${
                  isDark ? 'text-purple-400' : 'text-[#BF5AF2]'
                }`}>
                  <Calendar size={18} />
                </span>
              </div>
              <div className="my-2.5">
                <div className="text-2xl sm:text-3xl font-bold tabular-nums font-sans tracking-tight truncate text-[var(--text-primary)]">
                  {billions1(avgMonthlySales)} <span className={`text-xs font-bold ${isDark ? 'text-purple-400' : 'text-purple-600'}`}>م. ریال</span>
                </div>
                <div className="text-[11px] font-medium mt-1 tabular-nums text-[var(--text-secondary)]">
                  طی {fa(rows.length)} ماه مالی ثبت‌شده
                </div>
              </div>
              <div className={`flex items-center gap-1.5 text-[11px] font-semibold pt-2.5 border-t ${
                isDark ? 'border-white/[0.06] text-purple-400' : 'border-slate-200/60 text-purple-600'
              }`}>
                <BarChart3 size={13} />
                <span>میانگین جریان ماهانه</span>
              </div>
            </div>

            {/* Card 4: Peak Month Record */}
            <div className="glass-surface rounded-3xl p-5 sm:p-6 flex flex-col justify-between transition-all">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-[var(--text-secondary)]">بهترین ماه (رکورد سال)</span>
                <span className={`w-10 h-10 rounded-2xl glass-inset flex items-center justify-center ${
                  isDark ? 'text-[#FF9F0A]' : 'text-amber-600'
                }`}>
                  <Award size={18} />
                </span>
              </div>
              <div className="my-2.5">
                <div className={`text-xl sm:text-2xl font-bold tracking-tight truncate ${
                  isDark ? 'text-[#FF9F0A]' : 'text-amber-600'
                }`}>
                  {bestMonth ? monthName(bestMonth.year_month) : '—'}
                </div>
                <div className="text-xs font-bold tabular-nums font-sans mt-1 truncate text-[var(--text-primary)]">
                  {bestMonth ? `${billions1(bestMonth.sum_rial_vat)} میلیارد ریال` : '—'}
                </div>
              </div>
              <div className={`flex items-center gap-1.5 text-[11px] font-semibold pt-2.5 border-t ${
                isDark ? 'border-white/[0.06] text-[#FF9F0A]' : 'border-slate-200/60 text-amber-600'
              }`}>
                <Sparkles size={13} />
                <span className="tabular-nums">{bestMonth ? `${fa(bestMonth.invoice_count)} فاکتور صادرشده` : '—'}</span>
              </div>
            </div>
          </div>

          {/* ── 2. Middle Row: Monthly Sales Bar Chart (8 Cols) + Share Donut (4 Cols) ── */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch w-full">
            {/* Right Card: Monthly Sales Chart */}
            <div className="lg:col-span-8 glass-surface rounded-3xl p-5 sm:p-7 flex flex-col justify-between transition-colors">
              {/* Header & Controls */}
              <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${
                      chartMetric === 'amount'
                        ? `bg-[#0A84FF] ${isDark ? 'shadow-[0_0_10px_#0A84FF]' : ''}`
                        : `bg-[#BF5AF2] ${isDark ? 'shadow-[0_0_10px_#BF5AF2]' : ''}`
                    }`} />
                    <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
                      {chartMetric === 'amount' ? 'روند ماهانه فروش و مقایسه ناخالص و خالص' : 'روند ماهانه تعداد کالای فروخته‌شده'}
                    </h2>
                  </div>
                  <p className="text-xs mt-1 text-[var(--text-secondary)]">
                    {chartMetric === 'amount'
                      ? 'مبالغ بر حسب میلیارد ریال به تفکیک ماه‌های سال مالی'
                      : 'تعداد کل اقلام (QTY) به تفکیک ماه‌های سال مالی'}
                  </p>
                </div>

                <div className="flex items-center gap-3 flex-wrap">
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
                  {/* View Mode Switcher: Amount vs Qty */}
                  <div className="glass-inset flex items-center gap-1 p-1 rounded-full">
                    <button
                      type="button"
                      onClick={() => setChartMetric('amount')}
                      className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                        chartMetric === 'amount'
                          ? 'bg-[#0A84FF] text-white shadow-[0_4px_12px_rgba(10,132,255,0.3)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      فروش مبلغی
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartMetric('qty')}
                      className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                        chartMetric === 'qty'
                          ? 'bg-[#BF5AF2] text-white shadow-[0_4px_12px_rgba(191,90,242,0.3)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      فروش تعدادی
                    </button>
                  </div>

                  {/* Legend */}
                  {chartMetric === 'amount' ? (
                    <div className="flex items-center gap-3 text-xs font-semibold">
                      <span className={`flex items-center gap-1.5 ${isDark ? 'text-sky-400' : 'text-[#0A84FF]'}`}>
                        <span className="w-2.5 h-2.5 rounded-full bg-[#0A84FF]" />
                        <span>ناخالص (Rial+Vat)</span>
                      </span>
                      <span className={`flex items-center gap-1.5 ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>
                        <span className="w-2.5 h-2.5 rounded-full bg-[#30D158]" />
                        <span>ریال خالص</span>
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 text-xs font-semibold">
                      <span className={`flex items-center gap-1.5 ${isDark ? 'text-purple-400' : 'text-purple-700'}`}>
                        <span className="w-2.5 h-2.5 rounded-full bg-[#BF5AF2]" />
                        <span>تعداد کالا (QTY)</span>
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Bar Chart Container */}
              <div className="h-72 sm:h-80 w-full mt-2" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={d} margin={{ top: 12, right: 12, left: 0, bottom: 0 }} barGap={6}>
                    <defs>
                      <linearGradient id="emeraldMonthlyGross" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0A84FF" stopOpacity={0.95} />
                        <stop offset="100%" stopColor="#0A84FF" stopOpacity={0.45} />
                      </linearGradient>
                      <linearGradient id="tealMonthlyNet" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#30D158" stopOpacity={0.95} />
                        <stop offset="100%" stopColor="#30D158" stopOpacity={0.45} />
                      </linearGradient>
                      <linearGradient id="violetMonthlyQty" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#BF5AF2" stopOpacity={0.95} />
                        <stop offset="100%" stopColor="#BF5AF2" stopOpacity={0.45} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      vertical={false}
                      stroke="rgba(148, 163, 184, 0.12)"
                      strokeDasharray="3 3"
                    />
                    <XAxis
                      dataKey="year_month"
                      reversed
                      tickFormatter={monthName}
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: isDark ? '#94A3B8' : '#475569', fontSize: 12, fontFamily: 'Vazirmatn' }}
                    />
                    <YAxis
                      orientation="right"
                      tickFormatter={(v) => chartMetric === 'qty' ? (v >= 1e6 ? `${fa((v / 1e6).toFixed(1))} م` : v >= 1e3 ? `${fa((v / 1e3).toFixed(0))} ک` : fa(v)) : fa(v)}
                      tickLine={false}
                      axisLine={false}
                      width={chartMetric === 'qty' ? 62 : 52}
                      tick={{ fill: isDark ? '#94A3B8' : '#475569', fontSize: 11, fontFamily: 'Vazirmatn' }}
                    />
                    <Tooltip
                      content={<MonthlyChartTooltip isDark={isDark} chartMetric={chartMetric} />}
                      cursor={{ fill: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(15,23,42,0.03)', radius: 8 }}
                    />
                    {chartMetric === 'amount' ? (
                      <>
                        <Bar
                          dataKey="gross"
                          name="فروش ناخالص"
                          fill="url(#emeraldMonthlyGross)"
                          radius={[8, 8, 2, 2]}
                          maxBarSize={28}
                        />
                        <Bar
                          dataKey="net"
                          name="ریال خالص"
                          fill="url(#tealMonthlyNet)"
                          radius={[8, 8, 2, 2]}
                          maxBarSize={28}
                        />
                      </>
                    ) : (
                      <Bar
                        dataKey="sum_qty"
                        name="تعداد کالا"
                        fill="url(#violetMonthlyQty)"
                        radius={[8, 8, 2, 2]}
                        maxBarSize={36}
                      />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Card Footer Summary */}
              {chartMetric === 'amount' ? (
                <div className={`flex items-center justify-between pt-4 mt-3 border-t text-xs tabular-nums ${
                  isDark ? 'border-white/[0.06] text-slate-400' : 'border-slate-200/60 text-slate-500'
                }`}>
                  <span>مجموع دوره: {billions1(totalGross)} میلیارد ریال</span>
                  <span className={`font-bold ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>خالص نهایی: {billions1(totalNet)} میلیارد ریال</span>
                </div>
              ) : (
                <div className={`flex items-center justify-between pt-4 mt-3 border-t text-xs tabular-nums ${
                  isDark ? 'border-white/[0.06] text-slate-400' : 'border-slate-200/60 text-slate-500'
                }`}>
                  <span>مجموع تعداد دوره: <b className={`font-bold font-sans ${isDark ? 'text-purple-400' : 'text-purple-700'}`}>{fa(totalQty)}</b> عدد</span>
                  <span className={`font-bold ${isDark ? 'text-purple-400' : 'text-purple-700'}`}>میانگین ماهانه: <span className="font-sans">{fa(avgMonthlyQty)}</span> عدد</span>
                </div>
              )}
            </div>

            {/* Left Card: Monthly Share of Sales Donut */}
            <div className="lg:col-span-4">
              <MonthlyShareDonut p={p} defaultBy="month" />
            </div>
          </div>

          {/* ── 3. Bottom Row: Invoices and Active Customers Across Months ── */}
          <div className="glass-surface rounded-3xl p-5 sm:p-7 transition-colors">
            <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className={`w-2.5 h-2.5 rounded-full bg-[#0A84FF] ${isDark ? 'shadow-[0_0_10px_#0A84FF]' : ''}`} />
                <div>
                  <h2 className="text-base font-bold text-[var(--text-primary)]">
                    روند ماهانه تعداد فاکتور، مشتریان فعال و تعداد کالا
                  </h2>
                  <p className="text-xs mt-0.5 text-[var(--text-secondary)]">
                    مقایسه ماهانه شمار فاکتورهای قطعی، خریداران یکتا و تعداد کالای فروخته‌شده
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 text-xs font-semibold flex-wrap">
                <span className={`flex items-center gap-1.5 ${isDark ? 'text-[#FF9F0A]' : 'text-amber-600'}`}>
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FF9F0A]" />
                  <span>تعداد فاکتور</span>
                </span>
                <span className={`flex items-center gap-1.5 ${isDark ? 'text-sky-400' : 'text-[#0A84FF]'}`}>
                  <span className="w-2.5 h-2.5 rounded-full bg-[#0A84FF]" />
                  <span>مشتری فعال</span>
                </span>
                <span className={`flex items-center gap-1.5 ${isDark ? 'text-purple-400' : 'text-purple-700'}`}>
                  <span className="w-2.5 h-2.5 rounded-full bg-[#BF5AF2]" />
                  <span>تعداد کالا</span>
                </span>
              </div>
            </div>

            {/* Stacked Small Multiples: Invoices/Customers + Carton Qty (Zero Dual-Axis) */}
            <div className="space-y-3 mt-2">
              <div className="h-44 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={d} margin={{ top: 8, right: 12, left: 12, bottom: 0 }} barGap={5}>
                    <defs>
                      <linearGradient id="amberMonthlyInvoice" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#FF9F0A" stopOpacity={0.95} />
                        <stop offset="100%" stopColor="#FF9F0A" stopOpacity={0.45} />
                      </linearGradient>
                      <linearGradient id="cyanMonthlyCust" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0A84FF" stopOpacity={0.95} />
                        <stop offset="100%" stopColor="#0A84FF" stopOpacity={0.45} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="rgba(148, 163, 184, 0.12)" strokeDasharray="3 3" />
                    <XAxis dataKey="year_month" reversed hide />
                    <YAxis orientation="right" tickFormatter={(v) => fa(v)} tickLine={false} axisLine={false} width={54} tick={{ fill: isDark ? '#94A3B8' : '#475569', fontSize: 11, fontFamily: 'Vazirmatn' }} />
                    <Tooltip content={<MonthlyChartTooltip isDark={isDark} />} cursor={{ fill: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(15,23,42,0.03)', radius: 8 }} />
                    <Bar dataKey="invoiceCount" name="تعداد فاکتور" fill="url(#amberMonthlyInvoice)" radius={[8, 8, 2, 2]} maxBarSize={24} />
                    <Bar dataKey="activeCust" name="مشتری فعال" fill="url(#cyanMonthlyCust)" radius={[8, 8, 2, 2]} maxBarSize={24} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="h-36 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={d} margin={{ top: 4, right: 12, left: 12, bottom: 0 }}>
                    <defs>
                      <linearGradient id="violetMonthlyQtyBar" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#BF5AF2" stopOpacity={0.95} />
                        <stop offset="100%" stopColor="#BF5AF2" stopOpacity={0.45} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="rgba(148, 163, 184, 0.12)" strokeDasharray="3 3" />
                    <XAxis dataKey="year_month" reversed tickFormatter={monthName} tickLine={false} axisLine={false} tick={{ fill: isDark ? '#94A3B8' : '#475569', fontSize: 12, fontFamily: 'Vazirmatn' }} />
                    <YAxis orientation="right" tickFormatter={(v) => fa(Math.round(v))} tickLine={false} axisLine={false} width={54} tick={{ fill: isDark ? '#C084FC' : '#7E22CE', fontSize: 11, fontFamily: 'Vazirmatn' }} />
                    <Tooltip content={<MonthlyChartTooltip isDark={isDark} />} cursor={{ fill: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(15,23,42,0.03)', radius: 8 }} />
                    <Bar dataKey="sumQty" name="تعداد کالا" fill="url(#violetMonthlyQtyBar)" radius={[8, 8, 2, 2]} maxBarSize={24} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* ── 4. Full Monthly Summary Table ── */}
          <div className="glass-surface rounded-3xl p-5 sm:p-7 overflow-hidden transition-colors">
            <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
              <div>
                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  جدول جامع عملکرد ماهانه
                </h3>
                <p className="text-xs mt-0.5 text-[var(--text-secondary)]">
                  جزئیات آماری فروش، ریال خالص، پروموشن، تعداد فاکتور و مشتریان به تفکیک ماه
                </p>
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-bold border tabular-nums ${
                isDark
                  ? 'bg-[#0A84FF]/15 border-[#0A84FF]/30 text-sky-300'
                  : 'bg-[#0A84FF]/10 border-[#0A84FF]/25 text-[#0A84FF]'
              }`}>
                {fa(rows.length)} ماه مالی ثبت‌شده
              </span>
            </div>

            <div className="w-full overflow-x-auto exec-hover-scrollbar">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className={`border-b ${isDark ? 'border-white/[0.08] text-slate-400' : 'border-slate-200/60 text-slate-500'}`}>
                    <th className="py-3.5 px-4 font-bold">ماه</th>
                    <th className="py-3.5 px-4 font-bold">فروش ناخالص (ریال)</th>
                    <th className="py-3.5 px-4 font-bold">ریال خالص (ریال)</th>
                    <th className="py-3.5 px-4 font-bold">درصد پروموشن</th>
                    <th className="py-3.5 px-4 font-bold">تعداد فاکتور</th>
                    <th className="py-3.5 px-4 font-bold">رشد فاکتور</th>
                    <th className="py-3.5 px-4 font-bold">مشتری فعال</th>
                    <th className="py-3.5 px-4 font-bold">میانگین ارزش فاکتور</th>
                    <th className="py-3.5 px-4 font-bold">سهم از کل دوره</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isDark ? 'divide-white/[0.05]' : 'divide-slate-200/40'}`}>
                  {d.map((row) => {
                    const isBest = bestMonth && row.year_month === bestMonth.year_month
                    const share = totalGross > 0 ? (row.sum_rial_vat / totalGross) : 0
                    const promoPct = row.sum_rial_vat > 0 ? (row.promoGross / row.gross) : 0

                    return (
                      <tr
                        key={row.year_month}
                        className={`transition-colors ${
                          isBest
                            ? 'bg-[#FF9F0A]/10 hover:bg-[#FF9F0A]/15'
                            : isDark
                            ? 'hover:bg-white/[0.03]'
                            : 'hover:bg-white/60'
                        }`}
                      >
                        <td className="py-3.5 px-4 font-bold">
                          <div className="flex items-center gap-1.5">
                            {isBest && <Award size={14} className="text-[#FF9F0A] shrink-0" />}
                            <span className="font-bold">{monthName(row.year_month)}</span>
                            <span className="text-[10px] font-mono tabular-nums text-[var(--text-muted)]">({monthLabel(row.year_month)})</span>
                          </div>
                        </td>
                        <td className={`py-3.5 px-4 font-sans font-bold tabular-nums ${isDark ? 'text-sky-400' : 'text-[#0A84FF]'}`}>
                          {fa(row.sum_rial_vat)}
                        </td>
                        <td className={`py-3.5 px-4 font-sans font-bold tabular-nums ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>
                          {fa(row.net_rial)}
                        </td>
                        <td className="py-3.5 px-4 font-sans font-semibold tabular-nums text-[#FF453A]">
                          {pct(promoPct, 1)}
                        </td>
                        <td className={`py-3.5 px-4 font-sans font-bold tabular-nums ${isDark ? 'text-[#FF9F0A]' : 'text-amber-600'}`}>
                          {fa(row.invoiceCount)}
                        </td>
                        <td className="py-3.5 px-4 font-sans tabular-nums">
                          {row.growth != null ? (
                            <span className={`inline-flex items-center gap-0.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              row.growth >= 0
                                ? isDark
                                  ? 'bg-[#30D158]/15 text-[#30D158]'
                                  : 'bg-[#16A34A]/10 text-[#16A34A]'
                                : 'bg-[#FF453A]/15 text-[#FF453A]'
                            }`}>
                              {row.growth >= 0 ? '+' : ''}{pct(row.growth, 1)}
                            </span>
                          ) : (
                            <span className="text-[var(--text-muted)]">—</span>
                          )}
                        </td>
                        <td className={`py-3.5 px-4 font-sans font-bold tabular-nums ${isDark ? 'text-sky-400' : 'text-[#0A84FF]'}`}>
                          {fa(row.activeCust)}
                        </td>
                        <td className="py-3.5 px-4 font-sans font-medium tabular-nums">
                          {fa(row.aov)} ریال
                        </td>
                        <td className="py-3.5 px-4 font-sans tabular-nums">
                          <div className="flex items-center gap-2">
                            <span className="w-10 text-left font-bold">{pct(share)}</span>
                            <div className={`flex-1 h-1.5 max-w-[80px] rounded-full overflow-hidden ${
                              isDark ? 'bg-white/10' : 'bg-slate-200/80'
                            }`}>
                              <div
                                className="h-full bg-[#0A84FF] rounded-full"
                                style={{ width: `${share * 100}%` }}
                              />
                            </div>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )
    }}</Status>
  )
}
