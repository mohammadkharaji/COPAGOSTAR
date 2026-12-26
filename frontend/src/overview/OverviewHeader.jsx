import { createContext, useContext, useState, useMemo, useEffect, useRef } from 'react'
import {
  Building,
  Calendar,
  ChevronDown,
  SlidersHorizontal,
  Check,
  RotateCcw,
  X,
} from 'lucide-react'
import { useAppearance } from '../AppearanceContext'
import { fa, monthLabel } from '../format'

export const HeaderSlotContext = createContext(null)

export const ADVANCED_FILTER_KEYS = [
  { key: 'office', label: 'دفتر' },
  { key: 'regional_manager', label: 'مدیر ناحیه' },
  { key: 'manager', label: 'مدیر شعبه' },
  { key: 'supervisor', label: 'سرپرست' },
  { key: 'brand', label: 'برند' },
  { key: 'main_group', label: 'گروه کالای اصلی' },
  { key: 'product', label: 'کالا' },
  { key: 'region', label: 'شهر' },
  { key: 'state', label: 'منطقه شهرداری' },
  { key: 'group', label: 'لاین فروشگاهی' },
  { key: 'grade', label: 'گرید مشتری' },
  { key: 'sales_type', label: 'کانال فروش' },
]

// Personnel hierarchy filters exist only for kg; the chain core (ch) is a separate unit.
const KG_ONLY_FILTER_KEYS = ['regional_manager', 'manager']
const filterKeysForCore = (core) => (core === 'ch' ? ADVANCED_FILTER_KEYS.filter(({ key }) => !KG_ONLY_FILTER_KEYS.includes(key)) : ADVANCED_FILTER_KEYS)

export const TEHRAN_EXCLUDED_GEO = new Set([
  'استان مرکزی',
  'استان البرز',
  'شهرستان اصفهان',
  'شهرستان بویر احمد',
  'شهرستان خفر',
  'شهرستان نظرآباد',
  'شهرستان ساوه',
  'کرج',
  'یاسوج',
  'نظر آباد',
])

export const cleanDistrictLabel = (label) => (typeof label === 'string' ? label.replace(/\s*[-_]\s*[\d۰-۹]+$/, '').trim() : label)

export const formatOptionLabel = (key, opt) => {
  if (typeof opt !== 'string') return opt
  if (key === 'office') return opt.replace(/^شعبه\s+/, 'دفتر ')
  if (key === 'state') return cleanDistrictLabel(opt)
  return opt
}

