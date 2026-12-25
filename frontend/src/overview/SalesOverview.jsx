import { useMemo, useState } from 'react'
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
  ChevronDown,
  Sparkles,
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
  KpiCard,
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
  KpiCard,
} from './OverviewKPICards'
import { MonthlySalesChart, SalesShareCard, MonthCompareCard, DailyTrendCard } from './OverviewCharts'
import HoldingAndAlertsSection from './HoldingAndAlertsSection'
import ExecutivePriorities from './ExecutivePriorities'
import SalesDrivers from './SalesDrivers'
import { ExecutiveSnapshotButton } from '../components/Phase2SpatialBI'
import { FocusLensModal, FocusLensTrigger } from '../components/CardFocusLens'
import { SupplyFlowStream, TemporalHeatPulseCalendar, TimeTravelCurtain } from '../components/RedesignObservatory'
import LiveTelemetryDrawer, { LiveTelemetryButton } from '../shell/LiveTelemetryDrawer'
import {
  DashboardStatsSkeleton,
  InlineSparkline,
  NumberFlowValue,
  SegmentedMeter,
} from '../components/ModernDashboardPrimitives'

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
  canFollowUp = false,
}) {
  const { isDark } = useAppearance()
  const { month: _m, start: _s, end: _e, ...activeDims } = p

  // Consolidated single-roundtrip overview bundle
  const bundleParams = {
    ...activeDims,
    ...(month ? { month } : {}),
    ...(p.start ? { start: p.start } : {}),
    ...(p.end ? { end: p.end } : {}),
  }
  const bundle = useApi('/overview/bundle', bundleParams)
  const bundleCurrent = bundle.key === '/overview/bundle' + JSON.stringify(bundleParams)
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
  const grossGrowth = (month ? selectedPeriod : lastPeriod)?.compare?.growth?.sum_rial_vat
    ?? (month ? selectedPeriod : lastPeriod)?.compare?.growth?.net_rial
  const cartonGrowth = (month ? selectedPeriod : lastPeriod)?.compare?.growth?.sum_qty_net
  const growthLabel = (month ? selectedPeriod : lastPeriod)?.label

  // Target achievement
  const targetAchieved = target.data?.summary?.achieved_pct ?? null
  const targetTotal = target.data?.summary?.target_rial ?? null
  const targetStatus = target.data?.summary?.status ?? null
  const targetTone = targetStatus === 'on_track' ? 'emerald' : targetStatus === 'watch' ? 'amber' : 'red'

  // AOV, ARPU & Carton KPIs (server-computed source of truth, with client fallback for legacy mocks)
  const netCartons = o?.sum_qty_net ?? null
  const aov = o?.aov_rial ?? ((o && o.invoice_count) ? Math.round(o.net_rial / o.invoice_count) : null)
  const arpu = o?.arpu_rial ?? ((o && o.active_customers) ? Math.round(o.net_rial / o.active_customers) : null)
  const avgCartonsPerInvoice = o?.avg_cartons_per_invoice ?? ((o && o.invoice_count && netCartons != null) ? (netCartons / o.invoice_count) : null)
  const avgCartonsPerCustomer = o?.avg_cartons_per_customer ?? ((o && o.active_customers && netCartons != null) ? (netCartons / o.active_customers) : null)
  const avgRialPerCarton = o?.avg_unit_rial ?? ((o && netCartons > 0 && o.net_rial != null) ? Math.round(o.net_rial / netCartons) : null)
  const promoCartons = o?.promo_qty ?? null

  const toggle = (ym) => setMonth(ym === month ? '' : ym)

  // Monthly sparkline series for inset KPI cards
  const sparkSeries = useMemo(() => {
    if (!rows || rows.length < 2) return {}
    return {
      qty: rows.map((r) => Number(r.sum_qty ?? 0)),
      qtyNet: rows.map((r) => Number(r.sum_qty_net ?? r.sum_qty ?? 0)),
      invoices: rows.map((r) => Number(r.invoice_count ?? 0)),
      aov: rows.map((r) => (r.invoice_count ? Number(r.net_rial ?? 0) / r.invoice_count : 0)),
      netRial: rows.map((r) => Number(r.net_rial ?? 0)),
    }
  }, [rows])

  // 12 Real KPI Cards
  const kpiItems = [
    {
      icon: UserCheck,
      tone: 'indigo',
      label: 'میانگین خرید هر مشتری',
      value: arpu ? fa(arpu) : '—',
      numericValue: arpu ?? null,
      unit: 'ریال · میانگین هر مشتری یکتا',
    },
    {
      icon: Boxes,
      tone: 'violet',
      label: 'فروش کل تعدادی',
      value: o ? fa(Math.round(o.sum_qty)) : '—',
      numericValue: o?.sum_qty != null ? Math.round(o.sum_qty) : null,
      sparkline: sparkSeries.qty,
      unit: 'قلم کالا · شامل فروش و پروموشن',
      onClick: onNavigate ? () => onNavigate('quantity') : undefined,
    },
    {
      icon: PackageSearch,
      tone: 'violet',
      label: 'فروش خالص تعدادی',
      value: o ? fa(Math.round(o.sum_qty_net)) : '—',
      numericValue: o?.sum_qty_net != null ? Math.round(o.sum_qty_net) : null,
      sparkline: sparkSeries.qtyNet,
      unit: 'قلم کالا · منهای مرجوعی و پروموشن',
      onClick: onNavigate ? () => onNavigate('quantity') : undefined,
    },
    {
      icon: FileText,
      tone: 'amber',
      label: 'تعداد فاکتور',
      value: o ? fa(o.invoice_count) : '—',
      numericValue: o?.invoice_count ?? null,
      sparkline: sparkSeries.invoices,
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
      numericValue: invoiceLines.data?.avg_lines_per_invoice ?? null,
      format: fa2,
      round: false,
      unit: 'سطر در هر فاکتور',
    },
    {
      icon: Users,
      tone: 'pink',
      label: 'مشتری فعال',
      value: o ? fa(o.active_customers) : '—',
      numericValue: o?.active_customers ?? null,
      unit: 'مشتری یکتا',
    },
    {
      icon: Receipt,
      tone: 'emerald',
      label: 'میانگین مبلغ فاکتور',
      value: aov ? fa(aov) : '—',
      numericValue: aov ?? null,
      sparkline: sparkSeries.aov,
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

  const defaultOrder = useMemo(() => [
    'calendar',
    'hero_sales',
    'forecast',
    'branch_pace',
    'carton_banner',
    'carton_hero',
    'carton_forecast',
    ...cartonKpiItems.map((item) => `cartonKpi:${item.label}`),
    ...kpiItems.map((item) => `mainKpi:${item.label}`),
    'monthly_chart',
    'sales_share',
    'month_compare',
    'daily_trend',
    'monthly_table',
  ], [cartonKpiItems, kpiItems])

  const {
    order,
    sizes,
    editMode,
    setEditMode,
    dragState,
    onDragStart,
    onDragOver,
    onDrop,
    onDragEnd,
    onResizeCard,
    resetLayout,
    isCustomized,
  } = useOverviewLayout(defaultOrder)

  const [compactMode, setCompactMode] = useState(false)
  const [telemetryOpen, setTelemetryOpen] = useState(false)
  const [observatoryOpen, setObservatoryOpen] = useState(false)
  const dragHandlers = { dragState, onDragStart, onDragOver, onDrop, onDragEnd, onResize: onResizeCard, editMode }

  const layoutActions = (
    <>
      <button
        type="button"
        onClick={() => setCompactMode((v) => !v)}
        aria-pressed={compactMode}
        className={`sr-pressable h-10 inline-flex items-center gap-1.5 text-xs font-bold px-3.5 rounded-xl transition-colors cursor-pointer border whitespace-nowrap ${
          compactMode
            ? 'bg-sky-500/15 border-sky-500/35 text-sky-400'
            : isDark
            ? 'bg-[var(--sr-bg-surface)] hover:bg-[var(--sr-bg-surface-2)] border-[var(--sr-border-subtle)] text-slate-200'
            : 'bg-white hover:bg-slate-50 border-slate-200/90 text-slate-800 shadow-xs'
        }`}
      >
        <span>{compactMode ? 'نمایش همه شاخص‌ها' : 'نمای فشرده ۵ثانیه‌ای'}</span>
      </button>
      <button
        type="button"
        onClick={() => setEditMode((v) => !v)}
        aria-pressed={editMode}
        className={`sr-pressable h-10 inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold px-3.5 rounded-xl transition-colors cursor-pointer border whitespace-nowrap ${
          editMode
            ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
            : isDark
            ? 'bg-[var(--sr-bg-surface)] hover:bg-[var(--sr-bg-surface-2)] border-[var(--sr-border-subtle)] text-slate-200'
            : 'bg-white hover:bg-slate-50 border-slate-200/90 text-slate-800 shadow-xs'
        }`}
        title={editMode ? 'قفل کردن چیدمان کارت‌ها' : 'فعال‌سازی جابه‌جایی آزاد کارت‌ها'}
      >
        {editMode ? <Lock size={14} /> : <Move size={14} className={isDark ? 'text-emerald-400' : 'text-emerald-600'} />}
        <span>{editMode ? 'قفل چیدمان' : 'چیدمان شناور'}</span>
      </button>

      <button
        type="button"
        onClick={resetLayout}
        disabled={!isCustomized}
        className={`sr-pressable h-10 inline-flex items-center gap-1.5 text-xs font-bold px-3 rounded-xl transition-colors border whitespace-nowrap ${
          isCustomized
            ? isDark
              ? 'cursor-pointer border-amber-500/40 text-amber-300 bg-amber-500/10 hover:bg-amber-500/20'
              : 'cursor-pointer border-amber-300 text-amber-800 bg-amber-50 hover:bg-amber-100'
            : isDark
            ? 'cursor-default border-white/[0.06] text-slate-500 bg-white/[0.02] opacity-60'
            : 'cursor-default border-slate-200/70 text-slate-400 bg-slate-50 opacity-70'
        }`}
        title="بازگرداندن چیدمان کارت‌ها به حالت اول"
      >
        <RotateCcw size={13} />
        <span>ریست چیدمان</span>
      </button>
    </>
  )

  const cardRegistry = useMemo(() => {
    const map = {
      calendar: cal ? {
        defaultCols: 12,
        span: '',
        label: 'نوار تقویم',
        node: <CalendarStatusBar cal={cal} />,
      } : null,
      hero_sales: {
        defaultCols: 8,
        span: 'h-full',
        label: 'فروش ناخالص',
        node: (
          <HeroSalesCard
            rows={rows}
            period={month ? monthLabel(month) : 'همه ماه‌ها'}
            o={o}
            growth={grossGrowth}
            growthLabel={growthLabel}
          />
        ),
      },
      forecast: {
        defaultCols: 4,
        span: 'h-full',
        label: 'پیش‌بینی پایان ماه',
        node: <ForecastCard pace={pace} />,
      },
      branch_pace: ((b?.branch_targets?.rows ?? []).some((r) => !r.synthetic) || (b?.alerts?.alerts?.length ?? 0) > 0) ? {
        defaultCols: 12,
        span: '',
        label: 'انحراف شعب از تارگت',
        node: (
          <HoldingAndAlertsSection
            branchTargets={b?.branch_targets}
            alerts={b?.alerts}
            onNavigate={onNavigate}
          />
        ),
      } : null,
      carton_banner: {
        defaultCols: 12,
        span: '',
        label: 'عنوان آمار فروش تعدادی',
        node: (
          <div className={`flex items-center justify-between gap-2 px-3 py-2 pl-10 rounded-2xl border ${
            isDark ? 'bg-[var(--sr-bg-surface)]/70 border-white/[0.06]' : 'bg-white/80 border-slate-200/80'
          }`}>
            <div className="flex items-center gap-2">
              <Boxes size={18} className={isDark ? 'text-violet-400' : 'text-violet-600'} />
              <h2 className={`text-base font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>آمار فروش تعدادی</h2>
              <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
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
        ),
      },
      carton_hero: {
        defaultCols: 8,
        span: 'h-full',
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
        defaultCols: 4,
        span: 'h-full',
        label: 'پیش‌بینی تعدادی',
        node: <CartonForecastCard pace={pace} />,
      },
      monthly_chart: {
        defaultCols: 8,
        span: 'h-full',
        label: 'روند فروش ماهانه',
        node: <MonthlySalesChart rows={rows} core={p?.core || 'kg'} />,
      },
      sales_share: {
        defaultCols: 4,
        span: 'h-full',
        label: 'سهم از فروش',
        node: <SalesShareCard p={p} />,
      },
      month_compare: {
        defaultCols: 7,
        span: 'h-full',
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
        defaultCols: 5,
        span: 'h-full',
        label: 'روند فروش روزانه',
        node: <DailyTrendCard days={days} month={month} core={p?.core || 'kg'} />,
      },
      monthly_table: {
        defaultCols: 12,
        span: '',
        label: 'خلاصه ماهانه',
        node: <MonthlySummaryTableCard rows={rows} month={month} toggle={toggle} isDark={isDark} />,
      },
    }

    cartonKpiItems.forEach((m, idx) => {
      map[`cartonKpi:${m.label}`] = {
        defaultCols: 3,
        span: 'h-full rounded-2xl sm:rounded-3xl',
        label: m.label,
        node: <KpiCard m={m} idx={idx} />,
      }
    })

    kpiItems.forEach((m, idx) => {
      map[`mainKpi:${m.label}`] = {
        defaultCols: 3,
        span: 'h-full rounded-2xl sm:rounded-3xl',
        label: m.label,
        node: <KpiCard m={m} idx={idx} />,
      }
    })

    return map
  }, [
    cal, rows, month, o, grossGrowth, growthLabel, pace, b, onNavigate, isDark,
    cartonGrowth, p, dims, days, cartonKpiItems, kpiItems, toggle,
  ])

  return (
    <div className="w-full max-w-[1600px] mx-auto px-1 sm:px-4 py-2 transition-colors">
      <OverviewHeader
        title="نمای کلی فروش"
        subtitle={contextualSubtitle}
        branch={dims.branch}
        branches={filters.branch ?? []}
        onBranchChange={(br) => onFilterChange?.('branch', br)}
        month={month}
        setMonth={setMonth}
        months={filters.month ?? []}
        dims={dims}
        filters={filters}
        onFilterChange={onFilterChange}
        onReset={onReset}
        extraActions={
          <div data-tour="overview-actions" className="flex items-center gap-2 flex-wrap">
            <LiveTelemetryButton
              core={p?.core || 'kg'}
              open={telemetryOpen}
              onClick={() => setTelemetryOpen((v) => !v)}
            />
            <ExecutiveSnapshotButton
              title="نمای کلی فروش"
              subtitle={contextualSubtitle}
              metrics={[
                { label: 'فروش ناخالص', value: o?.sum_rial_vat != null ? `${billions1(o.sum_rial_vat)} م.ر` : '—' },
                { label: 'فروش خالص', value: o?.net_rial != null ? `${billions1(o.net_rial)} م.ر` : '—' },
                { label: 'تحقق تارگت', value: targetAchieved != null ? pct(targetAchieved) : '—' },
                { label: 'مشتری فعال', value: o?.customers != null ? fa(o.customers) : '—' },
              ]}
            />
            {layoutActions}
          </div>
        }
        core={p?.core}
      />

      <LiveTelemetryDrawer
        open={telemetryOpen}
        onClose={() => setTelemetryOpen(false)}
        core={p?.core || 'kg'}
        cal={cal}
        overview={o}
        pace={pace.data}
        target={target.data}
        returnsTotal={retTotal}
        onNavigate={onNavigate}
      />

      {!bundle.loading && bundleCurrent && <ExecutivePriorities targets={b?.branch_targets} core={p?.core} dims={dims} canFollowUp={canFollowUp} branchOptions={filters.branch ?? []} onFilterChange={onFilterChange} onNavigate={onNavigate} />}
      {!month && (p.start || p.end) ? (
        <p role="status" className="sr-surface-card rounded-2xl p-4 mb-4 text-sm text-[var(--sr-text-secondary)]">
          تحلیل تغییر فروش به انتخاب ماه نیاز دارد و در بازهٔ سفارشی نمایش داده نمی‌شود.
        </p>
      ) : (
        <SalesDrivers key={JSON.stringify([activeDims, month])} params={{ ...activeDims, ...(month ? { month } : {}) }} />
      )}

      {/* 5-Second Executive Pulse Strip + Target Pace Rail */}
      {bundle.loading && !o ? (
        <div className="my-4">
          <DashboardStatsSkeleton showHero cards={4} rows={3} />
        </div>
      ) : (() => {
        const pacePct = targetAchieved ?? target.data?.summary?.achieved_pct ?? null
        const expPct = target.data?.expected_pct ?? target.data?.summary?.expected_pct ?? null
        const returnPct = retTotal?.return_percent ?? o?.return_percent ?? null
        return (
          <section
            aria-label="خلاصه اجرایی ۵ ثانیه‌ای"
            data-tour="overview-hero"
            className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4"
          >
            <div className={`rounded-2xl border p-3.5 relative overflow-hidden ${
              isDark ? 'bg-[var(--sr-bg-surface)] border-white/[0.08]' : 'bg-white border-slate-200/90 shadow-xs'
            }`}>
              <div className={`absolute top-0 inset-x-4 h-[2px] ${p?.core === 'ch' ? 'bg-sky-500/70' : 'bg-emerald-500/70'}`} aria-hidden="true" />
              <span className={`text-xs font-semibold block ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>فروش خالص دوره</span>
              <b className={`text-sm sm:text-base font-extrabold tabular-nums mt-1 block ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                {o?.net_rial != null ? (
                  <>
                    <NumberFlowValue value={o.net_rial} format={billions1} round={false} /> میلیارد ریال
                  </>
                ) : '—'}
              </b>
            </div>
            <div className={`rounded-2xl border p-3.5 relative overflow-hidden ${
              isDark ? 'bg-[var(--sr-bg-surface)] border-white/[0.08]' : 'bg-white border-slate-200/90 shadow-xs'
            }`}>
              <div className="absolute top-0 inset-x-4 h-[2px] bg-amber-500/70" aria-hidden="true" />
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-semibold block ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>نبض تحقق تارگت (Pace Rail)</span>
                {expPct != null && (
                  <span className={`text-xs tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    انتظار: {pct(expPct)}
                  </span>
                )}
              </div>
              <div className="mt-2">
                <SegmentedMeter
                  value={pacePct}
                  expected={expPct ?? 1}
                  segments={12}
                  isDark={isDark}
                  compact={false}
                  title={pacePct != null ? `تحقق: ${pct(pacePct)} · انتظار: ${pct(expPct)}` : 'تحقق تارگت'}
                />
              </div>
            </div>
            <div className={`rounded-2xl border p-3.5 relative overflow-hidden ${
              isDark ? 'bg-[var(--sr-bg-surface)] border-white/[0.08]' : 'bg-white border-slate-200/90 shadow-xs'
            }`}>
              <div className="absolute top-0 inset-x-4 h-[2px] bg-violet-500/70" aria-hidden="true" />
              <span className={`text-xs font-semibold block ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>حجم خالص (کارتن)</span>
              <b className={`text-sm sm:text-base font-extrabold tabular-nums mt-1 block ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                {o?.sum_qty_net != null || o?.sum_qty != null ? (
                  <NumberFlowValue value={Math.round(o?.sum_qty_net ?? o?.sum_qty)} />
                ) : '—'}
              </b>
            </div>
            <div className={`rounded-2xl border p-3.5 relative overflow-hidden ${
              isDark ? 'bg-[var(--sr-bg-surface)] border-white/[0.08]' : 'bg-white border-slate-200/90 shadow-xs'
            }`}>
              <div className="absolute top-0 inset-x-4 h-[2px] bg-cyan-500/70" aria-hidden="true" />
              <span className={`text-xs font-semibold block ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>سلامت فروش (پروموشن / برگشتی)</span>
              <b className={`text-sm sm:text-base font-extrabold tabular-nums mt-1 block ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                {pct(o?.promo_percent ?? null)} / {pct(returnPct)}
              </b>
            </div>
          </section>
        )
      })()}

      <div data-tour="overview-grid" className="grid grid-cols-2 md:grid-cols-6 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
        {order.map((cardId) => {
          if (compactMode && (cardId.startsWith('mainKpi:') || cardId.startsWith('cartonKpi:'))) {
            return null
          }
          const item = cardRegistry[cardId]
          if (!item) return null
          return (
            <DraggableCard
              key={cardId}
              id={cardId}
              defaultCols={item.defaultCols}
              customSize={sizes[cardId]}
              className={item.span}
              label={item.label}
              {...dragHandlers}
            >
              {item.node}
            </DraggableCard>
          )
        })}
      </div>

      {/* Collapsible Deep Visual Insights (Observatory) */}
      <section data-tour="overview-observatory" className="mt-5">
        <button
          type="button"
          onClick={() => setObservatoryOpen((v) => !v)}
          aria-expanded={observatoryOpen}
          className={`sr-pressable sr-focus-ring w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-xs font-bold cursor-pointer transition-colors ${
            isDark
              ? 'bg-[var(--sr-bg-surface)] border-white/[0.08] text-slate-200 hover:bg-[var(--sr-bg-surface-2)]'
              : 'bg-white border-slate-200/90 text-slate-800 hover:bg-slate-50 shadow-xs'
          }`}
        >
          <span className="flex items-center gap-2">
            <Sparkles size={15} className={isDark ? 'text-emerald-400' : 'text-emerald-700'} />
            <span>تحلیل بصری عمیق (Observatory) — پرده مقایسه ماهانه، جریان تبدیل فروش و ماتریس حرارتی شمسی</span>
          </span>
          <ChevronDown size={16} className={`transition-transform duration-200 ${observatoryOpen ? 'rotate-180' : ''}`} />
        </button>

        {observatoryOpen && (
          <div className="space-y-5 mt-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
              {rows.length >= 2 && (() => {
                const prev = rows[rows.length - 2]
                const curr = rows[rows.length - 1]
                return (
                  <TimeTravelCurtain
                    prevLabel={monthLabel(prev.year_month)}
                    currLabel={monthLabel(curr.year_month)}
                    prevRial={prev.sum_rial_vat ?? prev.net_rial ?? 0}
                    currRial={curr.sum_rial_vat ?? curr.net_rial ?? 0}
                    prevQty={prev.sum_qty_net ?? prev.sum_qty ?? 0}
                    currQty={curr.sum_qty_net ?? curr.sum_qty ?? 0}
                  />
                )
              })()}
              <SupplyFlowStream overview={o} returnsTotal={retTotal} />
            </div>

            {days.length > 0 && (
              <div>
                <TemporalHeatPulseCalendar days={days} />
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  )
}

function MonthlySummaryTableCard({ rows, month, toggle, isDark }) {
  const [lensOpen, setLensOpen] = useState(false)

  const rowTrendMap = useMemo(() => {
    const m = new Map()
    rows.forEach((r, idx) => {
      const start = Math.max(0, idx - 3)
      const slice = rows.slice(start, idx + 1).map((x) => Number(x.net_rial ?? x.sum_rial_vat ?? 0))
      m.set(r.year_month, slice)
    })
    return m
  }, [rows])

  const columns = [
    { label: 'ماه', render: (r) => monthName(r.year_month), value: (r) => r.year_month },
    { label: 'فروش ناخالص', render: (r) => fa(r.sum_rial_vat), value: (r) => r.sum_rial_vat },
    { label: 'ریال خالص', render: (r) => fa(r.net_rial), value: (r) => r.net_rial },
    {
      label: 'روند',
      render: (r) => {
        const series = rowTrendMap.get(r.year_month) || []
        return <InlineSparkline data={series} title={`روند فروش تا ${monthName(r.year_month)}`} />
      },
      value: (r) => r.net_rial,
    },
    { label: 'قلم کالا خالص', render: (r) => fa(Math.round(r.sum_qty_net ?? r.sum_qty ?? 0)), value: (r) => r.sum_qty_net ?? r.sum_qty ?? 0 },
    { label: 'فاکتور', render: (r) => fa(r.invoice_count), value: (r) => r.invoice_count },
    { label: 'پروموشن', render: (r) => pct(r.promo_percent), value: (r) => r.promo_percent * 100, unit: '٪' },
  ]

  return (
    <>
      <div className={`h-full rounded-[24px] p-5 sm:p-6 overflow-hidden w-full transition-colors border ${
        isDark
          ? 'bg-[var(--sr-bg-surface)] border-white/[0.06] shadow-[0_8px_30px_rgba(0,0,0,0.35)] text-slate-100'
          : 'bg-white border-slate-200/90 shadow-[0_4px_24px_rgba(15,23,42,0.05)] text-slate-900'
      }`}>
        <div className={`flex items-center justify-between gap-2 flex-wrap pb-3 mb-3 pl-9 border-b ${
          isDark ? 'border-white/[0.06]' : 'border-slate-100'
        }`}>
          <div>
            <h2 className={`text-base font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>خلاصهٔ ماهانه</h2>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>برای تمرکز روی یک ماه، ردیف آن را انتخاب کنید</p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
              isDark ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' : 'text-emerald-800 bg-emerald-50 border-emerald-200'
            }`}>
              تحلیل عملکرد جامع
            </span>
            <FocusLensTrigger onClick={() => setLensOpen(true)} />
          </div>
        </div>

        <div className="w-full overflow-x-auto -mx-2 px-2">
          <Table
            name="خلاصه-ماهانه"
            rows={rows}
            onRow={(r) => toggle(r.year_month)}
            highlight={(r) => month === r.year_month}
            columns={columns}
          />
        </div>
      </div>

      <FocusLensModal
        open={lensOpen}
        onClose={() => setLensOpen(false)}
        title="خلاصهٔ ماهانه"
        subtitle="برای تمرکز روی یک ماه، ردیف آن را انتخاب کنید"
        badge="تحلیل عملکرد جامع"
      >
        <div className="w-full overflow-x-auto">
          <Table
            name="خلاصه-ماهانه-تمام-صفحه"
            rows={rows}
            onRow={(r) => {
              toggle(r.year_month)
              setLensOpen(false)
            }}
            highlight={(r) => month === r.year_month}
            columns={columns}
          />
        </div>
      </FocusLensModal>
    </>
  )
}
