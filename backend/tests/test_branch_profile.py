"""Branch 360-degree profile & sub-office (account_class) breakdown and RBAC isolation tests."""
import pytest
from fastapi.testclient import TestClient

from test_api import COLS, TEST_PASSWORD, build_client, make_row

S = "SRSalesProcedure1405"
FS = chr(31)
OFFICE_COL = COLS.index("SR[طبقه حساب مشتری]")


def _row(inv, cust, rv, qty, branch, office, sup="سرپرست ۱", vcode="11", vname="علی رضایی"):
    line = make_row(S, inv, cust, str(rv), str(qty), branch=branch, sup=sup, vcode=vcode, vname=vname, date="1405/07/05", brand="A")
    vals = line.split(FS)
    vals[OFFICE_COL] = office
    return FS.join(vals)


@pytest.fixture()
def client(tmp_path, monkeypatch):
    # Note: کرج also uses "شعبه غرب تهران" intentionally in one row to ensure `share` denominator uses core total,
    # never cross-branch account_class totals.
    rows = [
        _row("1", "C1", 1000, 10, "شعبه تهران", "شعبه غرب تهران", sup="سرپرست غرب", vcode="11", vname="علی"),
        _row("2", "C2", 3000, 30, "شعبه تهران", "شعبه شرق تهران", sup="سرپرست شرق", vcode="12", vname="رضا"),
        _row("3", "C3", 2000, 20, "شعبه کرج", "شعبه غرب تهران", sup="سرپرست کرج", vcode="13", vname="سهراب"),
    ]
    return build_client(tmp_path, monkeypatch, {"sr_kg_140507": rows})


def test_branch_profile_lists_offices_and_supervisors(client):
    r = client.get("/api/profile/branch/شعبه تهران")
    assert r.status_code == 200, r.text
    j = r.json()
    assert j["selected_office"] is None
    assert j["sales_rial"] == 4000
    assert j["office_count"] == 2
    assert [o["office"] for o in j["offices"]] == ["شعبه شرق تهران", "شعبه غرب تهران"]
    assert j["offices"][0]["share"] == pytest.approx(3000 / 4000)
    assert j["offices"][1]["share"] == pytest.approx(1000 / 4000)
    assert j["branch_share"] == pytest.approx(1.0)
    assert {s["name"] for s in j["supervisors"]} == {"سرپرست غرب", "سرپرست شرق"}


def test_branch_profile_filters_single_office_and_keeps_core_and_branch_shares(client):
    r = client.get("/api/profile/branch/شعبه تهران", params={"office": "شعبه غرب تهران"})
    assert r.status_code == 200, r.text
    j = r.json()
    assert j["selected_office"] == "شعبه غرب تهران"
    assert j["sales_rial"] == 1000
    assert j["sales_cartons"] == pytest.approx(10.0)
    # Branch share is relative to شعبه تهران (1000 / 4000), core share is relative to total core (1000 / 6000)
    assert j["branch_share"] == pytest.approx(1000 / 4000)
    assert j["share"] == pytest.approx(1000 / 6000)
    # Office switcher list still contains all offices of شعبه تهران
    assert j["office_count"] == 2
    assert {o["office"] for o in j["offices"]} == {"شعبه غرب تهران", "شعبه شرق تهران"}
    assert [s["name"] for s in j["supervisors"]] == ["سرپرست غرب"]


def test_office_scoped_user_only_sees_assigned_office_in_branch_profile(client):
    role_id = client.post(
        "/api/admin/roles",
        json={"name": "مدیر دفتر غرب", "pages": ["profile"], "cores": ["kg"], "scope_mode": "office", "passkey_policy": "off"},
    ).json()["id"]
    r_user = client.post(
        "/api/admin/users",
        json={
            "username": "tehran.west",
            "password": TEST_PASSWORD,
            "role_id": role_id,
            "offices": ["شعبه تهران|شعبه غرب تهران"],
        },
    )
    assert r_user.status_code == 201, r_user.text

    c2 = TestClient(client.app, base_url="https://testserver")
    assert c2.post("/api/auth/login", json={"username": "tehran.west", "password": TEST_PASSWORD}).status_code == 200

    # Whole-branch view for this user is scoped strictly to their assigned office
    whole = c2.get("/api/profile/branch/شعبه تهران").json()
    assert whole["sales_rial"] == 1000
    assert [o["office"] for o in whole["offices"]] == ["شعبه غرب تهران"]

    # Requesting the other office in the same branch returns 0 sales (never leaks شرق)
    other = c2.get("/api/profile/branch/شعبه تهران", params={"office": "شعبه شرق تهران"}).json()
    assert other["sales_rial"] == 0
    assert [o["office"] for o in other["offices"]] == ["شعبه غرب تهران"]


