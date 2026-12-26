import { render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import { AppearanceProvider } from './AppearanceContext'
import CustomerStatusPage from './CustomerStatusPage'

const statusPayload = {
  ready: true,
  core: 'kg',
  kpis: {
    total_db: 84780,
    active_db: 62000,
    temp_db: 4500,
    inactive_db: 15000,
    editing_db: 3280,
    buyers_in_month: 21500,
    new_buyers: 1800,
    lost_buyers: 900,
    penetration_pct: 34.7,
  },
  breakdowns: {
    monthly_flow: [{ ym: '140508', label: 'آبان', buyers: 21500, added: 1800, lost: 900 }],
    by_branch: [{ branch: 'شعبه تهران', total: 12000, active: 9500, buyers: 4200 }],
    by_status: [{ status: 'فعال', count: 62000 }],
    by_grade: [{ grade: 'A', count: 1200 }],
  },
}

beforeEach(() => {
  global.fetch = vi.fn(async (url) => {
    const u = new URL(url, 'http://x')
    if (u.pathname.includes('/customer_status/list')) {
      return { ok: true, status: 200, json: async () => ({ total: 0, rows: [] }) }
    }
    return { ok: true, status: 200, json: async () => statusPayload }
  })
})

afterEach(() => vi.restoreAllMocks())

describe('CustomerStatusPage', () => {
  it('renders customer database KPIs and branch breakdown for kg core', async () => {
    render(
      <AppearanceProvider>
        <CustomerStatusPage p={{ core: 'kg' }} month="140508" setMonth={vi.fn()} openCustomer={vi.fn()} />
      </AppearanceProvider>,
    )

    await waitFor(() => expect(screen.getAllByText(/شعبه تهران/).length).toBeGreaterThan(0))
  })
})
