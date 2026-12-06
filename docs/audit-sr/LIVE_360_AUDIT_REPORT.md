# گزارش جامع ممیزی ۳۶۰ درجه و نقشه اصلاحی داشبورد نبض فروش (کوپا گستر — SR)
# 360° Live & Static Remediation Audit Report — FINAL

> **وضعیت گزارش:** **نهایی (FINAL)** — تاییدشده توسط ممیزی استاتیک کد و دو مرحله پایش زندهٔ مرورگر (`Live Browser Batch 1 & Batch 2`) روی `https://copadash.amadehlaziz.com/` و راستی‌آزمایی‌شده توسط `verifier` در فایل‌های مخزن `D:\SR`.  
> **دامنه بررسی:** کلیه ۲۸ مسیر سایدبار فرانت‌اند (`D:\SR\frontend\src\*`) در تم‌های **Light** و **Dark** و رزولوشن‌های دسکتاپ (`1920px`, `1440px`, `1366px`)، تبلت (`820px`) و موبایل، به همراه لایهٔ داده، کوئری‌های DuckDB/SQLite، محاسبات باشگاه‌ها و RBAC در `D:\SR\backend\app\*`.

---

## ۱. خلاصه اجرایی و پوشش ممیزی (Executive Summary & Audit Coverage)

این ممیزی به‌صورت ۳۶۰ درجه در چهار محور هم‌زمان (طراحی و تم، صفحات ثانویه و باشگاه‌ها، یکپارچگی داده و RBAC، و پایش زندهٔ مرورگر) انجام شده و **تمام یافته‌های گزارش‌شده بدون False Positive** در کد واقعی `D:\SR` تایید گردیدند.

### ۱.۱ خلاصه تله‌متری زندهٔ مرورگر (Live Browser Telemetry — Batch 1 & Batch 2)
- **سلامت کنسول و شبکه (Batch 1 + Batch 2):** **`0` خطای جاوااسکریپت در Console** و **`0` پاسخ خطای 4xx/5xx** در نشست احراز هویت‌شدهٔ ادمین در تمامی ۲۸ مسیر شامل `#overview` (`kg`/`ch`)، `#trend`، `#monthly`، `#growth`، `#target`، `#meeting_report`، `#branch`، `#product`، `#profile`، `#pareto`، `#returns`، `#quantity`، `#customer_status`، `#customer_metrics`، `#vip_customers`، `#inactive`، `#potential`، `#invoice`، `#customer`، `#visitor`، `#supervisor`، `#club_b2b`، `#club_visitor`، `#knowledge_base`، `#chat`، `#tickets`، `#admin`، `#health` و حالت جمع‌شدهٔ `80px` سایدبار.
- **گلوگاه‌های سرعت و بارگذاری (>۱ ثانیه):**
  - `GET /api/overview/bundle?core=kg&v=0`: **`7,816 ms`** (به همراه درخواست‌های تکراری `/api/auth/me` ×۲، `/api/calendar` ×۲، `/api/health` ×۲ در Reload و `/api/overview/bundle` ×۲ در تغییر هسته).
  - رندر اولیه مسیرهای سنگین (Batch 2): `#potential` **`4,559 ms`**، `#inactive` **`3,175 ms`**، `#customer_status` **`2,959 ms`**، `#returns` **`2,698 ms`**، `#quantity` **`2,380 ms`** (درخواست‌های تکی اخیر <۱۰۰۰ms به جز اندپوینت‌های سرد بدون کش مانند `/api/analytics/product-metrics`).
- **مقایسه زندهٔ KPI بین صفحات (`core=kg`، همه شعب، همه ماه‌ها):**
  - **تعداد فاکتور:** `154,309` (`#overview` KPI) در برابر `155,069` (`#overview`/`#monthly`/`#growth` جمع جدول) در برابر `154,819` (`#branch`/`#profile`) در برابر `154,176` (`#invoice`).
  - **تعداد کالا:** `24,853,554` (`#overview` کل/`#trend`/`#profile`) در برابر `24,387,828` (`#overview` عادی/`#invoice`) در برابر `24,850,427` (`#visitor`) در برابر `24,376,628` (`#supervisor`).
  - **مشتریان خریدار:** `39,098` (`#overview`) در برابر `39,084` (`#pareto`/`#inactive`/`#customer_metrics`: `-14` مشتری فقط-پروموشن/مرجوعی) در برابر `39,617` (`#branch`) در برابر `48,073` (`#supervisor`).
  - **پایگاه مشتریان (`#customer_metrics`):** `72,226` (فعال) + `13,346` (غیرفعال+موقت) = `85,572` در برابر `85,619` کل (`47` مشتری `db_editing_customers` پنهان‌مانده).
  - **جمع فروش عادی:** `14,483.40B` (`#profile`/`#invoice`) در برابر `14,477.39B` (`#visitor`/`#supervisor`) — شامل شکاف ~`2.85B` ناشی از حذف `خرید پرسنلی` ویزیتورهای عادی در `personnel_rial`.

### ۱.۲ جدول جمع‌بندی یافته‌ها
| سطح اولویت | تعداد دسته یافته | محورهای اصلی |
|---|---:|---|
| **P0 — بحرانی** | **۱۵** | نشت `kg` به `ch`، تناقض روزهای باقیمانده، مغایرت KPIها و شکاف `2.85B`، جمع‌زدن `reduce`، باگ `net > normal` سرپرستان، کندی `7.8s` و سردی کش `product-metrics` (KPI صفر اولیه)، فلش `—/۰٪` در `#club_b2b` و آینه ۱۰۰٪ `#club_visitor`، دکمه نامرئی/غیرقابل کلیک بازکردن سایدبار `80px`، `lg:!hidden` نامعتبر در Tailwind v4، گریدهای unlayered در `styles.css`، نمودار خالی `sumQty` و `NaN` در `MonthlyTrend`، `ناعدد` در `QuantityPage`/`ReportCard`/`VisitorPage`، شکستن سورت `VipCustomersPage` و `th-sort`، باگ `_tier`/`_monthly_points` و RBAC باشگاه، Promiseهای مدیریت‌نشده |
| **P1 — بالا** | **۱۱** | تکرار `ریالریال` و شکستن وسط عدد (`۲۴٬۳۸۷٬۸۲/۸`) در `#invoice`/`#health`/`#inactive`/`#club_b2b`، برش `...` در `#monthly`/`#target`/`#overview`، تداخل هدر تبلت `820px` و دوخطی شدن هدر `#club_visitor`، فیلتر نامربوط فروش در `#tickets`، کنتراست `--text-muted` و نئون تم تیره در Light Mode، `itemStyle` در `GLASS_TOOLTIP_STYLE`، چرخش برعکس XAxis (`textAnchor="start"`)، باگ `monthRange` (`/31`)، خطای Fallback در `product-metrics` و موتور EGM، `<h1>` تکراری و حذف `db_editing_customers` (`47` نفر) |
| **P2 — پولیش** | **۷** | تاریخ میلادی `2026-12-01` و ارقام انگلیسی در `#target`/`#overview`/`#pareto`/`#branch`/`#profile`/`#visitor`/`#customer_metrics`/`#club_*`، عدم تطابق متن `۱۸ ماهه` در `#returns`، حذف واحد `م.ر` در `#vip_customers`/`#health`/`#supervisor`/`#meeting_report`، برش عنوان سایدبار `272px`، از دست رفتن اعشار با `fa(.toFixed)`، فیلتر تکراری شعبه و کش اندپوینت‌های ثانویه، راهنمای نقش‌های `27` در برابر `28` در `#admin` |

