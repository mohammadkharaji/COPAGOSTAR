import { useState, useMemo } from 'react'
import { BarChart3, Activity, TrendingUp, TrendingDown } from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  ReferenceDot,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts'
import { useApi } from '../api'
import { useAppearance } from '../AppearanceContext'
import { fa, monthLabel, monthName, dayLabel } from '../format'
import ShareHorizontalBarCard from '../components/ShareHorizontalBarCard'
import { DepthChartCard } from '../components/DepthChartCard'
import { FocusLensModal, FocusLensTrigger } from '../components/CardFocusLens'

const pct = (v) => (v == null ? '—' : `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }).format(v * 100)}٪`)

export function MonthlySalesChart({ rows = [], core = 'kg' }) {
  const { isDark } = useAppearance()
  const [lensOpen, setLensOpen] = useState(false)
  const isCh = core === 'ch'
  const netTop = isCh ? '#38BDF8' : '#10B981'
  const netBot = isCh ? '#0284C7' : '#059669'
  const promoTop = isCh ? '#818CF8' : '#22D3EE'
  const promoBot = isCh ? '#4F46E5' : '#0891B2'
  const data = rows.map((r) => {
    const gross = (r.sum_rial_vat || 0) / 1e9
    const net = (r.net_rial || 0) / 1e9
    return {
      ...r,
      value: gross,
      net,
      promo: Math.max(0, gross - net),
    }
  })

  const renderChart = (heightClass) => (
    <div className={`w-full ${heightClass} mt-4`} dir="ltr" style={{ direction: 'ltr' }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 12, right: 10, left: -10, bottom: 0 }} barGap={6}>
          <defs>
            <linearGradient id="barNetGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={netTop} />
              <stop offset="100%" stopColor={netBot} />
            </linearGradient>
            <linearGradient id="barGrossGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={promoTop} />
              <stop offset="100%" stopColor={promoBot} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.06)'} strokeDasharray="3 3" />
          <XAxis dataKey="year_month" reversed tickFormatter={monthName} axisLine={false} tickLine={false} tick={{ fill: isDark ? '#94A3B8' : '#475569', fontSize: 11, fontFamily: 'Vazirmatn' }} />
          <YAxis orientation="right" axisLine={false} tickLine={false} tickFormatter={(v) => fa(v)} width={50} tick={{ fill: isDark ? '#94A3B8' : '#475569', fontSize: 11, fontFamily: 'Vazirmatn' }} />
          <Tooltip
            formatter={(v, n) => [`${fa(v)} میلیارد ریال`, n]}
            labelFormatter={monthLabel}
            cursor={{ fill: isDark ? 'rgba(255, 255, 255, 0.04)' : 'rgba(0, 0, 0, 0.03)', radius: 8 }}
            contentStyle={{
              backgroundColor: isDark ? 'var(--sr-glass-bg-heavy)' : '#FFFFFF',
              border: isDark ? '1px solid rgba(255, 255, 255, 0.12)' : '1px solid #E2E8F0',
              borderRadius: '12px',
              color: isDark ? '#F5F5F7' : '#0F172A',
              fontSize: '12px',
              direction: 'rtl',
              fontFamily: 'Vazirmatn',
              boxShadow: isDark ? '0 12px 32px rgba(0,0,0,0.45)' : '0 10px 25px -5px rgba(0,0,0,0.1)',
            }}
          />
          <Bar stackId="sales" dataKey="net" name="ریال خالص" fill="url(#barNetGrad)" radius={[0, 0, 2, 2]} maxBarSize={32} />
          <Bar stackId="sales" dataKey="promo" name="پروموشن و تخفیف" fill="url(#barGrossGrad)" radius={[6, 6, 0, 0]} maxBarSize={32} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )

  return (
    <DepthChartCard
      core={core}
      className={`rounded-[24px] border transition-colors ${
        isDark
          ? 'bg-[var(--sr-bg-surface)] border-white/[0.06] shadow-[0_8px_30px_rgba(0,0,0,0.35)] text-slate-100'
          : 'bg-white border-slate-200/90 shadow-[0_4px_24px_rgba(15,23,42,0.05)] text-slate-900'
      }`}
      header={
        <div className={`flex items-center justify-between pb-3 border-b gap-2 flex-wrap ${isDark ? 'border-white/[0.06]' : 'border-slate-100'}`}>
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 size={16} className={isCh ? (isDark ? 'text-sky-400' : 'text-sky-600') : (isDark ? 'text-emerald-400' : 'text-emerald-600')} />
              <h2 className={`text-base font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>روند فروش ماهانه</h2>
            </div>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>ریال خالص و فروش ناخالص · میلیارد ریال</p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5">
              <span className={`w-2.5 h-2.5 rounded-full ${isCh ? 'bg-sky-400' : 'bg-[#10B981]'}`} />
              <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>ریال خالص</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className={`w-2.5 h-2.5 rounded-full ${isCh ? 'bg-indigo-400' : 'bg-[#06B6D4]'}`} />
              <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>فروش ناخالص</span>
            </div>
            <FocusLensTrigger onClick={() => setLensOpen(true)} />
          </div>
        </div>
      }
    >
      {renderChart('h-[280px]')}

      <FocusLensModal
        open={lensOpen}
        onClose={() => setLensOpen(false)}
        title="روند فروش ماهانه"
        subtitle="ریال خالص و فروش ناخالص · میلیارد ریال"
      >
        {renderChart('h-[520px]')}
      </FocusLensModal>
    </DepthChartCard>
  )
}

export function SalesShareCard({ p }) {
  return <ShareHorizontalBarCard p={p} defaultBy="branch" />
}

const prevMonthKey = (ym) => (Number(ym.slice(4)) > 1 ? `${ym.slice(0, 4)}${String(Number(ym.slice(4)) - 1).padStart(2, '0')}` : null)
const spanOf = (ym, lastDay) => ({ start: `${ym.slice(0, 4)}/${ym.slice(4)}/01`, end: `${ym.slice(0, 4)}/${ym.slice(4)}/${String(lastDay).padStart(2, '0')}` })

export function DeltaBadge({ cur, prev }) {
  if (!(prev > 0)) return <span className="text-slate-400">—</span>
  const d = cur / prev - 1
  const up = d >= 0
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-md border tabular-nums font-sans ${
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
        ? 'bg-[var(--sr-bg-surface)] border-white/[0.06] shadow-[0_8px_30px_rgba(0,0,0,0.35)] text-slate-100'
        : 'bg-white border-slate-200/90 shadow-[0_4px_24px_rgba(15,23,42,0.05)] text-slate-900'
    }`}>
      <div className={`flex items-center justify-between pb-3 border-b ${isDark ? 'border-white/[0.06]' : 'border-slate-100'}`}>
        <div>
          <h2 className={`text-base font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>مقایسه با ماه قبل</h2>
          <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {ready ? `${monthLabel(ym)}${span} در برابر ${monthLabel(pym)}${span}` : 'برای مقایسه به دو ماه متوالی داده نیاز است'}
          </p>
        </div>
        <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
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
                    <span className={`tabular-nums font-sans text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{fa(prevVal)}</span>
                    <DeltaBadge cur={c[key]} prev={b[key]} />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {partial && (
        <p className={`text-xs pt-2 border-t ${isDark ? 'text-slate-400 border-white/[0.06]' : 'text-slate-500 border-slate-100'}`}>
          ماه جاری کامل نیست؛ برای انصاف، همان روزهای ابتدای ماه قبل مقایسه می‌شود.
        </p>
      )}
    </div>
  )
}

export function DailyTrendCard({ days = [], month, core = 'kg' }) {
  const { isDark } = useAppearance()
  const isCh = core === 'ch'
  const lineClr = isCh ? '#0EA5E9' : '#10B981'
  const data = useMemo(
    () => days.map((r) => ({ ...r, value: (r.sum_rial_vat || 0) / 1e9 })),
    [days],
  )

  const peakPoint = useMemo(() => {
    if (!data.length) return null
    let best = null
    for (const pt of data) {
      if (!best || pt.value > best.value) best = pt
    }
    return best && best.value > 0 ? best : null
  }, [data])

  return (
    <div className={`rounded-[24px] p-5 sm:p-6 flex flex-col justify-between h-full border transition-colors ${
      isDark
        ? 'bg-[var(--sr-bg-surface)] border-white/[0.06] shadow-[0_8px_30px_rgba(0,0,0,0.35)] text-slate-100'
        : 'bg-white border-slate-200/90 shadow-[0_4px_24px_rgba(15,23,42,0.05)] text-slate-900'
    }`}>
      <div className={`flex items-center justify-between pb-3 border-b gap-2 flex-wrap ${isDark ? 'border-white/[0.06]' : 'border-slate-100'}`}>
        <div>
          <div className="flex items-center gap-2">
            <Activity size={16} className={isCh ? (isDark ? 'text-sky-400' : 'text-sky-600') : (isDark ? 'text-emerald-400' : 'text-emerald-600')} />
            <h2 className={`text-base font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>روند فروش روزانه</h2>
          </div>
          <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {month ? `روزهای ${monthLabel(month)} · میلیارد ریال` : 'روزهای دورهٔ انتخاب‌شده · میلیارد ریال'}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {peakPoint && (
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-0.5 rounded-full border tabular-nums ${
                isCh
                  ? isDark
                    ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                    : 'bg-sky-50 text-sky-800 border-sky-200'
                  : isDark
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : 'bg-emerald-50 text-emerald-800 border-emerald-200'
              }`}
              title={`اوج فروش روزانه: ${dayLabel(peakPoint.date)}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${isCh ? 'bg-sky-400' : 'bg-emerald-400'}`} />
              <span>اوج: {dayLabel(peakPoint.date)} · {fa(Number(peakPoint.value.toFixed(1)))} م.ر</span>
            </span>
          )}
          <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
            isDark ? 'text-slate-400 bg-white/[0.04] border-white/[0.06]' : 'text-slate-600 bg-slate-100 border-slate-200'
          }`}>
            Rial+Vat
          </span>
        </div>
      </div>

      <div className="w-full h-[240px] mt-4" dir="ltr" style={{ direction: 'ltr' }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 16, right: 10, left: -10, bottom: 0 }}>
            <defs>
              <linearGradient id="dailyAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={lineClr} stopOpacity="0.35" />
                <stop offset="100%" stopColor={lineClr} stopOpacity="0.01" />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.06)'} strokeDasharray="3 3" />
            <XAxis dataKey="date" reversed tickFormatter={dayLabel} axisLine={false} tickLine={false} minTickGap={30} tick={{ fill: isDark ? '#94A3B8' : '#475569', fontSize: 11, fontFamily: 'Vazirmatn' }} />
            <YAxis orientation="right" axisLine={false} tickLine={false} tickFormatter={(v) => fa(v)} width={50} tick={{ fill: isDark ? '#94A3B8' : '#475569', fontSize: 11, fontFamily: 'Vazirmatn' }} />
            <Tooltip
              formatter={(v) => [`${fa(v)} میلیارد ریال`, 'فروش']}
              labelFormatter={dayLabel}
              contentStyle={{
                backgroundColor: isDark ? 'var(--sr-glass-bg-heavy)' : '#FFFFFF',
                border: isDark ? '1px solid rgba(255, 255, 255, 0.12)' : '1px solid #E2E8F0',
                borderRadius: '12px',
                color: isDark ? '#F5F5F7' : '#0F172A',
                fontSize: '12px',
                direction: 'rtl',
                fontFamily: 'Vazirmatn',
                boxShadow: isDark ? '0 12px 32px rgba(0,0,0,0.45)' : '0 10px 25px -5px rgba(0,0,0,0.1)',
              }}
            />
            <Area
              type="monotone"
              dataKey="value"
              stroke={lineClr}
              fill="url(#dailyAreaGrad)"
              strokeWidth={2.5}
              strokeLinejoin="round"
              activeDot={{ r: 5, fill: lineClr, stroke: isDark ? '#090B0E' : '#FFFFFF', strokeWidth: 2 }}
            />
            {peakPoint && (
              <ReferenceDot
                x={peakPoint.date}
                y={peakPoint.value}
                r={5.5}
                fill={lineClr}
                stroke={isDark ? '#14171D' : '#FFFFFF'}
                strokeWidth={2.5}
                isFront
              />
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
