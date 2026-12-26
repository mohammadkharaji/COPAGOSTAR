import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { AppearanceProvider } from '../AppearanceContext'
import { DepthChartCard } from './DepthChartCard'

function wrap(ui) {
  return <AppearanceProvider>{ui}</AppearanceProvider>
}

describe('DepthChartCard', () => {
  it('renders children inside a 3D depth shell', () => {
    const { container } = render(
      wrap(
        <DepthChartCard intensity={12} core="kg">
          <span data-testid="chart-body" />
        </DepthChartCard>,
      ),
    )
    expect(screen.getByTestId('chart-body')).toBeInTheDocument()
    expect(container.querySelector('.dcc-shell')).toBeTruthy()
    expect(container.querySelector('.dcc-back')).toBeTruthy()
  })

  it('pushes the header onto the front Z layer', () => {
    const { container } = render(
      wrap(
        <DepthChartCard header={<h2>روند فروش ماهانه</h2>}>
          <span data-testid="chart-body" />
        </DepthChartCard>,
      ),
    )
    expect(screen.getByText('روند فروش ماهانه')).toBeInTheDocument()
    expect(container.querySelector('.dcc-front')).toBeTruthy()
  })

  it('renders the body even when no header is supplied', () => {
    const { container } = render(
      wrap(<DepthChartCard><span data-testid="chart-body" /></DepthChartCard>),
    )
    expect(screen.getByTestId('chart-body')).toBeInTheDocument()
    expect(container.querySelector('.dcc-front')).toBeNull()
  })

  it('exposes the active core on the shell for theming', () => {
    const { container } = render(
      wrap(<DepthChartCard core="ch"><span data-testid="chart-body" /></DepthChartCard>),
    )
    expect(container.querySelector('.dcc-shell').getAttribute('data-core')).toBe('ch')
  })
})
