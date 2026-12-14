import { useEffect, useRef, useState } from 'react'
import { BookOpen, Compass, HelpCircle, RotateCcw, Sparkles } from 'lucide-react'
import { useAppearance } from '../AppearanceContext'
import { PAGE_KB_MAP, PAGE_TOURS } from './tourSteps'

/**
 * Layer 3 Help Menu Trigger (`?`) in Header / Focused Bar.
 * Offers: Welcome Tour, Current Page Mini-Tour, What's New, Direct KB Article link, and Reset All Tips.
 */
export default function HelpMenuButton({
  page,
  canOpenKb = true,
  onStartWelcome,
  onStartPageTour,
  onOpenWhatsNew,
  onOpenKbArticle,
  onResetAllTours,
  compact = true,
}) {
  const { isDark } = useAppearance()
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)

  const pageTour = PAGE_TOURS[page] || null
  const kbEntry = PAGE_KB_MAP[page] || PAGE_KB_MAP.overview

  useEffect(() => {
    if (!open) return undefined
    const onOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    const onEsc = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onOutside)
    document.addEventListener('keydown', onEsc)
    return () => {
      document.removeEventListener('mousedown', onOutside)
      document.removeEventListener('keydown', onEsc)
    }
  }, [open])

  return (
    <div className="relative inline-flex items-center" ref={containerRef} data-tour="help-trigger">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          setOpen((v) => !v)
        }}
        aria-label="راهنما و تور آموزشی"
        aria-expanded={open}
        aria-haspopup="menu"
        title="راهنما، تور آموزشی و پایگاه دانش"
        className={`sr-pressable sr-focus-ring inline-flex items-center justify-center gap-1.5 min-w-[34px] min-h-[34px] rounded-full text-xs font-bold cursor-pointer border ${
          compact ? 'px-2.5' : 'px-3'
        } ${
          open
            ? 'bg-emerald-700 text-white border-emerald-700'
            : isDark
            ? 'bg-white/[0.06] hover:bg-white/12 border-white/12 text-slate-200'
            : 'bg-slate-100 hover:bg-slate-200/80 border-slate-200 text-slate-700'
        }`}
      >
        <HelpCircle size={14} />
        {!compact && <span>راهنما</span>}
      </button>

      {open && (
        <div
          role="menu"
          aria-label="منوی راهنما و تور آموزشی"
          data-help-menu
          style={{ transformOrigin: 'top right' }}
          onClick={(e) => e.stopPropagation()}
          className="sr-liquid-glass-heavy sr-popover-enter absolute right-0 sm:right-auto sm:left-0 top-full mt-2 z-50 w-[min(18rem,calc(100vw-2rem))] sm:w-72 rounded-2xl p-2 space-y-1 text-right"
        >
          <div className="px-2.5 py-1.5 text-[11px] font-bold text-[var(--sr-text-secondary)]">
            راهنما و آموزش تعاملی
          </div>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false)
              onStartWelcome?.()
            }}
            className={`sr-focus-ring w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              isDark ? 'hover:bg-white/10 text-slate-100' : 'hover:bg-slate-100 text-slate-800'
            }`}
          >
            <span className="flex items-center gap-2">
              <Compass size={14} className="text-emerald-600 dark:text-emerald-400" />
              <span>تور کلی سامانه (خوش‌آمدگویی)</span>
            </span>
          </button>

          {pageTour && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false)
                onStartPageTour?.(page)
              }}
              className={`sr-focus-ring w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                isDark ? 'hover:bg-white/10 text-slate-100' : 'hover:bg-slate-100 text-slate-800'
              }`}
            >
              <span className="flex items-center gap-2">
                <Sparkles size={14} className="text-sky-600 dark:text-sky-400" />
                <span>{pageTour.title}</span>
              </span>
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${isDark ? 'bg-sky-500/20 text-sky-300' : 'bg-sky-100 text-sky-800'}`}>
                تعاملی
              </span>
            </button>
          )}

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false)
              onOpenWhatsNew?.()
            }}
            className={`sr-focus-ring w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              isDark ? 'hover:bg-white/10 text-slate-100' : 'hover:bg-slate-100 text-slate-800'
            }`}
          >
            <span className="flex items-center gap-2">
              <Sparkles size={14} className="text-amber-600 dark:text-amber-400" />
              <span>تازه‌های نسخه</span>
            </span>
          </button>

          {canOpenKb && kbEntry && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false)
                onOpenKbArticle?.(kbEntry.slug)
              }}
              className={`sr-focus-ring w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer border-t pt-2.5 mt-1 ${
                isDark ? 'border-white/10 hover:bg-white/10 text-slate-100' : 'border-slate-200/80 hover:bg-slate-100 text-slate-800'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <BookOpen size={14} className="text-cyan-600 dark:text-cyan-400 shrink-0" />
                <span className="truncate">{kbEntry.title}</span>
              </span>
              <span className="text-[10px] text-[var(--sr-text-secondary)] shrink-0">پایگاه دانش</span>
            </button>
          )}

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false)
              onResetAllTours?.()
            }}
            className={`sr-focus-ring w-full flex items-center gap-2 px-3 py-2 rounded-xl text-[11px] font-semibold cursor-pointer ${
              isDark ? 'text-slate-400 hover:bg-white/5 hover:text-slate-200' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <RotateCcw size={13} />
            <span>بازنشانی تمام راهنماهای دیده‌شده</span>
          </button>
        </div>
      )}
    </div>
  )
}
