import { useEffect, useState } from 'react'
import { accessEpoch, accessKey, clearOfflineSnapshots } from './lib/offlineCache'

export const UNAUTHORIZED = 'sr-unauthorized'
export const ACCESS_DENIED = 'sr-access-denied'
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
  if (res.status === 401) {
    resetSessionCache()
    window.dispatchEvent(new Event(UNAUTHORIZED))
  } else if (res.status === 403) {
    invalidateReports()
    clearOfflineSnapshots()
    window.dispatchEvent(new Event(ACCESS_DENIED))
  }
  const data = typeof res.json === 'function' ? await res.json().catch(() => ({})) : {}
  throw Object.assign(new Error(detailOf(data.detail) || `${res.status}`), {
    status: res.status,
    ...(data.code ? { code: data.code } : {}),
  })
}

const GET_CACHE = new Map()
const INFLIGHT = new Map()
const GET_TTL_MS = 15000
let session = 0
let revision = 0
let identity = ''

function invalidateReports() {
  revision++
  GET_CACHE.clear()
  INFLIGHT.clear()
}

export function resetSessionCache() {
  session++
  identity = ''
  invalidateReports()
  clearOfflineSnapshots()
}

function checkSession(started) {
  if (started !== session) throw new DOMException('Session changed', 'AbortError')
}

async function readSessionBody(res, started) {
  const data = typeof res.json === 'function' ? await res.json().catch(() => ({})) : {}
  checkSession(started)
  return data
}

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
const NO_CACHE_PATHS = new Set([
  '/auth/me',
  '/bi-sync/status',
  '/data-health',
  '/sync-status',
  '/admin/login-alerts',
  '/admin/login-alerts/config',
  '/profile/passkeys',
  '/profile/face',
  '/admin/passkeys',
  '/admin/passkeys/otp-requests',
  '/mobile/widget-pulse',
])

function attachConsumer(entry, signal) {
  const token = Symbol('consumer')
  entry.consumers.add(token)
  const detach = () => {
    entry.consumers.delete(token)
    if (entry.consumers.size === 0 && entry.controller) {
      entry.controller.abort()
    }
  }
  if (!signal) {
    return entry.promise.finally(() => { entry.consumers.delete(token) })
  }
  if (signal.aborted) {
    detach()
    return Promise.reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }))
  }
  return new Promise((resolve, rejectPromise) => {
    const onAbort = () => {
      detach()
      rejectPromise(Object.assign(new Error('Aborted'), { name: 'AbortError' }))
    }
    signal.addEventListener('abort', onAbort, { once: true })
    entry.promise.then(
      (val) => {
        signal.removeEventListener('abort', onAbort)
        entry.consumers.delete(token)
        resolve(val)
      },
      (err) => {
        signal.removeEventListener('abort', onAbort)
        entry.consumers.delete(token)
        rejectPromise(err)
      },
    )
  })
}

export async function get(path, params = {}, signal, retryAfterDenial = true) {
  const url = buildUrl(path, params)
  const noCache = NO_CACHE_PATHS.has(path) || path.startsWith('/admin/passkeys/users/')
  const hit = GET_CACHE.get(url)
  if (hit && Date.now() - hit.ts < GET_TTL_MS && !noCache) {
    return hit.data
  }
  const share = !noCache
  const existing = share ? INFLIGHT.get(url) : null
  if (existing && existing.session === session && existing.version === revision) {
    return attachConsumer(existing, signal)
  }
  const started = session
  const version = revision
  const epoch = accessEpoch
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
  const fetchSignal = share ? controller?.signal : signal
  const req = fetch(url, { signal: fetchSignal, headers: deviceHeaders(), cache: 'no-store' }).catch((error) => {
    checkSession(started)
    if (error instanceof TypeError) throw Object.assign(new Error(error.message), { networkError: true })
    throw error
  }).then(async (res) => {
    checkSession(started)
    if (!res.ok) await reject(res)
    const data = await res.json()
    checkSession(started)
    // A parallel 403 invalidated the authorization under which this request began.
    // Only replay safe reads, once, never replay a mutation or a different session.
    if (epoch !== accessEpoch) {
      if (retryAfterDenial) return get(path, params, signal, false)
      throw Object.assign(new Error('دسترسی تغییر کرده است. دوباره تلاش کنید.'), { status: 403 })
    }
    if (path === '/auth/me') {
      const next = accessKey(data)
      if (identity && identity !== next) resetSessionCache()
      identity = next
    }
    if (!noCache && version === revision) {
      if (GET_CACHE.size > 120) GET_CACHE.delete(GET_CACHE.keys().next().value)
      GET_CACHE.set(url, { data, ts: Date.now() })
    }
    return data
  }).finally(() => {
    const cur = INFLIGHT.get(url)
    if (cur && cur.promise === req) INFLIGHT.delete(url)
  })
  if (share) {
    const entry = { promise: req, controller, consumers: new Set(), session: started, version }
    INFLIGHT.set(url, entry)
    return attachConsumer(entry, signal)
  }
  return req
}

