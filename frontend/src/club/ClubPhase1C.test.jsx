import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { AppearanceProvider } from '../AppearanceContext'
import ReportCard from './ReportCard'

describe('Phase 1 Batch 1C Club UI Fixes', () => {
  it('LadderPlanForm does not expose unimplemented metrics (cartons, collection_days)', () => {
    const src = readFileSync(resolve(__dirname, './LadderPlanForm.jsx'), 'utf8')
    expect(src).not.toContain("'collection_days'")
    expect(src).not.toContain("'cartons'")
  })

  it('ReportCard formats new_customers actual and achievement as customer count rather than percent', () => {
    const scorecard = {
      name: 'علی',
      code: 'V1',
      month: '140507',
      kpis: [
        {
          key: 'newc',
          label: 'مشتری جدید',
          metric: 'new_customers',
          target: null,
          actual: 3,
          ratio: 3,
          score: 25,
          weight: 0.3,
          weighted: 7.5,
          ladder: [[1, 10], [3, 25]],
        },
      ],
    }
    render(
      <AppearanceProvider>
        <ReportCard scorecard={scorecard} months={[{ month: '140507' }]} month="140507" />
      </AppearanceProvider>,
    )
    expect(screen.queryByText(/۳۰۰٪/)).toBeNull()
    expect(screen.getAllByText(/۳ مشتری/).length).toBeGreaterThanOrEqual(1)
  })
})
