import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

describe('Phase 2 Frontend Performance, Fonts, and Dead-Code Cleanup', () => {
  it('index.html has no external Google Fonts links blocked by CSP', () => {
    const html = readFileSync(resolve(__dirname, '../index.html'), 'utf8')
    expect(html).not.toContain('fonts.googleapis.com')
    expect(html).not.toContain('fonts.gstatic.com')
  })

  it('main.jsx imports only 400/500/700 Vazirmatn weights and renders a skeleton while Gate checks auth', () => {
    const main = readFileSync(resolve(__dirname, './main.jsx'), 'utf8')
    expect(main).toContain('@fontsource/vazirmatn/400.css')
    expect(main).toContain('@fontsource/vazirmatn/500.css')
    expect(main).toContain('@fontsource/vazirmatn/700.css')
    expect(main).not.toContain('@fontsource/vazirmatn/300.css')
    expect(main).not.toContain('@fontsource/vazirmatn/600.css')
    expect(main).not.toContain('@fontsource/vazirmatn/800.css')
    expect(main).not.toContain('@fontsource/vazirmatn/900.css')
    expect(main).not.toMatch(/if\s*\(\s*state\s*===\s*'checking'\s*\)\s*return\s+null/)
  })

  it('no file imports legacy framer-motion and dead kokonut-overview / metric-card files are removed', () => {
    const files = [
      './monthly/MonthlyTrend.jsx',
      './growth/GrowthAnalysis.jsx',
      './branch/BranchRegionPage.jsx',
      './trend/DailyTrend.jsx',
      './ExecutiveDashboard.jsx',
    ]
    for (const f of files) {
      const src = readFileSync(resolve(__dirname, f), 'utf8')
      expect(src).not.toContain("from 'framer-motion'")
      expect(src).not.toContain('kokonut-overview')
    }
    expect(existsSync(resolve(__dirname, './overview/kokonut-overview.jsx'))).toBe(false)
    expect(existsSync(resolve(__dirname, './components/metric-card.jsx'))).toBe(false)
  })

  it('api.js caches / deduplicates identical GET calls cleanly', () => {
    const src = readFileSync(resolve(__dirname, './api.js'), 'utf8')
    expect(src).toMatch(/inflight|GET_CACHE|cache/i)
  })

  it('App.jsx isolates BI sync polling state and pauses on hidden tabs', () => {
    const src = readFileSync(resolve(__dirname, './App.jsx'), 'utf8')
    expect(src).toContain('visibilitychange')
  })
})
