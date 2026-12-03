# ۰۱ — ممیزی فنی، مهندسی داده، بک‌اند، امنیت، ایجنت هوشمند و DevOps

> **وضعیت ممیزی:** خوانش و بازبینی جامع فقط‌خواندنی (Read-Only) بر روی مخزن `D:\SR` (شاخه `main`، بدون تغییر کد و بدون استقرار روی Production).  
> **تطبیق با مرجع:** کلیه بندهای `NOTEBOOK_MEMORY.md` و `EGM_TECHNICAL_DESIGN_SPEC.md` مستقیماً با سورس کد فعلی تطبیق داده شده‌اند.  
> **نتایج تست مشاهده‌شده تا این لحظه:**  
> - **Frontend (`npm --prefix frontend test -- --run` — Vitest v5.1.0):** **۳۷ تست موفق، ۲ تست شکست‌خورده** در `src/Phase1.test.jsx` (`contains the 3 required sub-items in Customer Club B2B pillar` و `contains the 3 required sub-items in Visitor Club pillar`؛ هر دو به دلیل کاهش آیتم‌های سایدبار باشگاه‌ها از ۳ به ۱ در `ExecutiveDashboard.jsx:129-149` از انتظار ۳ به دریافت ۱ سقوط کرده‌اند).  
> - **Backend (`D:\SR\backend\.venv\Scripts\python.exe -m pytest -q D:\SR\backend\tests`):** **۳۳۵ تست موفق (`335 passed, 6 warnings in 703.96s`)**؛ نکته مهم: این تست‌ها با وجود پاس شدن، پوشش کافی برای باگ‌های کشف‌شده (`meetings.py` نشت اسکوپ، `returns.py` اسکوپ `office`، `supervisor.py:222`، `analytics_metrics` چندساله، و یکسان‌سازی فرمول `net_rial`/`active_customers`) ندارند و تست‌های `test_agent.py` کاملاً mocked هستند.

---

## ۱. نقشه واقعی معماری فنی و انحراف از `NOTEBOOK_MEMORY.md` (EGM Inventory)

### ۱.۱ موجودی واقعی کد و پایگاه‌های داده
| لایه | اجزای واقعی مشاهده‌شده در مخزن | توضیح و وضعیت |
|---|---|---|
| **Backend API (`backend/app/`)** | ۳۷ ماژول پایتون؛ `api.py` (۲۱۲۸ خط، ۳۷ route مستقیم + ۱۵ `include_router`) | تمرکز بیش از حد منطق تحلیلی در `api.py`؛ شامل ماژول‌های `queries.py`، `query_helpers.py`، `analytics_metrics.py`، `target.py`، `target_sales.py`، `returns.py`، `supervisor.py`، `vip.py`، `meetings.py`، `club*.py` (۷ فایل)، `rbac.py`، `auth.py`، `admin.py`، `tickets.py`، `knowledge_base.py`، `widget.py`، `widget_tokens.py`، `diagnostics.py`، `ingest.py`، `bi_sync_service.py`، `bi_scheduler.py`، `sql_source.py`، `agent/*` (۵ فایل). |
| **Analytical DB (`sr.duckdb`)** | ۶ جدول اصلی + لاگ و مانیفست: `fact_sales` (**۴۶ ستون** در `ingest.py:26-31`)، `dim_customer` (**۱۴ ستون** بدون PII در `schema.py:48-52`)، `dim_product` (`schema.py:23-31`)، `dim_sales_unit` (`schema.py:35-37`)، `fact_target` (`ingest.py:43-44`)، `fact_returns` (`ingest.py:46-48`)، `ingest_manifest`، `bi_sync_logs`. | **نکته مهم:** فایل `dim_vip_customer` نیز در `vip.py:91-113` با `staged_connect` مدیریت می‌شود. |
| **Transactional DB (`accounts.sqlite`)** | ۹ جدول (`rbac.py:43-125`): `roles`، `users`، `audit_log`، `sessions`، `tickets`، `ticket_messages`، `login_failures`، `schema_migrations`، `kb_articles` (+ توکن‌های ویجت در `widget_tokens.py`). | `PAGES` شامل **۲۷ صفحه** است (`rbac.py:35-37`). |
| **Loyalty DB (`club.duckdb`)** | ۱۸ جدول در `DDL` (`club_store.py:17-83`): ۱۱ جدول فعال (`plans`، `member_links`، `egm_rules`، `egm_events`، `egm_ledger`، `egm_tiers`، `egm_missions`، `egm_rewards`، `egm_redemptions`، `ladder_monthly_snapshots`، `visitor_overrides`) + **۷ جدول مرده/بلااستفاده** (`points` و ۶ جدول v4 با پیشوند `club_*`). | فایل‌های `club_scorecard_v4*.py` در کامیت `5bdad75` حذف شده‌اند و فقط `__pycache__/club_scorecard_v4*.pyc` باقی مانده است. |
| **Agent Memory (`agent_memory.sqlite`)** | جدول `agent_insights` (`backend/app/agent/db.py:18-26`). | بدون UI مدیریت، بدون embedding، جست‌وجوی `LIKE` روی کلمات ≥۲ حرف. |
| **Frontend (`frontend/src/`)** | React `19.3.0`، Vite `8.3.4`، Tailwind `4.3.3`، Recharts `3.10.1`، Motion `14.13.0` (`package.json`). ۲۷ مسیر در `NAV` + `admin` + `widget` (غیرفعال) + `LoginPage`. | چانک‌های سنگین در `dist/`: `logo.jpg` (۱.۶۴ MB)، `charts-vendor` (۴۴۲ KB)، `index.css` (۳۳۱ KB)، `ClubPages` (۱۰۰ KB). |
| **Infrastructure & Tools** | `deploy/sr-api.service`، `deploy/sr-sync.service`، `deploy/nginx/*.conf`، `scripts/*.ps1`، `tools/*`. | `sr-api` زمان‌بند `bi_scheduler` را در lifespan اجرا می‌کند؛ `sr-sync` اسکریپت `scripts/sync.py` را اجرا می‌کند. |

