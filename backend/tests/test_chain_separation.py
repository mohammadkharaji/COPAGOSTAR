"""Chain (ch) is a separate unit from kg: its BI sync status is kept per core and never mixed into kg's."""
import json

import pytest

try:
    from app import bi_sync_service
except ImportError:
    from backend.app import bi_sync_service


@pytest.fixture
def status_file(tmp_path, monkeypatch):
    path = tmp_path / "bi_sync_status.json"
    monkeypatch.setattr(bi_sync_service, "STATUS_FILE", path)
    return path


def test_intermediate_status_writes_keep_per_core_blocks(status_file):
    status_file.write_text(json.dumps({
        "state": "idle",
        "cores": {"ch": {"last_successful_sync": "2026-12-01T10:00:00", "max_invoice_date": "1405/09/10"}},
    }), encoding="utf-8")

    bi_sync_service.write_status("running", step=1, total_steps=4)

    status = bi_sync_service.read_status()
    assert status["state"] == "running"
    assert status["cores"]["ch"]["last_successful_sync"] == "2026-12-01T10:00:00"


def test_write_status_without_prior_file_has_empty_core_blocks(status_file):
    bi_sync_service.write_status("running")

    assert json.loads(status_file.read_text(encoding="utf-8"))["cores"] == {}


# ---------- API-level separation: filters, club / visitor guard, per-core data health ----------
from test_api import build_client, make_row  # noqa: E402

from app.schema import PERSONNEL_COLS, PERSONNEL_FILE  # noqa: E402

KG_ONLY = "این بخش فقط برای هسته کوپا گستر فعال است"
CHAIN = "زنجیره ای"


def _chain_row(*args, **kwargs):
    return make_row(*args, **kwargs).replace("کوپا گستر", CHAIN)


@pytest.fixture()
def api_client(tmp_path, monkeypatch):
    rows = [
        make_row("SRSalesProcedure1405", "1", "A", "1000", "10", vcode="11", vname="علی", sup="سرپرست کیجی"),
        make_row("SRSalesProcedure1405", "2", "B", "500", "5", vcode="12", vname="رضا", sup="سرپرست کیجی"),
    ]
    c = build_client(tmp_path, monkeypatch, {"sr_kg_140507": rows})
    person = dict(zip(PERSONNEL_COLS, ["شعبه تهران", "", "11", "علی", "سرپرست کیجی", "رئیس فروش", "مدیر شعبه",
                                       "مدیر منطقه کیجی"]))
    (tmp_path / "raw" / PERSONNEL_FILE).write_text(
        "\x1f".join(PERSONNEL_COLS) + "\x1e" + "\x1f".join(person[k] for k in PERSONNEL_COLS) + "\x1e", encoding="utf-8")
    from app import ingest
    ingest.ingest_all(tmp_path / "raw")
    return c


def test_filters_chain_does_not_borrow_kg_personnel_hierarchy(api_client):
    kg = api_client.get("/api/filters?core=kg").json()
    assert kg["regional_manager"] == ["مدیر منطقه کیجی"]
    assert kg["manager"] == ["رئیس فروش"]

    ch = api_client.get("/api/filters?core=ch").json()
    assert ch["regional_manager"] == []
    assert ch["manager"] == []


def test_breakdown_chain_does_not_join_kg_regional_manager(api_client):
    kg = api_client.get("/api/breakdown?core=kg&by=regional_manager").json()
    assert any(r["key"] == "مدیر منطقه کیجی" for r in kg), f"kg={kg}"

    ch = api_client.get("/api/breakdown?core=ch&by=regional_manager").json()
    assert ch == []


@pytest.mark.parametrize("path", [
    "/api/club/visitor/plans?core={core}",
    "/api/club/visitor/egm/profile?code=11&core={core}",
    "/api/admin/club/visitor/overrides?core={core}",
    "/api/visitors?core={core}",
    "/api/visitor/11?core={core}",
])
def test_club_and_visitor_routes_reject_chain_core(api_client, path):
    ch = api_client.get(path.format(core="ch"))
    assert ch.status_code == 400 and ch.json()["detail"] == KG_ONLY

    kg = api_client.get(path.format(core="kg"))
    assert kg.json().get("detail") != KG_ONLY


def test_club_plan_creation_rejects_chain_core(api_client):
    r = api_client.post("/api/club/visitor/plans", json={
        "name": "طرح زنجیره", "core": "ch", "start_key": 14050701, "end_key": 14050730, "rial_per_point": 1000})
    assert r.status_code == 400 and r.json()["detail"] == KG_ONLY


def test_data_health_per_core_counts(api_client):
    assert api_client.get("/api/data-health").json()["rows"] == 2
    kg = api_client.get("/api/data-health?core=kg").json()
    assert kg["rows"] == 2 and isinstance(kg["bi_core"], dict)
    ch = api_client.get("/api/data-health?core=ch").json()
    assert ch["rows"] == 0 and ch["bi_core"] == {}
    assert "manual_uploads" in ch
    bad = api_client.get("/api/data-health?core=xx")
    assert bad.status_code == 400 and bad.json()["detail"] == "هسته نامعتبر است"


def test_health_date_by_core_and_bi_configured_flag(api_client, monkeypatch):
    h = api_client.get("/api/health").json()
    assert h["last_data_date_by_core"] == {"kg": "1405/07/18", "ch": None}

    monkeypatch.setenv("CHAIN_BI_DB_HOST", "10.0.0.5")
    s_ch = api_client.get("/api/bi-sync/status?core=ch").json()
    assert s_ch["configured"] is True

    monkeypatch.delenv("CHAIN_BI_DB_HOST", raising=False)
    s_ch_off = api_client.get("/api/bi-sync/status?core=ch").json()
    assert s_ch_off["configured"] is False
    assert api_client.get("/api/bi-sync/status?core=kg").json()["configured"] is True
