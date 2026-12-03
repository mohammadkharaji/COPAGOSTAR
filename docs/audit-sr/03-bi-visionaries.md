# 03 — ممیزی طراحی BI: چهار منظر (Tufte / Few / Samsung One UI / Musk)

- **تاریخ:** 2026-12-02
- **حوزه:** UI فرانت‌اند `D:/SR/frontend/src` (فقط خواندنی؛ هیچ کدی تغییر نکرد، هیچ سروری فراخوانی نشد).
- **روش:** خواندن کد + شمارش با grep + محاسبهٔ نسبت کنتراست WCAG با اسکریپت پایتون (فرمول luminance استاندارد). هر ادعا به فایل/خط ارجاع دارد. جملهٔ «از روی کد استنباط شده» یعنی **رندر ندیده‌ام**.
- **فایل‌های خوانده‌شده:** `styles.css`, `ui.jsx`, `App.jsx`, `api.js`, `index.html`, `AppearanceContext.jsx`, `ExecutiveDashboard.jsx` (خط 1–1100 و 1296–1333), `VisitorPage.jsx` (کامل), `overview/SalesOverview.jsx`, `overview/OverviewKPICards.jsx`, `overview/OverviewCharts.jsx` (بخش‌های اصلی), grep روی `trend/DailyTrend.jsx`, `monthly/MonthlyTrend.jsx`, `MobileWidgetView.jsx`, `ActivityRingsWidget.jsx`, `DynamicIslandHeader.jsx`, `AmbientCanvas.jsx`.

## فهرست «بررسی نشد» (Not checked)

1. **هیچ صفحه‌ای رندر نشد** (نه preview نه مرورگر). همهٔ ادعاهای «در ۳۶۰px»، «زیر نور آفتاب»، «همپوشانی برچسب» و «بریده‌شدن عدد» استنباط از کلاس‌های Tailwind است.
2. تعداد واقعی درخواست‌ها در Network panel و زمان first paint اندازه‌گیری نشد؛ عدد 17 درخواست از شمارش ایستای `useApi`/`get` است.
3. در دسترس‌بودن `fonts.googleapis.com` برای کاربران ایران بررسی نشد (فرض استنباطی).
4. `ClubPages.jsx`, `MyVisitorClub`, `SupervisorPage`, `CustomerStatusPage` (جز grep رنگ‌ها)، `GrowthAnalysis`, `TargetPage` خوانده نشدند.
5. دستگاه واقعی Samsung، TalkBack، حالت Increase contrast و Extra dim تست نشد.
6. دادهٔ استفاده از صفحه‌ها (page-view) موجود نبود؛ فهرست حذف/ادغام (Cut list) بر پایهٔ هم‌پوشانی کد است و باید با لاگ فعالیت (`AdminActivityTabs`) تأیید شود.
7. `.xlsx` و `data/` باز نشد؛ `node_modules`, `.venv`, `dist` باز نشد.

---

## الف) @Edward_Tufte — افزایش data-ink، حذف chartjunk

**T1 [Severity: High]** — اسپارک‌لاین جعلی در کارت قهرمان وقتی داده کم است
- محل: `overview/OverviewKPICards.jsx:82-84` (`[32, 45, 38, 58, 52, 68, 75, 92]`) و `:357-359` (`[28, 36, 33, 48, ...]`).
- شواهد: اگر `rows.length < 2` یک روند صعودی ساختگی با `stroke="#10B981"` رسم می‌شود؛ کاربر آن را فروش واقعی می‌خواند. در داشبورد مالی «lie factor» صفر باید باشد.
- راه‌حل: در نبود داده هیچ چیز رسم نشود (یا متن «داده کافی نیست»). | فاز: 1

**T2 [Severity: High]** — نمودار میله‌ای دو-محوره با سه واحد متفاوت
- محل: `monthly/MonthlyTrend.jsx:772-817` (`yAxisId="right"` برای تعداد فاکتور و مشتری فعال، `yAxisId="left"` برای تعداد کالا با tick بنفش `#A78BFA`)؛ مشابه `ProductBrandPage.jsx:575-603` (`unique_customers` در برابر `carton_qty`).
- شواهد: ارتفاع میله‌های کنار هم روی دو مقیاس مستقل است؛ مقایسهٔ بصری بی‌معنی است. `DailyTrend.jsx:621-668` همین مسئله را با تب (`activeTab`) درست حل کرده است.
- راه‌حل: همان الگوی تب یا سه small-multiple هم‌محور؛ حذف محور دوم. | فاز: 3

**T3 [Severity: Medium]** — دونات + لجند + نوار کوچک = سه‌بار کدگذاری یک درصد
- محل: `overview/OverviewCharts.jsx:150-214` (`SalesShareCard`: Pie + `<ul>` لجند + نوار `w-12 h-1.5` برای هر ردیف)، `VisitorPage.jsx:13-91` (`SplitPie`، سه بار در هر پروفایل: `:414-416`). در مجموع 8 فایل `<Pie>` دارند.
- شواهد: ۹ برش (۸ + «سایر») با ۹ رنگ؛ مقایسهٔ زاویه‌ها برای >۵ برش ضعیف است، درحالی‌که درصد عددی کنارش هست.
- راه‌حل: نوار افقی مرتب‌شده با یک رنگ و برچسب مستقیم؛ دونات فقط برای ≤3 بخش. | فاز: 3

**T4 [Severity: Medium]** — گرادیان روی میله‌ها و ناحیه‌ها اطلاعاتی حمل نمی‌کند
- محل: 48 خط `<linearGradient>` در 18 فایل؛ نمونه `VisitorPage.jsx:123-126` (`#10B981`→`#059669`)، `OverviewCharts.jsx:63-70` (`#22D3EE`→`#0891B2`)، `MonthlyTrend.jsx:746-757`.
- شواهد: تغییر روشنایی داخل یک میله ادراک طول را منحرف می‌کند و هیچ متغیری را کد نمی‌کند.
- راه‌حل: رنگ تخت (flat) برای Bar؛ برای Area فقط یک fill با opacity ثابت. | فاز: 3

