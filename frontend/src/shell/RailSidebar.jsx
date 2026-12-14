import { useEffect, useRef, useState } from 'react'
import {
  ChevronDown,
  LogOut,
  Pin,
  PinOff,
  Search,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react'
import { useAppearance } from '../AppearanceContext'
import AppearanceSwitcher from '../AppearanceSwitcher'
import { fa } from '../format'
import { isItemActive } from '../layout/navConfig'

const RAIL_PIN_KEY = 'sr_sidebar_pinned_open_v1'

const PILLAR_THEMES = {
  sales: {
    activeClassDark: 'bg-emerald-500/12 border-emerald-500/25 text-emerald-300 font-bold',
    activeClassLight: 'bg-emerald-50/90 border-emerald-300/80 text-emerald-950 font-bold',
    indicator: 'bg-emerald-600 dark:bg-emerald-400',
    iconActiveDark: 'bg-emerald-500/20 text-emerald-300',
    iconActiveLight: 'bg-emerald-100 text-emerald-800',
  },
  club: {
    activeClassDark: 'bg-amber-500/12 border-amber-500/25 text-amber-300 font-bold',
    activeClassLight: 'bg-amber-50/90 border-amber-300/80 text-amber-950 font-bold',
    indicator: 'bg-amber-600 dark:bg-amber-400',
    iconActiveDark: 'bg-amber-500/20 text-amber-300',
    iconActiveLight: 'bg-amber-100 text-amber-800',
  },
  utility: {
    activeClassDark: 'bg-cyan-500/12 border-cyan-500/25 text-cyan-300 font-bold',
    activeClassLight: 'bg-cyan-50/90 border-cyan-300/80 text-cyan-950 font-bold',
    indicator: 'bg-cyan-600 dark:bg-cyan-400',
    iconActiveDark: 'bg-cyan-500/20 text-cyan-300',
    iconActiveLight: 'bg-cyan-100 text-cyan-800',
  },
}

/**
 * Desktop 68px Rail-First Glass Sidebar.
 * Default state occupies 68px in flex flow and expands on hover/focus as a floating glass overlay
 * (zero layout shift on Recharts). Users can pin it open at 288px (w-72) via the header pin button.
 */
export default function RailSidebar({
  core,
  cores = {},
  page,
  arg = '',
  onNavigate,
  isAdmin = false,
  user,
  onLogout,
  onOpenPassword,
  filteredPillars = [],
  filteredUtility = { id: 'utility', label: 'امکانات و سامانه', accentColor: '#06B6D4', items: [] },
  resolvedWorkspaces = [],
  pinnedIds = [],
  togglePin,
  pinnedEntries = [],
  openPillars = {},
  setOpenPillars,
}) {
  const { isDark } = useAppearance()
  const [pinnedOpen, setPinnedOpen] = useState(() => {
    try {
      return localStorage.getItem(RAIL_PIN_KEY) === '1'
    } catch {
      return false
    }
  })
  const [hovered, setHovered] = useState(false)
  const [focusWithin, setFocusWithin] = useState(false)
  const [tourExpanded, setTourExpanded] = useState(false)
  const [menuQuery, setMenuQuery] = useState('')
  const hoverTimerRef = useRef(null)
  const searchInputRef = useRef(null)

  useEffect(() => {
    const onTourSidebar = (e) => setTourExpanded(Boolean(e?.detail?.expand))
    window.addEventListener('sr-tour-sidebar', onTourSidebar)
    return () => {
      window.removeEventListener('sr-tour-sidebar', onTourSidebar)
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current)
    }
  }, [])

  const togglePinnedOpen = () => {
    setPinnedOpen((prev) => {
      const next = !prev
      try {
        localStorage.setItem(RAIL_PIN_KEY, next ? '1' : '0')
      } catch {
        // Ignore storage errors
      }
      return next
    })
  }

  const handleMouseEnter = () => {
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current)
    hoverTimerRef.current = setTimeout(() => setHovered(true), 150)
  }

  const handleMouseLeave = () => {
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current)
    hoverTimerRef.current = setTimeout(() => setHovered(false), 180)
  }

  const isExpanded = pinnedOpen || hovered || focusWithin || tourExpanded || menuQuery.trim().length > 0

  const renderMenuItem = (item, pillar, { allowPin = true, keyPrefix = '' } = {}) => {
    const isWs = Array.isArray(item.tabs)
    const active = isWs ? item.tabs.includes(page) : isItemActive(item, page, arg)
    const Icon = item.icon
    const theme = PILLAR_THEMES[pillar.id] || PILLAR_THEMES.sales
    const pinId = item.id
    const isPinned = pinnedIds.includes(pinId)
    const tabCount = isWs && item.tabs.length > 1 ? item.tabs.length : 0

    const handleClick = () => {
      if (isWs) {
        onNavigate(item.tabs.includes(page) ? page : item.targetPage)
      } else if (item.arg) {
        onNavigate(item.id, item.arg === 'dashboard' ? '' : item.arg)
      } else {
        onNavigate(item.id)
      }
    }

    return (
      <div
        key={`${keyPrefix}${item.id}-${item.arg || ''}`}
        className="group relative flex items-center"
      >
        <button
          type="button"
          onPointerDown={() => {
            if (!isExpanded && hoverTimerRef.current) {
              clearTimeout(hoverTimerRef.current)
              hoverTimerRef.current = null
            }
          }}
          className={`sr-pressable sr-focus-ring relative flex items-center rounded-xl text-xs text-right select-none border ${
            isExpanded
              ? `gap-2.5 w-full min-h-[38px] px-2.5 py-1.5 ${allowPin ? 'exec-nav-item-pinnable pe-9' : ''}`
              : `justify-center w-10 h-10 mx-auto ${allowPin ? 'exec-nav-item-pinnable' : ''}`
          } ${
            active
              ? (isDark ? theme.activeClassDark : theme.activeClassLight)
              : (isDark
                  ? 'border-transparent text-slate-300 hover:text-slate-100 hover:bg-white/[0.05] font-medium'
                  : 'border-transparent text-slate-700 hover:text-slate-900 hover:bg-slate-100/80 font-medium')
          }`}
          onClick={handleClick}
          title={item.label}
          aria-label={item.label}
          aria-current={active ? 'page' : undefined}
        >
          {active && (
            <span className={`absolute start-0 top-1.5 bottom-1.5 w-1 rounded-e-full ${theme.indicator}`} />
          )}
          <div
            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors shrink-0 ${
              active
                ? (isDark ? theme.iconActiveDark : theme.iconActiveLight)
                : (isDark
                    ? 'bg-white/[0.04] text-slate-300 group-hover:bg-white/[0.08] group-hover:text-white'
                    : 'bg-slate-100 text-slate-600 group-hover:bg-slate-200/80 group-hover:text-slate-900')
            }`}
            aria-hidden="true"
          >
            <Icon size={15} />
          </div>
          <span
            className={
              isExpanded
                ? 'truncate flex-1 text-[12px] font-sans'
                : 'sr-only'
            }
          >
            {item.label}
          </span>
          {tabCount > 0 && isExpanded && (
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded-md font-bold tabular-nums shrink-0 ${
                active
                  ? (isDark ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-200/70 text-emerald-900')
                  : (isDark ? 'bg-white/[0.06] text-slate-300' : 'bg-slate-200/80 text-slate-700')
              }`}
            >
              {fa(tabCount)}
            </span>
          )}
        </button>
        {allowPin && (
          <button
            type="button"
            data-pin-btn={pinId}
            onClick={(e) => {
              e.stopPropagation()
              togglePin(pinId)
            }}
            aria-label={isPinned ? `برداشتن پین ${item.label}` : `پین کردن ${item.label}`}
            title={isPinned ? 'برداشتن از پین‌شده‌ها' : 'پین به بالای منو'}
            className={`exec-nav-pin sr-focus-ring rounded-lg flex items-center justify-center shrink-0 transition-opacity ${
              isExpanded
                ? `absolute end-1.5 top-1/2 -translate-y-1/2 w-6 h-6 p-0 ${
                    isPinned
                      ? (isDark ? 'opacity-100 text-amber-400 hover:bg-amber-500/15' : 'opacity-100 text-amber-700 hover:bg-amber-500/15')
                      : `opacity-0 group-hover:opacity-100 focus-visible:opacity-100 ${
                          isDark ? 'text-slate-400 hover:text-slate-200 hover:bg-white/10' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                        }`
                  }`
                : 'sr-only'
            }`}
          >
            <Pin size={12} className={isPinned ? 'fill-current' : ''} />
          </button>
        )}
      </div>
    )
  }

  return (
    <div
      data-sidebar-placeholder
      className={`hidden lg:block shrink-0 transition-[width] duration-200 ease-[var(--ease-out)] ${
        pinnedOpen ? 'w-72 me-3' : 'w-[68px] me-3'
      }`}
    >
      <aside
        data-desktop-sidebar
        data-tour="sidebar-nav"
        data-rail-expanded={isExpanded ? 'true' : 'false'}
        data-rail-pinned={pinnedOpen ? 'true' : 'false'}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onFocus={() => setFocusWithin(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) {
            setFocusWithin(false)
          }
        }}
        className={`exec-sidebar hidden lg:flex flex-col fixed top-3 start-3 h-[calc(100dvh-24px)] rounded-3xl select-none transition-[width,box-shadow] duration-200 ease-[var(--ease-out)] z-40 sr-liquid-glass overflow-hidden ${
          isExpanded
            ? 'w-72 min-w-72 max-w-72 px-2.5 shadow-[0_20px_60px_rgba(0,0,0,0.35)]'
            : 'w-[68px] min-w-[68px] max-w-[68px] px-1.5'
        }`}
      >
        {/* Top Emerald-Gold Hairline Glow */}
        <div className="absolute top-0 inset-x-6 h-[2px] rounded-full bg-gradient-to-l from-emerald-500/0 via-emerald-400/75 to-amber-400/60 pointer-events-none z-20" />

        {/* Brand Header */}
        <div
          className={`exec-brand flex items-center gap-2.5 py-3.5 border-b mb-2 shrink-0 ${
            isExpanded ? 'px-2' : 'justify-center px-0'
          } ${isDark ? 'border-white/[0.08]' : 'border-slate-200/80'}`}
        >
          <div className="relative shrink-0">
            <span
              className={`w-10 h-10 rounded-2xl flex items-center justify-center overflow-hidden border transition-colors ${
                isDark ? 'bg-[#14171D] border-white/10' : 'bg-white border-slate-200/90 shadow-xs'
              }`}
            >
              <img src="/logo.jpg" alt="لوگوی کوپا گستر" className="w-full h-full object-cover" />
            </span>
          </div>
          {isExpanded && (
            <>
              <div className="exec-brand-copy flex-1 min-w-0">
                <b className={`text-sm font-black block ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  نبض فروش
                </b>
                <small className={`text-xs truncate block font-medium ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  {cores[core] || 'کوپا گستر · سال ۱۴۰۵'}
                </small>
              </div>
              <button
                type="button"
                className={`sr-pressable sr-focus-ring exec-collapse w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${
                  pinnedOpen
                    ? (isDark ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300' : 'border-emerald-300 bg-emerald-50 text-emerald-800')
                    : isDark
                    ? 'border-white/[0.08] bg-white/[0.04] text-slate-300 hover:text-white hover:bg-white/[0.08]'
                    : 'border-slate-200/80 bg-slate-50 text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
                aria-label={pinnedOpen ? 'جمع کردن خودکار منو' : 'ثابت کردن منو'}
                aria-pressed={pinnedOpen}
                title={pinnedOpen ? 'بازگشت به ریل باریک' : 'ثابت ماندن منو'}
                onClick={togglePinnedOpen}
              >
                {pinnedOpen ? <PinOff size={14} /> : <Pin size={14} />}
              </button>
            </>
          )}
        </div>

        {/* Quick Search Filter (Constant height in rail & expanded modes to prevent vertical shift) */}
        <div className={`mb-2 shrink-0 h-9 flex items-center ${isExpanded ? 'px-1' : 'justify-center px-0'}`}>
          {isExpanded ? (
            <div className="relative flex items-center w-full">
              <Search
                size={14}
                className={`absolute start-3 pointer-events-none transition-colors ${
                  menuQuery
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : isDark
                    ? 'text-slate-400'
                    : 'text-slate-600'
                }`}
              />
              <input
                ref={searchInputRef}
                type="text"
                value={menuQuery}
                onChange={(e) => setMenuQuery(e.target.value)}
                placeholder="جستجوی سریع صفحه..."
                className={`sr-focus-ring w-full h-9 rounded-xl ps-8 pe-7 text-xs font-medium transition-colors border ${
                  isDark
                    ? 'bg-white/[0.04] border-white/[0.08] text-slate-100 placeholder:text-slate-400 focus:bg-white/[0.06] focus:border-emerald-500/50'
                    : 'bg-slate-100/80 border-slate-200/90 text-slate-900 placeholder:text-slate-600 focus:bg-white focus:border-emerald-600/60'
                }`}
              />
              {menuQuery && (
                <button
                  type="button"
                  onClick={() => setMenuQuery('')}
                  className={`sr-focus-ring absolute end-2 p-0.5 rounded-md transition-colors ${
                    isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                  aria-label="پاک کردن جستجو"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setHovered(true)
                setTimeout(() => searchInputRef.current?.focus(), 60)
              }}
              title="جستجوی سریع صفحه"
              aria-label="جستجوی سریع صفحه"
              className={`sr-pressable sr-focus-ring w-9 h-9 rounded-xl flex items-center justify-center border transition-colors ${
                isDark
                  ? 'bg-white/[0.04] border-white/[0.08] text-slate-300 hover:text-white hover:bg-white/[0.08]'
                  : 'bg-slate-100/80 border-slate-200/80 text-slate-600 hover:text-slate-900 hover:bg-slate-200/80'
              }`}
            >
              <Search size={14} />
            </button>
          )}
        </div>

        {/* Navigation Pillars */}
        <nav
          className={`exec-nav flex-1 pt-1.5 pb-2 overflow-y-auto ${
            isExpanded
              ? '[&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-400/30 dark:[&::-webkit-scrollbar-thumb]:bg-white/15'
              : '[&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]'
          }`}
          aria-label="بخش‌های اصلی سامانه"
        >
          {isExpanded && menuQuery.trim() ? (
            (() => {
              const q = menuQuery.trim().toLowerCase()
              const matches = []
              filteredPillars.forEach((p) => {
                const items = p.id === 'sales' ? p.subgroups.flatMap((sg) => sg.items) : p.items
                items.forEach((item) => {
                  if (item.label.toLowerCase().includes(q)) {
                    matches.push({ item, pillar: p })
                  }
                })
              })
              filteredUtility.items.forEach((item) => {
                if (item.label.toLowerCase().includes(q)) {
                  matches.push({ item, pillar: filteredUtility })
                }
              })
              if (matches.length === 0) {
                return (
                  <div className={`py-8 text-center text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    صفحه‌ای با این عنوان یافت نشد
                  </div>
                )
              }
              return (
                <div className="space-y-1 px-0.5">
                  <div className={`px-2 pb-1 text-xs font-bold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    نتایج جستجو ({fa(matches.length)})
                  </div>
                  {matches.map(({ item, pillar }) => renderMenuItem(item, pillar, { allowPin: false, keyPrefix: 'search-' }))}
                </div>
              )
            })()
          ) : (
            <div className={isExpanded ? 'space-y-2 px-0.5' : 'space-y-1.5 py-0.5'}>
              {pinnedEntries.length > 0 && (
                <div
                  data-pinned-section
                  className={
                    isExpanded
                      ? `rounded-2xl border px-2 py-2 space-y-0.5 ${
                          isDark ? 'bg-amber-500/[0.04] border-amber-500/15' : 'bg-amber-50/70 border-amber-200/70'
                        }`
                      : `pb-2 border-b space-y-1.5 flex flex-col items-center ${isDark ? 'border-white/[0.08]' : 'border-slate-200/80'}`
                  }
                >
                  {isExpanded && (
                    <div className="flex items-center gap-1.5 px-1.5 pb-1">
                      <Pin size={11} className="text-amber-600 dark:text-amber-400 fill-current" />
                      <span className={`text-xs font-bold ${isDark ? 'text-amber-300' : 'text-amber-800'}`}>
                        پین‌شده‌ها
                      </span>
                    </div>
                  )}
                  {pinnedEntries.map(({ item, pillar }) =>
                    renderMenuItem(item, pillar, { allowPin: true, keyPrefix: 'pin-' }),
                  )}
                </div>
              )}

              {filteredPillars.map((pillar, pi) => {
                const isOpen = !isExpanded || !!openPillars[pillar.id]
                const PillarIcon = pillar.icon
                const hasActiveItem = pillar.id === 'sales'
                  ? resolvedWorkspaces.some((ws) => ws.tabs.includes(page))
                  : pillar.items.some((item) => isItemActive(item, page, arg))

                return (
                  <div
                    key={pillar.id}
                    className={
                      isExpanded
                        ? `rounded-2xl border transition-colors duration-200 ${
                            openPillars[pillar.id] || hasActiveItem
                              ? isDark
                                ? 'bg-white/[0.025] border-white/[0.07]'
                                : 'bg-slate-50/80 border-slate-200/80'
                              : 'bg-transparent border-transparent'
                          }`
                        : pi > 0
                        ? `pt-2 border-t ${isDark ? 'border-white/[0.06]' : 'border-slate-200/80'}`
                        : ''
                    }
                  >
                    <button
                      type="button"
                      onClick={() => setOpenPillars((s) => ({ ...s, [pillar.id]: !s[pillar.id] }))}
                      className={
                        isExpanded
                          ? `sr-focus-ring w-full flex items-center justify-between px-2.5 py-2.5 rounded-2xl text-xs font-bold transition-colors select-none ${
                              isDark ? 'text-slate-100 hover:bg-white/[0.04]' : 'text-slate-900 hover:bg-slate-100/70'
                            }`
                          : 'sr-only'
                      }
                      aria-expanded={!!openPillars[pillar.id]}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span
                          className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0 border"
                          style={{
                            backgroundColor: `${pillar.accentColor}16`,
                            color: pillar.accentColor,
                            borderColor: `${pillar.accentColor}30`,
                          }}
                        >
                          <PillarIcon size={14} />
                        </span>
                        <span className="font-extrabold text-xs whitespace-nowrap">{pillar.label}</span>
                        {pillar.badge && (
                          <span
                            className="text-xs px-2 py-0.5 rounded-full font-bold shrink-0 border"
                            style={{
                              backgroundColor: `${pillar.accentColor}14`,
                              color: isDark ? pillar.accentColor : undefined,
                              borderColor: `${pillar.accentColor}28`,
                            }}
                          >
                            {pillar.badge}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {!openPillars[pillar.id] && hasActiveItem && (
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: pillar.accentColor }}
                            aria-label="آیتم فعال در این بخش است"
                          />
                        )}
                        <ChevronDown
                          size={14}
                          className={`transition-transform duration-200 ${isDark ? 'text-slate-400' : 'text-slate-600'} ${
                            openPillars[pillar.id] ? 'rotate-180' : ''
                          }`}
                        />
                      </div>
                    </button>

                    <div
                      className={
                        isExpanded
                          ? `grid grid-cols-1 transition-[grid-template-rows,opacity] duration-200 ease-[var(--ease-out)] ${
                              isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                            }`
                          : 'block'
                      }
                    >
                      <div className="overflow-hidden min-w-0">
                        <div className={isExpanded ? 'px-2 pb-2 pt-0.5 space-y-0.5' : 'space-y-1 flex flex-col items-center'}>
                          {pillar.id === 'sales'
                            ? resolvedWorkspaces.map((ws) => renderMenuItem(ws, pillar))
                            : pillar.items.map((item) => renderMenuItem(item, pillar))}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}

              {filteredUtility.items.length > 0 && (
                <div
                  className={
                    isExpanded
                      ? `mt-2 rounded-2xl border transition-colors duration-200 ${
                          openPillars.utility || filteredUtility.items.some((item) => isItemActive(item, page, arg))
                            ? isDark
                              ? 'bg-white/[0.025] border-white/[0.07]'
                              : 'bg-slate-50/80 border-slate-200/80'
                            : `border-transparent pt-1 border-t ${isDark ? 'border-t-white/[0.06]' : 'border-t-slate-200/80'}`
                        }`
                      : `pt-2 border-t ${isDark ? 'border-white/[0.06]' : 'border-slate-200/80'}`
                  }
                >
                  <button
                    type="button"
                    onClick={() => setOpenPillars((s) => ({ ...s, utility: !s.utility }))}
                    className={
                      isExpanded
                        ? `sr-focus-ring w-full flex items-center justify-between px-2.5 py-2.5 rounded-2xl text-xs font-bold transition-colors select-none ${
                            isDark ? 'text-slate-100 hover:bg-white/[0.04]' : 'text-slate-900 hover:bg-slate-100/70'
                          }`
                        : 'sr-only'
                    }
                    aria-expanded={!!openPillars.utility}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0 border"
                        style={{
                          backgroundColor: `${filteredUtility.accentColor}16`,
                          color: filteredUtility.accentColor,
                          borderColor: `${filteredUtility.accentColor}30`,
                        }}
                      >
                        <Sparkles size={14} />
                      </span>
                      <span className="font-extrabold truncate text-[12px]">{filteredUtility.label}</span>
                    </div>
                    <ChevronDown
                      size={14}
                      className={`transition-transform duration-200 ${isDark ? 'text-slate-400' : 'text-slate-600'} ${
                        openPillars.utility ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  <div
                    className={
                      isExpanded
                        ? `grid grid-cols-1 transition-[grid-template-rows,opacity] duration-200 ease-[var(--ease-out)] ${
                            openPillars.utility ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                          }`
                        : 'block'
                    }
                  >
                    <div className="overflow-hidden min-w-0">
                      <div className={isExpanded ? 'px-2 pb-2 pt-0.5 space-y-0.5' : 'space-y-1.5 flex flex-col items-center'}>
                        {filteredUtility.items.map((item) => renderMenuItem(item, filteredUtility))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </nav>

        {/* Sidebar Footer: Executive Profile Dock */}
        <div
          className={`exec-sidebar-bottom mt-auto pt-2.5 border-t shrink-0 ${
            isDark ? 'border-white/[0.08]' : 'border-slate-200/80'
          } ${!isExpanded ? 'px-0 flex flex-col items-center gap-2' : ''}`}
        >
          {!isExpanded ? (
            <div className="flex flex-col items-center gap-2 mb-2 w-full">
              <AppearanceSwitcher compact />
              <button
                type="button"
                onClick={onOpenPassword}
                title="تغییر رمز"
                aria-label="تغییر رمز عبور"
                className="sr-pressable sr-focus-ring w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-700 to-teal-600 text-white flex items-center justify-center shadow-xs shrink-0"
              >
                <UserRound size={16} />
              </button>
              {onLogout && (
                <button
                  type="button"
                  className="sr-focus-ring w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                  onClick={onLogout}
                  aria-label="خروج از حساب"
                  title="خروج از حساب"
                >
                  <LogOut size={15} />
                </button>
              )}
            </div>
          ) : (
            <div
              className={`exec-profile relative flex items-center gap-2 p-2.5 mb-1.5 rounded-2xl transition-colors border ${
                isDark
                  ? 'bg-gradient-to-l from-white/[0.04] to-white/[0.02] border-white/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]'
                  : 'bg-slate-50/90 border-slate-200/90 shadow-xs'
              }`}
            >
              <button
                type="button"
                onClick={onOpenPassword}
                title="تغییر رمز"
                aria-label="تغییر رمز عبور"
                className="sr-focus-ring w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-700 to-teal-600 text-white flex items-center justify-center shadow-sm shrink-0"
              >
                <UserRound size={16} />
              </button>
              <div className="exec-profile-copy min-w-0 flex-1 px-1">
                <button
                  type="button"
                  className={`exec-user-btn sr-focus-ring text-right font-extrabold text-xs truncate block w-full hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors rounded ${
                    isDark ? 'text-slate-100' : 'text-slate-900'
                  }`}
                  onClick={onOpenPassword}
                  title="تغییر رمز"
                >
                  <b dir="ltr">{user || 'کاربر'}</b>
                </button>
                <span className={`inline-block text-xs font-semibold mt-0.5 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                  {isAdmin ? 'مدیر سیستم' : 'حساب کاربری'}
                </span>
              </div>
              <AppearanceSwitcher compact={false} />
              {onLogout && (
                <button
                  type="button"
                  className={`exec-logout sr-focus-ring w-8 h-8 rounded-xl flex items-center justify-center transition-colors shrink-0 ${
                    isDark ? 'text-slate-300 hover:text-rose-400 hover:bg-rose-500/12' : 'text-slate-600 hover:text-rose-700 hover:bg-rose-50'
                  }`}
                  onClick={onLogout}
                  aria-label="خروج از حساب"
                  title="خروج از حساب"
                >
                  <LogOut size={15} />
                </button>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  )
}
