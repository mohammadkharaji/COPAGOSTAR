"""User onboarding & contextual tour progress sync + admin adoption stats.

Each authenticated user (including superadmin and non-admin scoped roles) can read, save,
and reset ONLY their own tour progress via `/api/tour/state` and `/api/tour/reset`
(registered in `rbac.SHELL`). Admin users can inspect aggregate adoption metrics via
`/api/admin/tour/stats` (fail-closed admin-only under `/api/admin/`).
"""
from __future__ import annotations

import re
from contextlib import closing
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from . import rbac

router = APIRouter(tags=["tour"])

_TOUR_ID_RE = re.compile(r"^[a-z0-9_]{2,40}$")
_TOUR_LABELS: dict[str, str] = {
    "welcome": "تور خوش‌آمدگویی سامانه",
    "overview": "تور نمای کلی فروش",
    "trend": "تور روند روزانه فروش",
    "monthly": "تور روند ماهانه فروش",
    "growth": "تور آنالیز رشد و افت",
    "target": "تور بودجه و تارگت",
    "branch": "تور شعب و مناطق",
    "product": "تور کالا و برند",
    "business_managers": "تور گزارش مدیران بیزینس",
    "profile": "تور پروفایل شعبه و دفتر",
    "pareto": "تور تحلیل پارتو ۲۰/۸۰",
    "customer_status": "تور وضعیت پایگاه مشتریان",
    "customer_metrics": "تور شاخص‌های خرید مشتریان",
    "vip_customers": "تور مشتریان VIP",
    "inactive": "تور مشتریان غیرفعال",
    "potential": "تور مشتریان بالقوه",
    "returns": "تور برگشتی حواله",
    "quantity": "تور تحلیل تعداد کالا",
    "inventory": "تور موجودی انبارها",
    "invoice": "تور تحلیل فاکتور",
    "customer": "تور پروفایل مشتری",
    "visitor": "تور پروفایل ویزیتور",
    "supervisor": "تور پروفایل سرپرست",
    "health": "تور سلامت داده و سینک BI",
    "tickets": "تور تیکت‌های پشتیبانی",
    "chat": "تور دستیار هوشمند فروش",
    "knowledge_base": "تور پایگاه دانش",
    "club_b2b": "تور باشگاه مشتریان B2B",
    "club_visitor": "تور باشگاه ویزیتورها",
    "admin": "تور مدیریت کاربران و دسترسی‌ها",
    "whats_new": "معرفی قابلیت‌های جدید",
}


class TourStateIn(BaseModel):
    tour_id: str = Field(min_length=2, max_length=40)
    status: Literal["in_progress", "completed", "skipped"] = "completed"
    version: int = Field(default=1, ge=1, le=999)
    last_step: int = Field(default=0, ge=0, le=100)


class TourResetIn(BaseModel):
    tour_id: str | None = Field(default=None, min_length=2, max_length=40)


def _norm_user(username: str) -> str:
    return (username or "").strip().lower()


def _validate_tour_id(tour_id: str) -> str:
    tid = (tour_id or "").strip().lower()
    if not _TOUR_ID_RE.match(tid):
        raise HTTPException(400, "شناسه تور نامعتبر است")
    return tid


def _ensure_table(con) -> None:
    con.execute(
        """CREATE TABLE IF NOT EXISTS user_tour_progress(
            username TEXT NOT NULL,
            tour_id TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'completed',
            version INTEGER NOT NULL DEFAULT 1,
            last_step INTEGER NOT NULL DEFAULT 0,
            completed_at TEXT,
            updated_at TEXT NOT NULL,
            PRIMARY KEY (username, tour_id))"""
    )


def _row_to_dict(row) -> dict:
    return {
        "tour_id": row["tour_id"],
        "status": row["status"],
        "version": int(row["version"] or 1),
        "last_step": int(row["last_step"] or 0),
        "completed_at": row["completed_at"],
        "updated_at": row["updated_at"],
    }


@router.get("/api/tour/state")
def get_tour_state():
    """Return the signed-in user's own tour progress across devices."""
    p = rbac.require()
    uname = _norm_user(p.user)
    with closing(rbac.connect(create=True)) as con:
        with rbac.write_lock:
            _ensure_table(con)
        rows = con.execute(
            "SELECT tour_id, status, version, last_step, completed_at, updated_at "
            "FROM user_tour_progress WHERE username=? ORDER BY updated_at DESC",
            (uname,),
        ).fetchall()
    tours = {r["tour_id"]: _row_to_dict(r) for r in rows}
    return {"username": p.user, "tours": tours}


