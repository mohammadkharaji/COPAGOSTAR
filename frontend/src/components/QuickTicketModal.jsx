import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Pin, Send, X, CheckCircle2, AlertCircle } from 'lucide-react'
import { send } from '../api'
import { useAppearance } from '../AppearanceContext'

export default function QuickTicketModal({ payload, onClose, onCreated }) {
  const { isDark } = useAppearance()
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')
  const [createdId, setCreatedId] = useState(null)
  const dialogRef = useRef(null)
  const isOpen = Boolean(payload)

  useEffect(() => {
    if (!isOpen) return undefined
    const previous = document.activeElement
    const dialog = dialogRef.current
    dialog.querySelector('#sr-quick-ticket-subject')?.focus()
    const onFocus = (event) => {
      if (!dialog.contains(event.target)) dialog.querySelector('button:not([disabled])')?.focus()
    }
    const onTab = (event) => {
      if (event.key !== 'Tab') return
      const items = [...dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('focusin', onFocus)
    document.addEventListener('keydown', onTab)
    return () => {
      document.removeEventListener('focusin', onFocus)
      document.removeEventListener('keydown', onTab)
      if (previous?.isConnected) previous.focus()
    }
  }, [isOpen])

  useEffect(() => {
    if (createdId) dialogRef.current?.querySelector('button:not([disabled])')?.focus()
  }, [createdId])

  useEffect(() => {
    if (!payload) return
    const nextSubject = (payload.subject || '').trim().slice(0, 120)
    const contextLines = []
    if (payload.body) contextLines.push(payload.body.trim())
    if (payload.contextLabel) contextLines.push(`مرجع: ${payload.contextLabel}`)
    if (payload.url) contextLines.push(`لینک مستقیم: ${payload.url}`)
    else if (typeof window !== 'undefined') contextLines.push(`لینک مستقیم: ${window.location.href}`)
    setSubject(nextSubject)
    setBody(contextLines.join('\n').slice(0, 4000))
    setErr('')
    setCreatedId(null)
  }, [payload])

  useEffect(() => {
    if (!payload) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose?.()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [payload, onClose])

  if (!payload || typeof document === 'undefined') return null

  const submit = async (e) => {
    e.preventDefault()
    const cleanSubject = subject.trim()
    const cleanBody = body.trim()
    if (cleanSubject.length < 3) {
      setErr('عنوان پیگیری باید حداقل ۳ کاراکتر باشد.')
      return
    }
    if (!cleanBody) {
      setErr('توضیحات پیگیری را وارد کنید.')
      return
    }
    setSaving(true)
    setErr('')
    try {
      const res = await send('POST', '/tickets', {
        subject: cleanSubject.slice(0, 120),
        body: cleanBody.slice(0, 4000),
      })
      setCreatedId(res?.id ?? true)
      onCreated?.(res)
    } catch (ex) {
      setErr(ex?.message || 'ثبت پیگیری ناموفق بود.')
    } finally {
      setSaving(false)
    }
  }

  return createPortal(
    <div
      role="dialog"
      ref={dialogRef}
      aria-modal="true"
      aria-label="ثبت پیگیری سریع"
      dir="rtl"
      className="fixed inset-0 z-[140] flex items-center justify-center p-3 sm:p-6 bg-black/60"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`sr-liquid-glass-heavy sr-popover-enter w-full max-w-lg max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-3xl border shadow-2xl ${
          isDark ? 'border-white/15 text-slate-100' : 'border-slate-200/90 text-slate-900'
        }`}
      >
        <div className={`flex items-center justify-between px-5 py-4 border-b ${
          isDark ? 'border-white/10' : 'border-slate-200/80'
        }`}>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-700/15 border border-emerald-500/30 flex items-center justify-center text-emerald-500">
              <Pin className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold">ثبت پیگیری مستقیم</h2>
              <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                ارسال به سامانه تیکت و پیگیری با لینک مستقیم صفحه و فیلتر
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className={`sr-focus-ring w-8 h-8 rounded-xl inline-flex items-center justify-center border ${
              isDark ? 'border-white/15 bg-white/[0.06] text-slate-200 hover:bg-white/[0.12]' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={submit} className="p-5 space-y-4">
          {createdId ? (
            <div className={`rounded-2xl border p-4 space-y-3 ${
              isDark ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200' : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}>
              <div className="flex items-center gap-2 text-sm font-bold">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>پیگیری با موفقیت ثبت شد</span>
              </div>
              <p className="text-xs opacity-90">
                تیکت شما در بخش تیکت و پشتیبانی ذخیره و برای پیگیری قابل مشاهده است.
              </p>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="sr-focus-ring px-4 py-2 rounded-xl text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer"
                >
                  تایید و بستن
                </button>
              </div>
            </div>
          ) : (
            <>
              <div>
                <label htmlFor="sr-quick-ticket-subject" className="block text-xs font-bold mb-1.5">
                  عنوان پیگیری
                </label>
                <input
                  id="sr-quick-ticket-subject"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  maxLength={120}
                  placeholder="مثلاً: بررسی افت فروش شعبه..."
                  className={`sr-focus-ring w-full rounded-xl border px-3 py-2 text-xs font-medium ${
                    isDark
                      ? 'bg-white/[0.04] border-white/15 text-slate-100 placeholder:text-slate-400'
                      : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                  }`}
                />
              </div>

              <div>
                <label htmlFor="sr-quick-ticket-body" className="block text-xs font-bold mb-1.5">
                  شرح و لینک زمینه
                </label>
                <textarea
                  id="sr-quick-ticket-body"
                  rows={5}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  maxLength={4000}
                  placeholder="شرح وضعیت، عدد مشاهده‌شده و اقدام مورد انتظار..."
                  className={`sr-focus-ring w-full rounded-xl border px-3 py-2 text-xs leading-relaxed ${
                    isDark
                      ? 'bg-white/[0.04] border-white/15 text-slate-100 placeholder:text-slate-400'
                      : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400'
                  }`}
                />
              </div>

              {err && (
                <div role="alert" className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold border ${
                  isDark ? 'bg-rose-500/15 border-rose-500/30 text-rose-200' : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}>
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{err}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className={`sr-focus-ring px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                    isDark ? 'border-white/15 bg-white/[0.05] text-slate-200 hover:bg-white/[0.1]' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="sr-focus-ring sr-pressable inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white disabled:opacity-60 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{saving ? 'در حال ثبت…' : 'ثبت پیگیری'}</span>
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>,
    document.body,
  )
}
