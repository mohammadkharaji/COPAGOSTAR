import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { AppearanceProvider } from './AppearanceContext'
import { HeroSalesCard, CartonHeroCard, ForecastCard, CartonForecastCard } from './overview/OverviewKPICards'

describe('Phase 1 Frontend Critical Fixes', () => {
  it('VipCustomersPage uses /api/vip/template rather than admin-only /api/admin/vip/template', () => {
    const src = readFileSync(resolve(__dirname, './VipCustomersPage.jsx'), 'utf8')
    expect(src).not.toContain('/api/admin/vip/template')
    expect(src).toContain('/api/vip/template')
  })

  it('HealthPage does not hardcode internal BI database IP/port', () => {
    const src = readFileSync(resolve(__dirname, './HealthPage.jsx'), 'utf8')
    expect(src).not.toContain('185.119.242.128')
    expect(src).not.toContain(':1433')
  })

  it('HeroSalesCard and CartonHeroCard do not render fabricated sparkline paths when fewer than 2 rows exist', () => {
    const { container } = render(
      <AppearanceProvider>
        <HeroSalesCard rows={[]} period="کل دوره" o={{ sum_rial_vat: 1100, net_rial: 1000 }} />
        <CartonHeroCard rows={[{ sum_qty_net: 10 }]} period="کل دوره" o={{ sum_qty_net: 10 }} />
      </AppearanceProvider>,
    )
    expect(container.querySelector('#heroSparklineGrad')).toBeNull()
    expect(container.querySelector('#cartonSparklineGrad')).toBeNull()
    expect(screen.getByText(/فروش ناخالص · کل دوره/)).toBeInTheDocument()
    expect(screen.getByText(/فروش خالص \(پس از کسر پروموشن\)/)).toBeInTheDocument()
  })

  it('CartonForecastCard matches ForecastCard structure using LiquidEomGauge and remaining working days', () => {
    const pace = {
      loading: false,
      data: {
        available: true,
        year_month: '140509',
        working_days: 26,
        elapsed_working_days: 19,
        remaining_working_days: 7,
        sum_rial_vat: 2275800000000,
        net_rial: 1925400000000,
        projected_sum_rial_vat: 3114200000000,
        projected_net_rial: 2634700000000,
        sum_qty: 2450000,
        sum_qty_net: 2376639,
        projected_sum_qty_net: 3252243,
        method: 'میانگین فروش هر روز کاری تا آخرین روز دارای داده، ضرب در کل روزهای کاری ماه (به همراه پیش‌بینی وزن‌دار ۳ ماه اخیر)',
      },
    }
    const { container } = render(
      <AppearanceProvider>
        <ForecastCard pace={pace} />
        <CartonForecastCard pace={pace} />
      </AppearanceProvider>,
    )
    expect(container.querySelectorAll('.ag-liquid-wave')).toHaveLength(2)
    expect(container.querySelectorAll('.sr-surface-card')).toHaveLength(2)
    expect(screen.getByText('پیش‌بینی پایان آذر ۱۴۰۵')).toBeInTheDocument()
    expect(screen.getByText('ریال ناخالص برآوردی پایان ماه')).toBeInTheDocument()
    expect(screen.getByText('خالص واقعی:')).toBeInTheDocument()
    expect(screen.getByText('پیش‌بینی تعدادی پایان آذر ۱۴۰۵')).toBeInTheDocument()
    expect(screen.getByText('قلم کالا خالص برآوردی پایان ماه')).toBeInTheDocument()
    expect(screen.getByText('قلم کالا خالص واقعی:')).toBeInTheDocument()
    expect(screen.getAllByText('روز باقی‌مانده:')).toHaveLength(2)
    expect(screen.getAllByText('۷ روز')).toHaveLength(2)
    expect(screen.getAllByText(/این عدد پیش‌بینی است، نه فروش ثبت‌شده\./)).toHaveLength(2)
  })
})
