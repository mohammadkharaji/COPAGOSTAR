"""Project Knowledge Base (پایگاه دانش): curated + admin-editable articles stored in accounts.sqlite."""
from __future__ import annotations

import json
import re
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from . import rbac

router = APIRouter(prefix="/api/knowledge-base")

CATEGORIES: list[dict[str, str]] = [
    {"id": "overview", "label": "آشنایی با سامانه"},
    {"id": "kpi", "label": "شاخص‌ها و فرمول‌ها"},
    {"id": "pages", "label": "راهنمای صفحات"},
    {"id": "clubs", "label": "باشگاه‌ها و تارگت"},
    {"id": "data", "label": "داده و سینک BI"},
    {"id": "admin", "label": "دسترسی و پشتیبانی"},
]
CATEGORY_IDS = {c["id"] for c in CATEGORIES}

SEED_ARTICLES: list[dict] = [
    {
        "slug": "system-overview",
        "title": "آشنایی با سامانه نبض فروش و معماری داده‌ها",
        "category": "overview",
        "summary": "معرفی هسته‌های فروش (کوپا گستر و زنجیره‌ای)، تقویم مبنا، واحدهای پولی و ساختار کلی داده‌های داشبورد.",
        "tags": ["معرفی", "هسته فروش", "تقویم شمسی", "ریال"],
        "is_pinned": True,
        "sort_order": 10,
        "content": """## معرفی سامانه نبض فروش
سامانه **نبض فروش شرکت کوپا گستر (هلدینگ آماده لذیذ)** یک داشبورد تحلیلی و مدیریتی یکپارچه برای پایش لحظه‌ای فروش، عملکرد شعب، ویزیتورها، وضعیت مشتریان و تحقق اهداف فروش است.

## هسته‌های فروش (Cores)
در نوار فیلتر بالای سامانه می‌توانید بین دو هسته مجزا جابه‌جا شوید:
- **کوپا گستر (`kg`)**: هسته پیش‌فرض سامانه شامل فروش مویرگی، سوپرمارکتی و عمده.
- **فروشگاه‌های زنجیره‌ای (`ch`)**: فروش مدرن و هایپرمارکت‌ها که به صورت مستقل تحلیل می‌شود.

## قراردادهای زمانی و واحدهای اندازه‌گیری
- **سال مالی و تقویم**: تمام گزارش‌ها بر مبنای تقویم **هجری شمسی (جلالی)** و سال مالی **۱۴۰۵** تنظیم شده‌اند. کلید ماه با فرمت ۶ رقمی (`140501` تا `140512`) و کلید روز با فرمت ۸ رقمی (`14050815`) ثبت می‌شود.
- **واحد پولی**: تمام مبالغ فروش به **ریال** و **شامل عوارض و مالیات بر ارزش افزوده (`Rial + VAT`)** محاسبه می‌شوند.
- **واحد تعدادی (کارتن)**: حجم فروش تعدادی در کل سامانه بر اساس **کارتن** محاسبه می‌شود تا با `Sum of QTY` گزارش‌های رسمی اکسل تطابق ۱۰۰٪ داشته باشد.""",
    },
    {
        "slug": "kpi-and-formulas",
        "title": "شاخص‌های کلیدی عملکرد (KPI) و فرمول‌های محاسباتی",
        "category": "kpi",
        "summary": "توضیح دقیق نحوه محاسبه فروش ریالی، کارتن معادل با ضریب unit_multiplier، میانگین فاکتور و نرخ نفوذ.",
        "tags": ["فرمول", "کارتن", "unit_multiplier", "KPI"],
        "is_pinned": True,
        "sort_order": 20,
        "content": """## محاسبه حجم فروش کارتنی
در پایپ‌لاین اینجِست و سینک BI، ضریب فروش کالا (`sales_unit_multiplier`) از جدول `dim_product` در زمان ورود داده روی ستون `qty` جدول `fact_sales` اعمال و در `unit_multiplier` ثبت می‌شود. بنابراین ستون `fact_sales.qty` مستقیماً حجم **کارتن رسمی** را نگه می‌دارد و کوئری‌های تحلیلی مستقیماً از `sum(qty)` استفاده می‌کنند:
- `total_cartons = sum(qty)` (ضریب `unit_multiplier` در زمان ingest/sync اعمال شده است)

این فرمول تضمین می‌کند که اعداد داشبورد با ستون `Sum of QTY` فایل‌های اکسل مالی و توزیع تطابق کامل داشته باشد.

## شاخص‌های فروش و فاکتور
- **فروش ناخالص / خالص (`rial_vat`)**: مجموع مبلغ فاکتورها به ریال با احتساب مالیات ارزش افزوده.
- **میانگین ریالی فاکتور (AOV)**: حاصل تقسیم مجموع فروش ریالی بر تعداد فاکتورهای یکتا (`count(distinct invoice_code)`).
- **تعداد مشتریان خریدار**: تعداد کدهای مشتری یکتایی که در بازه انتخاب‌شده حداقل یک فاکتور خرید داشته‌اند.
- **نرخ نفوذ (Penetration Rate)**: نسبت مشتریان خریدار به کل مشتریان فعال ثبت‌شده در پایگاه داده `dim_customer`.""",
    },
    {
        "slug": "sales-analytics-pages",
        "title": "راهنمای صفحات تحلیل فروش (نمای کلی، روندها و پارتو)",
        "category": "pages",
        "summary": "کاربرد صفحات نمای کلی، روند روزانه و ماهانه، رشد و افت، شعب و مناطق، کالا و برند و تحلیل پارتو.",
        "tags": ["نمای کلی", "روند روزانه", "پارتو", "شعب"],
        "is_pinned": False,
        "sort_order": 30,
        "content": """## بخش فروش و عملکرد
- **نمای کلی (`overview`)**: تصویر جامع عملکرد دوره شامل KPIهای کلیدی، مقایسه با ماه قبل، سهم شعب/برندها و وضعیت کلی تارگت.
- **روند روزانه (`trend`)**: نمایش نوسانات فروش روزانه از نظر مبلغ، کارتن و تعداد مشتری خریدار در طول ماه انتخابی.
- **روند ماهانه (`monthly`)**: مقایسه عملکرد ماه‌های سال مالی ۱۴۰۵ به صورت سری زمانی.
- **آنالیز رشد و افت (`growth`)**: شناسایی شعب، برندها یا کالاهایی که بیشترین رشد یا افت را نسبت به دوره مشابه قبلی داشته‌اند.

## بخش شعب، کالا و پارتو
- **شعب و مناطق (`branch`)**: عملکرد تفکیکی شعب توزیع، دفاتر فروش (مانند غرب، شرق و جنوب تهران) و مناطق جغرافیایی.
- **کالا و برند (`product`)**: تحلیل فروش به تفکیک برند، گروه اصلی، زیرگروه و کد کالا.
- **تحلیل پارتو (`pareto`)**: اعمال قانون ۲۰/۸۰ برای شناسایی کالاهای کلیدی (کلاس A) و مشتریان طلایی که ۸۰٪ فروش را می‌سازند.""",
    },
    {
        "slug": "customer-analytics-guide",
        "title": "راهنمای تحلیل پایگاه داده مشتریان و رفتار خرید",
        "category": "pages",
        "summary": "تشریح وضعیت‌های ثبتی مشتریان در dim_customer، مشتریان راکد، بالقوه، کوهورت و ارزش طول عمر (CLV).",
        "tags": ["مشتریان", "dim_customer", "راکد", "CLV"],
        "is_pinned": False,
        "sort_order": 40,
        "content": """## تحلیل وضعیت مشتریان دیتابیس (`customer_status`)
پایگاه جامع مشتریان (`dim_customer`) شامل کل مشتریان ثبت‌شده در کشور (بیش از ۸۴ هزار رکورد) است. هر مشتری دارای یکی از وضعیت‌های زیر است:
- **فعال**: مشتریان تاییدشده و آماده خرید.
- **ثبت موقت**: مشتریان جدیدی که هنوز فرآیند تایید نهایی آن‌ها تکمیل نشده است.
- **غیرفعال**: مشتریانی که پرونده آن‌ها مسدود یا غیرفعال شده است.
- **درحال ویرایش**: پرونده‌های در جریان اصلاح اطلاعات.

## شاخص‌های خرید و ریزش (`customer_metrics`)
- **ماتریس کوهورت و بازگشت**: بررسی نرخ ماندگاری مشتریان در ماه‌های متوالی.
- **ارزش طول عمر مشتری (CLV)** و **تحلیل سبد خرید**: ارزیابی عمق سبد کالاهای خریداری‌شده توسط هر فروشگاه.
- **مشتریان غیرفعال (`inactive`)**: مشتریانی که در سیستم «فعال» هستند اما در دوره جاری خریدی ثبت نکرده‌اند (فرصت بازیابی توسط ویزیتور).
- **مشتریان بالقوه (`potential`)**: شناسایی نقاط و مشتریانی که پتانسیل جذب یا افزایش خرید دارند.""",
    },
    {
        "slug": "target-and-returns",
        "title": "زیرسیستم تارگت، برگشتی حواله و تحلیل تعداد کالا",
        "category": "clubs",
        "summary": "منطق محاسبه Run Rate تارگت ماهانه، تفاوت مرجوعی حواله با فاکتورهای SR و تحلیل حجمی کالاها.",
        "tags": ["تارگت", "مرجوعی", "Run Rate", "تعداد کالا"],
        "is_pinned": False,
        "sort_order": 50,
        "content": """## بودجه و تارگت فروش (`target`)
در صفحه تارگت، فروش محقق‌شده شعب، لاین‌ها و ویزیتورها با بودجه مصوب ماهانه (`fact_target`) مقایسه می‌شود:
- **درصد تحقق (Achievement %)**: نسبت فروش فعلی به کل تارگت ماه.
- **نرخ فروش مورد نیاز (Run Rate)**: میانگین فروش روزانه لازم در روزهای باقی‌مانده تا پایان ماه برای رسیدن به ۱۰۰٪ تارگت.

## برگشتی حواله (`returns`)
- داده‌های مرجوعی پخش مویرگی از فایل‌های توزیع در جدول `fact_returns` ذخیره می‌شوند و مستقل از ردیف‌های مرجوعی فروش (SR) تحلیل می‌گردند.
- شاخص‌های کلیدی شامل **درصد ریالی مرجوعی نسبت به ناخالص فروش**، **علل مرجوعی** و **ویزیتورهای دارای بیشترین نرخ برگشتی** است.

## تحلیل تعداد کالا (`quantity`)
در این بخش حجم فروش به صورت دقیق بر حسب **کارتن** و **تعداد واحد** بدون اثر نوسانات قیمتی بررسی می‌شود تا رشد واقعی حجمی مشخص گردد.""",
    },
    {
        "slug": "loyalty-clubs",
        "title": "باشگاه مشتریان (Customer Club) و باشگاه تیم فروش (Sales Power Club)",
        "category": "clubs",
        "summary": "آشنایی با پلکان وفاداری B2B، سطوح برنزی تا الماس و نظام امتیازدهی و رتبه‌بندی ویزیتورها.",
        "tags": ["باشگاه مشتریان", "Customer Club", "Sales Power Club", "امتیاز"],
        "is_pinned": False,
        "sort_order": 60,
        "content": """## باشگاه مشتریان B2B (`Customer Club`)
این باشگاه برای وفادارسازی مشتریان و فروشگاه‌ها طراحی شده است. مشتریان بر اساس حجم خرید ماهانه، تداوم خرید و خوش‌حسابی در سطوح زیر رتبه‌بندی می‌شوند:
- **برنزی (Bronze)**
- **نقره‌ای (Silver)**
- **طلایی (Gold)**
- **الماس (Diamond)**

## باشگاه تیم فروش (`Sales Power Club`)
سیستم انگیزشی ویژه ویزیتورها و تیم‌های فروش که شامل بخش‌های زیر است:
- **داشبورد عملکرد**: نمایش امتیاز کل و جایگاه فعلی ویزیتور.
- **تحقق تارگت و پورسانت**: پایش میزان رسیدن به پله‌های تشویقی.
- **رتبه‌بندی و چالش‌ها**: جدول رده‌بندی (Leaderboard) و چالش‌های دوره‌ای فروش.""",
    },
    {
        "slug": "data-health-and-sync",
        "title": "سلامت داده، به‌روزرسانی خودکار (BI Sync) و ساختار دیتابیس",
        "category": "data",
        "summary": "نحوه به‌روزرسانی داده‌ها از BI، پایش سلامت جداول DuckDB و جلوگیری از خطاهای همزمانی.",
        "tags": ["سلامت داده", "DuckDB", "BI Sync", "به‌روزرسانی"],
        "is_pinned": False,
        "sort_order": 70,
        "content": """## معماری ذخیره‌سازی داده
سامانه از دو موتور پایگاه داده در کنار هم استفاده می‌کند:
- **DuckDB (`sr.duckdb`)**: موتور تحلیلی فوق‌سریع (OLAP) برای نگهداری میلیون‌ها ردیف فاکتور، مشتریان و محصولات.
- **SQLite (`accounts.sqlite`)**: پایگاه داده تراکنشی برای کاربران، نقش‌ها، نشست‌ها، تیکت‌ها و مقالات همین پایگاه دانش.

## سرویس به‌روزرسانی و پایش سلامت (`health`)
- سرویس `sr-sync` به صورت خودکار فایل‌های جدید فروش، مشتریان، کالا و مرجوعی را بررسی و در دیتابیس تحلیلی بارگذاری می‌کند.
- مدیران سامانه در صفحه **سلامت داده** می‌توانند تاریخ آخرین داده ثبت‌شده (`last_data_date`)، وضعیت سرویس سینک و تعداد رکوردهای هر جدول را مشاهده و در صورت نیاز همگام‌سازی دستی را آغاز کنند.""",
    },
    {
        "slug": "rbac-and-support",
        "title": "مدیریت دسترسی‌ها (RBAC)، دستیار هوشمند و تیکت پشتیبانی",
        "category": "admin",
        "summary": "نحوه عملکرد سطوح دسترسی شعبه/دفتر/سرپرست، استفاده از دستیار هوشمند فروش و ثبت تیکت پشتیبانی.",
        "tags": ["دسترسی", "RBAC", "دستیار هوشمند", "تیکت"],
        "is_pinned": False,
        "sort_order": 80,
        "content": """## کنترل دسترسی مبتنی بر نقش (RBAC)
هر کاربر در سامانه دارای یک نقش (`role`) و محدوده داده (`scope_mode`) است:
- **همه داده‌ها (`all`)**: دسترسی کامل به تمام شعب (مخصوص مدیرعامل و معاونت فروش).
- **شعب تعیین‌شده (`branch`)**: کاربر فقط داده‌های شعب اختصاص‌یافته به خود را مشاهده می‌کند.
- **دفترهای تعیین‌شده (`office`)**: تفکیک دقیق دفاتر فروش داخل یک شعبه (مانند غرب یا شرق تهران).
- **سرپرست‌های تعیین‌شده (`supervisor`)**: محدود به تیم تحت نظارت یک سرپرست مشخص.

## دستیار هوشمند و تیکت‌ها
- **دستیار هوشمند (`chat`)**: امکان پرسش به زبان فارسی درباره آمار فروش و مشتریان؛ پاسخ‌ها کاملاً محدود به هسته‌ها و شعب مجاز حساب شما تولید می‌شوند.
- **تیکت‌ها (`tickets`)**: در صورت مشاهده مغایرت آماری یا نیاز به راهنمایی، می‌توانید تیکت ثبت کنید تا مدیران سامانه پاسخ دهند.""",
    },
]


