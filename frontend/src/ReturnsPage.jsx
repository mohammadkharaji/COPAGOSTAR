import { useMemo, useRef, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  CircleAlert,
  CircleMinus,
  ExternalLink,
  Info,
  Undo2,
  CircleDollarSign,
  Calendar,
  Users,
  FileText,
  BarChart3,
  PieChart as PieIcon,
  TrendingUp,
  TrendingDown,
  Store,
  Layers,
  Sparkles,
  ArrowUpRight,
  Filter,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react'
import { useApi } from './api'
import { useAppearance } from './AppearanceContext'
import { fa, monthName, monthLabel, billions1 } from './format'
import { AppleCard, Table, pct, rial } from './ui'
import ReturnsTable from './returns/ReturnsTable'
import { ReturnsGravityRadar } from './components/Phase1Spatial'

/* برگشتی حواله پخش: داده از فایل حواله می‌آید و با ردیف‌های مرجوعی داخل فروش (SR) جمع نمی‌شود. */

const PAGE_SIZE = 50
const VIEWS = [
  ['month', 'تحلیل ماهانه و روند', Calendar],
  ['branch', 'تفکیک شعب', Store],
  ['reason', 'علت‌های برگشت', CircleAlert],
]

const STATUS = {
  full: { label: 'برگشتی کامل', Icon: CircleAlert, color: '#dc2626' },
  partial: { label: 'برگشتی جزئی', Icon: CircleMinus, color: '#d97706' },
}

const IGNORED_LABELS = {
  sales_type: 'کانال فروش',
  region: 'منطقه',
  state: 'منطقه شهرداری',
  city: 'شهر',
  brand: 'برند',
  group: 'لاین',
  grade: 'گرید مشتری',
  main_group: 'گروه کالای اصلی',
  sub_group: 'زیرگروه کالای اصلی',
}

const SCOPE_LABELS = { customer: 'مشتری', visitor: 'ویزیتور' }

export const returnsArg = (by, keys) => `${by}~${[].concat(keys).join('|')}`
function parseScope(arg) {
  const i = (arg ?? '').indexOf('~')
  if (i < 1) return null
  const by = arg.slice(0, i)
  const keys = arg.slice(i + 1).split('|').filter(Boolean)
  return SCOPE_LABELS[by] && keys.length ? { by, keys } : null
}

import {
  DONUT_COLORS,
  StatusBadge,
  Note,
  DonutChartTip,
  MonthlyTrendTip,
  AppleDonutBreakdown,
  MonthlyReturnTrend,
  orderCols,
  customerCol,
  podiumClass,
  aggCols,
} from './returns/ReturnsCharts'

function ViewPanel({ view, s, reason, setReason }) {
  const [monthMode, setMonthMode] = useState('trend')
  const [selectedBranch, setSelectedBranch] = useState('')
  const [showTable, setShowTable] = useState(false)
  const { isDark } = useAppearance()

  if (view === 'month') {
    return (
      <div className="space-y-5">
        {/* Sub-toolbar: Switcher + Toggle Table */}
        <div className="flex items-center justify-between pb-1 flex-wrap gap-2">
          <div className={`inline-flex items-center gap-1 p-1 rounded-2xl border ${
            isDark ? 'bg-black/40 border-white/10' : 'bg-slate-100 border-slate-200'
          }`}>
            <button
              type="button"
              onClick={() => setMonthMode('trend')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                monthMode === 'trend'
                  ? (isDark ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shadow-xs' : 'bg-white text-emerald-700 border border-slate-200 shadow-xs')
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <BarChart3 size={13} />
              <span>روند زمانی (میله‌ای)</span>
            </button>
            <button
              type="button"
              onClick={() => setMonthMode('donut')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                monthMode === 'donut'
                  ? (isDark ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shadow-xs' : 'bg-white text-emerald-700 border border-slate-200 shadow-xs')
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <PieIcon size={13} />
              <span>سهم ماهانه (دونات)</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowTable((v) => !v)}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
              showTable
                ? (isDark ? 'bg-white/15 text-white border-white/20' : 'bg-slate-200 text-slate-800 border-slate-300')
                : (isDark ? 'bg-white/5 text-slate-400 hover:text-white border-white/10' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border-slate-200')
            }`}
          >
            <span>{showTable ? 'بستن جدول جزئیات' : 'نمایش جدول داده‌های ماهانه'}</span>
            {showTable ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>

        {monthMode === 'trend' ? (
          <MonthlyReturnTrend rows={s.months} />
        ) : (
          <AppleDonutBreakdown rows={s.months} nameKey="year_month" labelFn={monthName} title="سهم مبلغ برگشتی به تفکیک ماه" />
        )}

        {showTable && (
          <div className="pt-2">
            <Table name="برگشتی-ماهانه" rows={s.months} columns={aggCols({ label: 'ماه', render: (r) => monthName(r.year_month), value: (r) => r.year_month })} />
          </div>
        )}
      </div>
    )
  }

  if (view === 'branch') {
    return (
      <div className="space-y-5">
        <AppleDonutBreakdown
          rows={s.branches}
          nameKey="branch"
          labelFn={(v) => v || 'سایر شعب'}
          selected={selectedBranch}
          onPick={setSelectedBranch}
          title="سهم و رتبه‌بندی برگشتی شعب"
        />
        <Table
          name="برگشتی-شعبه"
          rows={s.branches}
          highlight={(r) => r.branch === selectedBranch}
          onRow={(r) => setSelectedBranch(selectedBranch === r.branch ? '' : r.branch)}
          columns={aggCols({ label: 'شعبه', render: (r) => r.branch ?? '—', value: (r) => String(r.branch ?? '') })}
        />
      </div>
    )
  }

  const total = s.total.return_rial
  return (
    <div className="space-y-5">
      <AppleDonutBreakdown
        rows={s.reasons}
        nameKey="reason"
        labelFn={(v) => v || 'نامشخص'}
        selected={reason}
        onPick={setReason}
        title="سهم و رتبه‌بندی علت‌های برگشت"
      />
      <Table
        name="برگشتی-علت"
        rows={s.reasons}
        highlight={(r) => r.reason === reason}
        onRow={(r) => setReason(reason === r.reason ? '' : r.reason)}
        columns={[
          { label: 'علت برگشت', render: (r) => r.reason || 'نامشخص', value: (r) => String(r.reason || 'نامشخص') },
          { label: 'تعداد حواله', render: (r) => fa(r.orders), value: (r) => r.orders },
          { label: 'مبلغ برگشتی (ریال)', render: (r) => <span className="font-bold text-rose-600 dark:text-rose-400">{rial(r.return_rial)}</span>, value: (r) => r.return_rial },
          { label: 'سهم از کل برگشتی', render: (r) => (total ? pct(r.return_rial / total, 1) : '—'), value: (r) => (total ? (r.return_rial / total) * 100 : 0), unit: '٪' },
        ]}
      />
    </div>
  )
}

/* Master Executive Returns Page */
export function ReturnsPage({ p, arg, setArg, openCustomer, onReason }) {
  const [view, setView] = useState('month')
  const reason = p.reason ?? ''
  const setReason = (v) => onReason?.(v || null)
  const [status, setStatus] = useState('')
  const scope = useMemo(() => parseScope(arg), [arg])
  const q = { ...p, ...(scope && { [scope.by]: scope.keys }), ...(status && { status }) }
  const sum = useApi('/returns/summary', q)
  const lastOptions = useRef({})
  if (sum.data?.options) lastOptions.current = sum.data.options
  const reasons = lastOptions.current.reason ?? []

  const { isDark } = useAppearance()

  return (
    <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 space-y-6">
      
      {/* 1. Master Executive Hero Card */}
      {sum.data?.total && (
        <div className="sr-surface-card relative overflow-hidden rounded-3xl p-6 sm:p-8 transition-colors">

          <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
            {/* Right: Giant Hero Metric */}
            <div className="space-y-3">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
                <span className="text-xs font-bold text-rose-500 dark:text-rose-400">
                  وضعیت جامع برگشتی حواله‌های پخش
                </span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-black/[0.04] dark:bg-white/10 text-[#86868B] dark:text-[#98989D]">
                  مستقل از ردیف‌های مرجوعی فروش (SR)
                </span>
              </div>

              <div>
                <div className="text-xs text-[#86868B] dark:text-[#98989D] font-medium mb-1">
                  مبلغ کل حواله‌های برگشتی ثبت‌شده
                </div>
                <div className="flex items-baseline gap-3 flex-wrap">
                  <span className="text-3xl sm:text-4xl lg:text-5xl font-black tabular-nums text-[#1D1D1F] dark:text-white">
                    {rial(sum.data.total.return_rial)}
                  </span>
                  <span className="text-sm sm:text-base font-bold text-[#86868B] dark:text-[#98989D]">
                    ریال
                  </span>
                  <span className="text-xs sm:text-sm font-extrabold px-3 py-1 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-500/25 tabular-nums">
                    {billions1(sum.data.total.return_rial)} میلیارد ریال
                  </span>
                </div>
              </div>

              {/* 3 Frosted Sub-Pills */}
              <div className="flex items-center gap-2.5 flex-wrap pt-1">
                <div className="px-3.5 py-1.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] border border-black/[0.05] dark:border-white/[0.08] text-xs flex items-center gap-2">
                  <span className="text-[#86868B] dark:text-[#98989D]">کل حواله‌ها:</span>
                  <span className="font-bold text-[#1D1D1F] dark:text-white tabular-nums">{fa(sum.data.total.orders)}</span>
                </div>
                <div className="px-3.5 py-1.5 rounded-xl bg-rose-500/[0.08] border border-rose-500/20 text-xs flex items-center gap-2">
                  <span className="text-rose-600 dark:text-rose-400">حواله برگشتی:</span>
                  <span className="font-black text-rose-700 dark:text-rose-300 tabular-nums">
                    {fa(sum.data.total.returned_orders)} ({pct(sum.data.total.returned_order_percent, 2)})
                  </span>
                </div>
                <div className="px-3.5 py-1.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] border border-black/[0.05] dark:border-white/[0.08] text-xs flex items-center gap-2">
                  <span className="text-[#86868B] dark:text-[#98989D]">مشتریان برگشتی:</span>
                  <span className="font-bold text-[#1D1D1F] dark:text-white tabular-nums">{fa(sum.data.total.returned_customers)} مشتری</span>
                </div>
              </div>
            </div>

            {/* Left: Return Rate Badge / Quality Status */}
            <div className="flex flex-col sm:flex-row lg:flex-col items-start lg:items-end gap-3 shrink-0">
              <div className="p-4 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.08] text-right min-w-[200px]">
                <div className="text-xs font-bold text-[#86868B] dark:text-[#98989D] mb-1">
                  نرخ ریالی برگشتی
                </div>
                <div className="text-2xl sm:text-3xl font-black text-amber-500 dark:text-amber-400 tabular-nums">
                  {pct(sum.data.total.return_percent, 2)}
                </div>
                <div className="text-xs text-[#86868B] dark:text-[#98989D] mt-0.5">
                  از کل ارزش ریالی حواله‌ها
                </div>
              </div>

              {sum.data?.quality?.negative_return_orders > 0 && (
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-300 text-xs font-semibold">
                  <ShieldAlert size={14} className="shrink-0" />
                  <span>{fa(sum.data.quality.negative_return_orders)} حواله با ثبت منفی (محاسبه شد)</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. Unified Glass Floating Toolbar (Dimension Switcher + Filters) */}
      <div data-tour="returns-controls" className={`rounded-2xl border p-3.5 sm:p-4 flex items-center justify-between gap-3 sm:gap-4 flex-wrap min-w-0 transition-colors ${
        isDark
          ? 'bg-[var(--sr-bg-surface)] border-emerald-500/15 shadow-[0_4px_20px_rgba(0,0,0,0.35)]'
          : 'bg-white/95 border-slate-200/90 shadow-xs'
      }`}>
        {/* Right: Dimension Segmented Control */}
        <div className={`flex flex-nowrap sm:inline-flex w-full sm:w-auto max-w-full overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] items-center gap-1 p-1 rounded-2xl border transition-colors ${
          isDark ? 'bg-black/40 border-emerald-500/20' : 'bg-slate-100/90 border-slate-200'
        }`}>
          {VIEWS.map(([k, label, Icon]) => {
            const active = view === k
            return (
              <button
                key={k}
                type="button"
                onClick={() => setView(k)}
                className={`flex shrink-0 sm:flex-initial items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2 sm:py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm shadow-emerald-500/20'
                    : isDark ? 'text-slate-400 hover:text-slate-100 hover:bg-white/5' : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                }`}
              >
                <Icon size={14} className="shrink-0" />
                <span>{label}</span>
              </button>
            )
          })}
        </div>

        {/* Left: Filters */}
        <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap w-full sm:w-auto min-w-0">
          <div className="flex items-center gap-2 w-full sm:w-auto min-w-0">
            <Filter size={14} className={`shrink-0 ${isDark ? 'text-emerald-400' : 'text-emerald-600'}`} />
            <span className={`text-xs font-bold whitespace-nowrap shrink-0 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>علت برگشت:</span>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              aria-label="فیلتر علت برگشت"
              className={`flex-1 sm:flex-initial min-w-0 max-w-full border rounded-xl px-3 py-1.5 text-xs sr-focus-ring transition-colors cursor-pointer ${
                isDark
                  ? 'bg-black/40 border-emerald-500/25 text-slate-100 focus:border-emerald-500/60'
                  : 'bg-slate-50 border-slate-200 text-slate-800 focus:border-emerald-600'
              }`}
            >
              <option value="">همه علت‌ها</option>
              {reasons.map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto min-w-0">
            <span className={`text-xs font-bold whitespace-nowrap shrink-0 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>وضعیت:</span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              aria-label="فیلتر وضعیت برگشتی"
              className={`flex-1 sm:flex-initial min-w-0 max-w-full border rounded-xl px-3 py-1.5 text-xs sr-focus-ring transition-colors cursor-pointer ${
                isDark
                  ? 'bg-black/40 border-emerald-500/25 text-slate-100 focus:border-emerald-500/60'
                  : 'bg-slate-50 border-slate-200 text-slate-800 focus:border-emerald-600'
              }`}
            >
              <option value="">همه وضعیت‌ها</option>
              <option value="full">برگشتی کامل</option>
              <option value="partial">برگشتی جزئی</option>
            </select>
          </div>

          {(reason || status) && (
            <button
              className={`text-xs font-bold px-3 py-1.5 rounded-xl transition-colors cursor-pointer ${
                isDark
                  ? 'bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 border border-rose-500/30'
                  : 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
              }`}
              type="button"
              onClick={() => { setReason(''); setStatus('') }}
            >
              پاک کردن فیلترها
            </button>
          )}
        </div>
      </div>

      {scope && (
        <Note>
          <span>فقط حواله‌های {SCOPE_LABELS[scope.by]}: <b dir="auto">{scope.keys.join('، ')}</b></span>
          <button className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-white/70 hover:bg-white text-[#1D1D1F] mr-auto transition-colors cursor-pointer" type="button" onClick={() => setArg('')}>حذف محدودیت</button>
        </Note>
      )}

      {sum.error && <div className="banner err" role="alert">دریافت خلاصه برگشتی ناموفق بود.</div>}
      {sum.loading && !sum.data && <div className="banner">در حال بارگذاری…</div>}
      {sum.data && (() => {
        const s = sum.data
        if (s.available === false) return <Note>{s.reason}</Note>
        const ignored = (s.ignored_filters ?? []).map((k) => IGNORED_LABELS[k] ?? k)
        return (
          <>
            {ignored.length > 0 && <Note>فیلتر {ignored.join('، ')} روی حواله پخش قابل اعمال نیست و نادیده گرفته شد.</Note>}

            {/* Returns Gravity Radar & Top 3 Leakage Hotspots */}
            <div data-tour="returns-summary">
              <ReturnsGravityRadar summary={s} onSelectReason={setReason} />
            </div>

            {/* 3. Main Dimensional Analysis Section */}
            <div data-tour="returns-analysis">
              <AppleCard
                title={
                  view === 'month' ? 'تحلیل روند زمانی و سهم ماهانه برگشتی' :
                  view === 'branch' ? 'تحلیل و رتبه‌بندی برگشتی بر تفکیک شعب' :
                  'تحلیل سهم و رتبه‌بندی علت‌های برگشت حواله'
                }
                subtitle="مبالغ به ریال · مبالغ بدون پروموشن و مرجوعی داخلی"
              >
                <ViewPanel view={view} s={s} reason={reason} setReason={setReason} />
              </AppleCard>
            </div>

            {/* 4. Top Return Customers and Visitors */}
            <div data-tour="returns-tables" className="grid grid-cols-1 xl:grid-cols-2 gap-6 w-full items-start">
              {scope?.by !== 'customer' && s.customers.length > 0 && (
                <AppleCard title="مشتریان با بیشترین برگشتی" subtitle="۱۵ مشتری برتر بر پایه مبلغ برگشتی">
                  <Table name="برگشتی-مشتریان" rows={s.customers} rowClassName={(r) => podiumClass(s.customers.indexOf(r))} onRow={openCustomer ? (x) => x.code && openCustomer(x.code) : undefined}
                    columns={aggCols({ label: 'مشتری', render: (x) => <span className="block max-w-[190px] truncate" title={`${x.code} · ${x.name ?? ''}`}>{x.code} · {x.name ?? ''}</span>, value: (x) => `${x.code} ${x.name ?? ''}` })} />
                </AppleCard>
              )}
              {scope?.by !== 'visitor' && s.visitors.length > 0 && (
                <AppleCard title="ویزیتورهای دارای برگشتی" subtitle="۱۵ ویزیتور برتر بر پایه مبلغ برگشتی">
                  <Table name="برگشتی-ویزیتورها" rows={s.visitors} rowClassName={(r) => podiumClass(s.visitors.indexOf(r))} columns={aggCols({ label: 'ویزیتور', render: (x) => <span className="block max-w-[160px] truncate" title={String(x.visitor ?? '')}>{x.visitor}</span>, value: (x) => String(x.visitor) })} />
                </AppleCard>
              )}
            </div>
          </>
        )
      })()}

      {/* 5. Detailed Orders Table */}
      <AppleCard title="فهرست حواله‌های برگشتی" subtitle="جدیدترین حواله‌ها اول">
        <ReturnsTable
          key={JSON.stringify(q)}
          q={q}
          openCustomer={openCustomer}
          columns={orderCols([customerCol, { label: 'ویزیتور', render: (x) => x.visitor ?? '—', value: (x) => String(x.visitor ?? '') }])}
        />
      </AppleCard>
    </div>
  )
}

/* کارت برگشتی در پروفایل مشتری و ویزیتور؛ data همان فیلد dispatch_returns پاسخ API است. */
export function ReturnsProfileCard({ data, onOpen, entity }) {
  const title = 'برگشتی حواله پخش'
  const activeReason = new URLSearchParams(location.hash.split('?')[1] || '').get('reason') || ''
  if (!data?.available) {
    return (
      <AppleCard title={title}>
        <div className="text-center py-8 text-xs text-[#86868B]" role="status">داده برگشتی حواله هنوز بارگذاری نشده است.</div>
      </AppleCard>
    )
  }
  const t = data.total
  const ambiguous = data.ambiguous_names ?? []
  return (
    <AppleCard
      title={title}
      subtitle={activeReason ? `فیلتر علت: ${activeReason} · مستقل از ردیف‌های مرجوعی فروش (SR)` : `مستقل از ردیف‌های مرجوعی فروش (SR)`}
      action={
        onOpen && (
          <button
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-sm shadow-emerald-500/25 transition-colors cursor-pointer"
            type="button"
            onClick={onOpen}
          >
            <ExternalLink size={13} />
            <span>مشاهده در گزارش برگشتی</span>
          </button>
        )
      }
    >
      {data.note && <Note>{data.note}</Note>}
      {ambiguous.length > 0 && <Note tone="err">نام‌های مشترک بین چند کد ویزیتور در مجموع نیامده‌اند: {ambiguous.join('، ')}</Note>}
      {!t.orders ? <div className="text-center py-8 text-xs text-[#86868B]" role="status">برای این {entity} حواله‌ای ثبت نشده است.</div> : (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
            <div className="p-3.5 rounded-2xl border bg-black/[0.03] dark:bg-white/[0.04] border-black/[0.05] dark:border-white/[0.06]">
              <div className="text-xs text-[#86868B]">تعداد حواله</div>
              <div className="text-lg font-bold tabular-nums text-[#1D1D1F] dark:text-white mt-1">{fa(t.orders)}</div>
            </div>
            <div className="p-3.5 rounded-2xl border bg-rose-500/10 border-rose-500/20">
              <div className="text-xs text-rose-600 dark:text-rose-400">حواله برگشتی</div>
              <div className="text-lg font-bold tabular-nums text-rose-700 dark:text-rose-300 mt-1">{fa(t.returned_orders)}</div>
            </div>
            <div className="p-3.5 rounded-2xl border bg-amber-500/10 border-amber-500/20">
              <div className="text-xs text-amber-600 dark:text-amber-400">مبلغ برگشتی</div>
              <div className="text-lg font-bold tabular-nums text-amber-700 dark:text-amber-300 mt-1">{rial(t.return_rial)}</div>
            </div>
            <div className="p-3.5 rounded-2xl border bg-emerald-500/10 border-emerald-500/20">
              <div className="text-xs text-emerald-600 dark:text-emerald-400">درصد برگشتی</div>
              <div className="text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-300 mt-1">{pct(t.return_percent, 2)}</div>
            </div>
          </div>
          {data.reasons?.length > 0 && (
            <Table name="برگشتی-علت‌ها" rows={data.reasons} columns={[
              { label: 'علت برگشت', render: (r) => r.reason, value: (r) => String(r.reason) },
              { label: 'تعداد حواله', render: (r) => fa(r.orders), value: (r) => r.orders },
              { label: 'مبلغ برگشتی (ریال)', render: (r) => <span className="font-bold text-rose-600 dark:text-rose-400">{rial(r.return_rial)}</span>, value: (r) => r.return_rial },
            ]} />
          )}
          {data.recent?.length > 0 && (
            <div className="pt-2">
              <h3 className="text-xs font-bold text-[#1D1D1F] dark:text-[#F5F5F7] mb-2">آخرین حواله‌های برگشتی</h3>
              <Table name="برگشتی-اخیر" rows={data.recent} columns={orderCols()} />
            </div>
          )}
        </div>
      )}
    </AppleCard>
  )
}
