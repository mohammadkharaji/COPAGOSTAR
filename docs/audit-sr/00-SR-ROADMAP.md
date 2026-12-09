# نقشه راه جامع بازبینی و ارتقای «داشبورد نبض فروش کوپا گستر» (`SR`)
## جمع‌بندی اجرایی و حل تعارض (`/egm-resolve`) — بر پایه ممیزی ۳ تیم موازی Swarm

> **تاریخ تدوین:** ۲۰۲۶-۱۲-۰۹  
> **نقش تدوین‌کننده:** مدیر پروژه (Project Manager) — تلفیق ساختار EGM با خروجی ۳ تیم تخصصی Swarm  
> **منابع ورودی:**
> - [01-bi-tech.md](file:///D:/SR/docs/audit-sr/01-bi-tech.md) — تیم مهندسی داده، BI، بک‌اند، فرانت‌اند، امنیت و DevOps (`۲ P0`، `۸ P1`، `۱۲ P2`، `۴ P3`)
> - [02-sales-stakeholders.md](file:///D:/SR/docs/audit-sr/02-sales-stakeholders.md) — تیم ذی‌نفعان سازمانی و میدان فروش (`۳ P0`، `۶ P1`، `۴ P2`، `۱ P3`)
> - [03-bi-visionaries.md](file:///D:/SR/docs/audit-sr/03-bi-visionaries.md) — شورای نخبگان داده و طراحی داشبورد (`@Edward_Tufte`, `@Stephen_Few`, `@Samsung_OneUI_Mobile`, `@Elon_Musk`)

---

## ۱. خلاصه وضعیت فعلی پروژه (Baseline — ۲۰۲۶-۱۲-۰۹)

| لایه | وضعیت اندازه‌گیری‌شده امروز | نقاط قوت تثبیت‌شده | ریسک‌ها و گلوگاه‌های اصلی |
| :--- | :--- | :--- | :--- |
| **بک‌اند و BI** | `api.py` (`1324` خط)، ۶ روتر ماژولار `api_*.py`، DuckDB + Parquet + PostgreSQL 16 + Redis | اتصال `read_only=True` به DuckDB، قفل تک‌رهبر `bi_scheduler`، تفکیک `kg`/`ch`، `scope_signature` در کش | `pickle.loads` در Redis (**P0**)، حذف ۱۴روزه `audit_log` (**P0**)، `reconciliation_verified` بعد از Swap (**P1**)، Race Condition در `egm_ledger` و `/redeem` (**P1**)، فایل زائد `admin.py.bak-1792516178` |
| **مالی و باشگاه‌ها** | باشگاه نردبانی (`club_ladder*.py`) + موتور EGM (`club_egm*.py`) + تارگت روزکاری (`target.py`) | محاسبه روزکاری با تعطیلات `SR_HOLIDAYS`، گزارش مدیران بیزینس، طرح‌های تفکیکی گروه/دسته | شکست بودجه پاداش در تساوی `dense_ranks` (**P0**)، حفره پوشش روی فاکتور ۱۰۰٪ مرجوعی (**P0**)، ۴ تعریف متناقض از «فروش» (**P0**)، مضاعف‌شماری پوشش چندگروهی (**P1**) |
| **فرانت‌اند و باندل** | بیلد Vite: `charts-vendor` (`442.41 kB`)، `index.css` (`336.03 kB`)، `index.js` (`260.09 kB`)، `motion-vendor` (`163.42 kB`)؛ جمع بار اولیه **~1.4 MB Raw (357 kB Gzip)** | React 19، Vitest سبز (به‌جز هشدارهای `act(...)` در `HealthPage.test.jsx`)، فیلترهای آبشاری | ایمپورت بی‌استفاده `recharts` در `ExecutiveDashboard.jsx:48` و ایمپورت Eager در `App.jsx:4`، باگ خاموش `dataKey="sumQty"` در `MonthlyTrend.jsx:784`، ۲۶ کارت روی صفحه اصلی، تداخل ۲ هدر چسبان در موبایل |
| **استقرار (DevOps)** | `scripts/deploy.ps1`، ۴ ورکر Uvicorn، Nginx Rate Limiting | پروب‌های `/health/live` و `/health/ready`، بکاپ روزانه Postgres | `deploy.ps1:181` روی `/api/health` کد `401` را سالم می‌داند (**P1**)، نبود `rollback()` در `rbac.start_session` (**P1**)، انحراف `deploy/sr-api.service` از پروداکشن |

---

## ۲. ماتریس حل تعارض معماری و محصول (`/egm-resolve`)

در ممیزی ۳ تیم، **۵ تعارض بنیادین** میان دیدگاه مهندسی، نیازهای ذی‌نفعان فروش و اصول طراحی نخبگان پدیدار شد. تصمیم نهایی پروژه برای هر تعارض به شرح زیر تثبیت می‌شود:

### تعارض ۱: عمق تحلیلی مدیران (`@Sales_Director`, `@Market_Research_Lead`) در برابر سادگی رادیکال (`@Edward_Tufte`, `@Stephen_Few`, `@Elon_Musk`)
- **صورت تعارض:** مدیر فروش و تحقیقات بازار خواهان رصد تمام شعب، مدیران ناحیه، هشدارها، پارتوی کامل و لیست مشتریان در حال ریزش هستند؛ در مقابل `@Stephen_Few` (۲۶ کارت صفحه اصلی را نقض قانون ۵ ثانیه می‌داند) و `@Elon_Musk` (حذف ۱۸ صفحه از ۲۸ صفحه) خواهان حداقل‌گرایی شدیدند.
- **تصمیم `/egm-resolve` (معماری افشای تدریجی ۲سطحی — Progressive Disclosure):**
  1. **سطح ۱ (صفحه اصلی — قانون ۵ ثانیه):** نمایش صرفاً **۴ کارت اقدام‌محور** در بالای صفحه (فروش خالص + دلتا، Bullet Graph تحقق تارگت تا روز جاری + پیش‌بینی پایان ماه، کارتن خالص + نرخ مرجوعی، سلامت فروش: پروموشن٪ و برگشتی٪) به همراه جدول شعب بحرانی (مرتب‌شده بر اساس بدترین انحراف منفی با دکمه «نمایش همه») و ۲ نمودار روند کنار هم.
  2. **سطح ۲ (عمق تحلیلی بدون حذف قابلیت):** انتقال ۱۲ کارت جزئی‌تر به نوار جمع‌شونده (Expandable Strip)، و **تجمیع ۲۸ صفحه سایدبار در ۱۰ هاب تب‌دار** (مثلاً ۶ صفحه مشتری → ۲ هاب «پایگاه و سلامت مشتری» + «تحلیل رفتار، RFM و ریزش»؛ ۳ صفحه روند → ۱ هاب «روندهای زمانی» با تب روزانه/ماهانه/رشد). هیچ گزارش تحلیلی حذف نمی‌شود، اما مسیر دسترسی و بار شناختی به یک‌سوم کاهش می‌یابد.

### تعارض ۲: احیای ویجت موبایل (`@Field_Visitor`) در برابر حذف کد مرده ۹۳۵خطی (`@Elon_Musk`)
- **صورت تعارض:** ویجت موبایل فعلاً خاموش است (`WIDGET_ENABLED = False` در `backend/app/widget.py:24`) و `MobileWidgetView.jsx` (`935` خط) عملاً برای ویزیتورها غیرقابل استفاده است (`MobileWidgetView.jsx:190` دسترسی `overview` می‌خواهد).
- **تصمیم `/egm-resolve` (جایگزینی با PWA بومی تک‌صفحه‌ای):**
  نگهداری اسکریپت ثالث iOS Scriptable هزینه بالا و پوشش محدود (فقط iOS) دارد. به‌جای احیای `widget.py`، کدهای بلااستفاده ویجت Scriptable حذف/آرشیو شده و **نمای اول صفحه (Above-the-Fold) در `MyVisitorClub` به‌عنوان کارت PWA «نبض روز من»** با دسترسی یک‌لمسی روی هم اندروید و هم iOS (بدون نیاز به نصب اپ ثالث) ارائه می‌شود.

### تعارض ۳: هم‌زیستی دو موتور گیمیفیکیشن (`Ladder` در برابر `EGM`) در برابر شفافیت مالی و کاربری (`@Financial_Controller`, `@Field_Visitor`, `@B2B_Customer`)
- **صورت تعارض:** نمایش هم‌زمان «نردبان + درجه A/B/C + جایزه ریالی» و «EGM + XP/Coin + برنزی تا الماسی» باعث سردرگمی ویزیتور و مغازه‌دار B2B شده و هم‌زمان از نظر مالی ریسک دوگانگی پاداش ایجاد می‌کند.
- **تصمیم `/egm-resolve` (یک موتور اصلی شفاف برای هر نقش):**
  - **برای ویزیتورها (`MyVisitorClub`):** **باشگاه نردبانی (`Ladder`)** تنها مرجع رسمی پاداش ریالی باشد (با کنترل سقف بودجه و Tie-breaker). بخش ماموریت‌های EGM در صورت نیاز به‌صورت تب ثانویه و صریحاً «غیرنقدی/انگیزشی» جدا شود.
  - **برای مشتریان B2B (`MyClub`):** **موتور EGM تمام‌فارسی‌شده** («امتیاز سطح» به‌جای `XP`، «سکه جایزه» به‌جای `Coin`، «گردش حساب» به‌جای `Ledger`) تنها نمای وفاداری باشد و بنر قدیمی «پله ۱ تا ۴» در زمان فعال بودن EGM مخفی شود.

### تعارض ۴: هویت بصری تیره شیشه‌ای (`NOTEBOOK_MEMORY.md`) در برابر خوانایی زیر آفتاب میدانی و کنتراست WCAG (`@Samsung_OneUI_Mobile`, `@DataViz_Frontend_Lead`)
- **صورت تعارض:** تم تیره شیشه‌ای (`#0F1412` + `blur`) در مانیتور دفتر کار جذاب است اما زیر آفتاب مستقیم خیابان برای ویزیتور ناخواناست و ۳ پالت متناقض با کنتراست پایین (`--sr-text-tertiary: 3.7:1`) ایجاد کرده است.
- **تصمیم `/egm-resolve` (تک‌منبع توکن + پیش‌فرض متناسب با محیط):**
  تمام هاردکدهای `#0F1412` و `!important`های `styles.css` حذف شده و کل UI روی `styles/tokens.css` یکپارچه شود (با ارتقای کنتراست متن سوم به `≥ 4.5:1`). تم پیش‌فرض مدیران دسکتاپ **Matte Dark تمیز (بدون `AmbientCanvas` و بلور)** باقی بماند، اما تم پیش‌فرض نقش ویزیتور و نمایشگر موبایل **High-Contrast Light (روزانه)** با دکمه سوییچ یک‌لمسی تنظیم شود.

### تعارض ۵: یکسان‌سازی تعریف «فروش» (`@Financial_Controller`) در برابر قراردادهای فعلی تارگت و اکسل (`@Sales_Director`)
- **صورت تعارض:** نمای کلی فروش خالص (پس از کسر پروموشن و تخفیف) نشان می‌دهد، تارگت/نردبان روی `SUM(rial_vat)` ناخالص است، و پارتو مرجوعی را کسر نمی‌کند.
- **تصمیم `/egm-resolve` (فرهنگ‌لغت متریک واحد در بک‌اند + برچسب شفاف در UI):**
  ۳ تعریف استاندارد و تغییرناپذیر در `backend/app/queries.py` قفل شوند (`gross_rial`, `net_rial`, `net_after_returns_rial`). اگر سیاست شرکت محاسبه تارگت روی ناخالص است، **هر کارت KPI و تارگت باید برچسب مبنای محاسبه را شفاف نمایش دهد** و واحد حجمی در کل سامانه از «قلم کالا» به «کارتن» اصلاح شود؛ اما در محاسبه پوشش (`coverage`) و `new_customers` فاکتورهای ۱۰۰٪ مرجوع‌شده حتماً حذف شوند تا حفره تقلب بسته شود.

---

## ۳. نقشه راه اجرایی ۴ فازی (4-Phase Execution Roadmap)

### فاز ۱: رفع باگ‌های بحرانی امنیتی (RBAC/Redis)، محاسباتی و پایداری استقرار (هفته ۱ — اولویت فوری `P0/P1`)

**هدف:** بستن حفره‌های امنیتی و مالی، حذف Race Conditionهای ۴ ورکر، جلوگیری از انتشار داده معیوب BI و سبز نگه‌داشتن کامل تست‌ها.

| کد | شرح اقدام دقیق | فایل‌ها و خطوط هدف | معیار پذیرش (DoD) |
| :--- | :--- | :--- | :--- |
| **P1-01** | جایگزینی `pickle.loads/dumps` کش Redis با `json.dumps/loads` فشرده (`zlib`) | `backend/app/query_helpers.py:122,144` | حذف کامل `import pickle`؛ تست خواندن/نوشتن کش L2 با JSON و تست `test_cache_isolation.py` سبز |
| **P1-02** | حذف پاک‌سازی سخت‌کد ۱۴روزه از `rbac.audit_row()` و واگذاری آن به `cleanup_audit_logs()` با `SR_AUDIT_RETENTION_DAYS=180` | `backend/app/rbac.py:481,570-572` | تست جدید تأیید کند رکوردهای ۱۵ تا ۱۷۹ روزه پس از `audit_row` حفظ می‌شوند |
| **P1-03** | افزودن `con.rollback()` در بلوک خطای `rbac.start_session` برای جلوگیری از نشت تراکنش aborted در Pool پُستگرس | `backend/app/rbac.py:203,722-734` | شبیه‌سازی خطای INSERT در `start_session` بدون `InFailedSqlTransaction` در درخواست بعدی |
| **P1-04** | اصلاح چک سلامت `scripts/deploy.ps1` از `/api/health` (با پذیرش `401`) به `/health/ready` (صرفاً `200`) + حذف `backend/app/admin.py.bak-1792516178` + افزودن `vitest run` به گیت دیپلوی | `scripts/deploy.ps1:83-100,148,181-185`, `backend/app/admin.py.bak-1792516178` | فایل `.bak` حذف شود؛ `deploy.ps1` در نبود `sr.duckdb` یا Postgres حتماً Rollback کند |
| **P1-05** | انتقال بررسی `reconciliation_verified` به **قبل از** `_safe_replace` و حذف `except` خاموش روی اعمال `unit_multiplier` در BI Sync + تبدیل `UNION ALL` آرشیو Parquet به `UNION ALL BY NAME` + رفع `PWD={{{safe_pwd}}}` در DSN | `backend/app/bi_sync_service.py:184-192,693-731,788,813-814`, `backend/app/db.py:34-41` | مغایرت ریالی > ۱ ریال یا خطای `unit_multiplier` سینک را قبل از Swap متوقف کند؛ تست آرشیو با ستون اضافه پاس شود |
| **P1-06** | رفع Race Condition تولید `egm_ledger.id` (`MAX(id)+1` → `club_store.next_id`) و اتمیک‌سازی `/redeem` با تراکنش + `UPDATE ... WHERE stock > 0` + `pg_advisory_xact_lock` | `backend/app/club_egm_engine.py:254-262`, `backend/app/club_egm.py:292-331` | تست همزمانی (۲ درخواست موازی `/redeem` روی موجودی `1`) دقیقاً ۱ موفقیت و ۱ خطای کمبود موجودی بدهد |
| **P1-07** | بستن باگ‌های مالی باشگاه: ۱) افزودن سیاست Split Pot / Tie-breaker و `round(..., 4)` در `dense_ranks`؛ ۲) حذف مشتریان با خالص خرید ≤ ۰ (فاکتور ۱۰۰٪ مرجوعی) از `coverage` و `new_customers`؛ ۳) رفع شمارش مضاعف `_scoped_coverage_actual` در KPIهای چندگروهی و پشتیبانی `branch_line_coverage_targets` برای `target_categories`؛ ۴) گارد `rial_per_point == 0` در طرح خطی | `backend/app/club_ladder.py:80-83,218-220`, `club_ladder_data.py:19,83-102,312-346`, `club_ladder_report.py:163-172,241`, `club.py:194-196` | تست واحد برای تساوی رتبه ۱، فاکتور ۱۰۰٪ مرجوعی، و KPI دوگروهی بدون شمارش مضاعف |
| **P1-08** | رفع باگ‌های فوری داده‌ای و تست فرانت‌اند: ۱) اصلاح `dataKey="sumQty"` به `sum_qty` در نمودار تعداد ماهانه؛ ۲) اصلاح جمع فوتر «مشتری فعال» در `ProductBrandPage.jsx:213`؛ ۳) اصلاح برچسب اشتباه `rings[0].percentage` در `ActivityRingsWidget.jsx:218-223`؛ ۴) حذف هشدارهای `act(...)` در `HealthPage.test.jsx` (`AgentHealthSection.jsx:74-89`) | `frontend/src/monthly/MonthlyTrend.jsx:784`, `ProductBrandPage.jsx:213`, `ActivityRingsWidget.jsx:218-223`, `AgentHealthSection.jsx:74-89`, `HealthPage.test.jsx` | نمودار تعداد کالا در روند ماهانه رندر شود؛ خروجی `vitest run` کاملاً بدون هشدار `act(...)` باشد |

