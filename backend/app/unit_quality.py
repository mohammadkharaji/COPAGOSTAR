"""Carton conversion checks over the same scoped sales as the data-health totals."""

from .sales_units import normalized_unit_sql, unit_candidates_sql


def unit_quality(con, scope: str, args: list, rows: int) -> dict:
    required = {
        "fact_sales": {"product_code", "main_unit", "unique_product_code", "unit_multiplier"},
        "dim_product": {"product_code", "sales_unit", "unique_product_code", "sales_unit_multiplier"},
        "dim_sales_unit": {"unit_code", "unit_name"},
    }
    for table, column in con.execute("""
        SELECT table_name, column_name FROM information_schema.columns
        WHERE table_schema='main' AND table_name IN ('fact_sales', 'dim_product', 'dim_sales_unit')
    """).fetchall():
        required[table].discard(column)
    if any(required.values()):
        return {"available": False, "rows": rows}

    # Collapse sales before normalizing text, and dimensions before joining so
    # even duplicate product records never multiply the number of sales lines.
    result = con.execute(f"""
        WITH scoped AS (
            SELECT unique_product_code AS code, product_code, main_unit,
                   unit_multiplier AS stored, count(*) AS n
            FROM fact_sales WHERE 1=1{scope}
            GROUP BY ALL
        ), products AS (
            SELECT unique_product_code AS code,
                   nullif(trim(CAST(sales_unit_multiplier AS VARCHAR)), '') AS raw_factor,
                   try_cast(raw_factor AS DOUBLE) AS factor
            FROM dim_product WHERE nullif(trim(unique_product_code), '') IS NOT NULL
        ), exact AS (
            SELECT code, min(factor) AS expected,
                   bool_or(raw_factor IS NULL) AS missing,
                   bool_or(raw_factor IS NOT NULL AND
                           (factor IS NULL OR NOT isfinite(factor) OR factor <= 0))
                       OR count(DISTINCT factor) > 1 AS invalid
            FROM products GROUP BY code
        ), candidates AS ({unit_candidates_sql()}), ambiguous AS (
            SELECT product_code, unit_name FROM candidates
            WHERE unit_name IS NOT NULL AND nullif(product_code,'') IS NOT NULL
            GROUP BY product_code, unit_name HAVING count(DISTINCT unique_product_code) > 1
        ), checks AS (
            SELECT s.code, n, stored, e.expected, e.code IS NULL AS unmatched,
                   a.product_code IS NOT NULL AS ambiguous,
                   e.missing OR stored IS NULL AS missing,
                   coalesce(e.invalid, false) OR stored <= 0 OR NOT isfinite(stored) AS invalid
            FROM scoped s
            LEFT JOIN exact e ON e.code=s.code
            LEFT JOIN ambiguous a ON a.product_code=s.product_code
                AND a.unit_name={normalized_unit_sql('s.main_unit')}
        )
        SELECT sum(n) FILTER (WHERE unmatched),
               count(DISTINCT nullif(trim(code), '')) FILTER (WHERE unmatched),
               sum(n) FILTER (WHERE unmatched AND ambiguous),
               sum(n) FILTER (WHERE invalid),
               sum(n) FILTER (WHERE missing),
               sum(n) FILTER (WHERE NOT invalid AND NOT missing AND expected <> stored)
        FROM checks
    """, args).fetchone()
    fields = ("unmatched_rows", "unmatched_keys", "ambiguous_rows", "invalid_multiplier_rows",
              "missing_multiplier_rows", "mismatched_multiplier_rows")
    return {"available": True, "rows": rows, **{k: v or 0 for k, v in zip(fields, result)}}
