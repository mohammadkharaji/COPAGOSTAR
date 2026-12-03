import { ArrowUpDown, ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react'
import { fa } from '../format'
import { Status, rial } from '../ui'

const STATUS_COLORS = {
  'فعال': '#30D158',
  'غیرفعال': '#FF453A',
  'غيرفعال': '#FF453A',
  'ثبت موقت': '#0A84FF',
  'درحال ویرایش': '#BF5AF2',
  'نامشخص': '#64748B',
}

const GRADE_COLORS = {
  'VIP': '#FF9F0A',
  'A': '#30D158',
  'B': '#0A84FF',
  'C': '#BF5AF2',
  'D': '#64748B',
  'بدون گرید': '#475569',
}

export default function CustomerStatusTable({ isDark, list, page, setPage, handleSort, openCustomer }) {
  return (
    <div className="glass-surface rounded-3xl overflow-hidden transition-all">
      <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--glass-divider)]">
        <div>
          <h2 className="text-base font-extrabold tracking-tight flex items-center gap-2 text-[var(--text-primary)]">
            <span>فهرست جامع مشتریان</span>
            <span className="text-xs px-2.5 py-0.5 rounded-full font-sans font-bold tabular-nums bg-[#0A84FF]/15 border border-[#0A84FF]/25 text-[#0A84FF]">
              {fa(list.data?.total_count || 0)} مورد یافته‌شده
            </span>
          </h2>
          <p className="text-xs mt-0.5 text-[var(--text-secondary)] tabular-nums">
            صفحه {fa(list.data?.page || 1)} از {fa(list.data?.total_pages || 1)} (نمایش ۴۰ ردیف در هر صفحه)
          </p>
        </div>

        {list.data?.total_pages > 1 && (
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="glass-pill p-2 rounded-full text-xs font-bold text-[var(--text-primary)] transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed hover:bg-[#0A84FF]/15"
            >
              <ChevronRight size={16} />
            </button>
            <span className="text-xs font-sans font-bold px-2 tabular-nums text-[var(--text-primary)]">{fa(page)} / {fa(list.data.total_pages)}</span>
            <button
              disabled={page >= list.data?.total_pages}
              onClick={() => setPage((p) => p + 1)}
              className="glass-pill p-2 rounded-full text-xs font-bold text-[var(--text-primary)] transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed hover:bg-[#0A84FF]/15"
            >
              <ChevronLeft size={16} />
            </button>
          </div>
        )}
      </div>

      <Status state={list}>{(data) => {
        const items = data.items || []
        if (!items.length) {
          return (
            <div className="p-12 text-center text-[var(--text-muted)] text-sm">
              موردی مطابق با فیلترهای انتخابی یافت نشد.
            </div>
          )
        }

        return (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs tabular-nums">
              <thead className="sticky top-0 z-10 glass-elevated backdrop-blur-md">
                <tr className="border-b border-[var(--glass-divider)] text-[11px] font-bold text-[var(--text-secondary)]">
                  <th className="py-3.5 px-4 cursor-pointer hover:text-[#0A84FF] transition-colors" onClick={() => handleSort('code')}>
                    <div className="flex items-center gap-1"><span>کد مشتری</span><ArrowUpDown size={11} /></div>
                  </th>
                  <th className="py-3.5 px-4 cursor-pointer hover:text-[#0A84FF] transition-colors" onClick={() => handleSort('name')}>
                    <div className="flex items-center gap-1"><span>نام مشتری</span><ArrowUpDown size={11} /></div>
                  </th>
                  <th className="py-3.5 px-4 cursor-pointer hover:text-[#0A84FF] transition-colors" onClick={() => handleSort('status')}>
                    <div className="flex items-center gap-1"><span>وضعیت دیتابیس</span><ArrowUpDown size={11} /></div>
                  </th>
                  <th className="py-3.5 px-4 cursor-pointer hover:text-[#0A84FF] transition-colors" onClick={() => handleSort('branch')}>
                    <div className="flex items-center gap-1"><span>مرکز فروش (شعبه)</span><ArrowUpDown size={11} /></div>
                  </th>
                  <th className="py-3.5 px-4">لاین فروش</th>
                  <th className="py-3.5 px-4 cursor-pointer hover:text-[#0A84FF] transition-colors" onClick={() => handleSort('grade')}>
                    <div className="flex items-center gap-1"><span>گرید</span><ArrowUpDown size={11} /></div>
                  </th>
                  <th className="py-3.5 px-4">صنف</th>
                  <th className="py-3.5 px-4">مسیر</th>
                  <th className="py-3.5 px-4 text-left cursor-pointer hover:text-[#0A84FF] transition-colors" onClick={() => handleSort('sales')}>
                    <div className="flex items-center justify-end gap-1"><span>فروش ماه جاری</span><ArrowUpDown size={11} /></div>
                  </th>
                  <th className="py-3.5 px-4 text-center">وضعیت خرید</th>
                  <th className="py-3.5 px-4 text-center">اقدام</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isDark ? 'divide-white/[0.05]' : 'divide-slate-200/40'}`}>
                {items.map((row) => {
                  const statusColor = STATUS_COLORS[row.status] || '#64748B'
                  const gradeColor = GRADE_COLORS[row.grade] || '#64748B'

                  return (
                    <tr key={row.customer_code} className={`transition-colors ${isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-white/60'}`}>
                      <td className="py-3.5 px-4 font-sans font-bold text-[var(--text-secondary)] tabular-nums">{row.customer_code}</td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-[var(--text-primary)]">{row.customer_name}</div>
                        <div className="text-[10px] mt-0.5 line-clamp-1 text-[var(--text-muted)]">
                          {row.route_no ? `مسیر: ${row.route_no}` : '—'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border"
                          style={{ backgroundColor: `${statusColor}18`, borderColor: `${statusColor}35`, color: statusColor }}
                        >
                          <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: statusColor }} />
                          {row.status || 'نامشخص'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-medium text-[var(--text-secondary)]">{row.branch || '—'}</td>
                      <td className="py-3.5 px-4 text-[11px] text-[var(--text-secondary)]">{row.sales_line || '—'}</td>
                      <td className="py-3.5 px-4">
                        {row.grade ? (
                          <span
                            className="font-sans font-extrabold px-2 py-0.5 rounded-md text-[10px] border"
                            style={{ backgroundColor: `${gradeColor}18`, borderColor: `${gradeColor}35`, color: gradeColor }}
                          >
                            {row.grade}
                          </span>
                        ) : (
                          <span className="text-[var(--text-muted)] text-[10px]">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-[11px] text-[var(--text-secondary)]">{row.guild || '—'}</td>
                      <td className="py-3.5 px-4 font-sans text-[11px] text-[var(--text-secondary)] tabular-nums">{row.route_no ? `مسیر ${row.route_no}` : '—'}</td>
                      <td className="py-3.5 px-4 text-left font-sans tabular-nums font-bold">
                        {row.month_sales_rial > 0 ? <span className={isDark ? 'text-[#30D158]' : 'text-[#16A34A]'}>{rial(row.month_sales_rial)}</span> : <span className="text-[var(--text-muted)]">—</span>}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        {row.is_added ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#0A84FF]/15 border border-[#0A84FF]/30 text-[#0A84FF]">اضافه شده جدید</span>
                        ) : row.is_churned ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#FF453A]/15 border border-[#FF453A]/30 text-[#FF453A]">غیرفعال‌شده (ریزش)</span>
                        ) : row.bought_in_month ? (
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${isDark ? 'bg-[#30D158]/15 border-[#30D158]/30 text-[#30D158]' : 'bg-[#16A34A]/12 border-[#16A34A]/30 text-[#16A34A]'}`}>خریدار فعال</span>
                        ) : row.status === 'فعال' ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#FF9F0A]/12 border border-[#FF9F0A]/25 text-[#FF9F0A]">فعال بدون خرید (راکد)</span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-500/12 border border-slate-500/20 text-[var(--text-muted)]">بدون خرید</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        {openCustomer && (
                          <button
                            onClick={() => openCustomer(row.customer_code)}
                            className="glass-pill p-1.5 rounded-full text-xs font-bold text-[#0A84FF] hover:bg-[#0A84FF]/15 transition-all cursor-pointer"
                            title="مشاهده پروفایل مشتری"
                          >
                            <ExternalLink size={13} />
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )
      }}</Status>

      {list.data?.total_pages > 1 && (
        <div className="p-4 sm:p-5 border-t border-[var(--glass-divider)] flex items-center justify-between text-xs">
          <span className="text-[var(--text-secondary)] tabular-nums">
            نمایش ردیف {fa((page - 1) * 40 + 1)} تا {fa(Math.min(page * 40, list.data.total_count))} از مجموع {fa(list.data.total_count)} مشتری
          </span>
          <div className="flex items-center gap-1.5">
            <button
              disabled={page <= 1}
              onClick={() => setPage(1)}
              className="glass-pill px-3 py-1.5 rounded-full font-bold text-[var(--text-primary)] transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed hover:bg-[#0A84FF]/15"
            >
              اولین
            </button>
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="glass-pill px-3 py-1.5 rounded-full font-bold text-[var(--text-primary)] transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed hover:bg-[#0A84FF]/15"
            >
              قبلی
            </button>
            <span className="font-sans font-bold px-3 tabular-nums text-[var(--text-primary)]">{fa(page)} / {fa(list.data.total_pages)}</span>
            <button
              disabled={page >= list.data.total_pages}
              onClick={() => setPage((p) => p + 1)}
              className="glass-pill px-3 py-1.5 rounded-full font-bold text-[var(--text-primary)] transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed hover:bg-[#0A84FF]/15"
            >
              بعدی
            </button>
            <button
              disabled={page >= list.data.total_pages}
              onClick={() => setPage(list.data.total_pages)}
              className="glass-pill px-3 py-1.5 rounded-full font-bold text-[var(--text-primary)] transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed hover:bg-[#0A84FF]/15"
            >
              آخرین
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
