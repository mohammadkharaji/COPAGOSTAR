import { useState } from 'react'
import { AlertTriangle, Building2, Pin, Target, TrendingDown, TrendingUp } from 'lucide-react'
import { useAppearance } from '../AppearanceContext'
import { billions1, fa, fa1, faDigits } from '../format'
import { dispatchPinTicket } from '../components/dispatchPinTicket'

export default function HoldingAndAlertsSection({ branchTargets, alerts, onNavigate }) {
  const { isDark } = useAppearance()
  const [tab, setTab] = useState('pace')
  const [showAll, setShowAll] = useState(false)
  const sub = isDark ? 'text-slate-300' : 'text-slate-600'

  const expectedPct = branchTargets?.expected_pct ?? null
  const expPct100 = expectedPct != null ? expectedPct * 100 : null
  const expMarkerDefault = expPct100 != null ? Math.min(100, Math.max(0, expPct100)) : null

  const allBranches = [...(branchTargets?.rows ?? []).filter((r) => !r.synthetic)].sort((a, b) => {
    const gapA = a.gap_rial ?? (expectedPct != null ? (a.actual_rial || 0) - (a.target_rial || 0) * expectedPct : (a.achieved_pct || 0))
    const gapB = b.gap_rial ?? (expectedPct != null ? (b.actual_rial || 0) - (b.target_rial || 0) * expectedPct : (b.achieved_pct || 0))
    return gapA - gapB
  })
  const branchRows = showAll ? allBranches : allBranches.slice(0, 6)
  const alertItems = Array.isArray(alerts?.alerts) ? alerts.alerts.slice(0, 4) : []
  if (branchRows.length === 0 && alertItems.length === 0) return null

  const elapsedDays = branchTargets?.elapsed_working_days
  const totalDays = branchTargets?.working_days
  const asOf = branchTargets?.as_of

  return (
    <div className="h-full">
      <div className="sr-surface-card rounded-2xl sm:rounded-3xl p-5 sm:p-6 h-full">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4 ps-1">
          <div className="flex items-center gap-2">
            <Target size={18} className="text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-sm sm:text-base font-bold text-[var(--sr-text-primary)]">انحراف شعب از برنامه تارگت (Pace)</h2>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div
              role="tablist"
              aria-label="نمای انحراف شعب"
              className={`inline-flex items-center p-1 rounded-xl border text-xs font-bold ${
                isDark ? 'bg-black/30 border-white/[0.08]' : 'bg-slate-100/90 border-slate-200'
              }`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'pace'}
                onClick={() => setTab('pace')}
                className={`sr-pressable px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                  tab === 'pace'
                    ? (isDark ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-white text-emerald-800 shadow-xs border border-slate-200/80')
                    : (isDark ? 'text-slate-400 hover:text-slate-200 border border-transparent' : 'text-slate-600 hover:text-slate-900 border border-transparent')
                }`}
              >
                انحراف از برنامه
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'standard'}
                onClick={() => setTab('standard')}
                className={`sr-pressable px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                  tab === 'standard'
                    ? (isDark ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30' : 'bg-white text-amber-800 shadow-xs border border-slate-200/80')
                    : (isDark ? 'text-slate-400 hover:text-slate-200 border border-transparent' : 'text-slate-600 hover:text-slate-900 border border-transparent')
                }`}
              >
                استاندارد تحقق تا روز
              </button>
            </div>
            <button
              type="button"
              onClick={() => onNavigate?.('branch')}
              className="sr-pressable text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer min-h-[36px] px-2"
            >
              جزئیات شعب ←
            </button>
          </div>
        </div>

        {tab === 'standard' && (
          <div className={`mb-3 px-3.5 py-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
            isDark ? 'bg-amber-500/10 border-amber-500/20 text-amber-200' : 'bg-amber-50/90 border-amber-200 text-amber-900'
          }`}>
            <span className="font-bold tabular-nums">
              استاندارد تحقق تا روز: {expPct100 != null ? `${fa1(expPct100)}٪` : '—'}
            </span>
            <span className={`tabular-nums ${isDark ? 'text-amber-300/80' : 'text-amber-800/80'}`}>
              {elapsedDays != null && totalDays ? `${fa(elapsedDays)} از ${fa(totalDays)} روز کاری` : ''}
              {elapsedDays != null && totalDays && asOf ? ' · ' : ''}
              {asOf ? `تا ${faDigits(asOf)}` : ''}
            </span>
          </div>
        )}

        <div className="divide-y divide-[var(--sr-border-subtle)]">
          {branchRows.map((b) => {
            const ach = Math.round((b.achieved_pct || 0) * 100)
            const achExact = (b.achieved_pct || 0) * 100
            const barW = Math.min(100, Math.max(0, tab === 'standard' ? achExact : ach))
            const isAhead = b.status === 'ahead' || b.status === 'on_track'
            const isNear = b.status === 'near' || b.status === 'watch'
            const barClr = isAhead
              ? 'bg-emerald-600/90 dark:bg-emerald-500/85'
              : isNear
              ? 'bg-amber-500/90'
              : 'bg-rose-500/80 dark:bg-rose-400/80'

            if (tab === 'standard') {
              const expRial = b.expected_rial ?? (expectedPct != null ? (b.target_rial || 0) * expectedPct : null)
              const gapRial = b.gap_rial ?? (expRial != null && b.actual_rial != null ? b.actual_rial - expRial : null)
              const expMarker = expPct100 != null ? Math.min(100, Math.max(0, expPct100)) : null
              const positiveGap = gapRial != null && gapRial >= 0

              return (
                <div key={b.key} className="py-3 first:pt-1 last:pb-1">
                  <div className="flex items-center justify-between gap-2 text-xs mb-1.5 min-w-0">
                    <span className="font-bold flex items-center gap-1.5 text-[var(--sr-text-primary)] min-w-0 truncate">
                      <Building2 size={14} className="opacity-70 shrink-0" />
                      {b.label}
                    </span>
                    <span className="tabular-nums font-bold text-[var(--sr-text-primary)] shrink-0">
                      تحقق: {fa1(achExact)}٪
                      {expPct100 != null && (
                        <span className={`text-xs font-normal ${sub}`}> (استاندارد: {fa1(expPct100)}٪)</span>
                      )}
                    </span>
                  </div>
                  <div className={`relative h-2 rounded-full overflow-hidden ${isDark ? 'bg-white/[0.07]' : 'bg-slate-200'}`}>
                    <div className={`h-full rounded-full ${barClr}`} style={{ width: `${barW}%` }} />
                    {expMarker != null && (
                      <div
                        className={`absolute inset-y-0 w-0.5 ${isDark ? 'bg-amber-300' : 'bg-slate-900'}`}
                        style={{ insetInlineStart: `${expMarker}%` }}
                        title={`استاندارد تا روز: ${fa1(expPct100)}٪`}
                      />
                    )}
                  </div>
                  <div className={`text-xs mt-1.5 flex flex-wrap items-center justify-between gap-2 ${sub}`}>
                    <span className="tabular-nums">
                      فروش: {b.actual_rial != null ? `${billions1(b.actual_rial)} م.ر` : '—'}
                      {expRial != null ? ` · استاندارد تا روز: ${billions1(expRial)} م.ر` : ''}
                    </span>
                    {gapRial != null && (
                      <span className={`inline-flex items-center gap-1 font-bold tabular-nums shrink-0 ${
                        positiveGap ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                      }`}>
                        {positiveGap ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                        {positiveGap ? `+${billions1(gapRial)}` : `-${billions1(Math.abs(gapRial))}`} م.ر {positiveGap ? 'جلوتر' : 'انحراف'}
                      </span>
                    )}
                  </div>
                </div>
              )
            }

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
                <div className={`relative h-2 rounded-full overflow-hidden ${isDark ? 'bg-white/[0.07]' : 'bg-slate-200'}`}>
                  <div className={`h-full rounded-full ${barClr}`} style={{ width: `${barW}%` }} />
                  {expMarkerDefault != null && (
                    <div
                      className={`absolute inset-y-0 w-0.5 ${isDark ? 'bg-amber-300' : 'bg-slate-900'}`}
                      style={{ insetInlineStart: `${expMarkerDefault}%` }}
                      title={`استاندارد تا روز: ${fa1(expPct100)}٪`}
                    />
                  )}
                </div>
                {b.needed_per_day_rial > 0 && (
                  <div className={`text-xs mt-1.5 flex items-center justify-between gap-2 flex-wrap ${sub}`}>
                    <span className="tabular-nums">سهمیه روزانه باقیمانده: {fa(Math.round(b.needed_per_day_rial))} ریال</span>
                    {b.status === 'behind' && (
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-bold">
                          <TrendingDown size={12} /> عقب از برنامه
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            dispatchPinTicket({
                              subject: `پیگیری عقب‌ماندگی تارگت شعبه ${b.label}`.slice(0, 120),
                              body: `شعبه: ${b.label}\nتحقق فعلی: ${fa1(achExact)}٪\nهدف ماه: ${billions1(b.target_rial || 0)} میلیارد ریال\nسهمیه روزانه باقیمانده: ${fa(Math.round(b.needed_per_day_rial))} ریال`,
                              contextLabel: 'تحقق تارگت شعب (نمای کلی)',
                            })
                          }}
                          className={`sr-focus-ring inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                            isDark
                              ? 'border-white/15 bg-white/[0.06] text-slate-200 hover:bg-white/[0.12]'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <Pin size={10} aria-hidden="true" />
                          <span>ثبت پیگیری</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
        {allBranches.length > 6 && (
          <div className="mt-3 pt-2 border-t border-[var(--sr-border-subtle)] flex justify-center">
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="sr-pressable text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline min-h-[36px] px-3 cursor-pointer"
            >
              {showAll ? 'نمایش خلاصه (۶ شعبه بحرانی)' : `نمایش همه شعب (${fa(allBranches.length)})`}
            </button>
          </div>
        )}

        {alertItems.length > 0 && (
          <div className="mt-4 pt-4 border-t border-[var(--sr-border-subtle)] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-700 dark:text-amber-300">
                <AlertTriangle size={15} />
                <span>هشدارهای عملیاتی فعال ({fa(alerts?.summary?.total ?? alertItems.length)} مورد)</span>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {alertItems.map((al) => {
                const isCrit = al.severity === 'critical'
                return (
                  <div
                    key={al.id}
                    className={`p-3 rounded-xl border text-xs ${
                      isCrit
                        ? (isDark ? 'bg-rose-500/10 border-rose-500/25 text-rose-200' : 'bg-rose-50 border-rose-200 text-rose-900')
                        : (isDark ? 'bg-amber-500/10 border-amber-500/20 text-amber-100' : 'bg-amber-50/80 border-amber-200 text-amber-900')
                    }`}
                  >
                    <div className="font-bold">{al.title}</div>
                    <div className={`mt-0.5 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>{al.detail}</div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
