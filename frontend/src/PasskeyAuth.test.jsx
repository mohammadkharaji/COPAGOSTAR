import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@simplewebauthn/browser', () => ({
  browserSupportsWebAuthn: vi.fn(() => true),
  startAuthentication: vi.fn(),
  startRegistration: vi.fn(),
}))

vi.mock('qrcode', () => ({
  default: { toDataURL: vi.fn(async () => 'data:image/png;base64,FAKEQR') },
  toDataURL: vi.fn(async () => 'data:image/png;base64,FAKEQR'),
}))

import {
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration,
} from '@simplewebauthn/browser'
import { AppearanceProvider } from './AppearanceContext'
import LoginPage from './LoginPage'
import PasskeyEnrollPage from './PasskeyEnrollPage'
import PasskeyOnboardingModal from './passkey/PasskeyOnboardingModal'
import * as apiMod from './api'

function renderLogin(onSuccess = vi.fn()) {
  render(
    <AppearanceProvider>
      <LoginPage onSuccess={onSuccess} />
    </AppearanceProvider>,
  )
  return { onSuccess }
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  browserSupportsWebAuthn.mockReturnValue(true)
  startAuthentication.mockReset()
  startRegistration.mockReset()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('LoginPage Passkey & Emergency Admin OTP flows', () => {
  it('completes passwordless Passkey login flow and invokes onSuccess', async () => {
    const optSpy = vi.spyOn(apiMod, 'passkeyLoginOptions').mockResolvedValue({
      challenge_id: 'chal-123',
      options: { challenge: 'abc', rpId: 'copadash.amadehlaziz.com', userVerification: 'required' },
    })
    const fakeCred = { id: 'cred-b64', rawId: 'cred-b64', type: 'public-key', response: {} }
    startAuthentication.mockResolvedValue(fakeCred)
    const verSpy = vi.spyOn(apiMod, 'passkeyLoginVerify').mockResolvedValue({ ok: true })

    const { onSuccess } = renderLogin()

    fireEvent.change(screen.getByLabelText('نام کاربری'), { target: { value: 'mgr.face' } })
    fireEvent.click(screen.getByRole('button', { name: /ورود با چهره \/ کلید عبور/ }))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1))
    expect(optSpy).toHaveBeenCalledWith('mgr.face')
    expect(startAuthentication).toHaveBeenCalledWith({
      optionsJSON: { challenge: 'abc', rpId: 'copadash.amadehlaziz.com', userVerification: 'required' },
    })
    expect(verSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        challenge_id: 'chal-123',
        credential: fakeCred,
      }),
    )
  })

  it('switches automatically to Passkey mode when password login returns PASSKEY_REQUIRED', async () => {
    vi.spyOn(apiMod, 'login').mockResolvedValue({
      code: 'PASSKEY_REQUIRED',
      message: 'ورود برای این نقش فقط با تشخیص چهره / کلید عبور (Passkey) مجاز است.',
    })
    const { onSuccess } = renderLogin()

    fireEvent.change(screen.getByLabelText('نام کاربری'), { target: { value: 'mgr.req' } })
    fireEvent.change(screen.getByLabelText('رمز عبور'), { target: { value: 'Secret1234' } })
    fireEvent.click(screen.getByRole('button', { name: /ورود به داشبورد مدیریتی/ }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('ورود برای این نقش فقط با تشخیص چهره')
    })
    const passkeyTab = screen.getByRole('tab', { name: /چهره \/ کلید عبور/ })
    expect(passkeyTab).toHaveAttribute('aria-selected', 'true')
    expect(onSuccess).not.toHaveBeenCalled()
  })

  it('maps WebAuthn NotAllowedError to a clear Persian cancellation message', async () => {
    vi.spyOn(apiMod, 'passkeyLoginOptions').mockResolvedValue({
      challenge_id: 'chal-cancel',
      options: { challenge: 'xyz' },
    })
    const err = new Error('User cancelled')
    err.name = 'NotAllowedError'
    startAuthentication.mockRejectedValue(err)

    const { onSuccess } = renderLogin()
    fireEvent.change(screen.getByLabelText('نام کاربری'), { target: { value: 'mgr.face' } })
    fireEvent.click(screen.getByRole('button', { name: /ورود با چهره \/ کلید عبور/ }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('لغو شد یا زمان آن به پایان رسید')
    })
    expect(onSuccess).not.toHaveBeenCalled()
  })

  it('handles Emergency Admin OTP request, 6-digit OTP verification, and never persists request_token in storage', async () => {
    vi.useFakeTimers()
    const secretReqToken = 'opaque-secret-req-token-987654321'
    const reqSpy = vi.spyOn(apiMod, 'requestPasskeyOtp').mockResolvedValue({
      ok: true,
      request_token: secretReqToken,
      expires_in: 900,
      message: 'درخواست شما برای مدیر سامانه ارسال شد',
    })
    const pollSpy = vi.spyOn(apiMod, 'pollPasskeyOtp').mockResolvedValue({ status: 'otp_issued' })
    const verifySpy = vi.spyOn(apiMod, 'verifyPasskeyOtp').mockResolvedValue({ ok: true })

    const { onSuccess } = renderLogin()

    fireEvent.change(screen.getByLabelText('نام کاربری'), { target: { value: 'mgr.otp' } })
    fireEvent.click(screen.getByRole('tab', { name: /چهره \/ کلید عبور/ }))
    fireEvent.click(screen.getByRole('button', { name: /اسکن وصل نشد/ }))

    fireEvent.change(screen.getByPlaceholderText(/علت/), { target: { value: 'بلوتوث قطع است' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /ارسال درخواست به مدیر سامانه/ }))
    })

    expect(reqSpy).toHaveBeenCalledWith('mgr.otp', 'بلوتوث قطع است')
    // request_token must NEVER be persisted in localStorage or sessionStorage
    expect(JSON.stringify(localStorage)).not.toContain(secretReqToken)
    expect(JSON.stringify(sessionStorage)).not.toContain(secretReqToken)

    // Advance 3s poll -> otp_issued reveals 6-digit OTP input
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3100)
    })
    expect(pollSpy).toHaveBeenCalledWith(secretReqToken, expect.any(String))

    const otpInput = screen.getByLabelText('کد تأیید ۶ رقمی')
    fireEvent.change(otpInput, { target: { value: '482910' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /تأیید کد و ورود/ }))
    })

    expect(verifySpy).toHaveBeenCalledWith(secretReqToken, '482910', expect.any(String))
    expect(onSuccess).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(localStorage)).not.toContain(secretReqToken)
  })

  it('auto-logs in when Emergency Admin direct approval returns status approved on poll', async () => {
    vi.useFakeTimers()
    const secretReqToken = 'direct-approve-token-123456789'
    vi.spyOn(apiMod, 'requestPasskeyOtp').mockResolvedValue({
      ok: true,
      request_token: secretReqToken,
      expires_in: 900,
    })
    const pollSpy = vi.spyOn(apiMod, 'pollPasskeyOtp').mockResolvedValue({ status: 'approved', ok: true })

    const { onSuccess } = renderLogin()
    fireEvent.change(screen.getByLabelText('نام کاربری'), { target: { value: 'mgr.direct' } })
    fireEvent.click(screen.getByRole('tab', { name: /چهره \/ کلید عبور/ }))
    fireEvent.click(screen.getByRole('button', { name: /اسکن وصل نشد/ }))

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /ارسال درخواست به مدیر سامانه/ }))
    })
    expect(JSON.stringify(localStorage)).not.toContain(secretReqToken)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3100)
    })

    expect(pollSpy).toHaveBeenCalledWith(secretReqToken, expect.any(String))
    expect(onSuccess).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(localStorage)).not.toContain(secretReqToken)
  })
})

