import { useEffect, useMemo, useRef, useState } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { motion } from 'motion/react'
import { CircleDollarSign, Calendar, TrendingUp, TrendingDown, Users, Award, BarChart3, PieChart as PieIcon, Activity, FileText, Send, UserRound, UserCheck, Layers, Store, ShoppingBag, Package, RotateCcw, CheckCircle2, RefreshCw, Server, Clock, Database, ChevronDown, ChevronUp, Search, MapPin, Percent } from 'lucide-react'
import { postJson, useApi } from './api'
import { useAppearance } from './AppearanceContext'
import { dayLabel, fa, fa2, monthLabel, monthName } from './format'
import { AppleCard, AppleKpiCard, ChartTip, Kpi, Panel, Status, Table, Toggle, pct, rial } from './ui'
import { ReturnsProfileCard, returnsArg } from './ReturnsPage'

export { ReturnsPage } from './ReturnsPage'
export { TicketsPage } from './TicketsPage'
export { HealthPage } from './HealthPage'
export { ParetoPage, PARETO_NAMES } from './ParetoPage'
export { PotentialCustomersPage, InactiveCustomersPage, INACTIVE_PAGE_SIZE, INACTIVE_DAYS } from './InactiveCustomersPage'
export { default as CustomerStatusPage } from './CustomerStatusPage'
export { InvoicePage, InvoiceCompare, InvoiceLinesSection } from './InvoicePage'
export { CustomerPage } from './CustomerPage'
export { VisitorPage, VisitorList, VisitorProfile, SplitPie } from './VisitorPage'
export { ProfilePage, ProfileDirectory, ProfileCommon, PROFILE_LABELS_FULL, PROFILE_SPLITS, GROWTH_LABELS } from './ProfilePage'
export { default as GrowthPage } from './growth/GrowthAnalysis'

const faDate = (k) => (/^\d{8}$/.test(String(k)) ? `${String(k).slice(0, 4)}/${String(k).slice(4, 6)}/${String(k).slice(6)}` : k)
const billions = (v) => v / 1e9

/* ---------- تحلیل تعداد کالا (خالص از مرجوعی - Apple Glassmorphism) ---------- */
const pctChange = (v) => (v == null ? '—' : `${v > 0 ? '▲' : '▼'} ${fa(Math.abs(v * 100).toFixed(1))}٪`)

