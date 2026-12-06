# ممیزی فنی، مهندسی داده، امنیت، ایجنت و DevOps — نسخه پس از تحول (`2be0213`)

**شناسه کارگروه:** `TEAM 01 — Engineering, Data & Security Board`  
**مبنای بررسی:** مخزن `D:\SR` روی کامیت `2be0213` (فقط‌خواندنی / بدون تغییر کد و دیتابیس)  
**وضعیت تست‌های تاییدشده روی کد فعلی:**
- **بک‌اند (`pytest`):** `364 passed, 6 warnings` در `1580.33s` (`26m 20s` با `backend\.venv\Scripts\python.exe -m pytest -q backend\tests`)
- **فرانت‌اند (`vitest`):** `12 test files, 56 passed` در `22.14s` (`npm test -- --run`)

---

## بخش ۱: موجودی واقعی کد، اندپوینت‌ها و تطبیق با `NOTEBOOK_MEMORY.md`

### ۱.۱ موجودی فایل‌های بک‌اند (`47` فایل پایتون در `backend/app/`)
بررسی مستقیم `backend/app/` (بدون احتساب `__pycache__/`):
- **هسته API، احراز هویت، RBAC، تنظیمات، DB و پایپ‌لاین Sync (۱۸ فایل + ۱ آرتیفکت زاید):** `api.py` (`1,428` خط — کاهش‌یافته از `~2,128` خط قبلی، شامل ۳۰ مسیر مستقیم `@app.*` و ۱۹ `include_router`), `main.py` (۱ خط)، `config.py`, `db.py`, `schema.py`, `ingest.py`, `queries.py`, `query_helpers.py`, `auth.py`, `rbac.py`, `admin.py`, **`admin.py.bak-1792516178`** (آرتیفکت untracked روی دیسک), `bi_scheduler.py`, `bi_sync_service.py`, `sql_source.py`, `diagnostics.py`, `jalali.py`, `normalize.py`, `xlsx.py`.
- **روترها و ماژول‌های دامنه‌ای تفکیک‌شده (۱۱ فایل):** `analytics_alerts.py`, `analytics_metrics.py`, `api_customer_status.py`, `api_inactive.py`, `api_invoice.py`, `meetings.py`, `returns.py`, `supervisor.py`, `target.py`, `target_sales.py`, `vip.py`.
- **پشتیبانی، پایگاه دانش و ویجت (۴ فایل):** `knowledge_base.py`, `tickets.py`, `widget.py`, `widget_tokens.py`.
- **باشگاه مشتریان، نردبان و EGM (۷ فایل):** `club.py`, `club_store.py`, `club_egm.py`, `club_egm_engine.py`, `club_ladder.py`, `club_ladder_data.py`, `club_ladder_report.py`.
- **پکیج ایجنت هوشمند (`agent/`, ۵ فایل):** `agent/__init__.py`, `agent/db.py`, `agent/graph.py`, `agent/llm.py`, `agent/sales_tool.py`.
- **Init (`__init__.py`):** ۱ فایل.  
*(تبصره: فایل‌های بایت‌کد قدیمی `carton_units.cpython-314.pyc`، `club_scorecard_v4.cpython-314.pyc` و `club_scorecard_v4_api.cpython-314.pyc` هنوز در `backend/app/__pycache__/` باقی مانده‌اند.)*

### ۱.۲ نقشه ۱۳۴ مسیر API و کنترل RBAC (`rbac.py:610-656`)
تمامی **۱۳۴ متد-مسیر `/api/*`** از گیت احراز هویت `require_login` و کنترل `rbac.allowed()` عبور می‌کنند:
- `app.api` (۳۰ روت)، `app.admin` (۲۰)، `app.club` (۱۰)، `app.club_egm` (۳۳)، `app.vip` (۷)، `app.knowledge_base` (۵)، `app.tickets` (۵)، `app.supervisor` (۳)، `app.api_invoice` (۳)، `app.widget` (۳؛ غیرفعال با ۵۰۳)، `app.analytics_alerts` (۲)، `app.analytics_metrics` (۲)، `app.api_customer_status` (۲)، `app.api_inactive` (۲)، `app.returns` (۲)، `app.meetings` (۱)، `app.target` (۱).
- ۲۷ کلید صفحه در `rbac.PAGES` (`rbac.py:35-37`) + `ADMIN_ONLY_PAGES = frozenset({"health", "chat"})` (`rbac.py:615`) کاملاً با ۲۷ کلید `NAV` در `ExecutiveDashboard.jsx` و ۲۸ گروه `PERMISSION_GROUPS` در `AdminPage.jsx` همگام شده‌اند.

