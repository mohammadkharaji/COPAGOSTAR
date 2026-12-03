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
  const trade = useApi('/supervisor/vip-list', p)
  const posText = isDark ? 'text-[#30D158]' : 'text-[#16A34A]'
  return (
    <div className="w-full max-w-[1600px] mx-auto space-y-5">
      <Status state={r}>{(j) => {
        const rows = j.supervisors ?? []
        const sales = rows.reduce((s, x) => s + x.sales_rial, 0)
        const top = rows.slice(0, 15).map((x) => ({ ...x, label: x.name, gross: billions(x.sales_rial) }))
        return (
          <>
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5 sm:gap-3 w-full">
              <AppleKpiCard label="تعداد سرپرست فروش" value={fa(rows.length)} unit="نفر" icon={Users} tone="teal" />
              <AppleKpiCard label="جمع فروش عادی" value={rial(sales)} unit="ریال" icon={CircleDollarSign} tone="green" />
              <AppleKpiCard label="جمع تعداد کالا" value={fa(Math.round(rows.reduce((s, x) => s + (x.sum_qty || 0), 0)))} unit="قلم کالا" icon={Package} tone="violet" />
              <AppleKpiCard label="میانگین فروش هر سرپرست" value={rows.length ? rial(sales / rows.length) : '—'} unit="ریال" icon={TrendingUp} tone="blue" />
              <AppleKpiCard label="تعداد ویزیتورهای فعال" value={fa(rows.reduce((s, x) => s + (x.visitor_count || 0), 0))} unit="ویزیتور" icon={UserRound} tone="amber" />
              <AppleKpiCard label="مشتریان خریدار" value={fa(rows.reduce((s, x) => s + (x.buying_customers || 0), 0))} unit="مشتری" icon={Award} tone="pink" />
            </div>

            <AppleCard title="سرپرستان فروش برتر — ۱۵ مورد" subtitle="فروش عادی به میلیارد ریال" badge="۱۵ نفر برتر">
              <div className="h-80 w-full mt-2" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={top} margin={{ top: 8, right: 8, left: 8, bottom: 20 }}>
                    <defs>
                      <linearGradient id="supTopBar" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0A84FF" />
                        <stop offset="100%" stopColor="#30D158" />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="rgba(148, 163, 184, 0.12)" strokeDasharray="3 3" />
                    <XAxis dataKey="label" reversed tickLine={false} axisLine={false} interval={0} angle={-25} textAnchor="end" height={60} tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11, fontFamily: 'Vazirmatn' }} />
                    <YAxis orientation="right" tickFormatter={(v) => fa(v)} tickLine={false} axisLine={false} width={55} tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12, fontFamily: 'Vazirmatn' }} />
                    <Tooltip content={<ChartTip unit="میلیارد ریال" />} cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(10, 132, 255, 0.06)' }} />
                    <Bar dataKey="gross" name="فروش عادی" fill="url(#supTopBar)" radius={[6, 6, 0, 0]} maxBarSize={32} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </AppleCard>

            <AppleCard title="جدول سرپرستان فروش" subtitle="برای دیدن پروفایل روی ردیف کلیک کنید؛ مرتب‌سازی روی هر سرتیتر">
              <Table name="جدول-سرپرستان" rows={rows} onRow={(x) => openSupervisor('sales', x.name)} columns={[
                { label: 'رتبه', render: (x) => <span className="tabular-nums">{fa(x.rank)}</span>, value: (x) => x.rank },
                { label: 'نام سرپرست', render: (x) => <span className="font-semibold text-[var(--text-primary)]">{x.name}</span>, value: (x) => x.name },
                { label: 'تعداد ویزیتور', render: (x) => <span className="tabular-nums">{fa(x.visitor_count)}</span>, value: (x) => x.visitor_count },
                { label: 'تعداد شعبه', render: (x) => <span className="tabular-nums">{fa(x.branch_count)}</span>, value: (x) => x.branch_count },
                { label: 'فروش عادی (ریال)', render: (x) => <span className={`tabular-nums font-bold ${posText}`}>{rial(x.sales_rial)}</span>, value: (x) => x.sales_rial },
                { label: 'فروش خالص (ریال)', render: (x) => <span className="tabular-nums font-medium">{rial(x.net_rial)}</span>, value: (x) => x.net_rial },
                { label: 'تعداد قلم کالا', render: (x) => <span className="tabular-nums font-bold text-[#BF5AF2]">{fa(Math.round(x.sum_qty || 0))}</span>, value: (x) => x.sum_qty || 0 },
                { label: 'تعداد فاکتور', render: (x) => <span className="tabular-nums">{fa(x.invoices)}</span>, value: (x) => x.invoices },
                { label: 'مشتری فعال', render: (x) => <span className="tabular-nums">{fa(x.buying_customers)}</span>, value: (x) => x.buying_customers },
                { label: 'سهم فروش', render: (x) => <span className="tabular-nums">{pct(x.share, 2)}</span>, value: (x) => x.share * 100, unit: '٪' },
                { label: 'درصد مرجوعی', render: (x) => <span className="tabular-nums">{pct(x.return_percent, 2)}</span>, value: (x) => x.return_percent * 100, unit: '٪' },
                { label: 'آخرین فروش', render: (x) => <span className="tabular-nums">{x.last_sale ?? '—'}</span>, value: (x) => x.last_sale ?? '' },
              ]} />
            </AppleCard>
          </>
        )
      }}</Status>

      {trade.data?.trade?.length ? (
        <AppleCard title="سرپرستان ترید (فهرست VIP)" subtitle="از فایل VIP؛ با کلیک روی هر ردیف پروفایل سرپرست باز می‌شود" badge={`${fa(trade.data.trade.length)} سرپرست`}>
          <MiniTable rows={trade.data.trade} columns={tradeColumns} onRow={(x) => openSupervisor('vip', x.name)} empty="سرپرست ترید در فهرست VIP ثبت نشده است." />
        </AppleCard>
      ) : null}
    </div>
  )
}

