# ممیزی فنی جامع — تیم ۱: مهندسی داده، BI، بک‌اند، فرانت‌اند، امنیت و DevOps

**پروژه:** داشبورد مدیریت فروش «نبض فروش کوپا گستر» (`D:\SR`)  
**تاریخ ممیزی:** ۲۰۲۶-۱۲-۰۹  
**محدوده بررسی:** `backend/app/`، `frontend/src/`، `frontend/vite.config.js`، `deploy/`، `scripts/deploy.ps1`  
**تیم ممیزی:** `@Data_BI_Architect` · `@Backend_Logic_Lead` · `@DataViz_Frontend_Lead` · `@RBAC_Security_Auditor` · `@DevOps_Deployment_Guard`

---

## خلاصه اجرایی (Executive Summary)

در این ممیزی فنی، معماری داده (DuckDB + Parquet + BI SQL Server)، منطق تجاری باشگاه‌ها (Ladder + EGM)، عملکرد و باندل فرانت‌اند (React 19 + Vite + Recharts)، امنیت و RBAC (PostgreSQL/SQLite + Redis + آپلود اکسل) و آمادگی استقرار پروداکشن (۴ ورکر Uvicorn + `deploy.ps1` + systemd) به صورت کد-به-کد بررسی شد.

به‌طور کلی سامانه از پایه‌های مهندسی خوبی برخوردار است (اتصال `read_only=True` به DuckDB، همگام‌سازی Staging اتمیک، RBAC از نوع Fail-Closed با `ContextVar` و ایزوله‌سازی کش با `scope_signature`). با این حال، **۲ یافته بحرانی (P0)**، **۸ یافته با اولویت بالا (P1)**، **۱۲ یافته با اولویت متوسط (P2)** و **۴ یافته بهبودی (P3)** شناسایی شد که مهم‌ترین آن‌ها عبارتند از:

1. **ریسک اجرای کد از راه دور (RCE) در کش Redis (`P0`):** استفاده از `pickle.loads(zlib.decompress(raw))` در `backend/app/query_helpers.py:122` برای خواندن کش L2.
2. **باگ پاک‌سازی اجباری ۱۴ روزه لاگ ممیزی (`P1`):** در `backend/app/rbac.py:570-572` هنگام ثبت هر رکورد `audit_row`، تمام لاگ‌های قدیمی‌تر از ۱۴ روز حذف می‌شوند و سیاست رسمی نگهداری ۱۸۰ روزه (`SR_AUDIT_RETENTION_DAYS`) عملاً خنثی می‌شود.
3. **شرایط مسابقه‌ای (Race Conditions) در محیط ۴ ورکر (`P1`):** تولید شناسه `MAX(id)+1` در `club_egm_engine.py:254` (برخورد PK در PostgreSQL) و نبود قفل دیتابیسی (`FOR UPDATE`) در `/redeem` (`club_egm.py:298-330` — ریسک Double-Spend سکه و موجودی منفی جایزه).
4. **گسست اعتبارسنجی تطبیق و ضریب کارتن در BI Sync (`P1`):** بررسی `reconciliation_verified` در `bi_sync_service.py:813-814` **پس از** جایگزینی اتمیک دیتابیس انجام می‌شود و خطای به‌روزرسانی `dim_product`/`unit_multiplier` در خط `730-731` بدون توقف سینک بلعیده می‌شود.
5. **بارگذاری اولیه سنگین فرانت‌اند (`P1`):** ایمپورت Eager کامپوننت `ExecutiveDashboard` در `frontend/src/App.jsx:4` باعث کشیده شدن `charts-vendor` (`442.41 kB`)، `motion-vendor` (`163.42 kB`) و `index.js` (`260.09 kB`) به باندل اولیه برای همه کاربران (حتی کاربران باشگاه/VIP) می‌شود.
6. **شکاف سلامت‌سنجی دیپلوی و فایل‌های زائد (`P1`/`P2`):** اسکریپت `scripts/deploy.ps1:181` به‌جای `/health/ready` اندپوینت `/api/health` را می‌زند و کد `401` را سالم تلقی می‌کند؛ همچنین `scp -r backend/app/.` فایل زائد `backend/app/admin.py.bak-1792516178` را به سرور پروداکشن منتقل می‌کند.

---

## جدول جامع یافته‌ها بر اساس شدت (Severity Matrix)