---

## ۲. یافته‌های بحرانی — P0 (باگ‌های داده/منطق، جریان‌های شکسته، خطاهای زمان اجرا و RBAC)

### P0-01 | نشت دیتای `core=kg` (`16,064` مشتری) به کارت «مقایسه با ماه قبل» در حالت `core=ch`
- **صفحه و مسیر فایل:** `frontend/src/overview/SalesOverview.jsx:346-351`, `frontend/src/overview/OverviewCharts.jsx:216-225`, `backend/app/api.py:308`
- **مشاهده (Light & Dark — زنده Batch 1):** در هسته `core=ch` (فروشگاه‌های زنجیره‌ای با تنها `71` مشتری یکتا)، کارت «مقایسه با ماه قبل» در نمای کلی مقدار `16,064` مشتری فعال (مربوط به `kg`) را نمایش می‌دهد.
- **علت ریشه‌ای:** `SalesOverview.jsx:347` فقط `dims={dims}` را بدون `core` به `<MonthCompareCard />` می‌فرستد (برخلاف `SalesShareCard` در خط `340` که `p={p}` دارد). در `OverviewCharts.jsx:224-225` درخواست `/overview` بدون `core` ارسال می‌شود و بک‌اند به `DEFAULT_CORE = "kg"` برمی‌گردد.
- **نسخه اصلاح آماده:** در `SalesOverview.jsx:347` پراپ `core={p.core}` را اضافه کنید و در `OverviewCharts.jsx:216, 224-225` مقدار `core` را در پارامترهای `useApi('/overview', ...)` بگذارید.

---

### P0-02 | نمایش متناقض روزهای باقیمانده در نمای کلی (`باقیمانده: ۰` در برابر `روز باقیمانده: ۱۶ روز`)
- **صفحه و مسیر فایل:** `frontend/src/overview/OverviewKPICards.jsx:43, 57`, `backend/app/api.py:1134-1147`, `frontend/src/format.js:9`
- **مشاهده (Light & Dark — زنده Batch 1):** نوار بالای تقویم `روز کاری: ۲۶ | سپری‌شده: ۱۰ | باقیمانده: ۰` (بدون تاریخ ابتدای نوار) را نشان می‌دهد، در حالی که کارت پیش‌بینی زیر آن `روز باقیمانده: ۱۶ روز` دارد.
- **علت ریشه‌ای:** `CalendarStatusBar` (`OverviewKPICards.jsx:43, 57`) کلیدهای ناموجود `cal.today_label` و `cal.days_left` را می‌خواند، در حالی که `/api/calendar` (`api.py:1135-1144`) کلیدهای `weekday_name`/`jalali_date` و `days_remaining`/`days_remaining_inclusive` را برمی‌گرداند؛ لذا `fa(undefined)` خروجی `۰` می‌دهد.
- **نسخه اصلاح آماده:** در `OverviewKPICards.jsx:57` از `fa(cal.days_remaining ?? cal.days_left ?? 0)` و در خط `43` از `${cal.weekday_name} · ${faDigits(cal.jalali_date)}` استفاده کنید (و برای سازگاری `days_left` را در `api.py:1142` alias کنید).

---

### P0-03 | ناهماهنگی محاسباتی KPI بین صفحات و شکاف ~`2.85B` فروش عادی در `#visitor`
- **صفحات و مسیر فایل‌ها:** `backend/app/queries.py:10-39` (`METRICS_SQL`), `backend/app/api.py:445-448, 573-609, 764-797, 832-842, 1006-1052`, `backend/app/supervisor.py:21, 66-71, 152-159, 233`, `frontend/src/VisitorPage.jsx:96, 106-107`
- **مشاهده و مقایسه زنده (Batch 1):**
  - تعداد کالا: `24,853,554` (`#overview` کل/`#trend`/`#profile`) در برابر `24,387,828` (`#overview` عادی/`#invoice`) در برابر `24,850,427` (`#visitor`) در برابر `24,376,628` (`#supervisor`).
  - فروش عادی: `14,483.40B` (`#profile`/`#invoice`) در برابر `14,477.39B` (`#visitor`/`#supervisor`) با شکاف ~`2.85B` پنهان.
- **علت ریشه‌ای:**
  1. `METRICS_SQL` کل ردیف‌ها (پروموشن+مرجوعی+پرسنلی) را جمع می‌زند؛ `/visitors` و `/visitor/{code}` (`api.py:765, 833`) فروش را با `{VISITOR_SALES}` فیلتر می‌کنند اما `sum_qty` را با `{VISITOR_SALES}` فیلتر نمی‌کنند (برخلاف `supervisor.py:69, 233`).
  2. `api.py:779-781` مقدار `personnel_rial` را **فقط** برای ویزیتورهای `personnel_only` (`r[0] not in regular_codes`) جمع می‌زند و فروش `خرید پرسنلی` ویزیتورهای عادی را (با اینکه در خط `767` محاسبه شده) دور می‌ریزد؛ هم‌زمان `VisitorPage.jsx:96` مبلغ بدون ویزیتور را از `ov.data.sum_rial_vat` (ناخالص+پروموشن-مرجوعی) کم می‌کند نه از `sales_rial`.
- **نسخه اصلاح آماده:** محاسبه `personnel_rial` روی **کل** ویزیتورها برای `guild = 'خرید پرسنلی'` در `api.py:771-781`، ارائه صریح `unassigned_sales_rial` (`visitor_code IS NULL AND {SALES_ONLY}`) و فیلترکردن `sum_qty` با `{VISITOR_SALES}` در `/visitors` و `/visitor/{code}`؛ افزودن `sales_qty`, `sales_invoices`, `sales_customers` (`FILTER (WHERE {SALES_ONLY})`) به `METRICS_SQL`/اندپوینت‌ها.

---

