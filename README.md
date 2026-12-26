# نبض فروش — کوپا گستر (Copa Gostar Sales Dashboard)

داشبورد جامع و حرفه‌ای تحلیل، پایش و هوش تجاری فروش برای شرکت **کوپا گستر** (هلدینگ آماده لذیذ). کلیهٔ مبالغ به **ریال**، احجام بر حسب **کارتن** (بر پایهٔ ضریب رسمی `dim_product.sales_unit_multiplier`) و تاریخ‌ها مطابق گاه‌شمار رسمی **جلالی** (سال مالی ۱۴۰۵) هستند. هستهٔ پیش‌فرض سامانه **کوپا گستر (`kg`)** است و داده‌های **فروشگاه‌های زنجیره‌ای (`ch`)** با جداسازی کامل منابع، تارگت، انبارها و سطوح دسترسی (RBAC) نمایش داده می‌شوند.

این سامانه با پشتهٔ مدرن **FastAPI + DuckDB + PostgreSQL 16 + Redis 7** در بک‌اند و **React 19 + Vite 8 + Tailwind CSS 4 + Recharts 3** در فرانت‌اند پیاده‌سازی شده و از معماری **Apple HIG دولایه (Opaque Content + Liquid Glass Chrome)** و استاندارد **EGM (Elephant-Goldfish Model)** پیروی می‌کند.

---

## فهرست مندرجات