describe('PasskeyEnrollPage QR enrollment flow', () => {
  it('immediately strips query param via history.replaceState, validates via POST status, and completes registration', async () => {
    window.history.pushState(null, '', '/?passkey_enroll=tok123')
    const replaceSpy = vi.spyOn(window.history, 'replaceState')

    const statusSpy = vi.spyOn(apiMod, 'passkeyEnrollStatus').mockResolvedValue({
      valid: true,
      username: 'mgr.qr',
      display_name: 'مدیر موبایل',
      expires_at: '2026-12-15T15:00:00',
    })
    const optSpy = vi.spyOn(apiMod, 'passkeyEnrollOptions').mockResolvedValue({
      challenge_id: 'reg-chal-1',
      options: { challenge: 'reg-abc', rp: { id: 'copadash.amadehlaziz.com' } },
    })
    const fakeAttestation = { id: 'new-cred-1', rawId: 'new-cred-1', type: 'public-key', response: {} }
    startRegistration.mockResolvedValue(fakeAttestation)
    const verSpy = vi.spyOn(apiMod, 'passkeyEnrollVerify').mockResolvedValue({
      ok: true,
      passkey: { id: 7, label: 'آیفون شخصی' },
    })

    const onDone = vi.fn()
    render(<PasskeyEnrollPage token="tok123" onDone={onDone} />)

    expect(replaceSpy).toHaveBeenCalledWith(null, '', '/')
    expect(window.location.search).toBe('')

    await waitFor(() => expect(screen.getByText('مدیر موبایل')).toBeInTheDocument())
    expect(statusSpy).toHaveBeenCalledWith('tok123')

    fireEvent.change(screen.getByLabelText(/نام این دستگاه/), { target: { value: 'آیفون شخصی' } })
    fireEvent.click(screen.getByRole('button', { name: /ثبت چهره \/ کلید عبور روی این گوشی/ }))

    await waitFor(() => {
      expect(screen.getByText('چهره / کلید عبور با موفقیت ثبت شد')).toBeInTheDocument()
    })
    expect(optSpy).toHaveBeenCalledWith('tok123')
    expect(startRegistration).toHaveBeenCalledWith({
      optionsJSON: { challenge: 'reg-abc', rp: { id: 'copadash.amadehlaziz.com' } },
    })
    expect(verSpy).toHaveBeenCalledWith({
      token: 'tok123',
      challenge_id: 'reg-chal-1',
      credential: fakeAttestation,
      label: 'آیفون شخصی',
    })
  })

  it('renders a clear Persian error state for expired or invalid tokens', async () => {
    vi.spyOn(apiMod, 'passkeyEnrollStatus').mockRejectedValue(
      new Error('مهلت استفاده از این لینک به پایان رسیده است'),
    )
    render(<PasskeyEnrollPage token="expired-tok" onDone={vi.fn()} />)

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('مهلت استفاده از این لینک به پایان رسیده است')
    })
  })
})

