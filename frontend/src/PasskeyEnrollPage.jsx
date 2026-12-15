import { useEffect, useRef, useState } from 'react'
import { browserSupportsWebAuthn, startRegistration } from '@simplewebauthn/browser'
import {
  AlertCircle,
  CheckCircle2,
  Fingerprint,
  Loader2,
  ScanFace,
  ShieldCheck,
  Smartphone,
} from 'lucide-react'
import { passkeyEnrollOptions, passkeyEnrollStatus, passkeyEnrollVerify } from './api'

function defaultDeviceLabel() {
  if (typeof navigator === 'undefined') return 'گوشی موبایل'
  const ua = navigator.userAgent || ''
  if (/iPhone/i.test(ua)) return 'آیفون (Face ID)'
  if (/iPad/i.test(ua)) return 'آیپد'
  if (/Android/i.test(ua)) return 'گوشی اندروید'
  if (/Macintosh|Mac OS/i.test(ua)) return 'مک‌بوک (Touch ID)'
  if (/Windows/i.test(ua)) return 'ویندوز (Windows Hello)'
  return 'گوشی موبایل'
}

function mapWebAuthnError(err) {
  const name = err?.name || ''
  if (name === 'NotAllowedError') {
    return 'عملیات توسط کاربر لغو شد یا زمان آن به پایان رسید. دوباره روی دکمهٔ ثبت بزنید.'
  }
  if (name === 'InvalidStateError') {
    return 'این دستگاه قبلاً برای حساب شما ثبت شده است.'
  }
  if (name === 'SecurityError') {
    return 'مرورگر اجازهٔ ثبت کلید عبور روی این دامنه را نداد. مطمئن شوید از آدرس امن HTTPS استفاده می‌کنید.'
  }
  return err?.message || 'ثبت چهره / کلید عبور ناموفق بود'
}

