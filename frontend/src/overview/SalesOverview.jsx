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
  Boxes,
  Gift,
  Scale,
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
  CartonHeroCard,
  CartonForecastCard,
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
import {
  CalendarStatusBar,
  HeroSalesCard,
  ForecastCard,
  CartonHeroCard,
  CartonForecastCard,
  KpiGrid12,
} from './OverviewKPICards'
import { MonthlySalesChart, SalesShareCard, MonthCompareCard, DailyTrendCard } from './OverviewCharts'
import HoldingAndAlertsSection from './HoldingAndAlertsSection'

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

  // Consolidated single-roundtrip overview bundle
  const bundle = useApi('/overview/bundle', {
    ...activeDims,
    ...(month ? { month } : {}),
    ...(p.start ? { start: p.start } : {}),
    ...(p.end ? { end: p.end } : {}),
  })
  const b = bundle.data
  const o = b?.overview ?? null
  const invoiceLines = { data: b?.invoice_lines ?? null, loading: bundle.loading }
  const growth = { data: b?.growth ?? null, loading: bundle.loading }
  const rows = b?.monthly ?? []
  const days = b?.trend ?? []
  const pace = { data: b?.pace ?? null, loading: bundle.loading, error: bundle.error }
  const target = { data: b?.target ?? null, loading: bundle.loading }
  const retTotal = b?.returns_summary?.available ? b.returns_summary.total : null

  // Growth calculations
  const lastPeriod = growth.data?.periods?.at(-1)
  const selectedPeriod = growth.data?.periods?.find((r) => r.key === month)
  const invoiceGrowth = (month ? selectedPeriod : lastPeriod)?.compare?.growth?.invoice_count
  const netGrowth = (month ? selectedPeriod : lastPeriod)?.compare?.growth?.net_rial
  const cartonGrowth = (month ? selectedPeriod : lastPeriod)?.compare?.growth?.sum_qty_net
  const growthLabel = (month ? selectedPeriod : lastPeriod)?.label

  // Target achievement
  const targetAchieved = target.data?.summary?.achieved_pct ?? null
  const targetTotal = target.data?.summary?.target_rial ?? null
  const targetStatus = target.data?.summary?.status ?? null
  const targetTone = targetStatus === 'on_track' ? 'emerald' : targetStatus === 'watch' ? 'amber' : 'red'

  // AOV, ARPU & Carton KPIs
  const aov = (o && o.invoice_count) ? Math.round(o.net_rial / o.invoice_count) : null
  const arpu = (o && o.active_customers) ? Math.round(o.net_rial / o.active_customers) : null
  const netCartons = o?.sum_qty_net ?? null
  const avgCartonsPerInvoice = (o && o.invoice_count && netCartons != null) ? (netCartons / o.invoice_count) : null
  const avgCartonsPerCustomer = (o && o.active_customers && netCartons != null) ? (netCartons / o.active_customers) : null
  const avgRialPerCarton = (o && netCartons > 0 && o.net_rial != null) ? Math.round(o.net_rial / netCartons) : null
  const promoCartons = o?.promo_qty ?? null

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
      icon: Boxes,
      tone: 'violet',
      label: 'فروش کل تعدادی',
      value: o ? fa(Math.round(o.sum_qty)) : '—',
      unit: 'قلم کالا · شامل فروش و پروموشن',
      onClick: onNavigate ? () => onNavigate('quantity') : undefined,
    },
    {
      icon: PackageSearch,
      tone: 'violet',
      label: 'فروش خالص تعدادی',
      value: o ? fa(Math.round(o.sum_qty_net)) : '—',
      unit: 'قلم کالا · منهای مرجوعی و پروموشن',
      onClick: onNavigate ? () => onNavigate('quantity') : undefined,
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
      tone: targetTone,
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

  const cartonKpiItems = [
    {
      icon: Boxes,
      tone: 'violet',
      label: 'میانگین قلم کالا هر فاکتور',
      value: avgCartonsPerInvoice != null ? fa2(avgCartonsPerInvoice) : '—',
      unit: 'قلم کالا در هر فاکتور',
      onClick: onNavigate ? () => onNavigate('quantity') : undefined,
    },
    {
      icon: Users,
      tone: 'indigo',
      label: 'میانگین قلم کالا هر مشتری',
      value: avgCartonsPerCustomer != null ? fa2(avgCartonsPerCustomer) : '—',
      unit: 'قلم کالا به ازای هر مشتری یکتا',
      onClick: onNavigate ? () => onNavigate('quantity') : undefined,
    },
    {
      icon: Scale,
      tone: 'emerald',
      label: 'میانگین ارزش هر قلم کالا',
      value: avgRialPerCarton != null ? fa(avgRialPerCarton) : '—',
      unit: 'ریال · میانگین هر قلم کالای خالص',
    },
    {
      icon: Gift,
      tone: 'amber',
      label: 'قلم کالای پروموشن / اشانتیون',
      value: promoCartons != null ? fa(Math.round(promoCartons)) : '—',
      unit: 'قلم کالا · اقلام پروموشن دوره',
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

      <HoldingAndAlertsSection
        holding={b?.holding}
        alerts={b?.alerts}
        branchTargets={b?.branch_targets}
        pace={b?.pace}
        onNavigate={onNavigate}
      />

      <section aria-label="آمار فروش تعدادی" className="my-5">
        <div className="flex items-center justify-between gap-2 mb-3 px-1">
          <div className="flex items-center gap-2">
            <Boxes size={18} className="text-[#BF5AF2]" />
            <h2 className={`text-base font-bold ${isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'}`}>آمار فروش تعدادی</h2>
            <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
              isDark ? 'text-[#D8B4FE] bg-[#BF5AF2]/15 border-[#BF5AF2]/30' : 'text-[#9333EA] bg-[#BF5AF2]/10 border-[#BF5AF2]/20'
            }`}>
              تعداد کالا بر مبنای قلم
            </span>
          </div>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('quantity')}
              className={`text-xs font-semibold px-3.5 py-1.5 rounded-full border transition-colors cursor-pointer ${
                isDark
                  ? 'text-[#D8B4FE] bg-white/[0.05] border-white/[0.10] hover:bg-[#BF5AF2]/15'
                  : 'text-[#9333EA] bg-white/75 border-[#BF5AF2]/25 hover:bg-[#BF5AF2]/10'
              }`}
            >
              تحلیل تعدادی کالا ←
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch mb-5">
          <CartonHeroCard
            rows={rows}
            period={month ? monthLabel(month) : 'همه ماه‌ها'}
            o={o}
            growth={cartonGrowth}
            growthLabel={growthLabel}
          />
          <CartonForecastCard pace={pace} />
        </div>

        <KpiGrid12 items={cartonKpiItems} />
      </section>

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

      <div className="glass-surface rounded-3xl p-5 sm:p-6 overflow-hidden w-full transition-colors">
        <div className={`flex items-center justify-between pb-3 mb-3 border-b ${
          isDark ? 'border-white/[0.08]' : 'border-slate-200/60'
        }`}>
          <div>
            <h2 className={`text-base font-bold ${isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'}`}>خلاصهٔ ماهانه</h2>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-[#94A3B8]' : 'text-[#475569]'}`}>برای تمرکز روی یک ماه، ردیف آن را انتخاب کنید</p>
          </div>
          <span className={`text-[11px] font-bold px-3 py-1 rounded-full border ${
            isDark ? 'text-[#60A5FA] bg-[#0A84FF]/15 border-[#0A84FF]/30' : 'text-[#0A84FF] bg-[#0A84FF]/10 border-[#0A84FF]/20'
          }`}>
            تحلیل عملکرد جامع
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
              { label: 'قلم کالا خالص', render: (r) => fa(Math.round(r.sum_qty_net ?? r.sum_qty ?? 0)), value: (r) => r.sum_qty_net ?? r.sum_qty ?? 0 },
              { label: 'فاکتور', render: (r) => fa(r.invoice_count), value: (r) => r.invoice_count },
              { label: 'پروموشن', render: (r) => pct(r.promo_percent), value: (r) => r.promo_percent * 100, unit: '٪' },
            ]}
          />
        </div>
      </div>
    </div>
  )
}
