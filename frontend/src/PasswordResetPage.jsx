import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LockKeyhole,
  ShieldCheck,
} from 'lucide-react'
import { checkPasswordResetStatus, confirmPasswordReset } from './api'

const MIN_PASSWORD_LEN = 8

export default function PasswordResetPage({ token: initialToken, onDone }) {
  const [token] = useState(() => (initialToken || '').trim())
  const [status, setStatus] = useState('loading') // loading | ready | busy | done | error
  const [info, setInfo] = useState(null)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const strippedRef = useRef(false)

  useEffect(() => {
    if (!strippedRef.current && typeof window !== 'undefined' && window.history?.replaceState) {
      strippedRef.current = true
      try {
        window.history.replaceState(null, '', '/')
      } catch {
        // ignore history errors in sandboxed frames
      }
    }
  }, [])

  useEffect(() => {
    let active = true
    if (!token) {
      setStatus('error')
      setError('لینک بازیابی رمز عبور نامعتبر یا ناقص است.')
      return undefined
    }
    setStatus('loading')
    setError('')
    checkPasswordResetStatus(token)
      .then((res) => {
        if (!active) return
        setInfo(res)
        setStatus('ready')
      })
      .catch((err) => {
        if (!active) return
        setError(err?.message || 'این لینک بازیابی رمز منقضی شده یا قبلاً استفاده شده است.')
        setStatus('error')
      })
    return () => {
      active = false
    }
  }, [token])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (status === 'busy' || !token) return
    if (password.length < MIN_PASSWORD_LEN) {
      setError(`رمز عبور جدید باید دست‌کم ${MIN_PASSWORD_LEN.toLocaleString('fa-IR')} کاراکتر باشد.`)
      return
    }
    if (password !== confirmPassword) {
      setError('رمز عبور جدید و تکرار آن یکسان نیستند.')
      return
    }
    setStatus('busy')
    setError('')
    try {
      const res = await confirmPasswordReset(token, password)
      setSuccessMsg(res?.message || 'رمز عبور با موفقیت تغییر کرد. اکنون می‌توانید با رمز جدید وارد شوید.')
      setPassword('')
      setConfirmPassword('')
      setStatus('done')
    } catch (err) {
      setError(err?.message || 'تغییر رمز عبور ناموفق بود.')
      setStatus(err?.status === 410 ? 'error' : 'ready')
    }
  }

  const goLogin = () => {
    if (typeof onDone === 'function') {
      onDone()
    } else if (typeof window !== 'undefined') {
      window.location.href = '/'
    }
  }

  return (
    <div
      dir="rtl"
      className="min-h-screen w-full flex flex-col items-center justify-center p-4 sm:p-6 bg-[var(--sr-bg-canvas)] text-[var(--sr-text-primary)] font-sans antialiased"
    >
      <div className="w-full max-w-md rounded-3xl border border-[var(--sr-border-subtle)] bg-[var(--sr-bg-surface)] shadow-[var(--sr-shadow-card)] overflow-hidden">
        <div className="h-1 w-full bg-gradient-to-l from-emerald-500 via-teal-400 to-amber-400" />
        <div className="p-6 sm:p-7 space-y-5">
          {/* Header */}
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <KeyRound size={24} />
            </div>
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                <ShieldCheck size={14} />
                <span>نبض فروش کوپا گستر</span>
              </div>
              <h1 className="text-lg font-black mt-0.5">تعیین رمز عبور جدید</h1>
            </div>
          </div>

          {/* Loading */}
          {status === 'loading' && (
            <div className="py-10 flex flex-col items-center justify-center gap-3 text-xs text-[var(--sr-text-secondary)]" role="status">
              <Loader2 size={24} className="animate-spin text-emerald-600" />
              <span>در حال بررسی اعتبار لینک بازیابی رمز عبور…</span>
            </div>
          )}

          {/* Error (invalid/expired token) */}
          {status === 'error' && (
            <div className="space-y-4">
              <div
                className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-start gap-2.5 leading-relaxed"
                role="alert"
              >
                <AlertCircle size={18} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              <p className="text-xs text-[var(--sr-text-secondary)] leading-relaxed">
                لینک‌های بازیابی رمز عبور یک‌بارمصرف هستند و پس از ۳۰ دقیقه منقضی می‌شوند. در صورت نیاز از صفحهٔ ورود دوباره درخواست ارسال لینک بازیابی ثبت کنید.
              </p>
              <button
                type="button"
                onClick={goLogin}
                className="sr-focus-ring sr-pressable w-full min-h-[46px] rounded-2xl bg-emerald-700 hover:bg-emerald-600 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <ArrowRight size={16} />
                <span>بازگشت به صفحه ورود</span>
              </button>
            </div>
          )}

          {/* Ready / Busy */}
          {(status === 'ready' || status === 'busy') && info && (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="p-4 rounded-2xl bg-[var(--sr-bg-surface-2)] border border-[var(--sr-border-subtle)] space-y-1">
                <div className="text-xs text-[var(--sr-text-secondary)]">حساب کاربری</div>
                <div className="text-sm font-black">{info.display_name || info.username}</div>
                <div className="text-xs text-[var(--sr-text-secondary)] font-mono" dir="ltr">
                  @{info.username}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="reset-new-password"
                    className="block text-xs font-bold text-[var(--sr-text-secondary)]"
                  >
                    رمز عبور جدید
                  </label>
                  <span className="text-[11px] text-[var(--sr-text-tertiary)]">
                    حداقل ۸ کاراکتر
                  </span>
                </div>
                <div className="relative flex items-center">
                  <LockKeyhole size={16} className="absolute right-3.5 text-[var(--sr-text-tertiary)] pointer-events-none" />
                  <input
                    id="reset-new-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    dir="ltr"
                    minLength={MIN_PASSWORD_LEN}
                    placeholder="••••••••"
                    className="sr-focus-ring w-full rounded-2xl pr-10 pl-11 py-3 text-sm bg-[var(--sr-bg-surface-2)] border border-[var(--sr-border-subtle)] text-[var(--sr-text-primary)] text-left transition-colors"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'پنهان کردن رمز عبور جدید' : 'نمایش رمز عبور جدید'}
                    className="sr-focus-ring absolute left-1.5 w-9 h-9 flex items-center justify-center rounded-xl text-[var(--sr-text-secondary)] hover:text-[var(--sr-text-primary)] transition-colors cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="reset-confirm-password"
                  className="block text-xs font-bold mb-1.5 text-[var(--sr-text-secondary)]"
                >
                  تکرار رمز عبور جدید
                </label>
                <div className="relative flex items-center">
                  <LockKeyhole size={16} className="absolute right-3.5 text-[var(--sr-text-tertiary)] pointer-events-none" />
                  <input
                    id="reset-confirm-password"
                    type={showConfirm ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                    dir="ltr"
                    minLength={MIN_PASSWORD_LEN}
                    placeholder="••••••••"
                    className="sr-focus-ring w-full rounded-2xl pr-10 pl-11 py-3 text-sm bg-[var(--sr-bg-surface-2)] border border-[var(--sr-border-subtle)] text-[var(--sr-text-primary)] text-left transition-colors"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((v) => !v)}
                    aria-label={showConfirm ? 'پنهان کردن تکرار رمز عبور' : 'نمایش تکرار رمز عبور'}
                    className="sr-focus-ring absolute left-1.5 w-9 h-9 flex items-center justify-center rounded-xl text-[var(--sr-text-secondary)] hover:text-[var(--sr-text-primary)] transition-colors cursor-pointer"
                  >
                    {showConfirm ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-start gap-2 leading-relaxed"
                  role="alert"
                >
                  <AlertCircle size={16} className="shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={status === 'busy' || !password || !confirmPassword}
                className="sr-focus-ring sr-pressable w-full min-h-[48px] py-3 px-5 rounded-2xl bg-emerald-700 hover:bg-emerald-600 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {status === 'busy' ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    <span>در حال ثبت رمز عبور جدید…</span>
                  </>
                ) : (
                  <>
                    <KeyRound size={18} />
                    <span>ذخیره رمز عبور جدید</span>
                  </>
                )}
              </button>

              <p className="text-xs text-[var(--sr-text-secondary)] leading-relaxed text-center">
                پس از ثبت رمز جدید، نشست‌های قبلی لغو شده و قفل موقت ورود بلافاصله برطرف می‌شود.
              </p>
            </form>
          )}

          {/* Done */}
          {status === 'done' && (
            <div className="space-y-4">
              <div
                className="p-4 rounded-2xl bg-emerald-500/12 border border-emerald-500/30 text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-start gap-2.5 leading-relaxed"
                role="status"
              >
                <CheckCircle2 size={20} className="shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                <span>{successMsg}</span>
              </div>
              <button
                type="button"
                onClick={goLogin}
                className="sr-focus-ring sr-pressable w-full min-h-[48px] rounded-2xl bg-emerald-700 hover:bg-emerald-600 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <ArrowRight size={16} />
                <span>بازگشت به صفحه ورود</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
