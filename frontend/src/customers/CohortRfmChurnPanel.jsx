import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Award, Clock, Crown, Download, Layers, Search, TrendingDown, TrendingUp, Users, X } from 'lucide-react'
import { useApi } from '../api'
import { useAppearance } from '../AppearanceContext'
import { billions1, fa, fa2 } from '../format'
import { Table } from '../ui'

const SEG_FA = {
  Champions: 'قهرمانان (Champions)',
  Loyal: 'وفادار (Loyal)',
  Potential: 'پتانسیل رشد',
  AtRisk: 'در خطر ریزش',
  Hibernating: 'کم‌فعال / راکد',
}

const SEG_META = {
  Champions: {
    desc: 'خرید تازه، پرتکرار و پرفروش',
    icon: Crown,
    accent: '#10B981',
    badgeDark: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    badgeLight: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    iconBg: 'bg-emerald-500/15 text-emerald-500',
    bar: 'bg-emerald-500',
    activeCls: 'border-emerald-500 ring-2 ring-emerald-500/30 bg-emerald-500/[0.08]',
  },
  Loyal: {
    desc: 'خرید منظم و مستمر',
    icon: Award,
    accent: '#06B6D4',
    badgeDark: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    badgeLight: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    iconBg: 'bg-cyan-500/15 text-cyan-500',
    bar: 'bg-cyan-500',
    activeCls: 'border-cyan-500 ring-2 ring-cyan-500/30 bg-cyan-500/[0.08]',
  },
  Potential: {
    desc: 'خرید اخیر با قابلیت ارتقا',
    icon: TrendingUp,
    accent: '#8B5CF6',
    badgeDark: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
    badgeLight: 'bg-violet-50 text-violet-700 border-violet-200',
    iconBg: 'bg-violet-500/15 text-violet-500',
    bar: 'bg-violet-500',
    activeCls: 'border-violet-500 ring-2 ring-violet-500/30 bg-violet-500/[0.08]',
  },
  AtRisk: {
    desc: 'فاصله خرید رو به افزایش',
    icon: AlertTriangle,
    accent: '#F59E0B',
    badgeDark: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    badgeLight: 'bg-amber-50 text-amber-700 border-amber-200',
    iconBg: 'bg-amber-500/15 text-amber-500',
    bar: 'bg-amber-500',
    activeCls: 'border-amber-500 ring-2 ring-amber-500/30 bg-amber-500/[0.08]',
  },
  Hibernating: {
    desc: 'نیاز به بازفعال‌سازی',
    icon: Clock,
    accent: '#F43F5E',
    badgeDark: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    badgeLight: 'bg-rose-50 text-rose-700 border-rose-200',
    iconBg: 'bg-rose-500/15 text-rose-500',
    bar: 'bg-rose-500',
    activeCls: 'border-rose-500 ring-2 ring-rose-500/30 bg-rose-500/[0.08]',
  },
}

