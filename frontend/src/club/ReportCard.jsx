import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Sparkles, Target, Users } from 'lucide-react'
import { useAppearance } from '../AppearanceContext'
import { fa, fa2, faDigits, monthLabel } from '../format'
import { Table } from '../ui'

const RING = {
  rial: { color: '#10B981', colorEnd: '#34D399', icon: Target, label: 'ریالی کل' },
  coverage: { color: '#8B5CF6', colorEnd: '#A78BFA', icon: Users, label: 'پوشش' },
  basket: { color: '#0071E3', colorEnd: '#42A1EC', icon: Sparkles, label: 'سبد فروشی' },
}

// One ring per KPI metric; a metric the plan does not score still gets a ring, marked as undefined.
export function ringsFromScorecard(scorecard) {
  const kpis = scorecard?.kpis ?? []
  return ['rial', 'coverage', 'basket'].map((metric) => {
    const kpi = kpis.find((k) => (metric === 'coverage' ? (k.metric === 'coverage' || k.metric === 'coverage_count') : k.metric === metric))
    const style = RING[metric]
    if (!kpi) {
      return { id: metric, ...style, label: 'تعریف نشده', value: '—', target: '—', progress: 0, percentage: 0 }
    }
    const isCount = kpi.metric === 'basket' || kpi.metric === 'coverage_count'
    const countTarget = isCount ? Math.max(...(kpi.ladder ?? []).map(([t]) => t), 0) : null
    const ratio = isCount ? (countTarget > 0 ? kpi.ratio / countTarget : 0) : (kpi.ratio ?? 0)
    const progress = Math.min(Math.max(ratio, 0), 1)
    const unitWord = kpi.metric === 'basket' ? 'گروه' : 'اشتراک'
    return {
      id: metric, label: kpi.label || style.label,
      value: isCount ? `${fa(kpi.ratio)} ${unitWord}` : fa(Math.round(kpi.actual)),
      target: isCount ? `${fa(countTarget)} ${unitWord}` : kpi.target == null ? '—' : fa(Math.round(kpi.target)),
      progress, percentage: Math.round(Math.max(ratio, 0) * 100),
      color: style.color, colorEnd: style.colorEnd, icon: style.icon,
    }
  })
}

// Linear plans: the rial ring is the Target page's own achievement; the coverage ring compares this
// month's buyers with the previous month's. There is no third ring because nothing measures it.
export function linearRings(summary, target) {
  const achieved = Math.min(Math.max(target?.achieved_pct ?? 0, 0), 1)
  const now = summary?.customers_count ?? 0
  const before = summary?.prev_customers_count ?? 0
  const coverage = before > 0 ? Math.min(now / before, 1) : 0
  return [
    { id: 'rial', label: 'تحقق تارگت ریالی', value: `${faDigits(Math.round(achieved * 100))}٪`, target: '۱۰۰٪',
      progress: achieved, percentage: Math.round(achieved * 100), ...RING.rial },
    { id: 'coverage', label: 'مشتریان نسبت به ماه قبل', value: fa(now), target: fa(before),
      progress: coverage, percentage: Math.round(coverage * 100), ...RING.coverage },
  ]
}

const ladderRule = (ladder = [], metric) =>
  ladder.map(([t, s]) => `از ${metric === 'basket' ? `${fa(t)} گروه` : metric === 'new_customers' ? `${fa(t)} مشتری` : metric === 'coverage_count' ? `${fa(t)} اشتراک` : `${faDigits(Math.round(t * 100))}٪ تحقق`} ${fa2(s)} امتیاز`).join(' · ')

