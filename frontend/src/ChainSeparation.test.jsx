import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppearanceProvider } from './AppearanceContext'
import { pagesForCore, dimsForCore } from './App'
import DynamicIslandHeader from './DynamicIslandHeader'
import { ExecShell } from './ExecutiveDashboard'
import { HealthPage } from './HealthPage'
import { OverviewHeader } from './overview/OverviewHeader'
import BranchRegionPage from './branch/BranchRegionPage'
import * as apiMod from './api'

const KG_TITLE = 'سلامت تجمیع ۳ پروسیجر BI'
const CH_TITLE = 'سلامت تجمیع BI زنجیره‌ای'
const CORES = { kg: 'کوپا گستر', ch: 'زنجیره‌ای' }
const ALL_PAGES = ['overview', 'branch', 'supervisor', 'visitor', 'profile', 'customer', 'club_b2b', 'club_visitor', 'health']

afterEach(() => vi.restoreAllMocks())

const mockApi = () => vi.spyOn(apiMod, 'useApi').mockReturnValue({ loading: false, error: null, data: null })

function renderHeader(core, onRefresh = vi.fn()) {
  const spy = mockApi()
  render(
    <AppearanceProvider>
      <DynamicIslandHeader core={core} cores={CORES} setCore={vi.fn()} lastDataDate="1405/09/10" syncState="ok" onRefresh={onRefresh} canSync />
    </AppearanceProvider>,
  )
  fireEvent.click(screen.getByLabelText('باز کردن دیده‌بان'))
  return spy
}

describe('BI health card per core', () => {
  it.each(['kg', 'ch'])('keeps the failed %s sync visible despite older data', (core) => {
    mockApi()
    render(
      <AppearanceProvider>
        <DynamicIslandHeader core={core} cores={CORES} setCore={vi.fn()} lastDataDate="1405/09/10" syncState="failed" syncMessage="private details" />
      </AppearanceProvider>,
    )
    expect(screen.getByText('همگام‌سازی ناموفق')).toBeTruthy()
    expect(screen.queryByText('private details')).toBeNull()
    fireEvent.click(screen.getByLabelText('باز کردن دیده‌بان'))
    expect(screen.getByText(/آخرین داده/)).toBeTruthy()
  })
  it('shows only the kg card for the kg core', () => {
    renderHeader('kg')
    expect(screen.getByText(KG_TITLE)).toBeInTheDocument()
    expect(screen.queryByText(CH_TITLE)).not.toBeInTheDocument()
    expect(screen.getByText('همگام‌سازی فوری از سرور BI')).toBeInTheDocument()
  })

  it('shows only the chain card for the ch core and never asks club or visitor endpoints', () => {
    const onRefresh = vi.fn()
    const spy = renderHeader('ch', onRefresh)
    expect(screen.getByText(CH_TITLE)).toBeInTheDocument()
    expect(screen.queryByText(KG_TITLE)).not.toBeInTheDocument()
    expect(screen.queryByText('باشگاه مشتریان B2B')).not.toBeInTheDocument()
    expect(screen.getByText('خلاصه گزارش سلامت داده زنجیره‌ای')).toBeInTheDocument()
    fireEvent.click(screen.getByText('همگام‌سازی فوری از سرور BI زنجیره‌ای'))
    expect(onRefresh).toHaveBeenCalled()
    const enabledPaths = spy.mock.calls.filter(([, , enabled]) => enabled !== false).map(([path]) => path)
    expect(enabledPaths).not.toContain('/visitors')
    expect(enabledPaths).not.toContain('/club/b2b/plans')
    expect(enabledPaths).toContain('/data-health')
  })

  it('shows chain data health summary numbers and hides B2B club even when switching from kg to ch', () => {
    vi.spyOn(apiMod, 'useApi').mockImplementation((path, params, enabled) => {
      if (enabled === false) return { loading: false, error: null, data: null }
      if (path === '/club/b2b/plans') return { loading: false, error: null, data: { plans: [{ id: 1, name: 'طرح آذر', tier_points: [200, 500, 1000] }] } }
      if (path === '/club/b2b/points') return { loading: false, error: null, data: [{ points: 1200 }, { points: 300 }] }
      if (path === '/data-health' && params?.core === 'ch') {
        return {
          loading: false,
          error: null,
          data: { rows: 527480, null_customer_code: 0, null_invoice_date: 0, negative_rows_non_return: 0, bi_core: { invoices: 1234 } },
        }
      }
      return { loading: false, error: null, data: {} }
    })

    const { rerender } = render(
      <AppearanceProvider>
        <DynamicIslandHeader core="kg" cores={CORES} setCore={vi.fn()} lastDataDate="1405/09/16" syncState="ok" onRefresh={vi.fn()} canSync />
      </AppearanceProvider>,
    )
    fireEvent.click(screen.getByLabelText('باز کردن دیده‌بان'))
    expect(screen.getByText('باشگاه مشتریان B2B')).toBeInTheDocument()

    rerender(
      <AppearanceProvider>
        <DynamicIslandHeader core="ch" cores={CORES} setCore={vi.fn()} lastDataDate="1405/09/16" syncState="ok" onRefresh={vi.fn()} canSync />
      </AppearanceProvider>,
    )
    expect(screen.queryByText('باشگاه مشتریان B2B')).not.toBeInTheDocument()
    expect(screen.getByText('خلاصه گزارش سلامت داده زنجیره‌ای')).toBeInTheDocument()
    expect(screen.getByText('۵۲۷٬۴۸۰')).toBeInTheDocument()
    expect(screen.getByText('سالم')).toBeInTheDocument()
  })
})

