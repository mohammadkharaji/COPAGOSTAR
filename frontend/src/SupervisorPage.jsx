import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Award, Calendar, CircleDollarSign, Package, Percent, RotateCcw, TrendingUp, UserRound, Users } from 'lucide-react'
import { useApi } from './api'
import { useAppearance } from './AppearanceContext'
import { dayLabel, fa, fa2, monthName } from './format'
import { AppleCard, AppleKpiCard, ChartTip, pct, rial, Status, Table } from './ui'
import { PIE_COLORS, SplitPie, dash } from './VisitorPage'
import { ReturnsProfileCard, returnsArg } from './ReturnsPage'

const billions = (v) => v / 1e9

export function SupervisorList({ p, openSupervisor }) {
  const { isDark } = useAppearance()
  const r = useApi('/supervisor/list', p)
  return (
    <div className="w-full max-w-[1600px] mx-auto space-y-5">
      <Status state={r}>{(j) => {
        const rows = j.supervisors ?? []
        const sales = rows.reduce((s, x) => s + x.sales_rial, 0)
        const top = rows.slice(0, 15).map((x) => ({ ...x, label: x.name, gross: billions(x.sales_rial) }))
        return (
          <>
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5 sm:gap-3 w-full">
              <AppleKpiCard label="تعداد سرپرست فروش" value={fa(rows.length)} unit="نفر" icon={Users} tone="teal" />
              <AppleKpiCard label="جمع فروش عادی" value={rial(sales)} unit="ریال" icon={CircleDollarSign} tone="green" />
              <AppleKpiCard label="جمع تعداد کالا" value={fa(Math.round(rows.reduce((s, x) => s + (x.sum_qty || 0), 0)))} unit="قلم کالا" icon={Package} tone="violet" />
              <AppleKpiCard label="میانگین فروش هر سرپرست" value={rows.length ? rial(sales / rows.length) : '—'} unit="ریال" icon={TrendingUp} tone="blue" />
              <AppleKpiCard label="تعداد ویزیتورهای فعال" value={fa(rows.reduce((s, x) => s + (x.visitor_count || 0), 0))} unit="ویزیتور" icon={UserRound} tone="amber" />
              <AppleKpiCard label="مشتریان خریدار" value={fa(rows.reduce((s, x) => s + (x.buying_customers || 0), 0))} unit="مشتری" icon={Award} tone="pink" />
            </div>

            <AppleCard title="سرپرستان فروش برتر — ۱۵ مورد" subtitle="فروش عادی به میلیارد ریال" badge="۱۵ نفر برتر">
              <div className="h-80 w-full mt-2" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={top} margin={{ top: 8, right: 8, left: 8, bottom: 20 }}>
                    <defs>
                      <linearGradient id="supTopBar" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#14B8A6" />
                        <stop offset="100%" stopColor="#0F766E" />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke={isDark ? 'rgba(255,255,255,0.06)' : '#E5E5EA'} strokeDasharray="3 3" />
                    <XAxis dataKey="label" reversed tickLine={false} axisLine={false} interval={0} angle={-25} textAnchor="end" height={60} tick={{ fill: isDark ? '#94A3B8' : '#86868B', fontSize: 11, fontFamily: 'Vazirmatn' }} />
                    <YAxis orientation="right" tickFormatter={(v) => fa(v)} tickLine={false} axisLine={false} width={55} tick={{ fill: isDark ? '#94A3B8' : '#86868B', fontSize: 12, fontFamily: 'Vazirmatn' }} />
                    <Tooltip content={<ChartTip unit="میلیارد ریال" />} cursor={{ fill: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)' }} />
                    <Bar dataKey="gross" name="فروش عادی" fill="url(#supTopBar)" radius={[6, 6, 0, 0]} maxBarSize={32} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </AppleCard>

            <AppleCard title="جدول سرپرستان فروش" subtitle="برای دیدن پروفایل روی ردیف کلیک کنید؛ مرتب‌سازی روی هر سرتیتر">
              <Table name="جدول-سرپرستان" rows={rows} onRow={(x) => openSupervisor(x.name)} columns={[
                { label: 'رتبه', render: (x) => fa(x.rank), value: (x) => x.rank },
                { label: 'نام سرپرست', render: (x) => <span className="font-semibold">{x.name}</span>, value: (x) => x.name },
                { label: 'تعداد ویزیتور', render: (x) => fa(x.visitor_count), value: (x) => x.visitor_count },
                { label: 'تعداد شعبه', render: (x) => fa(x.branch_count), value: (x) => x.branch_count },
                { label: 'فروش عادی (ریال)', render: (x) => <span className="tabular-nums font-bold text-emerald-500">{rial(x.sales_rial)}</span>, value: (x) => x.sales_rial },
                { label: 'فروش خالص (ریال)', render: (x) => <span className="tabular-nums font-medium">{rial(x.net_rial)}</span>, value: (x) => x.net_rial },
                { label: 'تعداد قلم کالا', render: (x) => <span className="tabular-nums font-bold text-violet-400">{fa(Math.round(x.sum_qty || 0))}</span>, value: (x) => x.sum_qty || 0 },
                { label: 'تعداد فاکتور', render: (x) => fa(x.invoices), value: (x) => x.invoices },
                { label: 'مشتری فعال', render: (x) => fa(x.buying_customers), value: (x) => x.buying_customers },
                { label: 'سهم فروش', render: (x) => pct(x.share, 2), value: (x) => x.share * 100, unit: '٪' },
                { label: 'درصد مرجوعی', render: (x) => pct(x.return_percent, 2), value: (x) => x.return_percent * 100, unit: '٪' },
                { label: 'آخرین فروش', render: (x) => x.last_sale ?? '—', value: (x) => x.last_sale ?? '' },
              ]} />
            </AppleCard>
          </>
        )
      }}</Status>
    </div>
  )
}

export function SupervisorProfile({ p, kind, code, back, openCustomer, openReturns }) {
  const { isDark } = useAppearance()
  const r = useApi(`/supervisor/${kind}/${encodeURIComponent(code)}`, p)
  if (r.error) {
    return (
      <div className="w-full max-w-[1600px] mx-auto p-6">
        <div className="rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 p-5 text-sm flex items-center justify-between">
          <span>سرپرستی با این نام پیدا نشد.</span>
          <button type="button" className="px-4 py-2 rounded-xl bg-white border border-rose-200 text-rose-700 text-xs font-semibold" onClick={back}>
            بازگشت به فهرست
          </button>
        </div>
      </div>
    )
  }
  return (
    <div className="w-full max-w-[1600px] mx-auto space-y-5">
      <Status state={r}>{(j) => {
        const months = (j.months ?? []).map((m) => ({ ...m, gross: billions(m.sales_rial) }))
        const days = (j.days ?? []).map((d) => ({ ...d, gross: billions(d.sales_rial) }))
        const visitors = (j.visitors ?? []).map((x, idx) => ({ ...x, rank: idx + 1 }))
        const customers = (j.customers ?? []).map((x, idx) => ({ ...x, rank: idx + 1 }))
        const products = (j.products ?? []).map((x, idx) => ({ ...x, rank: idx + 1 }))
        return (
          <>
            {/* Hero Card */}
            <div className={`rounded-2xl sm:rounded-3xl border transition-all p-5 sm:p-6 overflow-hidden relative ${
              isDark
                ? 'bg-[#0B100E]/90 backdrop-blur-2xl border-teal-500/20 shadow-[0_12px_40px_rgba(0,0,0,0.5)]'
                : 'bg-white/95 backdrop-blur-xl border-slate-200/90 shadow-[0_8px_30px_rgb(0,0,0,0.04)]'
            }`}>
              <div className="absolute top-0 right-0 left-0 h-1.5 bg-gradient-to-r from-teal-500 via-emerald-400 to-teal-600 opacity-80" />
              <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 pb-5 border-b border-white/5">
                <div className="flex items-center gap-3.5 sm:gap-4.5 flex-1 min-w-0">
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-700 flex items-center justify-center text-white shadow-xl shadow-teal-900/30">
                    <UserRound size={28} className="text-white" />
                  </div>
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                        isDark ? 'bg-teal-500/15 text-teal-400 border border-teal-500/25' : 'bg-teal-50 text-teal-700 border border-teal-200'
                      }`}>
                        پروفایل سرپرست {j.kind === 'vip' ? 'ترید (VIP)' : 'فروش'}
                      </span>
                    </div>
                    <h1 className={`text-xl sm:text-2xl lg:text-3xl font-black tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      {j.name}
                    </h1>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0 flex-wrap">
                  <div className={`px-4 py-2.5 rounded-2xl border ${isDark ? 'bg-black/40 border-white/10' : 'bg-slate-50 border-slate-200'} flex items-center gap-3`}>
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                      <CircleDollarSign size={20} />
                    </div>
                    <div>
                      <span className={`text-[10px] block font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>فروش عادی دوره</span>
                      <span className={`text-base font-black tabular-nums ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                        {billions(j.sales_rial).toFixed(1)} <span className="text-xs font-normal">میلیارد ریال</span>
                      </span>
                    </div>
                  </div>
                  <div className={`px-4 py-2.5 rounded-2xl border ${isDark ? 'bg-black/40 border-white/10' : 'bg-slate-50 border-slate-200'} flex items-center gap-3`}>
                    <div className="w-9 h-9 rounded-xl bg-violet-500/15 text-violet-400 flex items-center justify-center shrink-0">
                      <Package size={20} />
                    </div>
                    <div>
                      <span className={`text-[10px] block font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>تعداد کالا</span>
                      <span className={`text-base font-black tabular-nums ${isDark ? 'text-violet-300' : 'text-violet-700'}`}>
                        {fa(Math.round(j.sum_qty || 0))} <span className="text-xs font-normal">قلم کالا</span>
                      </span>
                    </div>
                  </div>
                  <div className={`px-4 py-2.5 rounded-2xl border ${isDark ? 'bg-black/40 border-white/10' : 'bg-slate-50 border-slate-200'} flex items-center gap-3`}>
                    <div className="w-9 h-9 rounded-xl bg-teal-500/15 text-teal-400 flex items-center justify-center shrink-0">
                      <Users size={20} />
                    </div>
                    <div>
                      <span className={`text-[10px] block font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>ویزیتورها</span>
                      <span className={`text-base font-black tabular-nums ${isDark ? 'text-teal-300' : 'text-teal-700'}`}>
                        {fa(j.visitor_count)}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={back}
                    className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all shrink-0 shadow-xs ${
                      isDark ? 'bg-white/10 hover:bg-white/15 text-slate-100 border border-white/10' : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200'
                    }`}
                  >
                    <span>← بازگشت به فهرست</span>
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3.5 pt-5">
                <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-black/30 border-white/5' : 'bg-slate-50/80 border-slate-200'}`}>
                  <span className={`text-[11px] block font-medium mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>فاکتورها</span>
                  <span className={`text-sm font-bold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>{fa(j.invoices)} فقره</span>
                </div>
                <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-black/30 border-white/5' : 'bg-slate-50/80 border-slate-200'}`}>
                  <span className={`text-[11px] block font-medium mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>مشتری خریدار</span>
                  <span className={`text-sm font-bold ${isDark ? 'text-teal-300' : 'text-teal-700'}`}>{fa(j.buying_customers)}</span>
                </div>
                <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-black/30 border-white/5' : 'bg-slate-50/80 border-slate-200'}`}>
                  <span className={`text-[11px] block font-medium mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>بازه فروش</span>
                  <span className={`text-xs sm:text-sm font-medium block tabular-nums ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                    {j.first_sale ?? '—'} تا {j.last_sale ?? '—'}
                  </span>
                </div>
                <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-black/30 border-white/5' : 'bg-slate-50/80 border-slate-200'}`}>
                  <span className={`text-[11px] block font-medium mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>درصد مرجوعی</span>
                  <span className={`text-sm font-bold text-rose-500`}>{pct(j.return_percent, 2)}</span>
                </div>
              </div>
            </div>

            {/* KPI cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-2.5 sm:gap-3.5 w-full">
              <AppleKpiCard label="فروش عادی" value={rial(j.sales_rial)} unit={`${billions(j.sales_rial).toFixed(1)} میلیارد ریال`} icon={CircleDollarSign} tone="teal" />
              <AppleKpiCard label="ریال خالص" value={rial(j.net_rial)} unit="خالص از پروموشن و تخفیف" icon={Award} tone="green" />
              <AppleKpiCard label="تعداد کالا" value={fa(Math.round(j.sum_qty || 0))} unit="قلم کالا معادل فروش" icon={Package} tone="violet" />
              <AppleKpiCard label="فاکتور فروش" value={fa(j.invoices)} unit="فقره" icon={Calendar} tone="teal" />
              <AppleKpiCard label="مشتری خریدار" value={fa(j.buying_customers)} unit="مشتری یکتا" icon={Users} tone="green" />
              <AppleKpiCard label="میانگین هر فاکتور" value={dash(j.avg_invoice_rial)} unit="ریال" icon={TrendingUp} tone="blue" />
              <AppleKpiCard label="میانگین هر مشتری" value={dash(j.avg_customer_rial)} unit="ریال" icon={UserRound} tone="green" />
              <AppleKpiCard label="درصد مرجوعی" value={pct(j.return_percent, 2)} unit="نسبت به فروش عادی" icon={RotateCcw} tone="red" />
            </div>

            {/* Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 w-full items-stretch">
              <AppleCard title="روند ماهانه فروش سرپرست" subtitle="میلیارد ریال" badge="ماهانه">
                <div className="h-72 w-full mt-2" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={months} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                      <defs>
                        <linearGradient id="supMonthly" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#14B8A6" />
                          <stop offset="100%" stopColor="#0F766E" />
                        </linearGradient>
                      </defs>
                      <CartesianGrid vertical={false} stroke={isDark ? 'rgba(255,255,255,0.06)' : '#E5E5EA'} strokeDasharray="3 3" />
                      <XAxis dataKey="year_month" reversed tickFormatter={monthName} tickLine={false} axisLine={false} tick={{ fill: isDark ? '#94A3B8' : '#86868B', fontSize: 12, fontFamily: 'Vazirmatn' }} />
                      <YAxis orientation="right" tickFormatter={(v) => fa(v)} tickLine={false} axisLine={false} width={55} tick={{ fill: isDark ? '#94A3B8' : '#86868B', fontSize: 12, fontFamily: 'Vazirmatn' }} />
                      <Tooltip content={<ChartTip labelFn={monthName} unit="میلیارد ریال" />} cursor={{ fill: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)' }} />
                      <Bar dataKey="gross" name="فروش عادی" fill="url(#supMonthly)" radius={[6, 6, 0, 0]} maxBarSize={36} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </AppleCard>
              <AppleCard title="روند روزانه فروش سرپرست" subtitle="میلیارد ریال" badge="روزانه">
                {!days.length ? (
                  <div className={`text-center py-20 text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>در این بازه فروشی ثبت نشده است.</div>
                ) : (
                  <div className="h-72 w-full mt-2" dir="ltr">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={days} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                        <defs>
                          <linearGradient id="supDaily" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#14B8A6" stopOpacity={0.35} />
                            <stop offset="100%" stopColor="#14B8A6" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid vertical={false} stroke={isDark ? 'rgba(255,255,255,0.06)' : '#E5E5EA'} strokeDasharray="3 3" />
                        <XAxis dataKey="date" reversed tickFormatter={dayLabel} tickLine={false} axisLine={false} minTickGap={28} tick={{ fill: isDark ? '#94A3B8' : '#86868B', fontSize: 12, fontFamily: 'Vazirmatn' }} />
                        <YAxis orientation="right" tickFormatter={(v) => fa(v)} tickLine={false} axisLine={false} width={55} tick={{ fill: isDark ? '#94A3B8' : '#86868B', fontSize: 12, fontFamily: 'Vazirmatn' }} />
                        <Tooltip content={<ChartTip labelFn={dayLabel} unit="میلیارد ریال" />} />
                        <Area type="monotone" dataKey="gross" name="فروش عادی" stroke="#14B8A6" strokeWidth={2.5} fill="url(#supDaily)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </AppleCard>
            </div>

            {/* Splits */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4.5 w-full items-stretch">
              <SplitPie title="سهم شعبه‌ها" rows={j.branches} />
              <SplitPie title="سهم برندها" rows={j.brands} />
              <SplitPie title="سهم گرید مشتری" rows={j.grades} />
            </div>

            {/* Tables */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 w-full items-start">
              <AppleCard title="ویزیتورهای تحت سرپرستی" subtitle="بر اساس فروش عادی" badge={`${fa(visitors.length)} ویزیتور`}>
                <Table name={`ویزیتورهای-سرپرست-${j.name}`} rows={visitors} columns={[
                  { label: 'رتبه', render: (x) => fa(x.rank), value: (x) => x.rank },
                  { label: 'کد', render: (x) => <span className="font-mono text-xs" dir="ltr">{x.code}</span>, value: (x) => String(x.code) },
                  { label: 'نام ویزیتور', render: (x) => <span className="font-bold">{x.name ?? '—'}</span>, value: (x) => String(x.name ?? '') },
                  { label: 'فروش عادی', render: (x) => <span className="tabular-nums font-bold text-emerald-500">{rial(x.sales_rial)}</span>, value: (x) => x.sales_rial },
                  { label: 'فاکتور', render: (x) => fa(x.invoices), value: (x) => x.invoices },
                  { label: 'مشتری', render: (x) => fa(x.customers), value: (x) => x.customers },
                  { label: 'آخرین فروش', render: (x) => x.last_sale ?? '—', value: (x) => x.last_sale ?? '' },
                ]} />
              </AppleCard>
              <AppleCard title="مشتریان برتر" subtitle="۳۰ مشتری پرخرید" badge={`${fa(customers.length)} مشتری`}>
                <Table name={`مشتریان-سرپرست-${j.name}`} rows={customers} onRow={(x) => openCustomer?.(x.code)} columns={[
                  { label: 'رتبه', render: (x) => fa(x.rank), value: (x) => x.rank },
                  { label: 'کد', render: (x) => <span className="font-mono text-xs" dir="ltr">{x.code}</span>, value: (x) => String(x.code) },
                  { label: 'نام مشتری', render: (x) => <span className="font-bold">{x.name ?? '—'}</span>, value: (x) => String(x.name ?? '') },
                  { label: 'فروش عادی', render: (x) => <span className="tabular-nums font-bold text-emerald-500">{rial(x.sales_rial)}</span>, value: (x) => x.sales_rial },
                  { label: 'فاکتور', render: (x) => fa(x.invoices), value: (x) => x.invoices },
                ]} />
              </AppleCard>
            </div>

            <AppleCard title="کالاهای برتر" subtitle="۱۵ کالای پرفروش" badge={`${fa(products.length)} کالا`}>
              <Table name={`کالاهای-سرپرست-${j.name}`} rows={products} columns={[
                { label: 'رتبه', render: (x) => fa(x.rank), value: (x) => x.rank },
                { label: 'نام کالا', render: (x) => <span className="font-bold">{x.name}</span>, value: (x) => String(x.name ?? '') },
                { label: 'فروش عادی', render: (x) => <span className="tabular-nums font-bold text-emerald-500">{rial(x.sales_rial)}</span>, value: (x) => x.sales_rial },
                { label: 'تعداد فروش', render: (x) => <span className="tabular-nums font-bold text-amber-400">{fa(x.qty)}</span>, value: (x) => x.qty },
              ]} />
            </AppleCard>

            {j.vip_summary && (
              <AppleCard title="خلاصهٔ VIP زیرمجموعه" subtitle="بر اساس فهرست مشتریان VIP">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <AppleKpiCard label="تعداد مشتری VIP" value={fa(j.vip_summary.vips)} unit="مشتری" tone="amber" />
                  <AppleKpiCard label="فروش ناخالص VIP" value={rial(j.vip_summary.gross_rial)} unit="ریال" tone="green" />
                  <AppleKpiCard label="فروش خالص VIP" value={rial(j.vip_summary.net_rial)} unit="ریال" tone="teal" />
                  <AppleKpiCard label="مرجوعی VIP" value={rial(j.vip_summary.return_rial)} unit="ریال" tone="red" />
                </div>
              </AppleCard>
            )}

            {j.dispatch_returns && (
              <ReturnsProfileCard
                data={j.dispatch_returns}
                entity="سرپرست"
                onOpen={j.dispatch_returns?.matched_names?.length ? () => openReturns?.(returnsArg('visitor', j.dispatch_returns.matched_names)) : undefined}
              />
            )}
          </>
        )
      }}</Status>
    </div>
  )
}

export function SupervisorPage({ p, arg, setArg, openCustomer, openReturns }) {
  const [kind, code = ''] = (arg ?? '').split('~')
  const kindOk = kind === 'sales' || kind === 'vip'
  const setKinded = (c) => setArg(`${kindOk ? kind : 'sales'}~${c}`)
  if (kindOk && code) {
    return (
      <SupervisorProfile
        key={`${kind}~${code}`}
        p={p}
        kind={kind}
        code={code}
        back={() => setArg('')}
        openCustomer={openCustomer}
        openReturns={openReturns}
      />
    )
  }
  return <SupervisorList p={p} openSupervisor={setKinded} />
}
