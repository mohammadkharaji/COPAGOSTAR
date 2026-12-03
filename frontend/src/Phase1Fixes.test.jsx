import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { AppearanceProvider } from './AppearanceContext'
import { HeroSalesCard, CartonHeroCard } from './overview/OverviewKPICards'

describe('Phase 1 Frontend Critical Fixes', () => {
  it('App.jsx imports MeetingReportPage so #meeting_report does not crash', () => {
    const src = readFileSync(resolve(__dirname, './App.jsx'), 'utf8')
    expect(src).toMatch(/MeetingReportPage\s*=\s*lazy\(/)
  })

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
        <HeroSalesCard rows={[]} period="کل دوره" o={{ net_rial: 1000 }} />
        <CartonHeroCard rows={[{ sum_qty_net: 10 }]} period="کل دوره" o={{ sum_qty_net: 10 }} />
      </AppearanceProvider>,
    )
    expect(container.querySelector('#heroSparklineGrad')).toBeNull()
    expect(container.querySelector('#cartonSparklineGrad')).toBeNull()
    expect(screen.getByText(/فروش خالص/)).toBeInTheDocument()
  })
})