**T5 [Severity: Medium]** — پیشرفت «روز کاری» سه بار رسم شده
- محل: `OverviewKPICards.jsx:32-76` (`CalendarStatusBar`: نوار + «سپری‌شده/باقی‌مانده»)، `:214-238` (حلقهٔ `ForecastCard` با `daysRatio`)، `:499-523` (حلقهٔ `CartonForecastCard` با همان `daysRatio`، فقط رنگ `#8B5CF6`).
- شواهد: دو حلقه یک کسر یکسان (`daysPassed/totalDays`) را نشان می‌دهند؛ حلقه پیشرفت زمان است نه فروش، پس data-ink واقعی ندارد.
- راه‌حل: یک نوار زمان؛ حلقه‌ها حذف؛ به‌جایش «فروش تجمعی در برابر مسیر هدف» (bullet chart). | فاز: 3

**T6 [Severity: Medium]** — تزئین پیرامون عدد
- محل: دایره‌های محو `blur-3xl` در `OverviewKPICards.jsx:94-99` و `:376-381`؛ سه orb با `blur-[120px]` و 600px در `AmbientCanvas.jsx:54-62`؛ `backdrop-blur-2xl` روی هر `AppleCard` (`ui.jsx:51`)؛ خط گرادیان بالای سایدبار (`ExecutiveDashboard.jsx:467`)؛ ایموجی 🥇🥈🥉⚠️ (`VisitorPage.jsx:209, 334, 430-432`).
- شواهد: هیچ‌کدام داده نیستند؛ ایموجی‌ها در هر OS شکل متفاوت دارند.
- راه‌حل: حذف orbها و blur؛ مدال رتبه با عدد/رنگ ساده. | فاز: 3

**T7 [Severity: Medium]** — چیپ آیکون روی هر کارت KPI
- محل: `ui.jsx:33-35` (`AppleKpiCard`), `OverviewKPICards.jsx:325-327` (`KpiGrid12`).
- شواهد: ۱۶ کارت، ۱۶ آیکون؛ آیکون یکسان برای معناهای متفاوت (`Boxes` برای سه شاخص تعدادی در `SalesOverview.jsx:130-144,217-243`؛ `UserCheck` برای «ویزیتور» و «مشتری خریدار»). آیکون اطلاعات اضافه نمی‌کند.
- راه‌حل: حذف چیپ؛ برچسب + عدد + دلتا. | فاز: 3

**T8 [Severity: Medium]** — مقیاس اسپارک‌لاین از min تا max نرمال می‌شود
- محل: `OverviewKPICards.jsx:10-13` (`range = max - min`, ارتفاع از کمینه شروع می‌شود).
- شواهد: تغییر ۲٪ مثل تغییر ۸۰٪ پرشیب دیده می‌شود (baseline بریده). در حالی‌که `BarChart/AreaChart`‌ها پیش‌فرض Recharts را با شروع از صفر دارند (`domain=` در هیچ‌جا تنظیم نشده، grep) و این خوب است.
- راه‌حل: اسپارک‌لاین یا از صفر شروع شود یا با خط مرجع/برچسب min-max نشان داده شود؛ یا کلاً حذف (جایش را T5 می‌گیرد). | فاز: 3

**T9 [Severity: Low]** — شبکهٔ خط‌چین (`strokeDasharray="3 3"`) در 33 جای `CartesianGrid`
- محل: `VisitorPage.jsx:128,370,400`، `OverviewCharts.jsx:72,349` و ... رنگ `#E5E5EA` روی سفید (نسبت 1.26:1، پس سبک است).
- شواهد: الگوی خط‌چین خودش بافت ایجاد می‌کند؛ با tooltip و برچسب محور، افزونه است.
- راه‌حل: خط پیوسته 1px کم‌رنگ، یا حذف شبکه و برچسب مستقیم برای ≤12 میله. | فاز: 3

**T10 [Severity: Low]** — گوشهٔ گرد و درخشش روی عناصر داده
- محل: `radius={[8, 8, 2, 2]}` (`MonthlyTrend.jsx:799`)، `shadow-[0_0_8px_#10B981]` روی نوار پیشرفت (`OverviewKPICards.jsx:65`) و نقطه‌های لجند (`DailyTrend.jsx:168,483-486`).
- شواهد: گوشهٔ گرد میلهٔ کوتاه را کوتاه‌تر نشان می‌دهد؛ glow صرفاً تزئین است.
- راه‌حل: radius 0–2؛ حذف glow. | فاز: 3

**T11 [Severity: Low]** — سه پیاده‌سازی متفاوت tooltip
- محل: `ui.jsx:96-125` (`ChartTip`), `DailyTrend.jsx` (`DailyChartTooltip`), `MonthlyTrend.jsx` (`MonthlyChartTooltip`), `contentStyle` درون‌خطی در `OverviewCharts.jsx:79-86,170-179`، `VisitorPage.jsx:42-51`؛ کلاس `.tip` در `styles.css:145-156`.
- شواهد: radius، پس‌زمینه و سایه یکسان نیست؛ بار شناختی بی‌دلیل.
- راه‌حل: یک `ChartTip` مشترک. | فاز: 3

---

## ب) @Stephen_Few — خوانایی در یک نگاه، نظم رنگ

### جدول معنای رنگ‌ها (واقعیت فعلی)