const tradeColumns = [
  { label: 'رتبه', render: (x) => <RankBadge rank={x.rank} />, value: (x) => x.rank },
  { label: 'سرپرست ترید', render: (x) => <span className="font-bold text-[var(--text-primary)]">{x.name}</span>, value: (x) => String(x.name ?? '') },
  { label: 'مشتریان VIP', render: (x) => <span className="tabular-nums">{fa(x.total_vips)}</span>, value: (x) => x.total_vips },
  { label: 'خرید کرده', render: (x) => <span className="tabular-nums">{fa(x.buying_vips)}</span>, value: (x) => x.buying_vips },
  { label: 'پوشش', render: (x) => <span className="tabular-nums text-[#0A84FF] font-semibold">{fa(Math.round(x.coverage_pct))}٪</span>, value: (x) => x.coverage_pct },
  { label: 'فروش ناخالص', render: (x) => <MoneyCell value={x.gross_rial} />, value: (x) => x.gross_rial },
  { label: 'مرجوعی', render: (x) => <span className="tabular-nums text-[#FF453A]">{billions(x.return_rial).toFixed(1)}</span>, value: (x) => x.return_rial },
  { label: 'فروش خالص', render: (x) => <MoneyCell value={x.net_rial} />, value: (x) => x.net_rial },
]