describe('chain separation in navigation and filters', () => {
  it('drops club and visitor pages for ch and keeps them for kg', () => {
    expect(pagesForCore(ALL_PAGES, 'ch')).not.toEqual(expect.arrayContaining(['club_b2b']))
    expect(pagesForCore(ALL_PAGES, 'ch')).not.toContain('club_visitor')
    expect(pagesForCore(ALL_PAGES, 'ch')).not.toContain('visitor')
    expect(pagesForCore(ALL_PAGES, 'ch')).toContain('overview')
    expect(pagesForCore(ALL_PAGES, 'kg')).toEqual(ALL_PAGES)
  })

  it('never carries personnel hierarchy dims into ch', () => {
    const dims = { branch: 'تهران', regional_manager: 'الف', manager: 'ب', visitor: 'V1' }
    expect(dimsForCore(dims, 'ch')).toEqual({ branch: 'تهران' })
    expect(dimsForCore(dims, 'kg')).toBe(dims)
  })

  const renderShell = (core, page = 'branch') => {
    mockApi()
    render(
      <AppearanceProvider>
        <ExecShell page={page} onNavigate={vi.fn()} core={core} cores={CORES} setCore={vi.fn()} allowedPages={pagesForCore(ALL_PAGES, core)} isAdmin>
          <div />
        </ExecShell>
      </AppearanceProvider>,
    )
  }

  it('hides the club tab and the visitor tab in the sidebar for ch', () => {
    renderShell('ch', 'branch')
    expect(screen.queryByText('باشگاه‌ها')).not.toBeInTheDocument()
    expect(screen.getAllByText('شعب و مناطق').length).toBeGreaterThan(0)
    expect(screen.queryByText('پروفایل ویزیتور')).not.toBeInTheDocument()
  })

  it('still shows the club tab and the visitor tab for kg', () => {
    renderShell('kg', 'branch')
    expect(screen.getAllByText('باشگاه‌ها').length).toBeGreaterThan(0)
    expect(screen.getAllByText('پروفایل ویزیتور').length).toBeGreaterThan(0)
  })

  it('hides regional manager and manager filters for ch', () => {
    render(<AppearanceProvider><OverviewHeader core="ch" filters={{}} dims={{}} /></AppearanceProvider>)
    fireEvent.click(screen.getByRole('button', { name: /فیلتر/ }))
    expect(screen.queryByText('مدیر ناحیه')).not.toBeInTheDocument()
    expect(screen.queryByText('مدیر شعبه')).not.toBeInTheDocument()
    expect(screen.getByText('سرپرست')).toBeInTheDocument()
  })

  it('hides regional_manager dimension tab in BranchRegionPage for ch and keeps it for kg', () => {
    mockApi()
    const { rerender } = render(<AppearanceProvider><BranchRegionPage p={{ core: 'ch' }} /></AppearanceProvider>)
    expect(screen.queryByRole('tab', { name: 'مدیر ناحیه' })).not.toBeInTheDocument()

    rerender(<AppearanceProvider><BranchRegionPage p={{ core: 'kg' }} /></AppearanceProvider>)
    expect(screen.getByRole('tab', { name: 'مدیر ناحیه' })).toBeInTheDocument()
  })
})

