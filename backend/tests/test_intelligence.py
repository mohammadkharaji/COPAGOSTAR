"""Unit tests for Phase 3 Predictive Intelligence & Executive Digest APIs."""
from __future__ import annotations

import duckdb
from app import intelligence


def _seed_sales_db():
    con = duckdb.connect(":memory:")
    con.execute(
        """
        CREATE TABLE fact_sales (
            core VARCHAR,
            branch VARCHAR,
            customer_code VARCHAR,
            customer_name VARCHAR,
            product_code VARCHAR,
            product_name VARCHAR,
            brand VARCHAR,
            jdate_key BIGINT,
            rial_vat DOUBLE,
            is_return BOOLEAN,
            is_promo BOOLEAN
        )
        """
    )
    # Branch A: 6 historical days of 100M, then latest day drops to 40M (60% drop -> high severity)
    for idx, jk in enumerate([14050801, 14050802, 14050803, 14050804, 14050805, 14050806]):
        con.execute(
            "INSERT INTO fact_sales VALUES ('kg','تهران','C1','مشتری ۱','P1','کالا ۱','اوکوپا',?,100000000,FALSE,FALSE)",
            [jk],
        )
    con.execute(
        "INSERT INTO fact_sales VALUES ('kg','تهران','C1','مشتری ۱','P1','کالا ۱','اوکوپا',14050807,40000000,FALSE,FALSE)"
    )
    return con


def test_compute_anomalies_detects_branch_drop():
    con = _seed_sales_db()
    try:
        items = intelligence.compute_anomalies(con, "kg")
        assert len(items) >= 1
        drop = next(a for a in items if a["kind"] == "sales_drop")
        assert drop["branch"] == "تهران"
        assert drop["severity"] == "high"
        assert drop["metric_pct"] == 60.0
    finally:
        con.close()


def test_digest_config_roundtrip(tmp_path, monkeypatch):
    monkeypatch.setattr(intelligence, "DATA_DIR", tmp_path)
    cfg = intelligence.update_digest_config(
        {
            "enabled": True,
            "frequency": "weekly",
            "schedule_hour": 9,
            "core": "ch",
            "recipients": "ceo@amadehlaziz.com; sales@amadehlaziz.com",
        }
    )
    assert cfg["enabled"] is True
    assert cfg["frequency"] == "weekly"
    assert cfg["schedule_hour"] == 9
    assert cfg["core"] == "ch"
    assert cfg["recipients"] == ["ceo@amadehlaziz.com", "sales@amadehlaziz.com"]
    reloaded = intelligence.load_digest_config()
    assert reloaded["recipients"] == ["ceo@amadehlaziz.com", "sales@amadehlaziz.com"]
