import { AlertTriangle, Calendar, CheckCircle2, Clock } from 'lucide-react'
import { billions1, dayLabel, fa } from '../format'
import { pct } from '../ui'
import { SegmentedMeter } from '../components/ModernDashboardPrimitives'

export const BY = [
  ['branch', 'شعبه'],
  ['regional_manager', 'مدیر ناحیه'],
  ['manager', 'مدیر'],
  ['supervisor', 'سرپرست'],
  ['visitor', 'ویزیتور'],
  ['line', 'لاین'],
  ['group', 'گروه کالا'],
  ['category', 'دسته کالا'],
]

export const FILTERS = [
  ['branch', 'شعبه'],
  ['line', 'لاین'],
  ['regional_manager', 'مدیر ناحیه'],
  ['manager', 'مدیر'],
  ['supervisor', 'سرپرست'],
  ['group', 'گروه کالا'],
  ['category', 'دسته کالا'],
  ['visitor', 'ویزیتور'],
]

export const DRILL_NEXT = {
  branch: 'supervisor',
  regional_manager: 'branch',
  manager: 'supervisor',
  supervisor: 'visitor',
  line: 'branch',
  group: 'category',
  category: 'visitor',
}

export const CHAIN_BY = [
  ['commercial_group', 'گروه تجاری'],
  ['csp', 'فروشگاه'],
  ['region', 'منطقه'],
  ['line', 'لاین'],
  ['zone', 'زون'],
  ['supervisor_1', 'سرپرست ۱'],
  ['supervisor_2', 'سرپرست ۲'],
  ['visitor', 'ویزیتور'],
  ['brand', 'برند'],
  ['group', 'گروه کالا'],
  ['category', 'دسته کالا'],
]

export const CHAIN_DRILL_NEXT = {
  commercial_group: 'csp',
  region: 'commercial_group',
  line: 'commercial_group',
  zone: 'supervisor_1',
  supervisor_1: 'visitor',
  supervisor_2: 'visitor',
  visitor: 'csp',
  csp: 'category',
  brand: 'category',
  group: 'category',
}

export const STATUS = {
  ahead: ['در مسیر یا جلوتر', 'ahead'],
  near: ['کمی عقب‌تر', 'near'],
  behind: ['عقب‌تر از مسیر', 'behind'],
}

export const STATUS_CAPSULES = [
  {
    key: 'ahead',
    title: 'در مسیر یا جلوتر',
    desc: '۱۰۰٪ یا بیشتر از برنامه تا امروز',
    activeDark: 'bg-emerald-500/20 border-emerald-500/50 shadow-[0_0_16px_rgba(16,185,129,0.2)]',
    activeLight: 'bg-emerald-100 border-emerald-400 shadow-sm',
    idleDark: 'bg-emerald-500/10 border-emerald-500/20 hover:bg-emerald-500/15',
    idleLight: 'bg-emerald-50/80 border-emerald-200 hover:bg-emerald-100/60',
    titleDark: 'text-emerald-300',
    titleLight: 'text-emerald-900',
    subDark: 'text-emerald-400/80',
    subLight: 'text-emerald-700',
    numDark: 'text-emerald-300',
    numLight: 'text-emerald-800',
  },
  {
    key: 'near',
    title: 'کمی عقب‌تر',
    desc: '۹۰٪ تا ۱۰۰٪ برنامه تا امروز',
    activeDark: 'bg-amber-500/20 border-amber-500/50 shadow-[0_0_16px_rgba(245,158,11,0.2)]',
    activeLight: 'bg-amber-100 border-amber-400 shadow-sm',
    idleDark: 'bg-amber-500/10 border-amber-500/20 hover:bg-amber-500/15',
    idleLight: 'bg-amber-50/80 border-amber-200 hover:bg-amber-100/60',
    titleDark: 'text-amber-300',
    titleLight: 'text-amber-900',
    subDark: 'text-amber-400/80',
    subLight: 'text-amber-700',
    numDark: 'text-amber-300',
    numLight: 'text-amber-800',
  },
  {
    key: 'behind',
    title: 'عقب‌تر از مسیر',
    desc: 'کمتر از ۹۰٪ برنامه تا امروز',
    activeDark: 'bg-rose-500/20 border-rose-500/50 shadow-[0_0_16px_rgba(244,63,94,0.2)]',
    activeLight: 'bg-rose-100 border-rose-400 shadow-sm',
    idleDark: 'bg-rose-500/10 border-rose-500/20 hover:bg-rose-500/15',
    idleLight: 'bg-rose-50/80 border-rose-200 hover:bg-rose-100/60',
    titleDark: 'text-rose-300',
    titleLight: 'text-rose-900',
    subDark: 'text-rose-400/80',
    subLight: 'text-rose-700',
    numDark: 'text-rose-300',
    numLight: 'text-rose-800',
  },
]