### ۱.۲ مغایرت‌های اثبات‌شده بین `NOTEBOOK_MEMORY.md` / `EGM_TECHNICAL_DESIGN_SPEC.md` و کد واقعی
| مرجع مستندات | ادعای ثبت‌شده در مستند | واقعیت کد فعلی |
|---|---|---|
| `NOTEBOOK_MEMORY.md:29,122-126,221,333` | حجم‌ها بر حسب **کارتن** از طریق `carton_units.py` محاسبه می‌شوند. | کامیت `041a7aa` فایل `carton_units.py` را حذف و برچسب‌های UI و کوئری‌های `overview/monthly/pace/growth` را به «قلم کالا» (`SUM(qty)`) برگرداند؛ اما `ingest.py:275-285` و `bi_sync_service.py:599-612` همچنان `sales_unit_multiplier` را در `qty` ضرب می‌کنند و فیلدهای API هنوز `*cartons*` نام دارند. (`DATA-03`) |
| `NOTEBOOK_MEMORY.md:85` | جدول `dim_customer` شامل `phone`، `mobile`، `address` است. | `schema.py:46-52` تمام ۷ ستون PII را از `dim_customer` حذف کرده است؛ اما `tools/convert_customer/convert_customer.py:46-68` هنوز آن‌ها را در `customer.tsv` می‌نویسد! (`SEC-05`) |
| `NOTEBOOK_MEMORY.md:31,126` vs `EGM_TECHNICAL_DESIGN_SPEC.md:118` | `NOTEBOOK_MEMORY.md` می‌گوید `fact_sales` ۴۶ ستون دارد؛ Spec می‌گوید ~۳۰ ستون. | `FACT_DDL` در `ingest.py:26-31` دقیقاً **۴۶ ستون** دارد (`NOTEBOOK_MEMORY.md` درست، Spec غلط). |
| `NOTEBOOK_MEMORY.md:331` | از `with get_db():` برای بستن کانکشن DuckDB نام می‌برد. | تابع `get_db()` وجود ندارد؛ کد از `con = connect(read_only=True)` در `try...finally: con.close()` استفاده می‌کند. |
| `EGM_TECHNICAL_DESIGN_SPEC.md:71,421` | تعداد صفحات `rbac.PAGES` را ۲۶ اعلام می‌کند. | `rbac.py:35-37` دارای **۲۷ صفحه** است. |
| `EGM_TECHNICAL_DESIGN_SPEC.md:108` | سرویس `sr-sync` را مجری `bi_scheduler.py` معرفی می‌کند. | `deploy/sr-sync.service:8` اسکریپت `scripts/sync.py` را اجرا می‌کند؛ `bi_scheduler.run()` در lifespan فایل `api.py:35` داخل `sr-api` اجرا می‌شود. |
| `EGM_TECHNICAL_DESIGN_SPEC.md:259-263,362-367` | مسیرهای `/api/returns/by-*` و روتر `club_scorecard_v4_api.py` را فهرست می‌کند. | `returns.py` فقط `/summary` و `/list` دارد؛ `club_scorecard_v4_api.py` حذف شده است (فقط `.pyc` مانده). |
| `EGM_TECHNICAL_DESIGN_SPEC.md:653` & `transfer_backup.ps1:55` | به پوشه `ubuntu-server/` و اسکریپت `install.sh` ارجاع می‌دهد. | `ubuntu-server/` فقط `frontend/` خالی دارد و `install.sh` روی ریشه سرور فرض شده در حالی که ساختار فعلی در `D:\SR\backend` و `D:\SR\frontend` است. |