def test_profile_only_role_can_access_branch_offices(client):
    role_id = client.post(
        "/api/admin/roles",
        json={"name": "فقط پروفایل شعبه", "pages": ["profile"], "cores": ["kg"], "scope_mode": "all", "passkey_policy": "off"},
    ).json()["id"]
    client.post(
        "/api/admin/users",
        json={"username": "profile.reader", "password": TEST_PASSWORD, "role_id": role_id},
    )
    c2 = TestClient(client.app, base_url="https://testserver")
    assert c2.post("/api/auth/login", json={"username": "profile.reader", "password": TEST_PASSWORD}).status_code == 200
    assert c2.get("/api/branch-offices", params={"core": "kg"}).status_code == 200


def test_excluded_stray_branch_office_pairings(tmp_path, monkeypatch):
    """Stray cross-branch (branch, account_class) rows are hidden from sub-office lists,
    profile office switchers, cascading office filters, and admin scope options, while
    valid parent-child hierarchies (اصفهان→شهرکرد/کاشان، رشت→تالش، کرج→قزوین) stay intact."""
    rows = [
        # تهران: غرب تهران (valid) + کرج (stray -> excluded)
        _row("1", "C1", 5000, 50, "شعبه تهران", "شعبه غرب تهران"),
        _row("2", "C2", 4000, 40, "شعبه تهران", "شعبه شرق تهران"),
        _row("3", "C3", 100, 1, "شعبه تهران", "شعبه کرج"),
        # کرج: کرج & قزوین (valid) + غرب تهران (stray -> excluded)
        _row("4", "C4", 3000, 30, "شعبه کرج", "شعبه کرج"),
        _row("5", "C5", 200, 2, "شعبه کرج", "شعبه قزوین"),
        _row("6", "C6", 50, 1, "شعبه کرج", "شعبه غرب تهران"),
        # اصفهان: اصفهان + کاشان + شهرکرد (all valid)
        _row("7", "C7", 2500, 25, "شعبه اصفهان", "شعبه اصفهان"),
        _row("8", "C8", 400, 4, "شعبه اصفهان", "شعبه کاشان"),
        _row("9", "C9", 300, 3, "شعبه اصفهان", "شعبه شهرکرد"),
        # شهرکرد: شهرکرد (valid) + کاشان & اصفهان (stray -> excluded)
        _row("10", "C10", 800, 8, "شعبه شهرکرد", "شعبه شهرکرد"),
        _row("11", "C11", 30, 1, "شعبه شهرکرد", "شعبه کاشان"),
        _row("12", "C12", 10, 1, "شعبه شهرکرد", "شعبه اصفهان"),
        # رشت: رشت + تالش (valid)
        _row("13", "C13", 900, 9, "شعبه رشت", "شعبه رشت"),
        _row("14", "C14", 150, 2, "شعبه رشت", "شعبه تالش"),
        # تالش: تالش (valid) + رشت (stray -> excluded)
        _row("15", "C15", 250, 3, "شعبه تالش", "شعبه تالش"),
        _row("16", "C16", 20, 1, "شعبه تالش", "شعبه رشت"),
    ]
    c = build_client(tmp_path, monkeypatch, {"sr_kg_140507": rows})

    # 1. /api/branch-offices
    bo = {b["branch"]: [o["office"] for o in b["offices"]] for b in c.get("/api/branch-offices", params={"core": "kg"}).json()}
    assert "شعبه کرج" not in bo["شعبه تهران"]
    assert set(bo["شعبه تهران"]) == {"شعبه غرب تهران", "شعبه شرق تهران"}
    assert "شعبه غرب تهران" not in bo["شعبه کرج"]
    assert set(bo["شعبه کرج"]) == {"شعبه کرج", "شعبه قزوین"}
    assert set(bo["شعبه اصفهان"]) == {"شعبه اصفهان", "شعبه کاشان", "شعبه شهرکرد"}
    assert bo["شعبه شهرکرد"] == ["شعبه شهرکرد"]
    assert set(bo["شعبه رشت"]) == {"شعبه رشت", "شعبه تالش"}
    assert bo["شعبه تالش"] == ["شعبه تالش"]

    # 2. /api/profile/branch/{key} keeps exact branch total sales while hiding stray sub-offices
    tehran = c.get("/api/profile/branch/شعبه تهران").json()
    assert tehran["sales_rial"] == 9100
    assert "شعبه کرج" not in [o["office"] for o in tehran["offices"]]

    karaj = c.get("/api/profile/branch/شعبه کرج").json()
    assert karaj["sales_rial"] == 3250
    assert set(o["office"] for o in karaj["offices"]) == {"شعبه کرج", "شعبه قزوین"}

    shahrekord = c.get("/api/profile/branch/شعبه شهرکرد").json()
    assert [o["office"] for o in shahrekord["offices"]] == ["شعبه شهرکرد"]

    talesh = c.get("/api/profile/branch/شعبه تالش").json()
    assert [o["office"] for o in talesh["offices"]] == ["شعبه تالش"]

    # 3. /api/filters cascading office options
    assert "شعبه کرج" not in c.get("/api/filters", params={"core": "kg", "branch": "شعبه تهران"}).json()["office"]
    assert "شعبه غرب تهران" not in c.get("/api/filters", params={"core": "kg", "branch": "شعبه کرج"}).json()["office"]
    assert c.get("/api/filters", params={"core": "kg", "branch": "شعبه شهرکرد"}).json()["office"] == ["شعبه شهرکرد"]
    assert c.get("/api/filters", params={"core": "kg", "branch": "شعبه تالش"}).json()["office"] == ["شعبه تالش"]
    assert set(c.get("/api/filters", params={"core": "kg", "branch": "شعبه اصفهان"}).json()["office"]) == {
        "شعبه اصفهان", "شعبه کاشان", "شعبه شهرکرد",
    }
    assert set(c.get("/api/filters", params={"core": "kg", "branch": "شعبه رشت"}).json()["office"]) == {
        "شعبه رشت", "شعبه تالش",
    }

    # 4. /api/admin/options hides stray pairs from office scope picker
    admin_offices = set(c.get("/api/admin/options").json()["offices"])
    for stray in (
        "شعبه تهران|شعبه کرج",
        "شعبه کرج|شعبه غرب تهران",
        "شعبه شهرکرد|شعبه اصفهان",
        "شعبه شهرکرد|شعبه کاشان",
        "شعبه تالش|شعبه رشت",
    ):
        assert stray not in admin_offices
    assert "شعبه اصفهان|شعبه شهرکرد" in admin_offices
    assert "شعبه اصفهان|شعبه کاشان" in admin_offices
    assert "شعبه رشت|شعبه تالش" in admin_offices


