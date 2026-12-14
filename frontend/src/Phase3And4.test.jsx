import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AppearanceProvider } from './AppearanceContext'
import { getDefaultLandingPage, resolveWorkspaceRoute } from './App'
import CohortRfmChurnPanel from './customers/CohortRfmChurnPanel'
import { ExecShell, getDockTabs, SIDEBAR_WORKSPACES, WORKSPACES } from './ExecutiveDashboard'
import HoldingAndAlertsSection from './overview/HoldingAndAlertsSection'
import EgmClubPanel from './club/EgmClubPanel'
import { VisitorProfile } from './VisitorPage'
import BranchRegionPage from './branch/BranchRegionPage'
import * as apiMod from './api'

describe('Phase 3 & 4 Workspaces, Role Landing & Dock', () => {
  it('defines 9 workspaces covering all analytics and club tabs', () => {
    expect(WORKSPACES).toHaveLength(9)
    const allTabs = WORKSPACES.flatMap((w) => w.tabs)
    for (const req of ['overview', 'trend', 'monthly', 'growth', 'invoice', 'target', 'branch', 'supervisor', 'visitor', 'product', 'customer_status', 'customer_metrics', 'returns', 'club_b2b', 'club_visitor', 'admin', 'health']) {
      expect(allTabs).toContain(req)
    }
  })

  it('resolves legacy hashes and workspace aliases according to permissions', () => {
    const can = (t) => ['overview', 'branch', 'supervisor', 'customer_metrics', 'pareto', 'club_b2b', 'profile'].includes(t)
    expect(resolveWorkspaceRoute('trend', can)).toBeNull()
    expect(resolveWorkspaceRoute('organization', can)).toBe('branch')
    expect(resolveWorkspaceRoute('customers', can)).toBe('customer_metrics')
    expect(resolveWorkspaceRoute('pareto-prod', can)).toBe('pareto')
    expect(resolveWorkspaceRoute('pareto-cust', can)).toBe('pareto')
    expect(resolveWorkspaceRoute('club', can)).toBe('club_b2b')
    expect(resolveWorkspaceRoute('branch_brand', can)).toBe('profile')
    expect(resolveWorkspaceRoute('overview', can)).toBe('overview')
  })

  it('picks role-based landing page and mobile dock tabs', () => {
    expect(getDefaultLandingPage(['supervisor', 'target'], false, 'supervisor')).toBe('supervisor')
    expect(getDefaultLandingPage(['vip_customers', 'returns'], false, 'all')).toBe('vip_customers')
    expect(getDefaultLandingPage(['club_visitor', 'inactive'], false, 'all')).toBe('club_visitor')
    expect(getDefaultLandingPage(['club_b2b'], false, 'all')).toBe('club_b2b')

    const visDock = getDockTabs(['club_visitor', 'inactive', 'knowledge_base'], false, 'all')
    expect(visDock.map((t) => t.id)).toEqual(['club_visitor', 'inactive', 'knowledge_base'])

    const supDock = getDockTabs(['supervisor', 'target', 'inactive', 'returns'], false, 'supervisor')
    expect(supDock.map((t) => t.id)).toEqual(['supervisor', 'target', 'inactive', 'returns'])
  })

  it('consolidates 22 sales pages into 8 sidebar workspaces including dedicated inventory entry', () => {
    expect(SIDEBAR_WORKSPACES).toHaveLength(8)
    const inv = SIDEBAR_WORKSPACES.find((w) => w.id === 'inventory_ws')
    expect(inv).toBeDefined()
    expect(inv.tabs).toEqual(['inventory'])
    const allTabs = SIDEBAR_WORKSPACES.flatMap((w) => w.tabs)
    expect(allTabs).toHaveLength(22)
    expect(allTabs).toContain('business_managers')
    expect(allTabs).toContain('inventory')
  })

  it('renders workspace sub-tab bar for multi-tab workspaces and hides it for single-tab workspaces', () => {
    const onNav = vi.fn()
    const { container, rerender } = render(
      <AppearanceProvider>
        <ExecShell
          page="trend"
          onNavigate={onNav}
          core="kg"
          cores={{ kg: 'کوپا گستر', ch: 'زنجیره‌ای' }}
          setCore={() => {}}
          title="روند روزانه"
          allowedPages={['overview', 'trend', 'monthly', 'growth', 'invoice', 'inventory']}
          user="tester"
        >
          <div>content</div>
        </ExecShell>
      </AppearanceProvider>,
    )
    const tablist = container.querySelector('[data-workspace-tabs]')
    expect(tablist).not.toBeNull()
    const monthlyTab = screen.getByRole('tab', { name: 'روند ماهانه' })
    fireEvent.click(monthlyTab)
    expect(onNav).toHaveBeenCalledWith('monthly')

    // Single-tab workspace (inventory) must NOT show a redundant sub-tab bar
    rerender(
      <AppearanceProvider>
        <ExecShell
          page="inventory"
          onNavigate={onNav}
          core="kg"
          cores={{ kg: 'کوپا گستر', ch: 'زنجیره‌ای' }}
          setCore={() => {}}
          title="موجودی انبارها"
          allowedPages={['overview', 'trend', 'monthly', 'growth', 'invoice', 'inventory']}
          user="tester"
        >
          <div>inventory content</div>
        </ExecShell>
      </AppearanceProvider>,
    )
    expect(container.querySelector('[data-workspace-tabs]')).toBeNull()
  })

  it('isolates sidebar pin buttons from full-width nav button styles and toggles pin without navigating', () => {
    localStorage.clear()
    const onNav = vi.fn()
    const { container } = render(
      <AppearanceProvider>
        <ExecShell
          page="inventory"
          onNavigate={onNav}
          core="kg"
          cores={{ kg: 'کوپا گستر', ch: 'زنجیره‌ای' }}
          setCore={() => {}}
          title="موجودی انبارها"
          allowedPages={['overview', 'inventory', 'returns']}
          user="pin_tester"
        >
          <div>inventory content</div>
        </ExecShell>
      </AppearanceProvider>,
    )
    const pinBtn = container.querySelector('[data-pin-btn="inventory"]')
    expect(pinBtn).not.toBeNull()
    expect(pinBtn.className).toContain('exec-nav-pin')
    const itemBtn = pinBtn.previousElementSibling
    expect(itemBtn.className).toContain('exec-nav-item-pinnable')

    fireEvent.click(pinBtn)
    expect(onNav).not.toHaveBeenCalled()
    expect(container.querySelector('[data-pinned-section]')).not.toBeNull()
  })
})

