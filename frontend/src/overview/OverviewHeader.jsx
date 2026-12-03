import { useState, useMemo, useEffect, useRef } from 'react'
import {
  Building,
  ChevronDown,
  SlidersHorizontal,
  Check,
  RotateCcw,
  X,
} from 'lucide-react'
import { motion, AnimatePresence } from 'motion/react'
import { useAppearance } from '../AppearanceContext'
import { fa, monthLabel } from '../format'

export const ADVANCED_FILTER_KEYS = [
  { key: 'office', label: 'دفتر' },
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
}) {
  const { isDark } = useAppearance()
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [filterOpen, setFilterOpen] = useState(false)
  const dropdownRef = useRef(null)
  const filterPopoverRef = useRef(null)

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false)
      }
      if (filterPopoverRef.current && !filterPopoverRef.current.contains(e.target)) {
        setFilterOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const activeFilterCount = useMemo(() => {
    return ADVANCED_FILTER_KEYS.filter(({ key }) => Boolean(dims[key])).length
  }, [dims])

  const hasAnyFilter = Boolean(month) || Boolean(branch) || activeFilterCount > 0
  const branchList = branches.length > 0 ? branches : (filters.branch ?? [])
  const monthList = months.length > 0 ? months : (filters.month ?? [])

  return (
    <header className="glass-surface rounded-3xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-5 transition-colors">
      {/* Right side: Page title + contextual subtitle */}
      <div className="space-y-1">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className={`w-2.5 h-2.5 rounded-full animate-pulse ${isDark ? 'bg-[#30D158] shadow-[0_0_10px_#30D158]' : 'bg-[#16A34A]'}`} />
          <h1 className={`text-xl sm:text-2xl font-black tracking-tight font-sans ${
            isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'
          }`}>
            {title}
          </h1>
          <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
            isDark
              ? 'text-[#30D158] bg-[#30D158]/15 border-[#30D158]/30'
              : 'text-[#16A34A] bg-[#16A34A]/10 border-[#16A34A]/25'
          }`}>
            زنده · سال ۱۴۰۵
          </span>
        </div>
        {subtitle && (
          <p className={`text-xs leading-relaxed max-w-2xl ${isDark ? 'text-[#94A3B8]' : 'text-[#475569]'}`}>
            {subtitle}
          </p>
        )}
      </div>

      {/* Left side: Glass Capsule Filters */}
      {showFilters && (
        <div className="flex items-center flex-wrap gap-2">
          {/* Branch Selector Capsule */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setDropdownOpen((v) => !v)}
              className={`flex items-center gap-2 text-xs font-semibold px-3.5 py-2 rounded-full transition-all border cursor-pointer select-none outline-none ${
                isDark
                  ? 'bg-white/[0.06] hover:bg-white/[0.10] border-white/[0.10] text-[#F8FAFC]'
                  : 'bg-white/75 hover:bg-white border-slate-200/70 text-[#0F172A]'
              }`}
              aria-expanded={dropdownOpen}
            >
              <Building size={14} className="text-[#0A84FF]" />
              <span>{branch || 'همه شعب و مناطق'}</span>
              <ChevronDown size={14} className={`transition-transform duration-200 opacity-70 ${dropdownOpen ? 'rotate-180' : ''}`} />
            </button>

            <AnimatePresence>
              {dropdownOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.98 }}
                  transition={{ duration: 0.15 }}
                  className="glass-elevated absolute left-0 top-full mt-2 z-50 w-56 max-h-60 overflow-y-auto exec-hover-scrollbar rounded-2xl p-1.5 space-y-0.5 text-right"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onBranchChange?.('')
                      setDropdownOpen(false)
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 text-xs rounded-xl transition-colors cursor-pointer ${
                      !branch
                        ? 'bg-[#0A84FF]/15 text-[#0A84FF] font-bold'
                        : isDark ? 'text-slate-300 hover:bg-white/[0.06]' : 'text-slate-700 hover:bg-slate-900/[0.04]'
                    }`}
                  >
                    <span>همه شعب</span>
                    {!branch && <Check size={13} className="text-[#0A84FF]" />}
                  </button>
                  {branchList.map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => {
                        onBranchChange?.(b)
                        setDropdownOpen(false)
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 text-xs rounded-xl transition-colors cursor-pointer ${
                        branch === b
                          ? 'bg-[#0A84FF]/15 text-[#0A84FF] font-bold'
                          : isDark ? 'text-slate-300 hover:bg-white/[0.06]' : 'text-slate-700 hover:bg-slate-900/[0.04]'
                      }`}
                    >
                      <span className="truncate">{b}</span>
                      {branch === b && <Check size={13} className="text-[#0A84FF]" />}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Month Selector Capsule */}
          {!hideMonth && monthList.length > 0 && (
            <div className="relative">
              <select
                value={month || ''}
                onChange={(e) => setMonth?.(e.target.value)}
                className={`text-xs font-semibold px-3.5 py-2 rounded-full transition-all cursor-pointer outline-none border ${
                  isDark
                    ? 'bg-white/[0.06] hover:bg-white/[0.10] border-white/[0.10] text-[#F8FAFC]'
                    : 'bg-white/75 hover:bg-white border-slate-200/70 text-[#0F172A]'
                }`}
              >
                <option value="">همه ماه‌ها</option>
                {monthList.map((m) => (
                  <option key={m} value={m}>{monthLabel(m)}</option>
                ))}
              </select>
            </div>
          )}

          {/* Advanced Floating Filter Popover Button */}
          <div className="relative" ref={filterPopoverRef}>
            <button
              type="button"
              onClick={() => setFilterOpen((v) => !v)}
              className={`flex items-center gap-2 text-xs font-bold px-3.5 py-2 rounded-full transition-all cursor-pointer select-none border outline-none ${
                activeFilterCount > 0
                  ? 'bg-[#0A84FF] text-white border-[#0A84FF] shadow-[0_4px_14px_rgba(10,132,255,0.35)]'
                  : isDark
                  ? 'bg-white/[0.06] hover:bg-white/[0.10] border-white/[0.10] text-[#F8FAFC]'
                  : 'bg-white/75 hover:bg-white border-slate-200/70 text-[#0F172A]'
              }`}
              aria-expanded={filterOpen}
            >
              <SlidersHorizontal size={14} className={activeFilterCount > 0 ? 'text-white' : 'text-[#0A84FF]'} />
              <span>فیلتر پیشرفته</span>
              {activeFilterCount > 0 && (
                <span className="w-5 h-5 rounded-full bg-white text-[#0A84FF] text-[10px] font-black flex items-center justify-center shrink-0">
                  {fa(activeFilterCount)}
                </span>
              )}
              <ChevronDown size={14} className={`transition-transform duration-200 ${filterOpen ? 'rotate-180' : ''}`} />
            </button>

            <AnimatePresence>
              {filterOpen && (
                <>
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 sm:hidden"
                    onClick={() => setFilterOpen(false)}
                    aria-hidden="true"
                  />

                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.98 }}
                    transition={{ duration: 0.18, ease: 'easeOut' }}
                    className="glass-elevated fixed inset-x-3 top-16 bottom-auto z-50 max-h-[82vh] overflow-y-auto exec-hover-scrollbar rounded-3xl p-4 sm:p-5 text-right sm:inset-x-auto sm:top-full sm:absolute sm:left-0 sm:mt-2 sm:w-[560px] md:w-[680px] sm:max-h-[85vh]"
                  >
                    <div className={`flex items-center justify-between pb-3.5 mb-4 border-b ${
                      isDark ? 'border-white/[0.08]' : 'border-slate-200/60'
                    }`}>
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-[#0A84FF]/15 text-[#0A84FF]">
                          <SlidersHorizontal size={16} />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-extrabold">فیلترهای تحلیلی پیشرفته</h3>
                            {activeFilterCount > 0 && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#0A84FF]/15 text-[#0A84FF]">
                                {fa(activeFilterCount)} فیلتر فعال
                              </span>
                            )}
                          </div>
                          <p className={`text-[11px] mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            روی همهٔ نمودارها، کارت‌ها و داده‌های داشبورد اعمال می‌شود
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setFilterOpen(false)}
                        className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                          isDark ? 'text-slate-400 hover:text-white hover:bg-white/10' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-900/5'
                        }`}
                        aria-label="بستن"
                      >
                        <X size={16} />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      {ADVANCED_FILTER_KEYS.map(({ key, label }) => {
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
                            <label className={`text-[11px] font-bold block ${
                              hasValue ? 'text-[#0A84FF]' : isDark ? 'text-slate-400' : 'text-slate-600'
                            }`}>
                              {label}
                            </label>
                            <div className="relative">
                              <select
                                value={value}
                                onChange={(e) => onFilterChange?.(key, e.target.value)}
                                className={`w-full text-xs font-semibold px-3 py-2 rounded-xl transition-all cursor-pointer outline-none appearance-none border ${
                                  hasValue
                                    ? 'bg-[#0A84FF]/12 border-[#0A84FF]/40 text-[#0A84FF] font-bold'
                                    : isDark
                                    ? 'bg-white/[0.05] border-white/[0.10] hover:border-white/20 text-slate-200'
                                    : 'bg-white/75 border-slate-200/70 hover:border-slate-300 text-slate-800'
                                }`}
                              >
                                <option value="">همه</option>
                                {options.map((opt) => (
                                  <option key={opt} value={opt}>{formatOptionLabel(key, opt)}</option>
                                ))}
                              </select>
                              <ChevronDown
                                size={13}
                                className={`absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                                  hasValue ? 'text-[#0A84FF]' : 'opacity-60'
                                }`}
                              />
                            </div>
                          </div>
                        )
                      })}
                    </div>

                    <div className={`flex items-center justify-between pt-4 mt-5 border-t ${
                      isDark ? 'border-white/[0.08]' : 'border-slate-200/60'
                    }`}>
                      {activeFilterCount > 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            ADVANCED_FILTER_KEYS.forEach(({ key }) => {
                              if (dims[key]) onFilterChange?.(key, '')
                            })
                          }}
                          className="flex items-center gap-1.5 text-xs font-bold text-[#FF453A] hover:opacity-80 transition-opacity cursor-pointer"
                        >
                          <RotateCcw size={13} />
                          <span>پاک کردن فیلترهای پیشرفته</span>
                        </button>
                      ) : (
                        <span className={`text-[11px] ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                          هیچ فیلتری انتخاب نشده است
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => setFilterOpen(false)}
                        className="flex items-center gap-1.5 bg-[#0A84FF] hover:bg-[#0077ED] text-white font-bold text-xs px-4 py-2 rounded-full transition-all shadow-[0_4px_14px_rgba(10,132,255,0.3)] active:scale-95 cursor-pointer"
                      >
                        <Check size={14} />
                        <span>مشاهده نتایج</span>
                      </button>
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>

          {hasAnyFilter && onReset && (
            <button
              type="button"
              onClick={onReset}
              className={`flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-full transition-all cursor-pointer border ${
                isDark
                  ? 'border-[#FF453A]/35 text-[#FF6961] hover:bg-[#FF453A]/15'
                  : 'border-[#FF453A]/30 text-[#DC2626] hover:bg-[#FF453A]/10'
              }`}
              title="پاک کردن همه فیلترها"
            >
              <RotateCcw size={13} />
              <span className="hidden sm:inline">پاک کردن فیلترها</span>
            </button>
          )}
        </div>
      )}
    </header>
  )
}
export default OverviewHeader