/* Tooltip for Quantity Monthly Growth Trend */
function QuantityMonthTip({ active, payload }) {
  const { isDark } = useAppearance()
  if (!active || !payload?.length) return null
  const d = payload[0]?.payload
  if (!d) return null
  return (
    <div className="glass-tooltip rounded-2xl p-3.5 min-w-[220px] text-right pointer-events-none select-none z-50" dir="rtl">
      <div className={`flex items-center justify-between gap-2 pb-2 mb-2 border-b ${isDark ? 'border-white/10' : 'border-slate-200/70'}`}>
        <span className="font-bold text-xs text-[var(--text-primary)]">{d.label}</span>
        {d.growth != null && (
          <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border tabular-nums ${
            d.growth >= 0
              ? (isDark ? 'bg-[#30D158]/20 text-[#30D158] border-[#30D158]/30' : 'bg-[#16A34A]/15 text-[#16A34A] border-[#16A34A]/30')
              : 'bg-[#FF453A]/20 text-[#FF453A] border-[#FF453A]/30'
          }`}>
            {d.growth > 0 ? `+${fa(d.growth)}٪` : `${fa(d.growth)}٪`}
          </span>
        )}
      </div>
      <div className="space-y-1.5 text-xs">
        <div className="flex items-center justify-between text-[var(--text-secondary)] gap-2">
          <span className="text-[11px]">تعداد خالص کالا:</span>
          <span className={`font-bold tabular-nums whitespace-nowrap ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>{fa(d.net_qty)} <span className="text-[10px] text-[var(--text-muted)] font-normal">عدد</span></span>
        </div>
        {d.net_rial > 0 && (
          <div className="flex items-center justify-between text-[var(--text-secondary)] text-[11px] gap-2">
            <span>فروش خالص:</span>
            <span className="font-extrabold text-[#FF9F0A] tabular-nums whitespace-nowrap">{billions(d.net_rial).toFixed(1)} میلیارد ریال</span>
          </div>
        )}
      </div>
    </div>
  )
}

/* Tooltip for Top Products Bar Chart */
function ProductBarTip({ active, payload, totalTopQty }) {
  const { isDark } = useAppearance()
  if (!active || !payload?.length) return null
  const d = payload[0]?.payload
  if (!d) return null
  const share = totalTopQty > 0 ? pct(d.net_qty / totalTopQty, 1) : '—'
  return (
    <div className="glass-tooltip rounded-2xl p-3.5 min-w-[240px] text-right pointer-events-none select-none z-50" dir="rtl">
      <div className={`font-bold text-xs text-[var(--text-primary)] pb-2 mb-2 border-b truncate ${isDark ? 'border-white/10' : 'border-slate-200/70'}`}>
        {d.product}
      </div>
      <div className="space-y-1.5 text-xs">
        <div className="flex items-center justify-between text-[var(--text-secondary)] gap-2">
          <span className="text-[11px]">تعداد کالای خالص:</span>
          <span className={`font-bold tabular-nums whitespace-nowrap ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>
            {d.net_cartons != null ? fa(d.net_cartons) : '—'}
            <span className="text-[10px] text-[var(--text-muted)] font-normal"> قلم کالا</span>
          </span>
        </div>
        <div className="flex items-center justify-between text-[var(--text-muted)] text-[11px] gap-2">
          <span>تعداد خالص (واحد):</span>
          <span className="font-medium text-[var(--text-primary)] tabular-nums whitespace-nowrap">{fa(d.net_qty)} <span className="text-[10px] font-normal">عدد</span></span>
        </div>
        <div className="flex items-center justify-between text-[var(--text-secondary)] text-[11px] gap-2">
          <span>سهم از ۲۰ برتر:</span>
          <span className="font-bold text-[#0A84FF] tabular-nums">{share}</span>
        </div>
        <div className="flex items-center justify-between text-[var(--text-secondary)] text-[11px] gap-2">
          <span>فروش خالص:</span>
          <span className="font-bold text-[var(--text-primary)] tabular-nums">{rial(d.net_rial)} ریال</span>
        </div>
        {d.invoices > 0 && (
          <div className={`flex items-center justify-between text-[var(--text-muted)] text-[11px] pt-1 border-t ${isDark ? 'border-white/10' : 'border-slate-200/60'}`}>
            <span>تعداد فاکتورها:</span>
            <span className="font-medium text-[var(--text-primary)] tabular-nums">{fa(d.invoices)} فاکتور</span>
          </div>
        )}
      </div>
    </div>
  )
}

/* Executive Quantity Hero Card */
function QuantityHeroCard({ p }) {
  const { isDark } = useAppearance()
  const m = useApi('/quantity-monthly', p)
  const months = Array.isArray(m.data) ? m.data : []
  const last = months[months.length - 1]
  const prev = months[months.length - 2]
  const change = last?.change_percent
  const delta = last && prev ? last.net_qty - prev.net_qty : null
  const isPositive = delta != null && delta >= 0
  const avgUnitPrice = last && last.net_qty ? Math.round(last.net_rial / last.net_qty) : null

  if (!last) return null

  return (
    <div className="glass-surface relative overflow-hidden rounded-3xl p-6 sm:p-7 transition-all">
      {/* Soft Ambient Radial Glow */}
      <div className="absolute top-0 right-1/4 w-80 h-80 bg-[#0A84FF]/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-1/4 w-80 h-80 bg-[#30D158]/10 rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
        {/* Right side: Giant Hero Metric */}
        <div className="space-y-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0A84FF] animate-pulse" />
            <span className="text-xs font-bold text-[#0A84FF]">
              تحلیل تیراژ و حجم فروش کالا · خالص از مرجوعی
            </span>
            <span className="glass-pill rounded-full text-[11px] px-2.5 py-0.5 text-[var(--text-secondary)]">
              بدون احتساب پروموشن
            </span>
          </div>

          <div>
            <div className="text-xs text-[var(--text-secondary)] font-medium mb-1">
              تعداد کل کالای فروخته‌شده ماه جاری ({monthLabel(last.month)})
            </div>
            <div className="flex items-baseline gap-3 flex-wrap">
              <span className="text-3xl sm:text-4xl lg:text-5xl font-black tabular-nums tracking-tight text-[var(--text-primary)]">
                {fa(last.net_qty)}
              </span>
              <span className="text-sm sm:text-base font-bold text-[var(--text-secondary)]">
                عدد کالا
              </span>
              {last.net_rial > 0 && (
                <span className={`text-xs sm:text-sm font-extrabold px-3 py-1 rounded-full border tabular-nums ${
                  isDark
                    ? 'bg-[#30D158]/15 text-[#30D158] border-[#30D158]/25'
                    : 'bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/25'
                }`}>
                  ارزش معادل: {billions(last.net_rial).toFixed(1)} میلیارد ریال
                </span>
              )}
            </div>
          </div>

          {/* 3 Frosted Sub-Pills */}
          <div className="flex items-center gap-2.5 flex-wrap pt-1">
            <div className="glass-inset px-3.5 py-1.5 rounded-2xl text-xs flex items-center gap-2">
              <span className="text-[var(--text-secondary)]">ماه قبل ({prev ? monthLabel(prev.month) : '—'}):</span>
              <span className="font-bold text-[var(--text-primary)] tabular-nums">{prev ? `${fa(prev.net_qty)} عدد` : '—'}</span>
            </div>

            <div className={`px-3.5 py-1.5 rounded-2xl border text-xs flex items-center gap-2 ${
              isPositive
                ? (isDark ? 'bg-[#30D158]/15 border-[#30D158]/25 text-[#30D158]' : 'bg-[#16A34A]/10 border-[#16A34A]/25 text-[#16A34A]')
                : 'bg-[#FF453A]/15 border-[#FF453A]/25 text-[#FF453A]'
            }`}>
              <span>تغییر ماهانه:</span>
              <span className="font-black tabular-nums">
                {pctChange(change)} {delta != null && `(${delta > 0 ? '+' : ''}${fa(delta)} عدد)`}
              </span>
            </div>

            {avgUnitPrice != null && (
              <div className="glass-inset px-3.5 py-1.5 rounded-2xl text-xs flex items-center gap-2">
                <span className="text-[var(--text-secondary)]">میانگین قیمت هر واحد:</span>
                <span className="font-bold text-[var(--text-primary)] tabular-nums">{rial(avgUnitPrice)} ریال</span>
              </div>
            )}
          </div>
        </div>

        {/* Left side: Trend Indicator Bento Card */}
        <div className="flex flex-col sm:flex-row lg:flex-col items-start lg:items-end gap-3 shrink-0">
          <div className="glass-inset p-4 rounded-2xl text-right min-w-[210px]">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[11px] font-bold text-[var(--text-secondary)]">
                تغییر نسبت به ماه قبل
              </span>
              <div className={`w-6 h-6 rounded-lg flex items-center justify-center ${
                isPositive
                  ? (isDark ? 'bg-[#30D158]/20 text-[#30D158]' : 'bg-[#16A34A]/15 text-[#16A34A]')
                  : 'bg-[#FF453A]/20 text-[#FF453A]'
              }`}>
                {isPositive ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
              </div>
            </div>
            <div className={`text-2xl sm:text-3xl font-black tabular-nums ${
              isPositive ? (isDark ? 'text-[#30D158]' : 'text-[#16A34A]') : 'text-[#FF453A]'
            }`}>
              {pctChange(change)}
            </div>
            <div className="text-[10px] text-[var(--text-muted)] mt-0.5 tabular-nums">
              {delta == null ? 'بدون داده پیشین' : `${delta > 0 ? 'افزایش' : 'کاهش'} ${fa(Math.abs(delta))} قلم کالا`}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function QuantityGrowth({ p }) {
  const { isDark } = useAppearance()
  const m = useApi('/quantity-monthly', p)
  const data = (Array.isArray(m.data) ? m.data : []).map((x) => ({
    ...x,
    label: monthLabel(x.month),
    growth: x.change_percent == null ? null : Number((x.change_percent * 100).toFixed(1)),
  }))

  const peak = useMemo(() => {
    if (!data.length) return null
    return [...data].sort((a, b) => (b.net_qty || 0) - (a.net_qty || 0))[0]
  }, [data])

  const avgQty = useMemo(() => {
    if (!data.length) return 0
    return data.reduce((s, x) => s + (x.net_qty || 0), 0) / data.length
  }, [data])

  return (
    <AppleCard
      title="روند رشد ماهانه تعداد و تیراژ فروش"
      subtitle="تعداد خالص هر ماه و درصد تغییر ماهانه نسبت به ماه قبل"
      action={
        <div className="flex items-center gap-2 flex-wrap">
          {peak && (
            <span className="glass-pill rounded-full text-xs px-3 py-1 text-[#FF9F0A] font-semibold tabular-nums">
              اوج تیراژ: {peak.label} ({fa(peak.net_qty)})
            </span>
          )}
          {avgQty > 0 && (
            <span className={`glass-pill rounded-full text-xs px-3 py-1 font-semibold tabular-nums ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>
              میانگین: {fa(Math.round(avgQty))} عدد
            </span>
          )}
        </div>
      }
    >
      {/* Split Small Multiples: Volume (Net Qty) + Monthly Growth % (No Dual Y Axes) */}
      <div className="grid grid-cols-1 gap-4 mt-2">
        <div className="h-52 w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 10, right: 20, left: 8, bottom: 0 }}>
              <defs>
                <linearGradient id="emeraldQtyBar" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0A84FF" stopOpacity={0.95} />
                  <stop offset="100%" stopColor="#0066CC" stopOpacity={0.75} />
                </linearGradient>
                <linearGradient id="peakQtyBar" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#30D158" stopOpacity={1} />
                  <stop offset="100%" stopColor="#16A34A" stopOpacity={0.9} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="rgba(148, 163, 184, 0.12)" strokeDasharray="3 3" />
              <XAxis dataKey="label" reversed hide />
              <YAxis orientation="right" tickFormatter={(v) => fa(v)} tickLine={false} axisLine={false} width={76} tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11, fontFamily: 'Vazirmatn' }} />
              <Tooltip content={<QuantityMonthTip />} cursor={{ fill: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(10,132,255,0.05)' }} />
              <Bar dataKey="net_qty" name="تعداد خالص" fill="url(#emeraldQtyBar)" radius={[8, 8, 2, 2]} maxBarSize={36}>
                {data.map((d) => {
                  const isPeak = peak && d.month === peak.month
                  return (
                    <Cell
                      key={d.month}
                      fill={isPeak ? 'url(#peakQtyBar)' : 'url(#emeraldQtyBar)'}
                      style={{ filter: isPeak ? 'drop-shadow(0 0 10px rgba(48,209,88,0.45))' : 'none' }}
                    />
                  )
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="h-40 w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 6, right: 20, left: 8, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="rgba(148, 163, 184, 0.12)" strokeDasharray="3 3" />
              <XAxis dataKey="label" reversed tickLine={false} axisLine={false} tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11, fontFamily: 'Vazirmatn' }} />
              <YAxis orientation="right" tickFormatter={(v) => `${v}٪`} tickLine={false} axisLine={false} width={76} tick={{ fill: '#0A84FF', fontSize: 11, fontFamily: 'Vazirmatn' }} />
              <Tooltip content={<ChartTip valueFn={(v) => `${v}٪`} />} />
              <Bar dataKey="growth" name="رشد ٪ نسبت به ماه قبل" radius={[6, 6, 2, 2]} maxBarSize={28}>
                {data.map((d) => (
                  <Cell key={d.month} fill={(d.growth ?? 0) >= 0 ? '#0A84FF' : '#FF453A'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </AppleCard>
  )
}

export const QuantityPage = ({ p }) => {
  const { isDark } = useAppearance()
  const r = useApi('/quantity', { ...p, limit: 20 })
  const data = (Array.isArray(r.data) ? r.data : []).map((x) => ({ ...x, short: x.product }))
  const totalTopQty = useMemo(() => data.reduce((s, x) => s + (x.net_qty || 0), 0), [data])

  return (
    <div className="w-full max-w-[1600px] mx-auto space-y-6">
      {/* 1. Master Executive Hero Card */}
      <QuantityHeroCard p={p} />

      {/* 2. Monthly Growth Trend Card */}
      <QuantityGrowth p={p} />

      {/* 3. Top 20 Products Chart with Podium Highlighting */}
      <AppleCard
        title="تحلیل تیراژ ۲۰ کالای برتر"
        subtitle="بر اساس تعداد خالص فروش (فروش منهای مرجوعی، بدون پروموشن)"
        action={
          <span className="glass-pill text-xs px-3 py-1 rounded-full text-[#0A84FF] font-bold tabular-nums">
            مجموع ۲۰ برتر: {fa(totalTopQty)} عدد
          </span>
        }
      >
        <div className="h-[520px] w-full mt-2" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ top: 8, right: 24, left: 8, bottom: 0 }}>
              <defs>
                <linearGradient id="goldQtyBar" x1="1" y1="0" x2="0" y2="0">
                  <stop offset="0%" stopColor="#FF9F0A" />
                  <stop offset="100%" stopColor="#D97706" />
                </linearGradient>
                <linearGradient id="silverQtyBar" x1="1" y1="0" x2="0" y2="0">
                  <stop offset="0%" stopColor="#0A84FF" />
                  <stop offset="100%" stopColor="#0066CC" />
                </linearGradient>
                <linearGradient id="bronzeQtyBar" x1="1" y1="0" x2="0" y2="0">
                  <stop offset="0%" stopColor="#30D158" />
                  <stop offset="100%" stopColor="#16A34A" />
                </linearGradient>
                <linearGradient id="emeraldQtyHBar" x1="1" y1="0" x2="0" y2="0">
                  <stop offset="0%" stopColor="#BF5AF2" />
                  <stop offset="100%" stopColor="#9333EA" />
                </linearGradient>
              </defs>
              <CartesianGrid horizontal={false} stroke="rgba(148, 163, 184, 0.12)" strokeDasharray="3 3" />
              <XAxis type="number" tickFormatter={(v) => fa(v)} tickLine={false} axisLine={false} tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12, fontFamily: 'Vazirmatn' }} />
              <YAxis type="category" dataKey="short" width={240} tickLine={false} axisLine={false} interval={0} tick={{ fill: isDark ? '#F8FAFC' : '#0F172A', fontSize: 11, fontFamily: 'Vazirmatn' }} />
              <Tooltip content={<ProductBarTip totalTopQty={totalTopQty} />} cursor={{ fill: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(10,132,255,0.05)' }} />
              <Bar dataKey="net_qty" name="تعداد خالص" radius={[0, 6, 6, 0]} maxBarSize={22}>
                {data.map((d, i) => (
                  <Cell
                    key={d.product || i}
                    fill={
                      i === 0 ? 'url(#goldQtyBar)' :
                      i === 1 ? 'url(#silverQtyBar)' :
                      i === 2 ? 'url(#bronzeQtyBar)' :
                      'url(#emeraldQtyHBar)'
                    }
                    style={{
                      filter: i === 0 ? 'drop-shadow(0 0 8px rgba(255,159,10,0.4))' : 'none',
                    }}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </AppleCard>

      {/* 4. Ranked Table with Podium Colors */}
      <AppleCard
        title="جدول رتبه‌بندی تعداد کالا"
        subtitle="رتبه، تعداد خالص، سهم از ۲۰ کالا، فروش خالص، تعداد فاکتور و ریال به ازای هر واحد"
        badge={`${data.length} ردیف`}
      >
        <Table
          name="تعداد-کالا"
          rows={data}
          rowClassName={(x, i) => {
            if (i === 0) return 'podium-gold border-r-4 border-r-[#FF9F0A]'
            if (i === 1) return 'podium-silver border-r-4 border-r-[#0A84FF]'
            if (i === 2) return 'podium-bronze border-r-4 border-r-[#30D158]'
            return ''
          }}
          columns={[
            {
              label: 'رتبه',
              render: (_, i) => {
                if (i === 0) {
                  return (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-[#FF9F0A]/20 text-[#D97706] dark:text-[#FF9F0A] border border-[#FF9F0A]/40 shadow-xs tabular-nums">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#FF9F0A] animate-pulse" />
                      #{fa(1)}
                    </span>
                  )
                }
                if (i === 1) {
                  return (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-[#0A84FF]/20 text-[#0A84FF] dark:text-[#60A5FA] border border-[#0A84FF]/40 shadow-xs tabular-nums">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#0A84FF]" />
                      #{fa(2)}
                    </span>
                  )
                }
                if (i === 2) {
                  return (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black bg-[#30D158]/20 text-[#16A34A] dark:text-[#30D158] border border-[#30D158]/40 shadow-xs tabular-nums">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#30D158]" />
                      #{fa(3)}
                    </span>
                  )
                }
                return <span className="tabular-nums text-[var(--text-muted)] font-medium px-2">{fa(i + 1)}</span>
              },
              value: (_, i) => i + 1,
            },
            {
              label: 'کالا',
              render: (r, i) => {
                if (i === 0) {
                  return (
                    <div className="flex items-center gap-2">
                      <span className={`font-bold ${isDark ? 'text-[#FF9F0A]' : 'text-[#D97706]'}`}>{r.product}</span>
                      <span className="text-[10px] font-black px-1.5 py-0.5 rounded-md bg-[#FF9F0A]/20 text-[#D97706] dark:text-[#FF9F0A] border border-[#FF9F0A]/30">پیشتاز تیراژ</span>
                    </div>
                  )
                }
                if (i === 1) {
                  return (
                    <div className="flex items-center gap-2">
                      <span className={`font-bold ${isDark ? 'text-[#60A5FA]' : 'text-[#0A84FF]'}`}>{r.product}</span>
                      <span className="text-[10px] font-black px-1.5 py-0.5 rounded-md bg-[#0A84FF]/20 text-[#0A84FF] dark:text-[#60A5FA] border border-[#0A84FF]/30">رتبه ۲</span>
                    </div>
                  )
                }
                if (i === 2) {
                  return (
                    <div className="flex items-center gap-2">
                      <span className={`font-bold ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>{r.product}</span>
                      <span className="text-[10px] font-black px-1.5 py-0.5 rounded-md bg-[#30D158]/20 text-[#16A34A] dark:text-[#30D158] border border-[#30D158]/30">رتبه ۳</span>
                    </div>
                  )
                }
                return <span className="font-semibold text-[var(--text-primary)]">{r.product}</span>
              },
              value: (r) => r.product,
            },
            {
              label: 'تعداد خالص',
              render: (r, i) => {
                const colorClass =
                  i === 0 ? (isDark ? 'text-[#FF9F0A] font-black' : 'text-[#D97706] font-black') :
                  i === 1 ? (isDark ? 'text-[#60A5FA] font-black' : 'text-[#0A84FF] font-black') :
                  i === 2 ? (isDark ? 'text-[#30D158] font-black' : 'text-[#16A34A] font-black') :
                  (isDark ? 'text-[#30D158] font-bold' : 'text-[#16A34A] font-bold')
                return <span className={`tabular-nums ${colorClass}`}>{fa(r.net_qty)}</span>
              },
              value: (r) => r.net_qty,
            },
            {
              label: 'سهم از ۲۰ برتر',
              render: (r, i) => {
                const share = totalTopQty > 0 ? (r.net_qty / totalTopQty) * 100 : 0
                const colorClass =
                  i === 0 ? (isDark ? 'text-[#FF9F0A] font-bold' : 'text-[#D97706] font-bold') :
                  i === 1 ? (isDark ? 'text-[#60A5FA] font-bold' : 'text-[#0A84FF] font-bold') :
                  i === 2 ? (isDark ? 'text-[#30D158] font-bold' : 'text-[#16A34A] font-bold') :
                  'font-medium'
                return <span className={`tabular-nums ${colorClass}`}>{pct(share / 100, 1)}</span>
              },
              value: (r) => totalTopQty > 0 ? (r.net_qty / totalTopQty) * 100 : 0,
              unit: '٪',
            },
            {
              label: 'فروش خالص (ریال)',
              render: (r) => <span className="tabular-nums font-medium text-[var(--text-primary)]">{rial(r.net_rial)}</span>,
              value: (r) => r.net_rial,
            },
            {
              label: 'تعداد فاکتور',
              render: (r) => <span className="tabular-nums">{fa(r.invoices)}</span>,
              value: (r) => r.invoices,
            },
            {
              label: 'ریال به ازای واحد',
              render: (r) => <span className="tabular-nums text-[var(--text-secondary)]">{rial(Math.round(r.rial_per_unit))}</span>,
              value: (r) => r.rial_per_unit,
            },
          ]}
        />
      </AppleCard>
    </div>
  )
}

/* ---------- روند ماهانه (Executive Dark Bento Design) ---------- */
export { default as MonthlyTrendPage } from './monthly/MonthlyTrend'

/* ---------- روند روزانه (Executive Dark Bento Design) ---------- */
export { default as TrendPage } from './trend/DailyTrend'

/* ---------- شعب و مناطق / کالا و برند ---------- */
export { default as BranchRegionPage } from './branch/BranchRegionPage'

export { default as ProductBrandPage } from './ProductBrandPage'