| رنگ | معناهای رقیب |
|---|---|
| emerald `#10B981` | برند و آیتم فعال منو (`ExecutiveDashboard.jsx:288-292`)، فروش خالص (`OverviewCharts.jsx:64`)، «مثبت» (`DeltaBadge`)، دکمهٔ CSV (`ui.jsx:212`)، تحقق تارگت (`ActivityRingsWidget.jsx:42`)، «خریداران» (`CustomerStatusPage.jsx:711`) |
| cyan `#06B6D4/#22D3EE` | فروش ناخالص (`OverviewCharts.jsx:68`)، مشتری فعال (`DailyTrend.jsx:658`, `MonthlyTrend.jsx:751`)، «اضافه‌شده» (`CustomerStatusPage.jsx:712`) |
| pink | مشتری فعال در KPI (`SalesOverview.jsx:168`) ← با cyan در نمودار تناقض دارد |
| violet `#8B5CF6` | تعداد کالا (`OverviewKPICards.jsx:387`, `DailyTrend.jsx:642`)، و «ویزیت موفق» در حلقه‌ها (`ActivityRingsWidget.jsx:53`) |
| amber `#F59E0B` | تعداد فاکتور (`MonthlyTrend.jsx:747`)، پروموشن (`OverviewKPICards.jsx:164`)، روز باقی‌مانده (`:59,262`)، ستون Customer Club (`ExecutiveDashboard.jsx:132`)، هشدار (`.banner`) |
| red/rose | بد (برگشتی) **و** تحقق تارگت (`SalesOverview.jsx:182`) |

**F1 [Severity: High]** — یک رنگ، چند معنا (جدول بالا)
- شواهد: «مشتری فعال» در یک صفحه pink و در صفحهٔ بعد cyan است؛ amber هم «فاکتور» است هم «پروموشن» هم «هشدار». کاربر باید هر صفحه رنگ‌ها را از نو یاد بگیرد.
- راه‌حل: نقشهٔ معنایی ثابت در یک فایل token: پول، تعداد کالا، مشتری، فاکتور، وضعیت‌های خوب/بد/خنثی؛ هر رنگ یک معنا. | فاز: 3

**F2 [Severity: High]** — رنگ قرمز برای شاخص غیرمنفی
- محل: `overview/SalesOverview.jsx:180-186` (`label: 'درصد تحقق تارگت'`, `tone: 'red'` → `TONE_CLASSES.red` = rose در `OverviewKPICards.jsx:283`).
- شواهد: پیشرفت به‌سمت هدف، مثبت است ولی چیپ قرمز «بد» را القا می‌کند؛ همین `tone: 'red'` برای «درصد برگشتی» (`:197`) که واقعاً بد است. معنای قرمز آلوده شده است.
- راه‌حل: کارت تارگت خنثی/teal با رنگ وضعیت محاسبه‌شده نسبت به pace (سبز ≥ مسیر، amber نزدیک، قرمز عقب). | فاز: 3

**F3 [Severity: High]** — سلسله‌مراتب مسطح؛ مهم‌ترین عمل‌محور در رتبه ۹ از ۱۲
- محل: ترتیب رندر `SalesOverview.jsx:267-343`: نوار تقویم → hero ریال (`text-5xl`) + پیش‌بینی → هدر «آمار فروش تعدادی» → hero تعداد (دومین `text-5xl`) + پیش‌بینی → 4 KPI تعدادی → 12 KPI → نمودارها → جدول.
- شواهد: عدد اول (فروش خالص) درست بزرگ‌ترین و اولین است (خوب)، اما دومین «قهرمان» با همان اندازه رقابت می‌کند؛ تحقق تارگت (KPI شمارهٔ ۹، `:180`) پایین‌تر از ۱۴ عدد دیگر دفن است؛ ۱۶ کارت همه یک اندازه (`text-lg xl:text-2xl`).
- راه‌حل: ردیف اول ۴ عدد: فروش خالص، تحقق تارگت/فاصله تا هدف، پیش‌بینی پایان ماه، درصد برگشتی؛ بقیه پشت «جزئیات». | فاز: 3

**F4 [Severity: High]** — شکست کنتراست متن (محاسبه‌شده)

| جفت | نسبت | محل |
|---|---|---|
| `#86868B` روی سفید | **3.62** | tickهای محور `VisitorPage.jsx:129-130,371-378,401-402`، `.tbl-count` در `ui.jsx:207` |
| slate-400 `#94A3B8` روی سفید | **2.56** | حالت خالی `VisitorPage.jsx:22`, `DeltaBadge` «—» `OverviewCharts.jsx:225` |
| سفید روی `#10B981` | **2.54** | تب فعال dock موبایل `ExecutiveDashboard.jsx:1014,1017,1024` (متن 10px) |
| emerald-600 `#059669` روی سفید | **3.77** | واحد «ریال» `OverviewKPICards.jsx:141` (12px در موبایل) |
| amber-600 `#D97706` روی سفید | **3.19** | «باقی‌مانده» `OverviewKPICards.jsx:59` (12px) |
| slate-500 `#64748B` روی `#0F1412` (تیره) | **3.91** | tick نمودار تیره `OverviewCharts.jsx:73-74` |
| `--saffron #e4a53a` روی سفید | **2.16** | حلقهٔ focus سراسری `styles.css:80` (زیر حداقل 3:1) |
| `--saffron-deep #b87a12` روی `--paper` | **3.34** | `.eyebrow` 13px bold `styles.css:101` |

- جفت‌های **قبول**: `--ink #10253f` روی سفید 15.46؛ `--muted #5d6f7f` روی سفید 5.19؛ `#475569` روی سفید 7.58؛ slate-400 روی `#0F1412` 7.25؛ `#34D399` روی `#0F1412` 9.67؛ `--ink-dim #9fb0c3` روی `--ink` 6.97.
- راه‌حل: `#86868B`→`#5d6f7f`؛ سفید روی `#047857` (5.48) برای dock؛ emerald-700 `#047857` (5.48) و amber-700 `#B45309` (5.02) در تم روشن؛ tick تیره حداقل slate-400. | فاز: 3