---

### فاز ۲: بهینه‌سازی سرعت، کاهش حجم باندل و ماژولار کردن API و DuckDB (هفته‌های ۲ تا ۳ — اولویت `P1/P2`)

**هدف:** کاهش حداقل ۵۰٪ از حجم دانلود اولیه فرانت‌اند (از `~1.4 MB` به `< 650 kB`)، ماژولار کردن کامل `api.py` و ایمن‌سازی پایپ‌لاین آپلود و سینک.

| کد | شرح اقدام دقیق | فایل‌ها و خطوط هدف | معیار پذیرش (DoD) |
| :--- | :--- | :--- | :--- |
| **P2-01** | حذف ایمپورت بی‌استفاده `recharts` از `ExecutiveDashboard.jsx:48`، استخراج `ExecShell/NAV/WORKSPACES` به `src/layout/AppShell.jsx` و `lazy()` کردن `ExecutiveDashboard` در `App.jsx:4` | `frontend/src/App.jsx:4`, `frontend/src/ExecutiveDashboard.jsx:48,53` | کاربر نقش `visitor`/`club_b2b` در بارگذاری اولیه چانک `charts-vendor` (`442 kB`) را دانلود نکند |
| **P2-02** | حذف یا جایگزینی `motion-vendor` (`163.42 kB`) با ترنزیشن‌های CSS سبک در `DynamicIslandHeader` و سایدبار + حذف ~۱۲۰۰ خط CSS ارثی و تعارض `:root` از `styles.css` (کاهش `index.css` از `336 kB` به `< 120 kB`) | `frontend/src/styles.css`, `frontend/src/styles/tokens.css`, `frontend/package.json` | کاهش حجم `index.css` به زیر `120 kB` Raw و حذف کامل `motion-vendor` یا Lazy کردن آن |
| **P2-03** | تفکیک `ClubPages.jsx` (`1169` خط / `110.81 kB`) به ۳ چانک مجزا (`ClubAdminPage`, `B2BClubPage`, `VisitorClubPage`) + `useMemo` روی `AppearanceContext.jsx:92-104` | `frontend/src/ClubPages.jsx`, `frontend/src/AppearanceContext.jsx:92-104` | هر نقش فقط کد باشگاه خودش را دانلود کند (`< 40 kB` per chunk) |
| **P2-04** | شکستن باقی‌مانده `backend/app/api.py` (`1324` خط) به روترهای منسجم (`api_auth.py`, `api_overview.py`, `api_trends.py`, `api_health_chat.py`) تا `api.py` زیر `350` خط بیاید | `backend/app/api.py` | تمام تست‌های `pytest` بدون تغییر قرارداد API سبز بمانند |
| **P2-05** | بهینه‌سازی کوئری‌های DuckDB و کش: ۱) رفع وزن‌دهی اشتباه `avg_category` در `analytics_metrics.py:307-321`؛ ۲) کش کردن `club_store.version()` در Redis؛ ۳) ارسال فیلترهای سراسری در `CustomerMetricsPage.jsx:68-74`؛ ۴) تفکیک لاگ مالی `kg` و `ch` در `bi_sync_logs` و نوشتن اتمیک `bi_sync_status.json` | `backend/app/analytics_metrics.py:307-321`, `club_store.py:315-338`, `bi_sync_service.py:280-329,594-601`, `CustomerMetricsPage.jsx:68-74` | زمان پاسخ `club_store.version()` و دقت `avg_category` با تست تأیید شود؛ هیچ `JSONDecodeError` در خواندن همزمان وضعیت سینک رخ ندهد |
| **P2-06** | سخت‌سازی امنیت آپلود اکسل و عملیات: افزودن `defusedxml` و سقف حجم بازشده ZIP (`500 MB`) در `excel_uploads.py`، گارد SSRF روی `smtp_host` در `login_alerts.py:255-259`، همگام‌سازی `deploy/sr-api.service` (`--workers 4`, `bi_chain.env`) و ثبت کانفیگ Nginx در `deploy/` | `backend/app/excel_uploads.py:59-139`, `login_alerts.py:255-259`, `deploy/sr-api.service`, `deploy/sr-sync.service` | تست Zip Bomb رد شود؛ فایل‌های `deploy/` با پروداکشن ۱۰۰٪ همگام باشند |

