import { useMemo, useState } from 'react'
import {
  Camera,
  ChevronDown,
  ChevronUp,
  MapPin,
  Scale,
  Sliders,
  Sparkles,
  Sunrise,
  Target,
  TrendingUp,
  Undo2,
  X,
} from 'lucide-react'
import { useAppearance } from '../AppearanceContext'
import { billions1, fa, fa1 } from '../format'
import { SpatialTiltCard } from './AntigravityPrimitives'

/* ==========================================================================
   1. Spatial Iran Distribution Hub Map (kg branches & ch 12 regions)
   ========================================================================== */
const IRAN_HUB_COORDS = [
  { match: /تهران|مرکزی|ری|شمیران/, x: 185, y: 112 },
  { match: /البرز|کرج/, x: 168, y: 105 },
  { match: /قزوین/, x: 150, y: 102 },
  { match: /گیلان|رشت/, x: 146, y: 76 },
  { match: /مازندران|ساری|بابل|شمال/, x: 196, y: 84 },
  { match: /گلستان|گرگان/, x: 232, y: 78 },
  { match: /آذربایجان شرقی|تبریز/, x: 86, y: 62 },
  { match: /آذربایجان غربی|ارومیه/, x: 60, y: 72 },
  { match: /اردبیل/, x: 116, y: 54 },
  { match: /زنجان/, x: 126, y: 94 },
  { match: /همدان/, x: 128, y: 130 },
  { match: /کردستان|سنندج/, x: 96, y: 114 },
  { match: /کرمانشاه|غرب/, x: 88, y: 144 },
  { match: /لرستان|خرم/, x: 118, y: 162 },
  { match: /قم/, x: 182, y: 134 },
  { match: /اراک/, x: 154, y: 146 },
  { match: /اصفهان|کاشان/, x: 196, y: 174 },
  { match: /خوزستان|اهواز|آبادان|جنوب غرب/, x: 126, y: 212 },
  { match: /فارس|شیراز|جنوب/, x: 204, y: 248 },
  { match: /بوشهر/, x: 168, y: 262 },
  { match: /هرمزگان|بندرعباس/, x: 256, y: 288 },
  { match: /یزد/, x: 236, y: 194 },
  { match: /کرمان/, x: 278, y: 234 },
  { match: /سیستان|زاهدان/, x: 344, y: 242 },
  { match: /خراسان رضوی|مشهد|شرق/, x: 318, y: 108 },
  { match: /خراسان شمالی|بجنورد/, x: 278, y: 76 },
  { match: /خراسان جنوبی|بیرجند/, x: 326, y: 168 },
  { match: /سمنان/, x: 234, y: 112 },
]

function resolveCoord(name, idx) {
  const s = String(name || '')
  for (const h of IRAN_HUB_COORDS) {
    if (h.match.test(s)) return { x: h.x, y: h.y }
  }
  const cols = 6
  return { x: 88 + (idx % cols) * 48, y: 96 + Math.floor(idx / cols) * 38 }
}

