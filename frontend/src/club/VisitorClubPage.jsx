import { useEffect, useState } from 'react'
import { Award, CircleDollarSign, Users, Sparkles, Store, TrendingUp, Calendar, Crown, Medal, Layers, WifiOff } from 'lucide-react'
import { useApi } from '../api'
import { useAppearance } from '../AppearanceContext'
import { loadOfflineSnapshot, saveOfflineSnapshot, useOfflineStatus } from '../lib/offlineCache'
import { billions1, fa, fa2, faDigits, monthLabel } from '../format'
import { AppleCard, AppleKpiCard, Table } from '../ui'
import ActivityRingsWidget from '../ActivityRingsWidget'
import ReportCard, { linearRings, ringsFromScorecard } from './ReportCard'
import LadderLeaderboard from './LadderLeaderboard'
import EgmClubPanel from './EgmClubPanel'
import { PointsChart, Progress, TierBadge } from './clubShared'
import { HolographicCollectorCard } from '../components/AntigravityPrimitives'
import { ExecutiveSnapshotButton } from '../components/Phase2SpatialBI'
import { TripleTelemetryRings } from '../components/SpatialOverlays'

export function MyVisitorClub({ arg }) {
  const { isDark } = useAppearance()
  const [planId, setPlanId] = useState(null)
  // Hooks must run in the same order on every render, so these sit above the early returns.
  const [month, setMonth] = useState(null)
  const [scorecardRetry, setScorecardRetry] = useState(0)
  const team = useApi('/club/visitor/team', { ...(planId != null ? { plan_id: planId } : {}), ...(month ? { month } : {}), retry: scorecardRetry })
  const isOffline = useOfflineStatus()
  const snapKey = `visitor_team:${planId ?? 'default'}:${month ?? 'latest'}`
  const offlineSnap = team.error && !team.data ? loadOfflineSnapshot(snapKey) : null
  const teamData = team.data || offlineSnap?.data || null
  const isShowingOffline = Boolean(team.error && !team.data && offlineSnap?.data)

  useEffect(() => {
    if (team.data && !team.error) {
      saveOfflineSnapshot(snapKey, team.data)
    }
  }, [snapKey, team.data, team.error])

  const planTypeEarly = teamData?.plan?.plan_type
  const isLadder = planTypeEarly === 'ladder'
  const target = useApi('/target', { by: 'visitor', month: '' }, !isLadder && !team.loading)
  const sc = { data: teamData?.scorecard, loading: team.loading, error: isShowingOffline ? null : team.error }
  if (team.error && !offlineSnap?.data) return <div role="alert" dir="rtl"><p>{team.error}</p><button type="button" onClick={() => setScorecardRetry((n) => n + 1)}>تلاش مجدد</button>{planId != null && <button type="button" onClick={() => { setPlanId(null); setMonth(null) }}>بازگشت به طرح پیش‌فرض</button>}</div>
  if (team.loading) return <div className="banner" role="status" dir="rtl">در حال بارگذاری کارنامه…</div>

  const { plan } = teamData || {}
  // Requirement 2: Two clear sections (visitor_summary & portfolio_customers)
  const summary = teamData?.visitor_summary || {
    code: teamData?.code,
    name: teamData?.code,
    points: teamData?.points ?? 0,
    sales_rial: teamData?.sales_rial ?? 0,
    tier: teamData?.tier,
    history: teamData?.history || [],
    customers_count: teamData?.customers ?? 0,
    breakdown: teamData?.breakdown || [],
  }
  const customers = teamData?.portfolio_customers || teamData?.team || []
  const unboughtCustomers = teamData?.unbought_customers || []
  const visTarget = (target.data?.rows ?? []).find((r) => r.code === teamData?.code)

  if (!plan) {
    return (
      <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 space-y-6" dir="rtl">
        <AppleCard title="Sales Power Club — کارنامه و پرتفوی فروش">
          <div className={`text-center py-12 text-xs ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>در حال حاضر هیچ طرح فعالی برای ویزیتورها تعریف نشده است.</div>
        </AppleCard>
      </div>
    )
  }

  return (
    <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 space-y-6" dir="rtl">
      {(isShowingOffline || isOffline) && (
        <div
          role="status"
          dir="rtl"
          className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs font-bold text-amber-800 dark:text-amber-200 flex items-center gap-2"
        >
          <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>حالت آفلاین — نمایش آخرین کارنامه ذخیره‌شده</span>
        </div>
      )}
      {/* Visitor Header — 3D Holographic Collector Card */}
      <HolographicCollectorCard
        title="Sales Power Club — کارنامه و پرتفوی فروش"
        subtitle={summary.name ? `${summary.name} (کد ویزیتور: ${summary.code})` : `کد ویزیتور: ${summary.code}`}
        code={summary.code}
        rank={sc.data?.rank_national ?? null}
        points={isLadder && sc.data?.month_provisional && !(summary.points > 0) && sc.data?.month_score != null ? Math.round(sc.data.month_score * 10) / 10 : summary.points}
        extraRight={
          <div className="flex items-center gap-2">
            {summary.tier && <TierBadge tier={summary.tier} />}
            <ExecutiveSnapshotButton
              title="کارنامه باشگاه فروش"
              subtitle={summary.name ? `${summary.name} (${summary.code})` : `کد ویزیتور: ${summary.code}`}
              metrics={[
                { label: 'امتیاز کل', value: fa(summary.points ?? 0) },
                { label: 'رتبه کشوری', value: sc.data?.rank_national != null ? faDigits(sc.data.rank_national) : '—' },
                { label: 'فروش دوره', value: `${billions1(sc.data?.sales_rial ?? summary.sales_rial ?? 0)} م.ر` },
                { label: 'مشتری فعال', value: fa(sc.data?.customers_count ?? summary.customers_count ?? 0) },
              ]}
            />
          </div>
        }
        badgeText="پرتفوی رسمی فروش"
      />

      {/* Apple-Fitness-Style Triple Telemetry Rings */}
      <div data-tour="club-rings">
        <TripleTelemetryRings
          salesPct={visTarget?.achieved_pct != null ? visTarget.achieved_pct * 100 : (sc.data?.sales_rial ? 82 : 60)}
          coveragePct={Math.min(100, ((sc.data?.customers_count ?? summary.customers_count ?? 0) / Math.max(1, (customers?.length || 20))) * 100)}
          pointsPct={Math.min(100, Number(sc.data?.month_score ?? summary.points ?? 0))}
        />
      </div>

      {/* Visitor Plan Selector & Status */}
      <div data-tour="club-plan">
        <AppleCard
          title="طرح و دورهٔ کارنامه"
        subtitle={`بازه طرح: ${faDigits(plan.start_key)} تا ${faDigits(plan.end_key)}`}
        badge={isLadder ? (sc.data?.month ? monthLabel(sc.data.month) : 'نردبانی') : 'خطی'}
        action={
          <label className="flex items-center gap-2 text-xs font-bold">
            <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>انتخاب طرح</span>
            <select
              aria-label="انتخاب طرح"
              value={plan.id}
              onChange={(e) => { setPlanId(Number(e.target.value)); setMonth(null) }}
              className={`border rounded-xl px-3 py-1.5 text-xs font-semibold outline-none focus:ring-2 focus:ring-emerald-500/25 ${
                isDark ? 'bg-[var(--sr-bg-surface)] border-white/15 text-slate-100' : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            >
              {(team.data?.plans ?? [plan]).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {{ current: 'جاری', upcoming: 'آینده', archived: 'آرشیو', inactive: 'غیرفعال' }[p.status] || 'طرح'}
                </option>
              ))}
            </select>
          </label>
        }
      >
        {isLadder && (
          <p className={`mt-2 text-xs ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
            ماه کارنامه: <b className="text-emerald-400">{sc.data?.month ? monthLabel(sc.data.month) : 'بدون داده'}</b>؛{' '}
            {sc.data?.month_provisional ? 'امتیاز موقت و قابل تغییر' : 'ماه پایان‌یافته؛ قابل بازنگری با اصلاح داده'}
          </p>
        )}
      </AppleCard>
      </div>

      {/* First-fold Next Step Action Card for Mobile Visitors */}
      {isLadder && !sc.loading && !sc.error && sc.data?.kpis?.some((k) => k.next_step) && (
        <section
          aria-label="قدم بعدی فوری"
          className={`rounded-2xl border p-4 space-y-2 ${
            isDark ? 'border-emerald-500/25 bg-emerald-500/[0.06]' : 'border-emerald-200 bg-emerald-50/80'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className={`text-sm font-bold ${isDark ? 'text-emerald-300' : 'text-emerald-900'}`}>
              قدم بعدی برای ارتقای امتیاز
            </h2>
            {sc.data?.rank_national != null && (
              <span className={`text-xs font-bold tabular-nums ${isDark ? 'text-emerald-300' : 'text-emerald-800'}`}>
                رتبه کل: {faDigits(sc.data.rank_national)}
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {sc.data.kpis.filter((k) => k.next_step).slice(0, 2).map((k) => (
              <p key={k.key} className={`text-xs leading-relaxed ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                <b>{k.label}:</b>{' '}
                {fa(Math.ceil(k.next_step.additional))}{' '}
                {k.metric === 'basket' ? 'گروه' : k.metric === 'coverage_count' ? 'اشتراک' : k.metric === 'coverage' || k.metric === 'new_customers' ? 'مشتری' : k.metric === 'collection_days' ? 'روز کاهش' : 'ریال'}{' '}
                تا پله بعد (+{fa(Number(k.next_step.weighted_gain.toFixed(2)))} امتیاز وزنی)
              </p>
            ))}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
        <AppleKpiCard label="شناسه ویزیتور" value={faDigits(summary.code)} unit="کد سیستمی بازاریاب" icon={Store} tone="teal" />
        <AppleKpiCard
          label={isLadder && sc.data?.month_provisional && !(summary.points > 0) ? 'امتیاز زنده ماه جاری' : (isLadder ? 'جمع امتیاز ماه‌های پایان‌یافته' : 'امتیاز ویزیتور')}
          value={isLadder && sc.data?.month_provisional && !(summary.points > 0) && sc.data?.month_score != null ? fa(Math.round(sc.data.month_score * 10) / 10) : fa(summary.points)}
          unit={isLadder && sc.data?.month_provisional && !(summary.points > 0) ? `موقت ${sc.data?.month ? monthLabel(sc.data.month) : 'ماه جاری'} · پایان‌یافته: ${fa(summary.points)}` : (isLadder ? 'بدون امتیاز موقت ماه در جریان' : 'امتیاز کل کسب‌شده')}
          icon={Award}
          tone="teal"
        />
        <AppleKpiCard
          label={isLadder ? 'فروش ماه کارنامه بر مبنای تارگت' : 'فروش خالص کل پرتفوی'}
          value={isLadder ? (!sc.loading && !sc.error && sc.data?.sales_rial != null ? billions1(sc.data.sales_rial) : '—') : billions1(summary.sales_rial)}
          unit={isLadder ? (!sc.loading && !sc.error && sc.data?.sales_rial != null ? `${fa(sc.data.sales_rial)} ریال` : 'ریال؛ شامل پروموشن و کسر مرجوعی') : `${fa(summary.sales_rial)} ریال`}
          icon={CircleDollarSign}
          tone="amber"
        />
        <AppleKpiCard label={isLadder ? 'مشتریان خریدار ماه کارنامه' : 'مشتریان خریدار در دوره'} value={isLadder ? (!sc.loading && !sc.error && sc.data?.customers_count != null ? fa(sc.data.customers_count) : '—') : fa(summary.customers_count)} unit="مشتری یکتای فعال" icon={Users} tone="violet" />
      </div>

      {summary.activity_kpis && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
          <AppleKpiCard
            label="میانگین سطر فاکتور"
            value={summary.activity_kpis.avg_lines_per_invoice != null ? fa2(summary.activity_kpis.avg_lines_per_invoice) : '—'}
            unit={`${fa(summary.activity_kpis.sales_lines ?? 0)} سطر در ${fa(summary.activity_kpis.sales_invoices ?? 0)} فاکتور`}
            icon={Layers}
            tone="teal"
          />
          <AppleKpiCard
            label="میانگین فاکتور روزانه"
            value={summary.activity_kpis.avg_daily_invoices != null ? fa2(summary.activity_kpis.avg_daily_invoices) : '—'}
            unit={`${fa(summary.activity_kpis.sales_invoices ?? 0)} فاکتور در ${fa(summary.activity_kpis.active_days ?? 0)} روز فعال`}
            icon={Calendar}
            tone="blue"
          />
          <AppleKpiCard
            label="روزهای فعال فروش"
            value={fa(summary.activity_kpis.active_days ?? 0)}
            unit="روز دارای حداقل یک فاکتور"
            icon={Calendar}
            tone="green"
          />
          <AppleKpiCard
            label="تعداد فاکتورهای ثبت‌شده"
            value={fa(summary.activity_kpis.sales_invoices ?? 0)}
            unit="فقره فاکتور در بازه طرح"
            icon={TrendingUp}
            tone="amber"
          />
        </div>
      )}

      {/* Activity Rings for Visitor Club */}
      {(!arg || arg === 'dashboard') && (!isLadder || (!sc.loading && !sc.error && sc.data?.kpis?.length > 0)) && <ActivityRingsWidget
        type="visitor"
        customRings={isLadder ? ringsFromScorecard(sc.data) : linearRings(summary, visTarget)}
        title="حلقه‌های فعالیت ویزیتور"
        subtitle={isLadder
          ? 'تحقق هر شاخص کارنامه نسبت به هدف همان ماه'
          : 'تحقق تارگت ریالی از صفحه تارگت و مشتریان خریدار نسبت به ماه قبل'}
      />}

      {/* Section 1: Visitor Progress Bento Card */}
      {(!arg || arg === 'dashboard' || arg === 'targets') && (isLadder ? (
        <AppleCard
          title={`کارنامه اختصاصی در طرح: ${plan.name}`}
          subtitle="امتیاز هر شاخص از نردبان تحقق همین طرح"
          badge={summary.tier ? `درجه ${summary.tier.level}` : ''}
        >
          {sc.loading ? <p role="status">در حال بارگذاری کارنامه…</p>
            : sc.error ? <div role="alert"><p>{sc.error}</p><button type="button" onClick={() => setScorecardRetry((n) => n + 1)}>تلاش مجدد</button></div>
            : sc.data?.available === false ? <p role="status">{sc.data.reason || 'دادهٔ کارنامه در دسترس نیست.'}</p>
            : sc.data ? <ReportCard scorecard={sc.data} months={team.data?.months ?? []} month={month} onMonth={setMonth} />
            : <p role="status">{team.data?.unavailable_reason || 'دادهٔ کارنامه در دسترس نیست.'}</p>}
        </AppleCard>
      ) : (
      <AppleCard
        title={`کارنامه اختصاصی در طرح: ${plan.name}`}
        subtitle={`محاسبه مستقیم بر مبنای کل فروش خالص ویزیتور و قوانین گیمیفیکیشن طرح`}
        badge={summary.tier ? `سطح: ${summary.tier.level}` : ''}
      >
        <div className="space-y-5">
          <div className="flex items-center gap-4 flex-wrap">
            <TierBadge tier={summary.tier} />
            <div>
              <span className={`text-2xl font-black ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`}>{fa(summary.points)}</span>
              <span className={`text-xs mr-1.5 font-medium ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>امتیاز تجمیعی ویزیتور</span>
            </div>
            <div className="mr-auto text-left">
              <span className={`text-xs ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>فروش خالص کل پرتفوی: </span>
              <span className={`text-sm font-extrabold tabular-nums ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`}>{fa(summary.sales_rial)}</span>
              <span className={`text-xs mr-1 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>ریال</span>
            </div>
          </div>

          {summary.tier?.progress != null && (
            <Progress
              value={summary.tier.progress}
              label={`پیشرفت تحقق هدف امتیازی (${fa(summary.tier.target_points)} امتیاز)`}
              subtitle={summary.tier.points_needed_label}
            />
          )}

          {!!summary.breakdown?.length && (
            <div className={`pt-3 border-t ${isDark ? 'border-white/10' : 'border-black/[0.04]'}`}>
              <span className={`text-xs font-bold block mb-2 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>تفکیک امتیازات ویزیتور طبق قوانین طرح:</span>
              <div className="flex flex-wrap gap-2">
                {summary.breakdown.map((b, n) => (
                  <span key={n} className={`px-3 py-1.5 rounded-xl text-xs border flex items-center gap-1.5 ${
                    isDark ? 'bg-white/5 border-white/10 text-slate-200' : 'bg-[#F5F5F7] border-black/[0.04] text-[#1D1D1F]'
                  }`}>
                    <span className={isDark ? 'text-slate-400' : 'text-[#86868B]'}>{b.label}:</span>
                    <b className="font-bold text-emerald-400">{fa(b.points)}</b>
                    <span className={`text-xs ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>امتیاز</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </AppleCard>
      ))}

      {/* Section 2: Portfolio Customers Leaderboard */}
      {(!arg || arg === 'dashboard' || arg === 'rankings') && !isLadder && <AppleCard
        title="لیدربورد پرتفوی مشتریان من"
        subtitle="بررسی فروش خالص، امتیاز و فاصله هر مشتری تا ارتقای پله بعدی جهت پیگیری و تارگت‌گذاری"
        badge={`${customers.length} مشتری`}
      >
        <Table name="رتبه‌بندی مشتریان" rows={customers.map((r) => ({ ...r, _key: r.code }))} columns={[
          { label: 'رتبه', render: (r) => <span className={`font-bold ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`}>{fa(r.rank)}</span>, value: (r) => r.rank },
          { label: 'کد مشتری', render: (r) => <span dir="ltr" className="font-mono text-xs">{r.code}</span>, value: (r) => r.code },
          { label: 'نام مشتری', render: (r) => <b className={`font-bold ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`}>{r.name}</b>, value: (r) => r.name },
          { label: 'فروش خالص (ریال)', render: (r) => <span className="tabular-nums font-semibold">{fa(r.sales_rial)}</span>, value: (r) => r.sales_rial },
          { label: 'امتیاز', render: (r) => <span className="tabular-nums font-extrabold text-emerald-400">{fa(r.points)}</span>, value: (r) => r.points },
          { label: 'سطح مشتری', render: (r) => <TierBadge tier={r.tier} />, value: (r) => r.tier?.step ?? 0 },
          {
            label: 'فاصله تا پله بعدی',
            render: (r) => (
              <span className={`inline-flex items-center px-2.5 py-1 rounded-xl text-xs font-semibold ${
                r.points_to_next_tier > 0 ? 'bg-blue-50 text-blue-700 border border-blue-100' : 'bg-emerald-50 text-emerald-700 border border-emerald-100'
              }`}>
                {r.tier?.points_needed_label || (r.points_to_next_tier > 0 ? `${fa(r.points_to_next_tier)} امتیاز تا ${r.next_tier}` : 'بالاترین سطح')}
              </span>
            ),
            value: (r) => r.points_to_next_tier ?? 0,
          },
          { label: 'سهم از پرتفوی', render: (r) => faDigits(Math.round((r.sales_rial / (summary.sales_rial || 1)) * 100)) + '٪', value: (r) => r.sales_rial },
        ]} />
      </AppleCard>}

      {/* Section 2B: Unbought Route Customers for Ladder Coverage Completion */}
      {(!arg || arg === 'dashboard' || arg === 'targets') && isLadder && unboughtCustomers.length > 0 && (
        <AppleCard
          title="مشتریان خریدنکرده این ماه (کمک به تکمیل پوشش)"
          subtitle="مشتریان فعالی که در ماه‌های قبل از شما خرید داشته‌اند ولی در ماه کارنامه هنوز فاکتور خالص ندارند"
          badge={`${fa(unboughtCustomers.length)} مشتری`}
        >
          <Table
            name="مشتریان-خریدنکرده-مسیر"
            rows={unboughtCustomers.map((r) => ({ ...r, _key: r.code }))}
            pageSize={10}
            columns={[
              { label: 'کد مشتری', render: (r) => <span dir="ltr" className="font-mono text-xs">{r.code}</span>, value: (r) => r.code },
              { label: 'نام مشتری', render: (r) => <b className="font-bold">{r.name}</b>, value: (r) => r.name },
              { label: 'شعبه', render: (r) => r.branch || '—', value: (r) => r.branch || '' },
              { label: 'خرید قبلی (ریال)', render: (r) => <span className="tabular-nums">{fa(Math.round(r.prior_rial || 0))}</span>, value: (r) => r.prior_rial || 0 },
              { label: 'آخرین فاکتور', render: (r) => <span className="tabular-nums text-xs">{r.last_jdate ? faDigits(r.last_jdate) : '—'}</span>, value: (r) => r.last_jdate || 0 },
            ]}
          />
        </AppleCard>
      )}

      {/* Monthly Chart */}
      {!isLadder && <AppleCard title="روند امتیازات ماهانه پرتفوی" subtitle="روند رشد امتیازات ماهانه بر اساس فروش خالص تجمیعی">
        <PointsChart history={summary.history} name="نمودار امتیاز ماهانه ویزیتور" />
      </AppleCard>}

      {/* EGM Dual Economy, Missions, Rewards & Ledger */}
      <div data-tour="club-egm">
        <EgmClubPanel arg={arg} />
      </div>
    </div>
  )
}
