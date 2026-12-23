"""Shared unit resolution for TSV sales, live BI and inventory."""
import math


def normalized_unit_sql(column: str) -> str:
    """DuckDB equivalent of normalize_text for unit names. Column expressions are internal."""
    return rf"NULLIF(trim(regexp_replace(translate({column}, 'يىكۀةؤإأ‌ـ‏', 'ییکههواا ' ), '\s+', ' ', 'g')), '')"


def positive_factor(value, code):
    if value is None or not str(value).strip():
        return None
    try:
        factor = float(value)
    except ValueError:
        factor = None
    if factor is None or not math.isfinite(factor) or factor <= 0:
        raise ValueError(f"Invalid sales unit multiplier for {code}: {value!r}")
    return factor


def unit_candidates_sql():
    """Legacy extracts may have only a coded key."""
    return f"""
            SELECT product_code, {normalized_unit_sql('sales_unit')} AS unit_name, unique_product_code
            FROM dim_product
            UNION ALL
            SELECT p.product_code, {normalized_unit_sql('su.unit_name')}, p.unique_product_code
            FROM dim_product p JOIN dim_sales_unit su
              ON substring(p.unique_product_code, length(p.product_code)+1) = su.unit_code
             AND starts_with(p.unique_product_code, p.product_code)
            WHERE NULLIF(trim(p.sales_unit),'') IS NULL
    """


def unit_lookup_sql():
    """Only unambiguous product and unit pairs can supply an inferred key."""
    return f"""
        WITH candidates AS ({unit_candidates_sql()})
        SELECT product_code, unit_name, min(unique_product_code) AS unique_product_code
        FROM candidates WHERE unit_name IS NOT NULL AND NULLIF(product_code,'') IS NOT NULL
        GROUP BY product_code, unit_name HAVING count(DISTINCT unique_product_code) = 1
    """


def apply_units(con, table, chunk_ids=None):
    if table not in ("fact_sales", "fact_sales_staging"):
        raise ValueError("Invalid sales table")
    if chunk_ids == []:
        return
    args = chunk_ids or []
    scope = f" AND f.chunk_id IN ({','.join('?' * len(args))})" if args else ""
    duplicate = con.execute("""
        SELECT unique_product_code FROM dim_product WHERE NULLIF(unique_product_code,'') IS NOT NULL
        GROUP BY unique_product_code HAVING count(*) > 1 LIMIT 1
    """).fetchone()
    if duplicate:
        raise ValueError(f"Duplicate unique product code: {duplicate[0]}")
    invalid = con.execute("""
        SELECT unique_product_code, sales_unit_multiplier FROM dim_product
        WHERE NULLIF(trim(CAST(sales_unit_multiplier AS VARCHAR)),'') IS NOT NULL AND NOT coalesce(
            isfinite(try_cast(sales_unit_multiplier AS DOUBLE)) AND try_cast(sales_unit_multiplier AS DOUBLE)>0,
            false) LIMIT 1
    """).fetchone()
    if invalid:
        raise ValueError(f"Invalid sales unit multiplier for {invalid[0]}: {invalid[1]!r}")

    # Legacy zero and NULL mean raw quantity. Other invalid divisors cannot be recovered.
    bad_factor = con.execute(f"""
        SELECT f.unique_product_code, f.unit_multiplier FROM {table} AS f
        WHERE (f.unit_multiplier < 0 OR NOT isfinite(f.unit_multiplier)) {scope} LIMIT 1
    """, args).fetchone()
    if bad_factor:
        raise ValueError(f"Invalid stored unit multiplier for {bad_factor[0]}: {bad_factor[1]!r}")

    # Never overwrite an existing exact key, even if a different unit label was supplied.
    con.execute(f"""
        UPDATE {table} AS f SET unique_product_code = u.unique_product_code
        FROM ({unit_lookup_sql()}) u
        WHERE f.product_code=u.product_code AND {normalized_unit_sql('f.main_unit')}=u.unit_name
          AND NOT EXISTS (SELECT 1 FROM dim_product d WHERE d.unique_product_code=f.unique_product_code)
          {scope}
    """, args)
    con.execute(f"""
        UPDATE {table} AS f SET main_group=p.main_group, sub_group=p.sub_group,
            qty=CASE WHEN p.mult IS NULL OR p.mult=f.unit_multiplier THEN f.qty
                     ELSE f.qty / coalesce(nullif(f.unit_multiplier,0),1) * p.mult END,
            unit_multiplier=coalesce(p.mult, f.unit_multiplier, 1)
        FROM (SELECT *, CAST(NULLIF(trim(CAST(sales_unit_multiplier AS VARCHAR)),'') AS DOUBLE) AS mult FROM dim_product) p
        WHERE f.unique_product_code=p.unique_product_code {scope}
    """, args)
    con.execute(f"""
        UPDATE {table} AS f SET main_group=p.main_group, sub_group=p.sub_group
        FROM (SELECT product_code, min(main_group) AS main_group,
                     CASE WHEN count(DISTINCT sub_group)=1 THEN min(sub_group) END AS sub_group
              FROM dim_product WHERE main_group IS NOT NULL
              GROUP BY product_code HAVING count(DISTINCT main_group)=1) p
        WHERE f.main_group IS NULL AND f.product_code=p.product_code {scope}
    """, args)
    con.execute(f"UPDATE {table} AS f SET unit_multiplier=1 WHERE f.unit_multiplier IS NULL{scope}", args)
    if con.execute(f"SELECT 1 FROM {table} AS f WHERE NOT isfinite(f.qty) {scope} LIMIT 1", args).fetchone():
        raise ValueError("Sales unit conversion produced a non-finite quantity")
