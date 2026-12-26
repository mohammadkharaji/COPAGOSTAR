"""Tests for the redesigned RBAC-scoped Semantic AI Agent (AGENT-01..04)."""
from __future__ import annotations

import json
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from test_phase1_security_and_fixes import _setup_multi_branch_db

from app import api, config, db, rbac
from app.agent import graph, sales_tool
from app.agent import llm as llm_mod
from app.agent.graph import run


class FakeLLM:
    def __init__(self, text="پاسخ آزمون"):
        self.text = text
        self.calls = 0
        self.last_messages = None

    def invoke(self, messages):
        self.calls += 1
        self.last_messages = messages
        return SimpleNamespace(content=self.text)


def _insight(rule="افزایش فروش در مهر"):
    return SimpleNamespace(rule=rule, question="فروش")


def test_memory_hit_still_queries_semantic_db(monkeypatch):
    """Regression for AGENT-02: matching memory keywords must NEVER skip live DuckDB tools."""
    monkeypatch.setattr("app.agent.db.search_memories", lambda q, limit=5: [_insight()])
    called = []
    monkeypatch.setattr(
        sales_tool,
        "dispatch_question",
        lambda q: ([{"tool": "get_sales_overview", "net_rial": 5000}], json.dumps([{"tool": "get_sales_overview", "net_rial": 5000}])),
    )
    llm = FakeLLM()
    out = run("فروش مهر چقدر بود؟", llm=llm)
    assert out["answer"] == "پاسخ آزمون"
    assert out["used_memory"] is True
    assert out["used_db"] is True
    assert out["tools_used"] == ["get_sales_overview"]
    assert llm.last_messages[0]["role"] == "system"
    assert called == []


