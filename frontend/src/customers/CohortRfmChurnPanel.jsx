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

  const sub = 'text-[var(--text-secondary)]'

  return (
    <div className="space-y-5 mt-5">
      {/* RFM Segments */}
      {rfmSegments.length > 0 && (
        <div className="glass-surface rounded-3xl p-4 sm:p-6">
          <div className="flex items-center gap-2 mb-3">
            <Users size={18} className={isDark ? 'text-[#30D158]' : 'text-[#16A34A]'} />
            <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">بخش‌بندی RFM مشتریان (تازگی · تکرار · ارزش)</h3>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {rfmSegments.map((s) => (
              <div key={s.segment} className="glass-inset p-3.5 rounded-2xl">
                <div className={`text-[11px] font-bold ${sub}`}>{SEG_FA[s.segment] || s.segment}</div>
                <div className="text-lg font-black tabular-nums mt-1 text-[var(--text-primary)]">{fa(s.count)}</div>
                <div className={`text-[11px] tabular-nums ${sub}`}>{fa(s.pct)}٪ · {fa(s.sales_rial)} ریال</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Cohort Retention Matrix */}
      {cohortRetention.length > 0 && (
        <div className="glass-surface rounded-3xl p-4 sm:p-6 overflow-x-auto">
          <div className="flex items-center gap-2 mb-3">
            <Layers size={18} className="text-[#0A84FF]" />
            <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">ماتریس ماندگاری کوهورت ماهانه (Cohort Retention)</h3>
          </div>
          <table className="w-full text-right text-xs border-collapse tabular-nums min-w-[520px]">
            <thead className="sticky top-0 z-10 glass-elevated backdrop-blur-md">
              <tr className="border-b border-[var(--glass-divider)] text-[var(--text-secondary)]">
                <th className="py-3.5 px-4">ماه ورود</th>
                <th className="py-3.5 px-4">تعداد اولیه</th>
                {[0, 1, 2, 3, 4, 5].map((off) => (
                  <th key={off} className="py-3.5 px-4 text-center">M+{fa(off)}</th>
                ))}
              </tr>
            </thead>
            <tbody className={`divide-y ${isDark ? 'divide-white/[0.05]' : 'divide-slate-200/40'}`}>
              {cohortRetention.map((row) => (
                <tr key={row.cohort_month} className={`transition-colors ${isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-white/60'}`}>
                  <td className="py-3.5 px-4 font-bold text-[var(--text-primary)]">{row.cohort_label}</td>
                  <td className="py-3.5 px-4 tabular-nums text-[var(--text-secondary)]">{fa(row.size)}</td>
                  {[0, 1, 2, 3, 4, 5].map((off) => {
                    const cell = row.periods.find((p) => p.offset === off)
                    if (!cell) return <td key={off} className="py-3.5 px-4 text-center opacity-40">—</td>
                    const op = Math.max(0.12, Math.min(0.85, cell.retention_pct / 100))
                    return (
                      <td key={off} className="py-3.5 px-4 text-center">
                        <span
                          className="inline-block w-full py-1 px-2 rounded-lg font-bold tabular-nums text-[var(--text-primary)]"
                          style={{ backgroundColor: isDark ? `rgba(48, 209, 88, ${op})` : `rgba(22, 163, 74, ${op})` }}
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
        <div className="glass-surface rounded-3xl p-4 sm:p-6">
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle size={18} className="text-[#FF9F0A]" />
            <div>
              <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">هشدار ریزش زودهنگام بر مبنای چرخه خرید شخصی</h3>
              <p className={`text-xs ${sub}`}>مشتریان با حداقل ۳ فاکتور که فاصله خرید اخیرشان بیش از ۲ برابر میانگین چرخه شخصی آن‌ها شده است</p>
            </div>
          </div>
          <Table
            name="ریسک-ریزش-زودهنگام"
            rows={earlyChurnRisk}
            pageSize={10}
            onRow={openCustomer ? (r) => openCustomer(r.customer_code) : undefined}
            columns={[
              { label: 'کد مشتری', render: (r) => <span className="tabular-nums">{r.customer_code}</span>, value: (r) => r.customer_code },
              { label: 'نام مشتری', render: (r) => <b className="font-bold">{r.customer_name}</b>, value: (r) => r.customer_name },
              { label: 'شعبه', render: (r) => r.branch || '—', value: (r) => r.branch || '' },
              { label: 'تعداد فاکتور', render: (r) => <span className="tabular-nums">{fa(r.invoices)}</span>, value: (r) => r.invoices },
              { label: 'چرخه میانگین (روز)', render: (r) => <span className="tabular-nums">{fa2(r.avg_cycle_days)}</span>, value: (r) => r.avg_cycle_days },
              { label: 'تاخیر فعلی (روز)', render: (r) => <span className="text-[#FF453A] font-bold tabular-nums">{fa(r.days_since_last)}</span>, value: (r) => r.days_since_last },
              { label: 'نسبت ریسک', render: (r) => <span className="tabular-nums">{`${fa2(r.risk_ratio)}×`}</span>, value: (r) => r.risk_ratio },
              { label: 'فروش تجمعی (ریال)', render: (r) => <span className="tabular-nums">{fa(Math.round(r.total_sales_rial))}</span>, value: (r) => r.total_sales_rial },
            ]}
          />
        </div>
      )}
    </div>
  )
}