describe('Phase 3 & 4 Analytical & Club UI Components', () => {
  it('renders branch target pace without removed holding or alert center sections', () => {
    render(
      <AppearanceProvider>
        <HoldingAndAlertsSection
          branchTargets={{
            rows: [{ key: 'شعبه تهران', label: 'شعبه تهران', synthetic: false, target_rial: 1_000_000_000, achieved_pct: 0.72, status: 'behind', needed_per_day_rial: 50_000_000 }],
          }}
        />
      </AppearanceProvider>,
    )
    expect(screen.getByText(/انحراف شعب از برنامه تارگت/)).toBeInTheDocument()
    expect(screen.getByText('شعبه تهران')).toBeInTheDocument()
    expect(screen.queryByText(/کوپا گستر \+ چیتا/)).not.toBeInTheDocument()
    expect(screen.queryByText(/مرکز هشدارهای مدیریتی/)).not.toBeInTheDocument()
  })

  it('switches to استاندارد تحقق تا روز tab on branch deviation card', () => {
    render(
      <AppearanceProvider>
        <HoldingAndAlertsSection
          branchTargets={{
            expected_pct: 0.5,
            elapsed_working_days: 12,
            working_days: 24,
            as_of: '1405/08/15',
            rows: [{
              key: 'شعبه تهران',
              label: 'شعبه تهران',
              synthetic: false,
              target_rial: 1_000_000_000,
              actual_rial: 600_000_000,
              expected_rial: 500_000_000,
              gap_rial: 100_000_000,
              achieved_pct: 0.6,
              status: 'ahead',
              needed_per_day_rial: 33_333_333,
            }],
          }}
        />
      </AppearanceProvider>,
    )
    fireEvent.click(screen.getByRole('tab', { name: 'استاندارد تحقق تا روز' }))
    expect(screen.getByText(/استاندارد تحقق تا روز:/)).toBeInTheDocument()
    expect(screen.getByText(/۱۲ از ۲۴ روز کاری/)).toBeInTheDocument()
    expect(screen.getByText(/جلوتر/)).toBeInTheDocument()
  })

  it('passes selected day filter to visitor profile API', () => {
    const spy = vi.spyOn(apiMod, 'useApi').mockReturnValue({
      loading: false,
      error: null,
      data: {
        code: 'V01',
        name: 'ویزیتور نمونه',
        names: ['ویزیتور نمونه'],
        all_branches: ['تهران'],
        sales_rial: 1_000_000_000,
        net_rial: 950_000_000,
        sum_qty: 100,
        share: 0.1,
        rank: 1,
        visitor_count: 10,
        sales_invoices: 5,
        buying_customers: 4,
        total_subscriptions: 25,
        new_subscriptions: 3,
        active_days: 1,
        sales_lines: 10,
        avg_lines_per_invoice: 2,
        return_percent: 0,
        months: [],
        days: [],
        branches: [],
        brands: [],
        grades: [],
        products: [],
        customers: [],
      },
    })
    render(
      <AppearanceProvider>
        <VisitorProfile p={{ core: 'kg', start: '1405/08/01', end: '1405/08/31' }} code="V01" back={vi.fn()} openCustomer={vi.fn()} openReturns={vi.fn()} />
      </AppearanceProvider>,
    )
    expect(screen.getByText('تعداد اشتراک')).toBeInTheDocument()
    expect(screen.getByText('تعداد اشتراک جدید')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'فیلتر روز' }))
    fireEvent.click(screen.getByRole('button', { name: '۰۵' }))
    expect(spy).toHaveBeenLastCalledWith('/visitor/V01', { core: 'kg', start: '1405/08/01', end: '1405/08/31', day: '05' })
    fireEvent.click(screen.getByRole('button', { name: 'فیلتر روز' }))
    fireEvent.click(screen.getByRole('button', { name: '۱۲' }), { shiftKey: true })
    expect(spy).toHaveBeenLastCalledWith('/visitor/V01', { core: 'kg', start: '1405/08/01', end: '1405/08/31', day: '05-12' })
    expect(screen.getByText('از ۰۵ تا ۱۲')).toBeInTheDocument()
    vi.restoreAllMocks()
  })

  it('filters BranchRegionPage lower sections when clicking a branch target card', () => {
    const spy = vi.spyOn(apiMod, 'useApi').mockImplementation((path) => {
      if (path === '/target') {
        return {
          loading: false,
          error: null,
          data: {
            available: true,
            expected_pct: 0.46,
            rows: [{ key: 'شعبه تهران', label: 'شعبه تهران', synthetic: false, achieved_pct: 0.29, status: 'behind', target_rial: 2_230_000_000_000, needed_per_day_rial: 112_600_000_000 }],
          },
        }
      }
      if (path === '/breakdown') {
        return {
          loading: false,
          error: null,
          data: [{ key: 'سرپرست نمونه', sum_rial_vat: 500_000_000, net_rial: 480_000_000, invoice_count: 10, active_customers: 8, promo_percent: 0.02, return_percent: 0 }],
        }
      }
      return { loading: false, error: null, data: [] }
    })
    render(
      <AppearanceProvider>
        <BranchRegionPage p={{ core: 'kg' }} openProfile={vi.fn()} openVisitor={vi.fn()} />
      </AppearanceProvider>,
    )
    fireEvent.click(screen.getByRole('button', { name: /شعبه تهران/ }))
    expect(spy).toHaveBeenCalledWith('/breakdown', expect.objectContaining({ branch: 'شعبه تهران', by: 'supervisor' }))
    expect(screen.getByText(/جدول تفصیلی تحلیل جغرافیایی \(شعبه تهران به تفکیک سرپرست\)/)).toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: /سرپرست نمونه/ })[0])
    expect(spy).toHaveBeenCalledWith('/breakdown', expect.objectContaining({ branch: 'شعبه تهران', supervisor: 'سرپرست نمونه', by: 'visitor' }))
    vi.restoreAllMocks()
  })

  it('renders Cohort retention matrix, RFM segments, and early churn risk table', () => {
    vi.spyOn(apiMod, 'useApi').mockImplementation((path) => {
      if (path === '/analytics/rfm-customers') {
        return {
          loading: false,
          error: null,
          data: {
            available: true,
            segment: 'Champions',
            total: 1,
            items: [{ customer_code: 'C01', customer_name: 'فروشگاه قهرمان', branch: 'تهران', invoices: 12, days_since_last: 2, sales_rial: 9500000 }],
          },
        }
      }
      return { loading: false, error: null, data: null }
    })
    render(
      <AppearanceProvider>
        <CohortRfmChurnPanel
          cohortRetention={[{ cohort_month: '140507', cohort_label: 'مهر ۱۴۰۵', size: 100, periods: [{ offset: 0, buyers: 100, retention_pct: 100 }, { offset: 1, buyers: 45, retention_pct: 45 }] }]}
          rfmSegments={[{ segment: 'Champions', count: 25, pct: 25, sales_rial: 500000 }]}
          earlyChurnRisk={[{ customer_code: 'C99', customer_name: 'فروشگاه البرز', branch: 'تهران', invoices: 4, avg_cycle_days: 10, days_since_last: 25, risk_ratio: 2.5, total_sales_rial: 900000 }]}
        />
      </AppearanceProvider>,
    )
    expect(screen.getByText(/ماتریس ماندگاری کوهورت/)).toBeInTheDocument()
    expect(screen.getAllByText(/فروشگاه البرز/).length).toBeGreaterThanOrEqual(1)
    fireEvent.click(screen.getByRole('button', { name: /قهرمانان/ }))
    expect(screen.getByText(/لیست مشتریان بخش/)).toBeInTheDocument()
    expect(screen.getAllByText('فروشگاه قهرمان').length).toBeGreaterThanOrEqual(1)
    vi.restoreAllMocks()
  })

  it('renders EGM member redemption statuses and active rules transparently', () => {
    vi.spyOn(apiMod, 'useApi').mockReturnValue({
      loading: false,
      error: null,
      data: {
        xp: 120,
        coin: 40,
        tier: { tier_name: 'silver', tier_label: 'نقره‌ای', decay_applied: false },
        tiers: [],
        missions: [],
        rewards: [],
        ledger: [],
        redemptions: [{ id: 1, reward_title: 'بن کالا', coin_spent: 20, status: 'pending', created_at: '2026-12-01' }],
        active_rules: [{ id: 1, name: 'امتیاز خرید', event_type: 'purchase_rial', xp_delta: 10, coin_delta: 5, multiplier: 1 }],
      },
    })
    render(
      <AppearanceProvider>
        <EgmClubPanel kind="b2b" />
      </AppearanceProvider>,
    )
    expect(screen.getByText('پیگیری درخواست‌های دریافت جایزه')).toBeInTheDocument()
    expect(screen.getByText('در انتظار تایید')).toBeInTheDocument()
    expect(screen.getByText('قوانین شفاف کسب امتیاز و سکه')).toBeInTheDocument()
    vi.restoreAllMocks()
  })
})
