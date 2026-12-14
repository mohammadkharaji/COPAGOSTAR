import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  ArrowDownLeft,
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Crown,
  FileText,
  Medal,
  Store,
  Filter,
  HeartPulse,
  LayoutDashboard,
  LayoutGrid,
  ListOrdered,
  LogOut,
  MapPin,
  Menu,
  PackageSearch,
  Percent,
  Pin,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
  PackageX,
  ShieldCheck,
  Smartphone,
  Target,
  TrendingDown,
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
import { postJson, useApi } from './api'
import { billions1, dayLabel, fa, fa2, faDigits, monthLabel, monthName } from './format'
import { Table } from './ui'
import { motion, AnimatePresence, animate, useDragControls, useMotionValue, useTransform } from './lib/motionShim'
import OverviewHeader from './overview/OverviewHeader'
import { useAppearance } from './AppearanceContext'
import AppearanceSwitcher from './AppearanceSwitcher'
import DynamicIslandHeader from './DynamicIslandHeader'
import AdminLoginAlerts from './admin/AdminLoginAlerts'

const SalesOverview = lazy(() => import('./overview/SalesOverview'))

export const NAV = [
  ['overview', 'نمای کلی', LayoutDashboard], ['trend', 'روند روزانه', Activity], ['monthly', 'روند ماهانه', BarChart3],
  ['growth', 'آنالیز رشد و افت', Percent], ['target', 'تارگت', Target],
  ['branch', 'شعب و مناطق', MapPin], ['product', 'کالا و برند', ShoppingBag], ['business_managers', 'گزارش مدیران بیزینس', Briefcase], ['profile', 'تحلیل شعبه و برند', Building2],
  ['pareto', 'تحلیل پارتو', TrendingUp], ['customer_status', 'وضعیت مشتریان دیتابیس', UserCheck], ['customer_metrics', 'آنالیز شاخصهای خرید مشتریان', Users], ['vip_customers', 'مشتریان VIP', Crown], ['inactive', 'مشتریان غیرفعال', UserX], ['potential', 'مشتریان بالقوه', UserPlus], ['returns', 'برگشتی حواله', Undo2],
  ['quantity', 'تحلیل تعداد کالا', PackageSearch],
  ['inventory', 'موجودی انبارها', PackageSearch],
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
  { id: 'products_ws', alias: 'products', label: 'کالا، برند و حجم', tabs: ['product', 'business_managers', 'quantity', 'inventory', 'pareto'] },
  { id: 'customers_ws', alias: 'customers', label: 'مرکز مشتریان و رشد', tabs: ['customer_status', 'customer_metrics', 'inactive', 'potential', 'vip_customers', 'customer'] },
  { id: 'returns_ws', label: 'عملیات توزیع و مرجوعی', tabs: ['returns'] },
  { id: 'clubs_ws', alias: 'clubs', label: 'باشگاه مشتریان و فروش', tabs: ['club_b2b', 'club_visitor'] },
  { id: 'system_ws', alias: 'system', label: 'امکانات و سامانه', tabs: ['knowledge_base', 'tickets', 'chat', 'admin', 'health'] },
]

export const SIDEBAR_WORKSPACES = [
  { id: 'overview', label: 'نمای کلی', icon: LayoutDashboard, tabs: ['overview'] },
  { id: 'sales_ws', label: 'روند و رشد فروش', icon: TrendingUp, tabs: ['trend', 'monthly', 'growth', 'invoice'] },
  { id: 'target_ws', label: 'بودجه و تارگت', icon: Target, tabs: ['target'] },
  { id: 'org_ws', label: 'شعب و کادر فروش', icon: MapPin, tabs: ['branch', 'profile', 'supervisor', 'visitor'] },
  { id: 'products_ws', label: 'کالا و سبد فروش', icon: ShoppingBag, tabs: ['product', 'business_managers', 'quantity', 'pareto'] },
  { id: 'customers_ws', label: 'مرکز مشتریان', icon: Users, tabs: ['customer_status', 'customer_metrics', 'vip_customers', 'inactive', 'potential', 'customer'] },
  { id: 'inventory_ws', label: 'موجودی انبارها', icon: PackageSearch, tabs: ['inventory'] },
  { id: 'returns_ws', label: 'برگشتی حواله', icon: Undo2, tabs: ['returns'] },
]

const TAB_SHORT_LABEL = {
  trend: 'روند روزانه',
  monthly: 'روند ماهانه',
  growth: 'رشد و افت',
  invoice: 'تحلیل فاکتور',
  branch: 'شعب و مناطق',
  profile: 'شعبه و برند',
  supervisor: 'پروفایل سرپرست',
  visitor: 'پروفایل ویزیتور',
  product: 'کالا و برند',
  business_managers: 'مدیران بیزینس',
  quantity: 'تعداد کالا',
  pareto: 'تحلیل پارتو',
  customer_status: 'وضعیت دیتابیس',
  customer_metrics: 'شاخص‌های خرید',
  vip_customers: 'مشتریان VIP',
  inactive: 'غیرفعال',
  potential: 'بالقوه',
  customer: 'پروفایل مشتری',
}