const PRESERVE_CACHE_PREFIXES = ['/chat', '/intelligence/views']

// JSON mutation (POST/PATCH/DELETE). Errors keep the backend `detail` text as the message; 401 signs the user out like get().
export async function send(method, path, body, { tolerate409 = false } = {}) {
  const started = session
  const headers = { ...deviceHeaders(), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) }
  const res = await fetch(`/api${path}`, {
    method,
    headers,
    ...(body !== undefined && { body: JSON.stringify(body) }),
  })
  checkSession(started)
  if (res.ok) {
    const preserveCache = PRESERVE_CACHE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))
    if (!preserveCache) {
      invalidateReports()
    }
    return readSessionBody(res, started)
  }
  if (tolerate409 && res.status === 409) return res
  return reject(res)
}

export const post = (path) => send('POST', path, undefined, { tolerate409: true }).then((res) => res.status)

export const postJson = (path, body) => send('POST', path, body)

export async function uploadFile(path, file, params = {}) {
  const started = session
  const url = buildUrl(path, params)
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      ...deviceHeaders(),
      'Content-Type': 'application/octet-stream',
    },
    body: file,
  })
  checkSession(started)
  if (res.ok) {
    invalidateReports()
    return readSessionBody(res, started)
  }
  return reject(res)
}

export async function login(username, password) {
  const started = session
  const device_id = getDeviceId()
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...deviceHeaders() },
    body: JSON.stringify({ username, password, device_id }),
  })
  const body = await readSessionBody(res, started)
  if (res.ok) {
    if (body && body.mfa_required === true) {
      return { mfaRequired: true, ...body }
    }
    resetSessionCache()
    return null
  }
  const message = typeof body.detail === 'string' ? body.detail : 'ورود ناموفق بود'
  if (body.code) {
    return { message, detail: message, code: body.code }
  }
  return message
}

export const logout = () => {
  resetSessionCache()
  return fetch('/api/auth/logout', { method: 'POST' }).catch(() => {})
}

// ---------- Passkey / WebAuthn & Emergency Admin OTP API ----------

