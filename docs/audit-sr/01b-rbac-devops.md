# ممیزی امنیت RBAC و آمادگی استقرار — داشبورد SR (نبض فروش | کوپا گستر)

- تاریخ: 2026-12-02
- نوع: ممیزی فقط‌خواندنی؛ هیچ کدی ویرایش نشد، هیچ دستور git تغییردهنده یا اسکریپت deploy/publish اجرا نشد، اتصال ssh/scp به سرور برقرار نشد.
- نقش‌ها: `@RBAC_Security_Auditor` (بخش ۱) و `@DevOps_Deployment_Guard` (بخش ۲).

## روش کار

1. خواندن `CLAUDE.md` و `NOTEBOOK_MEMORY.md` (قانون ۱: هماهنگی سه‌گانه RBAC) و بخش‌های §5 و §9 از `EGM_TECHNICAL_DESIGN_SPEC.md`.
2. خواندن کامل `backend/app/rbac.py`، `auth.py`، `widget_tokens.py`، `tickets.py`، middleware در `api.py:61-101` و مسیرهای login/logout در `api.py:118-159`.
3. فهرست‌کردن تمام decoratorهای route در `club.py`، `club_egm.py`، `vip.py`، `supervisor.py`، `returns.py`، `knowledge_base.py`، `meetings.py`، `tickets.py`، `analytics_metrics.py`، `target.py`، `widget.py` و `admin.py` و تطبیق هر مسیر با `rbac.access_for()`.
4. ردیابی اعمال scope در هر handler (`scope_clause`، `customer_scope_clause`، `_vip_scope_clause`، `_dims`، `check_core`) و بررسی SQLهایی که با f-string ساخته می‌شوند (آیا مقدار کاربر بدون allow-list وارد SQL می‌شود یا نه).
5. خواندن `deploy/sr-api.service`، `deploy/sr-sync.service`، `deploy/nginx/*.conf` و `scripts/deploy.ps1` به‌صورت متن.
6. grep برای `skip`، `xfail`، `.only`، `TODO` و `FIXME` در `backend/tests` و `frontend/src`.

## چه چیزهایی بررسی نشد

- هیچ تستی اجرا نشد (نه backend و نه frontend). همه یافته‌ها از خواندن کد است، نه از اجرای مسیرها.
- بدنه‌ی کامل `admin.py` (CRUD نقش و کاربر)، `customer_status/*`، `_inactive_report` و `/api/potential-customers` در `api.py`، و پارامتر `by` در `target.build_report` خط‌به‌خط ردیابی نشد.
- خروجی `club_ladder_report.leaderboard()` در `GET /api/club/visitor/points` (برای حساب غیرادمین فقط `rows` فیلتر می‌شود؛ اینکه کلیدهای دیگر board داده‌ی سایر ویزیتورها را دارند یا نه بررسی نشد).
- `diagnostics.collect_diagnostics()` (اینکه گزارش لاگ متغیر محیطی یا secret نشان می‌دهد یا نه).
- پیکربندی واقعی روی سرور (`/etc/sr/*.env`، `limit_req_zone` در `conf.d`، نسخه‌ی Python سرور).
- ماژول `agent/` و `club_ladder*.py`.

---

## بخش ۱ — @RBAC_Security_Auditor

### [High] — هر نقشی که صفحه‌ی `vip_customers` دارد می‌تواند کل فهرست VIP را پاک و جایگزین کند

