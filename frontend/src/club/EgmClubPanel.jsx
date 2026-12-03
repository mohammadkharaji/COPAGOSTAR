import { useState } from 'react'
import { Coins, Flame, Gift, History, ShieldAlert, Sparkles, Target } from 'lucide-react'
import { postJson, useApi } from '../api'
import { useAppearance } from '../AppearanceContext'
import { fa, faDigits } from '../format'

const TIER_COLORS = {
  bronze: 'from-amber-700 to-amber-500 text-amber-100',
  silver: 'from-slate-500 to-slate-300 text-slate-900',
  gold: 'from-yellow-500 to-amber-300 text-amber-950',
  diamond: 'from-cyan-500 to-sky-300 text-slate-950',
}

export default function EgmClubPanel({ arg, kind = 'visitor' }) {
  const { isDark } = useAppearance()
  const [tick, setTick] = useState(0)
  const [msg, setMsg] = useState('')
  const profile = useApi(`/club/${kind}/egm/profile`, { v: tick })
  const data = profile.data
  if (!data) return null

  const tier = data.tier || {}
  const curTier = tier.current_tier || { tier_key: 'bronze', label: 'برنزی', coin_multiplier: 1 }
  const nextTier = tier.next_tier
  const pct = Math.min(100, Math.max(0, Math.round((tier.progress ?? 0) * 100)))
  const card = 'glass-surface text-[var(--text-primary)]'
  const sub = 'text-[var(--text-secondary)]'

  const redeem = async (rewardId) => {
    setMsg('')
    try {
      await postJson(`/club/${kind}/egm/redeem`, { reward_id: rewardId })
      setMsg('درخواست جایزه ثبت شد و سکه کسر گردید.')
      setTick((n) => n + 1)
    } catch (err) {
      setMsg(err.message || 'خطا در ثبت جایزه')
    }
  }

  return (
    <div className="space-y-5" dir="rtl">
      {/* Tier & Dual Economy (XP + Coin) Header */}
      <div className={`rounded-3xl p-5 sm:p-6 space-y-4 ${card}`}>
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-3">
            <span className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold bg-gradient-to-r shadow-sm ${TIER_COLORS[curTier.tier_key] || TIER_COLORS.bronze}`}>
              سطح {curTier.label}
            </span>
            <div>
              <h2 className="text-sm sm:text-base font-bold">اقتصاد امتیاز و سطح وفاداری (EGM)</h2>
              <p className={`text-xs mt-0.5 tabular-nums ${sub}`}>
                ضریب سکه سطح فعلی: {faDigits(curTier.coin_multiplier)}x
                {nextTier ? ` · ${fa(tier.xp_needed)} XP تا سطح ${nextTier.label}` : ' · بالاترین سطح باشگاه'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <div className="glass-inset px-3.5 py-2 rounded-2xl border border-[#BF5AF2]/25 flex items-center gap-2">
              <Sparkles size={16} className="text-[#BF5AF2]" />
              <div className="text-right">
                <div className={`text-[10px] ${sub}`}>XP (ارتقای سطح)</div>
                <div className="text-sm font-black tabular-nums text-[#BF5AF2]">{fa(data.xp)}</div>
              </div>
            </div>
            <div className="glass-inset px-3.5 py-2 rounded-2xl border border-[#FF9F0A]/25 flex items-center gap-2">
              <Coins size={16} className="text-[#FF9F0A]" />
              <div className="text-right">
                <div className={`text-[10px] ${sub}`}>Coin (قابل خرج)</div>
                <div className="text-sm font-black tabular-nums text-[#FF9F0A]">{fa(data.coin)}</div>
              </div>
            </div>
          </div>
        </div>

        {/* XP Ladder Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs font-semibold">
            <span>پیشرفت سطح {curTier.label} {nextTier ? `به ${nextTier.label}` : ''}</span>
            <span className={`tabular-nums font-bold ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>
              {nextTier && tier.xp_needed != null ? `${fa(tier.xp_needed)} XP تا سطح بعد · ` : ''}{faDigits(pct)}٪
            </span>
          </div>
          <div className={`h-2.5 rounded-full overflow-hidden glass-inset`}>
            <div className="h-full rounded-full bg-gradient-to-r from-[#BF5AF2] via-[#0A84FF] to-[#30D158] transition-all duration-700" style={{ width: `${pct}%` }} />
          </div>
        </div>

        {tier.decay_applied && (
          <div className="glass-inset flex items-center gap-2 text-xs px-3.5 py-2 rounded-2xl border border-[#FF453A]/30 text-[#FF453A]">
            <ShieldAlert size={15} />
            <span className="tabular-nums">قانون افت عدم فعالیت ({faDigits(tier.inactive_days)} روز): {fa(tier.decay_amount)} XP کسر شد.</span>
          </div>
        )}
      </div>

      {/* Active Missions */}
      {(!arg || arg === 'dashboard' || arg === 'rankings') && (
        <div className={`rounded-3xl p-5 sm:p-6 space-y-3 ${card}`}>
          <div className="flex items-center gap-2">
            <Target size={18} className="text-[#0A84FF]" />
            <h3 className="text-sm sm:text-base font-bold">ماموریت‌های فعال</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(data.missions ?? []).map((m) => {
              const mpct = Math.min(100, Math.round((m.progress ?? 0) * 100))
              return (
                <div key={m.id} className="glass-inset p-3.5 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">{m.title}</span>
                    <span className={`text-[11px] px-2.5 py-0.5 rounded-full font-semibold tabular-nums ${m.completed ? (isDark ? 'bg-[#30D158]/20 text-[#30D158]' : 'bg-[#16A34A]/15 text-[#16A34A]') : 'bg-[#FF9F0A]/15 text-[#FF9F0A]'}`}>
                      {m.completed ? 'تکمیل شد' : `${fa(m.current_count)} / ${fa(m.target_count)}`}
                    </span>
                  </div>
                  <div className={`h-2 rounded-full overflow-hidden ${isDark ? 'bg-white/10' : 'bg-slate-200/80'}`}>
                    <div className="h-full rounded-full bg-[#0A84FF] transition-all" style={{ width: `${mpct}%` }} />
                  </div>
                  <div className={`flex items-center justify-between text-[11px] tabular-nums ${sub}`}>
                    <span>پاداش: +{fa(m.xp_reward)} XP · +{fa(m.coin_reward)} Coin</span>
                    <span>{m.period_type === 'daily' ? 'روزانه' : m.period_type === 'weekly' ? 'هفتگی' : 'ماهانه'}</span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Rewards Catalog & Ledger */}
      {(!arg || arg === 'dashboard' || arg === 'targets') && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className={`rounded-3xl p-5 sm:p-6 space-y-3 ${card}`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Gift size={18} className="text-[#FF9F0A]" />
                <h3 className="text-sm sm:text-base font-bold">کاتالوگ جوایز (تبدیل Coin)</h3>
              </div>
              {msg && <span className={`text-xs font-semibold ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`} role="status">{msg}</span>}
            </div>
            <div className="space-y-2.5">
              {(data.rewards ?? []).map((rw) => (
                <div key={rw.id} className="glass-inset flex items-center justify-between gap-3 p-3 rounded-2xl">
                  <div>
                    <div className="text-xs font-bold">{rw.title}</div>
                    <div className={`text-[11px] tabular-nums ${sub}`}>هزینه: {fa(rw.coin_cost)} Coin · موجودی: {fa(rw.stock)}</div>
                  </div>
                  <button
                    type="button"
                    disabled={data.coin < rw.coin_cost || rw.stock <= 0}
                    onClick={() => redeem(rw.id)}
                    className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-[#FF9F0A] hover:opacity-90 text-slate-950 disabled:opacity-40 cursor-pointer transition-opacity"
                  >
                    دریافت
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className={`rounded-3xl p-5 sm:p-6 space-y-3 ${card}`}>
            <div className="flex items-center gap-2">
              <History size={18} className="text-[#0A84FF]" />
              <h3 className="text-sm sm:text-base font-bold">تاریخچه امتیازات (Ledger)</h3>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {(data.ledger ?? []).length === 0 ? (
                <p className={`text-xs ${sub}`}>هنوز رویداد امتیازی ثبت نشده است.</p>
              ) : (
                data.ledger.map((item) => (
                  <div key={item.id} className="glass-inset flex items-center justify-between gap-2 p-2.5 rounded-xl text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{item.description}</div>
                      <div className={`text-[10px] tabular-nums ${sub}`}>{faDigits(item.jdate_key)} · {item.entry_type}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 tabular-nums font-bold">
                      {item.xp_delta !== 0 && (
                        <span className={item.xp_delta > 0 ? 'text-[#BF5AF2]' : 'text-[#FF453A]'}>
                          {item.xp_delta > 0 ? '+' : ''}{fa(item.xp_delta)} XP
                        </span>
                      )}
                      {item.coin_delta !== 0 && (
                        <span className={item.coin_delta > 0 ? 'text-[#FF9F0A]' : 'text-[#FF453A]'}>
                          {item.coin_delta > 0 ? '+' : ''}{fa(item.coin_delta)} Coin
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Active Rules Formula Transparency & Member Redemption Tracking (CLUB-06 / CLUB-07) */}
      {(data.redemptions?.length > 0 || data.active_rules?.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {data.redemptions?.length > 0 && (
            <div className={`rounded-3xl p-5 sm:p-6 space-y-3 ${card}`}>
              <h3 className="text-sm sm:text-base font-bold">پیگیری درخواست‌های دریافت جایزه</h3>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {data.redemptions.map((rd) => {
                  const statusMap = {
                    pending: { lbl: 'در انتظار تایید', cls: 'bg-[#FF9F0A]/15 text-[#FF9F0A]' },
                    fulfilled: { lbl: 'تحویل‌شده', cls: isDark ? 'bg-[#30D158]/15 text-[#30D158]' : 'bg-[#16A34A]/10 text-[#16A34A]' },
                    cancelled: { lbl: 'لغو و بازگشت سکه', cls: 'bg-[#FF453A]/15 text-[#FF453A]' },
                  }
                  const st = statusMap[rd.status] || statusMap.pending
                  return (
                    <div key={rd.id} className="glass-inset flex items-center justify-between gap-2 p-2.5 rounded-xl text-xs">
                      <div>
                        <div className="font-bold">{rd.reward_title}</div>
                        <div className={`text-[10px] tabular-nums ${sub}`}>{fa(rd.coin_spent)} Coin · {rd.created_at?.slice(0, 10) || '—'}</div>
                      </div>
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${st.cls}`}>{st.lbl}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {data.active_rules?.length > 0 && (
            <div className={`rounded-3xl p-5 sm:p-6 space-y-3 ${card}`}>
              <h3 className="text-sm sm:text-base font-bold">قوانین شفاف کسب امتیاز و سکه</h3>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {data.active_rules.map((rl) => (
                  <div key={rl.id} className="glass-inset flex items-center justify-between gap-2 p-2.5 rounded-xl text-xs">
                    <div>
                      <div className="font-bold">{rl.name}</div>
                      <div className={`text-[10px] tabular-nums ${sub}`}>رویداد: {rl.event_type} · ضریب ×{fa(rl.multiplier)}</div>
                    </div>
                    <div className={`font-bold tabular-nums ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>
                      +{fa(rl.xp_delta)} XP / +{fa(rl.coin_delta)} Coin
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
