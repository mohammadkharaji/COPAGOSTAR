import { Suspense } from 'react'
import { lazyWithRetry } from './lib/lazyWithRetry'
import AppShell from './shell/AppShell'
import { DashboardStatsSkeleton } from './components/ModernDashboardPrimitives'

const SalesOverview = lazyWithRetry(() => import('./overview/SalesOverview'))

export {
  NAV,
  WORKSPACES,
  SIDEBAR_WORKSPACES,
  TAB_SHORT_LABEL,
  NAV_MAP,
  getDockTabs,
  ADMIN_NAV,
  MODULAR_PILLARS,
  UTILITY_PILLAR,
  isItemActive,
} from './layout/navConfig'

export { AppShell as ExecShell }

export default function ExecutiveDashboard({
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
  return (
    <Suspense fallback={<div className="w-full max-w-[1600px] mx-auto px-1 sm:px-4 py-4" dir="rtl"><DashboardStatsSkeleton showHero cards={4} rows={2} /></div>}>
      <SalesOverview
        p={p}
        cal={cal}
        month={month}
        setMonth={setMonth}
        dims={dims}
        onFilterChange={onFilterChange}
        filters={filters}
        onReset={onReset}
        onOpenReturns={onOpenReturns}
        onOpenTickets={onOpenTickets}
        onNavigate={onNavigate}
        canFollowUp={canFollowUp}
      />
    </Suspense>
  )
}
