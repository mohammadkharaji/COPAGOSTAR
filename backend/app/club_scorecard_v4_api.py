"""REST API for Scorecard + EGM v4 (visitor/supervisor/branch_manager, nudge, 4-level leaderboard, target upload)."""
from __future__ import annotations

from collections import defaultdict
from datetime import datetime
import json
from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from . import club, club_scorecard_v4 as v4, club_store, rbac
from .config import CORES, DEFAULT_CORE
from .db import staged_connect

router = APIRouter(prefix="/api/club/visitor/v4")
admin_router = APIRouter(prefix="/api/admin/club/visitor/v4")


def _get_plan(plan_id: int | None, core: str = DEFAULT_CORE) -> dict:
    ccon = club_store.connect()
    try:
        if plan_id is not None:
            row = ccon.execute(
                "SELECT id, name, core, role_level, start_key, end_key, config_json, active FROM club_plans WHERE id=?",
                [plan_id],
            ).fetchone()
        else:
            row = ccon.execute(
                "SELECT id, name, core, role_level, start_key, end_key, config_json, active "
                "FROM club_plans WHERE core=? AND active=TRUE ORDER BY id DESC LIMIT 1",
                [core],
            ).fetchone()
    finally:
        ccon.close()
    if not row:
        raise HTTPException(404, "طرح نردبانی v4 پیدا نشد")
    return {
        "id": int(row[0]), "name": row[1], "core": row[2], "role_level": row[3],
        "start_key": int(row[4]), "end_key": int(row[5]),
        "config_json": json.loads(row[6]), "active": bool(row[7]),
    }


@router.get("/plans")
def list_plans(core: str = DEFAULT_CORE):
    rbac.require()
    rbac.check_core(core)
    ccon = club_store.connect()
    try:
        rows = ccon.execute(
            "SELECT id, name, core, role_level, start_key, end_key, config_json, active, created_at "
            "FROM club_plans WHERE core=? ORDER BY id DESC",
            [core],
        ).fetchall()
    finally:
        ccon.close()
    return {
        "plans": [
            {"id": int(r[0]), "name": r[1], "core": r[2], "role_level": r[3], "start_key": int(r[4]),
             "end_key": int(r[5]), "config": json.loads(r[6]), "active": bool(r[7]), "created_at": r[8]}
            for r in rows
        ]
    }


@router.get("/leaderboard")
def leaderboard(year_month: str, plan_id: int | None = None, core: str = DEFAULT_CORE, grade: str | None = None):
    p = rbac.require()
    plan = _get_plan(plan_id, core)
    rbac.check_core(plan["core"])
    board = v4.evaluate_month_board(plan, year_month)
    rows = board["rows"]
    if grade:
        rows = [r for r in rows if r["grade"] == grade]
    if p.scope_mode != "all" and not p.is_admin:
        if p.scope_mode == "branch":
            allowed_branches = set(p.branches)
            rows = [r for r in rows if r.get("branch") in allowed_branches]
        elif p.scope_mode == "office":
            allowed_branches = {o.split("|", 1)[0] for o in p.offices if "|" in o}
            rows = [r for r in rows if r.get("branch") in allowed_branches]
        elif p.scope_mode == "supervisor":
            allowed_supervisors = set(p.supervisors)
            rows = [r for r in rows if r.get("supervisor") in allowed_supervisors]
        else:
            rows = []
        # Scoped manager/visitor: redact national rank & national payout
        rows = [{**r, "rank_national": None, "payout_rial": None} for r in rows]
    return {**board, "rows": rows}


@router.get("/scorecard")
def scorecard(year_month: str, code: str | None = None, plan_id: int | None = None, core: str = DEFAULT_CORE):
    p = rbac.require()
    link = club._link_for(p.user)
    target_code = code or (link[1] if link and link[0] == "visitor" else None)
    if not target_code:
        raise HTTPException(403, "کد عضو مشخص نیست")
    if not p.is_admin:
        if link and link[0] == "visitor":
            if target_code != link[1]:
                raise HTTPException(403, "فقط کارنامه خودتان")
        elif p.scope_mode not in ("all", "branch"):
            raise HTTPException(403, "دسترسی به کارنامه این ویزیتور مجاز نیست")

    plan = _get_plan(plan_id, core)
    rbac.check_core(plan["core"])
    board = v4.evaluate_month_board(plan, year_month)
    row = next((r for r in board["rows"] if r["code"] == target_code), None)
    if not row:
        raise HTTPException(404, "اطلاعاتی برای این کد در ماه انتخاب‌شده یافت نشد")
    if not p.is_admin and (not link or link[0] != "visitor") and p.scope_mode == "branch":
        if row.get("branch") not in set(p.branches):
            raise HTTPException(403, "این ویزیتور در محدوده شعبه شما نیست")

    ccon = club_store.connect()
    try:
        ledger = [
            {"id": int(r[0]), "entry_type": r[1], "points_delta": float(r[2]), "description": r[3], "jdate_key": int(r[4])}
            for r in ccon.execute(
                "SELECT id, entry_type, points_delta, description, jdate_key FROM club_ledger "
                "WHERE core=? AND member_code=? AND year_month=? ORDER BY id DESC LIMIT 30",
                [plan["core"], target_code, year_month],
            ).fetchall()
        ]
        sprints = [
            {"id": int(r[0]), "title": r[1], "start_key": int(r[2]), "end_key": int(r[3]),
             "target": json.loads(r[4]), "bonus_points": float(r[5])}
            for r in ccon.execute(
                "SELECT id, title, start_key, end_key, target_json, bonus_points "
                "FROM club_flash_sprints WHERE active=TRUE AND core=? AND role_level=?",
                [plan["core"], plan["role_level"]],
            ).fetchall()
        ]
    finally:
        ccon.close()

    return {**row, "plan": plan, "year_month": year_month, "ledger": ledger, "flash_sprints": sprints}


