import { useState } from 'react'
import { Award, CircleDollarSign, Users, Sparkles, Store, TrendingUp, Calendar, Crown, Medal, Layers } from 'lucide-react'
import { useApi } from '../api'
import { useAppearance } from '../AppearanceContext'
import { billions1, fa, fa2, faDigits, monthLabel } from '../format'
import { AppleCard, AppleKpiCard, Table } from '../ui'
import ActivityRingsWidget from '../ActivityRingsWidget'
import EgmClubPanel from './EgmClubPanel'
import { PointsChart, Progress, TierBadge, sum } from './clubShared'

export function MyClub({ arg }) {
  const { isDark } = useAppearance()
  const me = useApi('/club/me', {})
  const [i, setI] = useState(0)
  if (me.error) return <div className="w-full max-w-[1600px] mx-auto px-6 p-6" role="alert" dir="rtl"><div className="rounded-[28px] bg-rose-50/90 border border-rose-200 text-rose-700 p-5 text-xs font-semibold">{me.error}</div></div>
  if (me.loading) return <div className="w-full max-w-[1600px] mx-auto px-6 p-6 text-center text-xs text-[#86868B]" dir="rtl">در حال بارگذاری…</div>
  const { code = '', name = '', plans = [] } = me.data || {}
  const activePlans = plans.filter((p) => p.plan?.status === 'current' || p.plan?.active)
  const kpiSource = activePlans.length ? activePlans : plans
  const plan = plans.length ? plans[Math.min(i, plans.length - 1)] : null
  const activeTier = plan?.tier

  return (
    <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 space-y-6" dir="rtl">
      {/* Header Bento */}
      <div className="sr-surface-card relative overflow-hidden rounded-2xl sm:rounded-3xl p-4 sm:p-6 flex items-center justify-between flex-wrap gap-4">
        <div className="absolute top-0 inset-x-6 h-[2px] bg-gradient-to-l from-amber-500/0 via-amber-400/85 to-emerald-400/65 pointer-events-none" />
        <div className="flex items-center gap-4">
          <span className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-500 via-amber-400 to-orange-500 text-white flex items-center justify-center shadow-md shadow-amber-500/25">
            <Crown size={24} />
          </span>
          <div>
            <h1 className={`text-lg font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>Customer Club — امتیاز من</h1>
            <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{name ? `${name} (شناسه: ${code})` : `شناسه مشتری: ${code}`}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {activeTier && <TierBadge tier={activeTier} />}
          <span className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30">
            عضو رسمی باشگاه
          </span>
        </div>
      </div>

      {/* KPI Bento Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
        <AppleKpiCard label="شناسه مشتری" value={faDigits(code)} unit="کد یکتای عضویت" icon={Store} tone="teal" />
        <AppleKpiCard label="امتیاز طرح‌های جاری" value={fa(sum(kpiSource, 'points'))} unit={`${faDigits(kpiSource.length)} طرح فعال`} icon={Award} tone="teal" />
        <AppleKpiCard label="فروش خالص طرح‌های جاری" value={fa(sum(kpiSource, 'sales_rial'))} unit="ریال خالص" icon={CircleDollarSign} tone="amber" />
        <AppleKpiCard label="وضعیت سطح وفاداری" value={activeTier?.level || '—'} unit={activeTier?.points_needed_label || 'فعال'} icon={Sparkles} tone="violet" />
      </div>

      {/* Activity Rings for Customer Club B2B */}
      <div data-tour="club-rings">
        <ActivityRingsWidget
          type="b2b"
          data={{
            tier: activeTier,
            tier_progress: plan?.tier?.progress,
            points: plan?.points,
            sku_diversity: plan?.sku_diversity ?? null,
            purchase_frequency: plan?.purchase_frequency ?? null,
          }}
          title="حلقه‌های رشد وفاداری (Apple Activity Rings)"
          subtitle="فاصله تا سطح بعدی (برنزی ➔ نقره‌ای ➔ طلایی)، تنوع کالایی و تکرار خرید ماهانه"
        />
      </div>

      {!plan ? (
        <div data-tour="club-plan">
          <AppleCard title="طرح‌های من">
            <div className="text-center py-12 text-xs text-[#86868B]">هیچ طرح فعالی برای شما تعریف نشده است.</div>
          </AppleCard>
        </div>
      ) : (
        <div data-tour="club-plan" className="space-y-6">
          {/* Active Plan Bento Card */}
          <AppleCard
            title={plan.plan.name}
            subtitle={`بازه طرح: ${faDigits(plan.plan.start_key)} تا ${faDigits(plan.plan.end_key)}`}
            badge={plan.tier ? `سطح: ${plan.tier.level}` : ''}
            action={
              <div className={`flex items-center gap-1.5 p-1 rounded-2xl border flex-wrap ${
                isDark ? 'bg-white/[0.04] border-white/10' : 'bg-[#F5F5F7] border-black/[0.04]'
              }`}>
                {plans.map((p, n) => (
                  <button
                    key={p.plan.id}
                    type="button"
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      n === i
                        ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm'
                        : isDark
                        ? 'text-slate-400 hover:text-slate-200'
                        : 'text-[#86868B] hover:text-[#1D1D1F]'
                    }`}
                    onClick={() => setI(n)}
                  >
                    {p.plan.name}
                  </button>
                ))}
              </div>
            }
          >
            <div className="space-y-5">
              <div className="flex items-center gap-4 flex-wrap">
                <TierBadge tier={plan.tier} />
                <div>
                  <span className={`text-2xl font-black ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`}>{fa(plan.points)}</span>
                  <span className={`text-xs mr-1.5 font-medium ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>امتیاز کسب‌شده</span>
                </div>
                <div className="mr-auto text-left">
                  <span className={`text-xs ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>فروش خالص: </span>
                  <span className={`text-sm font-extrabold tabular-nums ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`}>{fa(plan.sales_rial)}</span>
                  <span className={`text-xs mr-1 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>ریال</span>
                </div>
              </div>

              {plan.tier?.progress != null && (
                <Progress
                  value={plan.tier.progress}
                  label={`پیشرفت تحقق هدف امتیازی (${fa(plan.tier.target_points)} امتیاز)`}
                  subtitle={plan.tier.points_needed_label}
                />
              )}

              {!!plan.breakdown?.length && (
                <div className={`pt-3 border-t ${isDark ? 'border-white/10' : 'border-black/[0.04]'}`}>
                  <span className={`text-xs font-bold block mb-2 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>تفکیک امتیازات طبق شاخص‌ها:</span>
                  <div className="flex flex-wrap gap-2">
                    {plan.breakdown.map((b, n) => (
                      <span key={n} className={`px-3 py-1.5 rounded-xl text-xs border flex items-center gap-1.5 ${
                        isDark ? 'bg-white/5 border-white/10 text-slate-200' : 'bg-[#F5F5F7] border-black/[0.04] text-[#1D1D1F]'
                      }`}>
                        <span className={isDark ? 'text-slate-400' : 'text-[#86868B]'}>{b.label}:</span>
                        <b className="font-bold text-emerald-700 dark:text-emerald-400">{fa(b.points)}</b>
                        <span className={`text-xs ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>امتیاز</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </AppleCard>

          {/* Monthly Trend Bento */}
          <AppleCard title="روند امتیازات ماه‌به‌ماه" subtitle="محاسبه‌شده بر مبنای رشد تجمعی فروش خالص (ستون‌ها دقیقاً برابر کل امتیاز هستند)">
            <PointsChart history={plan.history} name="نمودار امتیاز ماهانه" />
          </AppleCard>

          {/* All Plans Table Bento */}
          <AppleCard title="تاریخچه تمامی طرح‌ها" subtitle="خلاصه عملکرد عضو در طرح‌های مختلف باشگاه">
            <Table name="طرح‌های من" rows={plans.map((p) => ({ ...p, _key: p.plan.id }))} pageSize={10} columns={[
              { label: 'نام طرح', render: (r) => <b className="font-bold">{r.plan.name}</b>, value: (r) => r.plan.name },
              { label: 'شروع', render: (r) => faDigits(r.plan.start_key), value: (r) => r.plan.start_key },
              { label: 'پایان', render: (r) => faDigits(r.plan.end_key), value: (r) => r.plan.end_key },
              { label: 'فروش خالص (ریال)', render: (r) => <span className="tabular-nums font-semibold">{fa(r.sales_rial)}</span>, value: (r) => r.sales_rial },
              { label: 'امتیاز', render: (r) => <span className="tabular-nums font-extrabold text-emerald-700 dark:text-emerald-400">{fa(r.points)}</span>, value: (r) => r.points },
              { label: 'سطح وفاداری', render: (r) => <TierBadge tier={r.tier} />, value: (r) => r.tier?.step ?? 0 },
              { label: 'فاصله تا پله بعد', render: (r) => <span className="text-xs text-slate-400">{r.tier?.points_needed_label || '—'}</span>, value: (r) => r.tier?.points_needed ?? 0 },
            ]} />
          </AppleCard>
        </div>
      )}

      <div data-tour="club-egm">
        <EgmClubPanel kind="b2b" />
      </div>
    </div>
  )
}
