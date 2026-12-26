"""Regression cases for normalized sales units and atomic staging."""
import duckdb
import pytest

from app import ingest


def _units(path, reverse=False):
    rows = ["قوطي\x1f308\x1f", "قوطی\x1f093\x1f2"]
    path.write_text("\x1f".join(ingest.SALESUNIT_MAP) + "\x1e" +
                    "\x1e".join(reversed(rows) if reverse else rows), encoding="utf-8")


@pytest.mark.parametrize("reverse", [True, False])
def test_aliases_exact_fallback_and_idempotence(tmp_path, reverse):
    path = tmp_path / "salesunit.tsv"
    _units(path, reverse)
    with duckdb.connect() as con:
        ingest.initialize(con)
        ingest.ingest_salesunit(con, path)
        assert sorted(con.sql("select unit_code from dim_sales_unit").fetchall()) == [("093",), ("308",)]
        con.execute("""INSERT INTO dim_product(unique_product_code, product_code, sales_unit, sales_unit_multiplier)
                       VALUES ('A093','A','قوطی','6'), ('A2','A','کارتن','2'),
                              ('B093','B','قوطی','4'),('B308','B','قوطي','7'), ('C','C','واحد',NULL)""")
        con.execute("""INSERT INTO fact_sales(chunk_id,product_code,main_unit,unique_product_code,qty,unit_multiplier)
                       VALUES ('1','A','قوطي','A308',2,1), ('2','A','قوطی','A2',2,1),
                              ('3','B','قوطی',NULL,2,1), ('4','C','واحد','C',10,5),
                              ('5','A','قوطی',NULL,2,1)""")
        for _ in range(2):
            ingest.apply_product_groups(con, ['1','2','3','4'])
            assert con.sql("select unique_product_code,qty,unit_multiplier from fact_sales order by chunk_id").fetchall() == [
                ('A093',12,6), ('A2',4,2), (None,2,1), ('C',10,5), (None,2,1)]


@pytest.mark.parametrize("value", ["0", "-2", "NaN", "inf", "wrong"])
def test_invalid_product_preserves_live_database(tmp_path, monkeypatch, value):
    db = tmp_path / "sales.duckdb"
    monkeypatch.setattr(ingest.config, "DB_PATH", db)
    with duckdb.connect(str(db)) as con:
        ingest.initialize(con)
        con.execute("INSERT INTO fact_sales(unique_product_code,qty,unit_multiplier) VALUES ('A',12,6)")
    before = db.read_bytes()
    values = {'unique_product_code':'A', 'sales_unit_multiplier':value}
    (tmp_path/'product.tsv').write_text("\x1f".join(ingest.PRODUCT_MAP) + "\x1e" +
        "\x1f".join(values.get(c, '') for c in ingest.PRODUCT_MAP.values()), encoding='utf-8')
    with pytest.raises(ValueError, match="multiplier"):
        ingest.ingest_all(tmp_path)
    assert db.read_bytes() == before
    assert not (tmp_path/'sales_ingest_staging.duckdb').exists()

def test_inventory_uses_unique_product_and_unit():
    from app import inventory_sync

    with duckdb.connect() as con:
        ingest.initialize(con)
        con.execute("""INSERT INTO dim_product(unique_product_code,product_code,sales_unit,sales_unit_multiplier)
                       VALUES ('A93','A','قوطی','6'), ('B93','B','قوطی','2'), ('B308','B','قوطي','3')""")
        con.execute("INSERT INTO dim_sales_unit VALUES ('قوطی','308',1),('قوطی','93',1)")
        rows = [dict(product_code=code, main_unit='قوطي', on_hand=2) for code in ('A','B')]
        inventory_sync.stage_inventory_rows(con, rows, 'kg', 'kg', 'now')
        assert con.sql("SELECT product_code, on_hand_carton FROM fact_inventory_staging ORDER BY 1").fetchall() == [
            ('A',12), ('B',2)]


def test_legacy_reapply_once_with_unchanged_files(tmp_path, monkeypatch):
    db = tmp_path / "sales.duckdb"
    monkeypatch.setattr(ingest.config, "DB_PATH", db)
    units = tmp_path / 'salesunit.tsv'
    _units(units)
    with duckdb.connect(str(db)) as con:
        ingest.initialize(con)
        ingest.ingest_salesunit(con, units)
        con.execute("DELETE FROM dim_sales_unit WHERE unit_code='093'")
        con.execute("""INSERT INTO dim_product(unique_product_code,product_code,sales_unit_multiplier)
                       VALUES ('A093','A','6')""")
        con.execute("""INSERT INTO fact_sales(product_code,main_unit,unique_product_code,qty,unit_multiplier)
                       VALUES ('A','قوطی','A308',2,1)""")
    assert ingest.ingest_all(tmp_path)[0]['status'] == 'loaded'
    assert ingest.ingest_all(tmp_path)[0]['status'] == 'skipped'
    with duckdb.connect(str(db), read_only=True) as con:
        assert con.sql('SELECT unique_product_code,qty FROM fact_sales').fetchone() == ('A093',12)


