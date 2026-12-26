"""Regression tests for P1 audit fixes:
- P1-1: Dual-core isolation in api_inactive._customer_routes & inventory._inv_scope_clause, dynamic target year
- P1-2: Anti-SSRF validation in agent/llm.py & login_alerts.py
"""
from __future__ import annotations

import duckdb
import pytest

from app import api_inactive, config, excel_uploads, inventory, login_alerts, rbac
from app.agent import llm


def test_customer_routes_skipped_for_chain_core():
    con = duckdb.connect(":memory:")
    try:
        con.execute("CREATE TABLE dim_customer (customer_code VARCHAR, route_no VARCHAR)")
        con.execute("INSERT INTO dim_customer VALUES ('C1', 'R-10')")
        assert api_inactive._customer_routes(con, "kg") == {"C1": "R-10"}
        assert api_inactive._customer_routes(con, "ch") == {}
    finally:
        con.close()


def test_inventory_supervisor_scope_includes_core_filter():
    sup_principal = rbac.Principal(
        user="sup1",
        display_name="Sup",
        role="سرپرست",
        is_admin=False,
        superadmin=False,
        pages=("inventory",),
        cores=("kg",),
        scope_mode="supervisor",
        supervisors=("علی رضایی",),
        branches=(),
        offices=(),
        trade_supervisors=(),
        business_managers=(),
        ip_exempt=False,
        token_version=0,
        passkey_count=0,
        face_count=1,
        passkey_policy="required",
        passkey_bypass_active=False,
        email="",
        must_change_password=False,
    )
    tok = rbac.CURRENT.set(sup_principal)
    try:
        sql, args = inventory._inv_scope_clause("i", core_name="کوپا گستر")
        assert "WHERE core = ? AND supervisor IN (?)" in sql
        assert args == ["کوپا گستر", "علی رضایی"]
    finally:
        rbac.CURRENT.reset(tok)


def test_dynamic_target_year_matches_jalali_format():
    yr = excel_uploads._current_target_year()
    assert len(yr) == 4 and yr.isdigit() and int(yr) >= 1405


def test_agent_base_url_blocks_loopback_and_metadata(monkeypatch):
    monkeypatch.delenv("SR_ALLOW_LOCAL_LLM", raising=False)
    for bad in (
        "http://127.0.0.1:8000/v1",
        "http://localhost:11434/v1",
        "http://169.254.169.254/latest/meta-data",
        "http://0.0.0.0:8080/v1",
        "file:///etc/passwd",
    ):
        with pytest.raises(ValueError):
            llm._validate_base_url(bad)

    # Public HTTPS endpoint is permitted (without requiring live DNS if offline)
    llm._validate_base_url("https://api.openai.com/v1")


def test_login_alerts_smtp_host_blocks_metadata_and_loopback(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "DATA_DIR", tmp_path)
    for bad in ("127.0.0.1", "169.254.169.254", "localhost", "0.0.0.0"):
        with pytest.raises(ValueError):
            login_alerts.update_config({"smtp_host": bad})


def test_safe_xml_stream_rejects_doctype_and_entity_across_chunks():
    import io

    # Clean XML passes through unchanged
    clean = b"<sst><si><t>hello</t></si></sst>"
    s = excel_uploads._SafeXmlStream(io.BytesIO(clean))
    assert b"".join(iter(lambda: s.read(7), b"")) == clean

    # DTD split across chunk boundary is rejected case-insensitively
    for bad in (
        b"<?xml version='1.0'?><!DOCTYPE foo []><sst/>",
        b"<?xml version='1.0'?><!doctype foo []><sst/>",
        b"<sst><!ENTITY xxe SYSTEM 'file:///etc/passwd'></sst>",
    ):
        s_bad = excel_uploads._SafeXmlStream(io.BytesIO(bad))
        with pytest.raises(excel_uploads.UploadError):
            while s_bad.read(4):
                pass