@router.get("/nudge")
def next_step_nudge(year_month: str, code: str | None = None, plan_id: int | None = None, core: str = DEFAULT_CORE):
    """Dedicated Next-Step Nudge endpoint returning exact numeric gap and motivational Persian messages."""
    sc = scorecard(year_month=year_month, code=code, plan_id=plan_id, core=core)
    nudges = [
        {"key": k["key"], "label": k["label"], **k["nudge"]}
        for k in sc.get("kpis", [])
        if k.get("nudge")
    ]
    return {"code": sc["code"], "year_month": year_month, "total_score": sc["total_score"], "nudges": nudges}


# ---------- Admin Endpoints ----------

class PlanV4Body(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    core: str = Field(DEFAULT_CORE, max_length=4)
    role_level: str = Field("visitor", pattern="^(visitor|supervisor|branch_manager)$")
    start_key: int = Field(ge=14000101, le=99991231)
    end_key: int = Field(ge=14000101, le=99991231)
    config: dict[str, Any]


class RuleV4Body(BaseModel):
    plan_id: int | None = None
    rule_type: str = Field(pattern="^(pacing_bonus|return_clawback|win_back|custom_event)$")
    name: str = Field(min_length=2, max_length=120)
    rule: dict[str, Any]


class SprintBody(BaseModel):
    core: str = Field(DEFAULT_CORE, max_length=4)
    role_level: str = Field("visitor", pattern="^(visitor|supervisor|branch_manager)$")
    title: str = Field(min_length=2, max_length=120)
    start_key: int = Field(ge=14000101, le=99991231)
    end_key: int = Field(ge=14000101, le=99991231)
    target: dict[str, Any]
    bonus_points: float = Field(gt=0)


class GradeBody(BaseModel):
    core: str = Field(DEFAULT_CORE, max_length=4)
    role_level: str = Field("visitor", pattern="^(visitor|supervisor|branch_manager)$")
    member_code: str = Field(min_length=1, max_length=64)
    grade: str = Field(pattern="^(A|B|C|هورکا|عمده|عدم حضور)$")
    custom_coverage_target: float | None = Field(None, gt=0)


class FreezeV4Body(BaseModel):
    plan_id: int = Field(ge=1)
    year_month: str = Field(pattern=r"^\d{6}$")


class TargetRowInput(BaseModel):
    branch: str
    line: str = "عمومی"
    target_category: str = "کل"
    product_group: str = "کل"
    visitor_code: str
    visitor_name: str = ""
    supervisor: str = ""
    manager: str = ""
    target_rial: float = Field(0, ge=0)
    target_qty: float = Field(0, ge=0)
    target_coverage: float | None = Field(None, ge=0)


class TargetUploadBody(BaseModel):
    core: str = Field(DEFAULT_CORE, max_length=4)
    year_month: str = Field(pattern=r"^\d{6}$")
    rows: list[TargetRowInput] = Field(min_length=1)


@admin_router.post("/plans", status_code=201)
def create_plan_v4(body: PlanV4Body):
    p = rbac.require()
    if not p.is_admin:
        raise HTTPException(403, "فقط مدیر مجاز است")
    now = datetime.now().isoformat(timespec="seconds")
    with club_store.write_lock:
        ccon = club_store.connect()
        try:
            nid = ccon.execute("SELECT COALESCE(MAX(id), 0) + 1 FROM club_plans").fetchone()[0]
            ccon.execute(
                "INSERT INTO club_plans VALUES (?,?,?,?,?,?,?,?,?,?)",
                [nid, body.name, body.core, body.role_level, body.start_key, body.end_key,
                 json.dumps(body.config, ensure_ascii=False), True, p.user, now],
            )
        finally:
            ccon.close()
    return {"id": int(nid)}


@admin_router.post("/rules", status_code=201)
def create_rule_v4(body: RuleV4Body):
    p = rbac.require()
    if not p.is_admin:
        raise HTTPException(403, "فقط مدیر مجاز است")
    now = datetime.now().isoformat(timespec="seconds")
    with club_store.write_lock:
        ccon = club_store.connect()
        try:
            nid = ccon.execute("SELECT COALESCE(MAX(id), 0) + 1 FROM club_rules").fetchone()[0]
            ccon.execute(
                "INSERT INTO club_rules VALUES (?,?,?,?,?,?,?)",
                [nid, body.plan_id, body.rule_type, body.name, json.dumps(body.rule, ensure_ascii=False), True, now],
            )
        finally:
            ccon.close()
    return {"id": int(nid)}


@admin_router.post("/sprints", status_code=201)
def create_sprint(body: SprintBody):
    p = rbac.require()
    if not p.is_admin:
        raise HTTPException(403, "فقط مدیر مجاز است")
    now = datetime.now().isoformat(timespec="seconds")
    with club_store.write_lock:
        ccon = club_store.connect()
        try:
            nid = ccon.execute("SELECT COALESCE(MAX(id), 0) + 1 FROM club_flash_sprints").fetchone()[0]
            ccon.execute(
                "INSERT INTO club_flash_sprints VALUES (?,?,?,?,?,?,?,?,?,?)",
                [nid, body.core, body.role_level, body.title, body.start_key, body.end_key,
                 json.dumps(body.target, ensure_ascii=False), body.bonus_points, True, now],
            )
        finally:
            ccon.close()
    return {"id": int(nid)}


@admin_router.put("/grades")
def upsert_grade(body: GradeBody):
    p = rbac.require()
    if not p.is_admin:
        raise HTTPException(403, "فقط مدیر مجاز است")
    now = datetime.now().isoformat(timespec="seconds")
    with club_store.write_lock:
        ccon = club_store.connect()
        try:
            ccon.execute(
                "INSERT OR REPLACE INTO club_grades VALUES (?,?,?,?,?,?,?)",
                [body.core, body.role_level, body.member_code, body.grade, body.custom_coverage_target, p.user, now],
            )
        finally:
            ccon.close()
    return {"ok": True}


@admin_router.post("/snapshots/freeze")
def freeze_v4(body: FreezeV4Body):
    p = rbac.require()
    if not p.is_admin:
        raise HTTPException(403, "فقط مدیر مجاز است")
    plan = _get_plan(body.plan_id)
    board = v4.evaluate_month_board(plan, body.year_month)
    now = datetime.now().isoformat(timespec="seconds")
    with club_store.write_lock:
        ccon = club_store.connect()
        try:
            ccon.execute(
                "DELETE FROM club_monthly_snapshots WHERE plan_id=? AND year_month=? AND role_level=?",
                [plan["id"], body.year_month, plan["role_level"]],
            )
            for r in board["rows"]:
                ccon.execute(
                    "INSERT INTO club_monthly_snapshots VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    [plan["id"], body.year_month, plan["role_level"], r["code"], r["name"], r["branch"],
                     r["supervisor"], r["grade"], r["base_score"], r["egm_bonus_score"], r["sprint_score"],
                     r["total_score"], json.dumps(r["kpis"], ensure_ascii=False),
                     r["rank_national"], r["rank_grade"], r["rank_branch"], r["rank_supervisor"],
                     r["payout_rial"], "frozen", 1, p.user, now],
                )
        finally:
            ccon.close()
    return {"ok": True, "frozen_count": len(board["rows"])}


