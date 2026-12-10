import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from './lib/motionShim'
import { Check, Monitor, Moon, Settings, Sun } from 'lucide-react'
import { useAppearance } from './AppearanceContext'

const APPEARANCE_OPTIONS = [
  {
    id: 'light',
    label: 'روشن (Apple Light)',
    description: 'پس‌زمینه روشن با لایه شیشه‌ای',
    icon: Sun,
    tone: 'text-amber-600 dark:text-amber-400 bg-amber-500/12',
  },
  {
    id: 'dark',
    label: 'تیره (Dark Glass)',
    description: 'سطوح تیره با کنتراست استاندارد',
    icon: Moon,
    tone: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/12',
  },
  {
    id: 'system',
    label: 'خودکار (هماهنگ با سیستم)',
    description: 'تغییر خودکار بر اساس تنظیمات دستگاه',
    icon: Monitor,
    tone: 'text-sky-600 dark:text-sky-400 bg-sky-500/12',
  },
]

const POPOVER_EASE = [0.23, 1, 0.32, 1]

export default function AppearanceSwitcher({ compact = false }) {
  const { mode, setMode, isDark } = useAppearance()
  const [open, setOpen] = useState(false)
  const [coords, setCoords] = useState(null)
  const [transformOrigin, setTransformOrigin] = useState('bottom right')
  const containerRef = useRef(null)
  const popoverRef = useRef(null)

  const updateCoords = () => {
    if (!containerRef.current) return
    const rect = containerRef.current.getBoundingClientRect()

    if (compact) {
      const width = 280
      if (rect.top < 240) {
        const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12))
        setTransformOrigin('top left')
        setCoords({
          position: 'fixed',
          top: `${rect.bottom + 10}px`,
          left: `${left}px`,
          width: `${width}px`,
          zIndex: 99999,
        })
      } else {
        const right = Math.min(window.innerWidth - width - 12, Math.max(12, window.innerWidth - rect.left + 12))
        const bottom = Math.max(16, window.innerHeight - rect.bottom)
        setTransformOrigin('bottom right')
        setCoords({
          position: 'fixed',
          bottom: `${bottom}px`,
          right: `${right}px`,
          width: `${width}px`,
          zIndex: 99999,
        })
      }
    } else {
      const footerEl = containerRef.current.closest('.exec-sidebar-bottom, .exec-profile')
      const anchor = footerEl ? footerEl.getBoundingClientRect() : rect
      const rightEdge = window.innerWidth - anchor.right
      const width = Math.min(280, Math.max(245, anchor.width))
      const bottom = Math.max(16, window.innerHeight - anchor.top + 8)
      setTransformOrigin('bottom right')
      setCoords({
        position: 'fixed',
        bottom: `${bottom}px`,
        right: `${Math.max(12, rightEdge)}px`,
        width: `${width}px`,
        zIndex: 99999,
      })
    }
  }

  useEffect(() => {
    if (!open) return
    updateCoords()
    window.addEventListener('resize', updateCoords)
    window.addEventListener('scroll', updateCoords, true)
    return () => {
      window.removeEventListener('resize', updateCoords)
      window.removeEventListener('scroll', updateCoords, true)
    }
  }, [open, compact])

  useEffect(() => {
    if (!open) return
    const handleClick = (e) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target) &&
        (!popoverRef.current || !popoverRef.current.contains(e.target))
      ) {
        setOpen(false)
      }
    }
    const handleKey = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleClick)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleClick)
      document.removeEventListener('keydown', handleKey)
    }
  }, [open])

  const popoverContent = (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={popoverRef}
          dir="rtl"
          role="menu"
          aria-label="انتخاب پوسته و ظاهر"
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          transition={{ duration: 0.18, ease: POPOVER_EASE }}
          style={{
            ...(coords || { position: 'fixed', bottom: '5rem', right: '1rem', width: '280px', zIndex: 99999 }),
            transformOrigin,
          }}
          className="sr-liquid-glass-heavy rounded-2xl p-2 select-none"
        >
          <div className="px-2.5 py-2 mb-1 border-b border-black/[0.06] dark:border-white/10 flex items-center justify-between">
            <span className="text-xs font-bold">ظاهر سامانه</span>
            <span className="text-xs text-[var(--sr-text-secondary)]">Liquid Glass</span>
          </div>

          <div className="space-y-1">
            {APPEARANCE_OPTIONS.map((opt) => {
              const active = mode === opt.id
              const Icon = opt.icon
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  onClick={() => {
                    setMode(opt.id)
                    setOpen(false)
                  }}
                  className={`sr-pressable w-full min-h-[44px] text-right p-2 rounded-xl flex items-center gap-2.5 select-none ${
                    active
                      ? isDark
                        ? 'bg-white/10 border border-white/12'
                        : 'bg-black/[0.05] border border-black/[0.06]'
                      : isDark
                      ? 'hover:bg-white/[0.06] border border-transparent'
                      : 'hover:bg-black/[0.03] border border-transparent'
                  }`}
                >
                  <span
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${opt.tone}`}
                    aria-hidden="true"
                  >
                    <Icon size={16} />
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-bold leading-snug truncate">
                      {opt.label}
                    </div>
                    <div className="text-xs text-[var(--sr-text-secondary)] leading-snug truncate mt-0.5">
                      {opt.description}
                    </div>
                  </div>
                  {active && (
                    <span className="w-5 h-5 rounded-full bg-[var(--sr-accent)] text-white flex items-center justify-center shrink-0">
                      <Check size={12} strokeWidth={3} />
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )

  return (
    <div className={compact ? 'relative inline-block shrink-0' : 'relative flex shrink-0'} ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          setOpen((v) => {
            const next = !v
            if (next) updateCoords()
            return next
          })
        }}
        className={`sr-pressable rounded-xl flex items-center justify-center select-none ${
          compact
            ? 'w-11 h-11 sm:w-9 sm:h-9 mx-auto'
            : 'w-9 h-9'
        } ${
          open
            ? 'bg-[var(--sr-accent)] text-white shadow-[0_4px_12px_rgba(0,113,227,0.3)]'
            : isDark
            ? 'text-[var(--sr-text-secondary)] hover:text-[var(--sr-text-primary)] hover:bg-white/10'
            : 'text-[var(--sr-text-secondary)] hover:text-[var(--sr-text-primary)] hover:bg-black/[0.05]'
        }`}
        aria-label="تنظیمات ظاهر"
        title="تنظیمات ظاهر"
        aria-expanded={open}
        aria-haspopup="true"
      >
        <Settings
          size={compact ? 17 : 16}
          className={`transition-transform duration-200 ease-out ${open ? 'rotate-45' : ''}`}
        />
      </button>

      {typeof document !== 'undefined' && createPortal(popoverContent, document.body)}
    </div>
  )
}
