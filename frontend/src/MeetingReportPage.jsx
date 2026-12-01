import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  BarChart3,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Copy,
  Maximize2,
  Minimize2,
  Package,
  Printer,
  Receipt,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Undo2,
  Users,
} from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useApi } from './api'
import { billions1, dayLabel, fa, fa2, monthLabel } from './format'
import { AppleCard, AppleKpiCard, Table, Toggle } from './ui'

function DeltaPill({ value }) {
  if (value == null) return null
  const pos = value >= 0
  return (
    <span className={`inline-flex items-center rounded-lg px-2 py-0.5 text-[11px] font-semibold tabular-nums ${pos ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'}`}>
      {pos ? '+' : ''}{fa2(value * 100)}٪
    </span>
  )
}

const FILTER_LABELS = {
  core: 'هسته',
  branch: 'شعبه',
  office: 'دفتر فروش',
  region: 'منطقه',
  state: 'منطقه شهرداری',
  city: 'شهر',
  brand: 'برند',
  group: 'لاین فروشگاهی',
  grade: 'گرید مشتری',
  visitor: 'ویزیتور',
  sales_type: 'نوع فروش',
  main_group: 'گروه اصلی',
  sub_group: 'زیرگروه',
  product: 'کالا',
}

const BD_TABS = [
  ['branch', 'شعبه'],
  ['office', 'دفتر'],
  ['brand', 'برند'],
  ['group', 'گروه کالا'],
  ['product', 'کالا'],
  ['visitor', 'ویزیتور'],
  ['grade', 'گرید مشتری'],
  ['customer', 'مشتریان برتر'],
]

const SLIDES = [
  { id: 'summary', title: '۱. خلاصه اجرایی و تحقق تارگت' },
  { id: 'trend', title: '۲. روند و تحلیلگر خودکار جلسه' },
  { id: 'breakdown', title: '۳. تفکیک چندبعدی عملکرد' },
  { id: 'pareto', title: '۴. تمرکز پارتو ۲۰/۸۰ و مرجوعی' },
]

const pct = (v) => (v == null ? '—' : `${fa2(v * 100)}٪`)

