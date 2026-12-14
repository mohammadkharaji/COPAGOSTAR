import { useState } from 'react'
import { useApi } from '../api'
import { useAppearance } from '../AppearanceContext'
import { fa } from '../format'
import { Table } from '../ui'

const PAGE_SIZE = 50

export default function ReturnsTable({ q, openCustomer, columns }) {
  const [page, setPage] = useState(0)
  const r = useApi('/returns/list', { ...q, limit: PAGE_SIZE, offset: page * PAGE_SIZE })
  const { isDark } = useAppearance()

  return (
    <div className="space-y-4">
      {r.error && <div className="banner err" role="alert">دریافت داده ناموفق بود.</div>}
      {r.loading && !r.data && <div className="text-center py-8 text-xs text-[#86868B]">در حال بارگذاری…</div>}
      {r.data && (() => {
        const j = r.data
        if (j.available === false) return <div className="text-center py-8 text-xs text-[#86868B]" role="status">{j.reason}</div>
        const pages = Math.max(1, Math.ceil(j.count / PAGE_SIZE))
        return (
          <>
            <Table
              name="برگشتی-حواله"
              rows={j.rows}
              onRow={openCustomer ? (x) => x.customer_code && openCustomer(x.customer_code) : undefined}
              columns={columns}
            />
            {j.count > 0 && (
              <div className="flex items-center justify-between pt-3 border-t border-black/[0.04] dark:border-white/[0.06] flex-wrap gap-2">
                <button
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors disabled:opacity-40 cursor-pointer ${
                    isDark ? 'bg-white/10 hover:bg-white/15 text-white' : 'bg-black/[0.05] hover:bg-black/[0.08] text-[#1D1D1F]'
                  }`}
                  type="button"
                  disabled={page === 0 || r.loading}
                  onClick={() => setPage((n) => n - 1)}
                >
                  صفحهٔ قبل
                </button>
                <span className="text-xs text-[#86868B] dark:text-[#98989D] tabular-nums" role="status" aria-live="polite">
                  صفحهٔ {fa(page + 1)} از {fa(pages)} · {fa(j.count)} حواله
                </span>
                <button
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors disabled:opacity-40 cursor-pointer ${
                    isDark ? 'bg-white/10 hover:bg-white/15 text-white' : 'bg-black/[0.05] hover:bg-black/[0.08] text-[#1D1D1F]'
                  }`}
                  type="button"
                  disabled={page + 1 >= pages || r.loading}
                  onClick={() => setPage((n) => n + 1)}
                >
                  صفحهٔ بعد
                </button>
              </div>
            )}
          </>
        )
      })()}
    </div>
  )
}
