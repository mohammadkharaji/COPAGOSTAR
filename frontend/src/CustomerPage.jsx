import { useState } from 'react'
import { BarChart, Bar, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Award, Calendar, CircleDollarSign, Download, FileText, Layers, Package, Search, Store, TrendingUp, UserRound, X } from 'lucide-react'
import { useApi } from './api'
import { useAppearance } from './AppearanceContext'
import { fa, monthName } from './format'
import { AppleCard, AppleKpiCard, ChartTip, pct, rial, Status } from './ui'
import { ReturnsProfileCard, returnsArg } from './ReturnsPage'
import { ChurnAndNboCard } from './components/Phase3Intelligence'

const billions = (v) => v / 1e9

function downloadCsv(filename, headers, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export function CustomerPage({ core, code, setCode, openReturns }) {
  const { isDark } = useAppearance()
  const [draft, setDraft] = useState(code ?? '')
  const [productQuery, setProductQuery] = useState('')
  const reasonFilter = new URLSearchParams(location.hash.split('?')[1] || '').get('reason') || undefined
  const r = useApi(`/customer/${encodeURIComponent(code ?? '')}`, { core, reason: reasonFilter }, Boolean(code))

  return (
    <div className="w-full max-w-[1600px] mx-auto space-y-5">
      {/* Floating Glass Search & Quick Access Bar */}
      <form
        data-tour="customer-search"
        className={`rounded-2xl border p-3.5 sm:p-4 flex items-center justify-between gap-4 flex-wrap ${
          isDark
            ? 'bg-[var(--sr-bg-surface)] border-emerald-500/15 shadow-[0_4px_20px_rgba(0,0,0,0.35)]'
            : 'bg-white/95 border-slate-200/90 shadow-xs'
        }`}
        onSubmit={(e) => { e.preventDefault(); if (draft.trim()) setCode(draft.trim()) }}
      >
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap flex-1 max-w-xl">
          <div className="relative flex-1 min-w-[200px]">
            <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none">
              <Search size={16} className={isDark ? 'text-slate-400' : 'text-slate-500'} />
            </div>
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="جستجوی کد مشتری (مثلاً Gol100101)..."
              dir="ltr"
              className={`w-full pr-10 pl-4 py-2 text-sm rounded-xl border sr-focus-ring transition-colors ${
                isDark
                  ? 'bg-black/40 border-white/10 text-slate-100 placeholder-slate-500 focus:border-emerald-500/60 focus:bg-black/60'
                  : 'bg-slate-50 border-slate-200 text-slate-800 placeholder-slate-400 focus:border-emerald-600 focus:bg-white'
              }`}
            />
          </div>
          <button
            type="submit"
            className="bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold px-5 py-2.5 rounded-xl shadow-xs active:scale-[0.98] transition-[background-color,border-color,color,transform,opacity]"
          >
            نمایش پروفایل
          </button>
        </div>

        {code && (
          <div className="flex items-center gap-2">
            <span className={`px-3 py-1 rounded-full text-xs font-bold ${
              isDark ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
            }`} dir="ltr">
              کد فعال: {code}
            </span>
            <button
              type="button"
              onClick={() => { setCode(''); setDraft('') }}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                isDark ? 'bg-white/5 hover:bg-white/10 text-slate-300' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              ✕ پاک کردن
            </button>
          </div>
        )}
      </form>

      {code && <div data-tour="customer-churn"><ChurnAndNboCard core={core || 'kg'} customerCode={code} /></div>}

      {!code && (
        <AppleCard>
          <div className="text-center py-12 space-y-3">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-tr from-emerald-600/20 to-teal-500/20 flex items-center justify-center text-emerald-400">
              <UserRound size={32} />
            </div>
            <h3 className={`text-base font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>کد مشتری را وارد کنید</h3>
            <p className={`text-xs max-w-md mx-auto ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              کد مشتری مورد نظر را جستجو کنید یا از طریق کلیک روی مشتریان در بخش پارتو و گزارش‌های فروش، پروفایل تفصیلی را فراخوانی نمایید.
            </p>
          </div>
        </AppleCard>
      )}

      {code && r.error && (
        <div className="rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 px-5 py-4 text-sm font-semibold text-center">
          مشتری با کد «{code}» در این هسته فروش پیدا نشد.
        </div>
      )}

      {code && !r.error && (
        <Status state={r}>{(j) => {
          const total = (j.months ?? []).reduce((s, m) => s + (m.sales_rial || 0), 0)
          const invoices = (j.months ?? []).reduce((s, m) => s + (m.invoices || 0), 0)
          const totalDiscounts = (j.months ?? []).reduce((s, m) => s + (m.discount_rial || 0), 0)
          const avgInvoice = invoices > 0 ? Math.round(total / invoices) : 0
          const d = (j.months ?? []).map((m) => ({ ...m, gross: billions(m.sales_rial) }))
          const isVip = String(j.grade ?? '').toUpperCase().includes('VIP')
          const products = (j.products ?? []).map((x, idx) => ({ ...x, rank: idx + 1 }))
          const brandTotal = (j.brands ?? []).reduce((s, b) => s + (b.sales_rial || 0), 0)
          const brands = (j.brands ?? []).map((x, idx) => ({
            ...x,
            rank: idx + 1,
            share: brandTotal > 0 ? x.sales_rial / brandTotal : 0
          }))
          const maxMonth = (j.months ?? []).reduce((max, m) => ((m.sales_rial || 0) > (max?.sales_rial || 0) ? m : max), j.months?.[0])

          return (
            <div className="space-y-5">
              {/* Executive Customer Identity Bento Card */}
              <div
                data-tour="customer-identity"
                className={`rounded-2xl sm:rounded-3xl border transition-colors p-5 sm:p-6 overflow-hidden relative ${
                  isDark
                    ? 'bg-[var(--sr-bg-surface)] border-emerald-500/20 shadow-[0_12px_40px_rgba(0,0,0,0.5)]'
                    : 'bg-white/95 border-slate-200/90 shadow-[0_8px_30px_rgb(0,0,0,0.04)]'
                }`}
              >
                {/* Top Accent Gradient Line */}
                <div className={`absolute top-0 right-0 left-0 h-1.5 bg-gradient-to-r ${
                  isVip
                    ? 'from-amber-400 via-yellow-400 to-amber-500'
                    : 'from-emerald-500 via-teal-400 to-emerald-600'
                }`} />

                {/* Header: Customer Name & Header Badges */}
                <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 pb-5 border-b border-white/5">
                  {/* Right: Emblem + Customer Name */}
                  <div className="flex items-center gap-3.5 sm:gap-4.5 flex-1 min-w-0">
                    <div className="relative shrink-0">
                      <div className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center text-white shadow-xl text-2xl font-black ${
                        isVip
                          ? 'bg-gradient-to-br from-amber-500 via-amber-600 to-yellow-600 text-amber-950 shadow-amber-900/30'
                          : 'bg-gradient-to-br from-emerald-500 to-teal-700 shadow-emerald-900/30'
                      }`}>
                        {isVip ? '👑' : <Store size={28} className="text-white" />}
                      </div>
                      {isVip && (
                        <span className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded-full bg-amber-400 text-amber-950 font-black text-xs shadow-sm">
                          VIP
                        </span>
                      )}
                    </div>

                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          isDark ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}>
                          پروفایل مشتری
                        </span>
                        {j.grade && (
                          <span className={`px-3 py-0.5 rounded-full text-xs font-extrabold flex items-center gap-1 ${
                            isVip
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-xs'
                              : isDark
                              ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}>
                            {isVip ? '👑 گرید VIP' : `گرید ${j.grade}`}
                          </span>
                        )}
                      </div>
                      <h1 className={`text-xl sm:text-2xl lg:text-3xl font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                        {j.name || j.sales_point || 'مشتری بدون نام'}
                      </h1>
                      {j.sales_point && j.sales_point !== j.name && (
                        <p className={`text-xs font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                          نام تابلو: <span className={isDark ? 'text-slate-200' : 'text-slate-700'}>{j.sales_point}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Left: Quick Financial Status Pills */}
                  <div className="flex items-center gap-3 shrink-0 flex-wrap">
                    <div className={`px-4 py-2.5 rounded-2xl border ${isDark ? 'bg-black/40 border-white/10' : 'bg-slate-50 border-slate-200'} flex items-center gap-3`}>
                      <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                        <CircleDollarSign size={20} />
                      </div>
                      <div>
                        <span className={`text-xs block font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>مجموع خرید دوره</span>
                        <span className={`text-base font-black tabular-nums ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                          {billions(total).toFixed(1)} <span className="text-xs font-normal">میلیارد ریال</span>
                        </span>
                      </div>
                    </div>
                    <div className={`px-4 py-2.5 rounded-2xl border ${isDark ? 'bg-black/40 border-white/10' : 'bg-slate-50 border-slate-200'} flex items-center gap-3`}>
                      <div className="w-9 h-9 rounded-xl bg-teal-500/15 text-teal-400 flex items-center justify-center shrink-0">
                        <Calendar size={20} />
                      </div>
                      <div>
                        <span className={`text-xs block font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>آخرین تاریخ خرید</span>
                        <span className={`text-base font-bold tabular-nums ${isDark ? 'text-teal-300' : 'text-teal-700'}`}>
                          {j.last_purchase ?? '—'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Structured Metadata Grid (6 Clean Cards) */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3.5 pt-5">
                  {/* نام فروشگاه / تابلو */}
                  <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-black/30 border-white/5' : 'bg-slate-50/80 border-slate-200'}`}>
                    <span className={`text-xs block font-medium mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>نام فروشگاه / تابلو</span>
                    <span className={`text-xs sm:text-sm font-bold block truncate ${isDark ? 'text-slate-100' : 'text-slate-900'}`} title={j.sales_point || j.name}>
                      {j.sales_point || j.name || '—'}
                    </span>
                  </div>

                  {/* کد مشتری */}
                  <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-black/30 border-white/5' : 'bg-slate-50/80 border-slate-200'}`}>
                    <span className={`text-xs block font-medium mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>کد مشتری</span>
                    <span className={`text-xs sm:text-sm font-mono font-bold block ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`} dir="ltr">
                      {j.code}
                    </span>
                  </div>

                  {/* شعبه */}
                  <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-black/30 border-white/5' : 'bg-slate-50/80 border-slate-200'}`}>
                    <span className={`text-xs block font-medium mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>شعبه</span>
                    <span className={`text-xs sm:text-sm font-bold block truncate ${isDark ? 'text-teal-300' : 'text-teal-700'}`}>
                      {j.branch || '—'}
                    </span>
                  </div>

                  {/* ویزیتور */}
                  <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-black/30 border-white/5' : 'bg-slate-50/80 border-slate-200'}`}>
                    <span className={`text-xs block font-medium mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>ویزیتور فعال</span>
                    <span className={`text-xs sm:text-sm font-semibold block truncate ${isDark ? 'text-slate-200' : 'text-slate-800'}`} title={j.visitor}>
                      {j.visitor || '—'}
                    </span>
                  </div>

                  {/* شهر و منطقه */}
                  <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-black/30 border-white/5' : 'bg-slate-50/80 border-slate-200'}`}>
                    <span className={`text-xs block font-medium mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>شهر / منطقه</span>
                    <span className={`text-xs sm:text-sm font-medium block truncate ${isDark ? 'text-slate-300' : 'text-slate-700'}`} title={[j.city, j.region].filter(Boolean).join(' / ')}>
                      {[j.city, j.region].filter(Boolean).join(' / ') || '—'}
                    </span>
                  </div>

                  {/* گرید مشتری */}
                  <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-black/30 border-white/5' : 'bg-slate-50/80 border-slate-200'}`}>
                    <span className={`text-xs block font-medium mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>سطح وفاداری</span>
                    <span className={`text-xs sm:text-sm font-black block ${
                      isVip ? 'text-amber-400' : isDark ? 'text-emerald-400' : 'text-emerald-700'
                    }`}>
                      {j.grade ? (isVip ? 'VIP ★' : `گرید ${j.grade}`) : 'عادی'}
                    </span>
                  </div>
                </div>
              </div>

              {/* 5 Symmetrical Apple Bento KPI Cards */}
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-2.5 sm:gap-3.5 w-full">
                <AppleKpiCard label="جمع خرید عادی" value={rial(total)} unit={`${billions(total).toFixed(1)} میلیارد ریال`} icon={CircleDollarSign} tone="teal" />
                <AppleKpiCard label="تعداد فاکتور" value={fa(invoices)} unit="فقره فاکتور موفق" icon={FileText} tone="blue" />
                <AppleKpiCard label="میانگین هر فاکتور" value={avgInvoice > 0 ? rial(avgInvoice) : '—'} unit="ریال به ازای هر خرید" icon={TrendingUp} tone="green" />
                <AppleKpiCard label="مجموع تخفیف‌ها" value={rial(totalDiscounts)} unit={total > 0 ? `${pct(totalDiscounts / total, 1)} تخفیف موثر` : 'ریال'} icon={Award} tone="amber" />
                <AppleKpiCard label="تاریخ آخرین خرید" value={j.last_purchase ?? '—'} unit="آخرین ثبت فاکتور" icon={Calendar} tone="violet" />
              </div>

              {/* Monthly Pattern Bar Chart Bento */}
              <div data-tour="customer-history">
                <AppleCard
                  title="الگوی ماهانه خرید مشتری"
                  subtitle={maxMonth && maxMonth.sales_rial > 0 ? `فروش ناخالص به میلیارد ریال • اوج خرید در ${monthName(maxMonth.year_month)} (${billions(maxMonth.sales_rial).toFixed(1)} م.ر)` : 'فروش ناخالص به میلیارد ریال'}
                  badge="روند ماهانه"
                >
                  <div className="h-72 w-full mt-2" dir="ltr">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={d} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                        <defs>
                          <linearGradient id="emeraldCustMonthly" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#10B981" />
                            <stop offset="100%" stopColor="#059669" />
                          </linearGradient>
                        </defs>
                        <CartesianGrid vertical={false} stroke={isDark ? 'rgba(255,255,255,0.06)' : '#E5E5EA'} strokeDasharray="3 3" />
                        <XAxis dataKey="year_month" reversed tickFormatter={monthName} tickLine={false} axisLine={false} tick={{ fill: isDark ? '#94A3B8' : '#86868B', fontSize: 12, fontFamily: 'Vazirmatn' }} />
                        <YAxis
                          orientation="right"
                          tickFormatter={(v) => (v % 1 === 0 && Math.abs(v) >= 10 ? fa(v) : Number(v).toLocaleString('fa-IR', { maximumFractionDigits: 2 }))}
                          tickLine={false}
                          axisLine={false}
                          width={55}
                          tick={{ fill: isDark ? '#94A3B8' : '#86868B', fontSize: 12, fontFamily: 'Vazirmatn' }}
                        />
                        <Tooltip
                          content={<ChartTip labelFn={monthName} unit="میلیارد ریال" valueFn={(v) => (v == null ? '—' : Number(v).toLocaleString('fa-IR', { minimumFractionDigits: (Number(v) % 1 === 0 && Number(v) >= 10 ? 0 : 1), maximumFractionDigits: 2 }))} />}
                          cursor={{ fill: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)' }}
                        />
                        <Bar dataKey="gross" name="فروش عادی" fill="url(#emeraldCustMonthly)" radius={[6, 6, 0, 0]} maxBarSize={36} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </AppleCard>
              </div>

              {/* Products & Brands Bento Row (Zero Horizontal Scroll) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 w-full items-start">
                {/* Purchased Products (7 Cols) */}
                <div className="lg:col-span-7">
                  <div
                    className={`relative overflow-hidden rounded-2xl sm:rounded-3xl border p-4 sm:p-6 ${
                      isDark
                        ? 'bg-[#0A0F0D] border-white/[0.08] text-slate-100 shadow-[0_12px_36px_rgba(0,0,0,0.45)]'
                        : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
                    }`}
                  >
                    <div className="absolute top-0 inset-x-6 h-[1.5px] bg-gradient-to-l from-transparent via-emerald-400/75 to-transparent pointer-events-none" />

                    <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
                      <div className="flex items-center gap-2.5">
                        <span className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
                          isDark ? 'bg-emerald-500/15 border-emerald-500/25 text-emerald-400' : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        }`}>
                          <Package size={17} />
                        </span>
                        <div>
                          <div className="flex items-center gap-2">
                            <h2 className="text-sm sm:text-base font-extrabold">کالاهای خریداری‌شده</h2>
                            <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                              isDark ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25' : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}>
                              {fa(products.length)} کالا
                            </span>
                          </div>
                          <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            ۱۵ کالای برتر بر اساس مبلغ فروش
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 w-full sm:w-auto">
                        <div className="relative flex-1 sm:w-44">
                          <Search size={13} className={`absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none ${isDark ? 'text-slate-500' : 'text-slate-400'}`} />
                          <input
                            type="text"
                            value={productQuery}
                            onChange={(e) => setProductQuery(e.target.value)}
                            placeholder="جستجوی کالا..."
                            className={`w-full rounded-xl pr-8 pl-7 py-1.5 text-xs border sr-focus-ring transition-colors ${
                              isDark
                                ? 'bg-white/[0.04] border-white/10 text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/50'
                                : 'bg-slate-50 border-slate-200 text-slate-800 placeholder:text-slate-400 focus:border-emerald-500/50'
                            }`}
                          />
                          {productQuery && (
                            <button
                              type="button"
                              onClick={() => setProductQuery('')}
                              className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                            >
                              <X size={12} />
                            </button>
                          )}
                        </div>
                        {products.length > 0 && (
                          <button
                            type="button"
                            onClick={() => downloadCsv(
                              `customer-${code}-products.csv`,
                              ['رتبه', 'نام کالا', 'مبلغ خرید (ریال)', 'تعداد (عدد)'],
                              products.map((x) => [x.rank, x.name, x.sales_rial, x.qty]),
                            )}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer shrink-0 ${
                              isDark
                                ? 'bg-white/[0.05] hover:bg-white/[0.1] border-white/10 text-slate-200'
                                : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                            }`}
                          >
                            <Download size={13} />
                            <span>CSV</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {(() => {
                      const q = productQuery.trim().toLowerCase()
                      const shown = q ? products.filter((x) => String(x.name || '').toLowerCase().includes(q)) : products
                      const maxSales = products[0]?.sales_rial || 1
                      if (!shown.length) {
                        return (
                          <div className={`py-10 text-center text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                            کالایی مطابق جستجو یافت نشد.
                          </div>
                        )
                      }
                      return (
                        <div className="space-y-2 max-h-[460px] overflow-y-auto pl-1">
                          {shown.map((x) => {
                            const barPct = Math.max(6, Math.min(100, Math.round(((x.sales_rial || 0) / maxSales) * 100)))
                            return (
                              <div
                                key={`${x.rank}-${x.name}`}
                                className={`relative overflow-hidden rounded-2xl border p-3 transition-colors ${
                                  isDark
                                    ? 'bg-white/[0.025] border-white/[0.06] hover:border-emerald-500/30'
                                    : 'bg-slate-50/80 border-slate-200/80 hover:border-emerald-300'
                                }`}
                              >
                                <div
                                  className="absolute inset-y-0 right-0 bg-emerald-500/[0.06] pointer-events-none"
                                  style={{ width: `${barPct}%` }}
                                />
                                <div className="relative flex items-center justify-between gap-3">
                                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                    <span
                                      className={`w-7 h-7 rounded-xl flex items-center justify-center font-black text-xs shrink-0 ${
                                        x.rank === 1
                                          ? 'bg-gradient-to-tr from-amber-500 to-yellow-300 text-amber-950 shadow-xs'
                                          : x.rank === 2
                                          ? 'bg-slate-300 text-slate-800'
                                          : x.rank === 3
                                          ? 'bg-orange-500/25 text-orange-400 border border-orange-500/30'
                                          : isDark
                                          ? 'bg-white/[0.05] text-slate-400'
                                          : 'bg-slate-200/80 text-slate-600'
                                      }`}
                                    >
                                      {fa(x.rank)}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                      <div className={`text-xs sm:text-[12.5px] font-bold leading-snug break-words ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                                        {x.name}
                                      </div>
                                      <div className="text-xs font-bold text-amber-500 tabular-nums mt-0.5">
                                        {fa(x.qty)} <span className={`font-normal ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>عدد</span>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="text-left shrink-0">
                                    <div className={`text-xs sm:text-sm font-black tabular-nums ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                                      {billions(x.sales_rial).toFixed(1)} م.ر
                                    </div>
                                    <div className={`text-xs tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                      {rial(x.sales_rial)} ریال
                                    </div>
                                  </div>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      )
                    })()}
                  </div>
                </div>

                {/* Brand Mix (5 Cols) */}
                <div className="lg:col-span-5">
                  <div
                    className={`relative overflow-hidden rounded-2xl sm:rounded-3xl border p-4 sm:p-6 ${
                      isDark
                        ? 'bg-[#0A0F0D] border-white/[0.08] text-slate-100 shadow-[0_12px_36px_rgba(0,0,0,0.45)]'
                        : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
                    }`}
                  >
                    <div className="absolute top-0 inset-x-6 h-[1.5px] bg-gradient-to-l from-transparent via-amber-400/75 to-transparent pointer-events-none" />

                    <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
                      <div className="flex items-center gap-2.5">
                        <span className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
                          isDark ? 'bg-amber-500/15 border-amber-500/25 text-amber-400' : 'bg-amber-50 border-amber-200 text-amber-700'
                        }`}>
                          <Layers size={17} />
                        </span>
                        <div>
                          <div className="flex items-center gap-2">
                            <h2 className="text-sm sm:text-base font-extrabold">ترکیب برندها</h2>
                            <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                              isDark ? 'bg-amber-500/15 text-amber-300 border-amber-500/25' : 'bg-amber-50 text-amber-700 border-amber-200'
                            }`}>
                              {fa(brands.length)} برند
                            </span>
                          </div>
                          <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            سهم هر برند از کل خرید مشتری
                          </p>
                        </div>
                      </div>

                      {brands.length > 0 && (
                        <button
                          type="button"
                          onClick={() => downloadCsv(
                            `customer-${code}-brands.csv`,
                            ['رتبه', 'برند', 'مبلغ خرید (ریال)', 'سهم از سبد (٪)'],
                            brands.map((x) => [x.rank, x.name, x.sales_rial, Math.round((x.share || 0) * 1000) / 10]),
                          )}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                            isDark
                              ? 'bg-white/[0.05] hover:bg-white/[0.1] border-white/10 text-slate-200'
                              : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                          }`}
                        >
                          <Download size={13} />
                          <span>CSV</span>
                        </button>
                      )}
                    </div>

                    {!brands.length ? (
                      <div className={`py-10 text-center text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                        برندی ثبت نشده است.
                      </div>
                    ) : (
                      <div className="space-y-2.5 max-h-[460px] overflow-y-auto pl-1">
                        {brands.map((x) => (
                          <div
                            key={`${x.rank}-${x.name}`}
                            className={`rounded-2xl border p-3 transition-colors space-y-2 ${
                              isDark
                                ? 'bg-white/[0.025] border-white/[0.06] hover:border-amber-500/30'
                                : 'bg-slate-50/80 border-slate-200/80 hover:border-amber-300'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`w-7 h-7 rounded-xl flex items-center justify-center font-black text-xs shrink-0 ${
                                    x.rank === 1
                                      ? 'bg-gradient-to-tr from-amber-500 to-yellow-300 text-amber-950 shadow-xs'
                                      : x.rank === 2
                                      ? 'bg-slate-300 text-slate-800'
                                      : x.rank === 3
                                      ? 'bg-orange-500/25 text-orange-400 border border-orange-500/30'
                                      : isDark
                                      ? 'bg-white/[0.05] text-slate-400'
                                      : 'bg-slate-200/80 text-slate-600'
                                  }`}
                                >
                                  {fa(x.rank)}
                                </span>
                                <span className={`text-xs sm:text-[13px] font-extrabold truncate ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                                  {x.name}
                                </span>
                              </div>

                              <div className="text-left shrink-0">
                                <div className={`text-xs font-black tabular-nums ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                                  {billions(x.sales_rial).toFixed(1)} م.ر
                                </div>
                                <div className={`text-xs tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                  {rial(x.sales_rial)} ریال
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2.5">
                              <div className={`flex-1 h-2 rounded-full overflow-hidden ${isDark ? 'bg-white/10' : 'bg-slate-200'}`}>
                                <div
                                  className="h-full rounded-full bg-gradient-to-l from-emerald-500 to-teal-400"
                                  style={{ width: `${Math.min(100, Math.max(4, (x.share || 0) * 100))}%` }}
                                />
                              </div>
                              <span className={`text-xs font-extrabold tabular-nums min-w-[38px] text-left ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                                {pct(x.share, 1)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Returns Card */}
              <ReturnsProfileCard data={j.dispatch_returns} entity="مشتری" onOpen={() => openReturns(returnsArg('customer', code))} />
            </div>
          )
        }}</Status>
      )}
    </div>
  )
}
