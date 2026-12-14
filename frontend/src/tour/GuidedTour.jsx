import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, Compass, Sparkles, X } from 'lucide-react'
import { useAppearance } from '../AppearanceContext'
import { fa } from '../format'

const MASK_PAD = 8

function isElementVisible(el) {
  if (!el) return false
  const rect = el.getBoundingClientRect()
  if (rect.width <= 0 && rect.height <= 0) return false
  const style = window.getComputedStyle(el)
  return style.display !== 'none' && style.visibility !== 'hidden'
}

function computePopoverCoords(targetRect, cardWidth, cardHeight, preferred = 'bottom') {
  const vw = window.innerWidth || 1280
  const vh = window.innerHeight || 800
  const gap = 16
  const margin = 12

  if (!targetRect) {
    return {
      top: Math.max(margin, Math.round((vh - cardHeight) / 2)),
      left: Math.max(margin, Math.round((vw - cardWidth) / 2)),
    }
  }

  const spaceBottom = vh - (targetRect.bottom + gap)
  const spaceTop = targetRect.top - gap
  const spaceLeft = targetRect.left - gap
  const spaceRight = vw - (targetRect.right + gap)

  let placement = preferred
  if (placement === 'bottom' && spaceBottom < cardHeight && spaceTop >= cardHeight) {
    placement = 'top'
  } else if (placement === 'top' && spaceTop < cardHeight && spaceBottom >= cardHeight) {
    placement = 'bottom'
  } else if (placement === 'left' && spaceLeft < cardWidth && spaceRight >= cardWidth) {
    placement = 'right'
  } else if (placement === 'right' && spaceRight < cardWidth && spaceLeft >= cardWidth) {
    placement = 'left'
  }

  let top
  let left

  if (placement === 'left') {
    left = targetRect.left - cardWidth - gap
    top = targetRect.top + targetRect.height / 2 - cardHeight / 2
  } else if (placement === 'right') {
    left = targetRect.right + gap
    top = targetRect.top + targetRect.height / 2 - cardHeight / 2
  } else if (placement === 'top') {
    top = targetRect.top - cardHeight - gap
    left = targetRect.left + targetRect.width / 2 - cardWidth / 2
  } else {
    top = targetRect.bottom + gap
    left = targetRect.left + targetRect.width / 2 - cardWidth / 2
  }

  // Clamp strictly within viewport bounds
  left = Math.max(margin, Math.min(left, vw - cardWidth - margin))
  top = Math.max(margin, Math.min(top, vh - cardHeight - margin))

  return { top: Math.round(top), left: Math.round(left) }
}

/**
 * Zero-dependency RTL Spotlight Guided Tour Engine (SVG Mask + Smart Viewport Clamping).
 */