export function OverviewHeader({
  title = 'نمای کلی فروش',
  subtitle,
  branch,
  branches = [],
  onBranchChange,
  month,
  setMonth,
  months = [],
  dims = {},
  filters = {},
  onFilterChange,
  onReset,
  showFilters = true,
  hideMonth = false,
  extraActions = null,
  core = 'kg',
}) {
  const filterKeys = filterKeysForCore(core)
  const { isDark } = useAppearance()
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [monthOpen, setMonthOpen] = useState(false)
  const [filterOpen, setFilterOpen] = useState(false)
  const dropdownRef = useRef(null)
  const monthDropdownRef = useRef(null)
  const filterPopoverRef = useRef(null)

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false)
      }
      if (monthDropdownRef.current && !monthDropdownRef.current.contains(e.target)) {
        setMonthOpen(false)
      }
      if (filterPopoverRef.current && !filterPopoverRef.current.contains(e.target)) {
        setFilterOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const activeFilterCount = useMemo(() => {
    return filterKeys.filter(({ key }) => Boolean(dims[key])).length
  }, [dims, filterKeys])

  const hasAnyFilter = Boolean(month) || Boolean(branch) || activeFilterCount > 0
  const branchList = branches.length > 0 ? branches : (filters.branch ?? [])
  const monthList = months.length > 0 ? months : (filters.month ?? [])
  const savedViewsSlot = useContext(HeaderSlotContext)

  return (
    <header className="flex flex-col gap-3 pb-4 border-b border-[var(--sr-border-subtle)] mb-5 transition-colors">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        {/* Right side: Page title + contextual subtitle (never squeezed onto 2 lines) */}
        <div className="space-y-1.5 min-w-0 shrink-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-black font-sans whitespace-nowrap text-[var(--sr-text-primary)]">
              {title}
            </h1>
            <span className={`whitespace-nowrap shrink-0 text-xs font-bold px-2.5 py-0.5 rounded-full border ${
              isDark
                ? 'text-emerald-300 bg-emerald-500/12 border-emerald-500/25'
                : 'text-emerald-800 bg-emerald-50 border-emerald-200'
            }`}>
              زنده · سال ۱۴۰۵
            </span>
          </div>
          {subtitle && (
            <p className="text-xs sm:text-sm leading-relaxed text-[var(--sr-text-secondary)]">
              {subtitle}
            </p>
          )}
        </div>

        {/* Left side: Primary Branch filter + Month switcher + Floating Advanced Filter Popover */}
        {showFilters && (
          <div data-tour="page-filters" className="flex items-center flex-wrap gap-2 lg:justify-end">
          {/* Branch / Supervisor Filter Dropdown */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setDropdownOpen((v) => !v)}
              className={`sr-pressable sr-focus-ring h-10 inline-flex items-center gap-2 text-xs sm:text-sm font-semibold px-3.5 rounded-xl transition-colors border cursor-pointer select-none ${
                isDark
                  ? 'bg-[var(--sr-bg-surface)] hover:bg-[var(--sr-bg-surface-2)] border-[var(--sr-border-subtle)] text-slate-200'
                  : 'bg-white hover:bg-slate-50 border-slate-200/90 text-slate-800 shadow-xs'
              }`}
              aria-expanded={dropdownOpen}
            >
              <Building size={14} className={isDark ? 'text-emerald-400' : 'text-emerald-700'} />
              <span>{branch || (core === 'ch' ? 'همه مناطق' : 'همه شعب و مناطق')}</span>
              <ChevronDown size={14} className={`transition-transform duration-200 ${isDark ? 'text-slate-400' : 'text-slate-600'} ${dropdownOpen ? 'rotate-180' : ''}`} />
            </button>

            {dropdownOpen && (
              <div
                style={{ transformOrigin: 'top left' }}
                className="sr-liquid-glass-heavy sr-popover-enter absolute left-0 top-full mt-1.5 z-50 w-56 max-h-60 overflow-y-auto exec-hover-scrollbar rounded-2xl p-1.5 space-y-0.5 text-right"
              >
                <button
                  type="button"
                  onClick={() => {
                    onBranchChange?.('')
                    setDropdownOpen(false)
                  }}
                  className={`sr-focus-ring w-full flex items-center justify-between px-3 py-2 text-xs rounded-xl transition-colors cursor-pointer ${
                    !branch
                      ? (isDark ? 'bg-emerald-500/15 text-emerald-400 font-bold' : 'bg-emerald-50 text-emerald-800 font-bold')
                      : (isDark ? 'text-slate-300 hover:bg-white/[0.05]' : 'text-slate-700 hover:bg-slate-100')
                  }`}
                >
                  <span>{core === 'ch' ? 'همه مناطق' : 'همه شعب'}</span>
                  {!branch && <Check size={13} className={isDark ? 'text-emerald-400' : 'text-emerald-700'} />}
                </button>
                {branchList.map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => {
                      onBranchChange?.(b)
                      setDropdownOpen(false)
                    }}
                    className={`sr-focus-ring w-full flex items-center justify-between px-3 py-2 text-xs rounded-xl transition-colors cursor-pointer ${
                      branch === b
                        ? (isDark ? 'bg-emerald-500/15 text-emerald-400 font-bold' : 'bg-emerald-50 text-emerald-800 font-bold')
                        : (isDark ? 'text-slate-300 hover:bg-white/[0.05]' : 'text-slate-700 hover:bg-slate-100')
                    }`}
                  >
                    <span className="truncate">{b}</span>
                    {branch === b && <Check size={13} className={isDark ? 'text-emerald-400' : 'text-emerald-700'} />}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Month Selector Filter (Custom glass dropdown matching Branch & Advanced Filter buttons) */}
          {!hideMonth && monthList.length > 0 && (
            <div className="relative" ref={monthDropdownRef}>
              <button
                type="button"
                onClick={() => setMonthOpen((v) => !v)}
                aria-label="انتخاب ماه"
                aria-expanded={monthOpen}
                className={`sr-pressable sr-focus-ring h-10 inline-flex items-center gap-2 text-xs sm:text-sm font-semibold px-3.5 rounded-xl transition-colors border cursor-pointer select-none ${
                  isDark
                    ? 'bg-[var(--sr-bg-surface)] hover:bg-[var(--sr-bg-surface-2)] border-[var(--sr-border-subtle)] text-slate-200'
                    : 'bg-white hover:bg-slate-50 border-slate-200/90 text-slate-800 shadow-xs'
                }`}
              >
                <Calendar size={14} className={isDark ? 'text-emerald-400' : 'text-emerald-700'} />
                <span>{month ? monthLabel(month) : 'همه ماه‌ها'}</span>
                <ChevronDown size={14} className={`transition-transform duration-200 ${isDark ? 'text-slate-400' : 'text-slate-600'} ${monthOpen ? 'rotate-180' : ''}`} />
              </button>

              {monthOpen && (
                <div
                  style={{ transformOrigin: 'top left' }}
                  className="sr-liquid-glass-heavy sr-popover-enter absolute left-0 top-full mt-1.5 z-50 w-48 max-h-60 overflow-y-auto exec-hover-scrollbar rounded-2xl p-1.5 space-y-0.5 text-right"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setMonth?.('')
                      setMonthOpen(false)
                    }}
                    className={`sr-focus-ring w-full flex items-center justify-between px-3 py-2 text-xs rounded-xl transition-colors cursor-pointer ${
                      !month
                        ? (isDark ? 'bg-emerald-500/15 text-emerald-400 font-bold' : 'bg-emerald-50 text-emerald-800 font-bold')
                        : (isDark ? 'text-slate-300 hover:bg-white/[0.05]' : 'text-slate-700 hover:bg-slate-100')
                    }`}
                  >
                    <span>همه ماه‌ها</span>
                    {!month && <Check size={13} className={isDark ? 'text-emerald-400' : 'text-emerald-700'} />}
                  </button>
                  {monthList.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setMonth?.(m)
                        setMonthOpen(false)
                      }}
                      className={`sr-focus-ring w-full flex items-center justify-between px-3 py-2 text-xs rounded-xl transition-colors cursor-pointer ${
                        month === m
                          ? (isDark ? 'bg-emerald-500/15 text-emerald-400 font-bold' : 'bg-emerald-50 text-emerald-800 font-bold')
                          : (isDark ? 'text-slate-300 hover:bg-white/[0.05]' : 'text-slate-700 hover:bg-slate-100')
                      }`}
                    >
                      <span className="truncate">{monthLabel(m)}</span>
                      {month === m && <Check size={13} className={isDark ? 'text-emerald-400' : 'text-emerald-700'} />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── Advanced Floating Filter Popover Button ── */}
          <div className="relative" ref={filterPopoverRef}>
            <button
              type="button"
              onClick={() => setFilterOpen((v) => !v)}
              className={`sr-pressable sr-focus-ring h-10 inline-flex items-center gap-2 text-xs sm:text-sm font-bold px-3.5 rounded-xl transition-colors cursor-pointer select-none border ${
                activeFilterCount > 0
                  ? 'bg-emerald-700 hover:bg-emerald-800 text-white border-emerald-700'
                  : isDark
                  ? 'bg-[var(--sr-bg-surface)] hover:bg-[var(--sr-bg-surface-2)] border-[var(--sr-border-subtle)] text-slate-200'
                  : 'bg-white hover:bg-slate-50 border-slate-200/90 text-slate-800 shadow-xs'
              }`}
              aria-expanded={filterOpen}
            >
              <SlidersHorizontal
                size={14}
                className={activeFilterCount > 0 ? 'text-white' : isDark ? 'text-emerald-400' : 'text-emerald-700'}
              />
              <span>فیلتر پیشرفته</span>
              {activeFilterCount > 0 && (
                <span className="w-5 h-5 rounded-full bg-white text-emerald-800 text-xs font-black flex items-center justify-center shrink-0">
                  {fa(activeFilterCount)}
                </span>
              )}
              <ChevronDown size={14} className={`transition-transform duration-200 ${filterOpen ? 'rotate-180' : ''}`} />
            </button>

            {/* Floating Dropdown Menu */}
            {filterOpen && (
              <>
                <div
                  className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 sm:hidden"
                  onClick={() => setFilterOpen(false)}
                  aria-hidden="true"
                />

                <div
                  className={`sr-popover-enter fixed inset-x-3 top-16 bottom-auto z-50 max-h-[82vh] overflow-y-auto exec-hover-scrollbar rounded-3xl p-4 sm:p-5 backdrop-blur-2xl border text-right shadow-2xl sm:inset-x-auto sm:top-full sm:absolute sm:left-0 sm:mt-2 sm:w-[560px] md:w-[680px] sm:max-h-[85vh] ${
                    isDark
                      ? 'bg-[var(--sr-bg-surface)]/95 border-white/[0.1] text-slate-100 shadow-[0_20px_60px_rgba(0,0,0,0.8)]'
                      : 'bg-white/95 border-slate-200/90 text-slate-900 shadow-[0_20px_50px_rgba(15,23,42,0.15)]'
                  }`}
                >
                    <div className={`flex items-center justify-between pb-3.5 mb-4 border-b ${
                      isDark ? 'border-white/[0.08]' : 'border-slate-100'
                    }`}>
                      <div className="flex items-center gap-2.5">
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                          isDark ? 'bg-emerald-500/15 text-emerald-400' : 'bg-emerald-50 text-emerald-700'
                        }`}>
                          <SlidersHorizontal size={16} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className={`text-sm font-extrabold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                              فیلترهای تحلیلی پیشرفته
                            </h3>
                            {activeFilterCount > 0 && (
                              <span className={`text-xs font-bold px-2 py-0.5 rounded-full border ${
                                isDark
                                  ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                                  : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              }`}>
                                {fa(activeFilterCount)} فیلتر فعال
                              </span>
                            )}
                          </div>
                          <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            روی همهٔ نمودارها، کارت‌ها و داده‌های داشبورد اعمال می‌شود
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setFilterOpen(false)}
                        className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                          isDark ? 'text-slate-400 hover:text-white hover:bg-white/10' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                        }`}
                        aria-label="بستن"
                      >
                        <X size={16} />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      {filterKeys.map(({ key, label }) => {
                        const rawOptions = (filters[key] ?? []).filter((c) => {
                          if ((branch === 'شعبه تهران' || dims.branch === 'شعبه تهران') && TEHRAN_EXCLUDED_GEO.has(c)) {
                            return false
                          }
                          return true
                        })
                        const options = key === 'state'
                          ? (rawOptions.some((c) => typeof c === 'string' && c.includes('منطقه'))
                              ? rawOptions.filter((c) => typeof c === 'string' && !c.includes('استان'))
                              : (filters.region ?? []).filter((c) => typeof c === 'string' && c.includes('منطقه') && !TEHRAN_EXCLUDED_GEO.has(c)))
                          : rawOptions

                        const value = dims[key] ?? ''
                        const hasValue = Boolean(value)

                        return (
                          <div key={key} className="space-y-1">
                            <label className={`text-xs font-bold block ${
                              hasValue
                                ? (isDark ? 'text-emerald-400' : 'text-emerald-700')
                                : (isDark ? 'text-slate-400' : 'text-slate-600')
                            }`}>
                              {label}
                            </label>
                            <div className="relative">
                              <select
                                value={value}
                                onChange={(e) => onFilterChange?.(key, e.target.value)}
                                className={`sr-focus-ring w-full text-xs font-semibold px-2.5 py-2 rounded-xl transition-colors cursor-pointer appearance-none border ${
                                  hasValue
                                    ? (isDark
                                        ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300 font-bold'
                                        : 'bg-emerald-50 border-emerald-300 text-emerald-900 font-bold')
                                    : (isDark
                                        ? 'bg-[var(--sr-bg-canvas)] border-white/[0.08] hover:border-white/20 text-slate-200'
                                        : 'bg-slate-50 border-slate-200 hover:border-slate-300 text-slate-800')
                                }`}
                              >
                                <option value="" className={isDark ? 'bg-[var(--sr-bg-surface)] text-slate-200' : 'bg-white text-slate-800'}>
                                  همه
                                </option>
                                {options.map((opt) => (
                                  <option key={opt} value={opt} className={isDark ? 'bg-[var(--sr-bg-surface)] text-slate-200' : 'bg-white text-slate-800'}>
                                    {formatOptionLabel(key, opt)}
                                  </option>
                                ))}
                              </select>
                              <ChevronDown
                                size={13}
                                className={`absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                                  hasValue
                                    ? (isDark ? 'text-emerald-400' : 'text-emerald-700')
                                    : (isDark ? 'text-slate-400' : 'text-slate-500')
                                }`}
                              />
                            </div>
                          </div>
                        )
                      })}
                    </div>

                    <div className={`flex items-center justify-between pt-4 mt-5 border-t ${
                      isDark ? 'border-white/[0.08]' : 'border-slate-100'
                    }`}>
                      {activeFilterCount > 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            filterKeys.forEach(({ key }) => {
                              if (dims[key]) onFilterChange?.(key, '')
                            })
                          }}
                          className="flex items-center gap-1.5 text-xs font-bold text-rose-700 hover:text-rose-800 dark:text-rose-400 dark:hover:text-rose-300 transition-colors cursor-pointer"
                        >
                          <RotateCcw size={13} />
                          <span>پاک کردن فیلترهای پیشرفته</span>
                        </button>
                      ) : (
                        <span className={`text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                          هیچ فیلتری انتخاب نشده است
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => setFilterOpen(false)}
                        className="sr-focus-ring flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs px-4 py-2 rounded-xl transition-colors shadow-sm active:scale-95 cursor-pointer"
                      >
                        <Check size={14} />
                        <span>مشاهده نتایج</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
          </div>

          {hasAnyFilter && onReset && (
            <button
              type="button"
              onClick={onReset}
              className={`sr-pressable h-10 inline-flex items-center gap-1.5 text-xs font-bold px-3 rounded-xl transition-colors cursor-pointer border ${
                isDark
                  ? 'border-rose-500/30 text-rose-400 hover:bg-rose-500/10'
                  : 'border-rose-200 text-rose-600 hover:bg-rose-50'
              }`}
              title="پاک کردن همه فیلترها"
            >
              <RotateCcw size={13} />
              <span className="hidden sm:inline">پاک کردن فیلترها</span>
            </button>
          )}
          </div>
        )}
      </div>

      {(savedViewsSlot || extraActions) && (
        <div className="flex items-center justify-between flex-wrap gap-2.5 pt-2.5 border-t border-[var(--sr-border-subtle)]">
          <div className="flex items-center gap-2 flex-wrap">
            {savedViewsSlot}
          </div>
          {extraActions && (
            <div className="flex items-center gap-2 flex-wrap mr-auto">
              {extraActions}
            </div>
          )}
        </div>
      )}
    </header>
  )
}
export default OverviewHeader
