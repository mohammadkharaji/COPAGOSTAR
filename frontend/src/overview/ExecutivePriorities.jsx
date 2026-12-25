import { fa, fa1, monthLabel, faDigits } from '../format'
import { dispatchPinTicket } from '../components/dispatchPinTicket'

export default function ExecutivePriorities({ targets, core, dims = {}, canFollowUp = false, branchOptions = [], onFilterChange, onNavigate }) {
  if (!targets?.available || !Array.isArray(targets.rows)) return null

  const behind = targets.rows
    .filter((row) => !row.synthetic && Number.isFinite(row.gap_rial) && row.gap_rial < 0 && row.target_rial > 0)
    .sort((a, b) => a.gap_rial - b.gap_rial)
  if (!behind.length) return null

  const totalDeficit = behind.reduce((sum, row) => sum - row.gap_rial, 0)
  const label = targets.month && /^\d{6}$/.test(targets.month) ? monthLabel(targets.month) : 'ماه گزارش'
  const commercialGroups = core === 'ch' && targets.by === 'commercial_group'
  const title = commercialGroups ? 'اولویت پیگیری گروه‌های تجاری' : 'اولویت پیگیری شعب'
  const singular = commercialGroups ? 'گروه تجاری' : 'شعبه'
  const plural = commercialGroups ? 'گروه تجاری' : 'شعبه'
  const unappliedFilters = Object.entries(dims).some(([key, value]) =>
    (Array.isArray(value) ? value.length > 0 : Boolean(value)) && !Object.hasOwn(targets.filters ?? {}, key)
      && !(core === 'ch' && key === 'branch' && targets.filters?.region)
  )

  return (
    <section aria-label={title} className="sr-surface-card rounded-2xl p-4 sm:p-5 mb-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-bold text-base text-[var(--sr-text-primary)]">{title}</h2>
          <p className="text-xs leading-6 text-[var(--sr-text-secondary)]">
            {label}{targets.as_of ? ` · تا ${faDigits(targets.as_of)}` : ''} · انحراف فروش از برنامه تا روز گزارش
          </p>
        </div>
        {onNavigate && <button type="button" className="sr-focus-ring text-sm font-bold text-emerald-700 dark:text-emerald-400 min-h-10 px-2" onClick={() => onNavigate('target')}>جزئیات تارگت</button>}
      </div>
      <ol className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-3">
        {behind.slice(0, 3).map((row) => (
          <li key={row.key} className="rounded-xl border border-[var(--sr-border-subtle)] p-3 min-w-0">
            <div className="font-bold text-sm text-[var(--sr-text-primary)] break-words">{row.label}</div>
            <div className="text-sm mt-1 text-rose-700 dark:text-rose-300">عقب‌ماندگی {fa(-row.gap_rial)} ریال</div>
            <div className="text-xs mt-1 text-[var(--sr-text-secondary)]">{fa1((-row.gap_rial / totalDeficit) * 100)}٪ از مجموع عقب‌ماندگی {commercialGroups ? 'گروه‌های تجاری' : 'شعب'} دارای کسری</div>
            {!commercialGroups && onFilterChange && branchOptions.includes(row.key) && (
              <button type="button" className="sr-focus-ring text-sm font-bold text-emerald-700 dark:text-emerald-400 min-h-10 mt-1" onClick={() => onFilterChange('branch', row.key)}>نمایش فروش این شعبه</button>
            )}
            {canFollowUp && (
              <button type="button" className="sr-focus-ring text-sm font-bold text-emerald-700 dark:text-emerald-400 min-h-10 mt-1 ms-3" onClick={() => dispatchPinTicket({
                subject: `پیگیری عقب‌ماندگی تارگت ${singular} ${row.label}`.slice(0, 120),
                body: [
                  `هسته فروش: ${core === 'ch' ? 'زنجیره‌ای' : 'کوپا گستر'}`,
                  `${singular}: ${row.label}`,
                  `ماه تارگت: ${label}`,
                  targets.as_of ? `تاریخ گزارش: ${faDigits(targets.as_of)}` : '',
                  `عقب‌ماندگی از برنامه: ${fa(-row.gap_rial)} ریال`,
                  `سهم از مجموع عقب‌ماندگی ${commercialGroups ? 'گروه‌های تجاری' : 'شعب'} دارای کسری: ${fa1((-row.gap_rial / totalDeficit) * 100)}٪`,
                  row.needed_per_day_rial != null ? `فروش روزانه مورد نیاز: ${fa(row.needed_per_day_rial)} ریال` : '',
                ].filter(Boolean).join('\n'),
                contextLabel: `${title} (نمای کلی)`,
              })}>ثبت پیگیری</button>
            )}
          </li>
        ))}
      </ol>
      <p className="text-xs leading-6 mt-2 text-[var(--sr-text-secondary)]">سهم‌ها فقط میان {fa(behind.length)} {plural} دارای کسری و در محدوده دسترسی و فیلترهای قابل اعمال در تارگت محاسبه شده‌اند.</p>
      {unappliedFilters && <p className="text-xs leading-6 text-amber-800 dark:text-amber-300">بعضی فیلترهای انتخاب‌شده در گزارش تارگت پشتیبانی نمی‌شوند و در این اولویت‌بندی اعمال نشده‌اند.</p>}
    </section>
  )
}
