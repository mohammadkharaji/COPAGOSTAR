import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  AlertTriangle,
  ArrowLeftRight,
  Briefcase,
  Calendar,
  CircleDollarSign,
  Download,
  FileSpreadsheet,
  GitCompare,
  Layers,
  MapPin,
  Package,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react'
import { useApi } from './api'
import { useAppearance } from './AppearanceContext'
import { billions1, fa, fa1, fa2, monthLabel, monthName } from './format'
import { AppleCard, AppleKpiCard, Status, Table, rial } from './ui'

const MODES = [
  { id: 'compare', label: 'مقایسه (گروه من با کل سبد)' },
  { id: 'managed', label: 'گروه کالایی من' },
  { id: 'all_basket', label: 'کل سبد کالایی' },
]

const TABS = [
  { id: 'visitors', label: 'ویزیتورهای پخش', icon: Users },
  { id: 'groups', label: 'گروه‌های کالایی تحت مدیریت', icon: Package },
  { id: 'branches', label: 'مقایسه شعب و روند ماهانه', icon: MapPin },
]

const numOrDash = (v, digits = 2) => (v == null ? '—' : digits === 1 ? fa1(v) : fa2(v))

function ModeComparisonCard({
  title,
  subtitle,
  formula,
  icon: Icon,
  mode,
  managedVal,
  allVal,
  diffVal,
  ratioPct,
  managedMeta,
  allMeta,
  accent = 'emerald',
}) {
  const { isDark } = useAppearance()
  const accentText =
    accent === 'sky'
      ? isDark ? 'text-sky-400' : 'text-sky-700'
      : isDark ? 'text-emerald-400' : 'text-emerald-700'
  const accentBg =
    accent === 'sky'
      ? 'bg-sky-500/15 text-sky-400 border-sky-500/30'
      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'

  return (
    <div
      className={`relative overflow-hidden rounded-2xl sm:rounded-3xl border p-5 transition-colors ${
        isDark
          ? 'bg-[var(--sr-bg-surface)] border-white/[0.08] text-slate-100 shadow-[0_12px_36px_rgba(0,0,0,0.45)]'
          : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
      }`}
    >
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <div className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${accentBg}`}>
            <Icon size={21} />
          </div>
          <div>
            <h3 className={`text-sm sm:text-base font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>{title}</h3>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{subtitle}</p>
          </div>
        </div>
        {mode === 'compare' && ratioPct != null && (
          <span
            className={`px-2.5 py-1 rounded-full text-xs font-extrabold border tabular-nums shrink-0 ${
              isDark
                ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
          >
            نسبت به کل سبد: {fa1(ratioPct)}٪
          </span>
        )}
      </div>

      <div className={`grid gap-3 ${mode === 'compare' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
        {(mode === 'managed' || mode === 'compare') && (
          <div
            className={`p-4 rounded-2xl border ${
              isDark ? 'bg-white/[0.03] border-emerald-500/20' : 'bg-emerald-50/60 border-emerald-200/80'
            }`}
          >
            <div className={`text-xs font-bold mb-1 ${isDark ? 'text-emerald-300' : 'text-emerald-800'}`}>
              گروه کالایی تحت مدیریت
            </div>
            <div className={`text-2xl sm:text-3xl font-black tabular-nums ${accentText}`}>
              {numOrDash(managedVal)}
            </div>
            <div className={`text-xs mt-1.5 tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              {managedMeta}
            </div>
          </div>
        )}

        {(mode === 'all_basket' || mode === 'compare') && (
          <div
            className={`p-4 rounded-2xl border ${
              isDark ? 'bg-white/[0.03] border-white/[0.08]' : 'bg-slate-50 border-slate-200/90'
            }`}
          >
            <div className={`text-xs font-bold mb-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
              کل سبد کالایی پخش
            </div>
            <div className={`text-2xl sm:text-3xl font-black tabular-nums ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
              {numOrDash(allVal)}
            </div>
            <div className={`text-xs mt-1.5 tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              {allMeta}
            </div>
          </div>
        )}
      </div>

      <div className={`mt-3 pt-3 border-t flex items-center justify-between gap-2 flex-wrap text-xs ${
        isDark ? 'border-white/[0.06] text-slate-400' : 'border-slate-200/80 text-slate-500'
      }`}>
        <span>{formula}</span>
        {mode === 'compare' && diffVal != null && (
          <span className={`font-bold tabular-nums ${diffVal >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
            اختلاف: {diffVal > 0 ? '+' : ''}{fa2(diffVal)}
          </span>
        )}
      </div>
    </div>
  )
}

export default function BusinessManagersPage({ core = 'kg', principal, isAdmin = false, openVisitor }) {
  const { isDark } = useAppearance()
  const [mode, setMode] = useState('compare')
  const [tab, setTab] = useState('visitors')
  const [month, setMonth] = useState('')
  const [manager, setManager] = useState('all')
  const [productGroup, setProductGroup] = useState('all')
  const [branch, setBranch] = useState('all')
  const [supervisor, setSupervisor] = useState('all')

  const filtersState = useApi('/business-managers/filters', {
    core,
    ...(branch !== 'all' ? { branch } : {}),
  })
  const fData = filtersState.data

  const canViewAll = Boolean(fData?.can_view_all_managers ?? isAdmin)
  const managersList = fData?.managers ?? []
  const effectiveManager = canViewAll ? manager : (managersList[0]?.name ?? 'all')

  const availableProductGroups = useMemo(() => {
    if (!managersList.length) return []
    if (effectiveManager && effectiveManager !== 'all') {
      const hit = managersList.find((m) => m.name === effectiveManager)
      return hit?.product_groups ?? []
    }
    const set = new Set()
    managersList.forEach((m) => (m.product_groups ?? []).forEach((pg) => set.add(pg)))
    return [...set]
  }, [managersList, effectiveManager])

  const effectiveProductGroup = availableProductGroups.includes(productGroup) ? productGroup : 'all'

  const queryParams = useMemo(
    () => ({
      core,
      mode,
      ...(month ? { month } : {}),
      ...(canViewAll && effectiveManager !== 'all' ? { manager: effectiveManager } : {}),
      ...(effectiveProductGroup !== 'all' ? { product_group: effectiveProductGroup } : {}),
      ...(branch !== 'all' ? { branch } : {}),
      ...(supervisor !== 'all' ? { supervisor } : {}),
    }),
    [core, mode, month, canViewAll, effectiveManager, effectiveProductGroup, branch, supervisor],
  )

  const reportState = useApi('/business-managers/report', queryParams)

  const exportUrl = useMemo(() => {
    const q = new URLSearchParams()
    Object.entries(queryParams).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') q.set(k, String(v))
    })
    return `/api/business-managers/export?${q.toString()}`
  }, [queryParams])

  const selectCls = `rounded-xl px-3 py-2 text-xs font-semibold border outline-none focus:ring-2 focus:ring-emerald-500/25 ${
    isDark ? 'bg-[var(--sr-bg-surface)] border-white/15 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
  }`

  return (
    <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 space-y-5" dir="rtl">
      {/* Header & Mode Switcher */}
      <div data-tour="bm-header" className="sr-surface-card relative overflow-hidden rounded-2xl sm:rounded-3xl p-4 sm:p-6 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div className="absolute top-0 inset-x-6 h-[2px] bg-gradient-to-l from-emerald-500/0 via-emerald-400/85 to-sky-400/60 pointer-events-none" />

        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white flex items-center justify-center shadow-md shadow-emerald-500/25 shrink-0">
            <Briefcase size={24} />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className={`text-base sm:text-xl font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                گزارش اختصاصی مدیران بیزینس و گروه‌های کالایی
              </h1>
              {!canViewAll && fData?.assigned_managers?.length > 0 && (
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                  isDark ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}>
                  {fData.assigned_managers.join('، ')}
                </span>
              )}
              {canViewAll && (
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                  isDark ? 'bg-sky-500/15 text-sky-300 border-sky-500/30' : 'bg-sky-50 text-sky-700 border-sky-200'
                }`}>
                  نمای مدیریتی (همه مدیران)
                </span>
              )}
            </div>
            <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              سنجش میانگین سطر فاکتور و میانگین فاکتور روزانه ویزیتور برای گروه‌های کالایی تحت مدیریت و مقایسه با کل سبد پخش
            </p>
            {reportState.data?.active_product_groups?.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                <span className={`text-[11px] font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>گروه‌های کالایی فعال:</span>
                {reportState.data.active_product_groups.map((pg) => (
                  <span
                    key={pg}
                    className={`px-2 py-0.5 rounded-lg text-[11px] font-bold ${
                      isDark ? 'bg-white/[0.06] text-emerald-300 border border-white/[0.08]' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    }`}
                  >
                    {pg}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Mode Switcher */}
        <div
          role="group"
          aria-label="حالت محاسبه شاخص‌ها"
          className={`flex items-center gap-1 p-1 rounded-2xl border flex-nowrap sm:flex-wrap overflow-x-auto max-w-full [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] shrink-0 ${
            isDark ? 'bg-white/[0.04] border-white/[0.08]' : 'bg-slate-100/90 border-slate-200/80'
          }`}
        >
          {MODES.map((m) => {
            const active = mode === m.id
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-gradient-to-l from-emerald-600 to-teal-500 text-white shadow-sm shadow-emerald-500/25'
                    : isDark
                    ? 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                }`}
              >
                {m.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="sr-surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="انتخاب ماه"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className={selectCls}
          >
            <option value="">همه ماه‌ها</option>
            {(fData?.months ?? []).map((ym) => (
              <option key={ym} value={ym}>{monthLabel(ym)}</option>
            ))}
          </select>

          {canViewAll && (
            <select
              aria-label="انتخاب مدیر بیزینس"
              value={manager}
              onChange={(e) => {
                setManager(e.target.value)
                setProductGroup('all')
              }}
              className={selectCls}
            >
              <option value="all">همه مدیران بیزینس</option>
              {managersList.map((m) => (
                <option key={m.name} value={m.name}>
                  {m.name} ({fa((m.product_groups ?? []).length)} گروه)
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="انتخاب گروه کالایی"
            value={effectiveProductGroup}
            onChange={(e) => setProductGroup(e.target.value)}
            disabled={!availableProductGroups.length}
            className={selectCls}
          >
            <option value="all">همه گروه‌های تحت مدیریت</option>
            {availableProductGroups.map((pg) => (
              <option key={pg} value={pg}>{pg}</option>
            ))}
          </select>

          <select
            aria-label="انتخاب شعبه"
            value={branch}
            onChange={(e) => {
              setBranch(e.target.value)
              setSupervisor('all')
            }}
            className={selectCls}
          >
            <option value="all">همه شعب</option>
            {(fData?.branches ?? []).map((b) => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>

          <select
            aria-label="انتخاب سرپرست"
            value={supervisor}
            onChange={(e) => setSupervisor(e.target.value)}
            className={selectCls}
          >
            <option value="all">همه سرپرستان</option>
            {(fData?.supervisors ?? []).map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>

        <a
          href={exportUrl}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors ${
            isDark
              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
          }`}
        >
          <Download size={14} />
          <span>خروجی اکسل</span>
        </a>
      </div>

      <Status state={reportState}>
        {(d) => {
          if (!d.loaded) {
            return (
              <AppleCard title="فایل مدیران بیزینس بارگزاری نشده است">
                <div className="flex items-center gap-3 py-6 text-xs text-amber-700 dark:text-amber-400">
                  <AlertTriangle size={18} />
                  <span>
                    جدول مدیران بیزینس هنوز در پایگاه داده ایجاد نشده است. لطفاً از صفحه «سلامت داده ← فایل‌های دستی»، فایل «مدیر بیزینس.xlsx» را بارگزاری کنید.
                  </span>
                </div>
              </AppleCard>
            )
          }
          if (d.unassigned) {
            return (
              <AppleCard title="حساب به مدیر بیزینس متصل نشده است">
                <div className="flex items-center gap-3 py-6 text-xs text-amber-700 dark:text-amber-400">
                  <AlertTriangle size={18} />
                  <span>
                    برای حساب کاربری «{principal?.display_name || principal?.user}» هنوز مدیر بیزینسی در بخش «مدیریت کاربران و نقش‌ها» انتخاب نشده است.
                  </span>
                </div>
              </AppleCard>
            )
          }

          const mg = d.kpis?.managed ?? {}
          const ab = d.kpis?.all_basket ?? {}
          const cmp = d.kpis?.comparison ?? {}
          const visitors = d.visitors ?? []
          const groups = d.product_groups ?? []
          const branchesData = d.branches ?? []
          const monthlyData = (d.monthly_trend ?? []).map((m) => ({
            ...m,
            month_label: monthName(m.year_month),
          }))

          const visitorCols = [
            { label: 'رتبه', render: (x) => fa(x.rank), value: (x) => x.rank },
            {
              label: 'نام ویزیتور',
              render: (x) => <span className="font-bold">{x.name}</span>,
              value: (x) => String(x.name ?? ''),
            },
            { label: 'کد', render: (x) => <span className="font-mono text-xs" dir="ltr">{x.code}</span>, value: (x) => String(x.code ?? '') },
            { label: 'شعبه', render: (x) => x.branch, value: (x) => String(x.branch ?? '') },
            { label: 'سرپرست', render: (x) => x.supervisor, value: (x) => String(x.supervisor ?? '') },
            ...(mode !== 'all_basket'
              ? [
                  {
                    label: 'میانگین سطر فاکتور (گروه من)',
                    render: (x) => <span className="tabular-nums font-extrabold text-emerald-500">{numOrDash(x.managed_avg_lines)}</span>,
                    value: (x) => x.managed_avg_lines ?? -1,
                  },
                ]
              : []),
            ...(mode !== 'managed'
              ? [
                  {
                    label: 'میانگین سطر فاکتور (کل سبد)',
                    render: (x) => <span className="tabular-nums font-bold text-slate-400">{numOrDash(x.all_avg_lines)}</span>,
                    value: (x) => x.all_avg_lines ?? -1,
                  },
                ]
              : []),
            ...(mode !== 'all_basket'
              ? [
                  {
                    label: 'میانگین فاکتور روزانه (گروه من)',
                    render: (x) => <span className="tabular-nums font-extrabold text-sky-500">{numOrDash(x.managed_avg_daily_invoices)}</span>,
                    value: (x) => x.managed_avg_daily_invoices ?? -1,
                  },
                ]
              : []),
            ...(mode !== 'managed'
              ? [
                  {
                    label: 'میانگین فاکتور روزانه (کل سبد)',
                    render: (x) => <span className="tabular-nums font-bold text-slate-400">{numOrDash(x.all_avg_daily_invoices)}</span>,
                    value: (x) => x.all_avg_daily_invoices ?? -1,
                  },
                ]
              : []),
            ...(mode !== 'all_basket'
              ? [
                  { label: 'فاکتور گروه من', render: (x) => fa(x.managed_invoices), value: (x) => x.managed_invoices },
                  { label: 'روز فعال گروه من', render: (x) => fa(x.managed_active_days), value: (x) => x.managed_active_days },
                ]
              : []),
            ...(mode !== 'managed'
              ? [
                  { label: 'کل فاکتور پخش', render: (x) => fa(x.all_invoices), value: (x) => x.all_invoices },
                  { label: 'کل روز فعال', render: (x) => fa(x.all_active_days), value: (x) => x.all_active_days },
                ]
              : []),
            ...(mode === 'compare'
              ? [
                  {
                    label: 'نفوذ فاکتوری',
                    render: (x) => <span className="tabular-nums font-bold text-amber-700 dark:text-amber-400">{fa1(x.invoice_share_pct)}٪</span>,
                    value: (x) => x.invoice_share_pct ?? 0,
                  },
                ]
              : []),
            ...(mode !== 'all_basket'
              ? [
                  {
                    label: 'فروش عادی گروه من',
                    render: (x) => <span className="tabular-nums font-bold text-emerald-700 dark:text-emerald-400">{rial(x.managed_sales_rial)}</span>,
                    value: (x) => x.managed_sales_rial ?? 0,
                  },
                ]
              : []),
          ]

          return (
            <>
              {/* Hero Dual-KPI Cards */}
              <div data-tour="bm-summary" className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <ModeComparisonCard
                  title="۱. میانگین سطر فاکتور"
                  subtitle="تعداد سطر کالای فروخته‌شده به ازای هر فاکتور دارای کالا"
                  formula="تعداد سطرهای کالا ÷ تعداد فاکتورهای دارای حداقل یک سطر از همان گروه"
                  icon={Layers}
                  mode={mode}
                  managedVal={mg.avg_lines_per_invoice}
                  allVal={ab.avg_lines_per_invoice}
                  diffVal={cmp.lines_per_invoice_diff}
                  ratioPct={cmp.lines_per_invoice_ratio_pct}
                  managedMeta={`${fa(mg.total_lines)} سطر در ${fa(mg.total_invoices)} فاکتور گروه`}
                  allMeta={`${fa(ab.total_lines)} سطر در ${fa(ab.total_invoices)} فاکتور کل پخش`}
                  accent="emerald"
                />
                <ModeComparisonCard
                  title="۲. میانگین فاکتور روزانه ویزیتور"
                  subtitle="متوسط تعداد فاکتور ثبت‌شده به ازای هر روز کاری فعال ویزیتور"
                  formula="کل فاکتورهای ثبت‌شده ویزیتورها ÷ مجموع روزهای فعال ویزیتورها"
                  icon={Calendar}
                  mode={mode}
                  managedVal={mg.avg_daily_invoices}
                  allVal={ab.avg_daily_invoices}
                  diffVal={cmp.daily_invoices_diff}
                  ratioPct={cmp.daily_invoices_ratio_pct}
                  managedMeta={`${fa(mg.total_invoices)} فاکتور در ${fa(mg.total_visitor_active_days)} ویزیتور-روز فعال`}
                  allMeta={`${fa(ab.total_invoices)} فاکتور در ${fa(ab.total_visitor_active_days)} ویزیتور-روز فعال کل پخش`}
                  accent="sky"
                />
              </div>

              {/* Supporting KPI Strip */}
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
                <AppleKpiCard
                  label="فاکتورهای گروه کالایی"
                  value={fa(mg.total_invoices)}
                  unit={cmp.invoice_penetration_pct != null ? `${fa1(cmp.invoice_penetration_pct)}٪ از ${fa(ab.total_invoices)} فاکتور پخش` : 'فقره فاکتور'}
                  icon={FileSpreadsheet}
                  tone="teal"
                />
                <AppleKpiCard
                  label="ویزیتورهای فعال گروه"
                  value={fa(mg.active_visitors)}
                  unit={cmp.visitor_penetration_pct != null ? `${fa1(cmp.visitor_penetration_pct)}٪ از ${fa(ab.active_visitors)} ویزیتور پخش` : 'ویزیتور'}
                  icon={UserCheck}
                  tone="blue"
                />
                <AppleKpiCard
                  label="سطرهای کالای گروه"
                  value={fa(mg.total_lines)}
                  unit="سطر در فاکتورهای گروه"
                  icon={Layers}
                  tone="amber"
                />
                <AppleKpiCard
                  label="فروش عادی گروه من"
                  value={billions1(mg.sales_rial)}
                  unit={`${rial(mg.sales_rial)} ریال`}
                  icon={CircleDollarSign}
                  tone="green"
                />
                <AppleKpiCard
                  label="حجم فروش گروه من"
                  value={fa(Math.round(mg.sum_qty || 0))}
                  unit="کارتن / قلم رسمی"
                  icon={Package}
                  tone="violet"
                />
                <AppleKpiCard
                  label="مشتریان خریدار گروه"
                  value={fa(mg.buying_customers)}
                  unit="مشتری یکتا در بازه"
                  icon={Users}
                  tone="pink"
                />
              </div>

              {/* Sub-Navigation Tabs */}
              <div data-tour="bm-tabs" className="flex items-center gap-1.5 flex-wrap">
                {TABS.map((t) => {
                  const Icon = t.icon
                  const active = tab === t.id
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTab(t.id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                        active
                          ? 'bg-gradient-to-l from-emerald-600 to-teal-500 text-white shadow-sm'
                          : isDark
                          ? 'bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      <Icon size={14} />
                      <span>{t.label}</span>
                    </button>
                  )
                })}
              </div>

              {tab === 'visitors' && (
                <AppleCard
                  title="عملکرد کل ویزیتورهای پخش"
                  subtitle={
                    mode === 'compare'
                      ? 'مقایسه مستقیم شاخص‌های گروه کالایی تحت مدیریت در برابر کل سبد کالایی پخش'
                      : mode === 'managed'
                      ? 'عملکرد ویزیتورها در گروه‌های کالایی تحت مدیریت'
                      : 'شاخص‌های کل سبد کالایی برای همه ویزیتورهای پخش'
                  }
                  badge={`${fa(visitors.length)} ویزیتور`}
                >
                  <Table
                    name="جدول-مدیران-بیزینس-ویزیتورها"
                    rows={visitors}
                    onRow={openVisitor ? (x) => openVisitor(x.code) : undefined}
                    columns={visitorCols}
                  />
                </AppleCard>
              )}

              {tab === 'groups' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {groups.map((g) => (
                      <div
                        key={g.product_group}
                        className={`rounded-2xl border p-4 space-y-3 ${
                          isDark ? 'bg-[var(--sr-bg-surface)] border-white/[0.08]' : 'bg-white border-slate-200/90 shadow-xs'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <h3 className={`text-sm font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>{g.product_group}</h3>
                            <span className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{g.manager_name}</span>
                          </div>
                          <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            isDark ? 'bg-emerald-500/15 text-emerald-300' : 'bg-emerald-50 text-emerald-700'
                          }`}>
                            {billions1(g.sales_rial)}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                          <div className={`p-2.5 rounded-xl ${isDark ? 'bg-white/[0.03]' : 'bg-slate-50'}`}>
                            <div className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>میانگین سطر فاکتور</div>
                            <div className="text-base font-black text-emerald-500 tabular-nums mt-0.5">{numOrDash(g.avg_lines_per_invoice)}</div>
                          </div>
                          <div className={`p-2.5 rounded-xl ${isDark ? 'bg-white/[0.03]' : 'bg-slate-50'}`}>
                            <div className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>فاکتور روزانه ویزیتور</div>
                            <div className="text-base font-black text-sky-500 tabular-nums mt-0.5">{numOrDash(g.avg_daily_invoices)}</div>
                          </div>
                        </div>
                        <div className={`flex items-center justify-between text-xs pt-2 border-t ${isDark ? 'border-white/[0.06] text-slate-400' : 'border-slate-200 text-slate-600'}`}>
                          <span>{fa(g.invoices)} فاکتور · {fa(g.lines)} سطر</span>
                          <span>
                            {g.achieved_pct != null ? `تحقق تارگت: ${fa1(g.achieved_pct * 100)}٪ · ` : ''}
                            {fa(g.active_visitors)} ویزیتور
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {tab === 'branches' && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <AppleCard title="مقایسه میانگین سطر فاکتور به تفکیک شعبه" subtitle="گروه من در مقایسه با کل سبد پخش">
                      {/* Mobile horizontal branch comparison bars */}
                      <div className="sm:hidden space-y-2 mt-2">
                        {(() => {
                          const list = branchesData.slice(0, 12)
                          const maxVal = Math.max(...list.flatMap((b) => [b.managed_avg_lines || 0, b.all_avg_lines || 0]), 1)
                          return list.map((b) => (
                            <div key={b.branch} className={`rounded-xl p-2.5 border ${isDark ? 'bg-white/[0.02] border-white/[0.06]' : 'bg-slate-50/80 border-slate-200/70'}`}>
                              <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                                <span className="font-bold truncate">{b.branch}</span>
                                <span className="tabular-nums text-[11px] whitespace-nowrap shrink-0">
                                  {mode !== 'all_basket' && <span className="text-emerald-700 dark:text-emerald-400 font-bold">{fa2(b.managed_avg_lines)}</span>}
                                  {mode === 'both' && <span className="opacity-50 mx-1">/</span>}
                                  {mode !== 'managed' && <span className="text-slate-400">{fa2(b.all_avg_lines)}</span>}
                                </span>
                              </div>
                              <div className="space-y-1">
                                {mode !== 'all_basket' && (
                                  <div className={`h-1.5 w-full rounded-full overflow-hidden ${isDark ? 'bg-white/[0.06]' : 'bg-slate-200'}`}>
                                    <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.max(4, Math.round(((b.managed_avg_lines || 0) / maxVal) * 100))}%` }} />
                                  </div>
                                )}
                                {mode !== 'managed' && (
                                  <div className={`h-1.5 w-full rounded-full overflow-hidden ${isDark ? 'bg-white/[0.06]' : 'bg-slate-200'}`}>
                                    <div className="h-full rounded-full bg-slate-500" style={{ width: `${Math.max(4, Math.round(((b.all_avg_lines || 0) / maxVal) * 100))}%` }} />
                                  </div>
                                )}
                              </div>
                            </div>
                          ))
                        })()}
                      </div>
                      <div className="hidden sm:block h-72 w-full mt-2" dir="ltr">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={branchesData.slice(0, 12)} margin={{ top: 8, right: 8, left: 8, bottom: 24 }}>
                            <CartesianGrid vertical={false} stroke={isDark ? 'rgba(255,255,255,0.06)' : '#E5E5EA'} strokeDasharray="3 3" />
                            <XAxis dataKey="branch" reversed tickLine={false} axisLine={false} angle={-20} textAnchor="end" height={54} tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11, fontFamily: 'Vazirmatn' }} />
                            <YAxis orientation="right" tickFormatter={(v) => fa2(v)} tickLine={false} axisLine={false} width={45} tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11, fontFamily: 'Vazirmatn' }} />
                            <Tooltip formatter={(v) => fa2(v)} />
                            <Legend />
                            {mode !== 'all_basket' && <Bar dataKey="managed_avg_lines" name="گروه من" fill="#10B981" radius={[5, 5, 0, 0]} maxBarSize={24} />}
                            {mode !== 'managed' && <Bar dataKey="all_avg_lines" name="کل سبد" fill="#64748B" radius={[5, 5, 0, 0]} maxBarSize={24} />}
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </AppleCard>

                    <AppleCard title="روند ماهانه شاخص‌ها" subtitle="مقایسه میانگین فاکتور روزانه ویزیتور در طول ماه‌ها">
                      <div className="h-72 w-full mt-2" dir="ltr">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={monthlyData} margin={{ top: 8, right: 12, left: 8, bottom: 8 }}>
                            <CartesianGrid vertical={false} stroke={isDark ? 'rgba(255,255,255,0.06)' : '#E5E5EA'} strokeDasharray="3 3" />
                            <XAxis dataKey="month_label" reversed tickLine={false} axisLine={false} tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11, fontFamily: 'Vazirmatn' }} />
                            <YAxis orientation="right" tickFormatter={(v) => fa2(v)} tickLine={false} axisLine={false} width={45} tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11, fontFamily: 'Vazirmatn' }} />
                            <Tooltip formatter={(v) => fa2(v)} />
                            <Legend />
                            {mode !== 'all_basket' && <Line type="monotone" dataKey="managed_avg_daily_invoices" name="فاکتور روزانه (گروه من)" stroke="#0EA5E9" strokeWidth={2.5} dot={{ r: 3 }} />}
                            {mode !== 'managed' && <Line type="monotone" dataKey="all_avg_daily_invoices" name="فاکتور روزانه (کل سبد)" stroke="#94A3B8" strokeWidth={2} strokeDasharray="4 4" dot={{ r: 3 }} />}
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </AppleCard>
                  </div>

                  <AppleCard title="جدول مقایسه شعب" badge={`${fa(branchesData.length)} شعبه`}>
                    <Table
                      name="جدول-شعب-مدیران-بیزینس"
                      rows={branchesData}
                      columns={[
                        { label: 'شعبه', render: (x) => <span className="font-bold">{x.branch}</span>, value: (x) => String(x.branch ?? '') },
                        { label: 'میانگین سطر (گروه من)', render: (x) => <span className="tabular-nums font-bold text-emerald-500">{numOrDash(x.managed_avg_lines)}</span>, value: (x) => x.managed_avg_lines ?? -1 },
                        { label: 'میانگین سطر (کل سبد)', render: (x) => <span className="tabular-nums">{numOrDash(x.all_avg_lines)}</span>, value: (x) => x.all_avg_lines ?? -1 },
                        { label: 'فاکتور روزانه (گروه من)', render: (x) => <span className="tabular-nums font-bold text-sky-500">{numOrDash(x.managed_avg_daily_invoices)}</span>, value: (x) => x.managed_avg_daily_invoices ?? -1 },
                        { label: 'فاکتور روزانه (کل سبد)', render: (x) => <span className="tabular-nums">{numOrDash(x.all_avg_daily_invoices)}</span>, value: (x) => x.all_avg_daily_invoices ?? -1 },
                        { label: 'فاکتور گروه من', render: (x) => fa(x.managed_invoices), value: (x) => x.managed_invoices },
                        { label: 'کل فاکتور پخش', render: (x) => fa(x.all_invoices), value: (x) => x.all_invoices },
                        { label: 'نفوذ فاکتوری', render: (x) => <span className="tabular-nums text-amber-700 dark:text-amber-400 font-bold">{fa1(x.invoice_penetration_pct)}٪</span>, value: (x) => x.invoice_penetration_pct ?? 0 },
                        { label: 'فروش عادی گروه من', render: (x) => <span className="tabular-nums font-bold text-emerald-700 dark:text-emerald-400">{rial(x.managed_sales_rial)}</span>, value: (x) => x.managed_sales_rial ?? 0 },
                      ]}
                    />
                  </AppleCard>
                </div>
              )}
            </>
          )
        }}
      </Status>
    </div>
  )
}
