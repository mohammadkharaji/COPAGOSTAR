import { useEffect, useMemo, useState } from 'react'
import { Award, CircleDollarSign, Users, Sparkles, Store, TrendingUp, Calendar, Plus, Trash2, Crown, Medal, LayoutDashboard, Layers, X } from 'lucide-react'
import { postJson, useApi } from '../api'
import { useAppearance } from '../AppearanceContext'
import { billions1, fa, fa2, faDigits, monthLabel } from '../format'
import { AppleCard, AppleKpiCard, Table } from '../ui'
import ActivityRingsWidget from '../ActivityRingsWidget'
import LadderPlanForm from './LadderPlanForm'
import { DEFAULT_KPIS, validateConfig } from './ladder'
import LadderLeaderboard from './LadderLeaderboard'
import ReportCard from './ReportCard'
import EgmAdminPanel from './EgmAdminPanel'
import JalaliDatePicker from '../components/JalaliDatePicker'
import { CLUBS, PointsChart, Progress, TIER_TONE, TierBadge } from './clubShared'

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
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/25 transition-colors cursor-pointer"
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
              <button type="button" className="text-rose-700 dark:text-rose-400 hover:text-rose-800 dark:hover:text-rose-300 p-1.5 rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer" onClick={() => setRules((rs) => rs.filter((_, n) => n !== i))}>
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
        {msg && <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400" role="status">{msg}</p>}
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
            aria-label="انتخاب طرح نردبان تحقق"
            className={`w-full sm:w-auto min-w-0 max-w-full border rounded-xl px-3 py-1.5 text-xs sr-focus-ring ${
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
        <div className="flex items-center gap-2 min-w-0 max-w-full flex-1 sm:flex-initial">
          <span className={`text-xs font-medium whitespace-nowrap shrink-0 ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>طرح فعال:</span>
          <select
            value={chosen ?? ''}
            onChange={(e) => handlePlanChange(Number(e.target.value))}
            aria-label="انتخاب طرح فعال"
            className={`min-w-0 flex-1 sm:flex-initial max-w-full border rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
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
              <span className="font-extrabold text-sm text-emerald-700 dark:text-emerald-400 tabular-nums">{fa(selectedSeller.points)}</span>
            </div>
            <div className="p-3 rounded-xl bg-black/5 dark:bg-white/5 border border-black/5 dark:border-white/5">
              <span className="text-slate-400 block mb-1">رتبه / جایگاه در طرح:</span>
              <span className="font-bold text-amber-700 dark:text-amber-400">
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
          { label: 'امتیاز', render: (r) => <span className="tabular-nums font-extrabold text-emerald-700 dark:text-emerald-400">{fa(r.points)}</span>, value: (r) => r.points },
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
              <h1 className={`text-base sm:text-lg font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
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
          data-tour="club-admin-tabs"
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
          <div data-tour="club-admin-rings" className="grid grid-cols-1 lg:grid-cols-12 gap-5">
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
                            <div className={`text-sm font-black tabular-nums ${isB2b ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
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
                        <div className="text-xs font-black text-amber-700 dark:text-amber-400 tabular-nums">{fa(tierCounts.gold)}</div>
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

          <div data-tour="club-admin-points">
            <PointsView kind={kind} core={core} chosenPlanId={chosen} onPlanChange={setChosenPlanId} />
          </div>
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
          <div data-tour="club-admin-points">
            <PointsView kind={kind} core={core} chosenPlanId={chosen} onPlanChange={setChosenPlanId} />
          </div>
        </div>
      )}
    </div>
  )
}
