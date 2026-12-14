import { Fragment, useMemo, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  Crown,
  Download,
  ExternalLink,
  Filter,
  LayoutGrid,
  Package,
  RotateCcw,
  Search,
  TrendingUp,
  Undo2,
  Upload,
  Users,
} from 'lucide-react'
import { useAppearance } from './AppearanceContext'
import { UNAUTHORIZED, useApi } from './api'
import { billions1, fa, fa1, monthLabel } from './format'
import { VipObsidianSpotlight } from './components/Phase1Spatial'

function formatJDate(d) {
  if (!d) return '—'
  const s = String(d)
  if (s.length !== 8) return s
  const plain = (n) => new Intl.NumberFormat('fa-IR', { useGrouping: false }).format(Number(n))
  return `${plain(s.slice(0, 4))}/${plain(s.slice(4, 6))}/${plain(s.slice(6, 8))}`
}

function useSort(rows, defaultKey = null, defaultDir = 'desc') {
  const [sort, setSort] = useState({ k: defaultKey, dir: defaultDir })
  const sorted = useMemo(() => {
    if (!sort.k) return rows
    const out = [...rows].sort((a, b) => {
      const av = a[sort.k] ?? 0
      const bv = b[sort.k] ?? 0
      if (typeof av === 'string' || typeof bv === 'string') {
        return sort.dir === 'asc' ? String(av).localeCompare(String(bv), 'fa') : String(bv).localeCompare(String(av), 'fa')
      }
      return sort.dir === 'asc' ? av - bv : bv - av
    })
    return out
  }, [rows, sort])
  const toggle = (k) => setSort((s) => (s.k === k ? { k, dir: s.dir === 'desc' ? 'asc' : 'desc' } : { k, dir: 'desc' }))
  return { sorted, sort, toggle }
}

function SortTh({ label, k, sort, toggle, align = 'text-right' }) {
  const { isDark } = useAppearance()
  const active = sort.k === k
  const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown
  return (
    <th className={`py-2.5 px-3 ${align}`}>
      <button
        type="button"
        onClick={() => toggle(k)}
        className={`inline-flex items-center gap-1 font-bold cursor-pointer transition-colors ${
          active ? 'text-emerald-500' : isDark ? 'text-slate-400 hover:text-slate-100' : 'text-slate-500 hover:text-slate-900'
        }`}
      >
        {label}
        <Icon size={12} />
      </button>
    </th>
  )
}

