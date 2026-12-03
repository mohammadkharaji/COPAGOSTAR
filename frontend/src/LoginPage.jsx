import { useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import {
  AlertCircle,
  Check,
  Eye,
  EyeOff,
  LockKeyhole,
  LogIn,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import { login } from './api'
import { useAppearance } from './AppearanceContext'
import AmbientCanvas from './AmbientCanvas'
import { ThemeToggle } from './AppearanceSwitcher'

const REMEMBER_USER_KEY = 'sr_remembered_username'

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

  return (
    <div
      dir="rtl"
      className="min-h-screen w-full flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden select-none font-sans antialiased text-right"
      style={{ color: 'var(--text-primary)' }}
    >
      <style>{`
        .sr-login-input:-webkit-autofill,
        .sr-login-input:-webkit-autofill:hover,
        .sr-login-input:-webkit-autofill:focus {
          -webkit-text-fill-color: ${isDark ? '#F8FAFC' : '#0F172A'};
          -webkit-box-shadow: 0 0 0px 1000px ${isDark ? 'rgba(22, 27, 38, 0.92)' : 'rgba(255, 255, 255, 0.92)'} inset;
          transition: background-color 5000s ease-in-out 0s;
          caret-color: ${isDark ? '#F8FAFC' : '#0F172A'};
        }
      `}</style>

      {/* Full-Viewport Ambient Mesh Background */}
      <AmbientCanvas page="overview" />

      {/* Floating Theme Toggle Pill (Top-Left Corner in RTL) */}
      <div className="fixed top-5 left-5 z-30">
        <ThemeToggle showLabels />
      </div>

      {/* Centered Floating Glass Login Card */}
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-[420px] rounded-3xl p-8 backdrop-blur-2xl glass-elevated relative z-10 overflow-hidden"
      >
        {/* Top subtle specular highlight */}
        <div className="absolute top-0 inset-x-8 h-[1.5px] bg-gradient-to-l from-transparent via-[#0A84FF]/60 to-transparent pointer-events-none" />

        {/* COPA Brand Logo + Halo */}
        <div className="flex flex-col items-center text-center mb-7">
          <div className="relative mb-4">
            <div
              className={`absolute -inset-2 rounded-3xl blur-xl pointer-events-none ${
                isDark ? 'bg-[#0A84FF]/25' : 'bg-[#0A84FF]/20'
              }`}
            />
            <div
              className={`relative w-16 h-16 rounded-2xl p-1.5 flex items-center justify-center border backdrop-blur-xl ${
                isDark
                  ? 'bg-[#202737]/90 border-white/15 shadow-[0_12px_30px_rgba(0,0,0,0.5)]'
                  : 'bg-white/95 border-white shadow-[0_10px_28px_rgba(15,23,42,0.08)]'
              }`}
            >
              <img
                src="/login-logo.jpg"
                alt="COPA"
                className="w-full h-full object-contain rounded-xl"
              />
            </div>
            <span
              className={`absolute -bottom-1 -left-1 w-3.5 h-3.5 rounded-full border-2 ${
                isDark ? 'bg-[#30D158] border-[#161B26]' : 'bg-[#16A34A] border-white'
              }`}
              title="سامانه فعال"
            />
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold mb-2.5 border ${
              isDark
                ? 'bg-[#0A84FF]/15 text-[#60A5FA] border-[#0A84FF]/30'
                : 'bg-[#0A84FF]/10 text-[#0A84FF] border-[#0A84FF]/20'
            }`}
          >
            <ShieldCheck size={13} />
            <span>COPA · سال مالی ۱۴۰۵</span>
          </span>

          <h1 className={`text-xl sm:text-2xl font-black tracking-tight ${isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'}`}>
            نبض فروش | کوپا گستر
          </h1>
          <p className={`text-xs mt-1.5 leading-relaxed ${isDark ? 'text-[#94A3B8]' : 'text-[#475569]'}`}>
            ورود به سامانه هوش تجاری و باشگاه مشتریان
          </p>
        </div>

        {/* Auth Form */}
        <form onSubmit={submit} className="space-y-4">
          {/* Username */}
          <div>
            <label
              htmlFor="login-username"
              className={`block text-xs font-bold mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}
            >
              نام کاربری یا شماره موبایل
            </label>
            <div className="relative flex items-center">
              <span
                className={`absolute right-3.5 pointer-events-none transition-colors ${
                  focusedField === 'username'
                    ? 'text-[#0A84FF]'
                    : isDark
                    ? 'text-slate-500'
                    : 'text-slate-400'
                }`}
              >
                <UserRound size={17} />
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
                className={`sr-login-input w-full h-12 rounded-2xl pr-11 pl-4 text-sm transition-all outline-none font-medium text-left tabular-nums border ${
                  isDark
                    ? 'bg-white/[0.05] border-white/[0.10] text-[#F8FAFC] placeholder:text-slate-500 focus:bg-white/[0.08] focus:border-[#0A84FF] focus:ring-4 focus:ring-[#0A84FF]/20'
                    : 'bg-white/65 border-slate-200/70 text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:border-[#0A84FF] focus:ring-4 focus:ring-[#0A84FF]/15'
                }`}
                autoFocus={!username}
                required
              />
            </div>
          </div>

          {/* Password */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="login-password"
                className={`block text-xs font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}
              >
                رمز عبور
              </label>
              <div className="flex items-center gap-2">
                {capsLockOn && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FF9F0A]/15 text-[#FF9F0A] border border-[#FF9F0A]/30">
                    Caps Lock روشن است
                  </span>
                )}
                {password.length > 0 && (
                  <span className="text-[11px] font-bold text-[#0A84FF] tabular-nums">
                    {password.length.toLocaleString('fa-IR')} کاراکتر
                  </span>
                )}
              </div>
            </div>
            <div className="relative flex items-center">
              <span
                className={`absolute right-3.5 pointer-events-none transition-colors ${
                  focusedField === 'password'
                    ? 'text-[#0A84FF]'
                    : isDark
                    ? 'text-slate-500'
                    : 'text-slate-400'
                }`}
              >
                <LockKeyhole size={17} />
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
                className={`sr-login-input w-full h-12 rounded-2xl pr-11 pl-11 text-sm transition-all outline-none font-medium text-left tabular-nums border ${
                  isDark
                    ? 'bg-white/[0.05] border-white/[0.10] text-[#F8FAFC] placeholder:text-slate-500 focus:bg-white/[0.08] focus:border-[#0A84FF] focus:ring-4 focus:ring-[#0A84FF]/20'
                    : 'bg-white/65 border-slate-200/70 text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:border-[#0A84FF] focus:ring-4 focus:ring-[#0A84FF]/15'
                }`}
                autoFocus={Boolean(username)}
                required
              />
              <button
                type="button"
                onClick={() => setShow((v) => !v)}
                className={`absolute left-3 p-1.5 rounded-xl transition-colors cursor-pointer ${
                  isDark ? 'text-slate-400 hover:text-white hover:bg-white/10' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-900/5'
                }`}
                aria-label={show ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
              >
                {show ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </div>

          {/* Remember Username */}
          <div className="flex items-center justify-between pt-0.5">
            <button
              type="button"
              onClick={() => setRememberUser((v) => !v)}
              className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer group"
            >
              <span
                className={`w-4 h-4 rounded-md flex items-center justify-center border transition-all ${
                  rememberUser
                    ? 'bg-[#0A84FF] border-[#0A84FF] text-white shadow-sm shadow-[#0A84FF]/30'
                    : isDark
                    ? 'border-white/20 bg-white/5 group-hover:border-white/35'
                    : 'border-slate-300 bg-white/80 group-hover:border-slate-400'
                }`}
              >
                {rememberUser && <Check size={12} strokeWidth={3} />}
              </span>
              <span className={isDark ? 'text-slate-300' : 'text-slate-600'}>
                ذخیره نام کاربری
              </span>
            </button>
            <span className={`text-[11px] ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
              نشست امن RBAC
            </span>
          </div>

          {/* Error Alert Banner (Reserved min-height or smooth AnimatePresence) */}
          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.98 }}
                transition={{ duration: 0.22 }}
                className={`p-3 rounded-2xl border text-xs font-semibold flex items-center gap-2.5 backdrop-blur-md ${
                  isDark
                    ? 'bg-[#FF453A]/15 border-[#FF453A]/30 text-[#FF6961]'
                    : 'bg-[#FF453A]/10 border-[#FF453A]/25 text-[#DC2626]'
                }`}
                role="alert"
              >
                <AlertCircle size={16} className="shrink-0" />
                <span>{error}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Primary Apple Submit CTA */}
          <button
            type="submit"
            disabled={busy || !username.trim() || !password}
            className="relative w-full h-12 mt-2 rounded-2xl bg-[#0A84FF] hover:bg-[#0077ED] active:scale-[0.985] text-white text-sm font-bold flex items-center justify-center gap-2 transition-all duration-200 disabled:opacity-45 disabled:pointer-events-none cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_10px_28px_rgba(10,132,255,0.35)]"
          >
            {busy ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>در حال احراز هویت…</span>
              </>
            ) : (
              <>
                <LogIn size={17} />
                <span>ورود به سامانه</span>
              </>
            )}
          </button>
        </form>

        {/* Bottom Copyright Strip */}
        <div
          className={`mt-7 pt-4 border-t flex items-center justify-between text-[11px] ${
            isDark ? 'border-white/[0.08] text-slate-400' : 'border-slate-200/60 text-slate-500'
          }`}
        >
          <span>هلدینگ آماده لذیذ</span>
          <span className="font-bold text-[#0A84FF]">کوپا گستر</span>
        </div>
      </motion.div>
    </div>
  )
}