| شناسه | شدت | پرسونا | عنوان یافته | مسیر فایل و خط / اندپوینت |
| :--- | :---: | :--- | :--- | :--- |
| **SEC-01** | **P0** | `@RBAC_Security_Auditor` | ریسک RCE از طریق `pickle.loads` روی کش Redis | `backend/app/query_helpers.py:122,144` |
| **SEC-02** | **P0** | `@RBAC_Security_Auditor` | نقض سیاست نگهداری ۱۸۰ روزه `audit_log` (حذف خودکار بالای ۱۴ روز) | `backend/app/rbac.py:481,570-572` |
| **BI-01** | **P1** | `@Data_BI_Architect` | بلعیدن خطای `dim_product`/`unit_multiplier` در Staging و جایگزینی دیتابیس با `qty` خام | `backend/app/bi_sync_service.py:693-731` |
| **BI-02** | **P1** | `@Data_BI_Architect` | محاسبه `reconciliation_verified` **پس از** Atomic Swap (عدم مسدودسازی مغایرت) | `backend/app/bi_sync_service.py:788,813-814` |
| **BI-03** | **P1** | `@Data_BI_Architect` | شکست بالقوه `UNION ALL` در آرشیو Parquet هنگام تکامل اسکیما | `backend/app/db.py:34-41` |
| **BE-01** | **P1** | `@Backend_Logic_Lead` | Race Condition و برخورد PK در تولید `egm_ledger.id` با `MAX(id)+1` | `backend/app/club_egm_engine.py:254-262` |
| **BE-02** | **P1** | `@Backend_Logic_Lead` | Race Condition (TOCTOU) و ریسک Double-Spend / موجودی منفی در `/redeem` در حالت ۴ ورکر | `backend/app/club_egm.py:292-331` |
| **FE-01** | **P1** | `@DataViz_Frontend_Lead` | ایمپورت Eager کامپوننت `ExecutiveDashboard` و تحمیل `charts-vendor` و `motion-vendor` به باندل اولیه | `frontend/src/App.jsx:4`, `ExecutiveDashboard.jsx:48,53` |
| **OPS-01** | **P1** | `@DevOps_Deployment_Guard` | چک سلامت `deploy.ps1` روی `/api/health` با پذیرش `401` به‌جای `/health/ready` | `scripts/deploy.ps1:181-185`, `backend/app/api.py:363-377` |
| **OPS-02** | **P1** | `@DevOps_Deployment_Guard` | نبود `rollback()` در خطای `start_session` و نشت تراکنش aborted به Pool پُستگرس | `backend/app/rbac.py:203,722-734` |
| **BI-04** | **P2** | `@Data_BI_Architect` | نوشتن غیراتمیک `bi_sync_status.json` و رقابت بین `write_status` و `_touch_heartbeat` | `backend/app/bi_sync_service.py:280-292,316-329` |
| **BI-05** | **P2** | `@Data_BI_Architect` | عدم براکت‌گذاری رمز عبور در DSN مربوط به FreeTDS (`PWD={password}`) | `backend/app/bi_sync_service.py:184-192` |
| **BI-06** | **P2** | `@Data_BI_Architect` | جمع شدن مبالغ `kg` و `ch` در متغیرهای کل و `bi_sync_logs` هنگام سینک همزمان | `backend/app/bi_sync_service.py:594-601,765-778` |
| **BE-03** | **P2** | `@Backend_Logic_Lead` | عدم قطعیت `ANY_VALUE(brand/main_group)` در فاکتورهای چندبرندی EGM | `backend/app/club_egm_engine.py:289-290` |
| **BE-04** | **P2** | `@Backend_Logic_Lead` | پارامتر بلااستفاده `limit_days=30` و برش خاموش `LIMIT 200` در `sync_sales_events` | `backend/app/club_egm_engine.py:266,296` |
| **BE-05** | **P2** | `@Backend_Logic_Lead` | شمارش مضاعف مشتریان در پوشش چندگروهی/چنددسته‌ای و بی‌اثر بودن `branch_line_coverage_targets` برای `target_categories` | `backend/app/club_ladder_data.py:312-317,339-346`, `club_ladder_report.py:163-171` |
| **BE-06** | **P2** | `@Backend_Logic_Lead` | Decay یک‌باره و غیرپایدار XP در EGM و عدم سقف بودجه در `dense_ranks` پلکانی | `backend/app/club_egm_engine.py:159-162`, `club_ladder.py:80-83,218-220` |
| **SEC-03** | **P2** | `@RBAC_Security_Auditor` | پارس XML فایل‌های `.xlsx` بدون `defusedxml` و بدون سقف حجم بازشده ZIP (ریسک Zip/XML Bomb) | `backend/app/excel_uploads.py:59-139` |
| **FE-02** | **P2** | `@DataViz_Frontend_Lead` | حجم بالای `index.css` (`336.03 kB`)، تعارض توکن‌های `:root` و کنتراست ناکافی در حالت Dark/Light | `frontend/src/styles.css:11-80`, `styles/tokens.css:57-89`, `App.jsx:109` |
| **FE-03** | **P2** | `@DataViz_Frontend_Lead` | نشان سخت‌کدشده «تطابق ۱۰۰٪ BI» و درخواست‌های ۴۰۳ هنگام باز کردن `DynamicIslandHeader` | `frontend/src/DynamicIslandHeader.jsx:66-76,221-231` |
| **OPS-03** | **P2** | `@DevOps_Deployment_Guard` | انحراف پیکربندی `deploy/sr-api.service` از پروداکشن و نبود فایل Nginx در مخزن | `deploy/sr-api.service:9-11`, `deploy/sr-sync.service:1-12` |
| **OPS-04** | **P2** | `@DevOps_Deployment_Guard` | انتقال فایل زائد `admin.py.bak-1792516178` و آپلود غیراتمیک بک‌اند در `deploy.ps1` | `backend/app/admin.py.bak-1792516178`, `scripts/deploy.ps1:148` |
| **BE-07** | **P3** | `@Backend_Logic_Lead` | احتمال `ZeroDivisionError` در طرح خطی بدون rule با `rial_per_point=0` و نبود `api_con` در `club.py` | `backend/app/club.py:81,194-196` |
| **FE-04** | **P3** | `@DataViz_Frontend_Lead` | عدم Memoize شدن `AppearanceContext` و اندازه بزرگ کامپوننت‌های مونولیتیک (`ClubPages`, `ExecutiveDashboard`) | `frontend/src/AppearanceContext.jsx:92-104`, `ClubPages.jsx` (1169L) |
| **OPS-05** | **P3** | `@DevOps_Deployment_Guard` | هشدارهای `act(...)` در `HealthPage.test.jsx` به‌دلیل `useEffect` لغونشده در `AgentHealthSection` | `frontend/src/AgentHealthSection.jsx:74-89`, `HealthPage.test.jsx:12-114` |
| **OPS-06** | **P3** | `@DevOps_Deployment_Guard` | نبود اجرای تست‌های فرانت‌اند (`vitest`) در گیت استقرار `scripts/deploy.ps1` | `scripts/deploy.ps1:83-100` |

---

## ۱. ممیزی مهندسی داده و BI (`@Data_BI_Architect`)

