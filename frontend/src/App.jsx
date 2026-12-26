import { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { get, post, postJson, useApi } from './api'
import { monthLabel, monthRange } from './format'
import ExecutiveDashboard, { ExecShell, NAV, WORKSPACES } from './ExecutiveDashboard'
import { ConfirmDialogHost } from './components/ConfirmDialog'
import { clearChunkReloadGuard, isChunkLoadError, lazyWithRetry, reloadOnStaleChunk } from './lib/lazyWithRetry'
const BranchRegionPage = lazyWithRetry(() => import('./branch/BranchRegionPage'))
const CustomerPage = lazyWithRetry(() => import('./CustomerPage').then((m) => ({ default: m.CustomerPage })))
const CustomerStatusPage = lazyWithRetry(() => import('./CustomerStatusPage'))
const GrowthPage = lazyWithRetry(() => import('./growth/GrowthAnalysis'))
const HealthPage = lazyWithRetry(() => import('./HealthPage').then((m) => ({ default: m.HealthPage })))
const InactiveCustomersPage = lazyWithRetry(() => import('./InactiveCustomersPage').then((m) => ({ default: m.InactiveCustomersPage })))
const InvoicePage = lazyWithRetry(() => import('./InvoicePage').then((m) => ({ default: m.InvoicePage })))
const MonthlyTrendPage = lazyWithRetry(() => import('./monthly/MonthlyTrend'))
const PotentialCustomersPage = lazyWithRetry(() => import('./InactiveCustomersPage').then((m) => ({ default: m.PotentialCustomersPage })))
const QuantityPage = lazyWithRetry(() => import('./pages').then((m) => ({ default: m.QuantityPage })))
const InventoryPage = lazyWithRetry(() => import('./InventoryPage'))
const TicketsPage = lazyWithRetry(() => import('./TicketsPage').then((m) => ({ default: m.TicketsPage })))
const ParetoPage = lazyWithRetry(() => import('./ParetoPage').then((m) => ({ default: m.ParetoPage })))
const ProductBrandPage = lazyWithRetry(() => import('./ProductBrandPage'))
const BusinessManagersPage = lazyWithRetry(() => import('./BusinessManagersPage'))
const ProfilePage = lazyWithRetry(() => import('./ProfilePage').then((m) => ({ default: m.ProfilePage })))
const ReturnsPage = lazyWithRetry(() => import('./ReturnsPage').then((m) => ({ default: m.ReturnsPage })))
const TrendPage = lazyWithRetry(() => import('./trend/DailyTrend'))
const VisitorPage = lazyWithRetry(() => import('./VisitorPage').then((m) => ({ default: m.VisitorPage })))
const SupervisorPage = lazyWithRetry(() => import('./SupervisorPage').then((m) => ({ default: m.SupervisorPage })))

const TargetPage = lazyWithRetry(() => import('./TargetPage'))
const CustomerMetricsPage = lazyWithRetry(() => import('./CustomerMetricsPage'))
const VipCustomersPage = lazyWithRetry(() => import('./VipCustomersPage'))
const AdminPage = lazyWithRetry(() => import('./AdminPage'))
const ChatPage = lazyWithRetry(() => import('./ChatPage'))
const KnowledgeBasePage = lazyWithRetry(() => import('./KnowledgeBasePage'))
const MobileWidgetView = lazyWithRetry(() => import('./MobileWidgetView'))
const ClubPage = lazyWithRetry(() => import('./club/ClubAdminPage').then((m) => ({ default: m.ClubPage })))
const MyClub = lazyWithRetry(() => import('./club/B2BClubPage').then((m) => ({ default: m.MyClub })))
const MyVisitorClub = lazyWithRetry(() => import('./club/VisitorClubPage').then((m) => ({ default: m.MyVisitorClub })))
const PasskeyOnboardingModal = lazyWithRetry(() => import('./passkey/PasskeyOnboardingModal'))
const ForcePasswordChangeModal = lazyWithRetry(() => import('./components/ForcePasswordChangeModal'))
const pageLoading = <div className="banner" dir="rtl" role="status">در حال بارگذاری صفحه…</div>

const CORES = { kg: 'کوپا گستر', ch: 'زنجیره‌ای' }
const SHARED_KEYS = ['month', 'branch', 'office', 'regional_manager', 'manager', 'supervisor', 'region', 'state', 'city', 'brand', 'group', 'grade', 'sales_type', 'main_group', 'sub_group', 'product', 'reason']
const LEGACY_HASH_REDIRECTS = {
  'pareto-prod': 'pareto',
  'pareto-cust': 'pareto',
  club: 'club_b2b',
  branch_brand: 'profile',
  branch_profile: 'profile',
}
const PAGE_IDS = [...NAV.map(([k]) => k), 'admin', 'widget', ...WORKSPACES.map((w) => w.alias).filter(Boolean), ...Object.keys(LEGACY_HASH_REDIRECTS)]
const CLUB_KIND = { club_b2b: 'b2b', club_visitor: 'visitor' }
// The chain core (ch) is a separate unit: no club, no visitor/seller pages, no VIP or potential customer pages, no personnel hierarchy filters.
const KG_ONLY_PAGES = ['club_b2b', 'club_visitor', 'visitor', 'vip_customers', 'potential']
const KG_ONLY_DIMS = ['regional_manager', 'manager', 'visitor']
export const pagesForCore = (pages = [], core = 'kg') => (core === 'ch' ? pages.filter((pg) => !KG_ONLY_PAGES.includes(pg)) : pages)
export const dimsForCore = (dims = {}, core = 'kg') => (
  core === 'ch' ? Object.fromEntries(Object.entries(dims).filter(([k]) => !KG_ONLY_DIMS.includes(k))) : dims
)

export function resolveWorkspaceRoute(rawPage, canOpenFn) {
  if (!rawPage) return null
  const mapped = LEGACY_HASH_REDIRECTS[rawPage] || rawPage
  if (canOpenFn(mapped)) return mapped
  const ws = WORKSPACES.find((w) => w.alias === mapped || w.id === mapped)
  if (!ws) return null
  return ws.tabs.find((t) => canOpenFn(t)) ?? null
}

export function getDefaultLandingPage(allowedPages = [], isAdmin = false, scopeMode = 'all') {
  const hasOverview = allowedPages.includes('overview')
  if (hasOverview) return 'overview'
  if (scopeMode === 'supervisor' && allowedPages.includes('supervisor')) return 'supervisor'
  if (allowedPages.includes('vip_customers') && !allowedPages.includes('club_visitor') && !allowedPages.includes('club_b2b')) {
    return 'vip_customers'
  }
  if (allowedPages.includes('business_managers')) {
    return 'business_managers'
  }
  const clubPage = NAV.find(([k]) => CLUB_KIND[k] && allowedPages.includes(k))?.[0]
  const firstAllowedNav = NAV.find(([k]) => allowedPages.includes(k))?.[0]
  return clubPage ?? firstAllowedNav ?? (isAdmin ? 'admin' : null)
}
// An unknown page is '' here; App turns it (and any page the user may not open) into the first page they can access.
const parseHash = () => {
  const [path, query = ''] = location.hash.slice(1).split('?')
  const [rawPage, ...rest] = path.split('/')
  const page = decodeURIComponent(rawPage)
  const q = new URLSearchParams(query)
  return { page: PAGE_IDS.includes(page) ? page : '', arg: decodeURIComponent(rest.join('/')), q }
}
const pageFromHash = () => { const { page, arg } = parseHash(); return { page, arg } }
const initialState = () => {
  const { q } = parseHash()
  const dims = {}
  SHARED_KEYS.filter((k) => k !== 'month').forEach((k) => { if (q.get(k)) dims[k] = q.get(k) })
  return { core: CORES[q.get('core')] ? q.get('core') : 'kg', month: /^\d{6}$/.test(q.get('month') ?? '') ? q.get('month') : '', dims }
}

class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }
  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo)
    if (isChunkLoadError(error)) {
      reloadOnStaleChunk()
    }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full max-w-[1200px] mx-auto p-6 my-8" dir="rtl">
          <div className="rounded-3xl p-6 sm:p-8 bg-white dark:bg-[#14171D] border border-slate-200 dark:border-emerald-500/20 text-slate-900 dark:text-[#F5F5F7] shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-400 flex items-center justify-center font-bold text-lg">
                ⚠️
              </span>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">خطا در بارگذاری بخش</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">مشکلی در پردازش و نمایش این بخش رخ داده است.</p>
              </div>
            </div>
            {this.state.error && (
              <div className="p-4 rounded-2xl bg-slate-100 dark:bg-black/40 border border-slate-200 dark:border-white/5 font-mono text-xs text-rose-700 dark:text-rose-300 overflow-x-auto" dir="ltr">
                {this.state.error?.toString()}
              </div>
            )}
            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  clearChunkReloadGuard()
                  this.setState({ hasError: false, error: null })
                  window.location.reload()
                }}
                className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer shadow-sm"
              >
                تلاش مجدد و بارگذاری صفحه
              </button>
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, error: null })
                  window.location.hash = '#overview'
                }}
                className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 text-slate-800 dark:text-slate-200 transition-colors cursor-pointer"
              >
                بازگشت به داشبورد
              </button>
            </div>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

