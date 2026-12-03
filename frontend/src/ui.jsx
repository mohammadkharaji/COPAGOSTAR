import { useEffect, useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { Search, Download, ChevronLeft, ChevronRight } from 'lucide-react'
import { fa } from './format'
import { useAppearance } from './AppearanceContext'

export const pct = (v, d = 1) => (v == null ? '—' : `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: d }).format(v * 100)}٪`)
export const rial = (v) => fa(v)

const TONE_MAP = {
  blue: {
    light: 'bg-[#0A84FF]/10 text-[#0A84FF] border border-[#0A84FF]/20',
    dark: 'bg-[#0A84FF]/18 text-[#60A5FA] border border-[#0A84FF]/30',
  },
  teal: {
    light: 'bg-[#16A34A]/10 text-[#16A34A] border border-[#16A34A]/20',
    dark: 'bg-[#30D158]/16 text-[#30D158] border border-[#30D158]/28',
  },
  green: {
    light: 'bg-[#16A34A]/10 text-[#16A34A] border border-[#16A34A]/20',
    dark: 'bg-[#30D158]/16 text-[#30D158] border border-[#30D158]/28',
  },
  emerald: {
    light: 'bg-[#16A34A]/10 text-[#16A34A] border border-[#16A34A]/20',
    dark: 'bg-[#30D158]/16 text-[#30D158] border border-[#30D158]/28',
  },
  amber: {
    light: 'bg-[#FF9F0A]/12 text-[#D97706] border border-[#FF9F0A]/25',
    dark: 'bg-[#FF9F0A]/16 text-[#FF9F0A] border border-[#FF9F0A]/30',
  },
  gold: {
    light: 'bg-[#FF9F0A]/12 text-[#D97706] border border-[#FF9F0A]/25',
    dark: 'bg-[#FF9F0A]/16 text-[#FF9F0A] border border-[#FF9F0A]/30',
  },
  violet: {
    light: 'bg-[#BF5AF2]/10 text-[#9333EA] border border-[#BF5AF2]/20',
    dark: 'bg-[#BF5AF2]/16 text-[#D8B4FE] border border-[#BF5AF2]/30',
  },
  purple: {
    light: 'bg-[#BF5AF2]/10 text-[#9333EA] border border-[#BF5AF2]/20',
    dark: 'bg-[#BF5AF2]/16 text-[#D8B4FE] border border-[#BF5AF2]/30',
  },
  pink: {
    light: 'bg-pink-500/10 text-pink-600 border border-pink-500/20',
    dark: 'bg-pink-500/16 text-pink-400 border border-pink-500/30',
  },
  red: {
    light: 'bg-[#FF453A]/10 text-[#DC2626] border border-[#FF453A]/20',
    dark: 'bg-[#FF453A]/16 text-[#FF6961] border border-[#FF453A]/30',
  },
  neutral: {
    light: 'bg-slate-500/10 text-slate-600 border border-slate-500/15',
    dark: 'bg-white/10 text-slate-300 border border-white/15',
  },
}

export function GlassBadge({ children, tone = 'blue', className = '' }) {
  const { isDark } = useAppearance()
  const style = TONE_MAP[tone] || TONE_MAP.blue
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold backdrop-blur-md tabular-nums ${
        isDark ? style.dark : style.light
      } ${className}`}
    >
      {children}
    </span>
  )
}

export function GlassKpiCard({
  label,
  value,
  unit,
  icon: Icon,
  tone = 'blue',
  delta,
  deltaLabel,
  onClick,
  rial: rialAmount, // Rial figure: compact single-line headline, exact figure in the subtitle
}) {
  const { isDark } = useAppearance()
  const isRial = rialAmount !== undefined
  if (isRial) {
    value = rialAmount == null ? '—' : `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }).format(rialAmount / 1e9)} م.ر`
    const plain = !unit || unit === 'ریال' || String(unit).includes('میلیارد ریال')
    unit = (
      <>
        {rialAmount != null && <span className="block">{fa(rialAmount)} ریال</span>}
        {!plain && <span className="block">{unit}</span>}
      </>
    )
  }
  const iconTone = (TONE_MAP[tone] || TONE_MAP.blue)[isDark ? 'dark' : 'light']
  const Tag = onClick ? 'button' : 'div'

  return (
    <motion.div whileHover={{ y: -2 }} transition={{ duration: 0.2 }} className="h-full">
      <Tag
        type={onClick ? 'button' : undefined}
        onClick={onClick}
        className={`glass-surface apple-kpi-card w-full h-full rounded-3xl p-5 sm:p-6 flex flex-col justify-between text-right transition-all duration-200 ${
          onClick ? 'cursor-pointer hover:scale-[1.005]' : ''
        } ${
          isDark
            ? 'hover:border-white/20 hover:bg-[#202737]/75'
            : 'hover:bg-white/85'
        }`}
      >
        <div className="flex items-start justify-between gap-3 mb-3">
          <span className={`text-xs font-semibold leading-snug ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
            {label}
          </span>
          {Icon && (
            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 backdrop-blur-md ${iconTone}`}>
              <Icon size={18} />
            </div>
          )}
        </div>

        <div className="my-1 min-w-0">
          <div className={`font-bold tracking-tight tabular-nums leading-snug ${isRial ? 'text-xl sm:text-2xl whitespace-nowrap' : 'text-2xl sm:text-3xl break-words'} ${isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'}`}>
            {value}
          </div>
        </div>

        <div className="mt-2 flex items-center justify-between gap-2 flex-wrap">
          {delta != null && (
            <GlassBadge tone={delta >= 0 ? 'green' : 'red'}>
              {delta >= 0 ? '+' : ''}{typeof delta === 'number' ? pct(delta) : delta}
            </GlassBadge>
          )}
          <span className={`text-[11px] font-medium ${isRial ? 'tabular-nums' : 'truncate'} ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {deltaLabel || unit}
          </span>
        </div>
      </Tag>
    </motion.div>
  )
}

export const AppleKpiCard = GlassKpiCard

export function GlassCard({ title, subtitle, badge, action, children, className = '', goldAccent = false, elevated = false }) {
  const { isDark } = useAppearance()
  return (
    <div
      className={`${elevated ? 'glass-elevated' : 'glass-surface'} apple-card relative rounded-3xl transition-all p-5 sm:p-6 overflow-hidden w-full max-w-full ${className}`}
    >
      {goldAccent && (
        <div className="absolute top-0 inset-x-8 h-[2px] pointer-events-none bg-gradient-to-l from-[#FF9F0A]/0 via-[#FF9F0A]/80 to-[#0A84FF]/60" />
      )}
      {(title || subtitle || badge || action) && (
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2.5">
          <div>
            {title && (
              <h2 className={`text-sm sm:text-base font-bold tracking-tight ${isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'}`}>
                {title}
              </h2>
            )}
            {subtitle && (
              <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                {subtitle}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {badge && (
              <GlassBadge tone={goldAccent ? 'gold' : 'blue'}>
                {badge}
              </GlassBadge>
            )}
            {action}
          </div>
        </div>
      )}
      {children}
    </div>
  )
}

export const AppleCard = GlassCard

export function Kpi({ label, value, unit, tone, hint }) {
  return (
    <div className={`kpi glass-surface rounded-3xl p-5 ${tone ?? ''}`}>
      <span className="kpi-label">{label}</span>
      <strong className="kpi-value tabular-nums">{value}</strong>
      <span className="kpi-unit">{unit}</span>
      {hint && <span className="kpi-hint">{hint}</span>}
    </div>
  )
}

export function GlassTooltip({ active, payload, label, labelFn, unit, valueFn }) {
  const { isDark } = useAppearance()
  if (!active || !payload?.length) return null
  return (
    <div className="glass-tooltip px-3.5 py-2.5 text-right min-w-[170px] z-50" dir="rtl">
      <b className={`block mb-1.5 text-xs font-bold pb-1 border-b ${
        isDark ? 'border-white/10 text-slate-100' : 'border-slate-200/70 text-slate-900'
      }`}>
        {labelFn ? labelFn(label) : label}
      </b>
      <div className="space-y-1">
        {payload.map((p) => {
          let displayVal
          if (valueFn) {
            displayVal = valueFn(p.value, p)
          } else if (typeof p.value === 'number') {
            if (p.value !== 0 && (Math.abs(p.value) < 10 || p.value % 1 !== 0)) {
              displayVal = Number(p.value).toLocaleString('fa-IR', { maximumFractionDigits: 2 })
            } else {
              displayVal = fa(p.value)
            }
          } else {
            displayVal = fa(p.value)
          }
          return (
            <div key={p.dataKey || p.name} className="flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-1.5">
                <i style={{ background: p.color || p.fill }} className="w-2 h-2 rounded-full inline-block shrink-0" />
                <span className={isDark ? 'text-slate-300' : 'text-slate-600'}>{p.name}:</span>
              </div>
              <span className={`font-bold tabular-nums ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {displayVal}
                {unit && <span className={`text-[10.5px] font-normal mr-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{unit}</span>}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export const ChartTip = GlassTooltip

// For Recharts' default <Tooltip contentStyle>: same glass look as GlassTooltip, theme via CSS vars.
export const GLASS_TOOLTIP_STYLE = {
  background: 'var(--chart-tooltip-bg)',
  backdropFilter: 'blur(20px) saturate(180%)',
  border: '1px solid var(--chart-tooltip-border)',
  borderRadius: '1rem',
  boxShadow: 'var(--glass-elevated-shadow)',
  color: 'var(--chart-tooltip-text)',
  fontSize: '12px',
  direction: 'rtl',
  fontFamily: 'Vazirmatn, sans-serif',
}

export function Panel({ title, note, full, children }) {
  const { isDark } = useAppearance()
  return (
    <div className={`panel glass-surface rounded-3xl p-5 sm:p-6 ${full ? 'full' : ''}`}>
      <div className="panel-head flex items-baseline justify-between gap-2 mb-3">
        <h2 className={`text-base font-bold ${isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'}`}>{title}</h2>
        {note && <span className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{note}</span>}
      </div>
      {children}
    </div>
  )
}

export function Status({ state, children }) {
  const { isDark } = useAppearance()
  if (state.error) {
    return (
      <div
        role="alert"
        className={`rounded-2xl p-4 text-xs font-semibold border backdrop-blur-xl ${
          isDark
            ? 'bg-[#FF453A]/15 border-[#FF453A]/30 text-[#FF6961]'
            : 'bg-[#FF453A]/10 border-[#FF453A]/25 text-[#DC2626]'
        }`}
      >
        دریافت داده ناموفق بود.
      </div>
    )
  }
  if (state.loading && !state.data) {
    return (
      <div className="glass-surface rounded-2xl p-5 flex items-center gap-3 text-xs font-medium" role="status">
        <div className="w-4 h-4 rounded-full border-2 border-[#0A84FF]/30 border-t-[#0A84FF] animate-spin" />
        <span className={isDark ? 'text-slate-300' : 'text-slate-600'}>در حال بارگذاری…</span>
      </div>
    )
  }
  if (!state.data) return null
  return children(state.data)
}

export function Toggle({ value, options, onChange, label }) {
  const { isDark } = useAppearance()
  return (
    <div
      className={`seg inline-flex items-center p-1 rounded-full border backdrop-blur-xl ${
        isDark
          ? 'bg-white/[0.05] border-white/[0.09]'
          : 'bg-slate-900/[0.04] border-slate-900/[0.06]'
      }`}
      role="tablist"
      aria-label={label}
    >
      {options.map(([k, v]) => {
        const active = value === k
        return (
          <button
            key={k}
            role="tab"
            aria-selected={active}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
              active
                ? 'on bg-[#0A84FF] text-white shadow-[0_2px_10px_rgba(10,132,255,0.35)]'
                : isDark
                ? 'text-slate-400 hover:text-slate-100'
                : 'text-slate-600 hover:text-slate-900'
            }`}
            onClick={() => onChange(k)}
            type="button"
          >
            {v}
          </button>
        )
      })}
    </div>
  )
}

const cell = (c, r) => (c.value ? c.value(r) : c.render(r))
const csvEscape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`

function downloadCsv(name, columns, rows) {
  const head = columns.map((c) => csvEscape(c.unit ? `${c.label} (${c.unit})` : c.label)).join(',')
  const body = rows.map((r) => columns.map((c) => csvEscape(cell(c, r))).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob(['\ufeff' + head + '\r\n' + body], { type: 'text/csv;charset=utf-8' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: `${name}.csv` })
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

// columns: { label, render, value?, unit? }
export function GlassTable({ columns, rows, onRow, highlight, rowClassName, name = 'گزارش', pageSize, footer }) {
  const { isDark } = useAppearance()
  const [q, setQ] = useState('')
  const [sort, setSort] = useState(null)
  const [page, setPage] = useState(0)

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    let out = needle
      ? rows.filter((r) => columns.map((c) => `${c.render(r)} ${c.value ? c.value(r) : ''}`).join(' ').toLowerCase().includes(needle))
      : rows
    if (sort) {
      const c = columns[sort.i]
      const dir = sort.dir === 'asc' ? 1 : -1
      out = [...out].sort((a, b) => {
        const x = cell(c, a), y = cell(c, b)
        return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), 'fa')) * dir
      })
    }
    return out
  }, [rows, columns, q, sort])

  useEffect(() => { setPage(0) }, [rows, q, sort])
  const pages = pageSize ? Math.max(1, Math.ceil(shown.length / pageSize)) : 1
  const cur = Math.min(page, pages - 1)
  const visible = pageSize ? shown.slice(cur * pageSize, (cur + 1) * pageSize) : shown
  const nextSort = (i) => setSort((s) => (!s || s.i !== i ? { i, dir: 'desc' } : s.dir === 'desc' ? { i, dir: 'asc' } : null))

  if (!rows.length) {
    return (
      <div className="glass-surface rounded-3xl p-8 text-center text-xs font-medium mt-4" style={{ color: 'var(--text-muted)' }}>
        داده‌ای برای این فیلترها وجود ندارد.
      </div>
    )
  }

  return (
    <div className="smart-table-surface glass-surface rounded-3xl p-4 sm:p-5 my-4 transition-all">
      <div className="tbl-tools flex items-center justify-between gap-3 mb-4 flex-wrap">
        {rows.length > 6 && (
          <div className="relative flex items-center flex-1 max-w-xs min-w-[180px]">
            <Search size={14} className={`absolute right-3 pointer-events-none ${isDark ? 'text-slate-400' : 'text-slate-400'}`} />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="جستجو در جدول…"
              aria-label="جستجو در جدول"
              className={`w-full rounded-full pr-9 pl-3.5 py-2 text-xs font-medium outline-none transition-all border ${
                isDark
                  ? 'bg-white/[0.06] border-white/[0.10] text-slate-100 placeholder:text-slate-500 focus:border-[#0A84FF] focus:ring-2 focus:ring-[#0A84FF]/25'
                  : 'bg-white/75 border-slate-200/70 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#0A84FF] focus:ring-2 focus:ring-[#0A84FF]/20'
              }`}
            />
          </div>
        )}
        <span className={`tbl-count text-xs tabular-nums font-semibold mr-auto ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
          {q ? `${fa(shown.length)} از ${fa(rows.length)} ردیف` : `${fa(rows.length)} ردیف`}
        </span>
        <button
          type="button"
          className={`tbl-export min-h-[40px] inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition-all cursor-pointer border ${
            isDark
              ? 'bg-[#0A84FF]/15 hover:bg-[#0A84FF]/25 text-[#60A5FA] border-[#0A84FF]/30'
              : 'bg-[#0A84FF]/10 hover:bg-[#0A84FF]/18 text-[#0A84FF] border-[#0A84FF]/25'
          }`}
          onClick={() => downloadCsv(name, columns, shown)}
        >
          <Download size={13} />
          <span>خروجی CSV (اکسل)</span>
        </button>
      </div>

      {/* Mobile card stack (<768px) */}
      <div className="md:hidden space-y-2.5">
        {visible.map((r, i) => (
          <div
            key={i}
            onClick={onRow ? () => onRow(r) : undefined}
            className={`rounded-2xl border p-3.5 space-y-2 transition-colors ${
              isDark ? 'border-white/[0.08] bg-white/[0.04]' : 'border-slate-200/60 bg-white/70'
            } ${rowClassName ? rowClassName(r, i) : ''} ${highlight?.(r) ? 'ring-2 ring-[#0A84FF]/40' : ''} ${
              onRow ? 'cursor-pointer active:scale-[0.99]' : ''
            }`}
          >
            <div className={`flex items-start justify-between gap-2 pb-2 border-b ${isDark ? 'border-white/[0.06]' : 'border-slate-200/50'}`}>
              <div className={`text-xs font-extrabold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>{columns[0]?.render(r)}</div>
              {columns[1] && (
                <div className="text-xs font-bold text-[#0A84FF] text-left tabular-nums">
                  {columns[1].render(r)}
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
              {columns.slice(2).map((c) => (
                <div key={c.label} className="min-w-0">
                  <span className={`block text-[11px] truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{c.label}</span>
                  <span className={`font-semibold tabular-nums break-words ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>{c.render(r)}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
        {!shown.length && <div className="empty text-center py-8 text-xs" style={{ color: 'var(--text-muted)' }}>ردیفی با این جستجو پیدا نشد.</div>}
      </div>

      {/* Desktop Modern Glass Table (Zero vertical borders, sticky translucent header, horizontal dividers) */}
      <div className="hidden md:block table-wrap w-full overflow-x-auto exec-hover-scrollbar rounded-2xl" tabIndex={0} role="region" aria-label={`جدول ${name}`}>
        <table className="w-full text-right border-collapse tabular-nums md:min-w-[820px]">
          <thead>
            <tr className={`border-b ${isDark ? 'border-white/[0.08]' : 'border-slate-200/60'}`}>
              {columns.map((c, i) => (
                <th
                  key={c.label}
                  className={`whitespace-nowrap select-none py-3.5 px-4 text-[11.5px] font-bold sticky top-0 z-10 backdrop-blur-xl border-x-0 ${
                    isDark
                      ? 'bg-[#161B26]/85 text-slate-400'
                      : 'bg-white/80 text-slate-500'
                  }`}
                  aria-sort={sort?.i === i ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
                >
                  <button
                    type="button"
                    className="th-sort min-h-[32px] font-bold flex items-center gap-1 hover:text-[#0A84FF] transition-colors cursor-pointer"
                    onClick={() => nextSort(i)}
                  >
                    <span>{c.label}</span>
                    <span aria-hidden="true" className="text-[#0A84FF]">
                      {sort?.i === i ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}
                    </span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className={`divide-y ${isDark ? 'divide-white/[0.05]' : 'divide-slate-200/40'}`}>
            {visible.map((r, i) => (
              <tr
                key={i}
                className={`transition-colors ${
                  highlight?.(r)
                    ? isDark ? 'sel bg-[#0A84FF]/15' : 'sel bg-[#0A84FF]/10'
                    : isDark ? 'hover:bg-white/[0.04]' : 'hover:bg-[#0A84FF]/[0.04]'
                } ${rowClassName ? rowClassName(r, i) : ''}`}
                onClick={onRow ? () => onRow(r) : undefined}
                style={onRow ? { cursor: 'pointer' } : { cursor: 'default' }}
              >
                {columns.map((c) => (
                  <td
                    key={c.label}
                    className={`whitespace-nowrap py-3.5 px-4 text-[13px] border-x-0 ${
                      isDark ? 'text-slate-200' : 'text-slate-800'
                    }`}
                  >
                    {c.render(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {footer && rows.length > 0 && (
            <tfoot>
              <tr className={`font-extrabold border-t ${
                isDark
                  ? 'bg-white/[0.05] border-white/10 text-slate-100'
                  : 'bg-slate-900/[0.03] border-slate-200/60 text-slate-900'
              }`}>
                {columns.map((c, i) => (
                  <td key={c.label} className="whitespace-nowrap py-3.5 px-4">
                    {typeof footer[i] === 'function' ? footer[i](rows) : (footer[i] ?? (i === 0 ? 'مجموع' : '—'))}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
        {!shown.length && <div className="empty text-center py-8 text-xs" style={{ color: 'var(--text-muted)' }}>ردیفی با این جستجو پیدا نشد.</div>}
      </div>

      {pageSize && shown.length > pageSize && (
        <div className={`toolbar flex items-center justify-between gap-3 mt-4 pt-3 border-t ${
          isDark ? 'border-white/[0.06]' : 'border-slate-200/40'
        }`}>
          <button
            className={`min-h-[38px] inline-flex items-center gap-1 text-xs font-bold px-3.5 py-1.5 rounded-full border transition-all cursor-pointer disabled:opacity-40 disabled:cursor-default ${
              isDark
                ? 'bg-white/[0.06] border-white/10 text-slate-200 hover:bg-white/[0.12]'
                : 'bg-white/80 border-slate-200/80 text-slate-800 hover:bg-white'
            }`}
            type="button"
            disabled={cur === 0}
            onClick={() => setPage(cur - 1)}
          >
            <ChevronRight size={14} />
            <span>صفحهٔ قبل</span>
          </button>
          <span className={`tbl-count text-xs tabular-nums font-medium ${isDark ? 'text-slate-400' : 'text-slate-600'}`} role="status" aria-live="polite">
            صفحهٔ {fa(cur + 1)} از {fa(pages)} · ردیف {fa(cur * pageSize + 1)} تا {fa(Math.min((cur + 1) * pageSize, shown.length))} از {fa(shown.length)}
          </span>
          <button
            className={`min-h-[38px] inline-flex items-center gap-1 text-xs font-bold px-3.5 py-1.5 rounded-full border transition-all cursor-pointer disabled:opacity-40 disabled:cursor-default ${
              isDark
                ? 'bg-white/[0.06] border-white/10 text-slate-200 hover:bg-white/[0.12]'
                : 'bg-white/80 border-slate-200/80 text-slate-800 hover:bg-white'
            }`}
            type="button"
            disabled={cur + 1 >= pages}
            onClick={() => setPage(cur + 1)}
          >
            <span>صفحهٔ بعد</span>
            <ChevronLeft size={14} />
          </button>
        </div>
      )}
    </div>
  )
}

export const Table = GlassTable