### ۱.۱. الگوی اتصال DuckDB و آرشیو Parquet (`backend/app/db.py`, `ingest.py`)
* **نقاط قوت:**
  * تمام کوئری‌های تحلیلی API از طریق `connect(read_only=True)` (`db.py:19-43`) و قفل اشتراکی بین‌پردازه‌ای `sync_file_lock` (`db.py:47-91`) روی `sync.lock` عمل می‌کنند.
  * دستور `archive_year()` در `ingest.py:617-642` قبل از حذف سال بسته‌شده، تعداد رکورد Parquet را با تعداد رکورد جدول اصلی تطبیق می‌دهد (`exported != cnt`).
* **[BI-03 | P1] شکنندگی `UNION ALL` در اتصال آرشیو Parquet (`backend/app/db.py:34-41`):**
  * در `db.py:37-38` ویوی `fact_sales` به‌صورت `SELECT * FROM sr_hot.fact_sales UNION ALL SELECT * FROM read_parquet([...])` ساخته می‌شود. هرگونه افزودن ستون جدید به `fact_sales` (نظیر `unit_multiplier` یا ابعاد جدید) در آینده، باعث خطای عدم تطابق تعداد/ترتیب ستون‌ها و از کار افتادن کل API می‌شود.
  * **راهکار:** تغییر به `UNION ALL BY NAME` در `db.py:37-38`. همچنین ساخت مجدد `:memory:` + `ATTACH` + `CREATE VIEW` برای همه جداول در هر بار فراخوانی `_con()` سربار اضافی دارد که با نگهداری schema-check یا اتصال کم‌هزینه‌تر قابل بهینه‌سازی است.

### ۱.۲. خط لوله همگام‌سازی مستقیم BI SQL Server (`backend/app/bi_sync_service.py`, `bi_scheduler.py`, `sql_source.py`)
* **[BI-01 | P1] بلعیدن خطای ضریب کارتن (`unit_multiplier`) و `dim_product` در Staging (`bi_sync_service.py:693-731`):**
  * پس از درج داده‌های خام از SQL Server به `fact_sales_staging` (خطوط `615-673`) که در آن `unit_multiplier` مقدار `NULL` دارد، بلوک `try...except` خطوط `693-731` وظیفه اتصال `dim_sales_unit` و اعمال ضریب تبدیل کارتن (`sales_unit_multiplier`) را دارد. در صورت بروز هر خطایی، فقط `logger.warning(...)` ثبت شده و **سینک ادامه یافته و دیتابیس اصلی با `qty` خام (بدون ضریب کارتن) جایگزین می‌شود**. این مورد مستقیماً قانون طلایی تطابق ۱۰۰٪ کارتن (`unit_multiplier`) را نقض می‌کند.
  * **راهکار:** خطای به‌روزرسانی `unit_multiplier` باید سینک را `raise` و متوقف کند (مگر اینکه جدول `dim_product` اساساً در محیط تست وجود نداشته باشد).
* **[BI-02 | P1] کنترل تطابق مالی (`reconciliation_verified`) پس از Atomic Swap (`bi_sync_service.py:788,813-814`):**
  * متغیر `reconciliation_verified = abs(stg_net_rial - net_combined_rial) <= 1.0` در خط `814` یعنی **پس از** `_safe_replace(STAGING_DB_PATH, active_db)` (خط `788`) محاسبه می‌شود! بنابراین اگر مغایرت ریالی رخ دهد، داده معیوب قبلاً وارد پروداکشن شده است.
  * **راهکار:** انتقال بررسی تطابق به پیش از خط `750` (قبل از `BEGIN TRANSACTION` و `_safe_replace`) و `raise ValueError` در صورت مغایرت بالای ۱ ریال.
* **[BI-04 | P2] نوشتن غیراتمیک `bi_sync_status.json` (`bi_sync_service.py:280-292,316-329`):**
  * هر دو تابع `write_status()` و `_touch_heartbeat()` مستقیماً از `STATUS_FILE.write_text(...)` استفاده می‌کنند (بدون فایل موقت و `os.replace`). تداخل همزمان نخ Heartbeat و نخ اصلی یا خواندن همزمان از ۴ ورکر Uvicorn می‌تواند منجر به `JSONDecodeError` و بازگشت موقت وضعیت به `idle` در فرانت‌اند شود.
* **[BI-05 | P2] نبود Escape برای رمز عبور در مسیر FreeTDS (`bi_sync_service.py:184-192`):**
  * در خط `184` متغیر `safe_pwd = password.replace("}", "}}")` ساخته شده و در خط `192` برای `CHAIN_BI_DB` به‌درستی با `PWD={{{safe_pwd}}}` استفاده شده، اما در خط `188` برای `BI_DB` از `PWD={password}` بدون آکولاد استفاده شده است که در صورت وجود `;` در رمز عبور، رشته اتصال ODBC را می‌شکند.
* **[BI-06 | P2] ادغام مبالغ هسته `kg` و `ch` در گزارش لاگ سینک (`bi_sync_service.py:594-601,765-778`):**
  * هرچند `_staged_core_blocks` (`298-313`) بلوک هر هسته را جدا می‌سازد، اما متغیرهای `sales_vat_total`، `promo_total`، `returns_vat_total` و رکورد درج‌شده در `bi_sync_logs` (`768-778`) جمع هر دو هسته `کوپا گستر` و `زنجیره‌ای` را با هم ترکیب می‌کنند که برای ممیزی مالی هر هسته گمراه‌کننده است.
* **نکته تکمیلی (`sql_source.py`):** فایل `sql_source.py:27-29` نام جداول سال ۱۴۰۵ (`SRSalesProcedure1405`) را به‌صورت سخت‌کد نگه داشته (برخلاف `bi_sync_service.py:39-52` که از `SR_BI_YEAR` می‌خواند) و مرجوعی را از اکسل/DAX می‌خواند (`174-200`).
* **نکته تکمیلی (`analytics_metrics.py` و `queries.py`):** فرمول `METRICS_SQL` در `queries.py:10-20` و فیلتر `SALES_ONLY = "NOT is_promo AND NOT is_return"` در `query_helpers.py:236` منسجم هستند؛ اما در `analytics_metrics.py:307-320` کوئری `b_cross_rows` روی ردیف‌های فاکتور (`fact_sales f`) `AVG(ct.brand_cnt)` می‌گیرد (وزن‌دهی‌شده بر اساس تعداد ردیف‌های فاکتور به‌جای میانگین بر اساس مشتریان یکتا) که باعث سوگیری شاخص `avg_category` به سمت مشتریان پرردیف می‌شود.

