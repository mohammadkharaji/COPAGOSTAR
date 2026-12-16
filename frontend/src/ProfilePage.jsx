import { useMemo, useState } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Award, Building2, Calendar, ChevronLeft, CircleDollarSign, FileText, Layers, MapPin, Package, RotateCcw, Search, TrendingUp, UserCheck, Users } from 'lucide-react'
import { useApi } from './api'
import { useAppearance } from './AppearanceContext'
import { billions1, dayLabel, fa, fa2, monthName } from './format'
import { AppleCard, AppleKpiCard, ChartTip, pct, rial, Status, Table } from './ui'
import { SplitPie } from './VisitorPage'

const billions = (v) => v / 1e9
const OFFICE_DOT_COLORS = ['#10B981', '#06B6D4', '#3B82F6', '#8B5CF6', '#F59E0B', '#EC4899', '#14B8A6']

export const GROWTH_LABELS = { month: 'ماهانه', season: 'فصلی', half: '۶ماهه' }
export const PROFILE_LABELS_FULL = { branch: 'شعبه', brand: 'برند', group: 'لاین', product: 'کالا' }
export const PROFILE_SPLITS = { branch: 'شعبه', brand: 'برند', group: 'لاین', grade: 'گرید مشتری', region: 'منطقه' }

export function parseProfileArg(arg = '') {
  if (!arg || !arg.includes('~')) return { by: '', key: '', office: '' }
  const first = arg.indexOf('~')
  const by = arg.slice(0, first)
  const rest = arg.slice(first + 1)
  if (by === 'branch' && rest.includes('~')) {
    const second = rest.indexOf('~')
    return { by, key: rest.slice(0, second), office: rest.slice(second + 1) }
  }
  return { by, key: rest, office: '' }
}

