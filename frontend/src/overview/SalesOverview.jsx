import { useMemo } from 'react'
import {
  TrendingUp,
  FileText,
  Receipt,
  PackageCheck,
  Users,
  UserCheck,
  PackageSearch,
  ListOrdered,
  Target,
  Undo2,
  PackageX,
} from 'lucide-react'
import { useApi } from '../api'
import { fa, fa2, billions1, monthLabel, monthName } from '../format'
import { useAppearance } from '../AppearanceContext'
import { Table } from '../ui'

// Re-export sub-components for full backward compatibility
export {
  OverviewHeader,
  ADVANCED_FILTER_KEYS,
  TEHRAN_EXCLUDED_GEO,
  cleanDistrictLabel,
  formatOptionLabel,
} from './OverviewHeader'

export {
  CalendarStatusBar,
  HeroSalesCard,
  ForecastCard,
  KpiGrid12,
  RealKpiStrip,
} from './OverviewKPICards'

export {
  MonthlySalesChart,
  SalesShareCard,
  DeltaBadge,
  MonthCompareCard,
  DailyTrendCard,
} from './OverviewCharts'

import { OverviewHeader } from './OverviewHeader'
import { CalendarStatusBar, HeroSalesCard, ForecastCard, KpiGrid12 } from './OverviewKPICards'
import { MonthlySalesChart, SalesShareCard, MonthCompareCard, DailyTrendCard } from './OverviewCharts'

const pct = (v) => (v == null ? '—' : `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }).format(v * 100)}٪`)

/**
 * Master SalesOverview Component (Decomposed Modular Coordinator)
 */