---

## ۲. ممیزی منطق بک‌اند و موتورهای باشگاه (`@Backend_Logic_Lead`)

### ۲.۱. ساختار `api.py` و روترهای ماژولار
* فایل `backend/app/api.py` همچنان **۱۳۲۴ خط** است و با وجود تفکیک خوب ۶ روتر (`api_customer_status.py`، `api_inactive.py`، `api_invoice.py`، `api_quantity.py`، `api_visitors.py`، `api_profile.py`)، هنوز منطق احراز هویت، میان‌افزار، چت، سلامت، آپلود و گزارش‌های اصلی (Overview/Monthly/Growth/Trend/Breakdown) در آن متمرکز است.
* فایل زائد `backend/app/admin.py.bak-1792516178` (۱۹٫۵ کیلوبایت، ۴۰۷ خط) در پوشه اصلی `backend/app/` باقی مانده است و باید حذف شود.

### ۲.۲. موتور گیمیفیکیشن EGM (`club_egm_engine.py`, `club_egm.py`, `club_store.py`)
* **[BE-01 | P1] Race Condition در تولید شناسه `egm_ledger.id` (`club_egm_engine.py:254-262`):**
  * در `record_event()` خط `254`:
    ```python
    next_id = club_con.execute("SELECT COALESCE(MAX(id), 0) + 1 FROM egm_ledger").fetchone()[0]
    ```
  * برخلاف `club_egm.py:317` که از `club_store.next_id(ccon, "egm_ledger", "egm_ledger")` (مبتنی بر `ON CONFLICT ... RETURNING last_id` در PostgreSQL) استفاده می‌کند، `record_event` از `MAX(id) + 1` استفاده می‌کند. در محیط پروداکشن با ۴ ورکر Uvicorn، `club_store.write_lock` فقط درون یک پردازه معتبر است؛ بنابراین همزمانی دو ورکر منجر به خطای `UniqueViolation` در `egm_ledger` می‌شود.
* **[BE-02 | P1] آسیب‌پذیری TOCTOU (Double-Spend سکه و موجودی منفی جایزه) در `/redeem` (`club_egm.py:292-331`):**
  * اندپوینت `POST /api/club/{visitor|b2b}/egm/redeem` موجودی سکه (`coin_bal`) و موجودی کالا (`stock`) را می‌خواند و سپس در کوئری‌های جداگانه روی اتصال `autocommit=True` (`club_store.py:300`) کسر می‌کند. در محیط ۴ ورکر PostgreSQL، ارسال دو درخواست همزمان توسط یک کاربر می‌تواند هر دو چک را رد کرده و منجر به **منفی شدن `stock` یا برداشت مضاعف سکه** شود.
  * **راهکار:** اجرای عملیات در یک تراکنش صریح (`BEGIN ... COMMIT`) همراه با `UPDATE egm_rewards SET stock = stock - 1 WHERE id=? AND stock > 0` و قفل ردیف یا قفل مشاوره‌ای (`pg_advisory_xact_lock(hashtext(kind || ':' || mcode))`).
* **[BE-03 | P2] عدم قطعیت `ANY_VALUE(brand)` و `ANY_VALUE(main_group)` (`club_egm_engine.py:289-290`):**
  * در کوئری `sync_sales_events()`، فاکتورها در سطح `(invoice_code, jdate_key, is_return)` تجمیع شده و از `ANY_VALUE(brand)` و `ANY_VALUE(main_group)` استفاده می‌شود. برای فاکتورهایی که بیش از یک برند یا گروه کالایی دارند، خروجی `ANY_VALUE` غیرقطعی است و تطبیق شرط‌های `brand` و `main_group` در `matches_condition()` (`club_egm_engine.py:65-70`) به ترتیب اسکن DuckDB وابسته می‌شود.
* **[BE-04 | P2] پارامتر بلااستفاده `limit_days=30` و برش `LIMIT 200` (`club_egm_engine.py:266,296`):**
  * پارامتر `limit_days: int = 30` در امضای `sync_sales_events` هرگز در بدنه تابع استفاده نشده است. در عوض خط `296` کوئری را به `ORDER BY jdate_key DESC LIMIT 200` محدود کرده است؛ در نتیجه ویزیتورها یا مشتریان B2B پرحجم با بیش از ۲۰۰ فاکتور، فاکتورهای قدیمی‌تر خود را از دست می‌دهند و اگر در همگام‌سازی بعدی فاکتور جدیدی اضافه شود، فاکتورهای قدیمی‌تر از پنجره ۲۰۰تایی خارج می‌شوند.
* **[BE-06 | P2] منطق Decay غیرپایدار (`club_egm_engine.py:159-162`):**
  * کسر امتیاز عدم فعالیت (`decay_pct = 0.10`) صرفاً به‌صورت موقت در حافظه محاسبه می‌شود و در `egm_ledger` ثبت نمی‌شود؛ تفاوتی بین ۳۱ روز و ۲۰۰ روز عدم فعالیت وجود ندارد و به‌محض ثبت حتی ۱ فاکتور جدید، `last_activity_jdate` به روز جاری منتقل شده و تمام ۱۰٪ امتیاز کسرشده فوراً برمی‌گردد!

