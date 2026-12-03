import { useState } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Award, Calendar, CircleDollarSign, FileText, Layers, Package, RotateCcw, TrendingUp, UserCheck, Users } from 'lucide-react'
import { useApi } from './api'
import { useAppearance } from './AppearanceContext'
import { dayLabel, fa, fa2, monthName } from './format'
import { AppleCard, AppleKpiCard, ChartTip, pct, rial, Status, Table } from './ui'
import { SplitPie } from './VisitorPage'

const billions = (v) => v / 1e9

export const GROWTH_LABELS = { month: 'ماهانه', season: 'فصلی', half: '۶ماهه' }
export const PROFILE_LABELS_FULL = { branch: 'شعبه', brand: 'برند', group: 'لاین', product: 'کالا' }
export const PROFILE_SPLITS = { branch: 'شعبه', brand: 'برند', group: 'لاین', grade: 'گرید مشتری', region: 'منطقه' }

export function ProfileCommon({ j, back, openCustomer, openVisitor }) {
  const { isDark } = useAppearance()
  const [chartMetric, setChartMetric] = useState('sales')
  const months = (j.months ?? []).map((m) => ({
    ...m,
    gross: billions(m.sales_rial),
    cartons: Math.round(m.sales_cartons ?? m.sum_qty ?? 0),
  }))
  const days = (j.days ?? []).map((d) => ({
    ...d,
    gross: billions(d.sales_rial),
    cartons: Math.round(d.sum_qty ?? 0),
  }))
  const totalCartons = Math.round(j.sales_cartons ?? j.sum_qty ?? 0)
  return (
    <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 space-y-5">
      {/* Apple Glass Hero Header */}
      <div className="glass-surface rounded-3xl p-4 sm:p-5 flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-3 sm:gap-4 flex-wrap">
          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-[#0A84FF] flex items-center justify-center text-white font-black text-lg shadow-[0_4px_16px_rgba(10,132,255,0.35)]">
            {PROFILE_LABELS_FULL[j.by]?.[0] ?? 'پ'}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="glass-pill rounded-full px-2.5 py-0.5 text-[11px] font-bold text-[#0A84FF]">
                پروفایل {PROFILE_LABELS_FULL[j.by]}
              </span>
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-[var(--text-primary)]">{j.key}</h1>
            </div>
            <div className="flex items-center gap-3 sm:gap-4 mt-1 text-xs flex-wrap text-[var(--text-secondary)]">
              <span>سهم از فروش هسته: <b className={`font-bold tabular-nums ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>{pct(j.share, 2)}</b></span>
              <span>•</span>
              <span>سهم تعداد: <b className="font-bold tabular-nums text-[#BF5AF2]">{pct(j.carton_share ?? 0, 2)}</b></span>
              <span>•</span>
              <span>اولین فروش دوره: <b className="text-[var(--text-primary)] tabular-nums">{j.first_sale ?? '—'}</b></span>
              <span>•</span>
              <span>آخرین فروش دوره: <b className="text-[var(--text-primary)] tabular-nums">{j.last_sale ?? '—'}</b></span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={back}
          className="glass-pill rounded-full px-4 py-2 text-xs font-bold text-[var(--text-primary)] hover:bg-[#0A84FF]/10 transition-all flex items-center gap-1.5 cursor-pointer"
        >
          <span>← بازگشت</span>
        </button>
      </div>

      {/* 12 Compact Apple Glass KPI Cards in Symmetrical Rows */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3 w-full">
        <AppleKpiCard label="فروش عادی" value={rial(j.sales_rial)} unit="ریال" icon={CircleDollarSign} tone="teal" />
        <AppleKpiCard label="ریال خالص" value={rial(j.net_rial)} unit="خالص از پروموشن" icon={Award} tone="green" />
        <AppleKpiCard label="تعداد کالا فروش" value={fa(totalCartons)} unit={`سهم ${pct(j.carton_share ?? 0, 1)} از کل هسته`} icon={Package} tone="violet" />
        <AppleKpiCard label="میانگین تعداد هر فاکتور" value={j.avg_invoice_cartons == null ? '—' : fa2(j.avg_invoice_cartons)} unit="عدد در هر فاکتور" icon={Package} tone="amber" />
        <AppleKpiCard label="فاکتور فروش" value={fa(j.sales_invoices)} unit="فقره فاکتور" icon={FileText} tone="blue" />
        <AppleKpiCard label="مشتری خریدار" value={fa(j.buying_customers)} unit="مشتری یکتا" icon={Users} tone="teal" />
        <AppleKpiCard label="روز دارای فروش" value={fa(j.active_days)} unit="روز فعال" icon={Calendar} tone="green" />
        <AppleKpiCard label="سطر فاکتور" value={fa(j.sales_lines)} unit={`میانگین ${fa2(j.avg_lines_per_invoice)} سطر در فاکتور`} icon={Layers} tone="amber" />
        <AppleKpiCard label="میانگین هر فاکتور" value={j.avg_invoice_rial == null ? '—' : rial(j.avg_invoice_rial)} unit="ریال" icon={CircleDollarSign} tone="blue" />
        <AppleKpiCard label="میانگین هر مشتری" value={j.avg_customer_rial == null ? '—' : rial(j.avg_customer_rial)} unit="ریال" icon={UserCheck} tone="teal" />
        <AppleKpiCard label="درصد مرجوعی" value={pct(j.return_percent, 2)} unit="از فروش عادی" icon={RotateCcw} tone="red" />
        <AppleKpiCard label="درصد تخفیف" value={pct(j.discount_percent, 2)} unit="از فروش عادی" icon={TrendingUp} tone="pink" />
      </div>

      {/* Monthly & Daily Trend Bento Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 w-full items-start">
        <AppleCard
          title="روند ماهانه"
          subtitle={chartMetric === 'cartons' ? 'تعداد کالا معادل فروش' : 'فروش عادی به میلیارد ریال'}
          badge={chartMetric === 'cartons' ? 'تعداد' : 'ماهانه'}
          action={
            <div className="glass-inset flex items-center gap-1 p-1 rounded-full">
              <button type="button" onClick={() => setChartMetric('sales')} className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${chartMetric === 'sales' ? 'bg-[#0A84FF] text-white shadow-xs' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>ریالی</button>
              <button type="button" onClick={() => setChartMetric('cartons')} className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${chartMetric === 'cartons' ? 'bg-[#BF5AF2] text-white shadow-xs' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>تعداد</button>
            </div>
          }
        >
          <div className="h-72 w-full mt-2" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={months} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                <defs>
                  <linearGradient id="emeraldProfileMonthlyBar" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0A84FF" />
                    <stop offset="100%" stopColor="#0066CC" />
                  </linearGradient>
                  <linearGradient id="violetProfileMonthlyBar" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#BF5AF2" />
                    <stop offset="100%" stopColor="#9333EA" />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="rgba(148, 163, 184, 0.12)" strokeDasharray="3 3" />
                <XAxis dataKey="year_month" reversed tickFormatter={monthName} tickLine={false} axisLine={false} tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12, fontFamily: 'Vazirmatn' }} />
                <YAxis orientation="right" tickFormatter={(v) => fa(v)} tickLine={false} axisLine={false} width={58} tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12, fontFamily: 'Vazirmatn' }} />
                <Tooltip content={<ChartTip labelFn={monthName} unit={chartMetric === 'cartons' ? 'تعداد' : 'میلیارد ریال'} />} cursor={{ fill: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(10,132,255,0.05)' }} />
                <Bar dataKey={chartMetric === 'cartons' ? 'cartons' : 'gross'} name={chartMetric === 'cartons' ? 'تعداد کالا' : 'فروش عادی'} fill={chartMetric === 'cartons' ? 'url(#violetProfileMonthlyBar)' : 'url(#emeraldProfileMonthlyBar)'} radius={[6, 6, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </AppleCard>

        <AppleCard
          title="روند روزانه"
          subtitle={chartMetric === 'cartons' ? 'تعداد کالا روزانه' : 'فروش عادی به میلیارد ریال'}
          badge={chartMetric === 'cartons' ? 'تعداد' : 'روزانه'}
        >
          {!days.length ? (
            <div className="text-center py-12 text-xs text-[var(--text-muted)]">در این بازه فروشی ثبت نشده است.</div>
          ) : (
            <div className="h-72 w-full mt-2" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={days} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                  <defs>
                    <linearGradient id="emeraldProfileDailyGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0A84FF" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="#0A84FF" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="violetProfileDailyGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#BF5AF2" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="#BF5AF2" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="rgba(148, 163, 184, 0.12)" strokeDasharray="3 3" />
                  <XAxis dataKey="date" reversed tickFormatter={dayLabel} tickLine={false} axisLine={false} tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11, fontFamily: 'Vazirmatn' }} />
                  <YAxis orientation="right" tickFormatter={(v) => fa(v)} tickLine={false} axisLine={false} width={58} tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12, fontFamily: 'Vazirmatn' }} />
                  <Tooltip content={<ChartTip labelFn={dayLabel} unit={chartMetric === 'cartons' ? 'تعداد' : 'میلیارد ریال'} />} />
                  <Area
                    type="monotone"
                    dataKey={chartMetric === 'cartons' ? 'cartons' : 'gross'}
                    name={chartMetric === 'cartons' ? 'تعداد کالا' : 'فروش عادی'}
                    stroke={chartMetric === 'cartons' ? '#BF5AF2' : '#0A84FF'}
                    strokeWidth={2.5}
                    activeDot={{ r: 5, stroke: isDark ? '#07090E' : '#FFFFFF', strokeWidth: 2 }}
                    fill={chartMetric === 'cartons' ? 'url(#violetProfileDailyGrad)' : 'url(#emeraldProfileDailyGrad)'}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </AppleCard>
      </div>

      {/* Donut Charts Bento Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4.5 w-full items-stretch">
        {Object.entries(PROFILE_SPLITS)
          .filter(([key]) => key !== j.by)
          .map(([key, label]) => (
            <SplitPie key={key} title={`سهم ${label}`} rows={j[`split_${key}`] ?? []} />
          ))}
      </div>

      {/* Top Tables Bento Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 w-full items-start">
        <AppleCard title="ویزیتورهای برتر" subtitle="برای دیدن پروفایل روی ردیف کلیک کنید">
          <Table name={`ویزیتور-${j.key}`} rows={j.visitors ?? []} onRow={(x) => openVisitor(x.code)} columns={[
            { label: 'کد', render: (x) => <span className="tabular-nums">{x.code}</span>, value: (x) => String(x.code) },
            { label: 'نام', render: (x) => <span className="font-semibold text-[var(--text-primary)]">{x.name ?? '—'}</span>, value: (x) => String(x.name ?? '') },
            { label: 'فروش', render: (x) => <span className={`tabular-nums font-bold ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>{rial(x.sales_rial)}</span>, value: (x) => x.sales_rial },
            { label: 'تعداد', render: (x) => <span className="tabular-nums font-bold text-[#BF5AF2]">{fa(Math.round(x.sum_qty || 0))}</span>, value: (x) => x.sum_qty || 0 },
            { label: 'مشتری', render: (x) => <span className="tabular-nums">{fa(x.customers)}</span>, value: (x) => x.customers },
          ]} />
        </AppleCard>

        <AppleCard title="مشتریان برتر" subtitle="برای دیدن پروفایل روی ردیف کلیک کنید">
          <Table name={`مشتری-${j.key}`} rows={j.customers ?? []} onRow={(x) => openCustomer(x.code)} columns={[
            { label: 'کد', render: (x) => <span className="tabular-nums">{x.code}</span>, value: (x) => String(x.code) },
            { label: 'نام مشتری', render: (x) => <span className="font-semibold text-[var(--text-primary)]">{x.name ?? '—'}</span>, value: (x) => String(x.name ?? '') },
            { label: 'فروش', render: (x) => <span className={`tabular-nums font-bold ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>{rial(x.sales_rial)}</span>, value: (x) => x.sales_rial },
            { label: 'تعداد', render: (x) => <span className="tabular-nums font-bold text-[#BF5AF2]">{fa(Math.round(x.sum_qty || 0))}</span>, value: (x) => x.sum_qty || 0 },
            { label: 'فاکتور', render: (x) => <span className="tabular-nums">{fa(x.invoices)}</span>, value: (x) => x.invoices },
          ]} />
        </AppleCard>
      </div>

      {j.products?.length > 0 && (
        <AppleCard title="کالاهای برتر" subtitle="۱۵ کالای پرفروش" badge="کالاها">
          <Table name={`کالا-${j.key}`} rows={j.products} columns={[
            { label: 'کالا', render: (x) => <span className="font-semibold text-[var(--text-primary)]">{x.name}</span>, value: (x) => String(x.name ?? '') },
            { label: 'فروش', render: (x) => <span className={`tabular-nums font-bold ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>{rial(x.sales_rial)}</span>, value: (x) => x.sales_rial },
            { label: 'تعداد', render: (x) => <span className="tabular-nums font-bold text-[#BF5AF2]">{fa(Math.round(x.qty || 0))}</span>, value: (x) => x.qty },
          ]} />
        </AppleCard>
      )}
    </div>
  )
}

