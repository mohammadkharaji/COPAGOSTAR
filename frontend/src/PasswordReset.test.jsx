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

import { AppearanceProvider } from './AppearanceContext'
import LoginPage from './LoginPage'
import PasswordResetPage from './PasswordResetPage'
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
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('LoginPage password reset & lockout recovery', () => {
  it('shows lockout callout on 429 error and submits password reset request', async () => {
    vi.spyOn(apiMod, 'login').mockResolvedValue('تلاش ناموفق زیاد بود؛ چند دقیقه بعد دوباره امتحان کنید')
    const resetSpy = vi.spyOn(apiMod, 'requestPasswordReset').mockResolvedValue({
      ok: true,
      message: 'در صورت ثبت ایمیل معتبر برای این نام کاربری، لینک بازیابی رمز عبور ارسال شد.',
    })

    renderLogin()
    fireEvent.change(screen.getByLabelText('نام کاربری'), { target: { value: 'locked.mgr' } })
    fireEvent.change(screen.getByLabelText('رمز عبور'), { target: { value: 'Wrong1234' } })

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /ورود به داشبورد مدیریتی/ }))
    })

    const lockoutBtn = screen.getByRole('button', {
      name: /حساب شما موقتاً قفل شده است؟ ارسال لینک بازیابی رمز به ایمیل/,
    })
    expect(lockoutBtn).toBeInTheDocument()

    fireEvent.click(lockoutBtn)

    expect(screen.getByText('بازیابی رمز عبور با ایمیل')).toBeInTheDocument()
    const resetInput = screen.getByLabelText('نام کاربری')
    expect(resetInput).toHaveValue('locked.mgr')

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /ارسال لینک بازیابی به ایمیل/ }))
    })

    expect(resetSpy).toHaveBeenCalledWith('locked.mgr')
    expect(
      screen.getByText(/در صورت ثبت ایمیل معتبر برای این نام کاربری، لینک بازیابی رمز عبور ارسال شد/),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /بازگشت به ورود/ }))
    expect(screen.getByRole('button', { name: /ورود به داشبورد مدیریتی/ })).toBeInTheDocument()
  })

  it('opens forgot-password panel from the button below login CTA', () => {
    renderLogin()
    fireEvent.change(screen.getByLabelText('نام کاربری'), { target: { value: 'ali.sales' } })
    fireEvent.click(screen.getByRole('button', { name: /فراموشی \/ بازیابی رمز عبور/ }))

    expect(screen.getByText('بازیابی رمز عبور با ایمیل')).toBeInTheDocument()
    expect(screen.getByLabelText('نام کاربری')).toHaveValue('ali.sales')
  })
})

describe('PasswordResetPage standalone flow', () => {
  it('strips ?password_reset from URL, verifies token, and confirms new password', async () => {
    const replaceSpy = vi.spyOn(window.history, 'replaceState').mockImplementation(() => {})
    const statusSpy = vi.spyOn(apiMod, 'checkPasswordResetStatus').mockResolvedValue({
      valid: true,
      username: 'locked.mgr',
      display_name: 'مهدی احمدی',
      expires_at: '2026-12-16T12:00:00',
    })
    const confirmSpy = vi.spyOn(apiMod, 'confirmPasswordReset').mockResolvedValue({
      ok: true,
      username: 'locked.mgr',
      message: 'رمز عبور با موفقیت تغییر کرد. اکنون می‌توانید با رمز جدید وارد شوید.',
    })
    const onDone = vi.fn()

    render(<PasswordResetPage token="tok-secret-reset-1234567890" onDone={onDone} />)

    expect(replaceSpy).toHaveBeenCalledWith(null, '', '/')
    await waitFor(() => expect(statusSpy).toHaveBeenCalledWith('tok-secret-reset-1234567890'))
    expect(await screen.findByText('مهدی احمدی')).toBeInTheDocument()
    expect(screen.getByText('@locked.mgr')).toBeInTheDocument()

    // Mismatched passwords show inline error without calling confirm API.
    fireEvent.change(screen.getByLabelText('رمز عبور جدید'), { target: { value: 'StrongPass!2026' } })
    fireEvent.change(screen.getByLabelText('تکرار رمز عبور جدید'), { target: { value: 'Different!2026' } })
    fireEvent.click(screen.getByRole('button', { name: /ذخیره رمز عبور جدید/ }))
    expect(screen.getByText(/یکسان نیستند/)).toBeInTheDocument()
    expect(confirmSpy).not.toHaveBeenCalled()

    // Matching passwords submit and show success card.
    fireEvent.change(screen.getByLabelText('تکرار رمز عبور جدید'), { target: { value: 'StrongPass!2026' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /ذخیره رمز عبور جدید/ }))
    })

    expect(confirmSpy).toHaveBeenCalledWith('tok-secret-reset-1234567890', 'StrongPass!2026')
    expect(screen.getByText(/رمز عبور با موفقیت تغییر کرد/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /بازگشت به صفحه ورود/ }))
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('shows expired/used error card when status check returns 410', async () => {
    vi.spyOn(window.history, 'replaceState').mockImplementation(() => {})
    vi.spyOn(apiMod, 'checkPasswordResetStatus').mockRejectedValue(
      Object.assign(new Error('این لینک بازیابی رمز منقضی شده یا قبلاً استفاده شده است'), { status: 410 }),
    )

    render(<PasswordResetPage token="expired-token-1234567890" onDone={vi.fn()} />)

    await waitFor(() =>
      expect(screen.getByText('این لینک بازیابی رمز منقضی شده یا قبلاً استفاده شده است')).toBeInTheDocument(),
    )
    expect(screen.getByRole('button', { name: /بازگشت به صفحه ورود/ })).toBeInTheDocument()
  })
})
