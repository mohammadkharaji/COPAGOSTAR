import { useMemo, useState, useEffect } from 'react'
import {
  Activity,
  BarChart3,
  BookOpen,
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Crown,
  FileText,
  Medal,
  Store,
  HeartPulse,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  MapPin,
  Menu,
  PackageSearch,
  Percent,
  Search,
  ShoppingBag,
  Sparkles,
  ShieldCheck,
  Smartphone,
  Target,
  TrendingUp,
  Undo2,
  UserCheck,
  UserPlus,
  UserRound,
  UserX,
  Users,
  X,
  MessageSquare,
} from 'lucide-react'
import { PasswordDialog } from './exec/ExecWidgets'
import { fa } from './format'
import { motion, AnimatePresence } from 'motion/react'
import SalesOverview from './overview/SalesOverview'
import { OverviewHeader } from './overview/OverviewHeader'
import { useAppearance } from './AppearanceContext'
import AmbientCanvas from './AmbientCanvas'
import { ThemeToggle } from './AppearanceSwitcher'
import DynamicIslandHeader from './DynamicIslandHeader'

export const NAV = [
  ['overview', 'نمای کلی', LayoutDashboard], ['trend', 'روند روزانه', Activity], ['monthly', 'روند ماهانه', BarChart3],
  ['growth', 'آنالیز رشد و افت', Percent], ['target', 'تارگت', Target], ['meeting_report', 'گزارش تحلیلی جلسات مدیریت', FileText],
  ['branch', 'شعب و مناطق', MapPin], ['product', 'کالا و برند', ShoppingBag], ['profile', 'تحلیل شعبه و برند', Building2],
  ['pareto', 'تحلیل پارتو', TrendingUp], ['customer_status', 'وضعیت مشتریان دیتابیس', UserCheck], ['customer_metrics', 'آنالیز شاخص‌های خرید مشتریان', Users], ['vip_customers', 'مشتریان VIP', Crown], ['inactive', 'مشتریان غیرفعال', UserX], ['potential', 'مشتریان بالقوه', UserPlus], ['returns', 'برگشتی حواله', Undo2],
  ['quantity', 'تحلیل تعداد کالا', PackageSearch],
  ['invoice', 'تحلیل فاکتور', FileText], ['customer', 'پروفایل مشتری', UserRound], ['visitor', 'پروفایل ویزیتور', UserCheck],
  ['supervisor', 'پروفایل سرپرست', UserCheck],
  ['health', 'سلامت داده', HeartPulse], ['tickets', 'تیکت‌ها', MessageSquare], ['chat', 'دستیار هوشمند', Sparkles], ['knowledge_base', 'پایگاه دانش', BookOpen],
  ['club_b2b', 'Customer Club', Store], ['club_visitor', 'Sales Power Club', Medal],
]

export const WORKSPACES = [
  { id: 'overview', label: 'داشبورد اجرایی و هشدارها', tabs: ['overview'] },
  { id: 'sales_ws', alias: 'sales', label: 'تحلیل فروش و روندها', tabs: ['trend', 'monthly', 'growth', 'invoice'] },
  { id: 'target_ws', label: 'بودجه و تارگت', tabs: ['target'] },
  { id: 'org_ws', alias: 'organization', label: 'شعب، مناطق و کادر فروش', tabs: ['branch', 'supervisor', 'visitor', 'profile'] },
  { id: 'products_ws', alias: 'products', label: 'کالا، برند و حجم', tabs: ['product', 'quantity', 'pareto'] },
  { id: 'customers_ws', alias: 'customers', label: 'مرکز مشتریان و رشد', tabs: ['customer_status', 'customer_metrics', 'inactive', 'potential', 'vip_customers', 'customer'] },
  { id: 'returns_ws', label: 'عملیات توزیع و مرجوعی', tabs: ['returns'] },
  { id: 'meeting_ws', label: 'گزارش جلسات مدیریت', tabs: ['meeting_report'] },
  { id: 'clubs_ws', alias: 'clubs', label: 'باشگاه مشتریان و فروش', tabs: ['club_b2b', 'club_visitor'] },
  { id: 'system_ws', alias: 'system', label: 'امکانات و سامانه', tabs: ['knowledge_base', 'tickets', 'chat', 'admin', 'health'] },
]

export function getDockTabs(allowedPages = [], isAdmin = false, scopeMode = 'all') {
  const can = (id) => (id === 'admin' ? isAdmin : isAdmin || allowedPages.includes(id))
  const hasOv = can('overview')
  let candidates
  if (!hasOv && can('club_visitor')) {
    candidates = [
      { id: 'club_visitor', label: 'باشگاه من', icon: Medal },
      { id: 'inactive', label: 'راکدهای مسیر', icon: UserX },
      { id: 'knowledge_base', label: 'راهنما', icon: BookOpen },
    ]
  } else if (!hasOv && can('club_b2b')) {
    candidates = [
      { id: 'club_b2b', label: 'امتیاز من', icon: Store },
      { id: 'tickets', label: 'پشتیبانی', icon: MessageSquare },
      { id: 'knowledge_base', label: 'راهنما', icon: BookOpen },
    ]
  } else if (scopeMode === 'supervisor') {
    candidates = [
      { id: 'supervisor', label: 'تیم من', icon: UserCheck },
      { id: 'target', label: 'تارگت', icon: Target },
      { id: 'inactive', label: 'راکدها', icon: UserX },
      { id: 'returns', label: 'مرجوعی', icon: Undo2 },
    ]
  } else {
    candidates = [
      { id: 'overview', label: 'نمای کلی', icon: LayoutDashboard },
      { id: 'target', label: 'تارگت', icon: Target },
      { id: 'branch', label: 'شعب', icon: MapPin },
      { id: 'vip_customers', label: 'VIP و مشتریان', icon: Crown },
    ]
  }
  const filtered = candidates.filter((c) => can(c.id))
  return filtered.length > 0 ? filtered : [{ id: 'overview', label: 'نمای کلی', icon: LayoutDashboard }]
}

export const ADMIN_NAV = ['admin', 'مدیریت کاربران و نقش‌ها', ShieldCheck]