export function ProfileCommon({ j, core = 'kg', back, openProfile, openCustomer, openVisitor, openSupervisor, openProduct }) {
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
  const isBranch = j.by === 'branch'
  const offices = useMemo(() => (isBranch ? (j.offices ?? []) : []), [isBranch, j.offices])
  const hasMultiOffices = isBranch && offices.length >= 2
  const selectedOffice = isBranch ? (j.selected_office || '') : ''
  const supervisors = isBranch ? (j.supervisors ?? []) : []
  const showVisitors = core !== 'ch' && (j.visitors?.length ?? 0) > 0
  const handleBack = () => {
    if (!isBranch && openProduct) openProduct()
    else back?.()
  }

  return (
    <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 space-y-5">
      {/* Hero Header */}
      <div data-tour="profile-header" className={`rounded-2xl border p-4 sm:p-5 flex items-center justify-between flex-wrap gap-4 ${
        isDark
          ? 'bg-[var(--sr-bg-surface)] border-emerald-500/15 shadow-[0_8px_30px_rgba(0,0,0,0.45)]'
          : 'bg-white/90 border-slate-200/80 shadow-xs'
      }`}>
        <div className="flex items-center gap-3 sm:gap-4 flex-wrap">
          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-600 flex items-center justify-center text-white font-black text-lg shadow-sm shadow-emerald-900/30">
            {selectedOffice ? <Building2 size={22} /> : (PROFILE_LABELS_FULL[j.by]?.[0] ?? 'پ')}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                isDark ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              }`}>
                {selectedOffice ? `پروفایل دفتر · ${j.key}` : `پروفایل ${PROFILE_LABELS_FULL[j.by]}`}
              </span>
              {hasMultiOffices && !selectedOffice && (
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                  isDark ? 'bg-amber-500/15 text-amber-300 border border-amber-500/25' : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}>
                  {fa(offices.length)} دفتر زیرمجموعه
                </span>
              )}
              <h1 className={`text-lg sm:text-xl font-extrabold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                {selectedOffice ? `دفتر ${selectedOffice}` : j.key}
              </h1>
            </div>
            <div className={`flex items-center gap-3 sm:gap-4 mt-1 text-xs flex-wrap ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {selectedOffice && (
                <>
                  <span>سهم از {j.key}: <b className={`font-bold tabular-nums ${isDark ? 'text-amber-400' : 'text-amber-700'}`}>{pct(j.branch_share ?? 0, 2)}</b></span>
                  <span>•</span>
                  <span>سهم تعداد از شعبه: <b className={`font-bold tabular-nums ${isDark ? 'text-violet-400' : 'text-violet-700'}`}>{pct(j.branch_carton_share ?? 0, 2)}</b></span>
                  <span>•</span>
                </>
              )}
              <span>سهم از فروش هسته: <b className={`font-bold tabular-nums ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>{pct(j.share, 2)}</b></span>
              <span>•</span>
              <span>سهم تعداد: <b className={`font-bold tabular-nums ${isDark ? 'text-violet-400' : 'text-violet-700'}`}>{pct(j.carton_share ?? 0, 2)}</b></span>
              <span>•</span>
              <span>اولین فروش دوره: <b className={isDark ? 'text-slate-200' : 'text-slate-700'}>{j.first_sale ?? '—'}</b></span>
              <span>•</span>
              <span>آخرین فروش دوره: <b className={isDark ? 'text-slate-200' : 'text-slate-700'}>{j.last_sale ?? '—'}</b></span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleBack}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer ${
            isDark ? 'bg-white/10 hover:bg-white/15 text-slate-200' : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
          }`}
        >
          <span>{isBranch ? '← فهرست شعب' : '← بازگشت به کالا و برند'}</span>
        </button>
      </div>

      {/* Segmented Office Switcher for multi-office branches (e.g. شعبه تهران -> غرب/شرق/جنوب/حومه) */}
      {hasMultiOffices && openProfile && (
        <div className={`rounded-2xl border p-3 sm:px-4 sm:py-3 flex items-center justify-between gap-3 flex-wrap ${
          isDark ? 'bg-[var(--sr-bg-surface)] border-white/[0.06]' : 'bg-white border-slate-200/80 shadow-xs'
        }`}>
          <div className="flex items-center gap-2 text-xs font-bold">
            <Building2 size={15} className={isDark ? 'text-amber-400' : 'text-amber-600'} />
            <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>نمای تفکیکی دفاتر {j.key}:</span>
          </div>
          <div
            role="tablist"
            aria-label={`انتخاب دفتر ${j.key}`}
            className={`flex items-center gap-1 p-1 rounded-xl flex-wrap border ${
              isDark ? 'bg-black/30 border-white/[0.06]' : 'bg-slate-100 border-slate-200/80'
            }`}
          >
            <button
              type="button"
              role="tab"
              aria-selected={!selectedOffice}
              onClick={() => openProfile('branch', j.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                !selectedOffice
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-xs'
                  : isDark ? 'text-slate-300 hover:text-white hover:bg-white/5' : 'text-slate-700 hover:bg-white'
              }`}
            >
              کل {j.key} (همه دفاتر)
            </button>
            {offices.map((o) => {
              const active = selectedOffice === o.office
              return (
                <button
                  key={o.office}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => openProfile('branch', j.key, o.office)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-xs'
                      : isDark ? 'text-slate-300 hover:text-white hover:bg-white/5' : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  <span>دفتر {o.office}</span>
                  <span className={`text-[11px] tabular-nums px-1.5 py-0.5 rounded-md ${
                    active ? 'bg-white/20 text-white' : isDark ? 'bg-white/[0.06] text-slate-400' : 'bg-slate-200/80 text-slate-600'
                  }`}>
                    {pct(o.share, 0)}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* 12 Compact KPI Cards */}
      <div data-tour="profile-kpis" className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3 w-full">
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

      {/* Sub-Offices Breakdown Table (shown on whole-branch view when branch has >= 2 offices) */}
      {hasMultiOffices && !selectedOffice && (
        <AppleCard
          title={`عملکرد دفاتر زیرمجموعه ${j.key}`}
          subtitle="برای مشاهدهٔ پروفایل مستقل هر دفتر، روی ردیف آن کلیک کنید"
          badge={`${fa(offices.length)} دفتر`}
        >
          <Table
            name={`دفاتر-${j.key}`}
            rows={offices}
            onRow={openProfile ? (o) => openProfile('branch', j.key, o.office) : undefined}
            columns={[
              {
                label: 'دفتر',
                render: (o, i) => (
                  <span className="flex items-center gap-2 font-bold">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: OFFICE_DOT_COLORS[(i ?? 0) % OFFICE_DOT_COLORS.length] }} />
                    <span>{o.office}</span>
                  </span>
                ),
                value: (o) => String(o.office),
              },
              { label: 'فروش عادی', render: (o) => <span className={`tabular-nums font-bold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>{rial(o.sales_rial ?? o.sum_rial_vat)}</span>, value: (o) => o.sales_rial ?? o.sum_rial_vat ?? 0 },
              { label: 'ریال خالص', render: (o) => <span className="tabular-nums font-medium">{rial(o.net_rial)}</span>, value: (o) => o.net_rial ?? 0 },
              { label: 'تعداد کالا', render: (o) => <span className={`tabular-nums font-bold ${isDark ? 'text-violet-400' : 'text-violet-700'}`}>{fa(Math.round(o.sales_cartons ?? o.sum_qty ?? 0))}</span>, value: (o) => o.sales_cartons ?? o.sum_qty ?? 0 },
              {
                label: 'سهم از شعبه',
                render: (o) => (
                  <span className="flex items-center gap-1.5 tabular-nums">
                    <span className={`flex-1 max-w-[70px] h-1.5 rounded-full overflow-hidden ${isDark ? 'bg-white/[0.06]' : 'bg-slate-200'}`}>
                      <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, (o.share || 0) * 100)}%` }} />
                    </span>
                    <span>{pct(o.share, 1)}</span>
                  </span>
                ),
                value: (o) => (o.share || 0) * 100,
                unit: '٪',
              },
              { label: 'فاکتور', render: (o) => <span className="tabular-nums">{fa(o.invoice_count)}</span>, value: (o) => o.invoice_count ?? 0 },
              { label: 'مشتری فعال', render: (o) => <span className="tabular-nums">{fa(o.active_customers)}</span>, value: (o) => o.active_customers ?? 0 },
            ]}
          />
        </AppleCard>
      )}

      {/* Monthly & Daily Trend Bento Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 w-full items-start">
        <AppleCard
          title="روند ماهانه"
          subtitle={chartMetric === 'cartons' ? 'تعداد کالا معادل فروش' : 'فروش عادی به میلیارد ریال'}
          badge={chartMetric === 'cartons' ? 'تعداد' : 'ماهانه'}
          action={
            <div className={`flex items-center gap-1 p-1 rounded-xl ${isDark ? 'bg-black/30' : 'bg-slate-100'}`}>
              <button type="button" onClick={() => setChartMetric('sales')} className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${chartMetric === 'sales' ? 'bg-emerald-500 text-slate-950' : isDark ? 'text-slate-400' : 'text-slate-600'}`}>ریالی</button>
              <button type="button" onClick={() => setChartMetric('cartons')} className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${chartMetric === 'cartons' ? 'bg-violet-500 text-white' : isDark ? 'text-slate-400' : 'text-slate-600'}`}>تعداد</button>
            </div>
          }
        >
          <div className="h-72 w-full mt-2" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={months} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                <defs>
                  <linearGradient id="emeraldProfileMonthlyBar" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10B981" />
                    <stop offset="100%" stopColor="#059669" />
                  </linearGradient>
                  <linearGradient id="violetProfileMonthlyBar" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#8B5CF6" />
                    <stop offset="100%" stopColor="#6D28D9" />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke={isDark ? 'rgba(255,255,255,0.06)' : '#E5E5EA'} strokeDasharray="3 3" />
                <XAxis dataKey="year_month" reversed tickFormatter={monthName} tickLine={false} axisLine={false} tick={{ fill: isDark ? '#94A3B8' : '#86868B', fontSize: 12, fontFamily: 'Vazirmatn' }} />
                <YAxis orientation="right" tickFormatter={(v) => fa(v)} tickLine={false} axisLine={false} width={58} tick={{ fill: isDark ? '#94A3B8' : '#86868B', fontSize: 12, fontFamily: 'Vazirmatn' }} />
                <Tooltip content={<ChartTip labelFn={monthName} unit={chartMetric === 'cartons' ? 'تعداد' : 'میلیارد ریال'} />} cursor={{ fill: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)' }} />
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
            <div className={`text-center py-12 text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>در این بازه فروشی ثبت نشده است.</div>
          ) : (
            <div className="h-72 w-full mt-2" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={days} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                  <defs>
                    <linearGradient id="emeraldProfileDailyGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10B981" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="#10B981" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="violetProfileDailyGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#8B5CF6" stopOpacity={0.3} />
                      <stop offset="100%" stopColor="#8B5CF6" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke={isDark ? 'rgba(255,255,255,0.06)' : '#E5E5EA'} strokeDasharray="3 3" />
                  <XAxis dataKey="date" reversed tickFormatter={dayLabel} tickLine={false} axisLine={false} tick={{ fill: isDark ? '#94A3B8' : '#86868B', fontSize: 11, fontFamily: 'Vazirmatn' }} />
                  <YAxis orientation="right" tickFormatter={(v) => fa(v)} tickLine={false} axisLine={false} width={58} tick={{ fill: isDark ? '#94A3B8' : '#86868B', fontSize: 12, fontFamily: 'Vazirmatn' }} />
                  <Tooltip content={<ChartTip labelFn={dayLabel} unit={chartMetric === 'cartons' ? 'تعداد' : 'میلیارد ریال'} />} />
                  <Area type="monotone" dataKey={chartMetric === 'cartons' ? 'cartons' : 'gross'} name={chartMetric === 'cartons' ? 'تعداد کالا' : 'فروش عادی'} stroke={chartMetric === 'cartons' ? '#8B5CF6' : '#10B981'} strokeWidth={2.5} fill={chartMetric === 'cartons' ? 'url(#violetProfileDailyGrad)' : 'url(#emeraldProfileDailyGrad)'} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </AppleCard>
      </div>

      {/* Donut Charts Bento Grid */}
      <div data-tour="profile-charts" className="grid grid-cols-1 lg:grid-cols-2 gap-4.5 w-full items-stretch">
        {Object.entries(PROFILE_SPLITS)
          .filter(([key]) => key !== j.by)
          .map(([key, label]) => (
            <SplitPie key={key} title={`سهم ${label}`} rows={j[`split_${key}`] ?? []} />
          ))}
      </div>

      {/* Top Supervisors (branch / office view) & Top Visitors */}
      {(supervisors.length > 0 || showVisitors) && (
        <div className={`grid grid-cols-1 ${supervisors.length > 0 && showVisitors ? 'lg:grid-cols-2' : ''} gap-5 w-full items-start`}>
          {supervisors.length > 0 && (
            <AppleCard
              title="سرپرستان برتر"
              subtitle={openSupervisor ? 'برای مشاهده پروفایل سرپرست روی ردیف کلیک کنید' : 'عملکرد سرپرستان فروش در این محدوده'}
              badge={`${fa(supervisors.length)} سرپرست`}
            >
              <Table
                name={`سرپرست-${j.key}-${selectedOffice || 'all'}`}
                rows={supervisors}
                onRow={openSupervisor ? (x) => openSupervisor(x.name) : undefined}
                columns={[
                  { label: 'سرپرست', render: (x) => <span className={`font-semibold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>{x.name}</span>, value: (x) => String(x.name) },
                  { label: 'فروش', render: (x) => <span className={`tabular-nums font-bold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>{rial(x.sales_rial)}</span>, value: (x) => x.sales_rial },
                  { label: 'تعداد', render: (x) => <span className={`tabular-nums font-bold ${isDark ? 'text-violet-400' : 'text-violet-700'}`}>{fa(Math.round(x.sum_qty || 0))}</span>, value: (x) => x.sum_qty || 0 },
                  { label: 'ویزیتور', render: (x) => <span className="tabular-nums">{fa(x.visitors)}</span>, value: (x) => x.visitors },
                  { label: 'مشتری', render: (x) => <span className="tabular-nums">{fa(x.customers)}</span>, value: (x) => x.customers },
                ]}
              />
            </AppleCard>
          )}

          {showVisitors && (
            <AppleCard title="ویزیتورهای برتر" subtitle={openVisitor ? 'برای دیدن پروفایل روی ردیف کلیک کنید' : 'عملکرد ویزیتورهای برتر'}>
              <Table
                name={`ویزیتور-${j.key}-${selectedOffice || 'all'}`}
                rows={j.visitors ?? []}
                onRow={openVisitor ? (x) => openVisitor(x.code) : undefined}
                columns={[
                  { label: 'کد', render: (x) => x.code, value: (x) => String(x.code) },
                  { label: 'نام', render: (x) => <span className={`font-semibold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>{x.name ?? '—'}</span>, value: (x) => String(x.name ?? '') },
                  { label: 'فروش', render: (x) => <span className={`tabular-nums font-bold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>{rial(x.sales_rial)}</span>, value: (x) => x.sales_rial },
                  { label: 'تعداد', render: (x) => <span className={`tabular-nums font-bold ${isDark ? 'text-violet-400' : 'text-violet-700'}`}>{fa(Math.round(x.sum_qty || 0))}</span>, value: (x) => x.sum_qty || 0 },
                  { label: 'مشتری', render: (x) => <span className="tabular-nums">{fa(x.customers)}</span>, value: (x) => x.customers },
                ]}
              />
            </AppleCard>
          )}
        </div>
      )}

      {/* Top Customers & Products Bento Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 w-full items-start">
        <AppleCard title="مشتریان برتر" subtitle={openCustomer ? 'برای دیدن پروفایل روی ردیف کلیک کنید' : 'مشتریان برتر این محدوده'}>
          <Table
            name={`مشتری-${j.key}-${selectedOffice || 'all'}`}
            rows={j.customers ?? []}
            onRow={openCustomer ? (x) => openCustomer(x.code) : undefined}
            columns={[
              { label: 'کد', render: (x) => x.code, value: (x) => String(x.code) },
              { label: 'نام مشتری', render: (x) => <span className={`font-semibold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>{x.name ?? '—'}</span>, value: (x) => String(x.name ?? '') },
              { label: 'فروش', render: (x) => <span className={`tabular-nums font-bold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>{rial(x.sales_rial)}</span>, value: (x) => x.sales_rial },
              { label: 'تعداد', render: (x) => <span className={`tabular-nums font-bold ${isDark ? 'text-violet-400' : 'text-violet-700'}`}>{fa(Math.round(x.sum_qty || 0))}</span>, value: (x) => x.sum_qty || 0 },
              { label: 'فاکتور', render: (x) => <span className="tabular-nums">{fa(x.invoices)}</span>, value: (x) => x.invoices },
            ]}
          />
        </AppleCard>

        {j.products?.length > 0 && (
          <AppleCard title="کالاهای برتر" subtitle="۱۵ کالای پرفروش" badge="کالاها">
            <Table
              name={`کالا-${j.key}-${selectedOffice || 'all'}`}
              rows={j.products}
              columns={[
                { label: 'کالا', render: (x) => <span className={`font-semibold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>{x.name}</span>, value: (x) => String(x.name ?? '') },
                { label: 'فروش', render: (x) => <span className={`tabular-nums font-bold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>{rial(x.sales_rial)}</span>, value: (x) => x.sales_rial },
                { label: 'تعداد', render: (x) => <span className={`tabular-nums font-bold ${isDark ? 'text-violet-400' : 'text-violet-700'}`}>{fa(Math.round(x.qty || 0))}</span>, value: (x) => x.qty },
              ]}
            />
          </AppleCard>
        )}
      </div>
    </div>
  )
}

export function BranchProfileDirectory({ p, openProfile }) {
  const { isDark } = useAppearance()
  const [query, setQuery] = useState('')
  const [onlyMultiOffice, setOnlyMultiOffice] = useState(false)
  const r = useApi('/breakdown', { ...p, by: 'branch', limit: 100 })
  const officesRes = useApi('/branch-offices', p)

  const officeMap = useMemo(() => {
    const map = new Map()
    for (const item of officesRes.data ?? []) {
      const list = (item.offices ?? []).filter((o) => o.office && o.office !== 'بدون دفتر')
      map.set(item.branch, list)
    }
    return map
  }, [officesRes.data])

  return (
    <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 space-y-5">
      <Status state={r}>{(rawRows) => {
        const rows = rawRows.filter((x) => (x.sales_rial ?? x.sum_rial_vat ?? 0) > 0)
        const totalSales = rows.reduce((s, x) => s + (x.sales_rial ?? x.sum_rial_vat ?? 0), 0)
        const totalCartons = rows.reduce((s, x) => s + (x.sum_qty || 0), 0)
        const totalInvoices = rows.reduce((s, x) => s + (x.invoice_count || 0), 0)
        const totalCustomers = rows.reduce((s, x) => s + (x.active_customers || 0), 0)

        const multiOfficeBranchCount = rows.filter((x) => (officeMap.get(x.key)?.length ?? 0) >= 2).length
        const totalSubOffices = rows.reduce((s, x) => {
          const offs = officeMap.get(x.key) ?? []
          return s + (offs.length >= 2 ? offs.length : 0)
        }, 0)

        const needle = query.trim().toLowerCase()
        const filteredRows = rows.filter((x) => {
          const offs = officeMap.get(x.key) ?? []
          if (onlyMultiOffice && offs.length < 2) return false
          if (!needle) return true
          if (String(x.key).toLowerCase().includes(needle)) return true
          return offs.some((o) => String(o.office).toLowerCase().includes(needle))
        })

        return (
          <div className="space-y-5">
            {/* Filter & Search Bar */}
            <div data-tour="profile-directory" className={`rounded-2xl border p-3.5 sm:p-4 flex items-center justify-between gap-3 flex-wrap ${
              isDark
                ? 'bg-[var(--sr-bg-surface)] border-emerald-500/15 shadow-[0_4px_20px_rgba(0,0,0,0.35)]'
                : 'bg-white/90 border-slate-200/80 shadow-xs'
            }`}>
              <div className="flex items-center gap-3 flex-wrap">
                <div className="flex items-center gap-2">
                  <Building2 size={16} className={isDark ? 'text-emerald-400' : 'text-emerald-700'} />
                  <h2 className={`text-sm font-extrabold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                    پروفایل جامع شعب و دفاتر زیرمجموعه
                  </h2>
                </div>
                {multiOfficeBranchCount > 0 && (
                  <div
                    role="tablist"
                    aria-label="فیلتر شعب"
                    className={`flex items-center gap-1 p-1 rounded-xl border ${
                      isDark ? 'bg-black/30 border-white/[0.06]' : 'bg-slate-100 border-slate-200/70'
                    }`}
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={!onlyMultiOffice}
                      onClick={() => setOnlyMultiOffice(false)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        !onlyMultiOffice
                          ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-xs'
                          : isDark ? 'text-slate-300 hover:text-white' : 'text-slate-700 hover:bg-white'
                      }`}
                    >
                      همه شعب ({fa(rows.length)})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={onlyMultiOffice}
                      onClick={() => setOnlyMultiOffice(true)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        onlyMultiOffice
                          ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-xs'
                          : isDark ? 'text-slate-300 hover:text-white' : 'text-slate-700 hover:bg-white'
                      }`}
                    >
                      شعب دارای دفتر زیرمجموعه ({fa(multiOfficeBranchCount)})
                    </button>
                  </div>
                )}
              </div>

              <div className={`relative flex items-center rounded-xl border min-w-[240px] sm:min-w-[300px] ${
                isDark ? 'bg-white/[0.04] border-white/[0.08]' : 'bg-slate-50 border-slate-200'
              }`}>
                <Search size={14} className="mr-3 text-slate-400 shrink-0" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="جستجوی نام شعبه یا دفتر (مثلاً تهران، غرب، شرق…)"
                  aria-label="جستجوی نام شعبه یا دفتر"
                  className="bg-transparent px-2.5 py-2 text-xs sr-focus-ring w-full text-right font-medium"
                />
              </div>
            </div>

            {/* Summary KPI Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3 w-full">
              <AppleKpiCard
                label="تعداد شعب فعال"
                value={fa(rows.length)}
                unit={totalSubOffices > 0 ? `+ ${fa(totalSubOffices)} دفتر زیرمجموعه` : 'شعبه فعال در دوره'}
                icon={MapPin}
                tone="blue"
              />
              <AppleKpiCard
                label="جمع فروش عادی"
                value={rial(totalSales)}
                unit={`${billions1(totalSales)} میلیارد ریال`}
                icon={CircleDollarSign}
                tone="teal"
              />
              <AppleKpiCard
                label="جمع تعداد کالا"
                value={fa(Math.round(totalCartons))}
                unit="قلم کالا معادل فروش"
                icon={Package}
                tone="violet"
              />
              <AppleKpiCard
                label="فاکتورها و مشتریان فعال"
                value={fa(totalInvoices)}
                unit={`${fa(totalCustomers)} خریدار یکتا`}
                icon={FileText}
                tone="amber"
              />
            </div>

            {/* Branch + Embedded Sub-Office Cards */}
            {filteredRows.length === 0 ? (
              <div className={`rounded-2xl border p-8 text-center text-xs ${
                isDark ? 'bg-[var(--sr-bg-surface)] border-white/[0.06] text-slate-400' : 'bg-white border-slate-200 text-slate-500'
              }`}>
                شعبه یا دفتری با این مشخصات یافت نشد.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 w-full">
                {filteredRows.map((x) => {
                  const rank = rows.indexOf(x) + 1
                  const branchSales = x.sales_rial ?? x.sum_rial_vat ?? 0
                  const branchShare = totalSales > 0 ? branchSales / totalSales : 0
                  const branchOffices = officeMap.get(x.key) ?? []
                  const hasSubOffices = branchOffices.length >= 2
                  const officeTotal = branchOffices.reduce((s, o) => s + (o.sum_rial_vat || 0), 0) || branchSales || 1

                  return (
                    <div
                      key={x.key}
                      className={`rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-4 transition-colors ${
                        isDark
                          ? 'bg-[var(--sr-bg-surface)] border-white/[0.08] text-slate-100 shadow-[0_8px_28px_rgba(0,0,0,0.35)]'
                          : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
                      }`}
                    >
                      <div className="space-y-3">
                        {/* Branch Header & Direct Profile Button */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className={`px-2 py-0.5 rounded-lg text-xs font-bold tabular-nums ${
                                rank <= 3
                                  ? isDark ? 'bg-amber-500/15 text-amber-300 border border-amber-500/25' : 'bg-amber-50 text-amber-800 border border-amber-200'
                                  : isDark ? 'bg-white/[0.06] text-slate-300' : 'bg-slate-100 text-slate-600'
                              }`}>
                                #{fa(rank)}
                              </span>
                              <h3 className="text-base font-extrabold truncate">{x.key}</h3>
                              {hasSubOffices && (
                                <span className={`px-2 py-0.5 rounded-full text-xs font-bold border ${
                                  isDark ? 'bg-teal-500/15 border-teal-500/30 text-teal-300' : 'bg-teal-50 border-teal-200 text-teal-800'
                                }`}>
                                  {fa(branchOffices.length)} دفتر
                                </span>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => openProfile('branch', x.key)}
                            className={`shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                              isDark
                                ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30'
                                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
                            }`}
                          >
                            <span>{hasSubOffices ? 'پروفایل کل شعبه' : 'مشاهده پروفایل'}</span>
                            <ChevronLeft size={13} />
                          </button>
                        </div>

                        {/* Branch Core Metrics */}
                        <div className="grid grid-cols-2 gap-2.5 text-xs">
                          <div className={`rounded-xl p-2.5 border ${isDark ? 'bg-white/[0.02] border-white/[0.05]' : 'bg-slate-50/80 border-slate-200/70'}`}>
                            <div className={isDark ? 'text-slate-400' : 'text-slate-500'}>فروش عادی</div>
                            <div className={`font-extrabold tabular-nums mt-0.5 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                              {billions1(branchSales)} م.ر
                            </div>
                          </div>
                          <div className={`rounded-xl p-2.5 border ${isDark ? 'bg-white/[0.02] border-white/[0.05]' : 'bg-slate-50/80 border-slate-200/70'}`}>
                            <div className={isDark ? 'text-slate-400' : 'text-slate-500'}>تعداد کالا</div>
                            <div className={`font-extrabold tabular-nums mt-0.5 ${isDark ? 'text-violet-400' : 'text-violet-700'}`}>
                              {fa(Math.round(x.sum_qty || 0))}
                            </div>
                          </div>
                        </div>

                        {/* Share Bar & Invoice/Customer Footer */}
                        <div className="space-y-1.5 text-xs">
                          <div className="flex items-center justify-between tabular-nums">
                            <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>سهم از کل هسته</span>
                            <span className="font-bold">{pct(branchShare, 1)}</span>
                          </div>
                          <div className={`h-1.5 rounded-full overflow-hidden ${isDark ? 'bg-white/[0.07]' : 'bg-slate-200'}`}>
                            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, branchShare * 100)}%` }} />
                          </div>
                          <div className={`flex items-center justify-between pt-1 tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            <span>{fa(x.invoice_count)} فاکتور</span>
                            <span>{fa(x.active_customers)} مشتری فعال</span>
                          </div>
                        </div>
                      </div>

                      {/* Embedded Sub-Offices Selector */}
                      {hasSubOffices && (
                        <div className={`pt-3 border-t space-y-2 ${isDark ? 'border-white/[0.08]' : 'border-slate-200/80'}`}>
                          <div className={`text-xs font-bold flex items-center gap-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                            <Building2 size={13} className={isDark ? 'text-amber-400' : 'text-amber-600'} />
                            <span>دفاتر زیرمجموعه ({fa(branchOffices.length)} دفتر) — مشاهده پروفایل جداگانه:</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {branchOffices.map((o) => {
                              const offShare = (o.sum_rial_vat || 0) / officeTotal
                              const matchesQuery = Boolean(needle) && String(o.office).toLowerCase().includes(needle)
                              return (
                                <button
                                  key={o.office}
                                  type="button"
                                  onClick={() => openProfile('branch', x.key, o.office)}
                                  className={`text-right rounded-xl border px-3 py-2 text-xs transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                                    matchesQuery
                                      ? isDark
                                        ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-200'
                                        : 'bg-emerald-50 border-emerald-400 text-emerald-950'
                                      : isDark
                                      ? 'bg-white/[0.03] border-white/[0.07] hover:border-emerald-500/35 hover:bg-white/[0.06] text-slate-200'
                                      : 'bg-slate-50 border-slate-200 hover:border-emerald-300 hover:bg-white text-slate-800'
                                  }`}
                                >
                                  <span className="font-bold truncate">{o.office}</span>
                                  <span className={`shrink-0 tabular-nums font-semibold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                                    {billions1(o.sum_rial_vat)} م.ر · {pct(offShare, 0)}
                                  </span>
                                </button>
                              )
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )
      }}</Status>
    </div>
  )
}

