import { useEffect, useState } from 'react'
import { clearOfflineSnapshots } from './lib/offlineCache'

export const UNAUTHORIZED = 'sr-unauthorized'
const DEVICE_ID_KEY = 'sr_device_id'

export function getDeviceId() {
  try {
    let id = window.localStorage.getItem(DEVICE_ID_KEY)
    if (!id) {
      id = typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
      window.localStorage.setItem(DEVICE_ID_KEY, id)
    }
    return id
  } catch {
    return ''
  }
}

const deviceHeaders = () => {
  const id = getDeviceId()
  return id ? { 'X-Device-Id': id } : {}
}
const detailOf = (d) => (typeof d === 'string' ? d : Array.isArray(d) ? d.map((x) => x.msg).filter(Boolean).join('، ') : '')
const reject = async (res) => {
  if (res.status === 401) window.dispatchEvent(new Event(UNAUTHORIZED))
  const data = await res.json().catch(() => ({}))
  throw Object.assign(new Error(detailOf(data.detail) || `${res.status}`), { status: res.status })
}

const GET_CACHE = new Map()
const INFLIGHT = new Map()
const GET_TTL_MS = 15000

const buildUrl = (path, params = {}) => {
  const pairs = Object.entries(params).filter(([, v]) => v !== '' && v != null).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => [k, x]) : [[k, v]]))
  const qs = new URLSearchParams(pairs).toString()
  return `/api${path}${qs ? `?${qs}` : ''}`
}

/**
 * @template T
 * @param {string} path
 * @param {Record<string, string | number | boolean | Array<string | number> | null | undefined>} [params]
 * @returns {Promise<T>}
 */
const NO_CACHE_PATHS = new Set(['/bi-sync/status', '/sync-status', '/admin/login-alerts', '/admin/login-alerts/config'])

export async function get(path, params = {}, signal) {
  const url = buildUrl(path, params)
  const noCache = NO_CACHE_PATHS.has(path)
  const hit = GET_CACHE.get(url)
  if (hit && Date.now() - hit.ts < GET_TTL_MS && !noCache) {
    return hit.data
  }
  if (!signal && INFLIGHT.has(url)) return INFLIGHT.get(url)
  const req = fetch(url, { ...(signal ? { signal } : {}), headers: deviceHeaders() }).then(async (res) => {
    if (!res.ok) await reject(res)
    const data = await res.json()
    if (!noCache) {
      if (GET_CACHE.size > 120) GET_CACHE.delete(GET_CACHE.keys().next().value)
      GET_CACHE.set(url, { data, ts: Date.now() })
    }
    return data
  }).finally(() => {
    if (!signal) INFLIGHT.delete(url)
  })
  if (!signal) INFLIGHT.set(url, req)
  return req
}

const PRESERVE_CACHE_PREFIXES = ['/chat', '/intelligence/views']

// JSON mutation (POST/PATCH/DELETE). Errors keep the backend `detail` text as the message; 401 signs the user out like get().
export async function send(method, path, body, { tolerate409 = false } = {}) {
  const headers = { ...deviceHeaders(), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) }
  const res = await fetch(`/api${path}`, {
    method,
    headers,
    ...(body !== undefined && { body: JSON.stringify(body) }),
  })
  if (res.ok) {
    const preserveCache = PRESERVE_CACHE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))
    if (!preserveCache) {
      GET_CACHE.clear()
    }
    return res.json().catch(() => ({}))
  }
  if (tolerate409 && res.status === 409) return res
  return reject(res)
}

export const post = (path) => send('POST', path, undefined, { tolerate409: true }).then((res) => res.status)

export const postJson = (path, body) => send('POST', path, body)

export async function uploadFile(path, file, params = {}) {
  const url = buildUrl(path, params)
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      ...deviceHeaders(),
      'Content-Type': 'application/octet-stream',
    },
    body: file,
  })
  if (res.ok) {
    GET_CACHE.clear()
    return res.json().catch(() => ({}))
  }
  return reject(res)
}

export async function login(username, password) {
  const device_id = getDeviceId()
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...deviceHeaders() },
    body: JSON.stringify({ username, password, device_id }),
  })
  if (res.ok) return null
  const body = await res.json().catch(() => ({}))
  return typeof body.detail === 'string' ? body.detail : 'ورود ناموفق بود'
}

export const logout = () => {
  clearOfflineSnapshots()
  return fetch('/api/auth/logout', { method: 'POST' }).catch(() => {})
}

/**
 * @template T
 * @param {string} path
 * @param {Record<string, unknown>} [params]
 * @param {boolean} [enabled]
 * @returns {{ data: T | null, error: Error | null, loading: boolean }}
 */
export function useApi(path, params, enabled = true) {
  const [state, setState] = useState({ data: null, error: null, errorStatus: null, loading: true })
  const key = path + JSON.stringify(params)
  useEffect(() => {
    if (!enabled || !path) return undefined
    let cancelled = false
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
    setState((s) => ({ ...s, loading: true }))
    get(path, params, controller?.signal)
      .then((data) => {
        if (!cancelled) setState({ data, error: null, errorStatus: null, loading: false })
      })
      .catch((e) => {
        if (e?.name === 'AbortError') return
        if (!cancelled) {
          setState((s) => ({ data: s.data, error: e.message, errorStatus: e.status ?? null, loading: false }))
        }
      })
    return () => {
      cancelled = true
      controller?.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled])
  return state
}