**F5 [Severity: Medium]** — ایمنی کوررنگی: رنگ‌های هم‌روشنایی فقط با hue تفکیک می‌شوند
- شواهد (محاسبه): `--teal #2f9a88` در برابر `--neg #b4443a` نسبت روشنایی **1.59**؛ teal در برابر `--saffron #e4a53a` **1.60**؛ `#10B981` در برابر `#EF4444` **1.48**؛ `#F59E0B` در برابر `#F43F5E` **1.71**؛ `#10B981` در برابر `#06B6D4` **1.04**. میله‌های مجاور «خریداران/اضافه‌شده/ریزشی» (`CustomerStatusPage.jsx:711-713`) و «تخفیف/پروموشن» (`ProductBrandPage.jsx:659-660`) فقط با hue تفکیک می‌شوند. (از روی کد؛ شبیه‌سازی CVD نشده.)
- خوب: دلتای hero هم رنگ دارد هم ▲/▼ (`OverviewKPICards.jsx:128`) و `DeltaBadge` آیکون دارد.
- راه‌حل: جفت وضعیت را از نظر روشنایی جدا کنید (مثلاً teal تیره `#0F766E` در برابر saffron `#E4A53A` = 2.54:1، یعنی بهتر از 1.60 فعلی ولی هنوز نیازمند برچسب مستقیم یا شکل) یا برچسب مستقیم/الگو؛ پروتکل ▲▼ را به همهٔ نمودارهای وضعیت تعمیم دهید. | فاز: 3

**F6 [Severity: Medium]** — دو سیستم token، یکی از آن‌ها بی‌استفاده؛ انحراف از CLAUDE.md
- شواهد: `var(--saffron|petrol|teal|neg|ink|paper)` فقط در `styles.css` (73 مورد) و **صفر** بار در JSX. UI واقعی با کلاس‌های Tailwind و تناوب `isDark ? 'text-emerald-400' : 'text-emerald-700'` ساخته شده. CLAUDE.md «نشانگر فعال زعفرانی» و «کارت KPI با بردر رنگی بالا» را ادعا می‌کند، اما نشانگر فعال emerald است (`ExecutiveDashboard.jsx:290,349`) و کامپوننت `Kpi` با `box-shadow: inset 0 4px 0 var(--accent)` (`ui.jsx:85`, `styles.css:112`) هیچ مصرف‌کننده‌ای ندارد (grep `<Kpi`). در تم تیره فقط `--ink/--line/--muted/--card` بازتعریف می‌شوند (`styles.css:643-648`)؛ `--neg #b4443a` روی `#0F1412` = 3.39، روی `#1C1C1E` = 3.10 و هیچ نسخهٔ تیره ندارد.
- راه‌حل: یا CLAUDE.md را به واقعیت (emerald/Apple) به‌روز کنید یا tokenها را در Tailwind `@theme` نگاشت کنید؛ برای هر token جفت light/dark تعریف شود. | فاز: 3

**F7 [Severity: Medium]** — چهار پالت دسته‌ای متفاوت، و ۹ دسته بیش از حد
- محل: `OverviewCharts.jsx:22` (emerald اول)، `DailyTrend.jsx:46-54`، `MonthlyTrend.jsx:47-55` (مشابه)، `VisitorPage.jsx:9` (`#2563eb, #0f766e, ... #ef4444, #94a3b8`).
- شواهد: یک شعبه در Overview و در پروفایل ویزیتور رنگ متفاوت می‌گیرد؛ `#10B981/#14B8A6/#06B6D4` تقریباً یکی هستند (1.02–1.04)؛ در پالت ویزیتور برش هشتم قرمز `#ef4444` است که «بد» می‌خواند.
- راه‌حل: حداکثر 5 رنگ + خاکستری «سایر»، قرمز/سبز رزرو وضعیت؛ نگاشت ثابت entity→رنگ. | فاز: 3

**F8 [Severity: Medium]** — «—» برای «در حال بارگذاری»، «بدون داده» و «صفر» یکسان است
- محل: `OverviewKPICards.jsx:141` (`o ? fa(o.net_rial) : '—'`)، `SalesOverview.jsx:126,184`; فقط `ForecastCard` متن «در حال بارگذاری…» دارد (`:193`).
- شواهد: عدد 5xl وسط بارگذاری خط تیره است؛ کاربر نمی‌داند عدد نیامده یا صفر است.
- راه‌حل: skeleton هم‌اندازه برای loading؛ «بدون داده» جدا. | فاز: 2

**F9 [Severity: Low]** — چند پس‌زمینهٔ تیرهٔ ناهمگن
- شواهد: `#0B0C10` (`ExecutiveDashboard.jsx:397`)، `--executive-bg #090C0B` (`styles.css:29`)، `#060911` (`styles.css:77`)، manifest `#0B111E`. کارت `#0F1412` روی `#0B0C10` فقط 1.05:1 و تنها با بردر 6٪ سفید جدا می‌شود (کارت‌ها در تیره تقریباً «ذوب» می‌شوند؛ از روی کد).
- راه‌حل: یک `--bg-dark` و کارت با تفاوت روشنایی ≥ 1.15 یا بردر 10٪. | فاز: 3

---

## ج) @Samsung_OneUI_Mobile — پنل ویزیتور با یک دست، زیر آفتاب، 360px

> نکتهٔ مسیر: breakpointها در کد `sm:640 / md:768 / lg:1024 / xl:1280` هستند؛ در 360px همهٔ استایل‌ها «پایه» (بدون پیشوند) می‌شوند. دَک/نوار بالا فقط زیر `lg` دیده می‌شوند (`lg:!hidden`، `ExecutiveDashboard.jsx:408,994`). همهٔ موارد این بخش استنباط از کد است، نه رندر.