---

## ۲. تحلیل فنی کارگروه ۰۱ (تیم‌های موافق و منتقد)

### ۲.۱ یافته‌های `@Data_BI_Architect` — صحت مدل تحلیلی و پایپ‌لاین ETL
1. **`DATA-01` [High | Confirmed] — مقادیر خالی در سینک BI به `''` تبدیل می‌شوند نه `NULL`:**  
   در `bi_sync_service.py:507,530-558` مقدار `None` در پایتون به `""` تبدیل می‌شود و در `INSERT` از `trim()` و `fa_norm()` بدون `NULLIF(..., '')` استفاده می‌شود (در `ingest.py:430` برای `dim_customer` نیز همین مشکل وجود دارد، برخلاف `ingest.py:137` که `NULLIF` دارد). در نتیجه، ردیف‌های فاقد `customer_code`، `visitor_code`، `brand` یا `city_name` به عنوان یک موجودیت واقعی `""` در `COUNT(DISTINCT ...)`، `/api/filters` و `/api/data-health` محاسبه می‌شوند.
2. **`DATA-02` [High | Confirmed] — ناهماهنگی شدید تعاریف KPI در ۷ ماژول:**  
   - **۵ تعریف متفاوت برای `net_rial`:**  
     1. `queries.py:35` (`overview`, `monthly`, `breakdown`, `growth`, `pace`): `SUM(rial_vat) - (promo_kala + total_discount + discount + settlement_discount)`  
     2. `meetings.py:94,375,410`: بدون کسر `promo_kala`  
     3. `vip.py:361` و `supervisor.py:45`: `SUM(rial_vat)` با شرط `NOT is_promo` (بدون کسر تخفیفات و تسویه!)  
     4. `club.py:29`: `SUM(CASE WHEN is_return THEN -ABS(rial_vat) ELSE ABS(rial_vat) END)` (با `ABS` و بدون کسر تخفیف)  
     5. `api.py:585,636` (`/api/quantity*`): `SUM(rial_vat) FILTER (WHERE NOT is_promo)` و `bi_sync_service.py:656` (`sales_vat_total + promo_total - returns_vat_total`).
   - **۴ تعریف متفاوت برای `active_customers`:**  
     1. `queries.py:19` (`overview`/`monthly`/`growth`): `COUNT(DISTINCT customer_code)` روی تمام ردیف‌ها (شامل مرجوعی محض و پروموشن محض و مبالغ صفر/منفی).  
     2. `analytics_metrics.py:121` و `api.py:1594,1697`: `NOT is_promo AND NOT is_return AND rial_vat > 0`.  
     3. `api.py:1148-1164` (`customer_status`): `NOT is_promo AND NOT is_return` بدون شرط `rial_vat > 0`.  
     4. `vip.py:358` و `supervisor.py:42`: `COUNT(DISTINCT CASE WHEN NOT is_return AND rial_vat > 0 ...)`.
   - **۲ فرمول متفاوت برای `churn`:** `analytics_metrics.py:162-163` بر `prev_active_customers` تقسیم می‌کند، ولی `api.py:1193` بر `(churn_m + buy_m)` تقسیم می‌کند!
