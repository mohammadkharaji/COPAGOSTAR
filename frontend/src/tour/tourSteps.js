/**
 * Role-aware, Core-aware & Page-contextual Tour Definitions (3-Layer Onboarding System).
 */

export const TOUR_VERSIONS = {
  welcome: 1,
  overview: 1,
  target: 1,
  inventory: 1,
  customer_metrics: 1,
  returns: 1,
  business_managers: 1,
  branch: 1,
  club_visitor: 1,
  club_b2b: 1,
  whats_new: 1,
}

export const PAGE_KB_MAP = {
  overview: { slug: 'system-overview', title: 'آشنایی با سامانه و معماری داده‌ها' },
  trend: { slug: 'sales-analytics-pages', title: 'راهنمای صفحات تحلیل فروش' },
  monthly: { slug: 'sales-analytics-pages', title: 'راهنمای صفحات تحلیل فروش' },
  growth: { slug: 'sales-analytics-pages', title: 'راهنمای صفحات تحلیل فروش' },
  branch: { slug: 'sales-analytics-pages', title: 'راهنمای شعب و مناطق' },
  product: { slug: 'kpi-and-formulas', title: 'شاخص‌ها و ضریب کارتن' },
  profile: { slug: 'sales-analytics-pages', title: 'پروفایل ۳۶۰ درجه شعبه و برند' },
  pareto: { slug: 'sales-analytics-pages', title: 'راهنمای تحلیل پارتو ۲۰/۸۰' },
  invoice: { slug: 'kpi-and-formulas', title: 'شاخص‌های فاکتور و میانگین فروش' },
  quantity: { slug: 'target-and-returns', title: 'تحلیل تعداد کالا بر مبنای کارتن' },
  business_managers: { slug: 'kpi-and-formulas', title: 'شاخص‌های مدیران بیزینس' },
  inventory: { slug: 'data-health-and-sync', title: 'موجودی انبارها و سینک BI' },
  target: { slug: 'target-and-returns', title: 'زیرسیستم بودجه، تارگت و Run Rate' },
  returns: { slug: 'target-and-returns', title: 'تحلیل برگشتی حواله و دلایل مرجوعی' },
  customer_status: { slug: 'customer-analytics-guide', title: 'پایش وضعیت پایگاه مشتریان' },
  customer_metrics: { slug: 'customer-analytics-guide', title: 'شاخص‌های خرید، کوهورت و CLV' },
  inactive: { slug: 'customer-analytics-guide', title: 'تحلیل مشتریان غیرفعال و راکد' },
  potential: { slug: 'customer-analytics-guide', title: 'شناسایی مشتریان بالقوه' },
  vip_customers: { slug: 'customer-analytics-guide', title: 'تحلیل مشتریان VIP' },
  customer: { slug: 'customer-analytics-guide', title: 'پروفایل اختصاصی مشتری' },
  visitor: { slug: 'sales-analytics-pages', title: 'پروفایل عملکرد ویزیتور' },
  supervisor: { slug: 'sales-analytics-pages', title: 'پروفایل سرپرست فروش' },
  club_b2b: { slug: 'loyalty-clubs', title: 'راهنمای باشگاه مشتریان B2B' },
  club_visitor: { slug: 'loyalty-clubs', title: 'راهنمای باشگاه تیم فروش' },
  health: { slug: 'data-health-and-sync', title: 'سلامت داده و همگام‌سازی BI' },
  tickets: { slug: 'rbac-and-support', title: 'ثبت و پیگیری تیکت پشتیبانی' },
  chat: { slug: 'rbac-and-support', title: 'راهنمای دستیار هوشمند فروش' },
  admin: { slug: 'rbac-and-support', title: 'مدیریت دسترسی‌ها و نقش‌ها (RBAC)' },
  knowledge_base: { slug: 'system-overview', title: 'آشنایی با سامانه نبض فروش' },
}

export const WHATS_NEW_ITEMS = [
  {
    id: 'tour-3layer',
    badge: 'جدید',
    title: 'راهنمای ۳ لایه و همگام‌سازی هوشمند',
    desc: 'تور خوش‌آمدگویی متناسب با نقش شما، راهنمای کوتاه اختصاصی هر صفحه و اتصال مستقیم به مقالات پایگاه دانش از طریق دکمه (؟) در بالای صفحه.',
  },
  {
    id: 'inventory-deck',
    badge: 'تحلیلی',
    title: 'پایش موجودی انبارها و پوشش بحرانی',
    desc: 'تفکیک خودکار موجودی قابل فروش از انبارهای ویژه، هشدار اقلام بحرانی زیر ۷ روز و مقایسه دو هسته کوپا گستر و زنجیره‌ای.',
  },
  {
    id: 'focus-boardroom',
    badge: 'بهره‌وری',
    title: 'نمای فشرده ۵ ثانیه‌ای و حالت ارائه (Alt+P)',
    desc: 'تغییر چگالی کارت‌ها، باز کردن تمام‌صفحه نمودارها (Focus Lens) و حالت ارائه هیئت‌مدیره بدون نوارهای مزاحم.',
  },
]