@router.post("/api/tour/state")
def save_tour_state(body: TourStateIn):
    """Save or update the signed-in user's progress for one tour."""
    p = rbac.require()
    uname = _norm_user(p.user)
    tid = _validate_tour_id(body.tour_id)
    now = rbac.now_iso()
    completed_at = now if body.status == "completed" else None

    with rbac.write_lock, closing(rbac.connect(create=True)) as con:
        try:
            _ensure_table(con)
            con.execute("BEGIN IMMEDIATE")
            existing = con.execute(
                "SELECT completed_at FROM user_tour_progress WHERE username=? AND tour_id=?",
                (uname, tid),
            ).fetchone()
            keep_completed = completed_at or (existing["completed_at"] if existing and body.status == "completed" else None)
            con.execute(
                """INSERT INTO user_tour_progress(username, tour_id, status, version, last_step, completed_at, updated_at)
                   VALUES (?,?,?,?,?,?,?)
                   ON CONFLICT (username, tour_id) DO UPDATE SET
                     status=excluded.status,
                     version=excluded.version,
                     last_step=excluded.last_step,
                     completed_at=COALESCE(excluded.completed_at, user_tour_progress.completed_at),
                     updated_at=excluded.updated_at""",
                (uname, tid, body.status, body.version, body.last_step, keep_completed, now),
            )
            row = con.execute(
                "SELECT tour_id, status, version, last_step, completed_at, updated_at "
                "FROM user_tour_progress WHERE username=? AND tour_id=?",
                (uname, tid),
            ).fetchone()
            con.commit()
        except Exception:
            con.rollback()
            raise

    return {"ok": True, "tour": _row_to_dict(row)}


@router.post("/api/tour/reset")
def reset_tour_state(body: TourResetIn | None = None):
    """Reset one or all tours for the signed-in user so onboarding/tips can replay."""
    p = rbac.require()
    uname = _norm_user(p.user)
    tid = _validate_tour_id(body.tour_id) if (body and body.tour_id) else None

    with rbac.write_lock, closing(rbac.connect(create=True)) as con:
        try:
            _ensure_table(con)
            con.execute("BEGIN IMMEDIATE")
            if tid:
                con.execute(
                    "DELETE FROM user_tour_progress WHERE username=? AND tour_id=?",
                    (uname, tid),
                )
            else:
                con.execute("DELETE FROM user_tour_progress WHERE username=?", (uname,))
            con.commit()
        except Exception:
            con.rollback()
            raise

    return {"ok": True, "reset": tid or "all"}


@router.get("/api/admin/tour/stats")
def admin_tour_stats():
    """Admin-only aggregate adoption metrics for user onboarding & contextual tours."""
    p = rbac.require()
    if not (p.is_admin or p.superadmin):
        raise HTTPException(403, "فقط مدیر سامانه به آمار تور آموزشی دسترسی دارد")

    with closing(rbac.connect(create=True)) as con:
        with rbac.write_lock:
            _ensure_table(con)
        active_users_row = con.execute("SELECT COUNT(*) FROM users WHERE is_active = 1").fetchone()
        active_users = int(active_users_row[0] or 0) if active_users_row else 0

        user_rows = con.execute("SELECT username, display_name FROM users").fetchall()
        display_map = {_norm_user(r["username"]): (r["display_name"] or r["username"]) for r in user_rows}

        agg_rows = con.execute(
            """SELECT tour_id,
                      COUNT(*) FILTER (WHERE status = 'completed') AS completed_count,
                      COUNT(*) FILTER (WHERE status = 'skipped') AS skipped_count,
                      COUNT(*) FILTER (WHERE status = 'in_progress') AS in_progress_count
               FROM user_tour_progress
               GROUP BY tour_id
               ORDER BY completed_count DESC, tour_id ASC"""
        ).fetchall()

        recent_rows = con.execute(
            """SELECT username, tour_id, status, version, last_step, updated_at
               FROM user_tour_progress
               ORDER BY updated_at DESC
               LIMIT 15"""
        ).fetchall()

    by_tour = []
    welcome_completed = 0
    welcome_skipped = 0
    for r in agg_rows:
        tid = r["tour_id"]
        c_cnt = int(r["completed_count"] or 0)
        s_cnt = int(r["skipped_count"] or 0)
        i_cnt = int(r["in_progress_count"] or 0)
        if tid == "welcome":
            welcome_completed = c_cnt
            welcome_skipped = s_cnt
        by_tour.append(
            {
                "tour_id": tid,
                "label": _TOUR_LABELS.get(tid, tid),
                "completed": c_cnt,
                "skipped": s_cnt,
                "in_progress": i_cnt,
                "total": c_cnt + s_cnt + i_cnt,
            }
        )

    denom = max(active_users, welcome_completed + welcome_skipped, 1)
    welcome_rate = round((welcome_completed / denom) * 100, 1) if (active_users > 0 or welcome_completed > 0) else 0.0

    recent = [
        {
            "username": r["username"],
            "display_name": display_map.get(_norm_user(r["username"]), r["username"]),
            "tour_id": r["tour_id"],
            "tour_label": _TOUR_LABELS.get(r["tour_id"], r["tour_id"]),
            "status": r["status"],
            "version": int(r["version"] or 1),
            "last_step": int(r["last_step"] or 0),
            "updated_at": r["updated_at"],
        }
        for r in recent_rows
    ]

    return {
        "active_users": active_users,
        "welcome_completed": welcome_completed,
        "welcome_skipped": welcome_skipped,
        "welcome_completion_rate": min(welcome_rate, 100.0),
        "by_tour": by_tour,
        "recent": recent,
    }