class ArticleIn(BaseModel):
    title: str = Field(min_length=3, max_length=160)
    category: str = Field(min_length=2, max_length=40)
    summary: str = Field(default="", max_length=400)
    content: str = Field(min_length=10, max_length=30000)
    tags: list[str] = Field(default_factory=list, max_length=12)
    is_pinned: bool = False
    sort_order: int = Field(default=100, ge=0, le=9999)


def _is_admin(p: rbac.Principal) -> bool:
    return bool(p.is_admin or p.superadmin)


def _slugify(title: str) -> str:
    base = re.sub(r"[^a-zA-Z0-9\u0600-\u06FF]+", "-", title.strip()).strip("-").lower()
    return base[:64] or "article"


def _row_to_dict(row) -> dict:
    try:
        tags = json.loads(row["tags"] or "[]")
    except (ValueError, TypeError):
        tags = []
    return {
        "id": row["id"],
        "slug": row["slug"],
        "title": row["title"],
        "category": row["category"],
        "summary": row["summary"],
        "content": row["content"],
        "tags": tags if isinstance(tags, list) else [],
        "is_pinned": bool(row["is_pinned"]),
        "sort_order": row["sort_order"],
        "author": row["author"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def ensure_seeded(con) -> None:
    """Populate initial Knowledge Base articles once if kb_articles is empty."""
    count = con.execute("SELECT COUNT(*) FROM kb_articles").fetchone()[0]
    if count > 0:
        return
    now = rbac.now_iso()
    for item in SEED_ARTICLES:
        con.execute(
            "INSERT INTO kb_articles(slug, title, category, summary, content, tags, is_pinned, sort_order, author, created_at, updated_at) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT (slug) DO NOTHING",
            (
                item["slug"],
                item["title"],
                item["category"],
                item["summary"],
                item["content"],
                json.dumps(item["tags"], ensure_ascii=False),
                1 if item["is_pinned"] else 0,
                item["sort_order"],
                "system",
                now,
                now,
            ),
        )
    con.commit()


@router.get("")
def list_articles(category: str = "", q: str = ""):
    p = rbac.require()
    con = rbac.connect(create=True)
    try:
        with rbac.write_lock:
            ensure_seeded(con)
        sql = "SELECT * FROM kb_articles WHERE 1=1"
        params: list = []
        if category and category != "all":
            sql += " AND category=?"
            params.append(category)
        if q.strip():
            like = f"%{q.strip()}%"
            sql += " AND (title LIKE ? OR summary LIKE ? OR content LIKE ? OR tags LIKE ?)"
            params.extend([like, like, like, like])
        sql += " ORDER BY is_pinned DESC, sort_order ASC, id ASC"
        rows = con.execute(sql, params).fetchall()
    finally:
        con.close()
    return {
        "articles": [_row_to_dict(r) for r in rows],
        "categories": CATEGORIES,
        "is_admin": _is_admin(p),
    }


@router.get("/{article_id}")
def get_article(article_id: int):
    rbac.require()
    con = rbac.connect(create=True)
    try:
        with rbac.write_lock:
            ensure_seeded(con)
        row = con.execute("SELECT * FROM kb_articles WHERE id=?", (article_id,)).fetchone()
    finally:
        con.close()
    if row is None:
        raise HTTPException(404, "مقاله پیدا نشد")
    return {"article": _row_to_dict(row)}


@router.post("")
def create_article(body: ArticleIn):
    p = rbac.require()
    if not _is_admin(p):
        raise HTTPException(403, "فقط مدیر سامانه می‌تواند مقاله ایجاد کند")
    if body.category not in CATEGORY_IDS:
        raise HTTPException(400, "دسته‌بندی نامعتبر است")
    clean_tags = [t.strip() for t in body.tags if t.strip()][:12]
    with rbac.write_lock:
        con = rbac.connect(create=True)
        try:
            ensure_seeded(con)
            con.execute("BEGIN IMMEDIATE")
            base_slug = _slugify(body.title)
            slug = base_slug
            suffix = 2
            while con.execute("SELECT 1 FROM kb_articles WHERE slug=?", (slug,)).fetchone():
                slug = f"{base_slug}-{suffix}"
                suffix += 1
            now = rbac.now_iso()
            cur = con.execute(
                "INSERT INTO kb_articles(slug, title, category, summary, content, tags, is_pinned, sort_order, author, created_at, updated_at) "
                "VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                (
                    slug,
                    body.title.strip(),
                    body.category,
                    body.summary.strip(),
                    body.content.strip(),
                    json.dumps(clean_tags, ensure_ascii=False),
                    1 if body.is_pinned else 0,
                    body.sort_order,
                    p.user,
                    now,
                    now,
                ),
            )
            aid = cur.lastrowid
            row = con.execute("SELECT * FROM kb_articles WHERE id=?", (aid,)).fetchone()
            con.commit()
        except Exception:
            con.rollback()
            raise
        finally:
            con.close()
    return {"article": _row_to_dict(row)}


@router.put("/{article_id}")
def update_article(article_id: int, body: ArticleIn):
    p = rbac.require()
    if not _is_admin(p):
        raise HTTPException(403, "فقط مدیر سامانه می‌تواند مقاله را ویرایش کند")
    if body.category not in CATEGORY_IDS:
        raise HTTPException(400, "دسته‌بندی نامعتبر است")
    clean_tags = [t.strip() for t in body.tags if t.strip()][:12]
    with rbac.write_lock:
        con = rbac.connect(create=True)
        try:
            con.execute("BEGIN IMMEDIATE")
            exists = con.execute("SELECT id FROM kb_articles WHERE id=?", (article_id,)).fetchone()
            if exists is None:
                raise HTTPException(404, "مقاله پیدا نشد")
            now = rbac.now_iso()
            con.execute(
                "UPDATE kb_articles SET title=?, category=?, summary=?, content=?, tags=?, is_pinned=?, sort_order=?, updated_at=? WHERE id=?",
                (
                    body.title.strip(),
                    body.category,
                    body.summary.strip(),
                    body.content.strip(),
                    json.dumps(clean_tags, ensure_ascii=False),
                    1 if body.is_pinned else 0,
                    body.sort_order,
                    now,
                    article_id,
                ),
            )
            row = con.execute("SELECT * FROM kb_articles WHERE id=?", (article_id,)).fetchone()
            con.commit()
        except Exception:
            con.rollback()
            raise
        finally:
            con.close()
    return {"article": _row_to_dict(row)}


@router.delete("/{article_id}")
def delete_article(article_id: int):
    p = rbac.require()
    if not _is_admin(p):
        raise HTTPException(403, "فقط مدیر سامانه می‌تواند مقاله را حذف کند")
    with rbac.write_lock:
        con = rbac.connect(create=True)
        try:
            con.execute("BEGIN IMMEDIATE")
            cur = con.execute("DELETE FROM kb_articles WHERE id=?", (article_id,))
            if cur.rowcount == 0:
                raise HTTPException(404, "مقاله پیدا نشد")
            con.commit()
        except Exception:
            con.rollback()
            raise
        finally:
            con.close()
    return {"ok": True}
