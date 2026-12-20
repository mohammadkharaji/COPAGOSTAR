import { useEffect, useMemo, useRef, useState } from 'react'
import { browserSupportsWebAuthn, startAuthentication } from '@simplewebauthn/browser'
import QRCode from 'qrcode'
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Award,
  Camera,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Loader2,
  LockKeyhole,
  LogIn,
  Mail,
  QrCode,
  ScanFace,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  UserRound,
  Users,
} from 'lucide-react'
import {
  faceEnrollMfaDirect,
  faceEnrollMfaPoll,
  faceEnrollMfaQr,
  faceLoginDirect,
  faceLoginPoll,
  faceLoginStart,
  login,
  passkeyLoginOptions,
  passkeyLoginVerify,
  pollPasskeyOtp,
  requestPasskeyOtp,
  requestPasswordReset,
  verifyPasskeyOtp,
} from './api'
import { useAppearance } from './AppearanceContext'
import AppearanceSwitcher from './AppearanceSwitcher'
import ipRestrictedImg from './assets/ip-restricted.jpg'
import { CoreHorizonGlow, SpatialTiltCard } from './components/AntigravityPrimitives'
import FaceCameraCapture from './face/FaceCameraCapture'

const REMEMBER_USER_KEY = 'sr_remembered_username'

const MODULES = [
  {
    id: 'analytics',
    title: 'هوش تجاری و نبض فروش',
    subtitle: 'پایش لحظه‌ای فروش مویرگی و زنجیره‌ای',
    desc: 'تحلیل ریال خالص و ناخالص، محاسبه دقیق تعداد کالا به تفکیک قلم، تحلیل پارتو ۲۰/۸۰ و روندهای روزانه و ماهانه شعب.',
    badge: 'هسته تحلیلی OLAP',
    accent: '#10B981',
    accentSoft: 'rgba(16, 185, 129, 0.14)',
    accentBorder: 'rgba(16, 185, 129, 0.32)',
    icon: Activity,
    highlights: ['تطابق ۱۰۰٪ تعداد کالا', 'تفکیک کوپا گستر و زنجیره‌ای', 'پایش مرجوعی و خالص'],
    visualBars: [42, 68, 55, 84, 73, 95, 88],
  },
  {
    id: 'customer-club',
    title: 'باشگاه مشتریان B2B',
    subtitle: 'شبکه جامع وفاداری و رتبه‌بندی فروشگاه‌ها',
    desc: 'مدیریت پلکان وفاداری الماس، طلایی، نقره‌ای و برنزی، پایش تنوع سبد خرید و رصد مشتریان فعال و راکد سراسر کشور.',
    badge: '۸۴,۷۸۰+ مشتری',
    accent: '#F59E0B',
    accentSoft: 'rgba(245, 158, 11, 0.14)',
    accentBorder: 'rgba(245, 158, 11, 0.32)',
    icon: Award,
    highlights: ['رتبه‌بندی اعتباری VIP تا D', 'تحلیل نرخ نفوذ بازاریابی', 'پایش مشتریان راکد'],
    tiers: [
      { label: 'الماس', color: '#38BDF8', pct: '92%' },
      { label: 'طلایی', color: '#F59E0B', pct: '76%' },
      { label: 'نقره‌ای', color: '#94A3B8', pct: '58%' },
    ],
  },
  {
    id: 'visitor-club',
    title: 'باشگاه قدرت فروش',
    subtitle: 'مدیریت تارگت، پورسانت و عملکرد ویزیتورها',
    desc: 'مقایسه روزشمار فروش با بودجه مصوب، محاسبه نرخ رشد مورد نیاز تا پایان ماه (Run Rate) و ارزیابی لاین‌های فروش.',
    badge: 'تیم فروش و پخش',
    accent: '#8B5CF6',
    accentSoft: 'rgba(139, 92, 246, 0.14)',
    accentBorder: 'rgba(139, 92, 246, 0.32)',
    icon: Target,
    highlights: ['پایش تحقق بودجه شعب', 'عملکرد لاین‌ها و ویزیتورها', 'شاخص Run Rate روزانه'],
    visualBars: [58, 64, 79, 71, 86, 91, 97],
  },
]

function PulseWaveform() {
  return (
    <svg
      viewBox="0 0 280 48"
      className="w-full h-11 overflow-visible"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="pulseStroke" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#10B981" stopOpacity="0.15" />
          <stop offset="45%" stopColor="#10B981" stopOpacity="0.95" />
          <stop offset="75%" stopColor="#F59E0B" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#10B981" stopOpacity="0.2" />
        </linearGradient>
        <linearGradient id="pulseFill" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#10B981" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path
        d="M0,32 L44,32 L56,28 L66,35 L78,12 L90,41 L102,22 L114,32 L158,32 L170,27 L180,36 L192,8 L204,42 L216,24 L228,32 L280,32 L280,48 L0,48 Z"
        fill="url(#pulseFill)"
      />
      <path
        d="M0,32 L44,32 L56,28 L66,35 L78,12 L90,41 L102,22 L114,32 L158,32 L170,27 L180,36 L192,8 L204,42 L216,24 L228,32 L280,32"
        fill="none"
        stroke="url(#pulseStroke)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx="192"
        cy="8"
        r="3.5"
        fill="#F59E0B"
      />
    </svg>
  )
}

