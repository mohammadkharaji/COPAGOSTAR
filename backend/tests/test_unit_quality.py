import json

import duckdb
import pytest
from fastapi import HTTPException

from app import api, business_managers, diagnostics, ingest, rbac
from app.config import CORES


@pytest.fixture
def sales(monkeypatch):
    with duckdb.connect(":memory:") as con:
        con.execute(ingest.FACT_DDL)
        con.execute(ingest.PRODUCT_DDL)
        con.execute(ingest.SALESUNIT_DDL)
        con.execute("""INSERT INTO dim_product
            (unique_product_code, product_code, sales_unit, sales_unit_multiplier) VALUES
            ('a', 'p', 'قوطي', '2'), ('b', 'p', 'قوطی', '3'),
            ('c', 'q', 'عدد', NULL), ('d', 'r', 'عدد', 'NaN'),
            ('e', 's', 'عدد', 'bad'), ('f', 't', 'عدد', '0')""")
        con.executemany("""INSERT INTO fact_sales
            (core, branch, unique_product_code, product_code, main_unit, unit_multiplier)
            VALUES (?, ?, ?, ?, ?, ?)""", [
                (CORES['kg'], 'east', 'a', 'p', 'قوطی', 2),
                (CORES['kg'], 'east', 'x', 'p', 'قوطی', 1),
                (CORES['kg'], 'east', 'x', 'p', 'قوطی', 1),
                (CORES['kg'], 'west', 'c', 'q', 'عدد', 1),
                (CORES['ch'], 'east', 'b', 'p', 'قوطی', 1),
                (CORES['ch'], 'east', 'd', 'r', 'عدد', 1),
                (CORES['ch'], 'east', 'e', 's', 'عدد', 1),
                (CORES['ch'], 'east', 'f', 't', 'عدد', 1),
                (CORES['ch'], 'east', 'a', 'p', 'قوطی', -1),
            ])
        cache = {}
        monkeypatch.setattr(api, 'cache_get', cache.get)
        monkeypatch.setattr(api, 'cache_set', cache.__setitem__)
        monkeypatch.setattr(api, '_con', con.cursor)
        monkeypatch.setattr(business_managers, 'bm_health_summary', lambda _: {})
        monkeypatch.setattr(diagnostics, 'get_data_health_service_alert', lambda _: None)
        monkeypatch.setattr(api.bi_sync_service, 'read_status', lambda: {})
        yield con


def report(core=None, branches=('east',), cores=('kg', 'ch')):
    user = rbac.Principal('tester', 'quality', False, ('health',), cores, 'branch', branches)
    token = rbac.CURRENT.set(user)
    try:
        result = api.data_health(core)
        assert result['rows'] == result['unit_quality']['rows']
        return result['unit_quality']
    finally:
        rbac.CURRENT.reset(token)


def test_quality_no_fanout_and_scoped_cache(sales):
    assert report('kg') == dict(available=True, rows=3, unmatched_rows=2, unmatched_keys=1,
                                ambiguous_rows=2, invalid_multiplier_rows=0,
                                missing_multiplier_rows=0, mismatched_multiplier_rows=0)
    assert report('kg', branches=('west',))['missing_multiplier_rows'] == 1
    chain = report('ch')
    assert chain['rows'] == 5
    assert chain['invalid_multiplier_rows'] == 4
    assert chain['mismatched_multiplier_rows'] == 1
    assert report()['rows'] == 8
    assert report(cores=('kg',))['rows'] == 3
    with pytest.raises(HTTPException) as exc:
        report('ch', cores=('kg',))
    assert exc.value.status_code == 403


def test_legacy_unit_alias_ambiguity_and_duplicate_dimension(sales):
    sales.execute("INSERT INTO dim_product SELECT * FROM dim_product WHERE unique_product_code='a'")
    sales.execute("UPDATE dim_product SET sales_unit=NULL, unique_product_code='p93' WHERE unique_product_code='b'")
    sales.execute("INSERT INTO dim_sales_unit VALUES ('قوطي', '93', 1)")
    counts = report('kg')
    assert counts['rows'] == 3
    assert counts['ambiguous_rows'] == 2
    assert counts['unmatched_rows'] == 2


def test_empty_scope_no_details(sales):
    counts = report(branches=())
    assert counts['available']
    assert all(v == 0 for k, v in counts.items() if k != 'available')


def test_health_cache_refreshes_disk_status_and_invalidates_on_db_change(sales, monkeypatch, tmp_path):
    from app import config

    version = [1]
    cache = {}
    opens = []

    def connect():
        opens.append(version[0])
        return sales.cursor()

    monkeypatch.setattr(api, '_con', connect)
    monkeypatch.setattr(api, 'db_version', lambda: version[0])
    monkeypatch.setattr(config, 'RAW_DIR', tmp_path)
    # Exercise the list and dictionary shapes received after a Redis round trip.
    monkeypatch.setattr(api, 'cache_set', lambda key, value: cache.update({key: json.loads(json.dumps(value))}))
    monkeypatch.setattr(api, 'cache_get', cache.get)
    token = rbac.CURRENT.set(rbac.Principal('tester', 'quality', False, ('health',), ('kg',), 'branch', ('east',)))
    try:
        first = api.data_health('kg')
        (tmp_path / 'product.tsv').write_text('updated', encoding='utf-8')
        second = api.data_health('kg')
        assert first['manual_uploads'] == []
        assert second['manual_uploads'][0]['status'] == 'pending'
        assert first['rows'] == second['rows'] == 3
        assert opens == [1]
        sales.execute('DELETE FROM fact_sales')
        version[0] += 1
        assert api.data_health('kg')['rows'] == 0
        assert opens == [1, 2]
    finally:
        rbac.CURRENT.reset(token)


def test_numeric_product_factor(sales):
    sales.execute("ALTER TABLE dim_product ALTER sales_unit_multiplier TYPE DOUBLE "
                  "USING try_cast(sales_unit_multiplier AS DOUBLE)")
    assert report('ch')['mismatched_multiplier_rows'] == 1


@pytest.mark.parametrize('ddl', ['DROP TABLE dim_product',
                                 'DROP TABLE dim_sales_unit',
                                 'ALTER TABLE fact_sales DROP unit_multiplier',
                                 'ALTER TABLE dim_product DROP sales_unit_multiplier'])
def test_legacy_quality_unavailable(sales, ddl):
    sales.execute(ddl)
    assert report()['available'] is False
