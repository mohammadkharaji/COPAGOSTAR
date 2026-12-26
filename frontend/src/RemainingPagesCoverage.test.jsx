import { render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import { AppearanceProvider } from './AppearanceContext'
import ProductBrandPage from './ProductBrandPage'
import { ParetoPage } from './ParetoPage'
import { InvoicePage } from './InvoicePage'
import CustomerMetricsPage from './CustomerMetricsPage'
import { InactiveCustomersPage } from './InactiveCustomersPage'

const payloads = {
  '/api/product-metrics': {
    ready: true,
    core: 'kg',
    kpis: { total_skus: 120, active_skus: 95, total_sales: 80000000000, total_cartons: 14000 },
    by_brand: [{ brand: 'کوپا', sales_rial: 50000000000, qty: 9000, sku_count: 45, share: 0.625 }],
    by_group: [{ group: 'ویفر', sales_rial: 40000000000, qty: 7000, sku_count: 30, share: 0.5 }],
    top_products: [{ code: 'P1', name: 'ویفر شکلاتی', brand: 'کوپا', sales_rial: 20000000000, qty: 3500 }],
    slow_movers: [],
    monthly: [],
  },
  '/api/breakdown': [{ key: 'کوپا', sales_rial: 50000000000, sum_qty: 9000, share: 0.625, invoices: 400, customers: 120 }],
  '/api/pareto': {
    by: 'customer',
    threshold: 0.8,
    total_count: 100,
    top_count: 20,
    top_share: 0.81,
    total_value: 100000000000,
    items: [{ rank: 1, code: 'C100', name: 'هایپر نمونه', value: 15000000000, share: 0.15, cum_share: 0.15 }],
  },
  '/api/invoice-compare': {
    available: true,
    day: '1405/08/15',
    current: { from: 14050801, to: 14050815, invoices: 1200, sales_rial: 60000000000, cartons: 11000, avg_invoice_rial: 50000000, avg_invoice_cartons: 9.1 },
    previous: { from: 14050701, to: 14050715, invoices: 1000, sales_rial: 50000000000, cartons: 9500, avg_invoice_rial: 50000000, avg_invoice_cartons: 9.5 },
    change: { invoices: 0.2, sales_rial: 0.2, cartons: 0.157, avg_invoice_rial: 0, avg_invoice_cartons: -0.04 },
  },
  '/api/invoice-bands': {
    step_rial: 10000000,
    total_invoices: 1200,
    total_rial: 60000000000,
    total_cartons: 11000,
    bands: [{ from_rial: 0, to_rial: 10000000, invoices: 300, sales_rial: 2000000000, cartons: 400, carton_share: 0.04, invoice_share: 0.25, sales_share: 0.03, cum_invoice_share: 0.25, cum_sales_share: 0.03 }],
  },
  '/api/invoice-lines': {
    total_invoices: 1200,
    total_lines: 4800,
    sales_rial: 60000000000,
    total_cartons: 11000,
    avg_lines_per_invoice: 4.0,
    avg_rial_per_line: 12500000,
    avg_cartons_per_invoice: 9.1,
    avg_cartons_per_line: 2.3,
    buckets: [{ lines: 1, open_ended: false, invoices: 200, line_count: 200, invoice_share: 0.16, cum_invoice_share: 0.16 }],
    months: [],
  },
  '/api/customer-metrics': {
    ready: true,
    core: 'kg',
    kpis: { total_buyers: 5000, repeat_buyers: 3200, repeat_rate: 64.0, churn_rate: 12.5, avg_clv_rial: 25000000, avg_basket_rial: 15000000 },
    db_summary: { total: 84780, active: 62000 },
    cohort: [],
    monthly: [],
    segments: [],
  },
  '/api/inactive-customers': {
    available: true,
    core: 'kg',
    days: 60,
    window_start: '1405/06/15',
    as_of: '1405/08/15',
    latest_date: '1405/08/15',
    total_customers: 500,
    inactive_count: 1,
    lost_sales_rial: 1200000000,
    items: [{ rank: 1, code: 'C200', name: 'سوپرمارکت راکد', visitor: 'ویزیتور ۱', branch: 'شعبه تهران', city: 'تهران', grade: 'B', route_no: '12', first_purchase: '1405/01/10', last_purchase: '1405/05/10', days_since: 95, invoices: 4, sales_rial: 1200000000, avg_invoice_rial: 300000000, share: 1.0 }],
    by_visitor: [],
    by_branch: [],
    by_route: [],
    total: 1,
    has_more: false,
  },
}

beforeEach(() => {
  global.fetch = vi.fn(async (url) => {
    const u = new URL(url, 'http://x')
    return { ok: true, status: 200, json: async () => payloads[u.pathname] ?? {} }
  })
})

afterEach(() => vi.restoreAllMocks())

describe('Remaining frontend pages coverage', () => {
  it('renders ProductBrandPage cleanly', async () => {
    render(<AppearanceProvider><ProductBrandPage p={{ core: 'kg' }} openProfile={vi.fn()} /></AppearanceProvider>)
    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
  })

  it('renders ParetoPage and displays top entity', async () => {
    render(<AppearanceProvider><ParetoPage p={{ core: 'kg' }} openCustomer={vi.fn()} openVisitor={vi.fn()} openProfile={vi.fn()} /></AppearanceProvider>)
    await waitFor(() => expect(screen.getAllByText(/هایپر نمونه/).length).toBeGreaterThan(0))
  })

  it('renders InvoicePage comparison and bands', async () => {
    render(<AppearanceProvider><InvoicePage p={{ core: 'kg' }} /></AppearanceProvider>)
    await waitFor(() => expect(screen.getByText('تعداد فاکتور فروش')).toBeInTheDocument())
  })

  it('renders CustomerMetricsPage cleanly', async () => {
    render(<AppearanceProvider><CustomerMetricsPage p={{ core: 'kg' }} core="kg" setCore={vi.fn()} openCustomer={vi.fn()} /></AppearanceProvider>)
    await waitFor(() => expect(global.fetch).toHaveBeenCalled())
  })

  it('renders InactiveCustomersPage and lists inactive customer', async () => {
    render(<AppearanceProvider><InactiveCustomersPage principal={{ user: 'admin', is_admin: true }} p={{ core: 'kg' }} openCustomer={vi.fn()} openVisitor={vi.fn()} /></AppearanceProvider>)
    await waitFor(() => expect(screen.getAllByText(/سوپرمارکت راکد/).length).toBeGreaterThan(0))
  })
})
