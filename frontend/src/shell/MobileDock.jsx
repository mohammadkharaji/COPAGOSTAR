import { LayoutGrid } from 'lucide-react'

/**
 * Floating iOS Glass Bottom Dock for Mobile & Tablet (< 1024px).
 */
export default function MobileDock({
  tabs = [],
  page,
  mobileMenuOpen,
  isMoreActive,
  onNavigate,
  onToggleMore,
}) {
  return (
    <nav
      data-mobile-dock
      data-tour="mobile-dock"
      className="flex lg:!hidden fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] inset-x-3 z-40 h-16 rounded-[26px] px-2 items-center justify-around select-none transition-colors duration-200 sr-liquid-glass-heavy"
      aria-label="ناوبری اصلی موبایل"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon
        const active = Array.isArray(tab.matchPages) ? tab.matchPages.includes(page) : page === tab.id
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onNavigate(tab.id)}
            className={`sr-pressable sr-focus-ring flex items-center min-w-[44px] min-h-[44px] gap-1.5 ${
              active
                ? 'active bg-emerald-700 text-white rounded-2xl px-3 py-1.5 shadow-[0_4px_14px_rgba(4,120,87,0.35)]'
                : 'flex-col justify-center text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white py-1 px-2'
            }`}
          >
            <Icon size={active ? 16 : 18} />
            <span
              className={active ? 'text-xs font-bold whitespace-nowrap' : 'text-xs font-medium whitespace-nowrap mt-0.5'}
            >
              {tab.label}
            </span>
          </button>
        )
      })}

      <button
        type="button"
        onClick={onToggleMore}
        className={`sr-pressable sr-focus-ring flex items-center min-w-[44px] min-h-[44px] gap-1.5 ${
          isMoreActive
            ? 'active bg-emerald-700 text-white rounded-2xl px-3 py-1.5 shadow-[0_4px_14px_rgba(4,120,87,0.35)]'
            : 'flex-col justify-center text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white py-1 px-2'
        }`}
        aria-expanded={mobileMenuOpen}
        aria-label="سایر منوها"
      >
        <LayoutGrid size={isMoreActive ? 16 : 18} />
        <span
          className={isMoreActive ? 'text-xs font-bold whitespace-nowrap' : 'text-xs font-medium whitespace-nowrap mt-0.5'}
        >
          منوها
        </span>
      </button>
    </nav>
  )
}
