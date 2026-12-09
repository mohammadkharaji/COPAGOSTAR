"""Tests for direct Excel uploads (including personnel), manual upload health status, and cascading filters."""
from __future__ import annotations

import io
import zipfile
from xml.sax.saxutils import escape

import pytest

from app import config, db, ingest
from test_api import COLS, build_client, make_row, product_tsv


def _build_xlsx(sheets: list[tuple[str, list[list[str | int | float]]]]) -> bytes:
    """Build a minimal valid .xlsx archive in memory from (sheet_name, rows) pairs."""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr(
            "[Content_Types].xml",
            '<?xml version="1.0" encoding="UTF-8"?>'
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="xml" ContentType="application/xml"/>'
            '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
            + "".join(
                f'<Override PartName="/xl/worksheets/sheet{i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
                for i in range(1, len(sheets) + 1)
            )
            + "</Types>",
        )
        zf.writestr(
            "_rels/.rels",
            '<?xml version="1.0" encoding="UTF-8"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
            "</Relationships>",
        )
        zf.writestr(
            "xl/workbook.xml",
            '<?xml version="1.0" encoding="UTF-8"?>'
            '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            "<sheets>"
            + "".join(
                f'<sheet name="{escape(name)}" sheetId="{i}" r:id="rId{i}"/>'
                for i, (name, _) in enumerate(sheets, start=1)
            )
            + "</sheets></workbook>",
        )
        zf.writestr(
            "xl/_rels/workbook.xml.rels",
            '<?xml version="1.0" encoding="UTF-8"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            + "".join(
                f'<Relationship Id="rId{i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet{i}.xml"/>'
                for i in range(1, len(sheets) + 1)
            )
            + "</Relationships>",
        )
        for i, (_, rows) in enumerate(sheets, start=1):
            row_xml = []
            for r_idx, row in enumerate(rows, start=1):
                cells = []
                for c_idx, val in enumerate(row):
                    col = ""
                    n = c_idx
                    while True:
                        col = chr(ord("A") + (n % 26)) + col
                        n = n // 26 - 1
                        if n < 0:
                            break
                    ref = f"{col}{r_idx}"
                    if isinstance(val, (int, float)):
                        cells.append(f'<c r="{ref}"><v>{val}</v></c>')
                    else:
                        cells.append(f'<c r="{ref}" t="inlineStr"><is><t>{escape(str(val))}</t></is></c>')
                row_xml.append(f'<row r="{r_idx}">{"".join(cells)}</row>')
            zf.writestr(
                f"xl/worksheets/sheet{i}.xml",
                '<?xml version="1.0" encoding="UTF-8"?>'
                '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
                f'<sheetData>{"".join(row_xml)}</sheetData></worksheet>',
            )
    return buf.getvalue()


S = "SRSalesProcedure1405"
FS = chr(31)
SUP_COL = COLS.index("SR[Superviser]")
VCODE_COL = COLS.index("SR[VisitorCode]")
VNAME_COL = COLS.index("SR[Visitor]")
NAME_COL = COLS.index("SR[ProductName]")
PCODE_COL = COLS.index("SR[ProductCodeOrginal]")
BRAND_COL = COLS.index("SR[Brand]")
MANTAGHE_COL = COLS.index("SR[Mantaghe]")


def _row(inv, cust, qty, branch, sup, vcode, vname, ucode, brand, region, rial="1000000"):
    line = make_row(S, inv, cust, rial, qty, branch=branch, ucode=ucode, date="1405/08/01")
    vals = line.split(FS)
    vals[SUP_COL] = sup
    vals[VCODE_COL] = vcode
    vals[VNAME_COL] = vname
    vals[NAME_COL] = f"کالا {ucode}"
    vals[PCODE_COL] = ucode
    vals[BRAND_COL] = brand
    vals[MANTAGHE_COL] = region
    return FS.join(vals)


@pytest.fixture()
def env(tmp_path, monkeypatch):
    rows = [
        _row("1", "C1", "10", "شعبه اصفهان", "سرپرست ۱", "310", "ویزیتور ۱", "P1", "کوپا", "اصفهان", "1000000"),
        _row("2", "C2", "20", "شعبه تهران", "سرپرست ۲", "410", "ویزیتور ۲", "P2", "بن مانو", "تهران", "2000000"),
    ]
    c = build_client(
        tmp_path,
        monkeypatch,
        {"sr_kg_140508": rows},
        product=product_tsv(("P1", "گروه ویفر", "کوپا ویفر", "", "1"), ("P2", "گروه قهوه", "بن مانو قهوه", "", "1")),
    )
    return c


