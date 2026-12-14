import { useMemo, useState } from 'react'
import { useApi } from '../api'
import { useAppearance } from '../AppearanceContext'
import { fa, monthName } from '../format'

const pct = (v) =>
  v == null
    ? '—'
    : `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }).format(v * 100)}٪`

export const DEFAULT_SHARE_OPTIONS = [
  ['branch', 'شعبه'],
  ['region', 'منطقه'],
  ['brand', 'برند'],
  ['main_group', 'گروه کالا'],
  ['grade', 'گرید مشتری'],
]

export default function ShareHorizontalBarCard({
  p,
  defaultBy = 'branch',
  options = DEFAULT_SHARE_OPTIONS,
  labelFormatter,
}) {
  const { isDark } = useAppearance()
  const [by, setBy] = useState(defaultBy)
  const r = useApi('/breakdown', { ...p, by, limit: 40 })

  const slices = useMemo(() => {
    const rows = r.data ?? []
    const pos = rows
      .filter((x) => x.sum_rial_vat > 0)
      .sort((a, b) => b.sum_rial_vat - a.sum_rial_vat)
    const fmt = labelFormatter
      ? (x) => labelFormatter(x, by)
      : (x) => (by === 'month' ? monthName(String(x.key)) : String(x.key))
    const top = pos.slice(0, 8).map((x) => ({ name: fmt(x), value: x.sum_rial_vat }))
    const rest = pos.slice(8).reduce((s, x) => s + x.sum_rial_vat, 0)
    if (rest > 0) top.push({ name: 'سایر', value: rest })
    return top
  }, [r.data, by, labelFormatter])

  const total = slices.reduce((s, x) => s + x.value, 0)
  const maxVal = slices.reduce((m, x) => Math.max(m, x.value), 0) || 1

  return (
    <div
      className={`rounded-[24px] p-5 sm:p-6 flex flex-col justify-between h-full border transition-colors ${
        isDark
          ? 'bg-[var(--sr-bg-surface)] border-white/[0.06] shadow-[0_8px_30px_rgba(0,0,0,0.35)] text-slate-100'
          : 'bg-white border-slate-200/90 shadow-[0_4px_24px_rgba(15,23,42,0.05)] text-slate-900'
      }`}
    >
      <div>
        <div className="flex items-center justify-between mb-3 gap-2">
          <h2 className={`text-base font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
            سهم از فروش
          </h2>
          <span className={`text-xs tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            جمع: {fa(Math.round(total / 1e9))} میلیارد ریال
          </span>
        </div>

        <div
          className={`flex items-center gap-1 p-1 rounded-xl overflow-x-auto no-scrollbar mb-4 border ${
            isDark ? 'bg-white/[0.04] border-white/[0.06]' : 'bg-slate-100 border-slate-200/80'
          }`}
          role="tablist"
        >
          {options.map(([k, label]) => {
            const active = by === k
            return (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setBy(k)}
                className={`relative min-h-[44px] sm:min-h-0 px-3 sm:px-2.5 py-2 sm:py-1 rounded-lg text-xs font-semibold transition-colors shrink-0 cursor-pointer flex items-center ${
                  active
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : isDark
                      ? 'text-slate-400 hover:text-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            )
          })}
        </div>

        {r.loading && !slices.length ? (
          <div className="space-y-2.5 py-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className={`h-7 rounded-lg animate-pulse ${isDark ? 'bg-white/[0.05]' : 'bg-slate-100'}`} />
            ))}
          </div>
        ) : !slices.length ? (
          <div className={`text-center py-10 text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
            داده‌ای برای این فیلترها وجود ندارد.
          </div>
        ) : (
          <ul className="space-y-2.5">
            {slices.map((s) => {
              const share = total > 0 ? s.value / total : 0
              const widthPct = Math.max(4, Math.round((s.value / maxVal) * 100))
              const isOther = s.name === 'سایر'
              return (
                <li key={s.name} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className={`font-medium truncate ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                      {s.name}
                    </span>
                    <span className="flex items-center gap-2 shrink-0 tabular-nums font-sans">
                      <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>
                        {fa(Math.round(s.value / 1e9))} م.ر
                      </span>
                      <span className={`font-bold w-11 text-left ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                        {pct(share)}
                      </span>
                    </span>
                  </div>
                  <div className={`w-full h-2 rounded-full overflow-hidden ${isDark ? 'bg-white/[0.06]' : 'bg-slate-100'}`}>
                    <div
                      className={`h-full rounded-full transition-colors duration-300 ${
                        isOther
                          ? isDark ? 'bg-slate-500/70' : 'bg-slate-400'
                          : isDark ? 'bg-emerald-500/85' : 'bg-emerald-600'
                      }`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