### ۱.۳ جدول مغایرت‌های `NOTEBOOK_MEMORY.md` با کد و دیتابیس واقعی (`2be0213`)

| موضوع در `NOTEBOOK_MEMORY.md` | وضعیت واقعی در کد و `data/sr.duckdb` (`2be0213`) | شدت و اثر |
| :--- | :--- | :--- |
| **`fact_sales` با ۴۶ ستون و `unit_multiplier` رسمی** (`lines 29, 122-126`) | در `data/sr.duckdb` لوکال (`980,994` ردیف) `fact_sales` **۴۵ ستون** دارد (`unit_multiplier` غایب است)، `dim_sales_unit` وجود ندارد و `dim_product` فقط ۷ ستون دارد | **بحرانی (`F-01`, `F-02`)** |
| **ماژول `carton_units.py` و تبدیل واحد کارتن** (`lines 122, 221, 333`) | `carton_units.py` در کامیت `041a7aa` حذف شده و فقط `.pyc` مانده؛ رابط کاربری ~۱۲ صفحه همچنان «قلم کالا» می‌نویسد | **بالا (`F-02`)** |
| **متد اتصال `get_db()`** (`line 65, 331`) | اتصال واقعی از طریق `db.connect()` و `db.staged_connect()` در `backend/app/db.py` انجام می‌شود | **اطلاعاتی (`F-11`)** |
| **حذف کامل PII از `dim_customer`** (`ADR-02`) | در کد `schema.py:48-52` و `convert_customer.py` محدود به ۱۴ ستون شده، اما `data/sr.duckdb` لوکال (`2026-11-25`) و `data/raw/customer.tsv` (`2026-11-28`) هنوز **۲۱ ستون با تلفن/موبایل/آدرس/کدملی/لوکیشن** دارند | **بالا (`F-03`)** |
| **وجود `customer_month` و تک-پایپ‌لاین BI** | `customer_month` فقط در مستندات طراحی وجود دارد (هیچ جدول/ویویی در DuckDB نیست)؛ `sql_source.py` و `bi_sync_service.py` هنوز موازی‌اند | **متوسط (`F-09`, `F-10`)** |

---

## بخش ۲: باگ‌های بحرانی مهندسی داده و محاسبات BI (`Confirmed`)

### ۲.۱ `F-01` — خطای خاموش (Silent Corruption) در `bi_sync_service.py`
در `backend/app/bi_sync_service.py:400-404, 421-424, 513-570, 591-629`:
1. تابع `execute_bi_sync` فقط زمانی `ingest.initialize()` را صدا می‌زند که `fact_sales` اصلاً وجود نداشته باشد (`if not has_fact:`). در نتیجه روی یک دیتابیس ۴۵ستونی موجود، جدول استیجینگ (`SELECT * FROM fact_sales WHERE 1=0`) بدون ستون `unit_multiplier` ساخته می‌شود و `INSERT INTO fact_sales_staging` نیز آن را درج نمی‌کند.
2. بدتر اینکه، خطوط `591-629` کل عملیات خواندن `dim_sales_unit`، به‌روزرسانی `main_group`/`sub_group`/`sales_unit_multiplier` در `dim_product` و پرکردن `main_group` جایگزین را در **یک بلوک `try ... except Exception` واحد** قرار داده‌اند. به محض غیبت `dim_sales_unit` (یا ستون آن در `dim_product`)، خط ۵۹۵ خطای `CatalogException` می‌اندازد و **کل آپدیت‌های `main_group`، `sub_group`، `unique_product_code` و `unit_multiplier` بی‌سروصدا رد می‌شوند**. در داده فعلی `sr_kg_140508`، نرخ پرشدن `unique_product_code` برابر **`0 / 97,706`** است!
3. به علاوه، هیچ تست واحد با SQL Mocked برای مسیر موفق (`happy path`) در `execute_bi_sync` وجود ندارد؛ به همین دلیل این نقص از چشم `364 passed` مخفی مانده است.

