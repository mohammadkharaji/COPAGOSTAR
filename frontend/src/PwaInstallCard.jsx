import { useState } from 'react'
import { CheckCircle2, Download, MonitorSmartphone, Share, Smartphone, X } from 'lucide-react'
import usePwaInstall from './usePwaInstall'

/**
 * Install card for the dashboard web app (PWA).
 * On Chromium the real install dialog is triggered; on iOS Safari only the manual steps apply.
 */
export default function PwaInstallCard({ glassCard = '', subCard = '', onDismiss }) {
  const { canInstall, installed, install } = usePwaInstall()
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  const isIos = typeof navigator !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent)
  const isAndroid = typeof navigator !== 'undefined' && /Android/.test(navigator.userAgent)

  const handleInstall = async () => {
    setBusy(true)
    try {
      const result = await install()
      if (result === 'accepted') setStatus('برنامه نصب شد؛ از صفحه اصلی گوشی بازش کنید.')
      else if (result === 'dismissed') setStatus('نصب لغو شد. هر زمان خواستید دوباره امتحان کنید.')
      else setStatus(isIos ? 'در Safari از دکمه اشتراک‌گذاری، «افزودن به صفحه اصلی» را بزنید.' : 'مرورگر شما پنجره نصب خودکار ندارد؛ از منوی مرورگر گزینه «نصب برنامه» را بزنید.')
    } finally {
      setBusy(false)
    }
  }

  if (installed) {
    return (
      <div className={`rounded-3xl p-4 ${glassCard}`} dir="rtl">
        <div className="flex items-center gap-2.5">
          <CheckCircle2 className="w-5 h-5 text-emerald-500" />
          <div>
            <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">داشبورد روی گوشی نصب شده است</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">از آیکون «نبض فروش» در صفحه اصلی، داشبورد کامل باز می‌شود.</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className={`rounded-3xl p-4 ${glassCard} space-y-3`} dir="rtl">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-emerald-700/15 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
            <MonitorSmartphone className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">نصب داشبورد کامل روی گوشی</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">بدون نوار آدرس، مثل یک برنامه واقعی باز می‌شود.</p>
          </div>
        </div>
        {onDismiss && (
          <button type="button" onClick={onDismiss} aria-label="بستن" className="sr-focus-ring p-1 rounded-lg text-slate-400 hover:bg-black/5 dark:hover:bg-white/5">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={handleInstall}
        disabled={busy}
        className="sr-focus-ring w-full py-3 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-900/20 disabled:opacity-60 active:scale-[0.99] transition-[background-color,border-color,color,transform,opacity] cursor-pointer"
      >
        <Download className="w-4 h-4" />
        <span>{canInstall ? 'نصب برنامه روی این گوشی' : 'راهنمای نصب'}</span>
      </button>

      {status && (
        <p role="status" className="text-xs text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2">
          {status}
        </p>
      )}

      <div className={`p-3 rounded-2xl ${subCard} text-xs text-slate-600 dark:text-slate-300 space-y-1.5`}>
        {isIos ? (
          <>
            <p className="flex items-center gap-1.5 font-bold"><Share className="w-3.5 h-3.5" /> آیفون (Safari)</p>
            <p>۱. دکمه اشتراک‌گذاری را بزنید. ۲. «Add to Home Screen» را انتخاب کنید. ۳. «افزودن» را تأیید کنید.</p>
          </>
        ) : (
          <>
            <p className="flex items-center gap-1.5 font-bold"><Smartphone className="w-3.5 h-3.5" /> {isAndroid ? 'اندروید (Chrome)' : 'مرورگر'}</p>
            <p>اگر پنجره نصب باز نشد، از منوی سه‌نقطه مرورگر گزینه «نصب برنامه / افزودن به صفحه اصلی» را بزنید.</p>
          </>
        )}
      </div>
    </div>
  )
}