3. **`DATA-03` [High | Confirmed] — دوگانگی «قلم کالا» و «کارتن» (`unit_multiplier`):**  
   با وجود حذف `carton_units.py` در `041a7aa` و تغییر برچسب UI به «قلم کالا»، خطوط `ingest.py:275-285` و `bi_sync_service.py:599-612` همچنان `qty` را در `dim_product.sales_unit_multiplier` ضرب می‌کنند (و در نبود `unique_product_code` ضریب `1.0` می‌گذارند)، در حالی که `dim_product.cartons_per_unit` (`تعداد در کارتن`) بلااستفاده است و ده‌ها فیلد API هنوز `net_cartons` نام دارند (`api.py:596,628,976` و `analytics_metrics.py:630`). نتیجه این وضعیت مخلوط شدن واحدها در یک ستون و ابهام تجاری است.
4. **`DATA-05` [High | Confirmed] — خنثی‌شدن تخفیفات مرجوعی در سینک زنده BI:**  
   در `bi_sync_service.py:109` (`RETURNS_SPEC`) تعریف شده: `"total_discount": "- ISNULL(DISCOUNT, 0)"` و `"discount": "ISNULL(DISCOUNT, 0)"`. چون `queries.py:15` مقدار `promison_rial` را از `SUM(total_discount) + SUM(discount)` می‌سازد، علامت منفی و مثبت در ردیف‌های مرجوعی همدیگر را خنثی می‌کنند (`0`)!
5. **`DATA-08` [Medium | Confirmed] — کاستی‌های `bi_sync_service.py`:**  
   - فقط هسته `kg` را سینک می‌کند (`ch` هرگز از این مسیر سینک نمی‌شود) و فقط ۲ ماه اخیر (`get_current_jalali_months()` در خط `228-232`) را می‌خواند.  
   - مقدار `"reconciliation_accuracy": "100.00%"` در خط `704` هاردکد شده است (هیچ تطبیقی با مبدا یا اکسل انجام نمی‌شود).  
   - در خط `628-629` خطاهای مرحله ۴ (ضریب کالا و `main_group`) با `logger.warning` بلعیده می‌شوند و وضعیت همچنان `SUCCESS` ثبت می‌شود.  
   - تابع `get_bi_engine()` در هر اجرا Engine جدید می‌سازد و `dispose()` نمی‌شود.  
   - `SR_BI_YEAR` در خط `40` به سال جاری جلالی می‌رود؛ در ۱ فروردین اگر view سال جدید در SQL Server آماده نباشد سینک متوقف می‌شود.
6. **`DATA-09` [Medium | Confirmed] — خلأ ابعاد در `dim_customer` و `fact_target`:**  
   - `dim_customer` ستون `core`، `city` و `state` ندارد (`schema.py:48-52`)؛ در نتیجه برای هسته `ch` نرخ پوشش به کل ۸۴٬۷۸۰ مشتری `kg`-محور تقسیم می‌شود و فیلترهای شهر/استان به `region` نگاشت شده‌اند.  
   - در `target.py:126-130` (`manager_of`) وقتی بیش از یک مدیر در یک `(branch, line)` باشد نگاشت `None` می‌شود و فروش واقعی آن‌ها به سطل `NO_MANAGER` می‌افتد. ضمناً `TARGET_CORES = ("kg",)` بوده و `ch` تارگت ندارد.

