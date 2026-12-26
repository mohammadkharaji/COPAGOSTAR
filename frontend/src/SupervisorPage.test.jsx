import { render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import { AppearanceProvider } from './AppearanceContext'
import { SupervisorList } from './SupervisorPage'

const supervisorListPayload = {
  supervisors: [
    {
      name: 'رضا محمدی',
      branch: 'شعبه تهران',
      sales_rial: 45000000000,
      sum_qty: 8200,
      visitor_count: 14,
      buying_customers: 310,
      avg_lines_per_invoice: 4.5,
      avg_daily_invoices_per_visitor: 12.2,
    },
  ],
}

beforeEach(() => {
  global.fetch = vi.fn(async (url) => {
    const u = new URL(url, 'http://x')
    if (u.pathname === '/api/supervisor/list') {
      return { ok: true, status: 200, json: async () => supervisorListPayload }
    }
    return { ok: true, status: 200, json: async () => ({ supervisors: [] }) }
  })
})

afterEach(() => vi.restoreAllMocks())

describe('SupervisorList', () => {
  it('renders supervisor KPIs and skips vip-list request on chain core', async () => {
    render(
      <AppearanceProvider>
        <SupervisorList p={{ core: 'ch' }} openSupervisor={vi.fn()} />
      </AppearanceProvider>,
    )

    await waitFor(() => expect(screen.getAllByText(/رضا محمدی/).length).toBeGreaterThan(0))
    const urls = global.fetch.mock.calls.map(([u]) => String(u))
    expect(urls.some((u) => u.includes('/api/supervisor/list'))).toBe(true)
    expect(urls.some((u) => u.includes('/api/supervisor/vip-list'))).toBe(false)
  })
})