export default function LoginPage({ onSuccess }) {
  const { isDark } = useAppearance()

  const [username, setUsername] = useState(() => {
    try {
      return localStorage.getItem(REMEMBER_USER_KEY) || ''
    } catch {
      return ''
    }
  })
  const [rememberUser, setRememberUser] = useState(() => {
    try {
      return Boolean(localStorage.getItem(REMEMBER_USER_KEY))
    } catch {
      return true
    }
  })
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [focusedField, setFocusedField] = useState(null)
  const [capsLockOn, setCapsLockOn] = useState(false)
  const [activeModuleIndex, setActiveModuleIndex] = useState(0)
  const [autoCyclePaused, setAutoCyclePaused] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)
  const [resetUsername, setResetUsername] = useState('')
  const [resetBusy, setResetBusy] = useState(false)
  const [resetMessage, setResetMessage] = useState('')
  const [resetError, setResetError] = useState('')

  // 2FA Step-2 state (mfa_token, poll_token & request_token stay in memory ONLY — never persisted)
  const [mfaState, setMfaState] = useState(null) // { mfa_token, first_time_enrollment, username, display_name, has_face, has_passkey, has_email, masked_email, passkey_policy }
  // Step-3 First-Time Mandatory Face Enrollment state (enroll_mfa_token stays in memory ONLY)
  const [enrollMfaState, setEnrollMfaState] = useState(null) // { enroll_mfa_token, username, display_name }
  const [enrollMode, setEnrollMode] = useState('idle') // 'idle' | 'qr' | 'direct'
  const [enrollBusy, setEnrollBusy] = useState(false)
  const [enrollQr, setEnrollQr] = useState(null) // { dataUrl, qrUrl, pollToken, secondsLeft }
  const enrollPollRef = useRef(null)
  const [faceMode, setFaceMode] = useState('idle') // 'idle' | 'qr' | 'direct'
  const [faceBusy, setFaceBusy] = useState(false)
  const [faceQr, setFaceQr] = useState(null) // { dataUrl, qrUrl, pollToken, secondsLeft }
  const facePollRef = useRef(null)
  const [passkeyBusy, setPasskeyBusy] = useState(false)
  const [otpOpen, setOtpOpen] = useState(false)
  const [otpReason, setOtpReason] = useState('')
  const [otpRequestToken, setOtpRequestToken] = useState('')
  const [otpStatus, setOtpStatus] = useState('idle') // 'idle' | 'pending' | 'otp_issued' | 'rejected' | 'expired'
  const [otpCode, setOtpCode] = useState('')
  const [otpBusy, setOtpBusy] = useState(false)
  const [otpMessage, setOtpMessage] = useState('')
  const otpPollRef = useRef(null)
  const webAuthnSupported = typeof window !== 'undefined' && browserSupportsWebAuthn()

  const persistRememberedUser = (cleanUser) => {
    try {
      if (rememberUser && cleanUser) {
        localStorage.setItem(REMEMBER_USER_KEY, cleanUser)
      } else {
        localStorage.removeItem(REMEMBER_USER_KEY)
      }
    } catch {
      // Ignore storage errors
    }
  }

  const stopOtpPolling = () => {
    if (otpPollRef.current) {
      clearInterval(otpPollRef.current)
      otpPollRef.current = null
    }
  }

  const stopFacePolling = () => {
    if (facePollRef.current) {
      clearInterval(facePollRef.current)
      facePollRef.current = null
    }
  }

  const stopEnrollPolling = () => {
    if (enrollPollRef.current) {
      clearInterval(enrollPollRef.current)
      enrollPollRef.current = null
    }
  }

  const resetEnrollFlow = () => {
    stopEnrollPolling()
    setEnrollMode('idle')
    setEnrollQr(null)
    setEnrollBusy(false)
  }

  const enterEnrollStep = (res) => {
    stopOtpPolling()
    stopFacePolling()
    resetEnrollFlow()
    setError('')
    setEnrollMfaState({
      enroll_mfa_token: res.enroll_mfa_token,
      username: res.username || mfaState?.username || username.trim(),
      display_name: res.display_name || mfaState?.display_name || '',
    })
  }

  const resetFaceFlow = () => {
    stopFacePolling()
    setFaceMode('idle')
    setFaceQr(null)
    setFaceBusy(false)
  }

  const resetOtpFlow = () => {
    stopOtpPolling()
    setOtpRequestToken('')
    setOtpStatus('idle')
    setOtpCode('')
    setOtpMessage('')
    setOtpBusy(false)
  }

  const resetMfaStep = () => {
    resetFaceFlow()
    resetEnrollFlow()
    resetOtpFlow()
    setMfaState(null)
    setEnrollMfaState(null)
    setPasskeyBusy(false)
    setOtpOpen(false)
    setOtpReason('')
    setError('')
    setPassword('')
  }

  useEffect(() => () => {
    stopOtpPolling()
    stopFacePolling()
    stopEnrollPolling()
  }, [])

  // Countdown for Face Login QR
  useEffect(() => {
    if (faceMode !== 'qr' || !faceQr || faceQr.secondsLeft <= 0) return undefined
    const timer = setInterval(() => {
      setFaceQr((prev) => {
        if (!prev) return null
        const next = prev.secondsLeft - 1
        return next <= 0 ? { ...prev, secondsLeft: 0 } : { ...prev, secondsLeft: next }
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [faceMode, faceQr?.pollToken])

  // Poll faceLoginPoll every 2s while QR is active
  useEffect(() => {
    if (faceMode !== 'qr' || !faceQr?.pollToken || faceQr.secondsLeft <= 0) {
      stopFacePolling()
      return undefined
    }
    let cancelled = false
    const domain = typeof window !== 'undefined' ? window.location.host : ''
    const pollToken = faceQr.pollToken
    const check = async () => {
      try {
        const res = await faceLoginPoll(pollToken, domain)
        if (cancelled || !res) return
        if (res.status === 'approved') {
          stopFacePolling()
          persistRememberedUser((mfaState?.username || username).trim())
          onSuccess()
          return
        }
        if (res.status === 'expired' || res.status === 'used') {
          stopFacePolling()
          setFaceQr((prev) => (prev ? { ...prev, secondsLeft: 0 } : null))
          if (res.status === 'expired') {
            setError('مهلت کد QR به پایان رسید. دوباره روی دکمهٔ تأیید چهره بزنید.')
          }
        }
      } catch {
        // transient network hiccup — keep polling until cancelled/expired
      }
    }
    facePollRef.current = setInterval(check, 2000)
    return () => {
      cancelled = true
      stopFacePolling()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [faceMode, faceQr?.pollToken, faceQr?.secondsLeft])

  // Countdown for Step-3 Face Enroll QR
  useEffect(() => {
    if (enrollMode !== 'qr' || !enrollQr || enrollQr.secondsLeft <= 0) return undefined
    const timer = setInterval(() => {
      setEnrollQr((prev) => {
        if (!prev) return null
        const next = prev.secondsLeft - 1
        return next <= 0 ? { ...prev, secondsLeft: 0 } : { ...prev, secondsLeft: next }
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [enrollMode, enrollQr?.pollToken])

  // Poll faceEnrollMfaPoll every 2s while Step-3 QR is active
  useEffect(() => {
    if (enrollMode !== 'qr' || !enrollQr?.pollToken || enrollQr.secondsLeft <= 0) {
      stopEnrollPolling()
      return undefined
    }
    let cancelled = false
    const domain = typeof window !== 'undefined' ? window.location.host : ''
    const pollToken = enrollQr.pollToken
    const check = async () => {
      try {
        const res = await faceEnrollMfaPoll(pollToken, domain)
        if (cancelled || !res) return
        if (res.status === 'approved') {
          stopEnrollPolling()
          persistRememberedUser((enrollMfaState?.username || mfaState?.username || username).trim())
          onSuccess()
          return
        }
        if (res.status === 'expired' || res.status === 'used') {
          stopEnrollPolling()
          setEnrollQr((prev) => (prev ? { ...prev, secondsLeft: 0 } : null))
          if (res.status === 'expired') {
            setError('مهلت کد QR ثبت چهره به پایان رسید. لطفاً دوباره روی دکمهٔ ساخت QR بزنید.')
          }
        }
      } catch {
        // transient network hiccup — keep polling until cancelled/expired
      }
    }
    enrollPollRef.current = setInterval(check, 2000)
    return () => {
      cancelled = true
      stopEnrollPolling()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enrollMode, enrollQr?.pollToken, enrollQr?.secondsLeft])

  useEffect(() => {
    if (otpStatus !== 'pending' || !otpRequestToken) {
      stopOtpPolling()
      return undefined
    }
    let cancelled = false
    const domain = typeof window !== 'undefined' ? window.location.host : ''
    const check = async () => {
      try {
        const res = await pollPasskeyOtp(otpRequestToken, domain)
        if (cancelled || !res) return
        if ((res.status === 'enroll_required' || res.enroll_required) && res.enroll_mfa_token) {
          enterEnrollStep(res)
          return
        }
        if (res.status === 'approved') {
          stopOtpPolling()
          persistRememberedUser(username.trim())
          onSuccess()
          return
        }
        if (res.status === 'otp_issued') {
          stopOtpPolling()
          setOtpStatus('otp_issued')
          setOtpMessage('مدیر سامانه کد تأیید ۶ رقمی صادر کرد. کد را از ادمین دریافت کرده و وارد کنید.')
          return
        }
        if (res.status === 'rejected') {
          stopOtpPolling()
          setOtpStatus('rejected')
          setOtpMessage('درخواست ورود اضطراری توسط مدیر سامانه رد شد.')
          return
        }
        if (res.status === 'expired') {
          stopOtpPolling()
          setOtpStatus('expired')
          setOtpMessage('مهلت درخواست ورود اضطراری به پایان رسید. در صورت نیاز درخواست جدید ثبت کنید.')
        }
      } catch {
        // transient network hiccup — keep polling until cancelled/expired
      }
    }
    otpPollRef.current = setInterval(check, 3000)
    return () => {
      cancelled = true
      stopOtpPolling()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [otpStatus, otpRequestToken])

  const jalaliToday = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('fa-IR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(new Date())
    } catch {
      return 'سال مالی ۱۴۰۵'
    }
  }, [])

  useEffect(() => {
    if (autoCyclePaused) return undefined
    const timer = setInterval(() => {
      setActiveModuleIndex((prev) => (prev + 1) % MODULES.length)
    }, 5200)
    return () => clearInterval(timer)
  }, [autoCyclePaused])

  const activeModule = MODULES[activeModuleIndex]
  const ActiveIcon = activeModule.icon

  const handleKeyState = (e) => {
    if (typeof e.getModifierState === 'function') {
      setCapsLockOn(e.getModifierState('CapsLock'))
    }
  }

  const isLockoutError = Boolean(error) && /زیاد|مسدود|قفل|429/.test(error)

  const openResetPanel = () => {
    setResetUsername(username.trim())
    setResetMessage('')
    setResetError('')
    setResetOpen(true)
  }

  const closeResetPanel = () => {
    setResetOpen(false)
    setResetMessage('')
    setResetError('')
    setResetBusy(false)
  }

  const submitPasswordReset = async (e) => {
    e.preventDefault()
    if (resetBusy) return
    const clean = resetUsername.trim()
    if (!clean) {
      setResetError('لطفاً نام کاربری خود را وارد کنید.')
      return
    }
    setResetBusy(true)
    setResetError('')
    setResetMessage('')
    try {
      const res = await requestPasswordReset(clean)
      setResetMessage(
        res?.message ||
          'در صورت ثبت ایمیل معتبر برای این نام کاربری، لینک بازیابی رمز عبور ارسال شد. لطفاً صندوق ایمیل (و پوشه Spam) خود را بررسی کنید.',
      )
    } catch (err) {
      setResetError(err?.message || 'ارسال درخواست بازیابی رمز ناموفق بود.')
    } finally {
      setResetBusy(false)
    }
  }

  const submit = async (e) => {
    e.preventDefault()
    if (busy || passkeyBusy) return
    const cleanUser = username.trim()
    setBusy(true)
    setError('')
    const result = await login(cleanUser, password)
    setBusy(false)
    if (result && typeof result === 'object' && result.mfaRequired) {
      setPassword('')
      resetFaceFlow()
      resetEnrollFlow()
      setEnrollMfaState(null)
      const isFirstTime = Boolean(result.first_time_enrollment)
      setMfaState({
        mfa_token: result.mfa_token,
        first_time_enrollment: isFirstTime,
        username: result.username || cleanUser,
        display_name: result.display_name || '',
        has_face: Boolean(result.has_face),
        has_passkey: Boolean(result.has_passkey),
        has_email: Boolean(result.has_email),
        masked_email: result.masked_email || '',
        passkey_policy: result.passkey_policy || 'required',
      })
      if (isFirstTime) {
        setOtpOpen(true)
      }
      return
    }
    if (result) {
      setError(typeof result === 'string' ? result : result.message || 'ورود ناموفق بود')
      setPassword('')
      return
    }
    persistRememberedUser(cleanUser)
    onSuccess()
  }

  const handleStartFaceQr = async () => {
    if (faceBusy || !mfaState?.mfa_token) return
    stopFacePolling()
    setFaceBusy(true)
    setError('')
    try {
      const res = await faceLoginStart(mfaState.mfa_token)
      const dataUrl = await QRCode.toDataURL(res.qr_url, { width: 220, margin: 2 })
      setFaceQr({
        dataUrl,
        qrUrl: res.qr_url,
        pollToken: res.poll_token,
        secondsLeft: res.expires_in || 300,
      })
      setFaceMode('qr')
    } catch (err) {
      setError(err?.message || 'ایجاد کد QR احراز هویت چهره ناموفق بود.')
    } finally {
      setFaceBusy(false)
    }
  }

  const handleFaceDirectCapture = async ({ frame1_b64, frame2_b64 }) => {
    if (!mfaState?.mfa_token || faceBusy) return
    setFaceBusy(true)
    setError('')
    try {
      const domain = typeof window !== 'undefined' ? window.location.host : ''
      await faceLoginDirect(mfaState.mfa_token, frame1_b64, frame2_b64, 'turn_right', domain)
      persistRememberedUser((mfaState.username || username).trim())
      onSuccess()
    } catch (err) {
      setError(err?.message || 'تأیید چهره با دوربین ناموفق بود. لطفاً دوباره تلاش کنید.')
    } finally {
      setFaceBusy(false)
    }
  }

  const handleStartEnrollQr = async () => {
    if (enrollBusy || !enrollMfaState?.enroll_mfa_token) return
    stopEnrollPolling()
    setEnrollBusy(true)
    setError('')
    try {
      const res = await faceEnrollMfaQr(enrollMfaState.enroll_mfa_token)
      const dataUrl = await QRCode.toDataURL(res.qr_url, { width: 220, margin: 2 })
      setEnrollQr({
        dataUrl,
        qrUrl: res.qr_url,
        pollToken: res.poll_token,
        secondsLeft: res.expires_in || 300,
      })
      setEnrollMode('qr')
    } catch (err) {
      setError(err?.message || 'ایجاد کد QR ثبت چهره ناموفق بود.')
    } finally {
      setEnrollBusy(false)
    }
  }

  const handleEnrollDirectCapture = async ({ frame1_b64, frame2_b64 }) => {
    if (!enrollMfaState?.enroll_mfa_token || enrollBusy) return
    setEnrollBusy(true)
    setError('')
    try {
      const domain = typeof window !== 'undefined' ? window.location.host : ''
      await faceEnrollMfaDirect(
        enrollMfaState.enroll_mfa_token,
        frame1_b64,
        frame2_b64,
        'وب‌کم ثبت اولیه',
        domain,
      )
      persistRememberedUser((enrollMfaState.username || mfaState?.username || username).trim())
      onSuccess()
    } catch (err) {
      setError(err?.message || 'ثبت چهره با دوربین ناموفق بود. لطفاً دوباره تلاش کنید.')
    } finally {
      setEnrollBusy(false)
    }
  }

  const submitPasskey = async (e) => {
    e?.preventDefault?.()
    if (busy || passkeyBusy || !mfaState) return
    const cleanUser = (mfaState.username || username).trim()
    if (!webAuthnSupported) {
      setError('مرورگر فعلی از کلید عبور (Passkey) پشتیبانی نمی‌کند. از گزینهٔ درخواست کد OTP / تأیید از ادمین استفاده کنید.')
      return
    }
    setPasskeyBusy(true)
    setError('')
    try {
      const optRes = await passkeyLoginOptions(cleanUser, mfaState.mfa_token)
      const credential = await startAuthentication({ optionsJSON: optRes.options })
      const domain = typeof window !== 'undefined' ? window.location.host : ''
      const verifyRes = await passkeyLoginVerify({
        challenge_id: optRes.challenge_id,
        credential,
        domain,
        mfa_token: mfaState.mfa_token,
      })
      if (verifyRes?.enroll_required && verifyRes?.enroll_mfa_token) {
        enterEnrollStep(verifyRes)
        return
      }
      persistRememberedUser(cleanUser)
      onSuccess()
    } catch (err) {
      const name = err?.name || ''
      if (name === 'NotAllowedError') {
        setError('تأیید کلید عبور لغو شد یا زمان آن به پایان رسید. می‌توانید دوباره تلاش کنید یا از درخواست کد OTP / تأیید از ادمین استفاده کنید.')
      } else if (name === 'SecurityError') {
        setError('مرورگر اجازهٔ اجرای کلید عبور را روی این آدرس نداد. از آدرس امن HTTPS استفاده کنید.')
      } else {
        setError(err?.message || 'تأیید کلید عبور (Passkey) ناموفق بود.')
      }
    } finally {
      setPasskeyBusy(false)
    }
  }

  const submitOtpRequest = async (e) => {
    e?.preventDefault?.()
    if (otpBusy) return
    const cleanUser = (mfaState?.username || username).trim()
    if (!cleanUser) {
      setError('ابتدا نام کاربری خود را وارد کنید.')
      return
    }
    setOtpBusy(true)
    setError('')
    setOtpMessage('')
    try {
      const res = await requestPasskeyOtp(cleanUser, otpReason.trim())
      setOtpRequestToken(res.request_token || '')
      setOtpStatus('pending')
      setOtpMessage(res.message || 'درخواست شما برای مدیر سامانه ارسال شد. در انتظار بررسی…')
    } catch (err) {
      setError(err?.message || 'ارسال درخواست ورود اضطراری ناموفق بود.')
    } finally {
      setOtpBusy(false)
    }
  }

  const submitOtpVerify = async (e) => {
    e?.preventDefault?.()
    if (otpBusy || !otpRequestToken) return
    const cleanOtp = otpCode.replace(/\D/g, '').slice(0, 6)
    if (cleanOtp.length !== 6) {
      setError('کد تأیید باید دقیقاً ۶ رقم باشد.')
      return
    }
    setOtpBusy(true)
    setError('')
    try {
      const domain = typeof window !== 'undefined' ? window.location.host : ''
      const res = await verifyPasskeyOtp(otpRequestToken, cleanOtp, domain, mfaState?.mfa_token || null)
      stopOtpPolling()
      if (res && res.enroll_required && res.enroll_mfa_token) {
        enterEnrollStep(res)
        return
      }
      persistRememberedUser((mfaState?.username || username).trim())
      onSuccess()
    } catch (err) {
      setError(err?.message || 'کد تأیید نادرست یا منقضی است.')
    } finally {
      setOtpBusy(false)
    }
  }

  if (error && error.includes('محدوده مجاز')) {
    return (
      <div
        dir="rtl"
        className={`min-h-screen w-full flex items-center justify-center p-4 sm:p-6 font-sans antialiased ${
          isDark ? 'bg-[#07090E] text-[#F1F5F9]' : 'bg-[#F4F6FA] text-[#0F172A]'
        }`}
      >
        <div
          className={`sr-popover-enter max-w-2xl w-full rounded-3xl overflow-hidden border shadow-2xl ${
            isDark ? 'bg-[var(--sr-bg-surface)] border-white/10' : 'bg-white border-black/[0.06]'
          }`}
        >
          <img
            src={ipRestrictedImg}
            alt="شما در محدوده مجاز استفاده از داشبورد نیستید"
            className="w-full h-auto block object-cover"
          />
          <div className="p-5 flex items-center justify-between flex-wrap gap-3">
            <span className={`text-xs font-semibold ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
              {error}
            </span>
            <button
              type="button"
              onClick={() => setError('')}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-700 hover:bg-emerald-600 text-white transition-colors cursor-pointer"
            >
              بازگشت به صفحهٔ ورود
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      dir="rtl"
      className={`min-h-screen w-full flex flex-col justify-between p-4 sm:p-6 lg:p-8 relative overflow-hidden select-none font-sans antialiased text-right transition-colors duration-500 ${
        isDark
          ? 'bg-[#07090E] text-[#F1F5F9]'
          : 'bg-[#F4F6FA] text-[#0F172A]'
      }`}
    >
      <style>{`
        .sr-login-input:-webkit-autofill,
        .sr-login-input:-webkit-autofill:hover,
        .sr-login-input:-webkit-autofill:focus {
          -webkit-text-fill-color: ${isDark ? '#F1F5F9' : '#0F172A'};
          -webkit-box-shadow: 0 0 0px 1000px ${isDark ? '#121916' : '#F8FAFC'} inset;
          transition: background-color 5000s ease-in-out 0s;
          caret-color: ${isDark ? '#F1F5F9' : '#0F172A'};
        }
      `}</style>
      {/* ── Architectural Ambient Background ────────────────────────── */}
      <div className="fixed inset-0 pointer-events-none -z-10 overflow-hidden">
        {/* Emerald Top-Right Aurora */}
        <div
          className={`absolute -top-40 -right-32 w-[620px] h-[620px] rounded-full blur-[140px] bg-emerald-500 ${isDark ? 'opacity-20' : 'opacity-20'}`}
        />
        {/* Warm Amber Bottom-Left Aurora */}
        <div
          className={`absolute -bottom-44 -left-32 w-[640px] h-[640px] rounded-full blur-[150px] bg-amber-500 ${isDark ? 'opacity-15' : 'opacity-15'}`}
        />
        {/* Subtle Architectural Grid */}
        <div
          className={`absolute inset-0 ${isDark ? 'opacity-[0.045]' : 'opacity-[0.035]'}`}
          style={{
            backgroundImage: isDark
              ? 'linear-gradient(to right, rgba(255,255,255,0.5) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.5) 1px, transparent 1px)'
              : 'linear-gradient(to right, rgba(15,23,42,0.5) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,23,42,0.5) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
            maskImage: 'radial-gradient(ellipse 80% 70% at 50% 50%, #000 40%, transparent 100%)',
            WebkitMaskImage: 'radial-gradient(ellipse 80% 70% at 50% 50%, #000 40%, transparent 100%)',
          }}
        />
      </div>

      {/* ── Top Executive Header Bar ────────────────────────────────── */}
      <header className="w-full max-w-6xl mx-auto flex items-center justify-between gap-3 z-20 py-1">
        <div className="flex items-center gap-3">
          <div
            className={`w-11 h-11 rounded-2xl p-1.5 flex items-center justify-center border transition-colors ${
              isDark
                ? 'bg-[var(--sr-bg-surface)]/90 border-emerald-500/25 shadow-[0_8px_24px_rgba(16,185,129,0.12)]'
                : 'bg-white border-slate-200/90 shadow-md shadow-slate-900/5'
            }`}
          >
            <img
              src="/login-logo.jpg"
              alt="کوپا گستر"
              className="w-full h-full object-contain rounded-xl"
            />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-black text-base sm:text-lg">
                نبض فروش
              </span>
              <span
                className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                  isDark
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    : 'bg-emerald-500/10 text-emerald-700 border-emerald-500/25'
                }`}
              >
                کوپا گستر
              </span>
            </div>
            <p
              className={`text-xs hidden sm:block ${
                isDark ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              هلدینگ آماده لذیذ · سامانه یکپارچه هوش تجاری و تصمیم‌گیری مدیریتی
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <div
            className={`hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-medium backdrop-blur-xl ${
              isDark
                ? 'bg-[var(--sr-bg-surface)]/80 border-white/10 text-slate-300'
                : 'bg-white/80 border-slate-200/90 text-slate-600'
            }`}
          >
            <span>{jalaliToday}</span>
          </div>

          <div
            className={`hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-semibold backdrop-blur-xl ${
              isDark
                ? 'bg-[var(--sr-bg-surface)]/80 border-emerald-500/20 text-emerald-300'
                : 'bg-white/80 border-emerald-200 text-emerald-700'
            }`}
          >
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
            </span>
            <span>هسته تحلیلی فعال</span>
          </div>

          <AppearanceSwitcher compact />
        </div>
      </header>

      {/* ── Main Asymmetric Executive Vault ─────────────────────────── */}
      <CoreHorizonGlow core="kg" />
      <main className="w-full max-w-6xl mx-auto my-auto py-5 sm:py-7 z-10 flex items-center justify-center">
        <SpatialTiltCard
          glare="emerald"
          maxTilt={1.8}
          className="sr-surface-card w-full relative grid grid-cols-1 lg:grid-cols-12 rounded-[28px] sm:rounded-[36px] overflow-hidden transition-colors duration-200"
        >
          {/* Top Emerald-Gold Hairline Glow */}
          <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-l from-emerald-500/0 via-emerald-400/70 to-amber-400/60 pointer-events-none z-30" />

          {/* ── Right Side (RTL Start): Precision Auth Console (5 Cols) ─ */}
          <div className="order-2 lg:order-1 lg:col-span-5 p-6 sm:p-9 lg:p-11 flex flex-col justify-between relative z-20">
            <div>
              {/* Security Badge */}
              <div
                className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold border mb-5 ${
                  isDark
                    ? 'bg-emerald-500/12 text-emerald-300 border-emerald-500/25'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                <ShieldCheck size={14} className="text-emerald-500" />
                <span>درگاه ورود امن مدیران و سرپرستان</span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-black">
                ورود به میز کار
              </h1>
              <p
                className={`text-xs sm:text-sm mt-2 mb-5 font-medium leading-relaxed ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                برای دسترسی به گزارش‌های فروش، تارگت شعب و باشگاه مشتریان وارد شوید.
              </p>

              {!mfaState ? (
                resetOpen ? (
                  <div className="space-y-4">
                    <div
                      className={`p-4 rounded-2xl border space-y-1.5 ${
                        isDark
                          ? 'bg-emerald-500/[0.08] border-emerald-500/25'
                          : 'bg-emerald-50/80 border-emerald-200'
                      }`}
                    >
                      <div className="text-xs font-black text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                        <Mail size={15} />
                        <span>بازیابی رمز عبور با ایمیل</span>
                      </div>
                      <p className="text-xs text-[var(--sr-text-secondary)] leading-relaxed">
                        نام کاربری خود را وارد کنید تا لینک یک‌بارمصرف بازیابی رمز عبور (و رفع فوری قفل موقت ورود) به ایمیل ثبت‌شده شما ارسال شود.
                      </p>
                    </div>

                    {resetMessage ? (
                      <div className="space-y-3">
                        <div
                          className="p-3.5 rounded-2xl bg-emerald-500/12 border border-emerald-500/30 text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-start gap-2.5 leading-relaxed"
                          role="status"
                        >
                          <CheckCircle2 size={18} className="shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                          <span>{resetMessage}</span>
                        </div>
                        <button
                          type="button"
                          onClick={closeResetPanel}
                          className="sr-focus-ring sr-pressable w-full min-h-[46px] py-3 px-4 rounded-2xl bg-emerald-700 hover:bg-emerald-600 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                        >
                          <ArrowRight size={16} />
                          <span>بازگشت به ورود</span>
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={submitPasswordReset} className="space-y-4">
                        <div>
                          <label
                            htmlFor="reset-username"
                            className="block text-xs font-bold mb-2"
                          >
                            نام کاربری
                          </label>
                          <div className="relative flex items-center">
                            <span
                              className={`absolute right-3.5 pointer-events-none ${
                                isDark ? 'text-slate-500' : 'text-slate-400'
                              }`}
                            >
                              <UserRound size={18} />
                            </span>
                            <input
                              id="reset-username"
                              type="text"
                              value={resetUsername}
                              onChange={(e) => setResetUsername(e.target.value)}
                              autoComplete="username"
                              autoCapitalize="none"
                              spellCheck={false}
                              dir="ltr"
                              placeholder="username"
                              className={`sr-login-input w-full rounded-2xl pr-11 pl-4 py-3.5 text-sm transition-colors sr-focus-ring font-medium text-left ${
                                isDark
                                  ? 'bg-white/[0.04] border border-white/[0.09] text-slate-100 placeholder:text-slate-600 focus:bg-white/[0.07] focus:border-emerald-500/70 focus:ring-4 focus:ring-emerald-500/15'
                                  : 'bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15'
                              }`}
                              required
                            />
                          </div>
                        </div>

                        {resetError && (
                          <div
                            className="p-3 rounded-2xl bg-rose-500/12 border border-rose-500/25 text-xs font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-2.5"
                            role="alert"
                          >
                            <AlertCircle size={16} className="shrink-0" />
                            <span>{resetError}</span>
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={resetBusy || !resetUsername.trim()}
                          style={{ color: '#FFFFFF' }}
                          className="sr-focus-ring sr-pressable w-full min-h-[48px] py-3.5 px-5 rounded-2xl bg-emerald-700 hover:bg-emerald-600 !text-white text-sm font-bold flex items-center justify-center gap-2 shadow-md shadow-emerald-950/25 transition-colors disabled:opacity-70 cursor-pointer"
                        >
                          {resetBusy ? (
                            <>
                              <Loader2 size={18} className="animate-spin" />
                              <span>در حال ارسال لینک بازیابی…</span>
                            </>
                          ) : (
                            <>
                              <Mail size={18} />
                              <span>ارسال لینک بازیابی به ایمیل</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={closeResetPanel}
                          className={`sr-focus-ring w-full py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                            isDark
                              ? 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.05]'
                              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                          }`}
                        >
                          <ArrowRight size={14} />
                          <span>بازگشت به ورود</span>
                        </button>
                      </form>
                    )}
                  </div>
                ) : (
              <form onSubmit={submit} className="space-y-4">
                {/* Username */}
                <div>
                  <label
                    htmlFor="login-username"
                    className="block text-xs font-bold mb-2"
                  >
                    نام کاربری
                  </label>
                  <div className="relative flex items-center">
                    <span
                      className={`absolute right-3.5 pointer-events-none transition-colors ${
                        focusedField === 'username'
                          ? 'text-emerald-500'
                          : isDark
                          ? 'text-slate-500'
                          : 'text-slate-400'
                      }`}
                    >
                      <UserRound size={18} />
                    </span>
                    <input
                      id="login-username"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      onFocus={() => setFocusedField('username')}
                      onBlur={() => setFocusedField(null)}
                      autoComplete="username"
                      autoCapitalize="none"
                      spellCheck={false}
                      dir="ltr"
                      placeholder="username"
                      className={`sr-login-input w-full rounded-2xl pr-11 pl-4 py-3.5 text-sm transition-colors sr-focus-ring font-medium text-left ${
                        isDark
                          ? 'bg-white/[0.04] border border-white/[0.09] text-slate-100 placeholder:text-slate-600 focus:bg-white/[0.07] focus:border-emerald-500/70 focus:ring-4 focus:ring-emerald-500/15'
                          : 'bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15'
                      }`}
                      autoFocus={!username}
                      required
                    />
                  </div>
                </div>

                {/* Password */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label
                      htmlFor="login-password"
                      className="block text-xs font-bold"
                    >
                      رمز عبور
                    </label>
                    <div className="flex items-center gap-2">
                      {capsLockOn && (
                        <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500 border border-amber-500/30">
                          Caps Lock روشن است
                        </span>
                      )}
                      {password.length > 0 && (
                        <span className="text-xs font-bold text-emerald-500 tabular-nums">
                          {password.length.toLocaleString('fa-IR')} کاراکتر
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="relative flex items-center">
                    <span
                      className={`absolute right-3.5 pointer-events-none transition-colors ${
                        focusedField === 'password'
                          ? 'text-emerald-500'
                          : isDark
                          ? 'text-slate-500'
                          : 'text-slate-400'
                      }`}
                    >
                      <LockKeyhole size={18} />
                    </span>
                    <input
                      id="login-password"
                      type={show ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      onKeyUp={handleKeyState}
                      onKeyDown={handleKeyState}
                      onFocus={() => setFocusedField('password')}
                      onBlur={() => {
                        setFocusedField(null)
                        setCapsLockOn(false)
                      }}
                      autoComplete="current-password"
                      dir="ltr"
                      placeholder="••••••••"
                      className={`sr-login-input w-full rounded-2xl pr-11 pl-11 py-3.5 text-sm transition-colors sr-focus-ring font-medium text-left ${
                        isDark
                          ? 'bg-white/[0.04] border border-white/[0.09] text-slate-100 placeholder:text-slate-600 focus:bg-white/[0.07] focus:border-emerald-500/70 focus:ring-4 focus:ring-emerald-500/15'
                          : 'bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/15'
                      }`}
                      autoFocus={Boolean(username)}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShow((v) => !v)}
                      className={`sr-pressable absolute left-1.5 w-10 h-10 flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                        isDark
                          ? 'text-slate-400 hover:text-white'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                      aria-label={show ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
                    >
                      {show ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                </div>

                {/* Remember Username */}
                <div className="flex items-center justify-between pt-0.5">
                  <button
                    type="button"
                    onClick={() => setRememberUser((v) => !v)}
                    className="inline-flex items-center gap-2 min-h-[44px] text-xs font-medium cursor-pointer group"
                  >
                    <span
                      className={`w-4 h-4 rounded-md flex items-center justify-center border transition-colors ${
                        rememberUser
                          ? 'bg-emerald-500 border-emerald-500 text-white shadow-sm shadow-emerald-500/30'
                          : isDark
                          ? 'border-white/20 bg-white/5 group-hover:border-white/35'
                          : 'border-slate-300 bg-white group-hover:border-slate-400'
                      }`}
                    >
                      {rememberUser && <Check size={12} strokeWidth={3} />}
                    </span>
                    <span className={isDark ? 'text-slate-300' : 'text-slate-600'}>
                      ذخیره نام کاربری در این دستگاه
                    </span>
                  </button>
                  <span className={`text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                    نشست امن کوکی
                  </span>
                </div>

                {/* Error Alert */}
                {error && (
                  <div
                    className="sr-popover-enter p-3 rounded-2xl bg-rose-500/12 border border-rose-500/25 text-xs font-semibold text-rose-600 dark:text-rose-400 space-y-2.5"
                    role="alert"
                  >
                    <div className="flex items-center gap-2.5">
                      <AlertCircle size={16} className="shrink-0" />
                      <span>{error}</span>
                    </div>
                    {isLockoutError && (
                      <button
                        type="button"
                        onClick={openResetPanel}
                        className={`sr-focus-ring w-full min-h-[40px] py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                          isDark
                            ? 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-400/35 text-amber-200'
                            : 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-900'
                        }`}
                      >
                        <Mail size={15} className="shrink-0" />
                        <span>حساب شما موقتاً قفل شده است؟ ارسال لینک بازیابی رمز به ایمیل</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Primary CTA */}
                <div className="pt-1 space-y-2.5">
                  <button
                    type="submit"
                    disabled={busy || !username.trim() || !password}
                    style={{ color: '#FFFFFF' }}
                    className="sr-pressable group relative w-full min-h-[48px] py-3.5 px-5 rounded-2xl overflow-hidden bg-emerald-700 hover:bg-emerald-600 !text-white text-sm font-bold flex items-center justify-center gap-2 shadow-md shadow-emerald-950/25 transition-colors duration-200 disabled:opacity-75 disabled:pointer-events-none cursor-pointer"
                  >
                    <span className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 bg-gradient-to-r from-transparent via-white/20 to-transparent pointer-events-none" />
                    {busy ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        <span>در حال احراز هویت…</span>
                      </>
                    ) : (
                      <>
                        <LogIn size={18} />
                        <span>ورود به داشبورد مدیریتی</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={openResetPanel}
                    className={`sr-focus-ring w-full min-h-[40px] py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      isDark
                        ? 'text-slate-400 hover:text-emerald-300 hover:bg-white/[0.04]'
                        : 'text-slate-600 hover:text-emerald-700 hover:bg-slate-100/80'
                    }`}
                  >
                    <KeyRound size={14} />
                    <span>فراموشی / بازیابی رمز عبور</span>
                  </button>
                </div>
              </form>
                )
              ) : enrollMfaState ? (
              /* ── Step 3: Mandatory First-Time Face Enrollment ────────────── */
              <div className="space-y-4">
                {/* 3-Step Progress Indicator */}
                <div
                  className={`flex items-center justify-between gap-1.5 px-3 py-2 rounded-2xl border text-[11px] font-bold ${
                    isDark
                      ? 'bg-white/[0.04] border-white/10 text-slate-300'
                      : 'bg-slate-50 border-slate-200 text-slate-600'
                  }`}
                >
                  <span className="text-emerald-600 dark:text-emerald-400">۱. رمز عبور ✓</span>
                  <span className="opacity-40">←</span>
                  <span className="text-emerald-600 dark:text-emerald-400">۲. تأیید OTP از ادمین ✓</span>
                  <span className="opacity-40">←</span>
                  <span className="text-amber-700 dark:text-amber-300 font-black">۳. ثبت چهره با دوربین</span>
                </div>

                <div
                  className={`p-3.5 rounded-2xl border space-y-1 ${
                    isDark
                      ? 'bg-emerald-500/[0.08] border-emerald-500/25'
                      : 'bg-emerald-50/80 border-emerald-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                      <ScanFace size={15} />
                      <span>مرحله ۳: ثبت چهره با دوربین (پیش از ورود به داشبورد)</span>
                    </span>
                    <span dir="ltr" className="font-mono text-[11px] font-bold text-[var(--sr-text-secondary)]">
                      @{enrollMfaState.username}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--sr-text-secondary)] leading-relaxed">
                    {enrollMfaState.display_name ? `${enrollMfaState.display_name} عزیز، ` : ''}
                    تأیید OTP با موفقیت انجام شد. برای ورود به داشبورد، چهره خود را با دوربین گوشی یا همین دستگاه ثبت کنید.
                  </p>
                </div>

                {/* Error Alert */}
                {error && (
                  <div
                    className="sr-popover-enter p-3 rounded-2xl bg-rose-500/12 border border-rose-500/25 text-xs font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-2.5"
                    role="alert"
                  >
                    <AlertCircle size={16} className="shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="space-y-3">
                  {/* Primary: QR Phone Enrollment */}
                  <button
                    type="button"
                    onClick={handleStartEnrollQr}
                    disabled={enrollBusy}
                    style={{ color: '#FFFFFF' }}
                    className="sr-focus-ring sr-pressable w-full min-h-[48px] py-3.5 px-5 rounded-2xl bg-emerald-700 hover:bg-emerald-600 !text-white text-sm font-bold flex items-center justify-center gap-2 shadow-md shadow-emerald-950/25 transition-colors disabled:opacity-75 cursor-pointer"
                  >
                    {enrollBusy && enrollMode !== 'direct' ? (
                      <>
                        <Loader2 size={18} className="animate-spin" />
                        <span>در حال ساخت کد QR ثبت چهره…</span>
                      </>
                    ) : (
                      <>
                        <QrCode size={18} />
                        <span>اسکن QR با گوشی اندروید/آیفون (برای PC بدون وب‌کم)</span>
                      </>
                    )}
                  </button>

                  {enrollMode === 'qr' && enrollQr && (
                    <div
                      className={`p-4 rounded-2xl border space-y-3 text-center ${
                        isDark
                          ? 'bg-emerald-500/[0.06] border-emerald-500/25'
                          : 'bg-emerald-50/60 border-emerald-200'
                      }`}
                    >
                      <div className="text-xs font-bold leading-relaxed">
                        کد QR را با دوربین گوشی اندروید یا آیفون اسکن کرده و چهره خود را ثبت کنید تا به‌صورت خودکار وارد داشبورد شوید.
                      </div>
                      <div className="inline-block p-2.5 rounded-2xl bg-white shadow-sm">
                        <img
                          src={enrollQr.dataUrl}
                          alt="کد QR ثبت چهره با گوشی"
                          className="w-[200px] h-[200px] block"
                        />
                      </div>
                      <div className="flex items-center justify-center gap-2 text-xs">
                        <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300" dir="ltr">
                          {enrollQr.secondsLeft > 0
                            ? `${String(Math.floor(enrollQr.secondsLeft / 60)).padStart(2, '0')}:${String(enrollQr.secondsLeft % 60).padStart(2, '0')}`
                            : 'منقضی شد'}
                        </span>
                        {enrollQr.secondsLeft > 0 && (
                          <span className="text-[11px] text-[var(--sr-text-secondary)]">
                            در انتظار ثبت چهره روی گوشی…
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Secondary: Direct Device Webcam Enrollment */}
                  {enrollMode !== 'direct' ? (
                    <button
                      type="button"
                      onClick={() => {
                        stopEnrollPolling()
                        setEnrollQr(null)
                        setError('')
                        setEnrollMode('direct')
                      }}
                      disabled={enrollBusy}
                      className={`sr-focus-ring sr-pressable w-full min-h-[44px] py-2.5 px-4 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 ${
                        isDark
                          ? 'bg-white/[0.05] hover:bg-white/10 border-white/15 text-slate-100'
                          : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                      }`}
                    >
                      <Camera size={15} />
                      <span>ثبت چهره با دوربین همین دستگاه</span>
                    </button>
                  ) : (
                    <div
                      className={`p-4 rounded-2xl border space-y-3 ${
                        isDark
                          ? 'bg-emerald-500/[0.05] border-emerald-500/25'
                          : 'bg-emerald-50/50 border-emerald-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold flex items-center gap-1.5">
                          <Camera size={14} className="text-emerald-600 dark:text-emerald-400" />
                          <span>ثبت چهره با دوربین همین دستگاه</span>
                        </span>
                        <button
                          type="button"
                          onClick={handleStartEnrollQr}
                          disabled={enrollBusy}
                          className="sr-focus-ring text-[11px] font-bold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                        >
                          نمایش کد QR گوشی
                        </button>
                      </div>
                      <FaceCameraCapture
                        probeAuth={{ enroll_mfa_token: enrollMfaState.enroll_mfa_token }}
                        onCapture={handleEnrollDirectCapture}
                        busy={enrollBusy}
                        submitLabel="ثبت تصویر دوم و ورود به داشبورد"
                      />
                    </div>
                  )}
                </div>

                {/* Back to Step 1 */}
                <button
                  type="button"
                  onClick={resetMfaStep}
                  className={`sr-focus-ring w-full py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    isDark
                      ? 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.05]'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <ArrowRight size={14} />
                  <span>بازگشت به ورود</span>
                </button>
              </div>
              ) : (
              /* ── Step 2: Two-Factor Authentication (2FA) ─────────────────── */
              <div className="space-y-4">
                {mfaState.first_time_enrollment && (
                  <div
                    className={`flex items-center justify-between gap-1.5 px-3 py-2 rounded-2xl border text-[11px] font-bold ${
                      isDark
                        ? 'bg-white/[0.04] border-white/10 text-slate-300'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    <span className="text-emerald-600 dark:text-emerald-400">۱. رمز عبور ✓</span>
                    <span className="opacity-40">←</span>
                    <span className="text-amber-700 dark:text-amber-300 font-black">۲. تأیید OTP از ادمین</span>
                    <span className="opacity-40">←</span>
                    <span className="opacity-65">۳. ثبت چهره با دوربین</span>
                  </div>
                )}

                <div
                  className={`p-3.5 rounded-2xl border space-y-1 ${
                    isDark
                      ? 'bg-emerald-500/[0.08] border-emerald-500/25'
                      : 'bg-emerald-50/80 border-emerald-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                      <ShieldCheck size={15} />
                      <span>مرحله ۲: تأیید هویت دو مرحله‌ای (2FA)</span>
                    </span>
                    <span dir="ltr" className="font-mono text-[11px] font-bold text-[var(--sr-text-secondary)]">
                      @{mfaState.username}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--sr-text-secondary)] leading-relaxed">
                    {mfaState.display_name ? `${mfaState.display_name} عزیز، ` : ''}
                    {mfaState.first_time_enrollment
                      ? 'برای ورود اول و فعال‌سازی تشخیص چهره، ابتدا باید درخواست OTP به مدیر سامانه ارسال و تأیید شود.'
                      : 'رمز عبور شما تأیید شد. برای تکمیل ورود، یکی از روش‌های زیر را انتخاب کنید.'}
                  </p>
                </div>

                {/* Error Alert */}
                {error && (
                  <div
                    className="sr-popover-enter p-3 rounded-2xl bg-rose-500/12 border border-rose-500/25 text-xs font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-2.5"
                    role="alert"
                  >
                    <AlertCircle size={16} className="shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {/* Option 0 (PRIMARY): Camera Face Recognition (QR Phone / Direct Webcam) */}
                {mfaState.has_face && (
                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={handleStartFaceQr}
                      disabled={faceBusy || passkeyBusy || otpBusy}
                      style={{ color: '#FFFFFF' }}
                      className="sr-focus-ring sr-pressable w-full min-h-[48px] py-3.5 px-5 rounded-2xl bg-emerald-700 hover:bg-emerald-600 !text-white text-sm font-bold flex items-center justify-center gap-2 shadow-md shadow-emerald-950/25 transition-colors disabled:opacity-75 cursor-pointer"
                    >
                      {faceBusy && faceMode !== 'direct' ? (
                        <>
                          <Loader2 size={18} className="animate-spin" />
                          <span>در حال ساخت کد QR چهره…</span>
                        </>
                      ) : (
                        <>
                          <ScanFace size={18} />
                          <span>تأیید چهره با دوربین (اندروید / آیفون / وب‌کم)</span>
                        </>
                      )}
                    </button>

                    {faceMode === 'qr' && faceQr && (
                      <div
                        className={`p-4 rounded-2xl border space-y-3 text-center ${
                          isDark
                            ? 'bg-emerald-500/[0.06] border-emerald-500/25'
                            : 'bg-emerald-50/60 border-emerald-200'
                        }`}
                      >
                        <div className="text-xs font-bold leading-relaxed">
                          کد QR را با دوربین گوشی اندروید یا آیفون اسکن کنید — نیازی به بلوتوث نیست!
                        </div>
                        <div className="inline-block p-2.5 rounded-2xl bg-white shadow-sm">
                          <img
                            src={faceQr.dataUrl}
                            alt="کد QR تأیید چهره با گوشی"
                            className="w-[200px] h-[200px] block"
                          />
                        </div>
                        <div className="flex items-center justify-center gap-2 text-xs">
                          <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300" dir="ltr">
                            {faceQr.secondsLeft > 0
                              ? `${String(Math.floor(faceQr.secondsLeft / 60)).padStart(2, '0')}:${String(faceQr.secondsLeft % 60).padStart(2, '0')}`
                              : 'منقضی شد'}
                          </span>
                          {faceQr.secondsLeft > 0 && (
                            <span className="text-[11px] text-[var(--sr-text-secondary)]">
                              در انتظار تأیید چهره روی گوشی…
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-center gap-2 flex-wrap pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              stopFacePolling()
                              setFaceQr(null)
                              setError('')
                              setFaceMode('direct')
                            }}
                            className={`sr-focus-ring inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                              isDark
                                ? 'bg-white/[0.06] hover:bg-white/10 border-white/15 text-slate-100'
                                : 'bg-white hover:bg-slate-50 border-slate-300 text-slate-800'
                            }`}
                          >
                            <Camera size={14} />
                            <span>استفاده از دوربین همین دستگاه</span>
                          </button>
                          <button
                            type="button"
                            onClick={resetFaceFlow}
                            className="sr-focus-ring px-3 py-1.5 rounded-xl text-xs font-semibold text-[var(--sr-text-secondary)] hover:underline cursor-pointer"
                          >
                            بستن
                          </button>
                        </div>
                      </div>
                    )}

                    {faceMode === 'direct' && (
                      <div
                        className={`p-4 rounded-2xl border space-y-3 ${
                          isDark
                            ? 'bg-emerald-500/[0.05] border-emerald-500/25'
                            : 'bg-emerald-50/50 border-emerald-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold flex items-center gap-1.5">
                            <Camera size={14} className="text-emerald-600 dark:text-emerald-400" />
                            <span>تأیید چهره با دوربین همین دستگاه</span>
                          </span>
                          <button
                            type="button"
                            onClick={handleStartFaceQr}
                            disabled={faceBusy}
                            className="sr-focus-ring text-[11px] font-bold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                          >
                            نمایش کد QR گوشی
                          </button>
                        </div>
                        <FaceCameraCapture
                          probeAuth={{ mfa_token: mfaState.mfa_token }}
                          onCapture={handleFaceDirectCapture}
                          busy={faceBusy}
                          submitLabel="ثبت تصویر دوم و تأیید چهره"
                        />
                      </div>
                    )}

                    {faceMode === 'idle' && (
                      <button
                        type="button"
                        onClick={() => {
                          stopFacePolling()
                          setFaceQr(null)
                          setError('')
                          setFaceMode('direct')
                        }}
                        disabled={faceBusy || passkeyBusy || otpBusy}
                        className={`sr-focus-ring sr-pressable w-full min-h-[42px] py-2 px-4 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 ${
                          isDark
                            ? 'bg-white/[0.04] hover:bg-white/[0.08] border-white/15 text-slate-200'
                            : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                        }`}
                      >
                        <Camera size={15} />
                        <span>استفاده از دوربین همین دستگاه</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Option 1: Passkey / Mobile QR */}
                {mfaState.has_passkey && (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={submitPasskey}
                      disabled={faceBusy || passkeyBusy || otpBusy}
                      style={mfaState.has_face ? undefined : { color: '#FFFFFF' }}
                      className={
                        mfaState.has_face
                          ? `sr-focus-ring sr-pressable w-full min-h-[44px] py-2.5 px-4 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-75 cursor-pointer ${
                              isDark
                                ? 'bg-white/[0.05] hover:bg-white/10 border-white/15 text-slate-100'
                                : 'bg-white hover:bg-slate-50 border-slate-300 text-slate-800'
                            }`
                          : 'sr-focus-ring sr-pressable w-full min-h-[48px] py-3.5 px-5 rounded-2xl bg-emerald-700 hover:bg-emerald-600 !text-white text-sm font-bold flex items-center justify-center gap-2 shadow-md shadow-emerald-950/25 transition-colors disabled:opacity-75 cursor-pointer'
                      }
                    >
                      {passkeyBusy ? (
                        <>
                          <Loader2 size={18} className="animate-spin" />
                          <span>در انتظار تأیید کلید عبور / اسکن QR…</span>
                        </>
                      ) : (
                        <>
                          <ScanFace size={18} />
                          <span>تأیید با کلید عبور (Passkey / QR موبایل)</span>
                        </>
                      )}
                    </button>
                    <div
                      className={`p-3 rounded-xl border text-[11px] leading-relaxed flex items-start gap-2 ${
                        isDark
                          ? 'bg-white/[0.03] border-white/[0.08] text-slate-300'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      <QrCode size={15} className="text-emerald-500 shrink-0 mt-0.5" />
                      <span>
                        اگر روی رایانه بدون بلوتوث هستید، از گزینهٔ «درخواست OTP / تأیید از ادمین» استفاده کنید.
                      </span>
                    </div>
                  </div>
                )}

                {/* Option 2: Admin OTP / Direct Approval */}
                <button
                  type="button"
                  onClick={() => {
                    setOtpOpen((v) => !v)
                    if (otpOpen) resetOtpFlow()
                  }}
                  className={`sr-focus-ring w-full min-h-[42px] py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    isDark
                      ? 'bg-amber-500/[0.08] hover:bg-amber-500/15 border-amber-500/25 text-amber-300'
                      : 'bg-amber-50 hover:bg-amber-100/80 border-amber-200 text-amber-800'
                  }`}
                >
                  <ShieldAlert size={15} />
                  <span>درخواست OTP / تأیید از ادمین</span>
                </button>

                {/* Emergency Admin OTP / Direct-Approval Drawer */}
                {otpOpen && (
                  <div
                    className={`p-4 rounded-2xl border space-y-3 ${
                      isDark
                        ? 'bg-amber-500/[0.06] border-amber-500/25'
                        : 'bg-amber-50/70 border-amber-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                        <ShieldAlert size={15} />
                        <span>ورود اضطراری با تأیید مدیر سامانه</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          resetOtpFlow()
                          setOtpOpen(false)
                        }}
                        className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                      >
                        بستن
                      </button>
                    </div>

                    {otpStatus === 'idle' && (
                      <form onSubmit={submitOtpRequest} className="space-y-2.5">
                        <p className="text-xs text-[var(--sr-text-secondary)] leading-relaxed">
                          درخواست شما برای مدیر سامانه ارسال می‌شود. پس از تأیید ادمین،{' '}
                          {mfaState?.masked_email ? (
                            <>
                              کد ۶ رقمی یک‌بارمصرف به‌صورت خودکار به ایمیل ثبت‌شده شما (
                              <span dir="ltr" className="font-mono font-bold">
                                {mfaState.masked_email}
                              </span>
                              ) ارسال می‌شود
                            </>
                          ) : (
                            'مدیر سامانه کد ۶ رقمی یک‌بارمصرف در اختیارتان قرار می‌دهد'
                          )}{' '}
                          یا ورود همین نشست را مستقیماً تأیید می‌کند.
                        </p>
                        <input
                          type="text"
                          value={otpReason}
                          onChange={(e) => setOtpReason(e.target.value)}
                          maxLength={200}
                          placeholder="علت (اختیاری؛ مثلاً بلوتوث رایانه وصل نشد)"
                          className={`sr-focus-ring w-full rounded-xl px-3 py-2.5 text-xs border transition-colors ${
                            isDark
                              ? 'bg-white/[0.05] border-white/10 text-slate-100 placeholder:text-slate-500'
                              : 'bg-white border-amber-200 text-slate-900 placeholder:text-slate-400'
                          }`}
                        />
                        <button
                          type="submit"
                          disabled={otpBusy}
                          className="sr-focus-ring sr-pressable w-full min-h-[42px] py-2 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                        >
                          {otpBusy ? <Loader2 size={15} className="animate-spin" /> : <ShieldCheck size={15} />}
                          <span>ارسال درخواست به مدیر سامانه</span>
                        </button>
                      </form>
                    )}

                    {otpStatus === 'pending' && (
                      <div className="space-y-3" role="status">
                        <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
                          <Loader2 size={15} className="animate-spin shrink-0" />
                          <span>{otpMessage || 'در انتظار بررسی مدیر سامانه…'}</span>
                        </div>
                        <p className="text-xs text-[var(--sr-text-secondary)] leading-relaxed">
                          این صفحه را نبندید؛ در صورت تأیید مستقیم ادمین، به‌طور خودکار وارد داشبورد می‌شوید و در صورت صدور کد ۶ رقمی، کادر ورود کد نمایش داده می‌شود.
                        </p>
                        <button
                          type="button"
                          onClick={resetOtpFlow}
                          className="sr-focus-ring px-3 py-1.5 rounded-xl text-xs font-semibold bg-black/[0.06] dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/15 cursor-pointer transition-colors"
                        >
                          لغو انتظار
                        </button>
                      </div>
                    )}

                    {otpStatus === 'otp_issued' && (
                      <form onSubmit={submitOtpVerify} className="space-y-3">
                        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                          {otpMessage}
                        </p>
                        <input
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          dir="ltr"
                          maxLength={6}
                          autoComplete="one-time-code"
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="123456"
                          aria-label="کد تأیید ۶ رقمی"
                          className={`sr-focus-ring w-full rounded-xl px-4 py-3 text-center font-mono text-lg font-black border transition-colors ${
                            isDark
                              ? 'bg-white/[0.06] border-emerald-500/35 text-white'
                              : 'bg-white border-emerald-300 text-slate-900'
                          }`}
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="submit"
                            disabled={otpBusy || otpCode.length !== 6}
                            className="sr-focus-ring sr-pressable flex-1 min-h-[42px] py-2 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                          >
                            {otpBusy ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
                            <span>تأیید کد و ورود</span>
                          </button>
                          <button
                            type="button"
                            onClick={resetOtpFlow}
                            className="sr-focus-ring px-3 min-h-[42px] rounded-xl text-xs font-semibold bg-black/[0.06] dark:bg-white/10 cursor-pointer transition-colors"
                          >
                            انصراف
                          </button>
                        </div>
                      </form>
                    )}

                    {(otpStatus === 'rejected' || otpStatus === 'expired') && (
                      <div className="space-y-2.5">
                        <p className="text-xs font-semibold text-rose-700 dark:text-rose-300" role="alert">
                          {otpMessage}
                        </p>
                        <button
                          type="button"
                          onClick={resetOtpFlow}
                          className="sr-focus-ring px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white cursor-pointer transition-colors"
                        >
                          ثبت درخواست جدید
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Back to Step 1 */}
                <button
                  type="button"
                  onClick={resetMfaStep}
                  className={`sr-focus-ring w-full py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    isDark
                      ? 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.05]'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <ArrowRight size={14} />
                  <span>بازگشت به ورود</span>
                </button>
              </div>
              )}
            </div>

            {/* Bottom Security Meta */}
            <div
              className={`mt-8 pt-4 border-t flex items-center justify-between text-xs ${
                isDark
                  ? 'border-white/[0.08] text-slate-400'
                  : 'border-slate-200/80 text-slate-500'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <ShieldCheck size={14} className="text-emerald-500" />
                <span>احراز هویت مبتنی بر نقش (RBAC)</span>
              </div>
              <span className="font-bold text-amber-500">سال مالی ۱۴۰۵</span>
            </div>
          </div>

          {/* ── Left Side (RTL End): Interactive Executive Showcase (7 Cols) ── */}
          <div
            className="order-1 lg:order-2 lg:col-span-7 relative p-6 sm:p-9 lg:p-11 flex flex-col justify-between text-white overflow-hidden"
            style={{
              background:
                'radial-gradient(circle at 85% 15%, rgba(16, 185, 129, 0.22), transparent 45%), radial-gradient(circle at 15% 85%, rgba(245, 158, 11, 0.16), transparent 45%), linear-gradient(145deg, #090F0D 0%, #0D1714 55%, #070B0A 100%)',
            }}
          >
            {/* Subtle Dot Texture inside Showcase */}
            <div
              className="absolute inset-0 opacity-[0.06] pointer-events-none"
              style={{
                backgroundImage: 'radial-gradient(rgba(255,255,255,0.75) 1px, transparent 1px)',
                backgroundSize: '24px 24px',
              }}
            />
            {/* Slow Orbital Observatory Rings */}
            <div
              aria-hidden="true"
              className="ag-orbit-ring absolute -top-24 -left-24 w-72 h-72 rounded-full border border-emerald-400/15 pointer-events-none"
            />
            <div
              aria-hidden="true"
              className="ag-orbit-ring absolute -bottom-28 -right-28 w-80 h-80 rounded-full border border-amber-400/10 pointer-events-none"
            />

            {/* Showcase Top Header + Pulse (stacked cleanly so heading never collides with OLAP box) */}
            <div className="relative z-10 flex flex-col gap-4 pb-5 border-b border-white/10 min-w-0">
              <div className="min-w-0 w-full">
                <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-300/90 mb-1.5">
                  <Sparkles size={13} className="text-amber-400 shrink-0" />
                  <span>مرکز فرماندهی فروش کوپا گستر</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-black leading-snug">
                  تصمیم‌گیری دقیق،{' '}
                  <span className="bg-gradient-to-l from-emerald-300 via-teal-200 to-amber-300 bg-clip-text text-transparent">
                    در نبض لحظه
                  </span>
                </h2>
              </div>

              <div className="w-full sm:max-w-[280px] overflow-hidden rounded-2xl bg-white/[0.05] border border-white/10 px-3.5 py-2">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-200 mb-1 min-w-0">
                  <span className="truncate">پایش زنده شبکه پخش</span>
                  <span className="text-emerald-400 font-bold shrink-0">OLAP</span>
                </div>
                <PulseWaveform />
              </div>
            </div>

            {/* Interactive Module Switcher Tabs */}
            <div className="relative z-10 my-6 space-y-4">
              <div className="grid grid-cols-3 gap-2">
                {MODULES.map((mod, idx) => {
                  const Icon = mod.icon
                  const selected = idx === activeModuleIndex
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => {
                        setActiveModuleIndex(idx)
                        setAutoCyclePaused(true)
                      }}
                      className={`text-right p-3 rounded-2xl border transition-colors cursor-pointer relative overflow-hidden ${
                        selected
                          ? 'bg-white/[0.09] border-white/25 shadow-lg'
                          : 'bg-white/[0.03] border-white/[0.07] hover:bg-white/[0.06] opacity-75 hover:opacity-100'
                      }`}
                    >
                      {selected && (
                        <div
                          className="absolute top-0 inset-x-0 h-[2px]"
                          style={{ backgroundColor: mod.accent }}
                        />
                      )}
                      <div className="flex items-center gap-2 mb-1.5">
                        <div
                          className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: mod.accentSoft,
                            color: mod.accent,
                          }}
                        >
                          <Icon size={15} />
                        </div>
                        <span className="text-xs font-bold text-slate-300 truncate hidden sm:inline">
                          {mod.badge}
                        </span>
                      </div>
                      <div className="text-xs font-extrabold text-white truncate">
                        {mod.title}
                      </div>
                    </button>
                  )
                })}
              </div>

              {/* Active Module Spotlight Card */}
              <div
                key={activeModule.id}
                className="rounded-3xl p-5 sm:p-6 border relative overflow-hidden"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.05)',
                  borderColor: activeModule.accentBorder,
                }}
              >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-2 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-8 h-8 rounded-xl flex items-center justify-center"
                          style={{
                            backgroundColor: activeModule.accentSoft,
                            color: activeModule.accent,
                          }}
                        >
                          <ActiveIcon size={18} />
                        </span>
                        <div>
                          <h3 className="text-sm sm:text-base font-black text-white">
                            {activeModule.title}
                          </h3>
                          <p className="text-xs text-slate-300">
                            {activeModule.subtitle}
                          </p>
                        </div>
                      </div>
                      <p className="text-xs text-slate-300/90 leading-relaxed pt-1">
                        {activeModule.desc}
                      </p>
                    </div>

                    {/* Illustrative Visual Mini-Widget */}
                    {activeModule.visualBars ? (
                      <div className="sm:w-36 shrink-0 rounded-2xl bg-black/30 border border-white/10 p-3 flex items-end justify-between gap-1.5 h-24">
                        {activeModule.visualBars.map((h, i) => (
                          <div
                            key={i}
                            className="flex-1 rounded-t-md transition-[height] duration-300"
                            style={{
                              height: `${h}%`,
                              backgroundColor: activeModule.accent,
                              opacity: 0.45 + i * 0.08,
                            }}
                          />
                        ))}
                      </div>
                    ) : (
                      <div className="sm:w-40 shrink-0 rounded-2xl bg-black/30 border border-white/10 p-3 space-y-2">
                        {activeModule.tiers.map((t) => (
                          <div key={t.label} className="space-y-1">
                            <div className="flex justify-between text-xs font-bold">
                              <span style={{ color: t.color }}>{t.label}</span>
                              <span className="text-slate-400">سطح وفاداری</span>
                            </div>
                            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                              <div
                                className="h-full rounded-full transition-[width] duration-300"
                                style={{ width: t.pct, backgroundColor: t.color }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Capability Chips */}
                  <div className="mt-4 pt-3.5 border-t border-white/10 flex flex-wrap gap-2">
                    {activeModule.highlights.map((item) => (
                      <span
                        key={item}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-slate-200"
                      >
                        <CheckCircle2 size={12} style={{ color: activeModule.accent }} />
                        <span>{item}</span>
                      </span>
                    ))}
                  </div>
                </div>
            </div>

            {/* Bottom Architecture Metrics Strip */}
            <div className="relative z-10 pt-4 border-t border-white/10 grid grid-cols-3 gap-2 sm:gap-4 text-xs">
              <div className="flex items-center gap-2 text-slate-300">
                <Users size={15} className="text-sky-400 shrink-0" />
                <span className="truncate font-semibold">۸۴,۷۸۰+ مشتری</span>
              </div>
              <div className="flex items-center gap-2 text-slate-300">
                <Layers size={15} className="text-violet-400 shrink-0" />
                <span className="truncate font-semibold">محاسبه دقیق تعداد کالا</span>
              </div>
              <div className="flex items-center gap-2 text-emerald-300 font-semibold justify-end">
                <TrendingUp size={15} className="shrink-0" />
                <span className="truncate">کوپا گستر طلایی</span>
              </div>
            </div>
          </div>
        </SpatialTiltCard>
      </main>

      {/* ── Footer Copyright ────────────────────────────────────────── */}
      <footer className="w-full text-center py-1.5 z-20">
        <p className={`text-xs font-medium ${isDark ? 'text-slate-500' : 'text-slate-500'}`}>
          © ۱۴۰۵ شرکت کوپا گستر · هلدینگ آماده لذیذ · تمامی حقوق محفوظ است
        </p>
      </footer>
    </div>
  )
}
