# ممیزی فنی SR — بخش 01a: BI، منطق بک‌اند، داده‌نمایی فرانت‌اند

- تاریخ: 2026-12-02
- دامنه: `D:/SR` (شاخه `main`، بدون تغییر کد، بدون اجرای دستور git تغییردهنده)
- نقش‌ها: Data_BI_Architect، Backend_Logic_Lead، DataViz_Frontend_Lead

## روش

- خواندن مستقیم کد: `backend/app/api.py` (2128 خط)، `query_helpers.py`، `queries.py`، `ingest.py`، `bi_sync_service.py`، `bi_scheduler.py`، `sql_source.py`، `scripts/sync.py`، `schema.py`، `rbac.py` (بخش route-table و scope)، `club_ladder*.py`، `club_egm_engine.py`، `club_egm.py` (profile)، `analytics_metrics.py` (customer-metrics)، `jalali.py`، `normalize.py`.
- فرانت‌اند: `package.json`، `vite.config.js`، `main.jsx`، `App.jsx`، `api.js`، `AppearanceContext.jsx`، `styles.css`، `components/metric-card.jsx`، `public/sw.js`، شمارش import/hook با grep.
- مقایسه با `CLAUDE.md`، `NOTEBOOK_MEMORY.md` و `EGM_TECHNICAL_DESIGN_SPEC.md` (§4، §6، §7، §9).
- نسبت‌های کنتراست با فرمول WCAG روی مقادیر hex محاسبه شد.
- هیچ تستی اجرا نشد. `npm run build` اجرا نشد.
- یافته‌های فرانت‌اند همه «استنباط از سورس» هستند، نه اندازه‌گیری باندل.
- FC-3 (`club_ladder_report.py:171-211`) تکرار نشده است.

## بررسی‌نشده (not checked)

- محتوای `data/` و فایل‌های xlsx (ممنوع بود)؛ پس هر ادعای «روی داده واقعی» فقط از کد استنباط شده است.
- بیلد و اندازه واقعی chunkها، زمان واقعی کوئری‌ها، `EXPLAIN` در DuckDB.
- سرور production، nginx، `systemd` واقعی و منطقه زمانی سرور.
- `club.py`، `vip.py`، `supervisor.py`، `target.py`، `returns.py`، `admin.py` فقط در حد cache-key/نقطه‌های ارجاع‌شده خوانده شدند.
- صفحات فرانت‌اند به‌جز موارد نام‌برده، و `e2e/`.

---

## ۱. @Data_BI_Architect — الگوهای DuckDB، همگام‌سازی BI، سرعت، دقت فروش

### D-1 **[High]** — مقدار خالی در مسیر BI رشته‌ی `''` است، در مسیر TSV مقدار `NULL`
- محل: `bi_sync_service.py:503-507` (تبدیل `None` به `""`)، `:524-570` (فقط `trim`/`fa_norm`، بدون `NULLIF`)؛ مقایسه با `ingest.py:127,137` (`NULLIF(col,'')`).
- شواهد: `fa_norm` با `COALESCE(s,'')` شروع می‌شود؛ ردیف‌های BI با `customer_code`/`visitor_code`/`branch` خالی، `''` ذخیره می‌شوند. همه‌ی کوئری‌ها از `IS NOT NULL` استفاده می‌کنند (`api.py:528,699,1594`)، پس `''` یک مشتری/ویزیتور/گزینه‌ی فیلتر معتبر حساب می‌شود. `data-health.null_customer_code` (`api.py:2040`) این ردیف‌ها را نمی‌شمارد.
- اثر (استنباطی، روی داده واقعی بررسی نشد): یک «مشتری» و یک «ویزیتور» با کد خالی در `COUNT(DISTINCT customer_code)` و لیست `/api/visitors` و گزینه‌ی خالی در `/api/filters`.
- راه‌حل: در INSERT مرحله‌ی staging برای همه‌ی ستون‌های متنی `NULLIF(trim(x),'')`؛ یک `UPDATE ... SET col=NULL WHERE col=''` یک‌باره؛ شمارنده‌ی `''` در `data-health`.
- فاز: 1

### D-2 **[Medium]** — تعریف «مشتری فعال/خریدار» در پنج جا متفاوت است
- محل: `queries.py:19` (overview/monthly: همه‌ی ردیف‌ها، شامل مرجوعی و پروموشن)؛ `analytics_metrics.py:63,121` (SALES_ONLY و `rial_vat>0`)؛ `api.py:1139-1175` (customer_status: SALES_ONLY بدون `>0`، فقط مشتریانِ موجود در `dim_customer` به‌خاطر LEFT JOIN از `dim_customer`)؛ `api.py:1594` (inactive: SALES_ONLY و `>0`)؛ `club_ladder_data.py:73-75` (پوشش لدر: SALES_ONLY بدون `>0`).
- شواهد: همان ماه و همان فیلتر در پنج صفحه می‌تواند پنج عدد متفاوت بدهد؛ `CLAUDE.md` می‌گوید اعداد مالی بین صفحات باید یکسان بماند.
- راه‌حل: یک fragment مشترک (مثلاً `BUYER_ROWS = SALES_ONLY AND rial_vat > 0`) در `queries.py` و یک تست هم‌خوانی بین overview و customer-metrics و customer_status؛ تعریف را در KB مستند کنید.
- فاز: 1

