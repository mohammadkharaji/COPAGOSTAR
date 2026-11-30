"""Tests for Overview carton conversion using Product.xlsx carton counts."""
from __future__ import annotations

import duckdb

from app.carton_units import grouped_cartons, overview_cartons


def test_overview_cartons_without_unit_multiplier():
    con = duckdb.connect(":memory:")
    con.execute("""
        CREATE TABLE fact_sales (
            core VARCHAR, product_code VARCHAR, main_unit VARCHAR,
            year_month VARCHAR, qty DOUBLE, is_promo BOOLEAN, is_return BOOLEAN
        )
    """)
    con.execute("""
        INSERT INTO fact_sales VALUES
        ('کوپا گستر', '7010301351', 'ساشه', '140508', 400.0, FALSE, FALSE),
        ('کوپا گستر', '7010301351', 'ساشه', '140508', -40.0, FALSE, TRUE),
        ('کوپا گستر', '7010301351', 'ساشه', '140508', 80.0, TRUE, FALSE),
        ('کوپا گستر', '7525420340', 'پک', '140508', 48.0, FALSE, FALSE)
    """)
    cmap = {
        ("7010301351", "ساشه"): 40.0,
        ("7525420340", "پک"): 24.0,
    }
    tot, net, sales, ret, promo = overview_cartons(con, "core=?", ["کوپا گستر"], carton_map=cmap)
    assert tot == 13.0   # (400 - 40 + 80)/40 + 48/24 = 11 + 2
    assert net == 11.0   # (400 - 40)/40 + 48/24 = 9 + 2
    assert sales == 12.0 # 400/40 + 48/24 = 10 + 2
    assert ret == -1.0   # -40/40
    assert promo == 2.0  # 80/40

    by_m = grouped_cartons(con, "year_month", "core=?", ["کوپا گستر"], carton_map=cmap)
    assert by_m["140508"] == (13.0, 11.0, 12.0)


def test_overview_cartons_with_unit_multiplier_already_applied():
    con = duckdb.connect(":memory:")
    con.execute("""
        CREATE TABLE fact_sales (
            core VARCHAR, product_code VARCHAR, main_unit VARCHAR,
            qty DOUBLE, unit_multiplier DOUBLE, is_promo BOOLEAN, is_return BOOLEAN
        )
    """)
    # 48 packs * 5 pieces/pack = 240 pieces stored in qty, with unit_multiplier = 5.0 -> 240/5 / 24 = 2 cartons
    con.execute("""
        INSERT INTO fact_sales VALUES
        ('کوپا گستر', '7525420340', 'پک', 240.0, 5.0, FALSE, FALSE)
    """)
    cmap = {("7525420340", "پک"): 24.0}
    tot, net, sales, ret, promo = overview_cartons(con, "core=?", ["کوپا گستر"], carton_map=cmap)
    assert tot == 2.0
    assert net == 2.0
    assert sales == 2.0
    assert ret == 0.0
    assert promo == 0.0
