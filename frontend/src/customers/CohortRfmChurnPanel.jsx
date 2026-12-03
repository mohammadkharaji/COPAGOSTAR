import { AlertTriangle, Layers, Users } from 'lucide-react'
import { useAppearance } from '../AppearanceContext'
import { fa, fa2 } from '../format'
import { Table } from '../ui'

const SEG_FA = {
  Champions: 'قهرمانان (Champions)',
  Loyal: 'وفادار (Loyal)',
  Potential: 'پتانسیل رشد',
  AtRisk: 'در خطر ریزش',
  Hibernating: 'کم‌فعال / راکد',
}

export default function CohortRfmChurnPanel({ cohortRetention = [], rfmSegments = [], earlyChurnRisk = [], openCustomer }) {
  const { isDark } = useAppearance()
  if (!cohortRetention.length && !rfmSegments.length && !earlyChurnRisk.length) return null

  const card = isDark
    ? 'bg-[#0F1412] border-white/[0.06] text-slate-100'
    : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
  const sub = isDark ? 'text-slate-400' : 'text-slate-600'

  return (
    <div className="space-y-5 mt-5">
      {/* RFM Segments */}
      {rfmSegments.length > 0 && (
        <div className={`rounded-2xl sm:rounded-3xl border p-4 sm:p-6 ${card}`}>
          <div className="flex items-center gap-2 mb-3">
            <Users size={18} className="text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-sm sm:text-base font-bold">بخش‌بندی RFM مشتریان (تازگی · تکرار · ارزش)</h3>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {rfmSegments.map((s) => (
              <div key={s.segment} className={`p-3 rounded-xl border ${isDark ? 'bg-white/[0.03] border-white/10' : 'bg-slate-50 border-slate-200'}`}>
                <div className={`text-[11px] font-bold ${sub}`}>{SEG_FA[s.segment] || s.segment}</div>
                <div className="text-lg font-black tabular-nums mt-1">{fa(s.count)}</div>
                <div className={`text-[11px] tabular-nums ${sub}`}>{fa(s.pct)}٪ · {fa(s.sales_rial)} ریال</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Cohort Retention Matrix */}
      {cohortRetention.length > 0 && (
        <div className={`rounded-2xl sm:rounded-3xl border p-4 sm:p-6 overflow-x-auto ${card}`}>
          <div className="flex items-center gap-2 mb-3">
            <Layers size={18} className="text-sky-600 dark:text-sky-400" />
            <h3 className="text-sm sm:text-base font-bold">ماتریس ماندگاری کوهورت ماهانه (Cohort Retention)</h3>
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
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle size={18} className="text-amber-600 dark:text-amber-400" />
            <div>
              <h3 className="text-sm sm:text-base font-bold">هشدار ریزش زودهنگام بر مبنای چرخه خرید شخصی</h3>
              <p className={`text-xs ${sub}`}>مشتریان با حداقل ۳ فاکتور که فاصله خرید اخیرشان بیش از ۲ برابر میانگین چرخه شخصی آن‌ها شده است</p>
            </div>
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
    </div>
  )
}
