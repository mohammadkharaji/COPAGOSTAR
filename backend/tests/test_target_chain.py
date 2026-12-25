"""Tests for separate Chain-Store target upload, ingest, and /api/target?core=ch reporting."""
from __future__ import annotations

import pytest

from app import db, ingest
from app.schema import CHAIN_TARGET_COLS
from test_api import COLS, build_client, make_row, product_tsv
from test_excel_uploads_and_cascading_filters import _build_xlsx

S = "SRSalesProcedure1405"
RET = "SRDatedSalesReturnProcedurewithVAT1405"
FS = chr(31)

CORE_COL = COLS.index("SR[Core]")
GROUP_COL = COLS.index("SR[GROUP]")
SP_COL = COLS.index("SR[SalesPointName]")
VCODE_COL = COLS.index("SR[VisitorCode]")
VNAME_COL = COLS.index("SR[Visitor]")
BRAND_COL = COLS.index("SR[Brand]")


def _ch_row(
    inv: str,
    cust: str,
    rial: str,
    qty: str,
    *,
    ucode: str = "P1",
    date: str = "1405/07/10",
    group_name: str = "افق کوروش",
    sales_point: str = "افق کوروش - انبار خشک رشت",
    vcode: str = "178",
    vname: str = "کاملیا عدل",
    brand: str = "کوپا",
    src: str = S,
) -> str:
    vals = make_row(src, inv, cust, rial, qty, branch="زنجیره ای آماده لذیذ", ucode=ucode, date=date).split(FS)
    vals[CORE_COL] = "زنجیره ای"
    vals[GROUP_COL] = group_name
    vals[SP_COL] = sales_point
    vals[VCODE_COL] = vcode
    vals[VNAME_COL] = vname
    vals[BRAND_COL] = brand
    return FS.join(vals)


PRODUCT = product_tsv(
    ("P1", "گروه بیسکوییت", "بیسکوییت", "اوکوپا", "10"),
    ("P2", "گروه عصاره", "عصاره", "عصاره زعفران", "5"),
    ("P3", "گروه نودالیت", "نودالیت", "بدون هدف", "2"),
)

CHAIN_HEADERS = [
    "CSPCode", "CSPName", "لاین", "منطقه", "گروه تجاری", "VisitorName",
    "zone", "سرپرست 1", "سرپرست 2", "برند", "گروه هدف", "TargetCategory",
    "Sum of AhdafTedadi", "AhdafeRial",
]


def _chain_xlsx(rows: list[list], *, pivot_name: str = "اهداف مهر ماه") -> bytes:
    return _build_xlsx([
        (pivot_name, [["خلاصه", "مقدار"], ["تست", 1]]),
        ("اهداف", [CHAIN_HEADERS, *rows]),
    ])


@pytest.fixture()
def chain_env(tmp_path, monkeypatch):
    sales = {
        "sr_ch_140507": [
            # P1 has unit_multiplier=10 -> qty in fact_sales becomes 50 after ingest, raw_qty = 5
            _ch_row("1", "C1", "1000", "5", ucode="P1", date="1405/07/05", group_name="افق کوروش",
                    sales_point="افق کوروش - انبار خشک رشت", vcode="178", vname="کاملیا عدل", brand="کوپا"),
            # Return row reduces rial and qty
            _ch_row("2", "C1", "-200", "-1", ucode="P1", date="1405/07/08", group_name="افق کوروش",
                    sales_point="افق کوروش - انبار خشک رشت", vcode="178", vname="کاملیا عدل", brand="کوپا", src=RET),
            # P2 has unit_multiplier=5 -> qty in fact_sales becomes 20, raw_qty = 4; brand alias اکس فست <-> ایکس فست
            _ch_row("3", "C2", "600", "4", ucode="P2", date="1405/07/12", group_name="اتکا",
                    sales_point="اتکا شهدای زرهی (شیراز)", vcode="170", vname="رقیه زارع", brand="اکس فست"),
            # Sale outside target categories (P3)
            _ch_row("4", "C2", "100", "2", ucode="P3", date="1405/07/12", group_name="اتکا",
                    sales_point="اتکا شهدای زرهی (شیراز)", vcode="170", vname="رقیه زارع", brand="آماده لذیذ"),
        ]
    }
    return build_client(tmp_path, monkeypatch, sales, product=PRODUCT)