### ۲.۳. موتور امتیازدهی پلکانی باشگاه ویزیتورها (`club_ladder.py`, `club_ladder_data.py`, `club_ladder_report.py`, `club.py`)
* **[BE-05 | P2] شمارش مضاعف پوشش در شاخص‌های چندگروهی/چنددسته‌ای (`club_ladder_data.py:312-317`, `club_ladder_report.py:163-171`):**
  * تابع `_scoped_coverage_actual` (`club_ladder_data.py:312-317`) و `_scoped_sales_and_cov` (`club_ladder_report.py:163-171`) در صورت وجود ۲ یا چند عضو در `product_groups` یا `target_categories`، مقادیر `group_coverage_actual` یا `category_coverage_actual` را **با هم جمع (`sum`) می‌کنند**. اگر یک مشتری در یک ماه از دو گروه یا دو دسته هدف خرید کرده باشد، ۲ بار شمارش می‌شود (برخلاف تک‌گروه که در خط `200-216` با `set` یکتاسازی شده است).
  * همچنین در `club_ladder_data.py:335-346`، تقسیم هدف اشتراک شعبه-لاین (`branch_line_coverage_targets`) فقط زمانی اعمال می‌شود که `len(kpi.product_groups) == 1` یا KPI بدون محدوده باشد؛ بنابراین برای شاخص‌هایی که بر مبنای `target_categories` تعریف شده‌اند، `branch_line_coverage_targets` بی‌اثر می‌ماند.
* **[BE-06 | P2] نبود کنترل بودجه در رتبه‌بندی `dense_ranks` (`club_ladder.py:80-83,218-220`):**
  * در `club_ladder_report.py:241,271-272` از `dense_ranks` برای محاسبه `payout` و `prize` استفاده می‌شود. در صورت تساوی امتیاز بین چند ویزیتور در رتبه ۱ یا ۲، همه آن‌ها مبلغ کامل آن رتبه را دریافت کرده و رتبه بعدی بدون پرش ادامه می‌یابد که می‌تواند سقف بودجه جوایز طرح را از پیش‌بینی `max_rank` فراتر ببرد.
* **[BE-07 | P3] ریسک `ZeroDivisionError` در طرح خطی (`club.py:81,194-196`):**
  * در `PlanBody` (`club.py:81`) مقدار `rial_per_point: float = Field(0, ge=0)` مجاز است، ولی در `_scores()` (`club.py:194-196`) در صورت خالی بودن `rules` مستقیماً `v // price` محاسبه می‌شود؛ اگر به هر دلیلی طرح خطی با `rial_per_point == 0` در دیتابیس باشد، خطای ۵۰۰ رخ می‌دهد.

---

## ۳. ممیزی فرانت‌اند و مصورسازی داده (`@DataViz_Frontend_Lead`)

### ۳.۱. تحلیل متریک‌های واقعی بیلد Vite (اندازه‌گیری ۲۰۲۶-۱۲-۰۹)

| چانک / فایل خروجی | حجم Raw | حجم Gzip | ارزیابی |
| :--- | :---: | :---: | :--- |
| `charts-vendor` (Recharts + d3 + victory-vendor) | **442.41 kB** | **123.39 kB** | سنگین — در بارگذاری اولیه کشیده می‌شود |
| `index.css` (Tailwind v4 + `styles.css` + `tokens.css`) | **336.03 kB** | **48.31 kB** | بسیار حجیم — ۱۹۲۶ خط CSS دستی + توکن‌های تکراری |
| `index.js` (Entry + `App` + `ExecutiveDashboard`) | **260.09 kB** | **65.80 kB** | سنگین به‌دلیل ایمپورت Eager داشبورد اجرایی |
| `react-vendor` (React 19 + ReactDOM + Scheduler) | 206.76 kB | 64.80 kB | قابل قبول و به‌درستی جداشده (`vite.config.js:16-22`) |
| `motion-vendor` (motion / framer-motion) | **163.42 kB** | **55.25 kB** | سنگین برای مصرف محدود در `DynamicIslandHeader` و سایدبار |
| `ClubPages` | 110.81 kB | 25.53 kB | چانک Lazy اما مونولیتیک (۱۱۶۹ خط، ترکیب B2B و Visitor) |
| `AdminPage` | 101.85 kB | 19.74 kB | چانک Lazy و قابل قبول |
| `HealthPage` | 64.14 kB | 14.25 kB | چانک Lazy و مناسب |

**جمع کل دانلود اولیه (Initial Critical Path) در صفحه ورود/داشبورد:** حدود **1,408 kB Raw (~357 kB Gzip)** تنها برای JS+CSS پایه!

### ۳.۲. یافته‌های معماری، عملکرد و کنتراست
* **[FE-01 | P1] ایمپورت Eager کامپوننت `ExecutiveDashboard` (`frontend/src/App.jsx:4`, `ExecutiveDashboard.jsx:48,53`):**
  * در `App.jsx:4` دستور `import ExecutiveDashboard, { ExecShell, NAV, WORKSPACES } from './ExecutiveDashboard'` باعث می‌شود کل فایل ۱۳۹۹ خطی `ExecutiveDashboard.jsx` به‌همراه `recharts` (`charts-vendor`) و `motion/react` (`motion-vendor`) در باندل اولیه بارگذاری شود. حتی کاربران ویزیتور، مشتری B2B، VIP یا مدیر بیزینس که اصلاً به `overview` دسترسی ندارند، مجبور به دانلود و Parse کردن بیش از ۶۰۰ کیلوبایت کتابخانه نمودار و انیمیشن در لحظه ورود هستند.
  * **راهکار:** استخراج `NAV`، `WORKSPACES`، `MODULAR_PILLARS` و `ExecShell` به یک فایل سبک `src/layout/AppShell.jsx` (بدون وابستگی به Recharts) و تبدیل `ExecutiveDashboard` به `lazy(() => import('./ExecutiveDashboard'))`.