describe('PasskeyOnboardingModal', () => {
  it('does NOT render when passkey_policy is off, superadmin is true, or passkey_count > 0', () => {
    const { rerender } = render(
      <PasskeyOnboardingModal
        me={{ user: 'u1', superadmin: false, passkey_policy: 'off', passkey_count: 0, passkey_bypass_active: false }}
        onEnrolled={vi.fn()}
        onLogout={vi.fn()}
      />,
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    rerender(
      <PasskeyOnboardingModal
        me={{ user: 'admin', superadmin: true, passkey_policy: 'required', passkey_count: 0, passkey_bypass_active: false }}
        onEnrolled={vi.fn()}
        onLogout={vi.fn()}
      />,
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    rerender(
      <PasskeyOnboardingModal
        me={{ user: 'u2', superadmin: false, passkey_policy: 'required', passkey_count: 1, passkey_bypass_active: false }}
        onEnrolled={vi.fn()}
        onLogout={vi.fn()}
      />,
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('renders with dismiss button in optional mode and persists dismissal to sessionStorage', () => {
    render(
      <PasskeyOnboardingModal
        me={{ user: 'mgr.opt', superadmin: false, passkey_policy: 'optional', passkey_count: 0, passkey_bypass_active: false }}
        onEnrolled={vi.fn()}
        onLogout={vi.fn()}
      />,
    )
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    const dismissBtn = screen.getByRole('button', { name: /فعلاً بعداً یادآوری کن/ })
    fireEvent.click(dismissBtn)

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(sessionStorage.getItem('sr_passkey_onboard_dismissed_mgr.opt')).toBe('1')
  })

  it('enforces mandatory mode when required and no bypass, and allows dismiss when passkey_bypass_active is true', () => {
    const onLogout = vi.fn()
    const { rerender } = render(
      <PasskeyOnboardingModal
        me={{ user: 'mgr.req', superadmin: false, passkey_policy: 'required', passkey_count: 0, passkey_bypass_active: false }}
        onEnrolled={vi.fn()}
        onLogout={onLogout}
      />,
    )
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /فعلاً بعداً یادآوری کن/ })).not.toBeInTheDocument()

    // Escape and backdrop click do not dismiss mandatory modal
    fireEvent.keyDown(window, { key: 'Escape' })
    fireEvent.click(screen.getByRole('dialog'))
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /خروج از حساب/ }))
    expect(onLogout).toHaveBeenCalledTimes(1)

    // With passkey_bypass_active=true, dismiss button is shown and works
    rerender(
      <PasskeyOnboardingModal
        me={{ user: 'mgr.req', superadmin: false, passkey_policy: 'required', passkey_count: 0, passkey_bypass_active: true }}
        onEnrolled={vi.fn()}
        onLogout={onLogout}
      />,
    )
    const dismissBtn = screen.getByRole('button', { name: /فعلاً بعداً یادآوری کن/ })
    expect(dismissBtn).toBeInTheDocument()
    fireEvent.click(dismissBtn)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('completes direct device registration and invokes onEnrolled', async () => {
    const beginSpy = vi.spyOn(apiMod, 'beginMyPasskeyRegistration').mockResolvedValue({
      challenge_id: 'reg-onboard-1',
      options: { challenge: 'abc', rp: { id: 'copadash.amadehlaziz.com' } },
    })
    const fakeCred = { id: 'cred-onboard-1', rawId: 'cred-onboard-1', type: 'public-key', response: {} }
    startRegistration.mockResolvedValue(fakeCred)
    const finishSpy = vi.spyOn(apiMod, 'finishMyPasskeyRegistration').mockResolvedValue({
      ok: true,
      passkey: { id: 10, label: 'لپ‌تاپ مدیر' },
    })
    const onEnrolled = vi.fn()

    render(
      <PasskeyOnboardingModal
        me={{ user: 'mgr.dev', superadmin: false, passkey_policy: 'optional', passkey_count: 0, passkey_bypass_active: false }}
        onEnrolled={onEnrolled}
        onLogout={vi.fn()}
      />,
    )

    fireEvent.change(screen.getByLabelText(/نام دستگاه/), { target: { value: 'لپ‌تاپ مدیر' } })
    fireEvent.click(screen.getByRole('button', { name: /ثبت روی همین دستگاه/ }))

    await waitFor(() => expect(onEnrolled).toHaveBeenCalledWith(1))
    expect(beginSpy).toHaveBeenCalledTimes(1)
    expect(startRegistration).toHaveBeenCalledWith({
      optionsJSON: { challenge: 'abc', rp: { id: 'copadash.amadehlaziz.com' } },
    })
    expect(finishSpy).toHaveBeenCalledWith({
      challenge_id: 'reg-onboard-1',
      credential: fakeCred,
      label: 'لپ‌تاپ مدیر',
    })
  })

  it('generates QR code and auto-completes via 3s polling when phone finishes enrollment', async () => {
    vi.useFakeTimers()
    const tokenSpy = vi.spyOn(apiMod, 'passkeyEnrollToken').mockResolvedValue({
      token: 'qr-tok-1',
      enroll_url: 'https://copadash.amadehlaziz.com/?passkey_enroll=qr-tok-1',
      expires_at: '2026-12-15T15:05:00',
      expires_in_seconds: 300,
    })
    const listSpy = vi
      .spyOn(apiMod, 'listMyPasskeys')
      .mockResolvedValueOnce({ policy: 'optional', passkeys: [] })
      .mockResolvedValueOnce({ policy: 'optional', passkeys: [{ id: 21, label: 'آیفون' }] })
    const onEnrolled = vi.fn()

    render(
      <PasskeyOnboardingModal
        me={{ user: 'mgr.qr', superadmin: false, passkey_policy: 'optional', passkey_count: 0, passkey_bypass_active: false }}
        onEnrolled={onEnrolled}
        onLogout={vi.fn()}
      />,
    )

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /اسکن QR با گوشی/ }))
    })
    expect(tokenSpy).toHaveBeenCalledWith(null, 300)
    expect(screen.getByAltText(/کد QR ثبت کلید عبور/)).toBeInTheDocument()

    // First 3s poll: still 0 passkeys
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3100)
    })
    expect(listSpy).toHaveBeenCalledTimes(1)
    expect(onEnrolled).not.toHaveBeenCalled()

    // Second 3s poll: 1 passkey found -> invokes onEnrolled(1) and closes
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3100)
    })
    expect(listSpy).toHaveBeenCalledTimes(2)
    expect(onEnrolled).toHaveBeenCalledWith(1)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