- مکان: `POST /api/vip/upload`، در `backend/app/vip.py:769-772` که به `upload_vip_excel` در `vip.py:775-791` می‌رسد و آن هم `_write_vip_roster` در `vip.py:91-113` را صدا می‌زند.
- شواهد: مسیر `/api/vip/upload` در `PREFIX` به صفحه‌ی `vip_customers` نگاشت شده است. handler هیچ بررسی `is_admin` ندارد، در حالی که `_write_vip_roster` اول `DELETE FROM dim_vip_customer` و بعد درج کامل را اجرا می‌کند. migration در `rbac.py:177-179` صفحه‌ی `vip_customers` را به همه‌ی نقش‌هایی می‌دهد که `overview` یا `customer` دارند. پس مدیر شعبه، سرپرست شعبه و هر بیننده‌ی overview می‌توانند فهرست VIP کل شرکت را عوض کنند. scope ردیفی VIP (`trade_supervisor` و `branch` در `_vip_scope_clause`) از همین جدول خوانده می‌شود، پس آپلودکننده می‌تواند دامنه‌ی دید سایر کاربران VIP را هم تغییر دهد.
- اصلاح: در handler مسیر `/api/vip/upload` بررسی `is_admin` (یا یک فهرست صریح نقش، مثلاً «مدیر VIP») اضافه شود. یک تست با کاربر غیرادمین که `vip_customers` دارد باید 403 بگیرد.
- فاز: 1

### [High] — migration در هر بار راه‌اندازی صفحه‌هایی را که ادمین گرفته است برمی‌گرداند

- مکان: `backend/app/rbac.py:163-195` (`_migrate`)
- شواهد: بلوک `try` بدون شرط نسخه اجرا می‌شود. `schema_migrations` فقط بعد از اجرا (`INSERT OR IGNORE ... version 1` در خط 210) ثبت می‌شود و قبل از اجرا خوانده نمی‌شود. `ensure_store` هم در هر process جدید یک بار اجرا می‌شود. نتیجه این است که اگر ادمین صفحه‌ی `vip_customers`، `supervisor`، `customer_status` یا `knowledge_base` را از نقشی که `overview` دارد بگیرد، بعد از restart بعدی `sr-api` آن صفحه دوباره اضافه می‌شود. برای «مدیرعامل»، «معاونت فروش»، «مدیر شعبه» و «سرپرست شعبه» هم همه‌ی صفحه‌ها در هر restart دوباره اضافه می‌شوند. اثر این با یافته‌ی قبلی جمع می‌شود: ادمین نمی‌تواند دسترسی آپلود VIP را به‌طور ماندگار از مدیر شعبه بگیرد.
- اصلاح: بلوک اعطای صفحه فقط وقتی اجرا شود که `schema_migrations` نسخه‌ی مربوط را نداشته باشد. برای هر اعطای آینده هم یک شماره‌ی نسخه‌ی جدید گذاشته شود.
- فاز: 1

### [High] — دانلود قالب VIP کل فهرست VIP را بدون scope برمی‌گرداند

- مکان: `GET /api/vip/template`، در `vip.py:763-766` که به `build_vip_template_xlsx` در `vip.py:134-150` می‌رسد.
- شواهد: `build_vip_template_xlsx(include_current=True)` روی `dim_vip_customer` کوئری `SELECT vip_tier, branch, customer_name, customer_code, trade_supervisor, sales_supervisor ... ORDER BY ...` را بدون `_vip_scope_clause` اجرا می‌کند. کاربری که scope شعبه یا محدودیت `trade_supervisors` دارد، نام و کد همه‌ی مشتریان VIP همه‌ی شعبه‌ها را در فایل xlsx می‌گیرد.
- اصلاح: در مسیر غیرادمین، `include_current=False` گذاشته شود، یا فهرست با `_vip_scope_clause("v")` فیلتر شود.
- فاز: 1

### [Medium] — scope نوع office برای هدف و `dim_customer` به کل شعبه گسترش پیدا می‌کند

- مکان: `backend/app/target.py:44-53` (`_target_scope_clause`) و `backend/app/rbac.py:553-571` (`customer_scope_clause`)
- شواهد: برای `scope_mode == "office"`، هر دو تابع فقط شعبه‌ی جفت `branch|office` را نگه می‌دارند و فیلتر را `branch IN (...)` می‌سازند. این برخلاف قاعده‌ی خود `rbac.py:530-531` است («access is never widened by missing data»). در نتیجه مدیر دفتر «غرب تهران» هدف‌ها و ابعاد مشتری همه‌ی دفترهای شعبه‌ی تهران را می‌بیند. ردیف‌های `fact_sales` (`scope_clause`) درست با `account_class` محدود می‌شوند. این گسترش در docstringها ذکر شده، اما با invariant اعلام‌شده جور نیست.
- اصلاح: یا ستون office به `fact_target` و `dim_customer` اضافه شود، یا برای office، همانند `_vip_scope_clause`، fail-closed (`1=0`) شود. تصمیم این باید با مالک محصول گرفته شود.
- فاز: 1

