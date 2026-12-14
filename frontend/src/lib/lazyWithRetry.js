import { lazy } from 'react'

const RELOAD_KEY = 'sr_chunk_reload_ts'
const RELOAD_COOLDOWN_MS = 15000

/**
 * Detect browser dynamic-import / Vite preload failures caused by stale hashed chunk URLs after deploy.
 */
export function isChunkLoadError(err) {
  const msg = String(err?.message || err || '')
  return (
    /Failed to fetch dynamically imported module/i.test(msg) ||
    /Importing a module script failed/i.test(msg) ||
    /error loading dynamically imported module/i.test(msg) ||
    /Loading chunk [\w-]+ failed/i.test(msg) ||
    /Loading CSS chunk [\w-]+ failed/i.test(msg)
  )
}

/**
 * Reload once within the cooldown window so the tab fetches the latest index.html and asset manifest.
 */
export function reloadOnStaleChunk(reloadFn = () => window.location.reload()) {
  if (typeof window === 'undefined') return false
  try {
    const now = Date.now()
    const last = Number(window.sessionStorage.getItem(RELOAD_KEY) || 0)
    if (!last || now - last > RELOAD_COOLDOWN_MS) {
      window.sessionStorage.setItem(RELOAD_KEY, String(now))
      reloadFn()
      return true
    }
  } catch {
    // Ignore sessionStorage restrictions
  }
  return false
}

export function clearChunkReloadGuard() {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.removeItem(RELOAD_KEY)
  } catch {
    // Ignore sessionStorage restrictions
  }
}

export function lazyWithRetry(importer) {
  return lazy(() =>
    importer().catch((err) => {
      if (isChunkLoadError(err) && reloadOnStaleChunk()) {
        // Keep Suspense pending while the browser reloads the updated page
        return new Promise(() => {})
      }
      throw err
    }),
  )
}
