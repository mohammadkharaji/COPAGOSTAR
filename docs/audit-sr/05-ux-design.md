# ممیزی تجربه کاربری (UX)، طراحی بصری، موبایل `360px` و اعتماد داده‌ای — نسخه پس از تحول (`2be0213`)

**شناسه کارگروه:** `TEAM 05 — World-Class Dashboard Design Council`  
**مبنای بررسی:**
1. بازرسی کامل سورس کد فرانت‌اند در کامیت `2be0213` (`frontend/src/*`)
2. **ممیزی زنده مرورگر (`copadash.amadehlaziz.com`) روی بیلد مستقرشده (`f8afe6a` & `2be0213`)** در دو نمای دسکتاپ (`1280×800`, Light & Dark) و موبایل (`360×800`) توسط ایجنت مرورگر (`c26f8de8`)

---

## بخش ۱: دستاوردهای تاییدشده در نسخه زنده (`2be0213`) در برابر وضعیت قبلی

ممیزی زنده مرورگر پس از استقرار `2be0213` موارد زیر را **تایید کرد (`Confirmed Live`)**:
- **۰ خطای کنسول، ۰ خطای CSP فونت `Vazirmatn` و ۰ خطای HTTP `>= 400`** در صفحات تست‌شده (شامل حل کامل کرش صفحه سفید `#meeting_report` و بازگشت پاسخ `HTTP 200` از `/api/admin/club/redemptions?kind=visitor` همراه با رندر بخش `صف تایید و تحویل جوایز درخواستی`).
- **رفع باگ لغو درخواست در `#overview` (`0` خطای `net::ERR_ABORTED`)** در رفت‌وآمد بین مسیرها، و رندر سالم `HoldingAndAlertsSection` و تیترهای KPI بدون بریدگی `...`.
- **حل باگ صفر بودن اعداد** در تب‌های `برند` / `کالا` صفحه `#product` (نمایش `۱۴٫۴۸` تریلیون ریال، `۳۹٬۰۸۴` مشتری، `۴۱۴` ویزیتور)، رفع ستون‌های تکراری `#returns`، رفع نمایش `#club_b2b` (نمایش `۹٬۴۴۹` عضو، `۱۲٬۸۰۰٬۴۷۹` امتیاز)، نمایش واحد `میلیارد ریال` در Top-3 صفحه `#club_visitor` و اصلاح برچسب `'کد ویزیتور: 185'` در `ReportCard`.
- **ریدایرکت‌های میراثی و تب‌های فضای کاری:** افقی‌شدن نوار تب فضای کاری (`flex-row`)، جاشدن متن «وضعیت مشتریان دیتابیس» در سایدبار و کارکرد صحیح `#pareto-prod`, `#club`, `#branch_brand`.
- **تطبیق افقی در موبایل `360×800`:** `bodyWidth` در صفحات `#overview`, `#product`, `#club_visitor`, `#inactive` برابر `350px` (`<= 360px` با **۰ اسکرول افقی صفحه**) و تبدیل خودکار جداول `ui.jsx:Table` به کارت‌های موبایل؛ همچنین کنترل‌های `< 44px` از ۱۴–۱۸ عدد به فقط ۱ دکمه آیکونی (`36×36px`) در تست نمونه کاهش یافته است.

---

## بخش ۲: باگ‌ها و نقص‌های بصری و تعاملی همچنان باز (`Open Defects Post-2be0213`)

با وجود پیشرفت‌های فوق، ممیزی کد و بررسی زنده موارد جدی زیر را در نسخه فعلی `2be0213` ثبت کرده است:

### ۲.۱ خطاهای اعتماد داده‌ای و واحدنمایی (`Data Trust Blockers` — اولویت P0)
1. **ابهام خطرناک ۱۰۰۰ برابری در اختصار `م.ر` / `م.ریال` (`Confirmed`):**
   - `ActivityRingsWidget.jsx:38-39` و `CustomerMetricsPage.jsx:588` برای مقادیر تقسیم بر `1e6` (**میلیون ریال**) از برچسب `م.ریال` استفاده می‌کنند.
   - همزمان `OverviewKPICards.jsx:155,258`، `HoldingAndAlertsSection.jsx:42`، `BranchRegionPage.jsx:516` و `ProductBrandPage.jsx:706` برای مقادیر تقسیم بر `1e9` (**میلیارد ریال**) از `م.ر` / `م. ریال` استفاده می‌کنند! یک مدیر هنگام مقایسه دو صفحه ممکن است یک عدد را ۱۰۰۰ برابر بزرگ‌تر یا کوچک‌تر بخواند.
