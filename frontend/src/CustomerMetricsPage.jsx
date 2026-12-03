import React, { useMemo, useState } from 'react'
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Award,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  Database,
  Layers,
  MapPin,
  Package,
  Percent,
  RefreshCw,
  Repeat,
  ShoppingBag,
  Sparkles,
  Store,
  TrendingDown,
  TrendingUp,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { motion } from 'motion/react'
import { useApi } from './api'
import { useAppearance } from './AppearanceContext'
import { billions, fa, fa2, faDigits } from './format'
import CohortRfmChurnPanel from './customers/CohortRfmChurnPanel'

const METRIC_OPTIONS = [
  { id: 'churn_rate', label: 'نرخ ریزش', en: 'Churn Rate', unit: '٪', isPercent: true, higherIsBad: true, icon: TrendingDown, color: '#FF453A' },
  { id: 'returning_rate', label: 'نرخ بازگشت', en: 'Returning Rate', unit: '٪', isPercent: true, higherIsBad: false, icon: TrendingUp, color: '#30D158' },
  { id: 'clv_qty', label: 'حجم خرید (CLV)', en: 'CLV Qty', unit: 'قلم کالا', isPercent: false, icon: Package, color: '#0A84FF' },
  { id: 'avg_order_size', label: 'میانگین هر فاکتور', en: 'Avg Order Size', unit: 'قلم کالا', isPercent: false, icon: ShoppingBag, color: '#BF5AF2' },
  { id: 'avg_sku', label: 'تنوع کالای فاکتور', en: 'Avg SKU', unit: 'قلم', isPercent: false, icon: Layers, color: '#0A84FF' },
  { id: 'avg_category', label: 'تنوع گروه کالا', en: 'Avg Category', unit: 'گروه', isPercent: false, icon: Activity, color: '#30D158' },
]