### [Low] — پروفایل سرپرست ترید فروش را با scope شعبه‌ی `fact_sales` محدود نمی‌کند و فیلترهای داشبورد را نادیده می‌گیرد

- مکان: `GET /api/supervisor/vip/{name}`، در `backend/app/supervisor.py:130-138`
- شواهد: در شاخه‌ی `kind == "vip"` مقدارها `scope, sargs = "", []` و `dim, dargs = "", []` گذاشته می‌شوند. اعضا با `v_sql` (شعبه‌ی فهرست VIP) محدود می‌شوند، ولی فروش آن اعضا در هر شعبه‌ای از `fact_sales` جمع می‌شود. نشت فقط زمانی رخ می‌دهد که یک مشتری VIP در شعبه‌ای غیر از شعبه‌ی فهرست خود فروش داشته باشد، پس اثر آن محدود است. فیلترهای `_dims` هم در این شاخه اعمال نمی‌شوند.
- اصلاح: `rbac.scope_clause()` و `_dims(request)` در شاخه‌ی vip هم به `base` اضافه شوند.
- فاز: 1

### [Low] — پیام خطای خام exception در پاسخ آپلود VIP

- مکان: `backend/app/vip.py:787-788`
- شواهد: `raise HTTPException(400, f"خطا در خواندن فایل اکسل: {exc}")` برای هر `Exception`. این پیام می‌تواند مسیر فایل DuckDB یا جزئیات lock را به کاربر نشان دهد.
- اصلاح: پیام عمومی به کاربر برگردانده شود و exception با `logging` ثبت شود.
- فاز: 1

### [Low] — باطل‌کردن توکن ویجت با پیشوند digest و `LIKE`

- مکان: `POST /api/admin/widget-tokens/{token_id}/revoke`، در `admin.py:509-518` و `widget_tokens.py:83-94`
- شواهد: حداقل طول پیشوند ۸ کاراکتر است و `fetchone()` اولین ردیف منطبق را حذف می‌کند. اگر دو digest پیشوند یکسان داشته باشند، ممکن است توکن اشتباه حذف شود. فهرست ادمین پیشوند ۱۲ کاراکتری نشان می‌دهد. فقط `%` حذف می‌شود و `_` همچنان wildcard است، اما digestها hex هستند. فقط ادمین به این مسیر دسترسی دارد و ویجت فعلاً خاموش است (`WIDGET_ENABLED = False` در `widget.py:24`).
- اصلاح: اگر بیش از یک ردیف منطبق شد، 409 برگردانده شود، یا حداقل طول پیشوند ۱۲ شود.
- فاز: 1

### [Low] — `redeem` در EGM بدون تراکنش صریح است

- مکان: `POST /api/club/{b2b|visitor}/egm/redeem`، در `club_egm.py:183-221`
- شواهد: سه دستور جدا (ledger، redemptions، کاهش stock) زیر `club_store.write_lock` اجرا می‌شوند، ولی `BEGIN/COMMIT` ندارند. اگر دستور دوم یا سوم شکست بخورد، سکه کم می‌شود ولی stock تغییر نمی‌کند. شناسه‌ها هم با `MAX(id)+1` ساخته می‌شوند. lock مسابقه‌ی درون یک process را می‌گیرد.
- اصلاح: سه دستور در یک تراکنش DuckDB پیچیده شوند.
- فاز: 1

### [Info] — دوره‌ی نگهداری audit log فقط ۱۴ روز است

- مکان: `rbac.py:226-227` و `rbac.py:272-274`
- شواهد: با هر درج audit، ردیف‌های قدیمی‌تر از ۱۴ روز حذف می‌شوند. ورود ناموفق، تغییر نقش و باطل‌کردن نشست بعد از دو هفته قابل پیگیری نیستند.
- اصلاح: نیازمند تصمیم مالک محصول است (مثلاً ۹۰ روز برای `login.failed` و `role.*`).
- فاز: 1

