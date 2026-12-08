"""Chain (زنجیره‌ای) BI source: optional second SQL Server, separate credentials, core 'ch'."""
import inspect
import urllib.parse

import pyodbc
import pytest

try:
    from app import bi_sync_service as bss, config
except ImportError:  # pragma: no cover - repo-root import style
    from backend.app import bi_sync_service as bss, config

KG_SOURCES = {
    "SRSalesProcedure1405": (bss.SALES_SPEC, False, False),
    "SRPromotionsProcedure1405": (bss.PROMO_SPEC, True, False),
    "SRDatedSalesReturnProcedurewithVAT1405": (bss.RETURNS_SPEC, False, True),
}
CHAIN_ENV = {
    "CHAIN_BI_DB_HOST": "chain.example.net", "CHAIN_BI_DB_PORT": "1433", "CHAIN_BI_DB_NAME": "BI_Chain",
    "CHAIN_BI_DB_USER": "Chain", "CHAIN_BI_DB_PASSWORD": "pw#1&2",
}
KG_ENV = {
    "BI_DB_HOST": "kg.example.net", "BI_DB_PORT": "1433", "BI_DB_NAME": "BI-WebDashboard",
    "BI_DB_USER": "coopa", "BI_DB_PASSWORD": "kgsecret",
}


def _odbc_string(engine) -> str:
    return urllib.parse.unquote_plus(engine.url.query["odbc_connect"])


@pytest.fixture
def freetds(monkeypatch):
    monkeypatch.setattr(pyodbc, "drivers", lambda: ["FreeTDS"])


def test_chain_engine_connects_to_chain_host_with_its_own_credentials(monkeypatch, freetds):
    monkeypatch.setattr(bss, "_read_env", lambda: CHAIN_ENV)

    text = _odbc_string(bss.get_bi_engine(bss.CHAIN_PREFIX))

    assert "SERVER=chain.example.net" in text
    assert "DATABASE=BI_Chain" in text
    assert "UID=Chain" in text
    assert "PWD={pw#1&2}" in text
    assert "DSN=BI_SQL" not in text
    assert "kg.example.net" not in text


def test_kg_engine_keeps_the_odbc_dsn(monkeypatch, freetds):
    monkeypatch.setattr(bss, "_read_env", lambda: KG_ENV)

    text = _odbc_string(bss.get_bi_engine())

    assert "DSN=BI_SQL" in text
    assert "UID=coopa" in text


def test_chain_engine_names_the_missing_chain_settings(monkeypatch, freetds):
    monkeypatch.setattr(bss, "_read_env", lambda: {"CHAIN_BI_DB_HOST": "chain.example.net"})

    with pytest.raises(RuntimeError, match="CHAIN_BI_DB_NAME"):
        bss.get_bi_engine(bss.CHAIN_PREFIX)


def test_chain_is_not_configured_without_its_host(monkeypatch):
    monkeypatch.setattr(bss, "_read_env", lambda: KG_ENV)

    assert bss.chain_configured() is False


def test_core_sources_is_kg_only_when_chain_is_not_configured(monkeypatch):
    monkeypatch.setattr(bss, "_read_env", lambda: KG_ENV)
    monkeypatch.setattr(bss, "get_bi_engine", lambda prefix="BI_DB": f"engine:{prefix}")

    cores = bss._core_sources(KG_SOURCES)

    assert [(name, key) for name, key, _engine, _sources in cores] == [(config.CORES["kg"], "kg")]


def test_core_sources_adds_chain_core_with_absent_columns_as_null(monkeypatch):
    monkeypatch.setattr(bss, "_read_env", lambda: {**KG_ENV, **CHAIN_ENV})
    monkeypatch.setattr(bss, "get_bi_engine", lambda prefix="BI_DB": f"engine:{prefix}")

    cores = bss._core_sources(KG_SOURCES)
    (kg_name, kg_key, kg_engine, kg_sources), (ch_name, ch_key, ch_engine, ch_sources) = cores

    assert (kg_name, kg_key, kg_engine) == (config.CORES["kg"], "kg", "engine:BI_DB")
    assert (ch_name, ch_key, ch_engine) == (config.CORES["ch"], "ch", f"engine:{bss.CHAIN_PREFIX}")
    # kg keeps its exact specs; the chain tables lack these columns, so they read as NULL there.
    assert kg_sources["SRSalesProcedure1405"][0]["grade"] == bss.SALES_SPEC["grade"]
    assert ch_sources["SRSalesProcedure1405"][0]["grade"] == "NULL"
    assert ch_sources["SRSalesProcedure1405"][0]["account_class"] == "NULL"
    assert ch_sources["SRSalesProcedure1405"][0]["group_name"] == bss.SALES_SPEC["group_name"]
    assert ch_sources["SRPromotionsProcedure1405"][0]["grade"] == "NULL"
    assert ch_sources["SRDatedSalesReturnProcedurewithVAT1405"][0]["group_name"] == "NULL"
    assert ch_sources["SRDatedSalesReturnProcedurewithVAT1405"][0]["rial_vat"] == bss.RETURNS_SPEC["rial_vat"]
    assert ch_sources["SRDatedSalesReturnProcedurewithVAT1405"][1:] == (False, True)


def test_env_reader_loads_the_chain_file_and_chain_keys():
    assert "/etc/sr/bi_chain.env" in inspect.getsource(bss._read_env)
    assert "CHAIN_BI_DB_PASSWORD" in bss._BI_ENV_KEYS
    assert "BI_DB_PASSWORD" in bss._BI_ENV_KEYS


def test_chain_only_run_builds_no_kg_engine(monkeypatch):
    monkeypatch.setattr(bss, "_read_env", lambda: {**KG_ENV, **CHAIN_ENV})
    built = []
    monkeypatch.setattr(bss, "get_bi_engine", lambda prefix="BI_DB": built.append(prefix) or f"engine:{prefix}")

    cores = bss._core_sources(KG_SOURCES, "ch")

    assert [key for _name, key, _engine, _sources in cores] == ["ch"]
    assert built == [bss.CHAIN_PREFIX]


def test_chain_only_run_fails_clearly_when_chain_is_not_configured(monkeypatch):
    monkeypatch.setattr(bss, "_read_env", lambda: KG_ENV)

    with pytest.raises(RuntimeError, match="CHAIN_BI_DB_HOST"):
        bss._core_sources(KG_SOURCES, "ch")