def test_malformed_unit_row_rejected(tmp_path):
    path = tmp_path / 'salesunit.tsv'
    path.write_text("\x1f".join(ingest.SALESUNIT_MAP) + "\x1eunit", encoding="utf-8")
    with duckdb.connect() as con:
        ingest.initialize(con)
        with pytest.raises(ValueError, match="fields"):
            ingest.ingest_salesunit(con, path)


def test_numeric_factor_is_validated():
    from app.sales_units import positive_factor

    with pytest.raises(ValueError, match="multiplier"):
        positive_factor(0, 'abc')
    with duckdb.connect() as con:
        ingest.initialize(con)
        con.execute("ALTER TABLE dim_product ALTER sales_unit_multiplier TYPE DOUBLE")
        con.execute("INSERT INTO dim_product(unique_product_code,sales_unit_multiplier) VALUES ('D',2)")
        con.execute("INSERT INTO fact_sales(unique_product_code,qty) VALUES ('D',5)")
        ingest.apply_product_groups(con)
        assert con.sql("SELECT qty FROM fact_sales").fetchone() == (10,)


@pytest.mark.parametrize("factor", [-2.0, float("nan"), float("inf"), float("-inf")])
def test_bad_stored_factor_blocks_only_selected_chunks(factor):
    with duckdb.connect() as con:
        ingest.initialize(con)
        con.execute("INSERT INTO dim_product(unique_product_code,sales_unit_multiplier) VALUES ('D','3')")
        con.execute("""INSERT INTO fact_sales(chunk_id,unique_product_code,qty,unit_multiplier)
                       VALUES ('bad','D',4,?),('legacy','D',4,NULL),('legacy','D',4,0)""", [factor])
        ingest.apply_product_groups(con, ['legacy'])
        assert con.sql("SELECT qty,unit_multiplier FROM fact_sales WHERE chunk_id='legacy'").fetchall() == [
            (12,3), (12,3)]
        with pytest.raises(ValueError, match="stored unit multiplier"):
            ingest.apply_product_groups(con, ['bad'])
        assert con.sql("SELECT qty FROM fact_sales WHERE chunk_id='bad'").fetchone() == (4,)


def test_conversion_overflow_preserves_active_database(tmp_path, monkeypatch):
    db = tmp_path / 'old.duckdb'
    monkeypatch.setattr(ingest.config, 'DB_PATH', db)
    with duckdb.connect(str(db)) as con:
        ingest.initialize(con)
        con.execute("INSERT INTO dim_product(unique_product_code,sales_unit_multiplier) VALUES ('D','10')")
        con.execute("INSERT INTO fact_sales(unique_product_code,qty,unit_multiplier) VALUES ('D',1e308,1)")
    before = db.read_bytes()
    with pytest.raises(ValueError, match="non-finite quantity"):
        ingest.ingest_all(tmp_path)
    assert db.read_bytes() == before


def test_migration_with_delayed_salesunit_file(tmp_path, monkeypatch):
    db = tmp_path / "sales.duckdb"
    monkeypatch.setattr(ingest.config, "DB_PATH", db)
    units = tmp_path / "salesunit.tsv"
    _units(units)
    with duckdb.connect(str(db)) as con:
        ingest.initialize(con)
        ingest.ingest_salesunit(con, units)
        con.execute("DELETE FROM dim_sales_unit WHERE unit_code='093'")
    units.unlink()
    ingest.ingest_all(tmp_path)
    _units(units)
    assert ingest.ingest_all(tmp_path)[0]['status'] == 'loaded'
    with duckdb.connect(str(db), read_only=True) as con:
        assert con.sql("SELECT count(*) FROM dim_sales_unit").fetchone() == (2,)


def test_iter_records_streams_across_chunks_and_reports_rows(tmp_path):
    units = tmp_path / "salesunit.tsv"
    _units(units)
    recs = list(ingest._iter_records(units, chunk_size=5))
    assert len(recs) == 3
    db = tmp_path / "units.duckdb"
    with duckdb.connect(str(db)) as con:
        ingest.initialize(con)
        res = ingest.ingest_salesunit(con, units)
    assert res["status"] == "loaded"
    assert res["rows"] == 2
    assert res["units"] == 2