### تطبیق سه‌گانه: route ↔ `PAGES` ↔ `EXACT/PREFIX`

| Router | مسیرها | نتیجه‌ی `access_for` | بررسی نقش/مالکیت در handler |
|---|---|---|---|
| `target.py` | `GET /api/target` | `target` (تطابق دقیق با کلید PREFIX) | `check_core` و `_target_scope_clause` |
| `returns.py` | `GET /summary`، `GET /list` | `returns` | `scope_clause` در `_filters`، `summary` و `_profile` |
| `meetings.py` | `GET /api/meetings/report` | `meeting_report` | `_dims`، که شامل `scope_clause` است، به‌علاوه‌ی `scope_clause` |
| `analytics_metrics.py` | `customer-metrics`، `product-metrics` | `customer_metrics/overview` و `product/overview` | `_dims`، که شامل scope است، و `customer_scope_clause` |
| `tickets.py` | `GET/POST ""`، `GET /{id}`، `POST /{id}/messages`، `POST /{id}/status` | `tickets` (در EXACT و PREFIX) | `_check_owner` با پاسخ 404 برای غیرمالک؛ `status` فقط ادمین |
| `knowledge_base.py` | `GET ""`، `GET /{id}`، `POST`، `PUT`، `DELETE` | `knowledge_base` | نوشتن فقط با `_is_admin` |
| `vip.py` router | `filters`، `summary`، `customers`، `template`، `upload` | `vip_customers` | سه مسیر اول با `_vip_scope_clause`. **`template` و `upload` بدون scope و بدون بررسی ادمین** (یافته‌های بالا) |
| `vip.py` admin_router | `/api/admin/vip/template`، `/upload` | `admin` | تست `test_vip.py:100-101` |
| `supervisor.py` | `/list` (EXACT)، `/vip-list` (EXACT)، `/{kind}/{name}` | `supervisor`؛ `vip_customers`؛ برای `/vip/...` مقدار `vip_customers` و برای `/sales/...` مقدار `supervisor` | `scope_clause` یا `_vip_scope_clause` |
| `club.py` | `/{b2b,visitor}/plans` (GET/POST/DELETE)، `/points`، `/visitor/scorecard`، `/me`، `/visitor/team`، `PUT /link` | `club_b2b` یا `club_visitor`؛ `/me` برای هر دو؛ `/link` در هیچ‌کدام نیست و admin-only است | ساخت و حذف طرح با `is_admin`. `points`، `scorecard`، `me` و `team` به کد لینک‌شده‌ی خود حساب محدودند |
| `club_egm.py` | `/api/club/{b2b,visitor}/egm/*`، `/api/admin/club/visitor/*` | `club_b2b` یا `club_visitor`؛ `admin` | `_resolve_member_code` جلوی IDOR را می‌گیرد؛ همه‌ی نوشتن‌ها با `is_admin` |
| `widget.py` | `POST/DELETE /api/mobile/widget-token`، `GET /widget-pulse` | `SHELL` | `WIDGET_ENABLED=False`، پس 503؛ `_may_use_widget` |
| `admin.py` | همه‌ی مسیرهای `/api/admin/*` به‌جز `/me/password` | `admin` | `/me/password` در `SHELL` است و فقط حساب خود را تغییر می‌دهد، با تأیید رمز فعلی |

نتیجه: route بدون نگاشت که برای کاربر غیرادمین 403 بدهد، یا صفحه‌ای در `PAGES` بدون مسیر، پیدا نشد. ورودی `("/api/club/visitor/team", ...)` در `rbac.py:610` اضافی است، چون پیشوند `/api/club/visitor` قبل از آن تطبیق می‌خورد. بی‌خطر است. یک ناسازگاری کارکردی هست: `frontend/src/VipCustomersPage.jsx:197` و `:285` به `/api/admin/vip/template` لینک می‌دهند، پس نقش‌های VIP غیرادمین 403 می‌گیرند، در حالی که مسیر غیرادمین `/api/vip/template` وجود دارد.