export default function CustomerMetricsPage({ p, core, setCore, openCustomer }) {
  const { isDark } = useAppearance()

  // Local state & filters
  const [targetMonth, setTargetMonth] = useState('')
  const [lookback, setLookback] = useState('prev_1m')
  const [branch, setBranch] = useState('')
  const [geoMode, setGeoMode] = useState('branch') // 'branch' or 'region'
  const [prodMode, setProdMode] = useState('brand') // 'brand' or 'category'
  const [selectedMetric, setSelectedMetric] = useState('churn_rate')

  // Fetch metrics data from API
  const query = useMemo(() => {
    const q = { core, lookback }
    if (targetMonth) q.target_month = targetMonth
    if (branch) q.branch = branch
    if (p?.v) q.v = p.v
    return q
  }, [core, targetMonth, lookback, branch, p?.v])

  const apiRes = useApi('/analytics/customer-metrics', query)
  const data = apiRes.data
  const loading = apiRes.loading

  const metrics = data?.metrics || {}
  const activeMetricObj = METRIC_OPTIONS.find((m) => m.id === selectedMetric) || METRIC_OPTIONS[0]

  // Appearance tokens
  const glassCard = 'glass-surface rounded-3xl'
  const glassPill = 'glass-pill rounded-full text-[var(--text-primary)]'
  const glassPillActive = 'bg-[#0A84FF] text-white font-bold shadow-sm shadow-[#0A84FF]/25 border-transparent'
  const optionCls = isDark ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-900'
  const posText = isDark ? 'text-[#30D158]' : 'text-[#16A34A]'
  const posBg = isDark ? 'bg-[#30D158]/15 text-[#30D158] border-[#30D158]/25' : 'bg-[#16A34A]/12 text-[#16A34A] border-[#16A34A]/25'
  const trackBg = isDark ? 'bg-white/[0.08]' : 'bg-slate-200/70'

  // Dynamic bar color mapper based on metric
  const getBrandBarColor = (item) => {
    const val = item[selectedMetric]
    if (selectedMetric === 'churn_rate') {
      if (val >= 65) return '#FF453A'
      if (val >= 50) return '#FF9F0A'
      return isDark ? '#30D158' : '#16A34A'
    }
    if (selectedMetric === 'returning_rate') {
      if (val >= 45) return isDark ? '#30D158' : '#16A34A'
      if (val >= 25) return '#FF9F0A'
      return '#FF453A'
    }
    if (selectedMetric === 'clv_qty') return '#0A84FF'
    if (selectedMetric === 'avg_order_size') return '#BF5AF2'
    if (selectedMetric === 'avg_sku') return '#0A84FF'
    return isDark ? '#30D158' : '#16A34A'
  }

  const getGeoBarColor = (item) => {
    const val = item[selectedMetric]
    if (selectedMetric === 'churn_rate') {
      if (val >= 65) return '#FF453A'
      if (val >= 50) return '#FF9F0A'
      return isDark ? '#30D158' : '#16A34A'
    }
    if (selectedMetric === 'returning_rate') {
      if (val >= 45) return isDark ? '#30D158' : '#16A34A'
      if (val >= 25) return '#FF9F0A'
      return '#FF453A'
    }
    if (selectedMetric === 'clv_qty') return '#0A84FF'
    if (selectedMetric === 'avg_order_size') return '#BF5AF2'
    if (selectedMetric === 'avg_sku') return '#0A84FF'
    return isDark ? '#30D158' : '#16A34A'
  }

  // Top brands or product groups list (sorted by selected metric)
  const productChartData = useMemo(() => {
    const list = prodMode === 'brand'
      ? (data?.breakdown_brand || data?.by_brand)
      : (data?.breakdown_category || data?.by_category)
    if (!list) return []
    return [...list]
      .filter((b) => (b.active_custs || 0) > 0)
      .sort((a, b) => (b[selectedMetric] || 0) - (a[selectedMetric] || 0))
      .slice(0, 10)
  }, [data, prodMode, selectedMetric])

  // Branches/Regions list (sorted by selected metric, top 8 for clean fit without scrollbar)
  const geoChartData = useMemo(() => {
    const list = geoMode === 'branch' ? data?.breakdown_branch : data?.breakdown_region
    if (!list) return []
    return [...list]
      .filter((g) => (g.active_custs || 0) > 0)
      .sort((a, b) => (b[selectedMetric] || 0) - (a[selectedMetric] || 0))
      .slice(0, 8)
  }, [data, geoMode, selectedMetric])

  // Active / Total customer base ratio
  const activeBase = metrics.db_active_customers || metrics.total_customers || 1
  const activationPct = metrics.active_customers
    ? Math.round((metrics.active_customers / activeBase) * 100)
    : 0

  // New customers share
  const newCustShare = metrics.active_customers && metrics.new_customers
    ? Math.round((metrics.new_customers / metrics.active_customers) * 100)
    : 0

  return (
    <div className="w-full max-w-[1600px] mx-auto space-y-5 pb-16" dir="rtl">
      {/* ─────────────────────────────────────────────────────────────
          1. Tier 1: Apple Executive Header Bento
      ───────────────────────────────────────────────────────────── */}
      <div className={`p-4 sm:p-6 transition-all ${glassCard}`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Right: Badge, Title & Subtitle */}
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#0A84FF] text-white flex items-center justify-center shadow-lg shadow-[#0A84FF]/25 shrink-0">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-[var(--text-primary)]">
                  آنالیز شاخص‌های خرید مشتریان
                </h1>
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${posBg}`}>
                  Cohort & Retention
                </span>
              </div>
              <p className="text-xs mt-1 text-[var(--text-secondary)]">
                سنجش رفتار کوهورت، نرخ ماندگاری، هشدار ریزش، ارزش خرید (CLV) و سلامت سبد سفارشات
              </p>
            </div>
          </div>

          {/* Left: Channel Selector & Live Status Pill */}
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="glass-inset p-1 rounded-full flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCore('kg')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  core === 'kg' ? glassPillActive : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                کوپا گستر
              </button>
              <button
                type="button"
                onClick={() => setCore('ch')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  core === 'ch' ? glassPillActive : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                فروشگاه‌های زنجیره‌ای
              </button>
            </div>

            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium glass-inset text-[var(--text-secondary)]">
              <span className={`w-2 h-2 rounded-full animate-pulse ${isDark ? 'bg-[#30D158]' : 'bg-[#16A34A]'}`} />
              <span>دوره فعال: <strong className={posText}>{data?.target_month_label || 'آبان ۱۴۰۵'}</strong></span>
            </div>
          </div>
        </div>

        {/* ─────────────────────────────────────────────────────────────
            2. Tier 2: Analytical Controls & Filter Bar (Integrated Inside Bento)
        ───────────────────────────────────────────────────────────── */}
        <div className="mt-5 pt-4 border-t border-[var(--glass-divider)] flex flex-wrap items-center justify-between gap-3">
          {/* Target Month + Lookback Window */}
          <div className="flex flex-wrap items-center gap-3 sm:gap-6">
            {/* Target Month */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold flex items-center gap-1.5 text-[var(--text-secondary)]">
                <Calendar className={`w-3.5 h-3.5 ${posText}`} />
                <span>ماه هدف:</span>
              </span>
              <div className="glass-inset p-0.5 rounded-full flex items-center gap-1">
                {(data?.available_months || []).map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    onClick={() => setTargetMonth(m.value)}
                    className={`px-3 py-1 rounded-full text-xs font-bold tabular-nums transition-all cursor-pointer ${
                      (targetMonth || data?.target_month) === m.value
                        ? glassPillActive
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Lookback Window */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold flex items-center gap-1.5 text-[var(--text-secondary)]">
                <Clock className="w-3.5 h-3.5 text-[#0A84FF]" />
                <span>بازه مقایسه:</span>
              </span>
              <div className="glass-inset p-0.5 rounded-full flex items-center gap-1">
                {[
                  { id: 'prev_1m', label: 'ماه قبل' },
                  { id: 'prev_2m', label: '۲ ماه قبل' },
                  { id: 'ytd', label: 'کل سال تا قبل جاری' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLookback(opt.id)}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                      lookback === opt.id
                        ? 'bg-[#0A84FF] text-white shadow-sm shadow-[#0A84FF]/25'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Branch Filter & Reset */}
          <div className="flex items-center gap-3">
            {data?.available_branches?.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[var(--text-secondary)]">فیلتر شعبه:</span>
                <div className="relative">
                  <select
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    className="glass-input appearance-none text-xs font-bold pr-3.5 pl-8 py-1.5 rounded-full outline-none cursor-pointer"
                  >
                    <option className={optionCls} value="">همه شعب ({data.available_branches.length} شعبه)</option>
                    {data.available_branches.map((b) => (
                      <option className={optionCls} key={b} value={b}>{b}</option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            )}

            {(branch || lookback !== 'prev_1m' || Boolean(targetMonth)) && (
              <button
                type="button"
                onClick={() => {
                  setBranch('')
                  setLookback('prev_1m')
                  setTargetMonth('')
                }}
                className="text-xs font-bold text-[#0A84FF] hover:opacity-80 transition-opacity flex items-center gap-1 cursor-pointer min-h-[44px]"
              >
                <RefreshCw size={12} />
                <span>بازنشانی</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Comparison Context Strip */}
      <div className="glass-inset px-4 py-2.5 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--text-secondary)]">
        <div className="flex items-center gap-2">
          <Activity className={`w-4 h-4 ${posText}`} />
          <span>
            مبنای مقایسه: <strong className="text-[var(--text-primary)]">{data?.target_month_label || 'ماه هدف'}</strong> در برابر <strong className="text-[#0A84FF]">{data?.lookback_label || 'دوره قبل'}</strong>
          </span>
        </div>
        <div className="flex items-center gap-4 text-xs tabular-nums flex-wrap">
          <span>کل پایگاه داده: <b className="text-[var(--text-primary)]">{fa(metrics.db_total_customers || metrics.total_customers || 0)}</b> مشتری ({fa(metrics.db_active_customers || 0)} فعال)</span>
          <span>خریداران دوره: <b className="text-[var(--text-primary)]">{fa(metrics.total_customers || 0)}</b> مشتری</span>
          <span>کل فاکتورها: <b className="text-[var(--text-primary)]">{fa(metrics.total_invoices || 0)}</b> فقره</span>
          <span>حجم کل: <b className="text-[var(--text-primary)]">{fa(Math.round(metrics.total_qty || 0))}</b> قلم کالا</span>
          <span>فروش ناخالص: <b className={posText}>{billions(metrics.total_rial || 0)}</b> م.ر</span>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          3. بخش اول: ماتریس کوهورت و پایداری مشتریان (Cohort & Churn Funnel Bento)
      ───────────────────────────────────────────────────────────── */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${isDark ? 'bg-[#30D158]' : 'bg-[#16A34A]'}`} />
            <h2 className="text-sm sm:text-base font-extrabold tracking-tight text-[var(--text-primary)]">
              ماتریس کوهورت و رفتار مشتریان (Cohort & Churn Analysis)
            </h2>
          </div>
          <span className="text-xs text-[var(--text-secondary)] hidden sm:inline">
            تفکیک وضعیت خرید: پایگاه فعال، جذب جدید، بازگشت وفاداران و هشدار ریزش
          </span>
        </div>

        {/* 5 Balanced Bento KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          {/* Card 0: Master Database Customers */}
          <motion.div whileHover={{ y: -2 }} className={`p-4 sm:p-5 flex flex-col justify-between transition-all ${glassCard}`}>
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-[var(--text-secondary)]">پایگاه داده مشتریان</span>
                <div className="w-9 h-9 rounded-xl bg-[#0A84FF]/15 text-[#0A84FF] flex items-center justify-center shrink-0">
                  <Database className="w-5 h-5" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-[#0A84FF] tabular-nums tracking-tight">
                {fa(metrics.db_total_customers || metrics.total_customers || 0)}
              </div>
              <p className="text-xs mt-1 text-[var(--text-secondary)]">
                تعداد کل مشتریان در پایگاه داده
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--glass-divider)] space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                  <span className={`w-1.5 h-1.5 rounded-full ${isDark ? 'bg-[#30D158]' : 'bg-[#16A34A]'}`} />
                  کل فعال در دیتابیس:
                </span>
                <span className={`font-extrabold tabular-nums ${posText}`}>
                  {fa(metrics.db_active_customers || 0)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#FF453A]" />
                  کل غیرفعال در دیتابیس:
                </span>
                <span className="font-extrabold tabular-nums text-[#FF453A]">
                  {fa((metrics.db_inactive_customers || 0) + (metrics.db_temp_customers || 0))}
                </span>
              </div>
            </div>
          </motion.div>
          {/* Card 1: Active Customers */}
          <motion.div whileHover={{ y: -2 }} className={`p-4 sm:p-5 flex flex-col justify-between transition-all ${glassCard}`}>
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-[var(--text-secondary)]">پایگاه خریدار ماه جاری</span>
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${posBg}`}>
                  <UserCheck className="w-5 h-5" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black tabular-nums tracking-tight text-[var(--text-primary)]">
                {fa(metrics.active_customers || 0)}
              </div>
              <p className="text-xs mt-1 text-[var(--text-secondary)]">
                مشتریان خریدار در {data?.target_month_label?.split(' ')[0] || 'ماه'}
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--glass-divider)] flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">پوشش از کل پایگاه</span>
              <span className={`px-2 py-0.5 rounded-full text-xs font-bold border tabular-nums ${posBg}`}>
                {faDigits(activationPct)}٪ فعال
              </span>
            </div>
          </motion.div>

          {/* Card 2: New Customers */}
          <motion.div whileHover={{ y: -2 }} className={`p-4 sm:p-5 flex flex-col justify-between transition-all ${glassCard}`}>
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-[var(--text-secondary)]">مشتریان جدید (جذب تازه)</span>
                <div className="w-9 h-9 rounded-xl bg-[#0A84FF]/15 text-[#0A84FF] flex items-center justify-center shrink-0">
                  <UserPlus className="w-5 h-5" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-[#0A84FF] tabular-nums tracking-tight">
                {fa(metrics.new_customers || 0)}
              </div>
              <p className="text-xs mt-1 text-[var(--text-secondary)]">
                نخستین خرید ثبت‌شده در بازه محاسباتی
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--glass-divider)] flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">سهم از خریداران ماه</span>
              <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-[#0A84FF]/15 text-[#0A84FF] border border-[#0A84FF]/25 tabular-nums">
                {faDigits(newCustShare)}٪ کوهورت جدید
              </span>
            </div>
          </motion.div>

          {/* Card 3: Returning Customers & Retention Rate */}
          <motion.div whileHover={{ y: -2 }} className={`p-4 sm:p-5 flex flex-col justify-between transition-all ${glassCard}`}>
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-[var(--text-secondary)]">مشتریان وفادار (بازگشتی)</span>
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${posBg}`}>
                  <Repeat className="w-5 h-5" />
                </div>
              </div>
              <div className={`text-2xl sm:text-3xl font-black tabular-nums tracking-tight ${posText}`}>
                {fa(metrics.returning_customers || 0)}
              </div>
              <p className="text-xs mt-1 text-[var(--text-secondary)]">
                خریداران مشترک در هر دو بازه مقایسه
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--glass-divider)] flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">نرخ بازگشت (Retention)</span>
              <span className={`px-2 py-0.5 rounded-full text-xs font-black border tabular-nums ${posBg}`}>
                {fa2(metrics.returning_rate || 0)}٪
              </span>
            </div>
          </motion.div>

          {/* Card 4: Churned Customers & Churn Rate Alert */}
          <motion.div whileHover={{ y: -2 }} className={`p-4 sm:p-5 flex flex-col justify-between transition-all ${glassCard}`}>
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-[var(--text-secondary)]">مشتریان ریزش‌کرده (هشدار)</span>
                <div className="w-9 h-9 rounded-xl bg-[#FF453A]/15 text-[#FF453A] flex items-center justify-center shrink-0">
                  <UserMinus className="w-5 h-5" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-[#FF453A] tabular-nums tracking-tight">
                {fa(metrics.churned_customers || 0)}
              </div>
              <p className="text-xs mt-1 text-[var(--text-secondary)]">
                خریدار دوره قبل، بدون هیچ خرید در ماه جاری
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--glass-divider)] flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">نرخ ریزش (Churn Rate)</span>
              <span className="px-2 py-0.5 rounded-full text-xs font-black bg-[#FF453A]/15 text-[#FF453A] border border-[#FF453A]/25 tabular-nums">
                {fa2(metrics.churn_rate || 0)}٪
              </span>
            </div>
          </motion.div>
        </div>

        {/* Visual Cohort Retention vs Churn Funnel Ribbon */}
        <div className={`p-4 sm:p-5 space-y-3 transition-all ${glassCard}`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className={`w-4 h-4 ${posText}`} />
              <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">تراز دینامیک پایگاه خریداران دوره قبل</span>
              <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                (پایگاه مبنا: {fa(metrics.prev_active_customers || 0)} مشتری)
              </span>
            </div>
            <div className="flex items-center gap-4 text-xs font-bold tabular-nums">
              <span className={`flex items-center gap-1.5 ${posText}`}>
                <span className={`w-2.5 h-2.5 rounded-full ${isDark ? 'bg-[#30D158]' : 'bg-[#16A34A]'}`} />
                <span>وفادار: {fa(metrics.returning_customers || 0)} نفر ({fa2(metrics.returning_rate || 0)}٪)</span>
              </span>
              <span className="flex items-center gap-1.5 text-[#FF453A]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FF453A]" />
                <span>ریزشی: {fa(metrics.churned_customers || 0)} نفر ({fa2(metrics.churn_rate || 0)}٪)</span>
              </span>
            </div>
          </div>

          {/* Segmented Dual Bar */}
          <div className="glass-inset w-full h-3.5 rounded-full overflow-hidden p-0.5 flex">
            <div
              className="h-full rounded-r-full bg-gradient-to-r from-[#30D158] to-[#0A84FF] transition-all duration-700"
              style={{ width: `${Math.min(100, Math.max(0, metrics.returning_rate || 0))}%` }}
              title={`وفاداران: ${fa2(metrics.returning_rate)}٪`}
            />
            <div
              className="h-full rounded-l-full bg-[#FF453A] transition-all duration-700"
              style={{ width: `${Math.min(100, Math.max(0, metrics.churn_rate || 0))}%` }}
              title={`ریزشی‌ها: ${fa2(metrics.churn_rate)}٪`}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] pt-0.5">
            <span>مشتریان بازگشتی (ماندگاری سالم در دوره)</span>
            <span>مشتریان از دست رفته نیازمند پیگیری فروش و تارگت‌گذاری مجدد</span>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          4. بخش دوم: شاخص‌های ارزش مشتری و کیفیت سبد سفارش (CLV & Basket Bento)
      ───────────────────────────────────────────────────────────── */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0A84FF]" />
            <h2 className="text-sm sm:text-base font-extrabold tracking-tight text-[var(--text-primary)]">
              ارزش دوره عمر و کیفیت سبد سفارشات (Customer Value & Basket Depth)
            </h2>
          </div>
          <span className="text-xs text-[var(--text-secondary)] hidden sm:inline">
            میانگین ریالی و تعدادی خرید به ازای هر مشتری و بررسی عمق فاکتور
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Metric 1: CLV Rial */}
          <motion.div whileHover={{ y: -2 }} className={`p-4 sm:p-5 flex flex-col justify-between transition-all ${glassCard}`}>
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-[var(--text-secondary)]">ارزش ریالی مشتری (CLV ریال)</span>
                <div className="w-9 h-9 rounded-xl bg-[#FF9F0A]/15 text-[#FF9F0A] flex items-center justify-center shrink-0">
                  <Zap className="w-5 h-5" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-[#FF9F0A] tabular-nums tracking-tight">
                {fa(Math.round((metrics.clv_rial || 0) / 1e6))}
                <span className="text-xs font-bold text-[var(--text-muted)] mr-1.5">م.ریال</span>
              </div>
              <p className="text-xs mt-1 text-[var(--text-secondary)]">
                میانگین خرید ناخالص به ازای هر خریدار فعال
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--glass-divider)] flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">مجموع دوره</span>
              <span className="font-bold tabular-nums text-[#FF9F0A]">
                {billions(metrics.total_rial || 0)} میلیارد ریال
              </span>
            </div>
          </motion.div>

          {/* Metric 2: CLV Qty */}
          <motion.div whileHover={{ y: -2 }} className={`p-4 sm:p-5 flex flex-col justify-between transition-all ${glassCard}`}>
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-[var(--text-secondary)]">حجم خرید مشتری (CLV تعدادی)</span>
                <div className="w-9 h-9 rounded-xl bg-[#0A84FF]/15 text-[#0A84FF] flex items-center justify-center shrink-0">
                  <Package className="w-5 h-5" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-[#0A84FF] tabular-nums tracking-tight">
                {fa2(metrics.clv_qty || 0)}
                <span className="text-xs font-bold text-[var(--text-muted)] mr-1.5">قلم کالا</span>
              </div>
              <p className="text-xs mt-1 text-[var(--text-secondary)]">
                میانگین تعداد خریداری‌شده به ازای هر مشتری
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--glass-divider)] flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">مبنای محاسبه</span>
              <span className="font-bold tabular-nums text-[#0A84FF]">حجم کل ÷ خریداران</span>
            </div>
          </motion.div>

          {/* Metric 3: Avg Order Size */}
          <motion.div whileHover={{ y: -2 }} className={`p-4 sm:p-5 flex flex-col justify-between transition-all ${glassCard}`}>
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-[var(--text-secondary)]">میانگین تعداد اقلام در فاکتور</span>
                <div className="w-9 h-9 rounded-xl bg-[#BF5AF2]/15 text-[#BF5AF2] flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-5 h-5" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-[#BF5AF2] tabular-nums tracking-tight">
                {fa2(metrics.avg_order_size || 0)}
                <span className="text-xs font-bold text-[var(--text-muted)] mr-1.5">قلم کالا / فاکتور</span>
              </div>
              <p className="text-xs mt-1 text-[var(--text-secondary)]">
                میانگین تعداد تحویلی در هر سفارش‌گذاری
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--glass-divider)] flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">تعداد فاکتورها</span>
              <span className="font-bold tabular-nums text-[#BF5AF2]">{fa(metrics.total_invoices || 0)} فقره</span>
            </div>
          </motion.div>

          {/* Metric 4: Basket SKU & Category Depth */}
          <motion.div whileHover={{ y: -2 }} className={`p-4 sm:p-5 flex flex-col justify-between transition-all ${glassCard}`}>
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-[var(--text-secondary)]">عمق و تنوع سبد خرید</span>
                <div className="w-9 h-9 rounded-xl bg-[#0A84FF]/15 text-[#0A84FF] flex items-center justify-center shrink-0">
                  <Layers className="w-5 h-5" />
                </div>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-[#0A84FF] tabular-nums tracking-tight">
                {fa2(metrics.avg_sku_per_invoice || 0)}
                <span className="text-xs font-bold text-[var(--text-muted)] mr-1.5">قلم کالا</span>
              </div>
              <p className="text-xs mt-1 text-[var(--text-secondary)]">
                تنوع برند فاکتور: {fa2(metrics.avg_cat_per_invoice || 0)} برند/گروه
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--glass-divider)] flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">تنوع مشتری در دوره</span>
              <span className="font-bold tabular-nums text-[#0A84FF]">{fa2(metrics.avg_cat_per_customer || 0)} برند / مشتری</span>
            </div>
          </motion.div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          5. بخش سوم: ابزار تعاملی انتخاب شاخص تحلیلی (Segmented Metric Switcher)
      ───────────────────────────────────────────────────────────── */}
      <div className={`p-3 sm:p-4 transition-all ${glassCard}`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0A84FF]" />
            <span className="text-xs sm:text-sm font-extrabold tracking-tight text-[var(--text-primary)]">
              انتخاب شاخص تحلیلی نمودارها و رتبه‌بندی‌ها:
            </span>
            <span className="text-xs text-[var(--text-secondary)] hidden md:inline">
              (با انتخاب هر شاخص، هر دو نمای کالایی و جغرافیایی فوراً همگام‌سازی می‌شوند)
            </span>
          </div>

          {/* 6 Metric Pills (Wrap cleanly without ugly horizontal scrollbars) */}
          <div className="glass-inset p-1 rounded-2xl flex flex-wrap items-center gap-1.5 max-w-full no-scrollbar">
            {METRIC_OPTIONS.map((opt) => {
              const Icon = opt.icon
              const isActive = selectedMetric === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedMetric(opt.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    isActive
                      ? glassPillActive
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{opt.label}</span>
                  <span className="text-[10px] opacity-75 font-normal">({opt.unit})</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          6. بخش چهارم: کارت‌های تحلیل دوقلو (برندها / گروه‌ها و شعب / مناطق)
      ───────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Card Right: Product & Brand Analysis */}
        <div className={`p-5 flex flex-col justify-between transition-all ${glassCard}`}>
          <div>
            <div className="flex items-center justify-between mb-3 pb-3 border-b border-[var(--glass-divider)] flex-wrap gap-2">
              <div className="flex items-center gap-2.5">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${posBg}`}>
                  <ShoppingBag className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-[var(--text-primary)]">
                    {prodMode === 'brand' ? 'تحلیل شاخص بر اساس برندها' : 'تحلیل شاخص بر اساس گروه کالا'}
                  </h3>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                    نمایش «{activeMetricObj.label}» برای ۱۰ {prodMode === 'brand' ? 'برند اصلی' : 'گروه کالای پرفروش'}
                  </p>
                </div>
              </div>

              {/* Toggle Brand / Category */}
              <div className="glass-inset p-0.5 rounded-full flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setProdMode('brand')}
                  className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    prodMode === 'brand' ? glassPillActive : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  برندها
                </button>
                <button
                  type="button"
                  onClick={() => setProdMode('category')}
                  className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    prodMode === 'category' ? glassPillActive : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  گروه کالا
                </button>
              </div>
            </div>

            {/* Sorting & Threshold header */}
            <div className="flex items-center justify-between text-xs font-bold mb-2">
              <span className="text-[11px] text-[var(--text-secondary)]">
                مرتب‌سازی: بیشترین {activeMetricObj.label}
              </span>
              {selectedMetric === 'churn_rate' ? (
                <div className="flex items-center gap-3 text-[11px]">
                  <span className="flex items-center gap-1 text-[#FF453A]">
                    <span className="w-2 h-2 rounded-full bg-[#FF453A]" />
                    ریزش بالا (&gt;۶۵٪)
                  </span>
                  <span className={`flex items-center gap-1 ${posText}`}>
                    <span className={`w-2 h-2 rounded-full ${isDark ? 'bg-[#30D158]' : 'bg-[#16A34A]'}`} />
                    ریزش کم (&lt;۵۰٪)
                  </span>
                </div>
              ) : (
                <span className="text-[11px] text-[var(--text-secondary)]">
                  واحد سنجش: {activeMetricObj.unit}
                </span>
              )}
            </div>

            {/* Bar Chart (Zero clutter, no overlapping LabelList on bars) */}
            <div className="h-[360px] w-full mt-3" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={productChartData} margin={{ top: 15, right: 8, left: 8, bottom: 12 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148, 163, 184, 0.12)" />
                  <XAxis
                    dataKey="name"
                    reversed
                    interval={0}
                    angle={productChartData.length > 5 ? -30 : 0}
                    textAnchor={productChartData.length > 5 ? 'start' : 'middle'}
                    height={productChartData.length > 5 ? 65 : 35}
                    tick={{
                      fill: isDark ? '#E2E8F0' : '#1E293B',
                      fontSize: 10.5,
                      fontWeight: 700,
                    }}
                    axisLine={{ stroke: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.12)' }}
                    tickLine={false}
                  />
                  <YAxis
                    orientation="right"
                    domain={activeMetricObj.isPercent ? [0, 100] : [0, 'auto']}
                    ticks={activeMetricObj.isPercent ? [0, 25, 50, 75, 100] : undefined}
                    tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 10.5 }}
                    axisLine={false}
                    tickLine={false}
                    unit={activeMetricObj.unit === '٪' ? '٪' : ''}
                  />
                  <Tooltip
                    cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(10, 132, 255, 0.06)' }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null
                      const item = payload[0].payload
                      const val = item[selectedMetric]
                      return (
                        <div className="glass-tooltip rounded-2xl p-3.5 min-w-[180px]" dir="rtl">
                          <div className="font-bold text-xs mb-1 text-[var(--text-secondary)]">
                            {prodMode === 'brand' ? 'برند:' : 'گروه کالا:'} <span className="font-extrabold text-[var(--text-primary)]">{item.name}</span>
                          </div>
                          <div className="flex items-center justify-between gap-4 text-xs">
                            <span className="text-[var(--text-secondary)]">{activeMetricObj.label}:</span>
                            <span className="font-black tabular-nums" style={{ color: getBrandBarColor(item) }}>
                              {fa2(val)} {activeMetricObj.unit}
                            </span>
                          </div>
                          {item.active_custs != null && (
                            <div className="flex items-center justify-between gap-4 text-[11px] text-[var(--text-secondary)] mt-1.5 pt-1.5 border-t border-[var(--glass-divider)]">
                              <span>خریداران در دوره:</span>
                              <span className="font-bold tabular-nums text-[var(--text-primary)]">{fa(item.active_custs)} خریدار</span>
                            </div>
                          )}
                        </div>
                      )
                    }}
                  />
                  <Bar dataKey={selectedMetric} radius={[8, 8, 0, 0]} maxBarSize={36}>
                    {productChartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={getBrandBarColor(entry)} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Clean 1-Line Summary Footer */}
          <div className="pt-3 mt-3 border-t border-[var(--glass-divider)] flex items-center justify-between text-xs text-[var(--text-secondary)] tabular-nums">
            <span>
              بیشترین: <strong className="text-[var(--text-primary)]">{productChartData[0]?.name || '—'}</strong> ({fa2(productChartData[0]?.[selectedMetric])} {activeMetricObj.unit})
            </span>
            <span>
              میانگین شاخص: <strong className="text-[var(--text-primary)]">{fa2(metrics[selectedMetric] || 0)} {activeMetricObj.unit}</strong>
            </span>
          </div>
        </div>

        {/* Card Left: Geographic Ranked Bars (Branches & Regions) */}
        <div className={`p-5 flex flex-col justify-between transition-all ${glassCard}`}>
          <div>
            <div className="flex items-center justify-between mb-3 pb-3 border-b border-[var(--glass-divider)] flex-wrap gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#0A84FF]/15 text-[#0A84FF] flex items-center justify-center">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-[var(--text-primary)]">
                    {geoMode === 'branch' ? 'رتبه‌بندی جغرافیایی شعب' : 'رتبه‌بندی مناطق توزیع'}
                  </h3>
                  <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                    عملکرد شاخص «{activeMetricObj.label}» به تفکیک {geoMode === 'branch' ? 'شعب' : 'مناطق'}
                  </p>
                </div>
              </div>

              {/* Toggle Branch / Region */}
              <div className="glass-inset p-0.5 rounded-full flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setGeoMode('branch')}
                  className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    geoMode === 'branch' ? glassPillActive : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  شعب
                </button>
                <button
                  type="button"
                  onClick={() => setGeoMode('region')}
                  className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    geoMode === 'region' ? glassPillActive : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  مناطق
                </button>
              </div>
            </div>

            {/* Apple Ranked Horizontal Bar List (Natural height, zero vertical scrollbar) */}
            <div className="space-y-2.5 py-1">
              {geoChartData.map((item, index) => {
                const val = item[selectedMetric] || 0
                const maxVal = selectedMetric.includes('rate')
                  ? 100
                  : Math.max(...geoChartData.map((x) => x[selectedMetric] || 1), 1)
                const percentWidth = Math.min(100, Math.max(3, (val / maxVal) * 100))
                const barColor = getGeoBarColor(item)

                return (
                  <div
                    key={item.name}
                    className="glass-inset p-2.5 rounded-2xl transition-all hover:border-[#0A84FF]/30"
                  >
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <div className="flex items-center gap-2">
                        <span className={`w-5 h-5 rounded-md text-[10px] font-black flex items-center justify-center shrink-0 tabular-nums ${
                          index === 0
                            ? 'bg-[#FF9F0A]/20 text-[#FF9F0A] border border-[#FF9F0A]/40'
                            : index === 1
                            ? 'bg-slate-400/20 text-[var(--text-primary)] border border-slate-400/40'
                            : index === 2
                            ? 'bg-orange-500/20 text-orange-400 border border-orange-500/40'
                            : 'glass-inset text-[var(--text-muted)]'
                        }`}>
                          {faDigits(index + 1)}
                        </span>
                        <span className="font-bold text-xs text-[var(--text-primary)]">{item.name}</span>
                        <span className="text-[10px] text-[var(--text-secondary)] hidden sm:inline tabular-nums">
                          ({fa(item.active_custs || 0)} خریدار)
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-black text-xs tabular-nums" style={{ color: barColor }}>
                          {fa2(val)} {activeMetricObj.unit}
                        </span>
                      </div>
                    </div>

                    {/* Progress Bar Track */}
                    <div className={`w-full h-2 rounded-full overflow-hidden p-0.5 ${trackBg}`}>
                      <div
                        className="h-full rounded-full transition-all duration-500 shadow-sm"
                        style={{
                          width: `${percentWidth}%`,
                          backgroundColor: barColor,
                        }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Geo Summary Footer */}
          <div className="pt-3 mt-3 border-t border-[var(--glass-divider)] flex items-center justify-between text-xs text-[var(--text-secondary)] tabular-nums">
            <span>
              رتبه نخست: <strong className="text-[var(--text-primary)]">{geoChartData[0]?.name || '—'}</strong> ({fa2(geoChartData[0]?.[selectedMetric])} {activeMetricObj.unit})
            </span>
            <span>
              پایین‌ترین رتبه: <strong className="text-[var(--text-primary)]">{geoChartData[geoChartData.length - 1]?.name || '—'}</strong> ({fa2(geoChartData[geoChartData.length - 1]?.[selectedMetric])} {activeMetricObj.unit})
            </span>
          </div>
        </div>
      </div>

      <CohortRfmChurnPanel
        cohortRetention={data?.cohort_retention || []}
        rfmSegments={data?.rfm_segments || []}
        earlyChurnRisk={data?.early_churn_risk || []}
        openCustomer={openCustomer}
      />
    </div>
  )
}