function RankList({ rows, onRow, empty, sub = (x) => `${fa(x.invoices ?? 0)} فاکتور` }) {
  const { isDark } = useAppearance()
  const posText = isDark ? 'text-[#30D158]' : 'text-[#16A34A]'
  if (!rows.length) return <div className="py-10 text-center text-xs text-[var(--text-muted)]">{empty}</div>
  const max = Math.max(...rows.map((r) => r.sales_rial || 0), 1)
  return (
    <ul className="space-y-2 max-h-[460px] overflow-y-auto pl-1 exec-hover-scrollbar">
      {rows.map((r, i) => (
        <li key={`${i}-${r.code ?? r.name}`}>
          <button
            type="button"
            onClick={() => onRow?.(r)}
            className={`glass-inset w-full text-right rounded-2xl px-3.5 py-2.5 transition-colors hover:border-[#0A84FF]/30 ${
              onRow ? 'cursor-pointer' : 'cursor-default'
            }`}
          >
            <div className="flex items-center gap-3">
              <RankBadge rank={r.rank ?? i + 1} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-bold truncate text-[var(--text-primary)]">{r.name ?? '—'}</span>
                  <span className={`tabular-nums font-extrabold shrink-0 ${posText}`}>{billions1(r.sales_rial ?? 0)}</span>
                </div>
                <div className={`mt-2 h-1.5 rounded-full overflow-hidden ${isDark ? 'bg-white/10' : 'bg-slate-200/70'}`}>
                  <div className="h-full rounded-full bg-gradient-to-l from-[#30D158] to-[#0A84FF]" style={{ width: `${Math.max(3, ((r.sales_rial || 0) / max) * 100)}%` }} />
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                  <span className="font-mono tabular-nums" dir="ltr">{r.code ?? ''}</span>
                  <span className="truncate tabular-nums">{sub(r)}{r.last_sale ? ` · ${r.last_sale}` : ''}</span>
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
  const posText = isDark ? 'text-[#30D158]' : 'text-[#16A34A]'
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
      {rows.map((g) => (
        <div key={g.name} className="glass-inset rounded-2xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-sm truncate text-[var(--text-primary)]">{g.name}</span>
            <span className="tabular-nums font-extrabold text-[#0A84FF]">{fa1(g.coverage_pct)}٪</span>
          </div>
          <div className={`h-1.5 rounded-full overflow-hidden ${isDark ? 'bg-white/10' : 'bg-slate-200/70'}`}>
            <div className="h-full rounded-full bg-[#0A84FF]" style={{ width: `${Math.min(100, g.coverage_pct)}%` }} />
          </div>
          <div className="flex justify-between text-[11px] text-[var(--text-secondary)] tabular-nums">
            <span>خرید کرده: {fa(g.buying_vips)} از {fa(g.total_vips)}</span>
            <span className="tabular-nums text-[#BF5AF2] font-semibold">{fa(Math.round(g.net_qty))} قلم</span>
          </div>
          <div className="flex justify-between text-xs pt-2 border-t border-[var(--glass-divider)]">
            <span className={`tabular-nums font-bold ${posText}`}>خالص: {billions1(g.net_rial)}</span>
            <span className="tabular-nums text-[#FF453A]">مرجوعی: {billions1(g.return_rial)}</span>
          </div>
        </div>
      ))}
    </div>
  )
}

function RankBadge({ rank }) {
  const medal = rank === 1 ? 'bg-[#FF9F0A]/20 text-[#FF9F0A] border-[#FF9F0A]/40'
    : rank === 2 ? 'bg-slate-300/20 text-[var(--text-primary)] border-slate-300/40'
    : rank === 3 ? 'bg-orange-500/20 text-orange-400 border-orange-500/40'
    : 'glass-inset text-[var(--text-muted)] border-transparent'
  return (
    <span className={`inline-flex items-center justify-center min-w-[1.5rem] h-6 px-1.5 rounded-lg border text-[11px] font-bold tabular-nums ${medal}`}>
      {fa(rank)}
    </span>
  )
}

function MoneyCell({ value }) {
  const { isDark } = useAppearance()
  return (
    <span className={`tabular-nums font-bold ${isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}`} title={`${fa(value)} ریال`}>
      {billions(value).toFixed(1)}
      <span className="text-[10px] font-normal opacity-70"> م.ر</span>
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
  if (!rows.length) return <div className="py-10 text-center text-xs text-[var(--text-muted)]">{empty}</div>
  const mutedCls = 'text-[var(--text-secondary)]'
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="جستجو در جدول…"
          aria-label="جستجو در جدول"
          className="glass-input flex-1 min-w-0 rounded-xl px-3 py-1.5 text-xs placeholder:text-[var(--text-muted)]"
        />
        <span className={`text-[11px] tabular-nums shrink-0 ${mutedCls}`}>
          {q ? `${fa(shown.length)} از ${fa(rows.length)}` : fa(rows.length)}
        </span>
      </div>
      <div className="max-h-[420px] overflow-auto rounded-2xl exec-hover-scrollbar">
        <table className="w-full text-xs text-right tabular-nums border-collapse">
          <thead className="sticky top-0 z-10 glass-elevated backdrop-blur-md">
            <tr className="border-b border-[var(--glass-divider)]">
              {columns.map((c, i) => (
                <th key={c.label} className="py-3.5 px-4 font-semibold whitespace-nowrap">
                  <button type="button" onClick={() => toggleSort(i)} className={`inline-flex items-center gap-1 cursor-pointer transition-colors ${sort.i === i ? 'text-[#0A84FF]' : `${mutedCls} hover:text-[var(--text-primary)]`}`}>
                    {c.label}
                    <span aria-hidden="true" className="text-[9px]">{sort.i === i ? (sort.dir === 'asc' ? '▲' : '▼') : '↕'}</span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className={`divide-y ${isDark ? 'divide-white/[0.05]' : 'divide-slate-200/40'}`}>
            {shown.map((r, ri) => (
              <tr
                key={ri}
                onClick={onRow ? () => onRow(r) : undefined}
                className={`transition-colors ${onRow ? 'cursor-pointer' : ''} ${isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-white/60'}`}
              >
                {columns.map((c) => (
                  <td key={c.label} className="py-3.5 px-4 whitespace-nowrap">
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
  const posText = isDark ? 'text-[#30D158]' : 'text-[#16A34A]'
  const posBg = isDark ? 'bg-[#30D158]/15 text-[#30D158] border-[#30D158]/25' : 'bg-[#16A34A]/12 text-[#16A34A] border-[#16A34A]/25'
  if (r.error) {
    return (
      <div className="w-full max-w-[1600px] mx-auto p-6">
        <div className="glass-surface rounded-3xl bg-[#FF453A]/10 border-[#FF453A]/25 text-[#FF453A] p-5 text-sm flex items-center justify-between">
          <span>سرپرستی با این نام پیدا نشد.</span>
          <button type="button" className="glass-pill px-4 py-2 rounded-full text-xs font-semibold text-[var(--text-primary)] cursor-pointer" onClick={back}>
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
            <div className="glass-surface rounded-3xl transition-all p-5 sm:p-6 overflow-hidden relative">
              <div className="absolute top-0 right-0 left-0 h-1.5 bg-gradient-to-r from-[#0A84FF] via-[#30D158] to-[#0A84FF] opacity-85" />
              <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 pb-5 border-b border-[var(--glass-divider)]">
                <div className="flex items-center gap-3.5 sm:gap-4.5 flex-1 min-w-0">
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-[#0A84FF] to-[#30D158] flex items-center justify-center text-white shadow-xl shadow-[#0A84FF]/25">
                    <UserRound size={28} className="text-white" />
                  </div>
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#0A84FF]/15 text-[#0A84FF] border border-[#0A84FF]/25">
                        پروفایل سرپرست {j.kind === 'vip' ? 'ترید (VIP)' : 'فروش'}
                      </span>
                    </div>
                    <h1 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight text-[var(--text-primary)]">
                      {j.name}
                    </h1>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0 flex-wrap">
                  <div className="glass-inset px-4 py-2.5 rounded-2xl flex items-center gap-3">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${posBg}`}>
                      <CircleDollarSign size={20} />
                    </div>
                    <div>
                      <span className="text-[10px] block font-medium text-[var(--text-secondary)]">فروش عادی دوره</span>
                      <span className={`text-base font-black tabular-nums ${posText}`}>
                        {billions(j.sales_rial).toFixed(1)} <span className="text-xs font-normal">میلیارد ریال</span>
                      </span>
                    </div>
                  </div>
                  <div className="glass-inset px-4 py-2.5 rounded-2xl flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#BF5AF2]/15 text-[#BF5AF2] flex items-center justify-center shrink-0">
                      <Package size={20} />
                    </div>
                    <div>
                      <span className="text-[10px] block font-medium text-[var(--text-secondary)]">تعداد کالا</span>
                      <span className="text-base font-black tabular-nums text-[#BF5AF2]">
                        {fa(Math.round(j.sum_qty || 0))} <span className="text-xs font-normal">قلم کالا</span>
                      </span>
                    </div>
                  </div>
                  <div className="glass-inset px-4 py-2.5 rounded-2xl flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#0A84FF]/15 text-[#0A84FF] flex items-center justify-center shrink-0">
                      <Users size={20} />
                    </div>
                    <div>
                      <span className="text-[10px] block font-medium text-[var(--text-secondary)]">ویزیتورها</span>
                      <span className="text-base font-black tabular-nums text-[#0A84FF]">
                        {fa(j.visitor_count)}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={back}
                    className="glass-pill inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-bold text-[var(--text-primary)] hover:bg-[#0A84FF]/15 transition-all shrink-0 cursor-pointer"
                  >
                    <span>← بازگشت به فهرست</span>
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3.5 pt-5">
                <div className="glass-inset p-3.5 rounded-2xl">
                  <span className="text-[11px] block font-medium mb-1.5 text-[var(--text-secondary)]">فاکتورها</span>
                  <span className={`text-sm font-bold tabular-nums ${posText}`}>{fa(j.invoices)} فقره</span>
                </div>
                <div className="glass-inset p-3.5 rounded-2xl">
                  <span className="text-[11px] block font-medium mb-1.5 text-[var(--text-secondary)]">مشتری خریدار</span>
                  <span className="text-sm font-bold tabular-nums text-[#0A84FF]">{fa(j.buying_customers)}</span>
                </div>
                <div className="glass-inset p-3.5 rounded-2xl">
                  <span className="text-[11px] block font-medium mb-1.5 text-[var(--text-secondary)]">بازه فروش</span>
                  <span className="text-xs sm:text-sm font-medium block tabular-nums text-[var(--text-primary)]">
                    {j.first_sale ?? '—'} تا {j.last_sale ?? '—'}
                  </span>
                </div>
                <div className="glass-inset p-3.5 rounded-2xl">
                  <span className="text-[11px] block font-medium mb-1.5 text-[var(--text-secondary)]">درصد مرجوعی</span>
                  <span className="text-sm font-bold tabular-nums text-[#FF453A]">{pct(j.return_percent, 2)}</span>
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
              <AppleKpiCard label="درصد مرجوعی" value={pct(j.return_percent, 2)} unit="نسبت به فروش عادی" icon={RotateCcw} tone="red" />
            </div>

            {/* Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 w-full items-stretch">
              <AppleCard title="روند ماهانه فروش سرپرست" subtitle="میلیارد ریال" badge="ماهانه">
                <div className="h-72 w-full mt-2" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={months} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                      <defs>
                        <linearGradient id="supMonthly" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#0A84FF" />
                          <stop offset="100%" stopColor="#30D158" />
                        </linearGradient>
                      </defs>
                      <CartesianGrid vertical={false} stroke="rgba(148, 163, 184, 0.12)" strokeDasharray="3 3" />
                      <XAxis dataKey="year_month" reversed tickFormatter={monthName} tickLine={false} axisLine={false} tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12, fontFamily: 'Vazirmatn' }} />
                      <YAxis orientation="right" tickFormatter={(v) => fa(v)} tickLine={false} axisLine={false} width={55} tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12, fontFamily: 'Vazirmatn' }} />
                      <Tooltip content={<ChartTip labelFn={monthName} unit="میلیارد ریال" />} cursor={{ fill: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(10, 132, 255, 0.06)' }} />
                      <Bar dataKey="gross" name="فروش عادی" fill="url(#supMonthly)" radius={[6, 6, 0, 0]} maxBarSize={36} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </AppleCard>
              <AppleCard title="روند روزانه فروش سرپرست" subtitle="میلیارد ریال" badge="روزانه">
                {!days.length ? (
                  <div className="text-center py-20 text-xs text-[var(--text-muted)]">در این بازه فروشی ثبت نشده است.</div>
                ) : (
                  <div className="h-72 w-full mt-2" dir="ltr">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={days} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                        <defs>
                          <linearGradient id="supDaily" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#0A84FF" stopOpacity={0.35} />
                            <stop offset="100%" stopColor="#0A84FF" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid vertical={false} stroke="rgba(148, 163, 184, 0.12)" strokeDasharray="3 3" />
                        <XAxis dataKey="date" reversed tickFormatter={dayLabel} tickLine={false} axisLine={false} minTickGap={28} tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12, fontFamily: 'Vazirmatn' }} />
                        <YAxis orientation="right" tickFormatter={(v) => fa(v)} tickLine={false} axisLine={false} width={55} tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 12, fontFamily: 'Vazirmatn' }} />
                        <Tooltip content={<ChartTip labelFn={dayLabel} unit="میلیارد ریال" />} />
                        <Area
                          type="monotone"
                          dataKey="gross"
                          name="فروش عادی"
                          stroke="#0A84FF"
                          strokeWidth={2.5}
                          fill="url(#supDaily)"
                          activeDot={{ r: 5, stroke: isDark ? '#07090E' : '#FFFFFF', strokeWidth: 2 }}
                        />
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
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 w-full items-start">
              {j.kind === 'vip' ? (
                <AppleCard title="سرپرستان فروش زیرمجموعه" subtitle="سرپرستان فروشی که مشتریان VIP این سرپرست ترید زیر آن‌ها هستند" badge={`${fa(j.sales_supervisors.length)} سرپرست`}>
                  <RankList rows={j.sales_supervisors} empty="سرپرست فروشی برای این سرپرست ترید ثبت نشده است." sub={(x) => `${fa(x.buying_vips)} از ${fa(x.total_vips)} مشتری خریدار`} />
                </AppleCard>
              ) : (
                <AppleCard title="ویزیتورهای تحت سرپرستی" subtitle="بر اساس فروش عادی" badge={`${fa(visitors.length)} ویزیتور`}>
                  <RankList rows={visitors} empty="ویزیتوری در این بازه فروش ندارد." />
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
                { label: 'رتبه', render: (x) => <span className="tabular-nums">{fa(x.rank)}</span>, value: (x) => x.rank },
                { label: 'نام کالا', render: (x) => <span className="font-bold text-[var(--text-primary)]">{x.name}</span>, value: (x) => String(x.name ?? '') },
                { label: 'فروش عادی', render: (x) => <span className={`tabular-nums font-bold ${posText}`}>{rial(x.sales_rial)}</span>, value: (x) => x.sales_rial },
                { label: 'تعداد فروش', render: (x) => <span className="tabular-nums font-bold text-[#FF9F0A]">{fa(x.qty)}</span>, value: (x) => x.qty },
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