export function ProfileDirectory({ p, openProfile }) {
  const { isDark } = useAppearance()
  const [by, setBy] = useState('branch')
  const [chartMetric, setChartMetric] = useState('sales')
  const r = useApi('/breakdown', { ...p, by, limit: 100 })
  const labels = { branch: 'شعبه', brand: 'برند', group: 'لاین', product: 'کالا' }

  return (
    <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 space-y-5">
      {/* Apple Glass Floating Filter Bar */}
      <div className="glass-surface rounded-3xl p-3 sm:p-4 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <span className="text-xs font-bold text-[var(--text-secondary)]">نوع پروفایل:</span>
          <div className="glass-inset flex items-center gap-1 p-1 rounded-full flex-wrap">
            {Object.entries(labels).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setBy(k)}
                className={`px-3.5 sm:px-4 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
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
        <span className="text-xs font-medium hidden sm:inline text-[var(--text-secondary)]">
          برای مشاهدهٔ تحلیل تفصیلی هر مورد روی ردیف آن کلیک کنید
        </span>
      </div>

      <Status state={r}>{(rows) => {
        const totalSales = rows.reduce((s, x) => s + (x.sales_rial || 0), 0)
        const totalCartons = rows.reduce((s, x) => s + (x.sum_qty || 0), 0)
        const totalInvoices = rows.reduce((s, x) => s + (x.invoice_count || 0), 0)
        const avgCartonsPerInvoice = totalInvoices > 0 ? totalCartons / totalInvoices : 0
        const topChart = rows.slice(0, 12).map((x) => ({
          name: String(x.key),
          gross: Number(((x.sales_rial || 0) / 1e9).toFixed(2)),
          cartons: Math.round(x.sum_qty || 0),
        }))
        return (
          <div className="space-y-5">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3 w-full">
              <AppleKpiCard label="جمع فروش عادی" value={rial(totalSales)} unit={`${billions(totalSales).toFixed(1)} میلیارد ریال`} icon={CircleDollarSign} tone="teal" />
              <AppleKpiCard label="جمع تعداد کالا" value={fa(Math.round(totalCartons))} unit="قلم کالا معادل فروش" icon={Package} tone="violet" />
              <AppleKpiCard label="تعداد فاکتورها" value={fa(totalInvoices)} unit={`${fa(rows.length)} ${labels[by]}`} icon={FileText} tone="blue" />
              <AppleKpiCard label="میانگین تعداد هر فاکتور" value={fa2(avgCartonsPerInvoice)} unit="عدد در هر فاکتور" icon={TrendingUp} tone="amber" />
            </div>

            {topChart.length > 0 && (
              <AppleCard
                title={`مقایسه ${labels[by]}‌های برتر`}
                subtitle={chartMetric === 'cartons' ? 'تعداد کالا (۱۲ مورد برتر)' : 'فروش عادی به میلیارد ریال (۱۲ مورد برتر)'}
                badge={chartMetric === 'cartons' ? 'تعداد' : 'ریالی'}
                action={
                  <div className="glass-inset flex items-center gap-1 p-1 rounded-full">
                    <button type="button" onClick={() => setChartMetric('sales')} className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${chartMetric === 'sales' ? 'bg-[#0A84FF] text-white shadow-xs' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>فروش ریالی</button>
                    <button type="button" onClick={() => setChartMetric('cartons')} className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${chartMetric === 'cartons' ? 'bg-[#BF5AF2] text-white shadow-xs' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'}`}>تعداد کالا</button>
                  </div>
                }
              >
                <div className="h-72 w-full mt-2" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={topChart} margin={{ top: 8, right: 8, left: 8, bottom: 20 }}>
                      <defs>
                        <linearGradient id="emeraldDirBar" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#0A84FF" />
                          <stop offset="100%" stopColor="#0066CC" />
                        </linearGradient>
                        <linearGradient id="violetDirBar" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#BF5AF2" />
                          <stop offset="100%" stopColor="#9333EA" />
                        </linearGradient>
                      </defs>
                      <CartesianGrid vertical={false} stroke="rgba(148, 163, 184, 0.12)" strokeDasharray="3 3" />
                      <XAxis dataKey="name" reversed tickLine={false} axisLine={false} interval={0} angle={-20} textAnchor="end" height={55} tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11, fontFamily: 'Vazirmatn' }} />
                      <YAxis orientation="right" tickFormatter={(v) => fa(v)} tickLine={false} axisLine={false} width={58} tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12, fontFamily: 'Vazirmatn' }} />
                      <Tooltip content={<ChartTip unit={chartMetric === 'cartons' ? 'تعداد' : 'میلیارد ریال'} />} cursor={{ fill: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(10,132,255,0.05)' }} />
                      <Bar dataKey={chartMetric === 'cartons' ? 'cartons' : 'gross'} name={chartMetric === 'cartons' ? 'تعداد کالا' : 'فروش عادی'} fill={chartMetric === 'cartons' ? 'url(#violetDirBar)' : 'url(#emeraldDirBar)'} radius={[6, 6, 0, 0]} maxBarSize={34} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </AppleCard>
            )}

            <AppleCard
              title={`فهرست ${labels[by]}‌ها`}
              subtitle="برای مشاهدهٔ جزئیات و شاخص‌های کامل، روی هر ردیف کلیک کنید"
              badge={`${rows.length} ردیف`}
            >
              <Table
                name={`فهرست-${by}`}
                rows={rows}
                onRow={(x) => openProfile(by, x.key)}
                columns={[
                  { label: labels[by], render: (x) => <span className="font-semibold text-[var(--text-primary)]">{String(x.key)}</span>, value: (x) => String(x.key) },
                  { label: 'فروش عادی', render: (x) => <span className={`tabular-nums font-bold ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>{rial(x.sales_rial)}</span>, value: (x) => x.sales_rial },
                  { label: 'ریال خالص', render: (x) => <span className="tabular-nums font-medium text-[var(--text-secondary)]">{rial(x.net_rial)}</span>, value: (x) => x.net_rial },
                  { label: 'تعداد کالا', render: (x) => <span className="tabular-nums font-bold text-[#BF5AF2]">{fa(Math.round(x.sum_qty || 0))}</span>, value: (x) => x.sum_qty || 0 },
                  { label: 'سهم تعداد', render: (x) => <span className="tabular-nums">{pct(totalCartons > 0 ? (x.sum_qty || 0) / totalCartons : 0, 1)}</span>, value: (x) => (totalCartons > 0 ? ((x.sum_qty || 0) / totalCartons) * 100 : 0), unit: '٪' },
                  { label: 'فاکتور', render: (x) => <span className="tabular-nums">{fa(x.invoice_count)}</span>, value: (x) => x.invoice_count },
                  { label: 'مشتری فعال', render: (x) => <span className="tabular-nums">{fa(x.active_customers)}</span>, value: (x) => x.active_customers },
                ]}
              />
            </AppleCard>
          </div>
        )
      }}</Status>
    </div>
  )
}

export function ProfilePage({ p, arg, openProfile, back, openCustomer, openVisitor }) {
  const [by, key] = arg?.includes('~') ? arg.split('~') : ['', '']
  const r = useApi(`/profile/${encodeURIComponent(by)}/${encodeURIComponent(key)}`, { ...p }, Boolean(by && key))
  if (!by || !key) return <ProfileDirectory p={p} openProfile={openProfile} />
  if (r.error) {
    return (
      <div className="w-full max-w-[1600px] mx-auto p-6">
        <div className="rounded-2xl bg-[#FF453A]/10 border border-[#FF453A]/25 p-4 text-xs text-[#FF453A] flex items-center justify-between">
          <span>مورد یافت نشد.</span>
          <button className="glass-pill px-3 py-1 rounded-full text-[var(--text-primary)] font-bold cursor-pointer" type="button" onClick={back}>بازگشت</button>
        </div>
      </div>
    )
  }
  return <Status state={r}>{(j) => <ProfileCommon j={j} back={back} openCustomer={openCustomer} openVisitor={openVisitor} />}</Status>
}