export const bn = (v) => (v == null ? '—' : billions1(v))
export const optLabel = (o) => (typeof o === 'string' ? o : o.label)
export const optValue = (o) => (typeof o === 'string' ? o : o.value)

/**
 * Custom Glassmorphic Dark/Light Chart Tooltip
 */
export function TrajectoryTooltip({ active, payload, label, isDark, isQty = false }) {
  if (!active || !payload?.length) return null

  const row = payload[0]?.payload
  if (!row) return null

  const actual = row.actual != null ? row.actual : null
  const expected = row.expected != null ? row.expected : null
  const delta = actual != null && expected != null ? actual - expected : null
  const unit = isQty ? 'عدد' : 'میلیارد ریال'
  const fmtNum = (v) => (isQty ? fa(Math.round(v)) : fa(Number(v.toFixed(2))))

  return (
    <div
      dir="rtl"
      className={`rounded-2xl p-3.5 shadow-2xl backdrop-blur-xl transition-[background-color,border-color,color,transform,opacity] border text-right min-w-[210px] ${
        isDark
          ? 'bg-[var(--sr-bg-surface)]/95 border-white/10 text-slate-100 shadow-[0_16px_40px_rgba(0,0,0,0.6)]'
          : 'bg-white/95 border-slate-200 text-slate-900 shadow-xl'
      }`}
    >
      <div
        className={`flex items-center justify-between pb-2 mb-2 border-b text-xs font-bold ${
          isDark ? 'border-white/[0.08] text-slate-300' : 'border-slate-100 text-slate-700'
        }`}
      >
        <span className="flex items-center gap-1.5">
          <Calendar size={13} className="text-emerald-400" />
          <span>{dayLabel(label)}</span>
        </span>
        <span
          className={`text-xs font-mono px-2 py-0.5 rounded-full ${
            isDark ? 'bg-white/[0.06] text-slate-400' : 'bg-slate-100 text-slate-600'
          }`}
        >
          {label}
        </span>
      </div>

      <div className="space-y-2 text-xs">
        <div className="flex items-center justify-between gap-3">
          <span className={`flex items-center gap-1.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
            <span>تحقق تجمعی:</span>
          </span>
          <b className={`font-sans font-bold tabular-nums ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
            {actual != null ? `${fmtNum(actual)} ${unit}` : '—'}
          </b>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className={`flex items-center gap-1.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            <span className="w-2 h-2 rounded-full bg-slate-400 shrink-0" />
            <span>مسیر مورد انتظار:</span>
          </span>
          <b className={`font-sans font-bold tabular-nums ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
            {expected != null ? `${fmtNum(expected)} ${unit}` : '—'}
          </b>
        </div>

        {delta != null && (
          <div
            className={`flex items-center justify-between gap-3 pt-1.5 border-t text-xs ${
              isDark ? 'border-white/[0.06]' : 'border-slate-100'
            }`}
          >
            <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>اختلاف تجمعی:</span>
            <span
              className={`font-sans font-bold tabular-nums ${
                delta >= 0
                  ? isDark
                    ? 'text-emerald-400'
                    : 'text-emerald-700'
                  : isDark
                  ? 'text-rose-400'
                  : 'text-rose-700'
              }`}
            >
              {delta >= 0 ? '+' : ''}
              {fmtNum(delta)} {unit}
            </span>
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * Status Badge Component
 */
export function StatusBadge({ status, isDark }) {
  if (!status) return <span className={`text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>—</span>

  const isAhead = status === 'ahead'
  const isNear = status === 'near'
  const [text] = STATUS[status] ?? ['—', '']

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${
        isAhead
          ? isDark
            ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-400'
            : 'bg-emerald-50 border border-emerald-200 text-emerald-800'
          : isNear
          ? isDark
            ? 'bg-amber-500/15 border border-amber-500/30 text-amber-400'
            : 'bg-amber-50 border border-amber-200 text-amber-800'
          : isDark
          ? 'bg-rose-500/15 border border-rose-500/30 text-rose-400'
          : 'bg-rose-50 border border-rose-200 text-rose-800'
      }`}
    >
      {text}
    </span>
  )
}

/**
 * Target Progress Mini-Bar with Expected Pace Marker (Segmented Meter)
 */
export function TargetProgressBar({ value, expected, isDark }) {
  return (
    <SegmentedMeter
      value={value}
      expected={expected}
      segments={12}
      maxScale={1.2}
      isDark={isDark}
      label={value != null ? pct(value) : undefined}
      title={`تحقق: ${pct(value)} · انتظار تا امروز: ${pct(expected)} · مرجع ۱۰۰٪`}
      compact
    />
  )
}

/**
 * TargetPage (تحقق تارگت و بودجه)
 */
