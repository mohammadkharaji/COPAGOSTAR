import React from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, cleanup } from '@testing-library/react'
import axe from 'axe-core'
import LoginPage from './LoginPage.jsx'
import DynamicIslandHeader from './DynamicIslandHeader.jsx'
import { AppearanceProvider } from './AppearanceContext'
import * as apiMod from './api'

async function runAxe(container) {
  // jsdom does not compute visual CSS colors for color-contrast; disable color-contrast in unit DOM checks
  const results = await axe.run(container, {
    rules: {
      'color-contrast': { enabled: false },
      region: { enabled: false },
    },
  })
  const serious = results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')
  return serious
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Automated Accessibility (axe-core)', () => {
  it('LoginPage has no critical or serious accessibility violations', async () => {
    const { container } = render(
      <AppearanceProvider>
        <LoginPage onSuccess={vi.fn()} />
      </AppearanceProvider>,
    )
    const violations = await runAxe(container)
    expect(violations, JSON.stringify(violations, null, 2)).toEqual([])
  })

  it('DynamicIslandHeader has no critical or serious accessibility violations', async () => {
    vi.spyOn(apiMod, 'useApi').mockReturnValue({ loading: false, error: null, data: {} })
    const { container } = render(
      <AppearanceProvider>
        <DynamicIslandHeader
          core="kg"
          cores={{ kg: 'کوپا گستر', ch: 'زنجیره‌ای' }}
          setCore={vi.fn()}
          lastDataDate="1405/09/16"
          syncState="ok"
          onRefresh={vi.fn()}
          canSync
        />
      </AppearanceProvider>,
    )
    const violations = await runAxe(container)
    expect(violations, JSON.stringify(violations, null, 2)).toEqual([])
  })

  it('index.html declares Persian RTL document semantics', async () => {
    const { readFileSync } = await import('node:fs')
    const { resolve } = await import('node:path')
    const html = readFileSync(resolve(__dirname, '../index.html'), 'utf8')
    expect(html).toMatch(/lang=["']fa["']/)
    expect(html).toMatch(/dir=["']rtl["']/)
  })
})
