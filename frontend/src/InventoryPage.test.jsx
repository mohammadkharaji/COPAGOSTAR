import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import { AppearanceProvider } from './AppearanceContext'
import InventoryPage from './InventoryPage'

const overviewPayload = {
  ready: true,
  core: 'kg',
  synced_at: '2026-12-26T09:00:00',
  kpis: {
    sellable_cartons: 12450,
    sellable_rial: 98500000000,
    sellable_sku_count: 142,
    warehouse_count: 8,
    special_cartons: 320,
    special_rial: 2100000000,
  },
  health: { critical_count: 2, warning_count: 5, overstock_count: 4, dead_count: 1 },
  filters: {
    warehouses: [{ warehouse_code: 'W01', warehouse_name: 'انبار تهران', warehouse_kind: 'branch' }],
    brands: ['کوپا', 'بیسکویت'],
    main_groups: ['ویفر'],
  },
  warehouses: [
    { warehouse_code: 'W01', warehouse_name: 'انبار تهران', branch: 'شعبه تهران', kind: 'branch', cartons: 12450, rial: 98500000000, sku_count: 142, share_pct: 100 },
  ],
  special_warehouses: [],
  brands: [
    { brand: 'کوپا', cartons: 8000, rial: 60000000000, sku_count: 80, share_pct: 64.2 },
  ],
}

const coveragePayload = {
  ready: true,
  rows: [
    { product_code: 'P101', product_name: 'ویفر شکلاتی', brand: 'کوپا', warehouse_name: 'انبار تهران', cartons: 120, avg_daily_qty: 25, days_of_supply: 4.8, status: 'critical', rial: 1500000000 },
  ],
}

const agingPayload = {
  ready: true,
  summary: { frozen_rial: 5000000000, slow_30_60: 1, slow_60_90: 0, dead_90_180: 2, dead_180p: 1, no_sale: 0 },
  by_brand: [],
  rows: [],
}

beforeEach(() => {
  global.fetch = vi.fn(async (url) => {
    const u = new URL(url, 'http://x')
    if (u.pathname === '/api/inventory/overview') {
      return { ok: true, status: 200, json: async () => ({ ...overviewPayload, core: u.searchParams.get('core') || 'kg' }) }
    }
    if (u.pathname === '/api/inventory/coverage') {
      return { ok: true, status: 200, json: async () => coveragePayload }
    }
    if (u.pathname === '/api/inventory/aging') {
      return { ok: true, status: 200, json: async () => agingPayload }
    }
    return { ok: true, status: 200, json: async () => ({ ready: true, rows: [], points: [] }) }
  })
})

afterEach(() => vi.restoreAllMocks())

describe('InventoryPage', () => {
  it('renders overview KPIs, warehouses, and switches tabs with core parameter', async () => {
    render(
      <AppearanceProvider>
        <InventoryPage core="kg" />
      </AppearanceProvider>,
    )

    await waitFor(() => expect(screen.getAllByText(/انبار تهران/).length).toBeGreaterThan(0))
    expect(screen.getAllByText('کوپا').length).toBeGreaterThan(0)

    const calledUrls = global.fetch.mock.calls.map(([u]) => String(u))
    expect(calledUrls.some((u) => u.includes('/api/inventory/overview') && u.includes('core=kg'))).toBe(true)

    const coverageBtn = screen.getByRole('button', { name: /پوشش موجودی و تارگت/ })
    fireEvent.click(coverageBtn)
    await waitFor(() => {
      const urls = global.fetch.mock.calls.map(([u]) => String(u))
      expect(urls.some((u) => u.includes('/api/inventory/coverage') && u.includes('core=kg'))).toBe(true)
    })
  })

  it('requests chain inventory with core=ch when switched to chain core', async () => {
    render(
      <AppearanceProvider>
        <InventoryPage core="ch" />
      </AppearanceProvider>,
    )

    await waitFor(() => expect(screen.getAllByText(/انبار تهران/).length).toBeGreaterThan(0))
    const calledUrls = global.fetch.mock.calls.map(([u]) => String(u))
    expect(calledUrls.some((u) => u.includes('/api/inventory/overview') && u.includes('core=ch'))).toBe(true)
  })
})
