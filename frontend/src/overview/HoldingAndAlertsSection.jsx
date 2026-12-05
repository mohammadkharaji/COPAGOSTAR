import { Building2, Target, TrendingDown } from 'lucide-react'
import { useAppearance } from '../AppearanceContext'
import { billions1, fa } from '../format'

export default function HoldingAndAlertsSection({ branchTargets, onNavigate }) {
  const { isDark } = useAppearance()
  const sub = isDark ? 'text-slate-300' : 'text-slate-600'

  const branchRows = (branchTargets?.rows ?? []).filter((r) => !r.synthetic).slice(0, 6)
  if (branchRows.length === 0) return null

  return (
    <div className="h-full">
      <div className="sr-surface-card rounded-2xl sm:rounded-3xl p-5 sm:p-6 h-full">
        <div className="flex items-center justify-between gap-2 mb-4 ps-1">
          <div className="flex items-center gap-2">
            <Target size={18} className="text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-sm sm:text-base font-bold text-[var(--sr-text-primary)]">انحراف شعب از برنامه تارگت (Pace)</h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate?.('branch')}
            className="sr-pressable text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer min-h-[36px] px-2"
          >
            جزئیات شعب ←
          </button>
        </div>
        <div className="divide-y divide-[var(--sr-border-subtle)]">
          {branchRows.map((b) => {
            const ach = Math.round((b.achieved_pct || 0) * 100)
            const barW = Math.min(100, Math.max(0, ach))
            const barClr = b.status === 'on_track' ? 'bg-emerald-600' : b.status === 'watch' ? 'bg-amber-500' : 'bg-rose-600'
            return (
              <div key={b.key} className="py-3 first:pt-1 last:pb-1">
                <div className="flex items-center justify-between gap-2 text-xs mb-1.5 min-w-0">
                  <span className="font-bold flex items-center gap-1.5 text-[var(--sr-text-primary)] min-w-0 truncate">
                    <Building2 size={14} className="opacity-70 shrink-0" />
                    {b.label}
                  </span>
                  <span className="tabular-nums font-bold text-[var(--sr-text-primary)] shrink-0">
                    {fa(ach)}٪ <span className={`text-xs font-normal ${sub}`}>(هدف: {billions1(b.target_rial)} م.ر)</span>
                  </span>
                </div>
                <div className={`h-2 rounded-full overflow-hidden ${isDark ? 'bg-white/[0.07]' : 'bg-slate-200'}`}>
                  <div className={`h-full rounded-full ${barClr}`} style={{ width: `${barW}%` }} />
                </div>
                {b.needed_per_day_rial > 0 && (
                  <div className={`text-xs mt-1.5 flex items-center justify-between gap-2 ${sub}`}>
                    <span className="tabular-nums">سهمیه روزانه باقیمانده: {fa(Math.round(b.needed_per_day_rial))} ریال</span>
                    {b.status === 'behind' && (
                      <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-bold shrink-0">
                        <TrendingDown size={12} /> عقب از برنامه
                      </span>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
