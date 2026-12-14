/**
 * Role-aware, Core-aware & Page-contextual Tour Definitions (3-Layer Onboarding System).
 */

export const TOUR_VERSIONS = {
  welcome: 1,
  overview: 1,
  trend: 1,
  monthly: 1,
  growth: 1,
  target: 1,
  branch: 1,
  product: 1,
  business_managers: 1,
  profile: 1,
  pareto: 1,
  customer_status: 1,
  customer_metrics: 1,
  vip_customers: 1,
  inactive: 1,
  potential: 1,
  returns: 1,
  quantity: 1,
  inventory: 1,
  invoice: 1,
  customer: 1,
  visitor: 1,
  supervisor: 1,
  health: 1,
  tickets: 1,
  chat: 1,
  knowledge_base: 1,
  club_b2b: 1,
  club_visitor: 1,
  admin: 1,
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
      {
        id: 'ov-grid',
        selector: '[data-tour="overview-grid"]',
        title: 'بنتوگرید کارت‌های کلیدی و Pace شعب',
        body: 'در این شبکه شاخص‌های فروش، تعداد کالا، فاکتور، مشتریان و سرعت تحقق تارگت شعب را یکجا می‌بینید و با فعال‌کردن چیدمان شناور می‌توانید ترتیب کارت‌ها را شخصی‌سازی کنید.',
        placement: 'top',
      },
      {
        id: 'ov-observatory',
        selector: '[data-tour="overview-observatory"]',
        title: 'رصدخانه تحلیلی (Observatory)',
        body: 'با باز کردن این بخش به پرده مقایسه دو ماه پیاپی، جریان تبدیل ناخالص به خالص و ماتریس حرارتی فروش روزهای ماه دسترسی خواهید داشت.',
        placement: 'top',
      },
    ],
  },
  trend: {
    id: 'trend',
    title: 'راهنمای روند روزانه فروش',
    steps: [
      {
        id: 'tr-kpis',
        selector: '[data-tour="trend-kpis"]',
        title: '۴ شاخص کلیدی فروش روزانه',
        body: 'مجموع فروش دوره، تعداد روزهای دارای فاکتور، میانگین فروش روزانه و اوج فروش در یک نگاه برای رصد ریتم روزهای کاری.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'tr-chart',
        selector: '[data-tour="trend-chart"]',
        title: 'نمودار روند روزانه و جابه‌جایی معیار',
        body: 'روند فروش ریالی، تعداد کالا و خالص را روز به روز دنبال کنید؛ با کلیک روی هر روز یا فعال‌سازی فوکوس لنز، جزئیات دقیق آن روز نمایش داده می‌شود.',
        placement: 'bottom',
      },
      {
        id: 'tr-share',
        selector: '[data-tour="trend-share"]',
        title: 'سهم فروش در دوره انتخابی',
        body: 'توزیع سهم فروش را بر اساس شعبه، برند، گروه کالا یا ماه مقایسه کنید تا سهم هر واحد در فروش روزانه مشخص شود.',
        placement: 'bottom',
      },
      {
        id: 'tr-customers',
        selector: '[data-tour="trend-customers"]',
        title: 'جریان مشتریان روزانه و ریز جدول',
        body: 'تعداد خریداران یکتای هر روز کاری را ببینید و با دکمه نمایش جدول در بالای صفحه، ارقام دقیق تک‌تک روزها را بررسی کنید.',
        placement: 'top',
      },
    ],
  },
  monthly: {
    id: 'monthly',
    title: 'راهنمای روند ماهانه فروش',
    steps: [
      {
        id: 'mo-kpis',
        selector: '[data-tour="monthly-kpis"]',
        title: 'خلاصه فروش ناخالص، خالص و پروموشن',
        body: 'جمع فروش ناخالص و خالص تمام ماه‌ها، نسبت پروموشن، میانگین ماهانه و رکورد بیشترین ماه سال مالی در اینجا خلاصه شده‌اند.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'mo-chart',
        selector: '[data-tour="monthly-chart"]',
        title: 'مقایسه فروش ماه‌به‌ماه (ریالی / کارتن)',
        body: 'روند ماه‌های سال مالی ۱۴۰۵ را به‌صورت ناخالص، خالص یا تعدادی (میلیون قلم/کارتن) مقایسه و فصل‌پذیری فروش را رصد کنید.',
        placement: 'bottom',
      },
      {
        id: 'mo-share',
        selector: '[data-tour="monthly-share"]',
        title: 'سهم نسبی ماه‌ها و برش‌های تحلیلی',
        body: 'سهم هر ماه یا برش‌های شعبه‌ای و کالایی را در کل دوره ببینید.',
        placement: 'bottom',
      },
      {
        id: 'mo-flow',
        selector: '[data-tour="monthly-flow"]',
        title: 'روند فاکتور و مشتریان فعال ماهانه',
        body: 'همزمان تعداد فاکتورها و مشتریان یکتای فعال هر ماه را دنبال کنید تا مشخص شود رشد فروش از افزایش خریدار بوده یا حجم فاکتور.',
        placement: 'top',
      },
      {
        id: 'mo-table',
        selector: '[data-tour="monthly-table"]',
        title: 'جدول جامع عملکرد ماهانه',
        body: 'اعداد دقیق ناخالص، خالص، درصد پروموشن، رشد فاکتور، میانگین ارزش فاکتور و سهم از کل دوره برای هر ماه ثبت شده است.',
        placement: 'top',
      },
    ],
  },
  growth: {
    id: 'growth',
    title: 'راهنمای آنالیز رشد و افت',
    steps: [
      {
        id: 'gr-controls',
        selector: '[data-tour="growth-controls"]',
        title: 'انتخاب بازه مقایسه (ماه، فصل، هفته، نیم‌سال)',
        body: 'نوع دوره مقایسه را مشخص کنید؛ دوره‌های ناقص به‌صورت هوشمند با روزهای کاری معادل در دورهٔ قبل مقایسه می‌شوند تا خطای قضاوت رخ ندهد.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'gr-kpis',
        selector: '[data-tour="growth-kpis"]',
        title: 'کارت‌های نرخ رشد ریالی و تعدادی',
        body: 'نرخ رشد دوره جاری، دلتای ریالی و رشد حجم کالا در کنار بهترین و ضعیف‌ترین دوره عملکردی نمایش داده می‌شود.',
        placement: 'bottom',
      },
      {
        id: 'gr-chart',
        selector: '[data-tour="growth-chart"]',
        title: 'نمودار مقایسه‌ای جاری در برابر دورهٔ پایه',
        body: 'ستون‌های دورهٔ فعلی را در کنار هم‌بازهٔ قبلی (بر مبنای ریال یا تعداد کارتن) به شکل بصری مقایسه کنید.',
        placement: 'bottom',
      },
      {
        id: 'gr-matrix',
        selector: '[data-tour="growth-matrix"]',
        title: 'ماتریس تفصیلی رشد و افت دوره‌ها',
        body: 'در این جدول وضعیت تکمیل دوره، فروش عادی، خالص، رشد تعداد کالا، فاکتور، مشتری فعال و تغییر ریالی دقیق هر دوره را بررسی کنید.',
        placement: 'top',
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
        title: 'محور گزارش، سوئیچ ریالی/تعدادی و Drill-down',
        body: 'بین برش‌های شعبه، لاین، سرپرست، ویزیتور، برند و گروه جابه‌جا شوید؛ در هسته زنجیره‌ای می‌توانید تارگت ریالی و تعدادی را همزمان ببینید.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'tg-sim',
        selector: '[data-tour="target-simulator"]',
        title: 'شبیه‌ساز پایان ماه (What-If)',
        body: 'با باز کردن شبیه‌ساز، نرخ فروش روزانه مورد نیاز (Run Rate) تا پایان ماه و اثر افزایش پروموشن یا فروش روزانه را شبیه‌سازی کنید.',
        placement: 'bottom',
      },
      {
        id: 'tg-kpis',
        selector: '[data-tour="target-kpis"]',
        title: 'شاخص‌های هدف، تحقق فعلی و پیش‌بینی پایان ماه',
        body: 'هدف ماه، تحقق تا امروز، درصد انتظار زمانی بر اساس روزهای کاری سپری‌شده، فروش روزانه لازم و تخمین پایان ماه اینجا محاسبه می‌شود.',
        placement: 'bottom',
      },
      {
        id: 'tg-traj',
        selector: '[data-tour="target-trajectory"]',
        title: 'منحنی مسیر تحقق و فیلتر وضعیت واحدها',
        body: 'خط تحقق تجمعی را با خط انتظار مقایسه کنید؛ با کلیک روی کارت‌های وضعیت (پیشرو، نزدیک هدف، نیازمند پیگیری) جدول پایین فوراً فیلتر می‌شود.',
        placement: 'top',
      },
      {
        id: 'tg-table',
        selector: '[data-tour="target-table"]',
        title: 'جدول تفصیلی تارگت و دریل‌داون سطوح',
        body: 'در این جدول جستجو و مرتب‌سازی کنید؛ خط عمودی داخل نوار پیشرفت، سهم انتظار زمانی تا امروز را نشان می‌دهد و کلیک روی ردیف‌ها شما را به زیرسطوح می‌برد.',
        placement: 'top',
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
        title: 'تغییر بُعد جغرافیایی و جستجو',
        body: 'گزارش را در سطح شعبه، منطقه، ناحیه، شهر، سرپرست یا ویزیتور ببینید و با کادر جستجو مستقیماً واحد مورد نظر را پیدا کنید.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'br-map',
        selector: '[data-tour="branch-map"]',
        title: 'نقشه فضایی ایران و دوئل سر‌به‌سر شعب',
        body: 'عملکرد شعب را روی نقشه جغرافیایی ببینید، با دکمه مقایسه دو شعبه را در دوئل سر‌به‌سر بسنجید و روی نام هر شعبه برای ریز شدن کلیک کنید.',
        placement: 'bottom',
      },
      {
        id: 'br-kpis',
        selector: '[data-tour="branch-kpis"]',
        title: 'شاخص‌های کلیدی بُعد جغرافیایی',
        body: 'جمع فروش عادی و خالص، تعداد فاکتورها، مشتریان فعال و واحد صدرنشین در این بُعد نمایش داده می‌شوند.',
        placement: 'bottom',
      },
      {
        id: 'br-chart',
        selector: '[data-tour="branch-chart"]',
        title: 'رتبه‌بندی ۱۵ واحد برتر و پروفایل ۳۶۰ درجه',
        body: 'معیار نمودار را بین فروش ناخالص، خالص یا مشتریان فعال تغییر دهید و با کلیک روی میله‌ها یا ردیف جدول، وارد پروفایل ۳۶۰ درجه آن شعبه یا سرپرست شوید.',
        placement: 'top',
      },
    ],
  },
  product: {
    id: 'product',
    title: 'راهنمای کالا و برند',
    steps: [
      {
        id: 'pr-controls',
        selector: '[data-tour="product-controls"]',
        title: 'تغییر بُعد کالا و مسیر بازگشت Drill-down',
        body: 'فروش را بر اساس برند، گروه کالا، کالا یا نوع فروش تحلیل کنید و هنگام ریز شدن در یک برند، از مسیر بالای همین نوار به سطح قبل برگردید.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'pr-kpis',
        selector: '[data-tour="product-kpis"]',
        title: '۵ شاخص فروش، حجم کارتن و چرخه خرید',
        body: 'خرید تعدادی با ضریب رسمی، فروش ناخالص و خالص، تعداد فاکتور/مشتریان خریدار و میانگین فاصله زمانی تکرار خرید (چرخه خرید) اینجا نمایش داده می‌شود.',
        placement: 'bottom',
      },
      {
        id: 'pr-patterns',
        selector: '[data-tour="product-patterns"]',
        title: 'الگوی تواتر خرید، روند ماهانه و تخفیف',
        body: 'فراوانی دوره بازگشت مشتریان، نمودار خریداران و حجم ماهانه کالا و نسبت تخفیف/پروموشن هر ماه را در این سه کارت بررسی کنید.',
        placement: 'top',
      },
      {
        id: 'pr-ranking',
        selector: '[data-tour="product-ranking"]',
        title: '۲۰ کالای برتر و جدول تفصیلی زیرشاخه‌ها',
        body: 'با کلیک روی هر ستون نمودار یا سطر جدول، زیرشاخه‌های همان برند یا گروه کالایی به‌صورت آنی بارگذاری می‌شود.',
        placement: 'top',
      },
    ],
  },
  business_managers: {
    id: 'business_managers',
    title: 'راهنمای گزارش مدیران بیزینس',
    steps: [
      {
        id: 'bm-header',
        selector: '[data-tour="bm-header"]',
        title: 'حالت مقایسه، فیلترهای آبشاری و خروجی اکسل',
        body: 'گزارش را در حالت «مقایسه با کل سبد»، «فقط گروه من» یا «کل سبد» ببینید، بر اساس مدیر بیزینس/گروه کالایی/شعبه/سرپرست فیلتر کنید و خروجی اکسل بگیرید.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'bm-sum',
        selector: '[data-tour="bm-summary"]',
        title: 'مقایسه میانگین سطر فاکتور و فاکتور روزانه',
        body: 'دو شاخص کلیدی میانگین سطر در فاکتور و میانگین فاکتور روزانه ویزیتور برای گروه کالایی تحت مدیریت در برابر کل سبد شرکت محاسبه و مقایسه می‌شوند.',
        placement: 'bottom',
      },
      {
        id: 'bm-tabs',
        selector: '[data-tour="bm-tabs"]',
        title: 'تحلیل ویزیتورها، گروه‌های کالایی، شعب و روند ماهانه',
        body: 'بین ۴ تب تحلیلی جابه‌جا شوید تا عملکرد دقیق تک‌تک ویزیتورها، نفوذ گروه کالایی در شعب و روند ماهانه شاخص‌ها را بررسی کنید.',
        placement: 'top',
      },
    ],
  },
  profile: {
    id: 'profile',
    title: 'راهنمای پروفایل شعبه و دفتر',
    steps: [
      {
        id: 'pf-head',
        selector: '[data-tour="profile-header"], [data-tour="profile-directory"]',
        title: 'فهرست جامع شعب و سوییچر دفاتر زیرمجموعه',
        body: 'در نمای فهرست می‌توانید شعب و دفاتر زیرمجموعه (مانند دفاتر غرب و شرق تهران) را جستجو کنید و با انتخاب هر شعبه وارد پروفایل ۳۶۰ درجه آن شوید.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'pf-kpis',
        selector: '[data-tour="profile-kpis"]',
        title: '۱۲ شاخص عملکردی و تفکیک دفاتر زیرمجموعه',
        body: 'فروش عادی و خالص، حجم کارتن، میانگین سطر و ارزش فاکتور، مرجوعی، تخفیف و جدول سهم دفاتر زیرمجموعه در این بخش نمایش داده می‌شود.',
        placement: 'bottom',
      },
      {
        id: 'pf-charts',
        selector: '[data-tour="profile-charts"]',
        title: 'روند ماهانه/روزانه، سهم برندها و کادر فروش',
        body: 'ترکیب فروش بر اساس برند، گروه کالا و گرید مشتری به همراه جداول سرپرستان، ویزیتورها، مشتریان و کالاهای برتر با قابلیت کلیک برای ورود به پروفایل آن‌ها.',
        placement: 'top',
      },
    ],
  },
  pareto: {
    id: 'pareto',
    title: 'راهنمای تحلیل پارتو ۲۰/۸۰',
    steps: [
      {
        id: 'pa-ctrl',
        selector: '[data-tour="pareto-controls"]',
        title: 'انتخاب بُعد پارتو، معیار و آستانه (۵۰٪ تا ۹۰٪)',
        body: 'مشخص کنید پارتو روی مشتری، کالا، برند یا شعبه محاسبه شود؛ معیار (فروش عادی، خالص یا حجم کارتن) و آستانه هدف (پیش‌فرض ۸۰٪) را تنظیم کنید.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'pa-kpis',
        selector: '[data-tour="pareto-kpis"]',
        title: 'چند درصد از عوامل هسته فروش را می‌سازند؟',
        body: 'این کارت‌ها تعداد و درصد دقیق عوامل کلیدی (قانون ۸۰/۲۰) را نشان می‌دهند که سهم تعیین‌کننده در فروش کل دوره دارند.',
        placement: 'bottom',
      },
      {
        id: 'pa-chart',
        selector: '[data-tour="pareto-chart"]',
        title: 'نمودار ۲۰ عامل برتر و منحنی سهم تجمعی',
        body: 'ستون‌های سبز عوامل داخل آستانه پارتو را نمایش می‌دهند و نمودار دوم خط رشد سهم تجمعی تا آستانه انتخابی را ترسیم می‌کند.',
        placement: 'bottom',
      },
      {
        id: 'pa-table',
        selector: '[data-tour="pareto-table"]',
        title: 'جدول رتبه‌بندی و ورود مستقیم به پروفایل',
        body: 'ردیف‌های دارای نشان سبز جزو هسته پارتو هستند؛ روی هر مشتری، کالا، ویزیتور یا شعبه کلیک کنید تا پروفایل اختصاصی آن باز شود.',
        placement: 'top',
      },
    ],
  },
  customer_status: {
    id: 'customer_status',
    title: 'راهنمای وضعیت پایگاه مشتریان',
    steps: [
      {
        id: 'cs-filters',
        selector: '[data-tour="cust-status-filters"]',
        title: 'فیلترهای پایگاه Master Data مشتریان',
        body: 'کل پایگاه مشتریان (۸۴,۷۸۰+ رکورد) را بر اساس وضعیت ثبتی سیستم (فعال، ثبت موقت، غیرفعال، در حال ویرایش)، گرید و لاین فروش فیلتر کنید.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'cs-kpis',
        selector: '[data-tour="cust-status-kpis"]',
        title: '۸ شاخص کلیدی پوشش و ریزش پایگاه',
        body: 'تعداد کل مشتریان ثبت‌شده، مشتریان فعال، خریداران واقعی دوره، مشتریان جدید و درصد پوشش مشتریان فعال نسبت به دیتابیس اینجا نمایش داده می‌شود.',
        placement: 'bottom',
      },
      {
        id: 'cs-charts',
        selector: '[data-tour="cust-status-charts"]',
        title: 'جریان ماهانه جذب و ریزش، پوشش شعب و گریدها',
        body: 'مقایسه خریداران ماهانه با جذب جدید و غیرفعال‌شده‌ها، ترکیب وضعیت دیتابیس، نفوذ در هر شعبه و درصد پوشش بر اساس گرید اعتباری و لاین فروش.',
        placement: 'top',
      },
      {
        id: 'cs-table',
        selector: '[data-tour="cust-status-table"]',
        title: 'فهرست جامع مشتریان با ورود مستقیم به پرونده',
        body: 'نام یا کد هر مشتری را در جدول جستجو و مرتب‌سازی کنید و با کلیک روی آن وارد صفحه پروفایل کامل خرید مشتری شوید.',
        placement: 'top',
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
        title: 'انتخاب شاخص رفتاری از ۱۰ متریک کلیدی',
        body: 'روی هر یک از کارت‌های نرخ بازگشت، ریزش، مشتریان جدید، فاصله تکرار خرید، CLV، عمق سبد یا تخفیف کلیک کنید تا نمودارهای مقایسه روی آن شاخص تمرکز کنند.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'cm-ret',
        selector: '[data-tour="metrics-retention"]',
        title: 'تراز ماندگاری در برابر ریزش (Cohort Funnel)',
        body: 'تعداد خریداران دورهٔ قبل، مشتریان جدید جذب‌شده، مشتریان بازگشتی وفادار و ریزش‌کرده‌ها به همراه نوار توزیع نسبی نمایش داده می‌شود.',
        placement: 'bottom',
      },
      {
        id: 'cm-clv',
        selector: '[data-tour="metrics-clv"]',
        title: 'ارزش طول عمر مشتری (CLV) و کیفیت سبد سفارش',
        body: 'میانگین ارزش ریالی و تعدادی خرید به ازای هر مشتری، عمق سبد و تنوع قلم کالا در فاکتورهای دوره را بررسی کنید.',
        placement: 'bottom',
      },
      {
        id: 'cm-cohort',
        selector: '[data-tour="metrics-cohort"]',
        title: 'مقایسه شاخص بین برندها، شعب و مناطق',
        body: 'شاخص انتخاب‌شده را بین برترین برندها، گروه‌های کالایی، شعب و مناطق مقایسه کنید تا نقاط قوت و کانون‌های ریزش دقیق شناسایی شوند.',
        placement: 'top',
      },
    ],
  },
  vip_customers: {
    id: 'vip_customers',
    title: 'راهنمای مشتریان VIP',
    steps: [
      {
        id: 'vip-ctrl',
        selector: '[data-tour="vip-controls"]',
        title: 'سوئیچ ماتریس/فهرست و بروزرسانی لیست اکسل VIP',
        body: 'بین «ماتریس پوشش و فروش» و «فهرست مشتریان VIP» جابه‌جا شوید، فیلتر سرپرست/شعبه/وضعیت خرید را اعمال کنید و در صورت دسترسی، لیست جدید اکسل VIP را بارگزاری کنید.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'vip-spot',
        selector: '[data-tour="vip-spotlight"]',
        title: 'نمای ویژه مشتریان VIP، وضعیت ۶ KPI و سرپرستان ترید',
        body: 'درصد پوشش مشتریان +VIP و VIP، فروش خالص، مرجوعی، هشدار مشتریان خریدنکرده و عملکرد سرپرستان ترید با ورود سریع به پروفایل هرکدام.',
        placement: 'bottom',
      },
      {
        id: 'vip-mat',
        selector: '[data-tour="vip-matrix"]',
        title: 'ماتریس تفکیک گروه‌های کالایی و فهرست مشتریان',
        body: 'بر اساس سرپرست ترید، شعبه یا سرپرست فروش ردیف‌ها را گروه‌بندی کنید و با کلیک روی هر ردیف، پوشش و فروش خالص آن را در تک‌تک گروه‌های کالایی ببینید.',
        placement: 'top',
      },
    ],
  },
  inactive: {
    id: 'inactive',
    title: 'راهنمای مشتریان غیرفعال',
    steps: [
      {
        id: 'in-filt',
        selector: '[data-tour="inactive-filters"]',
        title: 'انتخاب بازه عدم خرید و دریافت خروجی اکسل',
        body: 'تعیین کنید مشتریانی که ۳۰، ۶۰، ۹۰ یا بیشتر از ۱۲۰ روز خرید نداشته‌اند نمایش داده شوند و لیست آن‌ها را به‌صورت مستقیم در اکسل دریافت کنید.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'in-kpis',
        selector: '[data-tour="inactive-kpis"]',
        title: 'تعداد مشتریان راکد و فروش از دست‌رفته',
        body: 'حجم مشتریان غیرفعال، درصد آن‌ها از کل مشتریان دارای سابقه و مبلغ فروش قبلی آن‌ها برای اولویت‌بندی بازگردانی نمایش داده می‌شود.',
        placement: 'bottom',
      },
      {
        id: 'in-tbl',
        selector: '[data-tour="inactive-table"]',
        title: 'تفکیک بر اساس آخرین ویزیتور و لیست مشتریان',
        body: 'با کلیک روی تعداد مشتریان غیرفعال هر ویزیتور، فهرست دقیق همان مشتریان را پایین صفحه ببینید یا با کلیک روی ردیف، پروفایل ویزیتور را باز کنید.',
        placement: 'top',
      },
    ],
  },
  potential: {
    id: 'potential',
    title: 'راهنمای مشتریان بالقوه',
    steps: [
      {
        id: 'pot-filt',
        selector: '[data-tour="potential-filters"]',
        title: 'رادار ریسک ریزش، پیشنهاد خرید (NBO) و بازه بررسی',
        body: 'مشتریانی که در آستانه بازگشت یا دارای خرید کم‌تواتر هستند را بر اساس بازه روز انتخابی شناسایی و برای تیم فروش اولویت‌بندی کنید.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'pot-kpis',
        selector: '[data-tour="potential-kpis"]',
        title: 'کارت‌های فرصت مشتریان در حال بازگشت و کم‌خرید',
        body: 'تعداد و ارزش فروش قبلی مشتریان بازگشتی در کنار مشتریان کم‌خرید فعال برای هدف‌گذاری افزایش تکرار سفارش.',
        placement: 'bottom',
      },
      {
        id: 'pot-tbls',
        selector: '[data-tour="potential-tables"]',
        title: 'جداول مشتریان در حال بازگشت و کم‌خرید فعال',
        body: 'با کلیک روی هر مشتری مستقیماً وارد پروفایل خرید و تاریخچه کالایی او شوید تا برنامه تماس یا ویزیت هدفمند بچینید.',
        placement: 'top',
      },
    ],
  },
  returns: {
    id: 'returns',
    title: 'راهنمای برگشتی حواله',
    steps: [
      {
        id: 'ret-ctrl',
        selector: '[data-tour="returns-controls"]',
        title: 'جابه‌جایی بُعد تحلیل (ماه، شعبه، علت) و فیلترها',
        body: 'برگشتی‌های مستقل حواله پخش را به تفکیک ماه، شعبه یا علت برگشت ببینید و با فیلتر علت برگشت یا وضعیت حواله داده‌ها را محدود کنید.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'ret-sum',
        selector: '[data-tour="returns-summary"]',
        title: 'رادار جاذبه مرجوعی و ۳ کانون اصلی نشت مالی',
        body: 'کل مبلغ و سهم برگشتی حواله را ببینید و با کلیک روی یکی از ۳ علت اصلی نشت، تمام نمودارها و جداول پایین روی همان علت فیلتر می‌شوند.',
        placement: 'bottom',
      },
      {
        id: 'ret-anl',
        selector: '[data-tour="returns-analysis"]',
        title: 'نمودار روند و رتبه‌بندی دلایل برگشت',
        body: 'سهم هر ماه، شعبه یا دلیل مرجوعی را در نمودار مقایسه کنید تا عوامل عملیاتی یا کیفیت کالا مشخص شود.',
        placement: 'top',
      },
      {
        id: 'ret-tbl',
        selector: '[data-tour="returns-tables"]',
        title: 'مشتریان و ویزیتورهای دارای بیشترین برگشتی و ریز حواله‌ها',
        body: '۱۵ مشتری و ۱۵ ویزیتور صدرنشین مرجوعی را همراه با جدول تفصیلی حواله‌های برگشتی بررسی و پیگیری کنید.',
        placement: 'top',
      },
    ],
  },
  quantity: {
    id: 'quantity',
    title: 'راهنمای تحلیل تعداد کالا',
    steps: [
      {
        id: 'qty-hero',
        selector: '[data-tour="quantity-hero"]',
        title: 'شاخص‌های حجمی رسمی با ضریب کارتن (unit_multiplier)',
        body: 'کلیه مقادیر تعدادی و کارتنی این صفحه بر مبنای ضریب تبدیل رسمی واحد فروش (`dim_sales_unit`) محاسبه و با آمار اکسل هم‌تراز شده‌اند.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'qty-grw',
        selector: '[data-tour="quantity-growth"]',
        title: 'روند و رشد حجم تعدادی ماهانه',
        body: 'رشد تعداد خالص فروش را بین ماه‌های مختلف مقایسه کنید تا تغییرات حجم فیزیکی فارغ از تغییر نرخ کالا دیده شود.',
        placement: 'bottom',
      },
      {
        id: 'qty-top',
        selector: '[data-tour="quantity-top"]',
        title: 'نمودار و جدول رتبه‌بندی ۲۰ کالای برتر از نظر تیراژ',
        body: 'پرتیراژترین کالاهای فروش رفته همراه با سهم از ۲۰ کالای برتر، فروش خالص و ریال به ازای هر واحد نمایش داده می‌شوند.',
        placement: 'top',
      },
    ],
  },
  inventory: {
    id: 'inventory',
    title: 'راهنمای موجودی انبارها',
    steps: [
      {
        id: 'inv-tabs',
        selector: '[data-tour="inventory-tabs"]',
        title: '۳ نمای تحلیلی: نمای کلی، پوشش موجودی و ماتریس',
        body: 'بین «نمای کلی و انبارها»، «پوشش موجودی و تارگت» (شناسایی کالاهای بحرانی زیر ۷ روز و راکد) و «ماتریس توزیع انبار × کالا» جابه‌جا شوید.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'inv-kpis',
        selector: '[data-tour="inventory-kpis"]',
        title: 'موجودی قابل فروش، ارزش تخمینی، رزرو و انبار ویژه',
        body: 'موجودی قابل فروش شعب به‌صورت کارتن از انبارهای رزرو، غیرقابل فروش، قیمت قدیم، کارخانه و امانی تفکیک می‌شود تا خطای تأمین رخ ندهد.',
        placement: 'bottom',
      },
      {
        id: 'inv-deck',
        selector: '[data-tour="inventory-deck"]',
        title: 'نمای ایزومتریک ۳بعدی و جدول انبارها/برندها',
        body: 'با کلیک روی هر انبار ایزومتریک یا ردیف جدول انبارها و برندها، تمام اقلام و کارت‌های صفحه بر اساس همان انبار یا برند فیلتر می‌شوند.',
        placement: 'top',
      },
    ],
  },
  invoice: {
    id: 'invoice',
    title: 'راهنمای تحلیل فاکتور',
    steps: [
      {
        id: 'invce-kpis',
        selector: '[data-tour="invoice-kpis"]',
        title: '۸ شاخص کلیدی تعداد، میانگین ارزش و عمق سطر فاکتور',
        body: 'تعداد فاکتورها، جمع فروش، میانگین ارزش هر فاکتور (AOV)، میانگین قلم در فاکتور، میانگین سطر و میانگین ریال هر سطر در این شبکه نمایش داده می‌شوند.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'invce-cmp',
        selector: '[data-tour="invoice-compare"]',
        title: 'مقایسه وضعیت فاکتورها با هم‌بازه ماه قبل',
        body: 'تغییر تعداد فاکتور، میانگین ارزش سبد و میانگین تعداد سطر فاکتور را در برابر هم‌روز ماه گذشته مقایسه کنید.',
        placement: 'bottom',
      },
      {
        id: 'invce-lines',
        selector: '[data-tour="invoice-lines"]',
        title: 'توزیع عمق سبد فاکتورها (یک‌قلمی تا چندقلمی)',
        body: 'ببینید چند درصد فاکتورها تک‌قلمی و چند درصد چندقلمی هستند و جداول کیفیت سبد سفارش را بررسی کنید.',
        placement: 'top',
      },
    ],
  },
  customer: {
    id: 'customer',
    title: 'راهنمای پروفایل مشتری',
    steps: [
      {
        id: 'cu-search',
        selector: '[data-tour="customer-search"]',
        title: 'فراخوانی پرونده کامل مشتری با کد یا لینک مستقیم',
        body: 'کد مشتری را اینجا وارد کنید (یا از صفحات پارتو، وضعیت مشتریان یا فاکتور روی نام مشتری کلیک کنید) تا پرونده ۳۶۰ درجه خرید او باز شود.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'cu-churn',
        selector: '[data-tour="customer-churn"]',
        title: 'رادار ریسک ریزش و پیشنهاد کالای بعدی (NBO)',
        body: 'سیستم به‌صورت هوشمند ریسک ریزش این مشتری و کالاهایی که احتمال خرید آن‌ها بالاست را برای تیم فروش پیشنهاد می‌دهد.',
        placement: 'bottom',
      },
      {
        id: 'cu-ident',
        selector: '[data-tour="customer-identity"]',
        title: 'هویت فروشگاه، گرید وفاداری و ویزیتور فعال',
        body: 'اطلاعات کامل تابلو، شعبه، شهر، ویزیتور مسئول، سطح گرید (VIP یا عادی)، تاریخ آخرین خرید و کارت‌های مالی مشتری.',
        placement: 'bottom',
      },
      {
        id: 'cu-hist',
        selector: '[data-tour="customer-history"]',
        title: 'الگوی خرید ماهانه، کالاها و برندهای خریداری‌شده',
        body: 'روند خرید ماه‌به‌ماه، فهرست ۱۵ کالای اصلی و سهم برندها در سبد خرید این مشتری را اینجا بررسی کنید.',
        placement: 'top',
      },
    ],
  },
  visitor: {
    id: 'visitor',
    title: 'راهنمای پروفایل ویزیتور',
    steps: [
      {
        id: 'vs-sum',
        selector: '[data-tour="visitor-summary"]',
        title: 'شاخص‌های عملکرد کلی یا هویت پروفایل ویزیتور',
        body: 'در نمای فهرست، ۶ شاخص عملکرد تمام ویزیتورها (شامل خرید پرسنلی و فروش بدون کد) و در نمای پروفایل، رتبه کشوری، انتخابگر روزهای ماه و آمار کامل همان ویزیتور نمایش داده می‌شود.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'vs-chart',
        selector: '[data-tour="visitor-chart"]',
        title: 'نمودار ۱۵ ویزیتور برتر / روند ماهانه و روزانه',
        body: 'در فهرست، رتبه‌بندی برترین ویزیتورها و در پرونده اختصاصی، روند فروش ماهانه و روزانه به همراه توزیع شعبه، برند و گرید مشتری را می‌بینید.',
        placement: 'bottom',
      },
      {
        id: 'vs-tbl',
        selector: '[data-tour="visitor-table"]',
        title: 'جدول ویزیتورها / فهرست مشتریان و کالاهای برتر',
        body: 'روی هر ردیف جدول ویزیتورها کلیک کنید تا وارد پروفایل اختصاصی او شوید، میانگین سطر فاکتور و فاکتور روزانه‌اش را ببینید و مشتریان و کالاهای برترش را بررسی کنید.',
        placement: 'top',
      },
    ],
  },
  supervisor: {
    id: 'supervisor',
    title: 'راهنمای پروفایل سرپرست',
    steps: [
      {
        id: 'sp-sum',
        selector: '[data-tour="supervisor-summary"]',
        title: 'شاخص‌های تیم فروش / پروفایل سرپرست',
        body: 'در نمای فهرست، ۶ KPI کل سرپرستان فروش و در نمای پرونده، آمار کامل یک سرپرست (فروش، حجم، میانگین سطر و فاکتور روزانه تیم، درصد تحقق تارگت و مرجوعی) نمایش داده می‌شود.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'sp-chart',
        selector: '[data-tour="supervisor-chart"]',
        title: 'نمودار ۱۵ سرپرست برتر / روند فروش سرپرست',
        body: 'مقایسه عملکرد سرپرستان فروش برتر یا نمودار روند ماهانه و روزانه تیم تحت مدیریت سرپرست انتخابی.',
        placement: 'bottom',
      },
      {
        id: 'sp-tbl',
        selector: '[data-tour="supervisor-table"]',
        title: 'جدول سرپرستان فروش، سرپرستان ترید و ویزیتورهای زیرمجموعه',
        body: 'روی ردیف هر سرپرست فروش یا سرپرست ترید (VIP) کلیک کنید تا ویزیتورها، مشتریان برتر و مقایسه تیمی او را مشاهده کنید.',
        placement: 'top',
      },
    ],
  },
  health: {
    id: 'health',
    title: 'راهنمای سلامت داده و سینک BI',
    steps: [
      {
        id: 'hl-tabs',
        selector: '[data-tour="health-tabs"]',
        title: 'فیلتر سریع بخش‌های سلامت و زیرساخت',
        body: 'بین نمای کامل یا بخش‌های تخصصی «پایپ‌لاین BI»، «فایل‌های دستی»، «سرویس ایجنت» و «لاگ و تشخیص» جابه‌جا شوید.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'hl-kpis',
        selector: '[data-tour="health-kpis"]',
        title: 'شاخص‌های صحت داده، پایپ‌لاین سینک و تجمیع',
        body: 'تعداد سطرهای تحلیلی، کنترل خطاهای بدون کد یا منفی، تاریخ آخرین همگام‌سازی خودکار با BI، دکمه همگام‌سازی فوری و وضعیت تجمیع فروش و مرجوعی.',
        placement: 'bottom',
      },
      {
        id: 'hl-up',
        selector: '[data-tour="health-uploads"]',
        title: 'بارگزاری مستقیم فایل‌های اکسل روی سرور',
        body: 'مدیران سامانه می‌توانند فایل‌های .xlsx (تارگت مویرگی و زنجیره‌ای، مدیر بیزینس، پرسنل، مرجوعی روزانه، مشتریان و کالا) را مستقیم آپلود و در DuckDB اعمال کنند.',
        placement: 'top',
      },
      {
        id: 'hl-ag',
        selector: '[data-tour="health-agent"]',
        title: 'تنظیمات سرویس ایجنت هوشمند و تست اتصال',
        body: 'پیکربندی آدرس و کلید مدل‌های هوش مصنوعی برای دستیار تحلیلی و بررسی زنده سلامت سرویس در این بخش قرار دارد.',
        placement: 'top',
      },
    ],
  },
  tickets: {
    id: 'tickets',
    title: 'راهنمای تیکت‌های پشتیبانی',
    steps: [
      {
        id: 'tk-create',
        selector: '[data-tour="tickets-create"], [data-tour="tickets-list"]',
        title: 'ثبت درخواست یا بررسی تیکت‌های پشتیبانی',
        body: 'کاربران از فرم ثبت تیکت جدید موضوع و شرح مشکل یا درخواست داده خود را ارسال می‌کنند؛ مدیران فهرست کامل تیکت‌های کاربران را اینجا می‌بینند.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'tk-list',
        selector: '[data-tour="tickets-list"]',
        title: 'فهرست تیکت‌ها و وضعیت پیگیری',
        body: 'روی هر تیکت کلیک کنید تا سوابق پیام‌ها باز شود؛ وضعیت باز، در حال بررسی یا بسته‌شدن هر تیکت با نشان رنگی مشخص است.',
        placement: 'bottom',
      },
      {
        id: 'tk-thread',
        selector: '[data-tour="tickets-thread"]',
        title: 'پنجره گفت‌وگو، ارسال پاسخ و بستن تیکت',
        body: 'پاسخ پشتیبانی و تاریخچه گفتگو در این پنل نمایش داده می‌شود و مدیر می‌تواند وضعیت تیکت را باز یا بسته کند.',
        placement: 'top',
      },
    ],
  },
  chat: {
    id: 'chat',
    title: 'راهنمای دستیار هوشمند فروش',
    steps: [
      {
        id: 'ch-models',
        selector: '[data-tour="chat-models"]',
        title: 'انتخاب مدل هوش مصنوعی و شروع گفت‌وگوی تازه',
        body: 'مدل تحلیلی مورد نظر را انتخاب کنید و هر زمان خواستید با دکمه «گفتگوی جدید» یک پرسش مستقل را آغاز کنید.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'ch-stream',
        selector: '[data-tour="chat-stream"]',
        title: 'فضای گفت‌وگو و نمونه‌سوال‌های آماده',
        body: 'دستیار هوشمند پاسخ‌ها را مستقیماً از داده‌های مجاز حساب شما در پایگاه داده تحلیل می‌کند؛ برای شروع می‌توانید یکی از سؤالات پیشنهادی را انتخاب کنید.',
        placement: 'bottom',
      },
      {
        id: 'ch-comp',
        selector: '[data-tour="chat-composer"]',
        title: 'ارسال سؤال فارسی یا استفاده از ورودی صوتی',
        body: 'سؤال خود درباره فروش، شعب، تارگت یا مشتریان را به فارسی بنویسید یا با دکمه میکروفون صوتی بپرسید (Enter ارسال و Shift+Enter خط جدید).',
        placement: 'top',
      },
    ],
  },
  knowledge_base: {
    id: 'knowledge_base',
    title: 'راهنمای پایگاه دانش',
    steps: [
      {
        id: 'kb-head',
        selector: '[data-tour="kb-header"]',
        title: 'جستجو در مستندات و ثبت مقاله جدید',
        body: 'در عنوان، متن و برچسب تمام راهنماهای سامانه جستجو کنید؛ مدیران سامانه می‌توانند از دکمه «مقاله جدید» مستندات تازه منتشر کنند.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'kb-cats',
        selector: '[data-tour="kb-categories"]',
        title: 'دسته‌بندی موضوعی مقالات و دستورالعمل‌ها',
        body: 'مقالات را بر اساس شروع کار، شاخص‌ها و فرمول‌ها، صفحات فروش، باشگاه‌ها یا راهنمای مدیریت فیلتر کنید.',
        placement: 'bottom',
      },
      {
        id: 'kb-read',
        selector: '[data-tour="kb-reader"]',
        title: 'فهرست مقالات و پنل مطالعه راهنما',
        body: 'هر مقاله را از ستون کناری انتخاب کنید تا متن کامل دستورالعمل‌ها، فرمول‌های محاسباتی و تاریخچه به‌روزرسانی آن را اینجا بخوانید.',
        placement: 'top',
      },
    ],
  },
  club_visitor: {
    id: 'club_visitor',
    title: 'راهنمای باشگاه ویزیتورها',
    steps: [
      {
        id: 'cv-adm-tabs',
        selector: '[data-tour="club-admin-tabs"]',
        title: 'مدیریت باشگاه ویزیتورها: نما، رتبه‌بندی و طرح‌ها',
        body: 'در نمای مدیریتی بین «نمای کلی و کارنامه»، «رتبه‌بندی امتیازات اعضا» و «تعریف و مدیریت طرح‌ها و جوایز» جابه‌جا شوید.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'cv-adm-rings',
        selector: '[data-tour="club-admin-rings"]',
        title: 'پودیوم برترین ویزیتورها و حلقه‌های تحقق',
        body: '۳ بازاریاب صدر جدول، توزیع سطوح طلایی/نقره‌ای/برنزی و شاخص‌های کلیدی فعالیت ویزیتورها در طرح فعال نمایش داده می‌شود.',
        placement: 'bottom',
      },
      {
        id: 'cv-adm-pts',
        selector: '[data-tour="club-admin-points"]',
        title: 'جدول امتیازات، نردبان تحقق و کارنامه تک‌تک ویزیتورها',
        body: 'با انتخاب طرح و کلیک روی هر ویزیتور در جدول رده‌بندی، کارنامه تفصیلی شاخص‌ها و امتیاز هر ماه او باز می‌شود.',
        placement: 'top',
      },
      {
        id: 'cv-rings',
        selector: '[data-tour="club-rings"]',
        title: 'حلقه‌های عملکرد و امتیاز زنده شما',
        body: 'وضعیت تحقق اهداف، پوشش مشتریان و امتیاز تخمینی ماه جاری در یک نگاه در اینجا نمایش داده می‌شود.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'cv-plan',
        selector: '[data-tour="club-plan"]',
        title: 'انتخاب طرح، قدم بعدی و کارنامه اختصاصی',
        body: 'بین طرح‌های جاری و قبلی جابه‌جا شوید، نزدیک‌ترین اقدام برای ارتقای امتیاز را ببینید و جزئیات پله‌به‌پله کارنامه خود را بررسی کنید.',
        placement: 'top',
      },
      {
        id: 'cv-egm',
        selector: '[data-tour="club-egm"]',
        title: 'ماموریت‌ها، پاداش‌ها و اقتصاد دوگانه باشگاه',
        body: 'ماموریت‌های فعال، تاریخچه سکه/امتیاز و فهرست جوایز قابل دریافت در این بخش قرار دارند.',
        placement: 'top',
      },
    ],
  },
  club_b2b: {
    id: 'club_b2b',
    title: 'راهنمای باشگاه مشتریان',
    steps: [
      {
        id: 'cb-adm-tabs',
        selector: '[data-tour="club-admin-tabs"]',
        title: 'مدیریت باشگاه مشتریان: نما، رتبه‌بندی و طرح‌ها',
        body: 'در پنل مدیریت باشگاه B2B می‌توانید نمای کلی اعضا، جدول امتیازات مشتریان و تعریف طرح‌های خطی یا پلکانی و جوایز را کنترل کنید.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'cb-adm-rings',
        selector: '[data-tour="club-admin-rings"]',
        title: 'فروشگاه‌های صدر جدول و حلقه‌های وفاداری',
        body: 'عملکرد ۳ مشتری برتر طرح، تفکیک سطوح طلایی تا برنزی و شاخص‌های تنوع برند و تکرار خرید اینجا خلاصه شده است.',
        placement: 'bottom',
      },
      {
        id: 'cb-adm-pts',
        selector: '[data-tour="club-admin-points"]',
        title: 'جدول امتیازات فروشگاه‌ها و جزئیات طرح',
        body: 'رتبه‌بندی امتیاز، فروش خالص و فاصله هر فروشگاه تا پله بعدی پاداش را در هر طرح مشاهده کنید.',
        placement: 'top',
      },
      {
        id: 'cb-rings',
        selector: '[data-tour="club-rings"]',
        title: 'حلقه‌های وفاداری و سطح فعلی',
        body: 'سطح فعلی شما (برنزی تا الماس) و میزان فاصله تا سطح بعدی همراه با تنوع و تکرار خرید نمایش داده می‌شود.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'cb-plan',
        selector: '[data-tour="club-plan"]',
        title: 'امتیاز طرح‌های جاری و تاریخچه ماهانه',
        body: 'جزئیات امتیازهای کسب‌شده در هر طرح، نمودار روند ماه‌به‌ماه و جدول تمام طرح‌های شما در این بخش قرار دارد.',
        placement: 'top',
      },
      {
        id: 'cb-egm',
        selector: '[data-tour="club-egm"]',
        title: 'چالش‌ها و جوایز وفاداری مشتریان',
        body: 'پاداش‌ها، سطح سکه‌ها و ماموریت‌های اختصاصی باشگاه مشتریان را در این قسمت دنبال کنید.',
        placement: 'top',
      },
    ],
  },
  admin: {
    id: 'admin',
    title: 'راهنمای مدیریت کاربران و دسترسی‌ها',
    steps: [
      {
        id: 'ad-tabs',
        selector: '[data-tour="admin-tabs"]',
        title: '۹ بخش مدیریت سامانه، امنیت و دسترسی‌ها',
        body: 'بین مدیریت کاربران کوپا، کاربران آنلاین، امنیت IP/دستگاه‌ها، اعلان‌های ورود، توکن‌های ویجت، نقش‌ها و دسترسی، دسترسی زنجیره‌ای، لاگ رویدادها و آمار تور جابه‌جا شوید.',
        placement: 'bottom',
        allowCenteredFallback: true,
      },
      {
        id: 'ad-content',
        selector: '[data-tour="admin-content"]',
        title: 'مدیریت کاربران، تفکیک RBAC و پایش پذیرش تور',
        body: 'کاربران را ایجاد، ویرایش، غیرفعال یا حذف کنید، سطوح دسترسی تک‌هسته‌ای یا مشترک نقش‌ها را تنظیم کنید و در تب «تور آموزشی» میزان مشارکت کاربران را ببینید.',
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
