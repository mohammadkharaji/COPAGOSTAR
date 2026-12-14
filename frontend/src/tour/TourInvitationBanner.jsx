import { Compass, Sparkles, X } from 'lucide-react'
import { useAppearance } from '../AppearanceContext'

/**
 * Non-blocking Layer 1 Welcome Invitation & Layer 2 Contextual Page Micro-Tip Pill.
 * Never locks or hijacks the dashboard on initial load (Apple HIG Onboarding compliance).
 */
export default function TourInvitationBanner({
  showWelcomeInvite,
  pageTour,
  showPageMicroTip,
  onStartWelcome,
  onDismissWelcome,
  onStartPageTour,
  onDismissPageMicroTip,
}) {
  const { isDark } = useAppearance()

  if (!showWelcomeInvite && !(showPageMicroTip && pageTour)) return null

  if (showWelcomeInvite) {
    return (
      <aside
        aria-label="دعوت به تور آشنایی با سامانه"
        dir="rtl"
        data-tour-welcome-invite
        className="sr-liquid-glass-heavy sr-popover-enter fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-6 start-3 end-[4.5rem] sm:end-auto lg:start-20 z-[35] max-w-[calc(100vw-5.75rem)] sm:max-w-sm rounded-3xl p-4 shadow-[0_16px_44px_rgba(0,0,0,0.32)]"
      >
        <div className="flex items-start gap-3">
          <span className="w-9 h-9 rounded-2xl bg-emerald-600/20 border border-emerald-500/35 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0">
            <Compass size={18} />
          </span>
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-xs sm:text-sm font-black text-[var(--sr-text-primary)]">
                آشنایی سریع با نبض فروش
              </h3>
              <button
                type="button"
                onClick={onDismissWelcome}
                aria-label="بستن دعوت به تور"
                className={`sr-focus-ring p-1 rounded-lg cursor-pointer ${
                  isDark ? 'text-slate-400 hover:bg-white/10' : 'text-slate-500 hover:bg-black/5'
                }`}
              >
                <X size={14} />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-[var(--sr-text-secondary)]">
              در ۶۰ ثانیه با بخش‌های اصلی متناسب با نقش خود آشنا شوید.
            </p>
            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={onStartWelcome}
                className="sr-pressable sr-focus-ring px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer"
              >
                شروع تور
              </button>
              <button
                type="button"
                onClick={onDismissWelcome}
                className={`sr-focus-ring px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                  isDark ? 'text-slate-300 hover:bg-white/10' : 'text-slate-700 hover:bg-black/5'
                }`}
              >
                فعلاً نه
              </button>
            </div>
          </div>
        </div>
      </aside>
    )
  }

  return (
    <aside
      aria-label="نکته آموزشی این صفحه"
      dir="rtl"
      data-tour-microtip={pageTour.id}
      className="sr-liquid-glass-heavy sr-popover-enter fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom,0px))] lg:bottom-6 start-3 end-[4.5rem] sm:end-auto lg:start-20 z-[35] max-w-[calc(100vw-5.75rem)] sm:max-w-md rounded-full px-3 sm:px-3.5 py-1.5 sm:py-2 flex items-center gap-2 shadow-[0_12px_36px_rgba(0,0,0,0.26)]"
    >
      <Sparkles size={14} className="text-sky-600 dark:text-sky-400 shrink-0" />
      <span className="text-[11px] sm:text-xs font-bold text-[var(--sr-text-primary)] truncate min-w-0 flex-1">
        {pageTour.title}
      </span>
      <button
        type="button"
        onClick={() => onStartPageTour(pageTour.id)}
        className="sr-pressable sr-focus-ring px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer whitespace-nowrap shrink-0"
      >
        نمایش ({pageTour.steps.length} گام)
      </button>
      <button
        type="button"
        onClick={() => onDismissPageMicroTip(pageTour.id)}
        aria-label="بستن نکته این صفحه"
        className={`sr-focus-ring p-1 rounded-full cursor-pointer shrink-0 ${
          isDark ? 'text-slate-400 hover:bg-white/10' : 'text-slate-500 hover:bg-black/5'
        }`}
      >
        <X size={13} />
      </button>
    </aside>
  )
}
