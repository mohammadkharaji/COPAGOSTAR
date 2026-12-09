"""Phase 4 ports: three-tier roles (supervisor/branch_manager) and ranked payouts in the v3 ladder engine."""
import pytest
from test_api import build_client, make_row, product_tsv
from test_target import target_tsv, LINE

S = "SRSalesProcedure1405"
PRODUCT = product_tsv(("P1", "گروه الف", "ز", "دسته A"), ("P2", "گروه ب", "ز", "دسته B"))
KG = "کوپا گستر"
LAD = [[0.6, 8.75], [0.7, 11.38], [0.8, 14.79], [0.9, 19.23], [1.05, 25]]


def trow(month, branch, cat, group, rial, code, name, cov="", sup="سرپرست الف"):
    return [month, branch, LINE, cat, group, code, name, sup, "مدیر", str(rial), cov]


def sales():
    """Two supervisors, two branches; each supervisor sells one group. A 140508 sale exists so 140507 counts as completed."""
    return {"sr_kg_140507": [
        make_row(S, "1", "C1", "850", "1", vcode="11", vname="علی", sup="سرپرست الف", branch="شعبه تهران", ucode="P1", date="1405/07/05", line=LINE),
        make_row(S, "2", "C2", "400", "1", vcode="12", vname="رضا", sup="سرپرست الف", branch="شعبه تهران", ucode="P2", date="1405/07/06", line=LINE),
        make_row(S, "3", "C3", "900", "1", vcode="21", vname="کارن", sup="سرپرست ب", branch="شعبه کرج", ucode="P1", date="1405/07/07", line=LINE),
    ], "sr_kg_140508": [
        make_row(S, "4", "C4", "10", "1", vcode="11", vname="علی", sup="سرپرست الف", branch="شعبه تهران", ucode="P1", date="1405/08/02", line=LINE),
    ]}


@pytest.fixture()
def client(tmp_path, monkeypatch):
    from app import club_ladder_report
    club_ladder_report.clear_cache()
    c = build_client(tmp_path, monkeypatch, sales(), product=PRODUCT)
    # Supervisor targets: supervisor rows are the sum of their visitors' rows
    (tmp_path / "raw" / "target_kg_140507.tsv").write_text(target_tsv(
        trow("140507", "شعبه تهران", "دسته A", "گروه الف", 600, "11", "علی", sup="سرپرست الف"),
        trow("140507", "شعبه تهران", "دسته B", "گروه ب", 500, "12", "رضا", sup="سرپرست الف"),
        trow("140507", "شعبه کرج", "دسته A", "گروه الف", 700, "21", "کارن", sup="سرپرست ب")), encoding="utf-8")
    from app import ingest
    assert all(r["status"] == "loaded" for r in ingest.ingest_all() if r["file"].startswith("target_"))
    return c


def cfg(**over):
    base = {"kpis": [{"key": "rial", "label": "ریالی کل", "metric": "rial", "weight": 1.0, "ladder": LAD}],
            "grade_bands": [{"grade": "C", "min_rial": 0}],
            "prize_table": []}
    return {**base, **over}


def ladder_plan(c, role="visitor", config=None, **over):
    body = {"name": "نردبان", "core": "kg", "start_key": 14050701, "end_key": 14050730, "plan_type": "ladder",
            "config": config if config is not None else cfg(**over), "role_level": role}
    return c.post("/api/club/visitor/plans", json=body)


def test_supervisor_role_groups_rows_by_supervisor(client):
    pid = ladder_plan(client, role="supervisor").json()["id"]
    body = client.get("/api/club/visitor/points", params={"plan_id": pid}).json()
    assert body["available"] is True
    rows = {r["code"]: r for r in body["rows"]}
    assert set(rows) == {"سرپرست الف", "سرپرست ب"}          # grouped by supervisor, not visitor
    assert rows["سرپرست الف"]["name"] == "سرپرست الف" and rows["سرپرست ب"]["name"] == "سرپرست ب"
    # الف: targets 600+500=1100, actuals 850+400=1250 -> ratio 1.136 -> top step 25
    assert rows["سرپرست الف"]["months"]["140507"] == pytest.approx(25.0)
    # ب: target 700, actual 900 -> 1.286 -> 25
    assert rows["سرپرست ب"]["months"]["140507"] == pytest.approx(25.0)
    assert rows["سرپرست الف"]["rank_national"] == 1          # dense rank on totals


