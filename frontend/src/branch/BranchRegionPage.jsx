import { useState, useMemo } from 'react'
import {
  BarChart,
  Bar,
  ResponsiveContainer,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
import { motion, AnimatePresence } from 'motion/react'
import {
  MapPin,
  Building2,
  Users,
  CircleDollarSign,
  TrendingUp,
  Award,
  ArrowUpRight,
  Search,
  RotateCcw,
  FileText,
  ChevronLeft,
  Filter,
  Sparkles,
  Layers,
  Undo2,
  Percent,
  UserCheck,
} from 'lucide-react'
import { useApi } from '../api'
import { useAppearance } from '../AppearanceContext'
import { Status, pct, rial } from '../ui'
import { fa, billions1 } from '../format'

const cleanDistrictLabel = (label) => (typeof label === 'string' ? label.replace(/\s*[-_]\s*[\d۰-۹]+$/, '').trim() : label)

const DIM_OPTIONS = [
  ['branch', 'شعبه'],
  ['region', 'منطقه'],
  ['state', 'منطقه شهرداری'],
  ['city', 'شهر'],
  ['visitor', 'ویزیتور'],
  ['grade', 'گرید مشتری'],
]

const DRILL_CHILDREN = {
  branch: ['visitor', 'city', 'grade'],
  region: ['city', 'branch'],
}

const PALETTE = [
  '#0A84FF', // Apple Blue
  '#30D158', // Apple Green
  '#FF9F0A', // Apple Gold
  '#BF5AF2', // Apple Purple
  '#FF453A', // Apple Red
  '#5AC8FA', // Apple Cyan
  '#64D2FF', // Sky
  '#FF375F', // Pink
  '#64748B', // Slate
]

/**
 * Per-branch offices (دفتر): account_class splits a branch like تهران into غرب/شرق/جنوب/حومه offices.
 * Rendered only for a selected branch that has more than one office.
 */
function BranchOffices({ branch, p }) {
  const { isDark } = useAppearance()
  const r = useApi('/branch-offices', p)
  const rows = r.data?.find((b) => b.branch === branch)?.offices ?? []
  if (rows.length < 2) return null
  const total = rows.reduce((s, x) => s + (x.sum_rial_vat || 0), 0) || 1
  return (
    <div className="glass-surface rounded-3xl p-4 sm:p-6 transition-colors">
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Building2 size={16} className="text-[#FF9F0A]" />
          <h3 className="text-sm font-bold text-[var(--text-primary)]">آمار دفاتر {branch}</h3>
        </div>
        <span className="glass-pill px-2.5 py-0.5 rounded-full text-[11px] font-bold text-[#FF9F0A] tabular-nums">
          {fa(rows.length)} دفتر
        </span>
      </div>
      <div className="w-full overflow-x-auto exec-hover-scrollbar">
        <table className="w-full text-right text-xs min-w-[560px]">
          <thead>
            <tr className={`border-b ${isDark ? 'border-white/[0.08] text-slate-400' : 'border-slate-200/60 text-slate-500'}`}>
              <th className="py-3.5 px-4 font-bold">دفتر</th>
              <th className="py-3.5 px-4 font-bold">فروش ناخالص (ریال)</th>
              <th className="py-3.5 px-4 font-bold">ریال خالص (ریال)</th>
              <th className="py-3.5 px-4 font-bold">سهم از شعبه</th>
              <th className="py-3.5 px-4 font-bold">تعداد فاکتور</th>
              <th className="py-3.5 px-4 font-bold">مشتری فعال</th>
            </tr>
          </thead>
          <tbody className={`divide-y ${isDark ? 'divide-white/[0.05]' : 'divide-slate-200/40'}`}>
            {rows.map((o, i) => {
              const share = (o.sum_rial_vat || 0) / total
              const color = PALETTE[i % PALETTE.length]
              return (
                <tr key={o.office} className={`transition-colors ${isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-white/60'}`}>
                  <td className="py-3.5 px-4 font-semibold text-[var(--text-primary)]">
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                      {o.office}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 tabular-nums">{rial(o.sum_rial_vat)}</td>
                  <td className={`py-3.5 px-4 tabular-nums font-bold ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>{rial(o.net_rial)}</td>
                  <td className="py-3.5 px-4 tabular-nums">
                    <span className="flex items-center gap-1.5">
                      <span className={`flex-1 max-w-[70px] h-1.5 rounded-full overflow-hidden ${isDark ? 'bg-white/[0.08]' : 'bg-slate-200/70'}`}>
                        <span className="block h-full rounded-full" style={{ width: `${Math.min(100, share * 100)}%`, backgroundColor: color }} />
                      </span>
                      {pct(share, 1)}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 tabular-nums">{fa(o.invoice_count)}</td>
                  <td className="py-3.5 px-4 tabular-nums">{fa(o.active_customers)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/**
 * Custom Glassmorphic Dark/Light Territory Tooltip
 */
function BranchChartTooltip({ active, payload, label, isDark, onNavigate, isVisitor }) {
  if (!active || !payload?.length) return null

  const row = payload[0]?.payload
  if (!row) return null

  return (
    <div
      dir="rtl"
      className="glass-tooltip rounded-2xl p-3.5 text-right min-w-[230px] pointer-events-auto"
    >
      <div className={`flex items-center justify-between pb-2 mb-2 border-b text-xs font-bold ${
        isDark ? 'border-white/10 text-[var(--text-primary)]' : 'border-slate-200/70 text-[var(--text-primary)]'
      }`}>
        <span className="flex items-center gap-1.5">
          <MapPin size={13} className="text-[#0A84FF]" />
          <span>{row.name}</span>
        </span>
        <span className="glass-inset text-[10px] font-mono px-2 py-0.5 rounded-full text-[var(--text-secondary)] tabular-nums">
          رتبه #{fa(row.rank)}
        </span>
      </div>

      <div className="space-y-2 text-xs">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
            <span className="w-2 h-2 rounded-full bg-[#0A84FF] shrink-0" />
            <span>فروش ناخالص:</span>
          </span>
          <b className="font-sans font-bold tabular-nums text-[#0A84FF]">
            {fa(row.sum_rial_vat)} <span className="text-[10px] font-normal text-[var(--text-muted)]">ریال</span>
          </b>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
            <span className="w-2 h-2 rounded-full bg-[#30D158] shrink-0" />
            <span>ریال خالص:</span>
          </span>
          <b className={`font-sans font-bold tabular-nums ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>
            {fa(row.net_rial)} <span className="text-[10px] font-normal text-[var(--text-muted)]">ریال</span>
          </b>
        </div>

        <div className={`flex items-center justify-between gap-3 pt-1.5 border-t text-[11px] ${isDark ? 'border-white/10' : 'border-slate-200/60'}`}>
          <span className="text-[var(--text-secondary)]">مشتریان فعال:</span>
          <span className="font-sans font-semibold tabular-nums text-[#0A84FF]">
            {fa(row.active_customers)} خریدار یکتا
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 text-[11px]">
          <span className="text-[var(--text-secondary)]">تعداد فاکتورها:</span>
          <span className="font-sans font-semibold tabular-nums text-[#FF9F0A]">
            {fa(row.invoice_count)} فاکتور
          </span>
        </div>

        {row.return_percent > 0 && (
          <div className="flex items-center justify-between gap-3 text-[11px]">
            <span className="text-[var(--text-secondary)]">درصد برگشتی:</span>
            <span className="font-sans font-semibold tabular-nums text-[#FF453A]">
              {pct(row.return_percent, 1)}
            </span>
          </div>
        )}

        {isVisitor && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onNavigate?.(row.key || row.name)
            }}
            className="w-full mt-2.5 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#0A84FF] hover:bg-[#0A84FF]/90 text-white font-bold text-xs transition-all cursor-pointer shadow-[0_2px_10px_rgba(10,132,255,0.3)]"
          >
            <UserCheck size={14} />
            <span>مشاهده پروفایل {row.name}</span>
            <ChevronLeft size={13} />
          </button>
        )}
      </div>
    </div>
  )
}

/**
 * ─────────────────────────────────────────────────────────────
 * BranchRegionPage (شعب، مناطق و توزیع جغرافیایی)
 * Executive Dark Bento Redesign
 * ─────────────────────────────────────────────────────────────
 */
export default function BranchRegionPage({ p, openProfile, openVisitor }) {
  const { isDark } = useAppearance()
  const [by, setBy] = useState('branch')
  const [sel, setSel] = useState(null) // { by: 'branch', key: 'تهران مرکز' }
  const [childBy, setChildBy] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [metricView, setMetricView] = useState('gross') // 'gross' | 'net' | 'customers'

  const children = sel ? DRILL_CHILDREN[sel.by] : null
  const activeChild = sel ? (children && children.includes(childBy) ? childBy : children?.[0] || 'visitor') : null

  const handleItemNavigation = (key) => {
    if (!key) return
    const isVisitor = sel ? activeChild === 'visitor' : by === 'visitor'
    if (isVisitor) {
      if (openVisitor) openVisitor(String(key))
      else if (openProfile) openProfile('visitor', String(key))
    } else if (!sel && (by === 'branch' || by === 'region')) {
      setSel({ by, key: String(key) })
    } else if (openProfile) {
      openProfile(by === 'branch' ? 'branch' : 'brand', String(key))
    }
  }

  // Fetch breakdown rows
  const query = useMemo(() => {
    if (sel) {
      return { ...p, [sel.by]: sel.key, by: activeChild, limit: 200 }
    }
    return { ...p, by, limit: 60 }
  }, [p, sel, by, activeChild])

  const r = useApi('/breakdown', query)
  const targetRes = useApi('/target', { core: p.core || 'kg', ...(p.month ? { month: p.month } : {}), by: 'branch' }, by === 'branch' && !sel)
  const branchTargets = (targetRes.data?.available ? targetRes.data.rows : []).filter((row) => !row.synthetic)

  const activeLabel = sel ? `${sel.key} به تفکیک ${DIM_OPTIONS.find(([k]) => k === activeChild)?.[1]}` : (DIM_OPTIONS.find(([k]) => k === by)?.[1] ?? 'واحد')

  return (
    <div className="w-full max-w-[1600px] mx-auto space-y-5 sm:space-y-6">
      {/* ── 1. Top Geographical Dimension Selector ── */}
      <div className="glass-surface rounded-3xl p-4 sm:p-5 flex items-center justify-between gap-4 flex-wrap transition-colors">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0A84FF] shadow-[0_0_8px_rgba(10,132,255,0.6)]" />
            <span className="text-xs font-bold text-[var(--text-primary)]">
              بعد تحلیل جغرافیایی:
            </span>
          </div>

          <div className="glass-inset flex items-center gap-1 p-1 rounded-full overflow-x-auto no-scrollbar" role="tablist">
            {DIM_OPTIONS.map(([k, label]) => {
              const active = !sel && by === k
              return (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setBy(k)
                    setSel(null)
                  }}
                  className={`relative shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all select-none cursor-pointer ${
                    active
                      ? 'text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="branchDimTab"
                      className="absolute inset-0 rounded-full bg-[#0A84FF] shadow-[0_2px_10px_rgba(10,132,255,0.35)]"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    />
                  )}
                  <span className="relative z-10">{label}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Search in current view */}
        <div className="glass-input relative flex items-center rounded-full px-3">
          <Search size={14} className="text-[var(--text-muted)] shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`جستجو در ${activeLabel}…`}
            className="bg-transparent px-2.5 py-1.5 text-xs outline-none w-36 sm:w-48 text-right font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
        </div>
      </div>

      {/* Branch Target & Pace Comparison (BI-03) */}
      {by === 'branch' && !sel && branchTargets.length > 0 && (
        <div className="glass-surface rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
            <div>
              <h3 className="text-sm font-bold text-[var(--text-primary)]">رتبه‌بندی شعب بر اساس تحقق تارگت و Pace ماهانه</h3>
              <p className="text-xs text-[var(--text-secondary)]">
                مقایسه تحقق فعلی، انتظار زمانی ({fa(Math.round((targetRes.data?.expected_pct || 0) * 100))}٪) و سهمیه روزانه باقیمانده
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {branchTargets.slice(0, 9).map((bt) => {
              const achPct = bt.achieved_pct != null ? Math.round(bt.achieved_pct * 100) : 0
              const clr = bt.status === 'on_track' ? (isDark ? 'text-[#30D158]' : 'text-[#16A34A]') : bt.status === 'watch' ? 'text-[#FF9F0A]' : 'text-[#FF453A]'
              const barCls = bt.status === 'on_track' ? (isDark ? 'bg-[#30D158]' : 'bg-[#16A34A]') : bt.status === 'watch' ? 'bg-[#FF9F0A]' : 'bg-[#FF453A]'
              return (
                <div key={bt.key} className="glass-inset p-3.5 rounded-2xl">
                  <div className="flex items-center justify-between text-xs font-bold mb-1.5">
                    <span className="text-[var(--text-primary)]">{bt.label}</span>
                    <span className={`tabular-nums ${clr}`}>{fa(achPct)}٪</span>
                  </div>
                  <div className={`h-1.5 rounded-full overflow-hidden mb-1.5 ${isDark ? 'bg-white/[0.08]' : 'bg-slate-200/70'}`}>
                    <div className={`h-full rounded-full ${barCls}`} style={{ width: `${Math.min(100, Math.max(0, achPct))}%` }} />
                  </div>
                  <div className="text-[11px] flex items-center justify-between text-[var(--text-secondary)] tabular-nums">
                    <span>تارگت: {fa(Math.round((bt.target_rial || 0) / 1e9))} م.ر</span>
                    {bt.needed_per_day_rial != null && <span>روزانه: {fa(Math.round(bt.needed_per_day_rial))}</span>}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ── 2. Drill-down Breadcrumb Banner (if item is clicked) ── */}
      <AnimatePresence>
        {sel && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="glass-elevated rounded-3xl p-3.5 sm:px-5 sm:py-3 flex items-center justify-between gap-3 flex-wrap border-[#0A84FF]/25"
          >
            <div className="flex items-center gap-3 flex-wrap">
              <button
                type="button"
                onClick={() => setSel(null)}
                className="glass-pill flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold text-[var(--text-primary)] hover:bg-[#0A84FF]/10 transition-all cursor-pointer"
              >
                <span>← بازگشت به همه {DIM_OPTIONS.find(([k]) => k === sel.by)?.[1]}‌ها</span>
              </button>

              <span className="text-xs font-extrabold flex items-center gap-1 text-[var(--text-primary)]">
                <span>{DIM_OPTIONS.find(([k]) => k === sel.by)?.[1]}:</span>
                <span className="underline decoration-[#0A84FF] decoration-2">{sel.key}</span>
              </span>

              {children && (
                <div className="glass-inset flex items-center gap-1 p-1 rounded-full">
                  {children.map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setChildBy(k)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                        activeChild === k
                          ? 'bg-[#0A84FF] text-white font-bold shadow-xs'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      به تفکیک {DIM_OPTIONS.find(([x]) => x === k)?.[1]}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {openProfile && sel.by === 'branch' && (
              <button
                type="button"
                onClick={() => openProfile('branch', sel.key)}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#0A84FF] hover:bg-[#0A84FF]/90 text-white text-xs font-bold transition-all shadow-[0_2px_10px_rgba(10,132,255,0.3)] cursor-pointer"
              >
                <Building2 size={13} />
                <span>مشاهده پروفایل تحلیلی {sel.key}</span>
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {sel?.by === 'branch' && <BranchOffices key={sel.key} branch={sel.key} p={p} />}

      <Status state={r}>{(rawRows) => {
        const rows = rawRows.filter((x) => x.sum_rial_vat > 0)
        const totalGross = rows.reduce((s, x) => s + (x.sum_rial_vat || 0), 0)
        const totalNet = rows.reduce((s, x) => s + (x.net_rial || 0), 0)
        const totalInvoices = rows.reduce((s, x) => s + (x.invoice_count || 0), 0)
        const totalCustomers = rows.reduce((s, x) => s + (x.active_customers || 0), 0)
        const topPerformer = rows[0] || null
        const avgGrossPerUnit = rows.length ? Math.round(totalGross / rows.length) : 0

        // Search filter
        const filteredRows = rows.filter((x) => {
          if (!searchQuery.trim()) return true
          return String(x.key).toLowerCase().includes(searchQuery.toLowerCase())
        })

        // Chart data (top 15)
        const chartData = filteredRows.slice(0, 15).map((x, idx) => ({
          rank: idx + 1,
          key: x.key,
          name: by === 'state' ? cleanDistrictLabel(x.key) : String(x.key),
          gross: Number(((x.sum_rial_vat || 0) / 1e9).toFixed(2)),
          net: Number(((x.net_rial || 0) / 1e9).toFixed(2)),
          customers: Number(x.active_customers || 0),
          sum_rial_vat: x.sum_rial_vat,
          net_rial: x.net_rial,
          active_customers: x.active_customers,
          invoice_count: x.invoice_count,
          return_percent: x.return_percent,
        }))

        // Donut Data: top 7 + others
        const donutTop = rows.slice(0, 7).map((x) => ({
          name: by === 'state' ? cleanDistrictLabel(x.key) : String(x.key),
          value: x.sum_rial_vat,
        }))
        const donutRest = rows.slice(7).reduce((s, x) => s + (x.sum_rial_vat || 0), 0)
        if (donutRest > 0) {
          donutTop.push({ name: 'سایر واحدها', value: donutRest })
        }

        return (
          <>
            {/* ── 3. Top 4-Card Executive KPI Strip ── */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 w-full">
              {/* Card 1: Total Sales */}
              <div className="glass-surface rounded-3xl p-4 sm:p-5 flex flex-col justify-between transition-all">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-[var(--text-secondary)]">فروش کل این بعد</span>
                  <span className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                    isDark ? 'bg-[#30D158]/16 text-[#30D158]' : 'bg-[#16A34A]/10 text-[#16A34A]'
                  }`}>
                    <CircleDollarSign size={17} />
                  </span>
                </div>
                <div className="my-2">
                  <div className="text-xl sm:text-2xl font-black tabular-nums font-sans tracking-tight truncate text-[var(--text-primary)]">
                    {billions1(totalGross)} <span className={`text-xs font-bold ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>م. ریال</span>
                  </div>
                  <div className="text-[11px] font-mono font-medium tabular-nums mt-0.5 truncate text-[var(--text-secondary)]">
                    خالص: {billions1(totalNet)} میلیارد ریال
                  </div>
                </div>
                <div className={`flex items-center gap-1.5 text-[11px] font-semibold pt-2 border-t ${isDark ? 'border-white/[0.06] text-[#30D158]' : 'border-slate-200/50 text-[#16A34A]'}`}>
                  <ArrowUpRight size={13} />
                  <span>توزیع روی {fa(rows.length)} {activeLabel}</span>
                </div>
              </div>

              {/* Card 2: Top Champion Unit */}
              <div className="glass-surface rounded-3xl p-4 sm:p-5 flex flex-col justify-between transition-all">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-[var(--text-secondary)]">واحد پیشتاز (#1)</span>
                  <span className="w-8 h-8 rounded-xl flex items-center justify-center bg-[#FF9F0A]/15 text-[#FF9F0A]">
                    <Award size={17} />
                  </span>
                </div>
                <div className="my-2">
                  <button
                    type="button"
                    onClick={() => topPerformer?.key && handleItemNavigation(topPerformer.key)}
                    className={`text-lg sm:text-xl font-black tracking-tight truncate text-right block max-w-full text-[#FF9F0A] ${
                      (sel ? activeChild === 'visitor' : by === 'visitor') ? 'cursor-pointer hover:underline' : ''
                    }`}
                  >
                    {topPerformer ? (by === 'state' ? cleanDistrictLabel(topPerformer.key) : topPerformer.key) : '—'}
                  </button>
                  <div className="text-xs font-bold tabular-nums font-sans mt-0.5 truncate text-[var(--text-primary)]">
                    {topPerformer ? `${billions1(topPerformer.sum_rial_vat)} میلیارد ریال` : '—'}
                  </div>
                </div>
                <div className={`flex items-center gap-1.5 text-[11px] text-[#FF9F0A] font-semibold pt-2 border-t ${isDark ? 'border-white/[0.06]' : 'border-slate-200/50'}`}>
                  <Sparkles size={13} />
                  <span className="tabular-nums">سهم: {topPerformer && totalGross > 0 ? pct(topPerformer.sum_rial_vat / totalGross) : '—'}</span>
                </div>
              </div>

              {/* Card 3: Total Invoices and Coverage */}
              <div className="glass-surface rounded-3xl p-4 sm:p-5 flex flex-col justify-between transition-all">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-[var(--text-secondary)]">کل فاکتورها و خریداران</span>
                  <span className="w-8 h-8 rounded-xl flex items-center justify-center bg-[#0A84FF]/15 text-[#0A84FF]">
                    <Users size={17} />
                  </span>
                </div>
                <div className="my-2">
                  <div className="text-xl sm:text-2xl font-black tabular-nums font-sans tracking-tight truncate text-[var(--text-primary)]">
                    {fa(totalInvoices)} <span className="text-xs font-bold text-[var(--text-muted)]">فاکتور</span>
                  </div>
                  <div className="text-[11px] font-medium mt-0.5 text-[var(--text-secondary)] tabular-nums">
                    پوشش {fa(totalCustomers)} خریدار فعال یکتا
                  </div>
                </div>
                <div className={`flex items-center gap-1.5 text-[11px] text-[#0A84FF] font-semibold pt-2 border-t ${isDark ? 'border-white/[0.06]' : 'border-slate-200/50'}`}>
                  <FileText size={13} />
                  <span className="tabular-nums">سرانه: {totalCustomers > 0 ? fa(Math.round(totalInvoices / totalCustomers * 10) / 10) : '—'} فاکتور/مشتری</span>
                </div>
              </div>

              {/* Card 4: Average Revenue per Unit */}
              <div className="glass-surface rounded-3xl p-4 sm:p-5 flex flex-col justify-between transition-all">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-[var(--text-secondary)]">میانگین فروش هر واحد</span>
                  <span className="w-8 h-8 rounded-xl flex items-center justify-center bg-[#BF5AF2]/15 text-[#BF5AF2]">
                    <TrendingUp size={17} />
                  </span>
                </div>
                <div className="my-2">
                  <div className="text-xl sm:text-2xl font-black tabular-nums font-sans tracking-tight truncate text-[var(--text-primary)]">
                    {billions1(avgGrossPerUnit)} <span className="text-xs font-bold text-[#BF5AF2]">م. ریال</span>
                  </div>
                  <div className="text-[11px] font-mono font-medium tabular-nums mt-0.5 truncate text-[var(--text-secondary)]">
                    میانگین عملکرد واحدها
                  </div>
                </div>
                <div className={`flex items-center gap-1.5 text-[11px] text-[#BF5AF2] font-semibold pt-2 border-t ${isDark ? 'border-white/[0.06]' : 'border-slate-200/50'}`}>
                  <Building2 size={13} />
                  <span>شاخص تمرکز جغرافیایی</span>
                </div>
              </div>
            </div>

            {/* ── 4. Main Territorial Performance Section (12 Cols) ── */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch w-full">
              {/* 8 Cols: Ranked Bar Chart */}
              <div className="lg:col-span-8 glass-surface rounded-3xl p-5 sm:p-7 flex flex-col justify-between transition-colors">
                <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#0A84FF] shadow-[0_0_10px_rgba(10,132,255,0.6)]" />
                      <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
                        رتبه‌بندی عملکرد ۱۵ واحد برتر ({activeLabel})
                      </h2>
                    </div>
                    <p className="text-xs mt-1 text-[var(--text-secondary)]">
                      برای مشاهده جزئیات عمیق‌تر و دریل‌داون روی میله‌ها کلیک کنید
                    </p>
                  </div>

                  <div className="glass-inset flex items-center gap-1 p-1 rounded-full">
                    <button
                      type="button"
                      onClick={() => setMetricView('gross')}
                      className={`px-3.5 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                        metricView === 'gross'
                          ? 'bg-[#0A84FF] text-white shadow-sm'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      فروش ناخالص
                    </button>
                    <button
                      type="button"
                      onClick={() => setMetricView('net')}
                      className={`px-3.5 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                        metricView === 'net'
                          ? (isDark ? 'bg-[#30D158] text-white shadow-sm' : 'bg-[#16A34A] text-white shadow-sm')
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      ریال خالص
                    </button>
                    <button
                      type="button"
                      onClick={() => setMetricView('customers')}
                      className={`px-3.5 py-1 rounded-full text-xs font-bold transition-all cursor-pointer ${
                        metricView === 'customers'
                          ? 'bg-[#BF5AF2] text-white shadow-sm'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      مشتریان فعال
                    </button>
                  </div>
                </div>

                <div className="h-72 sm:h-80 w-full mt-2" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartData}
                      margin={{ top: 12, right: 12, left: 0, bottom: chartData.length > 8 ? 20 : 0 }}
                      onClick={(state) => {
                        const k = state?.activePayload?.[0]?.payload?.key || state?.activeLabel
                        if (k) handleItemNavigation(k)
                      }}
                      className="cursor-pointer"
                    >
                      <defs>
                        <linearGradient id="emeraldTerritoryBar" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#0A84FF" />
                          <stop offset="100%" stopColor="#0066CC" />
                        </linearGradient>
                        <linearGradient id="tealTerritoryBar" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#30D158" />
                          <stop offset="100%" stopColor="#16A34A" />
                        </linearGradient>
                        <linearGradient id="cyanTerritoryBar" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#BF5AF2" />
                          <stop offset="100%" stopColor="#9333EA" />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        vertical={false}
                        stroke="rgba(148, 163, 184, 0.12)"
                        strokeDasharray="3 3"
                      />
                      <XAxis
                        dataKey="name"
                        reversed
                        tickLine={false}
                        axisLine={false}
                        interval={0}
                        angle={chartData.length > 7 ? -25 : 0}
                        textAnchor={chartData.length > 7 ? 'end' : 'middle'}
                        height={chartData.length > 7 ? 45 : 30}
                        tick={(props) => {
                          const { x, y, payload } = props
                          const val = payload.value
                          const isVisitor = sel ? activeChild === 'visitor' : by === 'visitor'
                          return (
                            <g transform={`translate(${x},${y})`}>
                              <text
                                x={0}
                                y={0}
                                dy={16}
                                textAnchor={chartData.length > 7 ? 'end' : 'middle'}
                                transform={chartData.length > 7 ? 'rotate(-25)' : undefined}
                                fill={isDark ? '#94A3B8' : '#64748B'}
                                fontSize={11}
                                fontFamily="Vazirmatn"
                                className={isVisitor ? 'cursor-pointer hover:font-bold hover:fill-[#0A84FF] transition-colors' : 'cursor-pointer'}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleItemNavigation(val)
                                }}
                              >
                                {String(val).slice(0, 14)}
                              </text>
                            </g>
                          )
                        }}
                      />
                      <YAxis
                        orientation="right"
                        tickFormatter={(v) => fa(v)}
                        tickLine={false}
                        axisLine={false}
                        width={52}
                        tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11, fontFamily: 'Vazirmatn' }}
                      />
                      <Tooltip
                        content={<BranchChartTooltip isDark={isDark} onNavigate={handleItemNavigation} isVisitor={sel ? activeChild === 'visitor' : by === 'visitor'} />}
                        cursor={{ fill: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(10,132,255,0.05)', radius: 8 }}
                      />
                      <Bar
                        dataKey={metricView === 'gross' ? 'gross' : metricView === 'net' ? 'net' : 'customers'}
                        name={metricView === 'gross' ? 'فروش ناخالص' : metricView === 'net' ? 'ریال خالص' : 'مشتریان فعال'}
                        fill={
                          metricView === 'gross'
                            ? 'url(#emeraldTerritoryBar)'
                            : metricView === 'net'
                            ? 'url(#tealTerritoryBar)'
                            : 'url(#cyanTerritoryBar)'
                        }
                        radius={[8, 8, 2, 2]}
                        maxBarSize={36}
                        onClick={(entry) => {
                          const k = entry?.payload?.key || entry?.key || entry?.name
                          if (k) handleItemNavigation(k)
                        }}
                        cursor="pointer"
                      >
                        {chartData.map((d) => (
                          <Cell
                            key={d.key}
                            cursor="pointer"
                            onClick={(e) => {
                              e?.stopPropagation?.()
                              handleItemNavigation(d.key)
                            }}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className={`flex items-center justify-between pt-4 mt-3 border-t text-xs text-[var(--text-secondary)] ${
                  isDark ? 'border-white/[0.06]' : 'border-slate-200/50'
                }`}>
                  <span className="tabular-nums">کل فروش ۱۵ واحد برتر: {billions1(chartData.reduce((s, x) => s + (x.sum_rial_vat || 0), 0))} م. ریال</span>
                  <span className="text-[#0A84FF] font-bold">
                    💡 {(sel ? activeChild === 'visitor' : by === 'visitor')
                      ? 'برای مشاهده پروفایل هر ویزیتور روی میله‌ها یا نام آن در جدول کلیک کنید'
                      : 'برای دریل‌داون روی میله‌ها یا ردیف‌های جدول کلیک کنید'}
                  </span>
                </div>
              </div>

              {/* 4 Cols: Share & Concentration Donut */}
              <div className="lg:col-span-4 glass-surface rounded-3xl p-5 sm:p-7 flex flex-col justify-between transition-colors">
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-[#0A84FF] shadow-[0_0_8px_rgba(10,132,255,0.6)]" />
                      <h3 className="text-base font-bold text-[var(--text-primary)]">
                        سهم و تمرکز فروش
                      </h3>
                    </div>
                    <span className="text-[11px] text-[var(--text-secondary)]">
                      ۷ واحد برتر + سایر
                    </span>
                  </div>

                  {/* Donut Chart */}
                  <div className="relative w-full h-44 my-2">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={donutTop}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius="64%"
                          outerRadius="88%"
                          paddingAngle={3}
                          stroke="none"
                        >
                          {donutTop.map((s, i) => (
                            <Cell
                              key={s.name}
                              fill={PALETTE[i % PALETTE.length]}
                              cursor={s.name !== 'سایر واحدها' ? 'pointer' : 'default'}
                              onClick={() => {
                                if (s.name !== 'سایر واحدها') handleItemNavigation(s.name)
                              }}
                            />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(v, n) => [`${fa(v)} ریال (${pct(v / totalGross)})`, n]}
                          contentStyle={{
                            background: isDark ? 'rgba(22, 27, 38, 0.88)' : 'rgba(255, 255, 255, 0.92)',
                            backdropFilter: 'blur(20px)',
                            borderRadius: '16px',
                            border: isDark ? '1px solid rgba(255,255,255,0.12)' : '1px solid rgba(15,23,42,0.08)',
                            color: isDark ? '#F8FAFC' : '#0F172A',
                            fontSize: '12px',
                            direction: 'rtl',
                            fontFamily: 'Vazirmatn, sans-serif',
                            boxShadow: '0 16px 36px rgba(0,0,0,0.3)',
                          }}
                          itemStyle={{ color: isDark ? '#F8FAFC' : '#0F172A' }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                      <span className="text-[10px] font-medium text-[var(--text-secondary)]">مجموع کل</span>
                      <span className="text-base font-extrabold tabular-nums font-sans mt-0.5 text-[var(--text-primary)]">
                        {fa(Math.round(totalGross / 1e9))}
                      </span>
                      <span className="text-[10px] text-[var(--text-secondary)]">میلیارد ریال</span>
                    </div>
                  </div>

                  {/* Breakdown List with Hover Scrollbar */}
                  <ul className={`space-y-2 mt-3 pt-3 border-t max-h-48 overflow-y-auto exec-hover-scrollbar w-full px-1 pl-2 ${
                    isDark ? 'border-white/[0.06]' : 'border-slate-200/50'
                  }`}>
                    {donutTop.map((s, i) => (
                      <li
                        key={s.name}
                        onClick={() => {
                          if (s.name !== 'سایر واحدها') handleItemNavigation(s.name)
                        }}
                        className={`flex items-center justify-between gap-2 text-xs w-full px-2 py-1 rounded-xl transition-colors ${
                          s.name !== 'سایر واحدها' ? (isDark ? 'cursor-pointer hover:bg-white/[0.04]' : 'cursor-pointer hover:bg-white/60') : ''
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: PALETTE[i % PALETTE.length] }} />
                          <span className="text-xs font-medium truncate text-[var(--text-primary)]">
                            {s.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-semibold tabular-nums font-sans text-[var(--text-secondary)]">
                            {pct(s.value / totalGross)}
                          </span>
                          <span aria-hidden="true" className={`w-12 h-1.5 rounded-full overflow-hidden shrink-0 ${isDark ? 'bg-white/[0.08]' : 'bg-slate-200/70'}`}>
                            <span
                              className="block h-full rounded-full"
                              style={{
                                width: `${(s.value / totalGross) * 100}%`,
                                background: PALETTE[i % PALETTE.length],
                              }}
                            />
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            {/* ── 5. Detailed Territorial Ledger Table ── */}
            <div className="glass-surface rounded-3xl p-5 sm:p-7 overflow-hidden transition-colors">
              <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                <div>
                  <h3 className="text-base font-bold text-[var(--text-primary)]">
                    جدول تفصیلی تحلیل جغرافیایی ({activeLabel})
                  </h3>
                  <p className="text-xs mt-0.5 text-[var(--text-secondary)]">
                    جزئیات فروش، ریال خالص، سهم، فاکتورها، خریداران، تخفیف و مرجوعی
                  </p>
                </div>
                <span className="glass-pill px-3 py-1 rounded-full text-xs font-bold text-[#0A84FF] tabular-nums">
                  {fa(filteredRows.length)} سطر اطلاعاتی
                </span>
              </div>

              <div className="w-full overflow-x-auto exec-hover-scrollbar">
                <table className="w-full text-right text-xs">
                  <thead>
                    <tr className={`border-b ${isDark ? 'border-white/[0.08] text-slate-400' : 'border-slate-200/60 text-slate-500'}`}>
                      <th className="py-3.5 px-4 font-bold">#</th>
                      <th className="py-3.5 px-4 font-bold">{activeLabel}</th>
                      <th className="py-3.5 px-4 font-bold">فروش ناخالص (ریال)</th>
                      <th className="py-3.5 px-4 font-bold">ریال خالص (ریال)</th>
                      <th className="py-3.5 px-4 font-bold">سهم از کل</th>
                      <th className="py-3.5 px-4 font-bold">تعداد فاکتور</th>
                      <th className="py-3.5 px-4 font-bold">مشتری فعال</th>
                      <th className="py-3.5 px-4 font-bold">درصد پروموشن</th>
                      <th className="py-3.5 px-4 font-bold">درصد مرجوعی</th>
                      <th className="py-3.5 px-4 font-bold text-center">عملیات</th>
                    </tr>
                  </thead>
                  <tbody className={`divide-y ${isDark ? 'divide-white/[0.05]' : 'divide-slate-200/40'}`}>
                    {filteredRows.map((x, idx) => {
                      const share = totalGross > 0 ? (x.sum_rial_vat / totalGross) : 0
                      const isBranch = by === 'branch' || sel?.by === 'branch'

                      return (
                        <tr
                          key={x.key || idx}
                          className={`transition-colors ${
                            isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-white/60'
                          }`}
                        >
                          <td className="py-3.5 px-4 font-sans text-[var(--text-muted)] tabular-nums">
                            {fa(idx + 1)}
                          </td>
                          <td className="py-3.5 px-4 font-bold">
                            <button
                              type="button"
                              onClick={() => handleItemNavigation(x.key)}
                              className="text-right hover:underline cursor-pointer flex items-center gap-1.5 text-[var(--text-primary)] hover:text-[#0A84FF] transition-colors"
                            >
                              <MapPin size={13} className="text-[#0A84FF] shrink-0" />
                              <span>{by === 'state' ? cleanDistrictLabel(x.key) : x.key}</span>
                            </button>
                          </td>
                          <td className="py-3.5 px-4 font-sans font-bold tabular-nums text-[#0A84FF]">
                            {fa(x.sum_rial_vat)}
                          </td>
                          <td className={`py-3.5 px-4 font-sans font-bold tabular-nums ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`}>
                            {fa(x.net_rial)}
                          </td>
                          <td className="py-3.5 px-4 font-sans tabular-nums">
                            <div className="flex items-center gap-2">
                              <span className="w-10 text-left font-bold">{pct(share)}</span>
                              <div className={`flex-1 h-1.5 max-w-[70px] rounded-full overflow-hidden ${
                                isDark ? 'bg-white/[0.08]' : 'bg-slate-200/70'
                              }`}>
                                <div
                                  className="h-full bg-[#0A84FF] rounded-full"
                                  style={{ width: `${share * 100}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-sans font-bold tabular-nums text-[#FF9F0A]">
                            {fa(x.invoice_count)}
                          </td>
                          <td className="py-3.5 px-4 font-sans font-bold tabular-nums text-[#BF5AF2]">
                            {fa(x.active_customers)}
                          </td>
                          <td className="py-3.5 px-4 font-sans tabular-nums text-[var(--text-secondary)]">
                            {pct(x.promo_percent, 1)}
                          </td>
                          <td className="py-3.5 px-4 font-sans tabular-nums">
                            {x.return_percent > 0 ? (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FF453A]/15 text-[#FF453A]">
                                {pct(x.return_percent, 1)}
                              </span>
                            ) : (
                              <span className="text-[var(--text-muted)]">۰٪</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            {(openProfile || openVisitor) && (
                              <button
                                type="button"
                                onClick={() => handleItemNavigation(x.key)}
                                className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer bg-[#0A84FF]/12 text-[#0A84FF] hover:bg-[#0A84FF]/20"
                              >
                                <span>پروفایل {(sel ? activeChild === 'visitor' : by === 'visitor') ? 'ویزیتور' : ''}</span>
                                <ChevronLeft size={11} />
                              </button>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )
      }}</Status>
    </div>
  )
}
