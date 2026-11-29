import { useMemo, useState } from 'react'
import { Crown, Users, TrendingUp, Undo2, Package, Search, ChevronDown, ChevronLeft, RotateCcw, ExternalLink } from 'lucide-react'
import { useApi } from './api'
import { billions1, fa, fa1, monthLabel } from './format'

const cardCls =
  'bg-[#0F1412]/90 backdrop-blur-xl border border-white/[0.06] shadow-[0_8px_32px_rgba(0,0,0,0.36)] rounded-2xl'

function formatJDate(d) {
  if (!d) return '—'
  const s = String(d)
  if (s.length !== 8) return fa(s)
  return `${fa(s.slice(0, 4))}/${fa(s.slice(4, 6))}/${fa(s.slice(6, 8))}`
}

export default function VipCustomersPage({ core = 'kg', openCustomer }) {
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
  const [page, setPage] = useState(0)
  const [expandedRow, setExpandedRow] = useState(null)
  const limit = 50

  const filters = useApi('/vip/filters', { core })

  const commonParams = useMemo(
    () => ({
      core,
      month,
      vip_tier: vipTier,
      trade_supervisor: tradeSup,
      branch,
      sales_supervisor: salesSup,
      main_group: mainGroup,
    }),
    [core, month, vipTier, tradeSup, branch, salesSup, mainGroup],
  )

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
  const matrix = summary.data?.matrix ?? []
  const productGroups = summary.data?.product_groups ?? []
  const fData = filters.data ?? {}

  const selectCls =
    'bg-[#090C0B] border border-white/10 rounded-xl px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500/50'

  if (filters.data && filters.data.ready === false) {
    return (
      <div className={`${cardCls} p-8 text-center space-y-2`} dir="rtl">
        <Crown className="w-8 h-8 text-amber-400 mx-auto" />
        <h3 className="text-sm font-bold text-slate-100">فهرست مشتریان VIP هنوز بارگذاری نشده است</h3>
        <p className="text-xs text-slate-400">لطفاً ابتدا فایل اکسل VIP را با ابزار بارگذاری وارد دیتابیس کنید.</p>
      </div>
    )
  }

  return (
    <div className="space-y-5" dir="rtl">
      {/* Filter Bar */}
      <div className={`${cardCls} p-4`}>
        <div className="flex flex-wrap items-center gap-2.5">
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
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-white/5 hover:bg-white/10 text-slate-300 transition-colors cursor-pointer mr-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            بازنشانی
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className={`${cardCls} p-4 space-y-1`}>
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>کل اشتراکات VIP</span>
            <Crown className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-xl font-bold text-slate-100">{fa(k.total_vips ?? 0)}</div>
          <div className="text-[11px] text-slate-400">
            VIP+: <span className="text-amber-400 font-semibold">{fa(k.vip_plus_count ?? 0)}</span> · VIP:{' '}
            <span className="text-cyan-400 font-semibold">{fa(k.vip_count ?? 0)}</span>
          </div>
        </div>

        <div className={`${cardCls} p-4 space-y-1`}>
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>مشتریان خرید کرده</span>
            <Users className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-xl font-bold text-cyan-400">{fa(k.buying_vips ?? 0)}</div>
          <div className="text-[11px] text-slate-400">
            بدون خرید: <span className="text-slate-300">{fa(k.non_buying_vips ?? 0)}</span>
          </div>
        </div>

        <div className={`${cardCls} p-4 space-y-1`}>
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>درصد پوشش VIP</span>
            <TrendingUp className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-xl font-bold text-blue-400">{fa1(k.coverage_pct ?? 0)}٪</div>
          <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div className="h-full bg-blue-400 rounded-full" style={{ width: `${Math.min(100, k.coverage_pct ?? 0)}%` }} />
          </div>
        </div>

        <div className={`${cardCls} p-4 space-y-1`}>
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>فروش ناخالص</span>
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-xl font-bold text-emerald-400">{billions1(k.gross_rial ?? 0)}</div>
          <div className="text-[11px] text-slate-400">{fa(Math.round(k.gross_qty ?? 0))} کارتن</div>
        </div>

        <div className={`${cardCls} p-4 space-y-1`}>
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>مرجوعی VIP</span>
            <Undo2 className="w-4 h-4 text-rose-400" />
          </div>
          <div className="text-xl font-bold text-rose-400">{billions1(k.return_rial ?? 0)}</div>
          <div className="text-[11px] text-rose-300/80">
            {fa1(k.return_pct ?? 0)}٪ ناخالص · {fa(Math.round(k.return_qty ?? 0))} کارتن
          </div>
        </div>

        <div className={`${cardCls} p-4 space-y-1`}>
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>فروش خالص (پس از مرجوعی)</span>
            <Package className="w-4 h-4 text-violet-400" />
          </div>
          <div className="text-xl font-bold text-emerald-300">{billions1(k.net_rial ?? 0)}</div>
          <div className="text-[11px] text-violet-400 font-medium">{fa(Math.round(k.net_qty ?? 0))} کارتن خالص</div>
        </div>
      </div>

      {/* Tier & Trade Supervisor Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className={`${cardCls} p-4 space-y-3`}>
          <h3 className="text-xs font-bold text-slate-200">مقایسه سطوح VIP و VIP+</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {tierSplit.map((t) => (
              <div key={t.name} className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.05] space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-lg ${t.name === 'VIP+' ? 'bg-amber-500/15 text-amber-400' : 'bg-cyan-500/15 text-cyan-400'}`}>
                    {t.name}
                  </span>
                  <span className="text-xs text-blue-400 font-semibold">پوشش {fa1(t.coverage_pct)}٪</span>
                </div>
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>خرید کرده: {fa(t.buying_vips)} از {fa(t.total_vips)}</span>
                  <span className="text-violet-400">{fa(Math.round(t.net_qty))} کارتن</span>
                </div>
                <div className="flex justify-between text-xs pt-1 border-t border-white/5">
                  <span className="text-emerald-400 font-semibold">خالص: {billions1(t.net_rial)}</span>
                  <span className="text-rose-400">مرجوعی: {billions1(t.return_rial)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className={`${cardCls} p-4 space-y-3`}>
          <h3 className="text-xs font-bold text-slate-200">عملکرد به تفکیک سرپرست ترید</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {tradeSplit.map((t) => (
              <div key={t.name} className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.05] space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-100">{t.name}</span>
                  <span className="text-xs text-blue-400 font-semibold">پوشش {fa1(t.coverage_pct)}٪</span>
                </div>
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>خرید کرده: {fa(t.buying_vips)} از {fa(t.total_vips)}</span>
                  <span className="text-violet-400">{fa(Math.round(t.net_qty))} کارتن</span>
                </div>
                <div className="flex justify-between text-xs pt-1 border-t border-white/5">
                  <span className="text-emerald-400 font-semibold">خالص: {billions1(t.net_rial)}</span>
                  <span className="text-rose-400">مرجوعی: {billions1(t.return_rial)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setTab('matrix')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
            tab === 'matrix' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-white/5 text-slate-400 hover:text-slate-200'
          }`}
        >
          ماتریس پوشش و فروش VIP
        </button>
        <button
          type="button"
          onClick={() => setTab('customers')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
            tab === 'customers' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-white/5 text-slate-400 hover:text-slate-200'
          }`}
        >
          فهرست مشتریان VIP ({fa(k.total_vips ?? 0)})
        </button>
      </div>

      {tab === 'matrix' && (
        <div className="space-y-4">
          <div className={`${cardCls} p-4 space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-slate-100">جدول پوشش و فروش بر اساس گروه‌بندی اکسل</h3>
              <div className="flex items-center gap-1.5 bg-[#090C0B] p-1 rounded-xl border border-white/10">
                {[
                  ['trade_supervisor', 'سرپرست ترید'],
                  ['branch', 'شعبه'],
                  ['sales_supervisor', 'سرپرست فروش'],
                ].map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => { setGroupBy(val); setExpandedRow(null) }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      groupBy === val ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-slate-200'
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
                  <tr className="border-b border-white/10 text-slate-400">
                    <th className="py-2.5 px-3">نام</th>
                    <th className="py-2.5 px-3">کل اشتراکات</th>
                    <th className="py-2.5 px-3">خرید کرده</th>
                    <th className="py-2.5 px-3">درصد پوشش</th>
                    <th className="py-2.5 px-3">فروش ناخالص</th>
                    <th className="py-2.5 px-3">مرجوعی</th>
                    <th className="py-2.5 px-3">فروش خالص</th>
                    <th className="py-2.5 px-3">کارتن خالص</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {matrix.map((row) => {
                    const isOpen = expandedRow === row.name
                    return (
                      <>
                        <tr
                          key={row.name}
                          onClick={() => setExpandedRow(isOpen ? null : row.name)}
                          className="hover:bg-white/[0.03] cursor-pointer transition-colors"
                        >
                          <td className="py-2.5 px-3 font-semibold text-slate-100 flex items-center gap-1.5">
                            {isOpen ? <ChevronDown className="w-3.5 h-3.5 text-emerald-400" /> : <ChevronLeft className="w-3.5 h-3.5 text-slate-500" />}
                            {row.name}
                          </td>
                          <td className="py-2.5 px-3 text-slate-300">{fa(row.total_vips)}</td>
                          <td className="py-2.5 px-3 text-cyan-400 font-medium">{fa(row.buying_vips)}</td>
                          <td className="py-2.5 px-3 text-blue-400 font-semibold">{fa1(row.coverage_pct)}٪</td>
                          <td className="py-2.5 px-3 text-slate-300">{billions1(row.gross_rial)}</td>
                          <td className="py-2.5 px-3 text-rose-400">{billions1(row.return_rial)}</td>
                          <td className="py-2.5 px-3 text-emerald-400 font-semibold">{billions1(row.net_rial)}</td>
                          <td className="py-2.5 px-3 text-violet-400">{fa(Math.round(row.net_qty))}</td>
                        </tr>
                        {isOpen && (
                          <tr key={`${row.name}-pg`} className="bg-black/30">
                            <td colSpan={8} className="p-3">
                              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                                {(row.product_groups ?? []).map((pg) => (
                                  <div key={pg.product_group} className="p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.06] space-y-1">
                                    <div className="flex justify-between text-[11px]">
                                      <span className="font-bold text-slate-200">{pg.product_group}</span>
                                      <span className="text-blue-400">{fa1(pg.coverage_pct)}٪</span>
                                    </div>
                                    <div className="text-[11px] text-slate-400">
                                      خرید کرده: {fa(pg.buying_vips)} · {fa(Math.round(pg.net_qty))} کارتن
                                    </div>
                                    <div className="flex justify-between text-[11px]">
                                      <span className="text-emerald-400">{billions1(pg.net_rial)}</span>
                                      {pg.return_rial > 0 && <span className="text-rose-400">-{billions1(pg.return_rial)}</span>}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </td>
                          </tr>
                        )}
                      </>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* 10 Product Groups Overview */}
          <div className={`${cardCls} p-4 space-y-3`}>
            <h3 className="text-sm font-bold text-slate-100">پوشش و فروش ۱۰ گروه کالایی VIP</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead>
                  <tr className="border-b border-white/10 text-slate-400">
                    <th className="py-2 px-3">گروه کالا</th>
                    <th className="py-2 px-3">خرید کرده</th>
                    <th className="py-2 px-3">درصد پوشش</th>
                    <th className="py-2 px-3">فروش ناخالص</th>
                    <th className="py-2 px-3">مرجوعی</th>
                    <th className="py-2 px-3">فروش خالص</th>
                    <th className="py-2 px-3">کارتن خالص</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {productGroups.map((pg) => (
                    <tr key={pg.product_group} className="hover:bg-white/[0.02]">
                      <td className="py-2 px-3 font-semibold text-slate-100">{pg.product_group}</td>
                      <td className="py-2 px-3 text-cyan-400">{fa(pg.buying_vips)} از {fa(pg.total_vips)}</td>
                      <td className="py-2 px-3 text-blue-400 font-semibold">{fa1(pg.coverage_pct)}٪</td>
                      <td className="py-2 px-3 text-slate-300">{billions1(pg.gross_rial)}</td>
                      <td className="py-2 px-3 text-rose-400">{billions1(pg.return_rial)}</td>
                      <td className="py-2 px-3 text-emerald-400 font-semibold">{billions1(pg.net_rial)}</td>
                      <td className="py-2 px-3 text-violet-400">{fa(Math.round(pg.net_qty))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'customers' && (
        <div className={`${cardCls} p-4 space-y-3`}>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(0) }}
                placeholder="جستجوی نام فروشگاه یا کد مشتری…"
                className="w-full bg-[#090C0B] border border-white/10 rounded-xl pr-9 pl-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-emerald-500/50"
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
              <option value="net_qty">مرتب‌سازی: کارتن خالص</option>
              <option value="return_rial">مرتب‌سازی: بیشترین مرجوعی</option>
              <option value="last_purchase">مرتب‌سازی: آخرین خرید</option>
              <option value="active_groups">مرتب‌سازی: تنوع گروه کالا</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="py-2.5 px-3">فروشگاه / کد</th>
                  <th className="py-2.5 px-3">سطح</th>
                  <th className="py-2.5 px-3">شعبه</th>
                  <th className="py-2.5 px-3">سرپرست ترید</th>
                  <th className="py-2.5 px-3">سرپرست فروش</th>
                  <th className="py-2.5 px-3">آخرین خرید</th>
                  <th className="py-2.5 px-3">تنوع گروه</th>
                  <th className="py-2.5 px-3">مرجوعی</th>
                  <th className="py-2.5 px-3">فروش خالص</th>
                  <th className="py-2.5 px-3">کارتن خالص</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {(customers.data?.items ?? []).map((c) => (
                  <tr key={c.customer_code} className="hover:bg-white/[0.03]">
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => openCustomer?.(c.customer_code)}
                        className="text-right group cursor-pointer"
                      >
                        <div className="font-semibold text-slate-100 group-hover:text-emerald-400 flex items-center gap-1">
                          {c.customer_name}
                          <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">{c.customer_code}</div>
                      </button>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className={`px-2 py-0.5 rounded-lg text-[11px] font-bold ${c.vip_tier === 'VIP+' ? 'bg-amber-500/15 text-amber-400' : 'bg-cyan-500/15 text-cyan-400'}`}>
                        {c.vip_tier}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-300">{c.branch}</td>
                    <td className="py-2.5 px-3 text-slate-300">{c.trade_supervisor}</td>
                    <td className="py-2.5 px-3 text-slate-300">{c.sales_supervisor}</td>
                    <td className="py-2.5 px-3 text-slate-300">{formatJDate(c.last_purchase_date)}</td>
                    <td className="py-2.5 px-3 text-blue-400">{fa(c.active_groups_count)} از ۱۰</td>
                    <td className="py-2.5 px-3 text-rose-400">{c.return_rial > 0 ? billions1(c.return_rial) : '—'}</td>
                    <td className="py-2.5 px-3 text-emerald-400 font-semibold">{billions1(c.net_rial)}</td>
                    <td className="py-2.5 px-3 text-violet-400">{fa(Math.round(c.net_qty))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between pt-2 text-xs text-slate-400">
            <span>مجموع: {fa(customers.data?.total ?? 0)} مشتری</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-40 cursor-pointer"
              >
                قبلی
              </button>
              <span>صفحه {fa(page + 1)}</span>
              <button
                type="button"
                disabled={(page + 1) * limit >= (customers.data?.total ?? 0)}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-40 cursor-pointer"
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
