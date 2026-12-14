from types import SimpleNamespace
from fastapi import Request

from app import api, rbac


def _fake_request(params: dict[str, str] | None = None) -> Request:
    qs = "&".join(f"{k}={v}" for k, v in (params or {}).items()).encode("utf-8")
    return Request({"type": "http", "method": "GET", "path": "/api/customer_status/summary", "query_string": qs, "headers": []})


def test_customer_status_filters_by_state_and_region(monkeypatch, tmp_path):
    import duckdb

    db_path = tmp_path / "test.duckdb"
    con = duckdb.connect(str(db_path))
    con.execute("""
        CREATE TABLE fact_sales (
            core VARCHAR, year_month VARCHAR, jdate_key INTEGER, is_return BOOLEAN,
            is_promo BOOLEAN, rial_vat DOUBLE, qty DOUBLE, unit_multiplier DOUBLE,
            invoice_code VARCHAR, customer_code VARCHAR, branch VARCHAR,
            region VARCHAR, state VARCHAR, city_name VARCHAR, account_class VARCHAR,
            sales_type VARCHAR, brand VARCHAR, group_name VARCHAR, grade VARCHAR,
            visitor VARCHAR, main_group VARCHAR, sub_group VARCHAR, product_name VARCHAR
        )
    """)
    con.execute("""
        INSERT INTO fact_sales VALUES
        ('کوپا گستر', '140508', 14050801, false, false, 1000, 2, 1.0, 'INV1', 'C1', 'شعبه تهران', 'تهران', 'منطقه یک تهران-1', 'تهران', 'شعبه غرب تهران', 'عادی', 'B1', 'G1', 'A', 'V1', 'M1', 'S1', 'P1'),
        ('کوپا گستر', '140508', 14050802, false, false, 2000, 4, 1.0, 'INV2', 'C2', 'شعبه تهران', 'تهران', 'منطقه دو تهران-2', 'تهران', 'شعبه غرب تهران', 'عادی', 'B1', 'G1', 'A', 'V1', 'M1', 'S1', 'P1')
    """)
    con.execute("""
        CREATE TABLE dim_customer (
            customer_code VARCHAR PRIMARY KEY, customer_name VARCHAR, customer_id VARCHAR,
            sales_line VARCHAR, status VARCHAR, grade VARCHAR, account_class VARCHAR,
            branch VARCHAR, route_step VARCHAR, route_no VARCHAR, region VARCHAR,
            guild VARCHAR, phone VARCHAR, mobile VARCHAR, address VARCHAR,
            address_title VARCHAR, longitude VARCHAR, latitude VARCHAR,
            national_code VARCHAR, exceptional VARCHAR, introducer VARCHAR
        )
    """)
    con.execute("""
        INSERT INTO dim_customer (customer_code, customer_name, branch, region, status, grade, account_class, sales_line, guild, route_no) VALUES
        ('C1', 'فروشگاه ۱', 'شعبه تهران', 'منطقه یک تهران-1', 'فعال', 'A', 'شعبه غرب تهران', 'لاین ۱', 'سوپر', 'R1'),
        ('C1B', 'فروشگاه ۱ب', 'شعبه تهران', 'منطقه یک تهران-1', 'ثبت موقت', 'B', 'شعبه غرب تهران', 'لاین ۱', 'سوپر', 'R2'),
        ('C2', 'فروشگاه ۲', 'شعبه تهران', 'منطقه دو تهران-2', 'فعال', 'A', 'شعبه غرب تهران', 'لاین ۱', 'سوپر', 'R3'),
        ('C3', 'فروشگاه ۳', 'شعبه تهران', 'اسلامشهر', 'فعال', 'C', 'شعبه حومه جنوب غرب تهران', 'لاین ۱', 'سوپر', 'R4')
    """)
    con.close()

    monkeypatch.setattr(api, "_con", lambda: duckdb.connect(str(db_path), read_only=True))
    monkeypatch.setattr(api, "cache_get", lambda k: None)
    monkeypatch.setattr(api, "cache_set", lambda k, v: None)
    monkeypatch.setattr(rbac, "require", lambda: SimpleNamespace(is_admin=True, scope_mode="all", branches=[], supervisors=[], offices=[], cores=["kg", "ch"]))
    monkeypatch.setattr(rbac, "scope_clause", lambda: ("", []))

    # Filtering by state='منطقه یک تهران-1' must return only the 2 customers in district 1, not all 4 in Tehran
    res_state = api.customer_status_summary(
        _fake_request({"branch": "شعبه تهران", "state": "منطقه یک تهران-1"}),
        branch="شعبه تهران",
        state="منطقه یک تهران-1",
    )
    assert res_state["kpis"]["total_customers"] == 2
    assert res_state["kpis"]["active_db"] == 1
    assert sum(item["count"] for item in res_state["breakdowns"]["by_status"]) == 2

    lst_state = api.customer_status_list(
        _fake_request({"branch": "شعبه تهران", "state": "منطقه یک تهران-1"}),
        branch="شعبه تهران",
        state="منطقه یک تهران-1",
    )
    assert lst_state["total_count"] == 2
    assert {item["customer_code"] for item in lst_state["items"]} == {"C1", "C1B"}

    # Filtering by region='تهران' must include districts 1 & 2 (3 customers) and exclude اسلامشهر
    res_region = api.customer_status_summary(
        _fake_request({"branch": "شعبه تهران", "region": "تهران"}),
        branch="شعبه تهران",
        region="تهران",
    )
    assert res_region["kpis"]["total_customers"] == 3


