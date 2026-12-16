import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertCircle, Camera, CheckCircle2, Loader2, RefreshCw } from 'lucide-react'
import { faceProbeFrame } from '../api'

const DEFAULT_PROMPT = 'سر خود را کمی به سمت راست بچرخانید'
const PROBE_INTERVAL_MS = 500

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

function captureVideoFrame(videoEl, maxDim = 640, quality = 0.85) {
  if (!videoEl) return ''
  const rawW = videoEl.videoWidth || 640
  const rawH = videoEl.videoHeight || 480
  const maxSide = Math.max(rawW, rawH)
  const scale = maxSide > maxDim ? maxDim / maxSide : 1
  const w = Math.max(1, Math.round(rawW * scale))
  const h = Math.max(1, Math.round(rawH * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  ctx.drawImage(videoEl, 0, 0, w, h)
  return canvas.toDataURL('image/jpeg', quality)
}

export default function FaceCameraCapture({
  livenessPrompt = DEFAULT_PROMPT,
  probeAuth = null,
  onCapture,
  busy = false,
  error: externalError = '',
  submitLabel = 'ثبت تصویر دوم و تأیید چهره',
}) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const mountedRef = useRef(true)
  const onCaptureRef = useRef(onCapture)
  onCaptureRef.current = onCapture

  const [cameraState, setCameraState] = useState('starting') // starting | ready | captured | error
  const [cameraError, setCameraError] = useState('')
  const [step, setStep] = useState(1) // 1 = frontal, 2 = liveness turn
  const [frame1, setFrame1] = useState('')
  const [probeHint, setProbeHint] = useState('')
  const [probeOk, setProbeOk] = useState(false)

  const stepRef = useRef(1)
  const frame1Ref = useRef('')
  const baseYawRef = useRef(null)
  const okStreakRef = useRef(0)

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
    stepRef.current = 1
    frame1Ref.current = ''
    baseYawRef.current = null
    okStreakRef.current = 0
    setStep(1)
    setFrame1('')
    setProbeHint('')
    setProbeOk(false)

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

  const probeAuthKey = probeAuth
    ? `${probeAuth.token || ''}|${probeAuth.mfa_token || ''}|${probeAuth.enroll_mfa_token || ''}|${probeAuth.authenticated ? '1' : ''}`
    : ''

  // Sequential live framing & auto-capture loop (every 500ms, zero overlapping requests)
  useEffect(() => {
    if (cameraState !== 'ready' || busy || !probeAuth) return undefined

    let cancelled = false
    let timerId = null

    const authPayload = {}
    if (probeAuth.token) authPayload.token = probeAuth.token
    if (probeAuth.mfa_token) authPayload.mfa_token = probeAuth.mfa_token
    if (probeAuth.enroll_mfa_token) authPayload.enroll_mfa_token = probeAuth.enroll_mfa_token

    const scheduleNext = () => {
      if (!cancelled && mountedRef.current) {
        timerId = setTimeout(runTick, PROBE_INTERVAL_MS)
      }
    }

    const runTick = async () => {
      if (cancelled || !mountedRef.current) return
      const tinyFrame = captureVideoFrame(videoRef.current, 320, 0.65)
      if (!tinyFrame) {
        scheduleNext()
        return
      }

      const curStep = stepRef.current
      try {
        const res = await faceProbeFrame({
          frame_b64: tinyFrame,
          step: curStep,
          base_yaw: curStep === 2 ? baseYawRef.current : null,
          ...authPayload,
        })
        if (cancelled || !mountedRef.current) return

        const isOk = Boolean(res?.ok)
        if (res?.hint) setProbeHint(res.hint)
        setProbeOk(isOk)

        if (curStep === 1) {
          if (isOk) {
            okStreakRef.current += 1
            if (okStreakRef.current >= 2) {
              const highRes1 = captureVideoFrame(videoRef.current, 640, 0.85)
              if (highRes1) {
                baseYawRef.current = typeof res?.yaw === 'number' ? res.yaw : null
                okStreakRef.current = 0
                frame1Ref.current = highRes1
                stepRef.current = 2
                setCameraError('')
                setFrame1(highRes1)
                setStep(2)
                setProbeOk(false)
                setProbeHint('تصویر اول ثبت شد! اکنون سر خود را کمی به راست یا چپ بچرخانید')
              }
            }
          } else {
            okStreakRef.current = 0
          }
        } else if (curStep === 2 && isOk && frame1Ref.current) {
          const highRes2 = captureVideoFrame(videoRef.current, 640, 0.85)
          if (highRes2) {
            cancelled = true
            setCameraError('')
            stopTracks()
            setCameraState('captured')
            try {
              await onCaptureRef.current?.({
                frame1_b64: frame1Ref.current,
                frame2_b64: highRes2,
              })
            } catch {
              // parent handles error message; user can click retry
            }
            return
          }
        }
      } catch {
        // transient network / probe error — keep manual fallback available and retry next tick
      }
      scheduleNext()
    }

    timerId = setTimeout(runTick, PROBE_INTERVAL_MS)
    return () => {
      cancelled = true
      if (timerId !== null) clearTimeout(timerId)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraState, busy, probeAuthKey, stopTracks])

  const handleCaptureStep1 = () => {
    if (cameraState !== 'ready' || busy) return
    const dataUrl = captureVideoFrame(videoRef.current, 640, 0.85)
    if (!dataUrl) {
      setCameraError('دریافت تصویر از دوربین ممکن نشد. لطفاً دوباره تلاش کنید.')
      return
    }
    setCameraError('')
    frame1Ref.current = dataUrl
    stepRef.current = 2
    okStreakRef.current = 0
    setFrame1(dataUrl)
    setStep(2)
    setProbeOk(false)
    setProbeHint('')
  }

  const handleCaptureStep2 = async () => {
    const f1 = frame1 || frame1Ref.current
    if (cameraState !== 'ready' || busy || !f1) return
    const frame2 = captureVideoFrame(videoRef.current, 640, 0.85)
    if (!frame2) {
      setCameraError('دریافت تصویر دوم از دوربین ممکن نشد. لطفاً دوباره تلاش کنید.')
      return
    }
    setCameraError('')
    stopTracks()
    setCameraState('captured')
    try {
      await onCapture?.({ frame1_b64: f1, frame2_b64: frame2 })
    } catch {
      // parent handles error message; user can click retry
    }
  }

  const combinedError = cameraError || externalError
  const ovalBorderClass = probeOk
    ? 'border-solid border-emerald-400 shadow-[0_0_0_9999px_rgba(2,6,23,0.42)]'
    : probeAuth && probeHint
    ? 'border-dashed border-amber-400/90 shadow-[0_0_0_9999px_rgba(2,6,23,0.42)]'
    : 'border-dashed border-emerald-400/80 shadow-[0_0_0_9999px_rgba(2,6,23,0.42)]'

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
            <div
              className={`w-[54%] h-[78%] rounded-[50%] border-2 transition-colors duration-200 ${ovalBorderClass}`}
            />
          </div>
        )}

        {cameraState === 'ready' && probeAuth && probeHint && (
          <div className="pointer-events-none absolute bottom-2.5 inset-x-3 flex justify-center">
            <span
              className={`px-3 py-1 rounded-full text-[11px] font-bold border shadow-sm ${
                probeOk
                  ? 'bg-emerald-600/95 border-emerald-300/60 text-white'
                  : 'bg-slate-900/85 border-amber-400/50 text-amber-200'
              }`}
            >
              {probeHint}
            </span>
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
          className={`p-3 rounded-xl border text-xs font-bold text-center leading-relaxed transition-colors ${
            probeOk
              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-800 dark:text-emerald-200'
              : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-800 dark:text-emerald-200'
          }`}
          role="status"
        >
          {probeAuth && probeHint
            ? probeHint
            : step === 1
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

      {/* Manual capture fallback & retry buttons */}
      <div className="flex items-center gap-2">
        {cameraState === 'ready' && step === 1 && (
          <button
            type="button"
            disabled={busy}
            onClick={handleCaptureStep1}
            className={
              probeAuth
                ? 'sr-focus-ring sr-pressable flex-1 min-h-[40px] px-3.5 py-2 rounded-xl border border-[var(--sr-border-strong)] bg-[var(--sr-bg-surface-2)] hover:bg-[var(--sr-bg-surface-hover)] text-[var(--sr-text-secondary)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer'
                : 'sr-focus-ring sr-pressable flex-1 min-h-[46px] px-4 py-2.5 rounded-2xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer'
            }
          >
            <Camera size={15} />
            <span>{probeAuth ? 'ثبت دستی تصویر — ثبت تصویر اول (روبه‌رو)' : 'ثبت تصویر اول (روبه‌رو)'}</span>
          </button>
        )}

        {cameraState === 'ready' && step === 2 && (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={handleCaptureStep2}
              className={
                probeAuth
                  ? 'sr-focus-ring sr-pressable flex-1 min-h-[40px] px-3.5 py-2 rounded-xl border border-[var(--sr-border-strong)] bg-[var(--sr-bg-surface-2)] hover:bg-[var(--sr-bg-surface-hover)] text-[var(--sr-text-secondary)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer'
                  : 'sr-focus-ring sr-pressable flex-1 min-h-[46px] px-4 py-2.5 rounded-2xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer'
              }
            >
              {busy ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
              <span>{probeAuth ? `ثبت دستی — ${submitLabel}` : submitLabel}</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                stepRef.current = 1
                frame1Ref.current = ''
                baseYawRef.current = null
                okStreakRef.current = 0
                setStep(1)
                setFrame1('')
                setProbeOk(false)
                setProbeHint('')
              }}
              className="sr-focus-ring min-h-[40px] px-3.5 py-2 rounded-xl border border-[var(--sr-border-strong)] bg-[var(--sr-bg-surface-2)] hover:bg-[var(--sr-bg-surface-hover)] text-xs font-semibold transition-colors cursor-pointer"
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
