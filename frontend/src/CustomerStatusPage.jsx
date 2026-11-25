import { useState, useMemo, useEffect } from 'react'
import {
  Users,
  UserCheck,
  UserX,
  UserPlus,
  UserMinus,
  Edit3,
  Clock,
  Store,
  Building2,
  TrendingUp,
  TrendingDown,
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
  FileText,
  Calendar,
  Activity,
  ShieldCheck,
  Database,
  BarChart3,
  Target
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
  Cell,
  Legend,
  AreaChart,
  Area
} from 'recharts'
import { useApi } from './api'
import { useAppearance } from './AppearanceContext'
import { fa, fa2, monthName } from './format'
import { Status, pct, rial } from './ui'

const STATUS_COLORS = {
  'فعال': '#10B981',
  'غیرفعال': '#EF4444',
  'غيرفعال': '#EF4444',
  'ثبت موقت': '#06B6D4',
  'درحال ویرایش': '#8B5CF6',
  'نامشخص': '#64748B'
}

const GRADE_COLORS = {
  'VIP': '#F59E0B',
  'A': '#10B981',
  'B': '#06B6D4',
  'C': '#8B5CF6',
  'D': '#64748B',
  'بدون گرید': '#475569'
}

export default function CustomerStatusPage({ p, month: propMonth, setMonth: setPropMonth, openCustomer }) {
  const { isDark } = useAppearance()

  // State Filters
  const [selectedMonth, setSelectedMonth] = useState(propMonth || '')
  const [selectedBranch, setSelectedBranch] = useState('')
  const [selectedStatus, setSelectedStatus] = useState('')
  const [selectedGrade, setSelectedGrade] = useState('')
  const [selectedLine, setSelectedLine] = useState('')
  const [buyingStatus, setBuyingStatus] = useState('') // '' | 'bought' | 'added' | 'churned' | 'dormant_active' | 'never_bought'
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(1)
  const [sortBy, setSortBy] = useState('sales')
  const [sortDir, setSortDir] = useState('desc')

  // Sync with global header filters (month, branch, sales_line)
  useEffect(() => {
    if (propMonth !== undefined) {
      setSelectedMonth(propMonth)
      setPage(1)
    }
  }, [propMonth])

  useEffect(() => {
    setSelectedBranch(p.branch || '')
    setPage(1)
  }, [p.branch])

  useEffect(() => {
    setSelectedLine(p.sales_line || '')
    setPage(1)
  }, [p.sales_line])

  const handleMonthChange = (m) => {
    setSelectedMonth(m)
    if (setPropMonth) setPropMonth(m)
    setPage(1)
  }

  // Query parameters for Summary API
  const summaryParams = useMemo(() => {
    const q = { core: p.core }
    if (selectedMonth) q.month = selectedMonth
    if (selectedBranch) q.branch = selectedBranch
    if (selectedStatus) q.status = selectedStatus
    if (selectedGrade) q.grade = selectedGrade
    if (selectedLine) q.sales_line = selectedLine
    if (buyingStatus) q.buying_status = buyingStatus
    return q
  }, [p.core, selectedMonth, selectedBranch, selectedStatus, selectedGrade, selectedLine, buyingStatus])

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
    setSelectedMonth('')
    if (setPropMonth) setPropMonth('')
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
      {/* ── 1. Advanced Interactive Filter Toolbar ── */}
      <div className={`rounded-3xl p-6 border transition-all ${
        isDark ? 'bg-[#0F1412] border-white/[0.06] text-slate-100' : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
      }`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-2">
            <Filter size={18} className="text-emerald-400" />
            <h2 className="text-base font-extrabold tracking-tight">فیلترهای پیشرفته پایگاه داده مشتریان</h2>
          </div>
          {(selectedMonth || selectedBranch || selectedStatus || selectedGrade || selectedLine || buyingStatus || searchQuery) && (
            <button
              onClick={handleResetFilters}
              className="flex items-center gap-1.5 text-xs font-bold text-rose-400 hover:text-rose-300 transition-colors cursor-pointer self-start md:self-auto"
            >
              <RotateCcw size={14} />
              <span>بازنشانی تمام فیلترها</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Filter: Status (وضعیت سیستم) */}
          <div className="space-y-1.5">
            <label className={`text-[11px] font-bold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              وضعیت در سیستم:
            </label>
            <select
              value={selectedStatus}
              onChange={(e) => { setSelectedStatus(e.target.value); setPage(1); }}
              className={`w-full p-2.5 rounded-xl text-xs font-semibold border outline-none cursor-pointer transition-all ${
                isDark ? 'bg-[#151D19] border-white/10 text-slate-100 hover:border-emerald-500/50' : 'bg-slate-50 border-slate-200 text-slate-800'
              }`}
            >
              <option value="">همه وضعیت‌ها</option>
              <option value="فعال">فعال</option>
              <option value="ثبت موقت">ثبت موقت</option>
              <option value="غیرفعال">غیرفعال</option>
              <option value="درحال ویرایش">درحال ویرایش</option>
            </select>
          </div>

          {/* Filter: Buying Status (وضعیت خرید در ماه) */}
          <div className="space-y-1.5">
            <label className={`text-[11px] font-bold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              وضعیت خرید در دوره:
            </label>
            <select
              value={buyingStatus}
              onChange={(e) => { setBuyingStatus(e.target.value); setPage(1); }}
              className={`w-full p-2.5 rounded-xl text-xs font-semibold border outline-none cursor-pointer transition-all ${
                isDark ? 'bg-[#151D19] border-white/10 text-slate-100 hover:border-emerald-500/50' : 'bg-slate-50 border-slate-200 text-slate-800'
              }`}
            >
              <option value="">همه مشتریان</option>
              <option value="bought">خریدار در ماه</option>
              <option value="added">مشتری اضافه شده (جذب جدید)</option>
              <option value="churned">غیرفعال‌شده (ریزش در ماه)</option>
              <option value="dormant_active">فعال بدون خرید (راکد)</option>
              <option value="never_bought">بدون هیچ خرید در سال</option>
            </select>
          </div>

          {/* Filter: Grade (گرید) */}
          <div className="space-y-1.5">
            <label className={`text-[11px] font-bold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              گرید مشتری:
            </label>
            <select
              value={selectedGrade}
              onChange={(e) => { setSelectedGrade(e.target.value); setPage(1); }}
              className={`w-full p-2.5 rounded-xl text-xs font-semibold border outline-none cursor-pointer transition-all ${
                isDark ? 'bg-[#151D19] border-white/10 text-slate-100 hover:border-emerald-500/50' : 'bg-slate-50 border-slate-200 text-slate-800'
              }`}
            >
              <option value="">همه گریدها</option>
              {(summary.data?.filter_options?.grades || []).map((g) => (
                <option key={g} value={g}>{g || 'بدون گرید'}</option>
              ))}
            </select>
          </div>

          {/* Filter: Sales Line (لاین فروش) */}
          <div className="space-y-1.5">
            <label className={`text-[11px] font-bold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
              لاین فروش:
            </label>
            <select
              value={selectedLine}
              onChange={(e) => { setSelectedLine(e.target.value); setPage(1); }}
              className={`w-full p-2.5 rounded-xl text-xs font-semibold border outline-none cursor-pointer transition-all ${
                isDark ? 'bg-[#151D19] border-white/10 text-slate-100 hover:border-emerald-500/50' : 'bg-slate-50 border-slate-200 text-slate-800'
              }`}
            >
              <option value="">همه لاین‌ها</option>
              {(summary.data?.filter_options?.sales_lines || []).map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Search Box */}
        <div className="mt-4 pt-4 border-t border-white/[0.06]">
          <div className="relative">
            <input
              type="text"
              placeholder="جستجوی پیشرفته بر اساس نام مشتری، کد مشتری، شماره تلفن، موبایل، مسیر یا آدرس..."
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
              className={`w-full pr-10 pl-4 py-3 rounded-2xl text-xs font-medium border outline-none transition-all ${
                isDark
                  ? 'bg-[#121A16] border-white/10 text-slate-100 placeholder-slate-500 focus:border-emerald-500/60'
                  : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:border-emerald-600'
              }`}
            />
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-200"
              >
                پاک کردن
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── 2. Top 8 Balanced Executive KPI Cards ── */}
      <Status state={summary}>{(data) => {
        const k = data.kpis || {}
        return (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3 sm:gap-3.5 w-full">
              {/* Card 1: Total Customers */}
              <div className={`rounded-2xl p-3.5 flex flex-col justify-between border transition-all ${
                isDark ? 'bg-[#0F1412] border-white/[0.06] text-slate-100 shadow-sm' : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
              }`}>
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>کل دیتابیس</span>
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                    isDark ? 'bg-slate-500/15 text-slate-300' : 'bg-slate-100 text-slate-700'
                  }`}>
                    <Users size={14} />
                  </span>
                </div>
                <div className="my-2">
                  <div className="text-lg sm:text-xl font-black font-sans tabular-nums text-slate-100">
                    {fa(k.total_customers)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">کل مشتریان ثبتی</div>
                </div>
                <div className="text-[10px] text-slate-400 pt-1.5 border-t border-white/[0.06] flex items-center justify-between">
                  <span>سهم:</span>
                  <b className="text-slate-200">۱۰۰٪ پایگاه</b>
                </div>
              </div>

              {/* Card 2: Active in DB */}
              <div className={`rounded-2xl p-3.5 flex flex-col justify-between border transition-all ${
                isDark ? 'bg-[#0F1412] border-white/[0.06] text-slate-100 shadow-sm' : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
              }`}>
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>مشتریان فعال</span>
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                    isDark ? 'bg-emerald-500/15 text-emerald-400' : 'bg-emerald-50 text-emerald-700'
                  }`}>
                    <UserCheck size={14} />
                  </span>
                </div>
                <div className="my-2">
                  <div className="text-lg sm:text-xl font-black font-sans tabular-nums text-emerald-400">
                    {fa(k.active_db)}
                  </div>
                  <div className="text-[11px] text-emerald-500/80 mt-0.5">وضعیت فعال سیستم</div>
                </div>
                <div className="text-[10px] text-emerald-400 pt-1.5 border-t border-white/[0.06] flex items-center justify-between">
                  <span>درصد فعال:</span>
                  <b className="font-sans font-bold">{k.active_pct}٪</b>
                </div>
              </div>

              {/* Card 3: Added Customers (New) */}
              <div className={`rounded-2xl p-3.5 flex flex-col justify-between border transition-all ${
                isDark ? 'bg-[#0F1412] border-white/[0.06] text-slate-100 shadow-sm' : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
              }`}>
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>اضافه شده</span>
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                    isDark ? 'bg-cyan-500/15 text-cyan-400' : 'bg-cyan-50 text-cyan-700'
                  }`}>
                    <UserPlus size={14} />
                  </span>
                </div>
                <div className="my-2">
                  <div className="text-lg sm:text-xl font-black font-sans tabular-nums text-cyan-400">
                    {fa(k.added_customers)}
                  </div>
                  <div className="text-[11px] text-cyan-500/80 mt-0.5">جذب جدید دوره/ماه</div>
                </div>
                <div className="text-[10px] text-cyan-400 pt-1.5 border-t border-white/[0.06] flex items-center justify-between">
                  <span>سهم خرید:</span>
                  <b className="font-sans font-bold">{k.added_pct}٪</b>
                </div>
              </div>

              {/* Card 4: Churned Customers */}
              <div className={`rounded-2xl p-3.5 flex flex-col justify-between border transition-all ${
                isDark ? 'bg-[#0F1412] border-white/[0.06] text-slate-100 shadow-sm' : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
              }`}>
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>غیرفعال‌شده</span>
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                    isDark ? 'bg-rose-500/15 text-rose-400' : 'bg-rose-50 text-rose-700'
                  }`}>
                    <UserMinus size={14} />
                  </span>
                </div>
                <div className="my-2">
                  <div className="text-lg sm:text-xl font-black font-sans tabular-nums text-rose-400">
                    {fa(k.churned_customers)}
                  </div>
                  <div className="text-[11px] text-rose-500/80 mt-0.5">ریزش دوره قبل</div>
                </div>
                <div className="text-[10px] text-rose-400 pt-1.5 border-t border-white/[0.06] flex items-center justify-between">
                  <span>نرخ ریزش:</span>
                  <b className="font-sans font-bold">{k.churn_pct}٪</b>
                </div>
              </div>

              {/* Card 5: Temporary Registered */}
              <div className={`rounded-2xl p-3.5 flex flex-col justify-between border transition-all ${
                isDark ? 'bg-[#0F1412] border-white/[0.06] text-slate-100 shadow-sm' : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
              }`}>
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>مشتری موقت</span>
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                    isDark ? 'bg-amber-500/15 text-amber-400' : 'bg-amber-50 text-amber-700'
                  }`}>
                    <Clock size={14} />
                  </span>
                </div>
                <div className="my-2">
                  <div className="text-lg sm:text-xl font-black font-sans tabular-nums text-amber-400">
                    {fa(k.temp_registered)}
                  </div>
                  <div className="text-[11px] text-amber-500/80 mt-0.5">وضعیت «ثبت موقت»</div>
                </div>
                <div className="text-[10px] text-amber-400 pt-1.5 border-t border-white/[0.06] flex items-center justify-between">
                  <span>سهم دیتابیس:</span>
                  <b className="font-sans font-bold">{k.temp_pct}٪</b>
                </div>
              </div>

              {/* Card 6: Under Edit Customers */}
              <div className={`rounded-2xl p-3.5 flex flex-col justify-between border transition-all ${
                isDark ? 'bg-[#0F1412] border-white/[0.06] text-slate-100 shadow-sm' : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
              }`}>
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>در حال ویرایش</span>
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                    isDark ? 'bg-purple-500/15 text-purple-400' : 'bg-purple-50 text-purple-700'
                  }`}>
                    <Edit3 size={14} />
                  </span>
                </div>
                <div className="my-2">
                  <div className="text-lg sm:text-xl font-black font-sans tabular-nums text-purple-400">
                    {fa(k.editing_db)}
                  </div>
                  <div className="text-[11px] text-purple-500/80 mt-0.5">در حال ویرایش سیستم</div>
                </div>
                <div className="text-[10px] text-purple-400 pt-1.5 border-t border-white/[0.06] flex items-center justify-between">
                  <span>سهم دیتابیس:</span>
                  <b className="font-sans font-bold">{k.editing_pct}٪</b>
                </div>
              </div>

              {/* Card 7: Inactive DB Customers */}
              <div className={`rounded-2xl p-3.5 flex flex-col justify-between border transition-all ${
                isDark ? 'bg-[#0F1412] border-white/[0.06] text-slate-100 shadow-sm' : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
              }`}>
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>غیرفعال دیتابیس</span>
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                    isDark ? 'bg-red-500/15 text-red-400' : 'bg-red-50 text-red-700'
                  }`}>
                    <UserX size={14} />
                  </span>
                </div>
                <div className="my-2">
                  <div className="text-lg sm:text-xl font-black font-sans tabular-nums text-red-400">
                    {fa(k.inactive_db)}
                  </div>
                  <div className="text-[11px] text-red-500/80 mt-0.5">وضعیت «غیرفعال»</div>
                </div>
                <div className="text-[10px] text-red-400 pt-1.5 border-t border-white/[0.06] flex items-center justify-between">
                  <span>سهم دیتابیس:</span>
                  <b className="font-sans font-bold">{k.inactive_pct}٪</b>
                </div>
              </div>

              {/* Card 8: Buying in Month / Coverage */}
              <div className={`rounded-2xl p-3.5 flex flex-col justify-between border transition-all ${
                isDark ? 'bg-[#0F1412] border-white/[0.06] text-slate-100 shadow-sm' : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
              }`}>
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>خریداران دوره</span>
                  <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                    isDark ? 'bg-teal-500/15 text-teal-400' : 'bg-teal-50 text-teal-700'
                  }`}>
                    <Store size={14} />
                  </span>
                </div>
                <div className="my-2">
                  <div className="text-lg sm:text-xl font-black font-sans tabular-nums text-teal-400">
                    {fa(k.buying_customers)}
                  </div>
                  <div className="text-[11px] text-teal-500/80 mt-0.5">پوشش {k.coverage_pct}٪</div>
                </div>
                <div className="text-[10px] text-teal-400 pt-1.5 border-t border-white/[0.06] flex items-center justify-between">
                  <span>ضریب نفوذ:</span>
                  <b className="font-sans font-bold">{k.coverage_pct}٪</b>
                </div>
              </div>
            </div>

            {/* ── 2.5. Coverage & Penetration Analytics Strip ── */}
            <div className={`rounded-3xl p-5 sm:p-6 border transition-all ${
              isDark ? 'bg-[#0F1412] border-emerald-500/15 text-slate-100 shadow-sm' : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
            }`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  <Target size={18} className="text-teal-400" />
                  <h3 className="text-sm sm:text-base font-extrabold tracking-tight">شاخص‌های تخصصی پوشش و ضریب نفوذ پایگاه مشتریان</h3>
                </div>
                <span className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  مبنای پوشش ماه: {data.target_month_label || 'آخرین ماه'} · نسبت خریداران به پایگاه فعال و کل دیتابیس
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* Coverage 1: Monthly Active Coverage */}
                <div className={`rounded-2xl p-4 border ${
                  isDark ? 'bg-white/[0.02] border-white/[0.06]' : 'bg-slate-50/70 border-slate-200/80'
                }`}>
                  <div className="flex items-center justify-between text-xs font-bold mb-2">
                    <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>درصد پوشش پایگاه فعال (ماه)</span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-sans bg-teal-500/15 text-teal-400">
                      {k.coverage_pct}٪
                    </span>
                  </div>
                  <div className="text-2xl font-black font-sans tabular-nums text-teal-400">
                    {k.coverage_pct}٪
                  </div>
                  <div className="h-2 w-full rounded-full bg-white/[0.06] overflow-hidden my-2.5">
                    <div
                      className="h-full rounded-full bg-gradient-to-l from-teal-400 to-emerald-500 transition-all duration-500"
                      style={{ width: `${Math.min(100, Math.max(0, k.coverage_pct || 0))}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>{fa(k.buying_customers)} از {fa(k.active_db)} فعال</span>
                    <span>از کل دیتابیس: <b className="font-sans text-slate-200">{k.total_db_coverage_pct}٪</b></span>
                  </div>
                </div>

                {/* Coverage 2: Cumulative Year Coverage */}
                <div className={`rounded-2xl p-4 border ${
                  isDark ? 'bg-white/[0.02] border-white/[0.06]' : 'bg-slate-50/70 border-slate-200/80'
                }`}>
                  <div className="flex items-center justify-between text-xs font-bold mb-2">
                    <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>پوشش تجمعی از ابتدای سال</span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-sans bg-emerald-500/15 text-emerald-400">
                      {k.year_coverage_pct}٪
                    </span>
                  </div>
                  <div className="text-2xl font-black font-sans tabular-nums text-emerald-400">
                    {k.year_coverage_pct}٪
                  </div>
                  <div className="h-2 w-full rounded-full bg-white/[0.06] overflow-hidden my-2.5">
                    <div
                      className="h-full rounded-full bg-gradient-to-l from-emerald-400 to-cyan-500 transition-all duration-500"
                      style={{ width: `${Math.min(100, Math.max(0, k.year_coverage_pct || 0))}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>{fa(k.total_buyers_all_time)} خریدار سال</span>
                    <span>بدون خرید سال: <b className="font-sans text-rose-400">{fa(k.never_bought)}</b></span>
                  </div>
                </div>

                {/* Coverage 3: Dormant Active (Uncovered Active Opportunity) */}
                <button
                  type="button"
                  onClick={() => { setBuyingStatus('dormant_active'); setPage(1); }}
                  className={`text-right rounded-2xl p-4 border transition-all cursor-pointer ${
                    buyingStatus === 'dormant_active'
                      ? 'border-amber-500/60 bg-amber-500/10'
                      : isDark
                        ? 'bg-white/[0.02] border-white/[0.06] hover:border-amber-500/40'
                        : 'bg-slate-50/70 border-slate-200/80 hover:border-amber-400'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-bold mb-2">
                    <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>فعالِ بدون خرید (پتانسیل پوشش)</span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-sans bg-amber-500/15 text-amber-400">
                      {k.dormant_active_pct}٪
                    </span>
                  </div>
                  <div className="text-2xl font-black font-sans tabular-nums text-amber-400">
                    {fa(k.dormant_active)}
                  </div>
                  <div className="h-2 w-full rounded-full bg-white/[0.06] overflow-hidden my-2.5">
                    <div
                      className="h-full rounded-full bg-amber-400 transition-all duration-500"
                      style={{ width: `${Math.min(100, Math.max(0, k.dormant_active_pct || 0))}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>فعالِ راکد در {data.target_month_label?.split(' ')[0] || 'ماه'}</span>
                    <span className="text-amber-400 font-bold">فیلتر در جدول ↓</span>
                  </div>
                </button>

                {/* Coverage 4: Depth per Covered Customer */}
                <div className={`rounded-2xl p-4 border ${
                  isDark ? 'bg-white/[0.02] border-white/[0.06]' : 'bg-slate-50/70 border-slate-200/80'
                }`}>
                  <div className="flex items-center justify-between text-xs font-bold mb-2">
                    <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>میانگین خرید هر مشتریِ پوشش</span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-sans bg-cyan-500/15 text-cyan-400">
                      {fa2(k.avg_invoices_per_buyer)} فاکتور
                    </span>
                  </div>
                  <div className="text-xl sm:text-2xl font-black font-sans tabular-nums text-cyan-400">
                    {rial(k.avg_sales_per_buyer)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-3 pt-2 border-t border-white/[0.06] flex items-center justify-between">
                    <span>فروش کل دوره: <b className="font-sans text-slate-200">{rial(k.month_sales_rial)}</b></span>
                    <span>فاکتورها: <b className="font-sans text-cyan-400">{fa(k.month_invoices)}</b></span>
                  </div>
                </div>
              </div>
            </div>

            {/* ── 3. Visual Analytics & Charts ── */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Chart 1: Monthly Customer Flow (Buyers, Added, Churned) */}
              <div className={`lg:col-span-2 rounded-3xl p-6 border transition-all ${
                isDark ? 'bg-[#0F1412] border-white/[0.06] text-slate-100' : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
              }`}>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-bold flex items-center gap-2">
                      <BarChart3 className="text-emerald-400" size={18} />
                      روند جریان ماهانه مشتریان (خریدار، اضافه شده، غیرفعال‌شده)
                    </h3>
                    <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      پویایی پایگاه مشتریان در ماه‌های سال مالی جاری
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-semibold">
                    <span className="flex items-center gap-1.5 text-emerald-400">
                      <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
                      خریداران ماه
                    </span>
                    <span className="flex items-center gap-1.5 text-cyan-400">
                      <span className="w-2.5 h-2.5 rounded-sm bg-cyan-400" />
                      اضافه شده (جذب)
                    </span>
                    <span className="flex items-center gap-1.5 text-rose-400">
                      <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />
                      غیرفعال‌شده (ریزش)
                    </span>
                  </div>
                </div>

                <div className="h-64 w-full" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.breakdowns?.monthly_flow || []}
                      margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#ffffff10' : '#00000010'} />
                      <XAxis dataKey="label" stroke={isDark ? '#94A3B8' : '#64748B'} fontSize={11} tickLine={false} />
                      <YAxis stroke={isDark ? '#94A3B8' : '#64748B'} fontSize={11} tickFormatter={(v) => `${(v/1000).toFixed(0)}k`} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: isDark ? '#121A16' : '#ffffff',
                          borderColor: isDark ? '#10B98130' : '#E2E8F0',
                          borderRadius: '16px',
                          color: isDark ? '#F1F5F9' : '#0F172A',
                          direction: 'rtl',
                          textAlign: 'right',
                          fontSize: '12px'
                        }}
                        formatter={(val, name) => {
                          const n = name === 'buyers' ? 'خریداران ماه' : name === 'added' ? 'مشتریان جدید (اضافه شده)' : 'غیرفعال‌شده (ریزش)'
                          return [fa(val) + ' مشتری', n]
                        }}
                      />
                      <Bar dataKey="buyers" fill="#10B981" radius={[4, 4, 0, 0]} maxBarSize={28} />
                      <Bar dataKey="added" fill="#06B6D4" radius={[4, 4, 0, 0]} maxBarSize={28} />
                      <Bar dataKey="churned" fill="#EF4444" radius={[4, 4, 0, 0]} maxBarSize={28} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Chart 2: Database Status Breakdown (Donut) */}
              <div className={`rounded-3xl p-6 border transition-all ${
                isDark ? 'bg-[#0F1412] border-white/[0.06] text-slate-100' : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
              }`}>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-bold flex items-center gap-2">
                      <PieChart className="text-cyan-400" size={18} />
                      توزیع وضعیت پایگاه داده
                    </h3>
                    <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      ترکیب وضعیت ثبتی مشتریان در Master Data
                    </p>
                  </div>
                </div>

                <div className="h-52 w-full flex items-center justify-center">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.breakdowns?.by_status || []}
                        cx="50%"
                        cy="50%"
                        innerRadius={55}
                        outerRadius={80}
                        paddingAngle={4}
                        dataKey="count"
                        nameKey="status"
                      >
                        {(data.breakdowns?.by_status || []).map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={STATUS_COLORS[entry.status] || '#64748B'} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: isDark ? '#121A16' : '#ffffff',
                          borderColor: isDark ? '#10B98130' : '#E2E8F0',
                          borderRadius: '16px',
                          color: isDark ? '#F1F5F9' : '#0F172A',
                          direction: 'rtl',
                          textAlign: 'right',
                          fontSize: '12px'
                        }}
                        formatter={(val, name, props) => [
                          `${fa(val)} مشتری (${props.payload.pct}٪)`,
                          `وضعیت: ${name}`
                        ]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                {/* Status Legend Bars */}
                <div className="grid grid-cols-2 gap-2 mt-2 pt-3 border-t border-white/[0.06]">
                  {(data.breakdowns?.by_status || []).map((s) => (
                    <div key={s.status} className="flex items-center justify-between text-xs p-1.5 rounded-xl bg-white/[0.02]">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: STATUS_COLORS[s.status] || '#64748B' }} />
                        <span className={isDark ? 'text-slate-300' : 'text-slate-700'}>{s.status}</span>
                      </div>
                      <b className="font-sans text-[11px] text-slate-400">{s.pct}٪</b>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Branch & Grade Analysis Bento */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Branch Analysis */}
              <div className={`lg:col-span-2 rounded-3xl p-6 border transition-all ${
                isDark ? 'bg-[#0F1412] border-white/[0.06] text-slate-100' : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
              }`}>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-bold flex items-center gap-2">
                      <Building2 className="text-emerald-400" size={18} />
                      پوشش و نفوذ فروش به تفکیک شعب
                    </h3>
                    <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      مقایسه تعداد کل مشتریان دیتابیس، مشتریان فعال و خریداران هر شعبه
                    </p>
                  </div>
                </div>

                <div className="h-64 w-full" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={(data.breakdowns?.by_branch || []).slice(0, 10)}
                      margin={{ top: 10, right: 10, left: -20, bottom: 25 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#ffffff10' : '#00000010'} />
                      <XAxis dataKey="branch" stroke={isDark ? '#94A3B8' : '#64748B'} fontSize={10} interval={0} angle={-25} textAnchor="end" />
                      <YAxis stroke={isDark ? '#94A3B8' : '#64748B'} fontSize={11} tickFormatter={(v) => `${(v/1000).toFixed(0)}k`} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: isDark ? '#121A16' : '#ffffff',
                          borderColor: isDark ? '#10B98130' : '#E2E8F0',
                          borderRadius: '16px',
                          color: isDark ? '#F1F5F9' : '#0F172A',
                          direction: 'rtl',
                          textAlign: 'right',
                          fontSize: '12px'
                        }}
                        formatter={(val, name) => {
                          const n = name === 'total' ? 'کل دیتابیس' : name === 'active' ? 'فعال دیتابیس' : 'خریدار'
                          return [fa(val) + ' مشتری', n]
                        }}
                      />
                      <Bar dataKey="total" fill="#475569" radius={[4, 4, 0, 0]} maxBarSize={16} />
                      <Bar dataKey="active" fill="#10B981" radius={[4, 4, 0, 0]} maxBarSize={16} />
                      <Bar dataKey="buying" fill="#06B6D4" radius={[4, 4, 0, 0]} maxBarSize={16} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Customer Grades Breakdown */}
              <div className={`rounded-3xl p-6 border transition-all ${
                isDark ? 'bg-[#0F1412] border-white/[0.06] text-slate-100' : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
              }`}>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-bold flex items-center gap-2">
                      <Award className="text-amber-400" size={18} />
                      ضریب نفوذ به تفکیک گرید
                    </h3>
                    <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      پوشش خریداران در هر رده اعتباری
                    </p>
                  </div>
                </div>

                <div className="space-y-3.5">
                  {(data.breakdowns?.by_grade || []).map((g) => {
                    const color = GRADE_COLORS[g.grade] || '#64748B'
                    return (
                      <div key={g.grade} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2 font-bold">
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} />
                            <span>گرید {g.grade}</span>
                          </div>
                          <div className="flex items-center gap-2 text-slate-400">
                            <span>{fa(g.buying)} از {fa(g.total)}</span>
                            <b className="font-sans text-slate-200">{g.coverage_pct}٪</b>
                          </div>
                        </div>
                        <div className="h-2 w-full rounded-full bg-white/[0.05] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${Math.min(100, Math.max(0, g.coverage_pct))}%`,
                              backgroundColor: color
                            }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* Coverage by Sales Line & Branch Coverage Ranking */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Branch Coverage Ranking (%) */}
              <div className={`rounded-3xl p-6 border transition-all ${
                isDark ? 'bg-[#0F1412] border-white/[0.06] text-slate-100' : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
              }`}>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-bold flex items-center gap-2">
                      <Percent className="text-teal-400" size={18} />
                      رتبه‌بندی درصد پوشش مشتریان در شعب
                    </h3>
                    <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      نسبت مشتریان خریدار دوره به مشتریان فعالِ ثبت‌شده در هر شعبه
                    </p>
                  </div>
                </div>
                <div className="space-y-3">
                  {[...(data.breakdowns?.by_branch || [])]
                    .sort((a, b) => (b.coverage_pct || 0) - (a.coverage_pct || 0))
                    .slice(0, 10)
                    .map((b) => (
                      <div key={b.branch} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold">{b.branch}</span>
                          <div className="flex items-center gap-2 text-slate-400">
                            <span>{fa(b.buying)} از {fa(b.active)} فعال</span>
                            <b className="font-sans text-teal-400">{b.coverage_pct}٪</b>
                          </div>
                        </div>
                        <div className="h-2 w-full rounded-full bg-white/[0.05] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-l from-teal-400 to-emerald-500 transition-all duration-500"
                            style={{ width: `${Math.min(100, Math.max(0, b.coverage_pct || 0))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                </div>
              </div>

              {/* Sales Line Coverage Breakdown */}
              <div className={`rounded-3xl p-6 border transition-all ${
                isDark ? 'bg-[#0F1412] border-white/[0.06] text-slate-100' : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
              }`}>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-bold flex items-center gap-2">
                      <Layers className="text-cyan-400" size={18} />
                      پوشش مشتریان به تفکیک لاین فروش
                    </h3>
                    <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      ضریب نفوذ و پوشش خریداران در هر لاین فروش
                    </p>
                  </div>
                </div>
                <div className="space-y-3">
                  {(data.breakdowns?.by_sales_line || []).map((l) => (
                    <div key={l.line} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold truncate max-w-[200px]">{l.line}</span>
                        <div className="flex items-center gap-2 text-slate-400">
                          <span>{fa(l.buying)} از {fa(l.total)}</span>
                          <b className="font-sans text-cyan-400">{l.coverage_pct}٪</b>
                        </div>
                      </div>
                      <div className="h-2 w-full rounded-full bg-white/[0.05] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-l from-cyan-400 to-blue-500 transition-all duration-500"
                          style={{ width: `${Math.min(100, Math.max(0, l.coverage_pct || 0))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )
      }}</Status>

      {/* ── 5. Detailed Searchable & Sortable Table ── */}
      <div className={`rounded-3xl border overflow-hidden transition-all ${
        isDark ? 'bg-[#0F1412] border-white/[0.06] text-slate-100 shadow-sm' : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
      }`}>
        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.06]">
          <div>
            <h2 className="text-base font-extrabold tracking-tight flex items-center gap-2">
              <span>فهرست جامع مشتریان</span>
              <span className={`text-xs px-2.5 py-0.5 rounded-full font-sans font-bold border ${
                isDark ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}>
                {fa(list.data?.total_count || 0)} مورد یافته‌شده
              </span>
            </h2>
            <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              صفحه {fa(list.data?.page || 1)} از {fa(list.data?.total_pages || 1)} (نمایش ۴۰ ردیف در هر صفحه)
            </p>
          </div>

          {/* Quick Pagination Top Controls */}
          {list.data?.total_pages > 1 && (
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                disabled={page <= 1}
                onClick={() => setPage(p => Math.max(1, p - 1))}
                className={`p-2 rounded-xl border text-xs font-bold transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                  isDark ? 'bg-white/[0.03] border-white/10 text-slate-200 hover:bg-white/[0.08]' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <ChevronRight size={16} />
              </button>
              <span className="text-xs font-sans font-bold px-2">{fa(page)} / {fa(list.data.total_pages)}</span>
              <button
                disabled={page >= list.data?.total_pages}
                onClick={() => setPage(p => p + 1)}
                className={`p-2 rounded-xl border text-xs font-bold transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                  isDark ? 'bg-white/[0.03] border-white/10 text-slate-200 hover:bg-white/[0.08]' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <ChevronLeft size={16} />
              </button>
            </div>
          )}
        </div>

        {/* Table Body */}
        <Status state={list}>{(data) => {
          const items = data.items || []
          if (!items.length) {
            return (
              <div className="p-12 text-center text-slate-400 text-sm">
                موردی مطابق با فیلترهای انتخابی یافت نشد.
              </div>
            )
          }

          return (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead>
                  <tr className={`border-b text-[11px] font-bold ${
                    isDark ? 'bg-white/[0.02] border-white/[0.06] text-slate-400' : 'bg-slate-50/80 border-slate-100 text-slate-600'
                  }`}>
                    <th className="py-3.5 px-4 cursor-pointer hover:text-emerald-400" onClick={() => handleSort('code')}>
                      <div className="flex items-center gap-1">
                        <span>کد مشتری</span>
                        <ArrowUpDown size={11} />
                      </div>
                    </th>
                    <th className="py-3.5 px-4 cursor-pointer hover:text-emerald-400" onClick={() => handleSort('name')}>
                      <div className="flex items-center gap-1">
                        <span>نام مشتری</span>
                        <ArrowUpDown size={11} />
                      </div>
                    </th>
                    <th className="py-3.5 px-4 cursor-pointer hover:text-emerald-400" onClick={() => handleSort('status')}>
                      <div className="flex items-center gap-1">
                        <span>وضعیت دیتابیس</span>
                        <ArrowUpDown size={11} />
                      </div>
                    </th>
                    <th className="py-3.5 px-4 cursor-pointer hover:text-emerald-400" onClick={() => handleSort('branch')}>
                      <div className="flex items-center gap-1">
                        <span>مرکز فروش (شعبه)</span>
                        <ArrowUpDown size={11} />
                      </div>
                    </th>
                    <th className="py-3.5 px-4">لاین فروش</th>
                    <th className="py-3.5 px-4 cursor-pointer hover:text-emerald-400" onClick={() => handleSort('grade')}>
                      <div className="flex items-center gap-1">
                        <span>گرید</span>
                        <ArrowUpDown size={11} />
                      </div>
                    </th>
                    <th className="py-3.5 px-4">صنف</th>
                    <th className="py-3.5 px-4">تماس</th>
                    <th className="py-3.5 px-4 text-left cursor-pointer hover:text-emerald-400" onClick={() => handleSort('sales')}>
                      <div className="flex items-center justify-end gap-1">
                        <span>فروش ماه جاری</span>
                        <ArrowUpDown size={11} />
                      </div>
                    </th>
                    <th className="py-3.5 px-4 text-center">وضعیت خرید</th>
                    <th className="py-3.5 px-4 text-center">اقدام</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {items.map((row) => {
                    const statusColor = STATUS_COLORS[row.status] || '#64748B'
                    const gradeColor = GRADE_COLORS[row.grade] || '#64748B'

                    return (
                      <tr
                        key={row.customer_code}
                        className={`transition-colors ${
                          isDark ? 'hover:bg-white/[0.02]' : 'hover:bg-slate-50/80'
                        }`}
                      >
                        {/* Code */}
                        <td className="py-3.5 px-4 font-sans font-bold text-slate-300">
                          {row.customer_code}
                        </td>

                        {/* Name & Route */}
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-100">{row.customer_name}</div>
                          <div className={`text-[10px] mt-0.5 line-clamp-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            {row.route_no ? `مسیر: ${row.route_no}` : '—'}
                          </div>
                        </td>

                        {/* Status Badge */}
                        <td className="py-3.5 px-4">
                          <span
                            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border"
                            style={{
                              backgroundColor: `${statusColor}15`,
                              borderColor: `${statusColor}30`,
                              color: statusColor
                            }}
                          >
                            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: statusColor }} />
                            {row.status || 'نامشخص'}
                          </span>
                        </td>

                        {/* Branch */}
                        <td className="py-3.5 px-4 font-medium text-slate-300">
                          {row.branch || '—'}
                        </td>

                        {/* Line */}
                        <td className="py-3.5 px-4 text-[11px] text-slate-400">
                          {row.sales_line || '—'}
                        </td>

                        {/* Grade */}
                        <td className="py-3.5 px-4">
                          {row.grade ? (
                            <span
                              className="font-sans font-extrabold px-2 py-0.5 rounded text-[10px] border"
                              style={{
                                backgroundColor: `${gradeColor}15`,
                                borderColor: `${gradeColor}30`,
                                color: gradeColor
                              }}
                            >
                              {row.grade}
                            </span>
                          ) : (
                            <span className="text-slate-500 text-[10px]">—</span>
                          )}
                        </td>

                        {/* Guild */}
                        <td className="py-3.5 px-4 text-slate-400 text-[11px]">
                          {row.guild || '—'}
                        </td>

                        {/* Route (PII excluded per ADR-02) */}
                        <td className="py-3.5 px-4 text-slate-400 font-sans text-[11px]">
                          {row.route_no ? `مسیر ${row.route_no}` : '—'}
                        </td>

                        {/* Month Sales */}
                        <td className="py-3.5 px-4 text-left font-sans tabular-nums font-bold">
                          {row.month_sales_rial > 0 ? (
                            <span className="text-emerald-400">{rial(row.month_sales_rial)}</span>
                          ) : (
                            <span className="text-slate-500">—</span>
                          )}
                        </td>

                        {/* Purchase Status Tag */}
                        <td className="py-3.5 px-4 text-center">
                          {row.is_added ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/15 border border-cyan-500/30 text-cyan-400">
                              اضافه شده جدید
                            </span>
                          ) : row.is_churned ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 border border-rose-500/30 text-rose-400">
                              غیرفعال‌شده (ریزش)
                            </span>
                          ) : row.bought_in_month ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
                              خریدار فعال
                            </span>
                          ) : row.status === 'فعال' ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 border border-amber-500/20 text-amber-400">
                              فعال بدون خرید (راکد)
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-500/10 border border-slate-500/20 text-slate-400">
                              بدون خرید
                            </span>
                          )}
                        </td>

                        {/* Action: Profile Button */}
                        <td className="py-3.5 px-4 text-center">
                          {openCustomer && (
                            <button
                              onClick={() => openCustomer(row.customer_code)}
                              className={`p-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                                isDark
                                  ? 'bg-white/[0.04] border-white/10 text-emerald-400 hover:bg-emerald-500/15 hover:border-emerald-500/30'
                                  : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                              }`}
                              title="مشاهده پروفایل مشتری"
                            >
                              <ExternalLink size={13} />
                            </button>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )
        }}</Status>

        {/* ── 6. Bottom Pagination Bar ── */}
        {list.data?.total_pages > 1 && (
          <div className="p-4 sm:p-5 border-t border-white/[0.06] flex items-center justify-between text-xs">
            <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>
              نمایش ردیف {fa((page - 1) * 40 + 1)} تا {fa(Math.min(page * 40, list.data.total_count))} از مجموع {fa(list.data.total_count)} مشتری
            </span>

            <div className="flex items-center gap-1.5">
              <button
                disabled={page <= 1}
                onClick={() => setPage(1)}
                className={`px-3 py-1.5 rounded-xl border font-bold transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                  isDark ? 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.08]' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                اولین
              </button>
              <button
                disabled={page <= 1}
                onClick={() => setPage(p => Math.max(1, p - 1))}
                className={`px-3 py-1.5 rounded-xl border font-bold transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                  isDark ? 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.08]' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                قبلی
              </button>
              <span className="font-sans font-bold px-3 text-slate-200">{fa(page)} / {fa(list.data.total_pages)}</span>
              <button
                disabled={page >= list.data.total_pages}
                onClick={() => setPage(p => p + 1)}
                className={`px-3 py-1.5 rounded-xl border font-bold transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                  isDark ? 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.08]' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                بعدی
              </button>
              <button
                disabled={page >= list.data.total_pages}
                onClick={() => setPage(list.data.total_pages)}
                className={`px-3 py-1.5 rounded-xl border font-bold transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                  isDark ? 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.08]' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                آخرین
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