---

### فاز ۳: بازطراحی تجربه بصری داشبورد و پنل موبایل ویزیتورها (هفته‌های ۴ تا ۵ — اولویت `P1/P2`)

**هدف:** اجرای تصمیم‌های `/egm-resolve` بر پایه اصول `@Edward_Tufte`، `@Stephen_Few` و `@Samsung_OneUI_Mobile` برای رسیدن به اسکن ۵ثانیه‌ای مدیران و ارگونومی یک‌دستی ویزیتور زیر آفتاب.

| کد | شرح اقدام دقیق | فایل‌ها و خطوط هدف | معیار پذیرش (DoD) |
| :--- | :--- | :--- | :--- |
| **P3-01** | حذف Chartjunk: حذف `AmbientCanvas.jsx` (۳ گوی `blur-[120px]`)، حذف گلوهای نئونی و Sparkline پس‌زمینه کارت‌های هیرو، و جایگزینی ۳ کپی دونات ۹تکه‌ای با یک کامپوننت مشترک **Ordered Horizontal Bar** با برچسب مستقیم | `frontend/src/AmbientCanvas.jsx`, `OverviewKPICards.jsx`, `OverviewCharts.jsx`, `MonthlyTrend.jsx`, `DailyTrend.jsx` | حذف ۱۰۰٪ دونات‌های >۳ دسته؛ افزایش خوانایی بدون نیاز به اسکرول Legend |
| **P3-02** | بازطراحی صفحه اصلی (`SalesOverview.jsx`) بر مبنای قانون ۵ ثانیه: ۴ کارت تراز اجرایی در Fold اول (شامل **Bullet Graph تحقق تارگت تا امروز** با باندهای کیفی `<90% / 90-100% / >100%` و خط مرجع ۱۰۰٪)، انضباط رنگ معنایی (حذف ۹ رنگ تزیینی `TONE_CLASSES`)، نوار جمع‌شونده برای ۱۲ کارت فرعی و حذف حالت کم‌کاربرد «چیدمان شناور» | `frontend/src/overview/SalesOverview.jsx`, `OverviewKPICards.jsx`, `TargetPage.jsx:241-292`, `HoldingAndAlertsSection.jsx` | مدیر در ≤ ۵ ثانیه وضعیت فروش، تحقق تارگت، پیش‌بینی پایان ماه و شعب بحرانی را تشخیص دهد |
| **P3-03** | یکپارچه‌سازی سیستم رنگ و کنتراست Dark/Light: حذف تمام رنگ‌های هاردکد `#0F1412` و `!important`های `styles.css:1793-1913`، ارتقای `--sr-text-tertiary` به کنتراست `≥ 4.5:1`، اصلاح `ErrorBoundary` در `App.jsx:109` و قرار دادن **تم روشن پرکنتراست (Daytime)** به‌عنوان پیش‌فرض ویزیتور/موبایل | `frontend/src/styles/tokens.css:57-89`, `styles.css`, `AppearanceContext.jsx`, `App.jsx:109` | پاس شدن تست‌های `Accessibility.test.jsx` (`axe-core`) در هر دو حالت Dark و Light |
| **P3-04** | اصلاح ارگونومی یک‌دستی موبایل: رفع برخورد دو هدر چسبان (`ExecutiveDashboard.jsx:445` و `DynamicIslandHeader.jsx:145`)، انتقال فیلترها به Bottom Sheet در ناحیه شست، افزایش تمام اهداف لمسی به `≥ 44px`، حذف وابستگی `Shift+Click` در تقویم `VisitorPage.jsx:186` و تبدیل جداول ۷ تا ۱۵ ستونه به **Stacked Card View** در عرض `< 640px` | `ExecutiveDashboard.jsx:445,474,1172`, `DynamicIslandHeader.jsx:145`, `VisitorPage.jsx:141,186`, `TargetPage.jsx:1082`, `ReportCard.jsx:141` | بدون اسکرول افقی اجباری و بدون هم‌پوشانی هدر در viewport عرض `360px` |
| **P3-05** | بازطراحی Fold اول `MyVisitorClub` (جایگزین عملی ویجت غیرفعال): نمایش امتیاز زنده ماه جاری (`provisional_month.score`)، رتبه فعلی و کارت **«قدم بعدی تا پله بالاتر»** در همان صفحه اول موبایل + حذف/آرشیو کدهای خاموش `MobileWidgetView.jsx` (`WIDGET_ENABLED=False`) + رفع ۴۰۳های `DynamicIslandHeader.jsx:66-76` و اتصال نشان تطابق BI به داده واقعی | `frontend/src/ClubPages.jsx:960-1083`, `club/ReportCard.jsx:95-119`, `DynamicIslandHeader.jsx:66-76,221-231`, `MobileWidgetView.jsx`, `backend/app/widget.py` | ویزیتور در ۱ ثانیه پس از باز کردن اپ، امتیاز زنده و قدم بعدی خود را ببیند؛ صفر خطای `403` در کنسول هدر |
| **P3-06** | تجمیع سایدبار (از ۲۸ صفحه به ~۱۰ هاب تب‌دار) و یکسان‌سازی واژگان فارسی: اصلاح «قلم کالا» به «کارتن» در سراسر UI، و حذف تمام اصطلاحات انگلیسی (`Apple Activity`, `XP`, `Coin`, `Ledger`, `purchase_rial`, `entry_type`) | `frontend/src/ExecutiveDashboard.jsx:61-210`, `SalesOverview.jsx`, `SupervisorPage.jsx`, `club/EgmClubPanel.jsx:49-75,173,231` | ۱۰۰٪ رابط کاربری فارسیِ روان و منطبق با اصطلاحات پخش مویرگی |

