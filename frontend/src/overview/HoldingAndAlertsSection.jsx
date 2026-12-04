import { AlertTriangle, Bell, Building2, Layers, Target, TrendingDown, TrendingUp } from 'lucide-react'
import { useAppearance } from '../AppearanceContext'
import { billions1, fa } from '../format'

const pct = (v) => (v == null ? '—' : `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }).format(v * 100)}٪`)

export default function HoldingAndAlertsSection({ holding, alerts, branchTargets, pace, onNavigate }) {
  const { isDark } = useAppearance()
  const card = isDark
    ? 'bg-[#0F1412] border-white/[0.07] text-slate-100'
    : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
  const sub = isDark ? 'text-slate-400' : 'text-slate-600'

  const severityCls = {
    critical: isDark ? 'bg-rose-500/15 border-rose-500/30 text-rose-300' : 'bg-rose-50 border-rose-200 text-rose-800',
    warning: isDark ? 'bg-amber-500/15 border-amber-500/30 text-amber-300' : 'bg-amber-50 border-amber-200 text-amber-800',
    info: isDark ? 'bg-sky-500/15 border-sky-500/30 text-sky-300' : 'bg-sky-50 border-sky-200 text-sky-800',
  }

  const branchRows = (branchTargets?.rows ?? []).filter((r) => !r.synthetic).slice(0, 6)
  const alertList = (alerts?.alerts ?? []).slice(0, 6)

  return (
    <div className="space-y-4 my-5">
      {/* Holding kg+ch Unified Bar + Weighted EOM Forecast */}
      {(holding?.available || pace?.weighted_projected_net_rial != null) && (
        <div className={`rounded-2xl border p-4 sm:p-5 ${card}`}>
          <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
            <div className="flex items-center gap-2">
              <Layers size={18} className="text-emerald-600 dark:text-emerald-400" />
              <div>
                <h2 className="text-sm sm:text-base font-bold">نمای تلفیقی هلدینگ (کوپا گستر + چیتا) و پیش‌بینی وزن‌دار پایان ماه</h2>
                <p className={`text-xs ${sub}`}>تجمیع هسته‌های مجاز با برچسب شفاف وضعیت تارگت و دقت پیش‌بینی</p>
              </div>
            </div>
            {pace?.weighted_projected_net_rial != null && (
              <div className={`px-3.5 py-2 rounded-xl border text-xs flex items-center gap-2 ${
                isDark ? 'bg-emerald-500/10 border-emerald-500/25' : 'bg-emerald-50 border-emerald-200'
              }`}>
                <TrendingUp size={15} className="text-emerald-700 dark:text-emerald-400" />
                <span>پیش‌بینی وزن‌دار پایان ماه:</span>
                <b className="font-black tabular-nums">{billions1(pace.weighted_projected_net_rial)} م.ر</b>
                {pace.low_confidence && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-700 dark:text-amber-300">
                    روزهای ابتدایی ماه (کم‌اتکا)
                  </span>
                )}
              </div>
            )}
          </div>

          {holding?.available && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className={`p-3 rounded-xl border ${isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
                <span className={`text-[11px] block ${sub}`}>جمع خالص هلدینگ</span>
                <b className="text-base font-black tabular-nums block mt-0.5">{fa(Math.round(holding.net_rial || 0))} ریال</b>
                <span className={`text-[11px] ${sub}`}>{fa(holding.active_customers || 0)} مشتری یکتا</span>
              </div>
              {(holding.cores ?? []).map((c) => (
                <div key={c.core} className={`p-3 rounded-xl border ${isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">{c.label}</span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                      c.target_available
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    }`}>
                      {c.target_available ? 'دارای تارگت' : 'بدون تارگت رسمی'}
                    </span>
                  </div>
                  <b className="text-sm font-black tabular-nums block mt-1">{fa(Math.round(c.net_rial || 0))} ریال</b>
                  <span className={`text-[11px] ${sub}`}>سهم از هلدینگ: {pct(c.net_share)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Alert Center + Branch Target Deviation */}
      {(alertList.length > 0 || branchRows.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {alertList.length > 0 && (
            <div className={`lg:col-span-6 rounded-2xl border p-4 sm:p-5 ${card}`}>
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <Bell size={18} className="text-rose-600 dark:text-rose-400" />
                  <h2 className="text-sm sm:text-base font-bold">مرکز هشدارهای مدیریتی (Alert Center)</h2>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] font-bold">
                  <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300">{fa(alerts?.summary?.critical || 0)} بحرانی</span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300">{fa(alerts?.summary?.warning || 0)} هشدار</span>
                </div>
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {alertList.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => onNavigate?.(
                      a.category === 'vip_drop' ? 'vip_customers'
                        : a.category === 'branch_behind_pace' ? 'target'
                        : a.category === 'return_spike' ? 'returns'
                        : a.category === 'early_churn_risk' ? 'customer_metrics'
                        : 'product'
                    )}
                    className={`w-full text-right p-3 rounded-xl border transition-all cursor-pointer hover:opacity-90 flex items-start gap-2.5 ${severityCls[a.severity] || severityCls.info}`}
                  >
                    <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold">{a.title}</div>
                      <div className="text-[11px] opacity-90 mt-0.5">{a.detail}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {branchRows.length > 0 && (
            <div className={`${alertList.length > 0 ? 'lg:col-span-6' : 'lg:col-span-12'} rounded-2xl border p-4 sm:p-5 ${card}`}>
              <div className="flex items-center justify-between gap-2 mb-3">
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
          )}
        </div>
      )}
    </div>
  )
}