def test_chain_target_upload_and_conflict(chain_env):
    xlsx = _chain_xlsx([
        ["105259", "افق کوروش - انبار خشک رشت", "دیسکانت", "دیسکانت", "افق کوروش", "عدل - کاملیا",
         "کربلایی - امیرحسین", "کربلایی - امیرحسین", "کربلایی - امیرحسین", "کوپا", "گروه بیسکوییت", "اوکوپا", 10, 2000],
        ["100000", "اتکا شهدای زرهی (شیراز)", "مناطق", "جنوب/بخش پاسارگاد", "اتکا", "زارع- رقیه",
         "شوندی - محمدرضا", "سجادیان - حسین", "عسکریان حقیقی - داود", "ایکس فست", "گروه جدید غیرهمنام", "عصاره زعفران", 8, 1000],
    ], pivot_name="اهداف مهر ماه")

    # Filename with trailing space before .xlsx (like "اردیبهشت 1405 .xlsx") and stale pivot tab name still resolves مهر -> 1405/07
    res = chain_env.post("/api/admin/uploads/targets_chain?filename=مهر%201405%20.xlsx", content=xlsx)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["ok"] is True
    assert body["file_name"] == "target_ch_140507.tsv"
    assert body["rows"] == 2
    assert body["details"]["month"] == "1405/07"

    # Conflict on re-upload without overwrite
    conflict = chain_env.post("/api/admin/uploads/targets_chain?filename=مهر%201405.xlsx", content=xlsx)
    assert conflict.status_code == 409

    overwritten = chain_env.post("/api/admin/uploads/targets_chain?filename=مهر%201405.xlsx&overwrite=true", content=xlsx)
    assert overwritten.status_code == 200

    # Manual upload health classifies target_ch_*.tsv separately as targets_chain
    dh = chain_env.get("/api/data-health").json()
    cats = {u["category"]: u for u in dh["manual_uploads"]}
    assert "targets_chain" in cats
    assert cats["targets_chain"]["status"] == "loaded"
    assert cats["targets_chain"]["row_count"] == 2
    assert any(x["core"] == "زنجیره ای" and x["rows"] == 2 for x in chain_env.get("/api/admin/diagnostics/logs").json()["db_summary"]["fact_target_by_core"])


