import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import {
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react'
import { lazyWithRetry } from '../lib/lazyWithRetry'
import { useKeyboardShortcuts } from './useKeyboardShortcuts'

const BoardPackModal = lazyWithRetry(() => import('../components/BoardPackModal'))
const QuickTicketModal = lazyWithRetry(() => import('../components/QuickTicketModal'))
const GuidedTour = lazyWithRetry(() => import('../tour/GuidedTour'))
const WhatsNewModal = lazyWithRetry(() => import('../tour/GuidedTour').then((m) => ({ default: m.WhatsNewModal })))
import { PasswordDialog } from '../exec/ExecWidgets'
import { useApi } from '../api'
import { useAppearance } from '../AppearanceContext'
import AppearanceSwitcher from '../AppearanceSwitcher'
import DynamicIslandHeader from '../DynamicIslandHeader'
import OverviewHeader, { HeaderSlotContext } from '../overview/OverviewHeader'
import AdminLoginAlerts from '../admin/AdminLoginAlerts'
import { CoreHorizonGlow, SpatialCommandPalette } from '../components/AntigravityPrimitives'
import { BOARDROOM_PAGES, BoardroomBar } from '../components/Phase1Spatial'
import { SavedViewsBar } from '../components/Phase3Intelligence'
import { ExecutiveStoryModal } from '../components/RedesignObservatory'
import { FloatingCoPilotOrb, QuickInspectorSheet } from '../components/SpatialOverlays'
import {
  getDockTabs,
  isItemActive,
  MODULAR_PILLARS,
  NAV,
  NAV_MAP,
  SIDEBAR_WORKSPACES,
  TAB_SHORT_LABEL,
  UTILITY_PILLAR,
} from '../layout/navConfig'
import RailSidebar from './RailSidebar'
import MobileDock from './MobileDock'
import MobileMenuSheet from './MobileMenuSheet'
import NotificationBell from './NotificationBell'
import PwaInstallBanner from './PwaInstallBanner'
import HelpMenuButton from '../tour/HelpMenuButton'
import TourInvitationBanner from '../tour/TourInvitationBanner'
import { useTourState } from '../tour/useTourState'
import { getWelcomeSteps, PAGE_TOURS, WHATS_NEW_ITEMS } from '../tour/tourSteps'

/**
 * Shared Application Shell (Adaptive Role-Shaped + 68px Rail-First + Unified Header).
 */
export default function AppShell({
  page,
  arg = '',
  onNavigate,
  core,
  cores = {},
  setCore,
  title,
  subtitle,
  month,
  setMonth,
  filters = {},
  dims = {},
  onFilterChange,
  onReset,
  showFilters = true,
  hideMonth = false,
  error,
  partial,
  lastDataDate,
  syncState = 'never',
  syncNotice,
  syncMessage = '',
  syncProgress = 0,
  onDismissNotice,
  onRefresh,
  onLogout,
  user,
  allowedPages = null,
  isAdmin = false,
  scopeMode = 'all',
  canSync = false,
  children,
}) {
  const { isDark } = useAppearance()
  const [pwOpen, setPwOpen] = useState(false)
  const [commandOpen, setCommandOpen] = useState(false)
  const [storyOpen, setStoryOpen] = useState(false)
  const [boardPackOpen, setBoardPackOpen] = useState(false)
  const [pinTicketPayload, setPinTicketPayload] = useState(null)
  const [inspectCustomer, setInspectCustomer] = useState('')
  const workspaceTabsRef = useRef(null)

  useEffect(() => {
    const activeEl = workspaceTabsRef.current?.querySelector('[aria-selected="true"]')
    activeEl?.scrollIntoView?.({ behavior: 'smooth', inline: 'center', block: 'nearest' })
  }, [page])

  useEffect(() => {
    const onPin = (e) => {
      if (e?.detail) setPinTicketPayload(e.detail)
    }
    window.addEventListener('sr-pin-ticket', onPin)
    return () => window.removeEventListener('sr-pin-ticket', onPin)
  }, [])
  const [boardroom, setBoardroom] = useState(false)
  const [boardroomCycle, setBoardroomCycle] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [activeTourId, setActiveTourId] = useState(null)
  const [whatsNewOpen, setWhatsNewOpen] = useState(false)
  const { serverReady, isTourUnseen, markTour, resetTours } = useTourState(user)

  // Focused lightweight app shell for field visitors & B2B club members (no analytical sidebar or dense filters)
  const isRoleFocusedApp = Boolean(
    !isAdmin
    && Array.isArray(allowedPages)
    && allowedPages.length > 0
    && !allowedPages.includes('overview')
    && (allowedPages.includes('club_visitor') || allowedPages.includes('club_b2b')),
  )

  const { chordPending } = useKeyboardShortcuts({
    allowedPages: isAdmin ? null : allowedPages,
    onNavigate,
    disabled: isRoleFocusedApp || commandOpen || pwOpen || storyOpen || boardPackOpen,
  })

  const storyBundle = useApi('/overview/bundle', { core, ...(month ? { month } : {}) }, storyOpen)

  useEffect(() => {
    const onInspect = (e) => {
      const code = e?.detail?.customerCode
      if (code) setInspectCustomer(String(code))
    }
    window.addEventListener('sr-quick-inspect', onInspect)
    return () => window.removeEventListener('sr-quick-inspect', onInspect)
  }, [])

  useEffect(() => {
    const onGlobalKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCommandOpen((prev) => !prev)
      } else if (e.altKey && e.key.toLowerCase() === 'p') {
        e.preventDefault()
        setBoardroom((prev) => !prev)
      }
    }
    document.addEventListener('keydown', onGlobalKey)
    return () => document.removeEventListener('keydown', onGlobalKey)
  }, [])

  useEffect(() => {
    if (!boardroom || !boardroomCycle) return undefined
    const allowedBoardroom = BOARDROOM_PAGES.filter((p) => isAdmin || !allowedPages || allowedPages.includes(p.id))
    if (allowedBoardroom.length < 2) return undefined
    const timer = setInterval(() => {
      const idx = allowedBoardroom.findIndex((p) => p.id === page)
      const next = allowedBoardroom[(idx + 1) % allowedBoardroom.length]
      onNavigate?.(next.id)
    }, 30000)
    return () => clearInterval(timer)
  }, [boardroom, boardroomCycle, page, allowedPages, isAdmin, onNavigate])

  const commandNavItems = useMemo(() => {
    const can = (id) => (id === 'admin' ? isAdmin : isAdmin || !allowedPages || allowedPages.includes(id))
    const base = NAV.map(([id, label, icon]) => ({ id, label, icon })).filter((item) => can(item.id))
    const existingLabels = new Set(base.map((i) => i.label))
    SIDEBAR_WORKSPACES.forEach((ws) => {
      const wsTabs = ws.tabs.filter(can)
      if (wsTabs.length > 1 && !existingLabels.has(ws.label)) {
        base.push({ id: wsTabs[0], label: ws.label, icon: ws.icon })
        existingLabels.add(ws.label)
      }
    })
    if (isAdmin && !base.some((i) => i.id === 'admin')) {
      base.push({ id: 'admin', label: 'مدیریت سامانه', icon: ShieldCheck })
    }
    return base
  }, [allowedPages, isAdmin])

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
      if (item.id === 'widget') return false
      return !allowedPages || allowedPages.includes(item.id)
    })
    return { ...UTILITY_PILLAR, items }
  }, [allowedPages, isAdmin])

  const [openPillars, setOpenPillars] = useState(() => ({
    sales: true,
    club: page === 'club_b2b' || page === 'club_visitor',
    utility: ['widget', 'knowledge_base', 'chat', 'tickets', 'admin', 'health'].includes(page),
  }))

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
        // Ignore storage quota errors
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
    } else if (['branch', 'product', 'business_managers', 'profile', 'pareto', 'returns', 'quantity', 'inventory'].includes(page)) {
      setOpenPillars((s) => ({ ...s, sales: true }))
    } else if (['customer_status', 'customer_metrics', 'vip_customers', 'inactive', 'potential', 'invoice', 'customer', 'visitor', 'supervisor'].includes(page)) {
      setOpenPillars((s) => ({ ...s, sales: true }))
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

  useEffect(() => {
    if (typeof document === 'undefined') return
    const coreTitle = cores?.[core] || (core === 'ch' ? 'فروشگاه‌های زنجیره‌ای' : 'کوپا گستر')
    document.title = `${currentPageLabel} | نبض فروش · ${coreTitle}`
  }, [core, cores, currentPageLabel])

  const DOCK_TABS = useMemo(() => getDockTabs(allowedPages ?? [], isAdmin, scopeMode), [allowedPages, isAdmin, scopeMode])
  const isMoreActive = mobileMenuOpen || !DOCK_TABS.some((t) => (Array.isArray(t.matchPages) ? t.matchPages.includes(page) : t.id === page))

  const focusedAppItems = useMemo(() => {
    if (!isRoleFocusedApp) return []
    const items = []
    for (const id of allowedPages) {
      const meta = NAV_MAP[id]
      if (meta && !items.some((x) => x.id === id)) items.push(meta)
    }
    return items
  }, [isRoleFocusedApp, allowedPages])

  const savedViewsPanel = (
    <SavedViewsBar
      inline
      username={user?.username || user || 'user'}
      core={core}
      page={page}
      month={month}
      dims={dims}
      onApplyView={(v) => {
        if (v.page && v.page !== page) onNavigate?.(v.page)
        if (v.month !== undefined) setMonth?.(v.month)
        Object.entries(v.dims || {}).forEach(([k, val]) => onFilterChange?.(k, val))
      }}
    />
  )

  const canOpenKb = Boolean(isAdmin || !allowedPages || allowedPages.includes('knowledge_base'))
  const activePageTour = PAGE_TOURS[page] || null
  const showWelcomeInvite = Boolean(serverReady && !activeTourId && !whatsNewOpen && !boardroom && isTourUnseen('welcome'))
  const showPageMicroTip = Boolean(
    serverReady && !activeTourId && !whatsNewOpen && !boardroom && !showWelcomeInvite && activePageTour && isTourUnseen(page),
  )

  const tourDescriptor = useMemo(() => {
    if (!activeTourId) return null
    if (activeTourId === 'welcome') {
      const isMobile = typeof window !== 'undefined' && window.innerWidth < 1024
      return {
        id: 'welcome',
        title: 'تور آشنایی با نبض فروش',
        steps: getWelcomeSteps({ isRoleFocusedApp, core, cores, allowedPages, isAdmin, isMobile }),
      }
    }
    const pTour = PAGE_TOURS[activeTourId]
    if (!pTour) return null
    return {
      id: pTour.id,
      title: pTour.title,
      steps: pTour.steps,
    }
  }, [activeTourId, isRoleFocusedApp, core, cores, allowedPages, isAdmin])

  const helpButtonEl = (
    <HelpMenuButton
      page={page}
      canOpenKb={canOpenKb}
      compact={!isRoleFocusedApp}
      onStartWelcome={() => setActiveTourId('welcome')}
      onStartPageTour={(pg) => setActiveTourId(pg)}
      onOpenWhatsNew={() => setWhatsNewOpen(true)}
      onOpenKbArticle={(slug) => onNavigate?.('knowledge_base', slug)}
      onResetAllTours={() => resetTours(null)}
    />
  )

  return (
    <div
      data-shell-mode={isRoleFocusedApp ? 'focused-app' : 'analytics'}
      data-core={core || 'kg'}
      className="exec-root transition-colors duration-300 min-h-dvh"
      style={{
        backgroundColor: 'var(--sr-bg-canvas)',
        color: 'var(--sr-text-primary)',
      }}
      dir="rtl"
    >
      {/* Mobile / Tablet Top Bar (< 1024px) */}
      <header
        data-mobile-topbar
        className="sr-safe-top flex lg:!hidden sticky top-0 z-40 min-h-14 px-4 items-center justify-between w-full shrink-0 select-none transition-colors duration-200 sr-liquid-glass !border-x-0 !border-t-0 rounded-none"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-white flex items-center justify-center overflow-hidden shrink-0 shadow-sm border border-slate-200/80">
            <img src="/logo.jpg" alt="لوگوی کوپا گستر" className="w-full h-full object-cover" />
          </span>
          <b className={`text-sm font-bold shrink-0 ${isDark ? 'text-[#F5F5F7]' : 'text-[#1D1D1F]'}`}>
            نبض فروش
          </b>
          <span
            className={`text-xs font-semibold border px-2.5 py-0.5 rounded-full truncate max-w-[130px] ${
              isDark ? 'text-emerald-300 bg-emerald-500/15 border-emerald-500/25' : 'text-emerald-800 bg-emerald-50 border-emerald-200'
            }`}
          >
            {currentPageLabel}
          </span>
        </div>

        <button
          type="button"
          data-tour="mobile-topbar-menu"
          onClick={() => setMobileMenuOpen(true)}
          className={`sr-focus-ring border rounded-full min-w-[44px] min-h-[44px] p-2.5 transition-colors shrink-0 flex items-center justify-center shadow-xs ${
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

      {/* Desktop 68px Rail-First Glass Sidebar (Hidden for focused field/B2B app roles & boardroom) */}
      {!boardroom && !isRoleFocusedApp && (
        <RailSidebar
          core={core}
          cores={cores}
          page={page}
          arg={arg}
          onNavigate={onNavigate}
          isAdmin={isAdmin}
          user={user}
          onLogout={onLogout}
          onOpenPassword={() => setPwOpen(true)}
          filteredPillars={filteredPillars}
          filteredUtility={filteredUtility}
          resolvedWorkspaces={resolvedWorkspaces}
          pinnedIds={pinnedIds}
          togglePin={togglePin}
          pinnedEntries={pinnedEntries}
          openPillars={openPillars}
          setOpenPillars={setOpenPillars}
        />
      )}

      <main className="exec-main relative min-w-0 flex-1 overflow-x-hidden transition-colors duration-300">
        <CoreHorizonGlow core={core} />

        {/* Adaptive Role-Shaped Minimal Top Bar for Visitor / B2B Club Users */}
        {isRoleFocusedApp ? (
          <header
            data-focused-app-header
            className="hidden lg:flex items-center justify-between gap-4 max-w-[1440px] mx-auto px-6 py-3 mb-4 border-b border-[var(--sr-border-subtle)]"
          >
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-white flex items-center justify-center overflow-hidden border border-slate-200/80 shadow-xs">
                <img src="/logo.jpg" alt="لوگوی کوپا گستر" className="w-full h-full object-cover" />
              </span>
              <div>
                <div className="text-sm font-black">{allowedPages.includes('club_visitor') ? 'باشگاه فروش ویزیتورها' : 'باشگاه مشتریان کوپا گستر'}</div>
                <div className="text-xs text-[var(--sr-text-secondary)]">سال مالی ۱۴۰۵</div>
              </div>
            </div>

            <nav data-tour="focused-nav" aria-label="ناوبری باشگاه" className="flex items-center gap-1.5">
              {focusedAppItems.map((item) => {
                const Icon = item.icon || LayoutDashboard
                const active = page === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate?.(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`sr-pressable sr-focus-ring flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors ${
                      active
                        ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                        : isDark
                        ? 'border-white/10 text-slate-300 hover:bg-white/[0.06]'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Icon size={14} />
                    <span>{item.label}</span>
                  </button>
                )
              })}
            </nav>

            <div className="flex items-center gap-2">
              {helpButtonEl}
              <AppearanceSwitcher compact={false} />
              <button
                type="button"
                onClick={() => setPwOpen(true)}
                className={`sr-focus-ring flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border ${
                  isDark ? 'border-white/10 text-slate-200 hover:bg-white/[0.06]' : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                }`}
                title="تغییر رمز"
              >
                <UserRound size={14} />
                <span dir="ltr">{user || 'کاربر'}</span>
              </button>
              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  aria-label="خروج از حساب"
                  title="خروج از حساب"
                  className="sr-focus-ring p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                >
                  <LogOut size={15} />
                </button>
              )}
            </div>
          </header>
        ) : (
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
            onOpenCommand={() => setCommandOpen(true)}
            onOpenStory={() => setStoryOpen(true)}
            onOpenBoardPack={(isAdmin || !allowedPages || allowedPages.includes('overview')) ? () => setBoardPackOpen(true) : null}
            boardroom={boardroom}
            onToggleBoardroom={() => setBoardroom((prev) => !prev)}
            savedViewsContent={savedViewsPanel}
            helpSlot={helpButtonEl}
            rightSlot={(
              <div className="flex items-center gap-1.5">
                <NotificationBell
                  core={core}
                  user={user}
                  allowedPages={allowedPages}
                  isAdmin={isAdmin}
                  onNavigate={onNavigate}
                />
                {isAdmin ? <AdminLoginAlerts currentUser={user} onNavigate={onNavigate} isAdmin={isAdmin} /> : null}
              </div>
            )}
          />
        )}

        <HeaderSlotContext.Provider value={null}>
          {!isRoleFocusedApp && page !== 'overview' && page !== 'club_b2b' && page !== 'club_visitor' && page !== 'health' && (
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
              <button type="button" onClick={onDismissNotice} aria-label="بستن" className="sr-focus-ring"><X size={16} /></button>
            </div>
          )}

          {!isRoleFocusedApp && activeWorkspace && activeWorkspace.tabs.length > 1 && (
            <div className="w-full max-w-[1600px] mx-auto px-2 sm:px-6 mb-3">
              <div
                ref={workspaceTabsRef}
                role="tablist"
                aria-label={`بخش‌های ${activeWorkspace.label}`}
                data-workspace-tabs
                data-tour="workspace-tabs"
                className={`flex items-center gap-1.5 overflow-x-auto p-1.5 rounded-2xl border [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] ${
                  isDark
                    ? 'bg-[var(--sr-bg-surface)] border-white/[0.07]'
                    : 'bg-white border-slate-200/80 shadow-xs'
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
                      className={`sr-pressable sr-focus-ring flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors shrink-0 ${
                        tabActive
                          ? core === 'ch'
                            ? isDark
                              ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30 shadow-xs'
                              : 'bg-sky-700 text-white border border-sky-700 shadow-xs'
                            : isDark
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 shadow-xs'
                              : 'bg-emerald-700 text-white border border-emerald-700 shadow-xs'
                          : isDark
                            ? 'text-slate-300 hover:text-white hover:bg-white/[0.05] border border-transparent'
                            : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 border border-transparent'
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

          <div className="exec-page w-full max-w-[1600px] mx-auto px-2 sm:px-6 pb-[calc(9.5rem+env(safe-area-inset-bottom,0px))] lg:pb-6">
            <PwaInstallBanner />
            {children}
          </div>
        </HeaderSlotContext.Provider>
      </main>

      <MobileDock
        tabs={DOCK_TABS}
        page={page}
        mobileMenuOpen={mobileMenuOpen}
        isMoreActive={isMoreActive}
        onNavigate={(id) => {
          setMobileMenuOpen(false)
          onNavigate(id)
        }}
        onToggleMore={() => setMobileMenuOpen((v) => !v)}
      />

      <MobileMenuSheet
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        page={page}
        arg={arg}
        onNavigate={onNavigate}
        user={user}
        onOpenPassword={() => setPwOpen(true)}
        onLogout={onLogout}
        filteredPillars={filteredPillars}
        filteredUtility={filteredUtility}
        resolvedWorkspaces={resolvedWorkspaces}
        onStartTour={() => setActiveTourId(activePageTour ? page : 'welcome')}
      />

      {pwOpen && <PasswordDialog onClose={() => setPwOpen(false)} />}
      <SpatialCommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        items={commandNavItems}
        onNavigate={onNavigate}
        core={core}
        cores={cores}
        onSwitchCore={page === 'admin' ? undefined : setCore}
      />
      {!isRoleFocusedApp && (
        <BoardroomBar
          active={boardroom}
          autoCycle={boardroomCycle}
          onToggleCycle={() => setBoardroomCycle((v) => !v)}
          onExit={() => { setBoardroom(false); setBoardroomCycle(false) }}
          currentPage={page}
          onSelectPage={onNavigate}
          allowedPages={allowedPages}
          isAdmin={isAdmin}
        />
      )}
      <ExecutiveStoryModal
        open={storyOpen}
        onClose={() => setStoryOpen(false)}
        core={core}
        overview={storyBundle.data?.overview}
        pace={storyBundle.data?.pace}
        target={storyBundle.data?.target}
        returnsTotal={storyBundle.data?.returns_summary?.available ? storyBundle.data.returns_summary.total : null}
        onNavigate={onNavigate}
      />
      <QuickInspectorSheet
        core={core}
        customerCode={inspectCustomer}
        onClose={() => setInspectCustomer('')}
        onOpenFullProfile={(code) => onNavigate?.('customer', code)}
      />
      <Suspense fallback={null}>
        {boardPackOpen && (
          <BoardPackModal
            open={boardPackOpen}
            onClose={() => setBoardPackOpen(false)}
            core={core}
            coreName={cores?.[core] || (core === 'ch' ? 'زنجیره‌ای' : 'کوپا گستر')}
            month={month}
            lastDataDate={lastDataDate}
          />
        )}
        {pinTicketPayload && (
          <QuickTicketModal
            payload={pinTicketPayload}
            onClose={() => setPinTicketPayload(null)}
          />
        )}
        {tourDescriptor && (
          <GuidedTour
            open={Boolean(tourDescriptor)}
            tourTitle={tourDescriptor.title}
            steps={tourDescriptor.steps}
            onStepChange={(idx) => markTour(tourDescriptor.id, 'in_progress', idx)}
            onComplete={(idx) => {
              markTour(tourDescriptor.id, 'completed', idx)
              setActiveTourId(null)
            }}
            onSkip={(idx) => {
              markTour(tourDescriptor.id, 'skipped', idx)
              setActiveTourId(null)
            }}
          />
        )}
        {whatsNewOpen && (
          <WhatsNewModal
            open={whatsNewOpen}
            items={WHATS_NEW_ITEMS}
            onClose={() => {
              markTour('whats_new', 'completed', 0)
              setWhatsNewOpen(false)
            }}
            onStartWelcome={() => setActiveTourId('welcome')}
          />
        )}
      </Suspense>
      <TourInvitationBanner
        showWelcomeInvite={showWelcomeInvite}
        pageTour={activePageTour}
        showPageMicroTip={showPageMicroTip}
        onStartWelcome={() => setActiveTourId('welcome')}
        onDismissWelcome={() => markTour('welcome', 'skipped', 0)}
        onStartPageTour={(id) => setActiveTourId(id)}
        onDismissPageMicroTip={(id) => markTour(id, 'skipped', 0)}
      />
      {chordPending && (
        <div
          role="status"
          aria-live="polite"
          data-shortcut-chord-hud
          className="sr-liquid-glass-heavy sr-popover-enter fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-[120] px-4 py-2 rounded-2xl border border-emerald-500/35 text-xs font-bold flex items-center gap-2 shadow-xl pointer-events-none"
        >
          <span className="px-1.5 py-0.5 rounded bg-emerald-700 text-white font-mono">G</span>
          <span>کلید بعدی:</span>
          <span dir="ltr" className="font-mono text-emerald-600 dark:text-emerald-300">O</span>
          <span>نمای کلی ·</span>
          <span dir="ltr" className="font-mono text-emerald-600 dark:text-emerald-300">T</span>
          <span>تارگت ·</span>
          <span dir="ltr" className="font-mono text-emerald-600 dark:text-emerald-300">I</span>
          <span>انبار ·</span>
          <span dir="ltr" className="font-mono text-emerald-600 dark:text-emerald-300">B</span>
          <span>شعب</span>
        </div>
      )}
      {!boardroom && !isRoleFocusedApp && (!allowedPages || isAdmin || allowedPages.includes('chat')) && (
        <FloatingCoPilotOrb
          page={page}
          core={core}
          month={month}
          dims={dims}
          onOpenFullChat={() => onNavigate?.('chat')}
        />
      )}
    </div>
  )
}