export default function ReportCard({ scorecard, months = [], month, onMonth }) {
  const { isDark } = useAppearance()
  if (!scorecard) return null
  const rows = scorecard.kpis ?? []
  const history = (scorecard.history ?? []).map((h) => ({ ...h, label: monthLabel(h.month) }))
  const tone = isDark ? 'text-slate-400' : 'text-[#86868B]'
  const primaryText = isDark ? 'text-slate-100' : 'text-[#1D1D1F]'

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <div>
          <div className={`text-sm font-bold ${primaryText}`}>{scorecard.name || scorecard.code}</div>
          <div className={`text-xs mt-0.5 ${tone}`}>
            درجه {scorecard.grade ?? '—'} · {fa(scorecard.tenure ?? 0)} ماه · رتبه کشوری {fa(scorecard.rank_national ?? '—')}
            {' · '}رتبه شعبه و درجه {fa(scorecard.rank_branch ?? '—')}
            {scorecard.prize ? ` · جایزه برآوردی ${fa(scorecard.prize)} ریال` : ''}
          </div>
        </div>
        <div className="mr-auto flex items-center gap-2">
          <span className={`text-xs ${tone}`}>ماه:</span>
          <select value={month ?? scorecard.month ?? ''} onChange={(e) => onMonth?.(e.target.value)}
            className={`border rounded-xl px-3 py-1.5 text-xs ${isDark ? 'bg-[var(--sr-bg-surface)] border-white/10 text-slate-100' : 'bg-white border-black/[0.08] text-[#1D1D1F]'}`}>
            {months.map((m) => <option key={m.month} value={m.month}>{monthLabel(m.month)}</option>)}
          </select>
        </div>
      </div>

      <div className={`text-xs leading-relaxed ${tone}`}>
        <p>{scorecard.ranking_note}</p>
        {scorecard.data_cutoff && <p>آخرین تاریخ فروش در داده: {faDigits(scorecard.data_cutoff)}</p>}
        <p>
          وضعیت ماه: {scorecard.month_frozen ? 'قفل‌شده (اسنپ‌شات قطعی)' : scorecard.month_provisional ? 'در جریان (امتیاز موقت)' : 'ماه پایان‌یافته؛ قابل بازنگری'}
          {' · '}کانال: {scorecard.channel || 'عمومی'}
          {scorecard.rank_supervisor != null ? ` · رتبه سرپرستی: ${faDigits(scorecard.rank_supervisor)}` : ''}
          {' · '}جمع ماه‌های پایان‌یافته: {fa(Number((scorecard.total ?? 0).toFixed(2)))}
        </p>
      </div>

      {/* First-fold Next Step Action Card for Visitor Mobile UX (CLUB-09) */}
      {rows.length > 0 && <section aria-label="قدم بعدی" className={`space-y-2 border rounded-xl p-3 ${isDark ? 'border-emerald-500/25 bg-emerald-500/[0.05]' : 'border-emerald-200 bg-emerald-50/70'}`}>
        <h3 className="text-sm font-bold">قدم بعدی برای ارتقای امتیاز</h3>
        {rows.map((k) => (
          <div key={k.key} className="text-xs leading-relaxed space-y-1">
            <p>
              {k.label}
              {k.target_estimated ? <span className="mx-1.5 text-xs px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">تارگت برآوردی</span> : null}:{' '}
              {k.target_missing ? 'هدف ثبت نشده؛ ابتدا هدف این شاخص باید تکمیل شود.'
                : k.next_step ? (
                  <>
                    {k.next_step.remaining_pct != null ? `با ${faDigits(k.next_step.remaining_pct)}٪ بیشتر (` : ''}
                    {fa(Math.ceil(k.next_step.additional))} {k.metric === 'basket' ? 'گروه' : k.metric === 'coverage_count' ? 'اشتراک' : k.metric === 'coverage' || k.metric === 'new_customers' ? 'مشتری' : k.metric === 'collection_days' ? 'روز کاهش' : 'ریال'} تا پله بعد
                    {k.next_step.remaining_pct != null ? ')' : ''}؛ {fa(Number(k.next_step.weighted_gain.toFixed(2)))} امتیاز وزنی بیشتر
                  </>
                ) : 'بالاترین پلهٔ امتیازی این شاخص محقق شده است.'}
            </p>
            {k.metric === 'basket' && k.near_threshold_groups?.length > 0 && (
              <p className={`text-xs ${tone}`}>
                گروه‌های نزدیک به ۷۰٪: {k.near_threshold_groups.slice(0, 3).map((g) => `${g.group} (${faDigits(Math.round(g.ratio * 100))}٪)`).join(' · ')}
              </p>
            )}
          </div>
        ))}
        <p className={`text-xs ${tone}`}>این فاصله با ثابت ماندن هدف و سایر داده‌ها محاسبه می‌شود؛ مرجوعی یا اصلاح هدف می‌تواند نتیجه را تغییر دهد.</p>
      </section>}

      {history.length > 0 && (
        <div className="h-56 w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={history} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#E5E5EA" strokeDasharray="3 3" />
              <XAxis dataKey="label" reversed tickLine={false} axisLine={false} tick={{ fill: '#86868B', fontSize: 11 }} />
              <YAxis orientation="right" tickFormatter={fa} tickLine={false} axisLine={false} width={44} tick={{ fill: '#86868B', fontSize: 11 }} />
              <Tooltip formatter={(v) => [fa(v), 'امتیاز']} />
              {scorecard.ladder_max ? <ReferenceLine y={scorecard.ladder_max} stroke="#e4a53a" strokeDasharray="4 4" /> : null}
              <Bar dataKey="points" name="امتیاز" fill="#0071E3" radius={[8, 8, 0, 0]} maxBarSize={34} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {rows.length === 0 ? (
        <p className={`text-xs font-semibold rounded-xl p-3 border ${isDark ? 'text-amber-300 bg-amber-500/10 border-amber-500/25' : 'text-amber-700 bg-amber-50 border-amber-200'}`} role="status">
          {scorecard.note || 'برای این ماه کارنامه‌ای ثبت نشده است.'}
        </p>
            ) : (
        <>
          <div className="sm:hidden space-y-2.5">
            {rows.map((r) => (
              <div key={r.key} className={`rounded-xl border p-3 space-y-1.5 ${isDark ? 'border-white/10 bg-white/[0.03]' : 'border-slate-200 bg-slate-50/70'}`}>
                <div className="flex items-center justify-between gap-2">
                  <b className={`text-xs font-bold ${primaryText}`}>{r.label}</b>
                  <span className={`text-xs font-extrabold tabular-nums ${isDark ? 'text-sky-400' : 'text-[#0071E3]'}`}>
                    {fa2(Number((r.weighted ?? 0).toFixed(2)))} امتیاز وزنی
                  </span>
                </div>
                <div className={`flex items-center justify-between gap-2 text-[11px] ${tone} tabular-nums`}>
                  <span>تحقق: {r.metric === 'basket' ? `${fa(r.ratio)} گروه` : r.metric === 'new_customers' ? `${fa(r.ratio)} مشتری` : r.metric === 'coverage_count' ? `${fa(r.ratio)} اشتراک` : `${faDigits(Math.round((r.ratio ?? 0) * 100))}٪`}</span>
                  <span>امتیاز: {fa2(r.score)} (ضریب {fa2(r.weight)})</span>
                </div>
              </div>
            ))}
          </div>
          <div className="hidden sm:block">
        <Table name="شاخص‌های کارنامه" rows={rows.map((k) => ({ ...k, _key: k.key }))} columns={[
          { label: 'شاخص', render: (r) => <b className={`font-bold ${primaryText}`}>{r.label}</b>, value: (r) => r.label },
          { label: 'هدف', render: (r) => r.metric === 'basket' ? `${fa(Math.max(...(r.ladder ?? [[0]]).map(([t]) => t)))} گروه` : r.metric === 'new_customers' ? `${fa(Math.max(...(r.ladder ?? [[0]]).map(([t]) => t)))} مشتری` : r.metric === 'coverage_count' ? `${fa(Math.max(...(r.ladder ?? [[0]]).map(([t]) => t)))} اشتراک` : (r.target == null ? '—' : <span className="tabular-nums">{fa(Math.round(r.target))}</span>), value: (r) => r.target ?? 0 },
          { label: 'واقعی', render: (r) => <span className="tabular-nums">{r.metric === 'basket' ? `${fa(r.ratio)} گروه` : r.metric === 'new_customers' ? `${fa(Math.round(r.actual ?? r.ratio ?? 0))} مشتری` : r.metric === 'coverage_count' ? `${fa(Math.round(r.actual ?? r.ratio ?? 0))} اشتراک` : fa(Math.round(r.actual))}</span>, value: (r) => (r.metric === 'basket' || r.metric === 'new_customers' || r.metric === 'coverage_count') ? r.ratio : r.actual },
          { label: 'تحقق', render: (r) => <span className="tabular-nums">{r.metric === 'basket' ? `${fa(r.ratio)} گروه` : r.metric === 'new_customers' ? `${fa(r.ratio)} مشتری` : r.metric === 'coverage_count' ? `${fa(r.ratio)} اشتراک` : `${faDigits(Math.round((r.ratio ?? 0) * 100))}٪`}</span>, value: (r) => r.ratio },
          { label: 'امتیاز', render: (r) => <span className={`tabular-nums font-bold ${primaryText}`}>{fa2(r.score)}</span>, value: (r) => r.score },
          { label: 'ضریب', render: (r) => <span className="tabular-nums">{fa2(r.weight)}</span>, value: (r) => r.weight },
          { label: 'امتیاز وزنی', render: (r) => <span className={`tabular-nums font-extrabold ${isDark ? 'text-sky-400' : 'text-[#0071E3]'}`}>{fa2(Number((r.weighted ?? 0).toFixed(2)))}</span>, value: (r) => r.weighted },
        ]} />
          </div>
        </>
      )}

      {rows.filter((k) => k.ladder?.length).map((k) => (
        <p key={k.key} className={`text-xs leading-relaxed ${tone}`}>قاعده نردبان {k.label}: {ladderRule(k.ladder, k.metric)}</p>
      ))}
    </div>
  )
}
