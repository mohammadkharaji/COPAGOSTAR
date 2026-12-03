import { useState } from 'react'
import { BarChart, Bar, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Award, Calendar, CircleDollarSign, Download, FileText, Layers, Package, Search, Store, TrendingUp, UserRound, X } from 'lucide-react'
import { useApi } from './api'
import { useAppearance } from './AppearanceContext'
import { fa, monthName } from './format'
import { AppleCard, AppleKpiCard, ChartTip, pct, rial, Status } from './ui'
import { ReturnsProfileCard, returnsArg } from './ReturnsPage'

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
  const posText = isDark ? 'text-[#30D158]' : 'text-[#16A34A]'
  const posBg = isDark ? 'bg-[#30D158]/15 text-[#30D158] border-[#30D158]/25' : 'bg-[#16A34A]/12 text-[#16A34A] border-[#16A34A]/25'
  const trackBg = isDark ? 'bg-white/[0.08]' : 'bg-slate-200/70'

  return (
    <div className="w-full max-w-[1600px] mx-auto space-y-5">
      {/* Floating Glass Search & Quick Access Bar */}
      <form
        className="glass-surface rounded-3xl p-4 sm:p-5 flex items-center justify-between gap-4 flex-wrap"
        onSubmit={(e) => { e.preventDefault(); if (draft.trim()) setCode(draft.trim()) }}
      >
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap flex-1 max-w-xl">
          <div className="relative flex-1 min-w-[200px]">
            <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none">
              <Search size={16} className="text-[var(--text-muted)]" />
            </div>
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="جستجوی کد مشتری (مثلاً Gol100101)..."
              dir="ltr"
              className="glass-input w-full pr-10 pl-4 py-2.5 text-sm rounded-2xl placeholder:text-[var(--text-muted)]"
            />
          </div>
          <button
            type="submit"
            className="bg-[#0A84FF] hover:bg-[#0A84FF]/90 text-white text-xs font-bold px-5 py-2.5 rounded-full shadow-sm shadow-[#0A84FF]/25 active:scale-[0.98] transition-all cursor-pointer"
          >
            نمایش پروفایل
          </button>
        </div>

        {code && (
          <div className="flex items-center gap-2">
            <span className={`px-3 py-1 rounded-full text-xs font-bold border tabular-nums ${posBg}`} dir="ltr">
              کد فعال: {code}
            </span>
            <button
              type="button"
              onClick={() => { setCode(''); setDraft('') }}
              className="glass-pill px-3.5 py-1.5 rounded-full text-xs font-semibold text-[var(--text-primary)] hover:bg-[#FF453A]/15 hover:text-[#FF453A] transition-colors cursor-pointer"
            >
              ✕ پاک کردن
            </button>
          </div>
        )}
      </form>

      {!code && (
        <AppleCard>
          <div className="text-center py-12 space-y-3">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#0A84FF]/15 flex items-center justify-center text-[#0A84FF]">
              <UserRound size={32} />
            </div>
            <h3 className="text-base font-bold text-[var(--text-primary)]">کد مشتری را وارد کنید</h3>
            <p className="text-xs max-w-md mx-auto text-[var(--text-secondary)]">
              کد مشتری مورد نظر را جستجو کنید یا از طریق کلیک روی مشتریان در بخش پارتو و گزارش‌های فروش، پروفایل تفصیلی را فراخوانی نمایید.
            </p>
          </div>
        </AppleCard>
      )}

      {code && r.error && (
        <div className="glass-surface rounded-3xl border-[#FF453A]/30 bg-[#FF453A]/10 text-[#FF453A] px-5 py-4 text-sm font-semibold text-center">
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
              <div className="glass-surface rounded-3xl transition-all p-5 sm:p-6 overflow-hidden relative">
                {/* Top Accent Gradient Line */}
                <div className={`absolute top-0 right-0 left-0 h-1.5 bg-gradient-to-r ${
                  isVip
                    ? 'from-[#FF9F0A] via-yellow-400 to-[#FF9F0A]'
                    : 'from-[#0A84FF] via-[#30D158] to-[#0A84FF]'
                }`} />

                {/* Header: Customer Name & Header Badges */}
                <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 pb-5 border-b border-[var(--glass-divider)]">
                  {/* Right: Emblem + Customer Name */}
                  <div className="flex items-center gap-3.5 sm:gap-4.5 flex-1 min-w-0">
                    <div className="relative shrink-0">
                      <div className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center text-white shadow-xl text-2xl font-black ${
                        isVip
                          ? 'bg-gradient-to-br from-[#FF9F0A] to-amber-600 text-amber-950 shadow-[#FF9F0A]/25'
                          : 'bg-gradient-to-br from-[#0A84FF] to-[#30D158] shadow-[#0A84FF]/25'
                      }`}>
                        {isVip ? '👑' : <Store size={28} className="text-white" />}
                      </div>
                      {isVip && (
                        <span className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded-full bg-[#FF9F0A] text-amber-950 font-black text-[9px] shadow-sm">
                          VIP
                        </span>
                      )}
                    </div>

                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#0A84FF]/15 text-[#0A84FF] border border-[#0A84FF]/25">
                          پروفایل مشتری
                        </span>
                        {j.grade && (
                          <span className={`px-3 py-0.5 rounded-full text-xs font-extrabold flex items-center gap-1 border ${
                            isVip
                              ? 'bg-[#FF9F0A]/20 text-[#FF9F0A] border-[#FF9F0A]/40 shadow-xs'
                              : posBg
                          }`}>
                            {isVip ? '👑 گرید VIP' : `گرید ${j.grade}`}
                          </span>
                        )}
                      </div>
                      <h1 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight text-[var(--text-primary)]">
                        {j.name || j.sales_point || 'مشتری بدون نام'}
                      </h1>
                      {j.sales_point && j.sales_point !== j.name && (
                        <p className="text-xs font-medium text-[var(--text-secondary)]">
                          نام تابلو: <span className="text-[var(--text-primary)]">{j.sales_point}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Left: Quick Financial Status Pills */}
                  <div className="flex items-center gap-3 shrink-0 flex-wrap">
                    <div className="glass-inset px-4 py-2.5 rounded-2xl flex items-center gap-3">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${posBg}`}>
                        <CircleDollarSign size={20} />
                      </div>
                      <div>
                        <span className="text-[10px] block font-medium text-[var(--text-secondary)]">مجموع خرید دوره</span>
                        <span className={`text-base font-black tabular-nums ${posText}`}>
                          {billions(total).toFixed(1)} <span className="text-xs font-normal">میلیارد ریال</span>
                        </span>
                      </div>
                    </div>
                    <div className="glass-inset px-4 py-2.5 rounded-2xl flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-[#0A84FF]/15 text-[#0A84FF] flex items-center justify-center shrink-0">
                        <Calendar size={20} />
                      </div>
                      <div>
                        <span className="text-[10px] block font-medium text-[var(--text-secondary)]">آخرین تاریخ خرید</span>
                        <span className="text-base font-bold tabular-nums text-[#0A84FF]">
                          {j.last_purchase ?? '—'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Structured Metadata Grid (6 Clean Cards) */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3.5 pt-5">
                  {/* نام فروشگاه / تابلو */}
                  <div className="glass-inset p-3.5 rounded-2xl">
                    <span className="text-[11px] block font-medium mb-1.5 text-[var(--text-secondary)]">نام فروشگاه / تابلو</span>
                    <span className="text-xs sm:text-sm font-bold block truncate text-[var(--text-primary)]" title={j.sales_point || j.name}>
                      {j.sales_point || j.name || '—'}
                    </span>
                  </div>

                  {/* کد مشتری */}
                  <div className="glass-inset p-3.5 rounded-2xl">
                    <span className="text-[11px] block font-medium mb-1.5 text-[var(--text-secondary)]">کد مشتری</span>
                    <span className="text-xs sm:text-sm font-mono font-bold block tabular-nums text-[#0A84FF]" dir="ltr">
                      {j.code}
                    </span>
                  </div>

                  {/* شعبه */}
                  <div className="glass-inset p-3.5 rounded-2xl">
                    <span className="text-[11px] block font-medium mb-1.5 text-[var(--text-secondary)]">شعبه</span>
                    <span className={`text-xs sm:text-sm font-bold block truncate ${posText}`}>
                      {j.branch || '—'}
                    </span>
                  </div>

                  {/* ویزیتور */}
                  <div className="glass-inset p-3.5 rounded-2xl">
                    <span className="text-[11px] block font-medium mb-1.5 text-[var(--text-secondary)]">ویزیتور فعال</span>
                    <span className="text-xs sm:text-sm font-semibold block truncate text-[var(--text-primary)]" title={j.visitor}>
                      {j.visitor || '—'}
                    </span>
                  </div>

                  {/* شهر و منطقه */}
                  <div className="glass-inset p-3.5 rounded-2xl">
                    <span className="text-[11px] block font-medium mb-1.5 text-[var(--text-secondary)]">شهر / منطقه</span>
                    <span className="text-xs sm:text-sm font-medium block truncate text-[var(--text-secondary)]" title={[j.city, j.region].filter(Boolean).join(' / ')}>
                      {[j.city, j.region].filter(Boolean).join(' / ') || '—'}
                    </span>
                  </div>

                  {/* گرید مشتری */}
                  <div className="glass-inset p-3.5 rounded-2xl">
                    <span className="text-[11px] block font-medium mb-1.5 text-[var(--text-secondary)]">سطح وفاداری</span>
                    <span className={`text-xs sm:text-sm font-black block ${
                      isVip ? 'text-[#FF9F0A]' : posText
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
                      <Tooltip
                        content={<ChartTip labelFn={monthName} unit="میلیارد ریال" valueFn={(v) => (v == null ? '—' : Number(v).toLocaleString('fa-IR', { minimumFractionDigits: (Number(v) % 1 === 0 && Number(v) >= 10 ? 0 : 1), maximumFractionDigits: 2 }))} />}
                        cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(10, 132, 255, 0.06)' }}
                      />
                      <Bar dataKey="gross" name="فروش عادی" fill="url(#emeraldCustMonthly)" radius={[6, 6, 0, 0]} maxBarSize={36} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </AppleCard>

              {/* Products & Brands Bento Row (Zero Horizontal Scroll) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 w-full items-start">
                {/* Purchased Products (7 Cols) */}
                <div className="lg:col-span-7">
                  <div className="glass-surface relative overflow-hidden rounded-3xl p-5 sm:p-6">
                    <div className="absolute top-0 inset-x-6 h-[1.5px] bg-gradient-to-l from-transparent via-[#30D158]/75 to-transparent pointer-events-none" />

                    <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
                      <div className="flex items-center gap-2.5">
                        <span className={`w-9 h-9 rounded-xl flex items-center justify-center border ${posBg}`}>
                          <Package size={17} />
                        </span>
                        <div>
                          <div className="flex items-center gap-2">
                            <h2 className="text-sm sm:text-base font-extrabold text-[var(--text-primary)]">کالاهای خریداری‌شده</h2>
                            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border tabular-nums ${posBg}`}>
                              {fa(products.length)} کالا
                            </span>
                          </div>
                          <p className="text-xs mt-0.5 text-[var(--text-secondary)]">
                            ۱۵ کالای برتر بر اساس مبلغ فروش
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 w-full sm:w-auto">
                        <div className="relative flex-1 sm:w-44">
                          <Search size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-[var(--text-muted)]" />
                          <input
                            type="text"
                            value={productQuery}
                            onChange={(e) => setProductQuery(e.target.value)}
                            placeholder="جستجوی کالا..."
                            className="glass-input w-full rounded-xl pr-8 pl-7 py-1.5 text-xs placeholder:text-[var(--text-muted)]"
                          />
                          {productQuery && (
                            <button
                              type="button"
                              onClick={() => setProductQuery('')}
                              className="absolute left-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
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
                            className="glass-pill inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold text-[var(--text-primary)] hover:bg-[#0A84FF]/15 transition-colors cursor-pointer shrink-0"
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
                          <div className="py-10 text-center text-xs text-[var(--text-muted)]">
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
                                className="glass-inset relative overflow-hidden rounded-2xl p-3 transition-colors hover:border-[#0A84FF]/30"
                              >
                                <div
                                  className="absolute inset-y-0 right-0 bg-[#0A84FF]/[0.07] pointer-events-none"
                                  style={{ width: `${barPct}%` }}
                                />
                                <div className="relative flex items-center justify-between gap-3">
                                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                    <span
                                      className={`w-7 h-7 rounded-xl flex items-center justify-center font-black text-xs shrink-0 tabular-nums ${
                                        x.rank === 1
                                          ? 'bg-gradient-to-tr from-[#FF9F0A] to-yellow-300 text-amber-950 shadow-xs'
                                          : x.rank === 2
                                          ? 'bg-slate-300 text-slate-800'
                                          : x.rank === 3
                                          ? 'bg-orange-500/25 text-orange-400 border border-orange-500/30'
                                          : 'glass-inset text-[var(--text-secondary)]'
                                      }`}
                                    >
                                      {fa(x.rank)}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                      <div className="text-xs sm:text-[12.5px] font-bold leading-snug break-words text-[var(--text-primary)]">
                                        {x.name}
                                      </div>
                                      <div className="text-[11px] font-bold text-[#FF9F0A] tabular-nums mt-0.5">
                                        {fa(x.qty)} <span className="font-normal text-[var(--text-secondary)]">عدد</span>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="text-left shrink-0">
                                    <div className={`text-xs sm:text-sm font-black tabular-nums ${posText}`}>
                                      {billions(x.sales_rial).toFixed(1)} م.ر
                                    </div>
                                    <div className="text-[10px] tabular-nums text-[var(--text-secondary)]">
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
                  <div className="glass-surface relative overflow-hidden rounded-3xl p-5 sm:p-6">
                    <div className="absolute top-0 inset-x-6 h-[1.5px] bg-gradient-to-l from-transparent via-[#FF9F0A]/75 to-transparent pointer-events-none" />

                    <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
                      <div className="flex items-center gap-2.5">
                        <span className="w-9 h-9 rounded-xl flex items-center justify-center border bg-[#FF9F0A]/15 border-[#FF9F0A]/25 text-[#FF9F0A]">
                          <Layers size={17} />
                        </span>
                        <div>
                          <div className="flex items-center gap-2">
                            <h2 className="text-sm sm:text-base font-extrabold text-[var(--text-primary)]">ترکیب برندها</h2>
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-[#FF9F0A]/15 text-[#FF9F0A] border-[#FF9F0A]/25 tabular-nums">
                              {fa(brands.length)} برند
                            </span>
                          </div>
                          <p className="text-xs mt-0.5 text-[var(--text-secondary)]">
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
                          className="glass-pill inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold text-[var(--text-primary)] hover:bg-[#0A84FF]/15 transition-colors cursor-pointer"
                        >
                          <Download size={13} />
                          <span>CSV</span>
                        </button>
                      )}
                    </div>

                    {!brands.length ? (
                      <div className="py-10 text-center text-xs text-[var(--text-muted)]">
                        برندی ثبت نشده است.
                      </div>
                    ) : (
                      <div className="space-y-2.5 max-h-[460px] overflow-y-auto pl-1">
                        {brands.map((x) => (
                          <div
                            key={`${x.rank}-${x.name}`}
                            className="glass-inset rounded-2xl p-3 transition-colors space-y-2 hover:border-[#FF9F0A]/30"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`w-7 h-7 rounded-xl flex items-center justify-center font-black text-xs shrink-0 tabular-nums ${
                                    x.rank === 1
                                      ? 'bg-gradient-to-tr from-[#FF9F0A] to-yellow-300 text-amber-950 shadow-xs'
                                      : x.rank === 2
                                      ? 'bg-slate-300 text-slate-800'
                                      : x.rank === 3
                                      ? 'bg-orange-500/25 text-orange-400 border border-orange-500/30'
                                      : 'glass-inset text-[var(--text-secondary)]'
                                  }`}
                                >
                                  {fa(x.rank)}
                                </span>
                                <span className="text-xs sm:text-[13px] font-extrabold truncate text-[var(--text-primary)]">
                                  {x.name}
                                </span>
                              </div>

                              <div className="text-left shrink-0">
                                <div className={`text-xs font-black tabular-nums ${posText}`}>
                                  {billions(x.sales_rial).toFixed(1)} م.ر
                                </div>
                                <div className="text-[10px] tabular-nums text-[var(--text-secondary)]">
                                  {rial(x.sales_rial)} ریال
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2.5">
                              <div className={`flex-1 h-2 rounded-full overflow-hidden ${trackBg}`}>
                                <div
                                  className="h-full rounded-full bg-gradient-to-l from-[#30D158] to-[#0A84FF]"
                                  style={{ width: `${Math.min(100, Math.max(4, (x.share || 0) * 100))}%` }}
                                />
                              </div>
                              <span className="text-xs font-extrabold tabular-nums min-w-[38px] text-left text-[var(--text-primary)]">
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