export const MODULAR_PILLARS = [
  {
    id: 'sales',
    label: 'آنالیز و فروش',
    badge: 'تحلیلی',
    accentColor: '#10B981',
    icon: BarChart3,
    subgroups: [
      {
        id: 'sales_perf',
        label: 'فروش و عملکرد',
        icon: TrendingUp,
        items: [
          { id: 'overview', label: 'نمای کلی', icon: LayoutDashboard },
          { id: 'trend', label: 'روند روزانه', icon: Activity },
          { id: 'monthly', label: 'روند ماهانه', icon: BarChart3 },
          { id: 'growth', label: 'آنالیز رشد و افت', icon: Percent },
          { id: 'target', label: 'تارگت', icon: Target },
          { id: 'meeting_report', label: 'گزارش تحلیلی جلسات مدیریت', icon: FileText },
        ],
      },
      {
        id: 'branches_products',
        label: 'شعب، کالا و پارتو',
        icon: Building2,
        items: [
          { id: 'branch', label: 'شعب و مناطق', icon: MapPin },
          { id: 'product', label: 'کالا و برند', icon: ShoppingBag },
          { id: 'profile', label: 'تحلیل شعبه و برند', icon: Building2 },
          { id: 'pareto', label: 'تحلیل پارتو', icon: TrendingUp },
          { id: 'returns', label: 'برگشتی حواله', icon: Undo2 },
          { id: 'quantity', label: 'تحلیل تعداد کالا', icon: PackageSearch },
        ],
      },
      {
        id: 'customers_invoices',
        label: 'مشتریان و فاکتورها',
        icon: Users,
        items: [
          { id: 'customer_status', label: 'وضعیت مشتریان دیتابیس', icon: UserCheck },
          { id: 'customer_metrics', label: 'آنالیز شاخص‌های خرید مشتریان', icon: Users },
          { id: 'vip_customers', label: 'مشتریان VIP', icon: Crown },
          { id: 'inactive', label: 'مشتریان غیرفعال', icon: UserX },
          { id: 'potential', label: 'مشتریان بالقوه', icon: UserPlus },
          { id: 'invoice', label: 'تحلیل فاکتور', icon: FileText },
          { id: 'customer', label: 'پروفایل مشتری', icon: UserRound },
          { id: 'visitor', label: 'پروفایل ویزیتور', icon: UserCheck },
          { id: 'supervisor', label: 'پروفایل سرپرست', icon: UserCheck },
        ],
      },
    ],
  },
  {
    id: 'club_b2b',
    label: 'Customer Club',
    badge: 'طلایی',
    accentColor: '#F59E0B',
    icon: Store,
    items: [
      { id: 'club_b2b', arg: 'dashboard', label: 'داشبورد Customer Club', icon: Store },
    ],
  },
  {
    id: 'club_visitor',
    label: 'Sales Power Club',
    badge: 'تیم فروش',
    accentColor: '#14B8A6',
    icon: Medal,
    items: [
      { id: 'club_visitor', arg: 'dashboard', label: 'داشبورد Sales Power Club', icon: Medal },
    ],
  },
]

export const UTILITY_PILLAR = {
  id: 'utility',
  label: 'امکانات و سامانه',
  accentColor: '#0A84FF',
  icon: Sparkles,
  items: [
    { id: 'widget', label: 'ویجت و نصب روی گوشی', icon: Smartphone },
    { id: 'knowledge_base', label: 'پایگاه دانش', icon: BookOpen },
    { id: 'chat', label: 'دستیار هوشمند', icon: Sparkles, adminOnly: true },
    { id: 'tickets', label: 'تیکت‌ها', icon: MessageSquare },
    { id: 'admin', label: 'مدیریت کاربران و نقش‌ها', icon: ShieldCheck, adminOnly: true },
    { id: 'health', label: 'سلامت داده', icon: HeartPulse, adminOnly: true },
  ],
}

export function isItemActive(item, currentPage, currentArg = '') {
  if (item.id === 'club_b2b') {
    if (currentPage !== 'club_b2b') return false
    if (!item.arg || item.arg === 'dashboard') {
      return !currentArg || currentArg === 'dashboard'
    }
    return currentArg === item.arg
  }
  if (item.id === 'club_visitor') {
    if (currentPage !== 'club_visitor') return false
    if (!item.arg || item.arg === 'dashboard') {
      return !currentArg || currentArg === 'dashboard'
    }
    return currentArg === item.arg
  }
  return currentPage === item.id
}

