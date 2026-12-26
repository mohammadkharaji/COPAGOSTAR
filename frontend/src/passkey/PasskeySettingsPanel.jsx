import { useCallback, useEffect, useState } from 'react'
import { browserSupportsWebAuthn, startRegistration } from '@simplewebauthn/browser'
import QRCode from 'qrcode'
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Fingerprint,
  Loader2,
  QrCode,
  ScanFace,
  Smartphone,
  Trash2,
} from 'lucide-react'
import { confirmDialog } from '../components/ConfirmDialog'
import {
  beginMyPasskeyRegistration,
  createFaceEnrollQr,
  createMyEnrollToken,
  deleteMyFace,
  deleteMyPasskey,
  enrollFaceDirect,
  finishMyPasskeyRegistration,
  listMyFaces,
  listMyPasskeys,
  pollFaceEnroll,
} from '../api'
import FaceCameraCapture from '../face/FaceCameraCapture'
import { fa } from '../format'

const POLICY_LABEL = {
  off: 'غیرفعال',
  optional: 'اختیاری',
  required: 'الزامی',
}

function fmtTime(iso) {
  if (!iso) return '—'
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

export default function PasskeySettingsPanel({ initialData = null }) {
  const [data, setData] = useState(initialData)
  const [faceData, setFaceData] = useState(null)
  const [loading, setLoading] = useState(!initialData)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [deviceLabel, setDeviceLabel] = useState('')

  // Face enrollment state
  const [faceQrState, setFaceQrState] = useState(null) // { dataUrl, qrUrl, pollToken, secondsLeft }
  const [faceDirectOpen, setFaceDirectOpen] = useState(false)

  // Passkey enrollment state
  const [qrState, setQrState] = useState(null) // { dataUrl, enrollUrl, expiresAt, secondsLeft }
  const [copied, setCopied] = useState(false)
  const supported = typeof window !== 'undefined' && browserSupportsWebAuthn()

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [pkRes, fcRes] = await Promise.all([
        listMyPasskeys(),
        listMyFaces().catch(() => null),
      ])
      setData(pkRes)
      if (fcRes) setFaceData(fcRes)
    } catch (err) {
      setError(err?.message || 'دریافت وضعیت احراز هویت ناموفق بود.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!initialData) {
      load()
    } else {
      listMyFaces().then(setFaceData).catch(() => {})
    }
  }, [initialData, load])

  // Countdown timer for Face QR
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

  // Poll Face QR enrollment every 2s
  useEffect(() => {
    if (!faceQrState?.pollToken || faceQrState.secondsLeft <= 0) return undefined
    let active = true
    const pollToken = faceQrState.pollToken
    const poll = async () => {
      try {
        const res = await pollFaceEnroll(pollToken)
        if (!active || !res) return
        if (res.status === 'verified') {
          setFaceQrState(null)
          setSuccess('چهره شما از طریق دوربین گوشی با موفقیت ثبت شد.')
          await load()
        } else if (res.status === 'expired') {
          setFaceQrState((prev) => (prev ? { ...prev, secondsLeft: 0 } : null))
        }
      } catch {
        // ignore transient errors
      }
    }
    const interval = setInterval(poll, 2000)
    return () => {
      active = false
      clearInterval(interval)
    }
  }, [faceQrState?.pollToken, faceQrState?.secondsLeft, load])

  // Countdown timer for Passkey QR enrollment code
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

  const handleGenerateFaceQr = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    setSuccess('')
    setFaceDirectOpen(false)
    setQrState(null)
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
    setSuccess('')
    try {
      await enrollFaceDirect(frame1_b64, frame2_b64, deviceLabel.trim() || 'وب‌کم دستگاه')
      setDeviceLabel('')
      setFaceDirectOpen(false)
      setSuccess('چهره شما با دوربین این دستگاه با موفقیت ثبت شد.')
      await load()
    } catch (err) {
      setError(err?.message || 'ثبت چهره با دوربین ناموفق بود.')
    } finally {
      setBusy(false)
    }
  }

  const handleDeleteFace = async (face) => {
    if (busy) return
    if (!await confirmDialog({ title: 'حذف چهره ثبت‌شده', message: `چهره ثبت‌شده «${face.label || 'بدون نام'}» حذف شود؟`, confirmLabel: 'حذف چهره' })) return
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      await deleteMyFace(face.id)
      setSuccess('چهره ثبت‌شده حذف شد.')
      await load()
    } catch (err) {
      setError(err?.message || 'حذف چهره ناموفق بود.')
    } finally {
      setBusy(false)
    }
  }

  const handleGenerateQr = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    setSuccess('')
    setFaceQrState(null)
    setFaceDirectOpen(false)
    try {
      const res = await createMyEnrollToken(300)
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

  const handleRegisterCurrentDevice = async () => {
    if (busy || !supported) return
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      const optRes = await beginMyPasskeyRegistration()
      const credential = await startRegistration({ optionsJSON: optRes.options })
      await finishMyPasskeyRegistration({
        challenge_id: optRes.challenge_id,
        credential,
        label: deviceLabel.trim(),
      })
      setDeviceLabel('')
      setSuccess('کلید عبور روی این دستگاه با موفقیت ثبت شد.')
      await load()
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

  const handleDelete = async (pk) => {
    if (busy) return
    if (!await confirmDialog({ title: 'حذف کلید عبور', message: `کلید عبور «${pk.label || 'بدون نام'}» حذف شود؟`, confirmLabel: 'حذف کلید' })) return
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      await deleteMyPasskey(pk.id)
      setSuccess('کلید عبور حذف شد.')
      await load()
    } catch (err) {
      setError(err?.message || 'حذف کلید عبور ناموفق بود.')
    } finally {
      setBusy(false)
    }
  }

  if (loading && !data) {
    return (
      <div className="py-8 flex items-center justify-center gap-2 text-xs text-[var(--sr-text-secondary)]" role="status">
        <Loader2 size={16} className="animate-spin text-emerald-600" />
        <span>در حال بارگذاری تنظیمات احراز هویت…</span>
      </div>
    )
  }

  const policy = data?.policy || faceData?.policy || 'off'
  const passkeys = data?.passkeys || []
  const faces = faceData?.faces || []

  if (policy === 'off') {
    return (
      <div className="p-4 rounded-2xl bg-[var(--sr-bg-surface-2)] border border-[var(--sr-border-subtle)] text-xs text-[var(--sr-text-secondary)] leading-relaxed">
        ادمین اصلی از ثبت چهره و احراز هویت دو مرحله‌ای با چهره معاف است.
      </div>
    )
  }

  const fmm = faceQrState ? Math.floor(faceQrState.secondsLeft / 60) : 0
  const fss = faceQrState ? faceQrState.secondsLeft % 60 : 0
  const mm = qrState ? Math.floor(qrState.secondsLeft / 60) : 0
  const ss = qrState ? qrState.secondsLeft % 60 : 0

  return (
    <div className="space-y-5 text-right" dir="rtl">
      {/* Policy summary */}
      <div className="flex items-center justify-between flex-wrap gap-2 p-3 rounded-2xl bg-[var(--sr-bg-surface-2)] border border-[var(--sr-border-subtle)]">
        <div className="flex items-center gap-2 text-xs font-bold">
          <ScanFace size={16} className="text-emerald-600 dark:text-emerald-400" />
          <span>سیاست نقش شما:</span>
          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
            {POLICY_LABEL[policy] || policy}
          </span>
        </div>
        <span className="text-xs text-[var(--sr-text-secondary)]">
          {fa(faces.length)} چهره · {fa(passkeys.length)} کلید عبور
        </span>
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

      {success && (
        <div
          className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-start gap-2"
          role="status"
        >
          <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
          <span>{success}</span>
        </div>
      )}

      {/* Optional Device Label */}
      <input
        type="text"
        value={deviceLabel}
        onChange={(e) => setDeviceLabel(e.target.value)}
        maxLength={80}
        placeholder="نام دستگاه / برچسب (اختیاری؛ مثلاً گوشی شخصی یا لپ‌تاپ کاری)"
        className="sr-focus-ring w-full rounded-xl px-3 py-2 text-xs bg-[var(--sr-bg-surface-2)] border border-[var(--sr-border-subtle)] text-[var(--sr-text-primary)] transition-colors"
      />

      {/* Section 1 (TOP): Camera Face Recognition */}
      <div className="p-4 rounded-2xl border border-emerald-500/25 bg-[var(--sr-bg-surface-2)] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
            <Camera size={15} />
            <span>تشخیص چهره با دوربین</span>
          </div>
          <span className="text-[11px] text-[var(--sr-text-secondary)]">
            {fa(faces.length)} چهره ثبت‌شده
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleGenerateFaceQr}
            className="sr-focus-ring sr-pressable min-h-[42px] px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
          >
            <QrCode size={15} />
            <span>ثبت چهره با QR گوشی</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setError('')
              setSuccess('')
              setFaceQrState(null)
              setQrState(null)
              setFaceDirectOpen((v) => !v)
            }}
            className="sr-focus-ring sr-pressable min-h-[42px] px-3 py-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Camera size={15} />
            <span>ثبت با دوربین همین دستگاه</span>
          </button>
        </div>

        {faceQrState && (
          <div className="p-3.5 rounded-2xl border border-emerald-500/25 bg-[var(--sr-bg-surface)] space-y-2.5 text-center">
            <div className="text-xs font-bold">
              کد QR را با دوربین گوشی اندروید یا آیفون اسکن کنید — نیازی به بلوتوث نیست!
            </div>
            <div className="inline-block p-2 rounded-2xl bg-white shadow-sm">
              <img
                src={faceQrState.dataUrl}
                alt="کد QR ثبت چهره با دوربین گوشی"
                className="w-[190px] h-[190px] block"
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
                <span>{copied ? 'کپی شد' : 'کپی لینک'}</span>
              </button>
            </div>
          </div>
        )}

        {faceDirectOpen && (
          <div className="p-3.5 rounded-2xl border border-[var(--sr-border-subtle)] bg-[var(--sr-bg-surface)]">
            <FaceCameraCapture
              probeAuth={{ authenticated: true }}
              onCapture={handleFaceDirectCapture}
              busy={busy}
              submitLabel="ثبت تصویر دوم و ذخیره چهره"
            />
          </div>
        )}

        {faces.length === 0 ? (
          <div className="p-3 rounded-xl bg-[var(--sr-bg-surface)] text-xs text-[var(--sr-text-secondary)] text-center">
            هنوز چهره‌ای با دوربین ثبت نشده است.
          </div>
        ) : (
          <div className="space-y-2 max-h-44 overflow-y-auto">
            {faces.map((f) => (
              <div
                key={f.id}
                className="p-2.5 rounded-xl border border-[var(--sr-border-subtle)] bg-[var(--sr-bg-surface)] flex items-center justify-between gap-2"
              >
                <div className="min-w-0 flex items-center gap-2.5">
                  <ScanFace size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{f.label || 'چهره ثبت‌شده'}</div>
                    <div className="text-[11px] text-[var(--sr-text-secondary)]">
                      ثبت: {fmtTime(f.created_at)}
                      {f.last_used_at ? ` · آخرین ورود: ${fmtTime(f.last_used_at)}` : ''}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy || faces.length <= 1}
                  onClick={() => handleDeleteFace(f)}
                  title={faces.length <= 1 ? 'ثبت چهره اجباری است؛ برای حذف آخرین چهره ابتدا چهره جدید ثبت کنید.' : 'حذف چهره'}
                  aria-label={`حذف چهره ${f.label || ''}`}
                  className="sr-focus-ring p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Section 2: Passkeys (WebAuthn) */}
      <div className="space-y-3 pt-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--sr-text-secondary)]">
            <Fingerprint size={15} />
            <span>کلیدهای عبور (Passkey / اثر انگشت / Face ID)</span>
          </div>
          <span className="text-[11px] text-[var(--sr-text-secondary)]">
            {fa(passkeys.length)} دستگاه
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleGenerateQr}
            className="sr-focus-ring sr-pressable min-h-[40px] px-3 py-2 rounded-xl border border-[var(--sr-border-strong)] bg-[var(--sr-bg-surface-2)] hover:bg-[var(--sr-bg-surface-hover)] text-[var(--sr-text-primary)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
          >
            <QrCode size={14} />
            <span>افزودن گوشی با QR کد</span>
          </button>
          <button
            type="button"
            disabled={busy || !supported}
            onClick={handleRegisterCurrentDevice}
            className="sr-focus-ring sr-pressable min-h-[40px] px-3 py-2 rounded-xl border border-[var(--sr-border-strong)] bg-[var(--sr-bg-surface-2)] hover:bg-[var(--sr-bg-surface-hover)] text-[var(--sr-text-primary)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Fingerprint size={14} />
            <span>ثبت همین دستگاه</span>
          </button>
        </div>

        {/* Passkey QR Code display */}
        {qrState && (
          <div className="p-4 rounded-2xl border border-emerald-500/25 bg-[var(--sr-bg-surface-2)] space-y-3 text-center">
            <div className="text-xs font-bold">
              کد QR را با دوربین گوشی اسکن کنید تا کلید عبور ثبت شود
            </div>
            <div className="inline-block p-2.5 rounded-2xl bg-white shadow-sm">
              <img
                src={qrState.dataUrl}
                alt="کد QR ثبت کلید عبور روی گوشی"
                className="w-[200px] h-[200px] block"
              />
            </div>
            <div className="flex items-center justify-center gap-3 text-xs">
              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300" dir="ltr">
                {qrState.secondsLeft > 0
                  ? `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
                  : 'منقضی شد'}
              </span>
              <button
                type="button"
                onClick={() => handleCopyLink(qrState.enrollUrl)}
                className="sr-focus-ring inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/[0.06] dark:bg-white/10 text-xs font-semibold cursor-pointer transition-colors"
              >
                {copied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                <span>{copied ? 'کپی شد' : 'کپی لینک ثبت'}</span>
              </button>
              <button
                type="button"
                onClick={() => { setQrState(null); load() }}
                className="sr-focus-ring px-2.5 py-1 rounded-lg text-xs font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer"
              >
                بروزرسانی لیست
              </button>
            </div>
          </div>
        )}

        {/* Registered passkeys list */}
        {passkeys.length === 0 ? (
          <div className="p-3.5 rounded-xl bg-[var(--sr-bg-surface-2)] text-xs text-[var(--sr-text-secondary)] text-center">
            هنوز هیچ کلید عبوری ثبت نشده است.
          </div>
        ) : (
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {passkeys.map((pk) => (
              <div
                key={pk.id}
                className="p-3 rounded-xl border border-[var(--sr-border-subtle)] bg-[var(--sr-bg-surface-2)] flex items-center justify-between gap-2"
              >
                <div className="min-w-0 flex items-center gap-2.5">
                  <Smartphone size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{pk.label || 'کلید عبور'}</div>
                    <div className="text-[11px] text-[var(--sr-text-secondary)]">
                      ثبت: {fmtTime(pk.created_at)}
                      {pk.last_used_at ? ` · آخرین ورود: ${fmtTime(pk.last_used_at)}` : ''}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDelete(pk)}
                  aria-label={`حذف کلید عبور ${pk.label || ''}`}
                  className="sr-focus-ring p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
