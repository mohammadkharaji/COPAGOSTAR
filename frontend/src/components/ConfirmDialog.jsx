import { useEffect, useId, useRef, useState } from 'react'
import { AlertTriangle, ShieldAlert, Info } from 'lucide-react'

const queue = []
let activeListener = null

function notify() {
  if (activeListener) activeListener(queue[0] ?? null)
}

/**
 * Show an accessible, non-blocking Apple HIG confirmation dialog.
 * Resolves to `true` when confirmed, `false` when cancelled or dismissed.
 * Fails closed (`false`) if no `<ConfirmDialogHost />` is mounted.
 */
export function confirmDialog(optionsOrMessage) {
  if (!activeListener) return Promise.resolve(false)
  const opts = typeof optionsOrMessage === 'string'
    ? { message: optionsOrMessage }
    : (optionsOrMessage || {})
  return new Promise((resolve) => {
    queue.push({
      title: opts.title || (opts.tone === 'primary' ? 'تأیید عملیات' : opts.tone === 'warning' ? 'تأیید جایگزینی' : 'تأیید اقدام'),
      message: opts.message || 'آیا از انجام این عملیات مطمئن هستید؟',
      confirmLabel: opts.confirmLabel || (opts.tone === 'primary' ? 'تأیید' : opts.tone === 'warning' ? 'بله، جایگزین شود' : 'تأیید و ادامه'),
      cancelLabel: opts.cancelLabel || 'انصراف',
      tone: opts.tone || 'danger',
      resolve,
    })
    notify()
  })
}

function settleCurrent(answer) {
  const item = queue.shift()
  notify()
  if (item) item.resolve(answer)
}

const TONE_META = {
  danger: {
    icon: ShieldAlert,
    iconWrap: 'bg-rose-500/12 text-rose-700 dark:text-rose-300',
    btn: 'bg-rose-600 hover:bg-rose-700 text-white',
  },
  warning: {
    icon: AlertTriangle,
    iconWrap: 'bg-amber-500/14 text-amber-800 dark:text-amber-300',
    btn: 'bg-amber-600 hover:bg-amber-700 text-white',
  },
  primary: {
    icon: Info,
    iconWrap: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
    btn: 'bg-emerald-700 hover:bg-emerald-800 text-white',
  },
}

export function ConfirmDialogHost() {
  const [req, setReq] = useState(() => queue[0] ?? null)
  const cancelRef = useRef(null)
  const confirmRef = useRef(null)
  const titleId = useId()
  const descId = useId()

  useEffect(() => {
    activeListener = setReq
    notify()
    return () => {
      activeListener = null
      while (queue.length) {
        const pending = queue.shift()
        pending.resolve(false)
      }
    }
  }, [])

  useEffect(() => {
    if (!req) return undefined
    const target = req.tone === 'primary' ? confirmRef.current : cancelRef.current
    target?.focus?.()
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        settleCurrent(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [req])

  if (!req) return null
  const tone = TONE_META[req.tone] || TONE_META.danger
  const Icon = tone.icon

  return (
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center p-4 bg-black/50"
      dir="rtl"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) settleCurrent(false)
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className="w-full max-w-md rounded-2xl border border-[var(--sr-border-subtle)] bg-[var(--sr-bg-surface)] text-[var(--sr-text-primary)] shadow-2xl p-5 space-y-4"
      >
        <div className="flex items-start gap-3">
          <div className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center ${tone.iconWrap}`} aria-hidden="true">
            <Icon size={20} />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <h2 id={titleId} className="text-base font-extrabold text-[var(--sr-text-primary)]">
              {req.title}
            </h2>
            <p id={descId} className="text-sm leading-relaxed text-[var(--sr-text-secondary)] whitespace-pre-line">
              {req.message}
            </p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--sr-border-subtle)]">
          <button
            ref={cancelRef}
            type="button"
            onClick={() => settleCurrent(false)}
            className="sr-focus-ring px-4 py-2 rounded-xl text-xs font-bold border border-[var(--sr-border-subtle)] text-[var(--sr-text-primary)] hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            {req.cancelLabel}
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={() => settleCurrent(true)}
            className={`sr-focus-ring px-4 py-2 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${tone.btn}`}
          >
            {req.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
