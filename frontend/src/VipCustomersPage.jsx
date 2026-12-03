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
  const active = sort.k === k
  const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown
  return (
    <th className={`py-3.5 px-4 ${align}`}>
      <button
        type="button"
        onClick={() => toggle(k)}
        className={`inline-flex items-center gap-1 font-bold cursor-pointer transition-colors ${
          active ? 'text-[#0A84FF]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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
      const res = await fetch('/api/vip/upload', {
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

  const cardCls = 'glass-surface rounded-3xl'
  const subCardCls = 'glass-inset rounded-2xl'
  const selectCls = 'glass-input rounded-full px-3.5 py-2 text-xs font-medium cursor-pointer'
  const optionCls = isDark ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-900'
  const posText = isDark ? 'text-[#30D158]' : 'text-[#16A34A]'

  const textMain = 'text-[var(--text-primary)]'
  const textSub = 'text-[var(--text-secondary)]'
  const borderRow = isDark ? 'divide-white/[0.05]' : 'divide-slate-200/40'
  const borderHead = 'border-[var(--glass-divider)] text-[var(--text-secondary)]'
  const theadCls = 'sticky top-0 z-10 glass-elevated backdrop-blur-md'
  const rowHover = isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-white/60'

  if (filters.data && filters.data.ready === false) {
    return (
      <div className={`${cardCls} p-10 text-center space-y-3`} dir="rtl">
        <Crown className="w-9 h-9 text-[#FF9F0A] mx-auto" />
        <h3 className={`text-sm font-extrabold ${textMain}`}>فهرست مشتریان VIP هنوز بارگذاری نشده است</h3>
        <p className={`text-xs ${textSub}`}>لطفاً ابتدا فایل اکسل VIP را بارگذاری کنید.</p>
        {(isAdmin || isVipStaff) && (
          <div className="flex items-center justify-center gap-2">
            <a
              href="/api/vip/template"
              download="vip_template.xlsx"
              className="glass-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold text-[#0A84FF] hover:bg-[#0A84FF]/10 transition-colors"
            >
              <Download size={13} />
              نمونه اکسل
            </a>
            <input ref={fileRef} type="file" accept=".xlsx" className="hidden" onChange={handleUpload} />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold bg-[#0A84FF] hover:bg-[#0A84FF]/90 disabled:opacity-50 text-white shadow-sm shadow-[#0A84FF]/25 transition-colors cursor-pointer"
            >
              <Upload size={13} />
              {uploading ? 'در حال بارگذاری…' : 'بارگزاری فایل اکسل VIP'}
            </button>
          </div>
        )}
        {uploadMsg && (
          <div className={`mt-3 px-3 py-2 rounded-xl text-xs inline-block ${
            uploadMsg.ok
              ? isDark ? 'bg-[#30D158]/15 text-[#30D158] border border-[#30D158]/30' : 'bg-[#16A34A]/12 text-[#16A34A] border border-[#16A34A]/30'
              : 'bg-[#FF453A]/15 text-[#FF453A] border border-[#FF453A]/30'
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
      <div className={`${cardCls} relative overflow-hidden p-4 sm:p-5 space-y-3.5`}>
        <div className="absolute top-0 inset-x-6 h-[1.5px] bg-gradient-to-l from-[#FF9F0A]/0 via-[#FF9F0A]/80 to-[#0A84FF]/65 pointer-events-none" />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-tr from-[#FF9F0A] to-amber-400 text-white flex items-center justify-center shadow-sm shadow-[#FF9F0A]/25">
              <Crown size={16} />
            </span>
            <div>
              <h2 className={`text-xs sm:text-sm font-extrabold ${textMain}`}>فیلترها و کنترل نمای VIP</h2>
              <p className={`text-[11px] ${textSub}`}>پایش پوشش، فروش خالص، تعداد کالا و مرجوعی مشتریان ویژه</p>
            </div>
          </div>

          <div className="glass-inset flex items-center gap-1 p-1 rounded-full">
            <button
              type="button"
              onClick={() => setTab('matrix')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                tab === 'matrix'
                  ? 'bg-[#0A84FF] text-white shadow-sm shadow-[#0A84FF]/25'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <LayoutGrid size={13} />
              <span>ماتریس پوشش و فروش VIP</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('customers')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer tabular-nums ${
                tab === 'customers'
                  ? 'bg-[#0A84FF] text-white shadow-sm shadow-[#0A84FF]/25'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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
                className="glass-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold text-[#0A84FF] hover:bg-[#0A84FF]/10 transition-colors"
              >
                <Download size={13} />
                نمونه اکسل
              </a>
              <input ref={fileRef} type="file" accept=".xlsx" className="hidden" onChange={handleUpload} />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold bg-[#0A84FF] hover:bg-[#0A84FF]/90 disabled:opacity-50 text-white shadow-sm shadow-[#0A84FF]/25 transition-colors cursor-pointer"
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
              ? isDark ? 'bg-[#30D158]/15 text-[#30D158] border border-[#30D158]/30' : 'bg-[#16A34A]/12 text-[#16A34A] border border-[#16A34A]/30'
              : 'bg-[#FF453A]/15 text-[#FF453A] border border-[#FF453A]/30'
          }`}>
            {uploadMsg.text}
          </div>
        )}

        <div className="pt-3 border-t border-[var(--glass-divider)] flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center gap-1 text-[11px] font-bold ml-1 ${textSub}`}>
            <Filter size={13} />
            فیلتر:
          </span>

          <select className={selectCls} value={month} onChange={(e) => { setMonth(e.target.value); setPage(0) }}>
            <option className={optionCls} value="all">همه ماه‌ها</option>
            {(fData.months ?? []).map((m) => (
              <option className={optionCls} key={m} value={m}>{monthLabel(m)}</option>
            ))}
          </select>

          <select className={selectCls} value={vipTier} onChange={(e) => { setVipTier(e.target.value); setPage(0) }}>
            <option className={optionCls} value="all">همه سطوح (VIP / VIP+)</option>
            {(fData.vip_tiers ?? []).map((t) => (
              <option className={optionCls} key={t} value={t}>{t}</option>
            ))}
          </select>

          <select className={selectCls} value={tradeSup} onChange={(e) => { setTradeSup(e.target.value); setPage(0) }}>
            <option className={optionCls} value="all">همه سرپرستان ترید</option>
            {(fData.trade_supervisors ?? []).map((s) => (
              <option className={optionCls} key={s} value={s}>{s}</option>
            ))}
          </select>

          <select className={selectCls} value={branch} onChange={(e) => { setBranch(e.target.value); setPage(0) }}>
            <option className={optionCls} value="all">همه شعب</option>
            {(fData.branches ?? []).map((b) => (
              <option className={optionCls} key={b} value={b}>{b}</option>
            ))}
          </select>

          <select className={selectCls} value={salesSup} onChange={(e) => { setSalesSup(e.target.value); setPage(0) }}>
            <option className={optionCls} value="all">همه سرپرستان فروش</option>
            {(fData.sales_supervisors ?? []).map((s) => (
              <option className={optionCls} key={s} value={s}>{s}</option>
            ))}
          </select>

          <select className={selectCls} value={mainGroup} onChange={(e) => { setMainGroup(e.target.value); setPage(0) }}>
            <option className={optionCls} value="all">همه گروه‌های کالایی</option>
            {(fData.product_groups ?? []).map((g) => (
              <option className={optionCls} key={g} value={g}>{g}</option>
            ))}
          </select>

          <button
            type="button"
            onClick={resetFilters}
            className="glass-pill inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold text-[var(--text-primary)] hover:bg-[#FF453A]/15 hover:text-[#FF453A] transition-colors cursor-pointer mr-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>بازنشانی</span>
          </button>
        </div>
      </div>

      {/* ── 6-Column KPI Bento Strip ── */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className={`${cardCls} relative overflow-hidden p-4 space-y-1.5`}>
          <div className="absolute top-0 inset-x-4 h-[1.5px] bg-gradient-to-l from-transparent via-[#FF9F0A]/75 to-transparent" />
          <div className={`flex items-center justify-between text-xs font-semibold ${textSub}`}>
            <span>کل اشتراکات VIP</span>
            <Crown className="w-4 h-4 text-[#FF9F0A]" />
          </div>
          <div className={`text-xl font-black tabular-nums ${textMain}`}>{fa(k.total_vips ?? 0)}</div>
          <div className={`text-[11px] tabular-nums ${textSub}`}>
            VIP+: <span className="text-[#FF9F0A] font-bold">{fa(k.vip_plus_count ?? 0)}</span> · VIP:{' '}
            <span className="text-[#0A84FF] font-bold">{fa(k.vip_count ?? 0)}</span>
          </div>
        </div>

        <div className={`${cardCls} relative overflow-hidden p-4 space-y-1.5`}>
          <div className="absolute top-0 inset-x-4 h-[1.5px] bg-gradient-to-l from-transparent via-[#0A84FF]/75 to-transparent" />
          <div className={`flex items-center justify-between text-xs font-semibold ${textSub}`}>
            <span>مشتریان خرید کرده</span>
            <Users className="w-4 h-4 text-[#0A84FF]" />
          </div>
          <div className="text-xl font-black text-[#0A84FF] tabular-nums">{fa(k.buying_vips ?? 0)}</div>
          <div className={`text-[11px] tabular-nums ${textSub}`}>
            بدون خرید: <span className={`font-semibold ${textMain}`}>{fa(k.non_buying_vips ?? 0)}</span>
          </div>
        </div>

        <div className={`${cardCls} relative overflow-hidden p-4 space-y-1.5`}>
          <div className="absolute top-0 inset-x-4 h-[1.5px] bg-gradient-to-l from-transparent via-[#0A84FF]/75 to-transparent" />
          <div className={`flex items-center justify-between text-xs font-semibold ${textSub}`}>
            <span>درصد پوشش VIP</span>
            <TrendingUp className="w-4 h-4 text-[#0A84FF]" />
          </div>
          <div className="text-xl font-black text-[#0A84FF] tabular-nums">{fa1(k.coverage_pct ?? 0)}٪</div>
          <div className={`w-full h-1.5 rounded-full overflow-hidden ${isDark ? 'bg-white/10' : 'bg-slate-200/70'}`}>
            <div className="h-full bg-[#0A84FF] rounded-full transition-all duration-500" style={{ width: `${Math.min(100, k.coverage_pct ?? 0)}%` }} />
          </div>
        </div>

        <div className={`${cardCls} relative overflow-hidden p-4 space-y-1.5`}>
          <div className="absolute top-0 inset-x-4 h-[1.5px] bg-gradient-to-l from-transparent via-[#30D158]/75 to-transparent" />
          <div className={`flex items-center justify-between text-xs font-semibold ${textSub}`}>
            <span>فروش ناخالص</span>
            <TrendingUp className={`w-4 h-4 ${posText}`} />
          </div>
          <div className={`text-xl font-black tabular-nums ${posText}`}>{billions1(k.gross_rial ?? 0)}</div>
          <div className={`text-[11px] tabular-nums ${textSub}`}>{fa(Math.round(k.gross_qty ?? 0))} قلم کالا</div>
        </div>

        <div className={`${cardCls} relative overflow-hidden p-4 space-y-1.5`}>
          <div className="absolute top-0 inset-x-4 h-[1.5px] bg-gradient-to-l from-transparent via-[#FF453A]/75 to-transparent" />
          <div className={`flex items-center justify-between text-xs font-semibold ${textSub}`}>
            <span>مرجوعی VIP</span>
            <Undo2 className="w-4 h-4 text-[#FF453A]" />
          </div>
          <div className="text-xl font-black text-[#FF453A] tabular-nums">{billions1(k.return_rial ?? 0)}</div>
          <div className="text-[11px] text-[#FF453A] tabular-nums">
            {fa1(k.return_pct ?? 0)}٪ ناخالص · {fa(Math.round(k.return_qty ?? 0))} قلم کالا
          </div>
        </div>

        <div className={`${cardCls} relative overflow-hidden p-4 space-y-1.5`}>
          <div className="absolute top-0 inset-x-4 h-[1.5px] bg-gradient-to-l from-transparent via-[#BF5AF2]/75 to-transparent" />
          <div className={`flex items-center justify-between text-xs font-semibold ${textSub}`}>
            <span>فروش خالص</span>
            <Package className="w-4 h-4 text-[#BF5AF2]" />
          </div>
          <div className={`text-xl font-black tabular-nums ${posText}`}>{billions1(k.net_rial ?? 0)}</div>
          <div className="text-[11px] text-[#BF5AF2] font-semibold tabular-nums">{fa(Math.round(k.net_qty ?? 0))} قلم کالا خالص</div>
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
                    className={`text-xs font-extrabold px-2.5 py-0.5 rounded-full ${
                      t.name === 'VIP+'
                        ? 'bg-[#FF9F0A]/15 text-[#FF9F0A] border border-[#FF9F0A]/25'
                        : 'bg-[#0A84FF]/15 text-[#0A84FF] border border-[#0A84FF]/25'
                    }`}
                  >
                    {t.name}
                  </span>
                  <span className="text-xs text-[#0A84FF] font-bold tabular-nums">پوشش {fa1(t.coverage_pct)}٪</span>
                </div>
                <div className={`flex justify-between text-[11px] tabular-nums ${textSub}`}>
                  <span>خرید کرده: {fa(t.buying_vips)} از {fa(t.total_vips)}</span>
                  <span className="text-[#BF5AF2] font-semibold tabular-nums">{fa(Math.round(t.net_qty))} قلم کالا</span>
                </div>
                <div className="flex justify-between text-xs pt-1.5 border-t border-[var(--glass-divider)]">
                  <span className={`${posText} font-bold tabular-nums`}>خالص: {billions1(t.net_rial)}</span>
                  <span className="text-[#FF453A] font-semibold tabular-nums">مرجوعی: {billions1(t.return_rial)}</span>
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
                className={`${subCardCls} p-3.5 space-y-2 cursor-pointer transition-colors hover:border-[#0A84FF]/50 ${isDark ? 'hover:bg-white/[0.06]' : 'hover:bg-white/75'}`}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-extrabold ${textMain}`}>{t.name} <span className="text-[10px] text-[#0A84FF] font-semibold">← پروفایل</span></span>
                  <span className="text-xs text-[#0A84FF] font-bold tabular-nums">پوشش {fa1(t.coverage_pct)}٪</span>
                </div>
                <div className={`flex justify-between text-[11px] tabular-nums ${textSub}`}>
                  <span>خرید کرده: {fa(t.buying_vips)} از {fa(t.total_vips)}</span>
                  <span className="text-[#BF5AF2] font-semibold tabular-nums">{fa(Math.round(t.net_qty))} قلم کالا</span>
                </div>
                <div className="flex justify-between text-xs pt-1.5 border-t border-[var(--glass-divider)]">
                  <span className={`${posText} font-bold tabular-nums`}>خالص: {billions1(t.net_rial)}</span>
                  <span className="text-[#FF453A] font-semibold tabular-nums">مرجوعی: {billions1(t.return_rial)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {tab === 'matrix' && (
        <div className="space-y-4">
          <div className={`${cardCls} p-4 sm:p-5 space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className={`text-sm font-extrabold ${textMain}`}>جدول پوشش و فروش بر اساس گروه‌بندی اکسل</h3>
              <div className="glass-inset flex items-center gap-1 p-1 rounded-full">
                {[
                  ['trade_supervisor', 'سرپرست ترید'],
                  ['branch', 'شعبه'],
                  ['sales_supervisor', 'سرپرست فروش'],
                ].map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => { setGroupBy(val); setExpandedRow(null) }}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                      groupBy === val
                        ? 'bg-[#0A84FF] text-white shadow-sm shadow-[#0A84FF]/25'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right tabular-nums">
                <thead className={theadCls}>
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
                          className={`cursor-pointer transition-colors ${rowHover}`}
                        >
                          <td className={`py-3.5 px-4 font-bold flex items-center gap-1.5 ${textMain}`}>
                            {isOpen ? <ChevronDown className="w-3.5 h-3.5 text-[#0A84FF]" /> : <ChevronLeft className={`w-3.5 h-3.5 ${textSub}`} />}
                            {row.name}
                          </td>
                          <td className={`py-3.5 px-4 tabular-nums ${textMain}`}>{fa(row.total_vips)}</td>
                          <td className="py-3.5 px-4 text-[#0A84FF] font-bold tabular-nums">{fa(row.buying_vips)}</td>
                          <td className="py-3.5 px-4 text-[#0A84FF] font-bold tabular-nums">{fa1(row.coverage_pct)}٪</td>
                          <td className={`py-3.5 px-4 tabular-nums ${textMain}`}>{billions1(row.gross_rial)}</td>
                          <td className="py-3.5 px-4 text-[#FF453A] tabular-nums">{billions1(row.return_rial)}</td>
                          <td className={`py-3.5 px-4 ${posText} font-bold tabular-nums`}>{billions1(row.net_rial)}</td>
                          <td className="py-3.5 px-4 text-[#BF5AF2] font-semibold tabular-nums">{fa(Math.round(row.net_qty))}</td>
                        </tr>
                        {isOpen && (
                          <tr className="glass-inset">
                            <td colSpan={8} className="p-3.5">
                              <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                                {(row.product_groups ?? []).map((pg) => (
                                  <div key={pg.product_group} className={`${subCardCls} p-2.5 space-y-1`}>
                                    <div className="flex justify-between text-[11px]">
                                      <span className={`font-bold ${textMain}`}>{pg.product_group}</span>
                                      <span className="text-[#0A84FF] font-semibold tabular-nums">{fa1(pg.coverage_pct)}٪</span>
                                    </div>
                                    <div className={`text-[11px] tabular-nums ${textSub}`}>
                                      خرید کرده: {fa(pg.buying_vips)} · {fa(Math.round(pg.net_qty))} قلم کالا
                                    </div>
                                    <div className="flex justify-between text-[11px] tabular-nums">
                                      <span className={`${posText} font-semibold`}>{billions1(pg.net_rial)}</span>
                                      {pg.return_rial > 0 && <span className="text-[#FF453A]">-{billions1(pg.return_rial)}</span>}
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
              <table className="w-full text-xs text-right tabular-nums">
                <thead className={theadCls}>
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
                    <tr key={pg.product_group} className={`transition-colors ${rowHover}`}>
                      <td className={`py-3.5 px-4 font-bold ${textMain}`}>{pg.product_group}</td>
                      <td className="py-3.5 px-4 text-[#0A84FF] font-semibold tabular-nums">{fa(pg.buying_vips)} از {fa(pg.total_vips)}</td>
                      <td className="py-3.5 px-4 text-[#0A84FF] font-bold tabular-nums">{fa1(pg.coverage_pct)}٪</td>
                      <td className={`py-3.5 px-4 tabular-nums ${textMain}`}>{billions1(pg.gross_rial)}</td>
                      <td className="py-3.5 px-4 text-[#FF453A] tabular-nums">{billions1(pg.return_rial)}</td>
                      <td className={`py-3.5 px-4 ${posText} font-bold tabular-nums`}>{billions1(pg.net_rial)}</td>
                      <td className="py-3.5 px-4 text-[#BF5AF2] font-semibold tabular-nums">{fa(Math.round(pg.net_qty))}</td>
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
                className="glass-input w-full rounded-2xl pr-9 pl-3 py-2 text-xs placeholder:text-[var(--text-muted)]"
              />
            </div>

            <select className={selectCls} value={buyingStatus} onChange={(e) => { setBuyingStatus(e.target.value); setPage(0) }}>
              <option className={optionCls} value="all">همه وضعیت‌های خرید</option>
              <option className={optionCls} value="buying">خرید کرده</option>
              <option className={optionCls} value="non_buying">بدون خرید</option>
              <option className={optionCls} value="has_returns">دارای مرجوعی</option>
            </select>

            <select className={selectCls} value={sort} onChange={(e) => { setSort(e.target.value); setPage(0) }}>
              <option className={optionCls} value="net_rial">مرتب‌سازی: فروش خالص</option>
              <option className={optionCls} value="net_qty">مرتب‌سازی: تعداد کالای خالص</option>
              <option className={optionCls} value="return_rial">مرتب‌سازی: بیشترین مرجوعی</option>
              <option className={optionCls} value="last_purchase">مرتب‌سازی: آخرین خرید</option>
              <option className={optionCls} value="active_groups">مرتب‌سازی: تنوع گروه کالا</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right tabular-nums">
              <thead className={theadCls}>
                <tr className={`border-b ${borderHead}`}>
                  <th className="py-3.5 px-4">فروشگاه / کد</th>
                  <th className="py-3.5 px-4">سطح</th>
                  <th className="py-3.5 px-4">شعبه</th>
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
                  <tr key={c.customer_code} className={`transition-colors ${rowHover}`}>
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        onClick={() => openCustomer?.(c.customer_code)}
                        className="text-right group cursor-pointer"
                      >
                        <div className={`font-bold group-hover:text-[#0A84FF] flex items-center gap-1 ${textMain}`}>
                          {c.customer_name}
                          <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                        </div>
                        <div className={`text-[11px] font-mono tabular-nums ${textSub}`}>{c.customer_code}</div>
                      </button>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          c.vip_tier === 'VIP+' ? 'bg-[#FF9F0A]/15 text-[#FF9F0A]' : 'bg-[#0A84FF]/15 text-[#0A84FF]'
                        }`}
                      >
                        {c.vip_tier}
                      </span>
                    </td>
                    <td className={`py-3.5 px-4 ${textMain}`}>{c.branch}</td>
                    <td className="py-3.5 px-4">
                      {c.trade_supervisor ? (
                        <button type="button" onClick={() => openSupervisor?.('vip', c.trade_supervisor)} className={`font-semibold hover:text-[#0A84FF] cursor-pointer transition-colors ${textMain}`} title="مشاهده پروفایل سرپرست">
                          {c.trade_supervisor}
                        </button>
                      ) : '—'}
                    </td>
                    <td className="py-3.5 px-4">
                      {c.sales_supervisor ? (
                        <button type="button" onClick={() => openSupervisor?.('sales', c.sales_supervisor)} className={`font-semibold hover:text-[#0A84FF] cursor-pointer transition-colors ${textMain}`} title="مشاهده پروفایل سرپرست">
                          {c.sales_supervisor}
                        </button>
                      ) : '—'}
                    </td>
                    <td className={`py-3.5 px-4 tabular-nums ${textMain}`}>{formatJDate(c.last_purchase_date)}</td>
                    <td className="py-3.5 px-4 text-[#0A84FF] font-semibold tabular-nums">{fa(c.active_groups_count)} از ۱۰</td>
                    <td className="py-3.5 px-4 text-[#FF453A] tabular-nums">{c.return_rial > 0 ? billions1(c.return_rial) : '—'}</td>
                    <td className={`py-3.5 px-4 ${posText} font-bold tabular-nums`}>{billions1(c.net_rial)}</td>
                    <td className={`py-3.5 px-4 tabular-nums ${textMain}`}>{billions1(c.gross_rial)}</td>
                    <td className="py-3.5 px-4 text-[#BF5AF2] font-semibold tabular-nums">{fa(Math.round(c.net_qty))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={`flex items-center justify-between pt-2 text-xs ${textSub}`}>
            <span className="tabular-nums">مجموع: {fa(customers.data?.total ?? 0)} مشتری</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="glass-pill px-3.5 py-1.5 rounded-full disabled:opacity-40 cursor-pointer font-bold text-[var(--text-primary)] hover:bg-[#0A84FF]/15"
              >
                قبلی
              </button>
              <span className={`font-bold tabular-nums ${textMain}`}>صفحه {fa(page + 1)}</span>
              <button
                type="button"
                disabled={(page + 1) * limit >= (customers.data?.total ?? 0)}
                onClick={() => setPage((p) => p + 1)}
                className="glass-pill px-3.5 py-1.5 rounded-full disabled:opacity-40 cursor-pointer font-bold text-[var(--text-primary)] hover:bg-[#0A84FF]/15"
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
