import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Printer, X, FileText, TrendingUp, TrendingDown, Target, PackageCheck, RotateCcw } from 'lucide-react'
import { useApi } from '../api'
import { useAppearance } from '../AppearanceContext'
import { billions1, fa, monthLabel } from '../format'

const pct = (v) => (v == null ? '—' : `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }).format(v * 100)}٪`)

export default function BoardPackModal({
  open,
  onClose,
  core = 'kg',
  coreName = 'کوپا گستر',
  month = '',
  lastDataDate = '',
}) {
  const { isDark } = useAppearance()
  const [printing, setPrinting] = useState(false)

  const bundle = useApi('/overview/bundle', { core, month }, open)
  const target = useApi('/target', { core, month, by: 'branch' }, open)

  const overview = bundle.data?.overview || {}
  const retTotal = bundle.data?.returns_summary?.available ? bundle.data.returns_summary.total : null
  const targetSummary = target.data?.summary || {}
  const branchRows = useMemo(() => {
    const raw = Array.isArray(target.data?.rows) ? target.data.rows : []
    return raw.filter((r) => (r.target_rial || 0) > 0 || (r.sales_rial || 0) > 0)
  }, [target.data])

  const topBranches = useMemo(() => {
    return [...branchRows]
      .sort((a, b) => (b.rial_pct ?? 0) - (a.rial_pct ?? 0))
      .slice(0, 5)
  }, [branchRows])

  const bottomBranches = useMemo(() => {
    return [...branchRows]
      .filter((r) => (r.target_rial || 0) > 0)
      .sort((a, b) => (a.rial_pct ?? 0) - (b.rial_pct ?? 0))
      .slice(0, 5)
  }, [branchRows])

  const activeMonthLabel = useMemo(() => {
    if (month) return monthLabel(month)
    const months = Array.isArray(bundle.data?.months) ? bundle.data.months : []
    const last = months[months.length - 1]
    return last?.year_month ? monthLabel(last.year_month) : 'کل دوره جاری'
  }, [month, bundle.data])

  const generatedDate = useMemo(() => {
    if (lastDataDate) return lastDataDate
    try {
      return new Intl.DateTimeFormat('fa-IR').format(new Date())
    } catch {
      return '—'
    }
  }, [lastDataDate])

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose?.()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  useEffect(() => {
    const cleanup = () => {
      document.body.classList.remove('sr-printing-board-pack')
      setPrinting(false)
    }
    window.addEventListener('afterprint', cleanup)
    return () => {
      window.removeEventListener('afterprint', cleanup)
      document.body.classList.remove('sr-printing-board-pack')
    }
  }, [])

  const handlePrint = useCallback(() => {
    setPrinting(true)
    document.body.classList.add('sr-printing-board-pack')
    try {
      window.print?.()
    } finally {
      setTimeout(() => {
        document.body.classList.remove('sr-printing-board-pack')
        setPrinting(false)
      }, 500)
    }
  }, [])

  if (!open) return null

  const grossRial = overview.sum_rial_vat ?? 0
  const netRial = overview.net_rial ?? 0
  const qtyNet = overview.sum_qty_net ?? overview.sum_qty ?? 0
  const returnedRial = Math.abs(retTotal?.return_rial ?? 0)
  const returnRatio = retTotal?.return_percent ?? (grossRial > 0 ? returnedRial / grossRial : 0)
  const targetRial = targetSummary.target_rial ?? 0
  const actualRial = targetSummary.sales_rial ?? netRial
  const targetPct = targetRial > 0 ? actualRial / targetRial : targetSummary.rial_pct ?? null
  const loading = bundle.loading || target.loading

  const packBody = (
    <div dir="rtl" className="space-y-5 text-slate-900">
      {/* Official Header */}
      <div className="flex items-start justify-between gap-4 pb-4 border-b-2 border-emerald-700">
        <div>
          <div className="text-xs font-bold text-emerald-700">هلدینگ آماده لذیذ · شرکت پخش {coreName}</div>
          <h3 className="text-xl font-black text-slate-900 mt-1">گزارش رسمی خلاصه عملکرد هیئت‌مدیره</h3>
          <p className="text-xs text-slate-600 mt-0.5">دوره گزارش: {activeMonthLabel}</p>
        </div>
        <div className="text-left text-xs text-slate-600 space-y-0.5 shrink-0">
          <div>
            تاریخ مبنای داده: <strong className="text-slate-900 tabular-nums">{generatedDate}</strong>
          </div>
          <div>واحد مبالغ: ریال · احجام: کارتن</div>
        </div>
      </div>

      {/* Executive KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center gap-1.5 text-xs text-slate-600 font-semibold">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
            <span>فروش خالص (میلیارد ریال)</span>
          </div>
          <div className="text-lg font-black text-slate-900 mt-1 tabular-nums">{billions1(netRial)}</div>
          <div className="text-xs text-slate-500 mt-0.5 tabular-nums">ناخالص: {billions1(grossRial)}</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center gap-1.5 text-xs text-slate-600 font-semibold">
            <PackageCheck className="w-3.5 h-3.5 text-sky-700" aria-hidden="true" />
            <span>حجم فروش خالص (کارتن)</span>
          </div>
          <div className="text-lg font-black text-slate-900 mt-1 tabular-nums">{fa(Math.round(qtyNet))}</div>
          <div className="text-xs text-slate-500 mt-0.5 tabular-nums">تعداد فاکتور: {fa(overview.invoice_count ?? 0)}</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center gap-1.5 text-xs text-slate-600 font-semibold">
            <Target className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
            <span>تحقق تارگت ریالی</span>
          </div>
          <div className="text-lg font-black text-slate-900 mt-1 tabular-nums">{pct(targetPct)}</div>
          <div className="text-xs text-slate-500 mt-0.5 tabular-nums">هدف: {billions1(targetRial)} م‌ر</div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
          <div className="flex items-center gap-1.5 text-xs text-slate-600 font-semibold">
            <RotateCcw className="w-3.5 h-3.5 text-rose-700" aria-hidden="true" />
            <span>مرجوعی و سهم از فروش</span>
          </div>
          <div className="text-lg font-black text-slate-900 mt-1 tabular-nums">{billions1(returnedRial)}</div>
          <div className="text-xs text-slate-500 mt-0.5 tabular-nums">نسبت مرجوعی: {pct(returnRatio)}</div>
        </div>
      </div>

      {/* Top 5 & Bottom 5 Branches */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-200 p-3.5 bg-white">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-bold text-emerald-800 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4" aria-hidden="true" />
              ۵ شعبه برتر تحقق تارگت
            </span>
          </div>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-1.5 text-right font-semibold">شعبه</th>
                <th className="py-1.5 text-left font-semibold">فروش (م‌ر)</th>
                <th className="py-1.5 text-left font-semibold">تحقق</th>
              </tr>
            </thead>
            <tbody>
              {topBranches.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-4 text-center text-slate-400">داده‌ای برای نمایش ثبت نشده است</td>
                </tr>
              ) : (
                topBranches.map((r) => (
                  <tr key={r.key || r.label} className="border-b border-slate-100 last:border-0">
                    <td className="py-1.5 font-semibold text-slate-800">{r.label || r.key || '—'}</td>
                    <td className="py-1.5 text-left tabular-nums text-slate-700">{billions1(r.sales_rial ?? 0)}</td>
                    <td className="py-1.5 text-left tabular-nums font-bold text-emerald-700">{pct(r.rial_pct)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="rounded-2xl border border-slate-200 p-3.5 bg-white">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-bold text-rose-800 flex items-center gap-1.5">
              <TrendingDown className="w-4 h-4" aria-hidden="true" />
              ۵ شعبه نیازمند تمرکز
            </span>
          </div>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-1.5 text-right font-semibold">شعبه</th>
                <th className="py-1.5 text-left font-semibold">فروش (م‌ر)</th>
                <th className="py-1.5 text-left font-semibold">تحقق</th>
              </tr>
            </thead>
            <tbody>
              {bottomBranches.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-4 text-center text-slate-400">داده‌ای برای نمایش ثبت نشده است</td>
                </tr>
              ) : (
                bottomBranches.map((r) => (
                  <tr key={r.key || r.label} className="border-b border-slate-100 last:border-0">
                    <td className="py-1.5 font-semibold text-slate-800">{r.label || r.key || '—'}</td>
                    <td className="py-1.5 text-left tabular-nums text-slate-700">{billions1(r.sales_rial ?? 0)}</td>
                    <td className="py-1.5 text-left tabular-nums font-bold text-rose-700">{pct(r.rial_pct)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
        <span>سامانه هوشمند پایش فروش کوپا گستر</span>
        <span>استخراج‌شده از هسته داده {coreName}</span>
      </div>
    </div>
  )

  return (
    <>
      {createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="پیش‌نمایش گزارش رسمی هیئت‌مدیره"
          dir="rtl"
          className="fixed inset-0 z-[135] flex items-center justify-center p-3 sm:p-6 bg-black/60"
          onClick={onClose}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`sr-liquid-glass-heavy sr-popover-enter w-full max-w-4xl max-h-[92dvh] rounded-3xl flex flex-col overflow-hidden border shadow-2xl ${
              isDark ? 'border-white/15 text-slate-100' : 'border-slate-200/90 text-slate-900'
            }`}
          >
            <div className={`flex items-center justify-between gap-3 px-5 py-4 border-b shrink-0 flex-wrap ${
              isDark ? 'border-white/10' : 'border-slate-200/80'
            }`}>
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-700/15 border border-emerald-500/30 flex items-center justify-center text-emerald-500">
                  <FileText className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className={`text-sm sm:text-base font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    بسته گزارش رسمی هیئت‌مدیره (PDF)
                  </h2>
                  <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    چیدمان آماده چاپ A4 عمودی با سربرگ رسمی کوپا گستر
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrint}
                  disabled={loading || printing}
                  className="sr-focus-ring sr-pressable inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-700 hover:bg-emerald-800 text-white disabled:opacity-60 cursor-pointer"
                >
                  <Printer className="w-4 h-4" aria-hidden="true" />
                  <span>چاپ / ذخیره PDF</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="بستن گزارش رسمی"
                  className={`sr-focus-ring inline-flex items-center justify-center w-9 h-9 rounded-xl border ${
                    isDark ? 'border-white/15 bg-white/[0.06] text-slate-200 hover:bg-white/[0.12]' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 bg-slate-100/90 dark:bg-slate-950/60">
              {loading ? (
                <div className="rounded-2xl bg-white p-8 text-center text-sm font-semibold text-slate-600 border border-slate-200">
                  در حال آماده‌سازی داده‌های گزارش رسمی…
                </div>
              ) : (
                <div className="rounded-2xl bg-white p-6 sm:p-8 shadow-sm border border-slate-200 max-w-3xl mx-auto">
                  {packBody}
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body,
      )}

      {createPortal(
        <div className="sr-board-pack-print-root hidden print:block bg-white p-6">
          {packBody}
        </div>,
        document.body,
      )}
    </>
  )
}