### P0-04 | جمع‌زدن شمارش‌های یکتا با `.reduce()` در فرانت‌اند و برش `limit=60/100`
- **صفحات و مسیر فایل‌ها:** `frontend/src/SupervisorPage.jsx:31-32`, `frontend/src/branch/BranchRegionPage.jsx:254-261, 422-425`, `frontend/src/ProductBrandPage.jsx:200-226, 337-381`, `frontend/src/ProfilePage.jsx:208, 240-255`
- **مشاهده زنده (Batch 1):** فاکتورها `154,309` (`#overview`) در برابر `155,069` (جمع ماهانه) و `154,819` (`#branch`/`#profile`)؛ مشتریان `39,098` (`#overview`) در برابر `39,617` (`#branch`) و `48,073` (`#supervisor`).
- **علت ریشه‌ای:** جمع‌زدن `COUNT(DISTINCT)`های هر بُعد روی کلاینت مشتریان/فاکتورهای مشترک بین شعب، سرپرست‌ها، ماه‌ها و کالاها را چندبار می‌شمارد و `limit: 60`/`100` سطرها را برش می‌زند.
- **نسخه اصلاح آماده:** افزودن آبجکت `totals` واقعی DuckDB به `/api/breakdown` و `/api/supervisor/list` و اتصال کارت‌های جمع و فوتر جدول به `totals` بک‌اند؛ افزایش/صفحه‌بندی `limit` به `500`.

---

### P0-05 | ناهماهنگی تعداد فاکتور `#invoice` (`154,176` در برابر `154,309`) و فیلتر `#pareto` (`39,084` در برابر `39,098`)
- **صفحات و مسیر فایل‌ها:** `backend/app/api_invoice.py:38-40, 118-130`, `frontend/src/InvoicePage.jsx:318-325`, `backend/app/api.py:317, 733-735`, `backend/app/analytics_metrics.py:72`
- **مشاهده زنده (Batch 1 & 2):** `#invoice` `154,176` فاکتور نشان می‌دهد؛ `#pareto` / `#inactive` / `#customer_metrics` `39,084` مشتری در برابر `39,098` در `#overview` (`-14` مشتری).
- **علت ریشه‌ای:** `/api/invoice-bands` (`api_invoice.py:38-39`) شرط `HAVING SUM(rial_vat) > 0` دارد که فاکتورهای صفر/منفی عادی را حذف می‌کند (برخلاف `/invoice-lines` و `/overview`). در `/api/pareto` (`api.py:734-735`) و `/api/analytics/customer-metrics` (`analytics_metrics.py:72`) فقط مشتریان با فروش عادی مثبت (`{SALES_ONLY}` و `> 0`) شمرده می‌شوند، در حالی که `/overview` (`METRICS_SQL`) `14` مشتری فقط-پروموشن/مرجوعی را هم می‌شمارد.
- **نسخه اصلاح آماده:** یکسان‌سازی CTE در `api_invoice.py` و تفکیک `sales_customers` (`FILTER (WHERE {SALES_ONLY})`) در `/api/overview`.

---

### P0-06 | اختلاط پروموشن/پرسنلی در `net_rial` سرپرستان (`net > normal`) و کد خام `#۶۸`
- **صفحه و مسیر فایل‌ها:** `backend/app/supervisor.py:21, 66-86`, `backend/app/queries.py:11`, `frontend/src/SupervisorPage.jsx:58-63`
- **مشاهده زنده (Batch 1 — `#supervisor`):** ردیف `#43` نام `۶۸` دارد؛ ردیف `#46` فروش عادی `0` در برابر خالص `283,758,746`؛ ردیف `#45` خالص `1,762,451,051` > عادی `366,647,569`.
- **علت ریشه‌ای:** `net_rial` (`supervisor.py:80` از `METRICS_SQL[0]`) کل ردیف‌ها (شامل `is_promo` و `خرید پرسنلی`) را جمع می‌زند، در حالی که `sales_rial` (`line 71`) با `{VIS}` فیلتر شده است. همچنین مقدار عددی `"68"` در `fact_sales.supervisor` نگاشت نام نشده است.
- **نسخه اصلاح آماده:** محاسبه `net_sales_rial` منهای پروموشن و خرید پرسنلی در `supervisor.py` و نگاشت شناسه‌های عددی `supervisor` هنگام اینجِست (`ingest.py` / `bi_sync_service.py`).

---

### P0-07 | کندی `7.8s` در `/api/overview/bundle`، نبود کش `product-metrics` (KPI صفر اولیه در `#product`) و درخواست‌های تکراری
- **صفحات و مسیر فایل‌ها:** `backend/app/api.py:352-389, 584, 948-969`, `backend/app/analytics_metrics.py:28-30, 697, 703-984` (`735-745, 854-860, 881-954`), `backend/app/analytics_alerts.py:248-340, 427`, `backend/app/target.py:250-291`, `backend/app/returns.py:143-148`, `frontend/src/ProductBrandPage.jsx:106-128, 174-175, 336-436, 616-617`, `frontend/src/CustomerMetricsPage.jsx:76-80`, `frontend/src/main.jsx:18`, `frontend/src/App.jsx:160, 236-244, 261-266`
- **مشاهده زنده (Batch 1 & 2):**
  - `/api/overview/bundle?core=kg&v=0` **`7,816 ms`**؛ درخواست‌های تکراری `/api/auth/me` ×۲، `/api/calendar` ×۲، `/api/health` ×۲، و `/api/overview/bundle` ×۲ هنگام تغییر هسته.
  - در `#product` (Batch 2): جدول برند فوراً با `/api/breakdown` (`9.39T`) پر می‌شود، اما هر ۵ کارت KPI بالا `۰`/`—`، `میانگین تخفیف: ۰٪` و `دوره تناوب خرید: —` نمایش می‌دهند.
  - در `#customer_metrics` (Batch 2): بارگذاری اولیه همه اعداد را `۰` نشان می‌دهد و فقط در مراجعه مجدد (هیت کش ۱۵ ثانیه‌ای `api.js:29-32`) پر می‌شود.
- **علت ریشه‌ای:**
  1. `/api/analytics/product-metrics` (`analytics_metrics.py:703-984`) **فاقد `cache_get`/`cache_set`** است و ۶ کوئری سنگین (`market_basket` self-join در `939-954`، `sku_anomalies` 4-month `FULL OUTER JOIN` در `881-929`، `item_cycle_rows` در `854-860`) را پشت هم می‌زند؛ در همین حال `ProductBrandPage.jsx:120-128` (و `CustomerMetricsPage.jsx:78-80`) بدون بررسی `loading` از `data || {}` می‌خوانند (`0 / (0 || 1) = ۰.۰۰٪` در خط `616-617`).
  2. `/overview/bundle` ۱۱ هندلر را با ~۱۵ چرخه باز/بستن DuckDB به‌صورت متوالی اجرا می‌کند (`_target.build_report` تا ۳ بار بدون کش، `returns.summary` حلقه N+1 در `returns.py:143-148`).
  3. `main.jsx:18` و `App.jsx:160` هر دو `/auth/me` می‌زنند؛ `App.jsx:236-244` با تغییر `isAdmin` مجدداً `/health`/`/meta`/`/calendar` می‌زند؛ `App.jsx:261-266` `month`/`dims` را پس از رندر پاک می‌کند.
