import { useState, useMemo } from 'react'
import { BarChart3, Activity, TrendingUp, TrendingDown } from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts'
import { useApi } from '../api'
import { useAppearance } from '../AppearanceContext'
import { fa, monthLabel, monthName, dayLabel } from '../format'

const pct = (v) => (v == null ? '—' : `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }).format(v * 100)}٪`)
const PIE_COLORS = ['#10B981', '#06B6D4', '#3B82F6', '#8B5CF6', '#EC4899', '#F59E0B', '#14B8A6', '#6366F1', '#64748B']
const PIE_BY = [['branch', 'شعبه'], ['region', 'منطقه'], ['brand', 'برند'], ['main_group', 'گروه کالا'], ['grade', 'گرید مشتری']]

export function MonthlySalesChart({ rows = [] }) {
  const { isDark } = useAppearance()
  const data = rows.map((r) => ({
    ...r,
    value: (r.sum_rial_vat || 0) / 1e9,
    net: (r.net_rial || 0) / 1e9,
  }))

  return (
    <div className={`rounded-[24px] p-5 sm:p-6 flex flex-col justify-between h-full border transition-colors ${
      isDark
        ? 'bg-[#0F1412] border-white/[0.06] shadow-[0_8px_30px_rgba(0,0,0,0.35)] text-slate-100'
        : 'bg-white border-slate-200/90 shadow-[0_4px_24px_rgba(15,23,42,0.05)] text-slate-900'
    }`}>
      <div className={`flex items-center justify-between pb-3 border-b ${isDark ? 'border-white/[0.06]' : 'border-slate-100'}`}>
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 size={16} className={isDark ? 'text-emerald-400' : 'text-emerald-600'} />
            <h2 className={`text-base font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>روند فروش ماهانه</h2>
          </div>
          <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>ریال خالص و فروش ناخالص · میلیارد ریال</p>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" />
            <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>ریال خالص</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#06B6D4]" />
            <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>فروش ناخالص</span>
          </div>
        </div>
      </div>

      <div className="w-full h-[280px] mt-4" dir="ltr" style={{ direction: 'ltr' }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 12, right: 10, left: -10, bottom: 0 }} barGap={6}>
            <defs>
              <linearGradient id="barNetGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10B981" />
                <stop offset="100%" stopColor="#059669" />
              </linearGradient>
              <linearGradient id="barGrossGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#22D3EE" />
                <stop offset="100%" stopColor="#0891B2" />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.06)'} strokeDasharray="3 3" />
            <XAxis dataKey="year_month" reversed tickFormatter={monthName} axisLine={false} tickLine={false} tick={{ fill: isDark ? '#64748B' : '#475569', fontSize: 11, fontFamily: 'Vazirmatn' }} />
            <YAxis orientation="right" axisLine={false} tickLine={false} tickFormatter={(v) => fa(v)} width={50} tick={{ fill: isDark ? '#64748B' : '#475569', fontSize: 11, fontFamily: 'Vazirmatn' }} />
            <Tooltip
              formatter={(v, n) => [`${fa(v)} میلیارد ریال`, n]}
              labelFormatter={monthLabel}
              cursor={{ fill: isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(0, 0, 0, 0.03)', radius: 8 }}
              contentStyle={{
                backgroundColor: isDark ? 'rgba(15, 20, 18, 0.95)' : '#FFFFFF',
                border: isDark ? '1px solid rgba(255, 255, 255, 0.1)' : '1px solid #E2E8F0',
                borderRadius: '12px',
                color: isDark ? '#F1F5F9' : '#0F172A',
                fontSize: '12px',
                direction: 'rtl',
                fontFamily: 'Vazirmatn',
                boxShadow: isDark ? 'none' : '0 10px 25px -5px rgba(0,0,0,0.1)',
              }}
            />
            <Bar dataKey="net" name="ریال خالص" fill="url(#barNetGrad)" radius={[6, 6, 2, 2]} maxBarSize={26} />
            <Bar dataKey="value" name="فروش ناخالص" fill="url(#barGrossGrad)" radius={[6, 6, 2, 2]} maxBarSize={26} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

export function SalesShareCard({ p }) {
  const { isDark } = useAppearance()
  const [by, setBy] = useState('branch')
  const r = useApi('/breakdown', { ...p, by, limit: 40 })

  const slices = useMemo(() => {
    const pos = (r.data ?? []).filter((x) => x.sum_rial_vat > 0).sort((a, b) => b.sum_rial_vat - a.sum_rial_vat)
    const top = pos.slice(0, 8).map((x) => ({ name: String(x.key), value: x.sum_rial_vat }))
    const rest = pos.slice(8).reduce((s, x) => s + x.sum_rial_vat, 0)
    if (rest > 0) top.push({ name: 'سایر', value: rest })
    return top
  }, [r.data, by])

  const total = slices.reduce((s, x) => s + x.value, 0)

  return (
    <div className={`rounded-[24px] p-5 sm:p-6 flex flex-col justify-between h-full border transition-colors ${
      isDark
        ? 'bg-[#0F1412] border-white/[0.06] shadow-[0_8px_30px_rgba(0,0,0,0.35)] text-slate-100'
        : 'bg-white border-slate-200/90 shadow-[0_4px_24px_rgba(15,23,42,0.05)] text-slate-900'
    }`}>
      <div>
        <div className="flex items-center justify-between mb-3 gap-2">
          <h2 className={`text-base font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>سهم از فروش</h2>
          <span className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>۸ مورد برتر و بقیه در «سایر»</span>
        </div>

        <div className={`flex items-center gap-1 p-1 rounded-xl overflow-x-auto no-scrollbar mb-3 border ${
          isDark ? 'bg-white/[0.04] border-white/[0.06]' : 'bg-slate-100 border-slate-200/80'
        }`} role="tablist">
          {PIE_BY.map(([k, label]) => {
            const active = by === k
            return (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setBy(k)}
                className={`relative min-h-[44px] sm:min-h-0 px-3 sm:px-2.5 py-2 sm:py-1 rounded-lg text-xs font-semibold transition-all shrink-0 cursor-pointer flex items-center ${
                  active
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : (isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-600 hover:text-slate-900')
                }`}
              >
                {label}
              </button>
            )
          })}
        </div>

        <div className="relative w-full h-44 my-1">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={slices}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius="62%"
                outerRadius="88%"
                paddingAngle={3}
                stroke="none"
              >
                {slices.map((s, i) => (
                  <Cell key={s.name} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                formatter={(v, n) => [`${fa(v)} ریال (${pct(v / total)})`, n]}
                contentStyle={{
                  background: isDark ? 'rgba(15, 20, 18, 0.95)' : '#FFFFFF',
                  borderRadius: '12px',
                  border: isDark ? '1px solid rgba(255, 255, 255, 0.1)' : '1px solid #E2E8F0',
                  color: isDark ? '#FFFFFF' : '#0F172A',
                  fontSize: '12px',
                  direction: 'rtl',
                  fontFamily: 'Vazirmatn',
                  boxShadow: isDark ? 'none' : '0 10px 25px -5px rgba(0,0,0,0.1)',
                }}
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
      </div>

      <ul className={`space-y-2 mt-3 pt-3 border-t max-h-44 overflow-y-auto exec-hover-scrollbar w-full px-1 pl-2 ${
        isDark ? 'border-white/[0.06]' : 'border-slate-100'
      }`}>
        {slices.map((s, i) => (
          <li key={s.name} className="flex items-center justify-between gap-2 text-xs w-full px-1">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
              <span className={`text-xs font-medium truncate ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>{s.name}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className={`text-xs font-semibold tabular-nums font-sans ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>{pct(s.value / total)}</span>
              <span aria-hidden="true" className={`w-12 h-1.5 rounded-full overflow-hidden shrink-0 ${isDark ? 'bg-white/[0.06]' : 'bg-slate-200'}`}>
                <span
                  className="block h-full rounded-full"
                  style={{
                    width: `${(s.value / total) * 100}%`,
                    background: PIE_COLORS[i % PIE_COLORS.length],
                  }}
                />
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

const prevMonthKey = (ym) => (Number(ym.slice(4)) > 1 ? `${ym.slice(0, 4)}${String(Number(ym.slice(4)) - 1).padStart(2, '0')}` : null)
const spanOf = (ym, lastDay) => ({ start: `${ym.slice(0, 4)}/${ym.slice(4)}/01`, end: `${ym.slice(0, 4)}/${ym.slice(4)}/${String(lastDay).padStart(2, '0')}` })

export function DeltaBadge({ cur, prev }) {
  if (!(prev > 0)) return <span className="text-slate-400">—</span>
  const d = cur / prev - 1
  const up = d >= 0
  return (
    <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md border tabular-nums font-sans ${
      up ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-red-500/10 text-red-400 border-red-500/20'
    }`}>
      {up ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
      {pct(Math.abs(d))}
    </span>
  )
}

export function MonthCompareCard({ dims, month, pace, months = [] }) {
  const { isDark } = useAppearance()
  const pc = pace.data?.available ? pace.data : null
  const ym = month || pc?.year_month || ''
  const pym = ym ? prevMonthKey(ym) : null
  const partial = Boolean(pc && ym === pc.year_month && pc.last_day < pc.month_days)
  const lastDay = partial ? pc.last_day : 31
  const ready = Boolean(ym && pym && months.includes(ym) && months.includes(pym))
  const cur = useApi('/overview', { ...dims, ...spanOf(ym || '000000', lastDay) }, ready)
  const prev = useApi('/overview', { ...dims, ...spanOf(pym || '000000', lastDay) }, ready)
  const c = ready ? cur.data : null
  const b = ready ? prev.data : null
  const span = partial ? ` (۱ تا ${fa(lastDay)})` : ''
  const items = [
    ['ریال خالص', 'net_rial', false],
    ['فروش ناخالص', 'sum_rial_vat', false],
    ['فروش خالص تعدادی', 'sum_qty_net', true],
    ['تعداد فاکتور', 'invoice_count', false],
    ['مشتری فعال', 'active_customers', false],
  ]

  return (
    <div className={`rounded-[24px] p-5 sm:p-6 flex flex-col justify-between h-full border transition-colors ${
      isDark
        ? 'bg-[#0F1412] border-white/[0.06] shadow-[0_8px_30px_rgba(0,0,0,0.35)] text-slate-100'
        : 'bg-white border-slate-200/90 shadow-[0_4px_24px_rgba(15,23,42,0.05)] text-slate-900'
    }`}>
      <div className={`flex items-center justify-between pb-3 border-b ${isDark ? 'border-white/[0.06]' : 'border-slate-100'}`}>
        <div>
          <h2 className={`text-base font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>مقایسه با ماه قبل</h2>
          <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {ready ? `${monthLabel(ym)}${span} در برابر ${monthLabel(pym)}${span}` : 'برای مقایسه به دو ماه متوالی داده نیاز است'}
          </p>
        </div>
        <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
          isDark ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' : 'text-emerald-800 bg-emerald-50 border-emerald-200'
        }`}>
          {partial ? 'هم‌بازه' : 'ماه کامل'}
        </span>
      </div>

      <div className="flex-1 my-3">
        {!c || !b ? (
          <div className={`flex items-center justify-center h-40 text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {ready ? 'در حال بارگذاری…' : 'ماه قبلِ این دوره در داده موجود نیست.'}
          </div>
        ) : (
          <div className={`divide-y ${isDark ? 'divide-white/[0.05]' : 'divide-slate-100'}`}>
            {items.map(([label, key, roundInt]) => {
              const curVal = roundInt && c[key] != null ? Math.round(c[key]) : c[key]
              const prevVal = roundInt && b[key] != null ? Math.round(b[key]) : b[key]
              return (
                <div key={key} className="py-2.5 flex items-center justify-between text-xs">
                  <span className={`font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>{label}</span>
                  <div className="flex items-center gap-4">
                    <span className={`font-bold tabular-nums font-sans ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>{fa(curVal)}</span>
                    <span className={`tabular-nums font-sans text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{fa(prevVal)}</span>
                    <DeltaBadge cur={c[key]} prev={b[key]} />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {partial && (
        <p className={`text-[10px] pt-2 border-t ${isDark ? 'text-slate-400 border-white/[0.06]' : 'text-slate-500 border-slate-100'}`}>
          ماه جاری کامل نیست؛ برای انصاف، همان روزهای ابتدای ماه قبل مقایسه می‌شود.
        </p>
      )}
    </div>
  )
}

export function DailyTrendCard({ days = [], month }) {
  const { isDark } = useAppearance()
  const data = days.map((r) => ({ ...r, value: (r.sum_rial_vat || 0) / 1e9 }))

  return (
    <div className={`rounded-[24px] p-5 sm:p-6 flex flex-col justify-between h-full border transition-colors ${
      isDark
        ? 'bg-[#0F1412] border-white/[0.06] shadow-[0_8px_30px_rgba(0,0,0,0.35)] text-slate-100'
        : 'bg-white border-slate-200/90 shadow-[0_4px_24px_rgba(15,23,42,0.05)] text-slate-900'
    }`}>
      <div className={`flex items-center justify-between pb-3 border-b ${isDark ? 'border-white/[0.06]' : 'border-slate-100'}`}>
        <div>
          <div className="flex items-center gap-2">
            <Activity size={16} className={isDark ? 'text-emerald-400' : 'text-emerald-600'} />
            <h2 className={`text-base font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>روند فروش روزانه</h2>
          </div>
          <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {month ? `روزهای ${monthLabel(month)} · میلیارد ریال` : 'روزهای دورهٔ انتخاب‌شده · میلیارد ریال'}
          </p>
        </div>
        <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
          isDark ? 'text-slate-400 bg-white/[0.04] border-white/[0.06]' : 'text-slate-600 bg-slate-100 border-slate-200'
        }`}>
          Rial+Vat
        </span>
      </div>

      <div className="w-full h-[240px] mt-4" dir="ltr" style={{ direction: 'ltr' }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 12, right: 10, left: -10, bottom: 0 }}>
            <defs>
              <linearGradient id="dailyAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10B981" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#10B981" stopOpacity="0.01" />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.06)'} strokeDasharray="3 3" />
            <XAxis dataKey="date" reversed tickFormatter={dayLabel} axisLine={false} tickLine={false} minTickGap={30} tick={{ fill: isDark ? '#64748B' : '#475569', fontSize: 11, fontFamily: 'Vazirmatn' }} />
            <YAxis orientation="right" axisLine={false} tickLine={false} tickFormatter={(v) => fa(v)} width={50} tick={{ fill: isDark ? '#64748B' : '#475569', fontSize: 11, fontFamily: 'Vazirmatn' }} />
            <Tooltip
              formatter={(v) => [`${fa(v)} میلیارد ریال`, 'فروش']}
              labelFormatter={dayLabel}
              contentStyle={{
                backgroundColor: isDark ? 'rgba(15, 20, 18, 0.95)' : '#FFFFFF',
                border: isDark ? '1px solid rgba(255, 255, 255, 0.1)' : '1px solid #E2E8F0',
                borderRadius: '12px',
                color: isDark ? '#F1F5F9' : '#0F172A',
                fontSize: '12px',
                direction: 'rtl',
                fontFamily: 'Vazirmatn',
                boxShadow: isDark ? 'none' : '0 10px 25px -5px rgba(0,0,0,0.1)',
              }}
            />
            <Area
              type="monotone"
              dataKey="value"
              stroke="#10B981"
              fill="url(#dailyAreaGrad)"
              strokeWidth={2.5}
              strokeLinejoin="round"
              activeDot={{ r: 5, fill: '#10B981', stroke: isDark ? '#090C0B' : '#FFFFFF', strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
