import { useEffect, useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Award, CircleDollarSign, Users, Sparkles, Store, TrendingUp, Calendar, Plus, Trash2, Crown, Medal, LayoutDashboard, Layers, X } from 'lucide-react'
import { postJson, useApi } from './api'
import { useAppearance } from './AppearanceContext'
import { billions1, fa, fa2, faDigits, monthLabel } from './format'
import { AppleCard, AppleKpiCard, Table } from './ui'
import ActivityRingsWidget from './ActivityRingsWidget'
import LadderPlanForm from './club/LadderPlanForm'
import { DEFAULT_KPIS, validateConfig } from './club/ladder'
import LadderLeaderboard from './club/LadderLeaderboard'
import ReportCard, { linearRings, ringsFromScorecard } from './club/ReportCard'
import EgmClubPanel from './club/EgmClubPanel'
import EgmAdminPanel from './club/EgmAdminPanel'
import JalaliDatePicker from './components/JalaliDatePicker'

// One page per club, both backed by the same /api/club/<kind>/... routes. `kind` is 'b2b' or 'visitor'.
const CLUBS = {
  b2b: { title: 'Customer Club', codeLabel: 'کد مشتری' },
  visitor: { title: 'Sales Power Club', codeLabel: 'کد ویزیتور' },
}
const TIER_TONE = { 'پله ۱': '#b45309', 'پله ۲': '#64748b', 'پله ۳': '#ca8a04', 'پله ۴': '#6d28d9' }

function Progress({ value, label, subtitle }) {
  const { isDark } = useAppearance()
  const pctv = Math.min(100, Math.max(0, Math.round((value ?? 0) * 100)))
  return (
    <div className="space-y-2" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pctv} aria-label={label}>
      <div className={`flex justify-between items-center text-xs font-semibold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
        <span>{label}</span>
        <span className={`tabular-nums font-bold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>{faDigits(pctv)}٪</span>
      </div>
      <div className={`h-2.5 rounded-full overflow-hidden p-0.5 border ${isDark ? 'bg-black/30 border-white/5' : 'bg-slate-100 border-slate-200'}`}>
        <div
          className="h-full rounded-full bg-gradient-to-r from-emerald-600 via-teal-500 to-emerald-400 transition-colors duration-700 shadow-xs"
          style={{ width: `${pctv}%` }}
        />
      </div>
      {subtitle && (
        <div className={`text-xs font-medium text-left ${isDark ? 'text-slate-400' : 'text-slate-500'}`} dir="rtl">
          {subtitle}
        </div>
      )}
    </div>
  )
}

function TierBadge({ tier }) {
  if (!tier?.level) return null
  const tone = TIER_TONE[tier.level] ?? '#64748b'
  return (
    <span
      className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold tracking-tight shadow-sm"
      style={{ background: `${tone}15`, color: tone, border: `1px solid ${tone}35` }}
    >
      {tier.level}
    </span>
  )
}

