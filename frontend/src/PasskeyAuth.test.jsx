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
import FaceAuthPage from './FaceAuthPage'
import FaceCameraCapture from './face/FaceCameraCapture'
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

describe('LoginPage 2FA (Passkey, Email OTP & Emergency Admin OTP) flows', () => {
  const mfaPayload = {
    mfaRequired: true,
    mfa_required: true,
    mfa_token: 'mfa-secret-tok-123456',
    username: 'mgr.face',
    display_name: 'مدیر تست',
    has_passkey: true,
    has_email: true,
    masked_email: 'mg***e@amadehlaziz.com',
    passkey_policy: 'optional',
  }

  async function goToStep2(username = 'mgr.face', override = {}) {
    vi.spyOn(apiMod, 'login').mockResolvedValue({ ...mfaPayload, username, ...override })
    const { onSuccess } = renderLogin()
    fireEvent.change(screen.getByLabelText('نام کاربری'), { target: { value: username } })
    fireEvent.change(screen.getByLabelText('رمز عبور'), { target: { value: 'Secret1234' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /ورود به داشبورد مدیریتی/ }))
    })
    expect(screen.getByText(/مرحله ۲: تأیید هویت دو مرحله‌ای/)).toBeInTheDocument()
    return { onSuccess }
  }

  it('transitions Step 1 -> Step 2 and completes Passkey 2FA verification', async () => {
    const optSpy = vi.spyOn(apiMod, 'passkeyLoginOptions').mockResolvedValue({
      challenge_id: 'chal-123',
      options: { challenge: 'abc', rpId: 'copadash.amadehlaziz.com', userVerification: 'required' },
    })
    const fakeCred = { id: 'cred-b64', rawId: 'cred-b64', type: 'public-key', response: {} }
    startAuthentication.mockResolvedValue(fakeCred)
    const verSpy = vi.spyOn(apiMod, 'passkeyLoginVerify').mockResolvedValue({ ok: true })

    const { onSuccess } = await goToStep2('mgr.face')

    fireEvent.click(screen.getByRole('button', { name: /تأیید با کلید عبور \(Passkey \/ QR موبایل\)/ }))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1))
    expect(optSpy).toHaveBeenCalledWith('mgr.face', 'mfa-secret-tok-123456')
    expect(startAuthentication).toHaveBeenCalledWith({
      optionsJSON: { challenge: 'abc', rpId: 'copadash.amadehlaziz.com', userVerification: 'required' },
    })
    expect(verSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        challenge_id: 'chal-123',
        credential: fakeCred,
        mfa_token: 'mfa-secret-tok-123456',
      }),
    )
    expect(JSON.stringify(localStorage)).not.toContain('mfa-secret-tok-123456')
    expect(JSON.stringify(sessionStorage)).not.toContain('mfa-secret-tok-123456')
  })

  it('has NO self-service Email OTP button in Step 2 and routes OTP strictly through Admin approval', async () => {
    await goToStep2('mgr.face')

    // Self-service Email OTP button must NOT exist
    expect(
      screen.queryByRole('button', { name: /ارسال کد یک‌بارمصرف \(OTP\) به ایمیل/ }),
    ).not.toBeInTheDocument()

    // Admin OTP drawer explains that 6-digit OTP is emailed after admin approval
    fireEvent.click(screen.getByRole('button', { name: /درخواست OTP \/ تأیید از ادمین/ }))
    expect(screen.getByText(/پس از تأیید ادمین/)).toBeInTheDocument()
    expect(screen.getByText('mg***e@amadehlaziz.com')).toBeInTheDocument()
  })

  it('maps WebAuthn NotAllowedError to a clear Persian cancellation message and allows going back', async () => {
    vi.spyOn(apiMod, 'passkeyLoginOptions').mockResolvedValue({
      challenge_id: 'chal-cancel',
      options: { challenge: 'xyz' },
    })
    const err = new Error('User cancelled')
    err.name = 'NotAllowedError'
    startAuthentication.mockRejectedValue(err)

    const { onSuccess } = await goToStep2('mgr.face')
    fireEvent.click(screen.getByRole('button', { name: /تأیید با کلید عبور \(Passkey \/ QR موبایل\)/ }))

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('لغو شد یا زمان آن به پایان رسید')
    })
    expect(onSuccess).not.toHaveBeenCalled()

    // Back button resets Step 2 to Step 1
    fireEvent.click(screen.getByRole('button', { name: /بازگشت به ورود/ }))
    expect(screen.getByLabelText('رمز عبور')).toBeInTheDocument()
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

    const { onSuccess } = await goToStep2('mgr.otp')

    fireEvent.click(screen.getByRole('button', { name: /درخواست OTP \/ تأیید از ادمین/ }))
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

    expect(verifySpy).toHaveBeenCalledWith(secretReqToken, '482910', expect.any(String), 'mfa-secret-tok-123456')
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

    const { onSuccess } = await goToStep2('mgr.direct')
    fireEvent.click(screen.getByRole('button', { name: /درخواست OTP \/ تأیید از ادمین/ }))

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
      fireEvent.click(screen.getByRole('button', { name: /ثبت Passkey با QR گوشی/ }))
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

  it('does NOT render when face_count > 0', () => {
    render(
      <PasskeyOnboardingModal
        me={{ user: 'u3', superadmin: false, passkey_policy: 'required', passkey_count: 0, face_count: 1, passkey_bypass_active: false }}
        onEnrolled={vi.fn()}
        onLogout={vi.fn()}
      />,
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('FaceAuthPage & LoginPage 2FA Face QR flows', () => {
  it('FaceAuthPage strips ?face_auth= URL, loads status, captures 2 frames, and submits', async () => {
    window.history.pushState(null, '', '/?face_auth=face-tok-abc')
    const replaceSpy = vi.spyOn(window.history, 'replaceState')

    const stopTrack = vi.fn()
    const fakeStream = { getTracks: () => [{ stop: stopTrack }] }
    const origMediaDevices = navigator.mediaDevices
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn(async () => fakeStream) },
    })
    const origGetContext = HTMLCanvasElement.prototype.getContext
    const origToDataURL = HTMLCanvasElement.prototype.toDataURL
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ drawImage: vi.fn() }))
    HTMLCanvasElement.prototype.toDataURL = vi.fn(() => 'data:image/jpeg;base64,RkFLRV9KUEVHX0ZST01fQ0FN')
    const origPlay = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = vi.fn(async () => {})

    try {
      const statusSpy = vi.spyOn(apiMod, 'faceSessionStatus').mockResolvedValue({
        kind: 'login',
        display_name: 'مدیر چهره',
        username: 'mgr.camera',
        liveness_action: 'turn_right',
        liveness_prompt_fa: 'سر خود را کمی به سمت راست بچرخانید',
        status: 'pending',
        expires_in: 300,
        models_ready: true,
      })
      const submitSpy = vi.spyOn(apiMod, 'faceSessionSubmit').mockResolvedValue({
        ok: true,
        kind: 'login',
        status: 'verified',
      })

      render(<FaceAuthPage token="face-tok-abc" onDone={vi.fn()} />)

      expect(replaceSpy).toHaveBeenCalledWith(null, '', '/')
      expect(window.location.search).toBe('')

      await waitFor(() => expect(screen.getByText('مدیر چهره')).toBeInTheDocument())
      expect(statusSpy).toHaveBeenCalledWith('face-tok-abc')

      const step1Btn = await screen.findByRole('button', { name: /ثبت تصویر اول \(روبه‌رو\)/ })
      fireEvent.click(step1Btn)

      expect(screen.getByText(/سر خود را کمی به سمت راست بچرخانید/)).toBeInTheDocument()
      const step2Btn = screen.getByRole('button', { name: /ثبت تصویر دوم و تأیید چهره/ })
      await act(async () => {
        fireEvent.click(step2Btn)
      })

      expect(submitSpy).toHaveBeenCalledWith(
        'face-tok-abc',
        'data:image/jpeg;base64,RkFLRV9KUEVHX0ZST01fQ0FN',
        'data:image/jpeg;base64,RkFLRV9KUEVHX0ZST01fQ0FN',
        '',
      )
      await waitFor(() => {
        expect(screen.getByText('چهره شما با موفقیت تأیید شد')).toBeInTheDocument()
      })
      expect(stopTrack).toHaveBeenCalled()
    } finally {
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: origMediaDevices })
      HTMLCanvasElement.prototype.getContext = origGetContext
      HTMLCanvasElement.prototype.toDataURL = origToDataURL
      HTMLMediaElement.prototype.play = origPlay
    }
  })

  it('LoginPage Step 2 renders primary Face QR button and auto-logs in on 2s faceLoginPoll approval', async () => {
    vi.useFakeTimers()
    const pollToken = 'face-poll-secret-token-999'
    vi.spyOn(apiMod, 'login').mockResolvedValue({
      mfaRequired: true,
      mfa_required: true,
      mfa_token: 'mfa-face-tok-123456',
      username: 'mgr.faceqr',
      display_name: 'مدیر دوربین',
      has_face: true,
      has_passkey: true,
      has_email: true,
      masked_email: 'mg***r@amadehlaziz.com',
      passkey_policy: 'optional',
    })
    const startSpy = vi.spyOn(apiMod, 'faceLoginStart').mockResolvedValue({
      session_id: 1,
      kind: 'login',
      qr_token: 'qr-tok-face-1',
      qr_url: 'https://copadash.amadehlaziz.com/?face_auth=qr-tok-face-1',
      poll_token: pollToken,
      liveness_action: 'turn_right',
      liveness_prompt_fa: 'سر خود را کمی به سمت راست بچرخانید',
      expires_in: 300,
    })
    const pollSpy = vi
      .spyOn(apiMod, 'faceLoginPoll')
      .mockResolvedValueOnce({ status: 'pending' })
      .mockResolvedValueOnce({ status: 'approved', ok: true })

    const { onSuccess } = renderLogin()
    fireEvent.change(screen.getByLabelText('نام کاربری'), { target: { value: 'mgr.faceqr' } })
    fireEvent.change(screen.getByLabelText('رمز عبور'), { target: { value: 'Secret1234' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /ورود به داشبورد مدیریتی/ }))
    })

    const faceBtn = screen.getByRole('button', { name: /تأیید چهره با دوربین \(اندروید \/ آیفون \/ وب‌کم\)/ })
    await act(async () => {
      fireEvent.click(faceBtn)
    })

    expect(startSpy).toHaveBeenCalledWith('mfa-face-tok-123456')
    expect(screen.getByAltText(/کد QR تأیید چهره با گوشی/)).toBeInTheDocument()
    expect(JSON.stringify(localStorage)).not.toContain(pollToken)
    expect(JSON.stringify(sessionStorage)).not.toContain(pollToken)

    // First 2s poll -> pending
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2100)
    })
    expect(pollSpy).toHaveBeenCalledTimes(1)
    expect(onSuccess).not.toHaveBeenCalled()

    // Second 2s poll -> approved -> onSuccess()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2100)
    })
    expect(pollSpy).toHaveBeenCalledTimes(2)
    expect(pollSpy).toHaveBeenCalledWith(pollToken, expect.any(String))
    expect(onSuccess).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(localStorage)).not.toContain(pollToken)
  })

  it('enforces strict 3-step First-Time Login UI flow: Password -> Admin OTP -> Mandatory Face QR Enroll -> onSuccess', async () => {
    vi.useFakeTimers()
    const mfaTok = 'mfa-first-time-tok-111'
    const otpReqTok = 'otp-first-time-req-222'
    const enrollMfaTok = 'enroll-mfa-secret-333'
    const enrollPollTok = 'enroll-poll-secret-444'

    vi.spyOn(apiMod, 'login').mockResolvedValue({
      mfaRequired: true,
      mfa_required: true,
      first_time_enrollment: true,
      mfa_token: mfaTok,
      username: 'new.mgr',
      display_name: 'مدیر جدید',
      has_face: false,
      has_passkey: false,
      has_email: false,
      masked_email: '',
      passkey_policy: 'optional',
    })
    const reqOtpSpy = vi.spyOn(apiMod, 'requestPasskeyOtp').mockResolvedValue({
      ok: true,
      request_token: otpReqTok,
      expires_in: 900,
    })
    vi.spyOn(apiMod, 'pollPasskeyOtp').mockResolvedValue({ status: 'otp_issued' })
    const verifyOtpSpy = vi.spyOn(apiMod, 'verifyPasskeyOtp').mockResolvedValue({
      enroll_required: true,
      enroll_mfa_token: enrollMfaTok,
      username: 'new.mgr',
      display_name: 'مدیر جدید',
    })
    const enrollQrSpy = vi.spyOn(apiMod, 'faceEnrollMfaQr').mockResolvedValue({
      kind: 'enroll',
      qr_token: 'qr-enr-1',
      qr_url: 'https://copadash.amadehlaziz.com/?face_auth=qr-enr-1',
      poll_token: enrollPollTok,
      liveness_action: 'turn_right',
      liveness_prompt_fa: 'سر خود را کمی به سمت راست بچرخانید',
      expires_in: 300,
    })
    const enrollPollSpy = vi
      .spyOn(apiMod, 'faceEnrollMfaPoll')
      .mockResolvedValueOnce({ status: 'pending' })
      .mockResolvedValueOnce({ status: 'approved', ok: true, user: 'new.mgr' })

    const { onSuccess } = renderLogin()

    // Step 1: Password
    fireEvent.change(screen.getByLabelText('نام کاربری'), { target: { value: 'new.mgr' } })
    fireEvent.change(screen.getByLabelText('رمز عبور'), { target: { value: 'Secret1234' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /ورود به داشبورد مدیریتی/ }))
    })

    // Step 2: 3-step indicator & first-time OTP guidance shown, Admin OTP form auto-opened
    expect(screen.getByText(/برای ورود اول و فعال‌سازی تشخیص چهره/)).toBeInTheDocument()
    expect(screen.getByText('۱. رمز عبور ✓')).toBeInTheDocument()
    expect(screen.getByText('۲. تأیید OTP از ادمین')).toBeInTheDocument()
    expect(screen.getByText('۳. ثبت چهره با دوربین')).toBeInTheDocument()
    expect(onSuccess).not.toHaveBeenCalled()

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /ارسال درخواست به مدیر سامانه/ }))
    })
    expect(reqOtpSpy).toHaveBeenCalledWith('new.mgr', '')

    // Advance 3s poll -> otp_issued
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3100)
    })

    fireEvent.change(screen.getByLabelText('کد تأیید ۶ رقمی'), { target: { value: '123456' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /تأیید کد و ورود/ }))
    })
    expect(verifyOtpSpy).toHaveBeenCalledWith(otpReqTok, '123456', expect.any(String), mfaTok)
    // Must NOT enter dashboard yet!
    expect(onSuccess).not.toHaveBeenCalled()

    // Step 3: Mandatory Face Enrollment screen
    expect(screen.getByText(/مرحله ۳: ثبت چهره با دوربین/)).toBeInTheDocument()
    expect(screen.getByText('۲. تأیید OTP از ادمین ✓')).toBeInTheDocument()

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /اسکن QR با گوشی اندروید\/آیفون/ }))
    })
    expect(enrollQrSpy).toHaveBeenCalledWith(enrollMfaTok)
    expect(screen.getByAltText(/کد QR ثبت چهره با گوشی/)).toBeInTheDocument()

    // First 2s poll -> pending
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2100)
    })
    expect(enrollPollSpy).toHaveBeenCalledTimes(1)
    expect(onSuccess).not.toHaveBeenCalled()

    // Second 2s poll -> approved -> onSuccess()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2100)
    })
    expect(enrollPollSpy).toHaveBeenCalledTimes(2)
    expect(enrollPollSpy).toHaveBeenCalledWith(enrollPollTok, expect.any(String))
    expect(onSuccess).toHaveBeenCalledTimes(1)

    // No sensitive tokens persisted in storage
    expect(JSON.stringify(localStorage)).not.toContain(enrollMfaTok)
    expect(JSON.stringify(sessionStorage)).not.toContain(enrollMfaTok)
    expect(JSON.stringify(localStorage)).not.toContain(enrollPollTok)
  })

  it('FaceCameraCapture auto-captures Step 1 and Step 2 with zero clicks when faceProbeFrame returns ok: true', async () => {
    vi.useFakeTimers()
    const stopTrack = vi.fn()
    const fakeStream = { getTracks: () => [{ stop: stopTrack }] }
    const origMediaDevices = navigator.mediaDevices
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn(async () => fakeStream) },
    })
    const origGetContext = HTMLCanvasElement.prototype.getContext
    const origToDataURL = HTMLCanvasElement.prototype.toDataURL
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ drawImage: vi.fn() }))
    HTMLCanvasElement.prototype.toDataURL = vi.fn(() => 'data:image/jpeg;base64,QVVUT19DQVBUVVJFX0ZSQU1F')
    const origPlay = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = vi.fn(async () => {})

    try {
      const probeSpy = vi
        .spyOn(apiMod, 'faceProbeFrame')
        .mockResolvedValueOnce({
          ok: true,
          face_count: 1,
          yaw: 0.5,
          hint: 'عالی! ثابت بمانید — در حال ثبت خودکار...',
        })
        .mockResolvedValueOnce({
          ok: true,
          face_count: 1,
          yaw: 0.51,
          hint: 'عالی! ثابت بمانید — در حال ثبت خودکار...',
        })
        .mockResolvedValueOnce({
          ok: true,
          face_count: 1,
          yaw: 0.72,
          hint: 'تأیید شد! در حال ثبت تصویر دوم...',
        })
      const onCapture = vi.fn()

      render(
        <FaceCameraCapture
          probeAuth={{ mfa_token: 'mfa-auto-tok-1' }}
          onCapture={onCapture}
        />,
      )

      // Allow camera stream promise to resolve
      await act(async () => {
        await Promise.resolve()
        await Promise.resolve()
      })

      // Tick 1 (500ms): Step 1 ok streak = 1
      await act(async () => {
        await vi.advanceTimersByTimeAsync(520)
      })
      expect(probeSpy).toHaveBeenCalledTimes(1)
      expect(probeSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ step: 1, base_yaw: null, mfa_token: 'mfa-auto-tok-1' }),
      )
      expect(onCapture).not.toHaveBeenCalled()

      // Tick 2 (500ms): Step 1 ok streak = 2 -> auto-captures frame1 & advances to Step 2
      await act(async () => {
        await vi.advanceTimersByTimeAsync(520)
      })
      expect(probeSpy).toHaveBeenCalledTimes(2)
      expect(onCapture).not.toHaveBeenCalled()

      // Tick 3 (500ms): Step 2 ok -> auto-captures frame2 & invokes onCapture with ZERO clicks
      await act(async () => {
        await vi.advanceTimersByTimeAsync(520)
      })
      expect(probeSpy).toHaveBeenCalledTimes(3)
      expect(probeSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ step: 2, base_yaw: 0.51, mfa_token: 'mfa-auto-tok-1' }),
      )
      expect(onCapture).toHaveBeenCalledTimes(1)
      expect(onCapture).toHaveBeenCalledWith({
        frame1_b64: 'data:image/jpeg;base64,QVVUT19DQVBUVVJFX0ZSQU1F',
        frame2_b64: 'data:image/jpeg;base64,QVVUT19DQVBUVVJFX0ZSQU1F',
      })
      expect(stopTrack).toHaveBeenCalled()
    } finally {
      Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: origMediaDevices })
      HTMLCanvasElement.prototype.getContext = origGetContext
      HTMLCanvasElement.prototype.toDataURL = origToDataURL
      HTMLMediaElement.prototype.play = origPlay
    }
  })
})