### IDOR — موارد بررسی‌شده

- `GET /api/customer/{code}` و `GET /api/visitor/{code}` (`api.py:997`، `api.py:732`): `scope_clause` روی همه‌ی کوئری‌ها اعمال می‌شود. کد خارج از scope پاسخ 404 «مشتری یافت نشد» می‌گیرد. درست است.
- `GET /api/club/visitor/scorecard?code=` (`club.py:468-472`): غیرادمین فقط وقتی `_link_for(user) == ("visitor", code)` باشد پاسخ می‌گیرد. درست است.
- `GET /api/club/*/egm/profile?code=` (`club_egm.py:30-40`): کد دیگری غیر از کد لینک‌شده 403 می‌گیرد. حساب بدون لینک هم 403 می‌گیرد. درست است.
- `GET /api/tickets/{id}`: برای غیرمالک 404 برمی‌گردد و وجود تیکت لو نمی‌رود. درست است.
- مشتری B2B: هیچ مسیر داده‌ی فروشی پیدا نشد که برای حساب لینک‌شده‌ی B2B کد را از کاربر بگیرد. `/api/club/me` کد را از لینک حساب می‌خواند.

### SQL ساخته‌شده با رشته

هر f-string که بررسی شد فقط نام ستون از allow-list وارد SQL می‌کند و مقدارها bind می‌شوند. این موارد بررسی شد: `DIMS` در `_dims`، `BREAKDOWN_BY`، `group_by` (با `pattern` در `vip.py:317`)، `sort` (با `pattern` و `order_map` در `vip.py:618` و `vip.py:663`)، `col` از تاپل ثابت در `admin.py` (audit)، و نام ستون‌های ثابت در `_migrate`. `LIKE` در `knowledge_base.py:264-267` parameterized است. تزریق SQL پیدا نشد. پارامتر `by` در `target.py` ردیابی نشد.

### توکن و نشست

- کوکی `sr_session` با `httponly`، `samesite=strict` و `secure` (پیش‌فرض روشن) تنظیم می‌شود (`api.py:138-141`). عمر نشست ۱۲ ساعت است و امضا HMAC-SHA256 با `compare_digest` انجام می‌شود (`auth.py:103-117`).
- اگر secret یا hash تنظیم نشده باشد، ورود ممکن نیست (`auth.configured`). `touch_session` در خطای store مقدار False برمی‌گرداند، یعنی fail-closed است.
- باطل‌شدن: تغییر رمز خود کاربر، غیرفعال‌سازی و `revoke_sessions` مقدار `token_version` را بالا می‌برند. `principal_for` نسخه و `is_active` را در هر درخواست، از جمله برای توکن ویجت، دوباره چک می‌کند.
- توکن ویجت فقط به‌صورت SHA-256 ذخیره می‌شود، TTL آن ۹۰ روز است و فقط با `GET /api/mobile/widget-pulse` پذیرفته می‌شود (`api.py:70-77`). برای هر مسیر دیگری هدر `Authorization` پاسخ 403 می‌گیرد.
- secret در کد پیدا نشد. grep برای `password|secret|api_key|token = "..."` در `backend/app` نتیجه‌ای نداشت.

---

## بخش ۲ — @DevOps_Deployment_Guard

### [Medium] — `deploy.ps1` فایل‌های حذف‌شده را روی سرور پاک نمی‌کند و `__pycache__` محلی را هم آپلود می‌کند

- مکان: `scripts/deploy.ps1:111-117`
- شواهد: دستور `scp -r "$BackendSrc/." ".../opt/sr/backend/app/"` فقط فایل‌ها را بازنویسی یا اضافه می‌کند. ماژولی که در git حذف یا تغییرنام شده روی سرور باقی می‌ماند و همچنان import می‌شود. `backend/app` محلی شامل `__pycache__/*.cpython-314*.pyc` است و همان‌ها هم آپلود می‌شوند. این با «فایل مشترک را بازنویسی می‌کند؟» در بریف هم مرتبط است: کل پوشه‌ی `app/` سرور با کپی محلی بازنویسی می‌شود، نه با commit مشخص.
- اصلاح: روی سرور از `git fetch && git checkout <sha>` استفاده شود، یا آپلود در یک پوشه‌ی موقت انجام و بعد جابه‌جا شود (`rsync --delete --exclude __pycache__`).
- فاز: 1

