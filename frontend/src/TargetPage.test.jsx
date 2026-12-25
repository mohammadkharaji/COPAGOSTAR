import { fireEvent, render, screen } from '@testing-library/react'
import { vi } from 'vitest'
import { AppearanceProvider } from './AppearanceContext'
import * as apiMod from './api'
import TargetPage from './TargetPage'

afterEach(() => vi.restoreAllMocks())

const CHAIN_REPORT = {
  available: true,
  is_chain: true,
  core: 'ch',
  month: '140507',
  jalali_month: '1405/07',
  by: 'commercial_group',
  dimensions: [
    { key: 'commercial_group', label: 'گروه تجاری' },
    { key: 'csp', label: 'فروشگاه' },
    { key: 'region', label: 'منطقه' },
    { key: 'line', label: 'لاین' },
    { key: 'zone', label: 'زون' },
    { key: 'supervisor_1', label: 'سرپرست ۱' },
    { key: 'supervisor_2', label: 'سرپرست ۲' },
    { key: 'visitor', label: 'ویزیتور' },
    { key: 'brand', label: 'برند' },
    { key: 'group', label: 'گروه کالا' },
    { key: 'category', label: 'دسته کالا' },
  ],
  months: [{ month: '140507', rows: 2, target_rial: 3000000000, target_qty: 1000, loaded_at: '2026-12-09' }],
  as_of: '1405/07/15',
  month_days: 30,
  working_days: 26,
  elapsed_working_days: 13,
  remaining_working_days: 13,
  expected_pct: 0.5,
  summary: {
    target_rial: 3000000000,
    actual_rial: 1600000000,
    achieved_pct: 0.5333,
    expected_rial: 1500000000,
    gap_rial: 100000000,
    actual_per_day_rial: 123076923,
    needed_per_day_rial: 107692307,
    projected_rial: 3200000000,
    projected_pct: 1.0667,
    status: 'ahead',
    target_qty: 1000,
    actual_qty: 400,
    qty_achieved_pct: 0.4,
    expected_qty: 500,
    gap_qty: -100,
    actual_per_day_qty: 30.7,
    needed_per_day_qty: 46.1,
    projected_qty: 800,
    projected_qty_pct: 0.8,
    qty_status: 'behind',
  },
  status_counts: { ahead: 1 },
  qty_status_counts: { behind: 1 },
  rows: [
    {
      key: 'افق کوروش',
      label: 'افق کوروش',
      synthetic: false,
      target_rial: 3000000000,
      actual_rial: 1600000000,
      achieved_pct: 0.5333,
      gap_rial: 100000000,
      needed_per_day_rial: 107692307,
      projected_pct: 1.0667,
      status: 'ahead',
      target_qty: 1000,
      actual_qty: 400,
      qty_achieved_pct: 0.4,
      gap_qty: -100,
      needed_per_day_qty: 46.1,
      projected_qty_pct: 0.8,
      qty_status: 'behind',
    },
  ],
  daily: [],
  options: { commercial_group: ['افق کوروش'], csp: [], region: [], line: [], zone: [], supervisor_1: [], supervisor_2: [], visitor: [], brand: [], group: [], category: [] },
  filters: {},
  quality: {
    visitors_in_target: 10,
    visitors_without_code: 0,
    target_rial_without_code: 0,
    sales_outside_target_categories_rial: 0,
    target_categories: 12,
    csp_in_target: 50,
    csp_matched_sales: 45,
    commercial_groups_count: 1,
  },
}

describe('TargetPage chain mode', () => {
  it('renders chain dimensions and switches between rial and qty metrics', () => {
    vi.spyOn(apiMod, 'useApi').mockReturnValue({ data: CHAIN_REPORT, loading: false, error: null, errorStatus: null })
    render(<AppearanceProvider><TargetPage core="ch" /></AppearanceProvider>)

    expect(screen.getByText('جدول تحقق تارگت به تفکیک گروه تجاری')).toBeInTheDocument()
    expect(screen.getByText('تارگت ریالی')).toBeInTheDocument()
    expect(screen.getByText('تارگت تعدادی')).toBeInTheDocument()
    expect(screen.getByText('فروشگاه‌های زنجیره‌ای (CSP)')).toBeInTheDocument()
    expect(screen.getByText('هدف ماه (میلیارد ریال)')).toBeInTheDocument()
    expect(screen.getByText(/بیش از هدف/)).toBeInTheDocument()
    expect(screen.getByText(/بر پایه میانگین فروش روزهای کاری ثبت‌شده/)).toBeInTheDocument()
    fireEvent.click(screen.getByText('شبیه‌ساز What-If'))
    expect(screen.getByText(/۱۳ روز کاری باقی‌مانده/)).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('بستن شبیه‌ساز'))

    fireEvent.click(screen.getByText('تارگت تعدادی'))
    expect(screen.getByText('هدف تعدادی (عدد)')).toBeInTheDocument()
    expect(screen.getByText(/فاصله تا هدف/)).toBeInTheDocument()
    expect(screen.getByText('تحقق ریالی')).toBeInTheDocument()
  })
})
