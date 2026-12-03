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
import CustomerStatusTable from './customer_status/CustomerStatusTable'

const STATUS_COLORS = {
  'فعال': '#30D158',
  'غیرفعال': '#FF453A',
  'غيرفعال': '#FF453A',
  'ثبت موقت': '#0A84FF',
  'درحال ویرایش': '#BF5AF2',
  'نامشخص': '#64748B'
}

const GRADE_COLORS = {
  'VIP': '#FF9F0A',
  'A': '#30D158',
  'B': '#0A84FF',
  'C': '#BF5AF2',
  'D': '#64748B',
  'بدون گرید': '#475569'
}

export default function CustomerStatusPage({ p, month: propMonth, setMonth: setPropMonth, openCustomer }) {
  const { isDark } = useAppearance()

  // State Filters
  const [selectedMonth, setSelectedMonth] = useState(propMonth || '')
  const [selectedBranch, setSelectedBranch] = useState(p.branch || '')
  const [selectedOffice, setSelectedOffice] = useState(p.office || '')
  const [selectedRegion, setSelectedRegion] = useState(p.region || '')
  const [selectedState, setSelectedState] = useState(p.state || '')
  const [selectedCity, setSelectedCity] = useState(p.city || '')
  const [selectedStatus, setSelectedStatus] = useState('')
  const [selectedGrade, setSelectedGrade] = useState(p.grade || '')
  const [selectedLine, setSelectedLine] = useState(p.sales_line || '')
  const [buyingStatus, setBuyingStatus] = useState('') // '' | 'bought' | 'added' | 'churned' | 'dormant_active' | 'never_bought'
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(1)
  const [sortBy, setSortBy] = useState('sales')
  const [sortDir, setSortDir] = useState('desc')

  // Sync with global header filters (month, branch, office, region, state, city, grade, sales_line)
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
    setSelectedOffice(p.office || '')
    setPage(1)
  }, [p.office])

  useEffect(() => {
    setSelectedRegion(p.region || '')
    setPage(1)
  }, [p.region])

  useEffect(() => {
    setSelectedState(p.state || '')
    setPage(1)
  }, [p.state])

  useEffect(() => {
    setSelectedCity(p.city || '')
    setPage(1)
  }, [p.city])

  useEffect(() => {
    setSelectedGrade(p.grade || '')
    setPage(1)
  }, [p.grade])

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
    if (selectedOffice) q.office = selectedOffice
    if (selectedRegion) q.region = selectedRegion
    if (selectedState) q.state = selectedState
    if (selectedCity) q.city = selectedCity
    if (selectedStatus) q.status = selectedStatus
    if (selectedGrade) q.grade = selectedGrade
    if (selectedLine) q.sales_line = selectedLine
    if (buyingStatus) q.buying_status = buyingStatus
    return q
  }, [p.core, selectedMonth, selectedBranch, selectedOffice, selectedRegion, selectedState, selectedCity, selectedStatus, selectedGrade, selectedLine, buyingStatus])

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
    setSelectedOffice('')
    setSelectedRegion('')
    setSelectedState('')
    setSelectedCity('')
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

  const optionCls = isDark ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-900'
  const posText = isDark ? 'text-[#30D158]' : 'text-[#16A34A]'
  const posBg = isDark ? 'bg-[#30D158]/15 text-[#30D158]' : 'bg-[#16A34A]/12 text-[#16A34A]'
  const trackBg = isDark ? 'bg-white/[0.08]' : 'bg-slate-200/70'

  return (
    <div className="w-full max-w-[1600px] mx-auto space-y-6" dir="rtl">
      {/* ── 1. Advanced Interactive Filter Toolbar ── */}
      <div className="glass-surface rounded-3xl p-6 transition-all">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-2">
            <Filter size={18} className="text-[#0A84FF]" />
            <h2 className="text-base font-extrabold tracking-tight text-[var(--text-primary)]">فیلترهای پیشرفته پایگاه داده مشتریان</h2>
          </div>
          {(selectedMonth || selectedBranch || selectedOffice || selectedRegion || selectedState || selectedCity || selectedStatus || selectedGrade || selectedLine || buyingStatus || searchQuery) && (
            <button
              onClick={handleResetFilters}
              className="flex items-center gap-1.5 text-xs font-bold text-[#FF453A] hover:opacity-80 transition-opacity cursor-pointer self-start md:self-auto"
            >
              <RotateCcw size={14} />
              <span>بازنشانی تمام فیلترها</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Filter: Status (وضعیت سیستم) */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-[var(--text-secondary)]">
              وضعیت در سیستم:
            </label>
            <select
              value={selectedStatus}
              onChange={(e) => { setSelectedStatus(e.target.value); setPage(1); }}
              className="glass-input w-full p-2.5 rounded-xl text-xs font-semibold outline-none cursor-pointer"
            >
              <option className={optionCls} value="">همه وضعیت‌ها</option>
              <option className={optionCls} value="فعال">فعال</option>
              <option className={optionCls} value="ثبت موقت">ثبت موقت</option>
              <option className={optionCls} value="غیرفعال">غیرفعال</option>
              <option className={optionCls} value="درحال ویرایش">درحال ویرایش</option>
            </select>
          </div>

          {/* Filter: Buying Status (وضعیت خرید در ماه) */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-[var(--text-secondary)]">
              وضعیت خرید در دوره:
            </label>
            <select
              value={buyingStatus}
              onChange={(e) => { setBuyingStatus(e.target.value); setPage(1); }}
              className="glass-input w-full p-2.5 rounded-xl text-xs font-semibold outline-none cursor-pointer"
            >
              <option className={optionCls} value="">همه مشتریان</option>
              <option className={optionCls} value="bought">خریدار در ماه</option>
              <option className={optionCls} value="added">مشتری اضافه شده (جذب جدید)</option>
              <option className={optionCls} value="churned">غیرفعال‌شده (ریزش در ماه)</option>
              <option className={optionCls} value="dormant_active">فعال بدون خرید (راکد)</option>
              <option className={optionCls} value="never_bought">بدون هیچ خرید در سال</option>
            </select>
          </div>

          {/* Filter: Grade (گرید) */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-[var(--text-secondary)]">
              گرید مشتری:
            </label>
            <select
              value={selectedGrade}
              onChange={(e) => { setSelectedGrade(e.target.value); setPage(1); }}
              className="glass-input w-full p-2.5 rounded-xl text-xs font-semibold outline-none cursor-pointer"
            >
              <option className={optionCls} value="">همه گریدها</option>
              {(summary.data?.filter_options?.grades || []).map((g) => (
                <option className={optionCls} key={g} value={g}>{g || 'بدون گرید'}</option>
              ))}
            </select>
          </div>

          {/* Filter: Sales Line (لاین فروش) */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-[var(--text-secondary)]">
              لاین فروش:
            </label>
            <select
              value={selectedLine}
              onChange={(e) => { setSelectedLine(e.target.value); setPage(1); }}
              className="glass-input w-full p-2.5 rounded-xl text-xs font-semibold outline-none cursor-pointer"
            >
              <option className={optionCls} value="">همه لاین‌ها</option>
              {(summary.data?.filter_options?.sales_lines || []).map((l) => (
                <option className={optionCls} key={l} value={l}>{l}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Search Box */}
        <div className="mt-4 pt-4 border-t border-[var(--glass-divider)]">
          <div className="relative">
            <input
              type="text"
              placeholder="جستجوی پیشرفته بر اساس نام مشتری، کد مشتری، شماره تلفن، موبایل، مسیر یا آدرس..."
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
              className="glass-input w-full pr-10 pl-4 py-3 rounded-2xl text-xs font-medium placeholder:text-[var(--text-muted)]"
            />
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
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
              <div className="glass-surface rounded-3xl p-4 flex flex-col justify-between transition-all">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-[var(--text-secondary)]">کل دیتابیس</span>
                  <span className="glass-inset w-7 h-7 rounded-xl flex items-center justify-center text-[var(--text-secondary)]">
                    <Users size={14} />
                  </span>
                </div>
                <div className="my-2">
                  <div className="text-lg sm:text-xl font-black font-sans tabular-nums text-[var(--text-primary)]">
                    {fa(k.total_customers)}
                  </div>
                  <div className="text-[11px] mt-0.5 text-[var(--text-muted)]">کل مشتریان ثبتی</div>
                </div>
                <div className="text-[10px] pt-1.5 border-t border-[var(--glass-divider)] flex items-center justify-between text-[var(--text-secondary)]">
                  <span>سهم:</span>
                  <b className="text-[var(--text-primary)] tabular-nums">۱۰۰٪ پایگاه</b>
                </div>
              </div>

              {/* Card 2: Active in DB */}
              <div className="glass-surface rounded-3xl p-4 flex flex-col justify-between transition-all">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-[var(--text-secondary)]">مشتریان فعال</span>
                  <span className={`w-7 h-7 rounded-xl flex items-center justify-center ${posBg}`}>
                    <UserCheck size={14} />
                  </span>
                </div>
                <div className="my-2">
                  <div className={`text-lg sm:text-xl font-black font-sans tabular-nums ${posText}`}>
                    {fa(k.active_db)}
                  </div>
                  <div className={`text-[11px] mt-0.5 opacity-80 ${posText}`}>وضعیت فعال سیستم</div>
                </div>
                <div className={`text-[10px] pt-1.5 border-t border-[var(--glass-divider)] flex items-center justify-between ${posText}`}>
                  <span>درصد فعال:</span>
                  <b className="font-sans font-bold tabular-nums">{k.active_pct}٪</b>
                </div>
              </div>

              {/* Card 3: Added Customers (New) */}
              <div className="glass-surface rounded-3xl p-4 flex flex-col justify-between transition-all">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-[var(--text-secondary)]">اضافه شده</span>
                  <span className="w-7 h-7 rounded-xl flex items-center justify-center bg-[#0A84FF]/15 text-[#0A84FF]">
                    <UserPlus size={14} />
                  </span>
                </div>
                <div className="my-2">
                  <div className="text-lg sm:text-xl font-black font-sans tabular-nums text-[#0A84FF]">
                    {fa(k.added_customers)}
                  </div>
                  <div className="text-[11px] text-[#0A84FF]/80 mt-0.5">جذب جدید دوره/ماه</div>
                </div>
                <div className="text-[10px] text-[#0A84FF] pt-1.5 border-t border-[var(--glass-divider)] flex items-center justify-between">
                  <span>سهم خرید:</span>
                  <b className="font-sans font-bold tabular-nums">{k.added_pct}٪</b>
                </div>
              </div>

              {/* Card 4: Churned Customers */}
              <div className="glass-surface rounded-3xl p-4 flex flex-col justify-between transition-all">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-[var(--text-secondary)]">غیرفعال‌شده</span>
                  <span className="w-7 h-7 rounded-xl flex items-center justify-center bg-[#FF453A]/15 text-[#FF453A]">
                    <UserMinus size={14} />
                  </span>
                </div>
                <div className="my-2">
                  <div className="text-lg sm:text-xl font-black font-sans tabular-nums text-[#FF453A]">
                    {fa(k.churned_customers)}
                  </div>
                  <div className="text-[11px] text-[#FF453A]/80 mt-0.5">ریزش دوره قبل</div>
                </div>
                <div className="text-[10px] text-[#FF453A] pt-1.5 border-t border-[var(--glass-divider)] flex items-center justify-between">
                  <span>نرخ ریزش:</span>
                  <b className="font-sans font-bold tabular-nums">{k.churn_pct}٪</b>
                </div>
              </div>

              {/* Card 5: Temporary Registered */}
              <div className="glass-surface rounded-3xl p-4 flex flex-col justify-between transition-all">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-[var(--text-secondary)]">مشتری موقت</span>
                  <span className="w-7 h-7 rounded-xl flex items-center justify-center bg-[#FF9F0A]/15 text-[#FF9F0A]">
                    <Clock size={14} />
                  </span>
                </div>
                <div className="my-2">
                  <div className="text-lg sm:text-xl font-black font-sans tabular-nums text-[#FF9F0A]">
                    {fa(k.temp_registered)}
                  </div>
                  <div className="text-[11px] text-[#FF9F0A]/80 mt-0.5">وضعیت «ثبت موقت»</div>
                </div>
                <div className="text-[10px] text-[#FF9F0A] pt-1.5 border-t border-[var(--glass-divider)] flex items-center justify-between">
                  <span>سهم دیتابیس:</span>
                  <b className="font-sans font-bold tabular-nums">{k.temp_pct}٪</b>
                </div>
              </div>

              {/* Card 6: Under Edit Customers */}
              <div className="glass-surface rounded-3xl p-4 flex flex-col justify-between transition-all">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-[var(--text-secondary)]">در حال ویرایش</span>
                  <span className="w-7 h-7 rounded-xl flex items-center justify-center bg-[#BF5AF2]/15 text-[#BF5AF2]">
                    <Edit3 size={14} />
                  </span>
                </div>
                <div className="my-2">
                  <div className="text-lg sm:text-xl font-black font-sans tabular-nums text-[#BF5AF2]">
                    {fa(k.editing_db)}
                  </div>
                  <div className="text-[11px] text-[#BF5AF2]/80 mt-0.5">در حال ویرایش سیستم</div>
                </div>
                <div className="text-[10px] text-[#BF5AF2] pt-1.5 border-t border-[var(--glass-divider)] flex items-center justify-between">
                  <span>سهم دیتابیس:</span>
                  <b className="font-sans font-bold tabular-nums">{k.editing_pct}٪</b>
                </div>
              </div>

              {/* Card 7: Inactive DB Customers */}
              <div className="glass-surface rounded-3xl p-4 flex flex-col justify-between transition-all">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-[var(--text-secondary)]">غیرفعال دیتابیس</span>
                  <span className="w-7 h-7 rounded-xl flex items-center justify-center bg-[#FF453A]/15 text-[#FF453A]">
                    <UserX size={14} />
                  </span>
                </div>
                <div className="my-2">
                  <div className="text-lg sm:text-xl font-black font-sans tabular-nums text-[#FF453A]">
                    {fa(k.inactive_db)}
                  </div>
                  <div className="text-[11px] text-[#FF453A]/80 mt-0.5">وضعیت «غیرفعال»</div>
                </div>
                <div className="text-[10px] text-[#FF453A] pt-1.5 border-t border-[var(--glass-divider)] flex items-center justify-between">
                  <span>سهم دیتابیس:</span>
                  <b className="font-sans font-bold tabular-nums">{k.inactive_pct}٪</b>
                </div>
              </div>

              {/* Card 8: Buying in Month / Coverage */}
              <div className="glass-surface rounded-3xl p-4 flex flex-col justify-between transition-all">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-[var(--text-secondary)]">خریداران دوره</span>
                  <span className="w-7 h-7 rounded-xl flex items-center justify-center bg-[#0A84FF]/15 text-[#0A84FF]">
                    <Store size={14} />
                  </span>
                </div>
                <div className="my-2">
                  <div className="text-lg sm:text-xl font-black font-sans tabular-nums text-[#0A84FF]">
                    {fa(k.buying_customers)}
                  </div>
                  <div className="text-[11px] text-[#0A84FF]/80 mt-0.5 tabular-nums">پوشش {k.coverage_pct}٪</div>
                </div>
                <div className="text-[10px] text-[#0A84FF] pt-1.5 border-t border-[var(--glass-divider)] flex items-center justify-between">
                  <span>ضریب نفوذ:</span>
                  <b className="font-sans font-bold tabular-nums">{k.coverage_pct}٪</b>
                </div>
              </div>
            </div>

            {/* ── 2.5. Coverage & Penetration Analytics Strip ── */}
            <div className="glass-surface rounded-3xl p-5 sm:p-6 transition-all">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  <Target size={18} className="text-[#0A84FF]" />
                  <h3 className="text-sm sm:text-base font-extrabold tracking-tight text-[var(--text-primary)]">شاخص‌های تخصصی پوشش و ضریب نفوذ پایگاه مشتریان</h3>
                </div>
                <span className="text-xs text-[var(--text-secondary)]">
                  مبنای پوشش ماه: {data.target_month_label || 'آخرین ماه'} · نسبت خریداران به پایگاه فعال و کل دیتابیس
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* Coverage 1: Monthly Active Coverage */}
                <div className="glass-inset rounded-2xl p-4">
                  <div className="flex items-center justify-between text-xs font-bold mb-2">
                    <span className="text-[var(--text-primary)]">درصد پوشش پایگاه فعال (ماه)</span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-sans tabular-nums bg-[#0A84FF]/15 text-[#0A84FF]">
                      {k.coverage_pct}٪
                    </span>
                  </div>
                  <div className="text-2xl font-black font-sans tabular-nums text-[#0A84FF]">
                    {k.coverage_pct}٪
                  </div>
                  <div className={`h-2 w-full rounded-full overflow-hidden my-2.5 ${trackBg}`}>
                    <div
                      className="h-full rounded-full bg-gradient-to-l from-[#0A84FF] to-[#30D158] transition-all duration-500"
                      style={{ width: `${Math.min(100, Math.max(0, k.coverage_pct || 0))}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] tabular-nums">
                    <span>{fa(k.buying_customers)} از {fa(k.active_db)} فعال</span>
                    <span>از کل دیتابیس: <b className="font-sans text-[var(--text-primary)]">{k.total_db_coverage_pct}٪</b></span>
                  </div>
                </div>

                {/* Coverage 2: Cumulative Year Coverage */}
                <div className="glass-inset rounded-2xl p-4">
                  <div className="flex items-center justify-between text-xs font-bold mb-2">
                    <span className="text-[var(--text-primary)]">پوشش تجمعی از ابتدای سال</span>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-sans tabular-nums ${posBg}`}>
                      {k.year_coverage_pct}٪
                    </span>
                  </div>
                  <div className={`text-2xl font-black font-sans tabular-nums ${posText}`}>
                    {k.year_coverage_pct}٪
                  </div>
                  <div className={`h-2 w-full rounded-full overflow-hidden my-2.5 ${trackBg}`}>
                    <div
                      className="h-full rounded-full bg-gradient-to-l from-[#30D158] to-[#0A84FF] transition-all duration-500"
                      style={{ width: `${Math.min(100, Math.max(0, k.year_coverage_pct || 0))}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] tabular-nums">
                    <span>{fa(k.total_buyers_all_time)} خریدار سال</span>
                    <span>بدون خرید سال: <b className="font-sans text-[#FF453A]">{fa(k.never_bought)}</b></span>
                  </div>
                </div>

                {/* Coverage 3: Dormant Active (Uncovered Active Opportunity) */}
                <button
                  type="button"
                  onClick={() => { setBuyingStatus('dormant_active'); setPage(1); }}
                  className={`text-right rounded-2xl p-4 transition-all cursor-pointer ${
                    buyingStatus === 'dormant_active'
                      ? 'glass-elevated border-[#FF9F0A]/60 bg-[#FF9F0A]/10'
                      : 'glass-inset hover:border-[#FF9F0A]/40'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-bold mb-2">
                    <span className="text-[var(--text-primary)]">فعالِ بدون خرید (پتانسیل پوشش)</span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-sans tabular-nums bg-[#FF9F0A]/15 text-[#FF9F0A]">
                      {k.dormant_active_pct}٪
                    </span>
                  </div>
                  <div className="text-2xl font-black font-sans tabular-nums text-[#FF9F0A]">
                    {fa(k.dormant_active)}
                  </div>
                  <div className={`h-2 w-full rounded-full overflow-hidden my-2.5 ${trackBg}`}>
                    <div
                      className="h-full rounded-full bg-[#FF9F0A] transition-all duration-500"
                      style={{ width: `${Math.min(100, Math.max(0, k.dormant_active_pct || 0))}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                    <span>فعالِ راکد در {data.target_month_label?.split(' ')[0] || 'ماه'}</span>
                    <span className="text-[#FF9F0A] font-bold">فیلتر در جدول ↓</span>
                  </div>
                </button>

                {/* Coverage 4: Depth per Covered Customer */}
                <div className="glass-inset rounded-2xl p-4">
                  <div className="flex items-center justify-between text-xs font-bold mb-2">
                    <span className="text-[var(--text-primary)]">میانگین خرید هر مشتریِ پوشش</span>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-sans tabular-nums bg-[#0A84FF]/15 text-[#0A84FF]">
                      {fa2(k.avg_invoices_per_buyer)} فاکتور
                    </span>
                  </div>
                  <div className="text-xl sm:text-2xl font-black font-sans tabular-nums text-[#0A84FF]">
                    {rial(k.avg_sales_per_buyer)}
                  </div>
                  <div className="text-[11px] mt-3 pt-2 border-t border-[var(--glass-divider)] flex items-center justify-between text-[var(--text-secondary)] tabular-nums">
                    <span>فروش کل دوره: <b className="font-sans text-[var(--text-primary)]">{rial(k.month_sales_rial)}</b></span>
                    <span>فاکتورها: <b className="font-sans text-[#0A84FF]">{fa(k.month_invoices)}</b></span>
                  </div>
                </div>
              </div>
            </div>

            {/* ── 3. Visual Analytics & Charts ── */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Chart 1: Monthly Customer Flow (Buyers, Added, Churned) */}
              <div className="lg:col-span-2 glass-surface rounded-3xl p-6 transition-all">
                <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
                  <div>
                    <h3 className="text-sm font-bold flex items-center gap-2 text-[var(--text-primary)]">
                      <BarChart3 className={posText} size={18} />
                      روند جریان ماهانه مشتریان (خریدار، اضافه شده، غیرفعال‌شده)
                    </h3>
                    <p className="text-xs mt-0.5 text-[var(--text-secondary)]">
                      پویایی پایگاه مشتریان در ماه‌های سال مالی جاری
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-semibold">
                    <span className={`flex items-center gap-1.5 ${posText}`}>
                      <span className="w-2.5 h-2.5 rounded-sm bg-[#30D158]" />
                      خریداران ماه
                    </span>
                    <span className="flex items-center gap-1.5 text-[#0A84FF]">
                      <span className="w-2.5 h-2.5 rounded-sm bg-[#0A84FF]" />
                      اضافه شده (جذب)
                    </span>
                    <span className="flex items-center gap-1.5 text-[#FF453A]">
                      <span className="w-2.5 h-2.5 rounded-sm bg-[#FF453A]" />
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
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.12)" />
                      <XAxis dataKey="label" reversed stroke={isDark ? '#94A3B8' : '#64748B'} fontSize={11} tickLine={false} />
                      <YAxis orientation="right" stroke={isDark ? '#94A3B8' : '#64748B'} fontSize={11} width={48} tickFormatter={(v) => `${(v/1000).toFixed(0)}k`} />
                      <Tooltip
                        cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(10, 132, 255, 0.06)' }}
                        content={({ active, payload, label }) => {
                          if (!active || !payload?.length) return null
                          return (
                            <div className="glass-tooltip rounded-2xl p-3.5 text-right min-w-[180px]" dir="rtl">
                              <div className="text-xs font-bold pb-1.5 mb-1.5 border-b border-[var(--glass-divider)] text-[var(--text-primary)]">{label}</div>
                              <div className="space-y-1">
                                {payload.map((entry) => {
                                  const n = entry.name === 'buyers' ? 'خریداران ماه' : entry.name === 'added' ? 'مشتریان جدید (اضافه شده)' : 'غیرفعال‌شده (ریزش)'
                                  return (
                                    <div key={entry.name} className="flex items-center justify-between gap-3 text-xs">
                                      <span className="text-[var(--text-secondary)]">{n}:</span>
                                      <span className="font-bold tabular-nums text-[var(--text-primary)]">{fa(entry.value)} مشتری</span>
                                    </div>
                                  )
                                })}
                              </div>
                            </div>
                          )
                        }}
                      />
                      <Bar dataKey="buyers" fill="#30D158" radius={[4, 4, 0, 0]} maxBarSize={28} />
                      <Bar dataKey="added" fill="#0A84FF" radius={[4, 4, 0, 0]} maxBarSize={28} />
                      <Bar dataKey="churned" fill="#FF453A" radius={[4, 4, 0, 0]} maxBarSize={28} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Chart 2: Database Status Breakdown (Donut) */}
              <div className="glass-surface rounded-3xl p-6 transition-all">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-bold flex items-center gap-2 text-[var(--text-primary)]">
                      <BarChart3 className="text-[#0A84FF]" size={18} />
                      توزیع وضعیت پایگاه داده
                    </h3>
                    <p className="text-xs mt-0.5 text-[var(--text-secondary)]">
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
                          background: isDark ? 'rgba(22, 27, 38, 0.88)' : 'rgba(255, 255, 255, 0.92)',
                          backdropFilter: 'blur(20px)',
                          border: isDark ? '1px solid rgba(255,255,255,0.12)' : '1px solid rgba(15,23,42,0.08)',
                          borderRadius: '16px',
                          color: isDark ? '#F8FAFC' : '#0F172A',
                          direction: 'rtl',
                          textAlign: 'right',
                          fontSize: '12px'
                        }}
                        itemStyle={{ color: isDark ? '#F8FAFC' : '#0F172A' }}
                        formatter={(val, name, props) => [
                          `${fa(val)} مشتری (${props.payload.pct}٪)`,
                          `وضعیت: ${name}`
                        ]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                {/* Status Legend Bars */}
                <div className="grid grid-cols-2 gap-2 mt-2 pt-3 border-t border-[var(--glass-divider)]">
                  {(data.breakdowns?.by_status || []).map((s) => (
                    <div key={s.status} className="glass-inset flex items-center justify-between text-xs p-2 rounded-xl">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: STATUS_COLORS[s.status] || '#64748B' }} />
                        <span className="text-[var(--text-primary)]">{s.status}</span>
                      </div>
                      <b className="font-sans text-[11px] text-[var(--text-secondary)] tabular-nums">{s.pct}٪</b>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Branch & Grade Analysis Bento */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Branch Analysis */}
              <div className="lg:col-span-2 glass-surface rounded-3xl p-6 transition-all">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-bold flex items-center gap-2 text-[var(--text-primary)]">
                      <Building2 className={posText} size={18} />
                      پوشش و نفوذ فروش به تفکیک شعب
                    </h3>
                    <p className="text-xs mt-0.5 text-[var(--text-secondary)]">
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
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.12)" />
                      <XAxis dataKey="branch" reversed stroke={isDark ? '#94A3B8' : '#64748B'} fontSize={10} interval={0} angle={-25} textAnchor="start" />
                      <YAxis orientation="right" stroke={isDark ? '#94A3B8' : '#64748B'} fontSize={11} width={48} tickFormatter={(v) => `${(v/1000).toFixed(0)}k`} />
                      <Tooltip
                        cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(10, 132, 255, 0.06)' }}
                        content={({ active, payload, label }) => {
                          if (!active || !payload?.length) return null
                          return (
                            <div className="glass-tooltip rounded-2xl p-3.5 text-right min-w-[180px]" dir="rtl">
                              <div className="text-xs font-bold pb-1.5 mb-1.5 border-b border-[var(--glass-divider)] text-[var(--text-primary)]">{label}</div>
                              <div className="space-y-1">
                                {payload.map((entry) => {
                                  const n = entry.name === 'total' ? 'کل دیتابیس' : entry.name === 'active' ? 'فعال دیتابیس' : 'خریدار'
                                  return (
                                    <div key={entry.name} className="flex items-center justify-between gap-3 text-xs">
                                      <span className="text-[var(--text-secondary)]">{n}:</span>
                                      <span className="font-bold tabular-nums text-[var(--text-primary)]">{fa(entry.value)} مشتری</span>
                                    </div>
                                  )
                                })}
                              </div>
                            </div>
                          )
                        }}
                      />
                      <Bar dataKey="total" fill="#64748B" radius={[4, 4, 0, 0]} maxBarSize={16} />
                      <Bar dataKey="active" fill="#30D158" radius={[4, 4, 0, 0]} maxBarSize={16} />
                      <Bar dataKey="buying" fill="#0A84FF" radius={[4, 4, 0, 0]} maxBarSize={16} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Customer Grades Breakdown */}
              <div className="glass-surface rounded-3xl p-6 transition-all">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-bold flex items-center gap-2 text-[var(--text-primary)]">
                      <Award className="text-[#FF9F0A]" size={18} />
                      ضریب نفوذ به تفکیک گرید
                    </h3>
                    <p className="text-xs mt-0.5 text-[var(--text-secondary)]">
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
                          <div className="flex items-center gap-2 font-bold text-[var(--text-primary)]">
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} />
                            <span>گرید {g.grade}</span>
                          </div>
                          <div className="flex items-center gap-2 text-[var(--text-secondary)] tabular-nums">
                            <span>{fa(g.buying)} از {fa(g.total)}</span>
                            <b className="font-sans text-[var(--text-primary)]">{g.coverage_pct}٪</b>
                          </div>
                        </div>
                        <div className={`h-2 w-full rounded-full overflow-hidden ${trackBg}`}>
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
              <div className="glass-surface rounded-3xl p-6 transition-all">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-bold flex items-center gap-2 text-[var(--text-primary)]">
                      <Percent className={posText} size={18} />
                      رتبه‌بندی درصد پوشش مشتریان در شعب
                    </h3>
                    <p className="text-xs mt-0.5 text-[var(--text-secondary)]">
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
                          <span className="font-bold text-[var(--text-primary)]">{b.branch}</span>
                          <div className="flex items-center gap-2 text-[var(--text-secondary)] tabular-nums">
                            <span>{fa(b.buying)} از {fa(b.active)} فعال</span>
                            <b className={`font-sans ${posText}`}>{b.coverage_pct}٪</b>
                          </div>
                        </div>
                        <div className={`h-2 w-full rounded-full overflow-hidden ${trackBg}`}>
                          <div
                            className="h-full rounded-full bg-gradient-to-l from-[#30D158] to-[#0A84FF] transition-all duration-500"
                            style={{ width: `${Math.min(100, Math.max(0, b.coverage_pct || 0))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                </div>
              </div>

              {/* Sales Line Coverage Breakdown */}
              <div className="glass-surface rounded-3xl p-6 transition-all">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-bold flex items-center gap-2 text-[var(--text-primary)]">
                      <Layers className="text-[#0A84FF]" size={18} />
                      پوشش مشتریان به تفکیک لاین فروش
                    </h3>
                    <p className="text-xs mt-0.5 text-[var(--text-secondary)]">
                      ضریب نفوذ و پوشش خریداران در هر لاین فروش
                    </p>
                  </div>
                </div>
                <div className="space-y-3">
                  {(data.breakdowns?.by_sales_line || []).map((l) => (
                    <div key={l.line} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold truncate max-w-[200px] text-[var(--text-primary)]">{l.line}</span>
                        <div className="flex items-center gap-2 text-[var(--text-secondary)] tabular-nums">
                          <span>{fa(l.buying)} از {fa(l.total)}</span>
                          <b className="font-sans text-[#0A84FF]">{l.coverage_pct}٪</b>
                        </div>
                      </div>
                      <div className={`h-2 w-full rounded-full overflow-hidden ${trackBg}`}>
                        <div
                          className="h-full rounded-full bg-gradient-to-l from-[#0A84FF] to-[#BF5AF2] transition-all duration-500"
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
      <CustomerStatusTable
        isDark={isDark}
        list={list}
        page={page}
        setPage={setPage}
        handleSort={handleSort}
        openCustomer={openCustomer}
      />
    </div>
  )
}
