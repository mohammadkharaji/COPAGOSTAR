# Raw model column -> fact column. Phone/address columns are deliberately absent (PII).
COLUMN_MAP = {
    "SR[ID]": "row_id", "SR[ProductName]": "product_name", "SR[Brand]": "brand", "SR[MainUnit]": "main_unit",
    "SR[InvoiceCode]": "invoice_code", "SR[Year/Month]": "year_month", "SR[InvoiceDate]": "invoice_date",
    "SR[CustomerCode]": "customer_code", "SR[CustomerName]": "customer_name", "SR[Visitor]": "visitor",
    "SR[VisitorCode]": "visitor_code", "SR[Superviser]": "supervisor", "SR[Branch]": "branch",
    "SR[BranchCode]": "branch_code", "SR[Movaze]": "distributor", "SR[Mantaghe]": "region",
    "SR[CityName]": "city_name", "SR[State]": "state", "SR[Guild]": "guild",
    "SR[SalesPointName]": "sales_point_name", "SR[GROUP]": "group_name", "SR[گرید بندی]": "grade",
    "SR[طبقه حساب مشتری]": "account_class", "SR[SalesType]": "sales_type", "SR[IsFormal]": "is_formal",
    "SR[UniqueProductCode]": "unique_product_code", "SR[ProductCodeOrginal]": "product_code",
    "SR[Status]": "status", "SR[SourceTable]": "source_table", "SR[RecordKind]": "record_kind", "SR[Core]": "core",
    "SR[Rial+Vat]": "rial_vat", "SR[QTY]": "qty", "SR[Total]": "total", "SR[Tax]": "tax", "SR[Toll]": "toll",
    "SR[TotalDiscount]": "total_discount", "SR[DISCOUNT]": "discount",
    "SR[TotalDiscountBySettlementInInvoiceRecord]": "settlement_discount",
}
NUMERIC = ("rial_vat", "qty", "total", "tax", "toll", "total_discount", "discount", "settlement_discount")
TEXT = tuple(c for c in COLUMN_MAP.values() if c not in NUMERIC)

# Product dimension (product.tsv, extracted from the model's Product table) -> dim_product. main_group/sub_group are
# copied onto fact_sales (joined by unique_product_code) so they filter like any other fact column.
PRODUCT_FILE = "product.tsv"
PRODUCT_MAP = {"Product[UniqueProductCode]": "unique_product_code", "Product[ProductCode]": "product_code",
               "Product[گروه کالای اصلی]": "main_group", "Product[ProductCategory]": "sub_group",
               "Product[TargetCategory]": "target_category", "Product[Brand]": "brand",
               "Product[ProductType]": "product_type", "Product[تعداد در کارتن]": "cartons_per_unit",
               "Product[SalesUnit]": "sales_unit", "Product[SalesUnitMultiplyer]": "sales_unit_multiplier"}
PRODUCT_OPTIONAL = frozenset({"Product[تعداد در کارتن]", "Product[SalesUnit]", "Product[SalesUnitMultiplyer]"})   # may be absent from older extracts
# Sub group = brand + product type (ProductCategory is only the fallback), see ingest.ingest_product.
PRODUCT_DIMS = ("main_group", "sub_group")
PRODUCT_DIM_COLS = tuple(v for v in PRODUCT_MAP.values() if v != "unique_product_code")  # columns of dim_product

# SalesUnit dimension (salesunit.tsv, extracted from the model's SalesUnit table) -> dim_sales_unit
SALESUNIT_FILE = "salesunit.tsv"
SALESUNIT_MAP = {"SalesUnit[SalesUnit]": "unit_name", "SalesUnit[SalesUnitCode]": "unit_code",
                 "SalesUnit[ضریب]": "factor"}
SALESUNIT_COLS = ("unit_name", "unit_code", "factor")

# Monthly sales target (one file per core and month, written by tools/monthly-target/convert_target.py):
#   target_<core>_<YYYYMM>.tsv, \x1f/\x1e delimited like the other extracts, one row per visitor x target category.
TARGET_GLOB = "target_kg_*.tsv"
TARGET_COLS = ("month", "branch", "line", "target_category", "product_group", "visitor_code", "visitor_name",
               "supervisor", "manager", "target_rial", "target_coverage")  # target_coverage is optional in the file

# Chain-store monthly target (separate workbook structure, uploaded independently -> target_ch_<YYYYMM>.tsv):
CHAIN_TARGET_GLOB = "target_ch_*.tsv"
CHAIN_TARGET_COLS = (
    "month", "csp_code", "csp_name", "line", "region", "commercial_group",
    "visitor_name", "visitor_code", "zone", "supervisor_1", "supervisor_2",
    "brand", "product_group", "target_category", "target_qty", "target_rial",
)

# Customer dimension (customer.tsv, converted from master 'اطلاعات کامل مشتریان.xlsx') -> dim_customer.
# PII columns (phone, mobile, address, address_title, longitude, latitude, national_code) are excluded per ADR-02.
CUSTOMER_FILE = "customer.tsv"
CUSTOMER_COLS = (
    "customer_code", "customer_name", "customer_id", "sales_line", "status",
    "grade", "account_class", "branch", "route_step", "route_no", "region",
    "guild", "exceptional", "introducer"
)

# Personnel hierarchy (personnel.tsv, converted from 'پرسنل *.xlsx') -> dim_personnel.
PERSONNEL_FILE = "personnel.tsv"
PERSONNEL_COLS = (
    "branch", "sales_line", "visitor_code", "visitor_name",
    "supervisor", "sales_chief", "branch_manager", "regional_manager",
)

# Business managers -> product groups (business_managers.tsv, converted from 'مدیر بیزینس.xlsx') -> dim_business_manager.
BUSINESS_MANAGER_FILE = "business_managers.tsv"
BUSINESS_MANAGER_COLS = ("manager_name", "product_group", "main_group")

# Distribution-order returns (one row per dispatch order, written by tools/returns/convert_returns.py):
#   ret_<core>_<YYYYMMDD>_<HHMM>.tsv, \x1f/\x1e delimited. Each file holds only the new or changed orders since the
#   last publish; rows are upserted by (core, branch, dispatch_no). Names sort in publish order, which is the load order.
#   jdate_key / year_month / return_rial / return_status are derived on load, not in the file.
RETURN_GLOB = "ret_*.tsv"
RETURN_TEXT = ("branch", "dispatch_no", "tour_no", "tour_date", "customer_code", "customer_name", "supervisor", "visitor",
               "distributor", "driver", "order_date", "invoice_no", "settle_method", "return_reason")
RETURN_NUMERIC = ("order_rial", "invoice_rial", "full_return_rial", "part_return_rial")
RETURN_COLS = (*RETURN_TEXT, *RETURN_NUMERIC)

LIMITATIONS = [
    {"code": "NO_COGS", "severity": "blocked", "label": "بهای تمام‌شده در مدل داده وجود ندارد؛ سود ناخالص قابل محاسبه نیست"},
    {"code": "NO_RETURNS_140501_140502", "severity": "warning", "label": "مرجوعی فروش فروردین و اردیبهشت در منبع وجود ندارد"},
    {"code": "STALE_PROMO_MEASURE", "severity": "warning", "label": "Measure پروموشن در مدل به منبع ۱۴۰۴ اشاره می‌کند"},
    {"code": "PII_EXCLUDED", "severity": "info", "label": "تلفن و نشانی مشتری وارد لایه تحلیلی نشده است"},
]
