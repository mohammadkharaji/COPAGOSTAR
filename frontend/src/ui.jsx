import { useEffect, useMemo, useState } from 'react'
import { fa } from './format'
import { useAppearance } from './AppearanceContext'
import { FocusLensModal, FocusLensTrigger, useCardFocusLens } from './components/CardFocusLens'
import {
  DashboardStatsSkeleton,
  EmptyFiltersState,
  InlineSparkline,
  NumberFlowValue,
  SegmentedMeter,
  SlidingTabs,
} from './components/ModernDashboardPrimitives'

export {
  DashboardStatsSkeleton,
  EmptyFiltersState,
  InlineSparkline,
  NumberFlowValue,
  SegmentedMeter,
  SlidingTabs,
}

export const pct = (v, d = 1) => (v == null ? '—' : `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: d }).format(v * 100)}٪`)
export const rial = (v) => fa(v)

export const GLASS_TOOLTIP_STYLE = {
  light: {
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    backdropFilter: 'blur(20px)',
    WebkitBackdropFilter: 'blur(20px)',
    border: '1px solid rgba(255, 255, 255, 0.9)',
    borderRadius: '14px',
    boxShadow: '0 8px 32px rgba(15, 23, 42, 0.08)',
    color: '#0F172A',
  },
  dark: {
    backgroundColor: 'rgba(22, 27, 38, 0.82)',
    backdropFilter: 'blur(20px)',
    WebkitBackdropFilter: 'blur(20px)',
    border: '1px solid rgba(255, 255, 255, 0.12)',
    borderRadius: '14px',
    boxShadow: '0 12px 40px rgba(0, 0, 0, 0.45)',
    color: '#F5F5F7',
  },
}