export function IranSpatialMap({ rows = [], onSelectBranch, onOpenDuel }) {
  const { isDark } = useAppearance()
  const [hovered, setHovered] = useState(null)

  const items = useMemo(() => {
    const valid = (rows ?? [])
      .map((r) => ({
        name: r.branch ?? r.region ?? r.name ?? r.label ?? 'نامشخص',
        rial: Number(r.sum_rial_vat ?? r.net_rial ?? r.sales_rial ?? 0),
        qty: Number(r.sum_qty_net ?? r.sum_qty ?? r.qty ?? 0),
        customers: Number(r.customers ?? r.customer_count ?? 0),
        invoices: Number(r.invoices ?? r.invoice_count ?? 0),
        raw: r,
      }))
      .filter((x) => x.rial > 0)
      .sort((a, b) => b.rial - a.rial)
    const maxRial = Math.max(...valid.map((v) => v.rial), 1)
    return valid.slice(0, 24).map((v, idx) => ({
      ...v,
      ratio: v.rial / maxRial,
      ...resolveCoord(v.name, idx),
    }))
  }, [rows])

  if (items.length === 0) return null
  const active = hovered || items[0]

  return (
    <section
      aria-label="نقشه فضایی نبض شعب ایران"
      className={`rounded-2xl sm:rounded-3xl border p-4 sm:p-5 ${
        isDark
          ? 'bg-[var(--sr-bg-surface)] border-white/[0.06] shadow-[0_8px_32px_rgba(0,0,0,0.36)]'
          : 'bg-white border-slate-200/90 shadow-[0_6px_24px_rgba(15,23,42,0.05)]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <MapPin size={16} />
          </span>
          <div>
            <h3 className={`text-sm font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
              نقشه فضایی نبض شعب و مناطق ایران
            </h3>
            <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              اندازه هر گره متناسب با فروش ریالی است · کلیک روی گره برای باز کردن پروفایل شعبه
            </p>
          </div>
        </div>
        {onOpenDuel && items.length >= 2 && (
          <button
            type="button"
            onClick={onOpenDuel}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
              isDark
                ? 'bg-sky-500/15 hover:bg-sky-500/25 border-sky-500/30 text-sky-300'
                : 'bg-sky-50 hover:bg-sky-100 border-sky-200 text-sky-800'
            }`}
          >
            <Scale size={13} />
            مقایسه دوتایی شعب
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        <div className="lg:col-span-7 flex justify-center">
          <svg
            viewBox="0 0 420 330"
            className="w-full max-w-[440px] h-auto"
            role="img"
            aria-label="نقشه مراکز پخش ایران"
          >
            <defs>
              <radialGradient id="iranMapGlow" cx="50%" cy="45%" r="55%">
                <stop offset="0%" stopColor="#10B981" stopOpacity={isDark ? '0.16' : '0.12'} />
                <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
              </radialGradient>
            </defs>
            {/* Stylized Iran Polygon */}
            <path
              d="M52,62 L92,38 L142,46 L178,78 L236,68 L294,64 L344,96 L360,158 L374,228 L352,276 L296,296 L248,302 L202,276 L154,254 L112,216 L84,168 L62,126 Z"
              fill={isDark ? 'rgba(255,255,255,0.035)' : 'rgba(15,23,42,0.04)'}
              stroke={isDark ? 'rgba(16,185,129,0.32)' : 'rgba(16,185,129,0.45)'}
              strokeWidth="1.8"
            />
            <circle cx="205" cy="155" r="145" fill="url(#iranMapGlow)" pointerEvents="none" />

            {items.map((node) => {
              const r = 5 + node.ratio * 11
              const isSelected = active?.name === node.name
              const fill =
                node.ratio >= 0.6
                  ? '#10B981'
                  : node.ratio >= 0.25
                  ? '#0EA5E9'
                  : '#F59E0B'
              return (
                <g
                  key={node.name}
                  className="cursor-pointer"
                  onMouseEnter={() => setHovered(node)}
                  onClick={() => onSelectBranch?.(node.name)}
                >
                  {isSelected && (
                    <circle cx={node.x} cy={node.y} r={r + 6} fill={fill} fillOpacity="0.22" />
                  )}
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={r}
                    fill={fill}
                    fillOpacity={isSelected ? '0.95' : '0.78'}
                    stroke={isDark ? '#0B0F14' : '#FFFFFF'}
                    strokeWidth="1.5"
                  />
                  <title>{`${node.name}: ${billions1(node.rial)} م.ر`}</title>
                </g>
              )
            })}
          </svg>
        </div>

        <div className="lg:col-span-5 space-y-2.5">
          {active && (
            <SpatialTiltCard
              glare="emerald"
              maxTilt={3}
              className={`rounded-2xl border p-4 ${
                isDark
                  ? 'bg-white/[0.03] border-emerald-500/25'
                  : 'bg-emerald-50/50 border-emerald-200'
              }`}
            >
              <div className="text-xs font-bold text-emerald-400 mb-1">مرکز انتخاب‌شده روی نقشه</div>
              <div className={`text-base font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {active.name}
              </div>
              <div className="grid grid-cols-2 gap-2.5 mt-3 text-xs">
                <div>
                  <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>فروش ریالی</span>
                  <div className="font-extrabold tabular-nums text-emerald-400 mt-0.5">
                    {billions1(active.rial)} م.ر
                  </div>
                </div>
                <div>
                  <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>حجم کارتن</span>
                  <div className="font-extrabold tabular-nums text-violet-400 mt-0.5">
                    {fa(Math.round(active.qty))}
                  </div>
                </div>
                <div>
                  <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>مشتری فعال</span>
                  <div className="font-bold tabular-nums mt-0.5">{fa(active.customers)}</div>
                </div>
                <div>
                  <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>تعداد فاکتور</span>
                  <div className="font-bold tabular-nums mt-0.5">{fa(active.invoices)}</div>
                </div>
              </div>
            </SpatialTiltCard>
          )}
          <div className="flex flex-wrap gap-1.5">
            {items.slice(0, 8).map((n) => (
              <button
                key={n.name}
                type="button"
                onMouseEnter={() => setHovered(n)}
                onClick={() => onSelectBranch?.(n.name)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer transition-colors ${
                  active?.name === n.name
                    ? 'bg-emerald-600 text-white border-emerald-500'
                    : isDark
                    ? 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/10'
                    : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {n.name}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

/* ==========================================================================
   2. What-If Target & Promo Simulator (TargetPage)
   ========================================================================== */
export function TargetSimulatorCard({ summary }) {
  const { isDark } = useAppearance()
  const [open, setOpen] = useState(false)
  const [paceBoost, setPaceBoost] = useState(10) // -20% to +40%
  const [promoDelta, setPromoDelta] = useState(0) // -5% to +5%
  const [returnCut, setReturnCut] = useState(1) // 0% to 5%

  const targetRial = Number(summary?.target_rial ?? 0)
  const actualRial = Number(summary?.actual_rial ?? summary?.sales_rial ?? 0)
  const elapsed = Number(summary?.elapsed_working_days ?? summary?.days_passed ?? 1)
  const totalDays = Number(summary?.working_days ?? 25)
  const remaining = Math.max(0, totalDays - elapsed)

  if (targetRial <= 0) return null

  const currentDaily = elapsed > 0 ? actualRial / elapsed : 0
  const simDaily = currentDaily * (1 + paceBoost / 100) * (1 - promoDelta / 100 + returnCut / 100)
  const simProjected = actualRial + simDaily * remaining
  const simPct = (simProjected / targetRial) * 100
  const baseProjected = actualRial + currentDaily * remaining
  const basePct = (baseProjected / targetRial) * 100

  return (
    <section
      aria-label="آزمایشگاه شبیه‌سازی تارگت"
      className={`rounded-2xl border p-4 ${
        isDark
          ? 'bg-[var(--sr-bg-surface)] border-amber-500/20'
          : 'bg-white border-amber-200/80 shadow-xs'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
            <Sliders size={15} />
          </span>
          <div>
            <h3 className={`text-xs sm:text-sm font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
              آزمایشگاه شبیه‌سازی What-If پایان ماه
            </h3>
            <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              اثر تغییر سرعت فروش روزانه، پروموشن و کاهش مرجوعی در {fa(remaining)} روز کاری باقی‌مانده
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
            isDark
              ? 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/30 text-amber-300'
              : 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-800'
          }`}
        >
          <span>{open ? 'بستن شبیه‌ساز' : 'باز کردن شبیه‌ساز'}</span>
          {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
      </div>

      {open && (
        <div className="mt-4 pt-4 border-t border-white/10 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          <div className="lg:col-span-7 space-y-3 text-xs">
            <label className="block space-y-1">
              <div className="flex justify-between font-bold">
                <span>تغییر سرعت فروش روزانه باقی‌مانده</span>
                <span className="tabular-nums text-emerald-400">{paceBoost >= 0 ? `+${fa(paceBoost)}` : fa(paceBoost)}٪</span>
              </div>
              <input
                type="range"
                min="-20"
                max="40"
                step="2"
                value={paceBoost}
                onChange={(e) => setPaceBoost(Number(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between font-bold">
                <span>تغییر درصد پروموشن / تخفیف</span>
                <span className="tabular-nums text-amber-400">{promoDelta >= 0 ? `+${fa(promoDelta)}` : fa(promoDelta)}٪</span>
              </div>
              <input
                type="range"
                min="-5"
                max="5"
                step="0.5"
                value={promoDelta}
                onChange={(e) => setPromoDelta(Number(e.target.value))}
                className="w-full accent-amber-500 cursor-pointer"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between font-bold">
                <span>کاهش نرخ مرجوعی</span>
                <span className="tabular-nums text-sky-400">+{fa(returnCut)}٪ فروش خالص</span>
              </div>
              <input
                type="range"
                min="0"
                max="5"
                step="0.5"
                value={returnCut}
                onChange={(e) => setReturnCut(Number(e.target.value))}
                className="w-full accent-sky-500 cursor-pointer"
              />
            </label>
          </div>

          <div
            className={`lg:col-span-5 rounded-2xl border p-4 space-y-2.5 ${
              isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="flex justify-between text-xs">
              <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>پیش‌بینی فعلی (بدون تغییر):</span>
              <b className="tabular-nums">{fa1(basePct)}٪ ({billions1(baseProjected)} م.ر)</b>
            </div>
            <div className="flex justify-between text-sm font-black">
              <span>تحقق شبیه‌سازی‌شده:</span>
              <span className={`tabular-nums ${simPct >= 100 ? 'text-emerald-400' : simPct >= 90 ? 'text-amber-400' : 'text-rose-400'}`}>
                {fa1(simPct)}٪
              </span>
            </div>
            <div className="text-xs tabular-nums text-emerald-400 font-bold">
              فروش پایان ماه شبیه‌سازی‌شده: {billions1(simProjected)} میلیارد ریال
            </div>
            <div className={`h-2.5 rounded-full overflow-hidden ${isDark ? 'bg-white/[0.08]' : 'bg-slate-200'}`}>
              <div
                className={`h-full rounded-full ag-pace-bar ${simPct >= 100 ? 'bg-emerald-500' : simPct >= 90 ? 'bg-amber-500' : 'bg-rose-500'}`}
                style={{ width: `${Math.min(100, (simPct / 120) * 100)}%` }}
              />
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

/* ==========================================================================
   3. Executive Daily Briefing Strip (SalesOverview)
   ========================================================================== */
export function DailyBriefingCard({ overview, pace, target, returnsTotal, onNavigate }) {
  const { isDark } = useAppearance()
  const [collapsed, setCollapsed] = useState(false)

  const insights = useMemo(() => {
    const list = []
    if (pace?.available && pace?.projected_net_rial != null) {
      list.push({
        icon: TrendingUp,
        tone: 'text-emerald-400',
        text: `با سرعت فعلی (${fa(pace.elapsed_working_days)} از ${fa(pace.working_days)} روز کاری)، برآورد فروش خالص پایان ماه ${billions1(pace.projected_net_rial)} میلیارد ریال است.`,
        action: { label: 'روند روزانه', page: 'trend' },
      })
    }
    if (target?.summary?.achieved_pct != null) {
      const p = target.summary.achieved_pct * 100
      list.push({
        icon: Target,
        tone: p >= 95 ? 'text-emerald-400' : p >= 80 ? 'text-amber-400' : 'text-rose-400',
        text: `تحقق تارگت دوره تا امروز روی ${fa1(p)}٪ قرار دارد (هدف کل: ${billions1(target.summary.target_rial)} م.ر).`,
        action: { label: 'جزئیات تارگت', page: 'target' },
      })
    }
    if (returnsTotal?.rial > 0) {
      list.push({
        icon: Undo2,
        tone: 'text-rose-400',
        text: `مجموع برگشتی حواله ثبت‌شده در دوره ${billions1(returnsTotal.rial)} میلیارد ریال (${fa(returnsTotal.count ?? 0)} حواله) است.`,
        action: { label: 'رادار مرجوعی', page: 'returns' },
      })
    }
    if (list.length === 0 && overview?.sum_rial_vat != null) {
      list.push({
        icon: Sparkles,
        tone: 'text-emerald-400',
        text: `فروش ناخالص دوره ${billions1(overview.sum_rial_vat)} میلیارد ریال با ${fa(overview.customers ?? 0)} مشتری فعال ثبت شده است.`,
        action: { label: 'موجودی انبارها', page: 'inventory' },
      })
    }
    return list
  }, [overview, pace, target, returnsTotal])

  if (insights.length === 0) return null

  return (
    <section
      aria-label="بریفینگ صبحگاهی مدیرعامل"
      className={`rounded-2xl border p-3.5 sm:px-5 sm:py-4 ${
        isDark
          ? 'bg-[var(--sr-bg-surface)] border-emerald-500/20 shadow-[0_6px_24px_rgba(0,0,0,0.3)]'
          : 'bg-white border-emerald-200/80 shadow-[0_4px_18px_rgba(16,185,129,0.06)]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sunrise size={16} className="text-amber-400 shrink-0" />
          <h2 className={`text-xs sm:text-sm font-black ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
            بریفینگ مدیریتی نبض فروش
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className={`text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
            isDark ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <span>{collapsed ? 'نمایش خلاصه' : 'جمع‌کردن'}</span>
          {collapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
        </button>
      </div>

      {!collapsed && (
        <ul className="mt-3 space-y-2">
          {insights.map((ins, i) => {
            const Icon = ins.icon
            return (
              <li key={i} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className={`flex items-center gap-2 ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                  <Icon size={14} className={`${ins.tone} shrink-0`} />
                  <span>{ins.text}</span>
                </span>
                {onNavigate && ins.action && (
                  <button
                    type="button"
                    onClick={() => onNavigate(ins.action.page)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                      isDark
                        ? 'bg-white/[0.04] hover:bg-white/10 border-white/10 text-emerald-300'
                        : 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-800'
                    }`}
                  >
                    {ins.action.label}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/* ==========================================================================
   4. Head-to-Head Branch Comparison Modal (BranchRegionPage)
   ========================================================================== */
export function BranchDuelModal({ open, onClose, rows = [] }) {
  const { isDark } = useAppearance()
  const names = useMemo(() => rows.map((r) => r.branch ?? r.region ?? r.name).filter(Boolean), [rows])
  const [leftName, setLeftName] = useState('')
  const [rightName, setRightName] = useState('')

  if (!open || names.length < 2) return null

  const aName = leftName || names[0]
  const bName = rightName || names[1]
  const a = rows.find((r) => (r.branch ?? r.region ?? r.name) === aName) || rows[0]
  const b = rows.find((r) => (r.branch ?? r.region ?? r.name) === bName) || rows[1]

  const metrics = [
    { label: 'فروش ریالی', av: Number(a?.sum_rial_vat ?? a?.net_rial ?? 0), bv: Number(b?.sum_rial_vat ?? b?.net_rial ?? 0), fmt: (v) => `${billions1(v)} م.ر` },
    { label: 'حجم کارتن', av: Number(a?.sum_qty_net ?? a?.sum_qty ?? 0), bv: Number(b?.sum_qty_net ?? b?.sum_qty ?? 0), fmt: (v) => fa(Math.round(v)) },
    { label: 'مشتریان فعال', av: Number(a?.customers ?? a?.customer_count ?? 0), bv: Number(b?.customers ?? b?.customer_count ?? 0), fmt: fa },
    { label: 'تعداد فاکتور', av: Number(a?.invoices ?? a?.invoice_count ?? 0), bv: Number(b?.invoices ?? b?.invoice_count ?? 0), fmt: fa },
  ]

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="مقایسه دوتایی شعب"
      dir="rtl"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`sr-liquid-glass-heavy w-full max-w-2xl rounded-3xl border p-5 space-y-4 shadow-[0_28px_80px_rgba(0,0,0,0.55)] ${
          isDark ? 'border-white/15 text-slate-100' : 'border-slate-200 text-slate-900'
        }`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-black text-sm">
            <Scale size={16} className="text-sky-400" />
            <span>مقایسه‌گر دوئل شعب</span>
          </div>
          <button type="button" onClick={onClose} aria-label="بستن" className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer">
            <X size={16} />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <select
            value={aName}
            onChange={(e) => setLeftName(e.target.value)}
            className={`rounded-xl border px-3 py-2 text-xs font-bold ${isDark ? 'bg-black/40 border-emerald-500/30 text-emerald-300' : 'bg-white border-emerald-300 text-emerald-800'}`}
          >
            {names.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
          <select
            value={bName}
            onChange={(e) => setRightName(e.target.value)}
            className={`rounded-xl border px-3 py-2 text-xs font-bold ${isDark ? 'bg-black/40 border-sky-500/30 text-sky-300' : 'bg-white border-sky-300 text-sky-800'}`}
          >
            {names.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>

        <div className="space-y-3">
          {metrics.map((m) => {
            const total = m.av + m.bv || 1
            const ap = (m.av / total) * 100
            const bp = (m.bv / total) * 100
            return (
              <div key={m.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="tabular-nums text-emerald-400">{m.fmt(m.av)}</span>
                  <span className={isDark ? 'text-slate-300' : 'text-slate-600'}>{m.label}</span>
                  <span className="tabular-nums text-sky-400">{m.fmt(m.bv)}</span>
                </div>
                <div className="flex h-2.5 rounded-full overflow-hidden gap-0.5 bg-white/10">
                  <div className="bg-emerald-500 transition-[width] duration-300" style={{ width: `${ap}%` }} />
                  <div className="bg-sky-500 transition-[width] duration-300" style={{ width: `${bp}%` }} />
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

/* ==========================================================================
   5. Branded Executive PNG Snapshot Exporter (Zero dependencies)
   ========================================================================== */
export function ExecutiveSnapshotButton({ title, subtitle = '', metrics = [] }) {
  const { isDark } = useAppearance()

  const handleExport = () => {
    try {
      const canvas = document.createElement('canvas')
      canvas.width = 960
      canvas.height = 480
      const ctx = canvas.getContext('2d')
      if (!ctx) return

      ctx.fillStyle = '#0B0F14'
      ctx.fillRect(0, 0, canvas.width, canvas.height)

      ctx.fillStyle = '#10B981'
      ctx.fillRect(0, 0, canvas.width, 6)

      ctx.direction = 'rtl'
      ctx.textAlign = 'right'
      ctx.fillStyle = '#F5F5F7'
      ctx.font = 'bold 28px Vazirmatn, sans-serif'
      ctx.fillText(`نبض فروش کوپا گستر — ${title}`, 910, 68)

      if (subtitle) {
        ctx.fillStyle = '#94A3B8'
        ctx.font = '16px Vazirmatn, sans-serif'
        ctx.fillText(subtitle, 910, 102)
      }

      const items = metrics.slice(0, 4)
      const cardW = 205
      items.forEach((m, i) => {
        const x = 910 - (i + 1) * cardW - i * 20
        const y = 150
        ctx.fillStyle = '#141923'
        ctx.fillRect(x, y, cardW, 210)
        ctx.strokeStyle = 'rgba(16,185,129,0.35)'
        ctx.lineWidth = 1.5
        ctx.strokeRect(x, y, cardW, 210)

        ctx.fillStyle = '#94A3B8'
        ctx.font = '15px Vazirmatn, sans-serif'
        ctx.fillText(String(m.label || ''), x + cardW - 18, y + 48)

        ctx.fillStyle = '#34D399'
        ctx.font = 'bold 26px Vazirmatn, sans-serif'
        ctx.fillText(String(m.value || '—'), x + cardW - 18, y + 115)

        if (m.unit) {
          ctx.fillStyle = '#CBD5E1'
          ctx.font = '13px Vazirmatn, sans-serif'
          ctx.fillText(String(m.unit), x + cardW - 18, y + 165)
        }
      })

      ctx.fillStyle = '#64748B'
      ctx.font = '13px Vazirmatn, sans-serif'
      ctx.fillText('copadash.amadehlaziz.com · گزارش مدیریتی', 910, 440)

      const url = canvas.toDataURL('image/png')
      const a = document.createElement('a')
      a.href = url
      a.download = `copa-snapshot-${Date.now()}.png`
      a.click()
    } catch {
      // Canvas unavailable in headless/restricted environment
    }
  }

  return (
    <button
      type="button"
      onClick={handleExport}
      title="ذخیره کارت خلاصه تصویری (PNG)"
      className={`sr-pressable h-10 inline-flex items-center gap-1.5 px-3.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors whitespace-nowrap ${
        isDark
          ? 'bg-[var(--sr-bg-surface)] hover:bg-[var(--sr-bg-surface-2)] border-[var(--sr-border-subtle)] text-emerald-300'
          : 'bg-white hover:bg-slate-50 border-slate-200/90 text-emerald-800 shadow-xs'
      }`}
    >
      <Camera size={14} className="text-emerald-400" />
      <span>اسنپ‌شات تصویری</span>
    </button>
  )
}
