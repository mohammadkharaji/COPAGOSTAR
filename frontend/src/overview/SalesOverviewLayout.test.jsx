import { render, screen, fireEvent } from '@testing-library/react'
import { AppearanceProvider } from '../AppearanceContext'
import SalesOverview from './SalesOverview'
import {
  OVERVIEW_LAYOUT_STORAGE_KEY,
  reconcileOrder,
  reorderList,
} from './useOverviewLayout'

vi.mock('../api', () => ({
  useApi: (path) => {
    if (path === '/overview/bundle') {
      return {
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
          branch_targets: { rows: [] },
        },
      }
    }
    return { loading: false, error: null, data: [] }
  },
}))

vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }) => <div>{children}</div>,
  BarChart: ({ children }) => <div>{children}</div>,
  Bar: () => null,
  AreaChart: ({ children }) => <div>{children}</div>,
  Area: () => null,
  PieChart: ({ children }) => <div>{children}</div>,
  Pie: ({ children }) => <div>{children}</div>,
  Cell: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  CartesianGrid: () => null,
}))

describe('Overview floating drag-and-drop layout', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('reconcileOrder merges saved order with new defaults and drops unknown keys', () => {
    expect(reconcileOrder(['b', 'unknown', 'a'], ['a', 'b', 'c'])).toEqual(['b', 'a', 'c'])
    expect(reconcileOrder(null, ['a', 'b'])).toEqual(['a', 'b'])
  })

  it('reorderList moves dragged item to target position', () => {
    expect(reorderList(['a', 'b', 'c', 'd'], 'a', 'c')).toEqual(['b', 'c', 'a', 'd'])
    expect(reorderList(['a', 'b', 'c'], 'c', 'a')).toEqual(['c', 'a', 'b'])
  })

  it('supports toggling floating layout mode, dragging KPI cards, persisting, and resetting', () => {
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

    const toggleBtn = screen.getByRole('button', { name: /چیدمان شناور/ })
    expect(toggleBtn).toHaveAttribute('aria-pressed', 'false')

    fireEvent.click(toggleBtn)
    expect(screen.getByRole('button', { name: /قفل چیدمان/ })).toHaveAttribute('aria-pressed', 'true')

    const kpiBefore = Array.from(container.querySelectorAll('[data-drag-group="mainKpis"]')).map((el) =>
      el.getAttribute('data-overview-card'),
    )
    expect(kpiBefore.length).toBe(12)
    const firstId = kpiBefore[0]
    const thirdId = kpiBefore[2]

    const firstCard = container.querySelector(`[data-overview-card="${firstId}"][data-drag-group="mainKpis"]`)
    const thirdCard = container.querySelector(`[data-overview-card="${thirdId}"][data-drag-group="mainKpis"]`)
    expect(firstCard).toHaveAttribute('draggable', 'true')

    const dataTransfer = { effectAllowed: '', dropEffect: '', setData: vi.fn() }
    fireEvent.dragStart(firstCard, { dataTransfer })
    fireEvent.dragOver(thirdCard, { dataTransfer })
    fireEvent.drop(thirdCard, { dataTransfer })
    fireEvent.dragEnd(firstCard)

    const kpiAfter = Array.from(container.querySelectorAll('[data-drag-group="mainKpis"]')).map((el) =>
      el.getAttribute('data-overview-card'),
    )
    expect(kpiAfter[2]).toBe(firstId)
    expect(JSON.parse(window.localStorage.getItem(OVERVIEW_LAYOUT_STORAGE_KEY)).mainKpis[2]).toBe(firstId)

    const resetBtn = screen.getByRole('button', { name: /بازنشانی چیدمان/ })
    fireEvent.click(resetBtn)

    const kpiReset = Array.from(container.querySelectorAll('[data-drag-group="mainKpis"]')).map((el) =>
      el.getAttribute('data-overview-card'),
    )
    expect(kpiReset).toEqual(kpiBefore)
    expect(window.localStorage.getItem(OVERVIEW_LAYOUT_STORAGE_KEY)).toBeNull()
  })
})
