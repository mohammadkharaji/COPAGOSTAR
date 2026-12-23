"""Exercise the real staged refresh against local DuckDB and a deterministic BI cursor."""
import re
from contextlib import nullcontext
from types import SimpleNamespace

import duckdb
import pytest

from app import bi_sync_service as sync, club


@pytest.fixture
def bi(tmp_path, monkeypatch):
    db = tmp_path / "active.duckdb"
    monkeypatch.setattr(sync.config, "DB_PATH", db)
    monkeypatch.setattr(sync, "STAGING_DB_PATH", tmp_path / "stage.duckdb")
    monkeypatch.setattr(sync, "STATUS_FILE", tmp_path / "status.json")
    monkeypatch.setattr(sync, "_acquire_file_lock", lambda: (tmp_path / "lock").open("w"))
    monkeypatch.setattr(sync, "chain_configured", lambda: True)
    monkeypatch.setattr(sync.inventory_sync, "extract_inventory_from_bi", lambda *args: 0)
    monkeypatch.setattr(club, "recompute_active_plans", lambda: None)
    with duckdb.connect(str(db)) as con:
        sync.ingest.initialize(con)
        con.execute("""INSERT INTO fact_sales (core, year_month, is_promo, is_return, rial_vat)
                       VALUES (?, '140412', false, false, 5), (?, '140412', true, false, 7),
                              (?, '140412', false, false, 9)""", [sync.CORE_KG, sync.CORE_KG, sync.CORE_CH])

    data = SimpleNamespace(db=db, queries=[], amounts={}, controls={})

    class Cursor:
        def __init__(self, core):
            self.core = core

        def execute(self, query):
            data.queries.append(query)
            table, ym = re.search(r"FROM dbo\.(\w+) WHERE MonthOfInsert = '(\d+)'", query).groups()
            kind = "promo" if "Promotion" in table else "return" if "Return" in table else "sale"
            key = (self.core, ym, kind)
            amount = data.amounts.get(key, {"sale": 100, "promo": 10, "return": None}[kind])
            self.control = data.controls.get(key, (int(amount is not None), amount or 0))
            row = dict.fromkeys(sync.SALES_SPEC)
            row.update(year_month=ym, rial_vat=amount, invoice_code="invoice", invoice_date=ym + "01")
            self.description = [(col,) for col in row]
            self.rows = [] if amount is None else [tuple(row.values())]

        def fetchone(self):
            return self.control

        def fetchmany(self, size):
            rows, self.rows = self.rows, []
            return rows

        def close(self):
            self.rows = []

    def engine(prefix="BI_DB"):
        core = "ch" if prefix == sync.CHAIN_PREFIX else "kg"
        raw = SimpleNamespace(cursor=lambda: Cursor(core))
        return SimpleNamespace(connect=lambda: nullcontext(SimpleNamespace(connection=raw)))

    monkeypatch.setattr(sync, "get_bi_engine", engine)
    return data


def test_year_boundary_uses_matching_views_and_allows_confirmed_empty_sources(bi):
    bi.amounts["kg", "140501", "return"] = -3
    bi.amounts["ch", "140501", "sale"] = None
    bi.amounts["ch", "140501", "promo"] = None
    result = sync.execute_bi_sync(["140412", "140501", "140501"])
    assert result["total_net_rial"] == 327
    assert len(bi.queries) == 2 * 2 * 3 * 2  # core, month, source, independent control + detail
    for query in bi.queries:
        year, month_year = re.search(r"dbo\.\w+?(\d{4}) WHERE MonthOfInsert = '(\d{4})", query).groups()
        assert year == month_year
    with duckdb.connect(str(bi.db), read_only=True) as con:
        assert con.execute("SELECT count(*), sum(rial_vat) FROM fact_sales").fetchone() == (7, 327)


@pytest.mark.parametrize("failure", ["lost_month", "lost_promo", "lost_core", "truncated", "offset", "missing_control"])
def test_partial_sync_preserves_active_database(bi, failure):
    key = ("kg", "140412", "sale")
    if failure == "lost_month":
        bi.amounts[key] = bi.amounts["kg", "140412", "promo"] = None
    elif failure == "lost_promo":
        bi.amounts["kg", "140412", "promo"] = None
    elif failure == "lost_core":
        for ym in ("140412", "140501"):
            bi.amounts["ch", ym, "sale"] = bi.amounts["ch", ym, "promo"] = None
    elif failure == "truncated":
        bi.controls[key] = (2, 100)
    elif failure == "offset":
        bi.controls[key] = (1, 110)
        bi.controls["ch", "140501", "sale"] = (1, 90)
    else:
        bi.controls[key] = None
    before = bi.db.read_bytes()
    with pytest.raises(ValueError, match="1404"):
        sync.execute_bi_sync(["140412", "140501"])
    assert bi.db.read_bytes() == before
    assert sync.read_status()["state"] == "failed"
    assert sync.read_status()["attempted_cores"] == ["kg", "ch"]
    assert not sync.STAGING_DB_PATH.exists()
    assert not sync._sync_lock.locked()


def test_failure_remains_scoped_until_same_core_succeeds(bi, monkeypatch):
    from app import api

    monkeypatch.setattr(api.rbac, "check_core", lambda core: None)
    monkeypatch.setattr(api.rbac, "require", lambda: SimpleNamespace(is_admin=False))
    sync.execute_bi_sync(["140412"])
    bi.amounts["kg", "140412", "sale"] = None
    with pytest.raises(ValueError, match="140412"):
        sync.execute_bi_sync(["140412"], only="kg")
    assert api.bi_sync_status("ch")["state"] == "idle"
    kg = api.bi_sync_status("kg")
    assert kg["state"] == "failed" and kg["last_successful_sync"]
    assert "140412" not in kg["message"] and "error" not in kg
    sync.execute_bi_sync(["140412"], only="ch")
    assert api.bi_sync_status("kg")["state"] == "failed"
    bi.amounts.clear()
    sync.execute_bi_sync(["140412"], only="kg")
    assert api.bi_sync_status("kg")["state"] == "idle"


def test_invalid_unit_rejects_bi_staging(bi):
    with duckdb.connect(str(bi.db)) as con:
        con.execute("INSERT INTO dim_product(unique_product_code,sales_unit_multiplier) VALUES ('D','NaN')")
    before = bi.db.read_bytes()
    with pytest.raises(ValueError, match="multiplier"):
        sync.execute_bi_sync(["140412"])
    assert bi.db.read_bytes() == before
    assert not sync.STAGING_DB_PATH.exists()


def test_bi_migrates_legacy_unit_columns(bi):
    with duckdb.connect(str(bi.db)) as con:
        con.execute("DROP TABLE dim_sales_unit")
        con.execute("ALTER TABLE dim_product DROP COLUMN sales_unit")
        con.execute("ALTER TABLE dim_product DROP COLUMN sales_unit_multiplier")
    sync.execute_bi_sync(["140412"])
    with duckdb.connect(str(bi.db), read_only=True) as con:
        assert con.sql("SELECT DISTINCT unit_multiplier FROM fact_sales").fetchall() == [(1.0,)]
        assert len(con.sql('SELECT * FROM fact_sales').columns) == 46
