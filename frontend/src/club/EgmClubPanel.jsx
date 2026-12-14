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

const ENTRY_TYPE_LABELS = {
  earn: 'کسب امتیاز',
  redeem: 'دریافت جایزه',
  clawback: 'کسر بابت مرجوعی',
  decay: 'افت عدم فعالیت',
  bonus: 'پاداش ویژه',
}

const EVENT_TYPE_LABELS = {
  purchase_rial: 'خرید ریالی',
  basket_diversity: 'تنوع سبد خرید',
  strategic_brand: 'خرید برند استراتژیک',
  invoice_sale: 'ثبت فاکتور فروش',
  invoice_return: 'مرجوعی فاکتور',
  strategic_product: 'فروش کالای استراتژیک',
}

export default function EgmClubPanel({ arg, kind = 'visitor' }) {
  const { isDark } = useAppearance()
  const [tick, setTick] = useState(0)
  const [msg, setMsg] = useState('')
  const [confirmReward, setConfirmReward] = useState(null)
  const profile = useApi(`/club/${kind}/egm/profile`, { v: tick })
  const data = profile.data
  if (!data) return null

  const tier = data.tier || {}
  const curTier = tier.current_tier || { tier_key: 'bronze', label: 'برنزی', coin_multiplier: 1 }
  const nextTier = tier.next_tier
  const pct = Math.min(100, Math.max(0, Math.round((tier.progress ?? 0) * 100)))
  const decayLimit = kind === 'b2b' ? 45 : 30
  const daysToDecay = Math.max(0, decayLimit - (tier.inactive_days ?? 0))
  const showDecaySoon = !tier.decay_applied && (tier.inactive_days ?? 0) >= decayLimit - 15 && daysToDecay > 0
  const card = isDark
    ? 'bg-[#14171D] border-white/[0.08] text-slate-100'
    : 'bg-white border-slate-200/80 text-slate-900'
  const sub = isDark ? 'text-slate-400' : 'text-slate-500'

  const redeem = async (rewardId) => {
    setMsg('')
    try {
      await postJson(`/club/${kind}/egm/redeem`, { reward_id: rewardId })
      setMsg('درخواست جایزه ثبت شد و سکه کسر گردید.')
      setConfirmReward(null)
      setTick((n) => n + 1)
    } catch (err) {
      setMsg(err.message || 'خطا در ثبت جایزه')
      setConfirmReward(null)
    }
  }

  const cancelRedemption = async (rid) => {
    setMsg('')
    try {
      await postJson(`/club/${kind}/egm/redemptions/${rid}/cancel`, {})
      setMsg('درخواست لغو شد و سکه به حساب شما بازگشت.')
      setTick((n) => n + 1)
    } catch (err) {
      setMsg(err.message || 'خطا در لغو درخواست')
    }
  }

  return (
    <div className="space-y-5" dir="rtl">
      {/* Tier & Dual Economy (XP + Coin) Header */}
      <div className={`rounded-2xl sm:rounded-3xl border p-4 sm:p-6 space-y-4 ${card}`}>
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-3">
            <span className={`px-3.5 py-1.5 rounded-2xl text-xs font-extrabold bg-gradient-to-r shadow-sm ${TIER_COLORS[curTier.tier_key] || TIER_COLORS.bronze}`}>
              سطح {curTier.label}
            </span>
            <div>
              <h2 className="text-sm sm:text-base font-bold">سطح وفاداری و سکه‌های جایزه</h2>
              <p className={`text-xs mt-0.5 ${sub}`}>
                ضریب سکه سطح فعلی: {faDigits(curTier.coin_multiplier)} برابر
                {nextTier ? ` · ${fa(tier.xp_needed)} امتیاز تا سطح ${nextTier.label}` : ' · بالاترین سطح باشگاه'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <div className={`px-3.5 py-2 rounded-2xl border flex items-center gap-2 ${isDark ? 'bg-violet-500/10 border-violet-500/25' : 'bg-violet-50 border-violet-200'}`}>
              <Sparkles size={16} className="text-violet-400" />
              <div className="text-right">
                <div className={`text-xs ${sub}`}>امتیاز سطح</div>
                <div className="text-sm font-black tabular-nums text-violet-600 dark:text-violet-400">{fa(data.xp)}</div>
              </div>
            </div>
            <div className={`px-3.5 py-2 rounded-2xl border flex items-center gap-2 ${isDark ? 'bg-amber-500/10 border-amber-500/25' : 'bg-amber-50 border-amber-200'}`}>
              <Coins size={16} className="text-amber-500" />
              <div className="text-right">
                <div className={`text-xs ${sub}`}>سکه قابل خرج</div>
                <div className="text-sm font-black tabular-nums text-amber-600 dark:text-amber-400">{fa(data.coin)}</div>
              </div>
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs font-semibold">
            <span>پیشرفت سطح {curTier.label} {nextTier ? `به ${nextTier.label}` : ''}</span>
            <span className="tabular-nums text-emerald-600 dark:text-emerald-400">{faDigits(pct)}٪</span>
          </div>
          <div className={`h-2.5 rounded-full overflow-hidden ${isDark ? 'bg-black/40 border border-white/10' : 'bg-slate-100'}`}>
            <div className="h-full rounded-full bg-gradient-to-r from-violet-500 via-emerald-500 to-teal-400 transition-[background-color,border-color,color,transform,opacity] duration-700" style={{ width: `${pct}%` }} />
          </div>
        </div>

        {showDecaySoon && (
          <div className={`flex items-center gap-2 text-xs px-3 py-2 rounded-xl border ${isDark ? 'bg-amber-500/10 border-amber-500/25 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
            <ShieldAlert size={15} />
            <span>هشدار پیشگیرانه: در صورت ثبت نشدن خرید جدید تا {faDigits(daysToDecay)} روز آینده، ۱۰٪ از امتیاز سطح شما کسر خواهد شد.</span>
          </div>
        )}

        {tier.decay_applied && (
          <div className={`flex items-center gap-2 text-xs px-3 py-2 rounded-xl border ${isDark ? 'bg-rose-500/10 border-rose-500/25 text-rose-300' : 'bg-rose-50 border-rose-200 text-rose-700'}`}>
            <ShieldAlert size={15} />
            <span>قانون افت عدم فعالیت ({faDigits(tier.inactive_days)} روز): {fa(tier.decay_amount)} امتیاز سطح کسر شد.</span>
          </div>
        )}
      </div>

      {/* Active Missions */}
      {(!arg || arg === 'dashboard' || arg === 'rankings') && (
        <div className={`rounded-2xl sm:rounded-3xl border p-4 sm:p-6 space-y-3 ${card}`}>
          <div className="flex items-center gap-2">
            <Target size={18} className="text-emerald-400" />
            <h3 className="text-sm sm:text-base font-bold">ماموریت‌های فعال</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(data.missions ?? []).map((m) => {
              const mpct = Math.min(100, Math.round((m.progress ?? 0) * 100))
              return (
                <div key={m.id} className={`p-3.5 rounded-2xl border space-y-2 ${isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50 border-slate-200/80'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">{m.title}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${m.completed ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/15 text-amber-400'}`}>
                      {m.completed ? 'تکمیل شد' : `${fa(m.current_count)} / ${fa(m.target_count)}`}
                    </span>
                  </div>
                  <div className={`h-2 rounded-full overflow-hidden ${isDark ? 'bg-black/40' : 'bg-slate-200'}`}>
                    <div className="h-full rounded-full bg-emerald-500 transition-[background-color,border-color,color,transform,opacity]" style={{ width: `${mpct}%` }} />
                  </div>
                  <div className={`flex items-center justify-between text-xs ${sub}`}>
                    <span>پاداش: +{fa(m.xp_reward)} امتیاز · +{fa(m.coin_reward)} سکه</span>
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
          <div className={`rounded-2xl sm:rounded-3xl border p-4 sm:p-6 space-y-3 ${card}`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Gift size={18} className="text-amber-400" />
                <h3 className="text-sm sm:text-base font-bold">کاتالوگ جوایز (تبدیل سکه)</h3>
              </div>
              {msg && <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400" role="status">{msg}</span>}
            </div>
            <div className="space-y-2.5">
              {(data.rewards ?? []).map((rw) => (
                <div key={rw.id} className={`flex items-center justify-between gap-3 p-3 rounded-2xl border ${isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50 border-slate-200/80'}`}>
                  <div>
                    <div className="text-xs font-bold">{rw.title}</div>
                    <div className={`text-xs ${sub}`}>هزینه: {fa(rw.coin_cost)} سکه · موجودی: {fa(rw.stock)}</div>
                  </div>
                  <button
                    type="button"
                    disabled={data.coin < rw.coin_cost || rw.stock <= 0}
                    onClick={() => setConfirmReward(rw)}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold bg-gradient-to-r from-amber-500 to-orange-500 text-white disabled:opacity-40 cursor-pointer"
                  >
                    دریافت
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className={`rounded-2xl sm:rounded-3xl border p-4 sm:p-6 space-y-3 ${card}`}>
            <div className="flex items-center gap-2">
              <History size={18} className="text-sky-400" />
              <h3 className="text-sm sm:text-base font-bold">گردش حساب امتیاز و سکه</h3>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {(data.ledger ?? []).length === 0 ? (
                <p className={`text-xs ${sub}`}>هنوز رویداد امتیازی ثبت نشده است.</p>
              ) : (
                data.ledger.map((item) => (
                  <div key={item.id} className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs ${isDark ? 'bg-white/[0.02] border-white/5' : 'bg-slate-50 border-slate-200/70'}`}>
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{item.description}</div>
                      <div className={`text-xs ${sub}`}>{faDigits(item.jdate_key)} · {ENTRY_TYPE_LABELS[item.entry_type] || item.entry_type}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 tabular-nums font-bold">
                      {item.xp_delta !== 0 && (
                        <span className={item.xp_delta > 0 ? 'text-violet-600 dark:text-violet-400' : 'text-rose-500'}>
                          {item.xp_delta > 0 ? '+' : ''}{fa(item.xp_delta)} امتیاز
                        </span>
                      )}
                      {item.coin_delta !== 0 && (
                        <span className={item.coin_delta > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-rose-500'}>
                          {item.coin_delta > 0 ? '+' : ''}{fa(item.coin_delta)} سکه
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

      {/* Confirmation dialog before spending coins */}
      {confirmReward && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className={`w-full max-w-sm rounded-3xl border p-5 space-y-4 shadow-2xl ${card}`}>
            <h4 className="text-sm font-bold">تایید درخواست دریافت جایزه</h4>
            <p className={`text-xs leading-6 ${sub}`}>
              آیا مطمئن هستید که می‌خواهید جایزه «<strong className="text-[var(--sr-text-primary)]">{confirmReward.title}</strong>» را به ارزش <strong className="text-amber-600 dark:text-amber-400">{fa(confirmReward.coin_cost)} سکه</strong> درخواست کنید؟ پس از تایید، جایزه پس از تایید واحد پشتیبانی از طریق سبد پخش یا اعتبار فاکتور تحویل می‌شود و تا پیش از تایید امکان لغو وجود دارد.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmReward(null)}
                className="min-h-[40px] px-4 rounded-xl text-xs font-bold border border-slate-300 dark:border-white/15 cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => redeem(confirmReward.id)}
                className="min-h-[40px] px-4 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white cursor-pointer"
              >
                تایید و ثبت درخواست
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Active Rules Formula Transparency & Member Redemption Tracking (CLUB-06 / CLUB-07) */}
      {(data.redemptions?.length > 0 || data.active_rules?.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {data.redemptions?.length > 0 && (
            <div className={`rounded-2xl sm:rounded-3xl border p-4 sm:p-6 space-y-3 ${card}`}>
              <h3 className="text-sm sm:text-base font-bold">پیگیری درخواست‌های دریافت جایزه</h3>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {data.redemptions.map((rd) => {
                  const statusMap = {
                    pending: { lbl: 'در انتظار تایید', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
                    fulfilled: { lbl: 'تحویل‌شده', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' },
                    cancelled: { lbl: 'لغو و بازگشت سکه', cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300' },
                  }
                  const st = statusMap[rd.status] || statusMap.pending
                  return (
                    <div key={rd.id} className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs ${isDark ? 'bg-white/[0.02] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
                      <div>
                        <div className="font-bold">{rd.reward_title}</div>
                        <div className={`text-xs ${sub}`}>{fa(rd.coin_spent)} سکه · {rd.created_at?.slice(0, 10) || '—'}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {rd.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => cancelRedemption(rd.id)}
                            className="px-2.5 py-1 min-h-[32px] rounded-lg text-xs font-bold border border-rose-500/30 text-rose-600 dark:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                          >
                            لغو درخواست
                          </button>
                        )}
                        <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${st.cls}`}>{st.lbl}</span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {data.active_rules?.length > 0 && (
            <div className={`rounded-2xl sm:rounded-3xl border p-4 sm:p-6 space-y-3 ${card}`}>
              <h3 className="text-sm sm:text-base font-bold">قوانین شفاف کسب امتیاز و سکه</h3>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {data.active_rules.map((rl) => (
                  <div key={rl.id} className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs ${isDark ? 'bg-white/[0.02] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
                    <div>
                      <div className="font-bold">{rl.name}</div>
                      <div className={`text-xs ${sub}`}>رویداد: {EVENT_TYPE_LABELS[rl.event_type] || rl.event_type} · ضریب ×{fa(rl.multiplier)}</div>
                    </div>
                    <div className="font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                      +{fa(rl.xp_delta)} امتیاز / +{fa(rl.coin_delta)} سکه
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
