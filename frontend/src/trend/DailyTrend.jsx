import { useMemo, useState } from 'react'
import {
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
  BarChart,
  Bar,
} from 'recharts'
import { motion, AnimatePresence } from 'motion/react'
import {
  CircleDollarSign,
  Calendar,
  TrendingUp,
  Award,
  Users,
  BarChart3,
  Sparkles,
  ArrowUpRight,
  ShoppingBag,
  Store,
  Layers,
  Percent,
} from 'lucide-react'
import { useApi } from '../api'
import { useAppearance } from '../AppearanceContext'
import { Status, pct, rial } from '../ui'
import { fa, dayLabel, monthLabel, billions1 } from '../format'

const PIE_OPTIONS = [
  ['branch', 'شعبه'],
  ['region', 'منطقه'],
  ['brand', 'برند'],
  ['main_group', 'گروه کالا'],
  ['grade', 'گرید مشتری'],
  ['month', 'ماه'],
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
 * Custom Glassmorphic Dark/Light Chart Tooltip
 */
function DailyChartTooltip({ active, payload, label, isDark, activeTab = 'sales' }) {
  if (!active || !payload?.length) return null

  const row = payload[0]?.payload
  if (!row) return null

  return (
    <div
      dir="rtl"
      className="glass-tooltip rounded-2xl p-3.5 text-right min-w-[210px] transition-all"
    >
      <div className={`flex items-center justify-between pb-2 mb-2 border-b text-xs font-bold ${
        isDark ? 'border-white/[0.08] text-slate-200' : 'border-slate-200/70 text-slate-800'
      }`}>
        <span className="flex items-center gap-1.5">
          <Calendar size={13} className="text-[#0A84FF]" />
          <span>{dayLabel(label)}</span>
        </span>
        <span className="text-[10px] font-mono tabular-nums px-2 py-0.5 rounded-full glass-pill text-[var(--text-secondary)]">
          {label}
        </span>
      </div>

      <div className="space-y-2 text-xs">
        {activeTab === 'qty' && (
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

        {activeTab !== 'qty' && row.sum_qty > 0 && (
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
              <span className="w-2 h-2 rounded-full bg-[#BF5AF2] shrink-0" />
              <span>تعداد کالا:</span>
            </span>
            <b className={`font-sans font-bold tabular-nums ${isDark ? 'text-purple-300' : 'text-purple-700'}`}>
              {fa(row.sum_qty)} <span className="text-[10px] font-normal text-[var(--text-muted)]">عدد</span>
            </b>
          </div>
        )}

        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
            <span className="w-2 h-2 rounded-full bg-[#30D158] shrink-0" />
            <span>مشتری فعال:</span>
          </span>
          <b className={`font-sans font-bold tabular-nums ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>
            {fa(row.customers)} <span className="text-[10px] font-normal text-[var(--text-muted)]">نفر</span>
          </b>
        </div>

        {row.customers > 0 && (
          <div className={`flex items-center justify-between gap-3 pt-1.5 border-t text-[11px] text-[var(--text-secondary)] ${
            isDark ? 'border-white/[0.06]' : 'border-slate-200/60'
          }`}>
            <span>میانگین هر مشتری:</span>
            <span className="font-sans font-semibold tabular-nums text-[var(--text-primary)]">
              {activeTab === 'qty' ? `${fa(Math.round(row.sum_qty / row.customers))} عدد` : `${fa(Math.round(row.sum_rial_vat / row.customers))} ریال`}
            </span>
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * Modern Executive Share of Sales Donut Card
 */
function DailyShareDonut({ p, defaultBy = 'branch' }) {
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
                    layoutId={`dailyPieFilter-${defaultBy}`}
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
          const label = (x) => (by === 'month' ? monthLabel(String(x.key)) : String(x.key))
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
 * TrendPage (روند روزانه فروش) - Redesigned Executive Dark Theme
 * ─────────────────────────────────────────────────────────────
 */
export default function TrendPage({ p, branch = '', branches = [], onBranchChange }) {
  const { isDark } = useAppearance()
  const t = useApi('/trend', p)
  const [activeTab, setActiveTab] = useState('sales') // 'sales' | 'customers' | 'qty'
  const [showTable, setShowTable] = useState(false)

  return (
    <Status state={t}>{(rows) => {
      const d = rows.map((r) => ({
        ...r,
        gross: Number(((r.sum_rial_vat || 0) / 1e9).toFixed(2)),
        customers: Number(r.customers || 0),
        sum_qty: Number(r.sum_qty || 0),
        arpu: r.customers > 0 ? Math.round(r.sum_rial_vat / r.customers) : 0,
      }))

      const total = rows.reduce((s, r) => s + r.sum_rial_vat, 0)
      const totalQty = rows.reduce((s, r) => s + (r.sum_qty || 0), 0)
      const totalCustomersSum = rows.reduce((s, r) => s + (r.customers || 0), 0)
      const avgDailySales = rows.length ? total / rows.length : 0
      const avgDailyQty = rows.length ? Math.round(totalQty / rows.length) : 0
      const avgDailyCustomers = rows.length ? Math.round(totalCustomersSum / rows.length) : 0
      const best = rows.reduce((a, r) => (r.sum_rial_vat > (a?.sum_rial_vat ?? -Infinity) ? r : a), null)
      const bestCustomerDay = rows.reduce((a, r) => ((r.customers || 0) > (a?.customers ?? -Infinity) ? r : a), null)
      const bestQtyDay = rows.reduce((a, r) => ((r.sum_qty || 0) > (a?.sum_qty ?? -Infinity) ? r : a), null)

      return (
        <div className="w-full max-w-[1600px] mx-auto space-y-5 sm:space-y-6">
          {/* ── 1. Top Unified 4-Card Bento KPI Strip ── */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 w-full">
            {/* Card 1: Total Sales */}
            <div className="glass-surface rounded-3xl p-5 sm:p-6 flex flex-col justify-between transition-all">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-[var(--text-secondary)]">جمع فروش دوره</span>
                <span className={`w-10 h-10 rounded-2xl glass-inset flex items-center justify-center ${
                  isDark ? 'text-sky-400' : 'text-[#0A84FF]'
                }`}>
                  <CircleDollarSign size={18} />
                </span>
              </div>
              <div className="my-2.5">
                <div className="text-2xl sm:text-3xl font-bold tabular-nums font-sans tracking-tight truncate text-[var(--text-primary)]">
                  {billions1(total)} <span className={`text-xs font-bold ${isDark ? 'text-sky-400' : 'text-[#0A84FF]'}`}>م. ریال</span>
                </div>
                <div className="text-[11px] font-mono font-medium tabular-nums mt-1 truncate text-[var(--text-muted)]">
                  {fa(total)} ریال
                </div>
              </div>
              <div className={`flex items-center gap-1.5 text-[11px] font-semibold pt-2.5 border-t ${
                isDark ? 'border-white/[0.06] text-[#30D158]' : 'border-slate-200/60 text-[#16A34A]'
              }`}>
                <ArrowUpRight size={13} />
                <span>فروش ناخالص (Rial+Vat)</span>
              </div>
            </div>

            {/* Card 2: Sales Days */}
            <div className="glass-surface rounded-3xl p-5 sm:p-6 flex flex-col justify-between transition-all">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-[var(--text-secondary)]">روزهای دارای فروش</span>
                <span className={`w-10 h-10 rounded-2xl glass-inset flex items-center justify-center ${
                  isDark ? 'text-[#30D158]' : 'text-[#16A34A]'
                }`}>
                  <Calendar size={18} />
                </span>
              </div>
              <div className="my-2.5">
                <div className="text-2xl sm:text-3xl font-bold tabular-nums font-sans tracking-tight text-[var(--text-primary)]">
                  {fa(rows.length)} <span className="text-xs font-bold text-[var(--text-muted)]">روز کاری</span>
                </div>
                <div className="text-[11px] font-medium mt-1 tabular-nums text-[var(--text-secondary)]">
                  میانگین {fa(avgDailyCustomers)} خریدار در هر روز
                </div>
              </div>
              <div className={`flex items-center gap-1.5 text-[11px] font-semibold pt-2.5 border-t ${
                isDark ? 'border-white/[0.06] text-sky-400' : 'border-slate-200/60 text-[#0A84FF]'
              }`}>
                <Users size={13} />
                <span>پوشش فروش در دوره</span>
              </div>
            </div>

            {/* Card 3: Avg Daily Sales */}
            <div className="glass-surface rounded-3xl p-5 sm:p-6 flex flex-col justify-between transition-all">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-[var(--text-secondary)]">میانگین فروش روزانه</span>
                <span className={`w-10 h-10 rounded-2xl glass-inset flex items-center justify-center ${
                  isDark ? 'text-purple-400' : 'text-[#BF5AF2]'
                }`}>
                  <TrendingUp size={18} />
                </span>
              </div>
              <div className="my-2.5">
                <div className="text-2xl sm:text-3xl font-bold tabular-nums font-sans tracking-tight truncate text-[var(--text-primary)]">
                  {billions1(avgDailySales)} <span className={`text-xs font-bold ${isDark ? 'text-purple-400' : 'text-purple-600'}`}>م. ریال</span>
                </div>
                <div className="text-[11px] font-mono font-medium tabular-nums mt-1 truncate text-[var(--text-muted)]">
                  {fa(Math.round(avgDailySales))} ریال / روز
                </div>
              </div>
              <div className={`flex items-center gap-1.5 text-[11px] font-semibold pt-2.5 border-t ${
                isDark ? 'border-white/[0.06] text-purple-400' : 'border-purple-200/60 text-purple-600'
              }`}>
                <BarChart3 size={13} />
                <span>نرخ جریان نقدینگی</span>
              </div>
            </div>

            {/* Card 4: Best Sales Day */}
            <div className="glass-surface rounded-3xl p-5 sm:p-6 flex flex-col justify-between transition-all">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span className="text-[var(--text-secondary)]">بهترین روز فروش (رکورد)</span>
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
                  {best ? dayLabel(best.date) : '—'}
                </div>
                <div className="text-xs font-bold tabular-nums font-sans mt-1 truncate text-[var(--text-primary)]">
                  {best ? `${billions1(best.sum_rial_vat)} میلیارد ریال` : '—'}
                </div>
              </div>
              <div className={`flex items-center gap-1.5 text-[11px] font-semibold pt-2.5 border-t ${
                isDark ? 'border-white/[0.06] text-[#FF9F0A]' : 'border-slate-200/60 text-amber-600'
              }`}>
                <Sparkles size={13} />
                <span className="tabular-nums">{best ? `${fa(best.customers)} خریدار فعال` : '—'}</span>
              </div>
            </div>
          </div>

          {/* ── 2. Middle Grid: Daily Sales Glow Chart (8 Cols) + Share Donut (4 Cols) ── */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch w-full">
            {/* Right Card: Daily Sales Trend */}
            <div className="lg:col-span-8 glass-surface rounded-3xl p-5 sm:p-7 flex flex-col justify-between transition-colors">
              {/* Card Header & Controls */}
              <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${
                      activeTab === 'sales'
                        ? `bg-[#0A84FF] ${isDark ? 'shadow-[0_0_10px_#0A84FF]' : ''}`
                        : activeTab === 'qty'
                        ? `bg-[#BF5AF2] ${isDark ? 'shadow-[0_0_10px_#BF5AF2]' : ''}`
                        : `bg-[#30D158] ${isDark ? 'shadow-[0_0_10px_#30D158]' : ''}`
                    }`} />
                    <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
                      {activeTab === 'sales' ? 'روند روزانه فروش' : activeTab === 'qty' ? 'روند روزانه فروش تعدادی' : 'روند روزانه مشتریان فعال'}
                    </h2>
                  </div>
                  <p className="text-xs mt-1 text-[var(--text-secondary)]">
                    {activeTab === 'sales'
                      ? 'نوسان فروش ناخالص روزانه (Rial+Vat) به میلیارد ریال'
                      : activeTab === 'qty'
                      ? 'نوسان تعداد کالای فروخته‌شده (QTY) در هر روز کاری'
                      : 'نوسان شمار خریداران یکتا در هر روز کاری'}
                  </p>
                </div>

                {/* View Mode Pills + Branch Filter */}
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
                  <div className="glass-inset flex items-center gap-1 p-1 rounded-full">
                  <button
                    type="button"
                    onClick={() => setActiveTab('sales')}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                      activeTab === 'sales'
                        ? 'bg-[#0A84FF] text-white shadow-[0_4px_12px_rgba(10,132,255,0.3)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    فروش روزانه
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('qty')}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                      activeTab === 'qty'
                        ? 'bg-[#BF5AF2] text-white shadow-[0_4px_12px_rgba(191,90,242,0.3)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    تعداد کالا
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('customers')}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                      activeTab === 'customers'
                        ? 'bg-[#30D158] text-slate-950 shadow-[0_4px_12px_rgba(48,209,88,0.3)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    تعداد مشتری
                  </button>
                  </div>
                </div>
              </div>

              {/* Area Chart Container */}
              <div className="h-72 sm:h-80 w-full mt-2" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={d} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="emeraldDailySales" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0A84FF" stopOpacity={0.35} />
                        <stop offset="100%" stopColor="#0A84FF" stopOpacity={0.00} />
                      </linearGradient>
                      <linearGradient id="violetDailyQty" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#BF5AF2" stopOpacity={0.35} />
                        <stop offset="100%" stopColor="#BF5AF2" stopOpacity={0.00} />
                      </linearGradient>
                      <linearGradient id="cyanDailyCust" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#30D158" stopOpacity={0.35} />
                        <stop offset="100%" stopColor="#30D158" stopOpacity={0.00} />
                      </linearGradient>
                    </defs>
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
                      tickFormatter={(v) => activeTab === 'qty' ? (v >= 1e6 ? `${fa((v / 1e6).toFixed(1))} م` : v >= 1e3 ? `${fa((v / 1e3).toFixed(0))} ک` : fa(v)) : fa(v)}
                      tickLine={false}
                      axisLine={false}
                      width={activeTab === 'qty' ? 60 : 52}
                      tick={{ fill: isDark ? '#94A3B8' : '#475569', fontSize: 11, fontFamily: 'Vazirmatn' }}
                    />
                    <Tooltip
                      content={<DailyChartTooltip isDark={isDark} activeTab={activeTab} />}
                      cursor={{
                        stroke: activeTab === 'sales'
                          ? 'rgba(10,132,255,0.3)'
                          : activeTab === 'qty'
                          ? 'rgba(191,90,242,0.3)'
                          : 'rgba(48,209,88,0.3)',
                        strokeWidth: 2,
                        strokeDasharray: '4 4',
                      }}
                    />
                    {activeTab === 'sales' && (
                      <Area
                        type="monotone"
                        dataKey="gross"
                        name="فروش ناخالص"
                        stroke="#0A84FF"
                        strokeWidth={2.5}
                        fill="url(#emeraldDailySales)"
                        activeDot={{
                          r: 6,
                          fill: '#0A84FF',
                          stroke: isDark ? '#07090E' : '#FFFFFF',
                          strokeWidth: 3,
                        }}
                      />
                    )}
                    {activeTab === 'qty' && (
                      <Area
                        type="monotone"
                        dataKey="sum_qty"
                        name="تعداد کالا"
                        stroke="#BF5AF2"
                        strokeWidth={2.5}
                        fill="url(#violetDailyQty)"
                        activeDot={{
                          r: 6,
                          fill: '#BF5AF2',
                          stroke: isDark ? '#07090E' : '#FFFFFF',
                          strokeWidth: 3,
                        }}
                      />
                    )}
                    {activeTab === 'customers' && (
                      <Area
                        type="monotone"
                        dataKey="customers"
                        name="مشتری فعال"
                        stroke={isDark ? '#30D158' : '#16A34A'}
                        strokeWidth={2.5}
                        fill="url(#cyanDailyCust)"
                        activeDot={{
                          r: 6,
                          fill: isDark ? '#30D158' : '#16A34A',
                          stroke: isDark ? '#07090E' : '#FFFFFF',
                          strokeWidth: 3,
                        }}
                      />
                    )}
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              {/* Chart Footer Indicator */}
              <div className={`flex items-center justify-between pt-4 mt-3 border-t text-xs ${
                isDark ? 'border-white/[0.06] text-slate-400' : 'border-slate-200/60 text-slate-500'
              }`}>
                <div className="flex items-center gap-4 flex-wrap">
                  <span className="flex items-center gap-1.5 tabular-nums">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#0A84FF]" />
                    <span>مجموع دوره: {billions1(total)} م. ریال</span>
                  </span>
                  <span className="flex items-center gap-1.5 tabular-nums">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#BF5AF2]" />
                    <span>تعداد کل کالا: <b className={`font-sans ${isDark ? 'text-purple-400' : 'text-purple-700'}`}>{fa(totalQty)}</b> عدد</span>
                  </span>
                  <span className="flex items-center gap-1.5 tabular-nums">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#30D158]" />
                    <span>کل خریداران یکتا: {fa(totalCustomersSum)} نفر-روز</span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowTable((v) => !v)}
                  className={`text-xs font-bold transition-colors cursor-pointer flex items-center gap-1 ${
                    isDark ? 'text-sky-400 hover:text-sky-300' : 'text-[#0A84FF] hover:opacity-80'
                  }`}
                >
                  <span>{showTable ? 'بستن جدول روزانه' : 'مشاهده جدول تفصیلی روزانه ←'}</span>
                </button>
              </div>
            </div>

            {/* Left Card: Share of Sales Donut */}
            <div className="lg:col-span-4">
              <DailyShareDonut p={p} defaultBy="branch" />
            </div>
          </div>

          {/* ── 3. Bottom Row: Active Customers Daily Flow ── */}
          <div className="glass-surface rounded-3xl p-5 sm:p-7 transition-colors">
            <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className={`w-2.5 h-2.5 rounded-full bg-[#0A84FF] ${isDark ? 'shadow-[0_0_10px_#0A84FF]' : ''}`} />
                <div>
                  <h2 className="text-base font-bold text-[var(--text-primary)]">
                    نوسان مشتریان فعال در هر روز
                  </h2>
                  <p className="text-xs mt-0.5 text-[var(--text-secondary)]">
                    تعداد مشتریان یکتایی که در هر تاریخ فاکتور خرید ثبت کرده‌اند
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className={`px-3 py-1 rounded-full text-xs font-bold border tabular-nums ${
                  isDark
                    ? 'bg-[#0A84FF]/15 border-[#0A84FF]/30 text-sky-300'
                    : 'bg-[#0A84FF]/10 border-[#0A84FF]/25 text-[#0A84FF]'
                }`}>
                  رکورد روز: {bestCustomerDay ? `${fa(bestCustomerDay.customers)} مشتری (${dayLabel(bestCustomerDay.date)})` : '—'}
                </span>
              </div>
            </div>

            <div className="h-56 sm:h-64 w-full mt-2" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={d} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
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
                    width={48}
                    tick={{ fill: isDark ? '#94A3B8' : '#475569', fontSize: 11, fontFamily: 'Vazirmatn' }}
                  />
                  <Tooltip
                    content={<DailyChartTooltip isDark={isDark} />}
                    cursor={{ fill: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(15,23,42,0.03)' }}
                  />
                  <Bar
                    dataKey="customers"
                    name="تعداد مشتری"
                    fill="#0A84FF"
                    radius={[8, 8, 0, 0]}
                    maxBarSize={28}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* ── 4. Detailed Tabular Breakdown (Collapsible) ── */}
          <AnimatePresence>
            {showTable && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.25 }}
                className="glass-surface rounded-3xl p-5 sm:p-7 overflow-hidden transition-colors"
              >
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                    ریز عملکرد روزهای دوره
                  </h3>
                  <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                    {fa(rows.length)} روز ثبت‌شده
                  </span>
                </div>

                <div className="w-full overflow-x-auto exec-hover-scrollbar">
                  <table className="w-full text-right text-xs">
                    <thead>
                      <tr className={`border-b ${isDark ? 'border-white/[0.08] text-slate-400' : 'border-slate-200/60 text-slate-500'}`}>
                        <th className="py-3.5 px-4 font-bold">تاریخ</th>
                        <th className="py-3.5 px-4 font-bold">عنوان روز</th>
                        <th className="py-3.5 px-4 font-bold">فروش ناخالص (ریال)</th>
                        <th className="py-3.5 px-4 font-bold">تعداد کالا</th>
                        <th className="py-3.5 px-4 font-bold">مشتری فعال</th>
                        <th className="py-3.5 px-4 font-bold">میانگین خرید مشتری</th>
                        <th className="py-3.5 px-4 font-bold">سهم از کل دوره</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${isDark ? 'divide-white/[0.05]' : 'divide-slate-200/40'}`}>
                      {d.map((row) => {
                        const isBestDay = best && row.date === best.date
                        const share = total > 0 ? (row.sum_rial_vat / total) : 0
                        return (
                          <tr
                            key={row.date}
                            className={`transition-colors ${
                              isBestDay
                                ? isDark
                                ? 'bg-[#FF9F0A]/10 hover:bg-[#FF9F0A]/15'
                                : 'bg-[#FF9F0A]/10 hover:bg-[#FF9F0A]/15'
                                : isDark
                                ? 'hover:bg-white/[0.03]'
                                : 'hover:bg-white/60'
                            }`}
                          >
                            <td className="py-3.5 px-4 font-mono font-medium tabular-nums">{row.date}</td>
                            <td className="py-3.5 px-4 font-bold">
                              <span className="flex items-center gap-1.5">
                                {isBestDay && <Award size={14} className="text-[#FF9F0A]" />}
                                <span>{dayLabel(row.date)}</span>
                              </span>
                            </td>
                            <td className={`py-3.5 px-4 font-sans font-bold tabular-nums ${isDark ? 'text-sky-400' : 'text-[#0A84FF]'}`}>
                              {fa(row.sum_rial_vat)}
                            </td>
                            <td className={`py-3.5 px-4 font-sans font-bold tabular-nums ${isDark ? 'text-purple-400' : 'text-purple-700'}`}>
                              {fa(row.sum_qty)}
                            </td>
                            <td className={`py-3.5 px-4 font-sans font-bold tabular-nums ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>
                              {fa(row.customers)}
                            </td>
                            <td className="py-3.5 px-4 font-sans font-medium tabular-nums">
                              {fa(row.arpu)} ریال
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
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )
    }}</Status>
  )
}