* **[FE-02 | P2] تورم `index.css` (`336.03 kB`)، تعارض توکن‌های `:root` و نقص کنتراست (`styles.css:11-80`, `tokens.css:57-89`, `App.jsx:109`):**
  * فایل `styles.css` (۱۹۲۶ خط) دو بار بلوک `:root` تعریف کرده (`29-50` و `78-80`) که متغیرهای `--canvas-bg`، `--glass-bg`، `--glass-blur: 20px`، `--ink` و `--muted` را در تعارض با `styles/tokens.css:57-71` (`--glass-blur: 0px`) تعریف می‌کند.
  * قانون سراسری `*, *::before, *::after { font-family: 'Vazirmatn', ... }` در `styles.css:11-13` فونت `font-mono` (در نمایش کد خطاها و لاگ‌ها) را خنثی می‌کند.
  * در `styles/tokens.css:89` رنگ متن سوم در حالت تاریک `--sr-text-tertiary: #71717A` روی پس‌زمینه کارت `#14171D` کنتراستی حدود **3.7:1** دارد (کمتر از استاندارد WCAG AA برابر 4.5:1).
  * کامپوننت `ErrorBoundary` در `App.jsx:109` کلاس‌های تاریک سخت‌کد (`bg-[#0B100E]/90 text-[#F5F5F7]`) دارد و در حالت Light Mode ناهماهنگ نمایش داده می‌شود.
* **[FE-03 | P2] نشان گمراه‌کننده «تطابق ۱۰۰٪ BI» و خطاهای ۴۰۳ در `DynamicIslandHeader.jsx` (`DynamicIslandHeader.jsx:66-76,221-231`):**
  * در خطوط `221-231` کپسول هدر، برچسب `تطابق ۱۰۰٪ BI` به‌صورت ثابت رندر می‌شود، بدون بررسی فیلد `reconciliation_verified` و حتی زمانی که سینک انجام نشده یا هسته `ch` فعال است (در حالی که `api.py:337-351` صریحاً آن را «مرجع تاریخی؛ نه تأیید زنده» معرفی کرده است).
  * در خطوط `66` و `72` هنگام باز شدن Dynamic Island، بدون بررسی `allowedPages` کاربر، درخواست‌های `/api/visitors` و `/api/club/b2b/plans` ارسال می‌شوند که برای کاربرانی بدون دسترسی آن صفحات (مثلاً مدیر بیزینس یا سرپرست VIP) خطای `403 Forbidden` در کنسول و لاگ سرور ایجاد می‌کند.
* **[FE-04 | P3] بهینه‌سازی رندرینگ React 19 (`AppearanceContext.jsx:92-104`, `ClubPages.jsx`):**
  * در `AppearanceContext.jsx:92-104` آبجکت `value` در هر رندر از نو ساخته می‌شود (نبود `useMemo`) که باعث رندر مجدد تمام مصرف‌کنندگان `useAppearance()` می‌شود.
  * `ClubPages.jsx` (۱۱۶۹ خط، `110.81 kB`) سه صفحه مستقل (`ClubPage`, `MyClub`, `MyVisitorClub`) را در یک فایل نگه داشته که با تفکیک به سه فایل، حجم بارگذاری برای ویزیتور و مشتری B2B نصف می‌شود.

---

## ۴. ممیزی امنیت و کنترل دسترسی (`@RBAC_Security_Auditor`)

### ۴.۱. ارزیابی Fail-Closed RBAC و ایزوله‌سازی دامنه داده (`rbac.py`, `admin.py`, `api.py`, `query_helpers.py`)
* **نقاط قوت اثبات‌شده:**
  * میان‌افزار `require_login` (`api.py:66-124`) تمام مسیرهای `/api/*` (جز `/api/auth/login`) را احراز هویت کرده، کوکی را با `httponly=True, samesite="strict", secure=True` صادر می‌کند (`api.py:294-302`)، `rbac.CURRENT` (`ContextVar`) را در بلوک `try/finally` ریست می‌کند و `rbac.access_for()` (`rbac.py:990-1003`) برای هر مسیر ثبت‌نشده پیش‌فرض `"admin"` (Fail-Closed) برمی‌گرداند.
  * تفکیک هسته مویرگی (`kg`) و زنجیره‌ای (`ch`) در `admin.py:106-116`، `rbac.py:52-60` و `query_helpers.py:166-169` (`require_kg_core`) به‌درستی اعمال شده است.
  * توابع `scope_clause` (`rbac.py:886-912`)، `customer_scope_clause` (`915-933`) و `branch_supervisor_scope_clause` (`936-945`) برای کاربر دارای دامنه خالی یا نامعتبر همگی `AND 1=0` برمی‌گردانند.
  * `scope_signature` (`query_helpers.py:65-78`) تمام ابعاد محدودکننده (شامل `business_managers`, `trade_supervisors`, `offices`, `cores`) را در کلید کش لحاظ می‌کند و از نشت داده بین نقش‌ها جلوگیری می‌کند.
  * `network_security.py:24-36` هدرهای `X-Real-IP` / `X-Forwarded-For` را تنها زمانی می‌پذیرد که درخواست از `127.0.0.1`/`::1` (پروکسی محلی Nginx) باشد، و `device_id` تنها از کوکی `httpOnly` خوانده می‌شود (`106-113`).

### ۴.۲. آسیب‌پذیری‌ها و ریسک‌های امنیتی یافت‌شده
* **[SEC-01 | P0] ریسک اجرای کد از راه دور (RCE) با `pickle.loads` روی کش Redis (`backend/app/query_helpers.py:122,144`):**
  * در `cache_get()` خط `122`:
    ```python
    val = pickle.loads(zlib.decompress(raw))
    ```
    و در `cache_set()` خط `144`: `pickle.dumps(...)`.
  * اگر سرویس Redis به هر دلیل بدون احراز هویت، با پیکربندی نادرست یا از طریق آسیب‌پذیری جانبی (SSRF/دسترسی محلی) قابل نوشتن باشد، هر مهاجم می‌تواند Payload مخرب Pickle تزریق کرده و در هر ۴ ورکر `sr-api` کد دلخواه اجرا کند. تمام داده‌های کش‌شده خروجی‌های JSON اندپوینت‌های FastAPI هستند و هیچ نیازی به `pickle` نیست.
  * **راهکار فوری:** جایگزینی `pickle` با `json.dumps`/`json.loads` (یا `orjson`) به‌همراه `zlib`.
