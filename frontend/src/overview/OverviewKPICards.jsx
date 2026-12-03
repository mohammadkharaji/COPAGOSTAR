import { useMemo } from 'react'
import { Calendar, Boxes } from 'lucide-react'
import { motion } from 'motion/react'
import { useAppearance } from '../AppearanceContext'
import { fa, fa2, billions1, monthLabel } from '../format'

const pct = (v) => (v == null ? '—' : `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }).format(v * 100)}٪`)

function buildSparklinePath(raw) {
  const min = Math.min(...raw)
  const max = Math.max(...raw)
  const range = max - min || 1
  const width = 300
  const height = 70
  const padding = 6
  const step = (width - padding * 2) / (raw.length - 1)

  const coords = raw.map((val, idx) => {
    const x = padding + idx * step
    const y = height - padding - ((val - min) / range) * (height - padding * 2)
    return { x, y }
  })

  const linePath = coords.reduce((acc, pt, i) => `${acc} ${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)},${pt.y.toFixed(1)}`, '')
  const lastX = coords[coords.length - 1].x.toFixed(1)
  const firstX = coords[0].x.toFixed(1)
  const fillPath = `${linePath} L ${lastX},${height} L ${firstX},${height} Z`

  return { linePath, fillPath }
}

export function CalendarStatusBar({ cal }) {
  const { isDark } = useAppearance()
  if (!cal) return null
  const share = cal ? Math.min(1, cal.days_passed / (cal.working_days || 1)) : 0

  return (
    <div className="glass-surface w-full flex flex-wrap items-center justify-between gap-3 rounded-3xl p-4 sm:px-6 sm:py-4 mb-5 transition-colors">
      <div className={`flex items-center gap-2.5 text-xs sm:text-sm font-semibold ${isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'}`}>
        <div className="w-8 h-8 rounded-2xl bg-[#0A84FF]/15 text-[#0A84FF] flex items-center justify-center shrink-0">
          <Calendar size={16} />
        </div>
        <span>{cal.today_label}</span>
      </div>

      <div className={`flex items-center gap-4 sm:gap-6 text-xs font-medium flex-wrap ${isDark ? 'text-[#94A3B8]' : 'text-[#475569]'}`}>
        <div>
          <span>روز کاری: </span>
          <b className={`font-bold tabular-nums ${isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'}`}>{fa(cal.working_days)}</b>
        </div>
        <div>
          <span>سپری‌شده: </span>
          <b className={`font-bold tabular-nums ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>{fa(cal.days_passed)}</b>
        </div>
        <div>
          <span>باقی‌مانده: </span>
          <b className="font-bold tabular-nums text-[#FF9F0A]">{fa(cal.days_left)}</b>
        </div>

        <div className="flex items-center gap-2.5 min-w-[130px]">
          <div className={`flex-1 h-2 rounded-full overflow-hidden ${isDark ? 'bg-white/[0.08]' : 'bg-slate-900/[0.07]'}`}>
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-[#0A84FF] to-[#30D158]"
              initial={{ width: 0 }}
              animate={{ width: `${share * 100}%` }}
              transition={{ duration: 0.9, ease: 'easeOut' }}
            />
          </div>
          <span className={`text-[11px] font-bold tabular-nums ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>{pct(share)}</span>
        </div>
      </div>
    </div>
  )
}

export function HeroSalesCard({ rows = [], period, o, growth, growthLabel }) {
  const { isDark } = useAppearance()

  const sparklineData = useMemo(() => {
    if (!rows || rows.length < 2) return null
    const raw = rows.map((r) => Number(r.net_rial ?? r.sum_rial_vat ?? 0))
    return buildSparklinePath(raw)
  }, [rows])

  return (
    <div className="lg:col-span-8 glass-surface flex flex-col justify-between relative overflow-hidden rounded-3xl p-6 sm:p-7 min-h-[280px] transition-colors">
      <div className={`absolute -top-12 -right-12 w-52 h-52 rounded-full blur-3xl pointer-events-none ${
        isDark ? 'bg-[#0A84FF]/15' : 'bg-[#0A84FF]/12'
      }`} />
      <div className={`absolute -bottom-12 -left-12 w-52 h-52 rounded-full blur-3xl pointer-events-none ${
        isDark ? 'bg-[#30D158]/12' : 'bg-[#BF5AF2]/10'
      }`} />

      {sparklineData && (
        <div className={`absolute inset-x-0 bottom-0 h-24 sm:h-28 pointer-events-none z-0 ${isDark ? 'opacity-55' : 'opacity-40'}`}>
          <svg className="w-full h-full" viewBox="0 0 300 70" preserveAspectRatio="none">
            <defs>
              <linearGradient id="heroSparklineGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0A84FF" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#0A84FF" stopOpacity="0.0" />
              </linearGradient>
            </defs>
            <path d={sparklineData.fillPath} fill="url(#heroSparklineGrad)" />
            <path d={sparklineData.linePath} fill="none" stroke="#0A84FF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      )}

      <div className="relative z-10 flex items-center justify-between flex-wrap gap-2">
        <span className={`font-bold px-3.5 py-1 rounded-full text-xs border backdrop-blur-md ${
          isDark
            ? 'bg-[#0A84FF]/15 border-[#0A84FF]/30 text-[#60A5FA]'
            : 'bg-[#0A84FF]/10 border-[#0A84FF]/20 text-[#0A84FF]'
        }`}>
          فروش خالص (پس از کسر پروموشن) · {period}
        </span>
        {growth != null && (
          <span className={`px-3 py-1 rounded-full text-xs font-bold tabular-nums border backdrop-blur-md ${
            growth >= 0
              ? (isDark ? 'bg-[#30D158]/18 text-[#30D158] border-[#30D158]/30' : 'bg-[#16A34A]/12 text-[#16A34A] border-[#16A34A]/25')
              : (isDark ? 'bg-[#FF453A]/18 text-[#FF6961] border-[#FF453A]/30' : 'bg-[#FF453A]/12 text-[#DC2626] border-[#FF453A]/25')
          }`}>
            {growth >= 0 ? '▲' : '▼'} {pct(Math.abs(growth))} {growthLabel ?? ''}
          </span>
        )}
      </div>

      <div className="relative z-10 my-5">
        <div
          title={o ? `${fa(o.net_rial)} ریال خالص` : undefined}
          className={`text-2xl sm:text-4xl lg:text-5xl font-black tracking-tight tabular-nums whitespace-nowrap overflow-hidden py-0.5 ${
            isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'
          }`}
        >
          {o ? fa(o.net_rial) : '—'} <span className="text-xs sm:text-base font-bold mr-1 sm:mr-2 text-[#0A84FF]">ریال</span>
        </div>
      </div>

      <div className="relative z-10 grid grid-cols-3 gap-3 w-full">
        <div className="glass-inset rounded-2xl p-3 sm:px-4 sm:py-3.5 min-w-0 transition-all">
          <span className={`text-[10.5px] sm:text-xs font-medium block truncate ${isDark ? 'text-[#94A3B8]' : 'text-[#475569]'}`}>فروش ناخالص</span>
          <div className={`text-xs sm:text-sm font-bold tabular-nums mt-1 truncate ${isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'}`}>
            {o?.sum_rial_vat != null ? `${billions1(o.sum_rial_vat)} م. ریال` : '—'}
          </div>
        </div>

        <div className="glass-inset rounded-2xl p-3 sm:px-4 sm:py-3.5 min-w-0 transition-all">
          <span className={`text-[10.5px] sm:text-xs font-medium block truncate ${isDark ? 'text-[#94A3B8]' : 'text-[#475569]'}`}>مجموع پروموشن</span>
          <div className="text-xs sm:text-sm font-bold tabular-nums mt-1 truncate text-[#FF9F0A]">
            {o?.promo_total_rial != null ? `${billions1(o.promo_total_rial)} م. ریال` : '—'}
          </div>
        </div>

        <div className="glass-inset rounded-2xl p-3 sm:px-4 sm:py-3.5 min-w-0 transition-all">
          <span className={`text-[10.5px] sm:text-xs font-medium block truncate ${isDark ? 'text-[#94A3B8]' : 'text-[#475569]'}`}>درصد پروموشن</span>
          <div className={`text-xs sm:text-sm font-bold tabular-nums mt-1 truncate ${isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'}`}>
            {o?.promo_percent != null ? pct(o.promo_percent) : '—'}
          </div>
        </div>
      </div>
    </div>
  )
}

export function ForecastCard({ pace }) {
  const { isDark } = useAppearance()
  const d = pace.data?.available ? pace.data : null

  if (!d) {
    return (
      <div className="lg:col-span-4 glass-surface flex flex-col items-center justify-center rounded-3xl p-6 min-h-[280px]">
        <p className={`text-sm ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
          {pace.loading ? 'در حال بارگذاری…' : 'داده‌ای برای برآورد وجود ندارد.'}
        </p>
      </div>
    )
  }

  const done = d.remaining_working_days === 0
  const projected = done ? d.net_rial : d.projected_net_rial
  const daysPassed = d.elapsed_working_days || 0
  const totalDays = d.working_days || 1
  const daysRatio = Math.min(Math.max(daysPassed / totalDays, 0), 1)

  return (
    <div className="lg:col-span-4 glass-surface flex flex-col justify-between rounded-3xl p-6 min-h-[280px] transition-colors">
      <div>
        <h2 className={`text-base font-bold ${isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'}`}>
          پیش‌بینی پایان {monthLabel(d.year_month)}
        </h2>
      </div>

      <div className="flex items-center gap-4 sm:gap-5 my-4">
        <div className="relative w-24 h-24 sm:w-28 sm:h-28 shrink-0 flex items-center justify-center">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="40" stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)'} strokeWidth="10" fill="none" />
            <motion.circle
              cx="50"
              cy="50"
              r="40"
              stroke={isDark ? '#30D158' : '#16A34A'}
              strokeWidth="10"
              strokeLinecap="round"
              fill="none"
              strokeDasharray="251.2"
              initial={{ strokeDashoffset: 251.2 }}
              animate={{ strokeDashoffset: 251.2 * (1 - daysRatio) }}
              transition={{ duration: 1.2, ease: [0.23, 1, 0.32, 1] }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className={`text-xs sm:text-sm font-extrabold tabular-nums ${isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'}`}>
              {fa(daysPassed)} از {fa(totalDays)}
            </span>
            <span className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>روز کاری</span>
          </div>
        </div>

        <div className="space-y-1.5 flex-1 min-w-0">
          <p className={`text-xs font-medium ${isDark ? 'text-[#94A3B8]' : 'text-[#475569]'}`}>ریال خالص برآوردی پایان ماه</p>
          <div className="flex flex-wrap items-baseline gap-1.5 mt-0.5">
            <span className={`text-lg sm:text-xl font-extrabold tabular-nums ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>
              {projected != null ? billions1(projected) : '—'}
            </span>
            <span className={`text-[11px] font-semibold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>میلیارد ریال</span>
          </div>

          <div className={`pt-2 mt-2 space-y-1.5 border-t text-xs ${isDark ? 'border-white/[0.08]' : 'border-slate-200/60'}`}>
            <div className="flex justify-between items-center gap-2">
              <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>ناخالص واقعی:</span>
              <span className={`tabular-nums font-bold whitespace-nowrap text-xs ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                {billions1(d.sum_rial_vat)} <span className="text-[10px] font-normal opacity-75">م.ر</span>
              </span>
            </div>
            <div className="flex justify-between items-center gap-2">
              <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>روز باقی‌مانده:</span>
              <strong className="tabular-nums whitespace-nowrap text-[#FF9F0A]">{fa(d.remaining_working_days)} روز</strong>
            </div>
          </div>
        </div>
      </div>

      <p className={`text-[10.5px] leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
        {d.method}. این عدد پیش‌بینی است، نه فروش ثبت‌شده.
      </p>
    </div>
  )
}

const TONE_CLASSES = {
  indigo: { light: 'bg-[#0A84FF]/10 text-[#0A84FF]', dark: 'bg-[#0A84FF]/18 text-[#60A5FA]' },
  violet: { light: 'bg-[#BF5AF2]/10 text-[#9333EA]', dark: 'bg-[#BF5AF2]/18 text-[#D8B4FE]' },
  amber: { light: 'bg-[#FF9F0A]/12 text-[#D97706]', dark: 'bg-[#FF9F0A]/18 text-[#FF9F0A]' },
  teal: { light: 'bg-[#16A34A]/10 text-[#16A34A]', dark: 'bg-[#30D158]/18 text-[#30D158]' },
  sky: { light: 'bg-[#0A84FF]/10 text-[#0A84FF]', dark: 'bg-[#0A84FF]/18 text-[#60A5FA]' },
  pink: { light: 'bg-pink-500/10 text-pink-600', dark: 'bg-pink-500/18 text-pink-400' },
  emerald: { light: 'bg-[#16A34A]/10 text-[#16A34A]', dark: 'bg-[#30D158]/18 text-[#30D158]' },
  red: { light: 'bg-[#FF453A]/10 text-[#DC2626]', dark: 'bg-[#FF453A]/18 text-[#FF6961]' },
  blue: { light: 'bg-[#0A84FF]/10 text-[#0A84FF]', dark: 'bg-[#0A84FF]/18 text-[#60A5FA]' },
}

export function KpiGrid12({ items = [] }) {
  const { isDark } = useAppearance()

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5 my-5 w-full">
      {items.map((m, idx) => {
        const Icon = m.icon
        const tone = TONE_CLASSES[m.tone] || TONE_CLASSES.blue
        const isClickable = Boolean(m.onClick)
        const Tag = isClickable ? 'button' : 'div'

        return (
          <motion.div
            key={m.label || idx}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: idx * 0.02 }}
            whileHover={{ y: -2 }}
            className="h-full"
          >
            <Tag
              type={isClickable ? 'button' : undefined}
              onClick={m.onClick}
              title={m.tooltip || (typeof m.value === 'string' && m.value !== '—' ? `${m.label}: ${m.value}` : undefined)}
              className={`glass-surface group w-full h-full text-right rounded-3xl p-5 sm:p-6 flex flex-col justify-between transition-all duration-200 min-w-0 ${
                isClickable ? 'cursor-pointer' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-3">
                <span className={`text-xs font-semibold leading-snug break-words ${
                  isDark ? 'text-[#94A3B8]' : 'text-[#475569]'
                }`}>
                  {m.label}
                </span>
                <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${
                  isDark ? tone.dark : tone.light
                }`}>
                  {Icon && <Icon size={18} />}
                </div>
              </div>

              <div className="my-1 min-w-0">
                <div className={`text-xl sm:text-2xl font-bold tracking-tight tabular-nums break-words ${
                  isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'
                }`}>
                  {m.value}
                </div>
              </div>

              <div className="mt-2 min-w-0">
                <span className={`text-[11px] font-medium leading-relaxed block break-words ${
                  isDark ? 'text-[#64748B]' : 'text-[#94A3B8]'
                }`}>
                  {m.unit}
                </span>
              </div>
            </Tag>
          </motion.div>
        )
      })}
    </div>
  )
}

export function CartonHeroCard({ rows = [], period, o, growth, growthLabel }) {
  const { isDark } = useAppearance()

  const sparklineData = useMemo(() => {
    if (!rows || rows.length < 2) return null
    const raw = rows.map((r) => Number(r.sum_qty_net ?? r.sum_qty ?? 0))
    return buildSparklinePath(raw)
  }, [rows])

  const netCartons = o?.sum_qty_net ?? o?.sum_qty ?? null
  const grossCartons = o?.sales_qty ?? null
  const returnCartons = o?.return_qty != null ? Math.abs(o.return_qty) : null
  const returnRate = (grossCartons && grossCartons > 0 && returnCartons != null)
    ? (returnCartons / grossCartons)
    : null

  return (
    <div className="lg:col-span-8 glass-surface flex flex-col justify-between relative overflow-hidden rounded-3xl p-6 sm:p-7 min-h-[260px] transition-colors">
      <div className={`absolute -top-12 -right-12 w-48 h-48 rounded-full blur-3xl pointer-events-none ${
        isDark ? 'bg-[#BF5AF2]/15' : 'bg-[#BF5AF2]/12'
      }`} />
      <div className={`absolute -bottom-12 -left-12 w-48 h-48 rounded-full blur-3xl pointer-events-none ${
        isDark ? 'bg-[#0A84FF]/12' : 'bg-[#0A84FF]/10'
      }`} />

      {sparklineData && (
        <div className={`absolute inset-x-0 bottom-0 h-24 sm:h-28 pointer-events-none z-0 ${isDark ? 'opacity-55' : 'opacity-40'}`}>
          <svg className="w-full h-full" viewBox="0 0 300 70" preserveAspectRatio="none">
            <defs>
              <linearGradient id="cartonSparklineGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#BF5AF2" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#BF5AF2" stopOpacity="0.0" />
              </linearGradient>
            </defs>
            <path d={sparklineData.fillPath} fill="url(#cartonSparklineGrad)" />
            <path d={sparklineData.linePath} fill="none" stroke="#BF5AF2" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      )}

      <div className="relative z-10 flex items-center justify-between flex-wrap gap-2">
        <span className={`inline-flex items-center gap-1.5 font-bold px-3.5 py-1 rounded-full text-xs border backdrop-blur-md ${
          isDark
            ? 'bg-[#BF5AF2]/15 border-[#BF5AF2]/30 text-[#D8B4FE]'
            : 'bg-[#BF5AF2]/10 border-[#BF5AF2]/20 text-[#9333EA]'
        }`}>
          <Boxes size={14} />
          تعداد قلم کالا (بدون پروموشن و پس از کسر مرجوعی) · {period}
        </span>
        {growth != null && (
          <span className={`px-3 py-1 rounded-full text-xs font-bold tabular-nums border backdrop-blur-md ${
            growth >= 0
              ? (isDark ? 'bg-[#BF5AF2]/20 text-[#D8B4FE] border-[#BF5AF2]/30' : 'bg-[#BF5AF2]/12 text-[#9333EA] border-[#BF5AF2]/25')
              : (isDark ? 'bg-[#FF453A]/20 text-[#FF6961] border-[#FF453A]/30' : 'bg-[#FF453A]/12 text-[#DC2626] border-[#FF453A]/25')
          }`}>
            {growth >= 0 ? '▲' : '▼'} {pct(Math.abs(growth))} {growthLabel ?? ''}
          </span>
        )}
      </div>

      <div className="relative z-10 my-5">
        <div
          title={netCartons != null ? `${fa2(netCartons)} قلم کالا خالص` : undefined}
          className={`text-2xl sm:text-4xl lg:text-5xl font-black tracking-tight tabular-nums whitespace-nowrap overflow-hidden py-0.5 ${
            isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'
          }`}
        >
          {netCartons != null ? fa(Math.round(netCartons)) : '—'} <span className="text-xs sm:text-base font-bold mr-1 sm:mr-2 text-[#BF5AF2]">قلم کالا</span>
        </div>
      </div>

      <div className="relative z-10 grid grid-cols-3 gap-3 w-full">
        <div className="glass-inset rounded-2xl p-3 sm:px-4 sm:py-3.5 min-w-0">
          <span className={`text-[10.5px] sm:text-xs font-medium block truncate ${isDark ? 'text-[#94A3B8]' : 'text-[#475569]'}`}>فروش ناخالص تعدادی</span>
          <div className={`text-xs sm:text-sm font-bold tabular-nums mt-1 truncate ${isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'}`}>
            {grossCartons != null ? `${fa(Math.round(grossCartons))} قلم کالا` : '—'}
          </div>
        </div>

        <div className="glass-inset rounded-2xl p-3 sm:px-4 sm:py-3.5 min-w-0">
          <span className={`text-[10.5px] sm:text-xs font-medium block truncate ${isDark ? 'text-[#94A3B8]' : 'text-[#475569]'}`}>مرجوعی تعدادی</span>
          <div className="text-xs sm:text-sm font-bold tabular-nums mt-1 truncate text-[#FF453A]">
            {returnCartons != null ? `${fa(Math.round(returnCartons))} قلم کالا` : '—'}
          </div>
        </div>

        <div className="glass-inset rounded-2xl p-3 sm:px-4 sm:py-3.5 min-w-0">
          <span className={`text-[10.5px] sm:text-xs font-medium block truncate ${isDark ? 'text-[#94A3B8]' : 'text-[#475569]'}`}>نرخ مرجوعی تعدادی</span>
          <div className={`text-xs sm:text-sm font-bold tabular-nums mt-1 truncate ${isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'}`}>
            {returnRate != null ? pct(returnRate) : '—'}
          </div>
        </div>
      </div>
    </div>
  )
}

export function CartonForecastCard({ pace }) {
  const { isDark } = useAppearance()
  const d = pace.data?.available ? pace.data : null

  if (!d) {
    return (
      <div className="lg:col-span-4 glass-surface flex flex-col items-center justify-center rounded-3xl p-6 min-h-[260px]">
        <p className={`text-sm ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
          {pace.loading ? 'در حال بارگذاری…' : 'داده‌ای برای برآورد تعدادی وجود ندارد.'}
        </p>
      </div>
    )
  }

  const done = d.remaining_working_days === 0
  const actualCartons = d.sum_qty_net ?? d.sum_qty ?? 0
  const projected = done ? actualCartons : (d.projected_sum_qty_net ?? d.projected_sum_qty)
  const daysPassed = d.elapsed_working_days || 0
  const totalDays = d.working_days || 1
  const daysRatio = Math.min(Math.max(daysPassed / totalDays, 0), 1)
  const dailyRate = daysPassed > 0 ? actualCartons / daysPassed : null

  return (
    <div className="lg:col-span-4 glass-surface flex flex-col justify-between rounded-3xl p-6 min-h-[260px] transition-colors">
      <div>
        <h2 className={`text-base font-bold ${isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'}`}>
          پیش‌بینی تعدادی پایان {monthLabel(d.year_month)}
        </h2>
      </div>

      <div className="flex items-center gap-4 sm:gap-5 my-4">
        <div className="relative w-24 h-24 sm:w-28 sm:h-28 shrink-0 flex items-center justify-center">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="40" stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)'} strokeWidth="10" fill="none" />
            <motion.circle
              cx="50"
              cy="50"
              r="40"
              stroke="#BF5AF2"
              strokeWidth="10"
              strokeLinecap="round"
              fill="none"
              strokeDasharray="251.2"
              initial={{ strokeDashoffset: 251.2 }}
              animate={{ strokeDashoffset: 251.2 * (1 - daysRatio) }}
              transition={{ duration: 1.2, ease: [0.23, 1, 0.32, 1] }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className={`text-xs sm:text-sm font-extrabold tabular-nums ${isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'}`}>
              {fa(daysPassed)} از {fa(totalDays)}
            </span>
            <span className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>روز کاری</span>
          </div>
        </div>

        <div className="space-y-1.5 flex-1 min-w-0">
          <p className={`text-xs font-medium ${isDark ? 'text-[#94A3B8]' : 'text-[#475569]'}`}>قلم کالا خالص برآوردی پایان ماه</p>
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span className="text-lg sm:text-xl font-extrabold tabular-nums whitespace-nowrap text-[#BF5AF2]">
              {projected != null ? fa(Math.round(projected)) : '—'}
            </span>
            <span className={`text-[11px] font-semibold whitespace-nowrap ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              قلم کالا
            </span>
          </div>

          <div className={`pt-2 mt-2 space-y-1.5 border-t text-xs ${isDark ? 'border-white/[0.08]' : 'border-slate-200/60'}`}>
            <div className="flex justify-between items-center">
              <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>قلم کالا خالص واقعی:</span>
              <span className={`tabular-nums font-bold whitespace-nowrap text-xs ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                {fa(Math.round(actualCartons))} <span className="text-[10px] font-normal opacity-75">قلم کالا</span>
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>نرخ روزانه:</span>
              <strong className="tabular-nums whitespace-nowrap text-[#BF5AF2]">
                {dailyRate != null ? `${fa(Math.round(dailyRate))} قلم کالا` : '—'}
              </strong>
            </div>
          </div>
        </div>
      </div>

      <p className={`text-[10.5px] leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
        بر مبنای میانگین قلم کالای خالص هر روز کاری تا آخرین روز دارای داده.
      </p>
    </div>
  )
}

export const RealKpiStrip = KpiGrid12
