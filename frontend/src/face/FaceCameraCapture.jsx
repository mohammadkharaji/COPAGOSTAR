import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertCircle, Camera, CheckCircle2, Loader2, RefreshCw } from 'lucide-react'

const DEFAULT_PROMPT = 'سر خود را کمی به سمت راست بچرخانید'

function mapCameraError(err) {
  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    return 'دسترسی به دوربین فقط در اتصال امن (HTTPS) امکان‌پذیر است.'
  }
  const name = err?.name || ''
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'دسترسی به دوربین توسط مرورگر رد شد. لطفاً در تنظیمات مرورگر اجازهٔ دوربین را فعال کرده و دوباره تلاش کنید.'
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'هیچ دوربینی روی این دستگاه شناسایی نشد. از گزینهٔ اسکن QR با گوشی استفاده کنید.'
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'دوربین توسط برنامه یا تب دیگری در حال استفاده است. آن را ببندید و دوباره تلاش کنید.'
  }
  if (name === 'OverconstrainedError') {
    return 'تنظیمات دوربین روی این دستگاه پشتیبانی نمی‌شود.'
  }
  return err?.message || 'باز کردن دوربین ناموفق بود. لطفاً دوباره تلاش کنید.'
}

function captureVideoFrame(videoEl) {
  if (!videoEl) return ''
  const rawW = videoEl.videoWidth || 640
  const rawH = videoEl.videoHeight || 480
  const scale = rawW > 640 ? 640 / rawW : 1
  const w = Math.max(1, Math.round(rawW * scale))
  const h = Math.max(1, Math.round(rawH * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  ctx.drawImage(videoEl, 0, 0, w, h)
  return canvas.toDataURL('image/jpeg', 0.85)
}

export default function FaceCameraCapture({
  livenessPrompt = DEFAULT_PROMPT,
  onCapture,
  busy = false,
  error: externalError = '',
  submitLabel = 'ثبت تصویر دوم و تأیید چهره',
}) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const mountedRef = useRef(true)

  const [cameraState, setCameraState] = useState('starting') // starting | ready | captured | error
  const [cameraError, setCameraError] = useState('')
  const [step, setStep] = useState(1) // 1 = frontal, 2 = liveness turn
  const [frame1, setFrame1] = useState('')

  const stopTracks = useCallback(() => {
    const stream = streamRef.current
    if (stream) {
      try {
        stream.getTracks().forEach((t) => {
          try {
            t.stop()
          } catch {
            // ignore track stop errors
          }
        })
      } catch {
        // ignore
      }
      streamRef.current = null
    }
    if (videoRef.current) {
      try {
        videoRef.current.srcObject = null
      } catch {
        // ignore
      }
    }
  }, [])

  const startCamera = useCallback(async () => {
    stopTracks()
    setCameraError('')
    setStep(1)
    setFrame1('')

    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      setCameraState('error')
      setCameraError('دسترسی به دوربین فقط در اتصال امن (HTTPS) امکان‌پذیر است.')
      return
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraState('error')
      setCameraError('این مرورگر از دسترسی به دوربین پشتیبانی نمی‌کند. لطفاً از Chrome یا Safari به‌روز استفاده کنید.')
      return
    }

    setCameraState('starting')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      })
      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        try {
          await videoRef.current.play()
        } catch {
          // autoplay may resolve lazily
        }
      }
      setCameraState('ready')
    } catch (err) {
      if (!mountedRef.current) return
      setCameraState('error')
      setCameraError(mapCameraError(err))
    }
  }, [stopTracks])

  useEffect(() => {
    mountedRef.current = true
    startCamera()
    return () => {
      mountedRef.current = false
      stopTracks()
    }
  }, [startCamera, stopTracks])

  const handleCaptureStep1 = () => {
    if (cameraState !== 'ready' || busy) return
    const dataUrl = captureVideoFrame(videoRef.current)
    if (!dataUrl) {
      setCameraError('دریافت تصویر از دوربین ممکن نشد. لطفاً دوباره تلاش کنید.')
      return
    }
    setCameraError('')
    setFrame1(dataUrl)
    setStep(2)
  }

  const handleCaptureStep2 = async () => {
    if (cameraState !== 'ready' || busy || !frame1) return
    const frame2 = captureVideoFrame(videoRef.current)
    if (!frame2) {
      setCameraError('دریافت تصویر دوم از دوربین ممکن نشد. لطفاً دوباره تلاش کنید.')
      return
    }
    setCameraError('')
    stopTracks()
    setCameraState('captured')
    try {
      await onCapture?.({ frame1_b64: frame1, frame2_b64: frame2 })
    } catch {
      // parent handles error message; user can click retry
    }
  }

  const combinedError = cameraError || externalError

  return (
    <div className="space-y-3.5 text-right" dir="rtl">
      {/* Step indicator */}
      <div className="flex items-center justify-between gap-2 text-xs">
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-bold border ${
            step === 1
              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
              : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400'
          }`}
        >
          {step > 1 ? <CheckCircle2 size={13} /> : <span>۱.</span>}
          <span>نگاه مستقیم</span>
        </span>
        <span className="h-px flex-1 bg-[var(--sr-border-subtle)]" />
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-bold border ${
            step === 2
              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
              : 'bg-[var(--sr-bg-surface-2)] border-[var(--sr-border-subtle)] text-[var(--sr-text-secondary)]'
          }`}
        >
          <span>۲.</span>
          <span>تأیید زنده‌بودن</span>
        </span>
      </div>

      {/* Live mirrored camera viewport with oval framing guide */}
      <div className="relative w-full aspect-[4/3] max-h-[320px] rounded-2xl overflow-hidden bg-slate-950 border border-[var(--sr-border-strong)] flex items-center justify-center">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{ transform: 'scaleX(-1)' }}
          className={`w-full h-full object-cover ${cameraState === 'ready' ? 'block' : 'hidden'}`}
        />

        {cameraState === 'ready' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
          >
            <div className="w-[54%] h-[78%] rounded-[50%] border-2 border-dashed border-emerald-400/90 shadow-[0_0_0_9999px_rgba(2,6,23,0.42)]" />
          </div>
        )}

        {cameraState === 'starting' && (
          <div className="flex flex-col items-center gap-2 text-xs text-slate-200 p-4" role="status">
            <Loader2 size={24} className="animate-spin text-emerald-400" />
            <span>در حال آماده‌سازی دوربین جلو…</span>
          </div>
        )}

        {cameraState === 'captured' && (
          <div className="flex flex-col items-center gap-2 text-xs text-slate-200 p-4" role="status">
            {busy ? (
              <>
                <Loader2 size={24} className="animate-spin text-emerald-400" />
                <span>در حال بررسی چهره و زنده‌بودن…</span>
              </>
            ) : (
              <>
                <Camera size={24} className="text-emerald-400" />
                <span>تصاویر ثبت شدند</span>
              </>
            )}
          </div>
        )}

        {cameraState === 'error' && (
          <div className="flex flex-col items-center gap-2 text-xs text-rose-200 p-5 text-center">
            <AlertCircle size={26} className="text-rose-400" />
            <span className="font-semibold leading-relaxed">{cameraError}</span>
          </div>
        )}
      </div>

      {/* Guided instruction banner */}
      {cameraState === 'ready' && (
        <div
          className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs font-bold text-emerald-800 dark:text-emerald-200 text-center leading-relaxed"
          role="status"
        >
          {step === 1
            ? 'مرحله ۱: چهرهٔ خود را داخل کادر بیضی قرار دهید و مستقیم به دوربین نگاه کنید.'
            : `مرحله ۲: ${livenessPrompt || DEFAULT_PROMPT}`}
        </div>
      )}

      {/* Error banner */}
      {combinedError && cameraState !== 'error' && (
        <div
          className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-start gap-2 leading-relaxed"
          role="alert"
        >
          <AlertCircle size={15} className="shrink-0 mt-0.5" />
          <span>{combinedError}</span>
        </div>
      )}

      {/* Action buttons */}
      <div className="flex items-center gap-2">
        {cameraState === 'ready' && step === 1 && (
          <button
            type="button"
            disabled={busy}
            onClick={handleCaptureStep1}
            className="sr-focus-ring sr-pressable flex-1 min-h-[46px] px-4 py-2.5 rounded-2xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
          >
            <Camera size={17} />
            <span>ثبت تصویر اول (روبه‌رو)</span>
          </button>
        )}

        {cameraState === 'ready' && step === 2 && (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={handleCaptureStep2}
              className="sr-focus-ring sr-pressable flex-1 min-h-[46px] px-4 py-2.5 rounded-2xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {busy ? <Loader2 size={17} className="animate-spin" /> : <CheckCircle2 size={17} />}
              <span>{submitLabel}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setStep(1)
                setFrame1('')
              }}
              className="sr-focus-ring min-h-[46px] px-3.5 py-2.5 rounded-2xl border border-[var(--sr-border-strong)] bg-[var(--sr-bg-surface-2)] hover:bg-[var(--sr-bg-surface-hover)] text-xs font-semibold transition-colors cursor-pointer"
            >
              از اول
            </button>
          </>
        )}

        {(cameraState === 'error' || (cameraState === 'captured' && !busy)) && (
          <button
            type="button"
            onClick={startCamera}
            className="sr-focus-ring sr-pressable flex-1 min-h-[46px] px-4 py-2.5 rounded-2xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <RefreshCw size={16} />
            <span>تلاش مجدد</span>
          </button>
        )}
      </div>
    </div>
  )
}
