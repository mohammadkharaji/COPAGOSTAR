import {
  Activity,
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  Crown,
  FileText,
  HeartPulse,
  LayoutDashboard,
  MapPin,
  Medal,
  MessageSquare,
  PackageSearch,
  Percent,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Store,
  Target,
  TrendingUp,
  Undo2,
  UserCheck,
  UserPlus,
  UserRound,
  UserX,
  Users,
} from 'lucide-react'

export const NAV = [
  ['overview', 'نمای کلی', LayoutDashboard], ['trend', 'روند روزانه', Activity], ['monthly', 'روند ماهانه', BarChart3],
  ['growth', 'آنالیز رشد و افت', Percent], ['target', 'تارگت', Target],
  ['branch', 'شعب و مناطق', MapPin], ['product', 'کالا و برند', ShoppingBag], ['business_managers', 'گزارش مدیران بیزینس', Briefcase], ['profile', 'پروفایل شعبه', Building2],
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

export const TAB_SHORT_LABEL = {
  trend: 'روند روزانه',
  monthly: 'روند ماهانه',
  growth: 'رشد و افت',
  invoice: 'تحلیل فاکتور',
  branch: 'شعب و مناطق',
  profile: 'پروفایل شعبه',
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

export const NAV_MAP = Object.fromEntries(NAV.map(([id, label, icon]) => [id, { id, label, icon }]))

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
      { id: 'branch', label: 'شعب', icon: MapPin, matchPages: ['branch', 'profile', 'supervisor', 'visitor'] },
      {
        id: 'vip_customers',
        label: 'VIP و مشتریان',
        icon: Crown,
        matchPages: ['vip_customers', 'customer_status', 'customer_metrics', 'inactive', 'potential', 'customer'],
      },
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
          { id: 'profile', label: 'پروفایل شعبه', icon: Building2 },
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
