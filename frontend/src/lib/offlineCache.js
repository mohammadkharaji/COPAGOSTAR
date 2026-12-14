import { useEffect, useState } from 'react'

const SNAPSHOT_PREFIX = 'sr_offline_snap_v1:'
const DEFAULT_MAX_AGE_MS = 7 * 24 * 3600 * 1000

export function saveOfflineSnapshot(scopeKey, data) {
  if (!scopeKey || data == null || typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(
      `${SNAPSHOT_PREFIX}${scopeKey}`,
      JSON.stringify({ savedAt: Date.now(), data }),
    )
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function loadOfflineSnapshot(scopeKey, maxAgeMs = DEFAULT_MAX_AGE_MS) {
  if (!scopeKey || typeof localStorage === 'undefined') return null
  try {
    const raw = localStorage.getItem(`${SNAPSHOT_PREFIX}${scopeKey}`)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || parsed.data == null) return null
    if (typeof parsed.savedAt === 'number' && Date.now() - parsed.savedAt > maxAgeMs) {
      localStorage.removeItem(`${SNAPSHOT_PREFIX}${scopeKey}`)
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export function clearOfflineSnapshots() {
  if (typeof localStorage === 'undefined') return
  try {
    const toRemove = []
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i)
      if (k && k.startsWith(SNAPSHOT_PREFIX)) toRemove.push(k)
    }
    toRemove.forEach((k) => localStorage.removeItem(k))
  } catch {
    // Ignore storage access errors
  }
}

export function useOfflineStatus() {
  const [offline, setOffline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine === false : false))

  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const onOffline = () => setOffline(true)
    const onOnline = () => setOffline(false)
    window.addEventListener('offline', onOffline)
    window.addEventListener('online', onOnline)
    return () => {
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('online', onOnline)
    }
  }, [])

  return offline
}