---

### فاز ۴: ارتقای تحلیل‌های هوش تجاری (BI) و قابلیت‌های باشگاه مشتریان/فروشندگان (هفته‌های ۶ تا ۸ — اولویت `P2/P3`)

**هدف:** پر کردن نقاط کور تصمیم‌گیری مدیران فروش و تحقیقات بازار و تبدیل باشگاه B2B و ویزیتور به اهرم رشد پایدار.

| کد | شرح اقدام دقیق | فایل‌ها و خطوط هدف | معیار پذیرش (DoD) |
| :--- | :--- | :--- | :--- |
| **P4-01** | فعال‌سازی موتور هشدار عملیاتی واقعی در `/api/overview/bundle` (شعب با انحراف > ۱۵٪-، مرجوعی حواله غیرعادی، افت فروش روزانه) و مرتب‌سازی پیش‌فرض کارت شعب بر اساس بدترین `gap_rial` با دکمه «مشاهده همه شعب» | `backend/app/api.py:603-604`, `backend/app/analytics_alerts.py`, `HoldingAndAlertsSection.jsx:11` | کلیدهای `alerts` و `holding` با داده‌های واقعی پر شوند و هیچ شعبه بحرانی پنهان نماند |
| **P4-02** | افزودن بُعد «مدیر ناحیه» (`regional_manager`) به `target.py`، `TargetPage.jsx` و `BranchRegionPage.jsx` + افزودن شاخص تحقق تارگت به پروفایل سرپرست (`SupervisorPage.jsx`) و گزارش مدیران بیزینس (`BusinessManagersPage.jsx`) | `backend/app/target.py:24-25`, `TargetPage.jsx:31-49`, `BranchRegionPage.jsx:41-49`, `SupervisorPage.jsx`, `BusinessManagersPage.jsx` | مدیر فروش بتواند تحقق تارگت روزکاری را در سطح مدیر ناحیه، سرپرست و مدیر بیزینس رصد کند |
| **P4-03** | تکمیل موتور تحلیل بازار و مشتری: ۱) رفع محدودیت ۲۰تایی «هشدار ریزش زودهنگام» و افزودن خروجی اکسل؛ ۲) افزودن گزارش **«مشتریان بزرگ در حال افت خرید (پیش از قطع کامل)»**؛ ۳) اصلاح برش ۲۰تایی نمودار پارتو با خط واقعی ۸۰٪ و انتخاب متریک (خالص/ناخالص/کارتن) | `backend/app/analytics_metrics.py:77-93`, `CohortRfmChurnPanel.jsx:254-280`, `ParetoPage.jsx:108,138` | امکان دانلود اکسل کامل مشتریان در خطر ریزش و مشاهده آستانه واقعی ۸۰٪ در پارتو |
| **P4-04** | بازمهندسی موتور همگام‌سازی EGM: ۱) جایگزینی `ANY_VALUE(brand/main_group)` با ارزیابی سطح سطر/گروه؛ ۲) اعمال واقعی `limit_days` به‌جای `LIMIT 200` و مرتب‌سازی صعودی (`ASC`) برای محاسبه صحیح `coin_mult` و `daily_cap`؛ ۳) ثبت پایدار `Decay` در `egm_ledger` + تناسب `clawback` با مبلغ مرجوعی | `backend/app/club_egm_engine.py:159-162,266-333` | فاکتورهای چندبرندی و مشتریان > ۲۰۰ فاکتور دقیق و قطعی امتیاز بگیرند؛ `Decay` در دفترکل ثبت شود |
| **P4-05** | ارتقای تجربه باشگاه B2B و ویزیتور: ۱) مودال تایید برداشت جایزه + توضیح نحوه تحویل + امکان لغو در حالت `pending` در `EgmClubPanel.jsx`؛ ۲) شمارش معکوس پیشگیرانه افت سطح (۱۵ روز قبل از `Decay`)؛ ۳) نمایش تب «مشتریان خریدنکرده مسیر» در طرح‌های نردبانی ویزیتور (`ClubPages.jsx:1133`)؛ ۴) همگام‌سازی نشان/مزایای مشتریان `VIP/VIP+` با باشگاه B2B | `frontend/src/club/EgmClubPanel.jsx:89-94,147-154`, `ClubPages.jsx:1133`, `VipCustomersPage.jsx` | حذف ریسک کسر اتفاقی سکه، افزایش نرخ تکمیل پوشش ویزیتور و یکپارچگی تجربه VIP با باشگاه B2B |

---

## ۴. خلاصه اولویت‌های اجرایی سریع (Quick Wins — قابل انجام در ۴۸ ساعت اول)

1. **امنیت (`P0`):** حذف `pickle` از `query_helpers.py` + حذف پاک‌سازی ۱۴روزه از `rbac.audit_row` + اصلاح چک سلامت `/health/ready` در `deploy.ps1`.
2. **داده و مالی (`P0/P1`):** انتقال `reconciliation_verified` به قبل از Swap در `bi_sync_service.py` + اصلاح `sumQty` → `sum_qty` در `MonthlyTrend.jsx:784` + حذف `admin.py.bak-1792516178`.
3. **سرعت فوری (`P1`):** حذف ایمپورت بی‌استفاده `recharts` در `ExecutiveDashboard.jsx:48` و Lazy کردن آن در `App.jsx:4` (صرفه‌جویی فوری > `440 kB` برای کاربران غیر-Overview).
