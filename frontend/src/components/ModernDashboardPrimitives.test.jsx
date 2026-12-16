import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { AppearanceProvider } from '../AppearanceContext'
import {
  DashboardStatsSkeleton,
  EmptyFiltersState,
  InlineSparkline,
  InsetSparkline,
  NumberFlowValue,
  SegmentedMeter,
  SlidingTabs,
} from './ModernDashboardPrimitives'

function wrap(ui) {
  return <AppearanceProvider>{ui}</AppearanceProvider>
}

describe('ModernDashboardPrimitives (21st.dev UI/UX Pack)', () => {
  it('renders NumberFlowValue with Persian formatting and fallback', () => {
    const { rerender } = render(wrap(<NumberFlowValue value={1250} />))
    expect(screen.getByText('۱٬۲۵۰')).toBeTruthy()
    rerender(wrap(<NumberFlowValue value={null} fallback="ناموجود" />))
    expect(screen.getByText('ناموجود')).toBeTruthy()
  })

  it('renders InsetSparkline and InlineSparkline SVGs when given 2+ points', () => {
    const { container } = render(
      wrap(
        <>
          <InsetSparkline data={[10, 20, 15, 30]} tone="emerald" label="روند فروش" />
          <InlineSparkline data={[100, 120, 140]} title="روند صعودی" />
        </>,
      ),
    )
    expect(container.querySelectorAll('svg').length).toBe(2)
    expect(screen.getByLabelText('روند فروش')).toBeTruthy()
    expect(screen.getByTitle('روند صعودی')).toBeTruthy()
  })

  it('renders SegmentedMeter with progressbar semantics and expected pace marker', () => {
    render(wrap(<SegmentedMeter value={0.95} expected={0.85} segments={12} title="تحقق ۹۵٪" />))
    const bar = screen.getByRole('progressbar')
    expect(bar.getAttribute('aria-valuenow')).toBe('95')
    expect(screen.getByText('۹۵٪')).toBeTruthy()
  })

  it('renders SlidingTabs and triggers onChange when switching tabs', () => {
    const onChange = vi.fn()
    render(
      wrap(
        <SlidingTabs
          ariaLabel="تب‌های آزمایشی"
          value="a"
          onChange={onChange}
          items={[
            { id: 'a', label: 'نمای کلی' },
            { id: 'b', label: 'تارگت' },
          ]}
        />,
      ),
    )
    const tabB = screen.getByRole('tab', { name: 'تارگت' })
    expect(tabB.getAttribute('aria-selected')).toBe('false')
    fireEvent.click(tabB)
    expect(onChange).toHaveBeenCalledWith('b')
  })

  it('renders EmptyFiltersState with reset CTA', () => {
    const onReset = vi.fn()
    render(
      wrap(
        <EmptyFiltersState
          title="نتیجه‌ای یافت نشد"
          actionLabel="پاک کردن فیلترها"
          onReset={onReset}
        />,
      ),
    )
    fireEvent.click(screen.getByRole('button', { name: 'پاک کردن فیلترها' }))
    expect(onReset).toHaveBeenCalledTimes(1)
  })

  it('renders DashboardStatsSkeleton with status role', () => {
    render(wrap(<DashboardStatsSkeleton showHero cards={4} rows={3} />))
    expect(screen.getByRole('status')).toBeTruthy()
  })
})
