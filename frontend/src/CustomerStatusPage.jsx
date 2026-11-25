import { useState, useMemo } from 'react'
import {
  Users,
  UserCheck,
  UserX,
  UserPlus,
  Store,
  Building2,
  TrendingUp,
  Search,
  Filter,
  CheckCircle2,
  AlertCircle,
  Phone,
  Smartphone,
  MapPin,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  ExternalLink,
  RotateCcw,
  Percent,
  Sparkles,
  Award,
  Layers,
  CircleDollarSign,
  FileText
} from 'lucide-react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell
} from 'recharts'
import { useApi } from './api'
import { useAppearance } from './AppearanceContext'
import { fa, monthName } from './format'
import { Status, pct, rial } from './ui'

const STATUS_COLORS = {
  'فعال': '#10B981',
  'غیرفعال': '#EF4444',
  'غيرفعال': '#EF4444',
  'ثبت موقت': '#06B6D4',
  'درحال ویرایش': '#F59E0B',
  'نامشخص': '#64748B'
}

const GRADE_COLORS = {
  'VIP': '#F59E0B',
  'A': '#10B981',
  'B': '#06B6D4',
  'C': '#8B5CF6',
  'D': '#64748B',
  'بدون گرید': '#94A3B8'
}

export default function CustomerStatusPage({ p, openCustomer }) {
  const { isDark } = useAppearance()

  // Filter states
  const [selectedBranch, setSelectedBranch] = useState('')
  const [selectedStatus, setSelectedStatus] = useState('')
  const [selectedGrade, setSelectedGrade] = useState('')
  const [selectedLine, setSelectedLine] = useState('')
  const [buyingStatus, setBuyingStatus] = useState('') // '' | 'bought' | 'never_bought'
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(1)
  const [sortBy, setSortBy] = useState('sales')
  const [sortDir, setSortDir] = useState('desc')

  // Query parameters for Summary API
  const summaryParams = useMemo(() => {
    const q = { core: p.core }
    if (selectedBranch) q.branch = selectedBranch
    if (selectedStatus) q.status = selectedStatus
    if (selectedGrade) q.grade = selectedGrade
    if (selectedLine) q.sales_line = selectedLine
    if (buyingStatus) q.buying_status = buyingStatus
    return q
  }, [p.core, selectedBranch, selectedStatus, selectedGrade, selectedLine, buyingStatus])

  // Query parameters for List API
  const listParams = useMemo(() => {
    return {
      ...summaryParams,
      search: searchQuery || undefined,
      page,
      page_size: 40,
      sort_by: sortBy,
      sort_dir: sortDir
    }
  }, [summaryParams, searchQuery, page, sortBy, sortDir])

  const summary = useApi('/customer_status/summary', summaryParams)
  const list = useApi('/customer_status/list', listParams)

  const handleResetFilters = () => {
    setSelectedBranch('')
    setSelectedStatus('')
    setSelectedGrade('')
    setSelectedLine('')
    setBuyingStatus('')
    setSearchQuery('')
    setPage(1)
  }

  const handleSort = (col) => {
    if (sortBy === col) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    } else {
      setSortBy(col)
      setSortDir('desc')
    }
    setPage(1)
  }

  return (
    <div className="w-full max-w-[1600px] mx-auto space-y-6" dir="rtl">
      {/* ── 1. Page Header & Intro ── */}
      <div className={`rounded-3xl p-6 sm:p-7 border transition-all ${
        isDark
          ? 'bg-gradient-to-br from-[#0F1412] via-[#121A16] to-[#0A0E0C] border-emerald-500/20 text-slate-100 shadow-[0_8px_32px_rgba(0,0,0,0.4)]'
          : 'bg-gradient-to-br from-white via-emerald-50/20 to-slate-50 border-slate-200/90 text-slate-900 shadow-sm'
      }`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <span className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border ${
              isDark ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400' : 'bg-emerald-100 border-emerald-200 text-emerald-800'
            }`}>
              <Users size={24} />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black tracking-tight">تحلیل جامع وضعیت مشتریان</h1>
                <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                  isDark ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}>
                  پایگاه داده کامل (Master Data)
                </span>
              </div>
              <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                پایش ۸۵,۰۰۰+ مشتری کل دیتابیس، سنجش ضریب نفوذ فروش، مشتریان فعال بدون خرید (راکد) و پوشش جغرافیایی شعب
              </p>
            </div>
          </div>

          {/* Quick Stats Badge */}
          {summary.data?.kpis && (
            <div className={`flex items-center gap-4 px-4 py-2 rounded-2xl border text-xs font-semibold self-start md:self-auto ${
              isDark ? 'bg-white/[0.03] border-white/10 text-slate-300' : 'bg-white border-slate-200 text-slate-700 shadow-xs'
            }`}>
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>کل ثبت‌شده: <b className="font-sans text-emerald-400">{fa(summary.data.kpis.total_customers)}</b></span>
              </div>
              <div className="h-4 w-px bg-white/10" />
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-cyan-400" />
                <span>نرخ نفوذ: <b className="font-sans text-cyan-400">{pct(summary.data.kpis.coverage_pct)}</b></span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ── 2. Top 6 Executive KPI Cards ── */}
      <Status state={summary}>{(data) => {
        const k = data.kpis || {}
        return (
          <>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4 w-full">
              {/* Card 1: Total Customers */}
              <div className={`rounded-2xl p-4 flex flex-col justify-between border transition-all ${
                isDark ? 'bg-[#0F1412] border-white/[0.06] text-slate-100 shadow-sm' : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
              }`}>
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>کل دیتابیس</span>
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                    isDark ? 'bg-slate-500/15 text-slate-300' : 'bg-slate-100 text-slate-700'
                  }`}>
                    <Users size={15} />
                  </span>
                </div>
                <div className="my-2">
                  <div className="text-xl font-black font-sans tabular-nums text-slate-100">
                    {fa(k.total_customers)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">مشتری ثبت‌شده</div>
                </div>
                <div className="text-[10px] text-slate-400 pt-1.5 border-t border-white/[0.06]">
                  پوشش کل کشور
                </div>
              </div>

              {/* Card 2: Active in DB */}
              <div className={`rounded-2xl p-4 flex flex-col justify-between border transition-all ${
                isDark ? 'bg-[#0F1412] border-white/[0.06] text-slate-100 shadow-sm' : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
              }`}>
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>مشتریان فعال</span>
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                    isDark ? 'bg-emerald-500/15 text-emerald-400' : 'bg-emerald-50 text-emerald-700'
                  }`}>
                    <UserCheck size={15} />
                  </span>
                </div>
                <div className="my-2">
                  <div className="text-xl font-black font-sans tabular-nums text-emerald-400">
                    {fa(k.active_db)}
                  </div>
                  <div className="text-[11px] text-emerald-500/80 mt-0.5 font-sans">
                    {k.total_customers ? pct(k.active_db / k.total_customers) : '—'} از دیتابیس
                  </div>
                </div>
                <div className="text-[10px] text-emerald-400 pt-1.5 border-t border-white/[0.06]">
                  وضعیت «فعال» در سیستم
                </div>
              </div>

              {/* Card 3: Buying Customers */}
              <div className={`rounded-2xl p-4 flex flex-col justify-between border transition-all ${
                isDark ? 'bg-[#0F1412] border-white/[0.06] text-slate-100 shadow-sm' : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
              }`}>
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>خریداران در سال</span>
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                    isDark ? 'bg-cyan-500/15 text-cyan-400' : 'bg-cyan-50 text-cyan-700'
                  }`}>
                    <Store size={15} />
                  </span>
                </div>
                <div className="my-2">
                  <div className="text-xl font-black font-sans tabular-nums text-cyan-400">
                    {fa(k.buying_customers)}
                  </div>
                  <div className="text-[11px] text-cyan-500/80 mt-0.5">دارای فاکتور خرید</div>
                </div>
                <div className="text-[10px] text-cyan-400 pt-1.5 border-t border-white/[0.06]">
                  {fa(k.total_invoices)} فاکتور صادرشده
                </div>
              </div>

              {/* Card 4: Penetration Rate */}
              <div className={`rounded-2xl p-4 flex flex-col justify-between border transition-all ${
                isDark ? 'bg-[#0F1412] border-white/[0.06] text-slate-100 shadow-sm' : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
              }`}>
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>ضریب نفوذ فروش</span>
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                    isDark ? 'bg-teal-500/15 text-teal-400' : 'bg-teal-50 text-teal-700'
                  }`}>
                    <Percent size={15} />
                  </span>
                </div>
                <div className="my-2">
                  <div className="text-xl font-black font-sans tabular-nums text-teal-400">
                    {pct(k.coverage_pct)}
                  </div>
                  <div className="text-[11px] text-teal-500/80 mt-0.5">پوشش مشتریان فعال</div>
                </div>
                <div className="text-[10px] text-teal-400 pt-1.5 border-t border-white/[0.06]">
                  خریداران نسبت به فعال‌ها
                </div>
              </div>

              {/* Card 5: Dormant Active Customers */}
              <div className={`rounded-2xl p-4 flex flex-col justify-between border transition-all ${
                isDark ? 'bg-[#0F1412] border-white/[0.06] text-slate-100 shadow-sm' : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
              }`}>
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>فعال بدون خرید (راکد)</span>
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                    isDark ? 'bg-amber-500/15 text-amber-400' : 'bg-amber-50 text-amber-700'
                  }`}>
                    <AlertCircle size={15} />
                  </span>
                </div>
                <div className="my-2">
                  <div className="text-xl font-black font-sans tabular-nums text-amber-400">
                    {fa(k.dormant_active)}
                  </div>
                  <div className="text-[11px] text-amber-500/80 mt-0.5">فرصت احیای فروش</div>
                </div>
                <div className="text-[10px] text-amber-400 pt-1.5 border-t border-white/[0.06]">
                  پتانسیل خرید بلااستفاده
                </div>
              </div>

              {/* Card 6: Inactive / Temp */}
              <div className={`rounded-2xl p-4 flex flex-col justify-between border transition-all ${
                isDark ? 'bg-[#0F1412] border-white/[0.06] text-slate-100 shadow-sm' : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
              }`}>
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>غیرفعال و موقت</span>
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                    isDark ? 'bg-rose-500/15 text-rose-400' : 'bg-rose-50 text-rose-700'
                  }`}>
                    <UserX size={15} />
                  </span>
                </div>
                <div className="my-2">
                  <div className="text-xl font-black font-sans tabular-nums text-rose-400">
                    {fa((k.inactive_db || 0) + (k.temp_registered || 0))}
                  </div>
                  <div className="text-[11px] text-rose-500/80 mt-0.5 font-sans">
                    {fa(k.temp_registered)} موقت | {fa(k.inactive_db)} مسدود
                  </div>
                </div>
                <div className="text-[10px] text-rose-400 pt-1.5 border-t border-white/[0.06]">
                  نیاز به تعیین تکلیف
                </div>
              </div>
            </div>

            {/* ── 3. Visual Charts Grid ── */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch w-full">
              {/* Branches Comparison Bar Chart (8 Cols) */}
              <div className={`lg:col-span-8 rounded-[24px] sm:rounded-[28px] p-5 sm:p-6 flex flex-col justify-between border transition-all ${
                isDark
                  ? 'bg-[#0F1412] border-white/[0.06] text-slate-100 shadow-[0_8px_32px_rgba(0,0,0,0.3)]'
                  : 'bg-white border-slate-200/90 text-slate-900 shadow-sm'
              }`}>
                <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
                  <div>
                    <h2 className="text-base font-bold flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#10B981]" />
                      <span>مقایسه مشتریان شعب: کل ثبت‌شده، فعال و خریداران واقعی</span>
                    </h2>
                    <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      سنجش ضریب نفوذ و پتانسیل خریدار در ۱۰ مرکز فروش برتر
                    </p>
                  </div>

                  <div className="flex items-center gap-4 text-xs font-semibold">
                    <span className="flex items-center gap-1.5 text-slate-400">
                      <span className="w-2.5 h-2.5 rounded-full bg-slate-500" />
                      <span>کل ثبت‌شده</span>
                    </span>
                    <span className="flex items-center gap-1.5 text-emerald-400">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                      <span>فعال دیتابیس</span>
                    </span>
                    <span className="flex items-center gap-1.5 text-cyan-400">
                      <span className="w-2.5 h-2.5 rounded-full bg-cyan-500" />
                      <span>خریدار دوره</span>
                    </span>
                  </div>
                </div>

                <div className="h-72 w-full mt-2" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.breakdowns?.by_branch?.slice(0, 8) || []}
                      margin={{ top: 10, right: 10, left: 0, bottom: 25 }}
                      barGap={4}
                    >
                      <CartesianGrid vertical={false} stroke={isDark ? 'rgba(255,255,255,0.06)' : '#E2E8F0'} strokeDasharray="3 3" />
                      <XAxis
                        dataKey="branch"
                        tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11, fontFamily: 'Vazirmatn' }}
                        tickLine={false}
                        axisLine={false}
                        interval={0}
                        angle={-20}
                        textAnchor="end"
                      />
                      <YAxis
                        orientation="right"
                        tickFormatter={(v) => fa(v)}
                        tickLine={false}
                        axisLine={false}
                        width={48}
                        tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11, fontFamily: 'Vazirmatn' }}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null
                          const d = payload[0]?.payload
                          if (!d) return null
                          return (
                            <div dir="rtl" className="bg-[#0F1412]/95 border border-white/10 p-3 rounded-2xl shadow-xl text-xs space-y-1.5 text-right min-w-[190px]">
                              <div className="font-bold text-white border-b border-white/10 pb-1.5">{d.branch}</div>
                              <div className="flex justify-between text-slate-300"><span>کل دیتابیس:</span><b>{fa(d.total)}</b></div>
                              <div className="flex justify-between text-emerald-400"><span>فعال دیتابیس:</span><b>{fa(d.active)}</b></div>
                              <div className="flex justify-between text-cyan-400"><span>خریدار واقعی:</span><b>{fa(d.buying)}</b></div>
                              <div className="flex justify-between text-teal-300 border-t border-white/10 pt-1"><span>ضریب نفوذ:</span><b>{pct(d.coverage_pct)}</b></div>
                            </div>
                          )
                        }}
                      />
                      <Bar dataKey="total" name="کل مشتریان" fill={isDark ? '#334155' : '#CBD5E1'} radius={[6, 6, 0, 0]} maxBarSize={20} />
                      <Bar dataKey="active" name="مشتریان فعال" fill="#10B981" radius={[6, 6, 0, 0]} maxBarSize={20} />
                      <Bar dataKey="buying" name="خریدار دوره" fill="#06B6D4" radius={[6, 6, 0, 0]} maxBarSize={20} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Status & Grade Breakdown Donut/Cards (4 Cols) */}
              <div className={`lg:col-span-4 rounded-[24px] sm:rounded-[28px] p-5 sm:p-6 flex flex-col justify-between border transition-all ${
                isDark
                  ? 'bg-[#0F1412] border-white/[0.06] text-slate-100 shadow-[0_8px_32px_rgba(0,0,0,0.3)]'
                  : 'bg-white border-slate-200/90 text-slate-900 shadow-sm'
              }`}>
                <div>
                  <h3 className="text-base font-bold flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-violet-400 shadow-[0_0_8px_#8B5CF6]" />
                    <span>توزیع گرید مشتریان و نرخ خرید</span>
                  </h3>
                  <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    سهم خرید در هر یک از سطوح VIP، A، B، C
                  </p>
                </div>

                <div className="space-y-3 my-4">
                  {data.breakdowns?.by_grade?.map((g) => {
                    const gradeColor = GRADE_COLORS[g.grade] || '#64748B'
                    return (
                      <div key={g.grade} className={`p-2.5 rounded-xl border ${
                        isDark ? 'bg-white/[0.02] border-white/[0.06]' : 'bg-slate-50 border-slate-200'
                      }`}>
                        <div className="flex items-center justify-between text-xs font-bold mb-1.5">
                          <span className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: gradeColor }} />
                            <span>گرید {g.grade}</span>
                          </span>
                          <span className="font-sans font-bold tabular-nums">
                            {fa(g.buying)} <span className="text-[10px] text-slate-400 font-normal">از {fa(g.total)}</span>
                            <span className="mr-2 text-teal-400 font-bold">({pct(g.coverage_pct)})</span>
                          </span>
                        </div>
                        {/* Progress Bar */}
                        <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden" dir="ltr">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{ width: `${Math.min(100, (g.coverage_pct || 0) * 100)}%`, backgroundColor: gradeColor }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>

                <div className={`pt-3 border-t text-[11px] flex justify-between ${
                  isDark ? 'border-white/[0.06] text-slate-400' : 'border-slate-100 text-slate-500'
                }`}>
                  <span>مشتریان VIP و A بیشترین نرخ خرید را دارند.</span>
                  <span className="text-emerald-400 font-bold">اولویت بازاریابی</span>
                </div>
              </div>
            </div>
          </>
        )
      }}</Status>

      {/* ── 4. Filter Toolbar ── */}
      <div className={`rounded-2xl p-4 sm:p-5 border transition-all ${
        isDark ? 'bg-[#0F1412] border-white/[0.06] text-slate-100 shadow-sm' : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
      }`}>
        <div className="flex items-center justify-between flex-wrap gap-3 mb-3">
          <div className="flex items-center gap-2 text-xs font-bold">
            <Filter size={15} className="text-emerald-400" />
            <span>فیلترهای سفارشی‌سازی جدول و تحلیل</span>
          </div>

          <button
            type="button"
            onClick={handleResetFilters}
            className={`text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <RotateCcw size={13} />
            <span>حذف همه فیلترها</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          {/* Branch Filter */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">مرکز فروش / شعبه:</label>
            <select
              value={selectedBranch}
              onChange={(e) => { setSelectedBranch(e.target.value); setPage(1) }}
              className={`w-full text-xs rounded-xl px-3 py-2 border transition-colors outline-none cursor-pointer ${
                isDark ? 'bg-black/30 border-white/10 text-slate-200' : 'bg-slate-50 border-slate-300 text-slate-800'
              }`}
            >
              <option value="">همه شعب</option>
              {summary.data?.filter_options?.branches?.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>

          {/* Status Filter */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">وضعیت در دیتابیس:</label>
            <select
              value={selectedStatus}
              onChange={(e) => { setSelectedStatus(e.target.value); setPage(1) }}
              className={`w-full text-xs rounded-xl px-3 py-2 border transition-colors outline-none cursor-pointer ${
                isDark ? 'bg-black/30 border-white/10 text-slate-200' : 'bg-slate-50 border-slate-300 text-slate-800'
              }`}
            >
              <option value="">همه وضعیت‌ها</option>
              {summary.data?.filter_options?.statuses?.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          {/* Sales Line Filter */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">لاین فروش:</label>
            <select
              value={selectedLine}
              onChange={(e) => { setSelectedLine(e.target.value); setPage(1) }}
              className={`w-full text-xs rounded-xl px-3 py-2 border transition-colors outline-none cursor-pointer ${
                isDark ? 'bg-black/30 border-white/10 text-slate-200' : 'bg-slate-50 border-slate-300 text-slate-800'
              }`}
            >
              <option value="">همه لاین‌ها</option>
              {summary.data?.filter_options?.sales_lines?.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </div>

          {/* Grade Filter */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">گرید مشتری:</label>
            <select
              value={selectedGrade}
              onChange={(e) => { setSelectedGrade(e.target.value); setPage(1) }}
              className={`w-full text-xs rounded-xl px-3 py-2 border transition-colors outline-none cursor-pointer ${
                isDark ? 'bg-black/30 border-white/10 text-slate-200' : 'bg-slate-50 border-slate-300 text-slate-800'
              }`}
            >
              <option value="">همه گریدها</option>
              {summary.data?.filter_options?.grades?.map((g) => (
                <option key={g} value={g}>{g || 'بدون گرید'}</option>
              ))}
            </select>
          </div>

          {/* Buying Status Filter */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-400 mb-1">وضعیت خرید در سال جاری:</label>
            <select
              value={buyingStatus}
              onChange={(e) => { setBuyingStatus(e.target.value); setPage(1) }}
              className={`w-full text-xs rounded-xl px-3 py-2 border transition-colors outline-none cursor-pointer ${
                isDark ? 'bg-black/30 border-white/10 text-slate-200' : 'bg-slate-50 border-slate-300 text-slate-800'
              }`}
            >
              <option value="">همه (خریدار + بدون خرید)</option>
              <option value="bought">فقط خریداران دارای فاکتور</option>
              <option value="never_bought">فقط بدون خرید در دوره (فرصت راکد)</option>
            </select>
          </div>
        </div>
      </div>

      {/* ── 5. Search Bar & Interactive Customer Table ── */}
      <div className={`rounded-3xl p-5 sm:p-7 border transition-all ${
        isDark ? 'bg-[#0F1412] border-white/[0.06] text-slate-100 shadow-[0_8px_32px_rgba(0,0,0,0.4)]' : 'bg-white border-slate-200/90 text-slate-900 shadow-sm'
      }`}>
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-4">
          <div>
            <h3 className="text-base font-bold flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#10B981]" />
              <span>فهرست تفصیلی پایگاه داده مشتریان</span>
            </h3>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              جستجو در میان کدهای مشتری، نام‌ها، تلفن، موبایل، نشانی و شماره مسیرها
            </p>
          </div>

          {/* Search Box */}
          <div className="w-full sm:w-80 relative">
            <input
              type="text"
              placeholder="جستجوی نام، کد مشتری، تلفن، آدرس..."
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1) }}
              className={`w-full text-xs rounded-xl pl-8 pr-9 py-2.5 border transition-all outline-none ${
                isDark ? 'bg-black/40 border-white/10 text-slate-100 focus:border-emerald-500/50' : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-emerald-500'
              }`}
            />
            <Search size={15} className="absolute right-3 top-3 text-slate-400" />
            {searchQuery && (
              <button
                type="button"
                onClick={() => { setSearchQuery(''); setPage(1) }}
                className="absolute left-2.5 top-2.5 text-xs text-slate-400 hover:text-white"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {/* Table Container */}
        <Status state={list}>{(data) => {
          const items = data.items || []
          const totalCount = data.total_count || 0
          const totalPages = data.total_pages || 1

          return (
            <div className="space-y-4">
              <div className="w-full overflow-x-auto exec-hover-scrollbar rounded-2xl border border-white/[0.06]">
                <table className="w-full text-right text-xs">
                  <thead>
                    <tr className={`border-b ${isDark ? 'bg-white/[0.02] border-white/10 text-slate-400' : 'bg-slate-100 border-slate-200 text-slate-600'}`}>
                      <th className="py-3 px-3.5 font-bold cursor-pointer" onClick={() => handleSort('code')}>
                        <div className="flex items-center gap-1">
                          <span>کد مشتری</span>
                          <ArrowUpDown size={12} />
                        </div>
                      </th>
                      <th className="py-3 px-3.5 font-bold cursor-pointer" onClick={() => handleSort('name')}>
                        <div className="flex items-center gap-1">
                          <span>نام مشتری</span>
                          <ArrowUpDown size={12} />
                        </div>
                      </th>
                      <th className="py-3 px-3.5 font-bold cursor-pointer" onClick={() => handleSort('branch')}>
                        <div className="flex items-center gap-1">
                          <span>شعبه</span>
                          <ArrowUpDown size={12} />
                        </div>
                      </th>
                      <th className="py-3 px-3.5 font-bold">لاین فروش</th>
                      <th className="py-3 px-3.5 font-bold cursor-pointer" onClick={() => handleSort('status')}>
                        <div className="flex items-center gap-1">
                          <span>وضعیت</span>
                          <ArrowUpDown size={12} />
                        </div>
                      </th>
                      <th className="py-3 px-3.5 font-bold cursor-pointer" onClick={() => handleSort('grade')}>
                        <div className="flex items-center gap-1">
                          <span>گرید</span>
                          <ArrowUpDown size={12} />
                        </div>
                      </th>
                      <th className="py-3 px-3.5 font-bold">صنف</th>
                      <th className="py-3 px-3.5 font-bold cursor-pointer" onClick={() => handleSort('sales')}>
                        <div className="flex items-center gap-1 text-emerald-400">
                          <span>فروش سال جاری (ریال)</span>
                          <ArrowUpDown size={12} />
                        </div>
                      </th>
                      <th className="py-3 px-3.5 font-bold cursor-pointer" onClick={() => handleSort('invoices')}>
                        <div className="flex items-center gap-1">
                          <span>فاکتورها</span>
                          <ArrowUpDown size={12} />
                        </div>
                      </th>
                      <th className="py-3 px-3.5 font-bold">تماس / مسیر</th>
                      <th className="py-3 px-3.5 font-bold text-center">عملیات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.04]">
                    {items.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="py-8 text-center text-slate-400">
                          مشتری با این مشخصات یافت نشد.
                        </td>
                      </tr>
                    ) : (
                      items.map((row) => {
                        const statusColor = STATUS_COLORS[row.status] || '#64748B'
                        return (
                          <tr
                            key={row.customer_code}
                            className={`transition-colors ${
                              isDark ? 'hover:bg-white/[0.02]' : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="py-3 px-3.5 font-mono font-bold text-slate-300">
                              {row.customer_code}
                            </td>
                            <td className="py-3 px-3.5 font-bold max-w-[220px] truncate" title={row.customer_name}>
                              <div className="flex items-center gap-1.5">
                                <span className="truncate">{row.customer_name}</span>
                              </div>
                            </td>
                            <td className="py-3 px-3.5 text-slate-300 whitespace-nowrap">
                              {row.branch || '—'}
                            </td>
                            <td className="py-3 px-3.5 text-slate-400 text-[11px] whitespace-nowrap">
                              {row.sales_line || '—'}
                            </td>
                            <td className="py-3 px-3.5 whitespace-nowrap">
                              <span
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border"
                                style={{
                                  backgroundColor: `${statusColor}15`,
                                  borderColor: `${statusColor}30`,
                                  color: statusColor
                                }}
                              >
                                {row.status || 'نامشخص'}
                              </span>
                            </td>
                            <td className="py-3 px-3.5 font-sans font-bold whitespace-nowrap">
                              <span
                                className="inline-block px-1.5 py-0.5 rounded text-[10px]"
                                style={{
                                  backgroundColor: `${GRADE_COLORS[row.grade] || '#64748B'}20`,
                                  color: GRADE_COLORS[row.grade] || '#94A3B8'
                                }}
                              >
                                {row.grade || '—'}
                              </span>
                            </td>
                            <td className="py-3 px-3.5 text-slate-300 text-[11px] whitespace-nowrap">
                              {row.guild || '—'}
                            </td>
                            <td className="py-3 px-3.5 font-sans font-bold tabular-nums whitespace-nowrap">
                              {row.sales_rial > 0 ? (
                                <span className="text-emerald-400">{fa(row.sales_rial)}</span>
                              ) : (
                                <span className="text-slate-500 font-normal">فاقد خرید</span>
                              )}
                            </td>
                            <td className="py-3 px-3.5 font-sans text-center whitespace-nowrap">
                              {row.invoice_count > 0 ? (
                                <span className="text-cyan-400 font-bold">{fa(row.invoice_count)}</span>
                              ) : (
                                <span className="text-slate-500">۰</span>
                              )}
                            </td>
                            <td className="py-3 px-3.5 text-[11px] text-slate-400 whitespace-nowrap">
                              <div className="flex flex-col gap-0.5">
                                {(row.mobile || row.phone) && (
                                  <span className="font-mono text-slate-300 flex items-center gap-1" dir="ltr">
                                    <Phone size={10} className="text-slate-500" />
                                    {row.mobile || row.phone}
                                  </span>
                                )}
                                {row.route_no && (
                                  <span className="text-[10px] text-slate-500">مسیر: {row.route_no}</span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-3.5 text-center whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openCustomer?.(row.customer_code)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer border ${
                                  isDark
                                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20'
                                    : 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                                }`}
                              >
                                <span>پروفایل</span>
                                <ExternalLink size={12} />
                              </button>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Controls */}
              <div className="flex items-center justify-between flex-wrap gap-3 pt-2 text-xs">
                <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>
                  نمایش ردیف‌های {fa((page - 1) * 40 + 1)} تا {fa(Math.min(page * 40, totalCount))} از مجموع <b className="font-sans text-emerald-400">{fa(totalCount)}</b> مشتری
                </span>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                    className={`px-3 py-1.5 rounded-xl border flex items-center gap-1 font-semibold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      isDark ? 'bg-white/[0.04] border-white/10 text-slate-200 hover:bg-white/[0.08]' : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200'
                    }`}
                  >
                    <ChevronRight size={14} />
                    <span>قبلی</span>
                  </button>

                  <span className="font-sans font-bold px-2">
                    {fa(page)} / {fa(totalPages)}
                  </span>

                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                    className={`px-3 py-1.5 rounded-xl border flex items-center gap-1 font-semibold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      isDark ? 'bg-white/[0.04] border-white/10 text-slate-200 hover:bg-white/[0.08]' : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200'
                    }`}
                  >
                    <span>بعدی</span>
                    <ChevronLeft size={14} />
                  </button>
                </div>
              </div>
            </div>
          )
        }}</Status>
      </div>
    </div>
  )
}