def test_upload_personnel_and_cascading_filters(env):
    xlsx = _build_xlsx([(
        "Sheet1",
        [
            ["شعبه", "Line", "کد ویزیتوری", "VIS.VIS", "نام سرپرست", "رئیس فروش", "مدیر شعبه", "مدیر ناحیه "],
            ["شعبه اصفهان", "لاین سوپرمارکت", "310", "ویزیتور ۱", "سرپرست ۱", "-", "مدیر شعبه اصفهان", "مدیر ناحیه ۱"],
            ["شعبه تهران", "لاین سوپرمارکت", "410", "ویزیتور ۲", "سرپرست ۲", "رئیس فروش تهران", "مدیر شعبه تهران", "مدیر ناحیه ۲"],
        ],
    )])
    up = env.post("/api/admin/uploads/personnel?filename=پرسنل%2014050916.xlsx", content=xlsx)
    assert up.status_code == 200, up.text
    body = up.json()
    assert body["ok"] is True
    assert body["rows"] == 2

    # Data health reports personnel.tsv as loaded
    dh = env.get("/api/data-health").json()
    cats = {x["category"]: x for x in dh["manual_uploads"]}
    assert "personnel" in cats
    assert cats["personnel"]["status"] == "loaded"
    assert cats["personnel"]["row_count"] == 2

    # Unfiltered options include both regional managers and effective branch managers (sales_chief with branch_manager fallback)
    f_all = env.get("/api/filters", params={"core": "kg"}).json()
    assert set(f_all["regional_manager"]) == {"مدیر ناحیه ۱", "مدیر ناحیه ۲"}
    assert set(f_all["manager"]) == {"مدیر شعبه اصفهان", "رئیس فروش تهران"}

    # Selecting مدیر ناحیه ۱ cascades to مدیر شعبه اصفهان, سرپرست ۱, برند کوپا, شهر اصفهان
    f_reg1 = env.get("/api/filters", params={"core": "kg", "regional_manager": "مدیر ناحیه ۱"}).json()
    assert f_reg1["manager"] == ["مدیر شعبه اصفهان"]
    assert f_reg1["supervisor"] == ["سرپرست ۱"]
    assert f_reg1["branch"] == ["شعبه اصفهان"]
    assert f_reg1["brand"] == ["کوپا"]
    assert f_reg1["main_group"] == ["گروه ویفر"]

    # Overview respects regional_manager and manager (including sales_chief) filters
    ov = env.get("/api/overview", params={"core": "kg", "regional_manager": "مدیر ناحیه ۱"}).json()
    assert ov["sum_rial_vat"] == 1000000
    ov_sc = env.get("/api/overview", params={"core": "kg", "manager": "رئیس فروش تهران"}).json()
    assert ov_sc["sum_rial_vat"] == 2000000

    # Selecting brand='بن مانو' cascades back to مدیر ناحیه ۲ & رئیس فروش تهران
    f_brand = env.get("/api/filters", params={"core": "kg", "brand": "بن مانو"}).json()
    assert f_brand["regional_manager"] == ["مدیر ناحیه ۲"]
    assert f_brand["manager"] == ["رئیس فروش تهران"]
    assert f_brand["supervisor"] == ["سرپرست ۲"]


def test_upload_target_conflict_and_overwrite(env):
    xlsx = _build_xlsx([(
        "هدف نهایی",
        [
            ["شعبه", "Line", "TargetCategory", "گروه", "کد ویزیتوری", "VIS.VIS", "هدف ریالی تارگت کتگوری", "نام سرپرست", "نام مدیر"],
            ["شعبه اصفهان", "لاین سوپرمارکت", "ویفر", "گروه ویفر", "310", "ویزیتور ۱", 50000000, "سرپرست ۱", "مدیر شعبه اصفهان"],
        ],
    )])
    first = env.post("/api/admin/uploads/targets?filename=Target.09.xlsx", content=xlsx)
    assert first.status_code == 200, first.text
    assert first.json()["rows"] == 1

    conflict = env.post("/api/admin/uploads/targets?filename=Target.09.xlsx", content=xlsx)
    assert conflict.status_code == 409

    overwritten = env.post("/api/admin/uploads/targets?filename=Target.09.xlsx&overwrite=true", content=xlsx)
    assert overwritten.status_code == 200
    assert overwritten.json()["rows"] == 1


def test_upload_products_handles_whitespace_cells(env):
    xlsx = _build_xlsx([
        (
            "Product",
            [
                [
                    "UniqueProductCode", "ProductCode", "گروه کالای اصلی", "ProductCategory",
                    "TargetCategory", "Brand", "ProductType", "SalesUnit", "SalesUnitMultiplyer",
                    "تعداد در کارتن", "تعداد در کارتن مادر", "Packaging", "SupplyPackageMultiplier",
                    "SalesQTY", "ProductName", "SystemName",
                ],
                [
                    "UP1", "P1", "گروه ویفر", "ویفر",
                    "ویفر", "کوپا", "ویفر", "   ", 1,
                    12, 12, "   ", 1,
                    1, "ویفر تست", "ویفر تست",
                ],
            ],
        ),
        (
            "SalesUnit",
            [
                ["SalesUnit", "SalesUnitCode", "Column3", "ضریب", "Column5", "353"],
                ["کارتن", "1", "   ", 1, "   ", "   "],
            ],
        ),
    ])
    res = env.post("/api/admin/uploads/products?filename=Product.xlsx", content=xlsx)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["ok"] is True
    assert body["rows"] == 1
    with db.connect(read_only=True) as con:
        assert con.execute("SELECT COUNT(*) FROM dim_product WHERE unique_product_code='UP1'").fetchone()[0] == 1
