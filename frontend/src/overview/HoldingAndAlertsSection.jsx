import { AlertTriangle, Bell, Building2, Layers, Target, TrendingDown, TrendingUp } from 'lucide-react'
import { useAppearance } from '../AppearanceContext'
import { billions1, fa, faDigits } from '../format'

const faText = (t) => faDigits(t).replace(/(?<=[۰-۹])\.(?=[۰-۹])/g, '٫').replace(/%/g, '٪').replace(/(?<=[۰-۹]),(?=[۰-۹])/g, '٬')

const pct = (v) => (v == null ? '—' : `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }).format(v * 100)}٪`)

export default function HoldingAndAlertsSection({ holding, alerts, branchTargets, pace, onNavigate }) {
  const { isDark } = useAppearance()
  const sub = isDark ? 'text-[#94A3B8]' : 'text-[#475569]'

  const severityCls = {
    critical: isDark ? 'bg-[#FF453A]/15 border-[#FF453A]/30 text-[#FF6961]' : 'bg-[#FF453A]/10 border-[#FF453A]/25 text-[#DC2626]',
    warning: isDark ? 'bg-[#FF9F0A]/15 border-[#FF9F0A]/30 text-[#FF9F0A]' : 'bg-[#FF9F0A]/12 border-[#FF9F0A]/25 text-[#D97706]',
    info: isDark ? 'bg-[#0A84FF]/15 border-[#0A84FF]/30 text-[#60A5FA]' : 'bg-[#0A84FF]/10 border-[#0A84FF]/25 text-[#0A84FF]',
  }

  const branchRows = (branchTargets?.rows ?? []).filter((r) => !r.synthetic).slice(0, 6)
  const alertList = (alerts?.alerts ?? []).slice(0, 6)

  return (
    <div className="space-y-5 my-5">
      {/* Holding kg+ch Unified Bar + Weighted EOM Forecast */}
      {(holding?.available || pace?.weighted_projected_net_rial != null) && (
        <div className="glass-surface rounded-3xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-[#0A84FF]/15 text-[#0A84FF] flex items-center justify-center shrink-0">
                <Layers size={18} />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold">نمای تلفیقی هلدینگ (کوپا گستر + چیتا) و پیش‌بینی وزن‌دار پایان ماه</h2>
                <p className={`text-xs ${sub}`}>تجمیع هسته‌های مجاز با برچسب شفاف وضعیت تارگت و دقت پیش‌بینی</p>
              </div>
            </div>
            {pace?.weighted_projected_net_rial != null && (
              <div className={`px-3.5 py-2 rounded-full border text-xs flex items-center gap-2 ${
                isDark ? 'bg-[#30D158]/15 border-[#30D158]/30 text-[#30D158]' : 'bg-[#16A34A]/10 border-[#16A34A]/25 text-[#16A34A]'
              }`}>
                <TrendingUp size={15} />
                <span>پیش‌بینی وزن‌دار پایان ماه:</span>
                <b className="font-black tabular-nums">{billions1(pace.weighted_projected_net_rial)} م.ر</b>
                {pace.low_confidence && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FF9F0A]/20 text-[#FF9F0A]">
                    روزهای ابتدایی ماه (کم‌اتکا)
                  </span>
                )}
              </div>
            )}
          </div>

          {holding?.available && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="glass-inset p-3.5 rounded-2xl">
                <span className={`text-[11px] block ${sub}`}>جمع خالص هلدینگ</span>
                <b className="text-base font-black tabular-nums block mt-0.5">{fa(Math.round(holding.net_rial || 0))} ریال</b>
                <span className={`text-[11px] ${sub}`}>{fa(holding.active_customers || 0)} مشتری یکتا</span>
              </div>
              {(holding.cores ?? []).map((c) => (
                <div key={c.core} className="glass-inset p-3.5 rounded-2xl">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">{c.label}</span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                      c.target_available
                        ? (isDark ? 'bg-[#30D158]/18 text-[#30D158]' : 'bg-[#16A34A]/12 text-[#16A34A]')
                        : 'bg-[#FF9F0A]/18 text-[#FF9F0A]'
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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {alertList.length > 0 && (
            <div className="lg:col-span-6 glass-surface rounded-3xl p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2 mb-3.5">
                <div className="flex items-center gap-2">
                  <Bell size={18} className="text-[#FF453A]" />
                  <h2 className="text-sm sm:text-base font-bold">مرکز هشدارهای مدیریتی (Alert Center)</h2>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] font-bold">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FF453A]/15 text-[#FF453A]">{fa(alerts?.summary?.critical || 0)} بحرانی</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FF9F0A]/15 text-[#FF9F0A]">{fa(alerts?.summary?.warning || 0)} هشدار</span>
                </div>
              </div>
              <div className="space-y-2.5 max-h-72 overflow-y-auto exec-hover-scrollbar">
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
                    className={`w-full text-right p-3.5 rounded-2xl border transition-all cursor-pointer hover:opacity-90 flex items-start gap-2.5 ${severityCls[a.severity] || severityCls.info}`}
                  >
                    <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold">{faText(a.title)}</div>
                      <div className="text-[11px] opacity-90 mt-0.5">{faText(a.detail)}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {branchRows.length > 0 && (
            <div className={`${alertList.length > 0 ? 'lg:col-span-6' : 'lg:col-span-12'} glass-surface rounded-3xl p-5 sm:p-6`}>
              <div className="flex items-center justify-between gap-2 mb-3.5">
                <div className="flex items-center gap-2">
                  <Target size={18} className="text-[#0A84FF]" />
                  <h2 className="text-sm sm:text-base font-bold">انحراف شعب از برنامه تارگت (Pace)</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate?.('branch')}
                  className="text-xs font-bold text-[#0A84FF] hover:underline cursor-pointer min-h-[36px]"
                >
                  جزئیات شعب ←
                </button>
              </div>
              <div className="space-y-2.5">
                {branchRows.map((b) => {
                  const ach = Math.round((b.achieved_pct || 0) * 100)
                  const barW = Math.min(100, Math.max(0, ach))
                  const barClr = b.status === 'on_track' ? 'bg-[#30D158]' : b.status === 'watch' ? 'bg-[#FF9F0A]' : 'bg-[#FF453A]'
                  return (
                    <div key={b.key} className="glass-inset p-3 rounded-2xl">
                      <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                        <span className="font-bold flex items-center gap-1.5">
                          <Building2 size={13} className="opacity-70" />
                          {b.label}
                        </span>
                        <span className="tabular-nums font-bold">
                          {fa(ach)}٪ <span className={`text-[10px] font-normal ${sub}`}>(هدف: {billions1(b.target_rial)} م.ر)</span>
                        </span>
                      </div>
                      <div className={`h-2 rounded-full overflow-hidden ${isDark ? 'bg-white/[0.08]' : 'bg-slate-200/70'}`}>
                        <div className={`h-full rounded-full ${barClr}`} style={{ width: `${barW}%` }} />
                      </div>
                      {b.needed_per_day_rial > 0 && (
                        <div className={`text-[10px] mt-1.5 flex items-center justify-between ${sub}`}>
                          <span>سهمیه روزانه باقیمانده: {fa(Math.round(b.needed_per_day_rial))} ریال</span>
                          {b.status === 'behind' && (
                            <span className="inline-flex items-center gap-0.5 text-[#FF453A] font-bold">
                              <TrendingDown size={11} /> عقب از برنامه
                            </span>
                          )}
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