**S1 [Severity: High]** — هدف‌های لمسی زیر 44px
- محل و اندازهٔ تقریبی (ارتفاع = line-height + padding): دکمهٔ CSV `px-3.5 py-1.5 text-xs` ≈ 28px (`ui.jsx:212`)؛ صفحه‌بندی `px-3 py-1.5 text-xs` ≈ 28px (`ui.jsx:257,263`)؛ تب‌های «سهم از فروش» `px-2.5 py-1 text-xs` ≈ 26px (`OverviewCharts.jsx:138`)؛ «بازگشت به فهرست» `px-4 py-2.5 text-xs` ≈ 36px (`VisitorPage.jsx:281`)؛ چیپ‌های DynamicIsland `px-3 py-1 text-[11px]` ≈ 26px (`DynamicIslandHeader.jsx:169`)؛ پاک‌کردن جستجو `p-0.5` ≈ 17px (`ExecutiveDashboard.jsx:541`)؛ دکمهٔ منوی نوار بالا `p-2`+آیکون 18px = 34px (`:433`)؛ دکمهٔ sort هدر جدول بدون padding (`ui.jsx:225`).
- راه‌حل: قانون سراسری `@media (pointer: coarse){ button,[role=tab],select,input{ min-height:44px } }` و `min-w-11`. | فاز: 3

**S2 [Severity: High]** — عمل اصلی در منطقهٔ شست نیست؛ صفحهٔ پروفایل بسیار بلند است
- محل: دکمهٔ بازگشت بالای hero (`VisitorPage.jsx:278-288`)؛ نوار بالای موبایل فاقد فلش بازگشت (`ExecutiveDashboard.jsx:406-443`).
- شواهد: ترتیب صفحه: hero + ۴ کارت متادیتا + ۱۳ کارت KPI در شبکهٔ ۲ستونه (≈۷ ردیف، `:342`) + ۲ نمودار `h-72` زیر هم + ۳ دونات زیر هم + ۲ جدول + کارت مرجوعی؛ استنباطاً چند هزار پیکسل. هیچ عنصر sticky/پایین ندارد.
- راه‌حل: «بازگشت» به‌صورت FAB یا آیتم زمینه‌ای بالای dock؛ KPIها در swipe افقی یا ۴ عدد کلیدی + «بیشتر». | فاز: 3

**S3 [Severity: High]** — فونت‌های 9–11px برای فارسی
- محل: 222 خط در 38 فایل با `text-[9–10.5px]`؛ کلیدی: برچسب dock `text-[10px]` (`ExecutiveDashboard.jsx:1024,1048`)، واحد KPI `text-[10px] sm:text-[11px]` (`ui.jsx:39`)، سرستون جدول 10px و سلول 11.5px (`styles.css:353`)، `text-[10px]` متن توضیح پیش‌بینی (`OverviewKPICards.jsx:268`).
- شواهد: نقطه‌های حروف فارسی در 10px زیر آفتاب و با blur ادغام می‌شوند. معیار One UI: متن بدنه ≥14sp، ثانویه ≥12.
- راه‌حل: کف 12px؛ جدول 13px؛ پایهٔ بدنه 14–15px (بدنه فعلاً 15px، `styles.css:74` درست است). | فاز: 3

**S4 [Severity: High]** — جدول `min-w-[900px]` در 360px
- محل: `ui.jsx:220`؛ جدول ویزیتورها 13 ستون (`VisitorPage.jsx:140-153`).
- شواهد: حدود 2.5 عرض صفحه اسکرول افقی؛ «فروش عادی» ستون ۵ است و در نمای اول دیده نمی‌شود؛ ستون اول چسبان نیست؛ ردیف فقط با `onClick` روی `<tr>` (`ui.jsx:235`) بدون `role/tabIndex` → TalkBack آن را نمی‌خواند.
- راه‌حل: زیر 640px هر ردیف یک کارت (نام، فروش، سهم، مرجوعی٪) با لمس کل کارت؛ جدول کامل پشت «نمای جدول». | فاز: 3

**S5 [Severity: High]** — شرایط نور آفتاب: پیش‌فرض تیره، بدون گزینهٔ کنتراست بالا
- محل: `AppearanceContext.jsx:7,25` (پیش‌فرض dark حتی با OS روشن)؛ `VALID_MODES = ['light','dark']` (`:4`) پس شنوندهٔ `prefers-color-scheme` (`:34-53`) و `isSystem` عملاً مرده‌اند؛ `isSolid: false` ثابت (`:85`)؛ `prefers-contrast` در `styles.css` وجود ندارد (grep).
- شواهد: سطوح شیشه‌ای `bg-[#0B100E]/75 backdrop-blur-2xl` (`ui.jsx:51`) و متن slate-500 با 3.91:1 در آفتاب بد می‌شود؛ در تم روشن هم `#86868B` 3.62 و slate-400 2.56 است (F4).
- نکته: شاخه‌های `isSolid` (سطح مات سفید) **قبلاً در کد نوشته شده‌اند** (`ui.jsx:26,52`, `ExecutiveDashboard.jsx:412,457`) فقط به‌دلیل `false` ثابت بی‌اثرند.
- راه‌حل: حالت سوم «کنتراست بالا» = روشن + `isSolid=true` + متن ≥7:1 + بردر 2px + بدون blur/orb؛ پیش‌فرض را از `prefers-color-scheme` بخوانید. | فاز: 3

**S6 [Severity: Medium]** — safe-area و theme-color
- محل: `index.html:5` (`viewport` بدون `viewport-fit=cover`)؛ صفر `env(safe-area-inset-*)` در `src` (grep)؛ dock `fixed bottom-3 inset-x-3 h-16` (`ExecutiveDashboard.jsx:994`) و شیت `pb-8` (`:1080`)؛ `theme-color #0071E3` ثابت (`index.html:12`, manifest) با `display: standalone`.
- شواهد: در PWA مستقل روی دستگاه‌های gesture-bar، dock می‌تواند به نوار ژست بچسبد؛ نوار وضعیت آبی Apple با تم تیره/برند نمی‌خواند. (استنباط)
- راه‌حل: `viewport-fit=cover`، `bottom: max(12px, env(safe-area-inset-bottom))`، دو `theme-color` با `media`. | فاز: 3

