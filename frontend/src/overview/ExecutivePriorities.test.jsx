import { fireEvent, render, screen } from '@testing-library/react'
import ExecutivePriorities from './ExecutivePriorities'
import SalesDrivers from './SalesDrivers'
import * as api from '../api'

describe('executive decisions', () => {
  afterEach(() => vi.restoreAllMocks())

  it('does not warn about empty filters', () => {
    render(<ExecutivePriorities dims={{ brand: [] }} targets={{ available: true, rows: [
      { key: 'a', label: 'الف', target_rial: 100, gap_rial: -10 },
    ] }} />)
    expect(screen.queryByText(/بعضی فیلترهای انتخاب‌شده/)).not.toBeInTheDocument()
  })

  it('ranks only branches with a real deficit and preserves their branch key', () => {
    const onFilterChange = vi.fn()
    const onNavigate = vi.fn()
    render(<ExecutivePriorities core="kg" canFollowUp targets={{ available: true, month: '140508', as_of: '1405/08/10', rows: [
      { key: 'تهران', label: 'تهران', target_rial: 300, gap_rial: -200 },
      { key: 'شیراز', label: 'شیراز', target_rial: 200, gap_rial: -100 },
      { key: 'سایر', label: 'سایر', synthetic: true, target_rial: 400, gap_rial: -400 },
      { key: 'کرج', label: 'کرج', target_rial: 200, gap_rial: 20 },
    ] }} branchOptions={['تهران', 'شیراز']} onFilterChange={onFilterChange} onNavigate={onNavigate} />)
    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('تهران')
    expect(items[0]).toHaveTextContent('۶۶٫۷٪')
    expect(items[1]).toHaveTextContent('۳۳٫۳٪')
    fireEvent.click(screen.getAllByRole('button', { name: 'نمایش فروش این شعبه' })[0])
    expect(onFilterChange).toHaveBeenCalledWith('branch', 'تهران')
    fireEvent.click(screen.getByRole('button', { name: 'جزئیات تارگت' }))
    expect(onNavigate).toHaveBeenCalledWith('target')
    const listener = vi.fn()
    window.addEventListener('sr-pin-ticket', listener)
    fireEvent.click(screen.getAllByRole('button', { name: 'ثبت پیگیری' })[0])
    expect(listener.mock.calls[0][0].detail.body).toContain('تهران')
    expect(listener.mock.calls[0][0].detail.body).toContain('۲۰۰ ریال')
    window.removeEventListener('sr-pin-ticket', listener)
  })

  it('does not treat missing targets or zero gaps as shortfalls', () => {
    const { container } = render(<ExecutivePriorities targets={{ available: true, rows: [
      { key: 'a', target_rial: 0, gap_rial: -100 },
      { key: 'b', target_rial: 100, gap_rial: 0 },
      { key: 'c', target_rial: 100, gap_rial: null },
    ] }} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('does not offer ticket creation without permission', () => {
    render(<ExecutivePriorities dims={{ brand: 'برند' }} targets={{ available: true, month: '140508', rows: [
      { key: 'تهران', label: 'تهران', target_rial: 300, gap_rial: -200 },
    ] }} />)
    expect(screen.queryByRole('button', { name: 'ثبت پیگیری' })).not.toBeInTheDocument()
    expect(screen.getByText(/در گزارش تارگت پشتیبانی نمی‌شوند/)).toBeInTheDocument()
  })

  it('labels chain target groupings as commercial groups', () => {
    render(<ExecutivePriorities core="ch" branchOptions={['افق']} onFilterChange={vi.fn()} targets={{
      available: true, month: '140508', by: 'commercial_group',
      rows: [{ key: 'افق', label: 'افق', target_rial: 300, gap_rial: -200 }],
    }} />)
    expect(screen.getByRole('region', { name: 'اولویت پیگیری گروه‌های تجاری' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'نمایش فروش این شعبه' })).not.toBeInTheDocument()
  })

  it('loads the scoped comparison on demand and labels the shared cutoff', () => {
    const spy = vi.spyOn(api, 'useApi').mockReturnValue({
      loading: false, error: null, data: {
        available: true, month: '140508', previous_month: '140507', through_day: 10,
        delta_rial: -4000000000, current_last_day: 12, previous_last_day: 10,
        products_other_delta_rial: -1000000000, customers_other_delta_rial: -2000000000,
        products: [{ code: 'P1', name: 'کالا', delta_rial: -3000000000 }],
        customers: [{ code: 'C1', name: 'مشتری', delta_rial: -2000000000 }],
      },
    })
    render(<SalesDrivers params={{ core: 'kg', branch: 'تهران', month: '140508' }} />)
    expect(spy).toHaveBeenLastCalledWith('/intelligence/sales-drivers', expect.objectContaining({ branch: 'تهران', month: '140508' }), false)
    fireEvent.click(screen.getByRole('button', { name: /تغییرات فروش کالا و مشتری/ }))
    expect(spy).toHaveBeenLastCalledWith('/intelligence/sales-drivers', expect.objectContaining({ branch: 'تهران' }), true)
    expect(screen.getByText(/تا روز ۱۰ هر ماه/)).toBeInTheDocument()
    expect(screen.getByText(/برای تشخیص علت افت به بررسی بیشتر نیاز است/)).toBeInTheDocument()
    expect(screen.getByText(/کامل بودن تراکنش‌های آن روز را تأیید نمی‌کند/)).toBeInTheDocument()
    expect(screen.getAllByText(/تغییر سایر موارد/)).toHaveLength(2)
    expect(screen.getByText('کالا (P1)')).toBeInTheDocument()
    expect(screen.getByText('مشتری (C1)')).toBeInTheDocument()
  })

  it('distinguishes missing comparison from a failed request', () => {
    vi.spyOn(api, 'useApi').mockReturnValue({ loading: false, error: null, data: { available: false } })
    render(<SalesDrivers params={{ core: 'ch' }} />)
    fireEvent.click(screen.getByRole('button', { name: /تغییرات فروش کالا و مشتری/ }))
    expect(screen.getByText('داده کافی برای مقایسه دو ماه پیاپی وجود ندارد.')).toBeInTheDocument()
  })
})
