import { useMemo } from 'react'
import { Calendar, Boxes } from 'lucide-react'
import { motion } from 'motion/react'
import { useAppearance } from '../AppearanceContext'
import { fa, fa2, billions1, monthLabel } from '../format'
import { DraggableCard } from './useOverviewLayout'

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
    <div className={`w-full flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3 sm:px-5 sm:py-3.5 mb-5 transition-colors border ${
      isDark
        ? 'bg-[#0F1412] border-white/[0.06] text-slate-100 shadow-[0_8px_30px_rgba(0,0,0,0.35)]'
        : 'bg-white border-slate-200/80 text-slate-900 shadow-[0_4px_20px_rgba(15,23,42,0.04)]'
    }`}>
      <div className={`flex items-center gap-2 text-xs sm:text-sm font-semibold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
        <Calendar size={17} className={isDark ? 'text-emerald-400' : 'text-emerald-600'} />
        <span>{cal.today_label}</span>
      </div>

      <div className={`flex items-center gap-4 sm:gap-6 text-xs font-medium flex-wrap ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
        <div>
          <span>روز کاری: </span>
          <b className={`font-bold tabular-nums font-sans ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>{fa(cal.working_days)}</b>
        </div>
        <div>
          <span>سپری‌شده: </span>
          <b className={`font-bold tabular-nums font-sans ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>{fa(cal.days_passed)}</b>
        </div>
        <div>
          <span>باقی‌مانده: </span>
          <b className={`font-bold tabular-nums font-sans ${isDark ? 'text-amber-400' : 'text-amber-600'}`}>{fa(cal.days_left)}</b>
        </div>

        <div className="flex items-center gap-2 min-w-[120px]">
          <div className={`flex-1 h-2 rounded-full overflow-hidden ${isDark ? 'bg-white/[0.06]' : 'bg-slate-200/80'}`}>
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 shadow-[0_0_8px_#10B981]"
              initial={{ width: 0 }}
              animate={{ width: `${share * 100}%` }}
              transition={{ duration: 0.9, ease: 'easeOut' }}
            />
          </div>
          <span className={`text-[11px] font-bold tabular-nums font-sans ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>{pct(share)}</span>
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
    <div className={`lg:col-span-8 h-full flex flex-col justify-between relative overflow-hidden rounded-[24px] sm:rounded-[28px] p-5 sm:p-7 min-h-[280px] transition-colors border ${
      isDark
        ? 'bg-[#0F1412] border-white/[0.06] shadow-[0_8px_32px_rgba(0,0,0,0.4)] text-slate-100'
        : 'bg-white border-slate-200/90 shadow-[0_4px_24px_rgba(15,23,42,0.05)] text-slate-900'
    }`}>
      <div className={`absolute -top-12 -right-12 w-48 h-48 rounded-full blur-3xl pointer-events-none ${
        isDark ? 'bg-emerald-500/10' : 'bg-emerald-500/15'
      }`} />
      <div className={`absolute -bottom-12 -left-12 w-48 h-48 rounded-full blur-3xl pointer-events-none ${
        isDark ? 'bg-teal-500/10' : 'bg-teal-500/15'
      }`} />

      {sparklineData && (
        <div className={`absolute inset-x-0 bottom-0 h-24 sm:h-28 pointer-events-none z-0 ${isDark ? 'opacity-50' : 'opacity-35'}`}>
          <svg className="w-full h-full" viewBox="0 0 300 70" preserveAspectRatio="none">
            <defs>
              <linearGradient id="heroSparklineGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10B981" stopOpacity="0.4" />
                <stop offset="100%" stopColor="#10B981" stopOpacity="0.0" />
              </linearGradient>
            </defs>
            <path d={sparklineData.fillPath} fill="url(#heroSparklineGrad)" className="opacity-25" />
            <path d={sparklineData.linePath} fill="none" stroke="#10B981" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      )}

      <div className="relative z-10 flex items-center justify-between flex-wrap gap-2">
        <span className={`font-bold px-3.5 py-1 rounded-full text-xs border ${
          isDark
            ? 'backdrop-blur-md bg-white/[0.06] border-white/[0.08] text-emerald-400'
            : 'bg-emerald-50 border-emerald-200 text-emerald-800'
        }`}>
          فروش خالص (پس از کسر پروموشن) · {period}
        </span>
        {growth != null && (
          <span className={`px-2.5 py-1 rounded-full text-xs font-bold tabular-nums border ${
            growth >= 0
              ? (isDark ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' : 'bg-emerald-50 text-emerald-800 border-emerald-300')
              : (isDark ? 'bg-red-500/20 text-red-400 border-red-500/30' : 'bg-rose-50 text-rose-800 border-rose-300')
          }`}>
            {growth >= 0 ? '▲' : '▼'} {pct(Math.abs(growth))} {growthLabel ?? ''}
          </span>
        )}
      </div>

      <div className="relative z-10 my-4 sm:my-6">
        <div
          title={o ? `${fa(o.net_rial)} ریال خالص` : undefined}
          className={`text-2xl sm:text-4xl lg:text-5xl font-black tracking-tight tabular-nums whitespace-nowrap overflow-hidden font-sans py-0.5 ${
            isDark ? 'text-slate-100' : 'text-slate-900'
          }`}
        >
          {o ? fa(o.net_rial) : '—'} <span className={`text-xs sm:text-base font-bold mr-1 sm:mr-2 ${
            isDark ? 'text-emerald-400' : 'text-emerald-600'
          }`}>ریال</span>
        </div>
      </div>

      <div className="relative z-10 grid grid-cols-3 gap-2 sm:gap-3 w-full">
        <div className={`rounded-2xl p-2.5 sm:px-4 sm:py-3 min-w-0 transition-all border ${
          isDark
            ? 'bg-white/[0.04] backdrop-blur-xl border-white/[0.06] hover:bg-white/[0.07]'
            : 'bg-slate-50/90 border-slate-200/90 hover:bg-slate-100 shadow-xs'
        }`}>
          <span className={`text-[10px] sm:text-xs font-medium block truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>فروش ناخالص</span>
          <div className={`text-xs sm:text-sm font-bold tabular-nums font-sans mt-0.5 truncate ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
            {o?.sum_rial_vat != null ? `${billions1(o.sum_rial_vat)} م. ریال` : '—'}
          </div>
        </div>

        <div className={`rounded-2xl p-2.5 sm:px-4 sm:py-3 min-w-0 transition-all border ${
          isDark
            ? 'bg-white/[0.04] backdrop-blur-xl border-white/[0.06] hover:bg-white/[0.07]'
            : 'bg-slate-50/90 border-slate-200/90 hover:bg-slate-100 shadow-xs'
        }`}>
          <span className={`text-[10px] sm:text-xs font-medium block truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>مجموع پروموشن</span>
          <div className={`text-xs sm:text-sm font-bold tabular-nums font-sans mt-0.5 truncate ${isDark ? 'text-amber-400' : 'text-amber-700'}`}>
            {o?.promo_total_rial != null ? `${billions1(o.promo_total_rial)} م. ریال` : '—'}
          </div>
        </div>

        <div className={`rounded-2xl p-2.5 sm:px-4 sm:py-3 min-w-0 transition-all border ${
          isDark
            ? 'bg-white/[0.04] backdrop-blur-xl border-white/[0.06] hover:bg-white/[0.07]'
            : 'bg-slate-50/90 border-slate-200/90 hover:bg-slate-100 shadow-xs'
        }`}>
          <span className={`text-[10px] sm:text-xs font-medium block truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>درصد پروموشن</span>
          <div className={`text-xs sm:text-sm font-bold tabular-nums font-sans mt-0.5 truncate ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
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
      <div className={`lg:col-span-4 h-full flex flex-col items-center justify-center rounded-[24px] sm:rounded-[28px] p-6 min-h-[280px] border ${
        isDark ? 'bg-[#0F1412] border-white/[0.06] text-slate-400' : 'bg-white border-slate-200/90 text-slate-500'
      }`}>
        <p className="text-sm">{pace.loading ? 'در حال بارگذاری…' : 'داده‌ای برای برآورد وجود ندارد.'}</p>
      </div>
    )
  }

  const done = d.remaining_working_days === 0
  const projected = done ? d.net_rial : d.projected_net_rial
  const daysPassed = d.elapsed_working_days || 0
  const totalDays = d.working_days || 1
  const daysRatio = Math.min(Math.max(daysPassed / totalDays, 0), 1)

  return (
    <div className={`lg:col-span-4 h-full flex flex-col justify-between rounded-[24px] sm:rounded-[28px] p-5 sm:p-6 min-h-[280px] transition-colors border ${
      isDark
        ? 'bg-[#0F1412] border-white/[0.06] shadow-[0_8px_32px_rgba(0,0,0,0.4)] text-slate-100'
        : 'bg-white border-slate-200/90 shadow-[0_4px_24px_rgba(15,23,42,0.05)] text-slate-900'
    }`}>
      <div>
        <h2 className={`text-base font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>پیش‌بینی پایان {monthLabel(d.year_month)}</h2>
      </div>

      <div className="flex items-center gap-4 sm:gap-5 my-4">
        <div className="relative w-24 h-24 sm:w-28 sm:h-28 shrink-0 flex items-center justify-center">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="40" stroke={isDark ? '#1E293B' : '#E2E8F0'} strokeWidth="10" fill="none" />
            <motion.circle
              cx="50"
              cy="50"
              r="40"
              stroke="#10B981"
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
            <span className={`text-xs sm:text-sm font-extrabold tabular-nums font-sans ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
              {fa(daysPassed)} از {fa(totalDays)}
            </span>
            <span className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>روز کاری</span>
          </div>
        </div>

        <div className="space-y-1.5 flex-1 min-w-0">
          <p className={`text-xs font-medium ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>ریال خالص برآوردی پایان ماه</p>
          <div className="flex flex-wrap items-baseline gap-1.5 mt-0.5">
            <span className={`text-base sm:text-lg font-extrabold tabular-nums font-sans ${
              isDark ? 'text-emerald-400' : 'text-emerald-700'
            }`}>
              {projected != null ? billions1(projected) : '—'}
            </span>
            <span className={`text-[11px] font-semibold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              میلیارد ریال
            </span>
          </div>

          <div className={`pt-2 mt-2 space-y-1.5 border-t text-xs ${isDark ? 'border-white/[0.08]' : 'border-slate-100'}`}>
            <div className="flex justify-between items-center gap-2">
              <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>ناخالص واقعی:</span>
              <span className={`tabular-nums font-bold whitespace-nowrap text-xs font-sans ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                {billions1(d.sum_rial_vat)} <span className="text-[10px] font-normal text-slate-500">م.ر</span>
              </span>
            </div>
            <div className="flex justify-between items-center gap-2">
              <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>روز باقی‌مانده:</span>
              <strong className={`tabular-nums whitespace-nowrap font-sans ${isDark ? 'text-amber-400' : 'text-amber-700 font-bold'}`}>{fa(d.remaining_working_days)} روز</strong>
            </div>
          </div>
        </div>
      </div>

      <p className={`text-[10px] leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
        {d.method}. این عدد پیش‌بینی است، نه فروش ثبت‌شده.
      </p>
    </div>
  )
}

const TONE_CLASSES = {
  indigo: { badge: 'bg-indigo-500/10 text-indigo-500 dark:text-indigo-400', border: 'hover:border-indigo-500/30' },
  violet: { badge: 'bg-violet-500/10 text-violet-500 dark:text-violet-400', border: 'hover:border-violet-500/30' },
  amber: { badge: 'bg-amber-500/10 text-amber-500 dark:text-amber-400', border: 'hover:border-amber-500/30' },
  teal: { badge: 'bg-teal-500/10 text-teal-500 dark:text-teal-400', border: 'hover:border-teal-500/30' },
  sky: { badge: 'bg-sky-500/10 text-sky-500 dark:text-sky-400', border: 'hover:border-sky-500/30' },
  pink: { badge: 'bg-pink-500/10 text-pink-500 dark:text-pink-400', border: 'hover:border-pink-500/30' },
  emerald: { badge: 'bg-emerald-500/10 text-emerald-500 dark:text-emerald-400', border: 'hover:border-emerald-500/30' },
  red: { badge: 'bg-rose-500/10 text-rose-500 dark:text-rose-400', border: 'hover:border-rose-500/30' },
  blue: { badge: 'bg-blue-500/10 text-blue-500 dark:text-blue-400', border: 'hover:border-blue-500/30' },
}

export function KpiGrid12({
  items = [],
  dragGroup = null,
  dragState = null,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  editMode = false,
}) {
  const { isDark } = useAppearance()

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 my-5 w-full">
      {items.map((m, idx) => {
        const Icon = m.icon
        const toneStyle = TONE_CLASSES[m.tone] || TONE_CLASSES.emerald
        const isClickable = Boolean(m.onClick)
        const Tag = isClickable ? 'button' : 'div'

        const cardNode = (
          <motion.div
            key={dragGroup ? undefined : (m.label || idx)}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: idx * 0.02 }}
            whileHover={{ y: -3 }}
            className="h-full"
          >
            <Tag
              type={isClickable ? 'button' : undefined}
              onClick={m.onClick}
              title={m.tooltip || (typeof m.value === 'string' && m.value !== '—' ? `${m.label}: ${m.value}` : undefined)}
              className={`group w-full h-full text-right rounded-2xl sm:rounded-3xl p-4 sm:p-5 flex flex-col justify-between transition-all duration-200 border min-w-0 ${
                isClickable ? 'cursor-pointer' : ''
              } ${
                isDark
                  ? `bg-[#0F1412] hover:bg-[#131A17] border-white/[0.06] ${toneStyle.border} shadow-[0_8px_28px_rgba(0,0,0,0.4)] hover:shadow-[0_14px_34px_rgba(0,0,0,0.55)] text-slate-100`
                  : `bg-white hover:bg-slate-50/80 border-slate-200/90 hover:border-emerald-400 shadow-[0_4px_16px_rgba(15,23,42,0.04)] hover:shadow-[0_12px_28px_rgba(15,23,42,0.09)] text-slate-900`
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-2 sm:mb-3">
                <span className={`text-xs sm:text-[13px] font-semibold leading-snug break-words ${
                  isDark ? 'text-slate-400 group-hover:text-slate-300' : 'text-slate-600 group-hover:text-slate-800'
                }`}>
                  {m.label}
                </span>
                <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl sm:rounded-2xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-110 ${toneStyle.badge}`}>
                  {Icon && <Icon size={16} />}
                </div>
              </div>

              <div className="my-1 min-w-0">
                <div className={`text-lg sm:text-xl xl:text-2xl font-black tracking-tight tabular-nums font-sans break-words ${
                  isDark ? 'text-slate-100' : 'text-slate-900'
                }`}>
                  {m.value}
                </div>
              </div>

              <div className="mt-1 min-w-0">
                <span className={`text-[10.5px] sm:text-[11.5px] font-medium leading-relaxed block break-words ${
                  isDark ? 'text-slate-400' : 'text-slate-600'
                }`}>
                  {m.unit}
                </span>
              </div>
            </Tag>
          </motion.div>
        )

        if (!dragGroup) return cardNode

        const cardId = m.label || String(idx)
        return (
          <DraggableCard
            key={cardId}
            id={cardId}
            group={dragGroup}
            dragState={dragState}
            onDragStart={onDragStart}
            onDragOver={onDragOver}
            onDrop={onDrop}
            onDragEnd={onDragEnd}
            editMode={editMode}
            className="h-full rounded-2xl sm:rounded-3xl"
            handlePosition="top-2.5 left-2.5"
            label={m.label || 'شاخص'}
          >
            {cardNode}
          </DraggableCard>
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
    <div className={`lg:col-span-8 h-full flex flex-col justify-between relative overflow-hidden rounded-[24px] sm:rounded-[28px] p-5 sm:p-7 min-h-[260px] transition-colors border ${
      isDark
        ? 'bg-[#0F1412] border-white/[0.06] shadow-[0_8px_32px_rgba(0,0,0,0.4)] text-slate-100'
        : 'bg-white border-slate-200/90 shadow-[0_4px_24px_rgba(15,23,42,0.05)] text-slate-900'
    }`}>
      <div className={`absolute -top-12 -right-12 w-48 h-48 rounded-full blur-3xl pointer-events-none ${
        isDark ? 'bg-violet-500/10' : 'bg-violet-500/15'
      }`} />
      <div className={`absolute -bottom-12 -left-12 w-48 h-48 rounded-full blur-3xl pointer-events-none ${
        isDark ? 'bg-indigo-500/10' : 'bg-indigo-500/15'
      }`} />

      {sparklineData && (
        <div className={`absolute inset-x-0 bottom-0 h-24 sm:h-28 pointer-events-none z-0 ${isDark ? 'opacity-50' : 'opacity-35'}`}>
          <svg className="w-full h-full" viewBox="0 0 300 70" preserveAspectRatio="none">
            <defs>
              <linearGradient id="cartonSparklineGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#8B5CF6" stopOpacity="0.4" />
                <stop offset="100%" stopColor="#8B5CF6" stopOpacity="0.0" />
              </linearGradient>
            </defs>
            <path d={sparklineData.fillPath} fill="url(#cartonSparklineGrad)" className="opacity-25" />
            <path d={sparklineData.linePath} fill="none" stroke="#8B5CF6" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      )}

      <div className="relative z-10 flex items-center justify-between flex-wrap gap-2">
        <span className={`inline-flex items-center gap-1.5 font-bold px-3.5 py-1 rounded-full text-xs border ${
          isDark
            ? 'backdrop-blur-md bg-white/[0.06] border-white/[0.08] text-violet-400'
            : 'bg-violet-50 border-violet-200 text-violet-800'
        }`}>
          <Boxes size={14} />
          تعداد قلم کالا (بدون پروموشن و پس از کسر مرجوعی) · {period}
        </span>
        {growth != null && (
          <span className={`px-2.5 py-1 rounded-full text-xs font-bold tabular-nums border ${
            growth >= 0
              ? (isDark ? 'bg-violet-500/20 text-violet-300 border-violet-500/30' : 'bg-violet-50 text-violet-800 border-violet-300')
              : (isDark ? 'bg-red-500/20 text-red-400 border-red-500/30' : 'bg-rose-50 text-rose-800 border-rose-300')
          }`}>
            {growth >= 0 ? '▲' : '▼'} {pct(Math.abs(growth))} {growthLabel ?? ''}
          </span>
        )}
      </div>

      <div className="relative z-10 my-4 sm:my-6">
        <div
          title={netCartons != null ? `${fa2(netCartons)} قلم کالا خالص` : undefined}
          className={`text-2xl sm:text-4xl lg:text-5xl font-black tracking-tight tabular-nums whitespace-nowrap overflow-hidden font-sans py-0.5 ${
            isDark ? 'text-slate-100' : 'text-slate-900'
          }`}
        >
          {netCartons != null ? fa(Math.round(netCartons)) : '—'} <span className={`text-xs sm:text-base font-bold mr-1 sm:mr-2 ${
            isDark ? 'text-violet-400' : 'text-violet-600'
          }`}>قلم کالا</span>
        </div>
      </div>

      <div className="relative z-10 grid grid-cols-3 gap-2 sm:gap-3 w-full">
        <div className={`rounded-2xl p-2.5 sm:px-4 sm:py-3 min-w-0 transition-all border ${
          isDark
            ? 'bg-white/[0.04] backdrop-blur-xl border-white/[0.06] hover:bg-white/[0.07]'
            : 'bg-slate-50/90 border-slate-200/90 hover:bg-slate-100 shadow-xs'
        }`}>
          <span className={`text-[10px] sm:text-xs font-medium block truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>فروش ناخالص تعدادی</span>
          <div className={`text-xs sm:text-sm font-bold tabular-nums font-sans mt-0.5 truncate ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
            {grossCartons != null ? `${fa(Math.round(grossCartons))} قلم کالا` : '—'}
          </div>
        </div>

        <div className={`rounded-2xl p-2.5 sm:px-4 sm:py-3 min-w-0 transition-all border ${
          isDark
            ? 'bg-white/[0.04] backdrop-blur-xl border-white/[0.06] hover:bg-white/[0.07]'
            : 'bg-slate-50/90 border-slate-200/90 hover:bg-slate-100 shadow-xs'
        }`}>
          <span className={`text-[10px] sm:text-xs font-medium block truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>مرجوعی تعدادی</span>
          <div className={`text-xs sm:text-sm font-bold tabular-nums font-sans mt-0.5 truncate ${isDark ? 'text-rose-400' : 'text-rose-700'}`}>
            {returnCartons != null ? `${fa(Math.round(returnCartons))} قلم کالا` : '—'}
          </div>
        </div>

        <div className={`rounded-2xl p-2.5 sm:px-4 sm:py-3 min-w-0 transition-all border ${
          isDark
            ? 'bg-white/[0.04] backdrop-blur-xl border-white/[0.06] hover:bg-white/[0.07]'
            : 'bg-slate-50/90 border-slate-200/90 hover:bg-slate-100 shadow-xs'
        }`}>
          <span className={`text-[10px] sm:text-xs font-medium block truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>نرخ مرجوعی تعدادی</span>
          <div className={`text-xs sm:text-sm font-bold tabular-nums font-sans mt-0.5 truncate ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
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
      <div className={`lg:col-span-4 h-full flex flex-col items-center justify-center rounded-[24px] sm:rounded-[28px] p-6 min-h-[260px] border ${
        isDark ? 'bg-[#0F1412] border-white/[0.06] text-slate-400' : 'bg-white border-slate-200/90 text-slate-500'
      }`}>
        <p className="text-sm">{pace.loading ? 'در حال بارگذاری…' : 'داده‌ای برای برآورد تعدادی وجود ندارد.'}</p>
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
    <div className={`lg:col-span-4 h-full flex flex-col justify-between rounded-[24px] sm:rounded-[28px] p-5 sm:p-6 min-h-[260px] transition-colors border ${
      isDark
        ? 'bg-[#0F1412] border-white/[0.06] shadow-[0_8px_32px_rgba(0,0,0,0.4)] text-slate-100'
        : 'bg-white border-slate-200/90 shadow-[0_4px_24px_rgba(15,23,42,0.05)] text-slate-900'
    }`}>
      <div>
        <h2 className={`text-base font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>پیش‌بینی تعدادی پایان {monthLabel(d.year_month)}</h2>
      </div>

      <div className="flex items-center gap-4 sm:gap-5 my-4">
        <div className="relative w-24 h-24 sm:w-28 sm:h-28 shrink-0 flex items-center justify-center">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="40" stroke={isDark ? '#1E293B' : '#E2E8F0'} strokeWidth="10" fill="none" />
            <motion.circle
              cx="50"
              cy="50"
              r="40"
              stroke="#8B5CF6"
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
            <span className={`text-xs sm:text-sm font-extrabold tabular-nums font-sans ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
              {fa(daysPassed)} از {fa(totalDays)}
            </span>
            <span className={`text-[10px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>روز کاری</span>
          </div>
        </div>

        <div className="space-y-1.5 flex-1 min-w-0">
          <p className={`text-xs font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>قلم کالا خالص برآوردی پایان ماه</p>
          <div className="flex items-baseline gap-1.5 mt-0.5">
            <span className={`text-base sm:text-lg xl:text-xl font-extrabold tabular-nums whitespace-nowrap font-sans ${
              isDark ? 'text-violet-400' : 'text-violet-700'
            }`}>
              {projected != null ? fa(Math.round(projected)) : '—'}
            </span>
            <span className={`text-[11px] sm:text-xs font-semibold whitespace-nowrap ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              قلم کالا
            </span>
          </div>

          <div className={`pt-2 mt-2 space-y-1.5 border-t text-xs ${isDark ? 'border-white/[0.08]' : 'border-slate-100'}`}>
            <div className="flex justify-between items-center">
              <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>قلم کالا خالص واقعی:</span>
              <span className={`tabular-nums font-bold whitespace-nowrap text-xs sm:text-sm font-sans ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                {fa(Math.round(actualCartons))} <span className="text-[10px] font-normal text-slate-400">قلم کالا</span>
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>نرخ روزانه:</span>
              <strong className={`tabular-nums whitespace-nowrap font-sans ${isDark ? 'text-violet-400' : 'text-violet-700 font-bold'}`}>
                {dailyRate != null ? `${fa(Math.round(dailyRate))} قلم کالا` : '—'}
              </strong>
            </div>
          </div>
        </div>
      </div>

      <p className={`text-[10px] leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
        بر مبنای میانگین قلم کالای خالص هر روز کاری تا آخرین روز دارای داده.
      </p>
    </div>
  )
}

export const RealKpiStrip = KpiGrid12
