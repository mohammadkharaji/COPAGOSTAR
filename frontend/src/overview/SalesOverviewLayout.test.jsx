import { render, screen, fireEvent } from '@testing-library/react'
import { AppearanceProvider } from '../AppearanceContext'
import SalesOverview from './SalesOverview'
import {
  OVERVIEW_LAYOUT_STORAGE_KEY,
  reconcileOrder,
  reorderList,
} from './useOverviewLayout'

const overviewMock = vi.hoisted(() => ({ branchTargets: null, staleKey: false }))

vi.mock('../api', () => ({
  useApi: (path, params) => {
    if (path === '/overview/bundle' && params?.core !== 'ch') {
      return {
        key: '/overview/bundle' + JSON.stringify(overviewMock.staleKey ? {} : params),
        loading: false,
        error: null,
        data: {
          overview: {
            net_rial: 1000000000,
            sum_rial_vat: 1100000000,
            promo_total_rial: 100000000,
            promo_percent: 0.09,
            sum_qty: 5000,
            sum_qty_net: 4800,
            promo_qty: 200,
            invoice_count: 100,
            active_customers: 50,
          },
          monthly: [
            { year_month: '140501', net_rial: 500000000, sum_rial_vat: 550000000, sum_qty_net: 2400, invoice_count: 50, promo_percent: 0.09 },
            { year_month: '140502', net_rial: 500000000, sum_rial_vat: 550000000, sum_qty_net: 2400, invoice_count: 50, promo_percent: 0.09 },
          ],
          trend: [],
          pace: { available: false },
          target: { summary: null },
          invoice_lines: { avg_lines_per_invoice: 4.5 },
          growth: { periods: [] },
          returns_summary: { available: false },
          branch_targets: overviewMock.branchTargets ?? { rows: [] },
        },
      }
    }
    return { loading: false, error: null, data: [] }
  },
}))

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }) => <div>{children}</div>,
  BarChart: ({ children }) => <svg>{children}</svg>,
  Bar: () => null,
  AreaChart: ({ children }) => <svg>{children}</svg>,
  Area: () => null,
  PieChart: ({ children }) => <svg>{children}</svg>,
  Pie: ({ children }) => <g>{children}</g>,
  Cell: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  CartesianGrid: () => null,
}))