def test_branch_manager_role_groups_rows_by_branch(client):
    pid = ladder_plan(client, role="branch_manager").json()["id"]
    body = client.get("/api/club/visitor/points", params={"plan_id": pid}).json()
    rows = {r["code"]: r for r in body["rows"]}
    assert set(rows) == {"شعبه تهران", "شعبه کرج"}
    # تهران: targets 600+500=1100, actuals 1250 -> 25 ; کرج: 700 target, 900 actual -> 25 ; ranks tie dense -> both 1
    assert rows["شعبه تهران"]["months"]["140507"] == pytest.approx(25.0)
    assert rows["شعبه کرج"]["rank_national"] == rows["شعبه تهران"]["rank_national"]


def test_b2b_plan_rejects_non_visitor_role(client):
    r = client.post("/api/club/b2b/plans", json={"name": "xy", "core": "kg", "start_key": 14050701,
                                                 "end_key": 14050730, "role_level": "supervisor"})
    assert r.status_code == 400


def test_payout_table_validation_errors(client):
    # rank_1_amount below step_down_amount
    bad = cfg(payout_table={"mode": "linear_decay", "max_rank": 3, "rank_1_amount": 100, "step_down_amount": 200})
    r = ladder_plan(client, config=bad)
    assert r.status_code == 400 and "رتبه اول" in r.json()["detail"]
    # negative amount rejected by the model
    bad2 = cfg(payout_table={"mode": "custom_bands", "custom_bands": [{"rank_from": 0, "rank_to": 2, "amount": 50}]})
    assert ladder_plan(client, config=bad2).status_code == 400
    # overlapping custom bands
    bad3 = cfg(payout_table={"mode": "custom_bands", "custom_bands": [
        {"rank_from": 1, "rank_to": 2, "amount": 50}, {"rank_from": 2, "rank_to": 3, "amount": 40}]})
    r3 = ladder_plan(client, config=bad3)
    assert r3.status_code == 400 and "هم‌پوشانی" in r3.json()["detail"]


def test_leaderboard_includes_payout_from_dense_rank(client):
    payout = {"mode": "linear_decay", "max_rank": 3, "rank_1_amount": 300, "step_down_amount": 100}
    pid = ladder_plan(client, payout_table=payout).json()["id"]
    body = client.get("/api/club/visitor/points", params={"plan_id": pid}).json()
    rows = {r["code"]: r for r in body["rows"]}
    ali, reza, karen = rows["11"], rows["12"], rows["21"]
    # راتو درست: علی 850/600=1.417 -> 25; رضا 400/500=0.8 -> 14.79; کارن 900/700=1.286 -> 25
    # Split-pot on rank-1 tie (P1-07): علی & کارن share slots 1+2 => (300+200)/2 = 250 each
    assert rows["11"]["payout"] == 250.0    # rank 1 tied (split slots 1 & 2)
    assert rows["21"]["payout"] == 250.0    # same dense rank 1
    assert rows["12"]["payout"] == 200      # rank 2 (300 - 1*100)
    assert ali["payout"] == 250.0 and karen["payout"] == 250.0


def test_freeze_carries_payout(client):
    payout = {"mode": "linear_decay", "max_rank": 3, "rank_1_amount": 300, "step_down_amount": 100}
    pid = ladder_plan(client, payout_table=payout).json()["id"]
    r = client.post(f"/api/admin/club/visitor/snapshots/freeze", json={"plan_id": pid, "month": "140507"})
    assert r.status_code in (200, 201)
    body = client.get("/api/club/visitor/points", params={"plan_id": pid}).json()
    rows = {row["code"]: row for row in body["rows"]}
    assert rows["11"]["payout"] == 250.0 and rows["12"]["payout"] == 200


def test_payout_zero_without_table(client):
    pid = ladder_plan(client).json()["id"]
    body = client.get("/api/club/visitor/points", params={"plan_id": pid}).json()
    assert all(r["payout"] == 0.0 for r in body["rows"])
