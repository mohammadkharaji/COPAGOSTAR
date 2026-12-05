import { Building2, Target, TrendingDown } from 'lucide-react'
import { useAppearance } from '../AppearanceContext'
import { billions1, fa } from '../format'

export default function HoldingAndAlertsSection({ branchTargets, onNavigate }) {
  const { isDark } = useAppearance()
  const card = isDark
    ? 'bg-[#0F1412] border-white/[0.07] text-slate-100'
    : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
  const sub = isDark ? 'text-slate-400' : 'text-slate-600'

  const branchRows = (branchTargets?.rows ?? []).filter((r) => !r.synthetic).slice(0, 6)
  if (branchRows.length === 0) return null

  return (
    <div className="h-full">
      <div className={`rounded-2xl border p-4 sm:p-5 h-full ${card}`}>
        <div className="flex items-center justify-between gap-2 mb-3 pl-9">
          <div className="flex items-center gap-2">
            <Target size={18} className="text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-sm sm:text-base font-bold">انحراف شعب از برنامه تارگت (Pace)</h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate?.('branch')}
            className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer min-h-[36px]"
          >
            جزئیات شعب ←
          </button>
        </div>
        <div className="space-y-2.5">
          {branchRows.map((b) => {
            const ach = Math.round((b.achieved_pct || 0) * 100)
            const barW = Math.min(100, Math.max(0, ach))
            const barClr = b.status === 'on_track' ? 'bg-emerald-600' : b.status === 'watch' ? 'bg-amber-500' : 'bg-rose-600'
            return (
              <div key={b.key} className={`p-2.5 rounded-xl border ${isDark ? 'bg-white/[0.02] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
                <div className="flex items-center justify-between gap-2 text-xs mb-1">
                  <span className="font-bold flex items-center gap-1.5">
                    <Building2 size={13} className="opacity-70" />
                    {b.label}
                  </span>
                  <span className="tabular-nums font-bold">
                    {fa(ach)}٪ <span className={`text-[10px] font-normal ${sub}`}>(هدف: {billions1(b.target_rial)} م.ر)</span>
                  </span>
                </div>
                <div className={`h-2 rounded-full overflow-hidden ${isDark ? 'bg-black/40' : 'bg-slate-200'}`}>
                  <div className={`h-full rounded-full ${barClr}`} style={{ width: `${barW}%` }} />
                </div>
                {b.needed_per_day_rial > 0 && (
                  <div className={`text-[10px] mt-1 flex items-center justify-between ${sub}`}>
                    <span>سهمیه روزانه باقیمانده: {fa(Math.round(b.needed_per_day_rial))} ریال</span>
                    {b.status === 'behind' && <span className="inline-flex items-center gap-0.5 text-rose-600 dark:text-rose-400 font-bold"><TrendingDown size={11} /> عقب از برنامه</span>}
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
