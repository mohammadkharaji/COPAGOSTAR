import { useState } from 'react'
import { Download, Smartphone, X } from 'lucide-react'
import usePwaInstall from '../usePwaInstall'
import { useAppearance } from '../AppearanceContext'

const DISMISS_KEY = 'sr_pwa_banner_dismissed_v1'

export default function PwaInstallBanner() {
  const { isDark } = useAppearance()
  const { canInstall, installed, install } = usePwaInstall()
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === '1'
    } catch {
      return false
    }
  })
  const [busy, setBusy] = useState(false)

  if (installed || dismissed || !canInstall) return null

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, '1')
    } catch {
      // ignore storage failures
    }
    setDismissed(true)
  }

  const handleInstall = async () => {
    setBusy(true)
    try {
      const outcome = await install()
      if (outcome === 'accepted') setDismissed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      role="region"
      aria-label="نصب اپلیکیشن داشبورد روی گوشی"
      data-pwa-install-banner
      dir="rtl"
      className={`mb-3 rounded-2xl border px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap ${
        isDark
          ? 'bg-[var(--sr-bg-surface)] border-emerald-500/25 text-slate-100'
          : 'bg-emerald-50/70 border-emerald-200 text-slate-900'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-8 h-8 rounded-xl bg-emerald-700/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
          <Smartphone className="w-4 h-4" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <div className="text-xs font-extrabold truncate">نصب نسخه موبایل داشبورد نبض فروش</div>
          <div className="text-[11px] text-[var(--sr-text-secondary)] truncate">
            دسترسی سریع از صفحه اصلی و مشاهده آخرین کارنامه در حالت آفلاین
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={handleInstall}
          disabled={busy}
          className="sr-focus-ring sr-pressable inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white disabled:opacity-60 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{busy ? 'در حال نصب…' : 'نصب روی گوشی'}</span>
        </button>
        <button
          type="button"
          onClick={dismiss}
          aria-label="بستن بنر نصب"
          className={`sr-focus-ring w-7 h-7 rounded-lg inline-flex items-center justify-center ${
            isDark ? 'text-slate-300 hover:bg-white/10' : 'text-slate-600 hover:bg-emerald-100'
          }`}
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