def test_single_office_excludes_spillover_supervisors_and_visitors(tmp_path, monkeypatch):
    """In a single-office branch profile, supervisors and visitors whose primary office is another
    office in the same branch must not pollute the office's supervisors/visitors tables, while
    satellite offices with no dedicated primary supervisor fall back to significant (>=5%) ones."""
    rows = [
        # West Tehran home supervisor & visitor
        _row("1", "C1", 5000, 50, "شعبه تهران", "شعبه غرب تهران", sup="سرپرست غرب", vcode="11", vname="ویزیتور غرب"),
        # East Tehran home supervisor & visitor, plus a small spillover invoice to a West Tehran customer
        _row("2", "C2", 6000, 60, "شعبه تهران", "شعبه شرق تهران", sup="سرپرست شرق", vcode="12", vname="ویزیتور شرق"),
        _row("3", "C3", 400, 4, "شعبه تهران", "شعبه غرب تهران", sup="سرپرست شرق", vcode="12", vname="ویزیتور شرق"),
        # South Tehran home supervisor who also covers satellite office Varamin, plus tiny noise in Varamin
        _row("4", "C4", 4000, 40, "شعبه تهران", "شعبه جنوب تهران", sup="سرپرست جنوب", vcode="13", vname="ویزیتور جنوب"),
        _row("5", "C5", 1000, 10, "شعبه تهران", "شعبه ورامین", sup="سرپرست جنوب", vcode="13", vname="ویزیتور جنوب"),
        _row("6", "C6", 10, 1, "شعبه تهران", "شعبه ورامین", sup="سرپرست شرق", vcode="12", vname="ویزیتور شرق"),
    ]
    c = build_client(tmp_path, monkeypatch, {"sr_kg_140507": rows})

    west = c.get("/api/profile/branch/شعبه تهران", params={"office": "شعبه غرب تهران"}).json()
    assert west["sales_rial"] == 5400  # Exact invoice total for West customers
    assert [s["name"] for s in west["supervisors"]] == ["سرپرست غرب"]
    assert [v["code"] for v in west["visitors"]] == ["11"]

    east = c.get("/api/profile/branch/شعبه تهران", params={"office": "شعبه شرق تهران"}).json()
    assert [s["name"] for s in east["supervisors"]] == ["سرپرست شرق"]
    assert [v["code"] for v in east["visitors"]] == ["12"]

    # Satellite office Varamin has no primary supervisor -> falls back to significant (>=5%) supervisor only
    varamin = c.get("/api/profile/branch/شعبه تهران", params={"office": "شعبه ورامین"}).json()
    assert [s["name"] for s in varamin["supervisors"]] == ["سرپرست جنوب"]
