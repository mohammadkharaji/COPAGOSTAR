import { useMemo, useState } from 'react'
import { CheckCircle2, Circle, Eye, EyeOff, KeyRound, LogOut, ShieldCheck } from 'lucide-react'
import { postJson } from '../api'
import { useAppearance } from '../AppearanceContext'

const SPECIAL_RE = /[!@#$%^&*()\-_=+[\]{}.,?~]/

export function evaluatePasswordRules(password, username = '') {
  const pw = String(password || '')
  const cleanUser = String(username || '').trim().toLowerCase()
  return [
    { id: 'len', label: 'حداقل ۸ نویسه و حداکثر ۱۲۸ نویسه', ok: pw.length >= 8 && pw.length <= 128 },
    { id: 'upper', label: 'حداقل یک حرف بزرگ انگلیسی (A-Z)', ok: /[A-Z]/.test(pw) },
    { id: 'lower', label: 'حداقل یک حرف کوچک انگلیسی (a-z)', ok: /[a-z]/.test(pw) },
    { id: 'digit', label: 'حداقل یک عدد (0-9)', ok: /[0-9]/.test(pw) },
    { id: 'special', label: 'حداقل یک نویسهٔ خاص (!@#$%^&*)', ok: SPECIAL_RE.test(pw) },
    {
      id: 'space_user',
      label: 'بدون فاصله (Space) و متفاوت از نام کاربری',
      ok: pw.length > 0 && !/\s/.test(pw) && (cleanUser.length < 3 || !pw.toLowerCase().includes(cleanUser)),
    },
  ]
}

export default function ForcePasswordChangeModal({ principal, onSuccess, onLogout }) {
  const { isDark } = useAppearance()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const rules = useMemo(
    () => evaluatePasswordRules(newPassword, principal?.user || ''),
    [newPassword, principal?.user],
  )
  const allRulesOk = rules.every((r) => r.ok)
  const matches = newPassword.length > 0 && newPassword === confirmPassword
  const differentFromCurrent = !currentPassword || newPassword !== currentPassword
  const canSubmit = !busy && currentPassword.length > 0 && allRulesOk && matches && differentFromCurrent

  const handleSubmit = async (e) => {
    e.preventDefault()
    setErr('')
    if (!allRulesOk) {
      setErr('لطفاً همهٔ قوانین انتخاب رمز عبور قوی را رعایت کنید.')
      return
    }
    if (!matches) {
      setErr('رمز عبور جدید و تکرار آن یکسان نیستند.')
      return
    }
    if (!differentFromCurrent) {
      setErr('رمز عبور جدید باید با رمز عبور فعلی متفاوت باشد.')
      return
    }
    setBusy(true)
    try {
      await postJson('/admin/me/password', {
        current_password: currentPassword,
        new_password: newPassword,
      })
      onSuccess?.()
    } catch (ex) {
      setErr(ex?.message || 'تغییر رمز عبور ناموفق بود.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className={`min-h-screen w-full flex items-center justify-center p-4 sm:p-6 ${
        isDark ? 'bg-[var(--sr-bg-canvas)] text-slate-100' : 'bg-[#F5F5F7] text-[#1D1D1F]'
      }`}
      dir="rtl"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="force-pw-title"
        className={`w-full max-w-lg rounded-3xl border shadow-2xl overflow-hidden ${
          isDark ? 'bg-[var(--sr-bg-surface)] border-white/10' : 'bg-white border-black/[0.08]'
        }`}
      >
        <div className="h-1.5 bg-gradient-to-r from-emerald-600 via-teal-500 to-amber-500" />
        <div className="p-6 sm:p-8 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <ShieldCheck size={22} />
              </div>
              <div>
                <h1 id="force-pw-title" className="text-base sm:text-lg font-bold">
                  تغییر اجباری رمز عبور اولیه
                </h1>
                <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-[#6E6E73]'}`}>
                  خوش آمدید {principal?.display_name || principal?.user} · پیش از ورود به پنل باید رمز شخصی خود را تنظیم کنید.
                </p>
              </div>
            </div>
          </div>

          <div
            className={`rounded-2xl border p-3.5 text-xs leading-relaxed ${
              isDark
                ? 'bg-amber-500/10 border-amber-500/20 text-amber-200'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            برای حفظ امنیت حساب کاربری، رمز عبور اولیه (ارسال‌شده از طریق ایمیل یا مدیر سامانه) فقط برای ورود اول است و باید هم‌اکنون تغییر یابد.
          </div>

          {err && (
            <div
              role="alert"
              className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-semibold text-rose-700 dark:text-rose-300"
            >
              {err}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="force_current_pw"
                className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-[#1D1D1F]'}`}
              >
                رمز عبور فعلی (اولیه)
              </label>
              <div className="relative">
                <input
                  id="force_current_pw"
                  type={showPass ? 'text' : 'password'}
                  dir="ltr"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 ${
                    isDark ? 'bg-white/5 border-white/10 text-slate-100' : 'bg-white border-black/[0.12] text-[#1D1D1F]'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPass((s) => !s)}
                  aria-label={showPass ? 'پنهان کردن رمز' : 'نمایش رمز'}
                  className={`absolute left-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg cursor-pointer ${
                    isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="force_new_pw"
                className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-[#1D1D1F]'}`}
              >
                رمز عبور جدید
              </label>
              <input
                id="force_new_pw"
                type={showPass ? 'text' : 'password'}
                dir="ltr"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                className={`w-full rounded-xl border px-3.5 py-2.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 ${
                  isDark ? 'bg-white/5 border-white/10 text-slate-100' : 'bg-white border-black/[0.12] text-[#1D1D1F]'
                }`}
              />
            </div>

            <div>
              <label
                htmlFor="force_confirm_pw"
                className={`block text-xs font-semibold mb-1.5 ${isDark ? 'text-slate-300' : 'text-[#1D1D1F]'}`}
              >
                تکرار رمز عبور جدید
              </label>
              <input
                id="force_confirm_pw"
                type={showPass ? 'text' : 'password'}
                dir="ltr"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                className={`w-full rounded-xl border px-3.5 py-2.5 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 ${
                  isDark ? 'bg-white/5 border-white/10 text-slate-100' : 'bg-white border-black/[0.12] text-[#1D1D1F]'
                }`}
              />
              {confirmPassword.length > 0 && !matches && (
                <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">تکرار رمز عبور با رمز جدید مطابقت ندارد.</p>
              )}
            </div>

            <div
              className={`rounded-2xl border p-3.5 space-y-2 ${
                isDark ? 'bg-white/[0.02] border-white/10' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="text-xs font-bold flex items-center gap-1.5">
                <KeyRound size={13} className="text-emerald-600 dark:text-emerald-400" />
                <span>قوانین انتخاب رمز عبور جدید</span>
              </div>
              <ul className="space-y-1.5">
                {rules.map((r) => (
                  <li
                    key={r.id}
                    className={`flex items-center gap-2 text-xs ${
                      r.ok
                        ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                        : isDark
                        ? 'text-slate-400'
                        : 'text-slate-600'
                    }`}
                  >
                    {r.ok ? <CheckCircle2 size={14} className="shrink-0" /> : <Circle size={14} className="shrink-0 opacity-60" />}
                    <span>{r.label}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="submit"
                disabled={!canSubmit}
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 text-white shadow-sm shadow-emerald-500/25 transition-colors cursor-pointer"
              >
                <KeyRound size={15} />
                <span>{busy ? 'در حال ثبت رمز جدید…' : 'ذخیره رمز جدید و ورود به سامانه'}</span>
              </button>
              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                    isDark ? 'bg-white/10 hover:bg-white/15 text-slate-200' : 'bg-black/[0.05] hover:bg-black/[0.08] text-[#1D1D1F]'
                  }`}
                >
                  <LogOut size={14} />
                  <span>خروج</span>
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