- **نسخه اصلاح آماده:** افزودن `cache_get`/`cache_set` به `analytics_metrics.py:703-982`، `target.build_report`، `returns.summary` و `/overview/bundle`؛ بهینه‌سازی `market_basket` (`HAVING COUNT(*) >= 5`) و حذف حلقه‌های N+1 در `returns.py`/`growth`؛ گارد `loading && !data` (اسکلت بارگذاری) + `error` در `ProductBrandPage.jsx` و `CustomerMetricsPage.jsx`؛ رفع درخواست‌های تکراری در `main.jsx` و `App.jsx`.

---

### P0-08 | خالی‌بودن و فلش `—/۰٪` در `#club_b2b`، آینه‌سازی `100%` در `#club_visitor` و باگ‌های `_tier` / `_monthly_points`
- **صفحه و مسیر فایل‌ها:** `frontend/src/ClubPages.jsx:279-283, 424-429, 443-478, 576-599, 683, 1077`, `backend/app/club.py:182-210, 343-359, 388-426`, `backend/app/club_store.py:163-201`
- **مشاهده زنده (Batch 1 & 2):**
  - `#club_b2b`: هنگام مونت اولیه، KPIها و حلقه‌ها `—`/`۰٪` فلش می‌زنند تا تغییر تب، و در هر دو طرح `0` عضو با امتیاز وجود دارد (در حالی که EGM B2B جداگانه تعریف شده است).
  - `#club_visitor`: `تحقق تارگت ریالی` `100%` (`هدف` = `عملکرد` = `1,062,594` م.ر) نشان می‌دهد.
- **علت ریشه‌ای:**
  1. `ClubPages.jsx:424-428` waterfall ترتیبی (`plans -> chosen -> points`) دارد و `useApi` در حالت `enabled=false` (`api.js:86-90`) مقدار `loading: true` نگه می‌دارد؛ `PointsView` (`279, 283`) نیز همین دو API را دوباره می‌زند.
  2. `ClubPages.jsx:469-470` هر دو `target_rial` و `sales_rial` را برابر `totalRial` قرار داده (`100%`).
  3. `club.py:409-416` (`_tier`): وقتی `t3 <= points < t4` باشد `next_level = None` و برچسب `"بالاترین سطح"` چاپ می‌شود؛ `club.py:348-354` (`_monthly_points`): قوانین `plan["rules"]` را نادیده می‌گیرد و اگر `rial_per_point == 0` باشد `ZeroDivisionError` می‌دهد.
- **نسخه اصلاح آماده:** پاس‌دادن `plans`/`points` به `PointsView` و نمایش اسکلت هنگام بارگذاری؛ اتصال `ringsData.target_rial` به `/api/target`؛ نمایش وضعیت EGM در B2B؛ اصلاح برچسب `t4` در `_tier` و پشتیبانی `rules` + گارد `rate <= 0` در `_monthly_points`.

---

### P0-09 | ناسازگاری RBAC باشگاه برای مدیرعامل/معاونت فروش، نبود fallback در `EgmClubPanel` و ۴۰۳های `DynamicIslandHeader`
- **مسیر فایل‌ها:** `backend/app/admin.py:310-315`, `backend/app/rbac.py:185-190`, `backend/app/club.py:303-326, 514-534, 591-602`, `backend/app/club_egm.py:33-42`, `frontend/src/App.jsx:357-359`, `frontend/src/ClubPages.jsx:1077`, `frontend/src/DynamicIslandHeader.jsx:62, 67, 71, 99`
- **علت و اثر:** نقش‌های `مدیرعامل`/`معاونت فروش` (`is_admin=0`, `scope_mode='all'`) مجوز صفحه باشگاه دارند ولی `App.jsx:357-359` فقط `is_admin` را به پنل مدیریتی می‌برد و غیر آن `404`/`403` می‌گیرند؛ `club_egm.py:33-42` fallback سرپرست/مدیر شعبه ندارد؛ `DynamicIslandHeader` بدون بررسی `allowedPages`/`isAdmin` اندپوینت می‌زند.
- **نسخه اصلاح آماده:** مجازکردن `scope_mode == 'all'` روی `/api/club/{kind}/points` و `App.jsx:357-359`؛ افزودن fallback تیمی به `club_egm.py:_resolve_member_code`؛ شرطی‌کردن کوئری‌های `DynamicIslandHeader`.

---

### P0-10 | دکمه نامرئی/غیرقابل کلیک بازکردن منو در سایدبار `80px`، برش آیکون‌های پایین و نمایش لحظه‌ای نوار موبایل در `1440px`
- **مسیر فایل‌ها:** `frontend/src/ExecutiveDashboard.jsx:359, 430, 475-525, 566, 939, 1001, 1012` و `frontend/src/styles.css:149-167, 202-213`
- **مشاهده (Light & Dark — زنده Batch 2):**
  1. در حالت جمع‌شده (`80px`)، دکمه `"باز کردن منو"` به خارج از ریل (`x=1146` در برابر ریل `1344..1424`) رانده و توسط `overflow-hidden` بریده می‌شود (نامرئی و غیرقابل کلیک!).
  2. آیکون‌های انتهای ریل پشت باکس پایینی `.exec-sidebar-bottom` برش می‌خورند.
  3. در `1440px` پس از جابه‌جایی عمیق بین مسیرها، نوارهای بالا و پایین موبایل لحظه‌ای ظاهر می‌شوند.
- **علت ریشه‌ای:**
  1. در `.exec-collapsed .exec-sidebar` (`styles.css:150-153`، عرض با محتوای داخلی `62px`), `.exec-brand` (`ExecutiveDashboard.jsx:480`) همچنان ردیف افقی `flex items-center gap-2.5 px-2` (`46px` فضا) با لوگوی `40px` + فاصله `10px` + دکمه `32px` = **`82px`** است که در RTL دکمه را به بیرون پرتاب می‌کند.
  2. `.exec-nav` (`line 566`) دارای `flex-1` **بدون `min-h-0`** و بدون `pb-2` است در حالی که `styles.css:157-167` اسکرول‌بار را کاملاً مخفی کرده است.
  3. `ExecutiveDashboard.jsx:430, 939, 1001, 1012` از سینتکس منسوخ Tailwind v3 (`flex lg:!hidden`) در پروژه Tailwind **v4** (`lg:hidden!`) استفاده کرده‌اند؛ پس فقط `.flex` تولید می‌شود و مخفی‌سازی دسکتاپ تماماً وابسته به `styles.css:202-213` است.
- **نسخه اصلاح آماده:** در `ExecutiveDashboard.jsx:480` هنگام `collapsed` کلاس‌های `flex-col items-center gap-2 px-0` بگذارید؛ در `line 566` کلاس `min-h-0 pb-2` و در `line 359` اندازه `w-10 h-10` بدهید؛ در خطوط `430, 939, 1001, 1012` عبارت `lg:!hidden` را به `lg:hidden!` (یا رندر شرطی با `matchMedia`) تغییر دهید.

---

