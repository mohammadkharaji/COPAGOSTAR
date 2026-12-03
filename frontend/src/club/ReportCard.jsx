import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Sparkles, Target, Users } from 'lucide-react'
import { useAppearance } from '../AppearanceContext'
import { fa, fa2, faDigits, monthLabel } from '../format'
import { Table } from '../ui'

const RING = {
  rial: { color: '#30D158', colorEnd: '#16A34A', icon: Target, label: 'ریالی کل' },
  coverage: { color: '#BF5AF2', colorEnd: '#A855F7', icon: Users, label: 'پوشش' },
  basket: { color: '#0A84FF', colorEnd: '#60A5FA', icon: Sparkles, label: 'سبد فروشی' },
}

// One ring per KPI metric; a metric the plan does not score still gets a ring, marked as undefined.
export function ringsFromScorecard(scorecard) {
  const kpis = scorecard?.kpis ?? []
  return ['rial', 'coverage', 'basket'].map((metric) => {
    const kpi = kpis.find((k) => k.metric === metric)
    const style = RING[metric]
    if (!kpi) {
      return { id: metric, ...style, label: 'تعریف نشده', value: '—', target: '—', progress: 0, percentage: 0 }
    }
    const basketTarget = metric === 'basket' ? Math.max(...(kpi.ladder ?? []).map(([t]) => t), 0) : null
    const ratio = metric === 'basket' ? (basketTarget > 0 ? kpi.ratio / basketTarget : 0) : (kpi.ratio ?? 0)
    const progress = Math.min(Math.max(ratio, 0), 1)
    return {
      id: metric, label: kpi.label || style.label,
      value: metric === 'basket' ? `${fa(kpi.ratio)} گروه` : fa(Math.round(kpi.actual)),
      target: metric === 'basket' ? `${fa(basketTarget)} گروه` : kpi.target == null ? '—' : fa(Math.round(kpi.target)),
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
  ladder.map(([t, s]) => `از ${metric === 'basket' ? `${fa(t)} گروه` : metric === 'new_customers' ? `${fa(t)} مشتری` : `${faDigits(Math.round(t * 100))}٪ تحقق`} ${fa2(s)} امتیاز`).join(' · ')

export default function ReportCard({ scorecard, months = [], month, onMonth }) {
  const { isDark } = useAppearance()
  if (!scorecard) return null
  const rows = scorecard.kpis ?? []
  const history = (scorecard.history ?? []).map((h) => ({ ...h, label: monthLabel(h.month) }))
  const tone = 'text-[var(--text-secondary)]'
  const primaryText = 'text-[var(--text-primary)]'

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <div>
          <div className={`text-sm font-bold ${primaryText}`}>{scorecard.name || scorecard.code}</div>
          <div className={`text-[11px] mt-0.5 tabular-nums ${tone}`}>
            درجه {scorecard.grade ?? '—'} · {fa(scorecard.tenure ?? 0)} ماه · رتبه کشوری {fa(scorecard.rank_national ?? '—')}
            {' · '}رتبه شعبه و درجه {fa(scorecard.rank_branch ?? '—')}
            {scorecard.prize ? ` · جایزه برآوردی ${fa(scorecard.prize)} ریال` : ''}
          </div>
        </div>
        <div className="mr-auto flex items-center gap-2">
          <span className={`text-xs ${tone}`}>ماه:</span>
          <select value={month ?? scorecard.month ?? ''} onChange={(e) => onMonth?.(e.target.value)}
            className="glass-pill rounded-full px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] outline-none cursor-pointer">
            {months.map((m) => <option key={m.month} value={m.month} className={isDark ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-900'}>{monthLabel(m.month)}</option>)}
          </select>
        </div>
      </div>

      <div className={`text-xs leading-relaxed tabular-nums ${tone}`}>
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
      {rows.length > 0 && <section aria-label="قدم بعدی" className="glass-inset space-y-2 border border-[#0A84FF]/25 rounded-2xl p-4">
        <h3 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#0A84FF]" />
          <span>قدم بعدی برای ارتقای امتیاز</span>
        </h3>
        {rows.map((k) => (
          <div key={k.key} className="text-xs leading-relaxed space-y-1 text-[var(--text-primary)] tabular-nums">
            <p>
              {k.label}
              {k.target_estimated ? <span className="mx-1.5 text-[10px] px-2 py-0.5 rounded-full bg-[#FF9F0A]/15 text-[#FF9F0A] font-bold">تارگت برآوردی</span> : null}:{' '}
              {k.target_missing ? 'هدف ثبت نشده؛ ابتدا هدف این شاخص باید تکمیل شود.'
                : k.next_step ? (
                  <>
                    {k.next_step.remaining_pct != null ? `با ${faDigits(k.next_step.remaining_pct)}٪ بیشتر (` : ''}
                    {fa(Math.ceil(k.next_step.additional))} {k.metric === 'basket' ? 'گروه' : k.metric === 'coverage' || k.metric === 'new_customers' ? 'مشتری' : k.metric === 'collection_days' ? 'روز کاهش' : 'ریال'} تا پله بعد
                    {k.next_step.remaining_pct != null ? ')' : ''}؛ {fa(Number(k.next_step.weighted_gain.toFixed(2)))} امتیاز وزنی بیشتر
                  </>
                ) : 'بالاترین پلهٔ امتیازی این شاخص محقق شده است.'}
            </p>
            {k.metric === 'basket' && k.near_threshold_groups?.length > 0 && (
              <p className={`text-[11px] ${tone}`}>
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
              <CartesianGrid vertical={false} stroke="rgba(148, 163, 184, 0.12)" strokeDasharray="3 3" />
              <XAxis dataKey="label" reversed tickLine={false} axisLine={false} tick={{ fill: isDark ? '#94A3B8' : '#475569', fontSize: 11, fontFamily: 'Vazirmatn' }} />
              <YAxis orientation="right" tickFormatter={fa} tickLine={false} axisLine={false} width={44} tick={{ fill: isDark ? '#94A3B8' : '#475569', fontSize: 11, fontFamily: 'Vazirmatn' }} />
              <Tooltip
                formatter={(v) => [fa(v), 'امتیاز']}
                contentStyle={{
                  background: isDark ? 'rgba(22, 27, 38, 0.88)' : 'rgba(255, 255, 255, 0.92)',
                  backdropFilter: 'blur(20px)',
                  borderRadius: '16px',
                  border: isDark ? '1px solid rgba(255,255,255,0.12)' : '1px solid rgba(15,23,42,0.08)',
                  color: isDark ? '#F8FAFC' : '#0F172A',
                  fontSize: '12px',
                  direction: 'rtl',
                  fontFamily: 'Vazirmatn, sans-serif',
                }}
              />
              {scorecard.ladder_max ? <ReferenceLine y={scorecard.ladder_max} stroke="#FF9F0A" strokeDasharray="4 4" /> : null}
              <Bar dataKey="points" name="امتیاز" fill="#0A84FF" radius={[8, 8, 0, 0]} maxBarSize={34} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {rows.length === 0 ? (
        <p className="glass-inset text-xs font-semibold rounded-2xl p-3.5 border border-[#FF9F0A]/30 text-[#FF9F0A]" role="status">
          {scorecard.note || 'برای این ماه کارنامه‌ای ثبت نشده است.'}
        </p>
      ) : (
        <Table name="شاخص‌های کارنامه" rows={rows.map((k) => ({ ...k, _key: k.key }))} columns={[
          { label: 'شاخص', render: (r) => <b className={`font-bold ${primaryText}`}>{r.label}</b>, value: (r) => r.label },
          { label: 'هدف', render: (r) => r.metric === 'basket' ? <span className="tabular-nums">{fa(Math.max(...(r.ladder ?? [[0]]).map(([t]) => t)))} گروه</span> : r.metric === 'new_customers' ? <span className="tabular-nums">{fa(Math.max(...(r.ladder ?? [[0]]).map(([t]) => t)))} مشتری</span> : (r.target == null ? '—' : <span className="tabular-nums">{fa(Math.round(r.target))}</span>), value: (r) => r.target ?? 0 },
          { label: 'واقعی', render: (r) => <span className="tabular-nums">{r.metric === 'basket' ? `${fa(r.ratio)} گروه` : r.metric === 'new_customers' ? `${fa(Math.round(r.actual ?? r.ratio ?? 0))} مشتری` : fa(Math.round(r.actual))}</span>, value: (r) => (r.metric === 'basket' || r.metric === 'new_customers') ? r.ratio : r.actual },
          { label: 'تحقق', render: (r) => <span className="tabular-nums">{r.metric === 'basket' ? `${fa(r.ratio)} گروه` : r.metric === 'new_customers' ? `${fa(r.ratio)} مشتری` : `${faDigits(Math.round((r.ratio ?? 0) * 100))}٪`}</span>, value: (r) => r.ratio },
          { label: 'امتیاز', render: (r) => <span className={`tabular-nums font-bold ${primaryText}`}>{fa2(r.score)}</span>, value: (r) => r.score },
          { label: 'ضریب', render: (r) => <span className="tabular-nums">{fa2(r.weight)}</span>, value: (r) => r.weight },
          { label: 'امتیاز وزنی', render: (r) => <span className={`tabular-nums font-extrabold ${isDark ? 'text-sky-400' : 'text-[#0A84FF]'}`}>{fa2(Number((r.weighted ?? 0).toFixed(2)))}</span>, value: (r) => r.weighted },
        ]} />
      )}

      {rows.filter((k) => k.ladder?.length).map((k) => (
        <p key={k.key} className={`text-[11px] leading-relaxed ${tone}`}>قاعده نردبان {k.label}: {ladderRule(k.ladder, k.metric)}</p>
      ))}
    </div>
  )
}