async function passkeyPublicPost(path, body, { withDevice = false } = {}) {
  const started = session
  const res = await fetch(`/api${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(withDevice ? deviceHeaders() : {}),
    },
    body: JSON.stringify(body),
  })
  const data = await readSessionBody(res, started)
  if (!res.ok) {
    throw Object.assign(new Error(detailOf(data.detail) || 'خطا در ارتباط با سرور'), {
      status: res.status,
      ...(data.code ? { code: data.code } : {}),
    })
  }
  return data
}

export const passkeyLoginOptions = (username, mfaToken = null) =>
  passkeyPublicPost('/auth/passkey/login/options', {
    username,
    ...(mfaToken ? { mfa_token: mfaToken } : {}),
  })

export const passkeyLoginVerify = (challengeIdOrPayload, credential, domain = '', mfaToken = null) => {
  const payload =
    challengeIdOrPayload && typeof challengeIdOrPayload === 'object'
      ? challengeIdOrPayload
      : {
          challenge_id: challengeIdOrPayload,
          credential,
          domain,
          ...(mfaToken ? { mfa_token: mfaToken } : {}),
        }
  return passkeyPublicPost('/auth/passkey/login/verify', payload, { withDevice: true })
}

export const passkeyEnrollStatus = (token) =>
  passkeyPublicPost('/auth/passkey/enroll/status', { token })

export const passkeyEnrollOptions = (token) =>
  passkeyPublicPost('/auth/passkey/enroll/options', { token })

export const passkeyEnrollVerify = (tokenOrPayload, challengeId, credential, label = '') => {
  const payload =
    tokenOrPayload && typeof tokenOrPayload === 'object'
      ? tokenOrPayload
      : { token: tokenOrPayload, challenge_id: challengeId, credential, label }
  return passkeyPublicPost('/auth/passkey/enroll/verify', payload)
}

export const requestPasskeyOtp = (username, reason = '') =>
  passkeyPublicPost('/auth/passkey/otp/request', { username, reason }, { withDevice: true })

export const pollPasskeyOtp = (requestToken, domain = '') =>
  passkeyPublicPost('/auth/passkey/otp/poll', { request_token: requestToken, domain }, { withDevice: true })

export const verifyPasskeyOtp = (requestToken, otp, domain = '', mfaToken = null) =>
  passkeyPublicPost(
    '/auth/passkey/otp/verify',
    { request_token: requestToken, otp, domain, ...(mfaToken ? { mfa_token: mfaToken } : {}) },
    { withDevice: true },
  )

export const passkeyOtpRequest = requestPasskeyOtp
export const passkeyOtpPoll = pollPasskeyOtp
export const passkeyOtpVerify = verifyPasskeyOtp

export const passkeyEnrollToken = (userId = null, ttlSeconds = 300) =>
  send(
    'POST',
    '/auth/passkey/enroll-token',
    userId != null ? { user_id: userId, ttl_seconds: ttlSeconds } : { ttl_seconds: ttlSeconds },
  )

export const listMyPasskeys = () => get('/profile/passkeys')
export const getMyPasskeys = listMyPasskeys
export const createMyEnrollToken = (ttlSeconds = 300) => passkeyEnrollToken(null, ttlSeconds)
export const beginMyPasskeyRegistration = () => send('POST', '/profile/passkeys/register/options')
export const registerMyPasskeyOptions = beginMyPasskeyRegistration
export const finishMyPasskeyRegistration = (challengeIdOrPayload, credential, label = '') => {
  const payload =
    challengeIdOrPayload && typeof challengeIdOrPayload === 'object'
      ? challengeIdOrPayload
      : { challenge_id: challengeIdOrPayload, credential, label }
  return send('POST', '/profile/passkeys/register/verify', payload)
}
export const registerMyPasskeyVerify = finishMyPasskeyRegistration
export const deleteMyPasskey = (id) => send('DELETE', `/profile/passkeys/${id}`)

export const adminListPasskeys = () => get('/admin/passkeys')
export const adminListUserPasskeys = (userId) => get(`/admin/passkeys/users/${userId}`)
export const adminDeleteUserPasskey = (id) => send('DELETE', `/admin/passkeys/${id}`)
export const adminDeleteAllUserPasskeys = (userId) => send('DELETE', `/admin/passkeys/user/${userId}`)
export const adminCreateEnrollToken = (userId, ttlSeconds = 300) =>
  send('POST', `/admin/passkeys/users/${userId}/enroll-token`, { ttl_seconds: ttlSeconds })
export const adminSetPasskeyBypass = (userId, hours) =>
  send('POST', `/admin/passkeys/users/${userId}/bypass`, { hours })
export const adminListOtpRequests = (limit = 50) => get('/admin/passkeys/otp-requests', { limit })
export const adminApproveOtp = (id) => send('POST', `/admin/passkeys/otp-requests/${id}/approve-otp`)
export const adminApproveDirect = (id) => send('POST', `/admin/passkeys/otp-requests/${id}/approve-direct`)
export const adminRejectOtp = (id) => send('POST', `/admin/passkeys/otp-requests/${id}/reject`)

// ---------- Camera Face Recognition, Liveness & PC-to-Phone QR Auth API ----------

export const listMyFaces = () => get('/profile/face')

export const enrollFaceDirect = (frame1_b64, frame2_b64, label = '', action = 'turn_right') =>
  send('POST', '/profile/face/enroll/direct', {
    frame1: frame1_b64,
    frame2: frame2_b64,
    label,
    action,
  })

export const createFaceEnrollQr = (ttlSeconds = 300) =>
  send('POST', '/profile/face/enroll/qr', { ttl_seconds: ttlSeconds })

export const pollFaceEnroll = (pollToken) =>
  send('POST', '/profile/face/enroll/poll', { poll_token: pollToken })

export const deleteMyFace = (faceId) => send('DELETE', `/profile/face/${faceId}`)

export const faceProbeFrame = (payload) =>
  passkeyPublicPost('/auth/face/probe', payload, { withDevice: true })

export const faceSessionStatus = (token) =>
  passkeyPublicPost('/auth/face/session/status', { qr_token: token })

export const faceSessionSubmit = (token, frame1_b64, frame2_b64, label = '') =>
  passkeyPublicPost('/auth/face/session/submit', {
    qr_token: token,
    frame1: frame1_b64,
    frame2: frame2_b64,
    label,
  })

export const faceLoginStart = (mfaToken, ttlSeconds = 300) =>
  passkeyPublicPost(
    '/auth/face/login/start',
    { mfa_token: mfaToken, ttl_seconds: ttlSeconds },
    { withDevice: true },
  )

export const faceLoginDirect = (mfaToken, frame1_b64, frame2_b64, action = 'turn_right', domain = '') =>
  passkeyPublicPost(
    '/auth/face/login/direct',
    {
      mfa_token: mfaToken,
      frame1: frame1_b64,
      frame2: frame2_b64,
      action,
      domain: domain || (typeof window !== 'undefined' ? window.location.host : ''),
    },
    { withDevice: true },
  )

export const faceLoginPoll = (pollToken, domain = '') =>
  passkeyPublicPost(
    '/auth/face/login/poll',
    {
      poll_token: pollToken,
      domain: domain || (typeof window !== 'undefined' ? window.location.host : ''),
    },
    { withDevice: true },
  )

export const faceEnrollMfaDirect = (enrollMfaToken, frame1_b64, frame2_b64, label = '', domain = '') =>
  passkeyPublicPost(
    '/auth/face/enroll-mfa/direct',
    {
      enroll_mfa_token: enrollMfaToken,
      frame1_b64,
      frame2_b64,
      label,
      domain: domain || (typeof window !== 'undefined' ? window.location.host : ''),
    },
    { withDevice: true },
  )

export const faceEnrollMfaQr = (enrollMfaToken, ttlSeconds = 300) =>
  passkeyPublicPost(
    '/auth/face/enroll-mfa/qr',
    { enroll_mfa_token: enrollMfaToken, ttl_seconds: ttlSeconds },
    { withDevice: true },
  )

export const faceEnrollMfaPoll = (pollToken, domain = '') =>
  passkeyPublicPost(
    '/auth/face/enroll-mfa/poll',
    {
      poll_token: pollToken,
      domain: domain || (typeof window !== 'undefined' ? window.location.host : ''),
    },
    { withDevice: true },
  )

export const adminCreateFaceEnrollQr = (userId, ttlSeconds = 300) =>
  send('POST', `/admin/face/enroll-qr/${userId}`, { ttl_seconds: ttlSeconds })

export const adminDeleteAllUserFaces = (userId) => send('DELETE', `/admin/face/user/${userId}`)

// ---------- Email Password Reset API (never cached) ----------

export const requestPasswordReset = (username) =>
  passkeyPublicPost('/auth/password-reset/request', { username })

export const checkPasswordResetStatus = (token) =>
  passkeyPublicPost('/auth/password-reset/status', { token })

export const confirmPasswordReset = (token, newPassword) =>
  passkeyPublicPost('/auth/password-reset/confirm', { token, new_password: newPassword })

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
  const currentCore = params && typeof params === 'object' ? params.core : undefined
  const scopedReport = path === '/data-health' || path === '/inactive-customers' || path === '/club/visitor/team'
  useEffect(() => {
    if (!enabled || !path) return undefined
    let cancelled = false
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
    setState((s) => ({ ...s, loading: true }))
    get(path, params, controller?.signal)
      .then((data) => {
        if (!cancelled) setState({ key, core: currentCore, epoch: accessEpoch, data, error: null, errorStatus: null, loading: false })
      })
      .catch((e) => {
        if (!cancelled) {
          const discard = scopedReport || e.status === 401 || e.status === 403 || e.name === 'AbortError'
          setState((s) => ({ key, core: currentCore, data: discard ? null : s.data, error: e.message, errorStatus: e.status ?? null, networkError: !!e.networkError, loading: false }))
        }
      })
    return () => {
      cancelled = true
      controller?.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled])
  if ((scopedReport && state.key !== key) || (currentCore !== undefined && state.core !== undefined && state.core !== currentCore)) {
    return { data: null, error: null, loading: true }
  }
  return state
}
