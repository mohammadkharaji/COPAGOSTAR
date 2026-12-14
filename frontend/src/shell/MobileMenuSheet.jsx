import { useEffect, useRef } from 'react'
import { HelpCircle, LogOut, UserRound, X } from 'lucide-react'
import { useAppearance } from '../AppearanceContext'
import AppearanceSwitcher from '../AppearanceSwitcher'
import { isItemActive } from '../layout/navConfig'

const PILLAR_THEMES = {
  sales: {
    activeClassDark: 'bg-emerald-500/12 border-emerald-500/25 text-emerald-300 font-bold',
    activeClassLight: 'bg-emerald-50/90 border-emerald-300/80 text-emerald-950 font-bold',
    iconActiveDark: 'bg-emerald-500/20 text-emerald-300',
    iconActiveLight: 'bg-emerald-100 text-emerald-800',
  },
  club: {
    activeClassDark: 'bg-amber-500/12 border-amber-500/25 text-amber-300 font-bold',
    activeClassLight: 'bg-amber-50/90 border-amber-300/80 text-amber-950 font-bold',
    iconActiveDark: 'bg-amber-500/20 text-amber-300',
    iconActiveLight: 'bg-amber-100 text-amber-800',
  },
  utility: {
    activeClassDark: 'bg-cyan-500/12 border-cyan-500/25 text-cyan-300 font-bold',
    activeClassLight: 'bg-cyan-50/90 border-cyan-300/80 text-cyan-950 font-bold',
    iconActiveDark: 'bg-cyan-500/20 text-cyan-300',
    iconActiveLight: 'bg-cyan-100 text-cyan-800',
  },
}

/**
 * Grouped Mobile Menu Sheet with native Pointer Events drag-to-dismiss (momentum velocity > 0.11).
 */