def test_semantic_tools_query_duckdb_and_respect_rbac(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    """Real temp DuckDB check: get_sales_overview computes canonical net_rial and enforces branch isolation."""
    _setup_multi_branch_db(tmp_path, monkeypatch)

    monkeypatch.setattr("app.agent.db.search_memories", lambda q, limit=5: [])
    admin_p = rbac.Principal(user="admin", role="admin", is_admin=True, pages=("chat", "overview", "target"), cores=("kg", "ch"))
    tehran_p = rbac.Principal(user="teh", role="branch", is_admin=False, pages=("overview", "target"), cores=("kg",), scope_mode="branch", branches=("شعبه تهران",))

    c1 = rbac.CURRENT.set(admin_p)
    try:
        admin_res = sales_tool.get_sales_overview(core="kg", month="140508")
        assert admin_res["available"] is True
        assert admin_res["net_rial"] > 0
        tgt_res = sales_tool.get_target_and_pace(core="kg", month="140508", by="branch")
        assert tgt_res["available"] is True
        assert len(tgt_res["top_rows"]) >= 2
    finally:
        rbac.CURRENT.reset(c1)

    c2 = rbac.CURRENT.set(tehran_p)
    try:
        teh_res = sales_tool.get_sales_overview(core="kg", month="140508")
        assert teh_res["net_rial"] < admin_res["net_rial"]
        # Visitor ranking without visitor permission fails closed
        vis_res = sales_tool.get_dimension_ranking(by="visitor", core="kg", month="140508")
        assert vis_res["available"] is False
    finally:
        rbac.CURRENT.reset(c2)


def test_llm_requires_env(monkeypatch, tmp_path):
    monkeypatch.setattr(llm_mod, "ENV_FILE", tmp_path / "absent.env")
    for k in ("AGENT_LLM_API_KEY", "AGENT_LLM_BASE_URL", "AGENT_LLM_MODEL"):
        monkeypatch.delenv(k, raising=False)
    with pytest.raises(RuntimeError):
        llm_mod.get_llm()


def test_llm_reads_backend_env_and_sets_timeout_retry(monkeypatch, tmp_path):
    env = tmp_path / ".env"
    env.write_text("AGENT_LLM_API_KEY=k\nAGENT_LLM_BASE_URL=https://example.test/v1\nAGENT_LLM_MODEL=m\n", encoding="utf-8")
    monkeypatch.setattr(llm_mod, "ENV_FILE", env)
    for k in ("AGENT_LLM_API_KEY", "AGENT_LLM_BASE_URL", "AGENT_LLM_MODEL"):
        monkeypatch.delenv(k, raising=False)
    built = llm_mod.get_llm()
    assert built.model_name == "m"
    assert built.request_timeout == 30.0
    assert built.max_retries == 2


def test_chat_auth_flag_and_timeout_handling(monkeypatch):
    client = TestClient(api.app, base_url="https://testserver")
    assert client.post("/api/chat", json={"question": "فروش"}).status_code == 401

    mock_admin = rbac.Principal(user="admin", role="admin", is_admin=True, pages=("chat",), cores=("kg",), face_count=1)
    monkeypatch.setattr(rbac, "principal_from_token", lambda tok: mock_admin)
    monkeypatch.setattr(rbac, "allowed", lambda p, m, path: True)
    monkeypatch.setattr(config, "ENABLE_EXPERIMENTAL_AGENT", False)
    assert client.post("/api/chat", json={"question": "فروش"}).status_code == 404

    monkeypatch.setattr(config, "ENABLE_EXPERIMENTAL_AGENT", True)
    import app.agent.graph as gmod
    monkeypatch.setattr(gmod, "run", lambda q: (_ for _ in ()).throw(TimeoutError("slow")))
    assert client.post("/api/chat", json={"question": "فروش"}).status_code == 504


def test_chat_allows_non_admin_with_chat_page_and_denies_without(monkeypatch):
    client = TestClient(api.app, base_url="https://testserver")
    monkeypatch.setattr(config, "ENABLE_EXPERIMENTAL_AGENT", True)
    import app.agent.graph as gmod
    monkeypatch.setattr(gmod, "run", lambda q, model=None: {"answer": "ok", "used_memory": False, "used_db": False, "tools_used": []})

    no_chat = rbac.Principal(user="u1", role="sales", is_admin=False, pages=("overview",), cores=("kg",), face_count=1)
    monkeypatch.setattr(rbac, "principal_from_token", lambda tok: no_chat)
    assert client.get("/api/chat/models").status_code == 403
    assert client.post("/api/chat", json={"question": "فروش"}).status_code == 403

    with_chat = rbac.Principal(user="u2", role="sales", is_admin=False, pages=("overview", "chat"), cores=("kg",), face_count=1)
    monkeypatch.setattr(rbac, "principal_from_token", lambda tok: with_chat)
    assert client.get("/api/chat/models").status_code == 200
    r = client.post("/api/chat", json={"question": "فروش"})
    assert r.status_code == 200
    assert r.json()["answer"] == "ok"


def test_llm_explicit_model_override_and_allowlist(monkeypatch, tmp_path):
    env = tmp_path / ".env"
    env.write_text("AGENT_LLM_API_KEY=k\nAGENT_LLM_BASE_URL=https://example.test/v1\nAGENT_LLM_MODEL=claude-haiku-5-5\n", encoding="utf-8")
    monkeypatch.setattr(llm_mod, "ENV_FILE", env)
    for k in ("AGENT_LLM_API_KEY", "AGENT_LLM_BASE_URL", "AGENT_LLM_MODEL"):
        monkeypatch.delenv(k, raising=False)
    built = llm_mod.get_llm(model="deepseek-v4-pro")
    assert built.model_name == "deepseek-v4-pro"
    with pytest.raises(ValueError):
        llm_mod.get_llm(model="invalid-model")


def test_chat_forwards_model_and_rejects_invalid_model(monkeypatch):
    client = TestClient(api.app, base_url="https://testserver")
    mock_admin = rbac.Principal(user="admin", role="admin", is_admin=True, pages=("chat",), cores=("kg",), face_count=1)
    monkeypatch.setattr(rbac, "principal_from_token", lambda tok: mock_admin)
    monkeypatch.setattr(rbac, "allowed", lambda p, m, path: True)
    monkeypatch.setattr(config, "ENABLE_EXPERIMENTAL_AGENT", True)

    seen = {}

    def fake_run(q, model=None):
        seen["model"] = model
        if model not in llm_mod.ALLOWED_MODELS:
            raise ValueError("bad model")
        return {"answer": "ok", "used_db": True, "used_memory": False, "tools_used": []}

    import app.agent.graph as gmod
    monkeypatch.setattr(gmod, "run", fake_run)

    r_ok = client.post("/api/chat", json={"question": "فروش", "model": "deepseek-v4-pro"})
    assert r_ok.status_code == 200
    assert seen["model"] == "deepseek-v4-pro"

    r_bad = client.post("/api/chat", json={"question": "فروش", "model": "evil-model"})
    assert r_bad.status_code == 400


def test_total_sales_question_aggregates_all_months(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    """Asking for 'خلاصه فروش کل' without a month must aggregate all months, not just the latest."""
    _setup_multi_branch_db(tmp_path, monkeypatch)
    admin_p = rbac.Principal(user="admin", role="admin", is_admin=True, pages=("chat", "overview"), cores=("kg",))
    tok = rbac.CURRENT.set(admin_p)
    try:
        res, _ = sales_tool.dispatch_question("خلاصه فروش کل چقدر است؟")
        assert res[0]["month"] == "all"
        cur_only = sales_tool.get_sales_overview(core="kg", month="140508")
        assert res[0]["net_rial"] >= cur_only["net_rial"]
    finally:
        rbac.CURRENT.reset(tok)


def test_dispatch_routes_supervisor_target_and_ranking(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    """Supervisor target/ranking questions must query by='supervisor' and match named supervisors."""
    _setup_multi_branch_db(tmp_path, monkeypatch)
    admin_p = rbac.Principal(user="admin", role="admin", is_admin=True, pages=("chat", "overview", "target"), cores=("kg",))
    tok = rbac.CURRENT.set(admin_p)
    try:
        res, _ = sales_tool.dispatch_question("عملکرد و تارگت سرپرست")
        tgt = [r for r in res if r.get("tool") == "get_target_and_pace"]
        rnk = [r for r in res if r.get("tool") == "get_dimension_ranking"]
        assert tgt and tgt[0]["by"] == "supervisor"
        assert rnk and rnk[0]["by"] == "supervisor"
        bd = sales_tool.get_entity_breakdown(core="kg", month="140508", entity_by="branch", entity_value="شعبه تهران")
        assert bd["available"] is True
        assert len(bd["lowest_visitors"]) >= 1
        matched = sales_tool._match_rows([{"label": "محسن احمدزاده ثمرین"}], "محسن احمدزاده وضعیت تارگت آذرماه ؟")
        assert len(matched) == 1
        res_m, _ = sales_tool.dispatch_question("سرپرست ۱ چند درصد محقق شده ؟")
        assert any(r.get("tool") == "get_target_and_pace" for r in res_m)
    finally:
        rbac.CURRENT.reset(tok)


def test_agent_config_crud_models_and_test_endpoint(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(llm_mod, "CONFIG_FILE", tmp_path / "agent_config.json")
    monkeypatch.setattr(llm_mod, "ENV_FILE", tmp_path / "absent.env")
    for k in ("AGENT_LLM_API_KEY", "AGENT_LLM_BASE_URL", "AGENT_LLM_MODEL"):
        monkeypatch.delenv(k, raising=False)

    client = TestClient(api.app, base_url="https://testserver")
    assert client.get("/api/admin/agent/config").status_code == 401

    non_admin = rbac.Principal(user="user1", role="sales", is_admin=False, pages=("health", "chat"), cores=("kg",), face_count=1)
    monkeypatch.setattr(rbac, "principal_from_token", lambda tok: non_admin)
    monkeypatch.setattr(rbac, "allowed", lambda p, m, path: False)
    assert client.get("/api/admin/agent/config").status_code == 403

    mock_admin = rbac.Principal(user="admin", role="admin", is_admin=True, pages=("health", "chat"), cores=("kg",), face_count=1)
    monkeypatch.setattr(rbac, "principal_from_token", lambda tok: mock_admin)
    monkeypatch.setattr(rbac, "allowed", lambda p, m, path: True)
    monkeypatch.setattr(rbac, "audit", lambda *a, **kw: None)
    monkeypatch.setattr(config, "ENABLE_EXPERIMENTAL_AGENT", True)

    initial = client.get("/api/admin/agent/config")
    assert initial.status_code == 200
    assert initial.json()["has_api_key"] is False
    assert initial.json()["status"] == "unconfigured"

    # Update API key, base URL, default model, and add a custom model
    upd = client.put(
        "/api/admin/agent/config",
        json={
            "api_key": "sk-secret-test-9999",
            "base_url": "https://llm.example.test/v1",
            "default_model": "gpt-4o-mini",
            "models": [
                {"id": "deepseek-v4-pro", "label": "DeepSeek V4 Pro"},
                {"id": "gpt-4o-mini", "label": "GPT-4o Mini"},
            ],
        },
    )
    assert upd.status_code == 200
    body = upd.json()
    assert body["has_api_key"] is True
    assert body["api_key_masked"] == "sk-s••••9999"
    assert "sk-secret-test-9999" not in upd.text
    assert body["base_url"] == "https://llm.example.test/v1"
    assert body["default_model"] == "gpt-4o-mini"
    assert body["status"] == "ready"
    assert [m["id"] for m in body["models"]] == ["deepseek-v4-pro", "gpt-4o-mini"]

    # Chat models endpoint reflects updated list and default
    cm = client.get("/api/chat/models")
    assert cm.status_code == 200
    assert cm.json()["default_model"] == "gpt-4o-mini"
    assert [m["id"] for m in cm.json()["models"]] == ["deepseek-v4-pro", "gpt-4o-mini"]

    # Removing down to 1 model works, removing the last model is rejected
    rem_ok = client.put(
        "/api/admin/agent/config",
        json={"models": [{"id": "gpt-4o-mini", "label": "GPT-4o Mini"}]},
    )
    assert rem_ok.status_code == 200
    rem_empty = client.put("/api/admin/agent/config", json={"models": []})
    assert rem_empty.status_code == 400

    # Test connection endpoint with mocked ChatOpenAI
    class FakeClient:
        model_name = "gpt-4o-mini"

        def invoke(self, msgs):
            return "OK"

    monkeypatch.setattr(llm_mod, "get_llm", lambda model=None: FakeClient())
    probe = client.post("/api/admin/agent/test", json={"model": "gpt-4o-mini"})
    assert probe.status_code == 200
    assert probe.json()["ok"] is True
    assert probe.json()["model"] == "gpt-4o-mini"


def test_build_graph_caches_by_config_and_bypasses_custom_llm(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(llm_mod, "CONFIG_FILE", tmp_path / "agent_config.json")
    monkeypatch.setattr(llm_mod, "ENV_FILE", tmp_path / "absent.env")
    monkeypatch.setenv("AGENT_LLM_API_KEY", "sk-cache-key-1")
    monkeypatch.setenv("AGENT_LLM_BASE_URL", "https://llm.example.test/v1")
    monkeypatch.setenv("AGENT_LLM_MODEL", "deepseek-v4-pro")
    graph.clear_graph_cache()

    calls = {"n": 0}

    class StubLLM:
        def invoke(self, msgs):
            return "ok"

    def fake_get_llm(model=None):
        calls["n"] += 1
        return StubLLM()

    monkeypatch.setattr(llm_mod, "get_llm", fake_get_llm)

    g1 = graph.build_graph()
    g2 = graph.build_graph()
    assert g1 is g2
    assert calls["n"] == 1

    # Rotating API key invalidates cache automatically
    monkeypatch.setenv("AGENT_LLM_API_KEY", "sk-cache-key-2")
    g3 = graph.build_graph()
    assert g3 is not g1
    assert calls["n"] == 2

    # Explicit llm instance bypasses cache
    custom = graph.build_graph(llm=StubLLM())
    assert custom is not g3
    assert calls["n"] == 2
    graph.clear_graph_cache()