export default function MeetingReportPage({ p, core, month, dims, openCustomer, openVisitor }) {
  const [compare, setCompare] = useState('prev_period')
  const [bdBy, setBdBy] = useState('branch')
  const [paretoBy, setParetoBy] = useState('customer')
  const [presenter, setPresenter] = useState(false)
  const [slideIdx, setSlideIdx] = useState(0)
  const [copied, setCopied] = useState(false)

  const params = useMemo(() => ({ ...p, compare, top_n: 15 }), [p, compare])
  const { data, loading, error } = useApi('/meetings/report', params)

  useEffect(() => {
    if (!presenter) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') setPresenter(false)
      else if (e.key === 'ArrowLeft') setSlideIdx((i) => Math.min(SLIDES.length - 1, i + 1))
      else if (e.key === 'ArrowRight') setSlideIdx((i) => Math.max(0, i - 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [presenter])

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* ignore clipboard errors in restricted contexts */
    }
  }

  const meta = data?.meta ?? {}
  const cur = data?.kpis?.current ?? {}
  const delta = data?.kpis?.delta_pct ?? {}
  const target = data?.target_summary ?? {}
  const returns = data?.returns_summary ?? {}
  const insights = data?.insights ?? []
  const trend = data?.trend ?? []
  const bdRows = data?.breakdowns?.[bdBy] ?? []
  const pareto = data?.pareto?.[paretoBy] ?? {}

  const activeFilterPills = useMemo(() => {
    const list = [
      { key: 'core', label: `هسته: ${core === 'ch' ? 'زنجیره‌ای' : 'کوپا گستر'}` },
      { key: 'period', label: `دوره: ${meta.month ? monthLabel(meta.month) : meta.start && meta.end ? `${meta.start} تا ${meta.end}` : month ? monthLabel(month) : 'کل دوره'}` },
    ]
    Object.entries(dims || {}).forEach(([k, v]) => {
      if (v) list.push({ key: k, label: `${FILTER_LABELS[k] || k}: ${v}` })
    })
    return list
  }, [core, meta.month, meta.start, meta.end, month, dims])

  const bdColumns = useMemo(() => [
    {
      key: 'key',
      label: BD_TABS.find(([k]) => k === bdBy)?.[1] || 'عنوان',
      render: (r) => {
        if (bdBy === 'customer' && openCustomer) {
          return <button type="button" className="text-emerald-400 hover:underline font-medium" onClick={() => openCustomer(r.key)}>{r.key}</button>
        }
        if (bdBy === 'visitor' && openVisitor) {
          return <button type="button" className="text-emerald-400 hover:underline font-medium" onClick={() => openVisitor(r.key)}>{r.key}</button>
        }
        return <span className="font-medium">{r.key}</span>
      },
      footer: () => 'جمع کل',
    },
    { key: 'net_rial', label: 'فروش خالص (ریال)', align: 'left', render: (r) => billions1(r.net_rial), footer: (rows) => billions1(rows.reduce((s, x) => s + (x.net_rial || 0), 0)) },
    { key: 'sum_qty_net', label: 'تعداد کالای خالص', align: 'left', render: (r) => fa(Math.round(r.sum_qty_net || 0)), footer: (rows) => fa(Math.round(rows.reduce((s, x) => s + (x.sum_qty_net || 0), 0))) },
    { key: 'share', label: 'سهم از برش', align: 'left', render: (r) => pct(r.share) },
    { key: 'invoice_count', label: 'تعداد فاکتور', align: 'left', render: (r) => fa(r.invoice_count || 0), footer: (rows) => fa(rows.reduce((s, x) => s + (x.invoice_count || 0), 0)) },
    { key: 'return_percent', label: 'نرخ مرجوعی', align: 'left', render: (r) => pct(r.return_percent) },
    { key: 'discount_percent', label: 'نرخ تخفیف', align: 'left', render: (r) => pct(r.discount_percent) },
  ], [bdBy, openCustomer, openVisitor])

  const showSection = (idx) => !presenter || slideIdx === idx

  return (
    <div
      dir="rtl"
      className={`meeting-report-root space-y-5 ${presenter ? 'fixed inset-0 z-50 overflow-y-auto bg-[#090C0B] p-6 sm:p-8' : ''}`}
    >
      {/* Top Action Toolbar + Active Scope Pill Bar */}
      <AppleCard className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-emerald-400" />
              <h2 className="text-base sm:text-lg font-bold">گزارش تحلیلی جلسات مدیریت</h2>
            </div>
            <p className="text-xs text-white/60 mt-1">
              خروجی متمرکز بر اساس فیلترهای فعال · آماده ارائه در جلسه و چاپ کاغذی
              {meta.compare_start && meta.compare_end ? ` · مبنای مقایسه: ${meta.compare_start} تا ${meta.compare_end}` : ''}
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <Toggle
              value={compare}
              onChange={setCompare}
              options={[
                ['prev_period', 'دوره قبل'],
                ['prev_month', 'ماه قبل'],
                ['none', 'بدون مقایسه'],
              ]}
            />
            <button
              type="button"
              onClick={copyLink}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium hover:bg-white/[0.08] transition"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'لینک کپی شد' : 'کپی لینک گزارش'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium hover:bg-white/[0.08] transition"
            >
              <Printer className="w-3.5 h-3.5" />
              چاپ / PDF
            </button>
            <button
              type="button"
              onClick={() => { setPresenter((v) => !v); setSlideIdx(0) }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 px-3 py-2 text-xs font-semibold hover:bg-emerald-500/30 transition"
            >
              {presenter ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              {presenter ? 'خروج از حالت ارائه' : 'حالت ارائه جلسه'}
            </button>
          </div>
        </div>

        {/* Active Filter Breadcrumb Pills */}
        <div className="mt-3 pt-3 border-t border-white/[0.06] flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-white/50">دامنه گزارش:</span>
          {activeFilterPills.map((pill) => (
            <span
              key={pill.key}
              className="inline-flex items-center rounded-lg bg-white/[0.05] border border-white/[0.08] px-2.5 py-1 text-xs text-white/90"
            >
              {pill.label}
            </span>
          ))}
        </div>

        {/* Presenter Slide Controls */}
        {presenter && (
          <div className="no-print mt-3 pt-3 border-t border-white/[0.06] flex items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {SLIDES.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSlideIdx(i)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    slideIdx === i ? 'bg-emerald-500 text-black' : 'bg-white/[0.05] text-white/70 hover:bg-white/10'
                  }`}
                >
                  {s.title}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={slideIdx === 0}
                onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
                className="rounded-lg p-1.5 bg-white/[0.06] disabled:opacity-30"
                title="اسلاید قبل (→)"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <span className="text-xs text-white/60 tabular-nums px-1">{fa(slideIdx + 1)} / {fa(SLIDES.length)}</span>
              <button
                type="button"
                disabled={slideIdx === SLIDES.length - 1}
                onClick={() => setSlideIdx((i) => Math.min(SLIDES.length - 1, i + 1))}
                className="rounded-lg p-1.5 bg-white/[0.06] disabled:opacity-30"
                title="اسلاید بعد (←)"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </AppleCard>

      {error && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">
          خطا در دریافت گزارش: {typeof error === 'string' ? error : error?.message || 'خطای نامشخص'}
        </div>
      )}

      {loading && !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-28 rounded-2xl bg-white/[0.04] animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {/* Section 1: 6 Executive KPIs + Target & Returns Strip */}
          {showSection(0) && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <AppleKpiCard
                  label="فروش خالص (ریال)"
                  value={billions1(cur.net_rial)}
                  unit={<span className="inline-flex items-center gap-1.5"><span>ناخالص: {billions1(cur.sum_rial_vat)}</span><DeltaPill value={delta.net_rial} /></span>}
                  icon={CircleDollarSign}
                  tone="teal"
                />
                <AppleKpiCard
                  label="حجم فروش خالص (قلم کالا)"
                  value={fa(Math.round(cur.sum_qty_net || 0))}
                  unit={<span className="inline-flex items-center gap-1.5"><span>فروش: {fa(Math.round(cur.sales_qty || 0))} · مرجوعی: {fa(Math.round(cur.return_qty || 0))}</span><DeltaPill value={delta.sum_qty_net} /></span>}
                  icon={Package}
                  tone="violet"
                />
                <AppleKpiCard
                  label="تعداد فاکتور و میانگین سبد"
                  value={fa(cur.invoice_count || 0)}
                  unit={<span className="inline-flex items-center gap-1.5"><span>میانگین: {billions1(cur.avg_invoice_rial)}</span><DeltaPill value={delta.invoice_count} /></span>}
                  icon={Receipt}
                  tone="blue"
                />
                <AppleKpiCard
                  label="مشتریان خریدار فعال"
                  value={fa(cur.active_customers || 0)}
                  unit={<span className="inline-flex items-center gap-1.5"><span>در بازه و فیلتر انتخابی</span><DeltaPill value={delta.active_customers} /></span>}
                  icon={Users}
                  tone="teal"
                />
                <AppleKpiCard
                  label="نرخ مرجوعی و پروموشن"
                  value={pct(cur.return_percent)}
                  unit={`پروموشن و تخفیف: ${pct(cur.promo_percent)} (${billions1(cur.promo_total_rial)})`}
                  icon={Undo2}
                  tone={cur.return_percent >= 0.04 ? 'red' : 'amber'}
                />
                <AppleKpiCard
                  label="تحقق تارگت ماهانه"
                  value={target.available ? pct(target.achievement_pct) : '—'}
                  unit={
                    target.available
                      ? `روزشمار: ${pct(target.pace_pct)} · هدف: ${billions1(target.target_rial)}`
                      : target.reason || 'غیرقابل محاسبه برای این برش'
                  }
                  icon={Target}
                  tone={target.status === 'ahead' ? 'green' : target.status === 'near' ? 'amber' : 'red'}
                />
              </div>

              {/* Target + Dispatch Returns Transparency Bar */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <AppleCard className="p-4 flex items-start gap-3">
                  <Target className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  <div className="text-xs space-y-1">
                    <div className="font-semibold text-sm">وضعیت بودجه و تارگت</div>
                    {target.available ? (
                      <p className="text-white/75">
                        فروش تجمعی {billions1(target.actual_rial)} در برابر انتظار روزشمار {billions1(target.expected_to_date_rial)}
                        {' '}({target.status === 'ahead' ? 'جلوتر از برنامه' : target.status === 'near' ? 'نزدیک به برنامه' : 'عقب‌تر از برنامه'}).
                      </p>
                    ) : (
                      <p className="text-white/60">{target.reason}</p>
                    )}
                  </div>
                </AppleCard>

                <AppleCard className="p-4 flex items-start gap-3">
                  <Undo2 className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                  <div className="text-xs space-y-1">
                    <div className="font-semibold text-sm">مرجوعی حواله پخش</div>
                    {returns.available ? (
                      <>
                        <p className="text-white/75">
                          تعداد حواله برگشتی: <b>{fa(returns.orders || 0)}</b> · مبلغ کل: <b>{billions1(returns.return_rial)}</b>
                        </p>
                        {returns.ignored_filters?.length > 0 && (
                          <p className="text-amber-300/90 flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            فیلترهای ({returns.ignored_filters.map((f) => FILTER_LABELS[f] || f).join('، ')}) در جدول مرجوعی حواله وجود ندارند و اعمال نشده‌اند.
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="text-white/60">داده مرجوعی حواله در این برش موجود نیست.</p>
                    )}
                  </div>
                </AppleCard>
              </div>
            </div>
          )}

          {/* Section 2: Auto-Insights + Trend Chart */}
          {showSection(1) && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <AppleCard className="lg:col-span-5 p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-400" />
                  <h3 className="text-sm font-bold">جمع‌بندی و نکات کلیدی جلسه</h3>
                </div>
                {insights.length === 0 ? (
                  <p className="text-xs text-white/50">برای این برش نکته شاخصی ثبت نشد.</p>
                ) : (
                  <ul className="space-y-2.5">
                    {insights.map((ins, i) => (
                      <li
                        key={i}
                        className={`rounded-xl border p-3 text-xs leading-6 flex items-start gap-2 ${
                          ins.type === 'positive'
                            ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-100'
                            : ins.type === 'warning'
                            ? 'border-amber-500/25 bg-amber-500/10 text-amber-100'
                            : 'border-rose-500/25 bg-rose-500/10 text-rose-100'
                        }`}
                      >
                        {ins.type === 'positive' ? (
                          <TrendingUp className="w-4 h-4 shrink-0 mt-1 text-emerald-400" />
                        ) : ins.type === 'warning' ? (
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-1 text-amber-400" />
                        ) : (
                          <TrendingDown className="w-4 h-4 shrink-0 mt-1 text-rose-400" />
                        )}
                        <span>{ins.text}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </AppleCard>

              <AppleCard className="lg:col-span-7 p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold">روند فروش خالص در برش فعال</h3>
                  <span className="text-[11px] text-white/50">میلیارد ریال</span>
                </div>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={trend}>
                      <defs>
                        <linearGradient id="meetingTrendGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                      <XAxis
                        dataKey="period"
                        tick={{ fill: '#9ca3af', fontSize: 11 }}
                        tickFormatter={(v) => (String(v).length === 8 ? dayLabel(v) : monthLabel(v))}
                      />
                      <YAxis
                        tick={{ fill: '#9ca3af', fontSize: 11 }}
                        tickFormatter={(v) => fa((v / 1e9).toFixed(0))}
                      />
                      <Tooltip
                        contentStyle={{ background: '#111614', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12, fontSize: 12 }}
                        labelFormatter={(v) => (String(v).length === 8 ? dayLabel(v) : monthLabel(v))}
                        formatter={(v) => [billions1(v), 'فروش خالص']}
                      />
                      <Area type="monotone" dataKey="net_rial" stroke="#10B981" strokeWidth={2} fill="url(#meetingTrendGrad)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </AppleCard>
            </div>
          )}

          {/* Section 3: Interactive Multi-Dimension Breakdown Table */}
          {showSection(2) && (
            <AppleCard className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold">تفکیک عملکرد بر اساس بُعد</h3>
                  <p className="text-xs text-white/55 mt-0.5">مرتب‌سازی، جستجو و خروجی اکسل/CSV مستقیم روی جدول فعال است</p>
                </div>
                <div className="no-print">
                  <Toggle value={bdBy} onChange={setBdBy} options={BD_TABS} />
                </div>
              </div>
              <Table
                columns={bdColumns}
                rows={bdRows}
                exportName={`meeting_${bdBy}_${meta.month || 'range'}`}
                searchable
              />
            </AppleCard>
          )}

          {/* Section 4: Pareto 80/20 Concentration */}
          {showSection(3) && (
            <AppleCard className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-violet-400" />
                  <div>
                    <h3 className="text-sm font-bold">تحلیل تمرکز پارتو (قانون ۲۰/۸۰)</h3>
                    <p className="text-xs text-white/60">
                      {pareto.total_count
                        ? `از مجموع ${fa(pareto.total_count)} مورد، تنها ${fa(pareto.top80_count)} مورد (${pct(pareto.top80_pct_entities)}) ۸۰٪ فروش خالص این برش را ساخته‌اند.`
                        : 'داده‌ای برای تحلیل پارتو در این برش وجود ندارد.'}
                    </p>
                  </div>
                </div>
                <div className="no-print">
                  <Toggle
                    value={paretoBy}
                    onChange={setParetoBy}
                    options={[
                      ['customer', 'مشتریان'],
                      ['product', 'کالاها'],
                    ]}
                  />
                </div>
              </div>

              {pareto.top_items?.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  {pareto.top_items.slice(0, 10).map((item, idx) => (
                    <div key={item.key} className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                      <div className="flex items-center justify-between text-[11px] text-white/50">
                        <span>رتبه {fa(idx + 1)}</span>
                        <span className="text-emerald-400 font-semibold">{pct(item.share)}</span>
                      </div>
                      <div className="mt-1 text-xs font-semibold truncate" title={item.key}>{item.key}</div>
                      <div className="mt-1.5 text-xs text-white/80 tabular-nums">{billions1(item.net_rial)}</div>
                    </div>
                  ))}
                </div>
              )}
            </AppleCard>
          )}
        </>
      )}
    </div>
  )
}
