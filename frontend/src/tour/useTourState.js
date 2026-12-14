import { useCallback, useEffect, useState } from 'react'
import { get, postJson } from '../api'
import { TOUR_VERSIONS } from './tourSteps'

const STORAGE_PREFIX = 'sr_tour_progress_v1_'

function storageKeyFor(user) {
  const norm = String(user || 'anon').trim().toLowerCase() || 'anon'
  return `${STORAGE_PREFIX}${norm}`
}

function readLocal(user) {
  try {
    const raw = localStorage.getItem(storageKeyFor(user))
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeLocal(user, data) {
  try {
    localStorage.setItem(storageKeyFor(user), JSON.stringify(data || {}))
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Hybrid tour state manager: instant localStorage read/write + cross-device sync via `/api/tour/*`.
 */
export function useTourState(user) {
  const [progress, setProgress] = useState(() => readLocal(user))
  const [readyUser, setReadyUser] = useState(null)
  const serverReady = Boolean(user && readyUser === user)

  useEffect(() => {
    setProgress(readLocal(user))
    if (!user) return undefined

    let cancelled = false
    get('/tour/state')
      .then((res) => {
        if (cancelled || !res || typeof res.tours !== 'object' || !res.tours) return
        setProgress((prev) => {
          const merged = { ...prev, ...res.tours }
          writeLocal(user, merged)
          return merged
        })
        setReadyUser(user)
      })
      .catch(() => {
        // Offline or unit-test environment without mocked /tour/state -> remain quiet without extra state churn
      })
    return () => {
      cancelled = true
    }
  }, [user])

  const isTourUnseen = useCallback(
    (tourId) => {
      const entry = progress?.[tourId]
      if (!entry) return true
      const currentVer = TOUR_VERSIONS[tourId] || 1
      if (Number(entry.version || 1) < currentVer) return true
      return entry.status !== 'completed' && entry.status !== 'skipped'
    },
    [progress],
  )

  const markTour = useCallback(
    (tourId, status = 'completed', lastStep = 0) => {
      const version = TOUR_VERSIONS[tourId] || 1
      const entry = {
        tour_id: tourId,
        status,
        version,
        last_step: lastStep,
        updated_at: new Date().toISOString(),
      }
      setProgress((prev) => {
        const next = { ...prev, [tourId]: entry }
        writeLocal(user, next)
        return next
      })
      if (user) {
        postJson('/tour/state', {
          tour_id: tourId,
          status,
          version,
          last_step: lastStep,
        }).catch(() => {
          // Local state stays preserved even if offline
        })
      }
    },
    [user],
  )

  const resetTours = useCallback(
    (tourId = null) => {
      setProgress((prev) => {
        const next = tourId ? { ...prev } : {}
        if (tourId) delete next[tourId]
        writeLocal(user, next)
        return next
      })
      if (user) {
        postJson('/tour/reset', tourId ? { tour_id: tourId } : {}).catch(() => {})
      }
    },
    [user],
  )

  return {
    progress,
    serverReady,
    isTourUnseen,
    markTour,
    resetTours,
  }
}
