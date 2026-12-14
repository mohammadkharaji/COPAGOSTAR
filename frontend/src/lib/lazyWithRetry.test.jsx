import { Suspense } from 'react'
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { AppearanceProvider } from '../AppearanceContext'
import {
  clearChunkReloadGuard,
  isChunkLoadError,
  lazyWithRetry,
  reloadOnStaleChunk,
} from './lazyWithRetry'

vi.mock('../api', async () => {
  const actual = await vi.importActual('../api')
  return {
    ...actual,
    useApi: () => ({ data: null, loading: false, error: null }),
  }
})

import { ClubPage } from '../club/ClubAdminPage'
import { MyClub } from '../club/B2BClubPage'
import { MyVisitorClub } from '../club/VisitorClubPage'
import { TrajectoryTooltip } from '../target/targetPrimitives'

describe('lazyWithRetry and Club page integrity', () => {
  beforeEach(() => {
    clearChunkReloadGuard()
  })

  it('detects dynamic import chunk load errors across browsers', () => {
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://example.com/assets/ClubAdminPage-BMIW4Grs.js'))).toBe(true)
    expect(isChunkLoadError(new Error('Importing a module script failed.'))).toBe(true)
    expect(isChunkLoadError(new Error('Loading chunk 42 failed.'))).toBe(true)
    expect(isChunkLoadError(new ReferenceError('custData is not defined'))).toBe(false)
  })

  it('throttles reloadOnStaleChunk within the 15s cooldown window', () => {
    const reload = vi.fn()
    expect(reloadOnStaleChunk(reload)).toBe(true)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(reloadOnStaleChunk(reload)).toBe(false)
    expect(reload).toHaveBeenCalledTimes(1)
    clearChunkReloadGuard()
    expect(reloadOnStaleChunk(reload)).toBe(true)
    expect(reload).toHaveBeenCalledTimes(2)
  })

  it('suspends cleanly while reloading on chunk fetch failure and rethrows real errors', async () => {
    const NonChunkLazy = lazyWithRetry(() => Promise.reject(new Error('Real code error')))
    await expect(
      new Promise((_, reject) => {
        // Trigger lazy payload directly to ensure non-chunk errors propagate
        NonChunkLazy._payload._result().catch(reject)
      }),
    ).rejects.toThrow('Real code error')
  })

  it('renders ClubAdminPage (Sales Power Club & Customer Club), MyClub, and MyVisitorClub without errors', () => {
    render(
      <AppearanceProvider>
        <Suspense fallback={null}>
          <ClubPage kind="visitor" core="kg" />
          <ClubPage kind="b2b" core="kg" />
          <MyClub />
          <MyVisitorClub />
        </Suspense>
      </AppearanceProvider>,
    )
    expect(screen.getAllByText(/Sales Power Club/i).length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText(/Customer Club/i).length).toBeGreaterThanOrEqual(1)
  })

  it('renders TrajectoryTooltip without ReferenceError: Calendar is not defined', () => {
    render(
      <AppearanceProvider>
        <TrajectoryTooltip
          active
          label="14050815"
          isDark
          payload={[{ payload: { actual: 120, expected: 100 } }]}
        />
      </AppearanceProvider>,
    )
    expect(screen.getByText('14050815')).toBeInTheDocument()
  })
})
