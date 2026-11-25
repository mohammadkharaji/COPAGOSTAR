"""Centralized DuckDB analytical SQL fragments and shared helpers (SR Sales Dashboard)."""
from __future__ import annotations

# Mirrors the workbook pivot (SR-1405 sheet) and model measures:
#   Sum of Rial+Vat = SUM(Rial+Vat) over ALL rows (sales + returns + promotion rows)
#   PromisonRial    = SUM(TotalDiscount) + SUM(DISCOUNT)
#   Promosion Kala  = Rial+Vat of the 1404 promotion sources (zero for 1405 data)
#   مجموع پروموشن   = Promosion Kala + PromisonRial + SUM(settlement discount)
#   ریال خالص       = Sum of Rial+Vat - مجموع پروموشن
METRICS_SQL = """
    COALESCE(SUM(rial_vat), 0),
    COALESCE(SUM(qty), 0),
    COUNT(DISTINCT invoice_code),
    COALESCE(SUM(rial_vat) FILTER (WHERE source_table IN (?, ?)), 0),
    COALESCE(SUM(total_discount), 0) + COALESCE(SUM(discount), 0),
    COALESCE(SUM(settlement_discount), 0),
    COALESCE(SUM(rial_vat) FILTER (WHERE is_return), 0),
    COALESCE(SUM(rial_vat) FILTER (WHERE is_promo), 0),
    COUNT(DISTINCT customer_code)
"""


def metrics_dict(row) -> dict:
    gross, qty, invoices, promo_kala, promison_rial, settlement, returns, promo_rows, customers = row
    promo_total = promo_kala + promison_rial + settlement
    return {
        "sum_rial_vat": gross,
        "sum_qty": qty,
        "invoice_count": invoices,
        "promo_total_rial": promo_total,
        "promo_kala_rial": promo_kala,
        "promison_rial": promison_rial,
        "settlement_discount_rial": settlement,
        "promo_percent": (promo_total / gross) if gross else 0,
        "net_rial": gross - promo_total,
        "returns_rial": returns,
        "promo_rows_rial": promo_rows,
        "active_customers": customers,
    }


def distinct_months(con, core_name: str, scope: str, scope_args: list | tuple) -> list[str]:
    """Return sorted Jalali year_month values available for `core_name` within `scope`."""
    rows = con.execute(
        f"SELECT DISTINCT year_month FROM fact_sales WHERE core=? AND year_month IS NOT NULL{scope} ORDER BY year_month ASC",
        [core_name, *scope_args],
    ).fetchall()
    return [r[0] for r in rows if r[0]]


def distinct_branches(con, core_name: str, scope: str, scope_args: list | tuple) -> list[str]:
    """Return sorted distinct branch names available for `core_name` within `scope`."""
    rows = con.execute(
        f"SELECT DISTINCT branch FROM fact_sales WHERE core=? AND branch IS NOT NULL{scope} ORDER BY 1",
        [core_name, *scope_args],
    ).fetchall()
    return [r[0] for r in rows if r[0]]