export function ExecShell({
  page, arg = '', onNavigate, core, cores, setCore, title, subtitle, month, setMonth, filters = {}, dims = {}, onFilterChange, onReset,
  showFilters = true, hideMonth = false, error, partial, lastDataDate, syncState = 'never', syncNotice, syncMessage = '', syncProgress = 0, onDismissNotice, onRefresh, onLogout, user, allowedPages = null, isAdmin = false, scopeMode = 'all', canSync = false, children,
}) {
  const { isDark } = useAppearance()
  const [pwOpen, setPwOpen] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const running = syncState === 'running'

  const filteredPillars = useMemo(() => {
    return MODULAR_PILLARS.map((pillar) => {
      if (pillar.id === 'sales') {
        const subgroups = pillar.subgroups
          .map((sg) => ({
            ...sg,
            items: sg.items.filter((item) => (allowedPages ? allowedPages.includes(item.id) : true)),
          }))
          .filter((sg) => sg.items.length > 0)
        return { ...pillar, subgroups }
      }
      if (pillar.id === 'club_b2b') {
        const allowed = !allowedPages || allowedPages.includes('club_b2b')
        return allowed ? pillar : null
      }
      if (pillar.id === 'club_visitor') {
        const allowed = !allowedPages || allowedPages.includes('club_visitor')
        return allowed ? pillar : null
      }
      return pillar
    }).filter(Boolean)
  }, [allowedPages])

  const filteredUtility = useMemo(() => {
    const items = UTILITY_PILLAR.items.filter((item) => {
      if (item.adminOnly) return isAdmin
      if (item.id === 'widget') return false
      return !allowedPages || allowedPages.includes(item.id)
    })
    return { ...UTILITY_PILLAR, items }
  }, [allowedPages, isAdmin])

  const [openPillars, setOpenPillars] = useState(() => ({
    sales: true,
    club_b2b: page === 'club_b2b',
    club_visitor: page === 'club_visitor',
    utility: ['widget', 'knowledge_base', 'chat', 'tickets', 'admin', 'health'].includes(page),
  }))

  const [openSubgroups, setOpenSubgroups] = useState(() => ({
    sales_perf: !page || ['overview', 'trend', 'monthly', 'growth', 'target', 'meeting_report'].includes(page),
    branches_products: ['branch', 'product', 'profile', 'pareto', 'returns', 'quantity'].includes(page),
    customers_invoices: ['customer_status', 'customer_metrics', 'vip_customers', 'inactive', 'potential', 'invoice', 'customer', 'visitor', 'supervisor'].includes(page),
  }))

  const [menuQuery, setMenuQuery] = useState('')

  useEffect(() => {
    if (['overview', 'trend', 'monthly', 'growth', 'target', 'meeting_report'].includes(page) || !page) {
      setOpenPillars((s) => ({ ...s, sales: true }))
      setOpenSubgroups((s) => ({ ...s, sales_perf: true }))
    } else if (['branch', 'product', 'profile', 'pareto', 'returns', 'quantity'].includes(page)) {
      setOpenPillars((s) => ({ ...s, sales: true }))
      setOpenSubgroups((s) => ({ ...s, branches_products: true }))
    } else if (['customer_status', 'customer_metrics', 'vip_customers', 'inactive', 'potential', 'invoice', 'customer', 'visitor', 'supervisor'].includes(page)) {
      setOpenPillars((s) => ({ ...s, sales: true }))
      setOpenSubgroups((s) => ({ ...s, customers_invoices: true }))
    } else if (page === 'club_b2b') {
      setOpenPillars((s) => ({ ...s, club_b2b: true }))
    } else if (page === 'club_visitor') {
      setOpenPillars((s) => ({ ...s, club_visitor: true }))
    } else if (['widget', 'knowledge_base', 'chat', 'tickets', 'admin', 'health'].includes(page)) {
      setOpenPillars((s) => ({ ...s, utility: true }))
    }
  }, [page, arg])

  const { currentPageLabel, currentGroupLabel } = useMemo(() => {
    if (page === 'admin') return { currentPageLabel: 'مدیریت کاربران و نقش‌ها', currentGroupLabel: 'امکانات و سامانه' }
    if (page === 'widget') return { currentPageLabel: 'ویجت و نصب روی گوشی', currentGroupLabel: 'امکانات و سامانه' }
    if (page === 'club_b2b') return { currentPageLabel: 'داشبورد Customer Club', currentGroupLabel: 'Customer Club' }
    if (page === 'club_visitor') return { currentPageLabel: 'داشبورد Sales Power Club', currentGroupLabel: 'Sales Power Club' }
    if (['knowledge_base', 'chat', 'tickets', 'health'].includes(page)) {
      const found = NAV.find(([id]) => id === page)
      return { currentPageLabel: found?.[1] || title || 'سامانه', currentGroupLabel: 'امکانات و سامانه' }
    }
    const found = NAV.find(([id]) => id === page)
    return { currentPageLabel: found ? found[1] : (title || 'صفحه اصلی'), currentGroupLabel: 'آنالیز و فروش' }
  }, [page, title])

  const DOCK_TABS = useMemo(() => getDockTabs(allowedPages ?? [], isAdmin, scopeMode), [allowedPages, isAdmin, scopeMode])
  const isMoreActive = mobileMenuOpen || !DOCK_TABS.some((t) => t.id === page)

  // Apple-style floating glass pill themes per pillar
  const PILLAR_STYLES = {
    sales: {
      pillDark: 'bg-[#0A84FF]/18 border-[#0A84FF]/35 text-[#F8FAFC] font-bold shadow-[0_6px_20px_rgba(10,132,255,0.18),inset_0_1px_0_rgba(255,255,255,0.14)]',
      pillLight: 'bg-white/90 border-white text-[#0F172A] font-bold shadow-[0_6px_20px_rgba(10,132,255,0.12),0_0_0_1px_rgba(10,132,255,0.18)]',
      iconDark: 'bg-[#0A84FF] text-white shadow-[0_4px_12px_rgba(10,132,255,0.4)]',
      iconLight: 'bg-[#0A84FF] text-white shadow-[0_4px_12px_rgba(10,132,255,0.3)]',
      badgeColor: '#0A84FF',
    },
    club_b2b: {
      pillDark: 'bg-[#FF9F0A]/18 border-[#FF9F0A]/35 text-[#F8FAFC] font-bold shadow-[0_6px_20px_rgba(255,159,10,0.16),inset_0_1px_0_rgba(255,255,255,0.14)]',
      pillLight: 'bg-white/90 border-white text-[#0F172A] font-bold shadow-[0_6px_20px_rgba(255,159,10,0.14),0_0_0_1px_rgba(255,159,10,0.22)]',
      iconDark: 'bg-[#FF9F0A] text-white shadow-[0_4px_12px_rgba(255,159,10,0.4)]',
      iconLight: 'bg-[#FF9F0A] text-white shadow-[0_4px_12px_rgba(255,159,10,0.3)]',
      badgeColor: '#FF9F0A',
    },
    club_visitor: {
      pillDark: 'bg-[#30D158]/18 border-[#30D158]/35 text-[#F8FAFC] font-bold shadow-[0_6px_20px_rgba(48,209,88,0.16),inset_0_1px_0_rgba(255,255,255,0.14)]',
      pillLight: 'bg-white/90 border-white text-[#0F172A] font-bold shadow-[0_6px_20px_rgba(22,163,74,0.12),0_0_0_1px_rgba(22,163,74,0.2)]',
      iconDark: 'bg-[#30D158] text-slate-950 shadow-[0_4px_12px_rgba(48,209,88,0.4)]',
      iconLight: 'bg-[#16A34A] text-white shadow-[0_4px_12px_rgba(22,163,74,0.3)]',
      badgeColor: isDark ? '#30D158' : '#16A34A',
    },
    utility: {
      pillDark: 'bg-[#BF5AF2]/18 border-[#BF5AF2]/35 text-[#F8FAFC] font-bold shadow-[0_6px_20px_rgba(191,90,242,0.18),inset_0_1px_0_rgba(255,255,255,0.14)]',
      pillLight: 'bg-white/90 border-white text-[#0F172A] font-bold shadow-[0_6px_20px_rgba(191,90,242,0.12),0_0_0_1px_rgba(191,90,242,0.2)]',
      iconDark: 'bg-[#BF5AF2] text-white shadow-[0_4px_12px_rgba(191,90,242,0.4)]',
      iconLight: 'bg-[#BF5AF2] text-white shadow-[0_4px_12px_rgba(191,90,242,0.3)]',
      badgeColor: '#BF5AF2',
    },
  }

  const renderMenuItem = (item, pillar, isCollapsed) => {
    const active = isItemActive(item, page, arg)
    const Icon = item.icon
    const style = PILLAR_STYLES[pillar.id] || PILLAR_STYLES.sales

    const handleClick = () => {
      if (item.arg) {
        onNavigate(item.id, item.arg === 'dashboard' ? '' : item.arg)
      } else {
        onNavigate(item.id)
      }
    }

    if (isCollapsed) {
      return (
        <button
          type="button"
          key={`${item.id}-${item.arg || ''}`}
          className={`group relative w-11 h-11 mx-auto rounded-2xl flex items-center justify-center transition-all select-none border outline-none ${
            active
              ? (isDark ? style.pillDark : style.pillLight)
              : (isDark
                  ? 'border-transparent text-slate-400 hover:text-slate-100 hover:bg-white/[0.06]'
                  : 'border-transparent text-slate-500 hover:text-slate-900 hover:bg-white/70')
          }`}
          onClick={handleClick}
          title={item.label}
          aria-label={item.label}
          aria-current={active ? 'page' : undefined}
        >
          <span
            className={`w-8 h-8 rounded-xl flex items-center justify-center transition-all ${
              active
                ? (isDark ? style.iconDark : style.iconLight)
                : 'bg-transparent'
            }`}
          >
            <Icon size={16} />
          </span>
        </button>
      )
    }

    return (
      <button
        type="button"
        key={`${item.id}-${item.arg || ''}`}
        className={`group relative flex items-center gap-2.5 w-full px-2.5 py-2 rounded-2xl text-xs transition-all text-right select-none border outline-none ${
          active
            ? (isDark ? style.pillDark : style.pillLight)
            : (isDark
                ? 'border-transparent text-slate-400 hover:text-slate-100 hover:bg-white/[0.05] font-medium'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-white/60 font-medium')
        }`}
        onClick={handleClick}
        title={item.label}
        aria-current={active ? 'page' : undefined}
      >
        <div
          className={`w-7 h-7 rounded-xl flex items-center justify-center transition-all shrink-0 ${
            active
              ? (isDark ? style.iconDark : style.iconLight)
              : (isDark
                  ? 'bg-white/[0.04] text-slate-400 group-hover:bg-white/[0.08] group-hover:text-slate-100'
                  : 'bg-slate-900/[0.04] text-slate-500 group-hover:bg-white group-hover:text-slate-900')
          }`}
          aria-hidden="true"
        >
          <Icon size={14} />
        </div>
        <span className="truncate flex-1 text-[12px] font-sans">
          {item.label}
        </span>
      </button>
    )
  }

  return (
    <div
      className={`exec-root ${collapsed ? 'exec-collapsed' : ''} transition-colors duration-500 min-h-screen`}
      style={{ color: 'var(--text-primary)' }}
      dir="rtl"
    >
      {/* ── Ambient Mesh Canvas ── */}
      <AmbientCanvas page={page} />

      {/* ── 1. Mobile Top Glass Bar (< 1024px) ── */}
      <header
        data-mobile-topbar
        className={`flex lg:!hidden sticky top-0 z-40 h-14 px-4 items-center justify-between w-full shrink-0 select-none backdrop-blur-2xl border-b transition-colors duration-300 ${
          isDark
            ? 'bg-[#161B26]/80 border-white/[0.09] text-[#F8FAFC]'
            : 'bg-white/80 border-slate-200/70 text-[#0F172A]'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-sm border border-white/80">
            <img src="/logo.jpg" alt="COPA" className="w-full h-full object-cover" />
          </span>
          <b className="text-sm font-bold tracking-tight shrink-0">نبض فروش</b>
          <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full truncate max-w-[130px] border ${
            isDark ? 'text-[#60A5FA] bg-[#0A84FF]/15 border-[#0A84FF]/30' : 'text-[#0A84FF] bg-[#0A84FF]/10 border-[#0A84FF]/20'
          }`}>
            {currentPageLabel}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <ThemeToggle compact />
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className={`border rounded-full p-2 transition-all shrink-0 flex items-center justify-center ${
              isDark
                ? 'bg-white/10 hover:bg-white/15 text-[#F8FAFC] border-white/10'
                : 'bg-white/80 hover:bg-white text-[#0F172A] border-slate-200/70'
            }`}
            aria-label="باز کردن منو"
            title="منوها"
          >
            <Menu size={18} />
          </button>
        </div>
      </header>

      {/* ── 2. Floating Collapsible RTL Glass Sidebar (Desktop) ── */}
      <div
        data-sidebar-placeholder
        className={`hidden lg:block shrink-0 transition-all duration-300 ${
          collapsed ? 'w-[80px] mr-4' : 'w-[272px] mr-4'
        }`}
      >
        <aside
          data-desktop-sidebar
          className={`exec-sidebar hidden lg:flex flex-col rounded-3xl backdrop-blur-2xl select-none transition-all duration-300 z-30 ${
            collapsed ? 'overflow-hidden' : 'overflow-hidden'
          }`}
        >
          {/* Sidebar Header */}
          <div className={`exec-brand flex items-center gap-2.5 px-2 pb-3.5 border-b mb-3 shrink-0 ${
            isDark ? 'border-white/[0.08]' : 'border-slate-900/[0.06]'
          }`}>
            <div className="relative shrink-0">
              <span className={`w-10 h-10 rounded-2xl flex items-center justify-center overflow-hidden border ${
                isDark
                  ? 'bg-[#202737] border-white/15 shadow-[0_6px_18px_rgba(10,132,255,0.2)]'
                  : 'bg-white border-white shadow-[0_6px_18px_rgba(15,23,42,0.08)]'
              }`}>
                <img src="/logo.jpg" alt="COPA" className="w-full h-full object-cover" />
              </span>
              <span className={`absolute -bottom-0.5 -left-0.5 w-2.5 h-2.5 rounded-full border-2 ${
                isDark ? 'bg-[#30D158] border-[#161B26]' : 'bg-[#16A34A] border-white'
              }`} />
            </div>

            {!collapsed && (
              <div className="exec-brand-copy flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <b className={`text-sm font-black tracking-tight block ${isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'}`}>
                    نبض فروش
                  </b>
                  <span className="text-[9.5px] font-black px-1.5 py-0.5 rounded-full bg-[#0A84FF]/15 text-[#0A84FF]">
                    COPA
                  </span>
                </div>
                <small className={`text-[11px] truncate block font-medium ${isDark ? 'text-[#94A3B8]' : 'text-[#475569]'}`}>
                  کوپا گستر · {cores[core] || '۱۴۰۵'}
                </small>
              </div>
            )}

            <button
              type="button"
              className={`exec-collapse w-8 h-8 rounded-full border flex items-center justify-center transition-all shrink-0 ${
                isDark
                  ? 'border-white/[0.10] bg-white/[0.05] text-slate-300 hover:text-white hover:bg-white/[0.12]'
                  : 'border-slate-200/70 bg-white/75 text-slate-600 hover:text-slate-900 hover:bg-white'
              }`}
              aria-label={collapsed ? 'باز کردن منو' : 'جمع کردن منو'}
              title={collapsed ? 'باز کردن سایدبار' : 'جمع کردن سایدبار'}
              onClick={() => setCollapsed((v) => !v)}
            >
              {collapsed ? <ChevronLeft size={15} /> : <ChevronRight size={15} />}
            </button>
          </div>

          {/* Quick Page Search Pill (Expanded only) */}
          {!collapsed && (
            <div className="px-0.5 mb-3 shrink-0">
              <div className="relative flex items-center">
                <Search
                  size={14}
                  className={`absolute right-3.5 pointer-events-none transition-colors ${
                    menuQuery ? 'text-[#0A84FF]' : isDark ? 'text-slate-500' : 'text-slate-400'
                  }`}
                />
                <input
                  type="text"
                  value={menuQuery}
                  onChange={(e) => setMenuQuery(e.target.value)}
                  placeholder="جستجوی سریع صفحه..."
                  className={`w-full rounded-full pr-9 pl-8 py-2 text-[11.5px] font-medium outline-none transition-all border ${
                    isDark
                      ? 'bg-white/[0.05] border-white/[0.09] text-[#F8FAFC] placeholder:text-slate-500 focus:bg-white/[0.08] focus:border-[#0A84FF]'
                      : 'bg-white/70 border-slate-200/70 text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:border-[#0A84FF]'
                  }`}
                />
                {menuQuery && (
                  <button
                    type="button"
                    onClick={() => setMenuQuery('')}
                    className={`absolute left-2.5 p-0.5 rounded-full transition-colors ${
                      isDark ? 'text-slate-400 hover:text-white' : 'text-slate-400 hover:text-slate-700'
                    }`}
                    aria-label="پاک کردن جستجو"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 4-Group Navigation Tree */}
          <nav
            className={`exec-nav flex-1 py-1 ${
              collapsed
                ? 'overflow-y-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]'
                : 'overflow-y-auto exec-hover-scrollbar'
            }`}
            aria-label="بخش‌های اصلی سامانه"
          >
            {collapsed ? (
              <div className="space-y-3 py-1">
                {filteredPillars.map((pillar, pi) => (
                  <div
                    key={pillar.id}
                    className={pi > 0 ? `pt-2.5 border-t ${isDark ? 'border-white/[0.07]' : 'border-slate-900/[0.06]'}` : ''}
                  >
                    <div className="space-y-1.5 flex flex-col items-center">
                      {pillar.id === 'sales'
                        ? pillar.subgroups.flatMap((sg) => sg.items).map((item) => renderMenuItem(item, pillar, true))
                        : pillar.items.map((item) => renderMenuItem(item, pillar, true))}
                    </div>
                  </div>
                ))}
                {filteredUtility.items.length > 0 && (
                  <div className={`pt-2.5 border-t ${isDark ? 'border-white/[0.07]' : 'border-slate-900/[0.06]'}`}>
                    <div className="space-y-1.5 flex flex-col items-center">
                      {filteredUtility.items.map((item) => renderMenuItem(item, filteredUtility, true))}
                    </div>
                  </div>
                )}
              </div>
            ) : menuQuery.trim() ? (
              (() => {
                const q = menuQuery.trim().toLowerCase()
                const matches = []
                filteredPillars.forEach((p) => {
                  const items = p.id === 'sales' ? p.subgroups.flatMap((sg) => sg.items) : p.items
                  items.forEach((item) => {
                    if (item.label.toLowerCase().includes(q)) matches.push({ item, pillar: p })
                  })
                })
                filteredUtility.items.forEach((item) => {
                  if (item.label.toLowerCase().includes(q)) matches.push({ item, pillar: filteredUtility })
                })
                if (matches.length === 0) {
                  return (
                    <div className={`py-8 text-center text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                      صفحه‌ای با این عنوان یافت نشد
                    </div>
                  )
                }
                return (
                  <div className="space-y-1 px-0.5">
                    <div className={`px-2 pb-1 text-[10.5px] font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      نتایج جستجو ({fa(matches.length)})
                    </div>
                    {matches.map(({ item, pillar }) => renderMenuItem(item, pillar, false))}
                  </div>
                )
              })()
            ) : (
              <div className="space-y-2 px-0.5">
                {filteredPillars.map((pillar) => {
                  const isOpen = !!openPillars[pillar.id]
                  const PillarIcon = pillar.icon
                  const pStyle = PILLAR_STYLES[pillar.id] || PILLAR_STYLES.sales
                  const hasActiveItem = pillar.id === 'sales'
                    ? pillar.subgroups.some((sg) => sg.items.some((item) => isItemActive(item, page, arg)))
                    : pillar.items.some((item) => isItemActive(item, page, arg))

                  return (
                    <div
                      key={pillar.id}
                      className={`rounded-2xl border transition-all duration-200 ${
                        isOpen || hasActiveItem
                          ? isDark
                            ? 'bg-white/[0.03] border-white/[0.08]'
                            : 'bg-white/45 border-white/75'
                          : 'bg-transparent border-transparent'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setOpenPillars((s) => ({ ...s, [pillar.id]: !isOpen }))}
                        className={`w-full flex items-center justify-between px-2.5 py-2.5 rounded-2xl text-xs font-bold transition-all select-none outline-none ${
                          isDark ? 'text-[#F8FAFC] hover:bg-white/[0.04]' : 'text-[#0F172A] hover:bg-white/60'
                        }`}
                        aria-expanded={isOpen}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: `${pStyle.badgeColor}18`,
                              color: pStyle.badgeColor,
                            }}
                          >
                            <PillarIcon size={14} />
                          </span>
                          <span className="font-extrabold tracking-tight truncate text-[12px]">{pillar.label}</span>
                          {pillar.badge && (
                            <span
                              className="text-[9.5px] px-2 py-0.5 rounded-full font-bold shrink-0"
                              style={{
                                backgroundColor: `${pStyle.badgeColor}18`,
                                color: pStyle.badgeColor,
                              }}
                            >
                              {pillar.badge}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {!isOpen && hasActiveItem && (
                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: pStyle.badgeColor }} />
                          )}
                          <ChevronDown
                            size={14}
                            className={`transition-transform duration-200 text-slate-400 ${isOpen ? 'rotate-180' : ''}`}
                          />
                        </div>
                      </button>

                      <AnimatePresence initial={false}>
                        {isOpen && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2, ease: 'easeOut' }}
                            className="overflow-hidden"
                          >
                            <div className="px-2 pb-2 pt-0.5 space-y-1">
                              {pillar.id === 'sales' ? (
                                <div className="space-y-1.5">
                                  {pillar.subgroups.map((sg) => {
                                    const isSubOpen = !!openSubgroups[sg.id]
                                    const SgIcon = sg.icon || BarChart3
                                    const hasActive = sg.items.some((item) => isItemActive(item, page, arg))

                                    return (
                                      <div key={sg.id} className="rounded-xl transition-all">
                                        <button
                                          type="button"
                                          onClick={() => setOpenSubgroups((prev) => ({ ...prev, [sg.id]: !isSubOpen }))}
                                          className={`w-full flex items-center justify-between px-2 py-1.5 rounded-xl text-xs font-bold transition-all select-none outline-none ${
                                            isSubOpen || hasActive
                                              ? isDark ? 'text-slate-200 bg-white/[0.04]' : 'text-slate-800 bg-white/60'
                                              : isDark ? 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.03]' : 'text-slate-600 hover:text-slate-900 hover:bg-white/40'
                                          }`}
                                          aria-expanded={isSubOpen}
                                        >
                                          <div className="flex items-center gap-2 min-w-0">
                                            <span
                                              className="w-5 h-5 rounded-lg flex items-center justify-center shrink-0"
                                              style={{ backgroundColor: `${pStyle.badgeColor}18`, color: pStyle.badgeColor }}
                                            >
                                              <SgIcon size={12} />
                                            </span>
                                            <span className="font-bold tracking-tight truncate text-[11px]">{sg.label}</span>
                                          </div>
                                          <ChevronDown
                                            size={12}
                                            className={`transition-transform duration-200 text-slate-400 ${isSubOpen ? 'rotate-180' : ''}`}
                                          />
                                        </button>

                                        {isSubOpen && (
                                          <div className="space-y-0.5 mt-1 pr-1">
                                            {sg.items.map((item) => renderMenuItem(item, pillar, false))}
                                          </div>
                                        )}
                                      </div>
                                    )
                                  })}
                                </div>
                              ) : (
                                <div className="space-y-0.5">
                                  {pillar.items.map((item) => renderMenuItem(item, pillar, false))}
                                </div>
                              )}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )
                })}

                {/* Group 4: امکانات و سامانه */}
                {filteredUtility.items.length > 0 && (
                  <div
                    className={`rounded-2xl border transition-all duration-200 ${
                      openPillars.utility || filteredUtility.items.some((item) => isItemActive(item, page, arg))
                        ? isDark ? 'bg-white/[0.03] border-white/[0.08]' : 'bg-white/45 border-white/75'
                        : 'bg-transparent border-transparent'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setOpenPillars((s) => ({ ...s, utility: !openPillars.utility }))}
                      className={`w-full flex items-center justify-between px-2.5 py-2.5 rounded-2xl text-xs font-bold transition-all select-none outline-none ${
                        isDark ? 'text-[#F8FAFC] hover:bg-white/[0.04]' : 'text-[#0F172A] hover:bg-white/60'
                      }`}
                      aria-expanded={openPillars.utility}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0 bg-[#BF5AF2]/15 text-[#BF5AF2]">
                          <Sparkles size={14} />
                        </span>
                        <span className="font-extrabold tracking-tight truncate text-[12px]">{filteredUtility.label}</span>
                      </div>
                      <ChevronDown
                        size={14}
                        className={`transition-transform duration-200 text-slate-400 ${openPillars.utility ? 'rotate-180' : ''}`}
                      />
                    </button>

                    <AnimatePresence initial={false}>
                      {openPillars.utility && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2, ease: 'easeOut' }}
                          className="overflow-hidden"
                        >
                          <div className="px-2 pb-2 pt-0.5 space-y-0.5">
                            {filteredUtility.items.map((item) => renderMenuItem(item, filteredUtility, false))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}
              </div>
            )}
          </nav>

          {/* Sidebar Footer: Profile Dock */}
          <div className={`exec-sidebar-bottom mt-auto pt-3 border-t shrink-0 ${
            isDark ? 'border-white/[0.08]' : 'border-slate-900/[0.06]'
          } ${collapsed ? 'flex flex-col items-center gap-2' : ''}`}>
            {collapsed ? (
              <div className="flex flex-col items-center gap-2 w-full">
                <ThemeToggle compact />
                <button
                  type="button"
                  onClick={() => setPwOpen(true)}
                  className="w-9 h-9 rounded-full bg-[#0A84FF] text-white flex items-center justify-center shadow-[0_4px_14px_rgba(10,132,255,0.35)]"
                  title="تغییر رمز"
                  aria-label="تغییر رمز"
                >
                  <UserRound size={15} />
                </button>
                {onLogout && (
                  <button
                    type="button"
                    className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-[#FF453A] hover:bg-[#FF453A]/10 transition-colors"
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
                className={`flex items-center gap-2 p-2.5 rounded-2xl border transition-all ${
                  isDark
                    ? 'bg-white/[0.04] border-white/[0.08]'
                    : 'bg-white/65 border-white/90'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setPwOpen(true)}
                  title="تغییر رمز"
                  className="w-9 h-9 rounded-full bg-[#0A84FF] text-white flex items-center justify-center shadow-[0_4px_12px_rgba(10,132,255,0.35)] shrink-0"
                >
                  <UserRound size={15} />
                </button>
                <div className="min-w-0 flex-1 px-1">
                  <button
                    type="button"
                    className={`text-right font-bold text-xs truncate block w-full hover:text-[#0A84FF] transition-colors ${
                      isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'
                    }`}
                    onClick={() => setPwOpen(true)}
                    title="تغییر رمز"
                  >
                    <b dir="ltr">{user || 'کاربر'}</b>
                  </button>
                  <span className={`inline-block text-[10px] font-semibold ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}>
                    {isAdmin ? 'مدیر سیستم' : 'حساب کاربری'}
                  </span>
                </div>
                {onLogout && (
                  <button
                    type="button"
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors shrink-0 ${
                      isDark ? 'text-slate-400 hover:text-[#FF453A] hover:bg-[#FF453A]/15' : 'text-slate-500 hover:text-[#FF453A] hover:bg-[#FF453A]/10'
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

      <main className="exec-main min-w-0 flex-1 overflow-x-hidden transition-all duration-300">
        {/* ── Top Floating Glass Header ── */}
        <DynamicIslandHeader
          core={core}
          cores={cores}
          setCore={page === 'admin' ? () => {} : setCore}
          lastDataDate={lastDataDate}
          syncState={syncState}
          syncMessage={syncMessage}
          syncProgress={syncProgress}
          onRefresh={onRefresh}
          canSync={canSync}
          pageTitle={currentPageLabel}
          groupTitle={currentGroupLabel}
          user={user}
          isAdmin={isAdmin}
          onOpenPassword={() => setPwOpen(true)}
        />

        {/* Page Filter Bar for analytical pages */}
        {page !== 'overview' && page !== 'club_b2b' && page !== 'club_visitor' && page !== 'health' && (
          <div className="w-full max-w-[1600px] mx-auto px-1 sm:px-4">
            <OverviewHeader
              title={title}
              subtitle={subtitle}
              branch={dims.branch}
              branches={filters.branch ?? []}
              onBranchChange={(b) => onFilterChange?.('branch', b)}
              month={month}
              setMonth={setMonth}
              months={filters.month ?? []}
              dims={dims}
              filters={filters}
              onFilterChange={onFilterChange}
              onReset={onReset}
              showFilters={showFilters}
              hideMonth={hideMonth}
            />
          </div>
        )}

        {error && <div className="exec-alert err" role="alert">{error}</div>}
        {partial && !error && <div className="exec-alert warn">بخشی از ماه‌ها هنوز بارگذاری نشده است.</div>}
        {syncNotice && (
          <div className={`exec-alert ${syncNotice.includes('ناموفق') ? 'err' : 'ok'}`} role="status" aria-live="polite">
            <span><Sparkles size={16} />{syncNotice}</span>
            <button type="button" onClick={onDismissNotice} aria-label="بستن"><X size={16} /></button>
          </div>
        )}

        <div className="exec-page w-full max-w-[1600px] mx-auto px-1 sm:px-4 pb-24 lg:pb-8">{children}</div>
      </main>

      {/* ── Mobile Floating Glass Dock (< 1024px) ── */}
      <nav
        data-mobile-dock
        className={`flex lg:!hidden fixed bottom-3 inset-x-3 z-40 h-16 rounded-3xl px-2 items-center justify-around select-none backdrop-blur-2xl border transition-colors duration-300 ${
          isDark
            ? 'bg-[#161B26]/85 border-white/[0.10] text-[#F8FAFC] shadow-[0_12px_40px_rgba(0,0,0,0.5)]'
            : 'bg-white/85 border-white text-[#0F172A] shadow-[0_12px_36px_rgba(15,23,42,0.10)]'
        }`}
        aria-label="ناوبری اصلی موبایل"
      >
        {DOCK_TABS.map((tab) => {
          const Icon = tab.icon
          const active = page === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setMobileMenuOpen(false)
                onNavigate(tab.id)
              }}
              className={`flex items-center min-h-[44px] gap-1.5 transition-all duration-200 outline-none ${
                active
                  ? 'active bg-[#0A84FF] text-white rounded-2xl px-3 py-1.5 shadow-[0_4px_14px_rgba(10,132,255,0.35)]'
                  : 'flex-col justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 py-1 px-2'
              }`}
            >
              <Icon size={active ? 16 : 18} />
              <span className={active ? 'text-[10px] font-bold whitespace-nowrap' : 'text-[10px] font-medium whitespace-nowrap mt-0.5'}>
                {tab.label}
              </span>
            </button>
          )
        })}

        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          className={`flex items-center min-h-[44px] gap-1.5 transition-all duration-200 outline-none ${
            isMoreActive
              ? 'active bg-[#0A84FF] text-white rounded-2xl px-3 py-1.5 shadow-[0_4px_14px_rgba(10,132,255,0.35)]'
              : 'flex-col justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 py-1 px-2'
          }`}
          aria-expanded={mobileMenuOpen}
          aria-label="سایر منوها"
        >
          <LayoutGrid size={isMoreActive ? 16 : 18} />
          <span className={isMoreActive ? 'text-[10px] font-bold whitespace-nowrap' : 'text-[10px] font-medium whitespace-nowrap mt-0.5'}>
            منوها
          </span>
        </button>
      </nav>

      {/* ── Mobile Grouped Glass Sheet (< 1024px) ── */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <>
            <motion.div
              key="mobileMenuBackdrop"
              data-mobile-backdrop
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-black/45 backdrop-blur-xs z-50 lg:!hidden"
              aria-hidden="true"
            />

            <motion.div
              key="mobileMenuSheet"
              data-mobile-sheet
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              className={`fixed bottom-0 inset-x-0 z-50 rounded-t-[32px] max-h-[85vh] overflow-y-auto p-5 pb-8 lg:!hidden flex flex-col gap-4 text-right glass-elevated`}
              role="dialog"
              aria-modal="true"
              aria-label="منوی بخش‌ها"
            >
              <div className="w-10 h-1.5 bg-slate-400/40 rounded-full mx-auto mb-1 shrink-0" />

              <div className={`flex items-center justify-between pb-2 border-b shrink-0 ${
                isDark ? 'border-white/10' : 'border-slate-200/70'
              }`}>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#0A84FF]" />
                  <h3 className="text-sm font-bold">منوی بخش‌های سامانه</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                    isDark ? 'bg-white/10 text-slate-300' : 'bg-slate-900/5 text-slate-600'
                  }`}
                  aria-label="بستن"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="space-y-4 flex-1">
                {filteredPillars.map((pillar) => {
                  const PillarIcon = pillar.icon
                  const pStyle = PILLAR_STYLES[pillar.id] || PILLAR_STYLES.sales
                  const items = pillar.id === 'sales' ? pillar.subgroups.flatMap((sg) => sg.items) : pillar.items

                  return (
                    <div key={pillar.id} className="space-y-1.5">
                      <div className="flex items-center justify-between px-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-5 h-5 rounded-md flex items-center justify-center"
                            style={{ backgroundColor: `${pStyle.badgeColor}20`, color: pStyle.badgeColor }}
                          >
                            <PillarIcon size={12} />
                          </span>
                          <span className="text-[11px] font-bold block">{pillar.label}</span>
                        </div>
                        {pillar.badge && (
                          <span
                            className="text-[10px] px-2 py-0.5 rounded-full font-semibold"
                            style={{ backgroundColor: `${pStyle.badgeColor}18`, color: pStyle.badgeColor }}
                          >
                            {pillar.badge}
                          </span>
                        )}
                      </div>
                      <div className={`rounded-2xl p-1.5 grid grid-cols-2 gap-1.5 border ${
                        isDark ? 'bg-white/[0.03] border-white/[0.08]' : 'bg-white/60 border-white'
                      }`}>
                        {items.map((item) => {
                          const active = isItemActive(item, page, arg)
                          const Icon = item.icon
                          return (
                            <button
                              key={`${item.id}-${item.arg || ''}`}
                              type="button"
                              onClick={() => {
                                if (item.arg) {
                                  onNavigate(item.id, item.arg === 'dashboard' ? '' : item.arg)
                                } else {
                                  onNavigate(item.id)
                                }
                                setMobileMenuOpen(false)
                              }}
                              className={`flex items-center gap-2 p-2 rounded-xl text-xs transition-all text-right border ${
                                active
                                  ? (isDark ? pStyle.pillDark : pStyle.pillLight)
                                  : (isDark ? 'border-transparent text-slate-300 hover:bg-white/10' : 'border-transparent text-slate-700 hover:bg-white/80')
                              }`}
                            >
                              <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                active ? (isDark ? pStyle.iconDark : pStyle.iconLight) : (isDark ? 'bg-white/5 text-slate-400' : 'bg-slate-900/5 text-slate-500')
                              }`}>
                                <Icon size={14} />
                              </div>
                              <span className="truncate flex-1 font-medium text-[11.5px]">{item.label}</span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}

                {filteredUtility.items.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold text-slate-400 px-2 block">{filteredUtility.label}</span>
                    <div className={`rounded-2xl p-1.5 grid grid-cols-2 gap-1.5 border ${
                      isDark ? 'bg-white/[0.03] border-white/[0.08]' : 'bg-white/60 border-white'
                    }`}>
                      {filteredUtility.items.map((item) => {
                        const active = isItemActive(item, page, arg)
                        const Icon = item.icon
                        const pStyle = PILLAR_STYLES.utility
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              onNavigate(item.id)
                              setMobileMenuOpen(false)
                            }}
                            className={`flex items-center gap-2 p-2 rounded-xl text-xs transition-all text-right border ${
                              active
                                ? (isDark ? pStyle.pillDark : pStyle.pillLight)
                                : (isDark ? 'border-transparent text-slate-300 hover:bg-white/10' : 'border-transparent text-slate-700 hover:bg-white/80')
                            }`}
                          >
                            <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                              active ? (isDark ? pStyle.iconDark : pStyle.iconLight) : (isDark ? 'bg-white/5 text-slate-400' : 'bg-slate-900/5 text-slate-500')
                            }`}>
                              <Icon size={14} />
                            </div>
                            <span className="truncate flex-1 font-medium text-[11.5px]">{item.label}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className={`mt-2 pt-3 border-t flex items-center justify-between p-3 rounded-2xl shrink-0 ${
                isDark ? 'border-white/10 bg-white/5' : 'border-slate-200/70 bg-white/60'
              }`}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-full bg-[#0A84FF] text-white flex items-center justify-center shrink-0">
                    <UserRound size={16} />
                  </span>
                  <div className="min-w-0">
                    <button
                      type="button"
                      className="text-right font-bold text-xs truncate block hover:text-[#0A84FF]"
                      onClick={() => {
                        setPwOpen(true)
                        setMobileMenuOpen(false)
                      }}
                    >
                      <span dir="ltr">{user || 'کاربر'}</span>
                    </button>
                    <small className="text-[10px] text-slate-400 block">حساب کاربری</small>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <ThemeToggle />
                  {onLogout && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false)
                        onLogout()
                      }}
                      className="flex items-center gap-1.5 text-xs font-semibold text-[#FF453A] bg-[#FF453A]/10 px-3 py-1.5 rounded-full"
                    >
                      <LogOut size={14} />
                      <span>خروج</span>
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {pwOpen && <PasswordDialog onClose={() => setPwOpen(false)} />}
    </div>
  )
}

export default function ExecutiveDashboard({
  p,
  cal,
  month,
  setMonth,
  dims = {},
  onFilterChange,
  filters = {},
  onReset,
  onOpenReturns,
  onOpenTickets,
  onNavigate,
}) {
  return (
    <SalesOverview
      p={p}
      cal={cal}
      month={month}
      setMonth={setMonth}
      dims={dims}
      onFilterChange={onFilterChange}
      filters={filters}
      onReset={onReset}
      onOpenReturns={onOpenReturns}
      onOpenTickets={onOpenTickets}
      onNavigate={onNavigate}
    />
  )
}
