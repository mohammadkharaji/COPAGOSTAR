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
      {r.error && (
        <div
          className="rounded-2xl p-4 text-xs font-semibold border bg-[#FF453A]/10 border-[#FF453A]/25 text-[#FF453A]"
          role="alert"
        >
          دریافت داده ناموفق بود.
        </div>
      )}
      {r.loading && !r.data && (
        <div className="text-center py-8 text-xs font-medium text-[var(--text-muted)]">در حال بارگذاری…</div>
      )}
      {r.data && (() => {
        const j = r.data
        if (j.available === false) {
          return (
            <div className="text-center py-8 text-xs font-medium text-[var(--text-muted)]" role="status">
              {j.reason}
            </div>
          )
        }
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
              <div className={`flex items-center justify-between pt-3 border-t flex-wrap gap-2 ${
                isDark ? 'border-white/[0.06]' : 'border-slate-200/40'
              }`}>
                <button
                  className="glass-pill rounded-full px-4 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[#0A84FF]/10 transition-all disabled:opacity-40 cursor-pointer"
                  type="button"
                  disabled={page === 0 || r.loading}
                  onClick={() => setPage((n) => n - 1)}
                >
                  صفحهٔ قبل
                </button>
                <span className="text-xs text-[var(--text-secondary)] tabular-nums font-medium" role="status" aria-live="polite">
                  صفحهٔ {fa(page + 1)} از {fa(pages)} · {fa(j.count)} حواله
                </span>
                <button
                  className="glass-pill rounded-full px-4 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[#0A84FF]/10 transition-all disabled:opacity-40 cursor-pointer"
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
