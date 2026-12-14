import { describe, expect, it, vi, beforeEach } from 'vitest'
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

import VipCustomersPage from './VipCustomersPage'
import { ReturnsPage, ReturnsProfileCard } from './ReturnsPage'
import CustomerStatusTable from './customer_status/CustomerStatusTable'
import { ReturnsGravityRadar } from './components/Phase1Spatial'

function wrap(ui) {
  return <AppearanceProvider>{ui}</AppearanceProvider>
}

describe('VIP & Returns ReferenceError fixes and CustomerStatusTable search', () => {
  beforeEach(() => {
    useApiMock.mockReset()
  })

  it('renders VipCustomersPage without ReferenceError: custData is not defined', () => {
    useApiMock.mockImplementation((path) => {
      if (path === '/vip/filters') {
        return { data: { ready: true, months: ['140508'], vip_tiers: ['VIP', 'VIP+'], trade_supervisors: [], branches: [], sales_supervisors: [], product_groups: [] }, loading: false, error: null }
      }
      if (path === '/vip/summary') {
        return {
          data: {
            kpis: { total_vips: 10, vip_plus_count: 3, vip_count: 7, buying_vips: 8, non_buying_vips: 2, coverage_pct: 80, gross_rial: 5e9, return_rial: 0, net_rial: 5e9, gross_qty: 100, return_qty: 0, net_qty: 100 },
            tier_split: [],
            trade_split: [],
            matrix: [],
            product_groups: [],
          },
          loading: false,
          error: null,
        }
      }
      if (path === '/vip/customers') {
        return {
          data: {
            total: 1,
            items: [{ customer_code: 'VIP-1', customer_name: 'سوپر طلایی', vip_tier: 'VIP+', branch: 'تهران', net_rial: 3e9 }],
          },
          loading: false,
          error: null,
        }
      }
      return { data: null, loading: false, error: null }
    })

    render(wrap(<VipCustomersPage core="kg" />))
    expect(screen.getByText('فیلترها و کنترل نمای VIP')).toBeInTheDocument()
    expect(screen.getByText('سوپر طلایی')).toBeInTheDocument()
  })

  it('renders ReturnsPage and ReturnsProfileCard without ReferenceError: orderCols is not defined', () => {
    useApiMock.mockImplementation((path) => {
      if (path === '/returns/summary') {
        return {
          data: {
            available: true,
            total: { orders: 10, returned_orders: 2, returned_order_percent: 0.2, returned_customers: 2, return_rial: 500000000, return_percent: 0.1 },
            months: [{ year_month: '140508', orders: 10, returned_orders: 2, order_rial: 5000000000, return_rial: 500000000, return_percent: 0.1 }],
            branches: [{ branch: 'تهران', orders: 10, returned_orders: 2, order_rial: 5000000000, return_rial: 500000000, return_percent: 0.1 }],
            reasons: [{ reason: 'نقص بسته‌بندی', orders: 2, return_rial: 500000000 }],
            customers: [{ code: 'C1', name: 'فروشگاه الف', orders: 3, returned_orders: 1, order_rial: 1000000000, return_rial: 500000000, return_percent: 0.5 }],
            visitors: [{ visitor: 'ویزیتور ۱', orders: 5, returned_orders: 2, order_rial: 2000000000, return_rial: 500000000, return_percent: 0.25 }],
            options: { reason: ['نقص بسته‌بندی'] },
          },
          loading: false,
          error: null,
        }
      }
      if (path === '/returns/list') {
        return {
          data: {
            available: true,
            count: 1,
            rows: [{ order_date: '1405/08/10', branch: 'تهران', dispatch_no: 'D-100', customer_code: 'C1', customer_name: 'فروشگاه الف', visitor: 'ویزیتور ۱', order_rial: 1000000, return_rial: 500000, status: 'partial', reason: 'نقص بسته‌بندی' }],
          },
          loading: false,
          error: null,
        }
      }
      return { data: null, loading: false, error: null }
    })

    render(wrap(
      <>
        <ReturnsPage p={{ core: 'kg' }} arg="" setArg={() => {}} />
        <ReturnsProfileCard
          entity="مشتری"
          data={{
            available: true,
            total: { orders: 2, returned_orders: 1, return_rial: 500000, return_percent: 0.25 },
            reasons: [{ reason: 'نقص بسته‌بندی', orders: 1, return_rial: 500000 }],
            recent: [{ order_date: '1405/08/10', branch: 'تهران', dispatch_no: 'D-100', order_rial: 1000000, return_rial: 500000, status: 'partial', reason: 'نقص بسته‌بندی' }],
          }}
        />
      </>,
    ))

    expect(screen.getByText('فهرست حواله‌های برگشتی')).toBeInTheDocument()
    expect(screen.getAllByText('D-100').length).toBeGreaterThanOrEqual(2)
  })

  it('ReturnsGravityRadar reads return_rial and orders from /returns/summary payload', () => {
    render(wrap(
      <ReturnsGravityRadar
        summary={{
          total: { return_rial: 2000000000 },
          reasons: [{ reason: 'انصراف مشتری', return_rial: 1000000000, orders: 14 }],
        }}
      />,
    ))
    expect(screen.getByText('انصراف مشتری')).toBeInTheDocument()
    expect(screen.getByText(/۱۴ حواله/)).toBeInTheDocument()
  })

  it('CustomerStatusTable renders customer name/code search filter and forwards changes', () => {
    const onSearchChange = vi.fn()
    render(wrap(
      <CustomerStatusTable
        isDark
        list={{ data: { total_count: 1, page: 1, total_pages: 1, items: [] }, loading: false, error: null }}
        page={1}
        setPage={() => {}}
        handleSort={() => {}}
        searchQuery="C-99"
        onSearchChange={onSearchChange}
      />,
    ))
    const input = screen.getByPlaceholderText('جستجو بر اساس نام یا کد مشتری...')
    expect(input).toHaveValue('C-99')
    fireEvent.change(input, { target: { value: 'فروشگاه' } })
    expect(onSearchChange).toHaveBeenCalledWith('فروشگاه')
    fireEvent.click(screen.getByRole('button', { name: 'پاک کردن جستجو' }))
    expect(onSearchChange).toHaveBeenCalledWith('')
  })
})