function PointsChart({ history, name }) {
  const data = (history ?? []).map((h) => ({ ...h, label: monthLabel(h.month) }))
  if (!data.length) return <div className="text-center py-10 text-xs text-[#86868B]">داده‌ای برای نمایش نیست.</div>
  return (
    <div className="h-72 w-full mt-2" dir="ltr" role="img" aria-label={name}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
          <defs>
            <linearGradient id="appleClubBar" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#059669" />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="#E5E5EA" strokeDasharray="3 3" />
          <XAxis dataKey="label" reversed tickLine={false} axisLine={false} tick={{ fill: '#86868B', fontSize: 12 }} />
          <YAxis orientation="right" tickFormatter={(v) => fa(v)} tickLine={false} axisLine={false} width={50} tick={{ fill: '#86868B', fontSize: 12 }} />
          <Tooltip formatter={(v) => [fa(v), 'امتیاز']} />
          <Bar dataKey="points" name="امتیاز" fill="url(#appleClubBar)" radius={[8, 8, 0, 0]} maxBarSize={36} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

function PlanForm({ kind, core, onCreated }) {
  const { isDark } = useAppearance()
  const [name, setName] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [rate, setRate] = useState('')
  const [target, setTarget] = useState('')
  const [tierPoints, setTierPoints] = useState('')
  const [rules, setRules] = useState([])
  const [planType, setPlanType] = useState('linear')
  const [ladderCfg, setLadderCfg] = useState({ kpis: DEFAULT_KPIS, grade_bands: [], prize_table: [] })
  const [msg, setMsg] = useState('')
  const isLadder = planType === 'ladder'
  const setRule = (i, k, v) => setRules((rs) => rs.map((r, n) => (n === i ? { ...r, [k]: v } : r)))
  const submit = (e) => {
    e.preventDefault()
    if (isLadder) {
      const errs = validateConfig(ladderCfg)
      if (errs.length) { setMsg(errs[0]); return }
    }
    const parsedTiers = tierPoints
      ? tierPoints.split(',').map((x) => Number(x.trim())).filter((x) => !isNaN(x) && x > 0)
      : null
    const body = {
      name, core,
      start_key: Number(start.replace(/\D/g, '')),
      end_key: Number(end.replace(/\D/g, '')),
      rial_per_point: isLadder ? 0 : Number(rate),
      ...(isLadder ? { plan_type: 'ladder', config: ladderCfg } : {}),
      target_points: target ? Number(target.replace(/\D/g, '')) : null,
      tier_points: parsedTiers && parsedTiers.length === 4 ? parsedTiers : null,
      rules: isLadder ? [] : rules.filter((r) => Number(r.ratio) > 0).map((r) => ({
        label: r.label, metric: r.metric, ratio: Number(r.ratio), factor: Number(r.factor) || 0,
        brand: r.brand || null, main_group: null, new_customers: false,
      })),
    }
    postJson(`/club/${kind}/plans`, body)
      .then(() => { setMsg('طرح ذخیره شد.'); setName(''); setStart(''); setEnd(''); setRate(''); setTarget(''); setTierPoints(''); onCreated() })
      .catch((err) => setMsg(err.message))
  }
  return (
    <form onSubmit={submit} className={`mb-6 p-6 rounded-2xl sm:rounded-3xl border space-y-4 ${
      isDark ? 'bg-[var(--sr-bg-surface)] border-emerald-500/15' : 'bg-[#F5F5F7] border-black/[0.05]'
    }`} dir="rtl">
      <h3 className={`text-sm font-bold ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`}>تعریف طرح جدید گیمیفیکیشن و وفاداری</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <div>
          <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-slate-300' : 'text-[#86868B]'}`}>نام طرح</label>
          <input className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
            isDark ? 'bg-white/5 border-white/10 text-slate-100' : 'bg-white border-black/[0.08] text-[#1D1D1F]'
          }`} placeholder="مثلاً: طرح پاییزه ۱۴۰۵" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
          <span className={`block text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>عنوان نمایشی طرح در کارنامه</span>
        </div>
        <div>
          <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-slate-300' : 'text-[#86868B]'}`}>شروع (۱۴۰۵۰۷۰۱)</label>
          <JalaliDatePicker value={start} onChange={setStart} placeholder="14050701" required defaultMonth={7} />
          <span className={`block text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>کلیک کنید و تاریخ شروع را انتخاب کنید</span>
        </div>
        <div>
          <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-slate-300' : 'text-[#86868B]'}`}>پایان (۱۴۰۵۰۷۳۰)</label>
          <JalaliDatePicker value={end} onChange={setEnd} placeholder="14050930" required defaultMonth={9} />
          <span className={`block text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>کلیک کنید و تاریخ پایان را انتخاب کنید</span>
        </div>
        {kind === 'visitor' && (
          <div>
            <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-slate-300' : 'text-[#86868B]'}`}>نوع طرح</label>
            <select className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
              isDark ? 'bg-[var(--sr-bg-surface)] border-white/10 text-slate-100' : 'bg-white border-black/[0.08] text-[#1D1D1F]'
            }`} value={planType} onChange={(e) => setPlanType(e.target.value)}>
              <option value="linear">خطی</option><option value="ladder">نردبان تحقق</option>
            </select>
            <span className={`block text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>خطی (ساده) یا نردبان چندشاخصی</span>
          </div>
        )}
        {!isLadder && <div>
          <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-slate-300' : 'text-[#86868B]'}`}>ریال به ازای امتیاز</label>
          <input className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
            isDark ? 'bg-white/5 border-white/10 text-slate-100' : 'bg-white border-black/[0.08] text-[#1D1D1F]'
          }`} dir="ltr" placeholder="10000000" value={rate} onChange={(e) => setRate(e.target.value)} required inputMode="numeric" />
          <span className={`block text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>مبلغ فروش خالص برای ۱ امتیاز</span>
        </div>}
        {!isLadder && <div>
          <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-slate-300' : 'text-[#86868B]'}`}>هدف امتیاز (اختیاری)</label>
          <input className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
            isDark ? 'bg-white/5 border-white/10 text-slate-100' : 'bg-white border-black/[0.08] text-[#1D1D1F]'
          }`} dir="ltr" placeholder="1000" value={target} onChange={(e) => setTarget(e.target.value)} inputMode="numeric" />
          <span className={`block text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>سقف ۱۰۰٪ نوار پیشرفت عضو</span>
        </div>}
        {!isLadder && <div>
          <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-slate-300' : 'text-[#86868B]'}`}>پله‌ها (مثال: 10,20,30,40)</label>
          <input className={`w-full border rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
            isDark ? 'bg-white/5 border-white/10 text-slate-100' : 'bg-white border-black/[0.08] text-[#1D1D1F]'
          }`} dir="ltr" placeholder="250, 500, 750, 1000" value={tierPoints} onChange={(e) => setTierPoints(e.target.value)} />
          <span className={`block text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>۴ آستانه برای سطوح پله ۱ تا ۴</span>
        </div>}
      </div>

      {isLadder && <LadderPlanForm value={ladderCfg} onChange={setLadderCfg} />}
      {!isLadder && <div className={`p-4 rounded-2xl border space-y-3 ${
        isDark ? 'bg-white/[0.02] border-white/10' : 'bg-white border-black/[0.05]'
      }`}>
        <div className="flex items-center justify-between">
          <span className={`text-xs font-bold ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`}>قوانین و ضرایب گیمیفیکیشن (اختیاری)</span>
          <button
            type="button"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 transition-colors cursor-pointer"
            onClick={() => setRules((rs) => [...rs, { label: '', metric: 'rial', ratio: '100000', factor: '1', brand: '', new_customers: false }])}
          >
            <Plus size={13} />
            <span>افزودن قانون</span>
          </button>
        </div>
        <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>اگر خالی بماند: امتیاز = فروش خالص (پس از کسر مرجوعی) ÷ ریال به ازای هر امتیاز.</p>
        {rules.map((r, i) => (
          <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end p-3 rounded-xl border ${
            isDark ? 'bg-white/5 border-white/10' : 'bg-[#F5F5F7] border-black/[0.03]'
          }`} key={i}>
            <div>
              <label className={`block text-xs mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>عنوان قانون</label>
              <input className={`w-full border rounded-lg px-2.5 py-1.5 text-xs ${
                isDark ? 'bg-[var(--sr-bg-surface)] border-white/10 text-slate-100' : 'bg-white border-black/[0.08] text-[#1D1D1F]'
              }`} placeholder="مثلاً: فروش برند کوپا" value={r.label} onChange={(e) => setRule(i, 'label', e.target.value)} />
            </div>
            <div>
              <label className={`block text-xs mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>شاخص محاسبه</label>
              <select className={`w-full border rounded-lg px-2.5 py-1.5 text-xs ${
                isDark ? 'bg-[var(--sr-bg-surface)] border-white/10 text-slate-100' : 'bg-white border-black/[0.08] text-[#1D1D1F]'
              }`} value={r.metric} onChange={(e) => setRule(i, 'metric', e.target.value)}>
                <option value="rial">ریال خالص فروش</option><option value="qty">تعداد کالای خالص</option>
                <option value="lines">سطر فاکتور (غیرمرجوعی)</option><option value="customers">تعداد مشتری یکتا</option>
              </select>
            </div>
            <div>
              <label className={`block text-xs mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>نسبت (هر X واحد)</label>
              <input className={`w-full border rounded-lg px-2.5 py-1.5 text-xs ${
                isDark ? 'bg-[var(--sr-bg-surface)] border-white/10 text-slate-100' : 'bg-white border-black/[0.08] text-[#1D1D1F]'
              }`} dir="ltr" placeholder="10000000" inputMode="numeric" value={r.ratio} onChange={(e) => setRule(i, 'ratio', e.target.value)} />
            </div>
            <div>
              <label className={`block text-xs mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>ضریب (امتیاز هر پله)</label>
              <input className={`w-full border rounded-lg px-2.5 py-1.5 text-xs ${
                isDark ? 'bg-[var(--sr-bg-surface)] border-white/10 text-slate-100' : 'bg-white border-black/[0.08] text-[#1D1D1F]'
              }`} dir="ltr" placeholder="1" inputMode="numeric" value={r.factor} onChange={(e) => setRule(i, 'factor', e.target.value)} />
            </div>
            <div>
              <label className={`block text-xs mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>برند (اختیاری)</label>
              <input className={`w-full border rounded-lg px-2.5 py-1.5 text-xs ${
                isDark ? 'bg-[var(--sr-bg-surface)] border-white/10 text-slate-100' : 'bg-white border-black/[0.08] text-[#1D1D1F]'
              }`} placeholder="مثلاً: کوپا" value={r.brand} onChange={(e) => setRule(i, 'brand', e.target.value)} />
            </div>
            <div className="flex justify-end">
              <button type="button" className="text-rose-400 hover:text-rose-300 p-1.5 rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer" onClick={() => setRules((rs) => rs.filter((_, n) => n !== i))}>
                <Trash2 size={15} />
              </button>
            </div>
          </div>
        ))}
      </div>}

      <div className="flex items-center gap-3 pt-2">
        <button type="submit" className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-sm shadow-emerald-500/25 transition-colors cursor-pointer">
          ثبت طرح
        </button>
        {msg && <p className="text-xs font-semibold text-emerald-400" role="status">{msg}</p>}
      </div>
    </form>
  )
}

function PlanDefinition({ kind, core }) {
  const { isDark } = useAppearance()
  const [tick, setTick] = useState(0)
  const plans = useApi(`/club/${kind}/plans`, { core, v: tick })
  const rows = (plans.data?.plans ?? []).map((p) => ({ ...p, _key: p.id }))
  return (
    <AppleCard title="تعریف و مدیریت طرح‌ها" subtitle="طرح‌های فعال گیمیفیکیشن باشگاه" badge={`${rows.length} طرح`}>
      <PlanForm kind={kind} core={core} onCreated={() => setTick((n) => n + 1)} />
      <Table name="طرح‌ها" rows={rows} pageSize={10} columns={[
        { label: 'نام', render: (r) => <b className={`font-bold ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`}>{r.name}</b>, value: (r) => r.name },
        { label: 'نوع', render: (r) => <span className="text-xs">{r.plan_type === 'ladder' ? 'نردبان تحقق' : 'خطی'}</span>, value: (r) => r.plan_type || 'linear' },
        { label: 'شروع', render: (r) => faDigits(r.start_key), value: (r) => r.start_key },
        { label: 'پایان', render: (r) => faDigits(r.end_key), value: (r) => r.end_key },
        { label: 'ریال به ازای امتیاز', render: (r) => r.plan_type === 'ladder' ? '—' : fa(r.rial_per_point), value: (r) => r.rial_per_point },
        {
          label: 'هدف / شاخص‌ها و اوزان',
          render: (r) => {
            if (r.plan_type === 'ladder' && Array.isArray(r.config?.kpis) && r.config.kpis.length) {
              return (
                <span className="text-xs leading-relaxed">
                  {r.config.kpis.map((k) => `${k.label} (${faDigits(Math.round((k.weight ?? 0) * 100))}٪)`).join(' · ')}
                </span>
              )
            }
            return Array.isArray(r.tier_points) ? r.tier_points.map(fa).join(' › ') : r.target_points ? fa(r.target_points) : '—'
          },
          value: (r) => r.target_points ?? r.config?.kpis?.length ?? 0,
        },
      ]} />
    </AppleCard>
  )
}

function ScorecardPanel({ planId, code, month, onMonth, months }) {
  const q = { plan_id: planId, code, ...(month ? { month } : {}) }
  const sc = useApi('/club/visitor/scorecard', q, planId != null)
  return (
    <div className="mt-5 pt-5 border-t border-black/[0.06]">
      {sc.error ? <p className="text-xs font-semibold text-rose-600" role="alert">{sc.error}</p>
        : sc.loading ? <p className="text-xs text-[#86868B]">در حال بارگذاری کارنامه…</p>
        : <ReportCard scorecard={sc.data} months={months} month={month} onMonth={onMonth} />}
    </div>
  )
}

function PointsView({ kind, core, chosenPlanId, onPlanChange }) {
  const { isDark } = useAppearance()
  const plans = useApi(`/club/${kind}/plans`, { core })
  const [internalPlanId, setInternalPlanId] = useState(null)
  const planId = chosenPlanId ?? internalPlanId
  const chosen = plans.data?.plans?.some((p) => p.id === planId) ? planId : plans.data?.plans?.[0]?.id ?? null
  const points = useApi(`/club/${kind}/points`, { plan_id: chosen ?? 0 }, chosen != null)
  const rows = points.data?.rows ?? []
  const [code, setCode] = useState(null)
  const [month, setMonth] = useState(null)
  const [selectedSeller, setSelectedSeller] = useState(null)

  const handlePlanChange = (newId) => {
    setInternalPlanId(newId)
    if (onPlanChange) onPlanChange(newId)
    setCode(null)
    setMonth(null)
    setSelectedSeller(null)
  }

  if (points.data?.plan?.plan_type === 'ladder') {
    return (
      <AppleCard
        title="جدول رتبه‌بندی نردبان تحقق"
        subtitle="امتیاز هر ویزیتور در هر ماه؛ ماه در جریان جدا مشخص شده است"
        badge={`${rows.length} ویزیتور`}
        action={
          <select
            value={chosen ?? ''}
            onChange={(e) => handlePlanChange(Number(e.target.value))}
            className={`border rounded-xl px-3 py-1.5 text-xs ${
              isDark ? 'bg-[var(--sr-bg-surface)] border-white/10 text-slate-100' : 'bg-[#F5F5F7] border-black/[0.06] text-[#1D1D1F]'
            }`}
          >
            {(plans.data?.plans ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        }
      >
        <LadderLeaderboard data={points.data} onSelect={setCode} />
        {code && <ScorecardPanel planId={chosen} code={code} month={month} onMonth={setMonth} months={points.data?.months ?? []} />}
      </AppleCard>
    )
  }

  return (
    <AppleCard
      title={kind === 'b2b' ? 'امتیازات و کارنامه مشتریان' : 'امتیازات اعضا'}
      subtitle={kind === 'b2b' ? 'فهرست امتیازات اعضای Customer Club بر اساس فروش خالص (پس از کسر مرجوعی)' : 'فهرست امتیازات اعضای Sales Power Club بر اساس فروش خالص (پس از کسر مرجوعی)'}
      badge={`${rows.length} ${kind === 'b2b' ? 'مشتری' : 'عضو'}`}
      action={
        <div className="flex items-center gap-2">
          <span className={`text-xs font-medium ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>طرح فعال:</span>
          <select
            value={chosen ?? ''}
            onChange={(e) => handlePlanChange(Number(e.target.value))}
            className={`border rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
              isDark ? 'bg-[var(--sr-bg-surface)] border-white/10 text-slate-100' : 'bg-[#F5F5F7] border-black/[0.06] text-[#1D1D1F]'
            }`}
          >
            {(plans.data?.plans ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
      }
    >
      {/* Seller Quick Profile Drawer (B2B Club) */}
      {selectedSeller && (
        <div className={`p-4 sm:p-5 rounded-2xl border mb-5 transition-colors shadow-sm ${
          isDark ? 'bg-emerald-950/20 border-emerald-500/30 text-slate-100' : 'bg-emerald-50/80 border-emerald-200 text-slate-900'
        }`}>
          <div className="flex items-center justify-between flex-wrap gap-3 mb-3">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-500 text-white flex items-center justify-center shadow-xs">
                <Store size={20} />
              </span>
              <div>
                <h3 className="text-sm font-bold">{selectedSeller.name}</h3>
                <span className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`} dir="ltr">
                  {kind === 'visitor' ? 'کد ویزیتور' : 'کد مشتری'}: {selectedSeller.code}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {kind === 'b2b' && (
                <a
                  href={`#customer/${encodeURIComponent(selectedSeller.code)}`}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs transition-colors"
                >
                  مشاهده پروفایل جامع مشتری
                </a>
              )}
              <button
                type="button"
                onClick={() => setSelectedSeller(null)}
                className={`inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-xl border transition-colors cursor-pointer ${
                  isDark ? 'border-white/10 text-slate-300 hover:bg-white/10' : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span>بستن</span>
                <X size={13} />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/5">
              <span className={`block mb-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>فروش خالص ریالی:</span>
              <span className="font-extrabold text-sm tabular-nums">{billions1(selectedSeller.sales_rial)} میلیارد ریال</span>
              <span className={`text-xs block mt-0.5 tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>{fa(selectedSeller.sales_rial)} ریال</span>
            </div>
            <div className="p-3 rounded-xl bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/5">
              <span className="text-slate-400 block mb-1">امتیاز کسب‌شده:</span>
              <span className="font-extrabold text-sm text-emerald-400 tabular-nums">{fa(selectedSeller.points)}</span>
            </div>
            <div className="p-3 rounded-xl bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/5">
              <span className="text-slate-400 block mb-1">رتبه / جایگاه در طرح:</span>
              <span className="font-bold text-amber-400">
                رتبه {fa(rows.findIndex((r) => r.code === selectedSeller.code) + 1 || 1)} از {fa(rows.length)}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/5">
              <span className="text-slate-400 block mb-1">تفکیک شاخص‌ها:</span>
              <span className="font-medium truncate block">
                {selectedSeller.breakdown?.length ? selectedSeller.breakdown.map((b) => `${b.label}: ${fa(b.points)}`).join(' · ') : 'فروش عادی'}
              </span>
            </div>
          </div>
        </div>
      )}

      <Table
        name="امتیازها"
        rows={rows}
        pageSize={25}
        onRow={(r) => setSelectedSeller(r)}
        columns={[
          { label: CLUBS[kind]?.codeLabel || 'کد', render: (r) => <span className={`font-bold ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`} dir="ltr">{r.code}</span>, value: (r) => r.code },
          { label: kind === 'visitor' ? 'نام ویزیتور' : 'نام مشتری', render: (r) => <span className="font-semibold cursor-pointer hover:underline text-emerald-500">{r.name}</span>, value: (r) => r.name },
          { label: 'فروش خالص (ریال)', render: (r) => <span className={`tabular-nums font-semibold ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`}>{fa(r.sales_rial)}</span>, value: (r) => r.sales_rial },
          { label: 'امتیاز', render: (r) => <span className="tabular-nums font-extrabold text-emerald-400">{fa(r.points)}</span>, value: (r) => r.points },
          { label: 'تفکیک', render: (r) => (r.breakdown?.length ? r.breakdown.map((b) => `${b.label}: ${fa(b.points)}`).join(' · ') : '—'), value: (r) => r.breakdown?.length ?? 0 },
        ]}
      />
    </AppleCard>
  )
}

const tabForArg = (a) => (a === 'tiers' || a === 'targets' ? 'tiers' : a === 'points' || a === 'rankings' ? 'points' : 'dashboard')

export function ClubPage({ kind, core, arg }) {
  const { isDark } = useAppearance()
  const [activeTab, setActiveTab] = useState(() => tabForArg(arg))

  useEffect(() => {
    setActiveTab(tabForArg(arg))
  }, [arg])

  const plans = useApi(`/club/${kind}/plans`, { core })
  const planList = plans.data?.plans ?? []
  const [chosenPlanId, setChosenPlanId] = useState(null)
  const chosen = chosenPlanId ?? planList[0]?.id ?? null
  const points = useApi(`/club/${kind}/points`, { plan_id: chosen ?? 0 }, chosen != null)
  const rows = points.data?.rows ?? []
  const activePlan = points.data?.plan || planList.find((p) => p.id === chosen) || planList[0] || null
  const isB2b = kind === 'b2b'

  // High-level summary calculations for B2B Sellers Club
  const { totalMembers, totalPoints, totalRial, topMember, topThree, tierCounts, ringsData } = useMemo(() => {
    const totalMembers = rows.length
    let totalPoints = 0
    let totalRial = 0
    let pointsCount = 0
    let gold = 0
    let silver = 0
    let bronze = 0

    let tSilver = 500
    let tGold = 1000
    if (Array.isArray(activePlan?.tier_points) && activePlan.tier_points.length >= 3) {
      const sorted = [...activePlan.tier_points].map(Number).sort((a, b) => a - b)
      tSilver = sorted[1] || 500
      tGold = sorted[2] || 1000
    }

    for (let i = 0; i < totalMembers; i++) {
      const r = rows[i]
      const pts = r.points ?? r.total_score ?? (r.total > 0 ? r.total : (r.provisional_month?.score ?? 0))
      const rial = r.sales_rial ?? r.total_sales ?? 0
      totalPoints += pts
      totalRial += rial
      if (pts > 0) {
        pointsCount++
        if (pts >= tGold) gold++
        else if (pts >= tSilver) silver++
        else bronze++
      }
    }
    const topMember = rows[0] || null
    const topThree = rows.slice(0, 3)
    const ringsData = kind === 'visitor' ? {
      points: totalPoints,
      tier_progress: totalMembers > 0 ? pointsCount / totalMembers : 0,
      target_rial: totalRial > 0 ? totalRial : 1,
      sales_rial: totalRial,
      target_visits: totalMembers > 0 ? totalMembers : 1,
      successful_visits: pointsCount,
    } : {
      points: totalPoints,
      tier_progress: totalMembers > 0 ? pointsCount / totalMembers : 0,
      sku_diversity: activePlan?.sku_diversity ?? null,
      purchase_frequency: activePlan?.purchase_frequency ?? null,
    }
    return {
      totalMembers,
      totalPoints,
      totalRial,
      topMember,
      topThree,
      tierCounts: { gold, silver, bronze, pointsCount },
      ringsData,
    }
  }, [rows, kind, activePlan])

  const tabs = [
    { id: 'dashboard', label: isB2b ? 'داشبورد مشتریان' : 'داشبورد تیم فروش', icon: LayoutDashboard },
    { id: 'tiers', label: isB2b ? 'طرح‌ها و سطوح وفاداری' : 'طرح‌ها، تارگت و قوانین', icon: Layers },
    { id: 'points', label: isB2b ? 'کارنامه و امتیازات مشتریان' : 'رتبه‌بندی و کارنامه', icon: Medal },
  ]

  return (
    <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 space-y-6" dir="rtl">
      {/* Executive Club Header Bento */}
      <div className="sr-surface-card relative overflow-hidden rounded-2xl sm:rounded-3xl p-4 sm:p-6 flex items-center justify-between flex-wrap gap-4">
        <div
          className={`absolute top-0 inset-x-6 h-[2px] pointer-events-none ${
            isB2b
              ? 'bg-gradient-to-l from-amber-500/0 via-amber-400/85 to-emerald-400/65'
              : 'bg-gradient-to-l from-teal-500/0 via-emerald-400/80 to-sky-400/60'
          }`}
        />

        <div className="flex items-center gap-3.5">
          <span
            className={`w-11 h-11 rounded-2xl text-white flex items-center justify-center shadow-md shrink-0 ${
              isB2b
                ? 'bg-gradient-to-tr from-amber-500 via-amber-400 to-orange-500 shadow-amber-500/25'
                : 'bg-gradient-to-tr from-emerald-500 to-teal-400 shadow-emerald-500/25'
            }`}
          >
            {isB2b ? <Crown size={22} /> : <Award size={22} />}
          </span>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className={`text-base sm:text-lg font-black tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {CLUBS[kind]?.title || 'باشگاه'}
              </h1>
              <span
                className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                  isB2b
                    ? isDark
                      ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                      : 'bg-amber-50 border-amber-200 text-amber-700'
                    : isDark
                    ? 'bg-teal-500/15 border-teal-500/30 text-teal-300'
                    : 'bg-teal-50 border-teal-200 text-teal-700'
                }`}
              >
                {isB2b ? 'باشگاه طلایی B2B' : 'باشگاه قدرت فروش'}
              </span>
              {activePlan?.name && (
                <span
                  className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                    isDark
                      ? 'bg-white/[0.05] border-white/10 text-slate-300'
                      : 'bg-slate-100 border-slate-200 text-slate-600'
                  }`}
                >
                  {activePlan.name}
                </span>
              )}
            </div>
            <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              {isB2b
                ? 'مدیریت طرح‌های وفاداری فروشگاه‌ها، رتبه‌بندی پله‌های امتیاز و جوایز مشتریان'
                : 'مدیریت قوانین گیمیفیکیشن، پله‌ها و کارنامه ویزیتورها'}
            </p>
          </div>
        </div>

        {/* Animated Tab Controls */}
        <div
          className={`flex items-center gap-1 p-1 rounded-2xl border flex-wrap ${
            isDark ? 'bg-white/[0.04] border-white/[0.08]' : 'bg-slate-100/90 border-slate-200/80'
          }`}
        >
          {tabs.map((tab) => {
            const TabIcon = tab.icon
            const active = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
                  active
                    ? isB2b
                      ? 'bg-gradient-to-l from-amber-500 to-orange-500 text-white shadow-sm shadow-amber-500/25'
                      : 'bg-gradient-to-l from-emerald-600 to-teal-500 text-white shadow-sm shadow-emerald-500/25'
                    : isDark
                    ? 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                }`}
              >
                <TabIcon size={14} />
                <span>{tab.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* KPI Bento Grid for Customer Club & Sales Power Club */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
        <AppleKpiCard
          label={isB2b ? 'تعداد کل مشتریان عضو' : 'تعداد ویزیتورهای طرح'}
          value={points.loading && !points.data ? '—' : fa(totalMembers)}
          unit={isB2b ? 'فروشگاه / خریدار عمده' : 'بازاریاب فعال در طرح'}
          icon={Users}
          tone="teal"
        />
        <AppleKpiCard
          label="مجموع امتیازات اعطا شده"
          value={points.loading && !points.data ? '—' : fa(totalPoints)}
          unit={isB2b ? 'امتیاز فعال باشگاه' : 'امتیاز تجمیعی تیم فروش'}
          icon={Award}
          tone="amber"
        />
        <AppleKpiCard
          label={isB2b ? 'فروش خالص ریالی اعضا' : 'فروش خالص تیم در طرح'}
          value={points.loading && !points.data ? '—' : `${billions1(totalRial)} م.ر`}
          unit={points.loading && !points.data ? 'در حال محاسبه…' : `${fa(totalRial)} ریال`}
          icon={CircleDollarSign}
          tone="blue"
        />
        <AppleKpiCard
          label={isB2b ? 'برترین مشتری طرح' : 'ویزیتور صدر جدول'}
          value={topMember ? (topMember.name || topMember.code) : '—'}
          unit={topMember ? `${fa(Number((topMember.points ?? topMember.total_score ?? (topMember.total > 0 ? topMember.total : (topMember.provisional_month?.score ?? 0))).toFixed(2)))} امتیاز` : 'در حال ارزیابی'}
          icon={Crown}
          tone="violet"
        />
      </div>

      {/* Dynamic View based on Active Tab */}
      {activeTab === 'dashboard' && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Top 3 Champions Podium */}
            <div className="lg:col-span-5">
              <AppleCard
                goldAccent={isB2b}
                title={isB2b ? 'برترین مشتریان باشگاه' : 'برترین ویزیتورهای طرح'}
                subtitle={isB2b ? '۳ مشتری صدر جدول در طرح فعال' : '۳ بازاریاب صدر جدول در طرح فعال'}
                badge={`${fa(tierCounts.pointsCount)} عضو امتیازدار`}
                className="h-full"
              >
                {topThree.length > 0 ? (
                  <div className="space-y-2.5">
                    {topThree.map((m, idx) => {
                      const pts = m.points ?? m.total_score ?? (m.total > 0 ? m.total : (m.provisional_month?.score ?? 0))
                      const rial = m.sales_rial ?? m.total_sales ?? 0
                      return (
                        <div
                          key={m.code || idx}
                          className={`flex items-center justify-between gap-3 p-3 rounded-2xl border transition-colors ${
                            isDark
                              ? 'bg-white/[0.03] border-white/[0.07] hover:border-emerald-500/30'
                              : 'bg-slate-50/80 border-slate-200/70 hover:border-emerald-300'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-8 h-8 rounded-xl flex items-center justify-center font-black text-xs shrink-0 ${
                                idx === 0
                                  ? 'bg-gradient-to-tr from-amber-500 to-yellow-300 text-amber-950 shadow-sm shadow-amber-500/30'
                                  : idx === 1
                                  ? 'bg-slate-300 text-slate-800'
                                  : 'bg-orange-500/25 text-orange-400 border border-orange-500/30'
                              }`}
                            >
                              {fa(idx + 1)}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold truncate">{m.name || m.code}</div>
                              <div className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                                فروش خالص: {billions1(rial)} میلیارد ریال
                              </div>
                            </div>
                          </div>
                          <div className="text-left shrink-0">
                            <div className={`text-sm font-black tabular-nums ${isB2b ? 'text-amber-400' : 'text-emerald-400'}`}>
                              {fa(pts)}
                            </div>
                            <div className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>امتیاز</div>
                          </div>
                        </div>
                      )
                    })}

                    {/* Tier Distribution Micro Strip */}
                    <div className="grid grid-cols-3 gap-2 pt-2">
                      <div className="p-2 rounded-xl bg-amber-500/12 border border-amber-500/20 text-center">
                        <div className="text-xs font-black text-amber-400 tabular-nums">{fa(tierCounts.gold)}</div>
                        <div className="text-xs text-amber-300/80 font-semibold">سطح طلایی</div>
                      </div>
                      <div className={`p-2 rounded-xl border text-center ${
                        isDark ? 'bg-slate-500/15 border-slate-500/25' : 'bg-slate-100 border-slate-200'
                      }`}>
                        <div className="text-xs font-black tabular-nums">{fa(tierCounts.silver)}</div>
                        <div className={`text-xs font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>سطح نقره‌ای</div>
                      </div>
                      <div className="p-2 rounded-xl bg-orange-500/12 border border-orange-500/20 text-center">
                        <div className="text-xs font-black text-orange-400 tabular-nums">{fa(tierCounts.bronze)}</div>
                        <div className="text-xs text-orange-300/80 font-semibold">سطح برنزی</div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className={`py-10 text-center text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    هنوز امتیازی در طرح فعال ثبت نشده است.
                  </div>
                )}
              </AppleCard>
            </div>

            <div className="lg:col-span-7">
              <ActivityRingsWidget
                type={kind === 'visitor' ? 'visitor' : 'b2b'}
                data={ringsData}
                title={kind === 'visitor' ? 'شاخص‌های کلیدی فعالیت ویزیتورها (Sales Power Club)' : 'شاخص‌های کلیدی Customer Club'}
                subtitle={kind === 'visitor' ? 'تحقق تارگت، ویزیت موفق و نسبت وصول مطالبات' : 'ارتقای پله‌های وفاداری، تنوع برندها و تکرار سفارشات فروشگاه‌ها'}
              />
            </div>
          </div>

          <PointsView kind={kind} core={core} chosenPlanId={chosen} onPlanChange={setChosenPlanId} />
        </>
      )}

      {activeTab === 'tiers' && (
        <div className="space-y-6">
          <PlanDefinition kind={kind} core={core} />
          <EgmAdminPanel kind={kind} core={core} />
        </div>
      )}

      {activeTab === 'points' && (
        <div className="space-y-6">
          <PointsView kind={kind} core={core} chosenPlanId={chosen} onPlanChange={setChosenPlanId} />
        </div>
      )}
    </div>
  )
}

/* ---------- Member Panels ---------- */
const sum = (rows, key) => rows.reduce((s, r) => s + (r[key] ?? 0), 0)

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
            <h1 className={`text-lg font-black tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>Customer Club — امتیاز من</h1>
            <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{name ? `${name} (شناسه: ${code})` : `شناسه مشتری: ${code}`}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {activeTier && <TierBadge tier={activeTier} />}
          <span className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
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

      {!plan ? (
        <AppleCard title="طرح‌های من">
          <div className="text-center py-12 text-xs text-[#86868B]">هیچ طرح فعالی برای شما تعریف نشده است.</div>
        </AppleCard>
      ) : (
        <>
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
                  <span className={`text-2xl font-black tracking-tight ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`}>{fa(plan.points)}</span>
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
                        <b className="font-bold text-emerald-400">{fa(b.points)}</b>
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
              { label: 'امتیاز', render: (r) => <span className="tabular-nums font-extrabold text-emerald-400">{fa(r.points)}</span>, value: (r) => r.points },
              { label: 'سطح وفاداری', render: (r) => <TierBadge tier={r.tier} />, value: (r) => r.tier?.step ?? 0 },
              { label: 'فاصله تا پله بعد', render: (r) => <span className="text-xs text-slate-400">{r.tier?.points_needed_label || '—'}</span>, value: (r) => r.tier?.points_needed ?? 0 },
            ]} />
          </AppleCard>
        </>
      )}

      <EgmClubPanel kind="b2b" />
    </div>
  )
}

export function MyVisitorClub({ arg }) {
  const { isDark } = useAppearance()
  const [planId, setPlanId] = useState(null)
  // Hooks must run in the same order on every render, so these sit above the early returns.
  const [month, setMonth] = useState(null)
  const [scorecardRetry, setScorecardRetry] = useState(0)
  const team = useApi('/club/visitor/team', { ...(planId != null ? { plan_id: planId } : {}), ...(month ? { month } : {}), retry: scorecardRetry })
  const planTypeEarly = team.data?.plan?.plan_type
  const isLadder = planTypeEarly === 'ladder'
  const target = useApi('/target', { by: 'visitor', month: '' }, !isLadder && !team.loading)
  const sc = { data: team.data?.scorecard, loading: team.loading, error: team.error }
  if (team.error) return <div role="alert" dir="rtl"><p>{team.error}</p><button type="button" onClick={() => setScorecardRetry((n) => n + 1)}>تلاش مجدد</button>{planId != null && <button type="button" onClick={() => { setPlanId(null); setMonth(null) }}>بازگشت به طرح پیش‌فرض</button>}</div>
  if (team.loading) return <div className="banner" role="status" dir="rtl">در حال بارگذاری کارنامه…</div>

  const { plan } = team.data || {}
  // Requirement 2: Two clear sections (visitor_summary & portfolio_customers)
  const summary = team.data?.visitor_summary || {
    code: team.data?.code,
    name: team.data?.code,
    points: team.data?.points ?? 0,
    sales_rial: team.data?.sales_rial ?? 0,
    tier: team.data?.tier,
    history: team.data?.history || [],
    customers_count: team.data?.customers ?? 0,
    breakdown: team.data?.breakdown || [],
  }
  const customers = team.data?.portfolio_customers || team.data?.team || []
  const unboughtCustomers = team.data?.unbought_customers || []
  const visTarget = (target.data?.rows ?? []).find((r) => r.code === team.data?.code)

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
      {/* Visitor Header Bento */}
      <div className="sr-surface-card relative overflow-hidden rounded-2xl sm:rounded-3xl p-4 sm:p-6 flex items-center justify-between flex-wrap gap-4">
        <div className="absolute top-0 inset-x-6 h-[2px] bg-gradient-to-l from-teal-500/0 via-emerald-400/80 to-sky-400/60 pointer-events-none" />
        <div className="flex items-center gap-4">
          <span className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-white flex items-center justify-center shadow-md shadow-emerald-500/25">
            <Medal size={24} />
          </span>
          <div>
            <h1 className={`text-lg font-black tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>Sales Power Club — کارنامه و پرتفوی فروش</h1>
            <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>{summary.name ? `${summary.name} (کد ویزیتور: ${summary.code})` : `کد ویزیتور: ${summary.code}`}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {summary.tier && <TierBadge tier={summary.tier} />}
          <span className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-teal-500/15 text-teal-400 border border-teal-500/25">
            پرتفوی رسمی فروش
          </span>
        </div>
      </div>

      {/* Visitor Plan Selector & Status */}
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
          <p className={`text-xs ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
            ماه کارنامه: <b className="text-emerald-400">{sc.data?.month ? monthLabel(sc.data.month) : 'بدون داده'}</b>؛{' '}
            {sc.data?.month_provisional ? 'امتیاز موقت و قابل تغییر' : 'ماه پایان‌یافته؛ قابل بازنگری با اصلاح داده'}
          </p>
        )}
      </AppleCard>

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
              <span className={`text-2xl font-black tracking-tight ${isDark ? 'text-slate-100' : 'text-[#1D1D1F]'}`}>{fa(summary.points)}</span>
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
      <EgmClubPanel arg={arg} />
    </div>
  )
}