### P0-11 | کلاس‌های CSS بدون `@layer` در `styles.css` که گریدهای Tailwind v4 را می‌شکنند
- **مسیر فایل:** `frontend/src/styles.css:632-667` (اثرگذار بر `TargetPage.jsx:546, 594`, `HoldingAndAlertsSection.jsx:54`, `GrowthAnalysis.jsx:257`, `OverviewHeader.jsx:283`)
- **علت و اثر:** `.w-full { width: 100% !important; }` و `.grid-cols-1`..`.grid-cols-5` به‌صورت unlayered بر `@layer utilities` Tailwind v4 غلبه می‌کنند (فیلتر ۷ستونه `TargetPage` به ۲ ستون سقوط می‌کند).
- **نسخه اصلاح آماده:** حذف خطوط `633-667` از `frontend/src/styles.css`.

---

### P0-12 | نمودار خالی «تعداد کالا» و `ناعدد٪` در روند ماهانه (`MonthlyTrend.jsx`)
- **مسیر فایل:** `frontend/src/monthly/MonthlyTrend.jsx:340, 722, 768`
- **علت و اثر:** خط `722` `dataKey="sumQty"` (به‌جای `sum_qty` در خط `340`) می‌خواند و نمودار خالی می‌ماند؛ خط `768` `row.promoGross / row.gross` (گردشده میلیاردی) را هنگام `0 < sum_rial_vat < 5M` به `0 / 0 = NaN` می‌رساند.
- **نسخه اصلاح آماده:** تغییر به `dataKey="sum_qty"` در خط `722` و محاسبه `promoPct` روی مقادیر ریالی خام در خط `768`.

---

### P0-13 | `ناعدد` در ردیف‌های `QuantityPage`، شکستن سورت `VipCustomersPage` و باگ کلیک `th-sort` در `GlassTable`
- **صفحات و مسیر فایل‌ها:** `frontend/src/pages.jsx:402-486`, `frontend/src/VipCustomersPage.jsx:58, 84-85`, `frontend/src/ui.jsx:330, 361, 442, 457-476, 499`, `frontend/src/styles.css:388`, `frontend/src/ClubPages.jsx:403`
- **مشاهده زنده (Batch 2):** در `#quantity` تمام سلول‌های ستون رتبه `ناعدد` نشان می‌دهند؛ در `#club_b2b` کلیک روی سرستون `کد مشتری` مرتب‌سازی را تغییر نداد (`sortChanged: false`).
- **علت ریشه‌ای:**
  1. `GlassTable` (`ui.jsx:330, 442, 499`) فقط `(r)` را به `render`/`value` می‌دهد ولی `pages.jsx:402-486` از `(_, i)` استفاده کرده (`fa(undefined + 1) -> ناعدد`).
  2. `VipCustomersPage.jsx:85` آرگومان رشته‌ای `k` را به اشتباه `{ k }` destructure کرده (`undefined`).
  3. `ui.jsx:457-476`: `onClick={() => nextSort(i)}` فقط روی `<button className="th-sort">` کوچک داخل `<th className="py-3.5 px-4">` قرار دارد (و `styles.css:388` padding دارد)، بنابراین کلیک روی فضای `<th>` خارج از متن دکمه عمل نمی‌کند؛ همچنین `ui.jsx:361` از `localeCompare(..., 'fa')` بدون `{ numeric: true }` استفاده می‌کند.
- **نسخه اصلاح آماده:** تزریق `rank: idx + 1` در `QuantityPage`؛ اصلاح `setCustSort = (k) => ...` در `VipCustomersPage.jsx:85`؛ تنظیم `p-0` روی `<th>` و `w-full justify-start px-4 py-3.5` روی `<button className="th-sort">` در `ui.jsx:457-476` همراه با `{ numeric: true }` در `ui.jsx:361`.

---

### P0-14 | `ناعدد` و کرش `.toFixed`/`.replace`/تقسیم بر صفر در `ReportCard`، `InactiveCustomersPage` و `VisitorPage`
- **صفحات و مسیر فایل‌ها:** `frontend/src/club/ReportCard.jsx:27, 31, 70-71, 111, 151`, `frontend/src/club/LadderLeaderboard.jsx:13`, `frontend/src/InactiveCustomersPage.jsx:8, 71, 216`, `frontend/src/VisitorPage.jsx:42, 73`
- **علت و اثر:** ارسال `'—'` به `fa()` باعث `ناعدد` می‌شود؛ `.replace` روی تاریخ `null` و `.toFixed` روی `weighted_gain` بدون guard کرش می‌کنند؛ `SplitPie` در `total === 0` عبارت `ناعدد٪` می‌دهد.
- **نسخه اصلاح آماده:** گارد `!= null` پیش از `fa(...)`، تبدیل `String(k ?? '')` داخل `faDate` و گارد `total > 0` در `SplitPie`.

---

### P0-15 | Promise Rejectionهای مدیریت‌نشده در `EgmAdminPanel` و `HealthPage`
- **صفحات و مسیر فایل‌ها:** `frontend/src/club/EgmAdminPanel.jsx:58-61, 377`, `frontend/src/HealthPage.jsx:122-128`
- **نسخه اصلاح آماده:** بستن `send('DELETE', ...)` و `navigator.clipboard.writeText(...)` داخل `try { ... } catch (err) { setMsg(...) }`.

---

## ۳. یافته‌های مهم — P1 (کنتراست Light/Dark، برش و شکستگی چیدمان، تداخل هدرها و باگ‌های UI/منطق)

### P1-01 | تکرار `ریالریال به ازای هر خرید` و شکستن وسط اعداد KPI (`۲۴٬۳۸۷٬۸۲/۸`، `۱٬۰۶۲/۶`، `۱٬۰۹۹٬۰۷/۸`)
- **صفحات و مسیر فایل‌ها:** `frontend/src/ui.jsx:84-93, 122, 133-135`, `frontend/src/InvoicePage.jsx:317, 320, 322`, `frontend/src/CustomerPage.jsx:258`, `frontend/src/ClubPages.jsx:576-596, 753, 962-968`, `frontend/src/HealthPage.jsx:218-224, 370, 375, 380`, `frontend/src/InactiveCustomersPage.jsx:75-95, 206-212`
- **مشاهده زنده (Batch 1 & 2 — `1440px` Light):**
  - در `#invoice` و `#customer`: `۹۳٬۹۴۰٬۷۲۱ ریالریال به ازای هر خرید`.
  - شکستن وسط رقم در ۴ستونی‌ها: `۲۴٬۳۸۷٬۸۲/۸` (`#invoice`)، `۱۲٬۸۰۰٬۴/۷۹` و `۱٬۰۶۲/۶ م.ر` (`#club_b2b`/`#club_visitor`)، `۱٬۰۹۹٬۰۷/۸` (`#health`/`#inactive`).
