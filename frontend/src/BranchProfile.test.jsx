import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { AppearanceProvider } from './AppearanceContext'

const useApiMock = vi.fn()

vi.mock('./api', async () => {
  const actual = await vi.importActual('./api')
  return {
    ...actual,
    useApi: (...args) => useApiMock(...args),
  }
})

import { BranchProfileDirectory, ProfilePage } from './ProfilePage'
import { SplitPie } from './VisitorPage'
import { NAV_MAP, SIDEBAR_WORKSPACES, TAB_SHORT_LABEL } from './layout/navConfig'

function wrap(ui) {
  return <AppearanceProvider>{ui}</AppearanceProvider>
}

describe('Branch Profile & Sub-Offices (پروفایل شعبه)', () => {
  beforeEach(() => {
    useApiMock.mockReset()
  })

  it('renames profile to پروفایل شعبه in navigation without شعبه و برند', () => {
    const orgWs = SIDEBAR_WORKSPACES.find((w) => w.id === 'org_ws')
    expect(orgWs.tabs).toContain('profile')
    expect(NAV_MAP.profile.label).toBe('پروفایل شعبه')
    expect(TAB_SHORT_LABEL.profile).toBe('پروفایل شعبه')
  })

  it('renders branch cards with embedded sub-office buttons and supports office search', () => {
    useApiMock.mockImplementation((path) => {
      if (path === '/breakdown') {
        return {
          data: [
            { key: 'شعبه تهران', sales_rial: 40e9, sum_rial_vat: 40e9, sum_qty: 1200, invoice_count: 50, active_customers: 30 },
            { key: 'شعبه کرج', sales_rial: 10e9, sum_rial_vat: 10e9, sum_qty: 300, invoice_count: 15, active_customers: 10 },
          ],
          loading: false,
          error: null,
        }
      }
      if (path === '/branch-offices') {
        return {
          data: [
            {
              branch: 'شعبه تهران',
              office_count: 2,
              offices: [
                { office: 'شعبه شرق تهران', sum_rial_vat: 25e9 },
                { office: 'شعبه غرب تهران', sum_rial_vat: 15e9 },
              ],
            },
            {
              branch: 'شعبه کرج',
              office_count: 1,
              offices: [{ office: 'شعبه کرج', sum_rial_vat: 10e9 }],
            },
          ],
          loading: false,
          error: null,
        }
      }
      return { data: null, loading: false, error: null }
    })

    const openProfile = vi.fn()
    render(wrap(<BranchProfileDirectory p={{ core: 'kg' }} openProfile={openProfile} />))

    expect(screen.getByText('شعبه تهران')).toBeInTheDocument()
    expect(screen.getByText('شعبه کرج')).toBeInTheDocument()
    expect(screen.getByText('شعبه غرب تهران')).toBeInTheDocument()
    expect(screen.getByText('شعبه شرق تهران')).toBeInTheDocument()

    // Click whole branch button
    fireEvent.click(screen.getByRole('button', { name: /پروفایل کل شعبه/ }))
    expect(openProfile).toHaveBeenCalledWith('branch', 'شعبه تهران')

    // Click specific sub-office button
    fireEvent.click(screen.getByRole('button', { name: /شعبه غرب تهران/ }))
    expect(openProfile).toHaveBeenCalledWith('branch', 'شعبه تهران', 'شعبه غرب تهران')

    // Search by sub-office name keeps تهران and filters out کرج
    fireEvent.change(screen.getByLabelText('جستجوی نام شعبه یا دفتر'), { target: { value: 'غرب' } })
    expect(screen.getByText('شعبه تهران')).toBeInTheDocument()
    expect(screen.queryByText('شعبه کرج')).not.toBeInTheDocument()
  })

  it('renders office segmented switcher and sub-offices table on whole-branch profile', () => {
    const branchPayload = {
      by: 'branch',
      key: 'شعبه تهران',
      selected_office: null,
      office_count: 2,
      offices: [
        { office: 'شعبه شرق تهران', sales_rial: 25e9, sum_rial_vat: 25e9, net_rial: 24e9, sales_cartons: 800, share: 0.625, invoice_count: 30, active_customers: 20 },
        { office: 'شعبه غرب تهران', sales_rial: 15e9, sum_rial_vat: 15e9, net_rial: 14e9, sales_cartons: 400, share: 0.375, invoice_count: 20, active_customers: 12 },
      ],
      supervisors: [{ name: 'سرپرست الف', sales_rial: 20e9, sum_qty: 600, visitors: 5, customers: 18 }],
      sales_rial: 40e9,
      net_rial: 38e9,
      sales_cartons: 1200,
      sales_invoices: 50,
      buying_customers: 30,
      active_days: 20,
      sales_lines: 200,
      avg_lines_per_invoice: 4,
      share: 0.5,
      carton_share: 0.45,
      avg_invoice_rial: 8e8,
      avg_invoice_cartons: 24,
      avg_customer_rial: 1.3e9,
      return_percent: 0.01,
      discount_percent: 0.03,
      months: [],
      days: [],
      visitors: [],
      customers: [],
      products: [],
    }
    useApiMock.mockReturnValue({ data: branchPayload, loading: false, error: null })
    const openProfile = vi.fn()

    render(wrap(
      <ProfilePage
        p={{ core: 'kg', office: 'شعبه غرب تهران' }}
        arg="branch~شعبه تهران"
        openProfile={openProfile}
        back={vi.fn()}
      />,
    ))

    // Whole-branch call must strip global p.office
    const firstCallParams = useApiMock.mock.calls[0][1]
    expect(firstCallParams.office).toBeUndefined()

    expect(screen.getByRole('tab', { name: /کل شعبه تهران/ })).toHaveAttribute('aria-selected', 'true')
    const westTab = screen.getByRole('tab', { name: /دفتر شعبه غرب تهران/ })
    expect(westTab).toBeInTheDocument()
    expect(screen.getByText('عملکرد دفاتر زیرمجموعه شعبه تهران')).toBeInTheDocument()
    expect(screen.getByText('سرپرستان برتر')).toBeInTheDocument()

    fireEvent.click(westTab)
    expect(openProfile).toHaveBeenCalledWith('branch', 'شعبه تهران', 'شعبه غرب تهران')
  })

  it('passes office param and displays office hero & branch share when viewing a single office', () => {
    const officePayload = {
      by: 'branch',
      key: 'شعبه تهران',
      selected_office: 'شعبه غرب تهران',
      branch_share: 0.375,
      branch_carton_share: 0.333,
      office_count: 2,
      offices: [
        { office: 'شعبه شرق تهران', sales_rial: 25e9, share: 0.625 },
        { office: 'شعبه غرب تهران', sales_rial: 15e9, share: 0.375 },
      ],
      supervisors: [],
      sales_rial: 15e9,
      net_rial: 14e9,
      sales_cartons: 400,
      sales_invoices: 20,
      buying_customers: 12,
      active_days: 18,
      sales_lines: 80,
      avg_lines_per_invoice: 4,
      share: 0.2,
      carton_share: 0.18,
      avg_invoice_rial: 7.5e8,
      avg_invoice_cartons: 20,
      avg_customer_rial: 1.25e9,
      return_percent: 0.01,
      discount_percent: 0.02,
      months: [],
      days: [],
      visitors: [],
      customers: [],
      products: [],
    }
    useApiMock.mockReturnValue({ data: officePayload, loading: false, error: null })
    const openProfile = vi.fn()

    render(wrap(
      <ProfilePage
        p={{ core: 'kg' }}
        arg="branch~شعبه تهران~شعبه غرب تهران"
        openProfile={openProfile}
        back={vi.fn()}
      />,
    ))

    expect(useApiMock).toHaveBeenCalledWith(
      '/profile/branch/%D8%B4%D8%B9%D8%A8%D9%87%20%D8%AA%D9%87%D8%B1%D8%A7%D9%86',
      { core: 'kg', office: 'شعبه غرب تهران' },
      true,
    )
    expect(screen.getByRole('heading', { name: 'دفتر شعبه غرب تهران' })).toBeInTheDocument()
    expect(screen.getByText(/سهم از شعبه تهران/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: /کل شعبه تهران/ }))
    expect(openProfile).toHaveBeenCalledWith('branch', 'شعبه تهران')

    const chartsGrid = document.querySelector('[data-tour="profile-charts"]')
    expect(chartsGrid).toBeTruthy()
    expect(chartsGrid.className).toContain('lg:grid-cols-2')
    expect(chartsGrid.className).not.toContain('lg:grid-cols-4')
  })

  it('renders SplitPie with Persian digits, interactive legend hover, and unclipped overflow', () => {
    const { container } = render(wrap(
      <SplitPie
        title="سهم لاین"
        rows={[
          { name: 'لاین سوپرمارکت', sales_rial: 1763284977000 },
          { name: 'لاین داروخانه', sales_rial: 1316115023000 },
        ]}
      />,
    ))

    // Card uses !overflow-visible so Recharts tooltips are never clipped
    expect(container.querySelector('.apple-card')?.className).toContain('!overflow-visible')
    // Center readout uses Persian digits (۳٬۰۷۹٫۴ م.ر) rather than English 3079.4
    expect(screen.getByText('مجموع')).toBeInTheDocument()
    expect(screen.getByText('۳٬۰۷۹٫۴ م.ر')).toBeInTheDocument()

    // Hovering a legend row updates the center readout to the active item
    const item = screen.getByText('لاین سوپرمارکت').closest('li')
    fireEvent.mouseEnter(item)
    expect(screen.queryByText('مجموع')).not.toBeInTheDocument()
    expect(screen.getAllByText('۱٬۷۶۳٫۳ م.ر').length).toBeGreaterThanOrEqual(1)

    fireEvent.mouseLeave(item)
    expect(screen.getByText('مجموع')).toBeInTheDocument()
  })
})