- [امکانات کلیدی](#امکانات-کلیدی)
- [پشتهٔ فناوری و معماری تولید](#پشتهٔ-فناوری-و-معماری-تولید)
- [مستندات فنی و ممیزی](#مستندات-فنی-و-ممیزی)
- [ساختار مخزن](#ساختار-مخزن)
- [تنظیمات و متغیرهای محیطی](#تنظیمات-و-متغیرهای-محیطی)
- [نصب و راه‌اندازی روی سرور لینوکس](#نصب-و-راه‌اندازی-روی-سرور-لینوکس-اوبونتو-۲۴۰۴)
- [استقرار، پشتیبان‌گیری و نگهداری](#استقرار-پشتیبان‌گیری-و-نگهداری)
- [اجرا، تست و CI برای توسعه‌دهندگان](#اجرا-تست-و-ci-برای-توسعه‌دهندگان)
- [قواعد امنیتی، محاسباتی و طراحی](#قواعد-امنیتی-محاسباتی-و-طراحی)

---

## امکانات کلیدی

### تحلیل فروش و نمای کلی فضایی
- **نمای کلی پیشرفته (Overview Bento Grid & Antigravity Spatial UI):**
  - هدر هوشمند (`DynamicIslandHeader`) با ابزارهای یکپارچه، نمایشگر چگالی ۳حالته (`airy` / `standard` / `analyst`)، پالت فرمان سریع (`Ctrl+K`) و مرور ۶۰ ثانیه‌ای استوری مدیریتی.
  - پوستهٔ دسکتاپ ریل‌محور (`68px` بازشونده روی هاور/فوکوس با قابلیت پین)، نوار پایین موبایل (`MobileDock`) و شیت منوی موبایل با ژست کشیدن بومی.
  - کارت‌های Hero فروش ناخالص و خالص، پیش‌بینی پایان ماه ریالی و کارتنی (`EomForecastCard` + `LiquidEomGauge`)، نمودارهای روند ماهانه/روزانه با نشانگر روز اوج، بزرگ‌نمایی کارت‌ها (`CardFocusLens`)، بستهٔ چاپی A4 هیئت‌مدیره (`BoardPackModal`) و میانبرهای صفحه‌کلید (`G+O/T/I/B`).
  - کشوی تله‌متری زنده (`LiveTelemetryDrawer`) شامل بریفینگ روزانه، رادار ناهنجاری، خط زمان کاری و تحلیل محرک‌های تغییر فروش (`sales-drivers`).
- **دوهسته‌ای واقعی (`kg` کوپا گستر و `ch` فروشگاه‌های زنجیره‌ای):**
  - همگام‌سازی مستقل از دو منبع SQL Server، حذف خودکار فروش «داخلی» از هستهٔ زنجیره‌ای، نگاشت ۱۲ منطقهٔ زنجیره‌ای (`CHAIN_REGIONS`) و تفکیک کامل تم رنگی (زمردی برای `kg` و آبی لاجوردی برای `ch`).
- **موجودی انبارها (Warehouse Inventory):**
  - همگام‌سازی `dbo.Remain` (کوپا) و `dbo.TotalRemain` (زنجیره‌ای) به `fact_inventory_current` و اسنپ‌شات روزانه `fact_inventory_history`.
  - تفکیک انبارهای ویژه (غیرقابل فروش، قیمت قدیم، کارخانه، مرکزی پیام، امانی) از موجودی قابل فروش، پوشش موجودی (Days of Supply)، ماتریس انبار×کالا و تحلیل رکود/عمر موجودی (`0-30`، `31-60`، `61-90`، `91-180`، `+180` روز و بدون فروش).
- **اهداف و تارگت ماهانه با دریل‌داون چندسطحی:**
  - تارگت مجزای مویرگی (`fact_target`) و زنجیره‌ای (`fact_target_chain` با سوییچ ریالی/تعدادی)، پیش‌بینی خطی و وزنی، شبیه‌ساز `What-If` و دریل‌داون تعاملی (`شعبه ← دفتر ← برند ← کالا ← ویزیتور` و در زنجیره‌ای `گروه تجاری ← فروشگاه ← برند ← کالا`).
- **شعب، دفاتر زیرمجموعه، مدیران بیزینس و سرپرستان:**
  - پروفایل ۳۶۰ درجهٔ شعبه و دفاتر زیرمجموعه (`api_profile.py`) با فیلترهای آبشاری `مدیر ناحیه ← مدیر شعبه ← سرپرست` برگرفته از `dim_personnel` و حذف جفت‌های نامعتبر شعبه-دفتر (`EXCLUDED_BRANCH_OFFICES`) بدون دستکاری `fact_sales`.
  - زیرسیستم مدیران بیزینس (`business_managers.py`) با ایزوله‌سازی خودکار گروه کالایی برای نقش‌های «مدیر بیزینس» و «دستیار بیزینس».
- **مشتریان، VIP، پارتو و مرجوعی‌ها:**
  - پایگاه جامع مشتریان (`dim_customer` — ۸۴,۷۸۰ رکورد) با جستجوی مستقیم و نرمال‌سازی `ی`/`ي` و `ک`/`ك`، قیف و کوهورت رفتاری، مشتریان راکد، پنل VIP (`vip.py`)، تحلیل پارتو ۸۰/۲۰ و مرجوعی‌ها (`returns.py`).
- **باشگاه مشتریان B2B و پلکان ویزیتورها (Club & Ladder):**
  - طرح‌های خطی و پلکانی (`club.py`، `club_ladder*.py`)، محاسبهٔ پوشش مشتری یکتا در سطح گروه و دسته کالا (`coverage_count`، `target_categories`، `branch_line_coverage_targets`) و تفکیک چانک‌های نقشی در `frontend/src/club/`.

### امنیت، احراز هویت دو مرحله‌ای و RBAC
- **احراز هویت دو مرحله‌ای اجباری (Face 2FA + Passkey + OTP):**
  - تشخیص چهرهٔ مستقیم با دوربین توسط **OpenCV (`YuNet` + `SFace` ONNX)** با بردار ۱۲۸بُعدی (بدون ذخیرهٔ عکس خام)، بررسی سرزندگی ۲ فریمی (Liveness)، ثبت خودکار بدون کلیک، جریان QR بدون بلوتوث برای رایانه‌های بدون وب‌کم و رمزگذاری اختیاری در حالت سکون (`Fernet` با `SR_FACE_ENC_KEY`).
  - پشتیبانی از کلیدهای امنیتی **WebAuthn Passkey**، کد **OTP ایمیلی با تأیید ادمین**، بازیابی رمز عبور با لینک ایمیل و محدودکنندهٔ مستقل (برای بازیابی در حالت قفل حساب)، تولید خودکار رمز تصادفی قوی و ایمیل خوش‌آمدگویی (`welcome_email.py`).
  - تشخیص چهره و 2FA برای تمام نقش‌های دیتابیس اجباری است (صرفاً `superadmin` محیطی معاف است).
- **کنترل دسترسی مبتنی بر نقش (Fail-Closed RBAC):**
  - ۲۸ صفحه در `rbac.PAGES` (۲۹ نمای منو با احتساب پنل مدیریت) و ۳۱ روتر ثبت‌شده در `api.py`.
  - تفکیک دقیق نقش‌های تک‌هسته‌ای مویرگی (`kg`) و زنجیره‌ای (`ch`) در برابر نقش‌های مشترک (`SHARED_CORE_ROLES`)، تب مستقل «دسترسی‌های زنجیره‌ای» و دامنه‌های داده (`all`، `branch`، `office`، `supervisor`).
  - تطابق حساس‌نبودن به حروف بزرگ/کوچک (`LOWER(...)`) بین SQLite و PostgreSQL، نگهداری ۱۸۰ روزهٔ لاگ ممیزی (`SR_AUDIT_RETENTION_DAYS`)، هاردنینگ IP پراکسی معکوس (`network_security.py`) و حذف/غیرفعال‌سازی کامل کاربران همراه با پاکسازی نشست‌ها.
- **اعلان‌های ورود و امنیت شبکه:**
  - هشدارهای ورود ادمین (`login_alerts.py` + `AdminLoginAlerts.jsx`) با تشخیص دقیق دستگاه از `Sec-CH-UA-Platform` / `Sec-CH-UA-Mobile`، ارسال ایمیل از طریق **SMTP** یا **Exchange EWS** (HTTPS پورت ۴۴۳ با NTLM) و قرار دادن گیرندگان صرفاً در `Bcc`.

### هوشمندی، همگام‌سازی و تجربهٔ کاربری
- **گزارش‌های ایمیلی صبحگاهی چندسطحی و رادار هوشمند:**
  - ارسال زمان‌بندی‌شدهٔ ۵ سطح گزارش HTML (مدیریت ارشد، مدیر شعبه، سرپرست، واحد VIP و مدیر بیزینس) با قالب بومی Outlook (`email_theme.py`، فونت `B Koodak`، ارسال `Bcc` و تلاش مجدد خودکار در خطاهای موقت شبکه).
  - رادار ناهنجاری و ریزش/پیشنهاد اقدام بعدی (`intelligence.py`)، زنگولهٔ رویدادهای مهم (`NotificationBell`) و دستیار آزمایشی هوش مصنوعی مبتنی بر **LangGraph** (`backend/app/agent/` پشت فلگ `ENABLE_EXPERIMENTAL_AGENT` با گارد SSRF و تنظیمات زنده در `AgentHealthSection.jsx`).
- **همگام‌سازی زنده، آپلود مستقیم اکسل و آرشیو:**
  - قفل تک‌رهبر (`data/scheduler.lock`) برای زمان‌بند `bi_scheduler` در محیط ۴ Worker، ضربان قلب (`SR_SYNC_HEARTBEAT_SECONDS`)، آشتی مجموع‌ها (Reconciliation) در هر هسته، اینجِست جریانی فایل‌های `sr_*.tsv` و آپلود مستقیم فایل‌های `.xlsx` با گارد XXE (`excel_uploads.py`).
  - آرشیو سال مالی بسته‌شده به فرمت فشردهٔ Parquet (`ZSTD`) در `data/archive/` که به صورت خودکار و بدون شمارش مضاعف (`WHERE NOT EXISTS`) در خواندن DuckDB ادغام می‌شود.
- **تور آموزشی ۳لایه، تیکت و PWA:**
  - موتور Spotlight اختصاصی (`frontend/src/tour/`) برای تمام ۲۹ منو متصل به مقالات `KnowledgeBasePage` و آمار پذیرش در پنل ادمین.
  - بازیابی خودکار چانک‌های قدیمی پس از استقرار (`lazyWithRetry.js` + `sw.js`)، کش آفلاین کاربرمحور در `sessionStorage` (`offlineCache.js`)، دیالوگ تأیید دسترس‌پذیر (`ConfirmDialog`) و نصب PWA.

---

## پشتهٔ فناوری و معماری تولید

| لایه | فناوری‌ها |
|---|---|
| **بک‌اند API** | Python `>= 3.11` (`uv`)، FastAPI، Uvicorn (`--workers 4`)، LangGraph / LangChain OpenAI (اختیاری) |
| **دیتابیس تحلیلی (OLAP)** | DuckDB (حالت `read_only=True` در API + خواندن خودکار آرشیو Parquet) |
| **دیتابیس عملیاتی و کش** | PostgreSQL 16 (`sr_auth`، `sr_club` با fallback محلی SQLite/DuckDB) + Redis 7 (کش L2 مشترک با `scope_signature`) |
| **بینایی ماشین و 2FA** | OpenCV Headless (`YuNet` + `SFace` ONNX)، NumPy، WebAuthn (`webauthn` / `@simplewebauthn/browser`) |
| **فرانت‌اند** | React 19، Vite 8، Tailwind CSS 4، Recharts 3، Lucide React، فونت `Vazirmatn` |
| **وب‌سرور و استقرار** | Nginx (محدودیت نرخ `sr_login`، `sr_analytics`، `sr_club` و `Permissions-Policy: camera=(self)`)، systemd، Polkit (`50-sr-restart.rules`) |
| **پروب‌های سلامت** | `/health/live` و `/health/ready` (بررسی زندهٔ DuckDB و `SELECT 1` روی دیتابیس احراز هویت) |

---

## مستندات فنی و ممیزی

- [NOTEBOOK_MEMORY.md](NOTEBOOK_MEMORY.md): حافظهٔ مرجع پروژه شامل مدل داده، قوانین طلایی، الگوهای کوئری، پروتکل استقرار و راهنمای عیب‌یابی.
- [EGM_TECHNICAL_DESIGN_SPEC.md](EGM_TECHNICAL_DESIGN_SPEC.md): سند مشخصات فنی کامل (مدل داده، روترهای API، امنیت، باشگاه مشتریان و معماری).
- [DESIGN.md](DESIGN.md): راهنمای زبان طراحی و توکن‌های رابط کاربری.
- [2026-11-24_DRIFT_REPORT.md](2026-11-24_DRIFT_REPORT.md): گزارش ممیزی انطباق معماری و رفع واگرایی‌ها.
- [docs/audit-sr/00-SR-ROADMAP.md](docs/audit-sr/00-SR-ROADMAP.md): نقشه راه ممیزی جامع EGM + Swarm (و گزارش زنده در [LIVE_360_AUDIT_REPORT.md](docs/audit-sr/LIVE_360_AUDIT_REPORT.md)).
- [docs/visitor-club.md](docs/visitor-club.md) و [docs/mobile-widget.md](docs/mobile-widget.md): مستندات تخصصی باشگاه ویزیتورها و ویجت موبایل.
- [.planning/STATE.md](.planning/STATE.md) و [.planning/ROADMAP.md](.planning/ROADMAP.md): وضعیت و نقشه راه فازهای توسعه.

---

## ساختار مخزن

```text
COPAGOSTAR/
├── .github/
│   ├── workflows/               # پایپ‌لاین‌های CI (backend, pg+redis, frontend, hygiene) و CodeQL
│   └── labeler.yml
├── backend/
│   ├── app/
│   │   ├── api.py               # برنامهٔ مرکزی FastAPI و اتصال ۳۱ روتر
│   │   ├── api_*.py             # روترهای ماژولار (analytics, customer_status, face, inactive, invoice, passkey, password_reset, profile, quantity, visitors)
│   │   ├── rbac.py              # کنترل دسترسی مبتنی بر نقش (Fail-Closed)، مایگریشن‌های SQLite/PostgreSQL
│   │   ├── admin.py             # مدیریت کاربران، نقش‌ها، نشست‌ها و تنظیمات
│   │   ├── auth.py / face_auth.py / passkey.py / password_reset.py / password_policy.py
│   │   ├── bi_sync_service.py / bi_scheduler.py / sql_source.py / ingest.py / excel_uploads.py
│   │   ├── inventory.py / inventory_sync.py
│   │   ├── target.py / target_chain.py / target_sales.py / target_drilldown.py
│   │   ├── club.py / club_store.py / club_egm*.py / club_ladder*.py
│   │   ├── intelligence.py / digest_report.py / digest_tiers*.py / email_theme.py / login_alerts.py / welcome_email.py
│   │   ├── business_managers.py / supervisor.py / vip.py / returns.py / notifications.py / tour.py
│   │   ├── network_security.py / query_helpers.py / sales_units.py / unit_quality.py / diagnostics.py / db.py
│   │   └── agent/               # سرویس آزمایشی دستیار هوشمند (LangGraph)
│   ├── tests/                   # مجموعه تست‌های Pytest و آزمون‌های یکپارچهٔ PG/Redis
│   ├── pyproject.toml
│   └── uv.lock
├── frontend/
│   ├── src/
│   │   ├── shell/               # AppShell، RailSidebar، MobileDock، MobileMenuSheet
│   │   ├── overview/            # کامپوننت‌های ماژولار نمای کلی
│   │   ├── club/                # چانک‌های تفکیک‌شدهٔ باشگاه مشتریان و ویزیتورها
│   │   ├── face/ & passkey/     # جریان‌های احراز هویت دوربین و Passkey
│   │   ├── target/ & returns/   # صفحات و دریل‌داون تارگت و نمودارهای مرجوعی
│   │   ├── admin/               # تب‌های مدیریت کاربران، دسترسی‌های زنجیره‌ای، اعلان ورود و ابزارهای 2FA
│   │   ├── tour/                # موتور Spotlight و تور آموزشی ۲۹ منو
│   │   ├── components/          # primitives مدرن، ConfirmDialog، BoardPackModal، LiveTelemetryDrawer
│   │   ├── lib/                 # lazyWithRetry، offlineCache، میانبرها و توابع کمکی
│   │   ├── styles/              # tokens.css و antigravity.css
│   │   └── *.jsx / *.test.jsx   # صفحات تحلیلی و تست‌های Vitest
│   ├── public/                  # manifest، آیکون‌ها و Service Worker (sw.js)
│   ├── package.json
│   └── package-lock.json
├── deploy/
│   ├── nginx/                   # تنظیمات HTTP/HTTPS، Rate Limit و الگوی IP Allowlist
│   ├── polkit/                  # 50-sr-restart.rules برای ری‌استارت امن سرویس‌ها بدون sudo
│   ├── sr-api.service
│   └── sr-sync.service
├── scripts/
│   ├── deploy.ps1               # اسکریپت رسمی استقرار روی پروداکشن
│   ├── deploy_release.py        # تعویض اتمی پوشه‌ها (renameat2) با Rollback خودکار
│   ├── backup_server.ps1        # پشتیبان‌گیری خودکار سرور (DuckDB، PG، Nginx، Polkit)
│   ├── transfer_backup.ps1      # بازیابی و انتقال نسخهٔ پشتیبان
│   ├── sync.py                  # اینجِست فایل‌های TSV به DuckDB
│   └── reconcile_sales.py       # تطبیق اعداد فروش با SQL Server مرجع
├── docs/                        # مستندات فنی، باشگاه و گزارش‌های ممیزی
├── .env.example                 # الگوی متغیرهای محیطی (بدون هیچ رمز واقعی)
└── install.sh                   # نصب و به‌روزرسانی اولیه روی اوبونتو ۲۴٫۰۴
```

---

## تنظیمات و متغیرهای محیطی

الگوی کامل متغیرها در [`.env.example`](.env.example) قرار دارد (در پروداکشن داخل `/etc/sr/*.env`؛ هرگز اطلاعات محرمانه را کامیت نکنید):

| گروه | متغیرهای کلیدی | کاربرد |
|---|---|---|
| **مسیر داده و تقویم** | `SR_DATA_DIR`, `SR_DB_PATH`, `SR_RAW_DIR`, `SR_HOLIDAYS` | مسیر دیتابیس DuckDB، فایل‌های خام TSV و تعطیلات غیرجمعهٔ جلالی |
| **احراز هویت و امنیت** | `SR_AUTH_USER`, `SR_AUTH_PASS_HASH`, `SR_AUTH_SECRET`, `SR_FACE_ENC_KEY`, `SR_COOKIE_SECURE`, `SR_AUDIT_RETENTION_DAYS` | کاربر `superadmin` محیطی، امضای نشست، رمزگذاری اختیاری بردار چهره (`Fernet`) و نگهداری لاگ (پیش‌فرض `180` روز) |
| **PostgreSQL و Redis** | `SR_AUTH_PG_DSN`, `SR_CLUB_PG_DSN`, `SR_PG_POOL_MAX`, `SR_REDIS_URL` | اتصال به دیتابیس‌های احراز هویت/باشگاه (`max_size=6`) و کش اشتراکی L2 |
| **لاگ و همگام‌سازی** | `SR_LOG_LEVEL`, `SR_SYNC_HEARTBEAT_SECONDS`, `SR_SYNC_STALE_TIMEOUT_SECONDS` | سطح لاگ (`INFO`)، ضربان قلب سینک (`30s`) و تایم‌اوت قفل کهنه (`1800s`) |
| **منبع BI کوپا (`kg`)** | `BI_DB_HOST`, `BI_DB_PORT`, `BI_DB_NAME`, `BI_DB_USER`, `BI_DB_PASSWORD`, `BI_DB_TRUST_CERT` | اتصال SQL Server هستهٔ مویرگی (در `bi_sync_service.py` پسوند `PASS` نیز پذیرفته می‌شود) |
| **منبع BI زنجیره‌ای (`ch`)** | `CHAIN_BI_DB_HOST`, `CHAIN_BI_DB_PORT`, `CHAIN_BI_DB_NAME`, `CHAIN_BI_DB_USER`, `CHAIN_BI_DB_PASSWORD`, `CHAIN_BI_DB_TRUST_CERT` | اتصال اختیاری SQL Server هستهٔ زنجیره‌ای (`/etc/sr/bi_chain.env`) |
| **دستیار هوشمند** | `ENABLE_EXPERIMENTAL_AGENT`, `AGENT_LLM_API_KEY`, `AGENT_LLM_BASE_URL`, `AGENT_LLM_MODEL`, `SR_ALLOW_LOCAL_LLM` | فعال‌سازی و پیکربندی ایجنت آزمایشی `/api/chat` (با گارد SSRF) |
| **ایمیل و اعلان‌ها** | `SR_EMAIL_TRANSPORT`, `SR_SMTP_HOST`, `SR_SMTP_PORT`, `SR_SMTP_USER`, `SR_SMTP_PASS`, `SR_SMTP_FROM` | ارسال ایمیل از طریق `smtp` یا `exchange_ews` (تنظیمات زمان اجرا از پنل ادمین) |

---

## نصب و راه‌اندازی روی سرور لینوکس (اوبونتو ۲۴٫۰۴)

```bash
git clone https://github.com/mohammadkharaji/COPAGOSTAR.git
cd COPAGOSTAR
sudo bash install.sh --data /path/to/sr.duckdb
```

اسکریپت `install.sh` نیازمندی‌های سیستمی، Node.js 22، `uv`، قانون Polkit (`deploy/polkit/50-sr-restart.rules`) و بیلد فرانت‌اند را تنظیم کرده و سرویس‌های `sr-api.service` و `sr-sync.service` را فعال می‌کند.

### دامنه، SSL و محدودیت نرخ Nginx
فایل‌های پیکربندی Nginx در `deploy/nginx/` قرار دارند:
- ریدایرکت خودکار پورت ۸۰ به ۴۴۳ با پشتیبانی از چالش ACME.
- محدودسازی نرخ مجزا برای مسیرهای حساس (`sr_login`، `sr_analytics` و `sr_club`).
- فعال‌سازی دسترسی دوربین هم‌مبدأ (`Permissions-Policy: camera=(self)`) برای احراز هویت چهره.
- الگوی اختیاری لیست مجاز IP در `deploy/nginx/sr-ip-allowlist.conf.example`.

---

## استقرار، پشتیبان‌گیری و نگهداری

### استقرار اتمی روی پروداکشن (`scripts/deploy.ps1`)
در محیط توسعهٔ ویندوز (PowerShell) با نام مستعار SSH `sr-prod` (یا متغیر `$SR_DEPLOY_HOST` روی پورت `2222`):

```powershell
powershell -ExecutionPolicy Bypass -File scripts/deploy.ps1
```

گزینه‌های پرکاربرد: `-DryRun` (بررسی پیش از انتقال)، `-BackendOnly`، `-FrontendOnly` و `-ExpectedFrontendHash <sha256>`.
اسکریپت `scripts/deploy_release.py` تنها فایل‌های تغییریافتهٔ بک‌اند و بیلد یکپارچهٔ فرانت‌اند را با بررسی SHA-256، قفل `/tmp/sr-deploy.lock` و تعویض اتمی (`renameat2(RENAME_EXCHANGE)`) منتشر می‌کند، هر دو سرویس `sr-api` و `sr-sync` را ری‌استارت کرده و سلامت `/health/ready` را تأیید می‌کند (و در صورت خطا به صورت خودکار Rollback انجام می‌دهد).

### بررسی وضعیت سرویس‌ها
```bash
systemctl status sr-api sr-sync --no-pager
curl -s http://127.0.0.1:8000/health/ready
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8000/api/overview
```
*خروجی `401` روی `/api/overview` نشان‌دهندهٔ فعال بودن صحیح لایهٔ احراز هویت است.*

### پشتیبان‌گیری و بازیابی
- پشتیبان‌گیری کامل (DuckDB، خروجی PostgreSQL، تنظیمات Nginx و Polkit با نگهداری ۷ آرشیو اخیر):
  ```powershell
  powershell -ExecutionPolicy Bypass -File scripts/backup_server.ps1
  ```
- بازیابی و انتقال پشتیبان (شامل بازیابی خودکار `sr_club` و `sr_auth`):
  ```powershell
  powershell -ExecutionPolicy Bypass -File scripts/transfer_backup.ps1
  ```

### عملیات دوره‌ای داده
- **آرشیو سال مالی بسته‌شده به Parquet فشرده (`ZSTD`):**
  ```bash
  cd backend
  uv run python -m app.ingest archive-year 1404
  ```
- **ورود کنترل‌شدهٔ واحدهای فروش (بازاعمال نگاشت `unit_multiplier`):**
  ```bash
  python scripts/sync.py --once --force
  ```
  *(پیش از اجرای اولیه روی دیتابیس قدیمی، پشتیبان بگیرید و پس از آن تعداد ردیف‌ها و جمع ریال/کارتن هر هسته را مقایسه کنید.)*

---

## اجرا، تست و CI برای توسعه‌دهندگان

> **نکتهٔ شل ویندوز:** در PowerShell از `;` به جای `&&` استفاده کنید.

### بک‌اند (Python `>= 3.11` و `uv`)
```bash
cd backend
uv sync --frozen
uv run uvicorn app.api:app --port 8000
```

اجرای آزمون‌های بک‌اند (`78` فایل تست):
```bash
uv run --frozen pytest -q tests
```

### فرانت‌اند (Node.js `22` و `npm`)
```bash
cd frontend
npm ci
npm run dev
```

اجرای آزمون‌های واحد و یکپارچگی فرانت‌اند (`44` فایل تست شامل پوشش کامل صفحات، `DesignSystemGuard` و `axe-core`):
```bash
npm test
```

بیلد فرانت‌اند برای تولید:
```bash
npm run build
```

### پایپ‌لاین CI/CD (`.github/workflows/ci.yml` و `codeql.yml`)
- **`backend`:** نصب وابستگی‌های قفل‌شده با `uv sync --frozen` و اجرای کل `pytest`.
- **`backend-pg-redis`:** تست یکپارچگی زنده با سرویس‌های `postgres:16` و `redis:7`.
- **`frontend`:** اجرای `npm ci`، `npm test` و `npm run build` روی Node 22.
- **`hygiene`:** بررسی خطاهای نحوی و نام‌های تعریف‌نشده با `ruff check --select E9,F63,F7,F82 backend/app` و ممانعت از کامیت شدن فایل‌های داده.
- **`codeql`:** اسکن امنیتی خودکار کد.

---

## قواعد امنیتی، محاسباتی و طراحی

1. **همگامی سه‌گانهٔ RBAC (`api.py` + `rbac.py` + دیتابیس نقش‌ها):** هر صفحهٔ جدید باید در `rbac.PAGES`، نگاشت `EXACT`/`PREFIX` و آرایهٔ `pages` نقش‌ها ثبت شود؛ مسیرهای ثبت‌نشده به صورت پیش‌فرض **Fail-Closed** هستند.
2. **محاسبات کارتن و کارایی DuckDB:** ضریب `unit_multiplier` در مرحلهٔ اینجِست/سینک روی `fact_sales.qty` اعمال می‌شود و گزارش‌ها مستقیماً `SUM(qty)` می‌خوانند. در `LEFT JOIN` روی `dim_product` شرط `ON` باید صرفاً تساوی خالص باشد تا DuckDB از Hash Join استفاده کند.
3. **عدم ورود داده و اسرار به گیت:** فایل‌های `*.duckdb`، `*.sqlite`، `*.xlsx`، `*.tsv` و اعتبارنامه‌ها/آدرس‌های داخلی سرور هرگز نباید کامیت شوند.
4. **کار مستقیم روی `main`:** بدون برنچ یا worktree جدا؛ استفاده از `git add .` / `git add -A` ممنوع است و پیش از پوش روی `origin main` دستور `git pull --rebase origin main` اجرا می‌شود.
5. **انطباق با سیستم طراحی RTL و دسترس‌پذیری:** چیدمان `lang="fa" dir="rtl"` با فونت `Vazirmatn` (نمودارها محلی `direction: ltr`)، کنتراست WCAG AA در هر دو تم روشن و تاریک، ممنوعیت `tracking-*` روی متون فارسی، ممنوعیت `backdrop-blur` روی کارت‌های محتوای مات و ممنوعیت `window.confirm()` (با استفاده از `ConfirmDialog`).
6. **گراف دانش و همگام‌سازی مستندات:** پس از هر تغییر کد، اجرای `graphify update .` و به‌روزرسانی `CLAUDE.md` و `GEMINI.md` الزامی است.