- **علت ریشه‌ای:** در `ui.jsx:86-92` وقتی هم `rial` و هم `unit="ریال به ازای هر خرید"` پاس داده شود، `plain` غلط است و دو `<span>` داخل `<span>` خط `133` بدون فاصله به هم می‌چسبند. همچنین در `ui.jsx:122` وقتی `rial` پاس نشود (مثلاً استفاده از `value={rial(...)}` یا `value={fa(...)}`) کلاس `text-2xl sm:text-3xl break-words` باعث شکستن وسط عدد می‌شود.
- **نسخه اصلاح آماده:** حذف `'ریال'` تکراری از `unit` در `InvoicePage.jsx:322` و `CustomerPage.jsx:258`، تبدیل خط `133` `ui.jsx` به `<div className="min-w-0 flex flex-col gap-0.5">`، تغییر `break-words` خط `122` به `whitespace-nowrap` با سایز `text-xl sm:text-2xl` (یا `clamp`)، پاس‌دادن `rial={...}` در `ClubPages.jsx:593, 753, 964` و `InactiveCustomersPage.jsx:77, 91, 208`، و افزودن `م.ر` در `HealthPage.jsx:370, 375, 380`.

---

### P1-02 | برش اعداد KPI با `...` در `#monthly` و `#target` (`1440px`) و برش کارت پیش‌بینی/تب دایره‌ای در `#overview`
- **صفحات و مسیر فایل‌ها:** `frontend/src/monthly/MonthlyTrend.jsx:358, 370, 396, 422` (`DailyTrend.jsx:328, 380`), `frontend/src/TargetPage.jsx:594-764` (`606, 639, 719`), `frontend/src/overview/OverviewKPICards.jsx:131, 193-241, 389, 453-504`, `frontend/src/overview/OverviewCharts.jsx:110-132`
- **مشاهده زنده (Batch 1 — `1440px`):** ۳ کارت اول `#monthly` (`...۲٬۲۶۴٫۳`) و هر ۵ کارت `#target` با `...` بریده می‌شوند؛ کارت پیش‌بینی `#overview` متن `ناخالص واقعی: ۱٬۱۴۹٫۴ م.ر` را می‌برد و تب `گرید مشتری` در `SalesShareCard` بریده می‌شود.
- **نسخه اصلاح آماده:** حذف `truncate` از اعداد و استفاده از سایز ریسپانسیو + `flex-wrap`، جایگزینی `میلیارد ریال` با `م.ر` در `TargetPage`، چینش `flex-col xl:flex-row` در `ForecastCard`، و تغییر `overflow-x-auto no-scrollbar` به `flex-wrap justify-start` در `OverviewCharts.jsx:110`.

---

### P1-03 | تداخل هدر تبلت (`820px`) با دو دکمه تغییر تم + دوخطی‌شدن هدر `#club_visitor` (`1440px`)
- **صفحات و مسیر فایل‌ها:** `frontend/src/ExecutiveDashboard.jsx:297, 428-464`, `frontend/src/DynamicIslandHeader.jsx:130-278`
- **مشاهده زنده (Batch 1):** در `820px` هدر `DynamicIslandHeader` زیر نوار موبایل چسبان می‌ماند و دو دکمه تم و هدر ۹۶٫۵px می‌سازد؛ در `1440px` در `#club_visitor` تکرار `Sales Power Club` هدر را ۲خطی می‌کند.
- **نسخه اصلاح آماده:** `lg:sticky lg:top-3` و مخفی‌سازی `ThemeToggle`/کاربر زیر `lg` در `DynamicIslandHeader`؛ حذف تکرار عنوان در `ExecutiveDashboard.jsx:297` و افزودن `lg:flex-nowrap` + `min-w-0 flex-1` در `DynamicIslandHeader.jsx:144-146`.

---

### P1-04 | نمایش فیلترهای نامربوط فروش و زیرعنوان اشتباه در صفحه `#tickets`
- **صفحه و مسیر فایل‌ها:** `frontend/src/App.jsx:324-349`, `frontend/src/ExecutiveDashboard.jsx:903-922`
- **مشاهده زنده (Batch 2):** `#tickets` نوار `همه شعب و مناطق · همه ماه‌ها · فیلتر پیشرفته` و زیرعنوان `مبالغ به ریال و شامل مالیات و عوارض` را نمایش می‌دهد.
- **علت ریشه‌ای:** `'tickets'` نه در `subtitle` (`App.jsx:324-342`) شاخه اختصاصی دارد و نه در لیست‌های استثنای `showFilters` و `hideMonth` (`App.jsx:348`) قرار گرفته است.
- **نسخه اصلاح آماده:** افزودن زیرعنوان اختصاصی تیکت‌ها در `App.jsx:324-342` و افزودن `'tickets'` به هر دو آرایه `showFilters` و `hideMonth` در `App.jsx:348` (یا عبور از `OverviewHeader` در `ExecutiveDashboard.jsx:903`).

---

### P1-05 | نبود نشانگرهای `باقی‌مانده تا هدف` و `X XP تا سطح بعد` در نمای ادمین `#club_visitor` و حذف فیلدهای `b2b`
- **صفحات و مسیر فایل‌ها:** `frontend/src/ClubPages.jsx:443-478, 683, 699, 764-765`, `frontend/src/ActivityRingsWidget.jsx:34-125, 263`, `frontend/src/club/ReportCard.jsx:40-51`, `backend/app/club.py:514-534`
- **نسخه اصلاح آماده:** مقداردهی `remaining` در `ActivityRingsWidget` (`visitor`, `b2b`) و `linearRings`، استفاده از آستانه‌های واقعی طرح به‌جای `500/1000` (با پشتیبانی از string/array در `club.py:365-380`)، و نمایش خلاصه EGM XP در `ClubPage` و افزودن `sku_diversity`/`purchase_frequency` به `/api/club/me`.

---

### P1-06 | کنتراست پایین `--text-muted`، رنگ‌های نئون تم تیره روی زمینه روشن و حاشیه‌های محو شیشه‌ای
- **مسیر فایل‌ها:**
  - `theme.css:14, 24, 81, 138-141`, `OverviewKPICards.jsx:313` (`--text-muted` و `--glass-hairline`).
  - `App.jsx:110`, `DynamicIslandHeader.jsx:406, 459, 465, 533`, `OverviewKPICards.jsx:149, 237, 407`, `HoldingAndAlertsSection.jsx:45, 67, 92, 93, 159`, `TargetPage.jsx:215-248, 670-699, 1047`, `GrowthAnalysis.jsx:590, 609-632`, `ActivityRingsWidget.jsx:156, 212-213, 242`, `ExecutiveDashboard.jsx:960, 977, 1105, 1159`.
  - `ClubPages.jsx:269, 719, 852, 854, 876, 990`, `admin/AdminActivityTabs.jsx:47`, `BranchRegionPage.jsx`, `ProductBrandPage.jsx`, `ReturnsPage.jsx`, `CustomerStatusPage.jsx`, `CustomerStatusTable.jsx`, `CustomerMetricsPage.jsx`, `VipCustomersPage.jsx`, `CustomerPage.jsx:133`, `VisitorPage.jsx`, `SupervisorPage.jsx`, `EgmClubPanel.jsx`, `ReportCard.jsx`, `HealthPage.jsx`, `AdminPage.jsx`, `KnowledgeBasePage.jsx:386, 464`, `MobileWidgetView.jsx`.
