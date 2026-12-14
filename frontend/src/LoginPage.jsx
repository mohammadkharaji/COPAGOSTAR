import { useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from './lib/motionShim'
import {
  Activity,
  AlertCircle,
  Award,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Layers,
  LockKeyhole,
  LogIn,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  UserRound,
  Users,
} from 'lucide-react'
import { login } from './api'
import { useAppearance } from './AppearanceContext'
import AppearanceSwitcher from './AppearanceSwitcher'
import ipRestrictedImg from './assets/ip-restricted.jpg'
import { CoreHorizonGlow, SpatialTiltCard } from './components/AntigravityPrimitives'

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
      <motion.path
        d="M0,32 L44,32 L56,28 L66,35 L78,12 L90,41 L102,22 L114,32 L158,32 L170,27 L180,36 L192,8 L204,42 L216,24 L228,32 L280,32"
        fill="none"
        stroke="url(#pulseStroke)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0.2, opacity: 0.6 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 1.8, ease: 'easeOut' }}
      />
      <motion.circle
        cx="192"
        cy="8"
        r="3.5"
        fill="#F59E0B"
        animate={{ scale: [1, 1.5, 1], opacity: [0.9, 0.35, 0.9] }}
        transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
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

  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    const cleanUser = username.trim()
    setBusy(true)
    setError('')
    const failure = await login(cleanUser, password)
    setBusy(false)
    if (failure) {
      setError(failure)
      setPassword('')
      return
    }
    try {
      if (rememberUser && cleanUser) {
        localStorage.setItem(REMEMBER_USER_KEY, cleanUser)
      } else {
        localStorage.removeItem(REMEMBER_USER_KEY)
      }
    } catch {
      // Ignore storage errors
    }
    onSuccess()
  }

  if (error && error.includes('محدوده مجاز')) {
    return (
      <div
        dir="rtl"
        className={`min-h-screen w-full flex items-center justify-center p-4 sm:p-6 font-sans antialiased ${
          isDark ? 'bg-[#07090E] text-[#F1F5F9]' : 'bg-[#F4F6FA] text-[#0F172A]'
        }`}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className={`max-w-2xl w-full rounded-3xl overflow-hidden border shadow-2xl ${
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
        </motion.div>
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
        <motion.div
          animate={{ scale: [1, 1.07, 1], opacity: isDark ? [0.16, 0.24, 0.16] : [0.18, 0.26, 0.18] }}
          transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -top-40 -right-32 w-[620px] h-[620px] rounded-full blur-[140px] bg-emerald-500"
        />
        {/* Warm Amber Bottom-Left Aurora */}
        <motion.div
          animate={{ scale: [1, 1.09, 1], opacity: isDark ? [0.11, 0.18, 0.11] : [0.14, 0.22, 0.14] }}
          transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut', delay: 1.5 }}
          className="absolute -bottom-44 -left-32 w-[640px] h-[640px] rounded-full blur-[150px] bg-amber-500"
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
                className={`text-xs sm:text-sm mt-2 mb-7 font-medium leading-relaxed ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                برای دسترسی به گزارش‌های فروش، تارگت شعب و باشگاه مشتریان وارد شوید.
              </p>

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
                      className={`sr-login-input w-full rounded-2xl pr-11 pl-4 py-3.5 text-sm transition-colors outline-none font-medium text-left ${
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
                      className={`sr-login-input w-full rounded-2xl pr-11 pl-11 py-3.5 text-sm transition-colors outline-none font-medium text-left ${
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
                <AnimatePresence>
                  {error && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1, x: [-5, 5, -3, 3, 0] }}
                      exit={{ opacity: 0, y: -6, scale: 0.97 }}
                      transition={{ duration: 0.3 }}
                      className="p-3 rounded-2xl bg-rose-500/12 border border-rose-500/25 text-xs font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-2.5"
                      role="alert"
                    >
                      <AlertCircle size={16} className="shrink-0" />
                      <span>{error}</span>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Primary CTA */}
                <button
                  type="submit"
                  disabled={busy || !username.trim() || !password}
                  style={{ color: '#FFFFFF' }}
                  className="sr-pressable group relative w-full mt-2 min-h-[48px] py-3.5 px-5 rounded-2xl overflow-hidden bg-emerald-700 hover:bg-emerald-600 !text-white text-sm font-bold flex items-center justify-center gap-2 shadow-md shadow-emerald-950/25 transition-colors duration-200 disabled:opacity-75 disabled:pointer-events-none cursor-pointer"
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
              </form>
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
                        <motion.div
                          layoutId="activePillarBar"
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
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeModule.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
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
                          <motion.div
                            key={i}
                            initial={{ height: 0 }}
                            animate={{ height: `${h}%` }}
                            transition={{ duration: 0.45, delay: i * 0.04 }}
                            className="flex-1 rounded-t-md"
                            style={{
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
                              <motion.div
                                initial={{ width: 0 }}
                                animate={{ width: t.pct }}
                                transition={{ duration: 0.5 }}
                                className="h-full rounded-full"
                                style={{ backgroundColor: t.color }}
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
                </motion.div>
              </AnimatePresence>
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