export default function SalesOverview({
  p,
  cal,
  month,
  setMonth,
  dims = {},
  onFilterChange,
  filters = {},
  onReset,
  onOpenReturns,
  onOpenTickets,
  onNavigate,
}) {
  const { isDark } = useAppearance()
  const { month: _m, start: _s, end: _e, ...activeDims } = p

  // Real API hooks (identical queries to original dashboard)
  const ov = useApi('/overview', p)
  const invoiceLines = useApi('/invoice-lines', p)
  const growth = useApi('/growth', { ...activeDims, kind: 'month' })
  const monthly = useApi('/monthly', { ...activeDims })
  const trend = useApi('/trend', p)
  const pace = useApi('/pace', activeDims)
  const target = useApi('/target', { core: p.core, ...(month ? { month } : {}) })
  const ret = useApi('/returns/summary', p)

  const o = ov.data
  const rows = monthly.data ?? []
  const days = trend.data ?? []
  const retTotal = ret.data?.available ? ret.data.total : null

  // Growth calculations
  const lastPeriod = growth.data?.periods?.at(-1)
  const selectedPeriod = growth.data?.periods?.find((r) => r.key === month)
  const invoiceGrowth = (month ? selectedPeriod : lastPeriod)?.compare?.growth?.invoice_count
  const netGrowth = (month ? selectedPeriod : lastPeriod)?.compare?.growth?.net_rial
  const growthLabel = (month ? selectedPeriod : lastPeriod)?.label

  // Target achievement
  const targetAchieved = target.data?.summary?.achieved_pct ?? null
  const targetTotal = target.data?.summary?.target_rial ?? null

  // AOV & ARPU calculations
  const aov = (o && o.invoice_count) ? Math.round(o.net_rial / o.invoice_count) : null
  const arpu = (o && o.active_customers) ? Math.round(o.net_rial / o.active_customers) : null

  const toggle = (ym) => setMonth(ym === month ? '' : ym)

  // 12 Real KPI Cards
  const kpiItems = [
    {
      icon: UserCheck,
      tone: 'indigo',
      label: 'میانگین خرید هر مشتری',
      value: arpu ? fa(arpu) : '—',
      unit: 'ریال · میانگین هر مشتری یکتا',
    },
    {
      icon: PackageSearch,
      tone: 'violet',
      label: 'تعداد کالا',
      value: o ? fa(o.sum_qty) : '—',
      unit: 'عدد',
    },
    {
      icon: PackageSearch,
      tone: 'violet',
      label: 'تعداد کالا خالص',
      value: o ? fa(o.sum_qty_net) : '—',
      unit: 'عدد · منهای مرجوعی',
    },
    {
      icon: FileText,
      tone: 'amber',
      label: 'تعداد فاکتور',
      value: o ? fa(o.invoice_count) : '—',
      unit: 'فقره',
    },
    {
      icon: TrendingUp,
      tone: 'teal',
      label: 'درصد رشد فاکتور',
      value: pct(invoiceGrowth),
      unit: growthLabel ? `${growthLabel} نسبت به ماه قبل` : 'نسبت به ماه قبل',
    },
    {
      icon: ListOrdered,
      tone: 'sky',
      label: 'میانگین سطر فاکتور',
      value: invoiceLines.data ? fa2(invoiceLines.data.avg_lines_per_invoice) : '—',
      unit: 'سطر در هر فاکتور',
    },
    {
      icon: Users,
      tone: 'pink',
      label: 'مشتری فعال',
      value: o ? fa(o.active_customers) : '—',
      unit: 'مشتری یکتا',
    },
    {
      icon: Receipt,
      tone: 'emerald',
      label: 'میانگین مبلغ فاکتور',
      value: aov ? fa(aov) : '—',
      unit: 'ریال · ارزش سفارش',
    },
    {
      icon: Target,
      tone: 'red',
      label: 'درصد تحقق تارگت',
      value: targetAchieved != null ? pct(targetAchieved) : (target.loading ? '…' : '—'),
      unit: targetTotal ? `از تارگت ${billions1(targetTotal)} م.ر` : 'از هدف فروش دوره',
    },
    {
      icon: Undo2,
      tone: 'amber',
      label: 'حواله‌های برگشتی',
      value: retTotal ? fa(retTotal.returned_orders) : '—',
      unit: retTotal ? `${pct(retTotal.returned_order_percent)} از ${fa(retTotal.orders)} حواله` : '—',
      onClick: onOpenReturns,
    },
    {
      icon: PackageX,
      tone: 'red',
      label: 'درصد برگشتی حواله',
      value: retTotal ? pct(retTotal.return_percent) : '—',
      unit: retTotal ? `${billions1(retTotal.return_rial)} م.ر برگشتی` : '—',
      onClick: onOpenReturns,
    },
    {
      icon: PackageCheck,
      tone: 'blue',
      label: 'تعداد فاکتور تحویلی',
      value: retTotal ? fa(retTotal.invoiced_orders) : '—',
      unit: retTotal ? `${pct(retTotal.invoiced_order_percent)} درصد تحویل` : '—',
      onClick: onOpenReturns,
    },
  ]

  const contextualSubtitle = useMemo(() => {
    return `دوره: ${month ? monthLabel(month) : 'همه ماه‌ها'} · مبالغ به ریال و شامل مالیات و عوارض`
  }, [month])

  return (
    <div className="w-full max-w-[1600px] mx-auto px-1 sm:px-4 py-2 transition-colors">
      <OverviewHeader
        title="نمای کلی فروش"
        subtitle={contextualSubtitle}
        branch={dims.branch}
        branches={filters.branch ?? []}
        onBranchChange={(b) => onFilterChange?.('branch', b)}
        month={month}
        setMonth={setMonth}
        months={filters.month ?? []}
        dims={dims}
        filters={filters}
        onFilterChange={onFilterChange}
        onReset={onReset}
      />

      <CalendarStatusBar cal={cal} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch mb-5">
        <HeroSalesCard
          rows={rows}
          period={month ? monthLabel(month) : 'همه ماه‌ها'}
          o={o}
          growth={netGrowth}
          growthLabel={growthLabel}
        />
        <ForecastCard pace={pace} />
      </div>

      <KpiGrid12 items={kpiItems} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch mb-5">
        <div className="lg:col-span-8">
          <MonthlySalesChart rows={rows} />
        </div>
        <div className="lg:col-span-4">
          <SalesShareCard p={p} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch mb-5">
        <div className="lg:col-span-7">
          <MonthCompareCard
            dims={dims}
            month={month}
            pace={pace}
            months={rows.map((r) => r.year_month)}
          />
        </div>
        <div className="lg:col-span-5">
          <DailyTrendCard days={days} month={month} />
        </div>
      </div>

      <div className={`rounded-[24px] p-5 sm:p-6 overflow-hidden w-full transition-colors border ${
        isDark
          ? 'bg-[#0F1412] border-white/[0.06] shadow-[0_8px_30px_rgba(0,0,0,0.35)] text-slate-100'
          : 'bg-white border-slate-200/90 shadow-[0_4px_24px_rgba(15,23,42,0.05)] text-slate-900'
      }`}>
        <div className={`flex items-center justify-between pb-3 mb-3 border-b ${
          isDark ? 'border-white/[0.06]' : 'border-slate-100'
        }`}>
          <div>
            <h2 className={`text-base font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>خلاصهٔ ماهانه</h2>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>برای تمرکز روی یک ماه، ردیف آن را انتخاب کنید</p>
          </div>
          <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
            isDark ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' : 'text-emerald-800 bg-emerald-50 border-emerald-200'
          }`}>
            مدل Power Pivot
          </span>
        </div>

        <div className="w-full overflow-x-auto -mx-2 px-2">
          <Table
            name="خلاصه-ماهانه"
            rows={rows}
            onRow={(r) => toggle(r.year_month)}
            highlight={(r) => month === r.year_month}
            columns={[
              { label: 'ماه', render: (r) => monthName(r.year_month), value: (r) => r.year_month },
              { label: 'فروش ناخالص', render: (r) => fa(r.sum_rial_vat), value: (r) => r.sum_rial_vat },
              { label: 'ریال خالص', render: (r) => fa(r.net_rial), value: (r) => r.net_rial },
              { label: 'فاکتور', render: (r) => fa(r.invoice_count), value: (r) => r.invoice_count },
              { label: 'پروموشن', render: (r) => pct(r.promo_percent), value: (r) => r.promo_percent * 100, unit: '٪' },
            ]}
          />
        </div>
      </div>
    </div>
  )
}