- **نسخه اصلاح آماده:** افزایش کنتراست `--text-muted` (`#64748B` روشن / `#94A3B8` تیره) و `--glass-hairline` روشن (`0.12`)، جایگزینی تمام رنگ‌های نئون تک‌تم با زوج‌های `isDark`، و گارد `rings[0]?.color`/`percentage` در `ActivityRingsWidget.jsx:212-213`.

---

### P1-07 | کنتراست آیتم‌های Tooltip در تم روشن و نبود `WebkitBackdropFilter`
- **مسیر فایل‌ها:** `frontend/src/overview/OverviewCharts.jsx:76, 154, 326` و `frontend/src/ui.jsx:240-250`
- **نسخه اصلاح آماده:** افزودن `itemStyle` و `labelStyle` با `var(--chart-tooltip-text)` و افزودن `WebkitBackdropFilter`.

---

### P1-08 | `<h1>` تکراری و غیبت `db_editing_customers` (`47` مشتری) در `#customer_metrics`
- **صفحات و مسیر فایل‌ها:** `frontend/src/CustomerMetricsPage.jsx:176, 378-387`, `frontend/src/ExecutiveDashboard.jsx:903`, `frontend/src/overview/OverviewHeader.jsx:99`, `backend/app/analytics_metrics.py:115, 667` (همین الگوی `<h1>` مضاعف در `ProfilePage.jsx:43`, `CustomerPage.jsx:162`, `VisitorPage.jsx:219`, `SupervisorPage.jsx:298`, `ChatPage.jsx:104`, `KnowledgeBasePage.jsx:247`)
- **مشاهده زنده (Batch 2):** در `#customer_metrics` دو تگ `<h1>` رندر می‌شود و جمع `72,226 + 13,346 = 85,572` با کل `85,619` ۴۷ مشتری اختلاف دارد.
- **علت ریشه‌ای:** `OverviewHeader` (`line 99`) و `CustomerMetricsPage` (`line 176`) هر دو `<h1>` می‌سازند؛ خط `384` فقط `db_inactive_customers + db_temp_customers` را جمع می‌زند و `db_editing_customers` (`analytics_metrics.py:115, 667`) را نشان نمی‌دهد.
- **نسخه اصلاح آماده:** تبدیل `<h1>` داخلی به `<h2>` (یا حذف `OverviewHeader` در صفحات دارای هدر اختصاصی) و نمایش ردیف `در حال ویرایش` (`db_editing_customers`) در کارت پایگاه داده `CustomerMetricsPage.jsx:378-387`.

---

### P1-09 | جهت‌دهی `dir="ltr"` در سلول‌های جدول، چرخش برعکس XAxis و نوار پیشرفت EGM
- **مسیر فایل‌ها:** `TargetPage.jsx:1009, 1037-1052`, `GrowthAnalysis.jsx:640-644`, `SalesOverview.jsx:131, 182`, `ProductBrandPage.jsx:656-657`, `ReturnsPage.jsx:571-572`, `ParetoPage.jsx:106`, `CustomerStatusPage.jsx:750`, `CustomerMetricsPage.jsx:759-760`, `club/EgmClubPanel.jsx:84-85`.
- **نسخه اصلاح آماده:** نگهداری `dir="rtl"` روی `<td>` و ایزوله‌کردن علامت/عدد در `<span dir="ltr">`، تغییر `textAnchor="start"` به `"end"`، و تغییر گرادیانت نوار پیشرفت به `bg-gradient-to-l`.

---

### P1-10 | نبود Loading/Error/Empty در `OverviewCharts`/`SalesOverview`، لغو درخواست (`AbortController`) و شکستگی ریسپانسیو ثانویه
- **مسیر فایل‌ها:** `OverviewCharts.jsx:87-194, 255-258`, `SalesOverview.jsx:84-99`, `api.js:27-47, 85-105`, `CustomerStatusPage.jsx:329` (`lg:grid-cols-8` -> `xl:grid-cols-8`), `CohortRfmChurnPanel.jsx:29, 71`, `CustomerStatusTable.jsx:176`, `MeetingReportPage.jsx:256`, `BranchRegionPage.jsx:854`.

---

### P1-11 | باگ تقویم جلالی `monthRange` (`/31` ثابت)، Fallback غلط `product-metrics` و باگ‌های `club_egm_engine`
- **مسیر فایل‌ها:** `frontend/src/format.js:34-37` + `api_invoice.py:78-80`, `backend/app/analytics_metrics.py:735-745` (`NULLIF(..., 0)` fallback و `COUNT(DISTINCT visitor)`), `backend/app/club_egm_engine.py:266-324` + `club_store.py:143, 150, 182` (`ORDER BY DESC`، قفل‌شدن `coin_mult`، نبود `new_customer`/`reorder_streak`).

---

## ۴. یافته‌های تکمیلی و پولیش — P2 (ارقام انگلیسی، تاریخ میلادی، ناهماهنگی متن و بهداشت کد)

1. **تاریخ میلادی و ارقام انگلیسی (`#target`, `#overview`, `#customer_metrics`, `#pareto`, `#branch`, `#profile`, `#visitor`, `#club_*` و غیره):**
   - `#target`: تاریخ میلادی `بارگذاری تارگت: 2026-12-01` در `TargetPage.jsx:539` (نیاز به `toLocaleDateString('fa-IR')`) و ارقام انگلیسی دسته‌بندی/SKU در `TargetPage.jsx:573, 1021, 1024, 145`.
   - `#overview` / `#growth` / `#customer_metrics`: عبارت `آذر 1405` با سال انگلیسی (`api.py:915` و `analytics_metrics.py:654, 656`) در `OverviewKPICards.jsx:123, 381`, `SalesOverview.jsx:106, 162`, `GrowthAnalysis.jsx:164, 580, 625, 671`, `CustomerMetricsPage.jsx:214, 243, 322`؛ همچنین `11 شعبه` در `CustomerMetricsPage.jsx:289` (`fa(data.available_branches.length)`).
   - `#pareto`: `ParetoPage.jsx:127` (`<XAxis dataKey="rank">` بدون `tickFormatter={fa}` که ارقام انگلیسی `1, 3, 5...` می‌دهد)، `128-129` (`${v}٪`)، `142` (`200 ردیف`)، و `188` (`x.code` بدون `faDigits`؛ و `184` بدون `#` پیشوند در قیاس با `#۱..#۳`).
   - `#branch`: `واحد پیشتاز (#1)` در `BranchRegionPage.jsx:491` -> `#۱`.
   - `#profile`: `11 ردیف` در `ProfilePage.jsx:297` (`fa(rows.length)`) و `{x.code}` در `172, 182` (`faDigits`).
   - `#visitor`: کدها و تاریخ‌های انگلیسی در `VisitorPage.jsx:97, 135, 146, 279, 295, 422` (`faDigits`).
   - `#club_b2b` / `#club_visitor`: badgeها و کدها در `ClubPages.jsx:248, 302, 323, 348, 403, 738, 915, 1045, 1049`، `club.py:416` (`f"{points_needed:,}"`) و `EgmClubPanel.jsx:81` (`۰ XP تا سطح بعد` برای مقادیر بین `0` و `0.5`).
   - سایر صفحات: `DailyTrend.jsx:78, 764`، `CustomerStatusPage.jsx:366..886, 638, 751`، `CustomerStatusTable.jsx:107, 111, 138`، `pages.jsx:299-300, 388`، `ReturnsPage.jsx:577`، `CustomerMetricsPage.jsx:777`، `InactiveCustomersPage.jsx:8, 101..300`، `CustomerPage.jsx:260`، `EgmAdminPanel.jsx:109..376`، `EgmClubPanel.jsx:213`، `TicketsPage.jsx:144, 209`، `HealthPage.jsx:63..690`، `MobileWidgetView.jsx:421, 672`.