### [Medium] — deploy وابستگی‌ها را نصب نمی‌کند، `scripts/` را آپلود نمی‌کند و `sr-sync` را restart نمی‌کند

- مکان: `scripts/deploy.ps1:107-136`
- شواهد: فقط `backend/app` و `frontend/dist` کپی می‌شوند و فقط `sr-api` restart می‌شود. تغییر در `pyproject.toml` یا `uv.lock` به venv سرور نمی‌رسد و `sr-api` با `ImportError` بالا نمی‌آید. `scripts/sync.py` که `sr-sync.service` آن را اجرا می‌کند هرگز به‌روز نمی‌شود، و تغییر در `deploy/*.service` یا nginx هم اعمال نمی‌شود.
- اصلاح: مرحله‌ی `uv sync --frozen` روی سرور، کپی `scripts/`، و `systemctl restart sr-sync` در صورت تغییر اضافه شود.
- فاز: 1

### [Medium] — گارد branch جلوی deploy کامیت‌های push‌نشده را نمی‌گیرد

- مکان: `scripts/deploy.ps1:55-68`
- شواهد: فقط عقب‌بودن (`HEAD..origin/main`) بررسی می‌شود، نه جلوتر بودن (`origin/main..HEAD`). یک agent می‌تواند روی `main` محلی commit کند و بدون push، deploy کند. در آن حالت سرور کدی را اجرا می‌کند که روی origin نیست و agent بعدی با deploy خود آن را بی‌صدا پاک می‌کند. این دقیقاً همان خطر «بازنویسی کار agent دیگر» در CLAUDE.md است. `-SkipFetch` هم کل این گارد را خاموش می‌کند. قفلی برای جلوگیری از دو deploy هم‌زمان وجود ندارد، و گارد عقب‌بودن فقط یک بار، قبل از تست‌ها (که چند دقیقه طول می‌کشند)، اجرا می‌شود.
- اصلاح: اگر `git rev-list --count origin/main..HEAD` بزرگ‌تر از صفر بود deploy مسدود شود. sha مستقر شده روی سرور ثبت شود (مثلاً `/opt/sr/DEPLOYED_SHA`). گارد عقب‌بودن درست قبل از scp تکرار شود.
- فاز: 1

### [Medium] — nginx مقدار `client_max_body_size` ندارد، پس آپلود VIP بزرگ‌تر از ۱ مگابایت با 413 رد می‌شود

- مکان: `deploy/nginx/copadash.amadehlaziz.com-ssl.conf` (بلوک `location /api/`)
- شواهد: grep برای `client_max_body_size` در `deploy/` و `scripts/` نتیجه‌ای نداشت. پیش‌فرض nginx یک مگابایت است، در حالی که `vip.py:781` تا ۲۵ مگابایت را می‌پذیرد. اینکه `nginx.conf` اصلی سرور مقدار دیگری دارد یا نه بررسی نشد.
- اصلاح: `location = /api/vip/upload` و `location = /api/admin/vip/upload` با `client_max_body_size 25m;` تعریف شوند.
- فاز: 1

### [Medium] — zoneهای rate limit در مخزن تعریف نشده‌اند

- مکان: `deploy/nginx/copadash.amadehlaziz.com-ssl.conf:23-26` و `:37`
- شواهد: `limit_req zone=sr_login` و `zone=sr_analytics` استفاده شده‌اند، اما `limit_req_zone` فقط در یک توضیح آمده و هیچ فایلی در `deploy/` آن را تعریف نمی‌کند. روی سروری تازه، `nginx -t` شکست می‌خورد. وجود فایل `conf.d` روی سرور فعلی بررسی نشد.
- اصلاح: فایل `deploy/nginx/sr-ratelimit.conf` با دو `limit_req_zone` به مخزن اضافه شود.
- فاز: 1

