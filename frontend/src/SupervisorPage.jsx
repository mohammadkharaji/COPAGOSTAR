import { useMemo, useState } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Award, Calendar, CircleDollarSign, Package, Percent, RotateCcw, TrendingUp, UserRound, Users } from 'lucide-react'
import { useApi } from './api'
import { useAppearance } from './AppearanceContext'
import { billions1, dayLabel, fa, fa1, fa2, monthName } from './format'
import { AppleCard, AppleKpiCard, ChartTip, pct, rial, Status, Table } from './ui'
import { PIE_COLORS, SplitPie, dash } from './VisitorPage'
import { ReturnsProfileCard, returnsArg } from './ReturnsPage'

const billions = (v) => v / 1e9

export function SupervisorList({ p, openSupervisor }) {
  const { isDark } = useAppearance()
  const r = useApi('/supervisor/list', p)
  const trade = useApi('/supervisor/vip-list', p, p.core !== 'ch')
  return (
    <div className="w-full max-w-[1600px] mx-auto space-y-5">
      <Status state={r}>{(j) => {
        const rows = j.supervisors ?? []
        const sales = rows.reduce((s, x) => s + x.sales_rial, 0)
        const top = rows.slice(0, 15).map((x) => ({ ...x, label: x.name, gross: billions(x.sales_rial) }))
        return (
          <>
            <div data-tour="supervisor-summary" className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5 sm:gap-3 w-full">
              <AppleKpiCard label="تعداد سرپرست فروش" value={fa(rows.length)} unit="نفر" icon={Users} tone="teal" />
              <AppleKpiCard label="جمع فروش عادی" value={billions1(sales)} unit="میلیارد ریال" icon={CircleDollarSign} tone="green" />
              <AppleKpiCard label="جمع تعداد کالا" value={fa(Math.round(rows.reduce((s, x) => s + (x.sum_qty || 0), 0)))} unit="قلم کالا" icon={Package} tone="violet" />
              <AppleKpiCard label="میانگین فروش هر سرپرست" value={rows.length ? billions1(sales / rows.length) : '—'} unit="میلیارد ریال" icon={TrendingUp} tone="blue" />
              <AppleKpiCard label="تعداد ویزیتورهای فعال" value={fa(rows.reduce((s, x) => s + (x.visitor_count || 0), 0))} unit="ویزیتور" icon={UserRound} tone="amber" />
              <AppleKpiCard label="مشتریان خریدار" value={fa(rows.reduce((s, x) => s + (x.buying_customers || 0), 0))} unit="مشتری" icon={Award} tone="pink" />
            </div>

            <div data-tour="supervisor-chart">
              <AppleCard title="سرپرستان فروش برتر — ۱۵ مورد" subtitle="فروش عادی به میلیارد ریال" badge="۱۵ نفر برتر">
                {/* Mobile horizontal ranked bars */}
                <div className="sm:hidden space-y-2 mt-1">
                  {(() => {
                    const maxGross = Math.max(...top.map((x) => x.gross || 0), 1)
                    return top.map((x, idx) => {
                      const pctW = Math.max(4, Math.round(((x.gross || 0) / maxGross) * 100))
                      return (
                        <button
                          key={x.name || idx}
                          type="button"
                          onClick={() => openSupervisor('sales', x.name)}
                          className={`w-full text-right rounded-xl px-3 py-2 border transition-colors cursor-pointer ${
                            isDark
                              ? 'bg-white/[0.02] border-white/[0.06] active:bg-white/[0.06]'
                              : 'bg-slate-50/80 border-slate-200/70 active:bg-slate-100'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                            <span className={`font-bold truncate min-w-0 ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                              {fa(idx + 1)}. {x.name}
                            </span>
                            <span className="tabular-nums font-extrabold text-teal-400 whitespace-nowrap shrink-0">
                              {billions1(x.sales_rial)} م.ر
                            </span>
                          </div>
                          <div className={`h-2 w-full rounded-full overflow-hidden ${isDark ? 'bg-white/[0.06]' : 'bg-slate-200/80'}`}>
                            <div
                              className="h-full rounded-full bg-gradient-to-l from-teal-400 to-teal-600"
                              style={{ width: `${pctW}%` }}
                            />
                          </div>
                        </button>
                      )
                    })
                  })()}
                </div>

                {/* Desktop / Tablet vertical bar chart */}
                <div className="hidden sm:block h-80 w-full mt-2" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={top} margin={{ top: 8, right: 8, left: 8, bottom: 28 }}>
                      <defs>
                        <linearGradient id="supTopBar" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#14B8A6" />
                          <stop offset="100%" stopColor="#0F766E" />
                        </linearGradient>
                      </defs>
                      <CartesianGrid vertical={false} stroke={isDark ? 'rgba(255,255,255,0.06)' : '#E5E5EA'} strokeDasharray="3 3" />
                      <XAxis dataKey="label" reversed tickLine={false} axisLine={false} interval={0} angle={-25} textAnchor="end" height={74} tickFormatter={(v) => (v && v.length > 18 ? `${v.slice(0, 17)}…` : v)} tick={{ fill: isDark ? '#94A3B8' : '#86868B', fontSize: 11, fontFamily: 'Vazirmatn' }} />
                      <YAxis orientation="right" tickFormatter={(v) => fa(v)} tickLine={false} axisLine={false} width={55} tick={{ fill: isDark ? '#94A3B8' : '#86868B', fontSize: 12, fontFamily: 'Vazirmatn' }} />
                      <Tooltip content={<ChartTip unit="میلیارد ریال" />} cursor={{ fill: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)' }} />
                      <Bar dataKey="gross" name="فروش عادی" fill="url(#supTopBar)" radius={[6, 6, 0, 0]} maxBarSize={32} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </AppleCard>
            </div>

            <div data-tour="supervisor-table">
              <AppleCard title="جدول سرپرستان فروش" subtitle="برای دیدن پروفایل روی ردیف کلیک کنید؛ مرتب‌سازی روی هر سرتیتر">
              <Table name="جدول-سرپرستان" rows={rows} onRow={(x) => openSupervisor('sales', x.name)} columns={[
                { label: 'رتبه', render: (x) => fa(x.rank), value: (x) => x.rank },
                { label: 'نام سرپرست', render: (x) => <span className="font-semibold">{x.name}</span>, value: (x) => x.name },
                { label: 'تعداد ویزیتور', render: (x) => fa(x.visitor_count), value: (x) => x.visitor_count },
                { label: 'تعداد شعبه', render: (x) => fa(x.branch_count), value: (x) => x.branch_count },
                { label: 'فروش عادی (ریال)', render: (x) => <span className="tabular-nums font-bold text-emerald-500">{rial(x.sales_rial)}</span>, value: (x) => x.sales_rial },
                { label: 'فروش خالص (ریال)', render: (x) => <span className="tabular-nums font-medium">{rial(x.net_rial)}</span>, value: (x) => x.net_rial },
                { label: 'تعداد قلم کالا', render: (x) => <span className="tabular-nums font-bold text-violet-400">{fa(Math.round(x.sum_qty || 0))}</span>, value: (x) => x.sum_qty || 0 },
                { label: 'تعداد فاکتور', render: (x) => fa(x.invoices), value: (x) => x.invoices },
                { label: 'میانگین سطر فاکتور', render: (x) => <span className="tabular-nums font-semibold text-teal-500">{fa2(x.avg_lines_per_invoice)}</span>, value: (x) => x.avg_lines_per_invoice ?? -1 },
                { label: 'میانگین فاکتور روزانه ویزیتور', render: (x) => <span className="tabular-nums font-semibold text-sky-500">{fa2(x.avg_daily_invoices)}</span>, value: (x) => x.avg_daily_invoices ?? -1 },
                { label: 'مشتری فعال', render: (x) => fa(x.buying_customers), value: (x) => x.buying_customers },
                { label: 'سهم فروش', render: (x) => pct(x.share, 2), value: (x) => x.share * 100, unit: '٪' },
                { label: 'درصد مرجوعی', render: (x) => pct(x.return_percent, 2), value: (x) => x.return_percent * 100, unit: '٪' },
                { label: 'آخرین فروش', render: (x) => x.last_sale ?? '—', value: (x) => x.last_sale ?? '' },
              ]} />
            </AppleCard>
            </div>
          </>
        )
      }}</Status>

      {p.core !== 'ch' && trade.data?.trade?.length ? (
        <AppleCard title="سرپرستان ترید (فهرست VIP)" subtitle="از فایل VIP؛ با کلیک روی هر ردیف پروفایل سرپرست باز می‌شود" badge={`${fa(trade.data.trade.length)} سرپرست`}>
          <MiniTable rows={trade.data.trade} columns={tradeColumns} onRow={(x) => openSupervisor('vip', x.name)} empty="سرپرست ترید در فهرست VIP ثبت نشده است." />
        </AppleCard>
      ) : null}
    </div>
  )
}

const tradeColumns = [
  { label: 'رتبه', render: (x) => <RankBadge rank={x.rank} />, value: (x) => x.rank },
  { label: 'سرپرست ترید', render: (x) => <span className="font-bold">{x.name}</span>, value: (x) => String(x.name ?? '') },
  { label: 'مشتریان VIP', render: (x) => fa(x.total_vips), value: (x) => x.total_vips },
  { label: 'خرید کرده', render: (x) => fa(x.buying_vips), value: (x) => x.buying_vips },
  { label: 'پوشش', render: (x) => <span className="tabular-nums text-sky-500 font-semibold">{fa(Math.round(x.coverage_pct))}٪</span>, value: (x) => x.coverage_pct },
  { label: 'فروش ناخالص', render: (x) => <MoneyCell value={x.gross_rial} />, value: (x) => x.gross_rial },
  { label: 'مرجوعی', render: (x) => <span className="tabular-nums text-rose-500">{billions(x.return_rial).toFixed(1)}</span>, value: (x) => x.return_rial },
  { label: 'فروش خالص', render: (x) => <MoneyCell value={x.net_rial} />, value: (x) => x.net_rial },
]

function RankList({ rows, onRow, empty, sub = (x) => `${fa(x.invoices ?? 0)} فاکتور` }) {
  const { isDark } = useAppearance()
  if (!rows.length) return <div className={`py-10 text-center text-xs ${isDark ? 'text-slate-500' : 'text-[#86868B]'}`}>{empty}</div>
  const max = Math.max(...rows.map((r) => r.sales_rial || 0), 1)
  return (
    <ul className="space-y-2 max-h-[460px] overflow-y-auto pl-1 exec-hover-scrollbar">
      {rows.map((r, i) => (
        <li key={`${i}-${r.code ?? r.name}`}>
          <button
            type="button"
            onClick={() => onRow?.(r)}
            className={`w-full text-right rounded-2xl border px-3.5 py-2.5 transition-colors ${
              isDark ? 'bg-white/[0.03] border-white/[0.07] hover:bg-white/[0.06]' : 'bg-slate-50/80 border-slate-200/80 hover:bg-white'
            } ${onRow ? 'cursor-pointer' : 'cursor-default'}`}
          >
            <div className="flex items-center gap-3">
              <RankBadge rank={r.rank ?? i + 1} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-bold truncate">{r.name ?? '—'}</span>
                  <span className="tabular-nums font-extrabold text-emerald-500 shrink-0">{billions1(r.sales_rial ?? 0)}</span>
                </div>
                <div className={`mt-2 h-1.5 rounded-full overflow-hidden ${isDark ? 'bg-white/10' : 'bg-black/[0.06]'}`}>
                  <div className="h-full rounded-full bg-gradient-to-l from-emerald-500 to-teal-400" style={{ width: `${Math.max(3, ((r.sales_rial || 0) / max) * 100)}%` }} />
                </div>
                <div className={`mt-1.5 flex items-center justify-between gap-2 text-xs ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>
                  <span className="font-mono" dir="ltr">{r.code ?? ''}</span>
                  <span className="truncate">{sub(r)}{r.last_sale ? ` · ${r.last_sale}` : ''}</span>
                </div>
              </div>
            </div>
          </button>
        </li>
      ))}
    </ul>
  )
}

function GroupCoverage({ rows }) {
  const { isDark } = useAppearance()
  const line = isDark ? 'border-white/[0.06]' : 'border-slate-200/80'
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
      {rows.map((g) => (
        <div key={g.name} className={`rounded-2xl border p-3.5 space-y-2.5 ${isDark ? 'bg-white/[0.03] border-white/[0.07]' : 'bg-slate-50/80 border-slate-200/80'}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-sm truncate">{g.name}</span>
            <span className="tabular-nums font-extrabold text-sky-500">{fa1(g.coverage_pct)}٪</span>
          </div>
          <div className={`h-1.5 rounded-full overflow-hidden ${isDark ? 'bg-white/10' : 'bg-black/[0.06]'}`}>
            <div className="h-full rounded-full bg-sky-500" style={{ width: `${Math.min(100, g.coverage_pct)}%` }} />
          </div>
          <div className={`flex justify-between text-xs ${isDark ? 'text-slate-400' : 'text-[#86868B]'}`}>
            <span>خرید کرده: {fa(g.buying_vips)} از {fa(g.total_vips)}</span>
            <span className="tabular-nums text-violet-500 font-semibold">{fa(Math.round(g.net_qty))} قلم</span>
          </div>
          <div className={`flex justify-between text-xs pt-2 border-t ${line}`}>
            <span className="tabular-nums font-bold text-emerald-500">خالص: {billions1(g.net_rial)}</span>
            <span className="tabular-nums text-rose-500">مرجوعی: {billions1(g.return_rial)}</span>
          </div>
        </div>
      ))}
    </div>
  )
}

function RankBadge({ rank }) {
  const medal = rank === 1 ? 'bg-amber-400/20 text-amber-300 border-amber-400/40'
    : rank === 2 ? 'bg-slate-300/20 text-slate-200 border-slate-300/40'
    : rank === 3 ? 'bg-amber-700/20 text-amber-500 border-amber-600/40'
    : 'bg-black/[0.04] dark:bg-white/[0.06] text-[#86868B] border-transparent'
  return (
    <span className={`inline-flex items-center justify-center min-w-[1.5rem] h-6 px-1.5 rounded-lg border text-xs font-bold tabular-nums ${medal}`}>
      {fa(rank)}
    </span>
  )
}

function MoneyCell({ value }) {
  return (
    <span className="tabular-nums font-bold text-emerald-500" title={`${fa(value)} ریال`}>
      {billions(value).toFixed(1)}
      <span className="text-xs font-normal opacity-70"> م.ر</span>
    </span>
  )
}

function MiniTable({ rows, columns, onRow, empty }) {
  const { isDark } = useAppearance()
  const [q, setQ] = useState('')
  const [sort, setSort] = useState({ i: null, dir: 'desc' })
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    let out = needle
      ? rows.filter((r) => columns.some((c) => String(c.value(r) ?? '').toLowerCase().includes(needle)))
      : rows
    if (sort.i !== null) {
      const c = columns[sort.i]
      const dir = sort.dir === 'asc' ? 1 : -1
      out = [...out].sort((a, b) => {
        const x = c.value(a), y = c.value(b)
        return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), 'fa')) * dir
      })
    }
    return out
  }, [rows, columns, q, sort])
  const toggleSort = (i) => setSort((s) => (s.i !== i ? { i, dir: 'desc' } : s.dir === 'desc' ? { i, dir: 'asc' } : { i: null, dir: 'desc' }))
  if (!rows.length) return <div className={`py-10 text-center text-xs ${isDark ? 'text-slate-500' : 'text-[#86868B]'}`}>{empty}</div>
  const mutedCls = isDark ? 'text-slate-400' : 'text-[#86868B]'
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="جستجو در جدول…"
          aria-label="جستجو در جدول"
          className={`flex-1 min-w-0 rounded-xl px-3 py-1.5 text-xs border-0 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 ${
            isDark ? 'bg-white/10 text-slate-100' : 'bg-black/[0.04] text-[#1D1D1F]'
          }`}
        />
        <span className={`text-xs tabular-nums shrink-0 ${mutedCls}`}>
          {q ? `${fa(shown.length)} از ${fa(rows.length)}` : fa(rows.length)}
        </span>
      </div>
      <div className="max-h-[420px] overflow-auto rounded-xl exec-hover-scrollbar">
        <table className="w-full text-xs text-right border-separate border-spacing-0">
          <thead className={`sticky top-0 z-10 ${isDark ? 'bg-[var(--sr-bg-surface)]' : 'bg-white'}`}>
            <tr>
              {columns.map((c, i) => (
                <th key={c.label} className={`py-2 px-2 font-semibold whitespace-nowrap border-b ${isDark ? 'border-white/10' : 'border-black/[0.06]'}`}>
                  <button type="button" onClick={() => toggleSort(i)} className={`inline-flex items-center gap-1 cursor-pointer ${sort.i === i ? 'text-emerald-500' : mutedCls}`}>
                    {c.label}
                    <span aria-hidden="true" className="text-xs">{sort.i === i ? (sort.dir === 'asc' ? '▲' : '▼') : '↕'}</span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((r, ri) => (
              <tr
                key={ri}
                onClick={onRow ? () => onRow(r) : undefined}
                className={`transition-colors ${onRow ? 'cursor-pointer' : ''} ${isDark ? 'hover:bg-white/[0.04]' : 'hover:bg-black/[0.02]'}`}
              >
                {columns.map((c) => (
                  <td key={c.label} className={`py-2.5 px-2 whitespace-nowrap border-b ${isDark ? 'border-white/[0.05]' : 'border-black/[0.04]'}`}>
                    {c.render(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!shown.length && <div className={`py-6 text-center text-xs ${mutedCls}`}>ردیفی با این جستجو پیدا نشد.</div>}
      </div>
    </div>
  )
}

export function SupervisorProfile({ p, kind, code, back, openCustomer, openReturns }) {
  const { isDark } = useAppearance()
  const r = useApi(`/supervisor/${kind}/${encodeURIComponent(code)}`, p)
  if (r.error) {
    return (
      <div className="w-full max-w-[1600px] mx-auto p-6">
        <div className="rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 p-5 text-sm flex items-center justify-between">
          <span>سرپرستی با این نام پیدا نشد.</span>
          <button type="button" className="px-4 py-2 rounded-xl bg-white border border-rose-200 text-rose-700 text-xs font-semibold" onClick={back}>
            بازگشت به فهرست
          </button>
        </div>
      </div>
    )
  }
  return (
    <div className="w-full max-w-[1600px] mx-auto space-y-5">
      <Status state={r}>{(j) => {
        const months = (j.months ?? []).map((m) => ({ ...m, gross: billions(m.sales_rial) }))
        const days = (j.days ?? []).map((d) => ({ ...d, gross: billions(d.sales_rial) }))
        const visitors = (j.visitors ?? []).map((x, idx) => ({ ...x, rank: idx + 1 }))
        const customers = (j.customers ?? []).map((x, idx) => ({ ...x, rank: idx + 1 }))
        const products = (j.products ?? []).map((x, idx) => ({ ...x, rank: idx + 1 }))
        return (
          <>
            {/* Hero Card */}
            <div data-tour="supervisor-summary" className={`rounded-2xl sm:rounded-3xl border transition-colors p-5 sm:p-6 overflow-hidden relative ${
              isDark
                ? 'bg-[var(--sr-bg-surface)] border-teal-500/20 shadow-[0_12px_40px_rgba(0,0,0,0.5)]'
                : 'bg-white/95 border-slate-200/90 shadow-[0_8px_30px_rgb(0,0,0,0.04)]'
            }`}>
              <div className="absolute top-0 right-0 left-0 h-1.5 bg-gradient-to-r from-teal-500 via-emerald-400 to-teal-600 opacity-80" />
              <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 pb-5 border-b border-white/5">
                <div className="flex items-center gap-3.5 sm:gap-4.5 flex-1 min-w-0">
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-700 flex items-center justify-center text-white shadow-xl shadow-teal-900/30">
                    <UserRound size={28} className="text-white" />
                  </div>
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                        isDark ? 'bg-teal-500/15 text-teal-400 border border-teal-500/25' : 'bg-teal-50 text-teal-700 border border-teal-200'
                      }`}>
                        پروفایل سرپرست {j.kind === 'vip' ? 'ترید (VIP)' : 'فروش'}
                      </span>
                    </div>
                    <h1 className={`text-xl sm:text-2xl lg:text-3xl font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      {j.name}
                    </h1>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0 flex-wrap">
                  <div className={`px-4 py-2.5 rounded-2xl border ${isDark ? 'bg-black/40 border-white/10' : 'bg-slate-50 border-slate-200'} flex items-center gap-3`}>
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                      <CircleDollarSign size={20} />
                    </div>
                    <div>
                      <span className={`text-xs block font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>فروش عادی دوره</span>
                      <span className={`text-base font-black tabular-nums ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                        {billions(j.sales_rial).toFixed(1)} <span className="text-xs font-normal">میلیارد ریال</span>
                      </span>
                    </div>
                  </div>
                  <div className={`px-4 py-2.5 rounded-2xl border ${isDark ? 'bg-black/40 border-white/10' : 'bg-slate-50 border-slate-200'} flex items-center gap-3`}>
                    <div className="w-9 h-9 rounded-xl bg-violet-500/15 text-violet-400 flex items-center justify-center shrink-0">
                      <Package size={20} />
                    </div>
                    <div>
                      <span className={`text-xs block font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>تعداد کالا</span>
                      <span className={`text-base font-black tabular-nums ${isDark ? 'text-violet-300' : 'text-violet-700'}`}>
                        {fa(Math.round(j.sum_qty || 0))} <span className="text-xs font-normal">قلم کالا</span>
                      </span>
                    </div>
                  </div>
                  <div className={`px-4 py-2.5 rounded-2xl border ${isDark ? 'bg-black/40 border-white/10' : 'bg-slate-50 border-slate-200'} flex items-center gap-3`}>
                    <div className="w-9 h-9 rounded-xl bg-teal-500/15 text-teal-400 flex items-center justify-center shrink-0">
                      <Users size={20} />
                    </div>
                    <div>
                      <span className={`text-xs block font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>ویزیتورها</span>
                      <span className={`text-base font-black tabular-nums ${isDark ? 'text-teal-300' : 'text-teal-700'}`}>
                        {fa(j.visitor_count)}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={back}
                    className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-bold transition-colors shrink-0 shadow-xs ${
                      isDark ? 'bg-white/10 hover:bg-white/15 text-slate-100 border border-white/10' : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200'
                    }`}
                  >
                    <span>← بازگشت به فهرست</span>
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3.5 pt-5">
                <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-black/30 border-white/5' : 'bg-slate-50/80 border-slate-200'}`}>
                  <span className={`text-xs block font-medium mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>فاکتورها</span>
                  <span className={`text-sm font-bold ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>{fa(j.invoices)} فقره</span>
                </div>
                <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-black/30 border-white/5' : 'bg-slate-50/80 border-slate-200'}`}>
                  <span className={`text-xs block font-medium mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>مشتری خریدار</span>
                  <span className={`text-sm font-bold ${isDark ? 'text-teal-300' : 'text-teal-700'}`}>{fa(j.buying_customers)}</span>
                </div>
                <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-black/30 border-white/5' : 'bg-slate-50/80 border-slate-200'}`}>
                  <span className={`text-xs block font-medium mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>بازه فروش</span>
                  <span className={`text-xs sm:text-sm font-medium block tabular-nums ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                    {j.first_sale ?? '—'} تا {j.last_sale ?? '—'}
                  </span>
                </div>
                <div className={`p-3.5 rounded-2xl border ${isDark ? 'bg-black/30 border-white/5' : 'bg-slate-50/80 border-slate-200'}`}>
                  <span className={`text-xs block font-medium mb-1.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>درصد مرجوعی</span>
                  <span className={`text-sm font-bold text-rose-500`}>{pct(j.return_percent, 2)}</span>
                </div>
              </div>
            </div>

            {/* KPI cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-2.5 sm:gap-3.5 w-full">
              <AppleKpiCard label="فروش عادی" value={rial(j.sales_rial)} unit={`${billions(j.sales_rial).toFixed(1)} میلیارد ریال`} icon={CircleDollarSign} tone="teal" />
              <AppleKpiCard label="ریال خالص" value={rial(j.net_rial)} unit="خالص از پروموشن و تخفیف" icon={Award} tone="green" />
              <AppleKpiCard label="تعداد کالا" value={fa(Math.round(j.sum_qty || 0))} unit="قلم کالا معادل فروش" icon={Package} tone="violet" />
              <AppleKpiCard label="فاکتور فروش" value={fa(j.invoices)} unit="فقره" icon={Calendar} tone="teal" />
              <AppleKpiCard label="مشتری خریدار" value={fa(j.buying_customers)} unit="مشتری یکتا" icon={Users} tone="green" />
              <AppleKpiCard label="میانگین هر فاکتور" value={dash(j.avg_invoice_rial)} unit="ریال" icon={TrendingUp} tone="blue" />
              <AppleKpiCard label="میانگین هر مشتری" value={dash(j.avg_customer_rial)} unit="ریال" icon={UserRound} tone="green" />
              <AppleKpiCard label="میانگین سطر فاکتور" value={fa2(j.avg_lines_per_invoice)} unit="سطر کالا در هر فاکتور" icon={Package} tone="teal" />
              <AppleKpiCard label="میانگین فاکتور روزانه ویزیتور" value={fa2(j.avg_daily_invoices)} unit="فاکتور در هر روز فعال" icon={Calendar} tone="blue" />
              <AppleKpiCard label="درصد مرجوعی" value={pct(j.return_percent, 2)} unit="نسبت به فروش عادی" icon={RotateCcw} tone="red" />
              {j.target_summary?.available && (
                <AppleKpiCard
                  label="تحقق تارگت ماهانه"
                  value={j.target_summary.achieved_pct != null ? pct(j.target_summary.achieved_pct, 1) : '—'}
                  unit={j.target_summary.target_rial ? `تارگت: ${rial(j.target_summary.target_rial)} ریال` : 'بدون تارگت'}
                  icon={Award}
                  tone={j.target_summary.status === 'ahead' ? 'green' : j.target_summary.status === 'near' ? 'amber' : 'red'}
                />
              )}
            </div>

            {/* Charts */}
            <div data-tour="supervisor-chart" className="grid grid-cols-1 lg:grid-cols-2 gap-5 w-full items-stretch">
              <AppleCard title="روند ماهانه فروش سرپرست" subtitle="میلیارد ریال" badge="ماهانه">
                <div className="h-72 w-full mt-2" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={months} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                      <defs>
                        <linearGradient id="supMonthly" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#14B8A6" />
                          <stop offset="100%" stopColor="#0F766E" />
                        </linearGradient>
                      </defs>
                      <CartesianGrid vertical={false} stroke={isDark ? 'rgba(255,255,255,0.06)' : '#E5E5EA'} strokeDasharray="3 3" />
                      <XAxis dataKey="year_month" reversed tickFormatter={monthName} tickLine={false} axisLine={false} tick={{ fill: isDark ? '#94A3B8' : '#86868B', fontSize: 12, fontFamily: 'Vazirmatn' }} />
                      <YAxis orientation="right" tickFormatter={(v) => fa(v)} tickLine={false} axisLine={false} width={55} tick={{ fill: isDark ? '#94A3B8' : '#86868B', fontSize: 12, fontFamily: 'Vazirmatn' }} />
                      <Tooltip content={<ChartTip labelFn={monthName} unit="میلیارد ریال" />} cursor={{ fill: isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)' }} />
                      <Bar dataKey="gross" name="فروش عادی" fill="url(#supMonthly)" radius={[6, 6, 0, 0]} maxBarSize={36} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </AppleCard>
              <AppleCard title="روند روزانه فروش سرپرست" subtitle="میلیارد ریال" badge="روزانه">
                {!days.length ? (
                  <div className={`text-center py-20 text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>در این بازه فروشی ثبت نشده است.</div>
                ) : (
                  <div className="h-72 w-full mt-2" dir="ltr">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={days} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                        <defs>
                          <linearGradient id="supDaily" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#14B8A6" stopOpacity={0.35} />
                            <stop offset="100%" stopColor="#14B8A6" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid vertical={false} stroke={isDark ? 'rgba(255,255,255,0.06)' : '#E5E5EA'} strokeDasharray="3 3" />
                        <XAxis dataKey="date" reversed tickFormatter={dayLabel} tickLine={false} axisLine={false} minTickGap={28} tick={{ fill: isDark ? '#94A3B8' : '#86868B', fontSize: 12, fontFamily: 'Vazirmatn' }} />
                        <YAxis orientation="right" tickFormatter={(v) => fa(v)} tickLine={false} axisLine={false} width={55} tick={{ fill: isDark ? '#94A3B8' : '#86868B', fontSize: 12, fontFamily: 'Vazirmatn' }} />
                        <Tooltip content={<ChartTip labelFn={dayLabel} unit="میلیارد ریال" />} />
                        <Area type="monotone" dataKey="gross" name="فروش عادی" stroke="#14B8A6" strokeWidth={2.5} fill="url(#supDaily)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </AppleCard>
            </div>

            {/* Splits */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4.5 w-full items-stretch">
              <SplitPie title="سهم شعبه‌ها" rows={j.branches} />
              <SplitPie title="سهم برندها" rows={j.brands} />
              <SplitPie title="سهم گرید مشتری" rows={j.grades} />
            </div>

            {/* Lists */}
            <div data-tour="supervisor-table" className="grid grid-cols-1 lg:grid-cols-2 gap-5 w-full items-start">
              {j.kind === 'vip' ? (
                <AppleCard title="سرپرستان فروش زیرمجموعه" subtitle="سرپرستان فروشی که مشتریان VIP این سرپرست ترید زیر آن‌ها هستند" badge={`${fa(j.sales_supervisors.length)} سرپرست`}>
                  <RankList rows={j.sales_supervisors} empty="سرپرست فروشی برای این سرپرست ترید ثبت نشده است." sub={(x) => `${fa(x.buying_vips)} از ${fa(x.total_vips)} مشتری خریدار`} />
                </AppleCard>
              ) : (
                <AppleCard title="ویزیتورهای تحت سرپرستی" subtitle="شاخص‌های عملکرد، میانگین سطر فاکتور و فاکتور روزانه به تفکیک ویزیتور" badge={`${fa(visitors.length)} ویزیتور`}>
                  <MiniTable
                    rows={visitors}
                    empty="ویزیتوری در این بازه فروش ندارد."
                    columns={[
                      { label: 'رتبه', render: (x) => <RankBadge rank={x.rank} />, value: (x) => x.rank },
                      { label: 'نام ویزیتور', render: (x) => <span className="font-bold">{x.name ?? x.code}</span>, value: (x) => String(x.name ?? x.code ?? '') },
                      { label: 'کد', render: (x) => <span className="font-mono text-xs" dir="ltr">{x.code}</span>, value: (x) => String(x.code ?? '') },
                      { label: 'فروش عادی', render: (x) => <MoneyCell value={x.sales_rial} />, value: (x) => x.sales_rial },
                      { label: 'فاکتور', render: (x) => fa(x.invoices), value: (x) => x.invoices },
                      { label: 'روز فعال', render: (x) => fa(x.active_days), value: (x) => x.active_days },
                      { label: 'میانگین سطر فاکتور', render: (x) => <span className="tabular-nums font-bold text-teal-500">{fa2(x.avg_lines_per_invoice)}</span>, value: (x) => x.avg_lines_per_invoice ?? -1 },
                      { label: 'میانگین فاکتور روزانه', render: (x) => <span className="tabular-nums font-bold text-sky-500">{fa2(x.avg_daily_invoices)}</span>, value: (x) => x.avg_daily_invoices ?? -1 },
                    ]}
                  />
                </AppleCard>
              )}
              <AppleCard title="مشتریان برتر" subtitle="۳۰ مشتری پرخرید؛ با کلیک روی هر ردیف پروفایل مشتری باز می‌شود" badge={`${fa(customers.length)} مشتری`}>
                <RankList rows={customers} onRow={(x) => openCustomer?.(x.code)} empty="مشتری‌ای در این بازه ثبت نشده است." />
              </AppleCard>
            </div>

            {j.kind === 'vip' && (
              <AppleCard title="پوشش گروه‌های کالایی VIP" subtitle="تعداد مشتری خریدار از کل مشتریان VIP این سرپرست" badge="۱۰ گروه">
                <GroupCoverage rows={j.product_groups} />
              </AppleCard>
            )}

            <AppleCard title="کالاهای برتر" subtitle="۱۵ کالای پرفروش" badge={`${fa(products.length)} کالا`}>
              <Table name={`کالاهای-سرپرست-${j.name}`} rows={products} columns={[
                { label: 'رتبه', render: (x) => fa(x.rank), value: (x) => x.rank },
                { label: 'نام کالا', render: (x) => <span className="font-bold">{x.name}</span>, value: (x) => String(x.name ?? '') },
                { label: 'فروش عادی', render: (x) => <span className="tabular-nums font-bold text-emerald-500">{rial(x.sales_rial)}</span>, value: (x) => x.sales_rial },
                { label: 'تعداد فروش', render: (x) => <span className="tabular-nums font-bold text-amber-400">{fa(x.qty)}</span>, value: (x) => x.qty },
              ]} />
            </AppleCard>

            {j.vip_summary && (
              <AppleCard title="خلاصهٔ VIP زیرمجموعه" subtitle="بر اساس فهرست مشتریان VIP">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <AppleKpiCard label="تعداد مشتری VIP" value={fa(j.vip_summary.vips)} unit="مشتری" tone="amber" />
                  <AppleKpiCard label="فروش ناخالص VIP" value={rial(j.vip_summary.gross_rial)} unit="ریال" tone="green" />
                  <AppleKpiCard label="فروش خالص VIP" value={rial(j.vip_summary.net_rial)} unit="ریال" tone="teal" />
                  <AppleKpiCard label="مرجوعی VIP" value={rial(j.vip_summary.return_rial)} unit="ریال" tone="red" />
                </div>
              </AppleCard>
            )}

            {j.dispatch_returns && (
              <ReturnsProfileCard
                data={j.dispatch_returns}
                entity="سرپرست"
                onOpen={j.dispatch_returns?.matched_names?.length ? () => openReturns?.(returnsArg('visitor', j.dispatch_returns.matched_names)) : undefined}
              />
            )}
          </>
        )
      }}</Status>
    </div>
  )
}

export function SupervisorPage({ p, arg, setArg, openCustomer, openReturns }) {
  const [kind, code = ''] = (arg ?? '').split('~')
  const kindOk = kind === 'sales' || kind === 'vip'
  const setKinded = (kind, c) => setArg(`${kind}~${c}`)
  if (kindOk && code) {
    return (
      <SupervisorProfile
        key={`${kind}~${code}`}
        p={p}
        kind={kind}
        code={code}
        back={() => setArg('')}
        openCustomer={openCustomer}
        openReturns={openReturns}
      />
    )
  }
  return <SupervisorList p={p} openSupervisor={setKinded} />
}
