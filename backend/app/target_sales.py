"""The Target page's definition of actual sales, shared with the visitor achievement ladder.

Actual = Rial+Vat of every fact_sales row of the month (returns are negative rows, promotions included), grouped by
branch, group, visitor code, the product's TargetCategory and day of month.
"""
from __future__ import annotations


def month_sales(con, core_name: str, ym: str, scope: str = "", scope_args: list | None = None,
                include_customer: bool = False, group_col: str = "visitor_code") -> list[tuple]:
    """(branch, group_name, <group_col>, target_category, day, rial[, customer_code]) rows of one month.

    `scope` must be a fragment produced by `rbac.scope_clause`, never user input.
    `group_col` is a fact_sales column (visitor_code | supervisor | branch) used by club role-level plans."""
    return con.execute(
        f"""SELECT s.branch, s.group_name, s.{group_col},
                   COALESCE(d_u.target_category, d_p.target_category),
                    COALESCE(s.jdate_key, 0) % 100, SUM(s.rial_vat)
                    {', s.customer_code' if include_customer else ''}
           FROM fact_sales s
           LEFT JOIN dim_product d_u ON s.unique_product_code IS NOT NULL AND d_u.unique_product_code = s.unique_product_code
           LEFT JOIN (
               SELECT product_code, FIRST(target_category) AS target_category
               FROM dim_product
               WHERE product_code IS NOT NULL AND target_category IS NOT NULL
               GROUP BY product_code
           ) d_p ON (s.unique_product_code IS NULL OR d_u.target_category IS NULL)
                AND s.product_code IS NOT NULL AND d_p.product_code = s.product_code
           WHERE s.core=? AND s.year_month=?{scope}
            GROUP BY 1, 2, 3, 4, 5{', 7' if include_customer else ''}""", [core_name, ym, *(scope_args or [])]).fetchall()


def visitor_codes_by_name(con, core_name: str, scope: str = "", scope_args: list | None = None) -> dict[str, tuple[str, int]]:
    """visitor name -> (any one of its codes, how many distinct codes it has)."""
    return {n: (c, k) for n, c, k in con.execute(
        f"""SELECT visitor, ANY_VALUE(visitor_code), COUNT(DISTINCT visitor_code) FROM fact_sales
           WHERE core=? AND visitor IS NOT NULL AND visitor_code IS NOT NULL{scope} GROUP BY 1""",
        [core_name, *(scope_args or [])]).fetchall()}


def resolve_code(code: str | None, name: str, by_name: dict) -> str | None:
    """The code itself, else the database code of the same name when that name has exactly one."""
    if code:
        return code
    return by_name[name][0] if name in by_name and by_name[name][1] == 1 else None