describe('Overview floating drag-and-drop layout', () => {
  beforeEach(() => {
    window.localStorage.clear()
    overviewMock.branchTargets = null
    overviewMock.staleKey = false
  })

  it('shows scoped priorities only when the bundle matches the active filters', () => {
    overviewMock.branchTargets = {
      available: true, month: '140508', filters: { branch: ['تهران'] },
      rows: [{ key: 'تهران', label: 'تهران', target_rial: 300, gap_rial: -200 }],
    }
    const onFilterChange = vi.fn()
    const { rerender } = render(<AppearanceProvider><SalesOverview
      p={{ core: 'kg', branch: 'تهران' }} month="140508" setMonth={() => {}}
      dims={{ branch: 'تهران' }} filters={{ branch: ['تهران'] }}
      onFilterChange={onFilterChange}
    /></AppearanceProvider>)
    expect(screen.getByRole('region', { name: 'اولویت پیگیری شعب' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'نمایش فروش این شعبه' }))
    expect(onFilterChange).toHaveBeenCalledWith('branch', 'تهران')
    overviewMock.staleKey = true
    rerender(<AppearanceProvider><SalesOverview
      p={{ core: 'kg', branch: 'شیراز' }} month="140508" setMonth={() => {}}
      dims={{ branch: 'شیراز' }} filters={{ branch: ['شیراز'] }}
      onFilterChange={onFilterChange}
    /></AppearanceProvider>)
    expect(screen.queryByRole('region', { name: 'اولویت پیگیری شعب' })).not.toBeInTheDocument()
  })

  it('reconcileOrder merges saved order with new defaults and drops unknown keys', () => {
    expect(reconcileOrder(['b', 'unknown', 'a'], ['a', 'b', 'c'])).toEqual(['b', 'a', 'c'])
    expect(reconcileOrder(null, ['a', 'b'])).toEqual(['a', 'b'])
  })

  it('reorderList moves dragged item to target position', () => {
    expect(reorderList(['a', 'b', 'c', 'd'], 'a', 'c')).toEqual(['b', 'c', 'a', 'd'])
    expect(reorderList(['a', 'b', 'c'], 'c', 'a')).toEqual(['c', 'a', 'b'])
  })

  it('allows dragging a small KPI card above branch_pace, persists order, and resets with ریست چیدمان', () => {
    const { container } = render(
      <AppearanceProvider>
        <SalesOverview
          p={{}}
          cal={{ today_label: 'شنبه ۱۵ آبان', working_days: 26, days_passed: 10, days_left: 16 }}
          month=""
          setMonth={() => {}}
          dims={{}}
          filters={{ branch: ['تهران'], month: ['140501', '140502'] }}
        />
      </AppearanceProvider>,
    )

    const resetBtn = screen.getByRole('button', { name: /ریست چیدمان/ })
    expect(resetBtn).toBeDisabled()

    const toggleBtn = screen.getByRole('button', { name: /چیدمان شناور/ })
    expect(toggleBtn).toHaveAttribute('aria-pressed', 'false')

    fireEvent.click(toggleBtn)
    expect(screen.getByRole('button', { name: /قفل چیدمان/ })).toHaveAttribute('aria-pressed', 'true')

    const cardsBefore = Array.from(container.querySelectorAll('[data-overview-card]')).map((el) =>
      el.getAttribute('data-overview-card'),
    )
    const kpiCardId = cardsBefore.find((id) => id.startsWith('mainKpi:'))
    expect(kpiCardId).toBeTruthy()
    expect(cardsBefore.indexOf(kpiCardId)).toBeGreaterThan(cardsBefore.indexOf('calendar'))

    const kpiCard = container.querySelector(`[data-overview-card="${kpiCardId}"]`)
    const calendarCard = container.querySelector('[data-overview-card="calendar"]')
    expect(kpiCard).toHaveAttribute('draggable', 'true')

    const dataTransfer = { effectAllowed: '', dropEffect: '', setData: vi.fn() }
    fireEvent.dragStart(kpiCard, { dataTransfer })
    fireEvent.dragOver(calendarCard, { dataTransfer })
    fireEvent.drop(calendarCard, { dataTransfer })
    fireEvent.dragEnd(kpiCard)

    const cardsAfter = Array.from(container.querySelectorAll('[data-overview-card]')).map((el) =>
      el.getAttribute('data-overview-card'),
    )
    expect(cardsAfter[0]).toBe(kpiCardId)
    expect(JSON.parse(window.localStorage.getItem(OVERVIEW_LAYOUT_STORAGE_KEY)).order[0]).toBe(kpiCardId)
    expect(resetBtn).toBeEnabled()

    fireEvent.click(resetBtn)

    const cardsReset = Array.from(container.querySelectorAll('[data-overview-card]')).map((el) =>
      el.getAttribute('data-overview-card'),
    )
    expect(cardsReset).toEqual(cardsBefore)
    expect(window.localStorage.getItem(OVERVIEW_LAYOUT_STORAGE_KEY)).toBeNull()
    expect(resetBtn).toBeDisabled()
  })

  it('allows resizing a card via its resize handle, persists size, and resets with ریست چیدمان', () => {
    const { container } = render(
      <AppearanceProvider>
        <SalesOverview
          p={{}}
          cal={{ today_label: 'شنبه ۱۵ آبان', working_days: 26, days_passed: 10, days_left: 16 }}
          month=""
          setMonth={() => {}}
          dims={{}}
          filters={{ branch: ['تهران'], month: ['140501', '140502'] }}
        />
      </AppearanceProvider>,
    )

    const forecastCard = container.querySelector('[data-overview-card="forecast"]')
    expect(forecastCard).toHaveAttribute('data-card-cols', '4')

    const resizeHandle = screen.getByRole('button', { name: /تغییر اندازه پیش‌بینی پایان ماه/ })
    fireEvent.pointerDown(resizeHandle, { clientX: 200, clientY: 100 })
    fireEvent.pointerMove(window, { clientX: 380, clientY: 260 })
    fireEvent.pointerUp(window, { clientX: 380, clientY: 260 })

    expect(forecastCard).toHaveAttribute('data-card-cols', '6')
    const saved = JSON.parse(window.localStorage.getItem(OVERVIEW_LAYOUT_STORAGE_KEY))
    expect(saved.sizes.forecast.cols).toBe(6)
    expect(saved.sizes.forecast.height).toBeGreaterThan(200)

    const resetBtn = screen.getByRole('button', { name: /ریست چیدمان/ })
    expect(resetBtn).toBeEnabled()
    fireEvent.click(resetBtn)

    expect(forecastCard).toHaveAttribute('data-card-cols', '4')
    expect(window.localStorage.getItem(OVERVIEW_LAYOUT_STORAGE_KEY)).toBeNull()
  })

  it('avoids comparing monthly sales when a custom date range is selected', () => {
    render(
      <AppearanceProvider>
        <SalesOverview p={{ core: 'kg', start: '1405/01/05', end: '1405/01/12' }} month="" setMonth={() => {}} filters={{}} />
      </AppearanceProvider>,
    )
    expect(screen.getByText(/تحلیل تغییر فروش به انتخاب ماه نیاز دارد/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /تغییرات فروش کالا و مشتری/ })).not.toBeInTheDocument()
  })

  it('renders cleanly while overview bundle is loading (overview is null)', () => {
    render(
      <AppearanceProvider>
        <SalesOverview
          p={{ core: 'ch' }}
          cal={null}
          month=""
          setMonth={() => {}}
          dims={{}}
          filters={{}}
        />
      </AppearanceProvider>,
    )
    expect(screen.getByLabelText('خلاصه اجرایی ۵ ثانیه‌ای')).toBeInTheDocument()
  })
})
