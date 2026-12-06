# معماری هدف نقش‌محور (Role-Based Architecture) و دسترسی‌های نسخه آینده (`2be0213+`)

**مبنای طراحی:** حل کامل شکاف‌های تاییدشده در `admin.py:310-323`، `rbac.py`، `App.jsx:57-67, 384-386`، `ExecutiveDashboard.jsx:84-117` و هماهنگ‌سازی با **معماری ۷ فضای کاری هدف (`02-dashboard-bi-architecture.md`)**.

---

## بخش ۱: اصول حاکمیتی جدید (Governance Principles)

1. **جداسازی کامل «مدیر باشگاه» (`club_admin`) از «ادمین فنی سیستم» (`is_admin`):**
   - *وضعیت فعلی:* تنظیم قوانین، مأموریت‌ها، جوایز و تایید پاداش باشگاه نیازمند `is_admin=1` است (`club.py:236`, `club_egm.py:285`).
   - *طراحی هدف:* تعریف قابلیت/نقش غیرسیستمی **`club_admin`** (مدیریت باشگاه‌ها بدون دسترسی به کاربران، RBAC، لاگ ممیزی، سلامت سرور و چت فنی).
2. **تفکیک نمای «نظارت مدیریتی باشگاه» از نمای «عضو شخصی باشگاه» (`App.jsx:384-386`):**
   - هر مدیر ارشد یا مدیر شعبه/سرپرست مجاز که به `club_b2b` یا `club_visitor` وارد می‌شود و عضو متصل (`member_link`) ندارد، نباید به اندپوینت شخصی `/api/club/me` هدایت شده و ۴۰۳/۴۰۴ بگیرد؛ بلکه مستقیماً به نمای **گزارش مدیریتی / تیمی باشگاه** داخل اسکوپ خود هدایت می‌شود.
3. **اصل حداقل دسترسی و اسکوپ سخت‌گیرانه (`Least Privilege & Row-Level Guard`):**
   - بازکردن `inactive` برای ویزیتورها مشروط به **فیلتر اجباری `visitor_code`** در `api_inactive.py` (مبتنی بر `fact_sales.visitor_code`) و حذف ستون‌های حساس PII است.
   - بازکردن `customer` (`#customer/{code}`) برای تیم VIP مشروط به تطابق با محدوده `trade_supervisors` همان کاربر است (نه کل ۸۴,۷۸۰ مشتری `dim_customer`).
4. **پشتیبانی از چند شعبه و چند سرپرست واقعی:** حذف باگ خواندن تک‌عنصری `p.supervisors[0]` / `p.branches[0]` در `club.py:598-601` و تبدیل به `IN (...)`.

---

## بخش ۲: ماتریس جامع نقش‌ها (۱۱ نقش هدف در `rbac` و `accounts.sqlite`)