**S7 [Severity: Medium]** — dock ثابت و بدون فیلتر دسترسی؛ مقصد ویزیتور در آن نیست
- محل: `DOCK_TABS` ثابت (`ExecutiveDashboard.jsx:277-282`: overview, trend, target, profile) درحالی‌که منوها با `allowedPages` فیلتر می‌شوند (`:200-231`)؛ ریدایرکت پیش‌فرض در `App.jsx:158`.
- شواهد: کاربر بدون دسترسی به `target` تب مرده می‌بیند و به home برمی‌گردد (استنباط). تب فعال به ردیف افقی تبدیل می‌شود و پیل ≈29px ارتفاع دارد (`:1015-1017`، `py-1.5` + آیکون 16).
- نقطهٔ مثبت: ارتفاع dock 64px و ۵ مقصد قابل‌قبول است.
- راه‌حل: dock بر پایهٔ نقش: ویزیتور → `club_visitor`, `visitor`, `target`, منو. | فاز: 3

**S8 [Severity: Medium]** — عدد ریالی با `truncate` در کارت ۲ستونه
- محل: `ui.jsx:38` (`text-base ... truncate`) داخل شبکهٔ `grid-cols-2 gap-2.5` (`VisitorPage.jsx:108,342`).
- شواهد: عرض داخلی هر کارت در 360px حدود 140px است؛ عدد ریالی 13–14 رقمی با جداکننده در 16px bold بریده و با «…» تمام می‌شود؛ بریدن ارقام یعنی خوانش 10× اشتباه. (محاسبهٔ تقریبی؛ ندیده‌ام.) نسخهٔ legacy از `clamp(13px, 8.6cqi, 23px)` استفاده می‌کند (`styles.css:339`) که این مشکل را ندارد.
- راه‌حل: نمایش میلیارد با یک اعشار در موبایل، یا container-query font-size. | فاز: 3

**S9 [Severity: Medium]** — نمودار ۱۵ ویزیتور در عرض ~330px
- محل: `VisitorPage.jsx:121-130` (`interval={0}`, `angle={-25}`, `height={60}`, `YAxis width={55}` + margin 8+8).
- شواهد: ۱۵ برچسب «نام (کد)» 11px روی ≈250px پهنای مفید: هم‌پوشانی/بریدگی محتمل. (استنباط)
- راه‌حل: `layout="vertical"` با برچسب سمت راست و ارتفاع پویا؛ تپ روی میله = باز کردن پروفایل. | فاز: 3

**S10 [Severity: Medium]** — `MobileWidgetView.jsx` (935 خط) غیرقابل دسترس است
- شواهد: `App.jsx:156` (`pg === 'widget' ? false`)، `ExecutiveDashboard.jsx:227` (`widget` پنهان)؛ شاخهٔ رندر و `lazy` هنوز هست (`App.jsx:30,291`). دکمه‌هایش هم `py-1/py-1.5 text-[11px]/text-xs` (`MobileWidgetView.jsx:485-528,802-878`) یعنی ≈26–30px است.
- راه‌حل: یا با اصلاح لمس/کنتراست احیا شود یا همراه تست حذف شود (به Cut list). | فاز: 2

**S11 [Severity: Low]** — شیت «منوها» بدون جستجو
- شواهد: جستجوی سریع فقط در سایدبار دسکتاپ است (`ExecutiveDashboard.jsx:513-551`، پنهان زیر lg)؛ شیت موبایل ≈۲۴ مقصد را در شبکهٔ ۲ستونه با آیکون `w-7 h-7` و متن `text-[11.5px]` می‌دهد (`:1149-1240`).
- راه‌حل: ورودی جستجو بالای شیت و «اخیراً بازدیدشده». | فاز: 3

**S12 [Severity: Low]** — ردیف قابل‌کلیک بدون معناشناسی
- محل: `ui.jsx:235` (`<tr onClick>`) بدون `role="link"`/`tabIndex`/`onKeyDown`؛ `outline-none focus:outline-none` روی دکمه‌های ناوبری (`ExecutiveDashboard.jsx:336,360,500,648`) حلقهٔ focus را برمی‌دارد.
- راه‌حل: `role`، `tabIndex=0`، Enter؛ حلقهٔ focus با کنتراست ≥3:1 (نه `--saffron`). | فاز: 3

---

## د) @Elon_Musk — حذف گام‌های بدون اقدام، سرعت، شاخص‌های اقدام‌پذیر

**M1 [Severity: High]** — صفحهٔ «گزارش تحلیلی جلسات مدیریت» با ReferenceError می‌شکند
- محل: `App.jsx:349-358` از `<MeetingReportPage>` استفاده می‌کند ولی در `App.jsx` هیچ `import/lazy` برای آن نیست (grep: فقط `MeetingReportPage.jsx:74 export default`). آیتم در `NAV` (`ExecutiveDashboard.jsx:62`) و منو (`:94`) هست.
- شواهد: بازکردن `#meeting_report` باید به `ErrorBoundary` («خطا در بارگذاری بخش») برسد. (از روی کد؛ در مرورگر اجرا نشد.)
- راه‌حل: `const MeetingReportPage = lazy(() => import('./MeetingReportPage'))` + تست رندر. | فاز: 1

**M2 [Severity: High]** — فونت دو بار و با CSS مسدودکنندهٔ خارجی
- محل: `index.html:9-11` (preconnect + stylesheet گوگل با 7 وزن، render-blocking) **و** `main.jsx:3-9` (همان 7 وزن از `@fontsource/vazirmatn`).
- شواهد: هر دو بار می‌آید؛ اگر `fonts.googleapis.com` از شبکهٔ کاربر کند/فیلتر باشد، اولین رندر منتظر می‌ماند (استنباط؛ تست نشد). 300 و 900 در UI عملاً کم‌کاربردند (`font-black` در `OverviewKPICards.jsx:136`, `font-light` کم).
- راه‌حل: حذف تگ‌های گوگل؛ فقط 400/600/800 با `font-display: swap` و preload زیرمجموعهٔ عربی. | فاز: 2

