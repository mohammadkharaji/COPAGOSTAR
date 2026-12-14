import { Suspense } from 'react'
import { lazyWithRetry } from './lib/lazyWithRetry'
import AppShell from './shell/AppShell'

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
}) {
  return (
    <Suspense fallback={<div className="banner" dir="rtl" role="status">در حال بارگذاری نمای کلی…</div>}>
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
      />
    </Suspense>
  )
}
