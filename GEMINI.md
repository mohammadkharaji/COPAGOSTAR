# دستورالعمل‌های اختصاصی هوش مصنوعی Antigravity و Gemini
# Antigravity & Gemini Project Rules

> ⚡ **قانون اصلی و تخطی‌ناپذیر:**
> در شروع هر نشست، هوش مصنوعی Antigravity / Gemini موظف است ابتدا فایل [NOTEBOOK_MEMORY.md](file:///D:/sr/NOTEBOOK_MEMORY.md) را به عنوان حافظه اصلی پروژه مطالعه کرده و کلیه قوانین، نیازمندی‌ها و استانداردهای مستندشده در آن را رعایت کند.

---

### ۱. قوانین اعتبارسنجی و ایمنی تغییرات (Invariants)
1. **هماهنگی کامل RBAC با منوها:**
   هر صفحه جدید ایجادشده در فرانت‌اند باید همزمان در `backend/app/rbac.py` در لیست `PAGES` و `PREFIX` قرار گیرد و دسترسی آن در جدول `roles` دیتابیس `accounts.sqlite` برای نقش‌های مجاز ثبت شود. در غیر این صورت سایدبار فرانت‌اند به صورت پیش‌فرض صفحه را فیلتر و مخفی می‌کند.
2. **ضرایب کارتن در کالاها (`unit_multiplier`):**
   تعداد کالاها در کل سیستم باید بر اساس ضرایب تبدیل `dim_sales_unit` محاسبه شود تا همواره با مقادیر `Sum of QTY` در فایل‌های اکسل رسمی تطابق ۱۰۰٪ داشته باشد.
3. **پایگاه داده جامع مشتریان (`dim_customer`):**
   آمار کل پایگاه داده مشتریان، مشتریان فعال، ثبت موقت، غیرفعال و درحال ویرایش از جدول `dim_customer` (شامل ۸۴,۷۸۰ رکورد) خوانده می‌شود.
4. **عدم آلوده‌سازی مخزن گیت:**
   هیچ فایل داده‌ای اعم از `*.xlsx`, `*.tsv`, `*.duckdb`, `*.sqlite` نباید وارد کامیت‌های گیت شود.
5. **قانون اجباری به‌روزرسانی پس از هر کار (Mandatory Post-Task Updates — برای همه ایجنت‌ها):**
   پس از انجام هر کار (تغییر کد، قابلیت جدید، رفع باگ یا تغییر ساختار)، **هر ایجنتی که روی پروژه کار می‌کند** (Claude، Gemini، Antigravity، Cursor، Codex و سایر ایجنت‌ها) **الزاماً و بدون استثناء** باید پیش از پایان تسک، موارد زیر را به‌روزرسانی کند:
   - **گراف دانش (`graphify`):** اجرای دستور `graphify update .` تا گراف دانش (`graphify-out/`) همواره به‌روز بماند.
   - **`CLAUDE.md`:** بررسی و به‌روزرسانی بخش‌های مرتبط با تغییرات انجام‌شده (ساختار، دستورات، قوانین و وضعیت پروژه).
   - **`GEMINI.md`:** بررسی و به‌روزرسانی قوانین، معماری یا دستورالعمل‌های مرتبط (همگام با `CLAUDE.md`).
   *تکمیل این ۳ مورد برای هر ایجنت اجباری است و تسک بدون به‌روزرسانی آن‌ها کامل محسوب نمی‌شود.*
6. **حافظه پروژه با NotebookLM:**
   از سرور MCP مربوط به `notebooklm` برای ثبت و نگهداری حافظه پروژه استفاده شود.
7. **کار مستقیم روی `main` (بدون برنچ جدا یا Worktree):**
   تمام ایجنت‌ها مستقیماً روی برنچ `main` کار کنند و برنچ فرعی یا `git worktree` جدا نسازند. از `git add .` / `git add -A` خودداری کرده و فقط فایل‌های تسک خود را به صورت صریح استیج و کامیت کنند. همچنین یک کامیت = یک رفتار مستقل است (ترکیب تغییر محاسبات/داده بک‌اند با بازطراحی ظاهری UI نامرتبط در یک کامیت ممنوع است) و پیش از پوش روی `origin main` دستور `git pull --rebase origin main` اجرا شود.

---

### ۲. دستورات و محیط اجرایی (Environment & Shell)
* **شل محلی (PowerShell):** در پاورشل ویندوز از `&&` استفاده نکنید؛ حتماً از `;` برای جدا کردن دستورات استفاده شود.
* **پورت‌های ارتباطی:** در SSH از `-p 2222` و در SCP از `-P 2222` با کلید `~/.ssh/sr_deploy` استفاده کنید.

---

### ۳. دستورالعمل استقرار و معماری سرور پروداکشن (Deploy & Production Stack)
* سرور پروداکشن: نام مستعار SSH `sr-prod` (تنظیم‌شده در `~/.ssh/config` یا متغیر `$SR_DEPLOY_HOST`) با کلید `~/.ssh/sr_deploy`.
* دامنه عملیاتی: `https://copadash.amadehlaziz.com/`
* پوشه سرور: `/opt/sr/`
* **سرویس‌ها و دیتابیس پروداکشن:**
  * `sr-api`: اجرای FastAPI با ۴ Worker (`uvicorn --workers 4`)؛ دیتابیس `sr.duckdb` در API فقط به صورت `read_only=True` باز می‌شود (و در صورت وجود `data/archive/fact_sales_*.parquet` به‌صورت خودکار با `UNION ALL` خوانده می‌شود). زمان‌بند `bi_scheduler` با قفل تک‌رهبر (`data/scheduler.lock`) فقط روی یک Worker اجرا می‌شود و `bi_sync_service` دارای heartbeat دوره‌ای (`SR_SYNC_HEARTBEAT_SECONDS=30`) و تایم‌اوت قابل تنظیم (`SR_SYNC_STALE_TIMEOUT_SECONDS=1800`) است؛ ایزوله‌سازی کش نیز با `scope_signature` در `test_cache_isolation.py` تست می‌شود، نگهداری `audit_log` به `180` روز (`SR_AUDIT_RETENTION_DAYS`) افزایش یافته و پروب‌های `/health/live` و `/health/ready` به همراه روترهای ماژولار `api_quantity.py`، `api_visitors.py` و `api_profile.py` فعال هستند.
  * **PostgreSQL 16 (`sr_club` و `sr_auth`):** دیتابیس باشگاه (`SR_CLUB_PG_DSN`) و احراز هویت/RBAC (`SR_AUTH_PG_DSN`) در `/etc/sr/auth.env`؛ در تست‌های محلی fallback روی `club.duckdb` و `accounts.sqlite`. بکاپ خودکار روزانه در `/opt/sr/backups/pg/` ذخیره می‌شود.
  * **Redis (`SR_REDIS_URL`):** کش اشتراکی L2 گزارش‌ها و وضعیت همگام‌سازی باشگاه بین هر ۴ Worker.
  * **سینک BI زنجیره‌ای (`ch`، اختیاری):** `bi_sync_service` اگر `CHAIN_BI_DB_HOST` در `/etc/sr/bi_chain.env` تنظیم شده باشد، هستهٔ زنجیره‌ای را هم از سرور `BI_Chain` همگام می‌کند (اعتبارنامه‌ها فقط روی سرور؛ هرگز در گیت). جداول زنجیره‌ای ستون‌های `گرید بندی` و `طبقه حساب مشتری` (و `GROUP` در مرجوعی) را ندارند و `_chain_spec` آن‌ها را `NULL` می‌خواند. یک اجرای سینک هر دو هسته را در Staging می‌گذارد و تطابق مجموع هر دو را بررسی می‌کند. دکمه «همگام‌سازی فوری» در تب زنجیره‌ای فقط هستهٔ `ch` را با `{"core": "ch"}` به `/api/admin/bi-sync/trigger` می‌فرستد. اندپوینت `/api/health` تاریخ تفکیکی `last_data_date_by_core` و `/api/bi-sync/status` وضعیت `configured` را برمی‌گردانند و در `DynamicIslandHeader.jsx` هنگام انتخاب هستهٔ زنجیره‌ای به‌جای کارت «باشگاه مشتریان B2B»، کارت «خلاصه گزارش سلامت داده زنجیره‌ای» نمایش داده می‌شود.
  * **Nginx Rate Limiting:** زون‌های `sr_login` (`5r/m`)، `sr_analytics` (`15r/s`) و `sr_club` (`8r/s` روی `/api/club/`).
  * **آرشیو سال مالی بسته‌شده:** دستور `python -m app.ingest archive-year <YYYY>` داده‌های سال بسته‌شده را به فایل Parquet فشرده (`ZSTD`) در `data/archive/` منتقل و از `sr.duckdb` عملیاتی حذف می‌کند.
* **سرویس ایجنت هوشمند (`backend/app/agent/`):** تنظیمات اتصال (`API_KEY`، `BASE_URL`، `MODEL`) و فهرست مدل‌های مجاز/پیش‌فرض از طریق بخش «سرویس ایجنت» در صفحه سلامت داده (`AgentHealthSection.jsx`) و اندپوینت‌های `/api/admin/agent/config` و `/api/admin/agent/test` قابل مدیریت بوده و در `data/agent_config.json` ذخیره می‌شوند (صفحه `ChatPage.jsx` نیز مدل‌ها را از `/api/chat/models` می‌خواند).
* **بارگزاری مستقیم اکسل روی سرور (`backend/app/excel_uploads.py` و `HealthPage.jsx`):** مدیر سامانه می‌تواند فایل‌های `.xlsx` (پرسنل، مدیران بیزینس، مرجوعی روزانه، مشتریان، تارگت ماهانه و کالاها) را مستقیماً از بخش «فایل‌های دستی» صفحه سلامت داده به اندپوینت `POST /api/admin/uploads/{kind}` آپلود کند تا بدون نیاز به `sr.bat` روی سرور تبدیل و در DuckDB (`dim_personnel`، `dim_business_manager` و...) اعمال شوند. فیلترهای پیشرفته (`OverviewHeader.jsx` و `/api/filters`) شامل «مدیر ناحیه» قبل از «مدیر شعبه» و تماماً به‌صورت آبشاری (Cascading) به هم متصل هستند.
* **زیرسیستم مدیران بیزینس (`backend/app/business_managers.py` و `BusinessManagersPage.jsx`):** نقش پیش‌فرض `مدیر بیزینس` با صفحه `business_managers` در `rbac.PAGES`/`PREFIX` و انتساب کاربری `users.business_managers` (ایزوله در `scope_signature`)؛ محاسبه و مقایسه دو شاخص «میانگین سطر فاکتور» و «میانگین فاکتور روزانه ویزیتور» بین «گروه کالایی تحت مدیریت» و «کل سبد کالایی»، به‌همراه نمایش این دو شاخص در پنل ویزیتور (`VisitorPage.jsx`, `ClubPages.jsx`) و پنل سرپرست فروش (`SupervisorPage.jsx`).
* **تفکیک سطح دسترسی مویرگی و زنجیره‌ای (`rbac.py`, `admin.py`, `AdminPage.jsx`, `admin/ChainAccessTab.jsx`):** تنها نقش‌های مشترک بین دو هسته (`kg` و `ch`)، نقش‌های `مدیرعامل`، `معاونت فروش`، `مدیر بیزینس` (`rbac.SHARED_CORE_ROLES`) و نقش‌های مدیر سامانه هستند. سایر نقش‌ها تک‌هسته‌ای هستند (نقش‌های مویرگی فقط `["kg"]` و نقش‌های زنجیره‌ای فقط `["ch"]`، بدون دامنهٔ `office` و بدون صفحات `club_b2b`/`club_visitor`/`visitor`)؛ مایگریشن v4 نیز نقش‌های غیرمشترک قبلی را روی `["kg"]` جدا می‌کند و اندپوینت `/api/admin/options` دامنه‌های هر هسته را در `scopes_by_core` و `POST /api/admin/roles/defaults?core=ch` نقش‌های پیش‌فرض زنجیره‌ای را تفکیک می‌کند. در صفحه مدیریت، تب مستقل «دسترسی‌های زنجیره‌ای» برای تعریف نقش‌ها و کاربران زنجیره‌ای قرار دارد.
* **اعلان‌های ورود برای ادمین و تشخیص دقیق دستگاه (`login_alerts.py`, `auth.py`, `admin/AdminLoginAlerts.jsx`, `admin/LoginAlertsTab.jsx`):** تابع `auth.device_of()` هدرهای `Sec-CH-UA-Platform` و `Sec-CH-UA-Mobile` را بررسی می‌کند تا مرورگر اندروید در حالت Desktop Site به‌جای «لینوکس» به‌درستی «اندروید» ثبت شود. ماژول `login_alerts.py` رویدادهای `login` / `login.blocked` / `login.locked` را بر اساس قوانین حساسیت (`admin_login`، `new_device`، `new_ip`، `login_blocked`، `login_locked`) دسته‌بندی کرده و در اندپوینت‌های `/api/admin/login-alerts*` ارائه و از طریق `BackgroundTasks` ایمیل آسنکرون (با انتخاب روش `smtp` یا `exchange_ews` روی HTTPS پورت ۴۴۳ و NTLM) ارسال می‌کند (تنظیمات در `data/login_alerts_config.json` با fallback متغیرهای `SR_SMTP_*` / `SR_EMAIL_TRANSPORT`). زنگوله و Toast سراسری در هدر داشبورد (`DynamicIslandHeader.jsx` `rightSlot`) برای ادمین در همهٔ صفحات فعال است و تنظیمات آن در تب «اعلان‌های ورود» صفحه مدیریت قرار دارد.
* **محاسبات تفکیکی باشگاه ویزیتورها بر اساس گروه و دسته کالا (`club_ladder.py`, `club_ladder_data.py`, `club_ladder_report.py`, `frontend/src/club/`):** مدل `Kpi` از متریک `coverage_count` (تعداد اشتراک مستقیم)، `target_categories` و `branch_line_coverage_targets` (تقسیم هدف اشتراک شعبه-لاین بین ویزیتورهای دارای تارگت آن گروه، با fallback به `avg3m_plus_10pct`) پشتیبانی می‌کند. در `club_ladder_data.py` تعداد مشتریان یکتا در سطح `product_group` و `target_category` از طریق `dim_product` بدون شمارش مضاعف محاسبه می‌شود و `club_ladder_report.py` اعضای لیدربورد، `sales_rial`، `customers_count` و مرتب‌سازی زندهٔ ماه جاری را بر اساس محدودهٔ طرح فیلتر می‌کند. طرح‌های آذر ۱۴۰۵ (`اوکوپا`، `ویفر شکلاتی` و `آرایشی و بهداشتی EIN`) با اسکریپت `backend/scripts/seed_azar1405_club_plans.py` ثبت و همگام‌سازی می‌شوند.
* **تارگت اختصاصی زنجیره‌ای (`target_chain.py`, `fact_target_chain`, `targets_chain`):** تارگت فروشگاه‌های زنجیره‌ای (`ch`) به‌صورت کامل از تارگت مویرگی (`kg`) جداست و از کارت مستقل «تارگت ماهانه زنجیره‌ای» در صفحه سلامت داده (`POST /api/admin/uploads/targets_chain` با پشتیبانی انتخاب چند فایل، شیت `اهداف` و تشخیص خودکار نام ماه فارسی مثل `آذر 1405.xlsx` ← `target_ch_<YYYYMM>.tsv` ← `fact_target_chain`) بارگزاری می‌شود. `target.py` هسته `ch` را به `target_chain.build_chain_report()` ارجاع می‌دهد که `گروه تجاری` را با `group_name`، `CSPName` را با `sales_point_name`، `TargetCategory` را با `dim_product.target_category` و `VisitorName` را با `visitor_code` تطبیق داده و هر دو شاخص ریالی (`AhdafeRial` در برابر `rial_vat`) و تعدادی پایه (`Sum of AhdafTedadi` در برابر `qty / unit_multiplier`) را در برش‌های زنجیره‌ای (`commercial_group`, `csp`, `region`, `line`, `zone`, `supervisor_1`, `supervisor_2`, `visitor`, `brand`, `group`, `category`) در `TargetPage.jsx` نمایش می‌دهد.
* **بازبینی جامع EGM + Swarm (`docs/audit-sr/`):** گزارش‌های ممیزی فنی، ذی‌نفعان و نخبگان طراحی (`01-bi-tech.md`، `02-sales-stakeholders.md`، `03-bi-visionaries.md`) و نقشه راه ۴ فازی حاصل از `/egm-resolve` در `docs/audit-sr/00-SR-ROADMAP.md` (به‌روزشده در ۲۰۲۶-۱۲-۰۹؛ هر ۴ فاز پیاده‌سازی و با تست تأیید شدند) نگهداری می‌شوند.
* اسکریپت رسمی استقرار: `powershell -ExecutionPolicy Bypass -File D:\SR\scripts\deploy.ps1` (روی `main` و تمیز بودن `git status` را چک کرده، تست‌ها و بیلد را اجرا و سپس به `/opt/sr/` منتقل و `sr-api` را ری‌استارت می‌کند).