export default function PasskeyEnrollPage({ token: initialToken, onDone }) {
  const [token] = useState(() => (initialToken || '').trim())
  const [status, setStatus] = useState('loading') // loading | ready | busy | done | error
  const [info, setInfo] = useState(null)
  const [label, setLabel] = useState(defaultDeviceLabel)
  const [error, setError] = useState('')
  const [savedPasskey, setSavedPasskey] = useState(null)
  const strippedRef = useRef(false)
  const supported = typeof window !== 'undefined' && browserSupportsWebAuthn()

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
      setError('لینک ثبت نامعتبر یا ناقص است.')
      return undefined
    }
    setStatus('loading')
    setError('')
    passkeyEnrollStatus(token)
      .then((res) => {
        if (!active) return
        setInfo(res)
        setStatus('ready')
      })
      .catch((err) => {
        if (!active) return
        setError(err?.message || 'لینک ثبت نامعتبر یا منقضی شده است.')
        setStatus('error')
      })
    return () => {
      active = false
    }
  }, [token])

  const handleEnroll = async (e) => {
    e?.preventDefault?.()
    if (status === 'busy' || !token) return
    if (!supported) {
      setError('این مرورگر از کلید عبور (Passkey / WebAuthn) پشتیبانی نمی‌کند. لطفاً لینک را در Chrome یا Safari باز کنید.')
      return
    }
    setStatus('busy')
    setError('')
    try {
      const optRes = await passkeyEnrollOptions(token)
      const credential = await startRegistration({ optionsJSON: optRes.options })
      const verifyRes = await passkeyEnrollVerify({
        token,
        challenge_id: optRes.challenge_id,
        credential,
        label: label.trim() || defaultDeviceLabel(),
      })
      setSavedPasskey(verifyRes.passkey || null)
      setStatus('done')
    } catch (err) {
      setError(mapWebAuthnError(err))
      setStatus('ready')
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
              <ScanFace size={24} />
            </div>
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                <ShieldCheck size={14} />
                <span>نبض فروش کوپا گستر</span>
              </div>
              <h1 className="text-lg font-black mt-0.5">ثبت تشخیص چهره / کلید عبور</h1>
            </div>
          </div>

          {/* Loading */}
          {status === 'loading' && (
            <div className="py-10 flex flex-col items-center justify-center gap-3 text-xs text-[var(--sr-text-secondary)]" role="status">
              <Loader2 size={24} className="animate-spin text-emerald-600" />
              <span>در حال بررسی اعتبار لینک ثبت…</span>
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
                لینک‌های ثبت کلید عبور یک‌بارمصرف هستند و پس از چند دقیقه منقضی می‌شوند. در صورت نیاز از مدیر سامانه یا از تنظیمات حساب خود روی رایانه، کد QR جدید دریافت کنید.
              </p>
              <button
                type="button"
                onClick={goLogin}
                className="sr-focus-ring sr-pressable w-full min-h-[46px] rounded-2xl bg-emerald-700 hover:bg-emerald-600 text-white text-sm font-bold transition-colors cursor-pointer"
              >
                بازگشت به صفحهٔ ورود
              </button>
            </div>
          )}

          {/* Ready / Busy */}
          {(status === 'ready' || status === 'busy') && info && (
            <form onSubmit={handleEnroll} className="space-y-4">
              <div className="p-4 rounded-2xl bg-[var(--sr-bg-surface-2)] border border-[var(--sr-border-subtle)] space-y-1.5">
                <div className="text-xs text-[var(--sr-text-secondary)]">حساب کاربری</div>
                <div className="text-sm font-black">
                  {info.display_name || info.username}
                </div>
                <div className="text-xs text-[var(--sr-text-secondary)] font-mono" dir="ltr">
                  @{info.username}
                </div>
              </div>

              {!supported && (
                <div
                  className="p-3.5 rounded-2xl bg-amber-500/12 border border-amber-500/30 text-xs font-semibold text-amber-800 dark:text-amber-300 leading-relaxed"
                  role="alert"
                >
                  مرورگر فعلی از Passkey پشتیبانی نمی‌کند. لطفاً این صفحه را در Chrome یا Safari باز کنید.
                </div>
              )}

              <div>
                <label
                  htmlFor="enroll-device-label"
                  className="block text-xs font-bold mb-1.5 text-[var(--sr-text-secondary)]"
                >
                  نام این دستگاه (اختیاری)
                </label>
                <div className="relative flex items-center">
                  <Smartphone size={16} className="absolute right-3.5 text-[var(--sr-text-tertiary)] pointer-events-none" />
                  <input
                    id="enroll-device-label"
                    type="text"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    maxLength={80}
                    placeholder="مثلاً آیفون شخصی یا گوشی کاری"
                    className="sr-focus-ring w-full rounded-2xl pr-10 pl-4 py-3 text-sm bg-[var(--sr-bg-surface-2)] border border-[var(--sr-border-subtle)] text-[var(--sr-text-primary)] transition-colors"
                  />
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
                disabled={status === 'busy' || !supported}
                className="sr-focus-ring sr-pressable w-full min-h-[48px] py-3 px-5 rounded-2xl bg-emerald-700 hover:bg-emerald-600 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {status === 'busy' ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    <span>در انتظار تأیید چهره / اثر انگشت…</span>
                  </>
                ) : (
                  <>
                    <Fingerprint size={18} />
                    <span>ثبت چهره / کلید عبور روی این گوشی</span>
                  </>
                )}
              </button>

              <p className="text-xs text-[var(--sr-text-secondary)] leading-relaxed text-center">
                پس از ثبت، می‌توانید هم روی این گوشی و هم با اسکن کد QR روی رایانه بدون رمز عبور وارد داشبورد شوید.
              </p>
            </form>
          )}

          {/* Done */}
          {status === 'done' && (
            <div className="space-y-4 text-center py-2">
              <div className="w-14 h-14 mx-auto rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <CheckCircle2 size={30} />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-base font-black">چهره / کلید عبور با موفقیت ثبت شد</h2>
                <p className="text-xs text-[var(--sr-text-secondary)] leading-relaxed">
                  دستگاه «{savedPasskey?.label || label || 'گوشی موبایل'}» برای حساب{' '}
                  <strong className="text-[var(--sr-text-primary)]">{info?.display_name || info?.username}</strong>{' '}
                  فعال شد. از این پس در صفحهٔ ورود روی «ورود با چهره / کلید عبور» بزنید.
                </p>
              </div>
              <button
                type="button"
                onClick={goLogin}
                className="sr-focus-ring sr-pressable w-full min-h-[46px] rounded-2xl bg-emerald-700 hover:bg-emerald-600 text-white text-sm font-bold transition-colors cursor-pointer"
              >
                رفتن به صفحهٔ ورود
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
