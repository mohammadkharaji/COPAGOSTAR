import { useAppearance } from './AppearanceContext'
import { billions1, fa } from './format'

const faNum = (n) => (n == null ? '—' : fa(n))
const faDateTime = (iso) => (iso ? new Date(iso).toLocaleString('fa-IR') : '—')

export function HealthCoreSwitch({ cores = {}, value, onChange }) {
  const { isDark } = useAppearance()
  const entries = Object.entries(cores)
  if (entries.length < 2) return null
  return (
    <div role="group" aria-label="هستهٔ گزارش سلامت" className={`inline-flex items-center gap-1 p-1 rounded-2xl border ${isDark ? 'bg-white/[0.04] border-white/[0.08]' : 'bg-slate-100/90 border-slate-200/80'}`}>
      {entries.map(([k, label]) => (
        <button
          key={k}
          type="button"
          aria-pressed={value === k}
          onClick={() => onChange?.(k)}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${value === k ? 'bg-gradient-to-l from-emerald-600 to-teal-500 text-white' : isDark ? 'text-slate-400 hover:text-slate-100' : 'text-slate-600 hover:text-slate-900'}`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

function Row({ label, value }) {
  const { isDark } = useAppearance()
  return (
    <div className="flex justify-between gap-3 text-xs py-1">
      <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>{label}</span>
      <b className="font-bold tabular-nums">{value}</b>
    </div>
  )
}

// Chain (ch) report from /data-health?core=ch: its own BI block plus the per-core row checks.
export function ChainHealthSection({ quality }) {
  const bi = quality?.bi_core ?? {}
  return (
    <section className="sr-surface-card rounded-2xl sm:rounded-3xl p-4 sm:p-6 w-full" dir="rtl">
      <h2 className="text-sm sm:text-base font-extrabold mb-3">گزارش سلامت داده زنجیره‌ای</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
        <div>
          <Row label="آخرین همگام‌سازی موفق BI" value={faDateTime(bi.last_successful_sync)} />
          <Row label="آخرین تاریخ فاکتور" value={bi.max_invoice_date || '—'} />
          <Row label="ردیف‌های BI" value={faNum(bi.rows)} />
          <Row label="فاکتورهای BI" value={faNum(bi.invoices)} />
          <Row label="فروش خالص (ریال)" value={bi.net_rial == null ? '—' : billions1(bi.net_rial)} />
        </div>
        <div>
          <Row label="کل ردیف‌ها" value={faNum(quality?.rows)} />
          <Row label="بدون کد مشتری" value={faNum(quality?.null_customer_code)} />
          <Row label="بدون تاریخ فاکتور" value={faNum(quality?.null_invoice_date)} />
          <Row label="ردیف منفی غیرمرجوعی" value={faNum(quality?.negative_rows_non_return)} />
        </div>
      </div>
    </section>
  )
}