### ۲.۲ یافته‌های `@Backend_Logic_Lead` و `@Performance_Engineer`
1. **`DATA-06` [High | Confirmed] — باگ مرجوعی سرپرست فروش:** در `supervisor.py:222` تابع `visitor_returns(con, core_name, name, ...)` نام سرپرست را به عنوان `visitor_code` به `returns.py:244` می‌دهد که خروجی `dispatch_returns` را خالی می‌گذارد.
2. **`DATA-07` [High | Confirmed] — باگ محاسبه روز سال جلالی در `analytics_metrics.py`:** در خطوط `643, 749, 772` روز سال بدون در نظر گرفتن `jdate_key // 10000` (سال) محاسبه می‌شود که در بازه‌های چندساله (۱۴۰۴→۱۴۰۵) فاصله خرید را منفی یا مختل می‌کند.
3. **`BI-08` [Medium | Confirmed] — اختلاف `/api/calendar` و `/api/pace`:** `api.py:1873` روز جاری (`jd`) را از روزهای سپری‌شده حذف می‌کند (`range(1, jd)`) در حالی که `api.py:1919` و `target.py:168` آن را شامل می‌شوند.
4. **`DATA-11` [Medium | Confirmed] — تمرکز بیش از حد و ضعف کش و کوئری:**  
   - `api.py` با ۲۱۲۸ خط، ۳۷ route و ۵۷۰ خط منطق `customer_status` یک فایل متمرکز و سخت‌نگهدار است.  
   - فقط ۷ endpoint از کش `_READ_CACHE` (`query_helpers.py:12-55`) استفاده می‌کنند؛ `/api/filters` (`api.py:404-503`) تا ~۱۹ کوئری بدون کش اجرا می‌کند و `/api/inactive-customers`، `/api/potential-customers`، `/api/visitors`، `/api/target` و `/api/growth` بدون کش هستند.  
   - **تایید زنده روی سرور پروداکشن (`https://copadash.amadehlaziz.com/`):** لود اولیه `#overview` **۴۵ درخواست شبکه** ارسال می‌کند (با تکرار `/api/meta`، `/api/calendar`، `/api/health`، `/api/bi-sync/status` و ۴ درخواست `ERR_ABORTED`)؛ همچنین `/api/inactive-customers` بدون صفحه‌بندی **۶٫۵۹ مگابایت** (`items` را دو بار در `items` و `by_visitor.items` تکرار می‌کند؛ `api.py:1609-1621`) و `/api/potential-customers` **۱۳٫۵۰ مگابایت** JSON خام برمی‌گرداند (`api.py:1691-1730`) که صفحه را بیش از ۵٫۵ ثانیه قفل می‌کند!  
   - `cache_key` (`query_helpers.py:35`) فیلد `trade_supervisors` را در `scope_sig` نگنجانده است (فقط `vip.py` آن را دستی در `extra` می‌فرستد).

### ۲.۳ یافته‌های `@AI_Agent_Architect` — ممیزی ایجنت تحلیلی (`agent/`)
1. **`AGENT-01` [High | Confirmed] — ابزار داده ساختگی (`sales_tool.py`):** تابع `query_sales_db(question: str)` (`backend/app/agent/sales_tool.py:8-21`) پارامتر `question` را **اصلاً نمی‌خواند** و تنها یک کوئری ایستا روی کل تاریخ بدون تفکیک `is_promo`/`is_return` و با جمع زدن `kg+ch` برای ادمین اجرا می‌کند (`SELECT COALESCE(SUM(rial_vat), 0), COUNT(DISTINCT customer_code) FROM fact_sales WHERE 1=1{scope}{cores}`). این در تضاد مستقیم با نمونه سوالات و وعده‌های `ChatPage.jsx:8-12,213,233` («مقایسه این ماه با ماه قبل»، «فروش شعبه تهران در مهر») است و مدل را وادار به توهم (Hallucination) می‌کند.
2. **`AGENT-02` [High | Confirmed] — دور زدن دیتابیس در `graph.py:27-28`:** نود `_recall` در `agent/db.py:46-51` سؤال را به کلمات ≥۲ حرفی می‌شکند و با `OR LIKE` در `agent_insights` می‌گردد؛ هر تطابق حتی با حروف ربط دوحرفی باعث می‌شود `_should_query` مسیر `"answer"` را انتخاب کرده و **اصلاً کوئری دیتابیس اجرا نکند**.
3. **`AGENT-03` [Medium | Confirmed] — نبود محافظ‌های تولیدی در `llm.py` و `api.py`:** `llm.py:41` فاقد `timeout` و `max_retries` است؛ `graph.py:35-45` هیچ System Prompt دامنه‌ای (ریال، جلالی، تفکیک `kg/ch`، منع حدس زدن اعداد) یا تاریخچه گفتگو ندارد؛ و `api.py:2099` فقط `RuntimeError` را می‌گیرد، لذا خطاهای شبکه/مدل باعث خطای ۵۰۰ می‌شوند.
4. **اجماع معماری ایجنت:** استفاده از **Text-to-SQL آزاد رد شد** (به دلیل قواعد ظریف `kg/ch`، `is_promo`، مرجوعی و ریسک نشت اسکوپ). مسیر صحیح، **ابزارهای تایپ‌شده (Typed Semantic Tools)** متصل به لایه معنایی واحد با اعمال اجباری `rbac.scope_clause()` و قفل ماندن `ENABLE_EXPERIMENTAL_AGENT=false` تا تکمیل تست‌های RBAC و دقت است.