export default function MobileMenuSheet({
  open,
  onClose,
  page,
  arg = '',
  onNavigate,
  user,
  onOpenPassword,
  onLogout,
  filteredPillars = [],
  filteredUtility = { items: [], label: '' },
  resolvedWorkspaces = [],
  onStartTour,
}) {
  const { isDark } = useAppearance()
  const sheetRef = useRef(null)
  const backdropRef = useRef(null)
  const dragStateRef = useRef({ active: false, startY: 0, startTime: 0, offsetY: 0 })

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const onHandlePointerDown = (e) => {
    e.currentTarget.setPointerCapture?.(e.pointerId)
    dragStateRef.current = {
      active: true,
      startY: e.clientY,
      startTime: Date.now(),
      offsetY: 0,
    }
    if (sheetRef.current) {
      sheetRef.current.style.transition = 'none'
    }
  }

  const onHandlePointerMove = (e) => {
    const st = dragStateRef.current
    if (!st.active) return
    const rawDy = e.clientY - st.startY
    const dy = rawDy < 0 ? rawDy * 0.18 : rawDy
    st.offsetY = dy
    if (sheetRef.current) {
      sheetRef.current.style.transform = `translateY(${dy}px)`
    }
    if (backdropRef.current) {
      const opacity = Math.max(0, 1 - Math.max(0, dy) / 320)
      backdropRef.current.style.opacity = String(opacity)
    }
  }

  const onHandlePointerEnd = () => {
    const st = dragStateRef.current
    if (!st.active) return
    st.active = false
    const elapsed = Math.max(1, Date.now() - st.startTime)
    const velocity = st.offsetY / elapsed

    if (st.offsetY > 110 || velocity > 0.11) {
      onClose()
      return
    }
    if (sheetRef.current) {
      sheetRef.current.style.transition = 'transform 280ms var(--ease-drawer)'
      sheetRef.current.style.transform = 'translateY(0px)'
    }
    if (backdropRef.current) {
      backdropRef.current.style.opacity = '1'
    }
  }

  return (
    <>
      <div
        ref={backdropRef}
        data-mobile-backdrop
        onClick={onClose}
        className="fixed inset-0 bg-black/45 backdrop-blur-xs z-50 lg:!hidden transition-opacity duration-200"
        aria-hidden="true"
      />

      <div
        ref={sheetRef}
        data-mobile-sheet
        style={{ paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom, 0px))' }}
        className="fixed bottom-0 inset-x-0 z-50 rounded-t-[32px] max-h-[85dvh] flex flex-col text-right shadow-[0_-10px_40px_rgb(0,0,0,0.28)] sr-liquid-glass-heavy !border-x-0 !border-b-0 lg:!hidden sr-popover-enter"
        role="dialog"
        aria-modal="true"
        aria-label="منوی بخش‌ها"
      >
        {/* Drag Handle Zone */}
        <div
          onPointerDown={onHandlePointerDown}
          onPointerMove={onHandlePointerMove}
          onPointerUp={onHandlePointerEnd}
          onPointerCancel={onHandlePointerEnd}
          style={{ touchAction: 'none' }}
          className="pt-3 pb-2 px-5 cursor-grab active:cursor-grabbing shrink-0 select-none"
          aria-hidden="true"
        >
          <div className="w-10 h-1.5 bg-black/25 dark:bg-white/25 rounded-full mx-auto" />
        </div>

        <div className="sr-sheet-scroll px-5 pb-2 flex flex-col gap-4 flex-1 min-h-0">
          {/* Sheet Header */}
          <div
            className={`flex items-center justify-between pb-2 border-b shrink-0 ${
              isDark ? 'border-white/10' : 'border-slate-200/80'
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              <h3 className={`text-sm font-bold ${isDark ? 'text-[#F5F5F7]' : 'text-[#1D1D1F]'}`}>
                منوی بخش‌های سامانه
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className={`sr-focus-ring min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-colors ${
                isDark
                  ? 'bg-white/10 hover:bg-white/15 text-slate-300 hover:text-white'
                  : 'bg-black/[0.06] hover:bg-black/[0.1] text-slate-600 hover:text-slate-900'
              }`}
              aria-label="بستن"
            >
              <X size={16} />
            </button>
          </div>

          {/* Modular 3-Pillars */}
          <div className="space-y-4 flex-1">
            {filteredPillars.map((pillar) => {
              const PillarIcon = pillar.icon
              const items = pillar.id === 'sales' ? resolvedWorkspaces : pillar.items
              return (
                <div key={pillar.id} className="space-y-1.5">
                  <div className="flex items-center justify-between px-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-5 h-5 rounded-md flex items-center justify-center"
                        style={{ backgroundColor: `${pillar.accentColor}20`, color: pillar.accentColor }}
                      >
                        <PillarIcon size={12} />
                      </span>
                      <span className="text-xs font-bold block">{pillar.label}</span>
                    </div>
                    {pillar.badge && (
                      <span
                        className="text-xs px-2 py-0.5 rounded-full font-semibold"
                        style={{ backgroundColor: `${pillar.accentColor}18`, color: isDark ? pillar.accentColor : undefined }}
                      >
                        {pillar.badge}
                      </span>
                    )}
                  </div>
                  <div
                    className={`rounded-2xl p-1.5 grid grid-cols-2 gap-1.5 shadow-xs border ${
                      isDark ? 'bg-white/[0.03] border-white/[0.06]' : 'bg-white border-slate-200/80'
                    }`}
                  >
                    {items.map((item) => {
                      const isWs = Array.isArray(item.tabs)
                      const active = isWs ? item.tabs.includes(page) : isItemActive(item, page, arg)
                      const Icon = item.icon
                      const theme = PILLAR_THEMES[pillar.id] || PILLAR_THEMES.sales
                      return (
                        <button
                          key={`${item.id}-${item.arg || ''}`}
                          type="button"
                          onClick={() => {
                            if (isWs) {
                              onNavigate(item.tabs.includes(page) ? page : item.targetPage)
                            } else if (item.arg) {
                              onNavigate(item.id, item.arg === 'dashboard' ? '' : item.arg)
                            } else {
                              onNavigate(item.id)
                            }
                            onClose()
                          }}
                          className={`sr-focus-ring flex items-center gap-2 p-2 rounded-xl text-xs transition-colors text-right select-none border ${
                            active
                              ? (isDark ? theme.activeClassDark : theme.activeClassLight)
                              : (isDark
                                  ? 'border-transparent text-slate-300 hover:bg-white/10'
                                  : 'border-transparent text-slate-700 hover:bg-slate-100')
                          }`}
                        >
                          <div
                            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                              active
                                ? (isDark ? theme.iconActiveDark : theme.iconActiveLight)
                                : (isDark ? 'bg-white/5 text-slate-300' : 'bg-black/[0.05] text-slate-600')
                            }`}
                          >
                            <Icon size={14} />
                          </div>
                          <span className="truncate flex-1 font-medium text-xs">{item.label}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )
            })}

            {filteredUtility.items.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-slate-600 dark:text-slate-400 px-2 block">
                  {filteredUtility.label}
                </span>
                <div
                  className={`rounded-2xl p-1.5 grid grid-cols-2 gap-1.5 shadow-xs border ${
                    isDark ? 'bg-white/[0.03] border-white/[0.06]' : 'bg-white border-slate-200/80'
                  }`}
                >
                  {filteredUtility.items.map((item) => {
                    const active = isItemActive(item, page, arg)
                    const Icon = item.icon
                    const theme = PILLAR_THEMES.utility
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onNavigate(item.id)
                          onClose()
                        }}
                        className={`sr-focus-ring flex items-center gap-2 p-2 rounded-xl text-xs transition-colors text-right select-none border ${
                          active
                            ? (isDark ? theme.activeClassDark : theme.activeClassLight)
                            : (isDark
                                ? 'border-transparent text-slate-300 hover:bg-white/10'
                                : 'border-transparent text-slate-700 hover:bg-slate-100')
                        }`}
                      >
                        <div
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                            active
                              ? (isDark ? theme.iconActiveDark : theme.iconActiveLight)
                              : (isDark ? 'bg-white/5 text-slate-300' : 'bg-black/[0.05] text-slate-600')
                          }`}
                        >
                          <Icon size={14} />
                        </div>
                        <span className="truncate flex-1 font-medium text-xs">{item.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          {/* User Profile & Appearance */}
          <div
            className={`relative mt-2 pt-3 border-t flex items-center justify-between p-3 rounded-2xl shrink-0 ${
              isDark ? 'border-white/10 bg-white/5' : 'border-slate-200/80 bg-black/[0.02]'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-700 to-teal-600 text-white flex items-center justify-center shadow-md shadow-emerald-900/20 shrink-0">
                <UserRound size={16} />
              </span>
              <div className="min-w-0">
                <button
                  type="button"
                  className={`sr-focus-ring text-right font-bold text-xs truncate block hover:text-emerald-700 dark:hover:text-emerald-400 rounded ${
                    isDark ? 'text-[#F5F5F7]' : 'text-[#1D1D1F]'
                  }`}
                  onClick={() => {
                    onOpenPassword()
                    onClose()
                  }}
                  title="تغییر رمز"
                >
                  <span dir="ltr">{user || 'کاربر'}</span>
                </button>
                <small className="text-xs text-slate-600 dark:text-slate-400 block">حساب کاربری</small>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {onStartTour && (
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    onStartTour()
                  }}
                  className={`sr-pressable sr-focus-ring flex items-center gap-1 text-xs font-semibold px-2.5 py-2 min-h-[40px] rounded-xl shrink-0 border ${
                    isDark ? 'border-white/10 text-emerald-300 hover:bg-white/10' : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  }`}
                  aria-label="راهنما و تور آموزشی"
                  title="شروع تور آموزشی"
                >
                  <HelpCircle size={14} />
                  <span>راهنما</span>
                </button>
              )}
              <AppearanceSwitcher compact={false} />
              {onLogout && (
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    onLogout()
                  }}
                  className="sr-pressable sr-focus-ring flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/40 px-3 py-2 min-h-[40px] rounded-xl shrink-0"
                  aria-label="خروج از حساب"
                >
                  <LogOut size={14} />
                  <span>خروج</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
