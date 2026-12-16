import { useEffect, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, Loader2, ScanFace, ShieldCheck, Smartphone } from 'lucide-react'
import { faceSessionStatus, faceSessionSubmit } from './api'
import FaceCameraCapture from './face/FaceCameraCapture'

function defaultFaceDeviceLabel() {
  if (typeof navigator === 'undefined') return 'دوربین گوشی'
  const ua = navigator.userAgent || ''
  if (/iPhone/i.test(ua)) return 'دوربین آیفون'
  if (/iPad/i.test(ua)) return 'دوربین آیپد'
  if (/Android/i.test(ua)) return 'دوربین گوشی اندروید'
  if (/Macintosh|Mac OS/i.test(ua)) return 'وب‌کم مک‌بوک'
  if (/Windows/i.test(ua)) return 'وب‌کم ویندوز'
  return 'دوربین گوشی'
}

export default function FaceAuthPage({ token: initialToken, onDone }) {
  const [token] = useState(() => (initialToken || '').trim())
  const [status, setStatus] = useState('loading') // loading | ready | busy | done | error
  const [info, setInfo] = useState(null)
  const [label, setLabel] = useState(defaultFaceDeviceLabel)
  const [error, setError] = useState('')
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
      setError('لینک احراز هویت چهره نامعتبر یا ناقص است.')
      return undefined
    }
    setStatus('loading')
    setError('')
    faceSessionStatus(token)
      .then((res) => {
        if (!active) return
        setInfo(res)
        if (res.status && res.status !== 'pending') {
          setError(
            res.status === 'verified' || res.status === 'used'
              ? 'این نشست احراز هویت قبلاً تکمیل شده است.'
              : 'مهلت این نشست به پایان رسیده است. لطفاً کد QR جدید روی رایانه تولید کنید.',
          )
          setStatus('error')
          return
        }
        setStatus('ready')
      })
      .catch((err) => {
        if (!active) return
        setError(err?.message || 'نشست احراز هویت چهره نامعتبر یا منقضی شده است.')
        setStatus('error')
      })
    return () => {
      active = false
    }
  }, [token])

  const handleCapture = async ({ frame1_b64, frame2_b64 }) => {
    if (!token || status === 'busy') return
    setStatus('busy')
    setError('')
    try {
      await faceSessionSubmit(
        token,
        frame1_b64,
        frame2_b64,
        info?.kind === 'enroll' ? (label.trim() || defaultFaceDeviceLabel()) : '',
      )
      setStatus('done')
    } catch (err) {
      setError(err?.message || 'تأیید چهره ناموفق بود. لطفاً در نور مناسب دوباره تلاش کنید.')
      setStatus('ready')
    }
  }

  const goHome = () => {
    if (typeof onDone === 'function') {
      onDone()
    } else if (typeof window !== 'undefined') {
      window.location.href = '/'
    }
  }

  const isEnroll = info?.kind === 'enroll'
  const pageTitle = info
    ? isEnroll
      ? 'ثبت چهره با دوربین'
      : 'تأیید چهره برای ورود به داشبورد'
    : 'احراز هویت با دوربین چهره'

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
              <h1 className="text-lg font-black mt-0.5">{pageTitle}</h1>
            </div>
          </div>

          {/* Loading */}
          {status === 'loading' && (
            <div className="py-10 flex flex-col items-center justify-center gap-3 text-xs text-[var(--sr-text-secondary)]" role="status">
              <Loader2 size={24} className="animate-spin text-emerald-600" />
              <span>در حال بررسی اعتبار نشست چهره…</span>
            </div>
          )}

          {/* Fatal Error */}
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
                کدهای QR احراز هویت چهره یک‌بارمصرف و زمان‌دار هستند. لطفاً روی رایانه کد QR جدید تولید کرده و دوباره اسکن کنید.
              </p>
              <button
                type="button"
                onClick={goHome}
                className="sr-focus-ring sr-pressable w-full min-h-[46px] rounded-2xl bg-emerald-700 hover:bg-emerald-600 text-white text-sm font-bold transition-colors cursor-pointer"
              >
                بازگشت به صفحهٔ ورود
              </button>
            </div>
          )}

          {/* Ready / Busy */}
          {(status === 'ready' || status === 'busy') && info && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-[var(--sr-bg-surface-2)] border border-[var(--sr-border-subtle)] space-y-1">
                <div className="text-xs text-[var(--sr-text-secondary)]">حساب کاربری</div>
                <div className="text-sm font-black">{info.display_name || info.username}</div>
                <div className="text-xs text-[var(--sr-text-secondary)] font-mono" dir="ltr">
                  @{info.username}
                </div>
              </div>

              {isEnroll && (
                <div>
                  <label
                    htmlFor="face-device-label"
                    className="block text-xs font-bold mb-1.5 text-[var(--sr-text-secondary)]"
                  >
                    نام دستگاه / برچسب (اختیاری)
                  </label>
                  <div className="relative flex items-center">
                    <Smartphone size={16} className="absolute right-3.5 text-[var(--sr-text-tertiary)] pointer-events-none" />
                    <input
                      id="face-device-label"
                      type="text"
                      value={label}
                      onChange={(e) => setLabel(e.target.value)}
                      maxLength={80}
                      placeholder="مثلاً دوربین گوشی شخصی"
                      className="sr-focus-ring w-full rounded-2xl pr-10 pl-4 py-2.5 text-xs bg-[var(--sr-bg-surface-2)] border border-[var(--sr-border-subtle)] text-[var(--sr-text-primary)] transition-colors"
                    />
                  </div>
                </div>
              )}

              <FaceCameraCapture
                livenessPrompt={info.liveness_prompt_fa}
                probeAuth={{ token }}
                onCapture={handleCapture}
                busy={status === 'busy'}
                error={error}
                submitLabel={isEnroll ? 'ثبت تصویر دوم و ذخیره چهره' : 'ثبت تصویر دوم و تأیید چهره'}
              />
            </div>
          )}

          {/* Done */}
          {status === 'done' && (
            <div className="space-y-4 text-center py-2">
              <div className="w-16 h-16 mx-auto rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <CheckCircle2 size={34} />
              </div>
              <div className="space-y-2">
                <h2 className="text-base font-black text-emerald-700 dark:text-emerald-300">
                  {isEnroll ? 'چهره شما با موفقیت ثبت شد' : 'چهره شما با موفقیت تأیید شد'}
                </h2>
                <p className="text-xs text-[var(--sr-text-secondary)] leading-relaxed">
                  {isEnroll
                    ? 'می‌توانید به رایانه خود بازگردید؛ پنجرهٔ ثبت به‌صورت خودکار به‌روزرسانی می‌شود و از این پس می‌توانید با دوربین گوشی وارد شوید.'
                    : 'می‌توانید به رایانه خود بازگردید؛ داشبورد به‌صورت خودکار برای شما باز می‌شود.'}
                </p>
              </div>
              <button
                type="button"
                onClick={goHome}
                className="sr-focus-ring sr-pressable w-full min-h-[46px] rounded-2xl bg-emerald-700 hover:bg-emerald-600 text-white text-sm font-bold transition-colors cursor-pointer"
              >
                بازگشت به صفحهٔ ورود
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