### [Low] — سرویس‌های systemd sandboxing ندارند

- مکان: `deploy/sr-api.service` و `deploy/sr-sync.service`
- شواهد: هر دو با `User=sr` اجرا می‌شوند که خوب است. اما `NoNewPrivileges`، `ProtectSystem=strict`، `ReadWritePaths=/opt/sr/data`، `PrivateTmp` و `ProtectHome` وجود ندارند. `sr-api` روی `127.0.0.1` گوش می‌دهد و `--forwarded-allow-ips=127.0.0.1` دارد که درست است.
- اصلاح: آن گزینه‌ها اضافه شوند و قبل از استقرار روی staging آزمایش شوند (DuckDB و SQLite در `data/` می‌نویسند).
- فاز: 1

### [Low] — بعد از deploy فقط `systemctl is-active` بررسی می‌شود و rollback وجود ندارد

- مکان: `scripts/deploy.ps1:131-136`
- شواهد: سرویس ممکن است active باشد ولی پاسخ 500 بدهد یا migration آن شکست خورده باشد (`_migrate` خطا را raise می‌کند). نسخه‌ی قبلی نگه داشته نمی‌شود.
- اصلاح: بعد از restart، `curl -fsS http://127.0.0.1:8000/api/health` اجرا شود. پوشه‌ی قبلی `app/` هم قبل از آپلود کپی شود.
- فاز: 1

### [Low] — deploy با کاربر `root` روی SSH انجام می‌شود

- مکان: `scripts/deploy.ps1:27`
- شواهد: `$Server = "root@178.252.136.184"`. کلید `~/.ssh/sr_deploy` دسترسی root کامل می‌دهد.
- اصلاح: یک کاربر deploy با `sudo` محدود به `systemctl restart sr-api sr-sync` ساخته شود.
- فاز: 1

### [Info] — تست‌های skip‌شده

- `backend/tests/test_convert_returns.py:190,209,236,256,279,304,354`: هفت تست `skipif(os.name != "nt")` دارند، چون به PowerShell یا cmd ویندوز نیاز دارند. روی ماشین توسعه‌ی ویندوز اجرا می‌شوند، ولی در CI لینوکسی (اگر روزی اضافه شود) پوشش تبدیل returns از دست می‌رود.
- در `backend/tests` هیچ `xfail`، `pytest.skip()` یا `TODO` پیدا نشد. در `frontend/src` هیچ `.only`، `.skip`، `.todo`، `xit` یا `TODO` پیدا نشد.
- هیچ تستی برای این موارد پیدا نشد: `POST /api/vip/upload` با کاربر غیرادمین، و پایداری حذف صفحه بعد از restart (`_migrate`).

### آمادگی برای deploy امن

- گاردهای فعلی (`main`، working tree تمیز، عقب‌نبودن، اجرای pytest و build) نسبت به `scp` خام پیشرفت واقعی هستند و `-DryRun` امکان آزمایش بی‌خطر را می‌دهد.
- قبل از deploy بعدی پیشنهاد می‌شود: (۱) یافته‌ی High آپلود VIP بسته شود، (۲) گارد «جلوتر از origin» اضافه شود، (۳) `uv sync` و health check اضافه شوند.
- وضعیت فعلی working tree محلی: `?? docs/audit-sr/` (همین گزارش). تا commit یا حذف نشود، گارد تمیز بودن `deploy.ps1` deploy را مسدود می‌کند.

---

## Verified OK