**M3 [Severity: High]** — ~17 درخواست، آبشاری، بدون cache/dedupe
- شمارش ایستا (نمای کلی): `App.jsx` 6 (`/auth/me :141`, `/filters :161`, `/bi-sync/status :176`, `/health + /meta :211`, `/calendar :215`؛ ادمین +`/data-health :214`) + `SalesOverview.jsx:83-90` 8 (`/overview, /invoice-lines, /growth, /monthly, /trend, /pace, /target, /returns/summary`) + `OverviewCharts.jsx` 3 (`/breakdown :102`, `/overview ×2 :246-247`). `/overview` سه بار با پارامتر متفاوت.
- آبشار: بدون `/auth/me` صفحه فقط «در حال بارگذاری…» است (`App.jsx:289`)؛ دو درخواست مقایسه تا آمدن `/monthly` منتظرند (`ready`, `OverviewCharts.jsx:245`). `useApi` هیچ cache/dedupe/SWR ندارد (`api.js:59-76`).
- عدد اول (hero) فقط `/overview` را لازم دارد.
- راه‌حل: (۱) endpoint واحد `GET /overview/bundle` برای ov+pace+target+returns+growth+monthly+trend؛ (۲) تزریق دسترسی‌ها همراه HTML/کوکی به‌جای `/auth/me` قبل از رندر؛ (۳) تأخیر `breakdown`/compare/invoice-lines تا ورود به viewport؛ (۴) cache کلیدی در `useApi`. | فاز: 2

**M4 [Severity: Medium]** — polling دائمی و رندر کل درخت
- محل: `App.jsx:175-184` (`setInterval` هر 30s، هر 3s هنگام sync، بدون `document.hidden`)؛ `tick` در state ریشه است (`:175`) پس کل App (پوسته + صفحه + Recharts) هر 30s دوباره رندر می‌شود، مگر کودکان memo شوند (نیستند).
- راه‌حل: توقف در تب پنهان، به‌روزرسانی state فقط هنگام تغییر وضعیت، یا SSE. | فاز: 2

**M5 [Severity: Medium]** — کد و دارایی‌های مرده
- شواهد: `overview/kokonut-overview.jsx` (557 خط) در `ExecutiveDashboard.jsx:53` import شده ولی هیچ‌یک از شش export در JSX مصرف نمی‌شود (grep)؛ `components/metric-card.jsx` (821 خط) در هیچ‌جا import نشده و به `@/lib/utils` وابسته است؛ `ui.jsx:85` `Kpi` و `Panel` بدون مصرف‌کننده (`<Kpi`/`<Panel` در grep نیست)؛ `MobileWidgetView` 935 خط غیرقابل‌دسترس (S10)؛ `kokonut.css` بارگذاری می‌شود (`main.jsx:11`).
- راه‌حل: حذف و اجرای `graphify update .` (CLAUDE.md). tree-shaking ممکن است import را در build دور بریزد، ولی CSS و نگهداری باقی می‌ماند. | فاز: 2

**M6 [Severity: Medium]** — هزینهٔ رندر تزئینی بالای نخستین عدد
- محل: سه orb 600px با `blur-[120px]` (`AmbientCanvas.jsx:54-62`)؛ `backdrop-blur-2xl` روی هر کارت (`ui.jsx:51`, ~20 کارت)؛ `animate-pulse` بی‌پایان (`ExecutiveDashboard.jsx:491,683,746`)؛ ورود پلکانی ۱۶ کارت `delay: idx*0.02` با `initial opacity 0` حتی پیش از رسیدن داده (`OverviewKPICards.jsx:301-305`).
- شواهد: روی Samsung میان‌رده هزینهٔ composite بالاست (استنباط؛ پروفایل نشده).
- راه‌حل: orb و blur را زیر 1024px خاموش کنید؛ انیمیشن ورود را از کارت‌های داده بردارید. | فاز: 2

**M7 [Severity: Medium]** — شاخص اقدام‌پذیر در برابر vanity
- اقدام‌پذیر: تحقق تارگت و فاصله تا هدف (`/target`) → صفحهٔ `target`/`branch`؛ پیش‌بینی پایان ماه (`ForecastCard`) → «چقدر عقب‌ایم»؛ درصد برگشتی → `returns`؛ مشتریان غیرفعال/بالقوه → `inactive`/`potential`.
- vanity (بدون اقدام): «میانگین سطر فاکتور» (`SalesOverview.jsx:159-165` + یک درخواست `/invoice-lines`)؛ برچسب «مدل Power Pivot» (`:357-361`)؛ میانگین قلم هر فاکتور/هر مشتری (`:213-229`)؛ «درصد رشد فاکتور» مستقل (`:152-158`)؛ جدول «خلاصهٔ ماهانه» که همان دادهٔ نمودار است (`:345-380`).
- راه‌حل: نوار «امروز» با ۴ عدد و هرکدام یک لینک عمل. | فاز: 4

**M8 [Severity: Medium]** — پروفایل ویزیتور: تکرار و نبود «گام بعدی»
- محل: `VisitorPage.jsx`: «رتبه» ۳ بار (مدال آواتار `:207-211`، پیل `:221-232`، KPI `:346`)؛ «فروش دوره» ۳ بار (پیل `:248`، KPI `:343`، تیتر نمودار)؛ «روزهای فعال» ۲ بار (`:321`, `:350`)؛ ۱۳ KPI (`:342-356`) + ۳ دونات (`:413-417`).
- شواهد: هیچ فهرست «مشتریانی که باید امروز دید» (ریزشی/بدون خرید اخیر) نیست؛ جدول مشتریان فقط رتبه‌بندی فروش است (`:421-466`).
- راه‌حل: ۴ KPI کلیدی + «مشتریان در خطر ریزش» + «VIPهای بدون خرید این ماه»؛ حذف تکرارها. | فاز: 4