export default function GuidedTour({
  open,
  tourTitle = 'تور راهنمای سامانه',
  steps = [],
  initialStep = 0,
  onStepChange,
  onComplete,
  onSkip,
}) {
  const { isDark } = useAppearance()
  const maskId = useId().replace(/:/g, '_')
  const [stepIdx, setStepIdx] = useState(initialStep)
  const [targetRect, setTargetRect] = useState(null)
  const [vp, setVp] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  }))
  const nextBtnRef = useRef(null)
  const cardRef = useRef(null)
  const [cardDims, setCardDims] = useState({ w: 360, h: 210 })

  // Filter to steps that either exist in DOM or permit centered fallback
  const activeSteps = useMemo(() => {
    if (!open) return []
    return steps.filter((s) => {
      if (s.allowCenteredFallback) return true
      if (s.expandSidebar) return Boolean(document.querySelector(s.selector))
      return isElementVisible(document.querySelector(s.selector))
    })
  }, [open, steps])

  const safeIdx = Math.min(stepIdx, Math.max(0, activeSteps.length - 1))
  const currentStep = activeSteps[safeIdx] || null

  useEffect(() => {
    if (!open) return undefined
    setStepIdx(initialStep)
    return undefined
  }, [open, initialStep])

  // Notify RailSidebar to expand when highlighting sidebar items
  useEffect(() => {
    if (!open || !currentStep) {
      window.dispatchEvent(new CustomEvent('sr-tour-sidebar', { detail: { expand: false } }))
      return undefined
    }
    window.dispatchEvent(new CustomEvent('sr-tour-sidebar', { detail: { expand: Boolean(currentStep.expandSidebar) } }))
    return () => {
      window.dispatchEvent(new CustomEvent('sr-tour-sidebar', { detail: { expand: false } }))
    }
  }, [open, currentStep])

  const measureTarget = useCallback(() => {
    if (!open || !currentStep) {
      setTargetRect(null)
      return
    }
    setVp({
      w: window.innerWidth || 1280,
      h: window.innerHeight || 800,
    })
    const el = currentStep.selector ? document.querySelector(currentStep.selector) : null
    if (el && isElementVisible(el)) {
      const r = el.getBoundingClientRect()
      setTargetRect({
        top: r.top,
        left: r.left,
        right: r.right,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
      })
    } else {
      setTargetRect(null)
    }
    if (cardRef.current) {
      const cr = cardRef.current.getBoundingClientRect()
      if (cr.width > 0 && cr.height > 0) {
        setCardDims({ w: cr.width, h: cr.height })
      }
    }
  }, [open, currentStep])

  useEffect(() => {
    if (!open || !currentStep) return undefined
    const el = currentStep.selector ? document.querySelector(currentStep.selector) : null
    if (el && typeof el.scrollIntoView === 'function') {
      try {
        el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      } catch {
        // jsdom fallback
      }
    }
    const timer = setTimeout(measureTarget, currentStep.expandSidebar ? 240 : 40)
    window.addEventListener('resize', measureTarget)
    window.addEventListener('scroll', measureTarget, true)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('resize', measureTarget)
      window.removeEventListener('scroll', measureTarget, true)
    }
  }, [open, currentStep, measureTarget])

  useEffect(() => {
    if (open && nextBtnRef.current) {
      const t = setTimeout(() => nextBtnRef.current?.focus(), 60)
      return () => clearTimeout(t)
    }
    return undefined
  }, [open, safeIdx])

  const handleNext = useCallback(() => {
    if (safeIdx + 1 >= activeSteps.length) {
      onComplete?.(safeIdx)
    } else {
      const next = safeIdx + 1
      setStepIdx(next)
      onStepChange?.(next)
    }
  }, [safeIdx, activeSteps.length, onComplete, onStepChange])

  const handlePrev = useCallback(() => {
    if (safeIdx > 0) {
      const prev = safeIdx - 1
      setStepIdx(prev)
      onStepChange?.(prev)
    }
  }, [safeIdx, onStepChange])

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onSkip?.(safeIdx)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        handleNext()
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        handlePrev()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, safeIdx, onSkip, handleNext, handlePrev])

  if (!open || !currentStep || activeSteps.length === 0) return null

  const cardWidth = Math.min(368, Math.max(280, vp.w - 24))
  const pos = computePopoverCoords(targetRect, cardWidth, cardDims.h || 220, currentStep.placement || 'bottom')
  const isLast = safeIdx === activeSteps.length - 1

  const holeX = targetRect ? Math.max(0, targetRect.left - MASK_PAD) : 0
  const holeY = targetRect ? Math.max(0, targetRect.top - MASK_PAD) : 0
  const holeW = targetRect ? targetRect.width + MASK_PAD * 2 : 0
  const holeH = targetRect ? targetRect.height + MASK_PAD * 2 : 0

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tourTitle}
      dir="rtl"
      data-guided-tour
      className="fixed inset-0 z-[130]"
    >
      {/* Backdrop SVG Spotlight Mask */}
      <svg
        aria-hidden="true"
        className="fixed inset-0 w-full h-full pointer-events-auto"
        onClick={() => onSkip?.(safeIdx)}
      >
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {targetRect && (
              <rect
                x={holeX}
                y={holeY}
                width={holeW}
                height={holeH}
                rx="16"
                ry="16"
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill={isDark ? 'rgba(4, 6, 10, 0.72)' : 'rgba(15, 23, 42, 0.56)'}
          mask={`url(#${maskId})`}
        />
      </svg>

      {/* Highlight Ring around Spotlighted Target */}
      {targetRect && (
        <div
          aria-hidden="true"
          className="fixed pointer-events-none rounded-2xl border-2 border-emerald-400 shadow-[0_0_0_4px_rgba(16,185,129,0.22)] transition-[top,left,width,height] duration-200 ease-[var(--ease-out)]"
          style={{
            top: `${holeY}px`,
            left: `${holeX}px`,
            width: `${holeW}px`,
            height: `${holeH}px`,
          }}
        />
      )}

      {/* Floating Tour Card (Liquid Glass Functional Layer) */}
      <div
        ref={cardRef}
        onClick={(e) => e.stopPropagation()}
        style={{
          top: `${pos.top}px`,
          left: `${pos.left}px`,
          width: `${cardWidth}px`,
        }}
        className="fixed z-[131] sr-liquid-glass-heavy sr-popover-enter rounded-3xl p-4 sm:p-5 space-y-3.5 shadow-[0_24px_70px_rgba(0,0,0,0.48)]"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-emerald-600/20 border border-emerald-500/35 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <Compass size={16} />
            </span>
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 truncate">
                {tourTitle} · گام {fa(safeIdx + 1)} از {fa(activeSteps.length)}
              </div>
              <h2 className="text-sm font-black text-[var(--sr-text-primary)] leading-snug mt-0.5">
                {currentStep.title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSkip?.(safeIdx)}
            aria-label="بستن تور آموزشی"
            title="بستن (Esc)"
            className={`sr-focus-ring min-w-[34px] min-h-[34px] rounded-xl flex items-center justify-center shrink-0 cursor-pointer ${
              isDark ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-black/5 text-slate-600'
            }`}
          >
            <X size={15} />
          </button>
        </div>

        {/* Body */}
        <p className="text-xs sm:text-[13px] leading-relaxed text-[var(--sr-text-secondary)]">
          {currentStep.body}
        </p>

        {/* Step Indicator Dots */}
        <div className="flex items-center gap-1.5 pt-0.5" aria-hidden="true">
          {activeSteps.map((s, idx) => (
            <span
              key={s.id}
              className={`h-1.5 rounded-full transition-[width,background-color] duration-200 ${
                idx === safeIdx
                  ? 'w-5 bg-emerald-600 dark:bg-emerald-400'
                  : idx < safeIdx
                  ? 'w-2 bg-emerald-500/50'
                  : isDark
                  ? 'w-2 bg-white/15'
                  : 'w-2 bg-slate-300'
              }`}
            />
          ))}
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--sr-border-subtle)]">
          <button
            type="button"
            onClick={() => onSkip?.(safeIdx)}
            className={`sr-focus-ring text-xs font-semibold px-2.5 py-1.5 rounded-xl cursor-pointer ${
              isDark ? 'text-slate-400 hover:text-slate-200 hover:bg-white/5' : 'text-slate-600 hover:text-slate-900 hover:bg-black/5'
            }`}
          >
            رد شدن
          </button>

          <div className="flex items-center gap-1.5">
            {safeIdx > 0 && (
              <button
                type="button"
                onClick={handlePrev}
                className={`sr-pressable sr-focus-ring inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                  isDark
                    ? 'bg-white/[0.06] hover:bg-white/12 border-white/12 text-slate-200'
                    : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
                }`}
              >
                <ArrowRight size={13} />
                <span>قبلی</span>
              </button>
            )}
            <button
              ref={nextBtnRef}
              type="button"
              onClick={handleNext}
              className="sr-pressable sr-focus-ring inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm cursor-pointer"
            >
              {isLast ? (
                <>
                  <Check size={13} />
                  <span>پایان تور</span>
                </>
              ) : (
                <>
                  <span>بعدی</span>
                  <ArrowLeft size={13} />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

/**
 * Compact What's New Modal displaying latest platform highlights.
 */
export function WhatsNewModal({ open, items = [], onClose, onStartWelcome }) {
  const { isDark } = useAppearance()

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="تازه‌های نسخه سامانه"
      dir="rtl"
      onClick={onClose}
      className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/55"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="sr-liquid-glass-heavy sr-popover-enter w-full max-w-lg rounded-3xl p-5 sm:p-6 space-y-4 shadow-[0_24px_70px_rgba(0,0,0,0.48)]"
      >
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--sr-border-subtle)]">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-2xl bg-emerald-600/20 border border-emerald-500/35 text-emerald-600 dark:text-emerald-300 flex items-center justify-center">
              <Sparkles size={17} />
            </span>
            <div>
              <h2 className="text-sm sm:text-base font-black text-[var(--sr-text-primary)]">تازه‌های سامانه نبض فروش</h2>
              <p className="text-xs text-[var(--sr-text-secondary)]">خلاصه قابلیت‌های جدید اضافه شده برای سرعت تصمیم‌گیری</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن تازه‌ها"
            className={`sr-focus-ring min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center cursor-pointer ${
              isDark ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-black/5 text-slate-600'
            }`}
          >
            <X size={16} />
          </button>
        </div>

        <div className="space-y-2.5">
          {items.map((item) => (
            <div
              key={item.id}
              className={`rounded-2xl p-3.5 border ${
                isDark ? 'bg-[var(--sr-bg-surface)] border-white/[0.08]' : 'bg-white border-slate-200/90'
              }`}
            >
              <div className="flex items-center gap-2 mb-1">
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                  {item.badge}
                </span>
                <h3 className="text-xs sm:text-sm font-bold text-[var(--sr-text-primary)]">{item.title}</h3>
              </div>
              <p className="text-xs leading-relaxed text-[var(--sr-text-secondary)]">{item.desc}</p>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--sr-border-subtle)]">
          {onStartWelcome && (
            <button
              type="button"
              onClick={() => {
                onClose?.()
                onStartWelcome()
              }}
              className={`sr-pressable sr-focus-ring px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                isDark
                  ? 'bg-white/[0.06] hover:bg-white/12 border-white/12 text-slate-200'
                  : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-800'
              }`}
            >
              اجرای تور کلی سامانه
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="sr-pressable sr-focus-ring px-4 py-2 rounded-xl text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer"
          >
            متوجه شدم
          </button>
        </div>
      </div>
    </div>
  )
}