### ۲.۲ `F-04` و `F-05` — واگرایی فرمول‌های مالی و مشتری در بک‌اند
- **باگ `meetings.py:67, 94-95, 410-411` (`F-04`):**
  1. متدهای گزارش جلسات مقدار `sum_qty_net` را برابر `sum_qty` گذاشته‌اند؛ یعنی **اقلام اشانتیون (`is_promo`) را در فروش خالص تعدادی شمرده‌اند** (برخلاف `api.py:320,404`, `analytics_alerts.py:154` و `sales_tool.py:75`).
  2. در محاسبه `net_rial` بخش پارتو و روند (`94, 410`) هم `promo_kala` کسر نشده و هم `COALESCE` فقط دور کل تفریق گذاشته شده نه تک‌تک `SUM(...)`ها؛ اگر در یک برش یکی از ستون‌های تخفیف تماماً `NULL` باشد، کل `net_rial` صفر (`0`) می‌شود!
- **تضاد فرمول `churn` (`F-05`):**
  - `analytics_metrics.py:171-172`: `len(prev - curr) / len(prev) * 100`
  - `api_customer_status.py:162, 189`: `churn_m / (churn_m + buy_m) * 100` که `buy_m` شامل مشتریان جدید هم هست و باعث می‌شود `customer_status` نرخ ریزش را همیشه کمتر از `customer_metrics` نشان دهد.
- **سه‌گانگی `net_rial` و `active_customers` (`F-05`):**
  - `queries.py:35` تخفیف‌ها را کم می‌کند (`net_rial`)؛ اما `/api/quantity` (`api.py:651,702`)، `vip.py` و `club.py:29` از `SUM(rial_vat) FILTER (WHERE NOT is_promo)` بدون کسر تخفیف استفاده می‌کنند؛ و `diagnostics.py:104` / `bi_sync_service.py:636` به اشتباه جمع ناخالص کل را `total_net_rial` می‌نامند.

### ۲.۳ باگ `gen_queries.py`، `sync.py` و قدیمی‌بودن `PROMO_KALA`
- **`scripts/gen_queries.py:9` (`F-08`):** با نوشتن `f"14050{m}"` برای ماه‌های ۱۰، ۱۱ و ۱۲ فایل‌های ۷رقمی نامعتبر `sr_kg_1405010.dax` ساخته است و اسکریپت `publish_to_server.ps1 -Scope recent` را برای پایان سال می‌شکند.
- **`scripts/sync.py:30-32`:** فایل‌های `SALESUNIT_FILE` (`salesunit.tsv`) و `CUSTOMER_FILE` (`customer.tsv`) را پایش نمی‌کند (`publish_to_server.ps1:110` نیز `salesunit.tsv` را تایید نمی‌کند).
- **`config.py:8` / `schema.py:67`:** منبع `PROMO_KALA_SOURCES` همچنان به نام پروسیجرهای `1404` اشاره دارد (`STALE_PROMO_MEASURE`).

---

## بخش ۳: ممیزی همزمانی، امنیت RBAC، ایجنت AI، DevOps و پوشش تست

### ۳.۱ همزمانی DuckDB و معماری تک‌پردازشی (`F-09`, `F-10`)
- **نقاط قوت:** الگوی `db.staged_connect()` (`db.py:58-84`) + قفل cross-process روی `sync.lock` + جایگزینی اتمیک `safe_replace` (۱۵ بار تلاش مجدد) مشکل قفل همزمان خواندن/نوشتن در `sr.duckdb` را حل کرده و `rbac.touch_session()` نوشتن روی SQLite را هر ۶۰ ثانیه debounce می‌کند.
- **نقاط ضعف باقیمانده:**
  1. `bi_sync_service.py:317-347, 752-755` به جای استفاده از `db.sync_file_lock` قفل فایل را مجدد پیاده کرده و در ویندوز قبل از بستن هندل، `LK_UNLCK` را صدا نمی‌زند. همچنین `_check_and_recover_stale_lock()` (`249-291`) اسم ترد `"bi-sync-worker"` را فرض می‌گیرد و اگر سینک از CLI اجرا شود و بیش از ۳۰۰ ثانیه طول بکشد، اشتباهاً آن را `failed` علامت می‌زند.
  2. **`club_store.py:207-222` (`club.duckdb`):** برخلاف `sr.duckdb`، با حالت مستقیم Read-Write باز می‌شود (نه staged) و اندپوینت‌های خواندنی در `club_egm.py:262,321,375,481,550` بدون گرفتن `write_lock` به آن وصل می‌شوند. اگر `bi_sync_service` روزی در یک سرویس مجزای `sr-sync` اجرا شود، خطای قفل ایجاد خواهد کرد.
  3. **وابستگی کامل به تک‌ورکر بودن `uvicorn`:** کش‌های `_READ_CACHE`، `_EGM_SYNC_CACHE`، `_board_cache` و `bi_scheduler` تماماً درون‌پردازشی (In-Process) هستند.