const NAV_MAP = Object.fromEntries(NAV.map(([id, label, icon]) => [id, { id, label, icon }]))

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
  } else if (!hasOv && can('business_managers')) {
    candidates = [
      { id: 'business_managers', label: 'گزارش من', icon: Briefcase },
      { id: 'knowledge_base', label: 'راهنما', icon: BookOpen },
      { id: 'tickets', label: 'تیکت‌ها', icon: MessageSquare },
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

/* ---------------- 3-Pillar Modular Definitions ---------------- */
export const MODULAR_PILLARS = [
  {
    id: 'sales',
    label: 'آنالیز و فروش',
    badge: 'تحلیلی',
    accentColor: '#10B981',
    activeClass: 'active-sales',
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
        ],
      },
      {
        id: 'branches_products',
        label: 'شعب، کالا و پارتو',
        icon: Building2,
        items: [
          { id: 'branch', label: 'شعب و مناطق', icon: MapPin },
          { id: 'product', label: 'کالا و برند', icon: ShoppingBag },
          { id: 'business_managers', label: 'گزارش مدیران بیزینس', icon: Briefcase },
          { id: 'profile', label: 'تحلیل شعبه و برند', icon: Building2 },
          { id: 'pareto', label: 'تحلیل پارتو', icon: TrendingUp },
          { id: 'returns', label: 'برگشتی حواله', icon: Undo2 },
          { id: 'quantity', label: 'تحلیل تعداد کالا', icon: PackageSearch },
          { id: 'inventory', label: 'موجودی انبارها', icon: PackageSearch },
        ],
      },
      {
        id: 'customers_invoices',
        label: 'مشتریان و فاکتورها',
        icon: Users,
        items: [
          { id: 'customer_status', label: 'وضعیت مشتریان دیتابیس', icon: UserCheck },
          { id: 'customer_metrics', label: 'آنالیز شاخصهای خرید مشتریان', icon: Users },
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
    id: 'club',
    label: 'Club',
    badge: 'باشگاه‌ها',
    accentColor: '#F59E0B',
    activeClass: 'active-club',
    icon: Store,
    items: [
      { id: 'club_b2b', arg: 'dashboard', label: 'Customer Club', icon: Store },
      { id: 'club_visitor', arg: 'dashboard', label: 'Sales Power Club', icon: Medal },
    ],
  },
]

export const UTILITY_PILLAR = {
  id: 'utility',
  label: 'امکانات و سامانه',
  accentColor: '#06B6D4',
  activeClass: 'active-utility',
  icon: Sparkles,
  items: [
    { id: 'widget', label: 'ویجت و نصب روی گوشی', icon: Smartphone },
    { id: 'knowledge_base', label: 'پایگاه دانش', icon: BookOpen },
    { id: 'chat', label: 'دستیار هوشمند', icon: Sparkles },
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

/* ---------- پوستهٔ مشترک همهٔ صفحه‌ها ---------- */
export function ExecShell({
  page, arg = '', onNavigate, core, cores, setCore, title, subtitle, month, setMonth, filters = {}, dims = {}, onFilterChange, onReset,
  showFilters = true, hideMonth = false, error, partial, lastDataDate, syncState = 'never', syncNotice, syncMessage = '', syncProgress = 0, onDismissNotice, onRefresh, onLogout, user, allowedPages = null, isAdmin = false, scopeMode = 'all', canSync = false, children,
}) {
  const { mode, isDark, isSolid, isLight } = useAppearance()
  const [pwOpen, setPwOpen] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [advanced, setAdvanced] = useState(false)
  const sheetY = useMotionValue(0)
  const overlayOpacity = useTransform(sheetY, [0, 320], [1, 0])
  const sheetDragControls = useDragControls()

  useEffect(() => {
    if (!mobileMenuOpen) return
    sheetY.set(0)
    const onKey = (e) => {
      if (e.key === 'Escape') setMobileMenuOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [mobileMenuOpen, sheetY])

  const running = syncState === 'running'
  const hasFilters = Boolean(month) || Object.keys(dims).length > 0

  // Filter pillars by user permissions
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
      if (pillar.id === 'club') {
        const items = pillar.items.filter((item) => !allowedPages || allowedPages.includes(item.id))
        return items.length > 0 ? { ...pillar, items } : null
      }
      return pillar
    }).filter(Boolean)
  }, [allowedPages])

  const filteredUtility = useMemo(() => {
    const items = UTILITY_PILLAR.items.filter((item) => {
      if (item.adminOnly) return isAdmin
      // The widget is paused (see WIDGET_ENABLED in backend/app/widget.py): hidden until it is reworked.
      if (item.id === 'widget') return false
      return !allowedPages || allowedPages.includes(item.id)
    })
    return { ...UTILITY_PILLAR, items }
  }, [allowedPages, isAdmin])

  // Accordion state for the pillars + utility section
  const [openPillars, setOpenPillars] = useState(() => ({
    sales: true,
    club: page === 'club_b2b' || page === 'club_visitor',
    utility: ['widget', 'knowledge_base', 'chat', 'tickets', 'admin', 'health'].includes(page),
  }))

  // Accordion state for the 3 independent subgroups under 'sales'
  const [openSubgroups, setOpenSubgroups] = useState(() => ({
    sales_perf: !page || ['overview', 'trend', 'monthly', 'growth', 'target'].includes(page),
    branches_products: ['branch', 'product', 'business_managers', 'profile', 'pareto', 'returns', 'quantity', 'inventory'].includes(page),
    customers_invoices: ['customer_status', 'customer_metrics', 'vip_customers', 'inactive', 'potential', 'invoice', 'customer', 'visitor', 'supervisor'].includes(page),
  }))

  // Auto-expand pillar and the specific subgroup that contains the active page
  const [menuQuery, setMenuQuery] = useState('')

  // Compact 2-level workspace items for the 'sales' pillar (reduces 22 items -> max 8)
  const resolvedWorkspaces = useMemo(() => {
    const can = (id) => (!allowedPages ? true : allowedPages.includes(id))
    return SIDEBAR_WORKSPACES.map((ws) => {
      const tabs = ws.tabs.filter(can)
      if (tabs.length === 0) return null
      if (tabs.length === 1) {
        const single = NAV_MAP[tabs[0]]
        return {
          id: tabs[0],
          wsId: ws.id,
          label: single?.label || ws.label,
          icon: single?.icon || ws.icon,
          tabs,
          targetPage: tabs[0],
        }
      }
      return {
        id: ws.id,
        wsId: ws.id,
        label: ws.label,
        icon: ws.icon,
        tabs,
        targetPage: tabs[0],
      }
    }).filter(Boolean)
  }, [allowedPages])

  const activeWorkspace = useMemo(
    () => resolvedWorkspaces.find((ws) => ws.tabs.includes(page)) || null,
    [resolvedWorkspaces, page],
  )

  // User-pinned favorite shortcuts (stored per user in localStorage, max 5)
  const pinStorageKey = `sr_pinned_nav_v1_${user || 'default'}`
  const [pinnedIds, setPinnedIds] = useState(() => {
    try {
      const raw = localStorage.getItem(pinStorageKey)
      const parsed = raw ? JSON.parse(raw) : []
      return Array.isArray(parsed) ? parsed.slice(0, 5) : []
    } catch {
      return []
    }
  })

  useEffect(() => {
    try {
      const raw = localStorage.getItem(pinStorageKey)
      const parsed = raw ? JSON.parse(raw) : []
      setPinnedIds(Array.isArray(parsed) ? parsed.slice(0, 5) : [])
    } catch {
      setPinnedIds([])
    }
  }, [pinStorageKey])

  const togglePin = (entryId) => {
    setPinnedIds((prev) => {
      const next = prev.includes(entryId)
        ? prev.filter((id) => id !== entryId)
        : [entryId, ...prev].slice(0, 5)
      try {
        localStorage.setItem(pinStorageKey, JSON.stringify(next))
      } catch {
        // Ignore storage quota or private-mode errors
      }
      return next
    })
  }

  const pinnedEntries = useMemo(() => {
    const salesPillar = filteredPillars.find((p) => p.id === 'sales')
    const clubPillar = filteredPillars.find((p) => p.id === 'club')
    const catalog = new Map()
    if (salesPillar) {
      resolvedWorkspaces.forEach((ws) => catalog.set(ws.id, { item: ws, pillar: salesPillar, isWorkspace: true }))
    }
    if (clubPillar) {
      clubPillar.items.forEach((item) => catalog.set(item.id, { item, pillar: clubPillar, isWorkspace: false }))
    }
    filteredUtility.items.forEach((item) => catalog.set(item.id, { item, pillar: filteredUtility, isWorkspace: false }))
    return pinnedIds.map((id) => catalog.get(id)).filter(Boolean)
  }, [pinnedIds, resolvedWorkspaces, filteredPillars, filteredUtility])

  useEffect(() => {
    if (['overview', 'trend', 'monthly', 'growth', 'target'].includes(page) || !page) {
      setOpenPillars((s) => ({ ...s, sales: true }))
      setOpenSubgroups((s) => ({ ...s, sales_perf: true }))
    } else if (['branch', 'product', 'business_managers', 'profile', 'pareto', 'returns', 'quantity', 'inventory'].includes(page)) {
      setOpenPillars((s) => ({ ...s, sales: true }))
      setOpenSubgroups((s) => ({ ...s, branches_products: true }))
    } else if (['customer_status', 'customer_metrics', 'vip_customers', 'inactive', 'potential', 'invoice', 'customer', 'visitor', 'supervisor'].includes(page)) {
      setOpenPillars((s) => ({ ...s, sales: true }))
      setOpenSubgroups((s) => ({ ...s, customers_invoices: true }))
    } else if (page === 'club_b2b' || page === 'club_visitor') {
      setOpenPillars((s) => ({ ...s, club: true }))
    } else if (['widget', 'knowledge_base', 'chat', 'tickets', 'admin', 'health'].includes(page)) {
      setOpenPillars((s) => ({ ...s, utility: true }))
    }
  }, [page, arg])

  const currentPageLabel = useMemo(() => {
    if (page === 'admin') return 'مدیریت کاربران'
    if (page === 'widget') return 'ویجت و نصب روی گوشی'
    const found = NAV.find(([id]) => id === page)
    return found ? found[1] : (title || 'صفحه اصلی')
  }, [page, title])

  const DOCK_TABS = useMemo(() => getDockTabs(allowedPages ?? [], isAdmin, scopeMode), [allowedPages, isAdmin, scopeMode])
  const isMoreActive = mobileMenuOpen || !DOCK_TABS.some((t) => t.id === page)

  // Color & active token themes per pillar (soft tint + clean side indicator, no neon glow)
  const PILLAR_THEMES = {
    sales: {
      activeClassDark: 'bg-emerald-500/12 border-emerald-500/20 text-emerald-300 font-bold',
      activeClassLight: 'bg-emerald-50/90 border-emerald-200/80 text-emerald-950 font-bold',
      indicator: 'bg-emerald-500',
      iconActiveDark: 'bg-emerald-500/20 text-emerald-300',
      iconActiveLight: 'bg-emerald-100 text-emerald-800',
    },
    club: {
      activeClassDark: 'bg-amber-500/12 border-amber-500/20 text-amber-300 font-bold',
      activeClassLight: 'bg-amber-50/90 border-amber-200/80 text-amber-950 font-bold',
      indicator: 'bg-amber-500',
      iconActiveDark: 'bg-amber-500/20 text-amber-300',
      iconActiveLight: 'bg-amber-100 text-amber-800',
    },
    utility: {
      activeClassDark: 'bg-cyan-500/12 border-cyan-500/20 text-cyan-300 font-bold',
      activeClassLight: 'bg-cyan-50/90 border-cyan-200/80 text-cyan-950 font-bold',
      indicator: 'bg-cyan-500',
      iconActiveDark: 'bg-cyan-500/20 text-cyan-300',
      iconActiveLight: 'bg-cyan-100 text-cyan-800',
    },
  }

  // Render individual navigation menu item (single page or consolidated workspace)
  const renderMenuItem = (item, pillar, isCollapsed, { allowPin = true, keyPrefix = '' } = {}) => {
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

    if (isCollapsed) {
      return (
        <button
          type="button"
          key={`${keyPrefix}${item.id}-${item.arg || ''}`}
          className={`sr-pressable relative w-11 h-11 mx-auto rounded-xl flex items-center justify-center select-none border outline-none ${
            active
              ? (isDark ? theme.activeClassDark : theme.activeClassLight)
              : (isDark
                  ? 'border-transparent text-slate-400 hover:text-slate-100 hover:bg-white/[0.05]'
                  : 'border-transparent text-slate-500 hover:text-slate-900 hover:bg-slate-100')
          }`}
          onClick={handleClick}
          title={item.label}
          aria-label={item.label}
          aria-current={active ? 'page' : undefined}
        >
          {active && (
            <span className={`absolute start-0 top-2 bottom-2 w-1 rounded-e-full ${theme.indicator}`} />
          )}
          <Icon size={17} />
        </button>
      )
    }

    return (
      <div
        key={`${keyPrefix}${item.id}-${item.arg || ''}`}
        className="group relative flex items-center"
      >
        <button
          type="button"
          className={`sr-pressable relative flex items-center gap-2.5 w-full min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs text-right select-none border outline-none ${
            allowPin ? 'exec-nav-item-pinnable pe-9' : ''
          } ${
            active
              ? (isDark ? theme.activeClassDark : theme.activeClassLight)
              : (isDark
                  ? 'border-transparent text-slate-400 hover:text-slate-100 hover:bg-white/[0.04] font-medium'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium')
          }`}
          onClick={handleClick}
          title={item.label}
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
                    ? 'bg-white/[0.03] text-slate-400 group-hover:bg-white/[0.06] group-hover:text-slate-200'
                    : 'bg-slate-100 text-slate-500 group-hover:bg-slate-200/80 group-hover:text-slate-800')
            }`}
            aria-hidden="true"
          >
            <Icon size={14} />
          </div>
          <span className="truncate flex-1 text-[12px] font-sans">
            {item.label}
          </span>
          {tabCount > 0 && (
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded-md font-bold tabular-nums shrink-0 ${
                active
                  ? (isDark ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-200/70 text-emerald-900')
                  : (isDark ? 'bg-white/[0.06] text-slate-400' : 'bg-slate-200/70 text-slate-500')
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
            className={`exec-nav-pin absolute end-1.5 top-1/2 -translate-y-1/2 w-6 h-6 p-0 rounded-lg flex items-center justify-center shrink-0 transition-opacity outline-none ${
              isPinned
                ? (isDark ? 'opacity-100 text-amber-400 hover:bg-amber-500/15' : 'opacity-100 text-amber-500 hover:bg-amber-500/15')
                : `opacity-0 group-hover:opacity-100 focus:opacity-100 ${
                    isDark ? 'text-slate-500 hover:text-slate-200 hover:bg-white/10' : 'text-slate-400 hover:text-slate-700 hover:bg-slate-200/70'
                  }`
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
      className={`exec-root ${collapsed ? 'exec-collapsed' : ''} transition-colors duration-300 min-h-dvh`}
      style={{
        backgroundColor: 'var(--sr-bg-canvas)',
        color: 'var(--sr-text-primary)',
      }}
      dir="rtl"
    >
      {/* ── 1. Minimalist iOS Frosted Top Bar (Mobile / Tablet < 1024px) ── */}
      <header
        data-mobile-topbar
        className={`sr-safe-top flex lg:!hidden sticky top-0 z-40 min-h-14 px-4 items-center justify-between w-full shrink-0 select-none transition-colors duration-200 ${
          isSolid
            ? isDark
              ? 'bg-[#14171D] border-b border-white/10 text-[#F5F5F7]'
              : 'bg-white border-b border-slate-200 text-[#1D1D1F]'
            : 'sr-liquid-glass !border-x-0 !border-t-0 rounded-none'
        }`}
      >
        {/* Right side (RTL): squircle logo + title + active page badge */}
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-sm border border-slate-200/80">
            <img src="/logo.jpg" alt="لوگوی کوپا گستر" className="w-full h-full object-cover" />
          </span>
          <b className={`text-sm font-bold tracking-tight shrink-0 ${isDark ? 'text-[#F5F5F7]' : 'text-[#1D1D1F]'}`}>
            نبض فروش
          </b>
          <span className={`text-xs font-semibold border px-2.5 py-0.5 rounded-full truncate max-w-[130px] ${
            isDark ? 'text-emerald-400 bg-emerald-500/15 border-emerald-500/25' : 'text-emerald-800 bg-emerald-50 border-emerald-200'
          }`}>
            {currentPageLabel}
          </span>
        </div>

        {/* Left side (RTL): sleek glass trigger button */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className={`border rounded-full min-w-[44px] min-h-[44px] p-2.5 transition-colors shrink-0 flex items-center justify-center shadow-xs ${
            isDark
              ? 'bg-white/10 hover:bg-white/15 text-[#F5F5F7] border-white/10'
              : 'bg-black/[0.04] hover:bg-black/[0.08] text-[#1D1D1F] border-black/[0.06]'
          }`}
          aria-label="باز کردن منو"
          title="منوها"
        >
          <Menu size={18} />
        </button>
      </header>

      {/* ── 2. Modular 3-Pillar Floating Sidebar (Desktop RTL: lg:my-3 lg:me-3 lg:rounded-3xl) ── */}
      <div
        data-sidebar-placeholder
        className={`hidden lg:block shrink-0 transition-[width] duration-300 ease-[var(--ease-out)] ${
          collapsed ? 'w-20 me-3' : 'w-72 me-3'
        }`}
      >
        <aside
          data-desktop-sidebar
          className={`exec-sidebar hidden lg:flex flex-col fixed top-3 start-3 h-[calc(100dvh-24px)] rounded-3xl select-none transition-[width,background-color,border-color] duration-300 ease-[var(--ease-out)] z-30 ${
            isSolid
              ? isDark
                ? 'bg-[#14171D] border border-white/10 text-slate-100 shadow-[0_12px_40px_rgba(0,0,0,0.45)]'
                : 'bg-white border border-slate-200 text-slate-900 shadow-[0_8px_30px_rgba(0,0,0,0.06)]'
              : 'sr-liquid-glass'
          } ${
            collapsed
              ? 'w-20 min-w-20 max-w-20 overflow-hidden overflow-y-hidden [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]'
              : 'w-72 min-w-72 max-w-72 overflow-hidden px-2.5'
          }`}
        >
        {/* Top Emerald-Gold Hairline Glow */}
        <div className="absolute top-0 inset-x-4 h-[2px] rounded-full bg-gradient-to-l from-emerald-500/0 via-emerald-400/75 to-amber-400/60 pointer-events-none z-20" />

        {/* Brand Header */}
        <div className={`exec-brand flex items-center gap-2.5 px-2.5 py-3.5 border-b mb-2.5 shrink-0 ${
          isDark ? 'border-white/[0.07]' : 'border-slate-200/80'
        }`}>
          <div className="relative shrink-0">
            <span className={`w-10 h-10 rounded-2xl flex items-center justify-center overflow-hidden border transition-colors ${
              isDark
                ? 'bg-[#0F1512] border-white/10'
                : 'bg-white border-slate-200/90 shadow-xs'
            }`}>
              <img src="/logo.jpg" alt="لوگوی کوپا گستر" className="w-full h-full object-cover" />
            </span>
          </div>
          {!collapsed && (
            <div className="exec-brand-copy flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <b className={`text-sm font-black block ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  نبض فروش
                </b>
              </div>
              <small className={`text-xs truncate block font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {cores[core] || 'کوپا گستر · سال ۱۴۰۵'}
              </small>
            </div>
          )}
          <button
            type="button"
            className={`sr-pressable exec-collapse w-8 h-8 rounded-xl border flex items-center justify-center outline-none shrink-0 ${
              isDark
                ? 'border-white/[0.07] bg-white/[0.03] text-slate-400 hover:text-white hover:bg-white/[0.08] hover:border-white/[0.14]'
                : 'border-slate-200/80 bg-slate-50 text-slate-500 hover:text-slate-900 hover:bg-slate-100'
            }`}
            aria-label={collapsed ? 'باز کردن منو' : 'جمع کردن منو'}
            onClick={() => setCollapsed((v) => !v)}
          >
            {collapsed ? <ChevronLeft size={15} /> : <ChevronRight size={15} />}
          </button>
        </div>

        {/* Quick Search Filter (Expanded only) */}
        {!collapsed && (
          <div className="px-1 mb-2.5 shrink-0">
            <div className="relative flex items-center">
              <Search
                size={14}
                className={`absolute start-3 pointer-events-none transition-colors ${
                  menuQuery
                    ? 'text-emerald-400'
                    : isDark
                    ? 'text-slate-500'
                    : 'text-slate-400'
                }`}
              />
              <input
                type="text"
                value={menuQuery}
                onChange={(e) => setMenuQuery(e.target.value)}
                placeholder="جستجوی سریع صفحه..."
                className={`w-full rounded-xl ps-8 pe-7 py-1.5 text-xs font-medium outline-none transition-colors border ${
                  isDark
                    ? 'bg-white/[0.035] border-white/[0.07] text-slate-100 placeholder:text-slate-500 focus:bg-white/[0.06] focus:border-emerald-500/50'
                    : 'bg-slate-100/70 border-slate-200/80 text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-emerald-500/60'
                }`}
              />
              {menuQuery && (
                <button
                  type="button"
                  onClick={() => setMenuQuery('')}
                  className={`absolute end-2 p-0.5 rounded-md transition-colors ${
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

        {/* 3 Modular Macro-Sections (Pillars) */}
        <nav
          className={`exec-nav flex-1 py-1 ${
            collapsed
              ? 'overflow-hidden overflow-y-hidden [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]'
              : 'overflow-y-auto [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-white/10'
          }`}
          aria-label="بخش‌های اصلی سامانه"
        >
          {collapsed ? (
            /* Collapsed view: compact icon pills grouped by pillar */
            <div className="space-y-3 py-1">
              {filteredPillars.map((pillar, pi) => (
                <div
                  key={pillar.id}
                  className={
                    pi > 0
                      ? `pt-2.5 border-t ${isDark ? 'border-white/[0.06]' : 'border-slate-200/80'}`
                      : ''
                  }
                >
                  <div className="space-y-1.5 flex flex-col items-center">
                    {pillar.id === 'sales'
                      ? resolvedWorkspaces.map((ws) => renderMenuItem(ws, pillar, true))
                      : pillar.items.map((item) => renderMenuItem(item, pillar, true))}
                  </div>
                </div>
              ))}
              {filteredUtility.items.length > 0 && (
                <div className={`pt-2.5 border-t ${isDark ? 'border-white/[0.06]' : 'border-slate-200/80'}`}>
                  <div className="space-y-1.5 flex flex-col items-center">
                    {filteredUtility.items.map((item) => renderMenuItem(item, filteredUtility, true))}
                  </div>
                </div>
              )}
            </div>
          ) : menuQuery.trim() ? (
            /* Instant Search Results View */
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
                  <div className={`py-8 text-center text-xs ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                    صفحه‌ای با این عنوان یافت نشد
                  </div>
                )
              }
              return (
                <div className="space-y-1 px-0.5">
                  <div className={`px-2 pb-1 text-xs font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    نتایج جستجو ({fa(matches.length)})
                  </div>
                  {matches.map(({ item, pillar }) => renderMenuItem(item, pillar, false, { allowPin: false, keyPrefix: 'search-' }))}
                </div>
              )
            })()
          ) : (
            /* Expanded view: Clean 2-level workspace navigation + optional pinned shortcuts */
            <div className="space-y-2 px-0.5">
              {pinnedEntries.length > 0 && (
                <div
                  data-pinned-section
                  className={`rounded-2xl border px-2 py-2 space-y-0.5 ${
                    isDark
                      ? 'bg-amber-500/[0.04] border-amber-500/15'
                      : 'bg-amber-50/70 border-amber-200/70'
                  }`}
                >
                  <div className="flex items-center gap-1.5 px-1.5 pb-1">
                    <Pin size={11} className="text-amber-400 fill-current" />
                    <span className={`text-[11px] font-bold ${isDark ? 'text-amber-300/90' : 'text-amber-800'}`}>
                      پین‌شده‌ها
                    </span>
                  </div>
                  {pinnedEntries.map(({ item, pillar }) =>
                    renderMenuItem(item, pillar, false, { allowPin: true, keyPrefix: 'pin-' }),
                  )}
                </div>
              )}

              {filteredPillars.map((pillar) => {
                const isOpen = !!openPillars[pillar.id]
                const PillarIcon = pillar.icon
                const hasActiveItem = pillar.id === 'sales'
                  ? resolvedWorkspaces.some((ws) => ws.tabs.includes(page))
                  : pillar.items.some((item) => isItemActive(item, page, arg))

                return (
                  <div
                    key={pillar.id}
                    className={`rounded-2xl border transition-colors duration-200 ${
                      isOpen || hasActiveItem
                        ? isDark
                          ? 'bg-white/[0.025] border-white/[0.07]'
                          : 'bg-slate-50/80 border-slate-200/80'
                        : 'bg-transparent border-transparent'
                    }`}
                  >
                    {/* Pillar Accordion Header */}
                    <button
                      type="button"
                      onClick={() => setOpenPillars((s) => ({ ...s, [pillar.id]: !isOpen }))}
                      className={`w-full flex items-center justify-between px-2.5 py-2.5 rounded-2xl text-xs font-bold transition-colors select-none outline-none focus:outline-none ${
                        isDark
                          ? 'text-slate-100 hover:bg-white/[0.04]'
                          : 'text-slate-800 hover:bg-slate-100/70'
                      }`}
                      aria-expanded={isOpen}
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
                              color: pillar.accentColor,
                              borderColor: `${pillar.accentColor}28`,
                            }}
                          >
                            {pillar.badge}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {!isOpen && hasActiveItem && (
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: pillar.accentColor }}
                            aria-label="آیتم فعال در این بخش است"
                          />
                        )}
                        <ChevronDown
                          size={14}
                          className={`transition-transform duration-200 text-slate-400 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </div>
                    </button>

                    {/* Pillar Accordion Content */}
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2, ease: 'easeOut' }}
                          className="overflow-hidden"
                        >
                          <div className="px-2 pb-2 pt-0.5 space-y-0.5">
                            {pillar.id === 'sales' ? (
                              resolvedWorkspaces.map((ws) => renderMenuItem(ws, pillar, false))
                            ) : (
                              pillar.items.map((item) => renderMenuItem(item, pillar, false))
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )
              })}

              {/* Utility / System Pillar */}
              {filteredUtility.items.length > 0 && (
                <div
                  className={`mt-2 rounded-2xl border transition-colors duration-200 ${
                    openPillars.utility || filteredUtility.items.some((item) => isItemActive(item, page, arg))
                      ? isDark
                        ? 'bg-white/[0.025] border-white/[0.07]'
                        : 'bg-slate-50/80 border-slate-200/80'
                      : `border-transparent pt-1 border-t ${isDark ? 'border-t-white/[0.06]' : 'border-t-slate-200/80'}`
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setOpenPillars((s) => ({ ...s, utility: !openPillars.utility }))}
                    className={`w-full flex items-center justify-between px-2.5 py-2.5 rounded-2xl text-xs font-bold transition-colors select-none outline-none focus:outline-none ${
                      isDark
                        ? 'text-slate-100 hover:bg-white/[0.04]'
                        : 'text-slate-800 hover:bg-slate-100/70'
                    }`}
                    aria-expanded={openPillars.utility}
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
                      <span className="font-extrabold tracking-tight truncate text-[12px]">{filteredUtility.label}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {!openPillars.utility && filteredUtility.items.some((item) => isItemActive(item, page, arg)) && (
                        <span
                          className="w-2 h-2 rounded-full animate-pulse shadow-xs"
                          style={{ backgroundColor: filteredUtility.accentColor }}
                          aria-label="آیتم فعال در این بخش است"
                        />
                      )}
                      <ChevronDown
                        size={14}
                        className={`transition-transform duration-200 text-slate-400 ${
                          openPillars.utility ? 'rotate-180' : ''
                        }`}
                      />
                    </div>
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

        {/* ── Sidebar Footer: Executive Profile Dock ── */}
        <div className={`exec-sidebar-bottom mt-auto pt-2.5 border-t shrink-0 ${
          isDark ? 'border-white/[0.07]' : 'border-slate-200/80'
        } ${collapsed ? 'px-0 flex flex-col items-center gap-2' : ''}`}>
          {collapsed ? (
            <div className="flex flex-col items-center gap-2 mb-2 w-full">
              <AppearanceSwitcher compact={true} />
              <span
                className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white flex items-center justify-center shadow-xs shrink-0 cursor-pointer ring-2 ring-emerald-500/20"
                aria-hidden="true"
                onClick={() => setPwOpen(true)}
                title="تغییر رمز"
              >
                <UserRound size={16} />
              </span>
              {onLogout && (
                <button
                  type="button"
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors outline-none"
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
              <div className="relative shrink-0">
                <span
                  className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white flex items-center justify-center shadow-sm cursor-pointer"
                  aria-hidden="true"
                  onClick={() => setPwOpen(true)}
                  title="تغییر رمز"
                >
                  <UserRound size={16} />
                </span>
              </div>
              <div className="exec-profile-copy min-w-0 flex-1 px-1">
                <button
                  type="button"
                  className={`exec-user-btn text-right font-extrabold text-xs truncate block w-full outline-none focus:outline-none hover:text-emerald-400 transition-colors ${
                    isDark ? 'text-slate-100' : 'text-slate-800'
                  }`}
                  onClick={() => setPwOpen(true)}
                  title="تغییر رمز"
                >
                  <b dir="ltr">{user || 'کاربر'}</b>
                </button>
                <span className={`inline-block text-xs font-semibold mt-0.5 ${
                  isDark ? 'text-emerald-400/90' : 'text-emerald-700'
                }`}>
                  {isAdmin ? 'مدیر سیستم' : 'حساب کاربری'}
                </span>
              </div>
              <AppearanceSwitcher compact={false} />
              {onLogout && (
                <button
                  type="button"
                  className={`exec-logout w-8 h-8 rounded-xl flex items-center justify-center transition-colors shrink-0 outline-none ${
                    isDark ? 'text-slate-400 hover:text-rose-400 hover:bg-rose-500/12' : 'text-slate-500 hover:text-rose-600 hover:bg-rose-50'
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

      <main className="exec-main min-w-0 flex-1 overflow-x-hidden transition-colors duration-300">
        {/* ── Top Smart Dynamic Island Bar ── */}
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
          allowedPages={allowedPages}
          page={page}
          rightSlot={isAdmin ? <AdminLoginAlerts currentUser={user} onNavigate={onNavigate} isAdmin={isAdmin} /> : null}
        />

        {/* Unified Apple-style header with filters for analytical pages */}
        {page !== 'overview' && page !== 'club_b2b' && page !== 'club_visitor' && page !== 'health' && (
          <div className="w-full max-w-[1600px] mx-auto px-2 sm:px-6">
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
              core={core}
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

        {/* Workspace Sub-Tab Bar: lets users switch related reports in 1 click without cluttering the sidebar */}
        {activeWorkspace && activeWorkspace.tabs.length > 1 && (
          <div className="w-full max-w-[1600px] mx-auto px-2 sm:px-6 mb-3">
            <div
              role="tablist"
              aria-label={`بخش‌های ${activeWorkspace.label}`}
              data-workspace-tabs
              className={`flex items-center gap-1.5 overflow-x-auto p-1.5 rounded-2xl border [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] ${
                isDark
                  ? 'bg-[#0F1412]/80 border-white/[0.07]'
                  : 'bg-white/90 border-slate-200/80 shadow-xs'
              }`}
            >
              {activeWorkspace.tabs.map((tabId) => {
                const meta = NAV_MAP[tabId]
                const TabIcon = meta?.icon || LayoutDashboard
                const tabActive = page === tabId
                const tabLabel = TAB_SHORT_LABEL[tabId] || meta?.label || tabId
                return (
                  <button
                    key={tabId}
                    type="button"
                    role="tab"
                    aria-selected={tabActive}
                    onClick={() => onNavigate(tabId)}
                    className={`sr-pressable flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors shrink-0 outline-none ${
                      tabActive
                        ? isDark
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shadow-xs'
                          : 'bg-emerald-600 text-white border border-emerald-600 shadow-xs'
                        : isDark
                          ? 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.05] border border-transparent'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-transparent'
                    }`}
                  >
                    <TabIcon size={13} />
                    <span>{tabLabel}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <div className="exec-page w-full max-w-[1600px] mx-auto px-2 sm:px-6 pb-24 lg:pb-6">{children}</div>
      </main>

      {/* ── 2. Floating iOS Glass Bottom Dock (Mobile / Tablet < 1024px) ── */}
      <nav
        data-mobile-dock
        className={`flex lg:!hidden fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] inset-x-3 z-40 h-16 rounded-[26px] px-2 items-center justify-around select-none transition-colors duration-200 ${
          isSolid
            ? isDark
              ? 'bg-[#14171D] border border-white/10 text-[#F5F5F7] shadow-lg'
              : 'bg-white border border-slate-200 text-[#1D1D1F] shadow-lg'
            : 'sr-liquid-glass-heavy'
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
              className={`sr-pressable flex items-center min-w-[44px] min-h-[44px] gap-1.5 outline-none ${
                active
                  ? 'active bg-emerald-700 text-white rounded-2xl px-3 py-1.5 shadow-[0_4px_14px_rgba(4,120,87,0.35)]'
                  : 'flex-col justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white py-1 px-2'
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

        {/* 5th Tab: منوها (More button) */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          className={`sr-pressable flex items-center min-w-[44px] min-h-[44px] gap-1.5 outline-none ${
            isMoreActive
              ? 'active bg-emerald-700 text-white rounded-2xl px-3 py-1.5 shadow-[0_4px_14px_rgba(4,120,87,0.35)]'
              : 'flex-col justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white py-1 px-2'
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

      {/* ── 3. iOS Grouped Menu Sheet (Mobile / Tablet < 1024px) ── */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <>
            {/* Backdrop (opacity linked 1:1 to sheet drag) */}
            <motion.div
              key="mobileMenuBackdrop"
              data-mobile-backdrop
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
              style={{ opacity: overlayOpacity }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-black/45 backdrop-blur-xs z-50 lg:!hidden"
              aria-hidden="true"
            />

            {/* Bottom Sheet with 1:1 Handle Drag & Velocity Handoff */}
            <motion.div
              key="mobileMenuSheet"
              data-mobile-sheet
              drag="y"
              dragControls={sheetDragControls}
              dragListener={false}
              dragConstraints={{ top: 0 }}
              dragElastic={{ top: 0.08, bottom: 0.25 }}
              dragMomentum={false}
              onDragEnd={(_, info) => {
                if (info.offset.y > 110 || info.velocity.y > 450) {
                  setMobileMenuOpen(false)
                } else {
                  animate(sheetY, 0, {
                    type: 'spring',
                    bounce: 0.15,
                    duration: 0.35,
                    velocity: info.velocity.y,
                  })
                }
              }}
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', bounce: 0, duration: 0.38 }}
              style={{
                y: sheetY,
                paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom, 0px))',
              }}
              className={`fixed bottom-0 inset-x-0 z-50 rounded-t-[32px] max-h-[85dvh] flex flex-col text-right shadow-[0_-10px_40px_rgb(0,0,0,0.28)] ${
                isSolid
                  ? isDark
                    ? 'bg-[#14171D] border-t border-white/10 text-[#F5F5F7]'
                    : 'bg-white border-t border-slate-200 text-[#1D1D1F]'
                  : 'sr-liquid-glass-heavy !border-x-0 !border-b-0'
              } lg:!hidden`}
              role="dialog"
              aria-modal="true"
              aria-label="منوی بخش‌ها"
            >
              {/* Drag Handle Zone (touch-action: none ONLY on handle so list scrolls freely) */}
              <div
                onPointerDown={(e) => sheetDragControls.start(e)}
                style={{ touchAction: 'none' }}
                className="pt-3 pb-2 px-5 cursor-grab active:cursor-grabbing shrink-0 select-none"
                aria-hidden="true"
              >
                <div className="w-10 h-1.5 bg-black/20 dark:bg-white/25 rounded-full mx-auto" />
              </div>

              {/* Scrollable Sheet Content */}
              <div className="sr-sheet-scroll px-5 pb-2 flex flex-col gap-4 flex-1 min-h-0">

              {/* Sheet Header */}
              <div className={`flex items-center justify-between pb-2 border-b shrink-0 ${
                isDark ? 'border-white/10' : 'border-slate-200/80'
              }`}>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                  <h3 className={`text-sm font-bold ${isDark ? 'text-[#F5F5F7]' : 'text-[#1D1D1F]'}`}>
                    منوی بخش‌های سامانه
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-colors ${
                    isDark
                      ? 'bg-white/10 hover:bg-white/15 text-[#98989D] hover:text-[#F5F5F7]'
                      : 'bg-black/[0.05] hover:bg-black/[0.1] text-[#86868B] hover:text-[#1D1D1F]'
                  }`}
                  aria-label="بستن"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Modular 3-Pillars for Mobile Sheet */}
              <div className="space-y-4 flex-1">
                {filteredPillars.map((pillar) => {
                  const PillarIcon = pillar.icon
                  const items = pillar.id === 'sales'
                    ? resolvedWorkspaces
                    : pillar.items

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
                          <span className="text-xs font-bold tracking-wider block">
                            {pillar.label}
                          </span>
                        </div>
                        {pillar.badge && (
                          <span
                            className="text-xs px-2 py-0.5 rounded-full font-semibold"
                            style={{ backgroundColor: `${pillar.accentColor}18`, color: pillar.accentColor }}
                          >
                            {pillar.badge}
                          </span>
                        )}
                      </div>
                      <div className={`rounded-2xl p-1.5 grid grid-cols-2 gap-1.5 shadow-xs border ${
                        isDark ? 'bg-white/[0.03] border-white/[0.06]' : 'bg-white border-slate-200/80'
                      }`}>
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
                                setMobileMenuOpen(false)
                              }}
                              className={`flex items-center gap-2 p-2 rounded-xl text-xs transition-colors text-right select-none border outline-none focus:outline-none ${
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
                                    : (isDark
                                        ? 'bg-white/5 text-slate-400'
                                        : 'bg-black/[0.04] text-slate-500')
                                }`}
                              >
                                <Icon size={14} />
                              </div>
                              <span className="truncate flex-1 font-medium text-xs">
                                {item.label}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}

                {/* Utility Pillar for Mobile Sheet */}
                {filteredUtility.items.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400 px-2 tracking-wider block">
                      {filteredUtility.label}
                    </span>
                    <div className={`rounded-2xl p-1.5 grid grid-cols-2 gap-1.5 shadow-xs border ${
                      isDark ? 'bg-white/[0.03] border-white/[0.06]' : 'bg-white border-slate-200/80'
                    }`}>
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
                              setMobileMenuOpen(false)
                            }}
                            className={`flex items-center gap-2 p-2 rounded-xl text-xs transition-colors text-right select-none border outline-none focus:outline-none ${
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
                                  : (isDark
                                      ? 'bg-white/5 text-slate-400'
                                      : 'bg-black/[0.04] text-slate-500')
                              }`}
                            >
                              <Icon size={14} />
                            </div>
                            <span className="truncate flex-1 font-medium text-xs">
                              {item.label}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* User Profile & Appearance Settings at Bottom */}
              <div className={`relative mt-2 pt-3 border-t flex items-center justify-between p-3 rounded-2xl shrink-0 ${
                isDark ? 'border-white/10 bg-white/5' : 'border-slate-200/80 bg-black/[0.02]'
              }`}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#FF9500] to-[#FFB340] text-white flex items-center justify-center shadow-md shadow-orange-500/25 shrink-0">
                    <UserRound size={16} />
                  </span>
                  <div className="min-w-0">
                    <button
                      type="button"
                      className={`text-right font-bold text-xs truncate block hover:text-emerald-400 ${
                        isDark ? 'text-[#F5F5F7]' : 'text-[#1D1D1F]'
                      }`}
                      onClick={() => {
                        setPwOpen(true)
                        setMobileMenuOpen(false)
                      }}
                      title="تغییر رمز"
                    >
                      <span dir="ltr">{user || 'کاربر'}</span>
                    </button>
                    <small className="text-xs text-[#6E6E73] dark:text-[#98989D] block">حساب کاربری</small>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <AppearanceSwitcher compact={false} />
                  {onLogout && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false)
                        onLogout()
                      }}
                      className="sr-pressable flex items-center gap-1.5 text-xs font-semibold text-rose-600 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/40 px-3 py-2 min-h-[40px] rounded-xl shrink-0"
                      aria-label="خروج از حساب"
                    >
                      <LogOut size={14} />
                      <span>خروج</span>
                    </button>
                  )}
                </div>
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
    <Suspense fallback={<div className="banner" dir="rtl" role="status">در حال بارگذاری نمای کلی…</div>}>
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
    </Suspense>
  )
}