* **[SEC-02 | P0] حذف ناخواسته لاگ‌های ممیزی بالای ۱۴ روز و نقض سیاست ۱۸۰ روزه (`backend/app/rbac.py:481,570-572`):**
  * با وجود تعریف `AUDIT_RETENTION_DAYS = int(os.environ.get("SR_AUDIT_RETENTION_DAYS", "180"))` در خط `481`، تابع `audit_row()` در خطوط `570-572` به‌صورت سخت‌کد در هر بار ثبت رویداد جدید اجرا می‌کند:
    ```python
    cutoff = (datetime.now() - timedelta(days=14)).isoformat(timespec="seconds")
    con.execute("DELETE FROM audit_log WHERE ts < ?", (cutoff,))
    ```
  * این باگ باعث می‌شود کل تاریخچه امنیتی ورودها، تغییرات نقش‌ها و آپلودهای ادمین بیش از ۱۴ روز دوام نیاورد و علاوه بر نقض انطباق (Compliance)، دقت تشخیص `check_login_novelty` (دستگاه جدید / IP جدید در `login_alerts.py:298`) را به ۱۴ روز کاهش می‌دهد.
  * **راهکار فوری:** حذف پاک‌سازی ۱۴ روزه از `audit_row()` یا استفاده از `AUDIT_RETENTION_DAYS` (بهتر: حذف کامل `DELETE` از مسیر داغ `INSERT` و واگذاری آن به `cleanup_audit_logs()` زمان‌بندی‌شده).
* **[SEC-03 | P2] ریسک Zip Bomb و XML Entity Expansion در آپلود اکسل (`backend/app/excel_uploads.py:59-139`):**
  * هرچند مسیر `/api/admin/uploads/{kind}` فقط برای ادمین باز است و حجم فایل ورودی به `100 MB` محدود شده (`MAX_UPLOAD_BYTES` خط `38`)، اما فایل‌های `.xlsx` مستقیماً با `zipfile.ZipFile` و `xml.etree.ElementTree` (بدون `defusedxml` و بدون بررسی مجموع `info.file_size` پیش از باز کردن) خوانده می‌شوند (`zf.read("xl/workbook.xml")` خط `102` و `ET.iterparse` خطوط `64,124`). یک فایل اکسل مخرب یا خراب می‌تواند حافظه ورکر را اشباع کند (DoS).
  * **راهکار:** افزودن بررسی سقف حجم بازشده (مثلاً ۵۰۰ مگابایت) روی `zf.infolist()` و استفاده از `defusedxml.ElementTree`.
* **نکته تکمیلی (`login_alerts.py:519-549`):** ارسال Exchange EWS از طریق `subprocess.run(["curl", ...])` با فایل موقت `-K cfg_path` و مجوز `0o600` روی لینوکس پیاده‌سازی شده و `xml_escape` و `_curl_escape` اعمال شده‌اند که از Command Injection و XML Injection جلوگیری می‌کند. با این حال، در `login_alerts.py:255-259` اعتبارسنجی `smtp_host` از ورود آدرس‌های داخلی (مانند `127.0.0.1` یا `169.254.169.254`) جلوگیری نمی‌کند (ریسک SSRF محدود به ادمین).

---

## ۵. ممیزی DevOps، استقرار و آمادگی پروداکشن (`@DevOps_Deployment_Guard`)

### ۵.۱. ایمنی چندورکری (۴ ورکر Uvicorn) و مسیرهای Fallback
* **[OPS-02 | P1] نشت تراکنش Aborted به Pool پُستگرس در `start_session` (`backend/app/rbac.py:203,722-734`):**
  * استخر اتصال PostgreSQL در `rbac.py:203` با `autocommit=True` ساخته می‌شود، اما `start_session()` در خط `723` تراکنش صریح `BEGIN IMMEDIATE` (ترجمه‌شده به `BEGIN`) باز می‌کند و در صورت بروز استثنا در خطوط `724-731`، بلوک `except DB_AND_OS_ERRORS: pass` بدون اجرای `con.rollback()` اتصال را به `ConnectionPool` برمی‌گرداند! اتصال بعدی که آن کانکشن را از Pool بگیرد با خطای `InFailedSqlTransaction` مواجه می‌شود.
* **ارزیابی `bi_scheduler.py` (`1-42`):** استفاده از `bi_sync_service.acquire_file_lock("scheduler.lock")` تک‌رهبری (Single-Leader) بین ۴ ورکر را به‌خوبی تضمین می‌کند؛ تنها نکته این است که در صورت توقف ورکر رهبر، سایر ورکرها هر ۶۰ ثانیه برای گرفتن قفل تلاش می‌کنند که ایمن است.
* **ارزیابی کش در `excel_uploads.py:856-857`:** پس از آپلود اکسل، `_READ_CACHE.clear()` فقط کش L1 همان ورکر را پاک می‌کند؛ اما خوشبختانه چون `db_version()` (`query_helpers.py:54-62`) بر پایه `mtime_ns` و `size` فایل `sr.duckdb` است، سایر ورکرها و کش Redis به‌صورت خودکار کلید جدید می‌سازند (البته کلیدهای قدیمی تا ۶ ساعت در Redis می‌مانند تا TTL منقضی شود).
* **ارزیابی `club_store.py:315-338`:** در حالت PostgreSQL، تابع `club_store.version()` در هر چک کش یک کوئری با ۵ ساب‌کوئری روی Postgres اجرا می‌کند. این روش دقیق است ولی تحت بار بالا بهتر است با یک شمارنده یا کلید Redis کش شود.

