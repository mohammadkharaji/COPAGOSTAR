import { useCallback, useEffect, useState } from 'react'
import QRCode from 'qrcode'
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  Loader2,
  QrCode,
  RefreshCw,
  ScanFace,
  ShieldAlert,
  Smartphone,
  Trash2,
  X,
  XCircle,
} from 'lucide-react'
import { confirmDialog } from '../components/ConfirmDialog'
import {
  adminApproveDirect,
  adminApproveOtp,
  adminCreateEnrollToken,
  adminCreateFaceEnrollQr,
  adminDeleteUserPasskey,
  adminListOtpRequests,
  adminListUserPasskeys,
  adminRejectOtp,
  adminSetPasskeyBypass,
} from '../api'
import { useAppearance } from '../AppearanceContext'
import { fa } from '../format'
import { AppleCard } from '../ui'

export const PASSKEY_POLICY_LABELS = {
  off: 'غیرفعال',
  optional: 'اختیاری',
  required: 'الزامی',
}

export function PasskeyPolicyBadge({ policy = 'required', isDark }) {
  const p = policy || 'required'
  const cls =
    p === 'required'
      ? isDark
        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : p === 'optional'
      ? isDark
        ? 'bg-sky-500/20 text-sky-300 border-sky-500/30'
        : 'bg-sky-50 text-sky-700 border-sky-200'
      : isDark
      ? 'bg-white/[0.06] text-slate-400 border-white/10'
      : 'bg-slate-100 text-slate-600 border-slate-200'
  return (
    <span className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-semibold border ${cls}`}>
      چهره: {PASSKEY_POLICY_LABELS[p] || p}
    </span>
  )
}

function fmtDate(iso) {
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

export function isBypassActive(bypassUntil) {
  if (!bypassUntil) return false
  try {
    return new Date(bypassUntil).getTime() > Date.now()
  } catch {
    return false
  }
}

export function UserPasskeyModal({ user, onClose, onChanged }) {
  const { isDark } = useAppearance()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [qr, setQr] = useState(null) // { dataUrl, enrollUrl, expiresAt }
  const [copied, setCopied] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setErr('')
    try {
      const res = await adminListUserPasskeys(user.id)
      setData(res)
    } catch (ex) {
      setErr(ex?.message || 'دریافت اطلاعات کلید عبور ناموفق بود.')
    } finally {
      setLoading(false)
    }
  }, [user.id])

  useEffect(() => {
    load()
  }, [load])

  const generateQr = async () => {
    if (busy) return
    setBusy(true)
    setErr('')
    setMsg('')
    try {
      const res = await adminCreateEnrollToken(user.id, 300)
      const dataUrl = await QRCode.toDataURL(res.enroll_url, { width: 220, margin: 2 })
      setQr({ dataUrl, enrollUrl: res.enroll_url, expiresAt: res.expires_at, kind: 'passkey' })
      setMsg('لینک و کد QR یک‌بارمصرف ۵ دقیقه‌ای کلید عبور (Passkey) ایجاد شد.')
    } catch (ex) {
      setErr(ex?.message || 'ساخت لینک ثبت ناموفق بود.')
    } finally {
      setBusy(false)
    }
  }

  const generateFaceQr = async () => {
    if (busy) return
    setBusy(true)
    setErr('')
    setMsg('')
    try {
      const res = await adminCreateFaceEnrollQr(user.id, 300)
      const dataUrl = await QRCode.toDataURL(res.qr_url, { width: 220, margin: 2 })
      setQr({ dataUrl, enrollUrl: res.qr_url, expiresAt: res.expires_at, kind: 'face' })
      setMsg('لینک و کد QR یک‌بارمصرف ۵ دقیقه‌ای ثبت چهره با دوربین ایجاد شد.')
    } catch (ex) {
      setErr(ex?.message || 'ساخت کد QR ثبت چهره ناموفق بود.')
    } finally {
      setBusy(false)
    }
  }

  const copyLink = async () => {
    if (!qr?.enrollUrl) return
    try {
      await navigator.clipboard.writeText(qr.enrollUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // ignore clipboard errors
    }
  }

  const revoke = async (pk) => {
    if (busy) return
    if (!await confirmDialog({ title: 'ابطال کلید عبور', message: `کلید عبور «${pk.label || 'بدون نام'}» برای «${user.username}» باطل شود؟`, confirmLabel: 'ابطال کلید' })) return
    setBusy(true)
    setErr('')
    setMsg('')
    try {
      await adminDeleteUserPasskey(pk.id)
      setMsg('کلید عبور باطل شد.')
      await load()
      onChanged?.()
    } catch (ex) {
      setErr(ex?.message || 'ابطال کلید عبور ناموفق بود.')
    } finally {
      setBusy(false)
    }
  }

  const setBypass = async (hours) => {
    if (busy) return
    setBusy(true)
    setErr('')
    setMsg('')
    try {
      await adminSetPasskeyBypass(user.id, hours)
      setMsg(hours > 0 ? `معافیت موقت ورود با رمز برای ${fa(hours)} ساعت فعال شد.` : 'معافیت موقت ورود با رمز لغو شد.')
      await load()
      onChanged?.()
    } catch (ex) {
      setErr(ex?.message || 'تنظیم معافیت موقت ناموفق بود.')
    } finally {
      setBusy(false)
    }
  }

  const passkeys = data?.passkeys || []
  const bypassActive = isBypassActive(data?.bypass_until)

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`مدیریت کلید عبور ${user.username}`}
      onClick={onClose}
      dir="rtl"
    >
      <div
        className={`w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl border shadow-2xl p-5 sm:p-6 space-y-4 ${
          isDark
            ? 'bg-[var(--sr-bg-surface)] border-white/10 text-slate-100'
            : 'bg-white border-black/[0.08] text-[#1D1D1F]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <ScanFace size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black truncate">
                مدیریت کلید عبور (Passkey) · {user.display_name || user.username}
              </h3>
              <div className="flex items-center gap-2 mt-0.5 text-xs text-[var(--sr-text-secondary)]">
                <span dir="ltr" className="font-mono">@{user.username}</span>
                {data && <PasskeyPolicyBadge policy={data.policy} isDark={isDark} />}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="sr-focus-ring p-1.5 rounded-xl hover:bg-black/[0.06] dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {err && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-2" role="alert">
            <AlertCircle size={15} className="shrink-0" />
            <span>{err}</span>
          </div>
        )}
        {msg && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2" role="status">
            <CheckCircle2 size={15} className="shrink-0" />
            <span>{msg}</span>
          </div>
        )}

        {loading && !data ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-[var(--sr-text-secondary)]">
            <Loader2 size={16} className="animate-spin text-emerald-600" />
            <span>در حال بارگذاری…</span>
          </div>
        ) : (
          <>
            {/* 1. Generate Enrollment QR (Face Camera + Passkey) */}
            <div className="p-4 rounded-2xl border border-[var(--sr-border-subtle)] bg-[var(--sr-bg-surface-2)] space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="text-xs font-bold">ثبت چهره / گوشی جدید با کد QR (۵ دقیقه‌ای)</div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    disabled={busy || data?.policy === 'off'}
                    onClick={generateFaceQr}
                    className="sr-focus-ring inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-700 hover:bg-emerald-600 text-white transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <Camera size={14} />
                    <span>تولید QR ثبت چهره با دوربین</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy || data?.policy === 'off'}
                    onClick={generateQr}
                    className="sr-focus-ring inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <QrCode size={14} />
                    <span>تولید کد QR ثبت</span>
                  </button>
                </div>
              </div>
              {data?.policy === 'off' && (
                <p className="text-xs text-amber-700 dark:text-amber-300">
                  سیاست نقش این کاربر «غیرفعال» است. برای ثبت چهره یا کلید عبور، ابتدا در بخش نقش‌ها سیاست را روی «اختیاری» یا «الزامی» بگذارید.
                </p>
              )}
              {qr && (
                <div className="pt-2 flex flex-col items-center gap-2.5 text-center">
                  <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                    {qr.kind === 'face' ? 'کد QR ثبت چهره با دوربین گوشی' : 'کد QR ثبت کلید عبور (Passkey)'}
                  </div>
                  <div className="p-2.5 rounded-2xl bg-white shadow-sm">
                    <img
                      src={qr.dataUrl}
                      alt={qr.kind === 'face' ? 'کد QR ثبت چهره با دوربین' : 'کد QR ثبت کلید عبور'}
                      className="w-[190px] h-[190px] block"
                    />
                  </div>
                  <div className="flex items-center gap-2 flex-wrap justify-center">
                    <button
                      type="button"
                      onClick={copyLink}
                      className="sr-focus-ring inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-black/[0.06] dark:bg-white/10 cursor-pointer transition-colors"
                    >
                      {copied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                      <span>{copied ? 'لینک کپی شد' : 'کپی لینک برای ارسال به کاربر'}</span>
                    </button>
                    <span className="text-[11px] text-[var(--sr-text-secondary)]">
                      انقضا: {fmtDate(qr.expiresAt)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* 2. Temporary Password Bypass */}
            <div className="p-4 rounded-2xl border border-[var(--sr-border-subtle)] bg-[var(--sr-bg-surface-2)] space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-bold flex items-center gap-1.5">
                  <Clock size={14} className="text-amber-600 dark:text-amber-400" />
                  <span>معافیت موقت ورود با رمز (بازیابی اضطراری)</span>
                </span>
                {bypassActive && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                    فعال تا {fmtDate(data.bypass_until)}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setBypass(24)}
                  className="sr-focus-ring px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white transition-colors disabled:opacity-50 cursor-pointer"
                >
                  فعال‌سازی ۲۴ ساعته
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setBypass(72)}
                  className="sr-focus-ring px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-200 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  ۷۲ ساعته
                </button>
                {bypassActive && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setBypass(0)}
                    className="sr-focus-ring px-3 py-1.5 rounded-xl text-xs font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    لغو معافیت
                  </button>
                )}
              </div>
            </div>

            {/* 3. Registered Passkeys */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-[var(--sr-text-secondary)]">
                دستگاه‌های ثبت‌شده ({fa(passkeys.length)})
              </div>
              {passkeys.length === 0 ? (
                <div className="p-4 rounded-xl bg-[var(--sr-bg-surface-2)] text-xs text-center text-[var(--sr-text-secondary)]">
                  هنوز کلید عبوری برای این کاربر ثبت نشده است.
                </div>
              ) : (
                <div className="space-y-2">
                  {passkeys.map((pk) => (
                    <div
                      key={pk.id}
                      className="p-3 rounded-xl border border-[var(--sr-border-subtle)] bg-[var(--sr-bg-surface-2)] flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Smartphone size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">{pk.label || 'کلید عبور'}</div>
                          <div className="text-[11px] text-[var(--sr-text-secondary)]">
                            ثبت: {fmtDate(pk.created_at)}
                            {pk.last_used_at ? ` · آخرین استفاده: ${fmtDate(pk.last_used_at)}` : ''}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => revoke(pk)}
                        className="sr-focus-ring inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 size={13} />
                        <span>ابطال</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

const OTP_STATUS_META = {
  pending: { label: 'در انتظار بررسی', clsDark: 'bg-amber-500/20 text-amber-300', clsLight: 'bg-amber-50 text-amber-800' },
  otp_issued: { label: 'کد OTP صادر شد', clsDark: 'bg-sky-500/20 text-sky-300', clsLight: 'bg-sky-50 text-sky-800' },
  direct_approved: { label: 'تأیید مستقیم (آماده ورود)', clsDark: 'bg-emerald-500/20 text-emerald-300', clsLight: 'bg-emerald-50 text-emerald-800' },
  used: { label: 'استفاده‌شده', clsDark: 'bg-emerald-500/15 text-emerald-300', clsLight: 'bg-emerald-50 text-emerald-700' },
  rejected: { label: 'ردشده', clsDark: 'bg-rose-500/20 text-rose-300', clsLight: 'bg-rose-50 text-rose-700' },
  expired: { label: 'منقضی‌شده', clsDark: 'bg-white/10 text-slate-400', clsLight: 'bg-slate-100 text-slate-600' },
}

export function EmergencyOtpRequestsTab() {
  const { isDark } = useAppearance()
  const [requests, setRequests] = useState([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)
  const [err, setErr] = useState('')
  const [issuedCode, setIssuedCode] = useState(null) // { id, username, otp, expiresAt }
  const [copiedOtp, setCopiedOtp] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setErr('')
    try {
      const res = await adminListOtpRequests(50)
      setRequests(res.requests || [])
    } catch (ex) {
      setErr(ex?.message || 'دریافت درخواست‌های OTP ناموفق بود.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
    const timer = setInterval(load, 10000)
    return () => clearInterval(timer)
  }, [load])

  const handleApproveOtp = async (req) => {
    setBusyId(req.id)
    setErr('')
    try {
      const res = await adminApproveOtp(req.id)
      setIssuedCode({
        id: req.id,
        username: req.username,
        displayName: req.display_name,
        otp: res.otp,
        expiresAt: res.expires_at,
        emailSent: Boolean(res.email_sent),
        emailTo: res.email_to || '',
        emailError: res.email_error || '',
      })
      await load()
    } catch (ex) {
      setErr(ex?.message || 'صدور کد OTP ناموفق بود.')
    } finally {
      setBusyId(null)
    }
  }

  const handleApproveDirect = async (req) => {
    setBusyId(req.id)
    setErr('')
    try {
      await adminApproveDirect(req.id)
      await load()
    } catch (ex) {
      setErr(ex?.message || 'تأیید ورود مستقیم ناموفق بود.')
    } finally {
      setBusyId(null)
    }
  }

  const handleReject = async (req) => {
    setBusyId(req.id)
    setErr('')
    try {
      await adminRejectOtp(req.id)
      await load()
    } catch (ex) {
      setErr(ex?.message || 'رد درخواست ناموفق بود.')
    } finally {
      setBusyId(null)
    }
  }

  const copyOtp = async () => {
    if (!issuedCode?.otp) return
    try {
      await navigator.clipboard.writeText(issuedCode.otp)
      setCopiedOtp(true)
      setTimeout(() => setCopiedOtp(false), 2000)
    } catch {
      // ignore
    }
  }

  const pendingCount = requests.filter((r) => r.status === 'pending').length

  return (
    <AppleCard
      title="درخواست‌های OTP اضطراری"
      subtitle="مدیریت درخواست‌های ورود اضطراری مدیران در زمان قطع اتصال QR / بلوتوث — امکان صدور کد ۶ رقمی یک‌بارمصرف یا تأیید مستقیم نشست"
      badge={pendingCount > 0 ? `${fa(pendingCount)} در انتظار` : `${fa(requests.length)} درخواست`}
      action={
        <button
          type="button"
          onClick={load}
          className={`sr-focus-ring inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
            isDark ? 'bg-white/10 hover:bg-white/15 text-slate-100' : 'bg-black/[0.05] hover:bg-black/[0.08] text-[#1D1D1F]'
          }`}
        >
          <RefreshCw size={14} />
          <span>بروزرسانی</span>
        </button>
      }
    >
      {err && (
        <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-2" role="alert">
          <AlertCircle size={15} />
          <span>{err}</span>
        </div>
      )}

      {/* One-time generated 6-digit OTP banner */}
      {issuedCode && (
        <div className="mb-5 p-4 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 flex items-center justify-between flex-wrap gap-3" role="status">
          <div className="space-y-1">
            <div className="text-xs font-extrabold text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5">
              <KeyRound size={15} />
              <span>کد OTP ۶ رقمی برای «{issuedCode.displayName || issuedCode.username}» صادر شد (فقط همین یک بار نمایش داده می‌شود):</span>
            </div>
            <div className="text-xs text-[var(--sr-text-secondary)]">
              این کد را از طریق تلفن یا پیام‌رسان به کاربر اعلام کنید. اعتبار تا {fmtDate(issuedCode.expiresAt)}
            </div>
            {issuedCode.emailSent && issuedCode.emailTo && (
              <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                ✓ کد به‌صورت خودکار به ایمیل <span dir="ltr" className="font-mono">{issuedCode.emailTo}</span> نیز ارسال شد.
              </div>
            )}
            {!issuedCode.emailSent && issuedCode.emailError && (
              <div className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                ارسال خودکار ایمیل به <span dir="ltr" className="font-mono">{issuedCode.emailTo}</span> ناموفق بود ({issuedCode.emailError})؛ کد را دستی در اختیار کاربر بگذارید.
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span
              dir="ltr"
              className="px-4 py-2 rounded-xl font-mono text-xl font-black bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 select-all"
            >
              {issuedCode.otp}
            </span>
            <button
              type="button"
              onClick={copyOtp}
              className="sr-focus-ring inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-700 hover:bg-emerald-600 text-white transition-colors cursor-pointer"
            >
              {copiedOtp ? <Check size={14} /> : <Copy size={14} />}
              <span>{copiedOtp ? 'کپی شد' : 'کپی کد'}</span>
            </button>
            <button
              type="button"
              onClick={() => setIssuedCode(null)}
              aria-label="بستن نمایش کد"
              className="sr-focus-ring p-2 rounded-xl hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {loading && requests.length === 0 ? (
        <div className="py-10 text-center text-xs text-[var(--sr-text-secondary)]">در حال بارگذاری درخواست‌ها…</div>
      ) : requests.length === 0 ? (
        <div className="py-10 text-center text-xs text-[var(--sr-text-secondary)] flex flex-col items-center gap-2">
          <ShieldAlert size={24} className="opacity-40" />
          <span>هنوز هیچ درخواست ورود اضطراری ثبت نشده است.</span>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead>
              <tr className={`border-b ${isDark ? 'border-white/10 text-slate-400' : 'border-black/[0.06] text-[#86868B]'}`}>
                <th className="py-3 px-3 font-semibold">کاربر</th>
                <th className="py-3 px-3 font-semibold">علت درخواست</th>
                <th className="py-3 px-3 font-semibold">دستگاه / IP</th>
                <th className="py-3 px-3 font-semibold">زمان</th>
                <th className="py-3 px-3 font-semibold">وضعیت</th>
                <th className="py-3 px-3 font-semibold">عملیات</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => {
                const st = OTP_STATUS_META[r.status] || OTP_STATUS_META.expired
                const isPending = r.status === 'pending'
                const isBusy = busyId === r.id
                return (
                  <tr
                    key={r.id}
                    className={`border-b transition-colors ${isDark ? 'border-white/[0.04] hover:bg-white/[0.03]' : 'border-black/[0.03] hover:bg-black/[0.015]'}`}
                  >
                    <td className="py-3 px-3">
                      <div className="font-bold">{r.display_name || r.username}</div>
                      <div className="text-[11px] text-[var(--sr-text-secondary)]">
                        <span dir="ltr" className="font-mono">@{r.username}</span> · {r.role_name}
                      </div>
                    </td>
                    <td className="py-3 px-3 max-w-xs">
                      <span className="text-xs">{r.reason || '—'}</span>
                    </td>
                    <td className="py-3 px-3">
                      <div>{r.device || 'نامشخص'}</div>
                      <div className="font-mono text-[11px] text-[var(--sr-text-secondary)]" dir="ltr">{r.ip || '—'}</div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-[var(--sr-text-secondary)]">
                      {fmtDate(r.created_at)}
                    </td>
                    <td className="py-3 px-3">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${isDark ? st.clsDark : st.clsLight}`}>
                        {st.label}
                      </span>
                      {r.approved_by && (
                        <div className="text-[10px] text-[var(--sr-text-secondary)] mt-0.5">توسط {r.approved_by}</div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      {isPending ? (
                        <div className="flex items-center flex-wrap gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleApproveOtp(r)}
                            className="sr-focus-ring inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-700 hover:bg-emerald-600 text-white transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            <KeyRound size={12} />
                            <span>ارسال کد OTP ۶ رقمی</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleApproveDirect(r)}
                            className="sr-focus-ring inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-sky-600 hover:bg-sky-500 text-white transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            <CheckCircle2 size={12} />
                            <span>تأیید ورود مستقیم</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleReject(r)}
                            className="sr-focus-ring inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-rose-500/15 hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            <XCircle size={12} />
                            <span>رد درخواست</span>
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-[var(--sr-text-secondary)]">—</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </AppleCard>
  )
}
