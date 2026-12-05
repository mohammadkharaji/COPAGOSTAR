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
  Move,
  Lock,
  RotateCcw,
} from 'lucide-react'
import { useApi } from '../api'
import { fa, fa2, billions1, monthLabel, monthName } from '../format'
import { useAppearance } from '../AppearanceContext'
import { Table } from '../ui'
import { useOverviewLayout, DraggableCard } from './useOverviewLayout'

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

  const cartonLabels = useMemo(() => cartonKpiItems.map((item) => item.label), [cartonKpiItems])
  const mainLabels = useMemo(() => kpiItems.map((item) => item.label), [kpiItems])

  const {
    layout,
    editMode,
    setEditMode,
    dragState,
    onDragStart,
    onDragOver,
    onDrop,
    onDragEnd,
    resetLayout,
    isCustomized,
  } = useOverviewLayout(cartonLabels, mainLabels)

  const orderedCartonKpis = useMemo(() => {
    const byLabel = new Map(cartonKpiItems.map((item) => [item.label, item]))
    return layout.cartonKpis.map((lbl) => byLabel.get(lbl)).filter(Boolean)
  }, [cartonKpiItems, layout.cartonKpis])

  const orderedMainKpis = useMemo(() => {
    const byLabel = new Map(kpiItems.map((item) => [item.label, item]))
    return layout.mainKpis.map((lbl) => byLabel.get(lbl)).filter(Boolean)
  }, [kpiItems, layout.mainKpis])

  const dragHandlers = { dragState, onDragStart, onDragOver, onDrop, onDragEnd, editMode }

  const layoutActions = (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => setEditMode((v) => !v)}
        aria-pressed={editMode}
        className={`flex items-center gap-1.5 text-xs sm:text-sm font-bold px-3 py-2 rounded-xl transition-all cursor-pointer border ${
          editMode
            ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-400 shadow-[0_0_16px_rgba(16,185,129,0.25)]'
            : isDark
            ? 'bg-[#0F1412] hover:bg-[#151D1A] border-white/[0.08] hover:border-emerald-500/40 text-slate-200'
            : 'bg-white hover:bg-slate-50 border-slate-200/90 text-slate-800 shadow-sm'
        }`}
        title={editMode ? 'قفل کردن چیدمان کارت‌ها' : 'فعال‌سازی جابه‌جایی آزاد کارت‌ها'}
      >
        {editMode ? <Lock size={14} /> : <Move size={14} className={isDark ? 'text-emerald-400' : 'text-emerald-600'} />}
        <span>{editMode ? 'قفل چیدمان' : 'چیدمان شناور'}</span>
      </button>

      {isCustomized && (
        <button
          type="button"
          onClick={resetLayout}
          className={`flex items-center gap-1.5 text-xs font-bold px-2.5 py-2 rounded-xl transition-all cursor-pointer border ${
            isDark
              ? 'border-amber-500/30 text-amber-400 hover:bg-amber-500/10'
              : 'border-amber-200 text-amber-700 hover:bg-amber-50'
          }`}
          title="بازگرداندن چیدمان پیش‌فرض کارت‌ها"
        >
          <RotateCcw size={13} />
          <span className="hidden sm:inline">بازنشانی چیدمان</span>
        </button>
      )}
    </div>
  )

  const heroRowCards = {
    hero_sales: {
      span: 'lg:col-span-8 h-full',
      label: 'فروش خالص',
      node: (
        <HeroSalesCard
          rows={rows}
          period={month ? monthLabel(month) : 'همه ماه‌ها'}
          o={o}
          growth={netGrowth}
          growthLabel={growthLabel}
        />
      ),
    },
    forecast: {
      span: 'lg:col-span-4 h-full',
      label: 'پیش‌بینی پایان ماه',
      node: <ForecastCard pace={pace} />,
    },
  }

  const cartonRowCards = {
    carton_hero: {
      span: 'lg:col-span-8 h-full',
      label: 'فروش تعدادی',
      node: (
        <CartonHeroCard
          rows={rows}
          period={month ? monthLabel(month) : 'همه ماه‌ها'}
          o={o}
          growth={cartonGrowth}
          growthLabel={growthLabel}
        />
      ),
    },
    carton_forecast: {
      span: 'lg:col-span-4 h-full',
      label: 'پیش‌بینی تعدادی',
      node: <CartonForecastCard pace={pace} />,
    },
  }

  const chartsRowCards = {
    monthly_chart: {
      span: 'lg:col-span-8 h-full',
      label: 'روند فروش ماهانه',
      node: <MonthlySalesChart rows={rows} />,
    },
    sales_share: {
      span: 'lg:col-span-4 h-full',
      label: 'سهم از فروش',
      node: <SalesShareCard p={p} />,
    },
  }

  const compareRowCards = {
    month_compare: {
      span: 'lg:col-span-7 h-full',
      label: 'مقایسه با ماه قبل',
      node: (
        <MonthCompareCard
          dims={dims}
          month={month}
          pace={pace}
          months={rows.map((r) => r.year_month)}
        />
      ),
    },
    daily_trend: {
      span: 'lg:col-span-5 h-full',
      label: 'روند فروش روزانه',
      node: <DailyTrendCard days={days} month={month} />,
    },
  }

  const sections = {
    calendar: cal ? (
      <DraggableCard key="calendar" id="calendar" group="sections" label="نوار تقویم" {...dragHandlers}>
        <CalendarStatusBar cal={cal} />
      </DraggableCard>
    ) : null,
    hero_row: (
      <DraggableCard key="hero_row" id="hero_row" group="sections" label="بخش فروش و پیش‌بینی" {...dragHandlers}>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch mb-5">
          {layout.heroRow.map((cardId) => {
            const c = heroRowCards[cardId]
            return c ? (
              <DraggableCard key={cardId} id={cardId} group="heroRow" className={c.span} label={c.label} {...dragHandlers}>
                {c.node}
              </DraggableCard>
            ) : null
          })}
        </div>
      </DraggableCard>
    ),
    branch_pace: (b?.branch_targets?.rows ?? []).some((r) => !r.synthetic) ? (
      <DraggableCard key="branch_pace" id="branch_pace" group="sections" label="انحراف شعب از تارگت" {...dragHandlers}>
        <HoldingAndAlertsSection
          branchTargets={b?.branch_targets}
          onNavigate={onNavigate}
        />
      </DraggableCard>
    ) : null,
    carton_section: (
      <DraggableCard key="carton_section" id="carton_section" group="sections" label="بخش آمار فروش تعدادی" {...dragHandlers}>
        <section aria-label="آمار فروش تعدادی" className="my-5">
          <div className="flex items-center justify-between gap-2 mb-3 px-1">
            <div className="flex items-center gap-2">
              <Boxes size={18} className={isDark ? 'text-violet-400' : 'text-violet-600'} />
              <h2 className={`text-base font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>آمار فروش تعدادی</h2>
              <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                isDark ? 'text-violet-300 bg-violet-500/10 border-violet-500/20' : 'text-violet-700 bg-violet-50 border-violet-200'
              }`}>
                تعداد کالا بر مبنای قلم
              </span>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('quantity')}
                className={`text-xs font-semibold px-3 py-1 rounded-xl border transition-colors ${
                  isDark
                    ? 'text-violet-300 bg-white/[0.04] border-white/[0.08] hover:bg-violet-500/15'
                    : 'text-violet-700 bg-violet-50 border-violet-200 hover:bg-violet-100'
                }`}
              >
                تحلیل تعدادی کالا ←
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch mb-5">
            {layout.cartonRow.map((cardId) => {
              const c = cartonRowCards[cardId]
              return c ? (
                <DraggableCard key={cardId} id={cardId} group="cartonRow" className={c.span} label={c.label} {...dragHandlers}>
                  {c.node}
                </DraggableCard>
              ) : null
            })}
          </div>

          <KpiGrid12 items={orderedCartonKpis} dragGroup="cartonKpis" {...dragHandlers} />
        </section>
      </DraggableCard>
    ),
    kpi_grid: (
      <DraggableCard key="kpi_grid" id="kpi_grid" group="sections" label="کارت‌های شاخص کلیدی" {...dragHandlers}>
        <KpiGrid12 items={orderedMainKpis} dragGroup="mainKpis" {...dragHandlers} />
      </DraggableCard>
    ),
    charts_row: (
      <DraggableCard key="charts_row" id="charts_row" group="sections" label="نمودارهای روند و سهم فروش" {...dragHandlers}>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch mb-5">
          {layout.chartsRow.map((cardId) => {
            const c = chartsRowCards[cardId]
            return c ? (
              <DraggableCard key={cardId} id={cardId} group="chartsRow" className={c.span} label={c.label} {...dragHandlers}>
                {c.node}
              </DraggableCard>
            ) : null
          })}
        </div>
      </DraggableCard>
    ),
    compare_row: (
      <DraggableCard key="compare_row" id="compare_row" group="sections" label="مقایسه ماهانه و روند روزانه" {...dragHandlers}>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch mb-5">
          {layout.compareRow.map((cardId) => {
            const c = compareRowCards[cardId]
            return c ? (
              <DraggableCard key={cardId} id={cardId} group="compareRow" className={c.span} label={c.label} {...dragHandlers}>
                {c.node}
              </DraggableCard>
            ) : null
          })}
        </div>
      </DraggableCard>
    ),
    monthly_table: (
      <DraggableCard key="monthly_table" id="monthly_table" group="sections" label="خلاصه ماهانه" {...dragHandlers}>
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
      </DraggableCard>
    ),
  }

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
        extraActions={layoutActions}
      />

      {layout.sections.map((sectionId) => sections[sectionId] ?? null)}
    </div>
  )
}