### ۵.۲. اسکریپت استقرار، سرویس‌های systemd و تست‌ها
* **[OPS-01 | P1] نقص چک سلامت در `scripts/deploy.ps1:181-185`:**
  * اسکریپت استقرار پس از `systemctl restart sr-api` اندپوینت `http://127.0.0.1:8000/api/health` را چک کرده و کد `401` را به‌عنوان `HEALTHY` قبول می‌کند! چون میان‌افزار `require_login` قبل از باز کردن `sr.duckdb` یا PostgreSQL کد `401` برمی‌گرداند، اگر دیتابیس خراب، قفل یا غیرقابل دسترس باشد، دیپلوی با موفقیت کاذب عبور کرده و Rollback خودکار فعال نمی‌شود.
  * **راهکار فوری:** تغییر URL چک سلامت به `http://127.0.0.1:8000/health/ready` (`api.py:363-377`) و پذیرش **صرفاً کد `200`**.
* **[OPS-03 | P2] انحراف (Drift) فایل‌های `deploy/` از پروداکشن واقعی (`deploy/sr-api.service:9-11`, `deploy/sr-sync.service`):**
  * در `deploy/sr-api.service:11` فلگ `--workers 4` وجود ندارد (تک‌ورکر است) و `EnvironmentFile=-/etc/sr/bi_chain.env` جا افتاده است.
  * فایل `deploy/sr-sync.service` فاقد تمام تنظیمات سخت‌سازی systemd (`NoNewPrivileges`, `PrivateTmp`, `ProtectSystem=strict`, `ReadWritePaths=/opt/sr/data`) است.
  * پیکربندی Nginx (شامل Rate Limit زون‌های `sr_login`/`sr_analytics`/`sr_club` و `client_max_body_size 100M`) اصلاً در پوشه `deploy/` مخزن نگهداری نمی‌شود.
* **[OPS-04 | P2] آپلود غیراتمیک بک‌اند و انتقال فایل زائد `.bak` (`scripts/deploy.ps1:148`, `backend/app/admin.py.bak-1792516178`):**
  * خط `148` با `scp -r backend/app/.` فایل‌ها را مستقیم روی پوشه زنده بازنویسی می‌کند (برخلاف فرانت‌اند که در `dist.new` استیج و اتمیک جابجا می‌شود) و فایل‌های اضافی مثل `admin.py.bak-1792516178` و `__pycache__` را نیز به پروداکشن می‌فرستد.
* **[OPS-05 | P3] هشدارهای Vitest `act(...)` در `HealthPage.test.jsx` (`AgentHealthSection.jsx:74-89`, `HealthPage.test.jsx:12-114`):**
  * در `AgentHealthSection.jsx:87-89` فراخوانی غیرهمزمان `loadConfig()` (`get('/admin/agent/config')`) بدون `AbortController` یا پرچم `cancelled` هنگام unmount اجرا می‌شود و در `HealthPage.test.jsx` بدون mock یا `waitFor` رها می‌شود؛ در نتیجه State update پس از پایان تست باعث چاپ هشدارهای `act(...)` در خروجی Vitest می‌شود.
* **[OPS-06 | P3] نبود اجرای تست فرانت‌اند در `scripts/deploy.ps1:83-100`:**
  * اسکریپت استقرار فقط `pytest` بک‌اند و `bun run build` را اجرا می‌کند و تست‌های واحد فرانت‌اند (`vitest run`) را پیش از استقرار اجرا نمی‌کند.

---

## برنامه اقدام پیشنهادی (اولویت‌بندی‌شده)

1. **فاز ۱ — اصلاحات فوری امنیتی و یکپارچگی داده (`P0` و `P1`، ۱ تا ۲ روز):**
   * جایگزینی `pickle` با `json` فشرده (`zlib`) در `backend/app/query_helpers.py:122,144` (**SEC-01**).
   * حذف پاک‌سازی سخت‌کد ۱۴ روزه از `rbac.audit_row` (`backend/app/rbac.py:570-572`) (**SEC-02**).
   * اصلاح `deploy.ps1:181-185` به `/health/ready` با شرط `code = 200` (**OPS-01**) و افزودن `rollback()` در `rbac.start_session` (**OPS-02**).
   * جایگزینی `MAX(id)+1` در `club_egm_engine.py:254` با `club_store.next_id` (**BE-01**) و اتمیک‌سازی `/redeem` در `club_egm.py:292-331` (**BE-02**).
   * انتقال چک `reconciliation_verified` به قبل از `_safe_replace` و حذف `except` خاموش `unit_multiplier` در `bi_sync_service.py` (**BI-01, BI-02**)، و تغییر `UNION ALL` به `UNION ALL BY NAME` در `db.py:37` (**BI-03**).
2. **فاز ۲ — بهینه‌سازی باندل فرانت‌اند و اصلاح منطق باشگاه (`P1` و `P2`، ۲ تا ۴ روز):**
   * جداسازی `ExecShell` از `ExecutiveDashboard.jsx` و Lazy-load کردن `ExecutiveDashboard` در `App.jsx` (**FE-01**).
   * رفع شمارش مضاعف پوشش چندگروهی در `club_ladder_data.py` و `ANY_VALUE` / `limit_days` در `club_egm_engine.py` (**BE-03, BE-04, BE-05**).
   * یکپارچه‌سازی `styles.css` با `tokens.css`، اصلاح کنتراست `--sr-text-tertiary` و اتصال نشان تطابق `DynamicIslandHeader` به داده واقعی (**FE-02, FE-03**).
   * همگام‌سازی `deploy/sr-api.service` با پروداکشن، افزودن فایل Nginx به `deploy/`، حذف `backend/app/admin.py.bak-1792516178` و افزودن بررسی حجم ZIP و `defusedxml` به `excel_uploads.py` (**OPS-03, OPS-04, SEC-03**).
3. **فاز ۳ — بهداشت تست و پایداری بلندمدت (`P3`):**
   * افزودن `cancelled` guard به `AgentHealthSection.jsx` و mock در `HealthPage.test.jsx` برای حذف هشدارهای `act(...)` (**OPS-05**) و افزودن `vitest run` به `scripts/deploy.ps1` (**OPS-06**).
