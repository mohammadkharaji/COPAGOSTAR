import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Maximize2, Minimize2, X } from 'lucide-react'
import { useAppearance } from '../AppearanceContext'

const FocusLensContext = createContext({
  isFocused: false,
  close: () => {},
})

export function useCardFocusLens() {
  return useContext(FocusLensContext)
}

export function FocusLensTrigger({
  expanded = false,
  onClick,
  title = 'بزرگ‌نمایی تمام‌صفحه',
  className = '',
}) {
  const { isDark } = useAppearance()
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onClick?.()
      }}
      title={title}
      aria-label={title}
      aria-expanded={expanded}
      className={`sr-focus-ring inline-flex items-center justify-center w-8 h-8 rounded-xl border transition-colors ${
        isDark
          ? 'border-white/10 bg-white/[0.04] text-slate-300 hover:text-white hover:bg-white/[0.1]'
          : 'border-slate-200 bg-white/80 text-slate-600 hover:text-slate-900 hover:bg-slate-100'
      } ${className}`}
    >
      {expanded ? <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" /> : <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />}
    </button>
  )
}

export function FocusLensModal({
  open,
  onClose,
  title,
  subtitle,
  badge,
  headerActions,
  children,
}) {
  const { isDark } = useAppearance()

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose?.()
      }
    }
    window.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [open, onClose])

  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <FocusLensContext.Provider value={{ isFocused: true, close: onClose }}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title ? `نمای تمام‌صفحه: ${title}` : 'نمای تمام‌صفحه'}
        dir="rtl"
        className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-6 bg-black/60"
        onClick={onClose}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className={`sr-liquid-glass-heavy sr-popover-enter w-full max-w-[1440px] max-h-[92dvh] rounded-3xl flex flex-col overflow-hidden border shadow-2xl ${
            isDark ? 'border-white/15 text-slate-100' : 'border-slate-200/90 text-slate-900'
          }`}
        >
          <div
            className={`flex items-center justify-between gap-3 px-5 py-4 border-b shrink-0 flex-wrap ${
              isDark ? 'border-white/10' : 'border-slate-200/80'
            }`}
          >
            <div className="min-w-0">
              {title && (
                <h2 className={`text-base sm:text-lg font-extrabold truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {title}
                </h2>
              )}
              {subtitle && (
                <p className={`text-xs mt-0.5 truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {subtitle}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {badge && (
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                    isDark
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
                      : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  }`}
                >
                  {badge}
                </span>
              )}
              {headerActions}
              <button
                type="button"
                onClick={onClose}
                aria-label="بستن نمای تمام‌صفحه"
                className={`sr-focus-ring inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                  isDark
                    ? 'border-white/15 bg-white/[0.06] text-slate-200 hover:bg-white/[0.12]'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                <X className="w-4 h-4" aria-hidden="true" />
                <span>بستن</span>
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
            {children}
          </div>
        </div>
      </div>
    </FocusLensContext.Provider>,
    document.body,
  )
}

export function useFocusLensState() {
  const [open, setOpen] = useState(false)
  const toggle = useCallback(() => setOpen((v) => !v), [])
  const close = useCallback(() => setOpen(false), [])
  return { open, setOpen, toggle, close }
}