2. **`CartonForecastCard` از اصلاحات `2be0213` جا مانده و واحد اشتباه دارد (`OverviewKPICards.jsx:469-562`, مخصوصاً `528-550`):**
   - این کارت همچنان از `flex items-baseline gap-1.5` بدون `flex-wrap` و `whitespace-nowrap` استفاده می‌کند و برچسب **`«قلم کالا»`** (`قلم کالا خالص برآوردی پایان ماه`، `میانگین قلم کالای خالص`) را روی تعدادی چاپ می‌کند که طبق قرارداد `unit_multiplier` با نام `cartons` از بک‌اند آمده است.
   - کارت همسایه `ForecastCard` (`241-265`) نیز داخل شبکه ۳ستونه (`~160px` عرض متن در `1280px`) کماکان فشرده است و در اسکرین‌شات زنده `step_210` برچسب `م.ر` چسبیده به حاشیه چپ دیده می‌شود.
3. **باگ رنگ همیشه-قرمز در وضعیت تارگت (`SalesOverview.jsx:112`, `HoldingAndAlertsSection.jsx:139`, `BranchRegionPage.jsx:361-362`):** کد فرانت‌اند `'on_track'` و `'watch'` را چک می‌کند در حالی که `target.py:61` مقادیر `'ahead'` و `'near'` را برمی‌گرداند؛ تمام نوارها و بج‌های تارگت قرمز نشان داده می‌شوند.
4. **کارت خرابی تاریخ در `CalendarStatusBar` (`OverviewKPICards.jsx:45,59`):** خواندن کلیدهای ناموجود `cal.today_label` و `cal.days_left`.

### ۲.۲ شکستگی لی‌اوت، نمودارهای کج و موبایل `360px` (اولویت P1)
1. **سرریز افقی اجباری در دو جدول کنار هم `ProductBrandPage.jsx:766-820` و `ui.jsx:250-251` (`Confirmed Live`):**
   - بخش‌های `ناهنجاری کالاها` و `سبد هم‌خریدی` در گرید `lg:grid-cols-2` بدون `min-w-0` قرار گرفته‌اند، در حالی که `ui.jsx:251` حداقل عرض `md:min-w-[820px]` را روی جدول اجبار می‌کند؛ بنابراین در عرض لپ‌تاپ (`1024px–1600px`) که هر ستون بین `460px–740px` است، هر دو جدول حتماً اسکرول افقی داخلی دارند (در ممیزی زنده خط `207` `browser_clean.md` نیز تایید شد).
2. **محور X بیست‌میله‌ای با چرخش `-28°` در ۶ صفحه (`Confirmed Live`):**
   - نمودارهای ۲۰ میله‌ای عمودی در `ProductBrandPage.jsx:685-701`، `ReturnsPage.jsx:588-590`، `ParetoPage.jsx:110`، `SupervisorPage.jsx:45`، `BranchRegionPage.jsx:731-745` و `CustomerMetricsPage.jsx:803` برچسب‌های فارسی طولانی را با زاویه `-25°` تا `-30°` کج می‌کنند که هم خوانایی را کاهش می‌دهد و هم با میله‌های کوتاه تداخل دارد (`browser_clean.md:206`). راه‌حل استاندارد برای Top-15/Top-20 فارسی استفاده از نمودار میله‌ای افقی (`BarChart layout="vertical"`) است.
3. **قرارگرفتن کارت تبلیغاتی قبل از فرم ورود در موبایل `360px` (`LoginPage.jsx:333,558`):**
   - باکس معرفی باشگاه‌ها `order-1 lg:order-2` و فرم ورود `order-2 lg:order-1` دارد؛ بنابراین در گوشی ۳۶۰ پیکسلی کاربر باید کل بخش معرفی را اسکرول کند تا به فیلدهای نام کاربری و رمز برسد.
4. **جداول خام `<table>` بدون کارت موبایل:** صفحات `BranchRegionPage.jsx:92,953`، `TargetPage.jsx:1081` و `VipCustomersPage.jsx` از کامپوننت ریسپانسیو `<Table>` در `ui.jsx` استفاده نمی‌کنند و در موبایل اسکرول افقی اجباری دارند.
5. **دکمه‌های کوچک‌تر از `44×44px` در ناوبری موبایل:** دکمه منوی هدر بالا (`ExecutiveDashboard.jsx:474-486`, `36×36px` در تست زنده) و دکمه بستن کشوی موبایل (`1148-1159`, `w-8 h-8` = `32px`) زیر استاندارد ۴۴ پیکسل اپل/WCAG هستند.

