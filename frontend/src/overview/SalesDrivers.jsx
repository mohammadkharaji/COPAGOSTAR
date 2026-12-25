import { useState } from 'react'
import { useApi } from '../api'
import { fa, monthLabel } from '../format'

export default function SalesDrivers({ params }) {
  const [open, setOpen] = useState(false)
  const [retry, setRetry] = useState(0)
  const result = useApi('/intelligence/sales-drivers', { ...params, retry }, open)
  const data = result.data
  return (
    <section className="sr-surface-card rounded-2xl p-4 sm:p-5 mb-4" aria-label="تغییرات فروش کالا و مشتری">
      <button type="button" className="sr-focus-ring min-h-10 w-full text-start flex justify-between items-center gap-3" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="font-bold text-base text-[var(--sr-text-primary)]">تغییرات فروش کالا و مشتری</span>
        <span className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">{open ? 'بستن' : 'بررسی'}</span>
      </button>
      {open && (
        <div className="mt-3 text-sm">
          {result.loading ? <p role="status">در حال بررسی فروش…</p> : result.error ? (
            <div role="alert"><p>دریافت تحلیل فروش ناموفق بود.</p><button type="button" className="sr-focus-ring min-h-10 font-bold text-emerald-700 dark:text-emerald-400" onClick={() => setRetry((n) => n + 1)}>تلاش مجدد</button></div>
          ) : !data?.available ? (
            <p>داده کافی برای مقایسه دو ماه پیاپی وجود ندارد.</p>
          ) : (
            <>
              <p className="text-xs leading-6 text-[var(--sr-text-secondary)]">
                فروش خالص {monthLabel(data.month)} در مقایسه با {monthLabel(data.previous_month)} تا روز {fa(data.through_day)} هر ماه، در محدوده فیلترهای انتخاب‌شده.
              </p>
              <p className="text-xs leading-6 text-[var(--sr-text-secondary)]">
                آخرین روز دارای داده در ماه جاری {fa(data.current_last_day)} و در ماه قبل {fa(data.previous_last_day)} است. وجود داده در یک روز، کامل بودن تراکنش‌های آن روز را تأیید نمی‌کند.
              </p>
              <p className="mt-1 font-semibold">تغییر کل: {data.delta_rial < 0 ? 'کاهش' : data.delta_rial > 0 ? 'افزایش' : 'بدون تغییر'} {data.delta_rial !== 0 && `${fa(Math.abs(data.delta_rial))} ریال`}</p>
              <div className="grid md:grid-cols-2 gap-4 mt-3">
                {[['products', 'کالاهای با کاهش فروش'], ['customers', 'مشتریان با کاهش فروش']].map(([key, label]) => (
                  <div key={key}>
                    <h3 className="font-bold">{label}</h3>
                    {data[key]?.length ? <ul className="mt-2 space-y-2">{data[key].map((item) => (
                      <li key={item.code} className="flex justify-between gap-3 border-b border-[var(--sr-border-subtle)] pb-2">
                        <span className="min-w-0 break-words">{item.name}{item.code !== item.name ? ` (${item.code})` : ''}</span>
                        <span className="shrink-0 text-rose-700 dark:text-rose-300">{fa(-item.delta_rial)} ریال کاهش</span>
                      </li>
                    ))}</ul> : <p className="text-xs mt-2 text-[var(--sr-text-secondary)]">کاهشی ثبت نشده است.</p>}
                    {data[`${key}_other_delta_rial`] != null && (
                      <p className="text-xs mt-2 text-[var(--sr-text-secondary)]">
                        تغییر سایر موارد: {data[`${key}_other_delta_rial`] < 0 ? 'کاهش' : data[`${key}_other_delta_rial`] > 0 ? 'افزایش' : 'بدون تغییر'} {data[`${key}_other_delta_rial`] !== 0 && `${fa(Math.abs(data[`${key}_other_delta_rial`]))} ریال`}
                      </p>
                    )}
                  </div>
                ))}
              </div>
              <p className="text-xs leading-6 mt-3 text-[var(--sr-text-secondary)]">حداکثر پنج مورد با بیشترین کاهش نشان داده می‌شود. این ارقام تغییر فروش ثبت‌شده را نشان می‌دهند و برای تشخیص علت افت به بررسی بیشتر نیاز است.</p>
            </>
          )}
        </div>
      )}
    </section>
  )
}