**M9 [Severity: Low]** — صفحه‌های مشابه که می‌توان ادغام کرد (نیاز به دادهٔ استفاده)
- شواهد: ۲۴+ مقصد در منو با سه سطح آکاردئون (`ExecutiveDashboard.jsx:626-770`)؛ کدهای نمودار کپی‌شده (`CartesianGrid` در 19 فایل).
- پیشنهاد: `visitor`+`supervisor` → یک «پروفایل نیرو» با سوئیچ نوع؛ `inactive`+`potential` → دو تب یک صفحه؛ `customer_status`+`customer_metrics` → یک صفحه؛ `quantity` و `invoice` → تب‌های `product`/`trend`؛ تصمیم نهایی بر پایهٔ لاگ فعالیت. | فاز: 4

---

## Keep — چیزهایی که کار می‌کنند و نباید تغییر کنند

1. اولین و بزرگ‌ترین عدد نمای کلی، فروش خالص با `text-5xl font-black tabular-nums` است (`OverviewKPICards.jsx:136`).
2. `tabular-nums` و فرمت `fa-IR` برای اعداد؛ `direction: ltr` روی چارت‌ها (`styles.css:128`، `dir="ltr"` در `VisitorPage.jsx:119`) و بقیهٔ UI راست‌به‌چپ.
3. دلتا با رنگ **و** شکل (▲/▼ و آیکون) — برای کوررنگی کافی است (`OverviewKPICards.jsx:128`, `DeltaBadge`).
4. محورها از صفر شروع می‌شوند (هیچ `domain=` دستی در چارت‌ها)؛ `axisLine/tickLine` غیرفعال، شبکهٔ افقی کم‌رنگ.
5. تب‌ها برای تفکیک معیارها در `DailyTrend.jsx:621-668` (الگوی درست به‌جای دو-محوره).
6. بارگذاری تنبل صفحه‌ها (`lazy` برای ~24 صفحه در `App.jsx:5-33`) و `DynamicIslandHeader` که فقط هنگام باز شدن (`expanded`) API می‌زند (`:55-94`).
7. `AbortController` در `useApi` و حفظ داده‌ی قبلی هنگام refetch (`api.js:64-67`).
8. dock پایین موبایل با ارتفاع 64px و `aria-label`؛ شیت منو با `role="dialog" aria-modal` (`ExecutiveDashboard.jsx:1001,1087`).
9. توکن‌های خوانا: `--ink #10253f` (15.46:1)، `--muted #5d6f7f` (5.19:1) برای متن ثانویه.
10. `prefers-reduced-motion` در CSS (`styles.css:200`).

## Cut list — حذف یا ادغام

| # | مورد | عمل | منبع |
|---|---|---|---|
| 1 | اسپارک‌لاین جعلی + اسپارک‌لاین کلاً | حذف | `OverviewKPICards.jsx:82-84,357-359` |
| 2 | حلقه‌های `ForecastCard`/`CartonForecastCard` (کسر زمان تکراری) | ادغام با `CalendarStatusBar` در یک نوار | `OverviewKPICards.jsx:214,499` |
| 3 | `CartonHeroCard` + `CartonForecastCard` | تبدیل به تب «ریال/قلم» روی همان hero | `SalesOverview.jsx:306-315` |
| 4 | KPI «فروش خالص تعدادی» (تکرار دقیق `o.sum_qty_net` در hero تعدادی) | حذف | `SalesOverview.jsx:138-144` |
| 5 | KPI «میانگین سطر فاکتور» و درخواست `/invoice-lines` | حذف | `SalesOverview.jsx:85,159-165` |
| 6 | سه کارت برگشتی («حواله‌های برگشتی»، «درصد برگشتی»، «فاکتور تحویلی») از یک `/returns/summary` | ادغام در یک کارت | `SalesOverview.jsx:187-210` |
| 7 | میانگین قلم کالا هر فاکتور/هر مشتری | حذف یا انتقال به `quantity` | `SalesOverview.jsx:213-229` |
| 8 | برچسب «مدل Power Pivot» | حذف | `SalesOverview.jsx:357-361` |
| 9 | دونات + لجند + نوار | فقط نوار افقی | `OverviewCharts.jsx:150-214` |
| 10 | سری «ناخالص» کنار «خالص» در `MonthlySalesChart` | فقط خالص، ناخالص در tooltip | `OverviewCharts.jsx:90-91` |
| 11 | چیپ آیکون KPI، ایموجی مدال/هشدار، orbهای محو، blur کارت‌ها | حذف | T6, T7 |
| 12 | ۳ دونات + ۶ KPI تکراری در پروفایل ویزیتور | ۴ KPI + فهرست اقدام | `VisitorPage.jsx:342-356,413-417` |
| 13 | `kokonut-overview.jsx`, `components/metric-card.jsx`, `Kpi`/`Panel`, `MobileWidgetView` (اگر احیا نمی‌شود) | حذف | M5, S10 |
| 14 | گوگل‌فونت و وزن‌های 300/900 | حذف | `index.html:9-11`, `main.jsx:3,9` |

## شمارش بر اساس شدت

| منظر | Critical | High | Medium | Low | جمع |
|---|---:|---:|---:|---:|---:|
| Tufte (T1–T11) | 0 | 2 | 6 | 3 | 11 |
| Few (F1–F9) | 0 | 4 | 4 | 1 | 9 |
| Samsung (S1–S12) | 0 | 5 | 5 | 2 | 12 |
| Musk (M1–M9) | 0 | 3 | 5 | 1 | 9 |
| **جمع** | **0** | **14** | **20** | **7** | **41** |

### تقسیم به فازها
- **فاز 1 (باگ):** M1 (import گمشدهٔ `MeetingReportPage`)، T1 (اسپارک‌لاین جعلی).
- **فاز 2 (سرعت):** M2, M3, M4, M5, M6, F8, S10.
- **فاز 3 (بصری/UX):** بقیهٔ T، F1–F7/F9، S1–S9, S11–S12.
- **فاز 4 (BI و باشگاه):** M7, M8, M9.
