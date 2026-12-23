import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { get, login, logout, passkeyLoginOptions, postJson, uploadFile, useApi } from './api'
import { clearOfflineSnapshots, loadOfflineSnapshot, saveOfflineSnapshot, useReportSnapshot } from './lib/offlineCache'

const response = (data, status = 200) => ({ ok: status === 200, status, json: async () => data })
const account = { user: 'A', branches: ['east'] }
beforeEach(() => { vi.stubGlobal('fetch', vi.fn(async () => response({}))) })
afterEach(async () => {
  cleanup()
  await logout()
  clearOfflineSnapshots()
  vi.unstubAllGlobals()
})

it('clears health counts when switching cores and refreshes the same core without cached rows', async () => {
  fetch.mockResolvedValueOnce(response({ rows: 11 }))
    .mockResolvedValueOnce(response({ rows: 22 }))
    .mockResolvedValueOnce(response({ rows: 33 }))
  const { result, rerender } = renderHook(core => useApi('/data-health', { core }), { initialProps: 'kg' })
  await waitFor(() => expect(result.current.data?.rows).toBe(11))
  rerender('ch')
  expect(result.current.data).toBeNull()
  await waitFor(() => expect(result.current.data?.rows).toBe(22))
  rerender('kg')
  expect(result.current.data).toBeNull()
  await waitFor(() => expect(result.current.data?.rows).toBe(33))
})

it('retains same-session caching but requests a fresh principal and isolates scope changes', async () => {
  fetch.mockResolvedValueOnce(response(account)).mockResolvedValueOnce(response('east'))
    .mockResolvedValueOnce(response({ ...account, branches: ['west'] })).mockResolvedValueOnce(response('west'))
  await get('/auth/me')
  expect(await get('/sales')).toBe('east')
  expect(await get('/sales')).toBe('east')
  expect(await get('/auth/me')).toMatchObject({ branches: ['west'] })
  expect(await get('/sales')).toBe('west')
})

it.each(['logout', 'login', 401, 403])('invalidates report caches on %s', async (boundary) => {
  fetch.mockResolvedValueOnce(response('first'))
  await get('/sales')
  saveOfflineSnapshot('report', 'first')
  if (boundary === 'logout') await logout()
  else if (boundary === 'login') await login('B', 'fixture')
  else {
    fetch.mockResolvedValueOnce(response({}, boundary))
    await expect(get('/restricted')).rejects.toMatchObject({ status: boundary })
  }
  expect(loadOfflineSnapshot('report')).toBeNull()
  fetch.mockResolvedValueOnce(response('second'))
  expect(await get('/sales')).toBe('second')
})

it('discards a late response without removing the new in-flight request', async () => {
  let finishOld, finishNew
  fetch.mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve }))
  const old = get('/sales')
  await logout()
  fetch.mockImplementationOnce(() => new Promise(resolve => { finishNew = resolve }))
  const current = get('/sales')
  finishOld(response('old'))
  await expect(old).rejects.toMatchObject({ name: 'AbortError' })
  const duplicate = get('/sales')
  finishNew(response('new'))
  expect(await Promise.all([current, duplicate])).toEqual(['new', 'new'])
  expect(fetch).toHaveBeenCalledTimes(3)
})

it('never keeps protected data on a denied refresh', async () => {
  fetch.mockResolvedValueOnce(response('previous')).mockResolvedValueOnce(response({}, 403))
  const { result, rerender } = renderHook(v => useApi('/report', { v }), { initialProps: 1 })
  await waitFor(() => expect(result.current.data).toBe('previous'))
  rerender(2)
  await waitFor(() => expect(result.current.errorStatus).toBe(403))
  expect(result.current.data).toBeNull()
})