2. **ناهماهنگی متن `#returns` و حذف واحد `م.ر`:**
   - `ReturnsPage.jsx:480` عبارت ثابت `'از کل دوره ۱۸ ماهه'` را در کنار مقدار پویا `fa(chartData.length)` (`۱۹ ماه ثبت‌شده` در خط `501`) نمایش می‌دهد -> `از کل دوره ${fa(chartData.length)} ماهه`.
   - `VipCustomersPage.jsx:404, 414, 426` (و `455-456, 485-486`)، `MeetingReportPage.jsx:148, 158`، `SupervisorPage.jsx:91, 116` و `HealthPage.jsx:370, 375, 380` خروجی `billions1(...)` را بدون واحد `م.ر` نمایش می‌دهند.
3. **برش عنوان سایدبار در `272px`:** `ExecutiveDashboard.jsx:150` (`آنالیز شاخص‌های خرید مشتریان` با `truncate` در خط `411` به `آنالیز شاخصهای خرید مشتری...` کوتاه می‌شود؛ و خط `128`). راهکار: برچسب خلاصه `'شاخص‌های خرید مشتریان'` و `'گزارش جلسات مدیریت'`.
4. **حذف اعشار توسط `fa(...toFixed(...))`:** `DailyTrend.jsx:543`, `MonthlyTrend.jsx:590`, `GrowthAnalysis.jsx:368`, `OverviewCharts.jsx:73, 324`, `TargetPage.jsx:157, 167`, `pages.jsx:27`, `HealthPage.jsx:67, 544`, `LadderLeaderboard.jsx:23, 27, 28`, `ReportCard.jsx:91, 111` -> جایگزینی با `fa1(...)` / `fa2(...)`.
5. **شفاف‌سازی `27` صفحه نقش در `#admin` در برابر `28` دکمه سایدبار:** `rbac.PAGES` (`rbac.py:35-37`) ۲۷ صفحه قابل تخصیص دارد و `+1` مسیر `admin` (`ExecutiveDashboard.jsx:194`) منحصراً با `is_admin=1` باز می‌شود (`widget` در خط `253` فیلتر شده است). پیشنهاد: درج توضیح روشن در `AdminPage.jsx` (`۲۷ صفحه نقش + صفحه مدیریت ادمین`).
6. **فیلتر تکراری شعبه، جداول خام و بهداشت CSS/درخواست:**
   - فیلتر تکراری `<select>` شعبه در `DailyTrend.jsx:454-470`, `MonthlyTrend.jsx:491-507`, `GrowthAnalysis.jsx:220-236`.
   - درخواست تکراری `/invoice-lines` در `InvoicePage.jsx:160, 300`؛ نبود کش در اندپوینت‌های `api_invoice.py`, `api.py` (`/branch-offices`, `/quantity*`, `/pareto`, `/visitor/{code}`, `/customer/{code}`, `/profile/{by}/{key}`), `supervisor.py`, `returns.py`, `api_customer_status.py`.
   - نبود `busy` در `ExecWidgets.jsx:36`؛ سلکتور غیرفعال `[data-resolved-theme="dark"] html` در `styles.css:41`؛ کشیدگی دکمه `w-7 h-7` در موبایل (`styles.css:691`)؛ نبود نرمال‌سازی `ي`/`ك` در جستجوی سایدبار (`ExecutiveDashboard.jsx:597-607`)؛ کنتراست `LoginPage.jsx:214, 295`؛ `flex` مستقیم روی `<td>` در `VipCustomersPage.jsx:544`؛ جداول بدون `whitespace-nowrap` در `DailyTrend`/`MonthlyTrend`/`GrowthAnalysis`/`TargetPage`.

---

## ۵. بخش‌های تاییدشده و سالم (Verified Passing Areas)

- **پایداری زمان اجرا (Live Browser Batch 1 & 2):** **`0` خطای کنسول جاوااسکریپت** و **`0` خطای HTTP 4xx/5xx** در پیمایش کامل تمامی مسیرهای سیستم در حالت احراز هویت‌شده.
- **مرز امنیتی RBAC (`rbac.py:35-37, 615` و `ExecutiveDashboard.jsx:122-197, 250-257`):** تفکیک ۲۷ صفحه قابل تعریف در نقش‌ها (۲۵ صفحه عمومی + ۲ صفحه ادمین `health`/`chat`) به‌علاوه صفحه اختصاصی `admin` تنها برای `is_admin=1` و فیلتر `widget` به‌صورت کامل برقرار است.
- **سایدبار شناور و ساختار ۴ گروه (`ExecutiveDashboard.jsx:48-58, 110-197, 467-623`):** عرض `272px` باز / `80px` بسته، جستجوی سریع با placeholder دقیق `جستجوی سریع صفحه...`، و نبود نوار ناوبری افقی تکراری.
- **معماری تم، نمودارها و `GlassTable`:** همگام‌سازی `.dark`/`data-resolved-theme`، گرادیانت `0.35 -> 0.0`، ضخامت `2.5px`، گرید `rgba(148, 163, 184, 0.12)`، کانتینر `dir="ltr"` با `reversed` و `orientation="right"`، و طراحی بدون خط عمودی `GlassTable`.
- **ضریب کارتن (`unit_multiplier`) و جداسازی هسته‌ها:** اعمال یک‌باره در `ingest.py:278` و `bi_sync_service.py:603` روی `fact_sales.qty` و جداسازی دقیق `kg`/`ch`.
- **امنیت و حریم خصوصی (PII):** نبود `password_hash` یا PII مشتری در خروجی APIها، کوئری‌های پارامتری‌شده، هش `scrypt` با تایید constant-time و نشست‌های امضاشده قابل ابطال.
- **صفحات تاییدشده ثانویه:** `ChatPage.jsx`، `JalaliDatePicker.jsx`، `MeetingReportPage.jsx`، `returns/ReturnsTable.jsx`، `KnowledgeBasePage.jsx`، و وجود `frontend/public/CopaSalesWidget.apk`.
