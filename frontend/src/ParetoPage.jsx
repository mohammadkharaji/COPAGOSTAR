import { useState } from 'react'
import { CircleDollarSign, Users, Award, TrendingUp } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useAppearance } from './AppearanceContext'
import { useApi } from './api'
import { fa } from './format'
import { rtlXAxisProps, rtlYAxisProps } from './RtlChartAxes'
import { AppleCard, AppleKpiCard, ChartTip, pct, rial, Status, Table } from './ui'

export const PARETO_NAMES = { customer: 'مشتری', product: 'کالا', visitor: 'ویزیتور', branch: 'شعبه', day: 'روز' }

export function ParetoPage({ p, openCustomer, openVisitor, openProfile }) {
  const { isDark } = useAppearance()
  const [by, setBy] = useState('customer')
  const [th, setTh] = useState('0.8')
  const r = useApi('/pareto', { ...p, by, threshold: th })
  const rowOpen = by === 'customer' ? (x) => openCustomer(x.code) : by === 'visitor' ? (x) => openVisitor(x.code)
    : by === 'branch' ? (x) => openProfile('branch', x.code) : by === 'product' ? (x) => openProfile('product', x.name) : undefined
  return (
    <div className="w-full max-w-[1600px] mx-auto space-y-5">
      {/* Apple Glass Floating Filter Bar */}
      <div className="glass-surface rounded-3xl p-3.5 sm:p-4 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <span className="text-xs font-bold text-[var(--text-secondary)]">بُعد پارتو:</span>
          <div className="glass-inset flex items-center gap-1 p-1 rounded-full flex-wrap">
            {Object.entries(PARETO_NAMES).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setBy(k)}
                className={`px-3.5 sm:px-4 py-2 min-h-[40px] rounded-full text-xs font-semibold transition-all cursor-pointer ${
                  by === k
                    ? 'bg-[#0A84FF] text-white shadow-[0_2px_10px_rgba(10,132,255,0.35)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-[var(--text-secondary)]">آستانه پارتو:</span>
          <div className="glass-inset flex items-center gap-1 p-1 rounded-full">
            {['0.5', '0.7', '0.8', '0.9'].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setTh(v)}
                className={`px-3.5 py-2 min-h-[40px] rounded-full text-xs font-bold tabular-nums transition-all cursor-pointer ${
                  th === v
                    ? 'bg-[#0A84FF] text-white shadow-[0_2px_10px_rgba(10,132,255,0.35)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {pct(Number(v), 0)}
              </button>
            ))}
          </div>
        </div>
      </div>

      <Status state={r}>{(j) => (
        <>
          {/* 4 Compact Apple Glass KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 w-full">
            <AppleKpiCard
              label="جمع فروش عادی"
              value={rial(j.total_rial)}
              unit="ریال · بدون پروموشن و مرجوعی"
              icon={CircleDollarSign}
              tone="teal"
            />
            <AppleKpiCard
              label={`تعداد کل (${PARETO_NAMES[by]})`}
              value={fa(j.count)}
              unit={`کل ردیف‌های ${PARETO_NAMES[by]}`}
              icon={Users}
              tone="blue"
            />
            <AppleKpiCard
              label={`تعداد پارتو (تا ${pct(j.threshold, 0)} فروش)`}
              value={fa(j.pareto_count)}
              unit={`${PARETO_NAMES[by]}‌های سازندهٔ هسته فروش`}
              icon={Award}
              tone="green"
            />
            <AppleKpiCard
              label="درصد تعداد پارتو"
              value={pct(j.pareto_count_percent, 1)}
              unit={`از کل ${PARETO_NAMES[by]}‌ها`}
              icon={TrendingUp}
              tone="amber"
            />
          </div>

          {/* Pareto Top-20 Visual + Cumulative Share Split Charts (No Dual Axis) */}
          {j.items?.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <AppleCard title={`توزیع فروش ۲۰ ${PARETO_NAMES[by]} برتر`} subtitle="میله‌های سبز جزو آستانه پارتو هستند">
                <div className="h-[230px] w-full" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={j.items.slice(0, 20)} margin={{ top: 10, right: 12, left: 6, bottom: 28 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148, 163, 184, 0.12)" />
                      <XAxis {...rtlXAxisProps(isDark, { dataKey: 'name', interval: 0, angle: -25, textAnchor: 'start', tick: { fill: isDark ? '#94A3B8' : '#475569', fontSize: 10, fontFamily: 'Vazirmatn' } })} />
                      <YAxis {...rtlYAxisProps(isDark, { tickFormatter: (v) => rial(v), width: 68 })} />
                      <Tooltip content={<ChartTip unit="ریال" />} />
                      <Bar dataKey="sales_rial" name="فروش عادی" radius={[6, 6, 0, 0]} maxBarSize={28}>
                        {j.items.slice(0, 20).map((entry) => (
                          <Cell key={entry.rank} fill={entry.rank <= j.pareto_count ? (isDark ? '#30D158' : '#16A34A') : '#64748B'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </AppleCard>

              <AppleCard title="رشد سهم تجمعی پارتو (٪)" subtitle={`سهم تجمعی تا آستانه ${pct(j.threshold, 0)}`}>
                <div className="h-[230px] w-full" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={j.items.slice(0, 20).map((x) => ({ ...x, cum_pct: Number(((x.cum_share || 0) * 100).toFixed(1)) }))}
                      margin={{ top: 10, right: 12, left: 6, bottom: 28 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148, 163, 184, 0.12)" />
                      <XAxis {...rtlXAxisProps(isDark, { dataKey: 'rank', interval: 1 })} />
                      <YAxis {...rtlYAxisProps(isDark, { domain: [0, 100], tickFormatter: (v) => `${v}٪`, width: 48 })} />
                      <Tooltip content={<ChartTip valueFn={(v) => `${v}٪`} />} />
                      <Bar dataKey="cum_pct" name="سهم تجمعی" fill="#0A84FF" radius={[6, 6, 0, 0]} maxBarSize={24} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </AppleCard>
            </div>
          )}

          {/* Pareto Table Bento */}
          <AppleCard
            title={`جدول تحلیل پارتو ${PARETO_NAMES[by]}`}
            subtitle={rowOpen ? `برای دیدن پروفایل، روی ${PARETO_NAMES[by]} کلیک کنید · ردیف‌های دارای نشان سبز شامل قانون پارتو هستند` : 'فقط فروش عادی؛ پروموشن و مرجوعی حذف است'}
            badge={`${j.items?.length ?? 0} ردیف`}
          >
            <Table
              name={`پارتو-${by}`}
              rows={j.items}
              pageSize={50}
              highlight={(x) => x.rank <= j.pareto_count}
              rowClassName={(x) => {
                if (x.rank === 1) return 'podium-gold border-r-4 border-r-[#FF9F0A]'
                if (x.rank === 2) return 'podium-silver border-r-4 border-r-[#0A84FF]'
                if (x.rank === 3) return 'podium-bronze border-r-4 border-r-[#30D158]'
                return ''
              }}
              onRow={rowOpen}
              columns={[
                {
                  label: 'رتبه',
                  render: (x) => {
                    if (x.rank === 1) {
                      return (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-[#FF9F0A]/20 text-[#D97706] dark:text-[#FF9F0A] border border-[#FF9F0A]/40 shadow-xs tabular-nums">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#FF9F0A] animate-pulse" />
                          #{fa(1)}
                        </span>
                      )
                    }
                    if (x.rank === 2) {
                      return (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-[#0A84FF]/20 text-[#0A84FF] dark:text-[#60A5FA] border border-[#0A84FF]/40 shadow-xs tabular-nums">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#0A84FF]" />
                          #{fa(2)}
                        </span>
                      )
                    }
                    if (x.rank === 3) {
                      return (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-[#30D158]/20 text-[#16A34A] dark:text-[#30D158] border border-[#30D158]/40 shadow-xs tabular-nums">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#30D158]" />
                          #{fa(3)}
                        </span>
                      )
                    }
                    return <span className="tabular-nums text-[var(--text-muted)] font-medium px-2">{fa(x.rank)}</span>
                  },
                  value: (x) => x.rank,
                },
                ...(by === 'day' || by === 'branch' ? [] : [{ label: 'کد', render: (x) => <span className="tabular-nums">{x.code}</span>, value: (x) => String(x.code) }]),
                {
                  label: PARETO_NAMES[by],
                  render: (x) => {
                    if (x.rank === 1) {
                      return (
                        <div className="flex items-center gap-2">
                          <span className={`font-bold ${isDark ? 'text-[#FF9F0A]' : 'text-[#D97706]'}`}>{x.name}</span>
                          <span className="text-[10px] font-black px-1.5 py-0.5 rounded-md bg-[#FF9F0A]/20 text-[#D97706] dark:text-[#FF9F0A] border border-[#FF9F0A]/30">پیشتاز</span>
                        </div>
                      )
                    }
                    if (x.rank === 2) {
                      return (
                        <div className="flex items-center gap-2">
                          <span className={`font-bold ${isDark ? 'text-[#60A5FA]' : 'text-[#0A84FF]'}`}>{x.name}</span>
                          <span className="text-[10px] font-black px-1.5 py-0.5 rounded-md bg-[#0A84FF]/20 text-[#0A84FF] dark:text-[#60A5FA] border border-[#0A84FF]/30">رتبه ۲</span>
                        </div>
                      )
                    }
                    if (x.rank === 3) {
                      return (
                        <div className="flex items-center gap-2">
                          <span className={`font-bold ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>{x.name}</span>
                          <span className="text-[10px] font-black px-1.5 py-0.5 rounded-md bg-[#30D158]/20 text-[#16A34A] dark:text-[#30D158] border border-[#30D158]/30">رتبه ۳</span>
                        </div>
                      )
                    }
                    return <span className="font-semibold text-[var(--text-primary)]">{x.name}</span>
                  },
                  value: (x) => String(x.name ?? ''),
                },
                {
                  label: 'فروش (ریال)',
                  render: (x) => {
                    const colorClass =
                      x.rank === 1 ? (isDark ? 'text-[#FF9F0A] font-black' : 'text-[#D97706] font-black') :
                      x.rank === 2 ? (isDark ? 'text-[#60A5FA] font-black' : 'text-[#0A84FF] font-black') :
                      x.rank === 3 ? (isDark ? 'text-[#30D158] font-black' : 'text-[#16A34A] font-black') :
                      (isDark ? 'text-[#30D158] font-bold' : 'text-[#16A34A] font-bold')
                    return <span className={`tabular-nums ${colorClass}`}>{rial(x.sales_rial)}</span>
                  },
                  value: (x) => x.sales_rial,
                },
                {
                  label: 'سهم فروش',
                  render: (x) => {
                    const colorClass =
                      x.rank === 1 ? (isDark ? 'text-[#FF9F0A] font-bold' : 'text-[#D97706] font-bold') :
                      x.rank === 2 ? (isDark ? 'text-[#60A5FA] font-bold' : 'text-[#0A84FF] font-bold') :
                      x.rank === 3 ? (isDark ? 'text-[#30D158] font-bold' : 'text-[#16A34A] font-bold') :
                      'font-medium'
                    return <span className={`tabular-nums ${colorClass}`}>{pct(x.share, 2)}</span>
                  },
                  value: (x) => x.share * 100,
                  unit: '٪',
                },
                {
                  label: 'سهم تجمعی',
                  render: (x) => {
                    const colorClass =
                      x.rank === 1 ? (isDark ? 'text-[#FF9F0A] font-bold' : 'text-[#D97706] font-bold') :
                      x.rank === 2 ? (isDark ? 'text-[#60A5FA] font-bold' : 'text-[#0A84FF] font-bold') :
                      x.rank === 3 ? (isDark ? 'text-[#30D158] font-bold' : 'text-[#16A34A] font-bold') :
                      (x.rank <= j.pareto_count ? (isDark ? 'text-[#30D158] font-semibold' : 'text-[#16A34A] font-semibold') : 'font-semibold')
                    return <span className={`tabular-nums ${colorClass}`}>{pct(x.cum_share, 1)}</span>
                  },
                  value: (x) => x.cum_share * 100,
                  unit: '٪',
                },
              ]}
            />
          </AppleCard>
        </>
      )}</Status>
    </div>
  )
}