| کد نقش / عنوان فارسی | هسته و اسکوپ پیش‌فرض (`scope_mode`) | صفحه فرود (`Default Landing`) | فضاهای کاری و صفحات مجاز | نوار دسترسی پایین موبایل (`Mobile Dock 360px`) | رفع خطای فعلی |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **۱. ادمین سامانه (`admin`)** | `all` (`kg`, `ch`), `is_admin=1` | `overview` | تمامی ۷ فضای کاری + `health` + `admin` (+ `chat` فقط وقتی `agent_enabled=true`) | `نمای کلی` · `تارگت` · `شعب` · `سلامت` · `منوها` | افزودن نسخه ۳ مهاجرت RBAC برای `meeting_report`؛ پنهان‌سازی `chat` وقتی پرچم خاموش است؛ افزودن UI اتصال عضویت `/api/club/link` |
| **۲. مالک هلدینگ (`holding_owner`)** *(جدید)* | `all` (`kg`, `ch`), `is_admin=0` | `overview` (حالت هلدینگ) | `overview`, `growth`, `monthly`, `target`, `meeting_report`, `pareto`, `branch`, `product`, `vip_customers`, `club_b2b` (خواندنی), `club_visitor` (خواندنی), `knowledge_base`, `tickets` | `هلدینگ` · `گزارش جلسات` · `تارگت` · `VIP` · `منوها` | خلق نقش مفقود؛ رفع غلط تایپی `کوپا گستر + چیتا`؛ برچسب صریح برای تارگت `ch` |
| **۳. مدیرعامل (`ceo`)** | `all` (`kg`, `ch`), `is_admin=0` | `overview` | `_FULL_REPORT_PAGES` + نمای مدیریتی خواندنی `club_b2b` و `club_visitor` | `نمای کلی` · `گزارش جلسات` · `تارگت` · `VIP` · `منوها` | رفع تله ۴۰۴/۴۰۳ در `App.jsx:384-386` هنگام بازدید از باشگاه‌ها |
| **۴. معاونت فروش ایران (`iran_sales_director`)** | `all` (`kg`, `ch`), `is_admin=0` | `overview` | `_FULL_REPORT_PAGES` + نمای مدیریتی خواندنی `club_b2b` و `club_visitor` | `نمای کلی` · `تارگت` · `شعب` · `VIP` · `منوها` | رفع تله ۴۰۴/۴۰۳ باشگاه‌ها + اتصال لینک هشدارها به موجودیت‌ها |
| **۵. مدیر بازاریابی و وفاداری (`marketing_director`)** *(جدید)* | `all` (`kg`, `ch`), `is_admin=0`, `club_admin=1` | `product` یا `club_b2b` | `overview`, `product`, `quantity`, `pareto`, `customer_status`, `customer_metrics`, `vip_customers`, `inactive`, `potential`, `invoice`, **`club_b2b` (مدیریت)**, **`club_visitor` (مدیریت)**, `knowledge_base`, `tickets` | `کالا و سبد` · `مشتریان` · `باشگاه B2B` · `باشگاه ویزیتور` · `منوها` | حذف نیاز خطرناک به `is_admin=1` برای اداره طرح‌ها، مأموریت‌ها و جوایز باشگاه |
| **۶. مدیر فروش شرکت/کانال (`sales_director`)** *(جدید)* | `all` (محدود به هسته `["kg"]` یا `["ch"]`), `is_admin=0` | `overview` | `_FULL_REPORT_PAGES` + `club_b2b`/`club_visitor` (خواندنی در هسته خودش) | `نمای کلی` · `تارگت` · `شعب` · `ویزیتورها` · `منوها` | تفکیک مدیر فروش یک هسته (مثل زنجیره‌ای `ch`) از معاون کل ایران |
| **۷. مدیر شعبه / دفتر (`branch_manager`)** | `branch` یا `office`, `is_admin=0` | `overview` (فیلترشده به شعبه) | `_SCOPED_PAGES` + **`club_visitor` (اسکوپ شعبه)** | `نبض شعبه` · `تارگت` · `سرپرستان` · `باشگاه تیم` · `منوها` | افزودن `club_visitor` به `_SCOPED_PAGES` + رفع باگ رنگ `BranchRegion` + پشتیبانی چندشعبه‌ای |
| **۸. سرپرست فروش (`sales_supervisor`)** | `supervisor`, `is_admin=0` | `supervisor` | `_SCOPED_PAGES` + **`club_visitor` (تیم سرپرست)** + `customer_status` (با فیلتر واقع‌گرایانه) | `تیم من` · `تارگت` · `راکدها` · `باشگاه تیم` · `منوها` | رفع باگ `AND 1=0` در `customer_status` (`rbac.py:568-581`) + افزودن `club_visitor` |
| **۹. تیم مشتریان VIP (`vip_director` / `vip_supervisor` / `vip_assistant`)** | `all` (فیلتر `trade_supervisors`), `is_admin=0` | `vip_customers` | `vip_customers`, **`customer` (محدود به مشتریان VIP مجاز)**, `supervisor` (حالت VIP), `returns` (فقط مشتریان VIP یا محدود), `knowledge_base`, `tickets` | `مشتریان VIP` · `سرپرستان تجاری` · `پشتیبانی` · `منوها` | رفع خطای ۴۰۳ هنگام کلیک روی `openCustomer` در صفحه VIP با کنترل اسکوپ `trade_supervisors` |
| **۱۰. ویزیتور میدانی (`sales_power_club`)** | `visitor` *(جدید، مبتنی بر `member_link` و `fact_sales.visitor_code`)*, `is_admin=0` | `club_visitor` | `club_visitor` (کارنامه شخصی), **`inactive` (اسکوپ اجباری به `visitor_code` خود)**, **`potential` (اسکوپ اجباری)**, **`customer` (فقط مشتریان خودش)**, `knowledge_base`, `tickets` | `کارنامه من` · `راکدهای مسیر` · `پاداش/مأموریت` · `راهنما` | همترازی ۱۰۰٪ با `getDockTabs` بدون نشت اطلاعات سایر ویزیتورها؛ بدون تبلیغ غیرفعال `widget` |
| **۱۱. متولی B2B و عضو باشگاه B2B (`b2b_advocate` / `customer_club`)** | داخلی: `all`+`club_admin=1` / بیرونی: `customer_code` لینک‌شده | `club_b2b` | داخلی: `club_b2b` (همه اعضا + تایید جوایز), `customer_status`, `tickets`, `knowledge_base` · بیرونی: `club_b2b` (پروفایل خود), `tickets`, `knowledge_base` | بیرونی: `باشگاه من` · `مأموریت و جوایز` · `تیکت` · `راهنما` | رفع تکیه به `is_admin=1` برای پشتیبان داخلی B2B و تکمیل دکمه‌های `tickets`/`kb` برای مشتری بیرونی |

---

## بخش ۳: نقشه فنی همگام‌سازی سه‌گانه RBAC برای پیاده‌سازی آینده

طبق قانون طلایی شماره ۱ پروژه (`AGENTS.md`)، هر تغییر نقشی پس از تصمیم مدیریتی باید همزمان در ۳ نقطه زیر اعمال شود:
1. **`backend/app/rbac.py`:** اضافه کردن نسخه ۳ در `_migrate()` برای تزریق خودکار صفحات جدید به نقش‌های از پیش‌ساخته‌شده روی پروداکشن (`meeting_report`، `club_visitor` برای سرپرست/مدیر شعبه و قابلیت `club_admin`) و افزودن `visitor_scope_clause()` برای `/api/inactive-customers` و `/api/customer/{code}` در VIP.
2. **`backend/app/admin.py` (`DEFAULT_ROLES`):** تعریف نقش‌های `مالک هلدینگ`, `مدیر بازاریابی`, `مدیر فروش` و `پشتیبان B2B` با `is_admin=0`.
3. **`frontend/src/App.jsx` و `ExecutiveDashboard.jsx`:** همترازی دقیق `getDockTabs` با دسترسی‌های واقعی نقش‌ها، اشتقاق `PERMISSION_GROUPS` از ساختار واحد `WORKSPACES`، و تفکیک مسیر نمای مدیریتی باشگاه‌ها برای `is_admin=0` و نقش‌های مدیریتی.