export default function CohortRfmChurnPanel({
  cohortRetention = [],
  rfmSegments = [],
  earlyChurnRisk = [],
  decliningCustomers = [],
  targetMonth = '',
  lookback = 'prev_1m',
  openCustomer,
  core = 'kg',
  branch = '',
  v,
}) {
  const { isDark } = useAppearance()
  const [selectedSegment, setSelectedSegment] = useState(null)
  const [search, setSearch] = useState('')
  const listRef = useRef(null)

  const exportParams = new URLSearchParams({ core, lookback })
  if (targetMonth) exportParams.set('target_month', targetMonth)
  if (branch) exportParams.set('branch', branch)
  const exportHref = `/api/analytics/churn-export?${exportParams.toString()}`

  useEffect(() => {
    setSelectedSegment(null)
    setSearch('')
  }, [core, branch])

  const rfmParams = useMemo(() => {
    const q = { core, segment: selectedSegment || '', limit: 500 }
    if (branch) q.branch = branch
    if (search.trim()) q.q = search.trim()
    if (v) q.v = v
    return q
  }, [core, selectedSegment, branch, search, v])

  const rfmListRes = useApi('/analytics/rfm-customers', rfmParams, Boolean(selectedSegment))

  if (!cohortRetention.length && !rfmSegments.length && !earlyChurnRisk.length) return null

  const card = isDark
    ? 'bg-[var(--sr-bg-surface)] border-white/[0.06] text-slate-100'
    : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
  const sub = isDark ? 'text-slate-400' : 'text-slate-600'

  const handleSelectSegment = (seg) => {
    if (selectedSegment === seg) {
      setSelectedSegment(null)
      return
    }
    setSelectedSegment(seg)
    setSearch('')
    setTimeout(() => {
      listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 50)
  }

  return (
    <div className="space-y-5 mt-5">
      {/* RFM Segments */}
      {rfmSegments.length > 0 && (
        <div className={`rounded-2xl sm:rounded-3xl border p-4 sm:p-6 ${card}`}>
          <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                <Users size={18} />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold">بخش‌بندی RFM مشتریان (تازگی · تکرار · ارزش)</h3>
                <p className={`text-xs mt-0.5 ${sub}`}>برای مشاهده لیست مشتریان هر بخش، روی کارت آن کلیک کنید</p>
              </div>
            </div>
            <div className={`px-3 py-1.5 rounded-xl border text-xs tabular-nums ${
              isDark ? 'bg-white/[0.03] border-white/10 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}>
              کل مشتریان RFM: <b className="font-black">{fa(rfmSegments.reduce((acc, s) => acc + (s.count || 0), 0))}</b>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {rfmSegments.map((s) => {
              const active = selectedSegment === s.segment
              const meta = SEG_META[s.segment] || SEG_META.Potential
              const SegIcon = meta.icon
              const barPct = Math.min(100, Math.max(4, Number(s.pct) || 0))
              return (
                <button
                  key={s.segment}
                  type="button"
                  onClick={() => handleSelectSegment(s.segment)}
                  aria-pressed={active}
                  title={`${SEG_FA[s.segment] || s.segment} — ${fa(s.sales_rial)} ریال`}
                  className={`group text-right p-4 rounded-2xl border transition-colors duration-200 cursor-pointer flex flex-col justify-between gap-3 ${
                    active
                      ? meta.activeCls
                      : isDark
                      ? 'bg-white/[0.025] border-white/[0.08] hover:bg-white/[0.05] hover:border-white/20'
                      : 'bg-slate-50/80 border-slate-200/90 hover:bg-white hover:border-slate-300 hover:shadow-xs'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${meta.iconBg}`}>
                        <SegIcon size={16} />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold truncate">{SEG_FA[s.segment] || s.segment}</div>
                        <div className={`text-xs truncate ${sub}`}>{meta.desc}</div>
                      </div>
                    </div>
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full border tabular-nums shrink-0 ${
                      isDark ? meta.badgeDark : meta.badgeLight
                    }`}>
                      {fa(s.pct)}٪
                    </span>
                  </div>

                  <div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl font-black tabular-nums tracking-tight">{fa(s.count)}</span>
                      <span className={`text-xs ${sub}`}>مشتری</span>
                    </div>
                    <div className={`h-1.5 w-full rounded-full overflow-hidden mt-2 ${isDark ? 'bg-white/10' : 'bg-slate-200'}`}>
                      <div className={`h-full rounded-full transition-[background-color,border-color,color,transform,opacity] duration-500 ${meta.bar}`} style={{ width: `${barPct}%` }} />
                    </div>
                  </div>

                  <div className={`pt-2 border-t flex items-center justify-between gap-2 text-xs ${
                    isDark ? 'border-white/[0.06]' : 'border-slate-200/80'
                  }`}>
                    <span className={`tabular-nums font-semibold ${sub}`}>{billions1(s.sales_rial)} م.ر</span>
                    <span className={`text-xs font-bold transition-opacity ${
                      active ? 'opacity-100 text-emerald-500' : 'opacity-60 group-hover:opacity-100'
                    }`}>
                      {active ? 'انتخاب‌شده ✓' : 'مشاهده لیست ←'}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Cohort Retention Matrix */}
      {cohortRetention.length > 0 && (
        <div className={`rounded-2xl sm:rounded-3xl border p-4 sm:p-6 overflow-x-auto ${card}`}>
          <div className="flex items-center gap-2.5 mb-4">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-500 flex items-center justify-center shrink-0">
              <Layers size={18} />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold">ماتریس ماندگاری کوهورت ماهانه (Cohort Retention)</h3>
              <p className={`text-xs mt-0.5 ${sub}`}>درصد مشتریانی که در ماه‌های پس از اولین خرید مجدداً سفارش ثبت کرده‌اند</p>
            </div>
          </div>
          <table className="w-full text-right text-xs border-collapse tabular-nums min-w-[520px]">
            <thead>
              <tr className={`border-b ${isDark ? 'border-white/10 text-slate-400' : 'border-slate-200 text-slate-600'}`}>
                <th className="py-2 px-2">ماه ورود</th>
                <th className="py-2 px-2">تعداد اولیه</th>
                {[0, 1, 2, 3, 4, 5].map((off) => (
                  <th key={off} className="py-2 px-2 text-center">M+{fa(off)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cohortRetention.map((row) => (
                <tr key={row.cohort_month} className={`border-b ${isDark ? 'border-white/5' : 'border-slate-100'}`}>
                  <td className="py-2 px-2 font-bold">{row.cohort_label}</td>
                  <td className="py-2 px-2">{fa(row.size)}</td>
                  {[0, 1, 2, 3, 4, 5].map((off) => {
                    const cell = row.periods.find((p) => p.offset === off)
                    if (!cell) return <td key={off} className="py-2 px-2 text-center opacity-40">—</td>
                    const op = Math.max(0.12, Math.min(0.85, cell.retention_pct / 100))
                    return (
                      <td key={off} className="py-1.5 px-1.5 text-center">
                        <span
                          className="inline-block w-full py-1 px-2 rounded-lg font-bold text-slate-900 dark:text-white"
                          style={{ backgroundColor: `rgba(16, 185, 129, ${op})` }}
                        >
                          {fa(cell.retention_pct)}٪
                        </span>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Personal-Cycle Early Churn Risk (N05) */}
      {earlyChurnRisk.length > 0 && (
        <div className={`rounded-2xl sm:rounded-3xl border p-4 sm:p-6 ${card}`}>
          <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
            <div className="flex items-center gap-2">
              <AlertTriangle size={18} className="text-amber-600 dark:text-amber-400" />
              <div>
                <h3 className="text-sm sm:text-base font-bold">هشدار ریزش زودهنگام بر مبنای چرخه خرید شخصی ({fa(earlyChurnRisk.length)} مشتری)</h3>
                <p className={`text-xs ${sub}`}>مشتریان با حداقل ۳ فاکتور که فاصله خرید اخیرشان بیش از ۲ برابر میانگین چرخه شخصی آن‌ها شده است</p>
              </div>
            </div>
            <a
              href={exportHref}
              className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl text-xs font-bold border transition-colors ${
                isDark
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
              }`}
            >
              <Download size={14} />
              <span>خروجی اکسل کامل</span>
            </a>
          </div>
          <Table
            name="ریسک-ریزش-زودهنگام"
            rows={earlyChurnRisk}
            pageSize={10}
            onRow={openCustomer ? (r) => openCustomer(r.customer_code) : undefined}
            columns={[
              { label: 'کد مشتری', render: (r) => r.customer_code, value: (r) => r.customer_code },
              { label: 'نام مشتری', render: (r) => <b className="font-bold">{r.customer_name}</b>, value: (r) => r.customer_name },
              { label: 'شعبه', render: (r) => r.branch || '—', value: (r) => r.branch || '' },
              { label: 'تعداد فاکتور', render: (r) => fa(r.invoices), value: (r) => r.invoices },
              { label: 'چرخه میانگین (روز)', render: (r) => fa2(r.avg_cycle_days), value: (r) => r.avg_cycle_days },
              { label: 'تاخیر فعلی (روز)', render: (r) => <span className="text-rose-600 dark:text-rose-400 font-bold">{fa(r.days_since_last)}</span>, value: (r) => r.days_since_last },
              { label: 'نسبت ریسک', render: (r) => `${fa2(r.risk_ratio)}×`, value: (r) => r.risk_ratio },
              { label: 'فروش تجمعی (ریال)', render: (r) => fa(Math.round(r.total_sales_rial)), value: (r) => r.total_sales_rial },
            ]}
          />
        </div>
      )}

      {/* Large Customers in Active Decline (Pre-Churn) */}
      {decliningCustomers.length > 0 && (
        <div className={`rounded-2xl sm:rounded-3xl border p-4 sm:p-6 ${card}`}>
          <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
            <div className="flex items-center gap-2">
              <TrendingDown size={18} className="text-rose-500" />
              <div>
                <h3 className="text-sm sm:text-base font-bold">مشتریان بزرگ در حال افت خرید (پیش از قطع کامل · {fa(decliningCustomers.length)} مورد)</h3>
                <p className={`text-xs ${sub}`}>مشتریانی که خرید ماه جاری آن‌ها حداقل ۴۰٪ کمتر از میانگین بازه مقایسه بوده و بر اساس بیشترین افت ریالی مرتب شده‌اند</p>
              </div>
            </div>
          </div>
          <Table
            name="مشتریان-در-حال-افت"
            rows={decliningCustomers}
            pageSize={10}
            onRow={openCustomer ? (r) => openCustomer(r.customer_code) : undefined}
            columns={[
              { label: 'کد مشتری', render: (r) => r.customer_code, value: (r) => r.customer_code },
              { label: 'نام مشتری', render: (r) => <b className="font-bold">{r.customer_name}</b>, value: (r) => r.customer_name },
              { label: 'شعبه', render: (r) => r.branch || '—', value: (r) => r.branch || '' },
              { label: 'میانگین دوره قبل', render: (r) => fa(r.baseline_rial), value: (r) => r.baseline_rial },
              { label: 'خرید ماه جاری', render: (r) => fa(r.current_rial), value: (r) => r.current_rial },
              { label: 'افت ریالی', render: (r) => <span className="text-rose-600 dark:text-rose-400 font-bold">{fa(r.drop_rial)}</span>, value: (r) => r.drop_rial },
              { label: 'درصد افت', render: (r) => <span className="font-bold text-amber-600 dark:text-amber-400">{fa(r.drop_pct)}٪-</span>, value: (r) => r.drop_pct },
            ]}
          />
        </div>
      )}

      {/* Selected RFM Segment Customer List (at bottom of page) */}
      {selectedSegment && (
        <div ref={listRef} className={`rounded-2xl sm:rounded-3xl border p-4 sm:p-6 ${card}`}>
          <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
            <div className="flex items-center gap-2.5 flex-wrap">
              <Users size={18} className="text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-sm sm:text-base font-bold">
                لیست مشتریان بخش «{SEG_FA[selectedSegment] || selectedSegment}»
              </h3>
              {rfmListRes.data?.total != null && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 tabular-nums">
                  {fa(rfmListRes.data.total)} مشتری
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search size={14} className={`absolute right-3 top-1/2 -translate-y-1/2 ${sub}`} />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="جستجوی کد، نام یا شعبه..."
                  className={`pr-8 pl-3 py-1.5 rounded-xl text-xs border outline-none transition-colors ${
                    isDark
                      ? 'bg-white/[0.04] border-white/10 text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/50'
                      : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-emerald-500'
                  }`}
                />
              </div>
              <button
                type="button"
                onClick={() => setSelectedSegment(null)}
                aria-label="بستن لیست"
                className={`p-1.5 rounded-xl border cursor-pointer transition-colors ${
                  isDark ? 'border-white/10 hover:bg-white/10 text-slate-300' : 'border-slate-200 hover:bg-slate-100 text-slate-600'
                }`}
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {rfmListRes.loading && !rfmListRes.data ? (
            <div className={`py-8 text-center text-xs ${sub}`}>در حال بارگذاری لیست مشتریان...</div>
          ) : rfmListRes.error ? (
            <div className="py-6 text-center text-xs text-rose-500">{rfmListRes.error}</div>
          ) : (
            <Table
              name={`rfm-${selectedSegment}`}
              rows={rfmListRes.data?.items || []}
              pageSize={15}
              onRow={openCustomer ? (r) => openCustomer(r.customer_code) : undefined}
              columns={[
                { label: 'کد مشتری', render: (r) => r.customer_code, value: (r) => r.customer_code },
                { label: 'نام مشتری', render: (r) => <b className="font-bold">{r.customer_name}</b>, value: (r) => r.customer_name },
                { label: 'شعبه', render: (r) => r.branch || '—', value: (r) => r.branch || '' },
                { label: 'تعداد فاکتور', render: (r) => fa(r.invoices), value: (r) => r.invoices },
                { label: 'فاصله آخرین خرید (روز)', render: (r) => fa(r.days_since_last), value: (r) => r.days_since_last },
                { label: 'فروش تجمعی (ریال)', render: (r) => fa(Math.round(r.sales_rial)), value: (r) => r.sales_rial },
              ]}
            />
          )}
        </div>
      )}
    </div>
  )
}