### ۲.۳ خوانایی تم روشن (WCAG Contrast)، CSS و تمیزی زبان (اولویت P1/P2)
1. **کنتراست ضعیف تم روشن با کلاس‌های `text-*-400` بدون `dark:`:** در `ClubPages.jsx` (دست‌کم ۱۰ نقطه)، `EgmClubPanel.jsx:65,72,82,111,177-184` و `CustomerStatusPage.jsx:378-522,908-946` رنگ‌های `text-emerald-400`, `text-amber-400`, `text-violet-400`, `text-cyan-400` و `bg-white/[0.05]` بدون پیشوند `dark:` روی پس‌زمینه سفید/روشن به کار رفته که متن را در نور روز ناخوانا می‌کند.
2. **قانون `!important` مخرب در `styles.css:1751-1779`:** سلکتور `[data-appearance="dark"] .apple-card p { color: #98989D !important; }` رنگ وضعیت (سبز/قرمز/کهربایی) هر `<p>` داخل `AppleCard` را در تم تاریک خنثی می‌کند.
3. **نشت عبارات انگلیسی و تاریخ لاتین/میلادی:** رشته‌هایی مثل `"Apple Activity"` (`ActivityRingsWidget.jsx:165`)، `"Cohort & Retention"` (`CustomerMetricsPage.jsx:186`)، `"(N04)"` (`ProductBrandPage.jsx:770`)، `"(Alert Center)"` (`HoldingAndAlertsSection.jsx:88`)، `"Rial+Vat"` (`OverviewCharts.jsx:336`)، تاریخ جلالی با ارقام لاتین در `ProductBrandPage.jsx:45-50`، زیررشته میلادی `slice(0, 10)` در `TargetPage.jsx:579` / `EgmClubPanel.jsx:213` و تابع `format.js:27` که جداکننده هزارگان را از تاریخ جلالی پاک می‌کند.

---

## بخش ۳: ممیزی معماری فرانت‌اند و اصول طراحی اطلاعات (Tufte / Few / Nielsen)

1. **تورم استایل‌شیت و کامپوننت‌های مونو‌لیت (`Tech/UX Debt`):**
   - `frontend/src/styles.css` به **۱٬۹۰۴ خط** رسیده و سه سیستم استایل رقیب (کلاس‌های قدیمی `.shell/.exec-*` + پلی‌فیل دستی Tailwind + `!important` تم تاریک) را با هم حمل می‌کند.
   - **۱۲ کامپوننت مونو‌لیت** بالای ۷۵۰ خط (`ExecutiveDashboard.jsx` ۱۳۷۷ خط، `TargetPage.jsx` ۱۲۸۲ خط، `ClubPages.jsx` ۱۱۴۰ خط، `AdminPage.jsx` ۱۱۳۷ خط، `BranchRegionPage.jsx` ۱۰۶۳ خط، `ReturnsPage.jsx` ۱۰۶۰ خط، `CustomerMetricsPage.jsx` ۹۹۵ خط، `CustomerStatusPage.jsx` ۹۷۵ خط، `MobileWidgetView.jsx` ۹۳۵ خط، `MonthlyTrend.jsx` ۹۱۰ خط، `DailyTrend.jsx` ۸۷۷ خط، `ProductBrandPage.jsx` ۸۲۷ خط) نگهداری را کند کرده‌اند.
2. **کد مرده `MobileWidgetView.jsx` (`935` خط) و `WidgetTokensTab`:** با اینکه `WIDGET_ENABLED = False` (`widget.py:24`) است، `App.jsx:31,319-321` هنوز آن را ایمپورت می‌کند و تبلیغ `/CopaSalesWidget.apk` و کد Scriptable را دارد.
3. **نقد اصول تافت و استیفن فیو (`Data-Ink & Cognitive Load`):**
   - **بمباران ۲۲+ کاشی KPI در `SalesOverview`:** نقض اصل سلسله‌مراتب بصری (`5–8` شاخص کلیدی بالای صفحه با Progressive Disclosure).
   - **دونات‌های چندبخشی + کدگذاری دوگانه (`Double Encoding`):** در `OverviewCharts.jsx:152`, `ReturnsPage.jsx:258` (با ۱۶ رنگ!), `BranchRegionPage.jsx:840`, `CustomerStatusPage.jsx:737` و `VisitorPage.jsx:28` دونات کنار نوارهای پیشرفت افقی همان اعداد را دو بار رسم می‌کند؛ جایگزینی با یک نمودار میله‌ای افقی مرتب‌شده (Sorted Horizontal Bar) نرخ Data-Ink را دو برابر می‌کند.
   - **Chartjunk تزئینی در کارت‌های قهرمان (`OverviewKPICards.jsx:93-113`):** هاله‌های نورانی و Sparkline کمرنگ پشت اعداد اصلی در کارت‌های Hero، کنتراست عدد را در موبایل و نور محیط کاهش می‌دهند.
   - **ناپدیدشدن بی‌صدای فیلتر سراسری (`App.jsx:348`):** پنهان‌شدن `OverviewHeader` در `customer_metrics` و `target` و ظهور نوارهای فیلتر محلی ناهمگام با `DynamicIslandHeader` مدل ذهنی کاربر را می‌شکند.
