import React, { useMemo, useState } from 'react'
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  CircleDollarSign,
  Clock,
  Filter,
  Layers,
  Package,
  Percent,
  RefreshCw,
  Repeat,
  ShoppingBag,
  TrendingUp,
  UserCheck,
  Users,
  Search,
  Sparkles,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { motion, AnimatePresence } from 'motion/react'
import { useApi } from './api'
import { useAppearance } from './AppearanceContext'
import { billions1, fa, fa1, fa2, monthLabel } from './format'
import { Table, pct, rial } from './ui'

const DIM_LABELS = { brand: 'برند', main_group: 'گروه کالا', product: 'کالا', sales_type: 'نوع فروش' }
const DRILL_OPTIONS = {
  brand: ['main_group', 'product'],
  main_group: ['product'],
}

const faDate = (k) => {
  if (!k) return '—'
  const s = String(k)
  if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}/${s.slice(4, 6)}/${s.slice(6)}`
  return s
}

/**
 * Glassmorphic Tooltip for Product Analytics Charts
 */
function ChartTooltip({ active, payload, label, isDark, unit = '', formatter }) {
  if (!active || !payload?.length) return null

  return (
    <div
      dir="rtl"
      className="glass-tooltip rounded-2xl p-3.5 text-right min-w-[170px]"
    >
      <div className={`pb-1.5 mb-1.5 border-b text-xs font-bold text-[var(--text-primary)] ${
        isDark ? 'border-white/10' : 'border-slate-200/70'
      }`}>
        {label}
      </div>
      <div className="space-y-1.5 text-xs">
        {payload.map((p, idx) => {
          const valStr = formatter ? formatter(p.value, p.name, p) : `${fa(p.value)} ${unit}`
          return (
            <div key={idx} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: p.color || p.fill }} />
                <span className="text-[var(--text-secondary)]">{p.name}:</span>
              </span>
              <b className={`font-sans font-bold tabular-nums ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>
                {valStr}
              </b>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function ProductBrandPage({ p, openProfile }) {
  const { isDark } = useAppearance()

  const [by, setBy] = useState('brand')
  const [sel, setSel] = useState(null) // e.g. { by: 'brand', key: 'سوفیت' }
  const [childBy, setChildBy] = useState(null)

  const children = sel ? DRILL_OPTIONS[sel.by] : null
  const activeChild = sel ? (children && children.includes(childBy) ? childBy : children?.[0] || 'product') : null

  // 1. Fetch breakdown table data
  const breakdownQuery = useMemo(() => {
    if (sel) {
      return { ...p, [sel.by]: sel.key, by: activeChild, limit: 500 }
    }
    return { ...p, by, limit: 60 }
  }, [p, sel, by, activeChild])

  const breakdownRes = useApi('/breakdown', breakdownQuery)
  const rows = Array.isArray(breakdownRes.data) ? breakdownRes.data : []

  // 2. Fetch product metrics data (KPIs, frequency pattern, monthly trends, cycles)
  const metricsQuery = useMemo(() => {
    const q = { ...p, by: sel ? activeChild : by }
    if (sel) {
      q.item_key = sel.key
      q.by = sel.by
    }
    return q
  }, [p, sel, by, activeChild])

  const metricsRes = useApi('/analytics/product-metrics', metricsQuery)
  const metricsData = metricsRes.data || {}
  const kpis = metricsData.kpis || {}
  const freqPattern = metricsData.frequency_pattern || []
  const monthlyTrend = metricsData.monthly_trend || []
  const monthlyDiscount = metricsData.monthly_discount || []
  const itemCycles = metricsData.item_cycles || {}
  const summaryCycle = metricsData.summary_cycle
  const skuAnomalies = metricsData.sku_anomalies || []
  const marketBasket = metricsData.market_basket || []

  // Card appearance
  const cardCls = 'glass-surface rounded-3xl'

  const changeBy = (newBy) => {
    setBy(newBy)
    setSel(null)
    setChildBy(null)
  }

  const handleDrill = (key) => {
    if (key == null) return
    if (!sel && DRILL_OPTIONS[by]) {
      setSel({ by, key: String(key) })
      setChildBy(null)
    } else if (sel && sel.by === 'brand' && activeChild === 'main_group') {
      setSel({ by: 'main_group', key: String(key) })
      setChildBy('product')
    } else if (openProfile) {
      openProfile(sel ? activeChild : by, String(key))
    }
  }

  const headLabel = sel ? DIM_LABELS[activeChild] : DIM_LABELS[by] || 'مورد'

  // Top 20 items for chart
  const top20Rows = useMemo(() => {
    return rows.slice(0, 20)
  }, [rows])

  // Enhanced Columns for Table
  const tableColumns = useMemo(() => [
    { label: headLabel, render: (r) => r.key, value: (r) => String(r.key) },
    { label: 'فروش ریالی + مالیات', render: (r) => rial(r.sum_rial_vat), value: (r) => r.sum_rial_vat },
    { label: 'ریال خالص', render: (r) => rial(r.net_rial), value: (r) => r.net_rial },
    { label: 'تعداد فاکتور', render: (r) => fa(r.invoice_count), value: (r) => r.invoice_count },
    { label: 'مشتری فعال', render: (r) => fa(r.active_customers), value: (r) => r.active_customers },
    {
      label: 'فروش تعدادی',
      render: (r) => fa(Math.round(r.sum_qty || 0)),
      value: (r) => r.sum_qty || 0,
    },
    {
      label: 'دوره تناوب خرید',
      render: (r) => {
        const cycle = itemCycles[String(r.key)]
        if (cycle == null) return <span className="text-[var(--text-muted)]">—</span>
        let badgeCls = isDark
          ? 'bg-[#30D158]/15 text-[#30D158] border border-[#30D158]/30'
          : 'bg-[#16A34A]/10 text-[#16A34A] border border-[#16A34A]/25'
        if (cycle > 35) {
          badgeCls = isDark
            ? 'bg-[#0A84FF]/15 text-[#60A5FA] border border-[#0A84FF]/30'
            : 'bg-[#0A84FF]/10 text-[#0A84FF] border border-[#0A84FF]/25'
        } else if (cycle > 14) {
          badgeCls = 'bg-[#FF9F0A]/15 text-[#FF9F0A] border border-[#FF9F0A]/30'
        }
        return (
          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums font-sans ${badgeCls}`}>
            {fa1(cycle)} روز
          </span>
        )
      },
      value: (r) => itemCycles[String(r.key)] ?? 999,
    },
    { label: 'درصد پروموشن کل', render: (r) => pct(r.promo_percent, 2), value: (r) => (r.promo_percent || 0) * 100, unit: '٪' },
    { label: 'درصد تخفیف', render: (r) => pct(r.discount_percent, 2), value: (r) => (r.discount_percent || 0) * 100, unit: '٪' },
    { label: 'درصد مرجوعی', render: (r) => pct(r.return_percent, 2), value: (r) => (r.return_percent || 0) * 100, unit: '٪' },
  ], [headLabel, itemCycles, isDark])

  // Table summary footer row calculation
  const tableFooter = useMemo(() => {
    if (!rows.length) return null
    const totalGross = rows.reduce((acc, r) => acc + (r.sum_rial_vat || 0), 0)
    const totalNet = rows.reduce((acc, r) => acc + (r.net_rial || 0), 0)
    const totalInvoices = rows.reduce((acc, r) => acc + (r.invoice_count || 0), 0)
    const totalCusts = rows.reduce((acc, r) => acc + (r.active_customers || 0), 0)
    const totalQty = rows.reduce((acc, r) => acc + (r.sum_qty || 0), 0)
    const totalReturns = rows.reduce((acc, r) => acc + (r.returns_rial || 0), 0)
    const totalDiscounts = rows.reduce((acc, r) => acc + (r.promison_rial || 0), 0)
    const totalPromos = rows.reduce((acc, r) => acc + (r.promo_total_rial || 0), 0)

    const avgPromoPct = totalGross > 0 ? totalPromos / totalGross : 0
    const avgDiscPct = totalGross > 0 ? totalDiscounts / totalGross : 0
    const avgReturnPct = totalGross > 0 ? Math.abs(totalReturns) / totalGross : 0

    return [
      () => 'مجموع',
      () => rial(totalGross),
      () => rial(totalNet),
      () => fa(totalInvoices),
      () => fa(totalCusts),
      () => fa(Math.round(totalQty)),
      () => (summaryCycle ? `${fa1(summaryCycle)} روز` : '—'),
      () => pct(avgPromoPct, 2),
      () => pct(avgDiscPct, 2),
      () => pct(avgReturnPct, 2),
    ]
  }, [rows, summaryCycle])

  return (
    <div className="w-full max-w-[1600px] mx-auto space-y-5 sm:space-y-6">
      {/* ── 1. Floating Dimension & Drilldown Selector ── */}
      <div className={`${cardCls} p-3.5 sm:p-4 flex items-center justify-between gap-3 flex-wrap transition-colors`}>
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0A84FF] shadow-[0_0_10px_rgba(10,132,255,0.6)]" />
            <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
              بُعد گزارش:
            </span>
          </div>

          <div className="glass-inset flex items-center gap-1 p-1 rounded-full flex-wrap" role="tablist">
            {[['brand', 'برند'], ['main_group', 'گروه کالا'], ['product', 'کالا'], ['sales_type', 'نوع فروش']].map(([k, label]) => {
              const active = by === k && !sel
              return (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => changeBy(k)}
                  className={`relative min-h-[40px] sm:min-h-0 shrink-0 px-3.5 py-2 sm:py-1.5 rounded-full text-xs font-bold transition-all select-none cursor-pointer ${
                    active
                      ? 'text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="productDimTab"
                      className="absolute inset-0 rounded-full bg-[#0A84FF] shadow-[0_2px_10px_rgba(10,132,255,0.35)]"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    />
                  )}
                  <span className="relative z-10">{label}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Active Drilldown Pill & Clear Button */}
        {sel && (
          <div className="flex items-center gap-2 flex-wrap">
            <div className="glass-pill flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold border-[#0A84FF]/30 text-[#0A84FF]">
              <span>فیلتر عمیق:</span>
              <span className="underline font-black">{sel.key}</span>
              <span className="text-[10px] opacity-75">({DIM_LABELS[sel.by]})</span>
            </div>

            {children && (
              <div className="glass-inset flex items-center gap-1 p-1 rounded-full">
                {children.map((c) => {
                  const active = activeChild === c
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setChildBy(c)}
                      className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                        active
                          ? 'bg-[#0A84FF] text-white shadow-xs'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      زیرشاخه {DIM_LABELS[c]}
                    </button>
                  )
                })}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setSel(null)
                setChildBy(null)
              }}
              className="flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-bold bg-[#FF453A]/12 text-[#FF453A] hover:bg-[#FF453A]/20 transition-all border border-[#FF453A]/25 cursor-pointer"
            >
              <ArrowLeft size={13} />
              <span>بازگشت به همه</span>
            </button>
          </div>
        )}

        {!sel && (
          <span className="text-xs hidden lg:inline font-medium text-[var(--text-secondary)]">
            💡 روی هر میله نمودار یا سطر جدول برای دریل‌داون کلیک کنید
          </span>
        )}
      </div>

      {/* ── 2. Top 5-Card Unified Executive KPI Strip (Responsive Grid) ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 w-full">
        {/* KPI 1: خرید تعدادی */}
        <div className={`${cardCls} rounded-2xl sm:rounded-3xl p-3 sm:p-3.5 flex flex-col justify-between transition-all`}>
          <div className="flex items-center justify-between text-[11px] font-semibold">
            <span className="text-[var(--text-secondary)]">خرید تعدادی / حجم</span>
            <span className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
              isDark ? 'bg-[#30D158]/16 text-[#30D158]' : 'bg-[#16A34A]/10 text-[#16A34A]'
            }`}>
              <Package size={14} />
            </span>
          </div>
          <div className="my-1">
            <div className="text-base sm:text-lg font-black tabular-nums font-sans tracking-tight break-words text-[var(--text-primary)]">
              {fa(Math.round(kpis.total_cartons || 0))} <span className={`text-[10px] font-bold ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>قلم کالا</span>
            </div>
            <div className="text-[11px] font-sans font-medium text-[var(--text-secondary)]">
              فروش خالص تعدادی
            </div>
          </div>
          <div className={`flex items-center gap-1 text-[10px] font-medium pt-1.5 border-t ${isDark ? 'border-white/[0.06] text-[#30D158]' : 'border-slate-200/50 text-[#16A34A]'}`}>
            <CheckCircle2 size={11} className="shrink-0" />
            <span>حجم ناخالص کالا</span>
          </div>
        </div>

        {/* KPI 2: خرید ریالی */}
        <div className={`${cardCls} rounded-2xl sm:rounded-3xl p-3 sm:p-3.5 flex flex-col justify-between transition-all`}>
          <div className="flex items-center justify-between text-[11px] font-semibold">
            <span className="text-[var(--text-secondary)]">خرید ریالی کل</span>
            <span className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0 bg-[#0A84FF]/15 text-[#0A84FF]">
              <CircleDollarSign size={14} />
            </span>
          </div>
          <div className="my-1">
            <div className="text-base sm:text-lg font-black tabular-nums font-sans tracking-tight break-words text-[#0A84FF]">
              {rial(kpis.total_rial || 0)}
            </div>
            <div className="text-[11px] font-sans font-medium text-[var(--text-secondary)]">
              فروش با احتساب مالیات
            </div>
          </div>
          <div className={`flex items-center gap-1 text-[10px] font-medium pt-1.5 border-t text-[#0A84FF] ${isDark ? 'border-white/[0.06]' : 'border-slate-200/50'}`}>
            <Sparkles size={11} className="shrink-0" />
            <span>ریال با ارزش افزوده</span>
          </div>
        </div>

        {/* KPI 3: مشتریان خریدار */}
        <div className={`${cardCls} rounded-2xl sm:rounded-3xl p-3 sm:p-3.5 flex flex-col justify-between transition-all`}>
          <div className="flex items-center justify-between text-[11px] font-semibold">
            <span className="text-[var(--text-secondary)]">مشتریان خریدار</span>
            <span className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0 bg-[#0A84FF]/15 text-[#0A84FF]">
              <Users size={14} />
            </span>
          </div>
          <div className="my-1">
            <div className="text-base sm:text-lg font-black tabular-nums font-sans tracking-tight break-words text-[#0A84FF]">
              {fa(kpis.unique_customers || 0)} <span className="text-[10px] font-bold">مشتری</span>
            </div>
            <div className="text-[11px] font-sans font-medium text-[var(--text-secondary)]">
              خریداران یکتا با فاکتور
            </div>
          </div>
          <div className={`flex items-center gap-1 text-[10px] font-medium pt-1.5 border-t text-[#0A84FF] ${isDark ? 'border-white/[0.06]' : 'border-slate-200/50'}`}>
            <TrendingUp size={11} className="shrink-0" />
            <span>پوشش فعال مشتری</span>
          </div>
        </div>

        {/* KPI 4: فروشندگان کالا */}
        <div className={`${cardCls} rounded-2xl sm:rounded-3xl p-3 sm:p-3.5 flex flex-col justify-between transition-all`}>
          <div className="flex items-center justify-between text-[11px] font-semibold">
            <span className="text-[var(--text-secondary)]">ویزیتورهای فعال</span>
            <span className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0 bg-[#FF9F0A]/15 text-[#FF9F0A]">
              <UserCheck size={14} />
            </span>
          </div>
          <div className="my-1">
            <div className="text-base sm:text-lg font-black tabular-nums font-sans tracking-tight break-words text-[#FF9F0A]">
              {fa(kpis.unique_sellers || 0)} <span className="text-[10px] font-bold">ویزیتور</span>
            </div>
            <div className="text-[11px] font-sans font-medium text-[var(--text-secondary)]">
              ویزیتور با فروش موفق
            </div>
          </div>
          <div className={`flex items-center gap-1 text-[10px] font-medium pt-1.5 border-t text-[#FF9F0A] ${isDark ? 'border-white/[0.06]' : 'border-slate-200/50'}`}>
            <CheckCircle2 size={11} className="shrink-0" />
            <span>نیروی فروش درگیر</span>
          </div>
        </div>

        {/* KPI 5: تاریخ آخرین خرید */}
        <div className={`${cardCls} rounded-2xl sm:rounded-3xl p-3 sm:p-3.5 flex flex-col justify-between transition-all col-span-2 sm:col-span-1`}>
          <div className="flex items-center justify-between text-[11px] font-semibold">
            <span className="text-[var(--text-secondary)]">آخرین تاریخ خرید</span>
            <span className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0 bg-[#BF5AF2]/15 text-[#BF5AF2]">
              <Calendar size={14} />
            </span>
          </div>
          <div className="my-1">
            <div className="text-base sm:text-lg font-black tabular-nums font-sans tracking-tight break-words text-[#BF5AF2]">
              {faDate(kpis.last_purchase_date)}
            </div>
            <div className="text-[11px] font-sans font-medium text-[var(--text-secondary)]">
              آخرین سفارش ثبت‌شده
            </div>
          </div>
          <div className={`flex items-center gap-1 text-[10px] font-medium pt-1.5 border-t text-[#BF5AF2] ${isDark ? 'border-white/[0.06]' : 'border-slate-200/50'}`}>
            <Clock size={11} className="shrink-0" />
            <span>تازگی داده‌های فروش</span>
          </div>
        </div>
      </div>

      {/* ── 3. Three Analytical Trend Charts ── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 items-stretch">
        {/* Chart 1: الگوی تناوب خرید مشتریان */}
        <div className={`${cardCls} p-5 flex flex-col justify-between transition-colors`}>
          <div>
            <div className="flex items-center gap-2 mb-3">
              <span className="w-2 h-2 rounded-full bg-[#30D158]" />
              <div>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  الگوی تناوب خرید مشتریان
                </h3>
                <p className="text-[11px] mt-0.5 text-[var(--text-secondary)]">
                  توزیع بازه تکرار خرید (میانگین روز بین سفارشات)
                </p>
              </div>
            </div>

            <div className="h-[210px] w-full mt-2" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={freqPattern} margin={{ top: 20, right: 10, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148, 163, 184, 0.12)" />
                  <XAxis
                    dataKey="interval"
                    reversed
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: isDark ? '#94A3B8' : '#475569', fontSize: 10, fontFamily: 'Vazirmatn' }}
                  />
                  <YAxis
                    orientation="right"
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => fa(v)}
                    tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 10, fontFamily: 'Vazirmatn' }}
                    width={40}
                  />
                  <Tooltip
                    content={<ChartTooltip isDark={isDark} formatter={(val, name, item) => `${fa(val)} مشتری (${fa1(item?.payload?.percent)}٪)`} />}
                  />
                  <Bar dataKey="count" name="تعداد مشتری" radius={[6, 6, 0, 0]} maxBarSize={38}>
                    {freqPattern.map((entry, idx) => (
                      <Cell key={`cell-${idx}`} fill={entry.color || '#0A84FF'} />
                    ))}
                    <LabelList
                      dataKey="percent"
                      position="top"
                      formatter={(val) => `${fa1(val)}٪`}
                      style={{
                        fill: isDark ? '#94A3B8' : '#475569',
                        fontSize: 10,
                        fontWeight: 700,
                        fontFamily: 'Vazirmatn',
                      }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Quick Frequency Breakdown Footers */}
          <div className={`pt-2.5 mt-2 border-t grid grid-cols-4 gap-1.5 text-center text-[10px] ${
            isDark ? 'border-white/[0.06]' : 'border-slate-200/50'
          }`}>
            {freqPattern.map((f) => (
              <div key={f.key} className="glass-inset p-1.5 rounded-xl">
                <span className="block truncate text-[var(--text-secondary)]">{f.interval}</span>
                <span className="font-bold tabular-nums font-sans block mt-0.5" style={{ color: f.color }}>
                  {fa(f.count)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Chart 2: الگوی ماهانه خرید کالا */}
        <div className={`${cardCls} p-5 flex flex-col justify-between transition-colors`}>
          <div>
            <div className="flex items-center gap-2 mb-3">
              <span className="w-2 h-2 rounded-full bg-[#0A84FF]" />
              <div>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  الگوی ماهانه خرید کالا
                </h3>
                <p className="text-[11px] mt-0.5 text-[var(--text-secondary)]">
                  روند ماهانه مشتریان خریدار و حجم فروش
                </p>
              </div>
            </div>

            {/* Stacked Small Multiples: Monthly Buyers + Monthly Quantity (Zero Dual-Axis Distortion) */}
            <div className="grid grid-cols-1 gap-3 mt-2">
              <div className="h-[105px] w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyTrend} margin={{ top: 8, right: 8, left: 0, bottom: 2 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148, 163, 184, 0.12)" />
                    <XAxis dataKey="month_label" reversed hide />
                    <YAxis orientation="right" tickLine={false} axisLine={false} tickFormatter={(v) => fa(v)} tick={{ fill: '#0A84FF', fontSize: 10, fontFamily: 'Vazirmatn' }} width={44} />
                    <Tooltip content={<ChartTooltip isDark={isDark} formatter={(val) => `${fa(val)} مشتری`} />} />
                    <Bar dataKey="unique_customers" name="مشتریان خریدار" fill="#0A84FF" radius={[4, 4, 0, 0]} maxBarSize={20} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="h-[115px] w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyTrend} margin={{ top: 4, right: 8, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148, 163, 184, 0.12)" />
                    <XAxis dataKey="month_label" reversed tickLine={false} axisLine={false} tick={{ fill: isDark ? '#94A3B8' : '#475569', fontSize: 10, fontFamily: 'Vazirmatn' }} />
                    <YAxis orientation="right" tickLine={false} axisLine={false} tickFormatter={(v) => fa(Math.round(v))} tick={{ fill: isDark ? '#30D158' : '#16A34A', fontSize: 10, fontFamily: 'Vazirmatn' }} width={44} />
                    <Tooltip content={<ChartTooltip isDark={isDark} formatter={(val) => `${fa(Math.round(val))} قلم کالا`} />} />
                    <Bar dataKey="carton_qty" name="فروش تعدادی" fill={isDark ? '#30D158' : '#16A34A'} radius={[4, 4, 0, 0]} maxBarSize={20} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className={`pt-2.5 mt-2 border-t flex items-center justify-between text-[11px] text-[var(--text-secondary)] ${
            isDark ? 'border-white/[0.06]' : 'border-slate-200/50'
          }`}>
            <span>ابتدا: <strong className="text-[var(--text-primary)]">{monthlyTrend[0]?.month_label || '—'}</strong></span>
            <span>انتها: <strong className="text-[var(--text-primary)]">{monthlyTrend[monthlyTrend.length - 1]?.month_label || '—'}</strong></span>
          </div>
        </div>

        {/* Chart 3: الگوی ماهانه تخفیف و پروموشن */}
        <div className={`${cardCls} p-5 flex flex-col justify-between transition-colors`}>
          <div>
            <div className="flex items-center gap-2 mb-3">
              <span className="w-2 h-2 rounded-full bg-[#FF9F0A]" />
              <div>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  الگوی ماهانه تخفیف و پروموشن
                </h3>
                <p className="text-[11px] mt-0.5 text-[var(--text-secondary)]">
                  درصد تخفیفات فاکتور و کل پروموشن‌ها به تفکیک ماه
                </p>
              </div>
            </div>

            <div className="h-[210px] w-full mt-2" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyDiscount} margin={{ top: 20, right: 10, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148, 163, 184, 0.12)" />
                  <XAxis
                    dataKey="month_label"
                    reversed
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: isDark ? '#94A3B8' : '#475569', fontSize: 10, fontFamily: 'Vazirmatn' }}
                  />
                  <YAxis
                    orientation="right"
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) => `${fa1(v)}٪`}
                    tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 10, fontFamily: 'Vazirmatn' }}
                    width={40}
                  />
                  <Tooltip
                    content={<ChartTooltip isDark={isDark} formatter={(val) => `${fa2(val)}٪`} />}
                  />
                  <Legend
                    verticalAlign="top"
                    align="right"
                    wrapperStyle={{ fontSize: 10, paddingBottom: 6, fontFamily: 'Vazirmatn' }}
                    formatter={(val) => (val === 'discount_pct' ? 'درصد تخفیف' : 'درصد پروموشن')}
                  />
                  <Bar dataKey="discount_pct" name="discount_pct" fill="#FF9F0A" radius={[4, 4, 0, 0]} maxBarSize={18} />
                  <Bar dataKey="promo_pct" name="promo_pct" fill="#FF453A" radius={[4, 4, 0, 0]} maxBarSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className={`pt-2.5 mt-2 border-t flex items-center justify-between text-[11px] text-[var(--text-secondary)] ${
            isDark ? 'border-white/[0.06]' : 'border-slate-200/50'
          }`}>
            <span>میانگین تخفیف: <strong className="text-[#FF9F0A] font-bold tabular-nums">{fa2(monthlyDiscount.reduce((acc, m) => acc + m.discount_pct, 0) / (monthlyDiscount.length || 1))}٪</strong></span>
            <span>میانگین پروموشن: <strong className="text-[#FF453A] font-bold tabular-nums">{fa2(monthlyDiscount.reduce((acc, m) => acc + m.promo_pct, 0) / (monthlyDiscount.length || 1))}٪</strong></span>
          </div>
        </div>
      </div>

      {/* ── 4. Top 20 Breakdown Ranking Bar Chart ── */}
      <div className={`${cardCls} p-5 sm:p-7 transition-colors`}>
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0A84FF] shadow-[0_0_10px_rgba(10,132,255,0.6)]" />
            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                ۲۰ {headLabel} برتر بر پایه فروش ریالی
              </h3>
              <p className="text-xs mt-0.5 text-[var(--text-secondary)]">
                برای فیلتر روی هر {headLabel} و بررسی زیرشاخه‌های آن، روی میله مربوطه کلیک کنید
              </p>
            </div>
          </div>
          <span className="glass-pill text-xs font-bold px-3 py-1 rounded-full text-[#0A84FF] tabular-nums">
            {fa(top20Rows.length)} مورد برتر
          </span>
        </div>

        <div className="h-[290px] w-full mt-2" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={top20Rows} margin={{ top: 20, right: 16, left: 10, bottom: 52 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148, 163, 184, 0.12)" />
              <XAxis
                dataKey="key"
                reversed
                tickLine={false}
                axisLine={false}
                interval={0}
                height={62}
                tickFormatter={(v) => {
                  const s = String(v ?? '')
                  return s.length > 15 ? `${s.slice(0, 14)}…` : s
                }}
                angle={top20Rows.length > 6 ? -28 : 0}
                textAnchor={top20Rows.length > 6 ? 'start' : 'middle'}
                tick={{ fill: isDark ? '#94A3B8' : '#475569', fontSize: 10, fontFamily: 'Vazirmatn' }}
              />
              <YAxis
                orientation="right"
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => `${billions1(v)} م.ر`}
                tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 10, fontFamily: 'Vazirmatn' }}
                width={86}
              />
              <Tooltip
                content={<ChartTooltip isDark={isDark} formatter={(val) => rial(val)} />}
              />
              <Bar
                dataKey="sum_rial_vat"
                name="فروش ریالی"
                radius={[6, 6, 0, 0]}
                maxBarSize={42}
                onClick={(entry) => handleDrill(entry.key)}
                cursor="pointer"
              >
                {top20Rows.map((entry, idx) => (
                  <Cell
                    key={`bar-${idx}`}
                    fill={sel?.key === String(entry.key) ? '#30D158' : '#0A84FF'}
                    className="hover:opacity-80 transition-opacity"
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ── 5. Enhanced Detailed Ledger Table ── */}
      <div className={`${cardCls} p-5 sm:p-7 transition-colors`}>
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0A84FF] shadow-[0_0_10px_rgba(10,132,255,0.6)]" />
            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                {sel ? `جدول تفصیلی زیرشاخه‌های «${sel.key}»` : `جدول تفصیلی تحلیل ${headLabel}`}
              </h3>
              <p className="text-xs mt-0.5 text-[var(--text-secondary)]">
                شامل فروش تعدادی، دوره تناوب خرید (فاصله خرید مجدد)، درصد تخفیف و مرجوعی
              </p>
            </div>
          </div>
          <span className="glass-pill text-xs font-bold px-3 py-1 rounded-full tabular-nums text-[#0A84FF]">
            {fa(rows.length)} ردیف
          </span>
        </div>

        <Table
          name={sel ? `جدول-${sel.key}-${activeChild}` : `جدول-${by}`}
          rows={rows}
          columns={tableColumns}
          footer={tableFooter}
          onRow={(r) => handleDrill(r.key)}
        />
      </div>

      {/* Phase 4: SKU Anomalies & Market Basket Co-occurrence */}
      {(skuAnomalies.length > 0 || marketBasket.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {skuAnomalies.length > 0 && (
            <div className={`${cardCls} p-5`}>
              <h3 className="text-sm font-bold mb-1 text-[var(--text-primary)]">
                رصد افت و جهش غیرعادی کالاها (N04)
              </h3>
              <p className="text-xs mb-3 text-[var(--text-secondary)]">
                مقایسه فروش ماه جاری تا آخرین روز داده در برابر میانگین هم‌بازه ۳ ماه قبل
              </p>
              <Table
                name="ناهنجاری-کالاها"
                rows={skuAnomalies}
                pageSize={8}
                columns={[
                  { label: 'کالا', render: (r) => <b className="font-bold">{r.product_name}</b>, value: (r) => r.product_name },
                  { label: 'برند', render: (r) => r.brand || '—', value: (r) => r.brand || '' },
                  { label: 'فروش فعلی', render: (r) => rial(r.current_rial), value: (r) => r.current_rial },
                  { label: 'میانگین پایه ۳ ماه', render: (r) => rial(r.baseline_rial), value: (r) => r.baseline_rial },
                  {
                    label: 'تغییر',
                    render: (r) => (
                      <span className={`font-bold tabular-nums ${r.direction === 'drop' ? 'text-[#FF453A]' : (isDark ? 'text-[#30D158]' : 'text-[#16A34A]')}`}>
                        {r.delta_pct > 0 ? `+${fa(r.delta_pct)}` : fa(r.delta_pct)}٪
                      </span>
                    ),
                    value: (r) => r.delta_pct,
                  },
                ]}
              />
            </div>
          )}

          {marketBasket.length > 0 && (
            <div className={`${cardCls} p-5`}>
              <h3 className="text-sm font-bold mb-1 text-[var(--text-primary)]">
                تحلیل سبد هم‌خریدی (Market Basket)
              </h3>
              <p className="text-xs mb-3 text-[var(--text-secondary)]">
                جفت گروه‌ها/برندهایی که بیشترین تکرار همزمان را در فاکتورها داشته‌اند
              </p>
              <Table
                name="سبد-همخریدی"
                rows={marketBasket}
                pageSize={8}
                columns={[
                  { label: 'گروه اول', render: (r) => <b className="font-bold">{r.item_a}</b>, value: (r) => r.item_a },
                  { label: 'گروه دوم', render: (r) => <b className="font-bold">{r.item_b}</b>, value: (r) => r.item_b },
                  { label: 'تعداد فاکتور مشترک', render: (r) => fa(r.co_invoices), value: (r) => r.co_invoices },
                  { label: 'پشتیبانی (٪)', render: (r) => `${fa1(r.support_pct)}٪`, value: (r) => r.support_pct },
                  { label: 'اطمینان (٪)', render: (r) => `${fa1(r.confidence_pct)}٪`, value: (r) => r.confidence_pct },
                  { label: 'ضریب Lift', render: (r) => fa2(r.lift), value: (r) => r.lift },
                ]}
              />
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default ProductBrandPage