# DESIGN.md — استانداردهای طراحی و مهندسی رابط کاربری سامانه نبض فروش (`sr`)

این سند قواعد طراحی و مهندسی UI تاییدشده پروژه `sr` را بر پایه **Apple HIG + Liquid Glass + Fluid Physical Motion** مستند می‌کند. تمام ایجنت‌ها و توسعه‌دهندگان پیش از ایجاد یا ویرایش UI باید از این قواعد پیروی کنند.

---

## Surfaces (سطوح و متریال)

- **Liquid Glass (`.sr-liquid-glass` / `.sr-liquid-glass-heavy`) منحصراً برای لایه عملکردی شناور (Functional Layer) به کار می‌رود، هرگز در لایه محتوا.**
  - کاربرد مجاز: سایدبار شناور دسکتاپ، نوار بالای موبایل، داک پایین موبایل، `DynamicIslandHeader`، پاپ‌اورها، منوهای بازشو، شیت‌ها و تولتیپ‌های نمودار.
  - کارت‌ها، KPIها، پنل‌ها و جداول محتوا باید از `.sr-surface-card` مات/استاندارد استفاده کنند تا سلسله‌مراتب بصری، خوانایی و پرفورمنس GPU حفظ شود.
  - همیشه `@media (prefers-reduced-transparency: reduce)` و `@media (prefers-contrast: more)` پشتیبانی شود.

## Typography (تایپوگرافی فارسی و اعداد)

- **روی متون و تیترهای فارسی (`Vazirmatn`) همیشه `letter-spacing: 0` حفظ شود.**
  - اعمال `letter-spacing` منفی (`-0.02em` / `-0.015em`) فقط روی اعداد و متون لاتین مجاز است، زیرا در فارسی باعث شکستن اتصال حروف می‌شود.
- **اعداد منفی، درصدها و مقادیر عددی با `.sr-num-display` یا `.sr-num-inline` (`tabular-nums` + `dir="ltr"`) رندر شوند.**
  - چرا: جایگاه علامت منفی در چپ عدد حفظ می‌شود و ستون‌های جدول و KPIها هنگام تغییر عدد لرزش (Jitter) ندارند.
- حداقل سایز متن قابل قبول `12px` است (جز بج‌های بسیار فشرده موبایل در حد `11px`)، و ورودی‌های موبایل در `@media (pointer: coarse)` باید حداقل `16px` باشند تا iOS Safari زوم ناخواسته انجام ندهد.

## Layout (چیدمان، RTL و CLS)

- **در چیدمان‌های RTL به جای `left`/`right` و `mr`/`ml` از CSS Logical Properties (`start`/`end`، `ms`/`me`، `ps`/`pe`، `inset-inline-start`) استفاده شود.**
- کارت‌ها و ستون‌های متنی فارسی در Flex/Grid باید `min-w-0` داشته باشند تا نام‌های طولانی بدون سرریز افقی (`scrollWidth <= innerWidth`) کوتاه یا شکسته شوند.
- حالت‌های بارگذاری (`StatusSkeleton`) و کپسول‌های شناور (`min-h-[44px]`) باید هم‌اندازه با ابعاد نهایی محتوا باشند تا **CLS = 0** حفظ شود.
- چیدمان موبایل باید `viewport-fit=cover` و `env(safe-area-inset-*)` را در هدر، داک پایین و شیت‌ها رعایت کند.

## Interaction & Motion (تعامل و حرکت فیزیکی)

- **در Bottom Sheet موبایل، `touch-action: none` فقط روی دستگیره بالایی (`dragControls`) باشد و بدنه اسکرول با `overscroll-behavior: contain` آزاد بماند.**
  - چرا: اعمال `touch-action: none` روی کل شیت اسکرول لیست داخلی را قفل می‌کند.
- استفاده از `transition: all` / `transition-all` و شروع انیمیشن از `scale(0)` ممنوع است؛ فقط `transform` و `opacity` با منحنی‌های `--ease-out` یا Spring قابل قطع (`interruptible`) انیمیت شوند.
- تمام المان‌های لمسی حداقل `44×44px` هدف لمسی داشته باشند، هاورها پشت `@media (hover: hover) and (pointer: fine)` گیت شوند، و `<MotionConfig reducedMotion="user">` فعال بماند.