### ۲.۴ یافته‌های `@RBAC_Security_Auditor` و `@Adversarial_Code_Reviewer`
1. **`SEC-01` [Critical/High | Confirmed] — نشت اسکوپ در `meetings.py:302-304,355-357`:** در `target_summary` و `returns_summary` تنها شرط `if principal.scope_mode == "branch" and principal.branches:` بررسی می‌شود. کاربران با `scope_mode` برابر `supervisor` یا `office` (و همچنین `branch` با آرایه خالی) تمام تارگت و مرجوعی کل کشور را می‌بینند!
2. **`SEC-02` [High | Confirmed] — کرش ۵۰۰ گزارش مرجوعی برای کاربران `office`:** در `returns.py:119,129,177,212,242` تابع `rbac.scope_clause()` مستقیماً روی `fact_returns` فراخوانی می‌شود؛ اما `fact_returns` فاقد ستون `account_class` است و برای هر کاربر دارای اسکوپ `office` خطای ۵۰۰ `BinderException` می‌دهد.
3. **`SEC-03` [High | Confirmed] — آسیب‌پذیری دسترسی و خطای مسیر در VIP (`vip.py:763-772`):** `POST /api/vip/upload` هیچ چک `is_admin` ندارد، بنابراین هر نقشی که `vip_customers` را در `roles.pages` داشته باشد (از جمله مدیر و سرپرست شعبه به خاطر `_migrate`) می‌تواند کل `dim_vip_customer` کل کشور را پاک و جایگزین کند! همچنین `GET /api/vip/template` بدون `_vip_scope_clause` کل لیست VIP کشور را دانلود می‌دهد، و `VipCustomersPage.jsx:197,285` به `/api/admin/vip/template` لینک داده که برای دستیار/سرپرست VIP خطای ۴۰۳ می‌دهد.
4. **`SEC-04` [High | Confirmed] — `_migrate` غیرآیدمپوتنت و نشت `ADMIN_ONLY_PAGES`:** در `rbac.py:163-210` بلوک اعطای خودکار صفحات در هر راه‌اندازی بدون چک `schema_migrations` اجرا شده و صفحاتی را که ادمین از نقش‌ها برداشته برمی‌گرداند. هم‌زمان `admin.py:310-322` (`DEFAULT_ROLES`) صفحات `health` و `chat` را در SQLite برای نقش‌های غیرادمین ذخیره می‌کند که هنگام ویرایش نقش در `AdminPage` خطای ۴۰۰ ایجاد می‌کند.
5. **`DATA-04` [High | Confirmed] — رقابت نوشتن بدون قفل بین‌فرایندی (`db.py:24-64`):** `staged_connect` (مورد استفاده در `vip.py:99`) تنها یک `RLock` درون‌پروسسی می‌گیرد نه `data/sync.lock`. هم‌زمانی آپلود VIP با `sr-sync` یا `bi_sync_service` باعث بازنویسی و از دست رفتن داده‌ها (Lost Update) می‌شود. به علاوه، منطق بازیابی قفل در `bi_sync_service.py:254,272-282` شاخه `is_timed_out` را بی‌اثر کرده و می‌تواند قفل ترد فعال غیرهم‌نام را آزاد کند.
6. **`SEC-05` [High | Confirmed] — افشای PII در `customer.tsv`:** `tools/convert_customer/convert_customer.py:46-68,198-201` همچنان ۷ ستون حساس (`phone`، `mobile`، `address`، `address_title`، `longitude`، `latitude`، `national_code`) را روی دیسک و سرور می‌نویسد.
7. **`SEC-06`..`SEC-09` [Medium/Low | Confirmed]:** نبود گیت `customer`/`visitor` در `/api/pareto` (`api.py:649-667`) برخلاف `/api/breakdown`؛ گسترش اسکوپ `office` به کل شعبه در `target.py:44-53` و `rbac.py:553-571`؛ افشای `anti_fraud` به غیرادمین در `club_egm.py:240-260`؛ بازتاب بدون اعتبارسنجی `X-Request-ID` (`api.py:64,95`)؛ نگهداری ۱۴ روزه `audit_log` و ثبت نشدن چند رویداد مدیریتی (`sync`، `bi-sync`، `club/link`، `kb`، `egm` ادمین).