### ۳.۲ امنیت، RBAC و خطای مهاجرت دیتابیس (`F-06`)
- **`rbac._migrate()` (`rbac.py:163-220`) — باگ مهاجرت `meeting_report`:** دیتابیس‌های موجود SQLite که قبلاً `schema_migrations = 1` را اجرا کرده‌اند (دیتابیس لوکال تاریخ `2026-11-28` دارد) فقط در نسخه ۱ پر شده‌اند؛ هیچ نسخه ۳ (`version=3`) برای افزودن `meeting_report` به نقش‌های `مدیرعامل`, `معاونت فروش`, `مدیر شعبه` و `سرپرست شعبه` وجود ندارد.
- **منطق `AND 1=0` سرپرست در `customer_status` (`rbac.py:568-581`) و نقص VIP (`vip.py:203`):** چون `dim_customer` ستون `supervisor` ندارد، کوئری وضعیت مشتری برای نقش سرپرست آگاهانه `AND 1=0` (خروجی صفر) برمی‌گرداند.

### ۳.۳ معماری ایجنت هوشمند (`backend/app/agent/`)
- **نقاط قوت:** نبود SQL آزاد (استفاده از ابزارهای پارامتریزه در `sales_tool.py` با اعمال کامل `rbac.scope_clause()`), گراف قطعی `recall -> tool -> answer` (`graph.py:60-71`) و timeout 30 ثانیه‌ای در `llm.py:41`.
- **نقاط ضعف:**
  1. `ENABLE_EXPERIMENTAL_AGENT = False` (`config.py:27`) است، اما `/api/meta` این فلگ را اعلام نمی‌کند و آیتم «دستیار هوشمند» همچنان در سایدبار ادمین نمایش داده شده و در اولین پیام ۴۰۴ می‌دهد.
  2. مسیریابی `dispatch_question` (`sales_tool.py:216-251`) صرفاً کلیدواژه‌ای است (`تارگت`, `شعبه`, `مقایسه`, `هشدار`, `فروش`) و فاقد ابزار برای `returns`, `customer_status`, `inactive` است؛ همچنین در حالت `core == "all"` آخرین ماه را فقط از `kg` می‌خواند.
  3. پرامپت سیستم (`graph.py:15`) واحد را «کارتن» اعلام می‌کند در حالی که UI می‌گوید «قلم کالا».
  4. `agent/db.py:34-41` ساخت `_engine`/`_Session` را بدون قفل انجام می‌دهد و `api.py:1399-1400` خطاهای چت را بدون ثبت traceback به ۵۰۲ تبدیل می‌کند.

### ۳.۴ DevOps (`scripts/deploy.ps1`) و سرعت تست‌ها (`26m 20s`)
- **`deploy.ps1:113,123,132` (`F-07`):** دستور `scp -r "$BackendSrc/."` تمام فایل‌های untracked از جمله `admin.py.bak-1792516178` و فایل‌های `__pycache__/*.pyc` ماژول‌های حذف‌شده (`carton_units`, `club_scorecard_v4`) را روی سرور پروداکشن `/opt/sr/backend/app/` آپلود می‌کند و فایل‌های حذف‌شده را پاک نمی‌کند؛ همچنین پرچم‌های اجباری `-o ConnectTimeout=8 -o BatchMode=yes` و `-n` روی SSH در این اسکریپت رعایت نشده‌اند.
- **کندی شدید تست بک‌اند (`26m 20s`):** تست‌ها مکرراً `auth.hash_password` را با هزینه پروداکشن `SCRYPT_N=2**15` صدا می‌زنند و هنوز هیچ تست happy-path برای `bi_sync_service.execute_bi_sync` و تساوی فرمول `meetings.py` / `churn` نوشته نشده است.
