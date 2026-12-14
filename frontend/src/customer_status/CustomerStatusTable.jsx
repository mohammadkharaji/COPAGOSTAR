import { ArrowUpDown, ChevronLeft, ChevronRight, ExternalLink, Search, X } from 'lucide-react'
import { fa } from '../format'
import { Status, rial } from '../ui'

const STATUS_COLORS = {
  'فعال': '#10B981',
  'غیرفعال': '#EF4444',
  'غيرفعال': '#EF4444',
  'ثبت موقت': '#06B6D4',
  'درحال ویرایش': '#8B5CF6',
  'نامشخص': '#64748B',
}

const GRADE_COLORS = {
  'VIP': '#F59E0B',
  'A': '#10B981',
  'B': '#06B6D4',
  'C': '#8B5CF6',
  'D': '#64748B',
  'بدون گرید': '#475569',
}

export default function CustomerStatusTable({ isDark, list, page, setPage, handleSort, openCustomer, searchQuery = '', onSearchChange }) {
  return (
    <div className={`rounded-3xl border overflow-hidden transition-colors ${
      isDark ? 'bg-[var(--sr-bg-surface)] border-white/[0.06] text-slate-100 shadow-sm' : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
    }`}>
      <div className={`p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b ${
        isDark ? 'border-white/[0.06]' : 'border-slate-200/80'
      }`}>
        <div>
          <h2 className="text-base font-extrabold flex items-center gap-2">
            <span>فهرست جامع مشتریان</span>
            <span className={`text-xs px-2.5 py-0.5 rounded-full font-sans font-bold border ${
              isDark ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}>
              {fa(list.data?.total_count || 0)} مورد یافته‌شده
            </span>
          </h2>
          <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            صفحه {fa(list.data?.page || 1)} از {fa(list.data?.total_pages || 1)} (نمایش ۴۰ ردیف در هر صفحه)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-stretch lg:self-auto justify-between lg:justify-end">
          {onSearchChange && (
            <div className="relative flex-1 sm:flex-initial sm:w-64 md:w-72">
              <Search
                size={14}
                aria-hidden="true"
                className={`absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none ${isDark ? 'text-slate-400' : 'text-slate-500'}`}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="جستجو بر اساس نام یا کد مشتری..."
                aria-label="جستجو بر اساس نام یا کد مشتری"
                className={`w-full pr-9 pl-8 py-2 rounded-xl text-xs font-medium border sr-focus-ring transition-colors ${
                  isDark
                    ? 'bg-[var(--sr-bg-canvas)] border-white/10 text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/60'
                    : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-emerald-600'
                }`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="پاک کردن جستجو"
                  className={`absolute left-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-md cursor-pointer transition-colors ${
                    isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  <X size={13} />
                </button>
              )}
            </div>
          )}

          {list.data?.total_pages > 1 && (
            <div className="flex items-center gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className={`p-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                  isDark ? 'bg-white/[0.03] border-white/10 text-slate-200 hover:bg-white/[0.08]' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <ChevronRight size={16} />
              </button>
              <span className="text-xs font-sans font-bold px-2">{fa(page)} / {fa(list.data.total_pages)}</span>
              <button
                disabled={page >= list.data?.total_pages}
                onClick={() => setPage((p) => p + 1)}
                className={`p-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                  isDark ? 'bg-white/[0.03] border-white/10 text-slate-200 hover:bg-white/[0.08]' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <ChevronLeft size={16} />
              </button>
            </div>
          )}
        </div>
      </div>

      <Status state={list}>{(data) => {
        const items = data.items || []
        if (!items.length) {
          return (
            <div className="p-12 text-center text-slate-400 text-sm">
              موردی مطابق با فیلترهای انتخابی یافت نشد.
            </div>
          )
        }

        return (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead>
                <tr className={`border-b text-xs font-bold ${
                  isDark ? 'bg-white/[0.02] border-white/[0.06] text-slate-400' : 'bg-slate-50/80 border-slate-100 text-slate-600'
                }`}>
                  <th className="py-3.5 px-4 cursor-pointer hover:text-emerald-400" onClick={() => handleSort('code')}>
                    <div className="flex items-center gap-1"><span>کد مشتری</span><ArrowUpDown size={11} /></div>
                  </th>
                  <th className="py-3.5 px-4 cursor-pointer hover:text-emerald-400" onClick={() => handleSort('name')}>
                    <div className="flex items-center gap-1"><span>نام مشتری</span><ArrowUpDown size={11} /></div>
                  </th>
                  <th className="py-3.5 px-4 cursor-pointer hover:text-emerald-400" onClick={() => handleSort('status')}>
                    <div className="flex items-center gap-1"><span>وضعیت دیتابیس</span><ArrowUpDown size={11} /></div>
                  </th>
                  <th className="py-3.5 px-4 cursor-pointer hover:text-emerald-400" onClick={() => handleSort('branch')}>
                    <div className="flex items-center gap-1"><span>مرکز فروش (شعبه)</span><ArrowUpDown size={11} /></div>
                  </th>
                  <th className="py-3.5 px-4">لاین فروش</th>
                  <th className="py-3.5 px-4 cursor-pointer hover:text-emerald-400" onClick={() => handleSort('grade')}>
                    <div className="flex items-center gap-1"><span>گرید</span><ArrowUpDown size={11} /></div>
                  </th>
                  <th className="py-3.5 px-4">صنف</th>
                  <th className="py-3.5 px-4">مسیر</th>
                  <th className="py-3.5 px-4 text-left cursor-pointer hover:text-emerald-400" onClick={() => handleSort('sales')}>
                    <div className="flex items-center justify-end gap-1"><span>فروش ماه جاری</span><ArrowUpDown size={11} /></div>
                  </th>
                  <th className="py-3.5 px-4 text-center">وضعیت خرید</th>
                  <th className="py-3.5 px-4 text-center">اقدام</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isDark ? 'divide-white/[0.04]' : 'divide-slate-100'}`}>
                {items.map((row) => {
                  const statusColor = STATUS_COLORS[row.status] || '#64748B'
                  const gradeColor = GRADE_COLORS[row.grade] || '#64748B'

                  return (
                    <tr key={row.customer_code} className={`transition-colors ${isDark ? 'hover:bg-white/[0.02]' : 'hover:bg-slate-50/80'}`}>
                      <td className={`py-3.5 px-4 font-sans font-bold ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>{row.customer_code}</td>
                      <td className="py-3.5 px-4">
                        <div className={`font-bold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>{row.customer_name}</div>
                        <div className={`text-xs mt-0.5 line-clamp-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                          {row.route_no ? `مسیر: ${row.route_no}` : '—'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold border"
                          style={{ backgroundColor: `${statusColor}15`, borderColor: `${statusColor}30`, color: statusColor }}
                        >
                          <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: statusColor }} />
                          {row.status || 'نامشخص'}
                        </span>
                      </td>
                      <td className={`py-3.5 px-4 font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>{row.branch || '—'}</td>
                      <td className={`py-3.5 px-4 text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>{row.sales_line || '—'}</td>
                      <td className="py-3.5 px-4">
                        {row.grade ? (
                          <span
                            className="font-sans font-extrabold px-2 py-0.5 rounded text-xs border"
                            style={{ backgroundColor: `${gradeColor}15`, borderColor: `${gradeColor}30`, color: gradeColor }}
                          >
                            {row.grade}
                          </span>
                        ) : (
                          <span className="text-slate-500 text-xs">—</span>
                        )}
                      </td>
                      <td className={`py-3.5 px-4 text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>{row.guild || '—'}</td>
                      <td className={`py-3.5 px-4 font-sans text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>{row.route_no ? `مسیر ${row.route_no}` : '—'}</td>
                      <td className="py-3.5 px-4 text-left font-sans tabular-nums font-bold">
                        {row.month_sales_rial > 0 ? <span className={isDark ? 'text-emerald-400' : 'text-emerald-700'}>{rial(row.month_sales_rial)}</span> : <span className="text-slate-500">—</span>}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        {row.is_added ? (
                          <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-cyan-500/15 border border-cyan-500/30 text-cyan-400">اضافه شده جدید</span>
                        ) : row.is_churned ? (
                          <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-rose-500/15 border border-rose-500/30 text-rose-400">غیرفعال‌شده (ریزش)</span>
                        ) : row.bought_in_month ? (
                          <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">خریدار فعال</span>
                        ) : row.status === 'فعال' ? (
                          <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-amber-500/10 border border-amber-500/20 text-amber-400">فعال بدون خرید (راکد)</span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-slate-500/10 border border-slate-500/20 text-slate-400">بدون خرید</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        {openCustomer && (
                          <button
                            onClick={() => openCustomer(row.customer_code)}
                            className={`p-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                              isDark
                                ? 'bg-white/[0.04] border-white/10 text-emerald-400 hover:bg-emerald-500/15 hover:border-emerald-500/30'
                                : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                            }`}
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
        <div className={`p-4 sm:p-5 border-t flex items-center justify-between text-xs ${
          isDark ? 'border-white/[0.06]' : 'border-slate-200/80'
        }`}>
          <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>
            نمایش ردیف {fa((page - 1) * 40 + 1)} تا {fa(Math.min(page * 40, list.data.total_count))} از مجموع {fa(list.data.total_count)} مشتری
          </span>
          <div className="flex items-center gap-1.5">
            <button
              disabled={page <= 1}
              onClick={() => setPage(1)}
              className={`px-3 py-1.5 rounded-xl border font-bold transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                isDark ? 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.08]' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              اولین
            </button>
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className={`px-3 py-1.5 rounded-xl border font-bold transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                isDark ? 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.08]' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              قبلی
            </button>
            <span className={`font-sans font-bold px-3 ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>{fa(page)} / {fa(list.data.total_pages)}</span>
            <button
              disabled={page >= list.data.total_pages}
              onClick={() => setPage((p) => p + 1)}
              className={`px-3 py-1.5 rounded-xl border font-bold transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                isDark ? 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.08]' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              بعدی
            </button>
            <button
              disabled={page >= list.data.total_pages}
              onClick={() => setPage(list.data.total_pages)}
              className={`px-3 py-1.5 rounded-xl border font-bold transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                isDark ? 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.08]' : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              آخرین
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
