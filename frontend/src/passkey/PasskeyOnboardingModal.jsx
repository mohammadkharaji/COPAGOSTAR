import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  LogOut,
  QrCode,
  ScanFace,
} from 'lucide-react'
import {
  createFaceEnrollQr,
  enrollFaceDirect,
  pollFaceEnroll,
} from '../api'
import FaceCameraCapture from '../face/FaceCameraCapture'

export default function PasskeyOnboardingModal({ me, onEnrolled, onLogout }) {
  // Face registration is strictly mandatory for every user except the main superadmin.
  const eligible = Boolean(
    me &&
      !me.superadmin &&
      !me.passkey_bypass_active &&
      Number(me.face_count || 0) === 0,
  )

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [enrolledSuccess, setEnrolledSuccess] = useState(false)
  const [deviceLabel, setDeviceLabel] = useState('')

  // Camera Face Recognition (QR Phone or Direct Webcam)
  const [faceQrState, setFaceQrState] = useState(null) // { dataUrl, qrUrl, pollToken, secondsLeft }
  const [faceDirectOpen, setFaceDirectOpen] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    setEnrolledSuccess(false)
    setFaceQrState(null)
    setFaceDirectOpen(false)
    setError('')
  }, [me?.user])

  const open = eligible && !enrolledSuccess

  // Countdown timer for Face QR enrollment
  useEffect(() => {
    if (!faceQrState || faceQrState.secondsLeft <= 0) return undefined
    const timer = setInterval(() => {
      setFaceQrState((prev) => {
        if (!prev) return null
        const next = prev.secondsLeft - 1
        return next <= 0 ? { ...prev, secondsLeft: 0 } : { ...prev, secondsLeft: next }
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [faceQrState?.pollToken])

  // Poll pollFaceEnroll every 2s while Face QR is active
  useEffect(() => {
    if (!open || !faceQrState?.pollToken || faceQrState.secondsLeft <= 0) return undefined
    let active = true
    const pollToken = faceQrState.pollToken
    const poll = async () => {
      try {
        const res = await pollFaceEnroll(pollToken)
        if (!active || !res) return
        if (res.status === 'verified' || Number(res.face_count || 0) > 0) {
          setEnrolledSuccess(true)
          setFaceQrState(null)
          onEnrolled?.(Math.max(1, Number(res.face_count || 1)), 'face')
          return
        }
        if (res.status === 'expired') {
          setFaceQrState((prev) => (prev ? { ...prev, secondsLeft: 0 } : null))
        }
      } catch {
        // ignore transient poll errors
      }
    }
    const interval = setInterval(poll, 2000)
    return () => {
      active = false
      clearInterval(interval)
    }
  }, [open, faceQrState?.pollToken, faceQrState?.secondsLeft, onEnrolled])

  const handleGenerateFaceQr = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    setFaceDirectOpen(false)
    try {
      const res = await createFaceEnrollQr(300)
      const dataUrl = await QRCode.toDataURL(res.qr_url, { width: 220, margin: 2 })
      setFaceQrState({
        dataUrl,
        qrUrl: res.qr_url,
        pollToken: res.poll_token,
        secondsLeft: res.expires_in || 300,
      })
    } catch (err) {
      setError(err?.message || 'ساخت کد QR ثبت چهره ناموفق بود.')
    } finally {
      setBusy(false)
    }
  }

  const handleFaceDirectCapture = async ({ frame1_b64, frame2_b64 }) => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await enrollFaceDirect(frame1_b64, frame2_b64, deviceLabel.trim() || 'وب‌کم دستگاه')
      setEnrolledSuccess(true)
      setFaceDirectOpen(false)
      onEnrolled?.(1, 'face')
    } catch (err) {
      setError(err?.message || 'ثبت چهره با دوربین ناموفق بود. لطفاً دوباره تلاش کنید.')
    } finally {
      setBusy(false)
    }
  }

  const handleCopyLink = async (url) => {
    if (!url) return
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // ignore clipboard errors
    }
  }

  if (!open) return null

  const fmm = faceQrState ? Math.floor(faceQrState.secondsLeft / 60) : 0
  const fss = faceQrState ? faceQrState.secondsLeft % 60 : 0

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="passkey-onboard-title"
    >
      <div className="w-full max-w-lg rounded-3xl bg-[var(--sr-bg-surface)] border border-[var(--sr-border-strong)] text-[var(--sr-text-primary)] shadow-2xl p-6 space-y-5 text-right max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <ScanFace size={22} />
            </div>
            <div>
              <h2 id="passkey-onboard-title" className="text-base font-bold leading-snug">
                ثبت اجباری چهره با دوربین
              </h2>
              <p className="text-xs text-[var(--sr-text-secondary)] mt-0.5 leading-relaxed">
                ثبت چهره و احراز هویت با چهره برای همهٔ کاربران سامانه (به‌جز ادمین اصلی) اجباری است. پیش از ادامهٔ کار، چهرهٔ خود را با دوربین گوشی یا همین دستگاه ثبت کنید.
              </p>
            </div>
          </div>
        </div>

        {error && (
          <div
            className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-start gap-2"
            role="alert"
          >
            <AlertCircle size={15} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Device label */}
        <div>
          <label
            htmlFor="passkey-onboard-device-label"
            className="block text-xs font-semibold text-[var(--sr-text-secondary)] mb-1.5"
          >
            نام دستگاه / برچسب (اختیاری)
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

        {/* Mandatory Camera Face Recognition */}
        <div className="space-y-2.5">
          <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
            ثبت چهره با دوربین (بدون نیاز به بلوتوث)
          </div>
          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleGenerateFaceQr}
              className="sr-focus-ring sr-pressable min-h-[46px] px-4 py-2.5 rounded-2xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {busy && !faceQrState && !faceDirectOpen ? <Loader2 size={16} className="animate-spin" /> : <QrCode size={16} />}
              <span>ثبت چهره با دوربین (اسکن QR با گوشی اندروید/آیفون)</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setError('')
                setFaceQrState(null)
                setFaceDirectOpen((v) => !v)
              }}
              className="sr-focus-ring sr-pressable min-h-[44px] px-4 py-2.5 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Camera size={16} />
              <span>ثبت چهره با دوربین همین دستگاه</span>
            </button>
          </div>
        </div>

        {/* Active Face QR Code box */}
        {faceQrState && (
          <div className="p-4 rounded-2xl border border-emerald-500/25 bg-[var(--sr-bg-surface-2)] space-y-3 text-center">
            <div className="text-xs font-bold leading-relaxed">
              کد QR را با دوربین گوشی اندروید یا آیفون اسکن کنید — نیازی به بلوتوث نیست!
            </div>
            <div className="inline-block p-2.5 rounded-2xl bg-white shadow-sm">
              <img
                src={faceQrState.dataUrl}
                alt="کد QR ثبت چهره با دوربین گوشی"
                className="w-[200px] h-[200px] block"
              />
            </div>
            <div className="flex items-center justify-center gap-3 text-xs flex-wrap">
              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300" dir="ltr">
                {faceQrState.secondsLeft > 0
                  ? `${String(fmm).padStart(2, '0')}:${String(fss).padStart(2, '0')}`
                  : 'منقضی شد'}
              </span>
              <button
                type="button"
                onClick={() => handleCopyLink(faceQrState.qrUrl)}
                className="sr-focus-ring inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/[0.06] dark:bg-white/10 text-xs font-semibold cursor-pointer transition-colors"
              >
                {copied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                <span>{copied ? 'کپی شد' : 'کپی لینک ثبت'}</span>
              </button>
            </div>
            {faceQrState.secondsLeft > 0 && (
              <div className="flex items-center justify-center gap-1.5 text-[11px] text-[var(--sr-text-secondary)]">
                <CheckCircle2 size={13} className="text-emerald-600 dark:text-emerald-400" />
                <span>در انتظار تکمیل ثبت چهره روی گوشی… پس از ثبت به‌صورت خودکار بسته می‌شود.</span>
              </div>
            )}
          </div>
        )}

        {/* Direct Webcam Face Enrollment */}
        {faceDirectOpen && (
          <div className="p-4 rounded-2xl border border-emerald-500/25 bg-[var(--sr-bg-surface-2)]">
            <FaceCameraCapture
              probeAuth={{ authenticated: true }}
              onCapture={handleFaceDirectCapture}
              busy={busy}
              submitLabel="ثبت تصویر دوم و ذخیره چهره"
            />
          </div>
        )}

        {/* Footer action: logout only (never dismissible) */}
        <div className="pt-2 border-t border-[var(--sr-border-subtle)] flex items-center justify-end">
          <button
            type="button"
            onClick={() => onLogout?.()}
            className="sr-focus-ring inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
          >
            <LogOut size={15} />
            <span>خروج از حساب</span>
          </button>
        </div>
      </div>
    </div>
  )
}
