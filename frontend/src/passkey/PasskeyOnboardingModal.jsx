import { useCallback, useEffect, useState } from 'react'
import { browserSupportsWebAuthn, startRegistration } from '@simplewebauthn/browser'
import QRCode from 'qrcode'
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Fingerprint,
  Loader2,
  LogOut,
  QrCode,
  ScanFace,
  ShieldCheck,
  X,
} from 'lucide-react'
import {
  beginMyPasskeyRegistration,
  finishMyPasskeyRegistration,
  listMyPasskeys,
  passkeyEnrollToken,
} from '../api'

function readDismissed(key) {
  if (!key || typeof sessionStorage === 'undefined') return false
  try {
    return sessionStorage.getItem(key) === '1'
  } catch {
    return false
  }
}

function writeDismissed(key) {
  if (!key || typeof sessionStorage === 'undefined') return
  try {
    sessionStorage.setItem(key, '1')
  } catch {
    // ignore storage errors
  }
}

export default function PasskeyOnboardingModal({ me, onEnrolled, onLogout }) {
  const username = me?.user || ''
  const dismissKey = username ? `sr_passkey_onboard_dismissed_${username}` : ''
  const isRequired = me?.passkey_policy === 'required' && !me?.passkey_bypass_active

  const eligible = Boolean(
    me &&
      !me.superadmin &&
      me.passkey_policy &&
      me.passkey_policy !== 'off' &&
      Number(me.passkey_count || 0) === 0,
  )

  const [dismissed, setDismissed] = useState(() => readDismissed(dismissKey))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [enrolledSuccess, setEnrolledSuccess] = useState(false)
  const [deviceLabel, setDeviceLabel] = useState('')
  const [qrState, setQrState] = useState(null) // { dataUrl, enrollUrl, expiresAt, secondsLeft }
  const [copied, setCopied] = useState(false)

  const supported = typeof window !== 'undefined' && browserSupportsWebAuthn()

  useEffect(() => {
    setDismissed(readDismissed(dismissKey))
    setEnrolledSuccess(false)
    setQrState(null)
    setError('')
  }, [dismissKey])

  const open = eligible && (isRequired || !dismissed) && !enrolledSuccess

  const handleDismiss = useCallback(() => {
    if (isRequired || busy) return
    writeDismissed(dismissKey)
    setDismissed(true)
  }, [isRequired, busy, dismissKey])

  // Escape key closes modal ONLY in optional/bypass mode
  useEffect(() => {
    if (!open || isRequired) return undefined
    const onKeyDown = (e) => {
      if (e.key === 'Escape') handleDismiss()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, isRequired, handleDismiss])

  // Countdown timer for QR enrollment code
  useEffect(() => {
    if (!qrState || qrState.secondsLeft <= 0) return undefined
    const timer = setInterval(() => {
      setQrState((prev) => {
        if (!prev) return null
        const next = prev.secondsLeft - 1
        return next <= 0 ? { ...prev, secondsLeft: 0 } : { ...prev, secondsLeft: next }
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [qrState?.enrollUrl])

  // Poll listMyPasskeys every 3s while QR code is active
  useEffect(() => {
    if (!open || !qrState || qrState.secondsLeft <= 0) return undefined
    let active = true
    const poll = async () => {
      try {
        const res = await listMyPasskeys()
        if (!active) return
        const items = Array.isArray(res) ? res : (res?.passkeys || [])
        if (items.length > 0) {
          setEnrolledSuccess(true)
          setQrState(null)
          onEnrolled?.(items.length)
        }
      } catch {
        // ignore transient poll errors
      }
    }
    const interval = setInterval(poll, 3000)
    return () => {
      active = false
      clearInterval(interval)
    }
  }, [open, qrState?.enrollUrl, qrState?.secondsLeft, onEnrolled])

  const handleGenerateQr = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const res = await passkeyEnrollToken(null, 300)
      const dataUrl = await QRCode.toDataURL(res.enroll_url, { width: 220, margin: 2 })
      setQrState({
        dataUrl,
        enrollUrl: res.enroll_url,
        expiresAt: res.expires_at,
        secondsLeft: res.expires_in_seconds || 300,
      })
    } catch (err) {
      setError(err?.message || 'ساخت کد QR ناموفق بود.')
    } finally {
      setBusy(false)
    }
  }

  const handleCopyLink = async () => {
    if (!qrState?.enrollUrl) return
    try {
      await navigator.clipboard.writeText(qrState.enrollUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // ignore clipboard errors
    }
  }

  const handleRegisterCurrentDevice = async () => {
    if (busy || !supported) return
    setBusy(true)
    setError('')
    try {
      const optRes = await beginMyPasskeyRegistration()
      const credential = await startRegistration({ optionsJSON: optRes.options })
      await finishMyPasskeyRegistration({
        challenge_id: optRes.challenge_id,
        credential,
        label: deviceLabel.trim(),
      })
      setEnrolledSuccess(true)
      onEnrolled?.(1)
    } catch (err) {
      if (err?.name === 'NotAllowedError') {
        setError('عملیات ثبت توسط کاربر لغو شد یا زمان آن به پایان رسید.')
      } else if (err?.name === 'InvalidStateError') {
        setError('این دستگاه قبلاً برای حساب شما ثبت شده است.')
      } else {
        setError(err?.message || 'ثبت کلید عبور ناموفق بود.')
      }
    } finally {
      setBusy(false)
    }
  }

  if (!open) return null

  const mm = qrState ? Math.floor(qrState.secondsLeft / 60) : 0
  const ss = qrState ? qrState.secondsLeft % 60 : 0

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="passkey-onboard-title"
      onClick={(e) => {
        if (!isRequired && e.target === e.currentTarget) handleDismiss()
      }}
    >
      <div
        className="w-full max-w-lg rounded-3xl bg-[var(--sr-bg-surface)] border border-[var(--sr-border-strong)] text-[var(--sr-text-primary)] shadow-2xl p-6 space-y-5 text-right max-h-[92vh] overflow-y-auto"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <ScanFace size={22} />
            </div>
            <div>
              <h2 id="passkey-onboard-title" className="text-base font-bold leading-snug">
                {isRequired
                  ? 'ثبت الزامی ورود با چهره / کلید عبور'
                  : 'فعال‌سازی ورود سریع با چهره / کلید عبور (Passkey)'}
              </h2>
              <p className="text-xs text-[var(--sr-text-secondary)] mt-0.5 leading-relaxed">
                {isRequired
                  ? 'بر اساس سیاست امنیتی نقش شما، پیش از ادامهٔ کار باید دست‌کم یک کلید عبور (چهره یا اثر انگشت) ثبت کنید.'
                  : 'با ثبت چهره (Face ID) یا اثر انگشت گوشی/رایانه، بدون نیاز به رمز عبور و با امنیت بالاتر وارد داشبورد شوید.'}
              </p>
            </div>
          </div>
          {!isRequired && (
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="بستن"
              className="sr-focus-ring p-1.5 rounded-xl text-[var(--sr-text-secondary)] hover:bg-[var(--sr-bg-surface-2)] transition-colors cursor-pointer shrink-0"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* Bypass / Policy notice */}
        {me?.passkey_bypass_active && me?.passkey_policy === 'required' && (
          <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2 leading-relaxed">
            <ShieldCheck size={16} className="shrink-0 mt-0.5" />
            <span>
              معافیت موقت برای حساب شما فعال است؛ می‌توانید اکنون کلید عبور را ثبت کنید یا فعلاً ادامه دهید.
            </span>
          </div>
        )}

        {error && (
          <div
            className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-start gap-2"
            role="alert"
          >
            <AlertCircle size={15} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Enrollment actions */}
        <div className="space-y-3">
          <div>
            <label
              htmlFor="passkey-onboard-device-label"
              className="block text-xs font-semibold text-[var(--sr-text-secondary)] mb-1.5"
            >
              نام دستگاه (اختیاری)
            </label>
            <input
              id="passkey-onboard-device-label"
              type="text"
              value={deviceLabel}
              onChange={(e) => setDeviceLabel(e.target.value)}
              maxLength={80}
              placeholder="مثلاً آیفون شخصی یا لپ‌تاپ کاری"
              className="sr-focus-ring w-full rounded-xl px-3.5 py-2.5 text-xs bg-[var(--sr-bg-surface-2)] border border-[var(--sr-border-subtle)] text-[var(--sr-text-primary)] transition-colors"
            />
          </div>

          <div className="grid grid-cols-1 gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={handleGenerateQr}
              className="sr-focus-ring sr-pressable min-h-[46px] px-4 py-2.5 rounded-2xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {busy && !qrState ? <Loader2 size={16} className="animate-spin" /> : <QrCode size={16} />}
              <span>اسکن QR با گوشی (برای PC بدون وب‌کم)</span>
            </button>

            <button
              type="button"
              disabled={busy || !supported}
              onClick={handleRegisterCurrentDevice}
              className="sr-focus-ring sr-pressable min-h-[46px] px-4 py-2.5 rounded-2xl border border-[var(--sr-border-strong)] bg-[var(--sr-bg-surface-2)] hover:bg-[var(--sr-bg-surface-hover)] text-[var(--sr-text-primary)] text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Fingerprint size={16} />
              <span>ثبت روی همین دستگاه</span>
            </button>
          </div>
        </div>

        {/* Active QR Code box */}
        {qrState && (
          <div className="p-4 rounded-2xl border border-emerald-500/25 bg-[var(--sr-bg-surface-2)] space-y-3 text-center">
            <div className="text-xs font-bold">
              کد QR را با دوربین گوشی اسکن کنید تا چهره / اثر انگشت ثبت شود
            </div>
            <div className="inline-block p-2.5 rounded-2xl bg-white shadow-sm">
              <img
                src={qrState.dataUrl}
                alt="کد QR ثبت کلید عبور روی گوشی"
                className="w-[200px] h-[200px] block"
              />
            </div>
            <div className="flex items-center justify-center gap-3 text-xs flex-wrap">
              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300" dir="ltr">
                {qrState.secondsLeft > 0
                  ? `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
                  : 'منقضی شد'}
              </span>
              <button
                type="button"
                onClick={handleCopyLink}
                className="sr-focus-ring inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/[0.06] dark:bg-white/10 text-xs font-semibold cursor-pointer transition-colors"
              >
                {copied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                <span>{copied ? 'کپی شد' : 'کپی لینک ثبت'}</span>
              </button>
            </div>
            {qrState.secondsLeft > 0 && (
              <div className="flex items-center justify-center gap-1.5 text-[11px] text-[var(--sr-text-secondary)]">
                <CheckCircle2 size={13} className="text-emerald-600 dark:text-emerald-400" />
                <span>در انتظار تکمیل ثبت روی گوشی… پس از ثبت به‌صورت خودکار بسته می‌شود.</span>
              </div>
            )}
          </div>
        )}

        {/* Footer action */}
        <div className="pt-2 border-t border-[var(--sr-border-subtle)] flex items-center justify-end">
          {isRequired ? (
            <button
              type="button"
              onClick={() => onLogout?.()}
              className="sr-focus-ring inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
            >
              <LogOut size={15} />
              <span>خروج از حساب</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={handleDismiss}
              className="sr-focus-ring px-4 py-2 rounded-xl text-xs font-semibold text-[var(--sr-text-secondary)] hover:bg-[var(--sr-bg-surface-2)] transition-colors cursor-pointer disabled:opacity-50"
            >
              فعلاً بعداً یادآوری کن
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