export const PAGE_TOURS = {
  overview: {
    id: 'overview',
    title: 'راهنمای نمای کلی فروش',
    steps: [
      {
        id: 'ov-hero',
        selector: '[data-tour="overview-hero"]',
        title: 'کارت‌های اصلی فروش ریالی و تعدادی',
        body: 'فروش ناخالص شامل مالیات و عوارض (ریال) و مقایسه با ماه قبل را اینجا می‌بینید. مقادیر تعدادی با ضریب رسمی کارتن محاسبه می‌شوند.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'ov-actions',
        selector: '[data-tour="overview-actions"]',
        title: 'نمای فشرده، چیدمان شناور و دیده‌بان',
        body: 'با «نمای فشرده ۵ثانیه‌ای» فقط شاخص‌های حیاتی را ببینید، با «چیدمان شناور» کارت‌ها را جابه‌جا کنید و از «دیده‌بان زنده» گزارش روزانه و رادار ناهنجاری را باز کنید.',
        placement: 'bottom',
      },
    ],
  },
  target: {
    id: 'target',
    title: 'راهنمای بودجه و تارگت',
    steps: [
      {
        id: 'tg-axes',
        selector: '[data-tour="target-axes"]',
        title: 'برش‌های تحلیلی و کلیک برای Drill-down',
        body: 'می‌توانید تحقق بودجه را بر اساس شعبه، لاین، سرپرست، ویزیتور یا برند ببینید و با کلیک روی هر ردیف به سطح بعدی بروید.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'tg-sim',
        selector: '[data-tour="target-simulator"]',
        title: 'شبیه‌ساز پایان ماه (What-If)',
        body: 'با باز کردن شبیه‌ساز، نرخ فروش روزانه مورد نیاز (Run Rate) تا پایان ماه و سناریوهای تحقق ۱۰۰٪ را شبیه‌سازی کنید.',
        placement: 'bottom',
      },
    ],
  },
  inventory: {
    id: 'inventory',
    title: 'راهنمای موجودی انبارها',
    steps: [
      {
        id: 'inv-deck',
        selector: '[data-tour="inventory-deck"]',
        title: 'نمای ایزومتریک و تفکیک انبارهای ویژه',
        body: 'انبارهای غیرقابل فروش، قیمت قدیم، کارخانه و امانی از موجودی قابل فروش شعب جدا شده‌اند تا تصمیم‌گیری تأمین دقیق بماند.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'inv-tabs',
        selector: '[data-tour="inventory-tabs"]',
        title: 'پوشش موجودی و ماتریس شعبه-کالا',
        body: 'در تب «پوشش موجودی» کالاهای بحرانی (زیر ۷ روز)، بیش‌انباشت و راکد را رصد و خروجی CSV بگیرید.',
        placement: 'bottom',
      },
    ],
  },
  customer_metrics: {
    id: 'customer_metrics',
    title: 'راهنمای شاخص‌های خرید مشتریان',
    steps: [
      {
        id: 'cm-sel',
        selector: '[data-tour="metrics-selector"]',
        title: '۶ شاخص رفتاری خرید مشتریان',
        body: 'بین نرخ ریزش، نرخ بازگشت، CLV، میانگین حجم فاکتور و تنوع سبد جابه‌جا شوید تا سلامت پایگاه مشتریان را بسنجید.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'cm-cohort',
        selector: '[data-tour="metrics-cohort"]',
        title: 'تحلیل کوهورت و بخش‌بندی RFM',
        body: 'ماتریس بازگشت ماهانه مشتریان و دسته‌بندی RFM برای هدف‌گذاری کمپین‌های بازگشت در پایین صفحه قرار دارد.',
        placement: 'top',
      },
    ],
  },
  returns: {
    id: 'returns',
    title: 'راهنمای برگشتی حواله',
    steps: [
      {
        id: 'ret-sum',
        selector: '[data-tour="returns-summary"]',
        title: 'تحلیل مستقل مرجوعی‌های پخش',
        body: 'داده‌های برگشتی حواله جدا از فاکتورهای فروش بررسی می‌شوند تا درصد مرجوعی، علل اصلی و ویزیتورهای پرمرجوعی مشخص شود.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
    ],
  },
  business_managers: {
    id: 'business_managers',
    title: 'راهنمای گزارش مدیران بیزینس',
    steps: [
      {
        id: 'bm-sum',
        selector: '[data-tour="bm-summary"]',
        title: 'مقایسه سبد تحت مدیریت با کل سبد',
        body: 'دو شاخص میانگین سطر فاکتور و میانگین فاکتور روزانه ویزیتور برای گروه کالایی تحت مدیریت در برابر کل شرکت مقایسه می‌شوند.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
    ],
  },
  branch: {
    id: 'branch',
    title: 'راهنمای شعب و مناطق',
    steps: [
      {
        id: 'br-view',
        selector: '[data-tour="branch-view"]',
        title: 'پروفایل ۳۶۰ درجه شعب و دفاتر',
        body: 'روی هر شعبه یا دفتر کلیک کنید تا مستقیماً وارد پروفایل ۳۶۰ درجه، ویزیتورها و سهم برندهای همان شعبه شوید.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
    ],
  },
  club_visitor: {
    id: 'club_visitor',
    title: 'راهنمای باشگاه ویزیتورها',
    steps: [
      {
        id: 'cv-rings',
        selector: '[data-tour="club-rings"]',
        title: 'حلقه‌های عملکرد و امتیاز زنده',
        body: 'وضعیت تحقق اهداف، پوشش مشتریان و امتیاز تخمینی ماه جاری در یک نگاه در اینجا نمایش داده می‌شود.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'cv-plan',
        selector: '[data-tour="club-plan"]',
        title: 'طرح‌های فعال و جدول رده‌بندی',
        body: 'می‌توانید طرح‌های مختلف باشگاه، رتبه خود در شعبه و مشتریان خریدنکرده مسیر را بررسی کنید.',
        placement: 'top',
      },
    ],
  },
  club_b2b: {
    id: 'club_b2b',
    title: 'راهنمای باشگاه مشتریان',
    steps: [
      {
        id: 'cb-rings',
        selector: '[data-tour="club-rings"]',
        title: 'حلقه‌های وفاداری و سطح فعلی',
        body: 'سطح فعلی شما (برنزی تا الماس) و میزان فاصله تا سطح بعدی در این بخش نمایش داده می‌شود.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'cb-plan',
        selector: '[data-tour="club-plan"]',
        title: 'امتیاز طرح‌های جاری',
        body: 'جزئیات امتیازهای کسب‌شده در هر طرح و تاریخچه خرید دوره‌ای در این کارت قرار دارد.',
        placement: 'top',
      },
    ],
  },
}

/**
 * Build role-, core-, and viewport-filtered steps for the Welcome Tour.
 */
export function getWelcomeSteps({
  isRoleFocusedApp = false,
  core = 'kg',
  cores = {},
  allowedPages = null,
  isAdmin = false,
  isMobile = false,
} = {}) {
  const can = (pg) => isAdmin || !allowedPages || allowedPages.includes(pg)
  const coreCount = Object.keys(cores || {}).length

  if (isRoleFocusedApp) {
    const isVisitor = can('club_visitor')
    return [
      {
        id: 'focused-intro',
        selector: isMobile ? '[data-tour="mobile-dock"]' : '[data-tour="focused-nav"]',
        title: isVisitor ? 'به باشگاه فروش ویزیتورها خوش آمدید' : 'به باشگاه مشتریان کوپا گستر خوش آمدید',
        body: isVisitor
          ? 'این پنل اختصاصی برای پایش لحظه‌ای امتیازات، جایگاه شما در شعبه و پیگیری مشتریان مسیر طراحی شده است.'
          : 'در این پنل می‌توانید امتیازهای وفاداری، سطح فعلی و جزئیات طرح‌های فعال خود را مشاهده کنید.',
        placement: isMobile ? 'top' : 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'focused-rings',
        selector: '[data-tour="club-rings"]',
        title: 'حلقه‌های پیشرفت و وضعیت امتیاز',
        body: 'فاصله تا سطح بعدی و شاخص‌های کلیدی شما به‌صورت زنده از روی فاکتورهای ثبت‌شده به‌روزرسانی می‌شود.',
        placement: 'bottom',
      },
      {
        id: 'focused-plan',
        selector: '[data-tour="club-plan"]',
        title: 'جزئیات طرح‌ها و رتبه‌بندی',
        body: 'در این بخش جزئیات طرح جاری، روند ماهانه و فهرست مشتریان یا امتیازها را دنبال کنید.',
        placement: 'top',
      },
      {
        id: 'focused-help',
        selector: '[data-tour="help-trigger"]',
        title: 'راهنمای همیشگی و پشتیبانی',
        body: 'هر زمان نیاز داشتید، از دکمه (؟) می‌توانید همین تور را دوباره ببینید یا به راهنمای سامانه دسترسی داشته باشید.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
    ]
  }

  const steps = [
    {
      id: 'welcome-core',
      selector: '[data-tour="core-switcher"]',
      title: coreCount > 1 ? 'جابه‌جایی بین کوپا گستر و زنجیره‌ای' : 'هسته فروش و وضعیت همگام‌سازی',
      body: coreCount > 1
        ? 'از این کپسول بالا همیشه می‌توانید بین داده‌های پخش مویرگی (کوپا گستر) و فروشگاه‌های زنجیره‌ای جابه‌جا شوید و تاریخ آخرین داده را ببینید.'
        : `شما در هسته ${core === 'ch' ? 'فروشگاه‌های زنجیره‌ای' : 'کوپا گستر'} هستید. این کپسول تاریخ آخرین داده و سلامت اتصال به سرور BI را نشان می‌دهد.`,
      placement: 'bottom',
      allowCenteredFallback: true,
    },
    {
      id: 'welcome-nav',
      selector: isMobile ? '[data-tour="mobile-topbar-menu"]' : '[data-tour="sidebar-nav"]',
      title: isMobile ? 'دسترسی سریع به بخش‌ها' : 'منوی فضاهای کاری و پین کردن',
      body: isMobile
        ? 'از نوار پایین یا دکمه منو می‌توانید به گزارش‌های فروش، تارگت، مشتریان و موجودی انبار دسترسی سریع داشته باشید.'
        : 'تمام صفحات در ۸ فضای کاری دسته‌بندی شده‌اند. با نگه داشتن موس روی سایدبار باز می‌شود، با آیکون سنجاق ثابت می‌ماند و می‌توانید صفحات پرکاربرد را پین کنید.',
      placement: isMobile ? 'bottom' : 'left',
      expandSidebar: !isMobile,
    },
  ]

  if (document.querySelector('[data-tour="workspace-tabs"]')) {
    steps.push({
      id: 'welcome-wstabs',
      selector: '[data-tour="workspace-tabs"]',
      title: 'زیرتب‌های فضای کاری',
      body: 'در بخش‌هایی مثل فروش یا مشتریان، زیرگزارش‌های مرتبط به‌صورت تب‌های افقی در بالای صفحه قرار دارند.',
      placement: 'bottom',
    })
  }

  steps.push({
    id: 'welcome-filters',
    selector: '[data-tour="page-filters"]',
    title: 'فیلترهای آبشاری شعبه، ماه و پیشرفته',
    body: 'انتخاب شعبه، ماه یا باز کردن «فیلتر پیشرفته» تمام اعداد و نمودارهای صفحه را هماهنگ به‌روزرسانی می‌کند.',
    placement: 'bottom',
  })

  steps.push({
    id: 'welcome-tools',
    selector: '[data-tour="header-tools"]',
    title: 'ابزارهای حرفه‌ای و میانبر Ctrl+K',
    body: 'در منوی «ابزارها» به مرور ۶۰ ثانیه‌ای، تغییر چگالی نمایش، نماهای ذخیره‌شده و حالت ارائه هیئت‌مدیره (Alt+P) دسترسی دارید. با Ctrl+K به هر صفحه بپرید.',
    placement: 'bottom',
  })

  if (!isMobile && can('chat')) {
    steps.push({
      id: 'welcome-copilot',
      selector: '[data-tour="copilot-orb"]',
      title: 'همیار هوشمند و راهنمای صفحه (؟)',
      body: 'گوی هوشمند همیشه همراه شماست تا سؤال‌های تحلیلی بپرسید، و از دکمه (؟) در بالای صفحه می‌توانید تور اختصاصی هر بخش را اجرا کنید.',
      placement: 'top',
      allowCenteredFallback: true,
    })
  } else {
    steps.push({
      id: 'welcome-help',
      selector: '[data-tour="help-trigger"]',
      title: 'راهنمای این صفحه و پایگاه دانش',
      body: 'هر وقت در صفحه‌ای مثل تارگت یا انبارها به راهنمایی نیاز داشتید، روی دکمه (؟) کلیک کنید تا تور همان صفحه یا مقاله مرجع باز شود.',
      placement: 'bottom',
      allowCenteredFallback: true,
    })
  }

  return steps
}