describe('health page core switch', () => {
  const quality = {
    rows: 1200, null_customer_code: 3, null_invoice_date: 0, negative_rows_non_return: 2,
    bi_core: { rows: 1200, invoices: 340, net_rial: 5_000_000_000, max_invoice_date: '1405/09/12', last_successful_sync: '2026-12-01T05:00:00+00:00' },
  }

  it('shows a chain report with the per-core BI block when ch is selected', async () => {
    const getSpy = vi.spyOn(apiMod, 'get').mockResolvedValue({})
    const onChange = vi.fn()
    render(<AppearanceProvider><HealthPage health={{ status: 'ready' }} quality={quality} isAdmin healthCore="ch" healthCores={CORES} onHealthCoreChange={onChange} /></AppearanceProvider>)
    await waitFor(() => expect(getSpy).toHaveBeenCalled(), { timeout: 4000 })
    expect(screen.getByText('گزارش سلامت داده زنجیره‌ای')).toBeInTheDocument()
    expect(screen.getByText('1405/09/12')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'کوپا گستر' }))
    expect(onChange).toHaveBeenCalledWith('kg')
  })

  it('shows a failed pipeline for kg without exposing diagnostic details or the chain report', async () => {
    const getSpy = vi.spyOn(apiMod, 'get').mockResolvedValue({})
    const biSync = { data: { state: 'failed', message: 'private details', ...quality.bi_core } }
    render(<AppearanceProvider><HealthPage health={{ status: 'ready' }} biSync={biSync} quality={quality} isAdmin healthCore="kg" healthCores={CORES} onHealthCoreChange={vi.fn()} /></AppearanceProvider>)
    await waitFor(() => expect(getSpy).toHaveBeenCalled())
    expect(screen.queryByText('گزارش سلامت داده زنجیره‌ای')).not.toBeInTheDocument()
    expect(screen.getByText('آخرین همگام‌سازی ناموفق بود')).toBeInTheDocument()
    expect(screen.queryByText(/متصل و فعال|private details/)).not.toBeInTheDocument()
  })
})

describe('chain VIP, potential, and region filter rules', () => {
  it('excludes vip_customers and potential from ch pages while keeping them for kg', () => {
    const pages = ['overview', 'vip_customers', 'potential', 'customer_status', 'visitor', 'club_b2b']
    expect(pagesForCore(pages, 'ch')).toEqual(['overview', 'customer_status'])
    expect(pagesForCore(pages, 'kg')).toEqual(pages)
  })

  it('shows همه مناطق instead of همه شعب و مناطق in OverviewHeader for ch', () => {
    render(<AppearanceProvider><OverviewHeader core="ch" filters={{ branch: ['تهران', 'آذربایجان', 'دیسکانت'] }} dims={{}} /></AppearanceProvider>)
    expect(screen.getByText('همه مناطق')).toBeInTheDocument()
    expect(screen.queryByText('همه شعب و مناطق')).not.toBeInTheDocument()
  })
})
