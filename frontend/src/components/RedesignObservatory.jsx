import { useEffect, useId, useMemo, useState } from 'react'
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Flame,
  GitFork,
  Layers,
  Sparkles,
  Target,
  Undo2,
  Users,
  X,
} from 'lucide-react'
import { useAppearance } from '../AppearanceContext'
import { billions1, dayLabel, fa, fa1 } from '../format'

/* ==========================================================================
   1. LiquidEomGauge — Animated Liquid Capsule Gauge for EOM Forecast
   ========================================================================== */
export function LiquidEomGauge({ ratio = 0, label = '', sublabel = 'روز کاری', tone = 'emerald' }) {
  const { isDark } = useAppearance()
  const clipId = useId()
  const clamped = Math.min(1, Math.max(0, Number.isFinite(ratio) ? ratio : 0))
  const waterY = 100 - clamped * 100

  const palette =
    tone === 'violet'
      ? { top: '#A78BFA', bottom: '#7C3AED', ring: 'border-violet-500/35' }
      : tone === 'amber'
      ? { top: '#FBBF24', bottom: '#D97706', ring: 'border-amber-500/35' }
      : { top: '#34D399', bottom: '#059669', ring: 'border-emerald-500/35' }

  return (
    <div
      className={`relative w-24 h-24 sm:w-28 sm:h-28 shrink-0 rounded-full overflow-hidden border-2 flex items-center justify-center ${
        palette.ring
      } ${isDark ? 'bg-[#11151C]' : 'bg-slate-100'}`}
    >
      <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 100" aria-hidden="true">
        <defs>
          <clipPath id={clipId}>
            <circle cx="50" cy="50" r="48" />
          </clipPath>
          <linearGradient id={`${clipId}-grad`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={palette.top} stopOpacity="0.88" />
            <stop offset="100%" stopColor={palette.bottom} stopOpacity="0.95" />
          </linearGradient>
        </defs>
        <g clipPath={`url(#${clipId})`}>
          <g className="ag-liquid-wave" style={{ transform: `translateY(${waterY}px)` }}>
            <path
              d={`M 0 ${waterY} Q 25 ${waterY - 5} 50 ${waterY} T 100 ${waterY} T 150 ${waterY} T 200 ${waterY} L 200 120 L 0 120 Z`}
              fill={`url(#${clipId}-grad)`}
            />
          </g>
          {/* 100% laser reference hairline */}
          <line x1="12" y1="12" x2="88" y2="12" stroke="rgba(255,255,255,0.28)" strokeDasharray="3 3" strokeWidth="1" />
        </g>
      </svg>

      <div className="relative z-10 flex flex-col items-center justify-center text-center px-1">
        <span
          className={`text-xs sm:text-sm font-black tabular-nums ${
            clamped >= 0.45 ? 'text-white drop-shadow-xs' : 'text-[var(--sr-text-primary)]'
          }`}
        >
          {label}
        </span>
        <span
          className={`text-[11px] font-semibold ${
            clamped >= 0.45 ? 'text-white/90' : 'text-[var(--sr-text-secondary)]'
          }`}
        >
          {sublabel}
        </span>
      </div>
    </div>
  )
}

/* ==========================================================================
   2. ExecutiveStoryModal — 60-Second Executive Story Mode
   ========================================================================== */
export function ExecutiveStoryModal({
  open,
  onClose,
  core = 'kg',
  overview,
  pace,
  target,
  returnsTotal,
  onNavigate,
}) {
  const { isDark } = useAppearance()
  const [step, setStep] = useState(0)

  const slides = useMemo(() => {
    const coreName = core === 'ch' ? 'فروشگاه‌های زنجیره‌ای' : 'کوپا گستر (مویرگی)'
    const achieved = target?.summary?.achieved_pct != null ? `${fa1(target.summary.achieved_pct * 100)}٪` : '—'
    const projected = pace?.projected_net_rial != null ? `${billions1(pace.projected_net_rial)} میلیارد ریال` : '—'
    const retVal = returnsTotal?.rial != null ? `${billions1(returnsTotal.rial)} میلیارد ریال` : '—'
    const retPct = returnsTotal?.return_percent != null ? `${fa1(returnsTotal.return_percent * 100)}٪` : '—'

    return [
      {
        badge: `نبض فروش · ${coreName}`,
        title: 'فروش ناخالص و خالص دوره',
        value: overview?.sum_rial_vat != null ? `${billions1(overview.sum_rial_vat)} میلیارد ریال` : '—',
        desc: `فروش خالص پس از کسر پروموشن: ${overview?.net_rial != null ? `${billions1(overview.net_rial)} میلیارد ریال` : '—'} · ${fa(overview?.invoice_count ?? 0)} فاکتور صادرشده.`,
        icon: CircleDollarSign,
        accent: 'from-emerald-500 to-teal-400',
        page: 'monthly',
        cta: 'مشاهده روند ماهانه',
      },
      {
        badge: 'سرعت تحقق تارگت',
        title: 'پیش‌بینی پایان ماه و بودجه',
        value: achieved,
        desc: `برآورد پایان ماه با سرعت فعلی: ${projected} (${fa(pace?.elapsed_working_days ?? 0)} از ${fa(pace?.working_days ?? 0)} روز کاری).`,
        icon: Target,
        accent: 'from-amber-500 to-orange-400',
        page: 'target',
        cta: 'باز کردن کاکپیت تارگت',
      },
      {
        badge: 'پوشش و مشتریان فعال',
        title: 'نبض سبد خرید و شبکه مشتریان',
        value: `${fa(overview?.active_customers ?? overview?.customers ?? 0)} مشتری`,
        desc: `حجم خالص کالا: ${fa(Math.round(overview?.sum_qty_net ?? overview?.sum_qty ?? 0))} قلم کالا در سبد مشتریان فعال دوره.`,
        icon: Users,
        accent: 'from-sky-500 to-cyan-400',
        page: 'customer_metrics',
        cta: 'تحلیل شاخص مشتریان',
      },
      {
        badge: 'پایش نشت و مرجوعی',
        title: 'برگشتی حواله و سلامت توزیع',
        value: retVal,
        desc: `نرخ مرجوعی ثبت‌شده: ${retPct} · رصد کانون‌های برگشتی برای جلوگیری از افت فروش خالص.`,
        icon: Undo2,
        accent: 'from-rose-500 to-pink-400',
        page: 'returns',
        cta: 'رادار کانون‌های مرجوعی',
      },
      {
        badge: 'اقدام فوری مدیریتی',
        title: 'آماده تصمیم‌گیری هستید؟',
        value: 'نمای ۶۰ ثانیه‌ای کامل شد',
        desc: 'می‌توانید مستقیم به موجودی انبارها، نقشه شعب یا باشگاه فروش سر بزنید.',
        icon: Sparkles,
        accent: 'from-violet-500 to-indigo-400',
        page: 'inventory',
        cta: 'نمای ایزومتریک انبارها',
      },
    ]
  }, [core, overview, pace, target, returnsTotal])

  useEffect(() => {
    if (!open) return
    setStep(0)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
      else if (e.key === 'ArrowLeft') setStep((s) => Math.min(slides.length - 1, s + 1))
      else if (e.key === 'ArrowRight') setStep((s) => Math.max(0, s - 1))
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, slides.length, onClose])

  if (!open) return null
  const slide = slides[step] || slides[0]
  const Icon = slide.icon

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="مرور ۶۰ ثانیه‌ای نبض فروش"
      dir="rtl"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`sr-liquid-glass-heavy w-full max-w-lg rounded-3xl border p-5 sm:p-6 space-y-5 shadow-[0_32px_90px_rgba(0,0,0,0.6)] ${
          isDark ? 'border-white/15 text-slate-100' : 'border-slate-200 text-slate-900'
        }`}
      >
        {/* Story Progress Bars */}
        <div className="grid grid-cols-5 gap-1.5">
          {slides.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`اسلاید ${fa(i + 1)}`}
              onClick={() => setStep(i)}
              className="h-1.5 rounded-full overflow-hidden bg-white/15 cursor-pointer"
            >
              <div
                className={`h-full rounded-full transition-[width] duration-300 ${
                  i <= step ? 'w-full bg-emerald-400' : 'w-0'
                }`}
              />
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between">
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
            {slide.badge}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن مرور ۶۰ ثانیه‌ای"
            className="p-1.5 rounded-xl hover:bg-white/10 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="py-4 text-center space-y-3">
          <div className={`w-14 h-14 mx-auto rounded-2xl bg-gradient-to-tr ${slide.accent} text-white flex items-center justify-center shadow-lg`}>
            <Icon size={26} />
          </div>
          <div className={`text-xs font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{slide.title}</div>
          <div className="text-2xl sm:text-3xl font-black tabular-nums">{slide.value}</div>
          <p className={`text-xs sm:text-sm leading-relaxed max-w-md mx-auto ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
            {slide.desc}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              disabled={step === 0}
              aria-label="اسلاید قبلی"
              className="px-3 py-2 rounded-xl text-xs font-bold border border-white/15 disabled:opacity-35 cursor-pointer inline-flex items-center gap-1"
            >
              <ChevronRight size={14} />
              <span>قبلی</span>
            </button>
            <button
              type="button"
              onClick={() => (step < slides.length - 1 ? setStep(step + 1) : onClose?.())}
              aria-label={step < slides.length - 1 ? 'اسلاید بعدی' : 'پایان مرور'}
              className="px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer inline-flex items-center gap-1"
            >
              <span>{step < slides.length - 1 ? 'بعدی' : 'پایان'}</span>
              <ChevronLeft size={14} />
            </button>
          </div>

          {onNavigate && (
            <button
              type="button"
              onClick={() => {
                onNavigate(slide.page)
                onClose?.()
              }}
              className="px-3 py-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/15 cursor-pointer"
            >
              {slide.cta}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/* ==========================================================================
   3. TimeTravelCurtain — Interactive Month-over-Month Split Scrubber
   ========================================================================== */
export function TimeTravelCurtain({ prevLabel, currLabel, prevRial = 0, currRial = 0, prevQty = 0, currQty = 0 }) {
  const { isDark } = useAppearance()
  const [split, setSplit] = useState(50)

  const deltaRial = prevRial > 0 ? ((currRial - prevRial) / prevRial) * 100 : null

  return (
    <section
      aria-label="پرده مقایسه زمانی ماهانه"
      className={`rounded-2xl sm:rounded-3xl border p-4 sm:p-5 space-y-3 ${
        isDark ? 'bg-[var(--sr-bg-surface)] border-white/[0.06]' : 'bg-white border-slate-200/90 shadow-xs'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400">
            <Layers size={15} />
          </span>
          <div>
            <h3 className={`text-sm font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
              پرده سفر در زمان ({prevLabel} در برابر {currLabel})
            </h3>
            <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              اسلایدر شیشه‌ای را بکشید تا سهم و اختلاف دو ماه روی یک بوم دیده شود
            </p>
          </div>
        </div>
        {deltaRial != null && (
          <span
            className={`px-3 py-1 rounded-full text-xs font-black tabular-nums border ${
              deltaRial >= 0
                ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
            }`}
          >
            {deltaRial >= 0 ? '▲' : '▼'} {fa1(Math.abs(deltaRial))}٪ تغییر ریالی
          </span>
        )}
      </div>

      <div className="relative rounded-2xl border border-white/10 overflow-hidden h-28 select-none">
        {/* Base Layer: Current Month */}
        <div
          className={`absolute inset-0 p-4 flex items-center justify-between ${
            isDark ? 'bg-emerald-950/35' : 'bg-emerald-50'
          }`}
        >
          <div />
          <div className="text-left space-y-1">
            <span className="text-[11px] font-bold text-emerald-400 block">{currLabel} (جاری)</span>
            <div className="text-base sm:text-lg font-black tabular-nums">{billions1(currRial)} م.ر</div>
            <div className="text-xs tabular-nums opacity-80">{fa(Math.round(currQty))} کارتن</div>
          </div>
        </div>

        {/* Clipped Layer: Previous Month */}
        <div
          className={`absolute inset-0 p-4 flex items-center justify-between ${
            isDark ? 'bg-slate-800/90' : 'bg-slate-200/90'
          }`}
          style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
        >
          <div className="text-right space-y-1">
            <span className="text-[11px] font-bold text-sky-400 block">{prevLabel} (قبلی)</span>
            <div className="text-base sm:text-lg font-black tabular-nums">{billions1(prevRial)} م.ر</div>
            <div className="text-xs tabular-nums opacity-80">{fa(Math.round(prevQty))} کارتن</div>
          </div>
          <div />
        </div>

        {/* Glowing Divider Hairline */}
        <div
          aria-hidden="true"
          className="absolute top-0 bottom-0 w-0.5 bg-emerald-400 shadow-[0_0_12px_#10B981] pointer-events-none"
          style={{ right: `${split}%` }}
        />
      </div>

      <label className="flex items-center gap-3 text-xs">
        <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>مرز مقایسه:</span>
        <input
          type="range"
          aria-label="اسلایدر پرده سفر در زمان"
          min="15"
          max="85"
          value={split}
          onChange={(e) => setSplit(Number(e.target.value))}
          className="flex-1 accent-emerald-500 cursor-pointer"
        />
        <span className="tabular-nums font-bold text-emerald-400">{fa(split)}٪</span>
      </label>
    </section>
  )
}

/* ==========================================================================
   4. TemporalHeatPulseCalendar — 30-Day Jalali Sales Intensity Matrix
   ========================================================================== */
export function TemporalHeatPulseCalendar({ days = [] }) {
  const { isDark } = useAppearance()
  const [selected, setSelected] = useState(null)

  const recent = useMemo(() => [...days].slice(-30), [days])
  if (recent.length === 0) return null

  const maxSales = Math.max(...recent.map((d) => Number(d.sum_rial_vat ?? d.net_rial ?? 0)), 1)
  const active = selected || recent[recent.length - 1]

  return (
    <section
      aria-label="ماتریس حرارتی نبض روزانه"
      className={`rounded-2xl sm:rounded-3xl border p-4 sm:p-5 space-y-3 ${
        isDark ? 'bg-[var(--sr-bg-surface)] border-white/[0.06]' : 'bg-white border-slate-200/90 shadow-xs'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Flame size={15} />
          </span>
          <div>
            <h3 className={`text-sm font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
              ماتریس حرارتی نبض روزهای ماه
            </h3>
            <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              شدت نور هر کاشی نشان‌دهنده اوج فروش روزانه است
            </p>
          </div>
        </div>
        {active && (
          <div className="text-xs font-bold tabular-nums text-emerald-400">
            {dayLabel(active.jdate ?? active.date ?? '') || active.jdate}: {billions1(active.sum_rial_vat ?? active.net_rial ?? 0)} م.ر
          </div>
        )}
      </div>

      <div className="grid grid-cols-6 sm:grid-cols-10 gap-1.5">
        {recent.map((d, idx) => {
          const val = Number(d.sum_rial_vat ?? d.net_rial ?? 0)
          const ratio = val / maxSales
          const level =
            ratio >= 0.75
              ? 'bg-emerald-500 text-white'
              : ratio >= 0.45
              ? 'bg-emerald-500/55 text-white'
              : ratio >= 0.2
              ? 'bg-emerald-500/25 text-emerald-200'
              : isDark
              ? 'bg-white/[0.05] text-slate-400'
              : 'bg-slate-100 text-slate-500'
          const dayNum = String(d.jdate ?? d.date ?? idx + 1).slice(-2)
          return (
            <button
              key={d.jdate ?? idx}
              type="button"
              onMouseEnter={() => setSelected(d)}
              onClick={() => setSelected(d)}
              title={`${dayLabel(d.jdate ?? '')}: ${billions1(val)} م.ر`}
              className={`h-9 rounded-xl text-[11px] font-bold tabular-nums cursor-pointer transition-transform hover:scale-105 ${level}`}
            >
              {fa(Number(dayNum) || idx + 1)}
            </button>
          )
        })}
      </div>
    </section>
  )
}

/* ==========================================================================
   5. SupplyFlowStream — Visual Gross -> Promo/Returns -> Net Flow
   ========================================================================== */
export function SupplyFlowStream({ overview, returnsTotal }) {
  const { isDark } = useAppearance()
  const gross = Number(overview?.sum_rial_vat ?? 0)
  if (gross <= 0) return null

  const promo = Math.abs(Number(overview?.promo_total_rial ?? 0))
  const returns = Math.abs(Number(returnsTotal?.rial ?? 0))
  const net = Number(overview?.net_rial ?? Math.max(0, gross - promo))

  const promoPct = (promo / gross) * 100
  const retPct = (returns / gross) * 100
  const netPct = Math.max(0, 100 - promoPct - retPct)

  return (
    <section
      aria-label="جریان تبدیل فروش ناخالص به خالص"
      className={`rounded-2xl sm:rounded-3xl border p-4 sm:p-5 space-y-3 ${
        isDark ? 'bg-[var(--sr-bg-surface)] border-white/[0.06]' : 'bg-white border-slate-200/90 shadow-xs'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-violet-400">
            <GitFork size={15} />
          </span>
          <div>
            <h3 className={`text-sm font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
              جریان تبدیل فروش ناخالص به خالص
            </h3>
            <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              تفکیک سهم خالص، پروموشن و برگشتی حواله از کل فروش ناخالص ({billions1(gross)} م.ر)
            </p>
          </div>
        </div>
      </div>

      <div className="h-4 rounded-full overflow-hidden flex gap-0.5 bg-white/10">
        <div className="bg-emerald-500 transition-[width] duration-300" style={{ width: `${netPct}%` }} title={`خالص: ${fa1(netPct)}٪`} />
        <div className="bg-amber-400 transition-[width] duration-300" style={{ width: `${promoPct}%` }} title={`پروموشن: ${fa1(promoPct)}٪`} />
        <div className="bg-rose-500 transition-[width] duration-300" style={{ width: `${retPct}%` }} title={`مرجوعی: ${fa1(retPct)}٪`} />
      </div>

      <div className="grid grid-cols-3 gap-2 text-xs">
        <div className={`rounded-xl p-2.5 ${isDark ? 'bg-emerald-500/10' : 'bg-emerald-50'}`}>
          <span className="text-emerald-400 font-bold block">خالص دریافتی ({fa1(netPct)}٪)</span>
          <b className="tabular-nums">{billions1(net)} م.ر</b>
        </div>
        <div className={`rounded-xl p-2.5 ${isDark ? 'bg-amber-500/10' : 'bg-amber-50'}`}>
          <span className="text-amber-400 font-bold block">پروموشن ({fa1(promoPct)}٪)</span>
          <b className="tabular-nums">{billions1(promo)} م.ر</b>
        </div>
        <div className={`rounded-xl p-2.5 ${isDark ? 'bg-rose-500/10' : 'bg-rose-50'}`}>
          <span className="text-rose-400 font-bold block">مرجوعی حواله ({fa1(retPct)}٪)</span>
          <b className="tabular-nums">{billions1(returns)} م.ر</b>
        </div>
      </div>
    </section>
  )
}