def test_chain_target_report_rial_qty_and_axes(chain_env):
    xlsx = _chain_xlsx([
        ["105259", "افق کوروش - انبار خشک رشت", "دیسکانت", "دیسکانت", "افق کوروش", "عدل - کاملیا",
         "کربلایی - امیرحسین", "کربلایی - امیرحسین", "کربلایی - امیرحسین", "کوپا", "گروه بیسکوییت", "اوکوپا", 10, 2000],
        ["100000", "اتکا شهدای زرهی (شیراز)", "مناطق", "جنوب/بخش پاسارگاد", "اتکا", "زارع- رقیه",
         "شوندی - محمدرضا", "سجادیان - حسین", "عسکریان حقیقی - داود", "ایکس فست", "گروه متفرقه", "عصاره زعفران", 8, 1000],
        ["999999", "فروشگاه بدون فروش", "مناطق", "تهران", "رفاه", "#N/A",
         "#N/A", "0", "-", "الیت", "گروه عصاره", "عصاره زعفران", 2, 500],
    ])
    up = chain_env.post("/api/admin/uploads/targets_chain?filename=مهر%201405.xlsx", content=xlsx)
    assert up.status_code == 200, up.text

    # 1. Default / commercial_group breakdown (also alias by=branch)
    rep = chain_env.get("/api/target", params={"core": "ch", "month": "140507", "by": "commercial_group"}).json()
    assert rep["available"] is True
    assert rep["is_chain"] is True
    assert rep["summary"]["target_rial"] == 3500
    assert rep["summary"]["actual_rial"] == 1500  # 1000 - 200 + 600 + 100
    assert rep["summary"]["target_qty"] == 20
    assert rep["summary"]["actual_qty"] == pytest.approx(10.0)  # (5 - 1) + 4 + 2 (SUM(qty) matching dashboard quantity)
    assert rep["summary"]["forecast_method"] in ("working_day_pace", "historical_share")
    assert rep["summary"]["forecast_gap_rial"] == pytest.approx(rep["summary"]["weighted_projected_rial"] - 3500)
    assert rep["summary"]["forecast_gap_qty"] == pytest.approx(rep["summary"]["projected_qty"] - 20)
    assert rep["quality"]["sales_outside_target_categories_rial"] == 100
    assert rep["quality"]["csp_in_target"] == 3
    assert rep["quality"]["csp_matched_sales"] == 2

    by_cg = {r["label"]: r for r in rep["rows"]}
    assert by_cg["افق کوروش"]["target_rial"] == 2000
    assert by_cg["افق کوروش"]["actual_rial"] == 800
    assert by_cg["افق کوروش"]["target_qty"] == 10
    assert by_cg["افق کوروش"]["actual_qty"] == pytest.approx(4.0)
    assert by_cg["اتکا"]["actual_rial"] == 700
    assert by_cg["اتکا"]["actual_qty"] == pytest.approx(6.0)

    # 2. Alias by=branch works for /api/overview/bundle
    bundle = chain_env.get("/api/overview/bundle", params={"core": "ch", "month": "140507"}).json()
    assert bundle["target"]["available"] is True
    assert bundle["target"]["summary"]["target_rial"] == 3500

    # 3. Missing month in chain target does not crash overview bundle
    bundle_missing = chain_env.get("/api/overview/bundle", params={"core": "ch", "month": "140508"}).json()
    assert bundle_missing["target"]["available"] is False

    # 4. Visitor matching ('عدل - کاملیا' -> 'کاملیا عدل' code 178)
    vis = chain_env.get("/api/target", params={"core": "ch", "month": "140507", "by": "visitor"}).json()
    vrows = {r["label"]: r for r in vis["rows"]}
    assert vrows["عدل - کاملیا"]["code"] == "178"
    assert vrows["عدل - کاملیا"]["actual_rial"] == 800
    assert vrows["زارع- رقیه"]["code"] == "170"
    assert vrows["زارع- رقیه"]["actual_rial"] == 700

    # 5. Brand normalization ('ایکس فست' target matches 'اکس فست' sales)
    br = chain_env.get("/api/target", params={"core": "ch", "month": "140507", "by": "brand"}).json()
    brows = {r["label"]: r for r in br["rows"]}
    assert brows["ایکس فست"]["target_rial"] == 1000
    assert brows["ایکس فست"]["actual_rial"] == 600

    # 6. Product group derived from dim_product ('عصاره زعفران' -> 'گروه عصاره')
    grp = chain_env.get("/api/target", params={"core": "ch", "month": "140507", "by": "group"}).json()
    grows = {r["label"]: r for r in grp["rows"]}
    assert grows["گروه عصاره"]["target_rial"] == 1500
    assert grows["گروه عصاره"]["actual_rial"] == 600

    # 7. Cascading filter by zone & csp
    z = chain_env.get("/api/target", params={"core": "ch", "month": "140507", "by": "csp", "zone": "کربلایی - امیرحسین"}).json()
    assert z["summary"]["target_rial"] == 2000
    assert z["summary"]["actual_rial"] == 800
    assert len(z["rows"]) == 1 and z["rows"][0]["label"] == "افق کوروش - انبار خشک رشت"

    # 8. kg target remains isolated and unaffected
    kg_rep = chain_env.get("/api/target", params={"core": "kg"}).json()
    assert kg_rep["available"] is False
