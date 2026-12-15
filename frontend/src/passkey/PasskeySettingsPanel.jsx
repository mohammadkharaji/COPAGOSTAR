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
  QrCode,
  ScanFace,
  Smartphone,
  Trash2,
} from 'lucide-react'
import {
  beginMyPasskeyRegistration,
  createMyEnrollToken,
  deleteMyPasskey,
  finishMyPasskeyRegistration,
  listMyPasskeys,
} from '../api'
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
  const [loading, setLoading] = useState(!initialData)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [deviceLabel, setDeviceLabel] = useState('')
  const [qrState, setQrState] = useState(null) // { dataUrl, enrollUrl, expiresAt, secondsLeft }
  const [copied, setCopied] = useState(false)
  const supported = typeof window !== 'undefined' && browserSupportsWebAuthn()

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await listMyPasskeys()
      setData(res)
    } catch (err) {
      setError(err?.message || 'دریافت وضعیت کلیدهای عبور ناموفق بود.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!initialData) load()
  }, [initialData, load])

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

  const handleGenerateQr = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    setSuccess('')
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
    if (!window.confirm(`کلید عبور «${pk.label || 'بدون نام'}» حذف شود؟`)) return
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
        <span>در حال بارگذاری کلیدهای عبور…</span>
      </div>
    )
  }

  const policy = data?.policy || 'off'
  const passkeys = data?.passkeys || []

  if (policy === 'off') {
    return (
      <div className="p-4 rounded-2xl bg-[var(--sr-bg-surface-2)] border border-[var(--sr-border-subtle)] text-xs text-[var(--sr-text-secondary)] leading-relaxed">
        ورود با چهره / کلید عبور (Passkey) برای نقش شما فعال نشده است.
      </div>
    )
  }

  const mm = qrState ? Math.floor(qrState.secondsLeft / 60) : 0
  const ss = qrState ? qrState.secondsLeft % 60 : 0

  return (
    <div className="space-y-4 text-right" dir="rtl">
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
          {fa(passkeys.length)} دستگاه ثبت‌شده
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

      {/* Actions: QR enrollment + Direct registration */}
      <div className="space-y-2.5">
        <input
          type="text"
          value={deviceLabel}
          onChange={(e) => setDeviceLabel(e.target.value)}
          maxLength={80}
          placeholder="نام دستگاه برای ثبت مستقیم (اختیاری؛ مثلاً لپ‌تاپ کاری)"
          className="sr-focus-ring w-full rounded-xl px-3 py-2 text-xs bg-[var(--sr-bg-surface-2)] border border-[var(--sr-border-subtle)] text-[var(--sr-text-primary)] transition-colors"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleGenerateQr}
            className="sr-focus-ring sr-pressable min-h-[42px] px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
          >
            <QrCode size={15} />
            <span>افزودن گوشی با QR کد</span>
          </button>
          <button
            type="button"
            disabled={busy || !supported}
            onClick={handleRegisterCurrentDevice}
            className="sr-focus-ring sr-pressable min-h-[42px] px-3 py-2 rounded-xl border border-[var(--sr-border-strong)] bg-[var(--sr-bg-surface-2)] hover:bg-[var(--sr-bg-surface-hover)] text-[var(--sr-text-primary)] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Fingerprint size={15} />
            <span>ثبت همین دستگاه</span>
          </button>
        </div>
      </div>

      {/* QR Code display */}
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
          <div className="flex items-center justify-center gap-3 text-xs">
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
      <div className="space-y-2">
        <div className="text-xs font-bold text-[var(--sr-text-secondary)]">دستگاه‌های ثبت‌شده</div>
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