export default function VipCustomersPage({ core = 'kg', isAdmin = false, isVipStaff = false, openCustomer, openSupervisor }) {
  const { isDark } = useAppearance()
  const [tab, setTab] = useState('matrix')
  const [groupBy, setGroupBy] = useState('trade_supervisor')
  const [month, setMonth] = useState('all')
  const [vipTier, setVipTier] = useState('all')
  const [tradeSup, setTradeSup] = useState('all')
  const [branch, setBranch] = useState('all')
  const [salesSup, setSalesSup] = useState('all')
  const [mainGroup, setMainGroup] = useState('all')

  const [buyingStatus, setBuyingStatus] = useState('all')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('net_rial')
  const custSort = { k: sort, dir: 'desc' }
  const setCustSort = ({ k }) => { setSort(k); setPage(0) }
  const [page, setPage] = useState(0)
  const [expandedRow, setExpandedRow] = useState(null)
  const [reloadVer, setReloadVer] = useState(0)
  const [uploading, setUploading] = useState(false)
  const [uploadMsg, setUploadMsg] = useState(null)
  const fileRef = useRef(null)
  const limit = 50

  const filters = useApi('/vip/filters', { core, _v: reloadVer })

  const commonParams = useMemo(
    () => ({
      core,
      month,
      vip_tier: vipTier,
      trade_supervisor: tradeSup,
      branch,
      sales_supervisor: salesSup,
      main_group: mainGroup,
      _v: reloadVer,
    }),
    [core, month, vipTier, tradeSup, branch, salesSup, mainGroup, reloadVer],
  )

  const handleUpload = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploading(true)
    setUploadMsg(null)
    try {
      const res = await fetch(`/api/vip/upload?filename=${encodeURIComponent(file.name)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
        body: file,
      })
      if (res.status === 401) window.dispatchEvent(new Event(UNAUTHORIZED))
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.detail || `خطای ${res.status}`)
      setUploadMsg({ ok: true, text: `لیست مشتریان VIP با موفقیت به‌روزرسانی شد (${fa(data.count)} مشتری).` })
      setReloadVer((v) => v + 1)
    } catch (err) {
      setUploadMsg({ ok: false, text: err.message || 'خطا در بارگذاری فایل اکسل' })
    } finally {
      setUploading(false)
    }
  }

  const summary = useApi('/vip/summary', { ...commonParams, group_by: groupBy })
  const spotlightCustomers = useApi(
    filters.data?.ready ? '/vip/customers' : null,
    {
      ...commonParams,
      buying_status: 'all',
      search: '',
      sort: 'net_rial',
      limit: 3,
      offset: 0,
    },
  )
  const customers = useApi(
    tab === 'customers' ? '/vip/customers' : null,
    {
      ...commonParams,
      buying_status: buyingStatus,
      search,
      sort,
      limit,
      offset: page * limit,
    },
  )

  const resetFilters = () => {
    setMonth('all')
    setVipTier('all')
    setTradeSup('all')
    setBranch('all')
    setSalesSup('all')
    setMainGroup('all')
    setBuyingStatus('all')
    setSearch('')
    setPage(0)
  }

  const k = summary.data?.kpis ?? {}
  const tierSplit = summary.data?.tier_split ?? []
  const tradeSplit = summary.data?.trade_split ?? []
  const matrixRaw = summary.data?.matrix ?? []
  const matrixSort = useSort(matrixRaw, 'net_rial')
  const matrix = matrixSort.sorted
  const productGroupsRaw = summary.data?.product_groups ?? []
  const productGroupsSort = useSort(productGroupsRaw, 'net_rial')
  const productGroups = productGroupsSort.sorted
  const fData = filters.data ?? {}

  const cardCls = isDark
    ? 'bg-[#0A0F0D] border border-white/[0.08] text-slate-100 shadow-[0_12px_36px_rgba(0,0,0,0.45)] rounded-2xl sm:rounded-3xl'
    : 'bg-white border border-slate-200/90 text-slate-900 shadow-xs rounded-2xl sm:rounded-3xl'

  const subCardCls = isDark
    ? 'bg-white/[0.03] border border-white/[0.07] rounded-2xl'
    : 'bg-slate-50/85 border border-slate-200/80 rounded-2xl'

  const selectCls = isDark
    ? 'bg-[#0F1512] border border-white/10 rounded-xl px-3 py-2 text-xs font-medium text-slate-100 sr-focus-ring focus:border-emerald-500/60'
    : 'bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 sr-focus-ring focus:border-emerald-500/60'

  const textMain = isDark ? 'text-slate-100' : 'text-slate-900'
  const textSub = isDark ? 'text-slate-400' : 'text-slate-500'
  const borderRow = isDark ? 'divide-white/[0.05]' : 'divide-slate-100'
  const borderHead = isDark ? 'border-white/10 text-slate-400' : 'border-slate-200 text-slate-500'

  if (filters.data && filters.data.ready === false) {
    return (
      <div className={`${cardCls} p-10 text-center space-y-3`} dir="rtl">
        <Crown className="w-9 h-9 text-amber-400 mx-auto" />
        <h3 className={`text-sm font-extrabold ${textMain}`}>فهرست مشتریان VIP هنوز بارگذاری نشده است</h3>
        <p className={`text-xs ${textSub}`}>لطفاً ابتدا فایل اکسل VIP را بارگذاری کنید.</p>
        {(isAdmin || isVipStaff) && (
          <div className="flex items-center justify-center gap-2">
            <a
              href="/api/vip/template"
              download="vip_template.xlsx"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                isDark ? 'bg-white/5 hover:bg-white/10 text-cyan-300 border-cyan-500/20' : 'bg-cyan-50 hover:bg-cyan-100 text-cyan-700 border-cyan-200'
              }`}
            >
              <Download size={13} />
              نمونه اکسل
            </a>
            <input ref={fileRef} type="file" accept=".xlsx" className="hidden" onChange={handleUpload} />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white transition-colors cursor-pointer"
            >
              <Upload size={13} />
              {uploading ? 'در حال بارگذاری…' : 'بارگزاری فایل اکسل VIP'}
            </button>
          </div>
        )}
        {uploadMsg && (
          <div className={`mt-3 px-3 py-2 rounded-xl text-xs inline-block ${
            uploadMsg.ok
              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
              : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
          }`}>
            {uploadMsg.text}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-5" dir="rtl">
      {/* ── Filter Bar + View Switcher ── */}
      <div data-tour="vip-controls" className={`${cardCls} relative overflow-hidden p-4 sm:p-5 space-y-3.5`}>
        <div className="absolute top-0 inset-x-6 h-[1.5px] bg-gradient-to-l from-amber-500/0 via-amber-400/80 to-emerald-400/65 pointer-events-none" />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-500 to-orange-500 text-white flex items-center justify-center shadow-sm shadow-amber-500/25">
              <Crown size={16} />
            </span>
            <div>
              <h2 className={`text-xs sm:text-sm font-extrabold ${textMain}`}>فیلترها و کنترل نمای VIP</h2>
              <p className={`text-xs ${textSub}`}>پایش پوشش، فروش خالص، تعداد کالا و مرجوعی مشتریان ویژه</p>
            </div>
          </div>

          <div
            className={`flex items-center gap-1 p-1 rounded-2xl border ${
              isDark ? 'bg-white/[0.04] border-white/[0.08]' : 'bg-slate-100 border-slate-200/80'
            }`}
          >
            <button
              type="button"
              onClick={() => setTab('matrix')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                tab === 'matrix'
                  ? 'bg-gradient-to-l from-amber-500 to-orange-500 text-white shadow-sm shadow-amber-500/25'
                  : isDark
                  ? 'text-slate-400 hover:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid size={13} />
              <span>ماتریس پوشش و فروش VIP</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('customers')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                tab === 'customers'
                  ? 'bg-gradient-to-l from-amber-500 to-orange-500 text-white shadow-sm shadow-amber-500/25'
                  : isDark
                  ? 'text-slate-400 hover:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users size={13} />
              <span>فهرست مشتریان VIP ({fa(k.total_vips ?? 0)})</span>
            </button>
          </div>
          {(isAdmin || isVipStaff) && (
            <div className="flex items-center gap-2">
              <a
                href="/api/vip/template"
                download="vip_template.xlsx"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                  isDark ? 'bg-white/5 hover:bg-white/10 text-cyan-300 border-cyan-500/20' : 'bg-cyan-50 hover:bg-cyan-100 text-cyan-700 border-cyan-200'
                }`}
              >
                <Download size={13} />
                نمونه اکسل
              </a>
              <input ref={fileRef} type="file" accept=".xlsx" className="hidden" onChange={handleUpload} />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white transition-colors cursor-pointer"
              >
                <Upload size={13} />
                {uploading ? 'در حال بارگذاری…' : 'به‌روزرسانی لیست VIP'}
              </button>
            </div>
          )}
        </div>
        {uploadMsg && (
          <div className={`mt-3 px-3 py-2 rounded-xl text-xs ${
            uploadMsg.ok
              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
              : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
          }`}>
            {uploadMsg.text}
          </div>
        )}

        <div className={`pt-3 border-t flex flex-wrap items-center gap-2 ${isDark ? 'border-white/[0.07]' : 'border-slate-200/80'}`}>
          <span className={`inline-flex items-center gap-1 text-xs font-bold ml-1 ${textSub}`}>
            <Filter size={13} />
            فیلتر:
          </span>

          <select className={selectCls} value={month} onChange={(e) => { setMonth(e.target.value); setPage(0) }}>
            <option value="all">همه ماه‌ها</option>
            {(fData.months ?? []).map((m) => (
              <option key={m} value={m}>{monthLabel(m)}</option>
            ))}
          </select>

          <select className={selectCls} value={vipTier} onChange={(e) => { setVipTier(e.target.value); setPage(0) }}>
            <option value="all">همه سطوح (VIP / VIP+)</option>
            {(fData.vip_tiers ?? []).map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>

          <select className={selectCls} value={tradeSup} onChange={(e) => { setTradeSup(e.target.value); setPage(0) }}>
            <option value="all">همه سرپرستان ترید</option>
            {(fData.trade_supervisors ?? []).map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select className={selectCls} value={branch} onChange={(e) => { setBranch(e.target.value); setPage(0) }}>
            <option value="all">همه شعب</option>
            {(fData.branches ?? []).map((b) => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>

          <select className={selectCls} value={salesSup} onChange={(e) => { setSalesSup(e.target.value); setPage(0) }}>
            <option value="all">همه سرپرستان فروش</option>
            {(fData.sales_supervisors ?? []).map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select className={selectCls} value={mainGroup} onChange={(e) => { setMainGroup(e.target.value); setPage(0) }}>
            <option value="all">همه گروه‌های کالایی</option>
            {(fData.product_groups ?? []).map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>

          <button
            type="button"
            onClick={resetFilters}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer mr-auto ${
              isDark
                ? 'bg-white/[0.05] hover:bg-white/[0.1] border-white/10 text-slate-200'
                : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>بازنشانی</span>
          </button>
        </div>
      </div>

      {/* ── Obsidian & Gold VIP Spotlight + At-Risk Ribbon ── */}
      <div data-tour="vip-spotlight" className="space-y-3">
        <VipObsidianSpotlight
          customers={spotlightCustomers.data?.items ?? customers.data?.items ?? []}
          kpis={{ ...k, inactive_vips: k.non_buying_vips }}
          onOpenCustomer={openCustomer}
          onFilterInactive={() => { setTab('customers'); setBuyingStatus('non_buying'); setPage(0) }}
        />

        {/* ── 6-Column KPI Bento Strip ── */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className={`${cardCls} relative overflow-hidden p-4 space-y-1.5`}>
          <div className="absolute top-0 inset-x-4 h-[1.5px] bg-gradient-to-l from-transparent via-amber-400/75 to-transparent" />
          <div className={`flex items-center justify-between text-xs font-semibold ${textSub}`}>
            <span>کل اشتراکات VIP</span>
            <Crown className="w-4 h-4 text-amber-400" />
          </div>
          <div className={`text-xl font-black tabular-nums ${textMain}`}>{fa(k.total_vips ?? 0)}</div>
          <div className={`text-xs ${textSub}`}>
            VIP+: <span className="text-amber-500 font-bold">{fa(k.vip_plus_count ?? 0)}</span> · VIP:{' '}
            <span className="text-cyan-500 font-bold">{fa(k.vip_count ?? 0)}</span>
          </div>
        </div>

        <div className={`${cardCls} relative overflow-hidden p-4 space-y-1.5`}>
          <div className="absolute top-0 inset-x-4 h-[1.5px] bg-gradient-to-l from-transparent via-cyan-400/75 to-transparent" />
          <div className={`flex items-center justify-between text-xs font-semibold ${textSub}`}>
            <span>مشتریان خرید کرده</span>
            <Users className="w-4 h-4 text-cyan-500" />
          </div>
          <div className="text-xl font-black text-cyan-500 tabular-nums">{fa(k.buying_vips ?? 0)}</div>
          <div className={`text-xs ${textSub}`}>
            بدون خرید: <span className={`font-semibold ${textMain}`}>{fa(k.non_buying_vips ?? 0)}</span>
          </div>
        </div>

        <div className={`${cardCls} relative overflow-hidden p-4 space-y-1.5`}>
          <div className="absolute top-0 inset-x-4 h-[1.5px] bg-gradient-to-l from-transparent via-sky-400/75 to-transparent" />
          <div className={`flex items-center justify-between text-xs font-semibold ${textSub}`}>
            <span>درصد پوشش VIP</span>
            <TrendingUp className="w-4 h-4 text-sky-500" />
          </div>
          <div className="text-xl font-black text-sky-500 tabular-nums">{fa1(k.coverage_pct ?? 0)}٪</div>
          <div className={`w-full h-1.5 rounded-full overflow-hidden ${isDark ? 'bg-white/10' : 'bg-slate-200'}`}>
            <div className="h-full bg-sky-500 rounded-full transition-[background-color,border-color,color,transform,opacity] duration-500" style={{ width: `${Math.min(100, k.coverage_pct ?? 0)}%` }} />
          </div>
        </div>

        <div className={`${cardCls} relative overflow-hidden p-4 space-y-1.5`}>
          <div className="absolute top-0 inset-x-4 h-[1.5px] bg-gradient-to-l from-transparent via-emerald-400/75 to-transparent" />
          <div className={`flex items-center justify-between text-xs font-semibold ${textSub}`}>
            <span>فروش ناخالص</span>
            <TrendingUp className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-xl font-black text-emerald-500 tabular-nums">{billions1(k.gross_rial ?? 0)}</div>
          <div className={`text-xs tabular-nums ${textSub}`}>{fa(Math.round(k.gross_qty ?? 0))} قلم کالا</div>
        </div>

        <div className={`${cardCls} relative overflow-hidden p-4 space-y-1.5`}>
          <div className="absolute top-0 inset-x-4 h-[1.5px] bg-gradient-to-l from-transparent via-rose-400/75 to-transparent" />
          <div className={`flex items-center justify-between text-xs font-semibold ${textSub}`}>
            <span>مرجوعی VIP</span>
            <Undo2 className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-xl font-black text-rose-500 tabular-nums">{billions1(k.return_rial ?? 0)}</div>
          <div className="text-xs text-rose-400 tabular-nums">
            {fa1(k.return_pct ?? 0)}٪ ناخالص · {fa(Math.round(k.return_qty ?? 0))} قلم کالا
          </div>
        </div>

        <div className={`${cardCls} relative overflow-hidden p-4 space-y-1.5`}>
          <div className="absolute top-0 inset-x-4 h-[1.5px] bg-gradient-to-l from-transparent via-violet-400/75 to-transparent" />
          <div className={`flex items-center justify-between text-xs font-semibold ${textSub}`}>
            <span>فروش خالص</span>
            <Package className="w-4 h-4 text-violet-500" />
          </div>
          <div className={`text-xl font-black tabular-nums ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}>{billions1(k.net_rial ?? 0)}</div>
          <div className="text-xs text-violet-500 font-semibold tabular-nums">{fa(Math.round(k.net_qty ?? 0))} قلم کالا خالص</div>
        </div>
      </div>

      {/* ── Tier & Trade Supervisor Split ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className={`${cardCls} p-4 sm:p-5 space-y-3`}>
          <h3 className={`text-xs sm:text-sm font-extrabold ${textMain}`}>مقایسه سطوح VIP و VIP+</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {tierSplit.map((t) => (
              <div key={t.name} className={`${subCardCls} p-3.5 space-y-2`}>
                <div className="flex items-center justify-between">
                  <span
                    className={`text-xs font-extrabold px-2.5 py-0.5 rounded-lg ${
                      t.name === 'VIP+'
                        ? 'bg-amber-500/15 text-amber-500 border border-amber-500/25'
                        : 'bg-cyan-500/15 text-cyan-500 border border-cyan-500/25'
                    }`}
                  >
                    {t.name}
                  </span>
                  <span className="text-xs text-sky-500 font-bold tabular-nums">پوشش {fa1(t.coverage_pct)}٪</span>
                </div>
                <div className={`flex justify-between text-xs ${textSub}`}>
                  <span>خرید کرده: {fa(t.buying_vips)} از {fa(t.total_vips)}</span>
                  <span className="text-violet-500 font-semibold tabular-nums">{fa(Math.round(t.net_qty))} قلم کالا</span>
                </div>
                <div className={`flex justify-between text-xs pt-1.5 border-t ${isDark ? 'border-white/[0.06]' : 'border-slate-200/80'}`}>
                  <span className="text-emerald-500 font-bold tabular-nums">خالص: {billions1(t.net_rial)}</span>
                  <span className="text-rose-500 font-semibold tabular-nums">مرجوعی: {billions1(t.return_rial)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className={`${cardCls} p-4 sm:p-5 space-y-3`}>
          <h3 className={`text-xs sm:text-sm font-extrabold ${textMain}`}>عملکرد به تفکیک سرپرست ترید</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {tradeSplit.map((t) => (
              <div
                key={t.name}
                role="button"
                tabIndex={0}
                title="مشاهده پروفایل سرپرست ترید"
                onClick={() => openSupervisor?.('vip', t.name)}
                onKeyDown={(e) => { if (e.key === 'Enter') openSupervisor?.('vip', t.name) }}
                className={`${subCardCls} p-3.5 space-y-2 cursor-pointer transition-colors hover:border-teal-500/60 ${isDark ? 'hover:bg-white/[0.06]' : 'hover:bg-white'}`}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-extrabold ${textMain}`}>{t.name} <span className="text-xs text-teal-500 font-semibold">← پروفایل</span></span>
                  <span className="text-xs text-sky-500 font-bold tabular-nums">پوشش {fa1(t.coverage_pct)}٪</span>
                </div>
                <div className={`flex justify-between text-xs ${textSub}`}>
                  <span>خرید کرده: {fa(t.buying_vips)} از {fa(t.total_vips)}</span>
                  <span className="text-violet-500 font-semibold tabular-nums">{fa(Math.round(t.net_qty))} قلم کالا</span>
                </div>
                <div className={`flex justify-between text-xs pt-1.5 border-t ${isDark ? 'border-white/[0.06]' : 'border-slate-200/80'}`}>
                  <span className="text-emerald-500 font-bold tabular-nums">خالص: {billions1(t.net_rial)}</span>
                  <span className="text-rose-500 font-semibold tabular-nums">مرجوعی: {billions1(t.return_rial)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      </div>

      {tab === 'matrix' && (
        <div data-tour="vip-matrix" className="space-y-4">
          <div className={`${cardCls} p-4 sm:p-5 space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className={`text-sm font-extrabold ${textMain}`}>جدول پوشش و فروش بر اساس گروه‌بندی اکسل</h3>
              <div
                className={`flex items-center gap-1 p-1 rounded-xl border ${
                  isDark ? 'bg-[var(--sr-bg-canvas)] border-white/10' : 'bg-slate-100 border-slate-200'
                }`}
              >
                {[
                  ['trade_supervisor', 'سرپرست ترید'],
                  ['branch', 'شعبه'],
                  ['sales_supervisor', 'سرپرست فروش'],
                ].map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => { setGroupBy(val); setExpandedRow(null) }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      groupBy === val
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : isDark
                        ? 'text-slate-400 hover:text-slate-200'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead>
                  <tr className={`border-b ${borderHead}`}>
                    <SortTh label="نام" k="name" sort={matrixSort.sort} toggle={matrixSort.toggle} />
                    <SortTh label="کل اشتراکات" k="total_vips" sort={matrixSort.sort} toggle={matrixSort.toggle} />
                    <SortTh label="خرید کرده" k="buying_vips" sort={matrixSort.sort} toggle={matrixSort.toggle} />
                    <SortTh label="درصد پوشش" k="coverage_pct" sort={matrixSort.sort} toggle={matrixSort.toggle} />
                    <SortTh label="فروش ناخالص" k="gross_rial" sort={matrixSort.sort} toggle={matrixSort.toggle} />
                    <SortTh label="مرجوعی" k="return_rial" sort={matrixSort.sort} toggle={matrixSort.toggle} />
                    <SortTh label="فروش خالص" k="net_rial" sort={matrixSort.sort} toggle={matrixSort.toggle} />
                    <SortTh label="قلم کالای خالص" k="net_qty" sort={matrixSort.sort} toggle={matrixSort.toggle} />
                  </tr>
                </thead>
                <tbody className={`divide-y ${borderRow}`}>
                  {matrix.map((row) => {
                    const isOpen = expandedRow === row.name
                    return (
                      <Fragment key={row.name}>
                        <tr
                          onClick={() => setExpandedRow(isOpen ? null : row.name)}
                          className={`cursor-pointer transition-colors ${isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-slate-50'}`}
                        >
                          <td className={`py-2.5 px-3 font-bold flex items-center gap-1.5 ${textMain}`}>
                            {isOpen ? <ChevronDown className="w-3.5 h-3.5 text-emerald-500" /> : <ChevronLeft className={`w-3.5 h-3.5 ${textSub}`} />}
                            {row.name}
                          </td>
                          <td className={`py-2.5 px-3 tabular-nums ${textMain}`}>{fa(row.total_vips)}</td>
                          <td className="py-2.5 px-3 text-cyan-500 font-bold tabular-nums">{fa(row.buying_vips)}</td>
                          <td className="py-2.5 px-3 text-sky-500 font-bold tabular-nums">{fa1(row.coverage_pct)}٪</td>
                          <td className={`py-2.5 px-3 tabular-nums ${textMain}`}>{billions1(row.gross_rial)}</td>
                          <td className="py-2.5 px-3 text-rose-500 tabular-nums">{billions1(row.return_rial)}</td>
                          <td className="py-2.5 px-3 text-emerald-500 font-bold tabular-nums">{billions1(row.net_rial)}</td>
                          <td className="py-2.5 px-3 text-violet-500 font-semibold tabular-nums">{fa(Math.round(row.net_qty))}</td>
                        </tr>
                        {isOpen && (
                          <tr className={isDark ? 'bg-black/30' : 'bg-slate-50/70'}>
                            <td colSpan={8} className="p-3">
                              <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                                {(row.product_groups ?? []).map((pg) => (
                                  <div key={pg.product_group} className={`${subCardCls} p-2.5 space-y-1`}>
                                    <div className="flex justify-between text-xs">
                                      <span className={`font-bold ${textMain}`}>{pg.product_group}</span>
                                      <span className="text-sky-500 font-semibold">{fa1(pg.coverage_pct)}٪</span>
                                    </div>
                                    <div className={`text-xs ${textSub}`}>
                                      خرید کرده: {fa(pg.buying_vips)} · {fa(Math.round(pg.net_qty))} قلم کالا
                                    </div>
                                    <div className="flex justify-between text-xs">
                                      <span className="text-emerald-500 font-semibold">{billions1(pg.net_rial)}</span>
                                      {pg.return_rial > 0 && <span className="text-rose-500">-{billions1(pg.return_rial)}</span>}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* 10 Product Groups Overview */}
          <div className={`${cardCls} p-4 sm:p-5 space-y-3`}>
            <h3 className={`text-sm font-extrabold ${textMain}`}>پوشش و فروش ۱۰ گروه کالایی VIP</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead>
                  <tr className={`border-b ${borderHead}`}>
                    <SortTh label="گروه کالا" k="product_group" sort={productGroupsSort.sort} toggle={productGroupsSort.toggle} />
                    <SortTh label="خرید کرده" k="buying_vips" sort={productGroupsSort.sort} toggle={productGroupsSort.toggle} />
                    <SortTh label="درصد پوشش" k="coverage_pct" sort={productGroupsSort.sort} toggle={productGroupsSort.toggle} />
                    <SortTh label="فروش ناخالص" k="gross_rial" sort={productGroupsSort.sort} toggle={productGroupsSort.toggle} />
                    <SortTh label="مرجوعی" k="return_rial" sort={productGroupsSort.sort} toggle={productGroupsSort.toggle} />
                    <SortTh label="فروش خالص" k="net_rial" sort={productGroupsSort.sort} toggle={productGroupsSort.toggle} />
                    <SortTh label="قلم کالای خالص" k="net_qty" sort={productGroupsSort.sort} toggle={productGroupsSort.toggle} />
                  </tr>
                </thead>
                <tbody className={`divide-y ${borderRow}`}>
                  {productGroups.map((pg) => (
                    <tr key={pg.product_group} className={isDark ? 'hover:bg-white/[0.02]' : 'hover:bg-slate-50'}>
                      <td className={`py-2 px-3 font-bold ${textMain}`}>{pg.product_group}</td>
                      <td className="py-2 px-3 text-cyan-500 font-semibold tabular-nums">{fa(pg.buying_vips)} از {fa(pg.total_vips)}</td>
                      <td className="py-2 px-3 text-sky-500 font-bold tabular-nums">{fa1(pg.coverage_pct)}٪</td>
                      <td className={`py-2 px-3 tabular-nums ${textMain}`}>{billions1(pg.gross_rial)}</td>
                      <td className="py-2 px-3 text-rose-500 tabular-nums">{billions1(pg.return_rial)}</td>
                      <td className="py-2 px-3 text-emerald-500 font-bold tabular-nums">{billions1(pg.net_rial)}</td>
                      <td className="py-2 px-3 text-violet-500 font-semibold tabular-nums">{fa(Math.round(pg.net_qty))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'customers' && (
        <div className={`${cardCls} p-4 sm:p-5 space-y-3`}>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className={`w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 ${textSub}`} />
              <input
                type="text"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(0) }}
                placeholder="جستجوی نام فروشگاه یا کد مشتری…"
                className={`w-full rounded-xl pr-9 pl-3 py-2 text-xs border sr-focus-ring focus:border-emerald-500/60 ${
                  isDark
                    ? 'bg-[#0F1512] border-white/10 text-slate-100 placeholder:text-slate-500'
                    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400'
                }`}
              />
            </div>

            <select className={selectCls} value={buyingStatus} onChange={(e) => { setBuyingStatus(e.target.value); setPage(0) }}>
              <option value="all">همه وضعیت‌های خرید</option>
              <option value="buying">خرید کرده</option>
              <option value="non_buying">بدون خرید</option>
              <option value="has_returns">دارای مرجوعی</option>
            </select>

            <select className={selectCls} value={sort} onChange={(e) => { setSort(e.target.value); setPage(0) }}>
              <option value="net_rial">مرتب‌سازی: فروش خالص</option>
              <option value="net_qty">مرتب‌سازی: تعداد کالای خالص</option>
              <option value="return_rial">مرتب‌سازی: بیشترین مرجوعی</option>
              <option value="last_purchase">مرتب‌سازی: آخرین خرید</option>
              <option value="active_groups">مرتب‌سازی: تنوع گروه کالا</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right">
              <thead>
                <tr className={`border-b ${borderHead}`}>
                  <th className="py-2.5 px-3">فروشگاه / کد</th>
                  <th className="py-2.5 px-3">سطح</th>
                  <th className="py-2.5 px-3">شعبه</th>
                  <SortTh label="سرپرست ترید" k="trade_supervisor" sort={custSort} toggle={setCustSort} />
                  <SortTh label="سرپرست فروش" k="sales_supervisor" sort={custSort} toggle={setCustSort} />
                  <SortTh label="آخرین خرید" k="last_purchase" sort={custSort} toggle={setCustSort} />
                  <SortTh label="تنوع گروه" k="active_groups" sort={custSort} toggle={setCustSort} />
                  <SortTh label="مرجوعی" k="return_rial" sort={custSort} toggle={setCustSort} />
                  <SortTh label="فروش خالص" k="net_rial" sort={custSort} toggle={setCustSort} />
                  <SortTh label="فروش ناخالص" k="gross_rial" sort={custSort} toggle={setCustSort} />
                  <SortTh label="قلم کالای خالص" k="net_qty" sort={custSort} toggle={setCustSort} />
                </tr>
              </thead>
              <tbody className={`divide-y ${borderRow}`}>
                {(customers.data?.items ?? []).map((c) => (
                  <tr key={c.customer_code} className={isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-slate-50'}>
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => openCustomer?.(c.customer_code)}
                        className="text-right group cursor-pointer"
                      >
                        <div className={`font-bold group-hover:text-emerald-500 flex items-center gap-1 ${textMain}`}>
                          {c.customer_name}
                          <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                        </div>
                        <div className={`text-xs font-mono ${textSub}`}>{c.customer_code}</div>
                      </button>
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-lg text-xs font-bold ${
                          c.vip_tier === 'VIP+' ? 'bg-amber-500/15 text-amber-500' : 'bg-cyan-500/15 text-cyan-500'
                        }`}
                        title={c.vip_tier === 'VIP+' ? 'هم‌تراز سطح الماسی باشگاه مشتریان B2B' : 'هم‌تراز سطح طلایی باشگاه مشتریان B2B'}
                      >
                        {c.vip_tier} · {c.vip_tier === 'VIP+' ? 'باشگاه الماسی' : 'باشگاه طلایی'}
                      </span>
                    </td>
                    <td className={`py-2.5 px-3 ${textMain}`}>{c.branch}</td>
                    <td className="py-2.5 px-3">
                      {c.trade_supervisor ? (
                        <button type="button" onClick={() => openSupervisor?.('vip', c.trade_supervisor)} className={`font-semibold hover:text-teal-500 cursor-pointer transition-colors ${textMain}`} title="مشاهده پروفایل سرپرست">
                          {c.trade_supervisor}
                        </button>
                      ) : '—'}
                    </td>
                    <td className="py-2.5 px-3">
                      {c.sales_supervisor ? (
                        <button type="button" onClick={() => openSupervisor?.('sales', c.sales_supervisor)} className={`font-semibold hover:text-teal-500 cursor-pointer transition-colors ${textMain}`} title="مشاهده پروفایل سرپرست">
                          {c.sales_supervisor}
                        </button>
                      ) : '—'}
                    </td>
                    <td className={`py-2.5 px-3 tabular-nums ${textMain}`}>{formatJDate(c.last_purchase_date)}</td>
                    <td className="py-2.5 px-3 text-sky-500 font-semibold tabular-nums">{fa(c.active_groups_count)} از ۱۰</td>
                    <td className="py-2.5 px-3 text-rose-500 tabular-nums">{c.return_rial > 0 ? billions1(c.return_rial) : '—'}</td>
                    <td className="py-2.5 px-3 text-emerald-500 font-bold tabular-nums">{billions1(c.net_rial)}</td>
                    <td className={`py-2.5 px-3 tabular-nums ${textMain}`}>{billions1(c.gross_rial)}</td>
                    <td className="py-2.5 px-3 text-violet-500 font-semibold tabular-nums">{fa(Math.round(c.net_qty))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={`flex items-center justify-between pt-2 text-xs ${textSub}`}>
            <span>مجموع: {fa(customers.data?.total ?? 0)} مشتری</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className={`px-3 py-1.5 rounded-lg border disabled:opacity-40 cursor-pointer font-bold ${
                  isDark ? 'bg-white/5 border-white/10 hover:bg-white/10 text-slate-200' : 'bg-slate-50 border-slate-200 hover:bg-slate-100 text-slate-700'
                }`}
              >
                قبلی
              </button>
              <span className={`font-bold ${textMain}`}>صفحه {fa(page + 1)}</span>
              <button
                type="button"
                disabled={(page + 1) * limit >= (customers.data?.total ?? 0)}
                onClick={() => setPage((p) => p + 1)}
                className={`px-3 py-1.5 rounded-lg border disabled:opacity-40 cursor-pointer font-bold ${
                  isDark ? 'bg-white/5 border-white/10 hover:bg-white/10 text-slate-200' : 'bg-slate-50 border-slate-200 hover:bg-slate-100 text-slate-700'
                }`}
              >
                بعدی
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
