import pytest

from tests.test_rbac import _login, _mkrole, _mkuser, build_client, sales  # noqa: F401


@pytest.fixture()
def client(tmp_path, monkeypatch):
    return build_client(tmp_path, monkeypatch, sales())


def test_knowledge_base_seeded_read_and_search(client):
    role = _mkrole(client, "بیننده پایگاه دانش", "all", pages=("overview", "knowledge_base"))
    _mkuser(client, "reader", role)
    reader = _login(client.app, "reader")

    res = reader.get("/api/knowledge-base")
    assert res.status_code == 200
    data = res.json()
    assert len(data["articles"]) >= 8
    assert data["is_admin"] is False
    assert any(c["id"] == "kpi" for c in data["categories"])

    # Search and category filtering
    filtered = reader.get("/api/knowledge-base", params={"category": "kpi", "q": "unit_multiplier"})
    assert filtered.status_code == 200
    assert len(filtered.json()["articles"]) == 1

    # Single article read
    aid = filtered.json()["articles"][0]["id"]
    detail = reader.get(f"/api/knowledge-base/{aid}")
    assert detail.status_code == 200
    assert detail.json()["article"]["id"] == aid


def test_knowledge_base_rbac_and_admin_crud(client):
    no_kb_role = _mkrole(client, "بدون پایگاه دانش", "all", pages=("overview",))
    kb_role = _mkrole(client, "با پایگاه دانش", "all", pages=("overview", "knowledge_base"))
    _mkuser(client, "nokb", no_kb_role)
    _mkuser(client, "viewer", kb_role)

    nokb = _login(client.app, "nokb")
    viewer = _login(client.app, "viewer")
    admin = _login(client.app, "admin")

    # User without knowledge_base page gets 403
    assert nokb.get("/api/knowledge-base").status_code == 403

    # Non-admin with knowledge_base page cannot create/update/delete
    payload = {
        "title": "مقاله تستی جدید",
        "category": "overview",
        "summary": "خلاصه تستی",
        "content": "این یک متن تستی با طول کافی برای پایگاه دانش است.",
        "tags": ["تست", "مستندات"],
        "is_pinned": True,
        "sort_order": 5,
    }
    assert viewer.post("/api/knowledge-base", json=payload).status_code == 403

    # Admin creates, updates, and deletes
    created = admin.post("/api/knowledge-base", json=payload)
    assert created.status_code == 200
    aid = created.json()["article"]["id"]
    assert created.json()["article"]["title"] == "مقاله تستی جدید"

    updated_payload = {**payload, "title": "مقاله ویرایش‌شده"}
    updated = admin.put(f"/api/knowledge-base/{aid}", json=updated_payload)
    assert updated.status_code == 200
    assert updated.json()["article"]["title"] == "مقاله ویرایش‌شده"

    deleted = admin.delete(f"/api/knowledge-base/{aid}")
    assert deleted.status_code == 200
    assert admin.get(f"/api/knowledge-base/{aid}").status_code == 404
