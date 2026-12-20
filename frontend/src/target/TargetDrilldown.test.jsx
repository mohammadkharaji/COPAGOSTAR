import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { vi } from 'vitest'
import { AppearanceProvider } from '../AppearanceContext'
import TargetPage from '../TargetPage'

const mockUseApi = vi.fn()

vi.mock('../api', () => ({
  useApi: (...args) => mockUseApi(...args),
}))

describe('TargetPage multi-level drill-down (Branch -> Office -> Brand -> Product)', () => {
  beforeEach(() => {
    mockUseApi.mockReset()
    mockUseApi.mockImplementation((path, params) => {
      if (path === '/target') {
        return {
          loading: false,
          error: null,
          data: {
            available: true,
            core: 'kg',
            month: '140508',
            months: [{ month: '140508', rows: 10, target_rial: 1000e9 }],
            expected_pct: 0.7,
            working_days: 26,
            elapsed_working_days: 18,
            remaining_working_days: 8,
            summary: {
              target_rial: 1000e9,
              actual_rial: 750e9,
              achieved_pct: 0.75,
              needed_per_day_rial: 31.25e9,
              actual_per_day_rial: 41.6e9,
              projected_rial: 1083e9,
              projected_pct: 1.083,
              status: 'ahead',
            },
            status_counts: { ahead: 1, near: 0, behind: 0 },
            daily: [],
            options: {},
            filters: {},
            quality: {
              visitors_in_target: 10,
              visitors_without_code: 0,
              target_rial_without_code: 0,
              sales_outside_target_categories_rial: 0,
              target_categories: 5,
            },
            rows: [
              {
                key: 'شعبه تهران',
                label: 'شعبه تهران',
                synthetic: false,
                target_rial: 1000e9,
                actual_rial: 750e9,
                achieved_pct: 0.75,
                gap_rial: 50e9,
                needed_per_day_rial: 31.25e9,
                projected_pct: 1.083,
                status: 'ahead',
              },
            ],
          },
        }
      }

      if (path === '/target/drilldown') {
        if (params.level === 'office') {
          return {
            loading: false,
            error: null,
            data: {
              available: true,
              core: 'kg',
              month: '140508',
              level: 'office',
              level_label: 'دفتر',
              has_target: false,
              expected_pct: 0.7,
              summary: { actual_rial: 750e9, net_rial: 700e9, qty: 12000, invoice_count: 500, target_rial: 1000e9, achieved_pct: 0.75 },
              rows: [
                { key: 'شعبه غرب تهران', label: 'شعبه غرب تهران', actual_rial: 450e9, net_rial: 420e9, qty: 7000, invoice_count: 300, customer_count: 180, share_pct: 0.6 },
              ],
            },
          }
        }
        if (params.level === 'brand') {
          return {
            loading: false,
            error: null,
            data: {
              available: true,
              core: 'kg',
              month: '140508',
              level: 'brand',
              level_label: 'برند',
              has_target: false,
              expected_pct: 0.7,
              summary: { actual_rial: 450e9, net_rial: 420e9, qty: 7000, invoice_count: 300 },
              rows: [
                { key: 'کوپا', label: 'کوپا', actual_rial: 200e9, net_rial: 190e9, qty: 3200, invoice_count: 140, customer_count: 95, share_pct: 0.44, product_count: 25 },
              ],
            },
          }
        }
        if (params.level === 'product') {
          return {
            loading: false,
            error: null,
            data: {
              available: true,
              core: 'kg',
              month: '140508',
              level: 'product',
              level_label: 'کالا',
              has_target: false,
              expected_pct: 0.7,
              summary: { actual_rial: 200e9, net_rial: 190e9, qty: 3200, invoice_count: 140 },
              rows: [
                { key: 'پرلیز بلیستر کوپا', label: 'پرلیز بلیستر کوپا', product_code: '1001', brand: 'کوپا', actual_rial: 35e9, net_rial: 33e9, qty: 800, invoice_count: 45, customer_count: 30, share_pct: 0.175 },
              ],
            },
          }
        }
      }

      return { loading: false, error: null, data: null }
    })
  })

  it('drills from branch -> office -> brand -> product and closes cleanly', async () => {
    render(
      <AppearanceProvider>
        <TargetPage core="kg" selectedMonth="140508" />
      </AppearanceProvider>,
    )

    // 1. Click on branch row in main target table
    const branchCells = screen.getAllByText('شعبه تهران')
    fireEvent.click(branchCells[0])

    await waitFor(() => {
      expect(screen.getByTestId('target-drilldown-panel')).toBeInTheDocument()
      expect(screen.getByText('شعبه غرب تهران')).toBeInTheDocument()
    })

    // 2. Click on office row -> drills into brand
    fireEvent.click(screen.getByText('شعبه غرب تهران'))
    await waitFor(() => {
      expect(screen.getByText('کوپا')).toBeInTheDocument()
    })

    // 3. Click on brand row -> drills into product
    fireEvent.click(screen.getByText('کوپا'))
    await waitFor(() => {
      expect(screen.getByText('پرلیز بلیستر کوپا')).toBeInTheDocument()
    })

    // 4. Close drill-down panel
    fireEvent.click(screen.getByLabelText('بستن دریل‌داون'))
    expect(screen.queryByTestId('target-drilldown-panel')).not.toBeInTheDocument()
  })
})
