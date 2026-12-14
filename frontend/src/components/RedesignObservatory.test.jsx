import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { AppearanceProvider, useAppearance } from '../AppearanceContext'
import {
  ExecutiveStoryModal,
  LiquidEomGauge,
  SupplyFlowStream,
  TemporalHeatPulseCalendar,
  TimeTravelCurtain,
} from './RedesignObservatory'
import { FloatingCoPilotOrb, TripleTelemetryRings } from './SpatialOverlays'

function wrap(ui) {
  return <AppearanceProvider>{ui}</AppearanceProvider>
}

function DensityTester() {
  const { density, cycleDensity } = useAppearance()
  return (
    <button type="button" onClick={cycleDensity} data-testid="density-btn">
      {density}
    </button>
  )
}

describe('Copa Spatial Observatory Redesign', () => {
  it('cycles 3-tier density mode and updates document data-density', () => {
    render(wrap(<DensityTester />))
    const btn = screen.getByTestId('density-btn')
    expect(btn.textContent).toBe('standard')
    fireEvent.click(btn)
    expect(btn.textContent).toBe('analyst')
    expect(document.documentElement.getAttribute('data-density')).toBe('analyst')
    fireEvent.click(btn)
    expect(btn.textContent).toBe('airy')
  })

  it('renders LiquidEomGauge, SupplyFlowStream, TimeTravelCurtain, and TemporalHeatPulseCalendar', () => {
    render(
      wrap(
        <>
          <LiquidEomGauge ratio={0.62} label="۱۵ از ۲۵" />
          <SupplyFlowStream
            overview={{ sum_rial_vat: 10000000000, promo_total_rial: 800000000, net_rial: 9200000000 }}
            returnsTotal={{ rial: 300000000 }}
          />
          <TimeTravelCurtain
            prevLabel="آبان ۱۴۰۵"
            currLabel="آذر ۱۴۰۵"
            prevRial={8000000000}
            currRial={9600000000}
            prevQty={4000}
            currQty={4800}
          />
          <TemporalHeatPulseCalendar
            days={[
              { jdate: '1405/09/01', sum_rial_vat: 500000000 },
              { jdate: '1405/09/02', sum_rial_vat: 900000000 },
            ]}
          />
        </>,
      ),
    )
    expect(screen.getByText('۱۵ از ۲۵')).toBeInTheDocument()
    expect(screen.getByText('جریان تبدیل فروش ناخالص به خالص')).toBeInTheDocument()
    const slider = screen.getByLabelText('اسلایدر پرده سفر در زمان')
    fireEvent.change(slider, { target: { value: '70' } })
    expect(screen.getByText('۷۰٪')).toBeInTheDocument()
    expect(screen.getByText('ماتریس حرارتی نبض روزهای ماه')).toBeInTheDocument()
  })

  it('navigates ExecutiveStoryModal slides and closes on button click', () => {
    const onClose = vi.fn()
    render(
      wrap(
        <ExecutiveStoryModal
          open
          onClose={onClose}
          core="kg"
          overview={{ sum_rial_vat: 12000000000, net_rial: 11000000000, invoice_count: 500 }}
          pace={{ projected_net_rial: 18000000000, elapsed_working_days: 15, working_days: 25 }}
          target={{ summary: { achieved_pct: 0.72 } }}
          returnsTotal={{ rial: 250000000, return_percent: 0.02 }}
        />,
      ),
    )
    expect(screen.getByText('فروش ناخالص و خالص دوره')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'اسلاید بعدی' }))
    expect(screen.getByText('پیش‌بینی پایان ماه و بودجه')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'بستن مرور ۶۰ ثانیه‌ای' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('renders TripleTelemetryRings and opens FloatingCoPilotOrb drawer', () => {
    render(
      wrap(
        <>
          <TripleTelemetryRings salesPct={85} coveragePct={70} pointsPct={90} />
          <FloatingCoPilotOrb page="overview" core="kg" month="140509" dims={{ branch: 'تهران' }} />
        </>,
      ),
    )
    expect(screen.getByText('حلقه‌های انرژی عملکرد ویزیتور')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'باز کردن همیار هوشمند' }))
    expect(screen.getByText('همیار هوشمند نبض فروش')).toBeInTheDocument()
    expect(screen.getByText(/تهران · 140509/)).toBeInTheDocument()
  })
})
