import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import { AppearanceProvider } from './AppearanceContext'
import BusinessManagersPage from './BusinessManagersPage'

const makeFilters = (canViewAll) => ({
  loaded: true,
  unassigned: false,
  can_view_all_managers: canViewAll,
  assigned_managers: canViewAll ? [] : ['امیرحسین شایسته'],
  managers: canViewAll
    ? [
        { name: 'امیرحسین شایسته', product_groups: ['بیسکوییت', 'دسر'], main_groups: ['گروه بیسکوییت', 'گروه دسر'] },
        { name: 'آرمین بحرخزان', product_groups: ['ویفر'], main_groups: ['گروه ویفر'] },
      ]
    : [{ name: 'امیرحسین شایسته', product_groups: ['بیسکوییت', 'دسر'], main_groups: ['گروه بیسکوییت', 'گروه دسر'] }],
  months: ['140508'],
  branches: ['شعبه تهران'],
  supervisors: ['سرپرست ۱'],
})

const makeReport = (canViewAll, mode = 'compare') => ({
  loaded: true,
  unassigned: false,
  can_view_all_managers: canViewAll,
  assigned_managers: canViewAll ? [] : ['امیرحسین شایسته'],
  selected_managers: ['امیرحسین شایسته'],
  mode,
  active_product_groups: ['بیسکوییت', 'دسر'],
  kpis: {
    managed: {
      avg_lines_per_invoice: 2.33,
      avg_daily_invoices: 1.5,
      total_lines: 70,
      total_invoices: 30,
      active_visitors: 10,
      total_visitor_active_days: 20,
      sales_rial: 5000000000,
      sum_qty: 1200,
      buying_customers: 25,
    },
    all_basket: {
      avg_lines_per_invoice: 3.5,
      avg_daily_invoices: 2.0,
      total_lines: 350,
      total_invoices: 100,
      active_visitors: 12,
      total_visitor_active_days: 50,
    },
    comparison: {
      lines_per_invoice_diff: -1.17,
      lines_per_invoice_ratio_pct: 66.6,
      daily_invoices_diff: -0.5,
      daily_invoices_ratio_pct: 75.0,
      invoice_penetration_pct: 30.0,
      visitor_penetration_pct: 83.3,
    },
  },
  visitors: [
    {
      rank: 1,
      code: '11',
      name: 'ویزیتور ۱',
      branch: 'شعبه تهران',
      supervisor: 'سرپرست ۱',
      managed_lines: 14,
      managed_invoices: 6,
      managed_active_days: 3,
      managed_avg_lines: 2.33,
      managed_avg_daily_invoices: 2.0,
      managed_sales_rial: 1200000000,
      managed_qty: 300,
      managed_customers: 5,
      all_lines: 35,
      all_invoices: 10,
      all_active_days: 5,
      all_avg_lines: 3.5,
      all_avg_daily_invoices: 2.0,
      invoice_share_pct: 60.0,
    },
  ],
  product_groups: [
    {
      manager_name: 'امیرحسین شایسته',
      product_group: 'بیسکوییت',
      main_group: 'گروه بیسکوییت',
      lines: 50,
      invoices: 20,
      active_visitors: 8,
      total_visitor_active_days: 15,
      avg_lines_per_invoice: 2.5,
      avg_daily_invoices: 1.33,
      sales_rial: 3500000000,
      sum_qty: 900,
      buying_customers: 20,
    },
  ],
  branches: [
    {
      branch: 'شعبه تهران',
      managed_avg_lines: 2.33,
      all_avg_lines: 3.5,
      managed_avg_daily_invoices: 1.5,
      all_avg_daily_invoices: 2.0,
      managed_invoices: 30,
      all_invoices: 100,
      invoice_penetration_pct: 30.0,
      managed_sales_rial: 5000000000,
    },
  ],
  monthly_trend: [
    {
      year_month: '140508',
      managed_avg_lines: 2.33,
      all_avg_lines: 3.5,
      managed_avg_daily_invoices: 1.5,
      all_avg_daily_invoices: 2.0,
      managed_invoices: 30,
      all_invoices: 100,
      managed_sales_rial: 5000000000,
    },
  ],
})

afterEach(() => vi.restoreAllMocks())

describe('BusinessManagersPage', () => {
  it('hides manager dropdown for restricted business manager and switches modes', async () => {
    global.fetch = vi.fn(async (url) => {
      const u = new URL(url, 'http://x')
      if (u.pathname === '/api/business-managers/filters') {
        return { ok: true, status: 200, json: async () => makeFilters(false) }
      }
      if (u.pathname === '/api/business-managers/report') {
        const mode = u.searchParams.get('mode') || 'compare'
        return { ok: true, status: 200, json: async () => makeReport(false, mode) }
      }
      return { ok: true, status: 200, json: async () => ({}) }
    })

    render(
      <AppearanceProvider>
        <BusinessManagersPage core="kg" principal={{ user: 'shayesteh' }} isAdmin={false} />
      </AppearanceProvider>,
    )

    await waitFor(() => expect(screen.getByText('۱. میانگین سطر فاکتور')).toBeInTheDocument())
    expect(screen.getByText('۲. میانگین فاکتور روزانه ویزیتور')).toBeInTheDocument()
    expect(screen.getByText('امیرحسین شایسته')).toBeInTheDocument()
    expect(screen.queryByLabelText('انتخاب مدیر بیزینس')).not.toBeInTheDocument()
    expect(screen.getAllByText('ویزیتور ۱').length).toBeGreaterThanOrEqual(1)

    // Switch to all_basket mode
    fireEvent.click(screen.getByRole('button', { name: 'کل سبد کالایی' }))
    await waitFor(() => expect(screen.getByText('شاخص‌های کل سبد کالایی برای همه ویزیتورهای پخش')).toBeInTheDocument())

    // Switch to managed mode
    fireEvent.click(screen.getByRole('button', { name: 'گروه کالایی من' }))
    await waitFor(() => expect(screen.getByText('عملکرد ویزیتورها در گروه‌های کالایی تحت مدیریت')).toBeInTheDocument())
  })

  it('shows manager selector for admin/executive users', async () => {
    global.fetch = vi.fn(async (url) => {
      const u = new URL(url, 'http://x')
      if (u.pathname === '/api/business-managers/filters') {
        return { ok: true, status: 200, json: async () => makeFilters(true) }
      }
      if (u.pathname === '/api/business-managers/report') {
        return { ok: true, status: 200, json: async () => makeReport(true, 'compare') }
      }
      return { ok: true, status: 200, json: async () => ({}) }
    })

    render(
      <AppearanceProvider>
        <BusinessManagersPage core="kg" principal={{ user: 'admin' }} isAdmin />
      </AppearanceProvider>,
    )

    await waitFor(() => expect(screen.getByLabelText('انتخاب مدیر بیزینس')).toBeInTheDocument())
  })
})