export function AppleKpiCard({ label, value, unit, icon: Icon, tone = 'teal' }) {
  const { isDark } = useAppearance()
  const tones = {
    blue: isDark ? 'bg-sky-500/15 text-sky-400 border border-sky-500/25' : 'bg-sky-50 text-sky-700',
    teal: isDark ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25' : 'bg-emerald-50 text-emerald-700',
    amber: isDark ? 'bg-amber-500/15 text-amber-400 border border-amber-500/25' : 'bg-amber-50 text-amber-700',
    violet: isDark ? 'bg-purple-500/15 text-purple-400 border border-purple-500/25' : 'bg-purple-50 text-purple-700',
    pink: isDark ? 'bg-pink-500/15 text-pink-400 border border-pink-500/25' : 'bg-pink-50 text-pink-700',
    green: isDark ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25' : 'bg-emerald-50 text-emerald-700',
    red: isDark ? 'bg-rose-500/15 text-rose-400 border border-rose-500/25' : 'bg-rose-50 text-rose-700',
  }
  return (
    <div
      className="apple-kpi-card sr-surface-card sr-hover-lift rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between text-right min-w-0 transition-[transform,box-shadow,border-color] duration-200 ease-[var(--ease-out)]"
    >
      <div className="flex items-center justify-between gap-2 mb-2 min-w-0">
        <span className="text-xs font-medium truncate min-w-0 text-[var(--sr-text-secondary)]">{label}</span>
        <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${tones[tone] || tones.teal}`}>
          {Icon ? <Icon size={15} /> : null}
        </div>
      </div>
      <div className="min-w-0">
        <div
          title={typeof value === 'string' || typeof value === 'number' ? String(value) : undefined}
          className={`sr-num-display max-w-full truncate ${
            String(value ?? '').length > 13
              ? 'text-sm sm:text-[15px] xl:text-base'
              : 'text-base sm:text-xl'
          } font-bold leading-snug text-[var(--sr-text-primary)]`}
        >
          {value}
        </div>
        <div className="text-xs mt-0.5 truncate text-[var(--sr-text-secondary)]">{unit}</div>
      </div>
    </div>
  )
}

export function AppleCard({ title, subtitle, badge, action, children, className = '', goldAccent = false, focusable = true }) {
  const { isDark } = useAppearance()
  const { isFocused } = useCardFocusLens()
  const [lensOpen, setLensOpen] = useState(false)
  const canFocus = Boolean(focusable && title && !isFocused)

  return (
    <>
      <div
        className={`apple-card sr-surface-card relative rounded-2xl sm:rounded-3xl p-4 sm:p-6 overflow-hidden w-full max-w-full min-w-0 transition-[border-color,box-shadow] duration-200 ${className}`}
      >
        {goldAccent && (
          <div className="absolute top-0 inset-x-6 h-[1.5px] pointer-events-none bg-gradient-to-l from-amber-500/0 via-amber-400/75 to-emerald-400/60" />
        )}
        {(title || subtitle || badge || action || canFocus) && (
          <div className="flex items-start justify-between mb-4 flex-wrap gap-2.5 min-w-0">
            <div className="min-w-0 flex-1">
              {title && <h2 className={`text-sm sm:text-base font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>{title}</h2>}
              {subtitle && <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{subtitle}</p>}
            </div>
            <div className={`flex items-center flex-wrap gap-2 min-w-0 max-w-full ${action || badge ? 'w-full sm:w-auto' : 'shrink-0'}`}>
              {badge && (
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 ${
                  goldAccent
                    ? isDark ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30' : 'bg-amber-50 text-amber-700 border border-amber-200'
                    : isDark ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                }`}>
                  {badge}
                </span>
              )}
              {action}
              {canFocus && <FocusLensTrigger onClick={() => setLensOpen(true)} />}
            </div>
          </div>
        )}
        {children}
      </div>

      {canFocus && (
        <FocusLensModal
          open={lensOpen}
          onClose={() => setLensOpen(false)}
          title={title}
          subtitle={subtitle}
          badge={badge}
          headerActions={action}
        >
          {children}
        </FocusLensModal>
      )}
    </>
  )
}

export function Kpi({ label, value, unit, tone, hint }) {
  return (
    <div className={`kpi ${tone ?? ''}`}>
      <span className="kpi-label">{label}</span>
      <strong className="kpi-value">{value}</strong>
      <span className="kpi-unit">{unit}</span>
      {hint && <span className="kpi-hint">{hint}</span>}
    </div>
  )
}

export function ChartTip({ active, payload, label, labelFn, unit, valueFn }) {
  const { isDark } = useAppearance()
  if (!active || !payload?.length) return null
  return (
    <div
      className={`tip sr-liquid-glass-heavy ${
        isDark
          ? 'border border-white/[0.12] text-slate-100'
          : 'border border-white/90 text-slate-900'
      }`}
    >
      <b className="block mb-1 font-bold">{labelFn ? labelFn(label) : label}</b>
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
          <div key={p.dataKey} className="flex items-center gap-1.5 py-0.5 text-xs">
            <i style={{ background: p.color || p.fill }} className="w-2 h-2 rounded-xs inline-block ml-1.5 shrink-0" />
            <span className={`font-medium ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>{p.name}:</span>
            <span className={`font-bold tabular-nums ${isDark ? 'text-white' : 'text-slate-900'}`}>{displayVal}</span>
            {unit && <span className={`text-xs font-normal ${isDark ? 'text-slate-300' : 'text-slate-500'}`}>{unit}</span>}
          </div>
        )
      })}
    </div>
  )
}

export function Panel({ title, note, full, children }) {
  return (
    <div className={`panel ${full ? 'full' : ''}`}>
      <div className="panel-head"><h2>{title}</h2>{note && <span>{note}</span>}</div>
      {children}
    </div>
  )
}

export function StatusSkeleton({ rows = 3 }) {
  return <DashboardStatsSkeleton cards={4} rows={rows} />
}

export function Status({ state, onRetry, children }) {
  if (state.error) {
    return (
      <div className="sr-surface-card rounded-2xl p-5 border border-rose-500/25 flex items-center justify-between gap-3 flex-wrap" role="alert">
        <span className="text-sm font-semibold text-rose-600 dark:text-rose-400">دریافت داده ناموفق بود. لطفاً دوباره تلاش کنید.</span>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="sr-pressable min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-bold bg-rose-500/12 text-rose-600 dark:text-rose-300 border border-rose-500/25"
          >
            تلاش مجدد
          </button>
        )}
      </div>
    )
  }
  if (state.loading && !state.data) return <StatusSkeleton />
  if (!state.data) return null
  return children(state.data)
}