@admin_router.post("/targets/upload")
def upload_targets(body: TargetUploadBody):
    """Upsert monthly quantitative (target_qty), rial (target_rial), and coverage targets into fact_target."""
    p = rbac.require()
    if not p.is_admin:
        raise HTTPException(403, "فقط مدیر مجاز است")
    if body.core not in CORES:
        raise HTTPException(400, "هسته نامعتبر است")
    core_name = CORES[body.core]
    chunk_id = f"target_{body.core}_{body.year_month}_ui"
    with staged_connect() as con:
        cols = {r[0] for r in con.execute(
            "SELECT column_name FROM information_schema.columns WHERE table_name='fact_target'").fetchall()}
        if "target_qty" not in cols:
            con.execute("ALTER TABLE fact_target ADD COLUMN target_qty DOUBLE")
        con.execute("BEGIN")
        try:
            con.execute("DELETE FROM fact_target WHERE core=? AND month=? AND chunk_id=?", [core_name, body.year_month, chunk_id])
            for row in body.rows:
                con.execute(
                    "INSERT INTO fact_target (chunk_id, core, month, branch, line, target_category, product_group, "
                    "visitor_code, visitor_name, supervisor, manager, target_rial, target_coverage, target_qty) "
                    "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    [chunk_id, core_name, body.year_month, row.branch, row.line, row.target_category, row.product_group,
                     row.visitor_code, row.visitor_name or row.visitor_code, row.supervisor, row.manager,
                     row.target_rial, row.target_coverage, row.target_qty],
                )
            con.execute("COMMIT")
        except Exception:
            con.execute("ROLLBACK")
            raise
    rbac.audit(p.user, "club.targets.upload", "fact_target", chunk_id, {"rows": len(body.rows)})
    return {"ok": True, "rows_inserted": len(body.rows)}
