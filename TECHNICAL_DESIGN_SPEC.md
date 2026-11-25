# سند جامع مشخصات فنی و طراحی معماری (Technical Design Spec)
# سامانه نبض فروش شرکت کوپا گستر (SR Sales Dashboard)

> **فاز EGM: قرارداد معماری نهایی و آماده پیاده‌سازی (Implementation-Ready — بدون کدنویسی در این فاز)**
> **تاریخ تدوین:** ۱۴۰۵/۰۹/۰۵ (2026-11-25) | **وضعیت:** بازنگری‌شده توسط Goldfish Reviewer و تاییدشده با مصوبات قطعی (ADRs) | **دامنه:** کل پروژه (بک‌اند، فرانت‌اند، داده‌ها، سینک BI، باشگاه مشتریان، ویجت و دستیار هوشمند)

---

## فهرست مطالب

1. [خلاصه اجرایی و دامنه کسب‌وکار](#۱-خلاصه-اجرایی-و-دامنه-کسبوکار)
2. [معماری کلان و توپولوژی سیستم](#۲-معماری-کلان-و-توپولوژی-سیستم)
3. [ساختار داده‌ها و مدل تحلیلی/تراکنشی](#۳-ساختار-دادهها-و-مدل-تحلیلیتراکنشی)
4. [احراز هویت، کنترل دسترسی (RBAC) و امنیت](#۴-احراز-هویت-کنترل-دسترسی-rbac-و-امنیت)
5. [سطح APIهای بک‌اند (API Surface)](#۵-سطح-apiهای-بکاند-api-surface)
6. [معماری فرانت‌اند و سیستم طراحی](#۶-معماری-فرانتاند-و-سیستم-طراحی)
7. [پایپ‌لاین‌های داده، همگام‌سازی و استقرار](#۷-پایپلاینهای-داده-همگامسازی-و-استقرار)
8. [تحلیل بدهی فنی، ناهماهنگی‌ها (Drift) و پیشنهادهای معماری](#۸-تحلیل-بدهی-فنی-ناهماهنگیها-drift-و-پیشنهادهای-معماری)

---

## ۱. خلاصه اجرایی و دامنه کسب‌وکار

سامانه **نبض فروش (SR)** یک داشبورد هوش تجاری عملیاتی (Operational BI) تماماً فارسی و راست‌به‌چپ (RTL) برای **شرکت کوپا گستر (هلدینگ آماده لذیذ)** است که بر مبنای تقویم هجری شمسی (سال مالی **۱۴۰۵**) طراحی و پیاده‌سازی شده است.

### ۱.۱ مفاهیم پایه و قوانین دامنه (Domain Invariants)

| مفهوم | تعریف دقیق در سیستم |
|---|---|
| **هسته‌های فروش (`core`)** | `kg` (**کوپا گستر**: فروش مویرگی، سوپرمارکتی و عمده — پیش‌فرض سامانه) و `ch` (**فروشگاه‌های زنجیره‌ای**). تمام کوئری‌ها دقیقاً به یک `core` محدود می‌شوند. |
| **سلسله‌مراتب جغرافیا و فروش** | منطقه (`region`) ← استان (`state`) ← شهر (`city_name`) ← شعبه (`branch`) ← دفتر/طبقه حساب (`account_class` / `office`) ← سرپرست (`supervisor`) ← ویزیتور (`visitor`) ← مشتری (`customer`). |
| **سلسله‌مراتب کالا** | برند (`brand`) ← گروه اصلی (`main_group`) ← زیرگروه (`sub_group`) ← کالا (`product_code` / `product_name`). |
| **واحدهای اندازه‌گیری** | مبالغ به **ریال ایران (شامل ارزش افزوده: `rial_vat`)**. احجام تعدادی بر مبنای **کارتن** با اعمال ضریب تبدیل واحد (`unit_multiplier` از `dim_sales_unit` و در الگوهای جانبی `cartons_per_unit` از `dim_product`). |
| **فرمول‌های مالی** | فروش ناخالص: `gross = SUM(rial_vat)` <br> تخفیف/پروموشن: `promo_total = promo_kala + promison_rial + settlement` <br> فروش خالص: `net = gross - promo_total` |
| **محاسبه روزهای کاری (Pacing)** | جمعه‌ها و تعطیلات رسمی (`SR_HOLIDAYS`) غیرکاری هستند. نرخ انتظار تحقق تارگت برابر است با `elapsed_working_days / total_working_days`. |

### ۱.۲ پشته فناوری (Technology Stack)

- **بک‌اند:** Python ≥ 3.11 (مدیریت وابستگی با `uv`)، FastAPI، Uvicorn، Pydantic، DuckDB (پردازش تحلیلی OLAP)، SQLite (حساب‌ها، RBAC و تیکت‌ها).
- **فرانت‌اند:** React 19، Vite، Tailwind CSS 4، Recharts، `motion/react`، فونت `Vazirmatn`، آیکون‌های `lucide-react`.
- **هوش مصنوعی آزمایشی:** ماژول `backend/app/agent/` مبتنی بر LangGraph (`StateGraph`: `recall → tool/answer`).
- **کلاینت موبایل و ویجت:** PWA (`manifest.webmanifest`) و ویجت بومی اندروید (`android-app/` با `CopaWidgetProvider.java`).
- **زیرساخت پروداکشن:** سرور Ubuntu (`178.252.136.184`، پورت SSH `2222`، مسیر `/opt/sr/`)، وب‌سرور معکوس Nginx با SSL روی دامنه `copadash.amadehlaziz.com` و سرویس‌های `sr-api` و `sr-sync` در `systemd`.

---

## ۲. معماری کلان و توپولوژی سیستم

سیستم از معماری **هیبریدی تک‌گره (Single-Node Hybrid OLAP/OLTP)** استفاده می‌کند تا بدون پیچیدگی کلاسترهای توزیع‌شده، سرعت پاسخ‌گویی زیر ثانیه روی صدها هزار ردیف فاکتور را تضمین کند.

```mermaid
flowchart TD
    User["مرورگر کاربر (SPA - React 19 / PWA)"] -->|HTTPS / Reverse Proxy| Nginx["Nginx (:443)"]
    Android["ویجت اندروید (CopaSalesWidget)"] -->|X-Widget-Token| Nginx
    Nginx -->|Proxy Pass :8000| API["FastAPI (sr-api.service)"]

    subgraph Backend["لایه پردازش بک‌اند (backend/app/)"]
        API --> RBAC["میدل‌ویر و ContextVar RBAC (rbac.py)"]
        RBAC --> Routers["روترها: api, returns, target, analytics_metrics, club, admin, tickets, widget"]
        Routers -->|Experimental Flag| Agent["LangGraph Agent (agent/graph.py)"]
    end

    Routers -->|Read-Only| DuckSR[("sr.duckdb (OLAP تحلیلی)")]
    Routers -->|Read/Write| SQLite[("accounts.sqlite (OLTP امنیت و تیکت)")]
    Routers -->|Read/Write + Lock| DuckClub[("club.duckdb (باشگاه مشتریان)")]

    SyncSvc["سرویس همگام‌سازی (sr-sync / bi_scheduler.py)"] -->|Atomic Staging Refresh| DuckSR
    BISQL["SQL Server BI (3 Stored Procedures)"] -->|ODBC / Extraction| SyncSvc
    TSV["فایل‌های TSV آفلاین (ingest.py)"] -->|SHA-256 Idempotent Load| DuckSR
```

### ۲.۱ مدل پردازش و همزمانی (Concurrency Model)

1. **جداسازی خواندن و نوشتن در DuckDB:** موتور DuckDB از مدل تک‌نویسنده و چندخواننده پشتیبانی می‌کند. بنابراین تمام اندپوینت‌های تحلیلی فایل `sr.duckdb` را با `connect(read_only=True)` و داخل Context Manager باز و بلافاصله بسته می‌کنند تا تداخلی با سرویس `sr-sync` ایجاد نشود.
2. **قفل نوشتن درون‌پروسه‌ای (`threading.Lock`):** عملیات نوشتن در `accounts.sqlite` (تغییرات نقش و کاربر در `admin.py` / `rbac.py`) و `club.duckdb` (`club_store.py`) با قفل صریح رشته‌ای حفاظت می‌شوند تا از بروز `Database is locked` و نقض اینواریانت‌هایی مثل حذف آخرین ادمین جلوگیری شود.

---

## ۳. ساختار داده‌ها و مدل تحلیلی/تراکنشی

پروژه از **سه پایگاه داده مجزا** استفاده می‌کند که هر کدام مسئولیت مشخصی دارند:

### ۳.۱ پایگاه داده تحلیلی `data/sr.duckdb`

تعریف شده در `backend/app/schema.py` و `backend/app/ingest.py`:

#### ۱. جدول `fact_sales` (۴۶ ستون — هسته تحلیلی فروش)
هر ردیف نماینده یک قلم کالا در یک فاکتور فروش، پروموشن یا مرجوعی است.
- **کلیدها و زمان:** `chunk_id` (نام فایل منبع)، `jdate_key` (عدد ۸ رقمی جلالی مانند `14050815`)، `year_month` (رشته ۶ رقمی مانند `140508`)، `invoice_code`، `invoice_date`، `row_id`.
- **پرچم‌های وضعیت:** `is_promo` (Boolean)، `is_return` (Boolean)، `is_formal`، `status`، `source_table`، `record_kind`، `core` (`kg` یا `ch`)، `sales_type`.
- **ابعاد جغرافیا و مشتری:** `region`، `state`، `city_name`، `branch`، `branch_code`، `distributor`، `account_class` (دفتر/طبقه حساب)، `customer_code`، `customer_name`، `guild`، `sales_point_name`، `grade`، `visitor`، `visitor_code`، `supervisor`.
- **ابعاد کالا:** `unique_product_code`، `product_code`، `product_name`، `brand`، `group_name`، `main_group`، `sub_group`، `main_unit`.
- **شاخص‌های عددی (`DOUBLE`):** `rial_vat` (مبلغ ناخالص با مالیات)، `qty` (تعداد پایه)، `total`، `tax`، `toll`، `total_discount`، `discount`، `settlement_discount`، و **`unit_multiplier`** (ضریب تبدیل واحد به کارتن).
- **حریم خصوصی (PII):** ستون‌های تلفن و آدرس مشتری عمداً وارد `fact_sales` نمی‌شوند (`LIMITATIONS: PII_EXCLUDED`).

> **قانون طلایی محاسبه کارتن:** برای تطابق ۱۰۰٪ با `Sum of QTY` در اکسل‌های مالی رسمی، در کوئری‌های تحلیلی مقدار تعدادی باید با اعمال `unit_multiplier` محاسبه شود (`qty * coalesce(unit_multiplier, 1.0)`). هم‌زمان در `query_helpers.py` الگوی `CARTON_JOIN` با `dim_product.cartons_per_unit` (تجمیع‌شده به یک ردیف به‌ازای هر `product_code` جهت جلوگیری از Fan-out) نیز وجود دارد که نیازمند هم‌راستاسازی نهایی در تمام ماژول‌هاست.

#### ۲. جدول `dim_customer` (پایگاه جامع مشتریان — ۸۴,۷۸۰ رکورد)
تبدیل‌شده از فایل اکسل رسمی `اطلاعات کامل مشتریان.xlsx` به `customer.tsv` از طریق `tools/convert_customer/convert_customer.py` (دارای کلید اصلی `customer_code`).
- **ستون‌ها (۲۱ ستون):** `customer_code` (PK)، `customer_name`، `customer_id`، `sales_line`، `status` (`فعال`، `ثبت موقت`، `غیرفعال`، `درحال ویرایش`)، `grade` (VIP, A, B, C, D)، `account_class`، `branch`، `route_step`، `route_no`، `region`، `guild`، `phone`، `mobile`، `address`، `address_title`، `longitude`، `latitude`، `national_code`، `exceptional`، `introducer`.
- **کاربرد:** محاسبه نرخ نفوذ بازاریابی، رصد مشتریان راکد (فعال در سیستم اما بدون خرید در دوره) و صفحه تخصصی `CustomerStatusPage`.

#### ۳. جداول کالا و ضرایب واحد (`dim_product` و `dim_sales_unit`)
- **`dim_product`:** منبع `product.tsv`. شامل `unique_product_code`، `product_code`، `main_group`، `sub_group`، `target_category`، `brand`، `product_type`، `cartons_per_unit`، `sales_unit`، `sales_unit_multiplier`.
- **`dim_sales_unit`:** منبع `salesunit.tsv`. شامل `unit_name`، `unit_code`، `factor` (ضریب تبدیل واحد فروش). در هنگام اینجِست (`apply_product_groups` در `ingest.py`) برای پر کردن `unique_product_code` و نگاشت گروه‌های کالایی و ضریب کارتن روی `fact_sales` استفاده می‌شود.

#### ۴. جداول بودجه، مرجوعی و مانیفست
- **`fact_target`:** منبع `target_<core>_<YYYYMM>.tsv`. ستون‌ها: `chunk_id`، `core`، `month`، `branch`، `line`، `target_category`، `product_group`، `visitor_code`، `visitor_name`، `supervisor`، `manager`، `target_rial`، `target_coverage`.
- **`fact_returns`:** منبع دلتای `ret_<core>_<YYYYMMDD>_<HHMM>.tsv`. Upsert بر اساس کلید ترکیبی حواله/شعبه/مشتری؛ شامل مبالغ سفارش، فاکتور، مرجوعی کامل و جزئی، دلیل مرجوعی و راننده/موزع.
- **`ingest_manifest`:** ثبت `file_name` (PK)، `sha256`، `row_count` و `loaded_at` برای بارگذاری Idempotent.

### ۳.۲ پایگاه داده حساب‌ها و امنیت `data/accounts.sqlite`

مدیریت‌شده در `backend/app/rbac.py` و `backend/app/widget_tokens.py`:
- **`roles`:** `id`, `name`, `description`, `pages` (آرایه JSON شناسه‌های صفحات مجاز), `cores` (آرایه JSON هسته‌های مجاز), `is_admin`, `scope_mode` (`all`, `branch`, `office`, `supervisor`).
- **`users`:** `id`, `username`, `display_name`, `password_hash` (scrypt), `role_id` (FK), `is_active`, `token_version`, `branches` (JSON), `supervisors` (JSON), `offices` (JSON), `last_login_at`.
- **`sessions`:** `sid` (PK), `username`, `device`, `ip`, `created_at`, `last_seen_at` (اجرای سیاست تک‌دستگاه / Single-Device Session).
- **`tickets` و `ticket_messages`:** سامانه تیکت پشتیبانی با پاکسازی خودکار تیکت‌های بسته‌شده پس از ۷ روز.
- **`audit_log`:** ثبت وقایع ورود، تغییرات ادمین و دسترسی‌ها با نگهداری ۱۴ روزه (`cleanup_audit_logs`).
- **`widget_tokens`:** ذخیره Digest هش‌شده (`SHA-256`) توکن‌های ویجت موبایل به‌ازای هر دستگاه با اعتبار ۹۰ روزه (`TOKEN_TTL = 90 * 86400`).

### ۳.۳ پایگاه داده باشگاه مشتریان `data/club.duckdb`

مدیریت‌شده در `backend/app/club_store.py`:
- **`plans`:** تعریف پلن‌های تشویقی (`linear` یا `ladder`)، هسته، بازه زمانی، قوانین و `config` به صورت JSON.
- **`member_links`:** نگاشت عضویت ویزیتورها/مشتریان به پلن‌ها.
- **`points`:** اسنپ‌شات امتیازهای ماهانه.

---

## ۴. احراز هویت، کنترل دسترسی (RBAC) و امنیت

مکانیزم امنیتی بر پایه **Fail-Closed** طراحی شده است:

1. **احراز هویت و نشست:** گذرواژه‌ها با `scrypt` هش می‌شوند. کوکی نشست با `HMAC` امضا می‌شود (اعتبار ۱۲ ساعته). کاربر سوپرادمین محیط (`SR_AUTH_USER` / `SR_AUTH_PASS_HASH`) مستقل از SQLite همواره معتبر است.
2. **محافظت Brute-Force:** کلاس `LoginLimiter` پس از ۵ تلاش ناموفق، دسترسی را به مدت ۱۵ دقیقه قفل می‌کند (با سقف ۵۰ هزار کلید در حافظه).
3. **هماهنگی سه‌گانه RBAC (قانون طلایی ۱):** هر صفحه جدید باید همزمان در ۳ جا ثبت شود:
   - تاپل `PAGES` در `backend/app/rbac.py` (در حال حاضر **۲۳ صفحه**: `overview`, `trend`, `monthly`, `growth`, `target`, `branch`, `product`, `profile`, `pareto`, `invoice`, `customer`, `visitor`, `returns`, `inactive`, `health`, `quantity`, `potential`, `customer_status`, `customer_metrics`, `club_b2b`, `club_visitor`, `tickets`, `chat`).
   - نگاشت مسیر API در `PREFIX` یا `EXACT` در `backend/app/rbac.py`.
   - آرایه `pages` در جدول `roles` دیتابیس `accounts.sqlite` (عدم ثبت باعث فیلتر شدن صفحه در سایدبار فرانت‌اند و خطای ۴۰۳ در بک‌اند می‌شود).
4. **محدودسازی ردیف‌محور (`ContextVar` Scope Propagation):** محدوده دسترسی کاربر (`all`، `branch`، `office`، `supervisor`) در ابتدای درخواست در `ContextVar` قرار می‌گیرد و تابع `rbac.scope_clause()` به صورت خودکار به تمام کوئری‌های DuckDB تزریق می‌شود. کاربر دارای اسکوپ خالی، هیچ ردیفی نمی‌بیند (Fail-Closed).
5. **مرز امنیت فیلترها (`DIMS` Allow-List):** در `query_helpers.py` فقط ۱۳ کلید مجاز (`sales_type`, `region`, `state`, `city`, `branch`, `office`, `brand`, `group`, `grade`, `visitor`, `main_group`, `sub_group`, `product`) به عنوان فیلتر پذیرفته می‌شوند و مقادیر منحصراً با Parameter Binding به SQL ارسال می‌شوند.

---

## ۵. سطح APIهای بک‌اند (API Surface)

| ماژول | پیشوند / اندپوینت‌های کلیدی | وظیفه اصلی |
|---|---|---|
| **`api.py`** | `/api/auth/{login,me,logout}`, `/api/health`, `/api/meta`, `/api/overview`, `/api/monthly`, `/api/trend`, `/api/filters`, `/api/breakdown`, `/api/branch-offices`, `/api/quantity*`, `/api/pareto`, `/api/visitors`, `/api/visitor/{code}`, `/api/growth`, `/api/profile/{by}/{key}`, `/api/customer/{code}`, `/api/customer_status/{summary,list}`, `/api/inactive-customers*`, `/api/potential-customers`, `/api/invoice-*`, `/api/calendar`, `/api/pace`, `/api/data-health`, `/api/sync*`, `/api/bi-sync/status`, `/api/chat` | هسته مرکزی تحلیل فروش، روندها، پارتو، وضعیت مشتریان، اینویس‌ها، تقویم کاری، وضعیت سلامت داده و دستیار هوشمند آزمایشی |
| **`analytics_metrics.py`** | `/api/analytics/customer-metrics`, `/api/analytics/product-metrics` | ۱۳ شاخص پیشرفته رفتار مشتری (کوهورت، بازگشت، سبد خرید با ۳ حالت Lookback) و شاخص‌های کالا |
| **`target.py`** | `/api/target` | گزارش تحقق بودجه و تارگت با محاسبه Pacing روزهای کاری و آستانه‌های وضعیت (`above`, `at`, `below`) |
| **`returns.py`** | `/api/returns/summary`, `/api/returns/list` | خلاصه و لیست تفصیلی مرجوعی‌های پخش مویرگی |
| **`club.py`** | `/api/club/{b2b,visitor}/{plans,points}`, `/api/club/visitor/scorecard`, `/api/club/visitor/team`, `/api/club/me`, `/api/club/link` | مدیریت پلن‌های خطی و پلکانی (Ladder)، لیدربورد، کارنامه ویزیتور و امتیازات |
| **`admin.py`** | `/api/admin/{options,roles,users,sessions,widget-tokens,audit}`, `/api/admin/me/password` | مدیریت کاربران، نقش‌ها، نشست‌های فعال، توکن‌های ویجت و لاگ ممیزی |
| **`tickets.py`** | `/api/tickets`, `/api/tickets/{id}`, `/api/tickets/{id}/messages`, `/api/tickets/{id}/status` | سامانه تیکت و پشتیبانی داخلی |
| **`widget.py`** | `/api/mobile/widget-token` (POST/DELETE), `/api/mobile/widget-pulse` | صدور توکن دستگاه و ارائه خلاصه پالس فروش برای ویجت موبایل (با کش `no-store` و رفرش ۱۵ دقیقه‌ای) |

---

## ۶. معماری فرانت‌اند و سیستم طراحی

- **اسکلت و ناوبری:** `App.jsx` و `ExecutiveDashboard.jsx` با روتینگ مبتنی بر Hash (`#overview`, `#branch`, `#customer_status`, `#club_b2b`, ...) و فیلتر داینامیک منوها بر اساس `allowedPages` کاربر.
- **صفحات و ماژول‌ها:** پوشه‌های ماژولار (`overview/`, `monthly/`, `trend/`, `branch/`, `growth/`, `club/`, `components/`, `lib/`) و صفحات مستقل (`CustomerStatusPage.jsx`, `CustomerMetricsPage.jsx`, `VisitorPage.jsx`, `ParetoPage.jsx`, `QuantityPage.jsx`, `ReturnsPage.jsx`, `TargetPage.jsx`, `AdminPage.jsx`, `ChatPage.jsx`, `MobileWidgetView.jsx` و ...).
- **سیستم طراحی (Executive Matte Dark Theme):**
  - پس‌زمینه `#090C0B` تا `#0F1412` با کارت‌های Glassmorphism (`bg-[#0F1412]/90 backdrop-blur-xl border border-white/[0.06] rounded-2xl`).
  - **پالت معنایی رنگ‌ها:**
    - فروش ریالی: `emerald` (`#10B981`)
    - حجم تعدادی / کارتن: `violet` (`#8B5CF6`)
    - مشتریان و پایگاه جامع: `blue` / `cyan` (`#38BDF8` / `#06B6D4`)
    - بودجه و تحقق تارگت: `amber` (`#F59E0B`)
    - ریزش و مرجوعی: `rose` (`#F43F5E`)
- **استانداردسازی بومی در `format.js` و `api.js`:**
  - توابع `fa`, `fa1`, `fa2`, `billions`, `billions1`, `monthName`, `monthLabel` برای یکپارچگی ارقام فارسی و مبالغ میلیارد ریال.
  - مدیریت متمرکز خطای `401` در `api.js` از طریق پرتاب رویداد `sr-unauthorized` و هدایت خودکار به صفحه لاگین.

---

## ۷. پایپ‌لاین‌های داده، همگام‌سازی و استقرار

1. **بارگذاری آفلاین و اتوماسیون محلی:**
   - کنسول `SR.bat` برای تبدیل و بارگذاری فایل‌های اکسل (`SR-1405.xlsx`, `Product.xlsx`, `Target.*.xlsx`, `40614*.xlsx`, `اطلاعات کامل مشتریان.xlsx`).
   - `publish-customers.bat`: اجرای `tools/convert_customer/convert_customer.py`، تولید `customer.tsv`، انتقال به سرور با SCP و اینجِست ۸۴,۷۸۰ رکورد در `dim_customer`.
   - `scripts/publish_to_server.ps1`: استخراج DAX، تولید TSV، بررسی Checksum با SHA-256 و انتقال امن.
2. **همگام‌سازی زنده BI (`bi_sync_service.py` و `bi_scheduler.py`):**
   - اتصال به SQL Server BI، اجرای ۳ Stored Procedure و به‌روزرسانی اتمیک جداول در `sr.duckdb` از طریق سرویس `sr-sync`.
3. **پروتکل استقرار روی سرور (`178.252.136.184:2222`):**
   - تست بک‌اند: `pytest -q D:\sr\backend\tests`
   - بیلد فرانت‌اند: `npm --prefix D:\sr\frontend run build`
   - انتقال کدهای `backend/app/*` و `frontend/dist/*` با `scp -P 2222 -i ~/.ssh/sr_deploy`
   - ری‌استارت سرویس `systemctl restart sr-api` و بررسی وضعیت آن.
   - **قانون پاکیزگی گیت:** هیچ فایل داده (`*.duckdb`, `*.sqlite`, `*.xlsx`, `*.tsv`) نباید وارد مخزن گیت شود.

---

## ۸. تحلیل بدهی فنی، ناهماهنگی‌ها (Drift) و پیشنهادهای معماری

### ۸.۱ ناهماهنگی‌های مستندات و کد (Drift Summary)

1. **دوگانگی الگوی محاسبه کارتن (`unit_multiplier` در برابر `cartons_per_unit`):** بخش‌هایی از کد (`query_helpers.py:CARTON_JOIN`) از `dim_product.cartons_per_unit` استفاده می‌کنند، در حالی که اصلاح اخیر (`5b2cd1e`) ستون `unit_multiplier` را از `dim_sales_unit` به `fact_sales` اضافه کرده است. باید یک قرارداد واحد و قطعی برای تمام اندپوینت‌ها مستند و تثبیت شود.
2. **وضعیت ویجت موبایل و APK:**
   - در `App.jsx` صفحه `#widget` به صورت موقت متوقف (paused) شده، در حالی که `manifest.webmanifest` میانبر `/#widget` را دارد.
   - مستندات قدیمی ویجت، مدل توکن را per-account می‌دانند در حالی که کد `widget_tokens.py` مدل **per-device** را پیاده‌سازی کرده است.
3. **باشگاه مشتریان (`ActivityRingsWidget.jsx`):** وجود مقدار پیش‌فرض ساختگی (`data.collection_rate || 0.92`) برخلاف مصوبه حذف داده‌های ساختگی در مشخصات لدر.
4. **مستندات طرح قدیمی (`superpowers/plans/`):** ارجاع به مسیر منسوخ `ubuntu-server/` به جای ساختار فعلی `D:\SR\backend` و `D:\SR\frontend`.

### ۸.۲ بدهی‌های فنی کلیدی (Technical Debt)

| حوزه | شدت | شرح مشکل |
|---|---|---|
| **حجم فایل‌های فرانت‌اند** | متوسط | چند فایل (مانند `ExecutiveDashboard.jsx`، `AdminPage.jsx`، `SalesOverview.jsx`) بیش از ۱,۰۰۰ خط هستند و نگهداری آن‌ها دشوار است. |
| **نبود Type Safety در فرانت‌اند** | متوسط | کل فرانت‌اند به صورت JSX بدون TypeScript نوشته شده و قراردادهای API ضمنی هستند. |
| **پراکندگی کوئری‌های SQL** | متوسط | کوئری‌های تحلیلی به صورت f-string در چندین فایل (`api.py`, `returns.py`, `target.py`, `analytics_metrics.py`) پراکنده هستند. |
| **محدودیت نرخ درخواست (Rate Limiting)** | متوسط | فقط اندپوینت لاگین دارای `LoginLimiter` است و اندپوینت‌های سنگین تحلیلی (مانند `/api/breakdown`) بدون Rate Limit هستند. |
| **تست‌های پوشش شاخص‌ها** | متوسط | تست‌های `test_customer_metrics.py` و `test_product_metrics.py` بسیار مختصر هستند و تست E2E فرانت‌اند (Playwright) وجود ندارد. |
| **ماژول آزمایشی ایجنت (`agent/`)** | پایین | ماژول LangGraph با وجود پرچم `ENABLE_EXPERIMENTAL_AGENT` نیازمند ارزیابی آفلاین و تست جامع پیش از فعال‌سازی عمومی است. |

### ۸.۳ نقشه راه پیشنهادی (اولویت‌بندی‌شده برای فازهای بعدی اجرا)

1. **فاز کوتاه‌مدت (پایدارسازی و هم‌راستاسازی):**
   - یکسان‌سازی کامل منطق محاسبه کارتن (`unit_multiplier`) در کل بک‌اند و حذف fallbackهای ساختگی در `ActivityRingsWidget.jsx`.
   - افزودن Rate Limiter سبک مبتنی بر کاربر/IP برای اندپوینت‌های تحلیلی سنگین.
   - تعیین تکلیف وضعیت `#widget` در `App.jsx` و `manifest.webmanifest` و به‌روزرسانی مستندات قدیمی (`docs/`).
2. **فاز میان‌مدت (معماری و کیفیت کد):**
   - شکستن کامپوننت‌های بالای ۵۰۰ خط فرانت‌اند با الگوی **Compound Components + Local React Context** (سقف ۳۵۰ خط برای هر فایل).
   - متمرکزسازی کوئری‌های DuckDB در یک لایه `queries/` برای حذف تکرار و سهولت ممیزی.
   - افزودن تایپ‌های TypeScript به صورت تدریجی با شروع از `api.js` و `format.js`.
3. **فاز بلندمدت (مقیاس‌پذیری و مشاهده‌پذیری):**
   - راه‌اندازی Structured JSON Logging همراه با Request ID برای ردیابی خطاها بدون نیاز به بررسی دستی لاگ سرور.
   - بررسی الگوی Snapshot Read-Only برای `sr.duckdb` جهت تفکیک کامل ترافیک خواندن از پنجره نوشتن سرویس `sr-sync`.

---

## ۹. مصوبات قطعی معماری و قراردادهای اجرایی (Approved Architecture Decisions — ADRs)

این بخش حاصل بازبینی سخت‌گیرانه (Goldfish Review) و تصمیم‌گیری قطعی برای رفع تمام فرضیات پنهان، حالت‌های مرزی و تضادهای امنیتی/پرفورمنسی پیش از ورود به فاز پیاده‌سازی است:

| شناسه | موضوع | تصمیم قطعی مصوب | الزامات اجرایی در فاز پیاده‌سازی |
|---|---|---|---|
| **ADR-01** | **قرارداد واحد محاسبه کارتن** | یکسان‌سازی کامل روی `unit_multiplier` | تمام کوئری‌های تعدادی باید از `sum(qty * coalesce(unit_multiplier, 1.0))` در `fact_sales` استفاده کنند. الگوی قدیمی `CARTON_JOIN` (`dim_product.cartons_per_unit`) بازنشسته و حذف می‌شود. |
| **ADR-02** | **سیاست مطلق حریم خصوصی (`PII_EXCLUDED`)** | حذف کامل ستون‌های PII در زمان اینجِست | ستون‌های حساس (`phone`, `mobile`, `address`, `address_title`, `national_code`, `longitude`, `latitude`) نباید در `ingest_customer` وارد `sr.duckdb` شوند و باید در لایه تبدیل/اینجِست حذف گردند. |
| **ADR-03** | **رفع تداخل قفل DuckDB و بهینه‌سازی کارایی** | الگوی **Snapshot / Atomic Swap** + کش درون‌پروسه‌ای | سرویس `sr-sync` تغییرات را روی فایل موقت اعمال و با جایگزینی اتمیک منتشر می‌کند تا `sr-api` بدون خطای Lock بخواند. کش خواندن بر اساس `(ingest_manifest.loaded_at, core, scope, query_params)` کلیدگذاری می‌شود. |
| **ADR-04** | **تکلیف ماژول‌های `#widget` و `agent/`** | غیرفعال/آزمایشی در پروداکشن | لینک‌های مرده `#widget` از `manifest.webmanifest` پاکسازی می‌شوند. ماژول `agent/` پشت پرچم `ENABLE_EXPERIMENTAL_AGENT=false` و دسترسی انحصاری Superadmin باقی می‌ماند و ملزم به اعمال `rbac.scope_clause()` و مسدودسازی جداول حساس است. |
| **ADR-05** | **همگام‌سازی خودکار RBAC** | Migration نسخه‌بندی‌شده در Startup | در راه‌اندازی بک‌اند (`rbac.py`)، یک Migration خودکار و Idempotent لیست `PAGES` را با نقش‌های پیش‌فرض در `accounts.sqlite` همگام می‌کند تا دیپلوی صفحه جدید بدون کوئری دستی انجام شود. |
| **ADR-06** | **محدودیت نرخ درخواست (Rate Limiting)** | مدیریت منحصراً در لایه **Nginx** | سیاست‌های محدودسازی نرخ درخواست (`limit_req_zone` / `limit_req`) روی اندپوینت‌های تحلیلی سنگین در پیکربندی Nginx اعمال می‌شود و منطق Rate Limit اضافه وارد FastAPI نمی‌شود. |
| **ADR-07** | **حالت‌های مرزی داده و گذار سال مالی** | نمایش `N/A` برای نبود داده + جداسازی `core` + پشتیبانی چندساله | ماه‌های فاقد داده مرجوعی (`140501`، `140502`) به جای `0%` با `N/A` (`null`) نمایش داده می‌شوند. کلیدهای `dim_customer` و `dim_product` در صورت نیاز با `core` تفکیک می‌شوند و تقویم/تعطیلات `SR_HOLIDAYS` برای گذار به سال `1406` ساختار چندساله می‌گیرد. |
| **ADR-08** | **امنیت نشست، ویجت و `LoginLimiter`** | اعتبارسنجی زنده در ویجت + پایداری `LoginLimiter` در SQLite | در صورت فعال‌بودن ویجت، هر درخواست `/api/mobile/widget-pulse` باید `users.is_active` و `scope` فعلی را چک کند. وضعیت قفل `LoginLimiter` به جدول اختصاصی در `accounts.sqlite` منتقل می‌شود تا با ری‌استارت `sr-api` پاک نشود. |