export function Toggle({ value, options, onChange, label }) {
  return (
    <div className="seg" role="tablist" aria-label={label}>
      {options.map(([k, v]) => (
        <button key={k} role="tab" aria-selected={value === k} className={value === k ? 'on' : ''} onClick={() => onChange(k)} type="button">{v}</button>
      ))}
    </div>
  )
}

const cell = (c, r) => (c.value ? c.value(r) : c.render(r))
const csvEscape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`

function downloadCsv(name, columns, rows) {
  const head = columns.map((c) => csvEscape(c.unit ? `${c.label} (${c.unit})` : c.label)).join(',')
  const body = rows.map((r) => columns.map((c) => csvEscape(cell(c, r))).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob(['﻿' + head + '\r\n' + body], { type: 'text/csv;charset=utf-8' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: `${name}.csv` })
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

// columns: { label, render, value?, unit? } — value is the raw sortable/exportable number (or text); unit is added to the CSV header.
export function Table({ columns, rows, onRow, highlight, rowClassName, name = 'گزارش', pageSize, footer }) {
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
  // Optional client-side paging: search, sort and CSV still work on all rows; only the rendered slice is paged.
  useEffect(() => { setPage(0) }, [rows, q, sort])
  const pages = pageSize ? Math.max(1, Math.ceil(shown.length / pageSize)) : 1
  const cur = Math.min(page, pages - 1)
  const visible = pageSize ? shown.slice(cur * pageSize, (cur + 1) * pageSize) : shown
  const nextSort = (i) => setSort((s) => (!s || s.i !== i ? { i, dir: 'desc' } : s.dir === 'desc' ? { i, dir: 'asc' } : null))
  if (!rows.length) {
    return (
      <div className="my-2">
        <EmptyFiltersState
          compact
          title="داده‌ای برای این فیلترها وجود ندارد."
          description="فیلترها یا بازه زمانی انتخاب‌شده را تغییر دهید تا نتایج نمایش داده شوند."
        />
      </div>
    )
  }
  return (
    <div className="smart-table-surface p-3 sm:p-4 my-2 transition-colors">
      <div className="tbl-tools flex items-center justify-between gap-3 mb-3 flex-wrap">
        {rows.length > 6 && (
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="جستجو در جدول…"
            aria-label="جستجو در جدول"
            className="rounded-xl px-3 py-1.5 text-xs bg-black/[0.04] dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-[#1D1D1F] dark:text-[#F5F5F7] focus:outline-none focus:ring-2 focus:ring-emerald-500/25"
          />
        )}
        <span className="tbl-count text-xs text-[var(--sr-text-secondary)] tabular-nums font-semibold ms-auto">
          {q ? `${fa(shown.length)} از ${fa(rows.length)} ردیف` : `${fa(rows.length)} ردیف`}
        </span>
        <button
          type="button"
          className="sr-pressable min-h-[40px] rounded-xl px-3.5 py-1.5 text-xs font-bold bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-700 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/25 dark:text-emerald-300 border border-emerald-600/25 dark:border-emerald-500/30 transition-colors cursor-pointer"
          onClick={() => downloadCsv(name, columns, shown)}
        >
          خروجی CSV (اکسل)
        </button>
      </div>

      {/* Mobile card stack (<768px) to avoid 900px horizontal scrolling */}
      <div className="md:hidden space-y-2.5">
        {visible.map((r, i) => (
          <div
            key={r.id ?? r.code ?? r.customer_code ?? r.product_code ?? i}
            onClick={onRow ? () => onRow(r) : undefined}
            className={`sr-surface-card rounded-2xl p-3.5 space-y-2 transition-colors ${
              rowClassName ? rowClassName(r, i) : ''
            } ${highlight?.(r) ? 'ring-1 ring-emerald-500/40' : ''} ${onRow ? 'sr-pressable cursor-pointer' : ''}`}
          >
            <div className="flex items-start justify-between gap-2 pb-2 border-b border-[var(--sr-border-subtle)] min-w-0">
              <div className="text-xs font-extrabold text-[var(--sr-text-primary)] min-w-0 break-words">{columns[0]?.render(r)}</div>
              {columns[1] && (
                <div className="sr-num-inline text-xs font-bold text-emerald-700 dark:text-emerald-400 text-left shrink-0">
                  {columns[1].render(r)}
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
              {columns.slice(2).map((c) => (
                <div key={c.label} className="min-w-0">
                  <span className="block text-xs text-[var(--sr-text-secondary)] truncate">{c.label}</span>
                  <span className="font-semibold text-[var(--sr-text-primary)] tabular-nums break-words block">{c.render(r)}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
        {!shown.length && (
          <div className="py-3">
            <EmptyFiltersState
              compact
              variant="search"
              title="ردیفی با این جستجو پیدا نشد."
              description="عبارت جستجو را پاک کنید یا کلمه دیگری وارد کنید."
              actionLabel="پاک کردن جستجو"
              onReset={() => setQ('')}
            />
          </div>
        )}
      </div>

      <div className="hidden md:block table-wrap w-full overflow-x-auto exec-hover-scrollbar rounded-2xl" tabIndex={0} role="region" aria-label={`جدول ${name}`}>
        <table className="w-full min-w-full text-right border-collapse tabular-nums">
          <thead>
            <tr>
              {columns.map((c, i) => (
                <th key={c.label} className="whitespace-nowrap select-none" aria-sort={sort?.i === i ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                  <button type="button" className="th-sort min-h-[36px] font-bold flex items-center gap-1 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors cursor-pointer" onClick={() => nextSort(i)}>
                    <span>{c.label}</span>
                    <span aria-hidden="true" className="text-emerald-700 dark:text-emerald-400">{sort?.i === i ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((r, i) => (
              <tr key={r.id ?? r.code ?? r.customer_code ?? r.product_code ?? i} className={`transition-colors ${rowClassName ? rowClassName(r, i) : ''} ${highlight?.(r) ? 'sel' : ''}`} onClick={onRow ? () => onRow(r) : undefined} style={onRow ? undefined : { cursor: 'default' }}>
                {columns.map((c) => <td key={c.label} className="whitespace-nowrap">{c.render(r)}</td>)}
              </tr>
            ))}
          </tbody>
          {footer && rows.length > 0 && (
            <tfoot>
              <tr className="font-extrabold bg-black/[0.04] dark:bg-white/[0.05] border-t-2 border-black/[0.08] dark:border-white/10 text-[#1D1D1F] dark:text-[#F5F5F7]">
                {columns.map((c, i) => (
                  <td key={c.label} className="whitespace-nowrap py-3 px-3">
                    {typeof footer[i] === 'function' ? footer[i](rows) : (footer[i] ?? (i === 0 ? 'مجموع' : '—'))}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
        {!shown.length && (
          <div className="py-3">
            <EmptyFiltersState
              compact
              variant="search"
              title="ردیفی با این جستجو پیدا نشد."
              description="عبارت جستجو را پاک کنید یا کلمه دیگری وارد کنید."
              actionLabel="پاک کردن جستجو"
              onReset={() => setQ('')}
            />
          </div>
        )}
      </div>

      {pageSize && shown.length > pageSize && (
        <div className="toolbar flex items-center justify-between gap-3 mt-3 pt-3 border-t border-black/[0.04] dark:border-white/5">
          <button
            className="sr-pressable min-h-[40px] text-xs font-semibold px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] dark:text-slate-200 border border-slate-200 dark:border-white/10 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            type="button"
            disabled={cur === 0}
            onClick={() => setPage(cur - 1)}
          >
            صفحهٔ قبل
          </button>
          <span className="tbl-count text-xs text-[var(--sr-text-secondary)] tabular-nums" role="status" aria-live="polite">
            صفحهٔ {fa(cur + 1)} از {fa(pages)} · ردیف {fa(cur * pageSize + 1)} تا {fa(Math.min((cur + 1) * pageSize, shown.length))} از {fa(shown.length)}
          </span>
          <button
            className="sr-pressable min-h-[40px] text-xs font-semibold px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] dark:text-slate-200 border border-slate-200 dark:border-white/10 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            type="button"
            disabled={cur + 1 >= pages}
            onClick={() => setPage(cur + 1)}
          >
            صفحهٔ بعد
          </button>
        </div>
      )}
    </div>
  )
}