### ۲.۵ یافته‌های `@QA_DevOps_Guard` — استقرار، ابزارهای تبدیل و تست‌ها
1. **`DATA-12` [High/Medium | Confirmed]:**
   - `tools/convert_customer/convert_customer.py:231-245` سرویس‌های `sr-api` و `sr-sync` را متوقف می‌کند (Downtime پروداکشن) و در خطوط `121-132` نوع `t="s"` (`sharedStrings.xml`) را پشتیبانی نمی‌کند.
   - `scripts/deploy.ps1:113,123,132` فایل‌های حذف‌شده را روی سرور پاک نمی‌کند، `__pycache__` را منتقل می‌کند و در SSH سوئیچ‌های ایمنی `-n -o ConnectTimeout=8 -o BatchMode=yes` (`AGENTS.md`) را ندارد.
   - `scripts/backup_server.ps1:4` به IP منسوخ `194.5.205.59` و پورت ۲۲ اشاره دارد.
   - `scripts/transfer_backup.ps1:7,55` پورت ۲۲ و فایل ناموجود `/opt/sr/install.sh` را صدا می‌زند.
   - `deploy/nginx/copadash.amadehlaziz.com-ssl.conf:21` با CSP سخت‌گیرانه `font-src 'self' data:` باعث بلاک شدن درخواست Google Fonts موجود در `frontend/index.html:11` در محیط پروداکشن می‌شود.
   - دو تست شکست‌خورده در `frontend/src/Phase1.test.jsx` و باقی ماندن فایل‌های `.bak` و `.pyc` قدیمی در مخزن.

---

## ۳. جمع‌بندی مناظره کارگروه ۰۱: بازنویسی در برابر اصلاح موضعی
| زیرسیستم | تصمیم کارگروه | دلیل |
|---|---|---|
| **هسته محاسباتی (`queries.py` / `api.py`)** | **توحید و ماژولار کردن تدریجی (Refactor)** | موتور DuckDB سالم است؛ مشکل در پراکندگی ۵ فرمول `net_rial` و ۴ فرمول `active_customers` و فایل ۲۱۲۸ خطی `api.py` است. نیاز به بازنویسی از صفر نیست، اما استخراج Semantic Layer واحد و شکاندن `api.py` به روترهای دامنه‌ای الزامی است. |
| **پایپ‌لاین `bi_sync_service.py` و `ingest.py`** | **اصلاح فوری + پاک‌سازی دوگانگی (`sql_source.py`)** | الگوی staging اتمیک درست است؛ اما `NULLIF`، علامت تخفیف `RETURNS_SPEC`، قفل مشترک `data/sync.lock`، محاسبه واقعی تطبیق و پشتیبانی از `ch` باید اصلاح شوند. |
| **امنیت و RBAC (`rbac.py`, `meetings.py`, `returns.py`, `vip.py`)** | **اصلاح فوری P0 (Hotfix)** | معماری fail-closed در `rbac.py` قوی است، ولی ۴ شکاف مشخص در `meetings`، `returns`، `vip` و `_migrate` باید فوراً بسته شوند و با تست ماتریسی قفل شوند. |
| **ایجنت هوشمند (`agent/`)** | **بازنویسی کامل ابزارها پیش از فعال‌سازی** | `sales_tool.py` و `_should_query` در `graph.py` عملاً نمایشی هستند و قابلیت تحلیلی واقعی ندارند؛ تا بازنویسی با ابزارهای تایپ‌شده روی Semantic Layer باید قفل بماند. |