### D-3 **[Medium]** — `dim_customer` ستون `core` ندارد؛ مخرج برای هسته `ch` کل ۸۴٬۷۸۰ مشتری است
- محل: `schema.py:48-52` (`CUSTOMER_COLS` بدون `core`/`city`/`state`)؛ `api.py:1139-1175`؛ فیلترهای `api.py:1056-1064` و `analytics_metrics.py:87-96`.
- شواهد: فروش با `core=?` فیلتر می‌شود ولی پایگاه مشتری نه؛ برای `core=ch` «پوشش»، `never_bought` و `dormant_active` نسبت به کل کشور محاسبه می‌شود. فیلترهای `city` و `state` روی ستون `region` نگاشت شده‌اند چون ستون مستقل وجود ندارد.
- راه‌حل: افزودن `core` (یا نشانگر هسته) به ingest مشتری، یا مخفی‌کردن شاخص‌های پوشش برای `ch`؛ ستون `city` جدا.
- فاز: 1

### D-4 **[Medium]** — دو خط‌لوله‌ی همگام‌سازی با منبع مرجوعی متفاوت و مشخصات کپی‌شده
- محل: `sql_source.py:27-29,156-200` (جداول 1405 ثابت؛ مرجوعی از `SR-1405.xlsx` با DAX)؛ `bi_sync_service.py:36-52,104-117` (سال از `SR_BI_YEAR`؛ مرجوعی از جدول SQL)؛ `SALES_SPEC`/`PROMO_SPEC`/`RETURNS_SPEC` در هر دو فایل تکرار شده‌اند.
- شواهد: هر دو در `chunk_id='sr_kg_YYYYMM'` می‌نویسند؛ نتیجه بسته به این‌که کدام آخر اجرا شده تفاوت دارد. `deploy/sr-sync.service` بدون `--sql` اجرا می‌شود، پس مسیر `sql_source` در production پیش‌فرض نیست ولی هنوز قابل فراخوانی است. مشخصات `EGM_TECHNICAL_DESIGN_SPEC.md:462` می‌گوید مشترک است؛ در کد کپی است.
- راه‌حل: حذف یا بازنشستن `sql_source.py` یا استخراج مشخصات به یک ماژول واحد؛ مرجوعی از یک منبع.
- فاز: 2