- middleware در `api.py:61-101`: هر مسیر `/api/*` به‌جز `/api/auth/login` principal لازم دارد. هر چیزی که ثبت نشده admin-only است (`rbac.py:614-627`).
- `PAGES` با ۲۷ کلید در برابر مسیرهای ۱۲ router بررسی شد و route یتیم یا صفحه‌ی بی‌مسیر پیدا نشد (جدول بخش ۱).
- `ADMIN_ONLY_PAGES` (`health`، `chat`) برای نقش غیرادمین حذف می‌شوند (`rbac.py:328`). `/api/chat` هم `is_admin` و flag `ENABLE_EXPERIMENTAL_AGENT` را جدا چک می‌کند (`api.py:2088-2095`).
- `scope_clause` برای scope ناشناخته یا خالی `1=0` برمی‌گرداند. `_dims` همیشه scope را اضافه می‌کند (`query_helpers.py:103`).
- ورود: scrypt (N=2^15)، hash ساختگی برای جلوگیری از timing attack، محدودیت تلاش بر اساس IP و IP+نام کاربری که در SQLite ماندگار است، یک دستگاه برای هر کاربر، و پاک‌سازی کاراکترهای کنترلی از نام کاربری در audit.
- توکن ویجت: hash در حالت ذخیره، TTL، اعتبارسنجی دوباره‌ی principal در هر درخواست، فقط-خواندنی بودن روی یک مسیر، و خاموش بودن کامل (`WIDGET_ENABLED=False`).
- مسیرهای ادمین club، EGM، KB و tickets همگی `is_admin` را چک می‌کنند.
- nginx: پورت 80 فقط redirect یا ACME است. HSTS، CSP بدون `unsafe-inline` برای script، `X-Frame-Options DENY` و `frame-ancestors 'none'` تنظیم شده‌اند. `docs_url`، `redoc_url` و `openapi_url` در FastAPI غیرفعال‌اند (`api.py:47`).
- IP کلاینت برای محدودیت ورود از `request.client.host` خوانده می‌شود، با `--proxy-headers` و فقط 127.0.0.1 به‌عنوان proxy مورد اعتماد. nginx آدرس واقعی را به انتهای `X-Forwarded-For` اضافه می‌کند. انتظار می‌رود uvicorn 0.54.0 (از `uv.lock`) آدرس سمت راست را بگیرد، اما این با اجرا آزموده نشد.

## اختلاف Spec با کد

- `EGM_TECHNICAL_DESIGN_SPEC.md` §4.12 به `club_scorecard_v4_api.py` اشاره می‌کند، ولی این فایل در `backend/app` وجود ندارد.
- §5.2.2 می‌گوید «26 pages». `rbac.PAGES` در کد ۲۷ کلید دارد (`knowledge_base` و `supervisor` هم اضافه شده‌اند).
- §5.2.2 مثال `PREFIX: /api/admin/ → admin page` را می‌آورد. در کد `/api/admin` در `PREFIX` نیست و مستقیماً در `access_for` (`rbac.py:618`) admin می‌شود. صفحه‌ای به نام `admin` هم وجود ندارد.
- §5.2.1 حالت `supervisor` را «visitors under supervision» توصیف می‌کند. کد روی ستون `supervisor` فیلتر می‌کند (`rbac.py:540-543`). در VIP همین حالت روی `sales_supervisor` فیلتر می‌کند و برای `office` مقدار `1=0` برمی‌گرداند (`vip.py:194-200`).
- §9.3 می‌گوید «No rate limiting on API». کانفیگ nginx مخزن `limit_req` دارد، ولی zoneها تعریف نشده‌اند (بخش ۲).
- `NOTEBOOK_MEMORY.md` قانون ۱، بند ۲، می‌گوید صفحه‌ی جدید باید با اسکریپت یا SQL به `roles.pages` اضافه شود. در کد `_migrate` چند صفحه را خودکار و در هر راه‌اندازی دوباره اضافه می‌کند (یافته‌ی High بخش ۱).
- docstring تابع `widget_tokens.revoke_digest` می‌گوید قفل «not reentrant» است. `rbac.write_lock` یک `threading.RLock` است (`rbac.py:127`).
- `VipCustomersPage.jsx` قالب را از مسیر admin لینک می‌دهد، در حالی که مسیر غیرادمین `/api/vip/template` برای همین ساخته شده است.

## شمارش یافته‌ها

| نقش | High | Medium | Low | Info | جمع |
|---|---|---|---|---|---|
| @RBAC_Security_Auditor | 3 | 1 | 4 | 1 | 9 |
| @DevOps_Deployment_Guard | 0 | 5 | 3 | 1 | 9 |