it('does not revive a late report after denial if revalidation fails, and retries parallel reads once', async () => {
  let finishReport, finishOther
  fetch.mockImplementationOnce(() => new Promise(resolve => { finishReport = resolve }))
    .mockImplementationOnce(() => new Promise(resolve => { finishOther = resolve }))
    .mockResolvedValueOnce(response({}, 403))
    .mockRejectedValueOnce(new TypeError('unreachable'))
    .mockRejectedValueOnce(new TypeError('unreachable'))
    .mockResolvedValueOnce(response('fresh'))
  const { result } = renderHook(() => {
    const state = useApi('/club/visitor/team', {})
    return { state, snapshot: useReportSnapshot(account, 'team', state) }
  })
  const other = get('/parallel')
  await expect(get('/denied')).rejects.toMatchObject({ status: 403 })
  await expect(get('/auth/me')).rejects.toMatchObject({ networkError: true })
  finishReport(response('stale'))
  await waitFor(() => expect(result.current.state.loading).toBe(false))
  expect(result.current.state.data).toBeNull()
  expect(result.current.snapshot).toBeNull()
  expect(loadOfflineSnapshot(JSON.stringify([JSON.stringify(account), 'team']))).toBeNull()
  finishOther(response('old'))
  expect(await other).toBe('fresh')
})

it.each([
  ['login', () => login('A', 'fixture')],
  ['passkey', () => passkeyLoginOptions('A')],
  ['mutation', () => postJson('/tickets', {})],
  ['upload', () => uploadFile('/upload', 'fixture')],
])('ignores a %s body decoded after the session changed', async (_, request) => {
  let finish
  const body = new Promise(resolve => { finish = resolve })
  fetch.mockResolvedValueOnce({ ok: true, json: () => body })
  const previous = request()
  await Promise.resolve()
  await logout()
  saveOfflineSnapshot('report', 'new session')
  finish({})
  await expect(previous).rejects.toMatchObject({ name: 'AbortError' })
  expect(loadOfflineSnapshot('report')?.data).toBe('new session')
})

it('does not copy a previous plan while the next query loads or when the server fails', async () => {
  const useReport = (plan) => {
    const state = useApi('/club/visitor/team', { plan, retry: plan === 1 ? 0 : 1 })
    const snapshot = useReportSnapshot(account, ['visitor_team', plan, null], state)
    return { state, snapshot }
  }
  fetch.mockResolvedValueOnce(response('first plan'))
    .mockRejectedValueOnce(new TypeError('network unavailable'))
    .mockResolvedValueOnce(response({}, 500))
  const { result, rerender } = renderHook(useReport, { initialProps: 1 })
  await waitFor(() => expect(result.current.state.data).toBe('first plan'))
  rerender(2)
  expect(result.current.state.data).toBeNull()
  await waitFor(() => expect(result.current.state.networkError).toBe(true))
  expect(result.current.snapshot).toBeNull()
  rerender(3)
  await waitFor(() => expect(result.current.state.errorStatus).toBe(500))
  expect(result.current.snapshot).toBeNull()
})

it('restores only the same offline account, permissions and query after a network error', () => {
  const failed = { error: 'offline', networkError: true }
  const { result, rerender } = renderHook(({ who, query, state }) => useReportSnapshot(who, query, state), {
    initialProps: { who: account, query: 'plan1:month1', state: { data: 'saved' } },
  })
  const check = (who, query, state = failed) => {
    rerender({ who, query, state })
    return result.current?.data
  }
  expect(check(account, 'plan1:month1')).toBe('saved')
  expect(check({ ...account, user: 'B' }, 'plan1:month1')).toBeUndefined()
  expect(check({ ...account, branches: [] }, 'plan1:month1')).toBeUndefined()
  expect(check(account, 'plan1:month1', { error: '403', errorStatus: 403 })).toBeUndefined()
  expect(check(account, 'plan1:month1', { error: '500', errorStatus: 500 })).toBeUndefined()
  check(account, 'plan1:month2', { loading: true, data: 'saved' })
  expect(check(account, 'plan1:month2')).toBeUndefined()
  expect(check(account, 'plan2:month1')).toBeUndefined()
})