### D-5 **[Medium]** — `SR_BI_YEAR` پیش‌فرضِ «سال جاری» است، نه «سال قبل»؛ در 1 فروردین همگام‌سازی می‌تواند بشکند
- محل: `bi_sync_service.py:39-43,46-49` (کامنت: «keeps reading last year's tables»)؛ `config.py:8` (`PROMO_KALA_SOURCES` ثابت 1404).
- شواهد: بدون متغیر محیطی، `_bi_year()` سال جلالی جاری را برمی‌گرداند؛ اگر view سال جدید هنوز ساخته نشده باشد، `SELECT` خطا می‌دهد و status به `failed` می‌رود و داده کهنه می‌ماند. کامنت با رفتار کد مغایرت دارد.
- راه‌حل: بازگشت به سال قبل اگر جدول سال جدید وجود ندارد، یا پین صریح و هشدار در `/api/health`.
- فاز: 1

### D-6 **[Medium]** — `reconciliation_accuracy` ثابت است و خطای مرحله‌ی ۴ بلعیده می‌شود
- محل: `bi_sync_service.py:704` (`"100.00%"` رشته‌ی ثابت)؛ `:591-629` (`except Exception` فقط لاگ warning و ادامه)؛ `:651` (swap).
- شواهد: اگر `dim_product`/`dim_sales_unit` خالی یا خراب باشد، به‌روزرسانی ضریب و گروه کالا رد می‌شود، ولی ردیف‌ها با `qty` تبدیل‌نشده و `main_group` تهی وارد `fact_sales` می‌شوند و وضعیت `SUCCESS` ثبت می‌شود. عدد «۱۰۰٪ تطبیق» محاسبه نشده است.
- راه‌حل: در خطای مرحله‌ی ۴ همگام‌سازی را رد کنید یا وضعیت `degraded` بدهید؛ دقت را از مقایسه‌ی جمع staging با جمع منبع حساب کنید.
- فاز: 1

### D-7 **[Medium]** — ضریب واحد: فقط ردیف‌های دارای `unique_product_code` تبدیل می‌شوند و پایشی وجود ندارد
- محل: `ingest.py:276-283` (JOIN روی `unique_product_code`)؛ `bi_sync_service.py:599-607` (همان)؛ بدون محافظ برای `unit_multiplier=0` در `ingest.py:278` (تقسیم بر `COALESCE(unit_multiplier,1.0)`).
- شواهد: ردیفی که `unique_product_code` ندارد با ضریب `1.0` می‌ماند، یعنی واحد داخل یک ستون می‌تواند مخلوط باشد. حافظه‌ی پروژه (9 روز پیش) می‌گوید این ستون در extractهای منتشرشده خالی بوده؛ کد فعلی آن را از `dim_sales_unit` پر می‌کند (`ingest.py:258-262`). نمی‌توان بدون داده تأیید کرد. `diagnostics.py` شاخصی برای سهم ردیف‌های بدون ضریب ندارد.
- ناهم‌خوانی نام‌گذاری: `NOTEBOOK_MEMORY.md` و KB می‌گویند `qty` کارتن است؛ کامیت `041a7aa` برچسب‌های UI را به «قلم کالا» برگرداند ولی API هنوز `net_cartons` و `per_carton: None` برمی‌گرداند (`api.py:596,645`) و تست همین را قفل کرده (`test_cartons_offices.py:36-37`).
- راه‌حل: شاخص `rows_without_multiplier / rows` در `diagnostics`؛ `NULLIF(unit_multiplier,0)`؛ یکی‌کردن واژگان (کارتن یا قلم) در API و مستندات.
- فاز: 1

### D-8 **[Medium]** — بیشتر endpointهای سنگین بدون cache هستند
- محل و شمارش کوئری (از سورس):
  - `/api/filters` (`api.py:404-503`): حداکثر ~19 کوئری روی `fact_sales` برای هر تغییر فیلتر (در `SHELL`، برای همه‌ی کاربران؛ `App.jsx:161`).
  - `/api/inactive-customers` و `/api/potential-customers` (`api.py:1589-1603,1692-1708`): `ROW_NUMBER() OVER (PARTITION BY customer_code)` روی کل تاریخچه‌ی هسته در هر درخواست؛ export (`:1642`) دوباره همان را اجرا می‌کند.
  - `/api/customer_status/list` (`:1476-1524`): CTE تجمیع هر مشتری دوبار در هر صفحه (شمارش + صفحه)؛ `summary` (`:1139-1305`) چهار بار CTE + یک پرس‌وجوی flow (این یکی cache دارد).
  - `/api/growth` (`:874-889`): دو کوئری برای هر دوره.
  - `/api/visitors` سه پیمایش؛ `/api/visitor/{code}` حدود 13 کوئری؛ `/api/profile/*` حدود 11 کوئری.
- cache موجود (`query_helpers.py:13-54`) فقط برای overview، monthly، breakdown، customer_status/summary، customer-metrics، meetings و سه endpoint در vip.py استفاده شده است. کلید شامل `db_version()` (mtime+size) است، پس پس از هر sync باطل می‌شود.
- راه‌حل: همان `cache_key/cache_get/cache_set` را به endpointهای بالا بسط دهید؛ جدول خلاصه‌ی `customer_month` (مشتری×ماه) هنگام sync بسازید تا CTEها روی آن اجرا شوند؛ در لحظه‌ی swap داده را بر اساس `(core, year_month)` مرتب کنید تا zonemap مؤثر باشد (استنباط).
- فاز: 2

### D-9 **[Medium]** — «مشتری جدید/اضافه‌شده» در ماه نخستینِ داده بی‌معناست
- محل: `club_ladder_data.py:78-90` (`first_buy` از `MIN(year_month)` در داده‌ی بارگذاری‌شده)؛ `api.py:1146,1165` (`first_month = ?`)؛ `api.py:1283`.
- شواهد: داده از 140501 شروع می‌شود (`NOTEBOOK_MEMORY.md` §3.1)، پس همه‌ی خریداران 140501 «جدید» حساب می‌شوند؛ این محدودیت در `schema.LIMITATIONS` (`schema.py:64-69`) نیست. شاخص `new_customers` در لدر و `added` در customer_status در ماه اول و ابتدای هر سال مالی تحریف می‌شود.
- راه‌حل: افزودن محدودیت به `LIMITATIONS`؛ استفاده از تاریخ ثبت مشتری در `dim_customer` یا علامت‌گذاری ماه اول.
- فاز: 4

### D-10 **[Low]** — پوشش همگام‌سازی BI: فقط ۲ ماه و فقط هسته `kg`
- محل: `bi_sync_service.py:228-232` (ماه قبل + جاری)، `:54,525,559` (`CORE_KG`، `chunk_id='sr_kg_..'`)؛ `bi_scheduler.py:23-25` (پرچم `last_nightly` حتی اگر trigger رد شود ثبت می‌شود).
- شواهد: اصلاح فاکتورهای ماه‌های قدیمی‌تر و داده‌ی `ch` فقط از مسیر TSV می‌آید. برای مرجوعی، `year_month` از `MonthOfInsert` و `jdate_key` از `DateFactor` گرفته می‌شود (`:93-95`)؛ اگر این دو در یک ماه نباشند، جمع ماهانه (`/api/monthly`) و جمع بازه‌ای (`/api/trend`، `/api/pace`) اختلاف می‌گیرند (استنباط، روی داده بررسی نشد).
- راه‌حل: پارامتر ماه‌های بازبینی‌شده (مثلاً ۳ ماه) و ثبت فقط در صورت موفق بودن trigger؛ تست هم‌خوانی ماه/تاریخ برای مرجوعی.
- فاز: 2

### D-11 **[Low]** — دو پیاده‌سازی normalize با نگاشت متفاوت
- محل: `normalize.py:2` (حذف U+200F `‏`)؛ `bi_sync_service.py:411-413` (ماکرو `fa_norm`، بدون U+200F).
- شواهد: نام شعبه/ویزیتور یکسان می‌تواند بسته به مسیر ورود دو مقدار متمایز بگیرد (استنباط از مقایسه‌ی دو جدول نگاشت).
- راه‌حل: یک جدول نگاشت مشترک؛ تست برابری.
- فاز: 1

### D-12 **[Low]** — هر همگام‌سازی کل فایل DuckDB را کپی می‌کند
- محل: `bi_sync_service.py:392-393`، `ingest.py:450-451`، `db.py:33-34`.
- شواهد: هزینه‌ی IO متناسب با اندازه‌ی پایگاه در هر اجرا (ساعتی بین 8 تا 18 طبق `bi_scheduler.py:26`) و ابطال کامل cache. اندازه‌ی واقعی بررسی نشد.
- راه‌حل: فقط در صورت رشد محسوس؛ جایگزین: حذف/درج ماه‌های هدف در یک اتصال نویسنده‌ی تنها.
- فاز: 2

### D-13 **[Low]** — فیلتر `manager` با زیرکوئری همبسته و شرط `OR`
- محل: `query_helpers.py:93-102`.
- شواهد: `EXISTS (... ft.supervisor = fact_sales.supervisor OR ft.visitor_code = fact_sales.visitor_code)` احتمالاً به join غیرمساوی تبدیل می‌شود و روی `fact_sales` بزرگ گران است (استنباط، `EXPLAIN` اجرا نشد).
- راه‌حل: join از طریق جدول نگاشت مدیر→ویزیتور/سرپرست که هنگام sync ساخته شود.
- فاز: 2

---

## ۲. @Backend_Logic_Lead — `api.py`، لدر، EGM

### سنجش ساختار `api.py`
- 37 دکوراتور route مستقیماً در `api.py` است (شامل `auth/*`، `health`، `sync*`، `bi-sync*`، `meta`، `overview`، `monthly`، `trend`، `filters`، `breakdown`، `branch-offices`، `quantity*`، `pareto`، `visitors`، `visitor/{code}`، `growth`، `profile`، `customer`، `customer_status/*`، `inactive*`، `potential`، `invoice-*`، `calendar`، `pace`، `data-health`، `chat`)، به‌علاوه‌ی دو مسیر static.
- 15 فراخوانی `include_router` (`api.py:2052-2077`): target، returns، admin، tickets، knowledge_base، club، club_egm×3، widget، analytics_metrics، meetings، vip×2، supervisor.
- فقط `customer_status` و `inactive` خود حدود 570 خط (`api.py:1037-1662`) هستند.

### B-1 **[Medium]** — `api.py` نیمی از سطح API را inline نگه داشته (2128 خط)
- محل: `api.py:118-2048`.
- شواهد: با وجود الگوی router در بقیه، 37 route داخل یک فایل با ابزارهای مشترک (`_metrics`، `_jdate`، `_span_metrics`) است؛ `customer_status` تنها 570 خط دارد. سبب تکرار منطق (`_inactive_report`/`_potential_report` همان CTE را کپی کرده‌اند، `:1589` و `:1692`).
- راه‌حل: تفکیک به routerهای `overview`، `visitors`، `customer_status`، `inactive`، `invoice`، `system`؛ ثبت هم‌زمان در `rbac.EXACT/PREFIX` (قانون CLAUDE.md) و تست غیر-ادمین.
- فاز: 2

### B-2 **[Medium]** — دروازه‌ی صفحه برای `customer/visitor` فقط در `breakdown` اعمال شده، در `pareto` نه
- محل: `api.py:511-514` (بررسی `need not in principal.pages`) در برابر `api.py:649-667` (بدون بررسی)؛ `rbac.py:597` (`/api/pareto` → فقط صفحه `pareto`).
- شواهد: نقشی که فقط صفحه‌ی `pareto` دارد با `?by=customer` یا `?by=visitor` نام و فروش مشتریان و ویزیتورها را می‌گیرد؛ همین داده در `/api/breakdown` نیازمند صفحه‌ی `customer`/`visitor` است. مشابه: `/api/customer_status/*` با صفحه‌ی `overview` باز می‌شود (`rbac.py:607`) و فهرست مشتری‌به‌مشتری (نام، کد، مسیر) برمی‌گرداند؛ ممکن است عمدی باشد، تأیید محصولی لازم است.
- راه‌حل: همان بررسی `by` در `pareto`؛ تست با نقش غیر-ادمین دارای فقط `pareto`.
- فاز: 1

### B-3 **[Medium]** — KPIهای `cartons`/`collection_days`/`yoy_growth` در لدر معتبرند ولی همیشه صفر امتیاز می‌دهند
- محل: `club_ladder.py:19` (فهرست metric)، `:103-105` (جمع وزن‌ها شامل آن‌ها)، `club_ladder_data.py:175-186` (`kpi_inputs` برای هر metric غیر از `rial`/`coverage` برمی‌گرداند `(None, 0.0)`)، `club_ladder.py:155-166` (`kpi_value`)، `LadderPlanForm.jsx:6` (UI این metricها را پیشنهاد می‌دهد)، `club_ladder_report.py:377` (`ladder_max` همه‌ی KPIها را می‌شمارد).
- شواهد: برای `cartons` مقدار `target` تهی است و نسبت `0.0` می‌شود؛ برای `collection_days` (`direction=desc`) نسبت `None` است و امتیاز صفر؛ تست `test_club_scorecard_v3.py:15,34` ورودی را مستقیم به `month_score` می‌دهد، نه از `load_visitor_months`. نتیجه: وزنِ ثبت‌شده‌ی این KPIها هیچ‌وقت کسب‌شدنی نیست ولی در «حداکثر امتیاز» می‌آید.
- راه‌حل: یا در `_check_kpis` metricهای پیاده‌نشده را رد کنید، یا منبع داده بسازید؛ تست مسیر کامل.
- فاز: 4

### B-4 **[Medium]** — `GET .../egm/profile` می‌نویسد، قفل سراسری می‌گیرد و رویدادها را تکراری یا ناقص می‌سازد
- محل: `club_egm.py:87-101` (همگام‌سازی رویداد زیر `club_store.write_lock`)؛ `club_egm_engine.py:266` (`limit_days` تعریف شده ولی استفاده نمی‌شود)، `:283-298` (`LIMIT 200`)، `:313` (`ev_id` شامل `etype`).
- شواهد: (۱) endpoint خواندنی در هر فراخوانی `fact_sales` را اسکن و در `club.duckdb` می‌نویسد و تمام نویسنده‌های باشگاه را پشت قفل سراسری می‌گذارد. (۲) فقط 200 فاکتور آخر ارزیابی می‌شود؛ فاکتورهای قدیمی‌تر برای کسی که بین دو بازدید بیش از 200 فاکتور دارد هیچ‌گاه رویداد نمی‌گیرند. (۳) شناسه‌ی رویداد شامل نوع است؛ اگر طبقه‌بندی یک فاکتور بعد از sync دوباره‌ی ماه عوض شود (مثلاً `grp_cnt` از 3 به 4)، رویداد دوم با شناسه‌ی متفاوت و امتیاز دوباره ثبت می‌شود (استنباط از ساختار شناسه).
- راه‌حل: تولید رویداد در پایان sync (hook پس از `recompute_active_plans`)؛ صفحه‌بندی؛ شناسه فقط بر اساس `kind:member:invoice:jkey` با upsert نوع.
- فاز: 2

### B-5 **[Medium]** — محاسبه‌ی میانگین درجه‌بندی و قرارداد باند درجه با مشخصات هم‌خوان نیست
- محل: `club_ladder_report.py:61-74` (مقسوم‌علیه `have` = تعداد ماه‌های دارای فروش در کل هسته، نه ماه‌های فعال ویزیتور؛ ردیف‌های پروموشن و مرجوعی هم جمع می‌شوند)، `:49-58` (بدون بررسی «تکمیل‌شده»)؛ `club_ladder.py:116-122` (بدون الزام کف `min_rial=0` و تعداد باند)، `:194-199` (پیش‌فرض ثابت `"C"`)؛ مشخصات §7.3.1/§7.3.2.
- شواهد: ویزیتوری که فقط در یکی از سه ماه قبل فروش داشته، میانگینش بر 3 تقسیم می‌شود (درجه پایین‌تر)؛ اگر باندها شامل «C» نباشند، `grade_for` حرف `"C"` را برمی‌گرداند که در تنظیمات وجود ندارد.
- راه‌حل: تصمیم سیاستی؛ در `_check_grades` کف ۰ را اجباری یا حرف پیش‌فرض را از پایین‌ترین باند بگیرید.
- فاز: 4

### B-6 **[Low]** — پیمایش `growth` با تاریخ بدون اسلش همه‌ی دوره‌ها را حذف می‌کند
- محل: `api.py:855-857` (`_range` ورودی `14050701` را می‌پذیرد) و `:898-902` (مقایسه‌ی رشته‌ای `it["end"] >= filter_start` با قالب `1405/07/01`).
- شواهد: `'/'` (0x2F) کوچک‌تر از `'0'` است، پس هر دوره‌ی `1405/..` کوچک‌تر از `14050701` می‌شود.
- راه‌حل: normalize ورودی به قالب اسلش‌دار پیش از مقایسه.
- فاز: 1

### B-7 **[Low]** — `invoice-compare` ماه/روز را اعتبارسنجی نمی‌کند
- محل: `api.py:1782-1788`.
- شواهد: فقط `isdigit()` و طول 8؛ `m` خارج از 1..12 یا روز 31 در ماه قبلِ ۳۰‌روزه بازه‌ی مقایسه‌ی اشتباه و نتیجه‌ی صفر می‌دهد (بدون خطای 400).
- راه‌حل: استفاده از `parse_jdate` (در `jalali.py:33-39` موجود است).
- فاز: 1

### B-8 **[Low]** — `pace` روز نیمه‌کاره را کامل می‌شمارد
- محل: `api.py:1919` (`elapsed` تا و با `jd`)، `:1921` (`project`).
- شواهد: با sync ساعتی (8 تا 18) آخرین روز داده ممکن است ناقص باشد و میانگین روزانه و پیش‌بینی‌ها کم‌برآورد شوند (استنباط).
- راه‌حل: درج یادداشت در پاسخ یا شمردن روز آخر به‌صورت نسبی.
- فاز: 4

### B-9 **[Low]** — کد مرده و فیلدهای ثابت
- محل: `api.py:717-719` (`personnel_visitors += 0` و متغیر `rank` استفاده‌نشده)، `:645` (`per_carton: None` ثابت)، `club_egm_engine.py:141-142` (`except Exception: return 0` فاصله‌ی روز را بی‌صدا صفر می‌کند و زوال را غیرفعال می‌سازد)، `:159-161` (زوال ثابت ۱۰٪ بدون توجه به طول بی‌فعالیتی و ذخیره‌نشده).
- راه‌حل: حذف؛ لاگ یا خطا در `days_between_jdate`.
- فاز: 2

### B-10 **[Low]** — `X-Request-ID` ورودی بدون اعتبارسنجی بازتاب می‌شود
- محل: `api.py:64,95`.
- شواهد: طول و کاراکترها محدود نشده؛ لاگ با `json.dumps` امن است ولی هدر پاسخ ورودی کاربر را عیناً برمی‌گرداند.
- راه‌حل: فقط الگوی `^[A-Za-z0-9-]{1,64}$` یا تولید مقدار جدید.
- فاز: 1

### B-11 **[Low]** — `ingest_returns` به بایت‌های کنترلی خام در سورس وابسته است
- محل: `ingest.py:357-366` (جداکننده‌ی `0x1E/0x1F` به‌صورت کاراکتر واقعی، در حالی که `ingest_file` از `"\x1e"` نوشتاری استفاده می‌کند).
- شواهد: بایت‌ها با `bytes` تأیید شد؛ کد درست کار می‌کند ولی ویرایشگر/فرمت‌کننده می‌تواند آن‌ها را از بین ببرد.
- راه‌حل: ثابت‌های نام‌دار `FS="\x1f"`، `RS="\x1e"`.
- فاز: 2

---

## ۳. @DataViz_Frontend_Lead — باندل، هزینه‌ی نمودار، کنتراست (همه استنباط از سورس)

### F-1 **[Medium]** — صفحه‌ی ورود کل پوسته‌ی داشبورد، نمودارها و overview را دانلود می‌کند
- محل: `main.jsx:11-12` (import ایستا از `App` و `LoginPage`)؛ `App.jsx:4` (import ایستا `ExecutiveDashboard`)؛ `ExecutiveDashboard.jsx:47,52,54` (recharts، `motion/react`، `SalesOverview`).
- شواهد: 27 صفحه با `React.lazy` تقسیم شده‌اند (`App.jsx:5-33`) ولی ورودی اصلی `recharts` + `motion` + کل پوسته‌ی overview را بدون وابستگی به وضعیت لاگین می‌کشد.
- راه‌حل: `const App = lazy(() => import('./App'))` در `main.jsx`؛ `SalesOverview` هم lazy.
- فاز: 2

### F-2 **[Medium]** — هفت وزن فونت Vazirmatn در ورودی
- محل: `main.jsx:3-9` (300، 400، 500، 600، 700، 800، 900).
- شواهد: هر import CSS مربوط به `@fontsource` همه‌ی زیرمجموعه‌های یونیکد را اعلام می‌کند؛ وزن‌های بدون استفاده فقط وقتی دانلود می‌شوند که مرورگر نیاز ببیند، ولی کل CSS و قواعد پیش‌بارگذاری می‌شوند (استنباط). `font-weight` استفاده‌شده بررسی نشد.
- راه‌حل: حداکثر 400/500/700 (یا فونت متغیر)؛ بررسی `font-weight` در `styles.css`.
- فاز: 2

### F-3 **[Medium]** — کنتراست دکمه‌ی فعال: سفید روی `#10B981` فقط 2.54:1
- محل: `styles.css:714` (`.seg button.on { background:#10B981; color:#fff }`)، `:930` (`.exec-refresh` همان ترکیب)، `:677`.
- شواهد (محاسبه‌شده): سفید/`#10B981` = 2.54؛ سفید/`#e4a53a` = 2.16؛ `--teal #2f9a88` روی سفید = 3.44؛ `--saffron-deep #b87a12` روی سفید = 3.60؛ `#8B5CF6` روی `#0F1412` = 4.39 (رنگ معنایی کارتن/تعداد). مقادیر مناسب: متن تیره `#10253f` روی زعفرانی = 7.17؛ `#34D399` روی تیره = 9.67؛ `#94A3B8` = 7.25؛ `#98989D` = 6.48؛ `#F43F5E` = 5.07.
- راه‌حل: پس‌زمینه‌ی `#047857` (سفید روی آن 5.48) یا متن تیره روی `#10B981`؛ تیره‌کردن `--teal`/`--saffron-deep` برای متن (استفاده‌ی واقعی به‌عنوان رنگ متن بررسی نشد).
- فاز: 3

### F-4 **[Low]** — پکیج `framer-motion` import می‌شود ولی در `package.json` اعلام نشده
- محل: `growth/GrowthAnalysis.jsx:12`، `monthly/MonthlyTrend.jsx:17`، `trend/DailyTrend.jsx:16`، `branch/BranchRegionPage.jsx:14`؛ `package.json` فقط `motion` دارد؛ 16 فایل دیگر از `motion/react` می‌خوانند؛ `vite.config.js:24-26` هر دو را در یک chunk می‌گذارد.
- شواهد: به‌نظر فقط از طریق وابستگی transitive کار می‌کند؛ ارتقای `motion` می‌تواند بیلد را بشکند (حل‌شدن `node_modules` بررسی نشد).
- راه‌حل: تغییر هر 4 import به `motion/react`.
- فاز: 2

### F-5 **[Low]** — `components/metric-card.jsx` (821 خط) فایل مرده با داده‌ی نمایشی انگلیسی
- محل: `components/metric-card.jsx:1-12,43-81` (قالب kokonut، `demoData`، برچسب «Fall promo»، `en-US`، پالت `zinc`).
- شواهد: grep در `src` هیچ importer دیگری نشان نداد؛ `text-zinc-400` روی سفید 2.56:1 و `dark:text-zinc-500` روی `#0F1412` حدود 3.85:1 است (اگر استفاده شود شکست می‌خورد)؛ تاریخ میلادی با قواعد پروژه (جلالی) نمی‌خواند.
- راه‌حل: حذف فایل یا جایگزینی با کارت KPI پروژه (`overview/OverviewKPICards.jsx`).
- فاز: 2

### F-6 **[Low]** — تم پس از اولین رندر اعمال می‌شود و حالت `system` مرده است
- محل: `AppearanceContext.jsx:67-77` (در `useEffect`)، `:4` (`VALID_MODES = ['light','dark']`) در برابر `:65` (شرط `mode === 'system'`)؛ `index.html` بدون اسکریپت اولیه؛ `styles.css:73` (`body` با `--paper` روشن).
- شواهد: برای کاربر دارک (پیش‌فرض) ممکن است فلش روشن پیش از اعمال `.dark` دیده شود (استنباط)؛ مقدار ذخیره‌ی `system` نادیده گرفته می‌شود.
- راه‌حل: اسکریپت inline کوچک در `index.html` که `localStorage` را بخواند و `.dark` را بگذارد؛ حذف شاخه‌ی `system` یا اضافه‌کردن به `VALID_MODES`.
- فاز: 3

### F-7 **[Low]** — دارایی‌های `public/` سنگین یا عمومی
- محل: `public/logo.jpg` (1.6 MB، در `sw.js:5` پیش‌کش می‌شود)، `public/CopaSalesWidget.apk` (29.6 KB، با اینکه ویجت متوقف است)؛ `api.py:2128` (mount عمومی بدون احراز هویت).
- شواهد: اندازه‌ها با `ls -l` تأیید شد؛ APK بدون احراز هویت در دسترس است.
- راه‌حل: webp حدود 50 KB؛ خارج‌کردن APK تا فعال‌شدن ویجت.
- فاز: 2

### F-8 **[Low]** — اندازه‌ی فایل‌ها و ساختار
- محل: `ExecutiveDashboard.jsx` (1333 خط؛ `ExecShell` از خط 187 تا 1304 یک تابع واحد حدود 1118 خطی است)، `TargetPage.jsx` 1282، `ClubPages.jsx` 1132 (21 `useState` و 9 `useApi`)، `ReturnsPage.jsx` 1059، `CustomerMetricsPage.jsx` 988، `AdminPage.jsx` 1137.
- شواهد: نشان‌دهنده‌ی رندر مجدد گسترده؛ اجرای بیلد/Profiler انجام نشد.
- راه‌حل: تفکیک `ExecShell` به Sidebar/Topbar/Filters؛ تقسیم `ClubPages` به سه فایل (ClubPage، MyClub، MyVisitorClub که از قبل جدا import می‌شوند).
- فاز: 2

### F-9 **[Low]** — هزینه‌ی نمودار و واکشی
- محل: 41 `<ResponsiveContainer>` در `src`، 0 استفاده از `isAnimationActive`؛ `api.js:63-82` (`useApi` بدون cache و dedupe)؛ `App.jsx:161` (`/filters` با هر تغییر `ver`).
- شواهد: انیمیشن ورودی Recharts در هر تغییر فیلتر اجرا می‌شود؛ هر mount دوباره واکشی می‌کند؛ ترکیب با D-8 هزینه‌ی سمت سرور را تشدید می‌کند.
- راه‌حل: `isAnimationActive={false}` برای جداول بزرگ؛ کش درون‌حافظه‌ی کوتاه‌مدت برای `/filters` و `/meta`.
- فاز: 2

---

## تأییدشده سالم (Verified OK)

- تزریق SQL: نام ستون/ترتیب فقط از allow-list (`DIMS`، `BREAKDOWN_BY`، `order_cols`، `PROFILE_BY`) و مقدارها bound؛ `ym` و سال BI با regex اعتبارسنجی می‌شوند (`bi_sync_service.py:33,36,357`).
- RBAC fail-closed: `access_for` برای مسیر ناشناخته `admin` برمی‌گرداند (`rbac.py:614-627`)؛ `scope_clause` برای دامنه‌ی خالی `1=0` می‌دهد (`:524-550`)؛ `customer_scope_clause` هم؛ کلید cache شامل `scope_sig` است (`query_helpers.py:35`)؛ `/api/sync` غیر GET فقط ادمین.
- محدودکننده‌ی ورود: کلید IP و `IP|user` پایدار در SQLite؛ `--proxy-headers` در `deploy/sr-api.service:11`.
- اتصال DuckDB: هر درخواست خوانشی `connect(read_only=True)` و `finally: close()`؛ قفل فایل مشترک بین `sync.py` و `bi_sync_service` (`bi_sync_service.py:317-332`، `sync.py:60-74`).
- کلید cache برای `overview/monthly/breakdown/customer_status_summary/meetings/customer_metrics/vip`: همه‌ی پارامترهای خوانده‌شده در `_CACHE_PARAMS` یا `extra` هستند.
- لدر: `ladder_score` در صعودی `>=` و در نزولی `<=`؛ `basket_groups` (`>=`) و `near_threshold_groups` (`< threshold`) مکمل هم‌اند؛ آستانه‌ها اکیداً صعودی؛ تقسیم بر صفر در `kpi_value` (`not target`)، `compute_tier_and_decay` (`span>=1`)، `evaluate_event` (`remaining>0`) محافظت شده؛ `_completed` با مشخصات §7.3.2 هم‌خوان است.
- بازه‌ی inactive: `r[10] < cutoff_key` و `cutoff_key` از `days-1` سازگار است.
- تقویم جلالی: `jalali_to_gregorian` روز ماه را اعتبارسنجی می‌کند؛ `days_in_jalali_month` کبیسه را لحاظ می‌کند.
- تفکیک هسته: همه‌ی endpointهای تحلیلی `_core(core)` + `core=?` + `rbac.check_core` دارند (استثنا: `dim_customer`، D-3).
- ریال: `rial_vat = Total+Tax+Toll`، مرجوعی منفی (`bi_sync_service.py:81,106`).
- `public/sw.js`: API هرگز cache نمی‌شود، ناوبری network-first، فقط `/assets/` و دارایی‌های ثابت cache می‌شوند.
- بارگذاری تنبل: 27 صفحه با `React.lazy` و chunkهای vendor (`vite.config.js:13-32`).

## انحراف مشخصات از کد (Spec vs code drift)

1. `NOTEBOOK_MEMORY.md` §3.1: `dim_customer` ستون‌های `phone/mobile/address` دارد؛ کد آن‌ها را حذف کرده (`schema.py:45-52`، ADR-02) و `city/state` هم ندارد.
2. `NOTEBOOK_MEMORY.md` §4 قانون ۲ و KB (`knowledge_base.py:54`): «`qty` کارتن است»؛ کامیت `041a7aa` همه‌ی برچسب‌ها را به «قلم کالا» برگرداند، API همچنان `net_cartons` دارد.
3. `NOTEBOOK_MEMORY.md` §3.1: `dim_sales_unit` ضریب `unit_multiplier` را نگاشت می‌کند؛ کد: `dim_sales_unit(unit_name, unit_code, factor)` و ضریب از `dim_product.sales_unit_multiplier` می‌آید (`schema.py:27,35`، `ingest.py:34,278`).
4. `NOTEBOOK_MEMORY.md` §7 فایل `carton_units.py` را فهرست می‌کند؛ در `041a7aa` حذف شد. §11 به `get_db()` اشاره می‌کند؛ چنین تابعی در `backend/app` نیست (از `connect` استفاده می‌شود).
5. مشخصات §6.2: «stored procedures»، «ساخت tables و indices»، «API handle را دوباره باز می‌کند»؛ کد از `dbo.{table}` با `SELECT` می‌خواند، هیچ `CREATE INDEX` روی DuckDB نیست، و هر درخواست اتصال تازه باز می‌کند.
6. مشخصات §6.2: نگاشت فیلدها بین `bi_sync_service` و `sql_source` مشترک است؛ در کد کپی‌شده است (D-4).
7. مشخصات §6.3: `sync.py` پوشه‌ی `data/` را می‌پاید؛ در کد `RAW_DIR = data/raw` (`config.py:5`).
8. مشخصات §4.1.4: `/api/visitor-profile`؛ مسیر واقعی `/api/visitor/{code}`. §4.1.3: `/api/quantity` «وزن» می‌دهد؛ کد وزن ندارد. حدود 20 route inline (pace، calendar، customer_status، inactive، potential، invoice-*، profile، customer، data-health، sync، bi-sync، meta) در §4.1 نیامده است.
9. مشخصات §4.12: `club_scorecard_v4_api.py` در `backend/app` وجود ندارد.
10. مشخصات §7.3.1: `GradeBand.label`، `PrizeRow(grade, prize_label, prize_value)`، `LadderConfig.prizes`؛ کد: `GradeBand.grade`، `PrizeRow(rank_from, rank_to, amount)`، `prize_table` و `payout_table`؛ فهرست metricهای `Kpi` در مشخصات 3 تا، در کد 7 تا؛ «دقیقاً دو آستانه با C=0» اجبار نشده (B-5).
11. مشخصات §9.1 دو محدودیت می‌شمارد؛ `schema.LIMITATIONS` چهار تا دارد. §9.3 اندازه‌ها: `SalesOverview.jsx` 1500 (اکنون 383 پس از ماژولار شدن)، `ExecutiveDashboard.jsx` 1403 (اکنون 1333)، `AdminPage.jsx` 1493 (اکنون 1137).

## شمارش یافته‌ها

| نقش | High | Medium | Low | جمع |
|---|---|---|---|---|
| @Data_BI_Architect | 1 | 8 | 4 | 13 |
| @Backend_Logic_Lead | 0 | 5 | 6 | 11 |
| @DataViz_Frontend_Lead | 0 | 3 | 6 | 9 |
| جمع | 1 | 16 | 16 | 33 |

به تفکیک فاز: فاز 1 (باگ/امنیت): D-1، D-2، D-3، D-5، D-6، D-7، D-11، B-2، B-6، B-7، B-10 (11)؛ فاز 2 (سرعت/ماژولار): D-4، D-8، D-10، D-12، D-13، B-1، B-4، B-9، B-11، F-1، F-2، F-4، F-5، F-7، F-8، F-9 (16)؛ فاز 3 (بصری): F-3، F-6 (2)؛ فاز 4 (BI/باشگاه): D-9، B-3، B-5، B-8 (4).
