import { useState } from 'react'
import { Check, Copy, Eye, EyeOff, KeyRound, Mail, RefreshCw, X } from 'lucide-react'
import { send } from '../api'
import { useAppearance } from '../AppearanceContext'

export default function ResetPasswordModal({ user, onClose, onDone }) {
  const { isDark } = useAppearance()
  const [mode, setMode] = useState('random') // 'random' | 'manual'
  const [manualPassword, setManualPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [mustChange, setMustChange] = useState(false)
  const [sendEmail, setSendEmail] = useState(Boolean(user?.email))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [result, setResult] = useState(null)
  const [copied, setCopied] = useState(false)

  if (!user) return null

  const handleSubmit = async (e) => {
    e.preventDefault()
    setErr('')
    if (mode === 'manual' && manualPassword.length < 8) {
      setErr('رمز عبور دستی باید دست‌کم ۸ نویسه باشد.')
      return
    }
    setBusy(true)
    try {
      const res = await send('POST', `/admin/users/${user.id}/reset-password`, {
        password: mode === 'manual' ? manualPassword : '',
        generate_random: mode === 'random',
        must_change_password: mustChange,
        send_email: sendEmail,
      })
      setResult(res)
      onDone?.(res)
    } catch (ex) {
      setErr(ex?.message || 'بازنشانی رمز عبور ناموفق بود.')
    } finally {
      setBusy(false)
    }
  }

  const copyPassword = async (val) => {
    try {
      await navigator.clipboard.writeText(val)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // ignore clipboard errors on non-HTTPS dev contexts
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60"
      dir="rtl"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose?.()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-reset-pw-title"
        className={`w-full max-w-md rounded-3xl border shadow-2xl overflow-hidden ${
          isDark ? 'bg-[var(--sr-bg-surface)] border-white/10 text-slate-100' : 'bg-white border-black/[0.08] text-[#1D1D1F]'
        }`}
      >
        <div className={`px-5 py-4 border-b flex items-center justify-between gap-2 ${isDark ? 'border-white/10' : 'border-black/[0.06]'}`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <KeyRound size={18} />
            </div>
            <div className="min-w-0">
              <h3 id="admin-reset-pw-title" className="text-sm font-bold truncate">
                ریست رمز عبور «{user.username}»
              </h3>
              <p className={`text-[11px] truncate ${isDark ? 'text-slate-400' : 'text-[#6E6E73]'}`}>
                {user.display_name || user.username} {user.email ? `· ${user.email}` : '· بدون ایمیل'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className={`p-1.5 rounded-xl cursor-pointer ${isDark ? 'hover:bg-white/10 text-slate-400' : 'hover:bg-black/5 text-slate-500'}`}
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {err && (
            <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
              {err}
            </div>
          )}

          {result ? (
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-3.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                رمز عبور کاربر «{user.username}» با موفقیت بازنشانی شد و نشست‌های فعال قبلی او بسته شد.
              </div>

              {result.generated_password && (
                <div className={`rounded-2xl border p-3.5 space-y-2 ${isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
                  <div className={`text-xs font-semibold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                    رمز عبور تصادفی ایجادشده (فقط همین یک‌بار نمایش داده می‌شود):
                  </div>
                  <div className="flex items-center gap-2">
                    <code
                      dir="ltr"
                      className={`flex-1 rounded-xl border px-3 py-2 text-sm font-bold text-center select-all ${
                        isDark ? 'bg-black/30 border-white/10 text-emerald-300' : 'bg-white border-slate-200 text-emerald-800'
                      }`}
                    >
                      {result.generated_password}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyPassword(result.generated_password)}
                      className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                        isDark ? 'bg-white/10 hover:bg-white/15 text-slate-100' : 'bg-black/[0.06] hover:bg-black/[0.1] text-[#1D1D1F]'
                      }`}
                    >
                      {copied ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
                      <span>{copied ? 'کپی شد' : 'کپی'}</span>
                    </button>
                  </div>
                </div>
              )}

              {result.email_status === 'queued' && (
                <p className={`text-xs flex items-center gap-1.5 ${isDark ? 'text-sky-300' : 'text-sky-700'}`}>
                  <Mail size={14} />
                  <span>ایمیل اطلاع‌رسانی رمز جدید به نشانی {user.email} ارسال شد.</span>
                </p>
              )}
              {result.email_status === 'skipped_not_configured' && (
                <p className="text-xs text-amber-700 dark:text-amber-300">سرور ایمیل پیکربندی نشده؛ ایمیل ارسال نشد.</p>
              )}

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                >
                  بستن
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className={`grid grid-cols-2 gap-1.5 p-1 rounded-xl border ${isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-100 border-slate-200'}`}>
                <button
                  type="button"
                  onClick={() => setMode('random')}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    mode === 'random'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : isDark
                      ? 'text-slate-300 hover:text-white'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  <RefreshCw size={13} />
                  <span>رمز تصادفی امن</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('manual')}
                  className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    mode === 'manual'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : isDark
                      ? 'text-slate-300 hover:text-white'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  <KeyRound size={13} />
                  <span>رمز دستی</span>
                </button>
              </div>

              {mode === 'random' ? (
                <div className={`rounded-2xl border p-3 text-xs leading-relaxed ${isDark ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-200' : 'bg-emerald-50 border-emerald-200 text-emerald-900'}`}>
                  یک رمز عبور تصادفی ۱۲ کاراکتری (ترکیب حروف بزرگ، کوچک، عدد و نویسهٔ خاص) به‌صورت خودکار ساخته می‌شود.
                </div>
              ) : (
                <div>
                  <label htmlFor="admin_manual_reset_pw" className={`block text-xs font-medium mb-1.5 ${isDark ? 'text-slate-300' : 'text-[#1D1D1F]'}`}>
                    رمز عبور جدید (حداقل ۸ نویسه)
                  </label>
                  <div className="relative">
                    <input
                      id="admin_manual_reset_pw"
                      type={showPass ? 'text' : 'password'}
                      dir="ltr"
                      value={manualPassword}
                      onChange={(e) => setManualPassword(e.target.value)}
                      required
                      minLength={8}
                      className={`w-full border rounded-xl px-3.5 py-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 ${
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
              )}

              <div className="space-y-2.5 pt-1">
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mustChange}
                    onChange={(e) => setMustChange(e.target.checked)}
                    className="rounded"
                  />
                  <span>الزام کاربر به تغییر رمز عبور در ورود بعدی</span>
                </label>

                {user.email && (
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sendEmail}
                      onChange={(e) => setSendEmail(e.target.checked)}
                      className="rounded"
                    />
                    <span>ارسال رمز عبور جدید به ایمیل کاربر ({user.email})</span>
                  </label>
                )}
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 px-4 py-2 rounded-xl text-xs font-semibold bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white cursor-pointer transition-colors"
                >
                  {busy ? 'در حال بازنشانی…' : 'تأیید و ریست رمز عبور'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={onClose}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                    isDark ? 'bg-white/10 hover:bg-white/15 text-slate-200' : 'bg-black/[0.05] hover:bg-black/[0.08] text-[#1D1D1F]'
                  }`}
                >
                  انصراف
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