export default function App({ initialPrincipal = null, onLogout }) {
  const init = useMemo(initialState, [])
  const [core, setCore] = useState(init.core)
  const [route, setRoute] = useState(pageFromHash)
  const [month, setMonth] = useState(init.month)
  const [dims, setDims] = useState(init.dims)
  const [targetFilters, setTargetFilters] = useState({})
  const hashDriven = useRef(false)
  const [health, setHealth] = useState(null)
  const [meta, setMeta] = useState(null)
  const [qualityRev, setQualityRev] = useState(0)
  const [cal, setCal] = useState(null)
  const [error, setError] = useState(null)
  const [ver, setVer] = useState(0)
  const [syncNotice, setSyncNotice] = useState('')
  const [healthCore, setHealthCore] = useState('kg')
  // What this user may open comes from /auth/me (pages, cores, is_admin); the backend enforces the same rules.
  const me = useApi('/auth/me', {}, !initialPrincipal)
  const rawPrincipal = initialPrincipal ?? me.data
  const [passkeyCountOverride, setPasskeyCountOverride] = useState(null)
  const [faceCountOverride, setFaceCountOverride] = useState(null)
  const [passwordChangedOverride, setPasswordChangedOverride] = useState(false)
  useEffect(() => {
    setPasskeyCountOverride(null)
    setFaceCountOverride(null)
    setPasswordChangedOverride(false)
  }, [rawPrincipal?.user])
  const principal = useMemo(() => {
    if (!rawPrincipal) return null
    if (passkeyCountOverride === null && faceCountOverride === null && !passwordChangedOverride) return rawPrincipal
    return {
      ...rawPrincipal,
      ...(passkeyCountOverride !== null ? { passkey_count: passkeyCountOverride } : {}),
      ...(faceCountOverride !== null ? { face_count: faceCountOverride } : {}),
      ...(passwordChangedOverride ? { must_change_password: false } : {}),
    }
  }, [rawPrincipal, passkeyCountOverride, faceCountOverride, passwordChangedOverride])
  const mustChangePassword = Boolean(principal && !principal.superadmin && principal.must_change_password)
  const mustEnrollFace = Boolean(
    principal &&
      !principal.superadmin &&
      !principal.passkey_bypass_active &&
      Number(principal.face_count || 0) === 0,
  )
  const shouldShowPasskeyOnboarding = mustEnrollFace
  // `tickets` and `chat` are ordinary pages now: rbac.EXACT lists them, so /auth/me already carries them
  // for every role whose `pages` include them. No client-side exception is needed.
  const allowedPages = useMemo(() => pagesForCore(principal?.pages ?? [], core), [principal, core])
  const allowedCores = useMemo(() => Object.keys(CORES).filter((k) => principal?.cores?.includes(k)), [principal])
  const visibleCores = useMemo(() => Object.fromEntries(allowedCores.map((k) => [k, CORES[k]])), [allowedCores])
  const isAdmin = Boolean(principal?.is_admin)
  // Default landing route:
  // 1. Users with access to 'overview' (Sales & Analytics) always land on 'overview'.
  // 2. Only fall back to club_b2b or club_visitor if the logged-in user's role strictly lacks access to 'overview'
  //    (such as a B2B customer account or a visitor account).
  // 3. Otherwise fall back to the first allowed page in NAV (or 'admin' for pure admins).
  const home = getDefaultLandingPage(allowedPages, isAdmin, principal?.scope_mode)
  // 'widget' is paused: a direct #widget link falls back to the user's landing page.
  const canOpen = (pg) => (pg === 'widget' ? false : pg === 'admin' ? isAdmin : allowedPages.includes(pg))
  // A hash for a workspace alias or page maps cleanly onto the permitted tab.
  const resolvedRoutePage = principal ? resolveWorkspaceRoute(route.page, canOpen) : null
  const page = principal ? (resolvedRoutePage || home) : null
  const arg = page === route.page ? route.arg : ''
  const reports = Boolean(principal) && !mustChangePassword && !mustEnrollFace && page !== 'admin' && allowedCores.includes(core)
  // Filters and data requests only ever see the dims the active core supports (hash links can still carry kg-only keys).
  const coreDims = useMemo(() => dimsForCore(dims, core), [dims, core])
  const options = useApi('/filters', {
    core,
    v: ver,
    ...(coreDims.branch && { branch: coreDims.branch }),
    ...(coreDims.office && { office: coreDims.office }),
    ...(coreDims.regional_manager && { regional_manager: coreDims.regional_manager }),
    ...(coreDims.manager && { manager: coreDims.manager }),
    ...(coreDims.supervisor && { supervisor: coreDims.supervisor }),
    ...(coreDims.region && { region: coreDims.region }),
    ...(coreDims.state && { state: coreDims.state }),
    ...(coreDims.city && { city: coreDims.city }),
    ...(coreDims.brand && { brand: coreDims.brand }),
    ...(coreDims.main_group && { main_group: coreDims.main_group }),
    ...(coreDims.sub_group && { sub_group: coreDims.sub_group }),
    ...(coreDims.product && { product: coreDims.product }),
    ...(coreDims.group && { group: coreDims.group }),
    ...(coreDims.grade && { grade: coreDims.grade }),
    ...(coreDims.sales_type && { sales_type: coreDims.sales_type }),
  }, reports)
  const [tick, setTick] = useState(0)
  const [tabVisible, setTabVisible] = useState(() => (typeof document === 'undefined' ? true : !document.hidden))
  useEffect(() => {
    if (typeof document === 'undefined') return undefined
    const onVis = () => setTabVisible(!document.hidden)
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])
  const biSync = useApi('/bi-sync/status', { core, t: tick }, Boolean(principal) && !mustChangePassword && tabVisible)
  const biData = biSync.data?.core && biSync.data.core !== core ? null : biSync.data
  const coreStats = biData?.core_stats
  const running = biData?.state === 'running' || biData?.state === 'staging'
  // Header date comes from the active core's own BI block; fall back to that core's DuckDB max date (never kg's date for ch).
  const coreMaxDate = coreStats?.max_invoice_date || biData?.max_invoice_date
  const lastDataDate = String(coreMaxDate ?? '').includes('/')
    ? coreMaxDate
    : (health?.last_data_date_by_core?.[core] ?? (core === 'kg' ? health?.last_data_date : undefined))
  const hasSuccess = coreStats?.last_successful_sync || biData?.last_successful_sync || (core === 'ch' && lastDataDate)
  const syncState = running ? 'running'
    : biData?.state === 'failed' ? 'failed'
    : biData?.configured !== false && hasSuccess ? 'ok' : 'never'
  const prevSync = useRef({ core, syncState })
  useEffect(() => {
    if (!tabVisible) return undefined
    const t = setInterval(() => setTick((n) => n + 1), running ? 3000 : 30000)
    return () => clearInterval(t)
  }, [running, tabVisible])
  useEffect(() => {
    if (prevSync.current.core !== core || syncState === 'running') {
      setSyncNotice('')
    } else if (prevSync.current.syncState === 'running' && syncState === 'ok') {
      setVer((n) => n + 1)
      setSyncNotice('داده‌ها مستقیماً از سرور مرکزی BI دریافت و با فرمول ۳گانه با موفقیت به‌روزرسانی شدند.')
    } else if (syncState === 'failed') {
      setSyncNotice('به‌روزرسانی مستقیم BI ناموفق بود؛ داده‌های قبلی حفظ شدند.')
    }
    prevSync.current = { core, syncState }
  }, [core, syncState])

  useEffect(() => {
    const on = () => {
      const n = initialState()
      hashDriven.current = n.core !== prevCore.current
      setRoute(pageFromHash())
      setCore(n.core)
      setMonth(n.month)
      setDims((d) => (JSON.stringify(d) === JSON.stringify(n.dims) ? d : n.dims))
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  useEffect(() => {
    // /data-health is admin-only (rbac.ADMIN_ONLY_PAGES); asking for it as a normal user 403s and would take the
    // whole Promise.all down, so it is fetched separately and its failure stays local to the health page.
    Promise.all([get('/health'), get('/meta')])
      .then(([h, m]) => { setHealth(h); setMeta(m); setError(null) })
      .catch(() => setError('اتصال به API برقرار نیست. بک‌اند باید روی پورت ۸۰۰۰ اجرا باشد.'))
    get('/calendar').then(setCal).catch(() => setCal(null))
  }, [ver, isAdmin])
  const selectedHealthCore = allowedCores.includes(healthCore) ? healthCore : allowedCores[0]
  const quality = useApi('/data-health', { core: selectedHealthCore, v: ver, refresh: qualityRev },
    isAdmin && page === 'health' && Boolean(selectedHealthCore))
  const startSync = () => {
    if (!isAdmin) return
    postJson('/admin/bi-sync/trigger', { core })
      .then(() => setTick((n) => n + 1))
      .catch(() => {
        if (core === 'ch') { setError('همگام‌سازی سرور BI زنجیره‌ای ممکن نشد.'); return }
        post('/sync')
          .then(() => setTick((n) => n + 1))
          .catch(() => setError('شروع به‌روزرسانی ممکن نشد.'))
      })
  }
  const firstCore = useRef(true)
  const prevCore = useRef(core)
  // Start on, and never stay on, a core the user is not allowed to see (also covers a ?core= in the hash).
  useEffect(() => {
    if (principal && allowedCores.length && !allowedCores.includes(core)) setCore(allowedCores[0])
  }, [principal, allowedCores, core])
  useEffect(() => {
    if (firstCore.current) { firstCore.current = false; return }
    if (prevCore.current !== core && !hashDriven.current) { setMonth(''); setDims({}) }
    hashDriven.current = false
    prevCore.current = core
  }, [core])

  const buildHash = (page, arg = '') => {
    const q = new URLSearchParams()
    if (core !== 'kg') q.set('core', core)
    if (month) q.set('month', month)
    Object.entries(coreDims).forEach(([k, v]) => q.set(k, v))
    const qs = q.toString()
    return `${page}${arg ? `/${encodeURIComponent(arg)}` : ''}${qs ? `?${qs}` : ''}`
  }
  const go = (page, arg = '') => { location.hash = buildHash(page, arg) }
  const openProfile = (by, key, office = '') => {
    if (by === 'visitor') {
      go('visitor', key)
    } else {
      go('profile', office ? `${by}~${key}~${office}` : `${by}~${key}`)
    }
  }
  const openCustomerQuick = (c) => {
    if (c) window.dispatchEvent(new CustomEvent('sr-quick-inspect', { detail: { customerCode: String(c) } }))
  }
  const p = useMemo(() => ({ core, ...(month ? monthRange(month) : {}), ...coreDims, v: ver }), [core, month, coreDims, ver])
  const partial = Boolean(health && health.status !== 'ready')
  const setDim = (k, v) => setDims((d) => {
    const n = { ...d }
    if (v) n[k] = v; else delete n[k]
    if (k === 'branch' && d.branch !== v) { delete n.region; delete n.state; delete n.city; delete n.office; delete n.manager; delete n.supervisor }
    if (k === 'regional_manager' && d.regional_manager !== v) {
      delete n.manager
      delete n.supervisor
    }
    if (k === 'manager' && d.manager !== v) {
      delete n.supervisor
      const mb = options.data?.manager_branches?.[v]
      if (v && mb) n.branch = mb
    }
    if (k === 'supervisor' && v && !n.branch) {
      const sb = options.data?.supervisor_branches?.[v]
      if (sb?.length === 1) n.branch = sb[0]
    }
    if (k === 'city' && d.city !== v) { delete n.state; delete n.region }
    if (k === 'brand' && d.brand !== v) { delete n.main_group; delete n.product; delete n.sub_group }
    if (k === 'main_group' && d.main_group !== v) { delete n.product; delete n.sub_group }
    return n
  })
  useEffect(() => {
    const data = options.data
    if (!data) return
    setDims((prev) => {
      let changed = false
      const next = { ...prev }
      for (const [k, val] of Object.entries(prev)) {
        if (!val || k === 'state' || k === 'reason') continue
        const opts = data[k]
        if (Array.isArray(opts) && !opts.includes(val)) {
          delete next[k]
          changed = true
        }
      }
      return changed ? next : prev
    })
  }, [options.data])
  useEffect(() => {
    if (!principal) return
    const next = `#${buildHash(page ?? '', arg)}`
    if (location.hash !== next) {
      if (!location.hash || location.hash === '#' || !canOpen(route.page)) {
        window.location.hash = next
      } else {
        history.replaceState(null, '', next)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [principal, core, month, coreDims, page, arg])
  if (!initialPrincipal && me.error) return <div className="exec-alert err" role="alert" dir="rtl">دریافت اطلاعات حساب ناموفق بود.</div>
  if (!principal) return <div className="banner" dir="rtl">در حال بارگذاری…</div>

  if (page === 'widget') {
    return <ErrorBoundary key={page}><Suspense fallback={pageLoading}><MobileWidgetView principal={principal} core={core} month={month} filters={targetFilters[core] || {}} onNavigate={go} onLogout={onLogout} /></Suspense></ErrorBoundary>
  }

  const title = page === 'admin' ? 'مدیریت کاربران و نقش‌ها' : page ? (NAV.find(([k]) => k === page)?.[1] ?? 'گزارش') : 'بدون دسترسی'
  const subtitle = page === 'chat'
    ? 'پرسش و پاسخ روی دادهٔ فروش · پاسخ‌ها فقط از هسته‌ها و شعب مجاز همین حساب خوانده می‌شوند'
    : page === 'knowledge_base'
    ? 'مستندات جامع سامانه، فرمول‌های شاخص‌ها، راهنمای صفحات و قوانین دسترسی'
    : page === 'admin'
    ? 'کاربران، نقش‌ها و گزارش رویدادهای سامانه'
    : !page
      ? 'برای این حساب صفحه‌ای فعال نشده است؛ با مدیر سامانه تماس بگیرید.'
    : page === 'target'
    ? 'پیشرفت فروش نسبت به تارگت ماهانه · مبالغ به ریال و شامل مالیات و عوارض'
    : page === 'customer_status'
    ? 'پایش جامع دیتابیس مشتریان، مشتریان اضافه شده، غیرفعال، موقت، در حال ویرایش و تحلیل وضعیت'
    : page === 'customer_metrics'
    ? 'سنجش شاخص‌های خرید، ریزش، بازگشت، ارزش طول عمر (CLV) و رفتار سبد فاکتورها'
    : page === 'vip_customers'
    ? 'پوشش، فروش خالص، تعداد کالا و مرجوعی مشتریان VIP و VIP+ به تفکیک سرپرست ترید، شعبه و گروه کالا'
    : page === 'business_managers'
    ? 'گزارش اختصاصی مدیران بیزینس · میانگین سطر فاکتور و میانگین فاکتور روزانه ویزیتور در مقایسه با کل سبد کالایی'
    : page === 'profile'
    ? `پروفایل جامع ۳۶۰ درجه شعب و دفاتر زیرمجموعه · دوره: ${month ? monthLabel(month) : 'همه ماه‌ها'} · مبالغ به ریال و شامل مالیات و عوارض`
    : page === 'returns'
      ? `دوره: ${month ? monthLabel(month) : 'همه ماه‌ها'} · حواله‌های پخش، مبالغ به ریال · جدا از ردیف‌های مرجوعی فروش (SR)`
      : `دوره: ${month ? monthLabel(month) : 'همه ماه‌ها'} · مبالغ به ریال و شامل مالیات و عوارض`

  if (mustChangePassword) {
    return (
      <Suspense fallback={pageLoading}>
        <ForcePasswordChangeModal
          principal={principal}
          onSuccess={() => {
            setPasswordChangedOverride(true)
            setVer((v) => v + 1)
          }}
          onLogout={onLogout}
        />
      </Suspense>
    )
  }

  return (
    <ErrorBoundary>
    <ExecShell
      page={page} arg={arg} onNavigate={go} core={core} cores={visibleCores} setCore={setCore} title={title} subtitle={subtitle}
      month={month} setMonth={setMonth} filters={options.data ?? {}} dims={coreDims} onFilterChange={setDim}
      onReset={() => { setMonth(''); setDims({}) }} showFilters={reports && !['health', 'customer', 'target', 'chat', 'knowledge_base', 'club_b2b', 'club_visitor', 'customer_metrics', 'vip_customers', 'business_managers', 'inventory'].includes(page)} hideMonth={['inactive', 'potential', 'customer_metrics', 'vip_customers', 'business_managers', 'inventory', 'chat', 'knowledge_base', 'club_b2b', 'club_visitor', 'target'].includes(page)}
      error={error} partial={partial} lastDataDate={lastDataDate} syncState={syncState} syncNotice={syncNotice} syncMessage={biData?.message} syncProgress={biData?.progress} onDismissNotice={() => setSyncNotice('')} onRefresh={startSync} onLogout={onLogout} user={principal.user}
      allowedPages={allowedPages} isAdmin={isAdmin} scopeMode={principal?.scope_mode || 'all'} canSync={isAdmin}
    >
      <ErrorBoundary key={page}>
        <Suspense fallback={pageLoading}>
        {page === 'admin' && isAdmin && <AdminPage initialTab={arg} />}
        {page === 'chat' && <ChatPage />}
        {page === 'knowledge_base' && <KnowledgeBasePage isAdmin={isAdmin} initialSlug={arg} />}
        {page in CLUB_KIND && reports && (principal.is_admin
          ? <ClubPage kind={CLUB_KIND[page]} core={core} arg={arg} />
          : CLUB_KIND[page] === 'visitor' ? <MyVisitorClub arg={arg} principal={principal} /> : <MyClub arg={arg} />)}
        {page && page !== 'admin' && !allowedCores.length && <div className="empty">برای این حساب هسته‌ای فعال نشده است.</div>}
        {reports && page !== 'admin' && <>
        {page === 'overview' && (
          <ExecutiveDashboard
            p={p}
            cal={cal}
            month={month}
            setMonth={setMonth}
            dims={coreDims}
            onFilterChange={setDim}
            filters={options.data ?? {}}
            onReset={() => { setMonth(''); setDims({}) }}
            onOpenReturns={() => go('returns')}
            onOpenTickets={() => go('tickets')}
            onNavigate={go}
            canFollowUp={canOpen('tickets')}
          />
        )}
        {page === 'trend' && <TrendPage p={p} branch={dims.branch} branches={options.data?.branch ?? []} onBranchChange={(b) => setDim('branch', b)} />}
        {page === 'monthly' && <MonthlyTrendPage p={p} branch={dims.branch} branches={options.data?.branch ?? []} onBranchChange={(b) => setDim('branch', b)} />}
          {page === 'target' && <TargetPage key={core} core={core} selectedMonth={month} onMonthChange={setMonth} selectedFilters={targetFilters[core] || {}} onFiltersChange={(next) => setTargetFilters((prev) => ({ ...prev, [core]: next }))} />}
        {page === 'growth' && <GrowthPage p={p} branch={dims.branch} branches={options.data?.branch ?? []} onBranchChange={(b) => setDim('branch', b)} />}
        {page === 'branch' && <BranchRegionPage key={core} p={p} openProfile={openProfile} openVisitor={(c) => go('visitor', c)} />}
        {page === 'product' && <ProductBrandPage p={p} openProfile={openProfile} />}
        {page === 'business_managers' && <BusinessManagersPage key={core} core={core} principal={principal} isAdmin={isAdmin} openVisitor={canOpen('visitor') ? (c) => go('visitor', c) : undefined} />}
        {page === 'profile' && <ProfilePage p={p} core={core} arg={arg} openProfile={openProfile} back={() => go('profile')} openCustomer={openCustomerQuick} openVisitor={canOpen('visitor') ? (c) => go('visitor', c) : undefined} openSupervisor={canOpen('supervisor') ? (name) => go('supervisor', `sales~${name}`) : undefined} openProduct={() => go('product')} />}
        {page === 'pareto' && <ParetoPage p={p} openCustomer={openCustomerQuick} openVisitor={(c) => go('visitor', c)} openProfile={openProfile} />}
        {page === 'visitor' && <VisitorPage p={p} code={arg} setCode={(c) => go('visitor', c)} openCustomer={openCustomerQuick} openReturns={(a) => go('returns', a)} />}
        {page === 'supervisor' && <SupervisorPage p={p} arg={arg} setArg={(c) => go('supervisor', c)} openCustomer={openCustomerQuick} openReturns={(a) => go('returns', a)} />}
        {page === 'returns' && <ReturnsPage key={core} p={p} arg={arg} setArg={(a) => go('returns', a)} openCustomer={openCustomerQuick} onReason={(v) => setDim('reason', v)} />}
        {page === 'quantity' && <QuantityPage p={p} />}
        {page === 'inventory' && <InventoryPage key={core} core={core} />}
        {page === 'invoice' && <InvoicePage p={p} />}
        {page === 'inactive' && <InactiveCustomersPage principal={principal} p={p} openCustomer={openCustomerQuick} openVisitor={(c) => go('visitor', c)} />}
        {page === 'potential' && <PotentialCustomersPage p={p} openCustomer={openCustomerQuick} openVisitor={(c) => go('visitor', c)} />}
        {page === 'customer_status' && <CustomerStatusPage p={p} month={month} setMonth={setMonth} openCustomer={openCustomerQuick} />}
        {page === 'customer_metrics' && <CustomerMetricsPage key={core} p={p} core={core} setCore={setCore} openCustomer={openCustomerQuick} />}
        {page === 'vip_customers' && <VipCustomersPage core={core} isAdmin={isAdmin} isVipStaff={!isAdmin} openCustomer={openCustomerQuick} openSupervisor={(kind, name) => go('supervisor', `${kind}~${name}`)} />}
        {page === 'customer' && <CustomerPage key={arg} core={core} code={arg} setCode={(c) => go('customer', c)} openReturns={(a) => go('returns', a)} />}
        {page === 'health' && <HealthPage health={health} meta={meta} quality={quality.data} qualityLoading={quality.loading} onRefreshQuality={() => setQualityRev(n => n + 1)} biSync={biSync} onTriggerBiSync={startSync} isAdmin={isAdmin} healthCore={selectedHealthCore} healthCores={visibleCores} onHealthCoreChange={setHealthCore} />}
        {page === 'tickets' && <TicketsPage isAdmin={!!principal?.is_admin} />}
        </>}
        </Suspense>
      </ErrorBoundary>
    </ExecShell>
    {shouldShowPasskeyOnboarding && (
      <Suspense fallback={null}>
        <PasskeyOnboardingModal
          me={principal}
          onEnrolled={(count, kind) => {
            const val = Math.max(1, Number(count || 1))
            if (kind === 'face') {
              setFaceCountOverride(val)
            } else {
              setPasskeyCountOverride(val)
            }
          }}
          onLogout={onLogout}
        />
      </Suspense>
    )}
    <ConfirmDialogHost />
    </ErrorBoundary>
  )
}