def test_customer_status_list_search_by_name_and_code(monkeypatch, tmp_path):
    import duckdb
    from app import api_customer_status

    db_path = tmp_path / "search.duckdb"
    con = duckdb.connect(str(db_path))
    con.execute("""
        CREATE TABLE fact_sales (
            core VARCHAR, year_month VARCHAR, jdate_key INTEGER, is_return BOOLEAN,
            is_promo BOOLEAN, rial_vat DOUBLE, qty DOUBLE, unit_multiplier DOUBLE,
            invoice_code VARCHAR, customer_code VARCHAR, branch VARCHAR,
            region VARCHAR, state VARCHAR, city_name VARCHAR, account_class VARCHAR,
            sales_type VARCHAR, brand VARCHAR, group_name VARCHAR, grade VARCHAR,
            visitor VARCHAR, main_group VARCHAR, sub_group VARCHAR, product_name VARCHAR
        )
    """)
    con.execute("""
        CREATE TABLE dim_customer (
            customer_code VARCHAR PRIMARY KEY, customer_name VARCHAR, customer_id VARCHAR,
            sales_line VARCHAR, status VARCHAR, grade VARCHAR, account_class VARCHAR,
            branch VARCHAR, route_step VARCHAR, route_no VARCHAR, region VARCHAR,
            guild VARCHAR, phone VARCHAR, mobile VARCHAR, address VARCHAR,
            address_title VARCHAR, longitude VARCHAR, latitude VARCHAR,
            national_code VARCHAR, exceptional VARCHAR, introducer VARCHAR
        )
    """)
    con.execute("""
        INSERT INTO dim_customer (customer_code, customer_name, branch, region, status, grade, account_class, sales_line, guild, route_no) VALUES
        ('CUST-101', 'هایپر ماركت بهار', 'شعبه تهران', 'تهران', 'فعال', 'A', 'غرب', 'لاین ۱', 'سوپر', 'R1'),
        ('CUST-202', 'فروشگاه پارسیان', 'شعبه تهران', 'تهران', 'فعال', 'B', 'غرب', 'لاین ۱', 'سوپر', 'R2')
    """)
    con.close()

    monkeypatch.setattr(api_customer_status, "_con", lambda: duckdb.connect(str(db_path), read_only=True))
    monkeypatch.setattr(rbac, "require", lambda: SimpleNamespace(is_admin=True, scope_mode="all", branches=[], supervisors=[], offices=[], cores=["kg", "ch"]))
    monkeypatch.setattr(rbac, "scope_clause", lambda: ("", []))

    by_code = api_customer_status.customer_status_list(_fake_request({"search": "cust-202"}), search="cust-202")
    assert by_code["total_count"] == 1
    assert by_code["items"][0]["customer_code"] == "CUST-202"

    # Search using Persian 'ک' and 'ی' against DB row containing Arabic 'ك'
    by_name = api_customer_status.customer_status_list(_fake_request({"search": "مارکت بهار"}), search="مارکت بهار")
    assert by_name["total_count"] == 1
    assert by_name["items"][0]["customer_code"] == "CUST-101"
