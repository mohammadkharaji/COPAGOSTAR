import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Award, Calendar, CircleDollarSign, FileText, Layers, Package, Percent, PieChart as PieIcon, RotateCcw, TrendingUp, UserCheck, UserRound, Users } from 'lucide-react'
import { useApi } from './api'
import { useAppearance } from './AppearanceContext'
import { dayLabel, fa, fa2, monthName } from './format'
import { AppleCard, AppleKpiCard, ChartTip, pct, rial, Status, Table } from './ui'
import { ReturnsProfileCard, returnsArg } from './ReturnsPage'

export const PIE_COLORS = ['#2563eb', '#0f766e', '#8b5cf6', '#f59e0b', '#ec4899', '#0ea5e9', '#84cc16', '#ef4444', '#94a3b8']
const billions = (v) => v / 1e9
export const dash = (v, f = rial) => (v == null ? '—' : f(v))

export function SplitPie({ title, rows }) {
  const { isDark } = useAppearance()
  const top = (rows ?? []).slice(0, 8).map((x) => ({ name: String(x.name), value: x.sales_rial }))
  const rest = (rows ?? []).slice(8).reduce((s, x) => s + x.sales_rial, 0)
  if (rest > 0) top.push({ name: 'سایر', value: rest })
  const total = top.reduce((s, x) => s + x.value, 0)
  const posText = isDark ? 'text-[#30D158]' : 'text-[#16A34A]'
  return (
    <AppleCard title={title} subtitle="توزیع فروش عادی" className="h-full flex flex-col justify-between">
      {!top.length ? (
        <div className="text-center py-12 text-xs text-[var(--text-muted)]">داده‌ای برای این فیلترها وجود ندارد.</div>
      ) : (
        <div className="flex flex-col xl:flex-row items-center justify-between gap-4 mt-2 flex-1">
          {/* Donut Chart with Center Metric */}
          <div className="w-[140px] h-[140px] sm:w-[150px] sm:h-[150px] shrink-0 relative flex items-center justify-center" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={top}
                  dataKey="value"
                  nameKey="name"
                  innerRadius="60%"
                  outerRadius="88%"
                  paddingAngle={2.5}
                  stroke="none"
                >
                  {top.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip
                  formatter={(v, n) => [`${fa(v)} ریال (${pct(v / total, 1)})`, n]}
                  contentStyle={{
                    background: isDark ? 'rgba(22, 27, 38, 0.88)' : 'rgba(255, 255, 255, 0.92)',
                    backdropFilter: 'blur(20px)',
                    borderRadius: '16px',
                    border: isDark ? '1px solid rgba(255,255,255,0.12)' : '1px solid rgba(15,23,42,0.08)',
                    color: isDark ? '#F8FAFC' : '#0F172A',
                    fontSize: '12px',
                    direction: 'rtl',
                    fontFamily: 'Vazirmatn, sans-serif',
                    boxShadow: '0 12px 30px rgba(0,0,0,0.35)',
                  }}
                  itemStyle={{ color: isDark ? '#F8FAFC' : '#0F172A' }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
              <span className="text-[10px] font-medium text-[var(--text-secondary)]">مجموع</span>
              <span className={`text-xs font-black tabular-nums ${posText}`}>
                {billions(total) >= 1 ? `${billions(total).toFixed(1)} م.ر` : `${fa(Math.round(total / 1e6))} م.ر`}
              </span>
            </div>
          </div>

          {/* Legend List with dedicated safe padding and sleek scrollbar */}
          <ul className="flex-1 min-w-0 w-full space-y-1.5 max-h-[200px] overflow-y-auto px-2 pl-3.5 pr-1 exec-hover-scrollbar">
            {top.map((s, i) => (
              <li key={s.name} className={`flex items-center justify-between gap-2 text-xs py-1 px-1.5 rounded-lg transition-colors ${
                isDark ? 'hover:bg-white/[0.05]' : 'hover:bg-white/60'
              }`}>
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 shadow-xs"
                    style={{ background: PIE_COLORS[i % PIE_COLORS.length] }}
                  />
                  <span className="font-semibold truncate text-[12px] text-[var(--text-primary)]" title={s.name}>
                    {s.name}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-bold tabular-nums text-[12px] min-w-[38px] text-left text-[var(--text-primary)]">
                    {pct(s.value / total, 1)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </AppleCard>
  )
}

export function VisitorList({ p, openVisitor }) {
  const { isDark } = useAppearance()
  const r = useApi('/visitors', p)
  const ov = useApi('/overview', p)
  const posText = isDark ? 'text-[#30D158]' : 'text-[#16A34A]'
  return (
    <div className="w-full max-w-[1600px] mx-auto space-y-5">
      <Status state={r}>{(j) => {
        const rows = j.visitors ?? []
        const sales = rows.reduce((s, x) => s + x.sales_rial, 0)
        const cartons = rows.reduce((s, x) => s + (x.sum_qty || 0), 0)
        const unassigned = ov.data ? ov.data.sum_rial_vat - rows.reduce((s, x) => s + x.sum_rial_vat, 0) : null
        const top = rows.slice(0, 15).map((x) => ({ ...x, label: `${x.name ?? ''} (${x.code})`, gross: billions(x.sales_rial) }))
        return (
          <>
            {/* 6 Compact Apple Glass KPI Cards */}
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5 sm:gap-3 w-full">
              <AppleKpiCard label="تعداد ویزیتور دارای فروش" value={fa(rows.length)} unit="کد ویزیتور" icon={UserCheck} tone="teal" />
              <AppleKpiCard label="جمع فروش عادی" value={rial(sales)} unit="ریال" icon={CircleDollarSign} tone="green" />
              <AppleKpiCard label="جمع تعداد کالا" value={fa(Math.round(cartons))} unit="قلم کالا" icon={Package} tone="violet" />
              <AppleKpiCard label="میانگین فروش هر ویزیتور" value={rows.length ? rial(sales / rows.length) : '—'} unit="ریال" icon={TrendingUp} tone="blue" />
              <AppleKpiCard label="خرید پرسنلی" value={rial(j.personnel_rial ?? 0)} unit={`${fa(j.personnel_visitors ?? 0)} ویزیتور`} icon={Award} tone="amber" />
              <AppleKpiCard label="Rial+Vat بدون کد ویزیتور" value={unassigned == null ? '…' : rial(unassigned)} unit="ریال" icon={FileText} tone="pink" />
            </div>

            {/* Top Visitors Chart Bento */}
            <AppleCard title="ویزیتورهای برتر — ۱۵ مورد" subtitle="فروش عادی به میلیارد ریال" badge="۱۵ ویزیتور برتر">
              <div className="h-80 w-full mt-2" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={top} margin={{ top: 8, right: 8, left: 8, bottom: 20 }}>
                    <defs>
                      <linearGradient id="emeraldVisitorTopBar" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0A84FF" />
                        <stop offset="100%" stopColor="#30D158" />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="rgba(148, 163, 184, 0.12)" strokeDasharray="3 3" />
                    <XAxis dataKey="label" reversed tickLine={false} axisLine={false} interval={0} angle={-25} textAnchor="end" height={60} tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11, fontFamily: 'Vazirmatn' }} />
                    <YAxis orientation="right" tickFormatter={(v) => fa(v)} tickLine={false} axisLine={false} width={55} tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12, fontFamily: 'Vazirmatn' }} />
                    <Tooltip content={<ChartTip unit="میلیارد ریال" />} cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(10, 132, 255, 0.06)' }} />
                    <Bar dataKey="gross" name="فروش عادی" fill="url(#emeraldVisitorTopBar)" radius={[6, 6, 0, 0]} maxBarSize={32} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </AppleCard>

            {/* Visitors Table Bento */}
            <AppleCard title="جدول ویزیتورها" subtitle="هر کد ویزیتور یک ردیف است؛ برای دیدن پروفایل روی ردیف کلیک کنید">
              <Table name="جدول-ویزیتورها" rows={rows} onRow={(x) => openVisitor(x.code)} columns={[
                { label: 'رتبه', render: (x) => <span className="tabular-nums">{fa(x.rank)}</span>, value: (x) => x.rank },
                { label: 'کد', render: (x) => <span className="tabular-nums">{x.code}</span>, value: (x) => String(x.code) },
                { label: 'نام ویزیتور', render: (x) => <span className="font-semibold text-[var(--text-primary)]">{x.name ?? '—'}</span>, value: (x) => String(x.name ?? '') },
                { label: 'تعداد شعبه', render: (x) => <span className="tabular-nums">{fa(x.branch_count)}</span>, value: (x) => x.branch_count },
                { label: 'فروش عادی (ریال)', render: (x) => <span className={`tabular-nums font-bold ${posText}`}>{rial(x.sales_rial)}</span>, value: (x) => x.sales_rial },
                { label: 'ریال خالص', render: (x) => <span className="tabular-nums font-medium text-[var(--text-secondary)]">{rial(x.net_rial)}</span>, value: (x) => x.net_rial },
                { label: 'تعداد قلم کالا', render: (x) => <span className="tabular-nums font-bold text-[#BF5AF2]">{fa(Math.round(x.sum_qty || 0))}</span>, value: (x) => x.sum_qty || 0 },
                { label: 'تعداد فاکتور', render: (x) => <span className="tabular-nums">{fa(x.invoice_count)}</span>, value: (x) => x.invoice_count },
                { label: 'مشتری فعال', render: (x) => <span className="tabular-nums">{fa(x.active_customers)}</span>, value: (x) => x.active_customers },
                { label: 'سهم فروش', render: (x) => <span className="tabular-nums">{pct(x.share, 2)}</span>, value: (x) => x.share * 100, unit: '٪' },
                { label: 'درصد مرجوعی', render: (x) => <span className="tabular-nums">{pct(x.return_percent, 2)}</span>, value: (x) => x.return_percent * 100, unit: '٪' },
                { label: 'درصد تخفیف', render: (x) => <span className="tabular-nums">{pct(x.discount_percent, 2)}</span>, value: (x) => x.discount_percent * 100, unit: '٪' },
                { label: 'آخرین فروش', render: (x) => <span className="tabular-nums">{x.last_sale ?? '—'}</span>, value: (x) => x.last_sale ?? '' },
              ]} />
            </AppleCard>
          </>
        )
      }}</Status>
    </div>
  )
}

export function VisitorProfile({ p, code, back, openCustomer, openReturns }) {
  const { isDark } = useAppearance()
  const r = useApi(`/visitor/${encodeURIComponent(code)}`, p)
  const posText = isDark ? 'text-[#30D158]' : 'text-[#16A34A]'
  const posBg = isDark ? 'bg-[#30D158]/15 text-[#30D158] border-[#30D158]/25' : 'bg-[#16A34A]/12 text-[#16A34A] border-[#16A34A]/25'
  if (r.error) {
    return (
      <div className="w-full max-w-[1600px] mx-auto p-6">
        <div className="glass-surface rounded-3xl bg-[#FF453A]/10 border-[#FF453A]/25 text-[#FF453A] p-5 text-sm flex items-center justify-between">
          <span>ویزیتوری با این کد در این هسته فروش پیدا نشد.</span>
          <button type="button" className="glass-pill px-4 py-2 rounded-full text-xs font-semibold text-[var(--text-primary)] cursor-pointer" onClick={back}>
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
        const multi = (j.names?.length > 1) || (j.all_branches?.length > 1)
        const customers = (j.customers ?? []).map((x, idx) => ({ ...x, rank: idx + 1 }))
        const products = (j.products ?? []).map((x, idx) => ({ ...x, rank: idx + 1 }))

        return (
          <>
            {/* Executive Visitor Hero Card */}
            <div className="glass-surface rounded-3xl transition-all p-5 sm:p-6 overflow-hidden relative">
              <div className="absolute top-0 right-0 left-0 h-1.5 bg-gradient-to-r from-[#0A84FF] via-[#30D158] to-[#0A84FF] opacity-85" />

              {/* Header: Visitor Name, Badges & Quick Stats */}
              <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 pb-5 border-b border-[var(--glass-divider)]">
                {/* Right: Avatar + Visitor Name */}
                <div className="flex items-center gap-3.5 sm:gap-4.5 flex-1 min-w-0">
                  <div className="relative shrink-0">
                    <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-[#0A84FF] to-[#30D158] flex items-center justify-center text-white shadow-xl shadow-[#0A84FF]/25 text-2xl font-black">
                      <UserRound size={28} className="text-white" />
                    </div>
                    {j.rank && j.rank <= 3 && (
                      <div className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-[#FF9F0A] text-amber-950 font-black text-xs flex items-center justify-center shadow-md">
                        {j.rank === 1 ? '🥇' : j.rank === 2 ? '🥈' : '🥉'}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#0A84FF]/15 text-[#0A84FF] border border-[#0A84FF]/25">
                        پروفایل ویزیتور
                      </span>
                      {j.rank && (
                        <span className={`px-3 py-0.5 rounded-full text-xs font-extrabold flex items-center gap-1.5 border tabular-nums ${
                          j.rank <= 3
                            ? 'bg-[#FF9F0A]/20 text-[#FF9F0A] border-[#FF9F0A]/40 shadow-xs'
                            : posBg
                        }`}>
                          <Award size={13} />
                          رتبه {fa(j.rank)} از {fa(j.visitor_count)} ویزیتور
                        </span>
                      )}
                    </div>
                    <h1 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight text-[var(--text-primary)]">
                      {j.name || 'نامشخص'}
                    </h1>
                  </div>
                </div>

                {/* Left: Quick Financial Status Pills + Back Button */}
                <div className="flex items-center gap-3 shrink-0 flex-wrap">
                  <div className="glass-inset px-4 py-2.5 rounded-2xl flex items-center gap-3">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${posBg}`}>
                      <CircleDollarSign size={20} />
                    </div>
                    <div>
                      <span className="text-[10px] block font-medium text-[var(--text-secondary)]">فروش عادی دوره</span>
                      <span className={`text-base font-black tabular-nums ${posText}`}>
                        {billions(j.sales_rial).toFixed(1)} <span className="text-xs font-normal">میلیارد ریال</span>
                      </span>
                    </div>
                  </div>

                  <div className="glass-inset px-4 py-2.5 rounded-2xl flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#BF5AF2]/15 text-[#BF5AF2] flex items-center justify-center shrink-0">
                      <Package size={20} />
                    </div>
                    <div>
                      <span className="text-[10px] block font-medium text-[var(--text-secondary)]">تعداد کالای دوره</span>
                      <span className="text-base font-black tabular-nums text-[#BF5AF2]">
                        {fa(Math.round(j.sum_qty || 0))} <span className="text-xs font-normal">قلم کالا</span>
                      </span>
                    </div>
                  </div>

                  <div className="glass-inset px-4 py-2.5 rounded-2xl flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#0A84FF]/15 text-[#0A84FF] flex items-center justify-center shrink-0">
                      <Percent size={20} />
                    </div>
                    <div>
                      <span className="text-[10px] block font-medium text-[var(--text-secondary)]">سهم از کل فروش</span>
                      <span className="text-base font-black tabular-nums text-[#0A84FF]">
                        {pct(j.share, 2)}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={back}
                    className="glass-pill inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-bold text-[var(--text-primary)] hover:bg-[#0A84FF]/15 transition-all shrink-0 cursor-pointer"
                  >
                    <span>← بازگشت به فهرست</span>
                  </button>
                </div>
              </div>

              {/* Structured Metadata Grid (4 Clean Cards) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3.5 pt-5">
                {/* کد ویزیتور */}
                <div className="glass-inset p-3.5 rounded-2xl">
                  <span className="text-[11px] block font-medium mb-1.5 text-[var(--text-secondary)]">کد ویزیتور</span>
                  <span className="text-xs sm:text-sm font-mono font-bold block tabular-nums text-[#0A84FF]" dir="ltr">
                    {j.code}
                  </span>
                </div>

                {/* شعبه */}
                <div className="glass-inset p-3.5 rounded-2xl">
                  <span className="text-[11px] block font-medium mb-1.5 text-[var(--text-secondary)]">شعبه‌های فعال</span>
                  <span className={`text-xs sm:text-sm font-bold block truncate ${posText}`} title={j.all_branches?.join('، ')}>
                    {j.all_branches?.join('، ') || '—'}
                  </span>
                </div>

                {/* بازه فروش */}
                <div className="glass-inset p-3.5 rounded-2xl">
                  <span className="text-[11px] block font-medium mb-1.5 text-[var(--text-secondary)]">بازه ثبت فروش</span>
                  <span className="text-xs sm:text-sm font-medium block tabular-nums text-[var(--text-primary)]">
                    {j.first_sale ?? '—'} تا {j.last_sale ?? '—'}
                  </span>
                </div>

                {/* روزهای فعال */}
                <div className="glass-inset p-3.5 rounded-2xl">
                  <span className="text-[11px] block font-medium mb-1.5 text-[var(--text-secondary)]">روزهای فروش فعال</span>
                  <span className="text-xs sm:text-sm font-bold block tabular-nums text-[#FF9F0A]">
                    {fa(j.active_days)} روز کاری
                  </span>
                </div>
              </div>
            </div>

            {multi && (
              <div className="glass-inset rounded-2xl bg-[#FF9F0A]/10 border-[#FF9F0A]/25 text-[#FF9F0A] px-5 py-3.5 text-xs leading-relaxed flex items-center gap-2.5">
                <span className="text-base">⚠️</span>
                <span>
                  این کد با {j.names?.length > 1 ? `چند نام (${j.names.join('، ')})` : ''}{j.names?.length > 1 && j.all_branches?.length > 1 ? ' و ' : ''}{j.all_branches?.length > 1 ? `چند شعبه (${j.all_branches.length})` : ''} ثبت شده است؛ شاخص‌ها بر پایهٔ کد ویزیتور و یکجا محاسبه می‌شوند.
                </span>
              </div>
            )}

            {/* 12 Bento KPI Cards in 2 Symmetrical Rows of 6 */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-2.5 sm:gap-3.5 w-full">
              <AppleKpiCard label="فروش عادی" value={rial(j.sales_rial)} unit={`${billions(j.sales_rial).toFixed(1)} میلیارد ریال`} icon={CircleDollarSign} tone="teal" />
              <AppleKpiCard label="ریال خالص" value={rial(j.net_rial)} unit="خالص از پروموشن و تخفیف" icon={Award} tone="green" />
              <AppleKpiCard label="تعداد کالا" value={fa(Math.round(j.sum_qty || 0))} unit="قلم کالا معادل فروش" icon={Package} tone="violet" />
              <AppleKpiCard label="رتبه بین ویزیتورها" value={j.rank ? fa(j.rank) : '—'} unit={j.rank ? `از ${fa(j.visitor_count)} ویزیتور فعال` : '—'} icon={Award} tone="amber" />
              <AppleKpiCard label="سهم از کل فروش" value={pct(j.share, 2)} unit="سهم از فروش عادی کل" icon={PieIcon} tone="blue" />
              <AppleKpiCard label="فاکتور فروش" value={fa(j.sales_invoices)} unit="فقره فاکتور صادرشده" icon={FileText} tone="teal" />
              <AppleKpiCard label="مشتری خریدار" value={fa(j.buying_customers)} unit="مشتری یکتا دارای خرید" icon={Users} tone="green" />
              <AppleKpiCard label="روزهای فروش" value={fa(j.active_days)} unit="روز دارای فاکتور موفق" icon={Calendar} tone="teal" />
              <AppleKpiCard label="میانگین هر فاکتور" value={dash(j.avg_invoice_rial)} unit="ریال به ازای هر فاکتور" icon={TrendingUp} tone="blue" />
              <AppleKpiCard label="میانگین هر مشتری" value={dash(j.avg_customer_rial)} unit="ریال به ازای هر خریدار" icon={UserCheck} tone="green" />
              <AppleKpiCard label="سطرهای فاکتور" value={fa(j.sales_lines)} unit="سطر کالای سفارش‌داده‌شده" icon={Layers} tone="amber" />
              <AppleKpiCard label="تنوع اقلام فاکتور" value={fa2(j.avg_lines_per_invoice)} unit="میانگین سطر در هر فاکتور" icon={Package} tone="teal" />
              <AppleKpiCard label="درصد مرجوعی" value={pct(j.return_percent, 2)} unit="نسبت به فروش عادی" icon={RotateCcw} tone="red" />
            </div>

            {/* Charts Row */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 w-full items-stretch">
              <AppleCard title="روند ماهانه فروش ویزیتور" subtitle="میلیارد ریال؛ مستقل از فیلتر ماه" badge="ماهانه">
                <div className="h-72 w-full mt-2" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={months} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                      <defs>
                        <linearGradient id="emeraldVisitorMonthly" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#0A84FF" />
                          <stop offset="100%" stopColor="#30D158" />
                        </linearGradient>
                      </defs>
                      <CartesianGrid vertical={false} stroke="rgba(148, 163, 184, 0.12)" strokeDasharray="3 3" />
                      <XAxis dataKey="year_month" reversed tickFormatter={monthName} tickLine={false} axisLine={false} tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12, fontFamily: 'Vazirmatn' }} />
                      <YAxis
                        orientation="right"
                        tickFormatter={(v) => (v % 1 === 0 && Math.abs(v) >= 10 ? fa(v) : Number(v).toLocaleString('fa-IR', { maximumFractionDigits: 2 }))}
                        tickLine={false}
                        axisLine={false}
                        width={55}
                        tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12, fontFamily: 'Vazirmatn' }}
                      />
                      <Tooltip content={<ChartTip labelFn={monthName} unit="میلیارد ریال" valueFn={(v) => (v == null ? '—' : Number(v).toLocaleString('fa-IR', { minimumFractionDigits: (Number(v) % 1 === 0 && Number(v) >= 10 ? 0 : 1), maximumFractionDigits: 2 }))} />} cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(10, 132, 255, 0.06)' }} />
                      <Bar dataKey="gross" name="فروش عادی" fill="url(#emeraldVisitorMonthly)" radius={[6, 6, 0, 0]} maxBarSize={36} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </AppleCard>

              <AppleCard title="روند روزانه فروش ویزیتور" subtitle="میلیارد ریال، در بازهٔ انتخاب‌شده" badge="روزانه">
                {!days.length ? (
                  <div className="text-center py-20 text-xs text-[var(--text-muted)]">در این بازه فروشی ثبت نشده است.</div>
                ) : (
                  <div className="h-72 w-full mt-2" dir="ltr">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={days} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                        <defs>
                          <linearGradient id="emeraldVisitorDaily" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#30D158" stopOpacity={0.35} />
                            <stop offset="100%" stopColor="#30D158" stopOpacity={0.0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid vertical={false} stroke="rgba(148, 163, 184, 0.12)" strokeDasharray="3 3" />
                        <XAxis dataKey="date" reversed tickFormatter={dayLabel} tickLine={false} axisLine={false} minTickGap={28} tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12, fontFamily: 'Vazirmatn' }} />
                        <YAxis orientation="right" tickFormatter={(v) => fa(v)} tickLine={false} axisLine={false} width={55} tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12, fontFamily: 'Vazirmatn' }} />
                        <Tooltip content={<ChartTip labelFn={dayLabel} unit="میلیارد ریال" />} />
                        <Area
                          type="monotone"
                          dataKey="gross"
                          name="فروش عادی"
                          stroke={isDark ? '#30D158' : '#16A34A'}
                          strokeWidth={2.5}
                          fill="url(#emeraldVisitorDaily)"
                          activeDot={{ r: 5, stroke: isDark ? '#07090E' : '#FFFFFF', strokeWidth: 2 }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </AppleCard>
            </div>

            {/* SplitPies Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4.5 w-full items-stretch">
              <SplitPie title="سهم شعبه‌ها" rows={j.branches} />
              <SplitPie title="سهم برندها" rows={j.brands} />
              <SplitPie title="سهم گرید مشتری" rows={j.grades} />
            </div>

            {/* Tables Row: Top Customers + Top Products with Podium Ranking */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 w-full items-start">
              <AppleCard title="مشتریان برتر" subtitle="۲۰ مشتری پرخرید؛ برای مشاهده پروفایل روی هر ردیف کلیک کنید" badge={`${fa(customers.length)} مشتری`}>
                <Table
                  name={`مشتریان-ویزیتور-${j.code}`}
                  rows={customers}
                  onRow={(x) => openCustomer(x.code)}
                  columns={[
                    {
                      label: 'رتبه',
                      render: (x) => {
                        if (x.rank === 1) return <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#FF9F0A]/20 text-[#FF9F0A] font-black text-xs border border-[#FF9F0A]/40 shadow-xs">🥇</span>
                        if (x.rank === 2) return <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-300/20 text-[var(--text-primary)] font-black text-xs border border-slate-300/40 shadow-xs">🥈</span>
                        if (x.rank === 3) return <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-orange-500/20 text-orange-400 font-black text-xs border border-orange-500/40 shadow-xs">🥉</span>
                        return <span className="text-xs font-semibold tabular-nums text-[var(--text-secondary)]">{fa(x.rank)}</span>
                      },
                      value: (x) => x.rank,
                    },
                    { label: 'کد', render: (x) => <span className="font-mono text-xs tabular-nums" dir="ltr">{x.code}</span>, value: (x) => String(x.code) },
                    {
                      label: 'نام مشتری',
                      render: (x) => (
                        <span className="font-bold transition-colors text-[var(--text-primary)] hover:text-[#0A84FF]">
                          {x.name ?? '—'}
                        </span>
                      ),
                      value: (x) => String(x.name ?? ''),
                    },
                    {
                      label: 'فروش عادی',
                      render: (x) => (
                        <div className="flex flex-col">
                          <span className={`tabular-nums font-bold ${posText}`}>{rial(x.sales_rial)}</span>
                          <span className="text-[10px] tabular-nums font-normal text-[var(--text-muted)]">
                            {billions(x.sales_rial).toFixed(1)} م.ر
                          </span>
                        </div>
                      ),
                      value: (x) => x.sales_rial,
                      unit: 'ریال',
                    },
                    {
                      label: 'تعداد فاکتور',
                      render: (x) => <span className="tabular-nums font-semibold">{fa(x.invoices)}</span>,
                      value: (x) => x.invoices,
                    },
                  ]}
                />
              </AppleCard>

              <AppleCard title="کالاهای برتر" subtitle="۱۵ کالای پرفروش و پرتقاضا" badge={`${fa(products.length)} کالا`}>
                <Table
                  name={`کالاهای-ویزیتور-${j.code}`}
                  rows={products}
                  columns={[
                    {
                      label: 'رتبه',
                      render: (x) => {
                        if (x.rank === 1) return <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#FF9F0A]/20 text-[#FF9F0A] font-black text-xs border border-[#FF9F0A]/40 shadow-xs">🥇</span>
                        if (x.rank === 2) return <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-300/20 text-[var(--text-primary)] font-black text-xs border border-slate-300/40 shadow-xs">🥈</span>
                        if (x.rank === 3) return <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-orange-500/20 text-orange-400 font-black text-xs border border-orange-500/40 shadow-xs">🥉</span>
                        return <span className="text-xs font-semibold tabular-nums text-[var(--text-secondary)]">{fa(x.rank)}</span>
                      },
                      value: (x) => x.rank,
                    },
                    {
                      label: 'نام کالا',
                      render: (x) => <span className="font-bold text-[var(--text-primary)]">{x.name}</span>,
                      value: (x) => String(x.name ?? ''),
                    },
                    {
                      label: 'فروش عادی',
                      render: (x) => (
                        <div className="flex flex-col">
                          <span className={`tabular-nums font-bold ${posText}`}>{rial(x.sales_rial)}</span>
                          <span className="text-[10px] tabular-nums font-normal text-[var(--text-muted)]">
                            {billions(x.sales_rial).toFixed(1)} م.ر
                          </span>
                        </div>
                      ),
                      value: (x) => x.sales_rial,
                      unit: 'ریال',
                    },
                    {
                      label: 'تعداد فروش',
                      render: (x) => <span className="tabular-nums font-bold text-[#FF9F0A]">{fa(x.qty)} <span className="text-[10px] text-[var(--text-secondary)] font-normal">عدد</span></span>,
                      value: (x) => x.qty,
                    },
                  ]}
                />
              </AppleCard>
            </div>

            <ReturnsProfileCard
              data={j.dispatch_returns}
              entity="ویزیتور"
              onOpen={j.dispatch_returns?.matched_names?.length ? () => openReturns(returnsArg('visitor', j.dispatch_returns.matched_names)) : undefined}
            />
          </>
        )
      }}</Status>
    </div>
  )
}

export function VisitorPage({ p, code, setCode, openCustomer, openReturns }) {
  return code
    ? <VisitorProfile key={code} p={p} code={code} back={() => setCode('')} openCustomer={openCustomer} openReturns={openReturns} />
    : <VisitorList p={p} openVisitor={setCode} />
}