export const ProfileDirectory = BranchProfileDirectory

export function ProfilePage({ p, core = 'kg', arg, openProfile, back, openCustomer, openVisitor, openSupervisor, openProduct }) {
  const { by, key, office } = parseProfileArg(arg)
  const queryParams = useMemo(() => {
    if (by !== 'branch') return { ...p }
    const { office: _globalOffice, ...clean } = p || {}
    return { ...clean, ...(office ? { office } : {}) }
  }, [p, by, office])

  const r = useApi(`/profile/${encodeURIComponent(by)}/${encodeURIComponent(key)}`, queryParams, Boolean(by && key))
  if (!by || !key) return <BranchProfileDirectory p={p} openProfile={openProfile} />
  if (r.error) {
    return (
      <div className="w-full max-w-[1600px] mx-auto p-6">
        <div className="rounded-2xl bg-rose-500/10 border border-rose-500/20 p-4 text-xs text-rose-500 flex items-center justify-between">
          <span>مورد یافت نشد.</span>
          <button className="px-3 py-1 rounded-xl bg-white border border-rose-200 text-rose-700 font-bold cursor-pointer" type="button" onClick={back}>بازگشت</button>
        </div>
      </div>
    )
  }
  return (
    <Status state={r}>
      {(j) => (
        <div className={`relative transition-opacity duration-150 ${r.loading ? 'opacity-60 pointer-events-none' : ''}`} aria-busy={r.loading || undefined}>
          {r.loading && (
            <div className="fixed bottom-5 left-5 z-40 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold shadow-lg flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
              <span>در حال بارگذاری اطلاعات دفتر…</span>
            </div>
          )}
          <ProfileCommon
            j={j}
            core={core}
            back={back}
            openProfile={openProfile}
            openCustomer={openCustomer}
            openVisitor={openVisitor}
            openSupervisor={openSupervisor}
            openProduct={openProduct}
          />
        </div>
      )}
    </Status>
  )
}
