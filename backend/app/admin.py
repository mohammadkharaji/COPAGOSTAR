"""Admin API: users, roles and the audit log. Every route here is admin-only (enforced by the middleware in app.api).

Rules kept inside one transaction with the change itself: a role that users still hold cannot be deleted, and no change may
leave the database without an active admin user once it had one (the environment superadmin is not counted, so the last
database admin cannot be removed even though the superadmin could always repair things).
"""
from __future__ import annotations

import json
import os
import sqlite3
from contextlib import closing
from datetime import datetime, timedelta
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field

from . import auth, diagnostics, login_alerts, network_security, passkey, password_policy, rbac, welcome_email, widget_tokens
from .config import CORES, DB_PATH
from .db import connect as connect_sales
from .query_helpers import is_excluded_branch_office

router = APIRouter(prefix="/api/admin")


class RoleBody(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    description: str = Field("", max_length=300)
    pages: list[str] = Field(default_factory=list, max_length=64)
    cores: list[str] = Field(default_factory=list, max_length=16)
    scope_mode: str = Field("all", max_length=20)
    is_admin: bool = False
    passkey_policy: Literal["off", "optional", "required"] | None = None


class RolePatch(BaseModel):
    name: str | None = Field(None, min_length=2, max_length=60)
    description: str | None = Field(None, max_length=300)
    pages: list[str] | None = Field(None, max_length=64)
    cores: list[str] | None = Field(None, max_length=16)
    scope_mode: str | None = Field(None, max_length=20)
    is_admin: bool | None = None
    passkey_policy: Literal["off", "optional", "required"] | None = None


class UserBody(BaseModel):
    username: str = Field(max_length=64)
    password: str = Field("", max_length=256)
    role_id: int
    display_name: str = Field("", max_length=100)
    email: str = Field("", max_length=160)
    is_active: bool = True
    branches: list[str] = Field(default_factory=list, max_length=500)
    supervisors: list[str] = Field(default_factory=list, max_length=2000)
    offices: list[str] = Field(default_factory=list, max_length=500)
    trade_supervisors: list[str] = Field(default_factory=list, max_length=100)
    business_managers: list[str] = Field(default_factory=list, max_length=100)
    regional_manager: str | None = Field(None, max_length=120)
    ip_exempt: bool = False
    must_change_password: bool | None = None


class UserPatch(BaseModel):
    display_name: str | None = Field(None, max_length=100)
    email: str | None = Field(None, max_length=160)
    role_id: int | None = None
    is_active: bool | None = None
    branches: list[str] | None = Field(None, max_length=500)
    supervisors: list[str] | None = Field(None, max_length=2000)
    offices: list[str] | None = Field(None, max_length=500)
    trade_supervisors: list[str] | None = Field(None, max_length=100)
    business_managers: list[str] | None = Field(None, max_length=100)
    regional_manager: str | None = Field(None, max_length=120)
    ip_exempt: bool | None = None


class PasswordBody(BaseModel):
    password: str = Field("", max_length=256)
    generate_random: bool = False
    must_change_password: bool = True
    send_email: bool = False


class OwnPasswordBody(BaseModel):
    current_password: str = Field(max_length=256)
    new_password: str = Field(max_length=256)


def _clean(values: list[str], allowed: tuple | None, what: str) -> list[str]:
    out = []
    for v in values:
        v = v.strip()
        if not v or len(v) > 200:
            raise HTTPException(400, f"{what} نامعتبر است")
        if allowed is not None and v not in allowed:
            raise HTTPException(400, f"{what} ناشناخته: {v}")
        if v not in out:
            out.append(v)
    return out


def _role_fields(pages, cores, scope_mode, is_admin, name: str = "", passkey_policy: str = "required") -> dict:
    if scope_mode not in rbac.SCOPE_MODES:
        raise HTTPException(400, "حوزهٔ دسترسی نامعتبر است")
    if passkey_policy not in rbac.PASSKEY_POLICIES:
        raise HTTPException(400, "سیاست ورود با چهره نامعتبر است")
    # Face registration & authentication is strictly mandatory for every database role (only env superadmin is exempt).
    out = {"pages": _clean(pages, rbac.PAGES, "صفحه"), "cores": _clean(cores, tuple(CORES), "هسته"),
           "scope_mode": scope_mode, "is_admin": bool(is_admin), "passkey_policy": "required"}
    if out["is_admin"]:
        out["pages"] = list(rbac.PAGES)
        out["cores"] = list(CORES)
        out["scope_mode"] = "all"
    else:
        if not (out["pages"] and out["cores"]):
            raise HTTPException(400, "نقش غیرمدیر باید دست‌کم یک صفحه و یک هسته داشته باشد")
        denied = sorted(set(out["pages"]) & rbac.ADMIN_ONLY_PAGES)
        if denied:
            raise HTTPException(400, f"صفحهٔ {', '.join(denied)} فقط برای نقش مدیر است")
        if len(out["cores"]) > 1 and not rbac.is_shared_role_name(name):
            raise HTTPException(
                400,
                "دسترسی مشترک به هر دو هستهٔ مویرگی و زنجیره‌ای فقط برای نقش‌های مدیرعامل، معاونت فروش، مدیر بیزینس و دستیار بیزینس مجاز است",
            )
        if out["cores"] == ["ch"]:
            if out["scope_mode"] not in rbac.CHAIN_SCOPE_MODES:
                raise HTTPException(400, "دامنهٔ دفتر برای هستهٔ زنجیره‌ای وجود ندارد")
            kg_only = sorted(set(out["pages"]) & rbac.KG_ONLY_PAGES)
            if kg_only:
                raise HTTPException(400, f"صفحهٔ {', '.join(kg_only)} فقط برای هستهٔ کوپا گستر (مویرگی) است")
    return out


def _scope_values(core: str | None = None) -> tuple[list[str], list[tuple[str, str]], list[str]]:
    """Branch names, (branch, supervisor) pairs, and "branch|office" pairs that exist in the sales data."""
    if not DB_PATH.exists():
        return [], [], []
    if core is not None and core not in CORES:
        return [], [], []
    con = connect_sales(read_only=True)
    try:
        tables = {r[0] for r in con.execute("SELECT table_name FROM information_schema.tables").fetchall()}
        fact_tables = [t for t in ("fact_sales", "fact_returns", "fact_target") if t in tables]
        if not fact_tables:
            return [], [], []
        if core is not None:
            core_name = CORES[core]
            parts = [f"SELECT branch, supervisor FROM {t} WHERE core = ?" for t in fact_tables]
            params: list = [core_name] * len(fact_tables)
        else:
            parts = [f"SELECT branch, supervisor FROM {t}" for t in fact_tables]
            params = []
        rows = con.execute(
            f"SELECT DISTINCT branch, supervisor FROM ({' UNION ALL '.join(parts)}) "
            "WHERE branch IS NOT NULL OR supervisor IS NOT NULL",
            params,
        ).fetchall()
        offices = []
        if core != "ch" and "fact_sales" in tables:
            if core is not None:
                office_pairs = con.execute(
                    "SELECT DISTINCT branch, account_class FROM fact_sales "
                    "WHERE core = ? AND branch IS NOT NULL AND account_class IS NOT NULL AND account_class <> '' "
                    "ORDER BY 1, 2",
                    [CORES[core]],
                ).fetchall()
            else:
                office_pairs = con.execute(
                    "SELECT DISTINCT branch, account_class FROM fact_sales "
                    "WHERE branch IS NOT NULL AND account_class IS NOT NULL AND account_class <> '' "
                    "ORDER BY 1, 2").fetchall()
            offices = [f"{b}|{o}" for b, o in office_pairs if not is_excluded_branch_office(b, o)]
    finally:
        con.close()
    branches = sorted({r[0] for r in rows if r[0]})
    pairs = sorted({(r[0] or "", r[1]) for r in rows if r[1]})
    return branches, pairs, offices


def _vip_trade_supervisors() -> list[str]:
    if not DB_PATH.exists():
        return []
    con = connect_sales(read_only=True)
    try:
        has = con.execute("SELECT 1 FROM information_schema.tables WHERE table_name='dim_vip_customer'").fetchone()
        if not has:
            return []
        return [r[0] for r in con.execute("SELECT DISTINCT trade_supervisor FROM dim_vip_customer WHERE trade_supervisor <> '' ORDER BY 1").fetchall()]
    finally:
        con.close()


def _regional_managers_options() -> list[dict]:
    """Return [{name, branches: [...]}] from dim_personnel so selecting a Regional Manager auto-selects their branches."""
    if not DB_PATH.exists():
        return []
    con = connect_sales(read_only=True)
    try:
        has = con.execute("SELECT 1 FROM information_schema.tables WHERE table_name='dim_personnel'").fetchone()
        if not has:
            return []
        rows = con.execute(
            "SELECT DISTINCT TRIM(regional_manager), TRIM(branch) "
            "FROM dim_personnel "
            "WHERE regional_manager IS NOT NULL AND TRIM(regional_manager) <> '' "
            "AND branch IS NOT NULL AND TRIM(branch) <> '' "
            "ORDER BY 1, 2"
        ).fetchall()
        grouped: dict[str, list[str]] = {}
        for rm, br in rows:
            if rm and br:
                grouped.setdefault(str(rm), []).append(str(br))
        return [{"name": rm, "branches": brs} for rm, brs in grouped.items()]
    finally:
        con.close()


def _resolve_regional_manager_branches(regional_manager: str | None) -> list[str]:
    rm = (regional_manager or "").strip()
    if not rm:
        return []
    for item in _regional_managers_options():
        if item["name"] == rm:
            return list(item["branches"])
    return []


def _business_managers_options() -> list[dict]:
    if not DB_PATH.exists():
        return []
    con = connect_sales(read_only=True)
    try:
        has = con.execute("SELECT 1 FROM information_schema.tables WHERE table_name='dim_business_manager'").fetchone()
        if not has:
            return []
        rows = con.execute(
            "SELECT manager_name, product_group FROM dim_business_manager ORDER BY manager_name, product_group"
        ).fetchall()
        grouped: dict[str, list[str]] = {}
        for mgr, pg in rows:
            if mgr and pg:
                grouped.setdefault(mgr, []).append(pg)
        return [{"name": mgr, "product_groups": pgs} for mgr, pgs in grouped.items()]
    finally:
        con.close()


def _scope_lists(
    mode: str,
    branches: list[str],
    supervisors: list[str],
    offices: list[str],
    cores: list[str] | None = None,
) -> tuple[list[str], list[str], list[str]]:
    """Validate a user's assignment against the data and keep only the list the role's mode uses. The stored names are the
    exact spellings in the data, because queries compare them verbatim."""
    scope_core = cores[0] if (cores and len(cores) == 1 and cores[0] in CORES) else None
    known_b, pairs, known_o = _scope_values(scope_core)
    known_s = {s for _, s in pairs}
    if mode == "branch":
        return _clean(branches, tuple(known_b) if known_b else None, "شعبه"), [], []
    if mode == "supervisor":
        return [], _clean(supervisors, tuple(known_s) if known_s else None, "سرپرست"), []
    if mode == "office":
        return [], [], _clean(offices, tuple(known_o) if known_o else None, "دفتر")
    return [], [], []


def _password(pw: str) -> str:
    if len(pw) < rbac.MIN_PASSWORD:
        raise HTTPException(400, f"رمز عبور دست‌کم {rbac.MIN_PASSWORD} نویسه باشد")
    return auth.hash_password(pw)


def _clean_email(raw: str | None) -> str:
    val = (raw or "").strip().lower()
    if not val:
        return ""
    if any(c in val for c in (" ", "\t", "\r", "\n")) or val.count("@") != 1:
        raise HTTPException(400, "نشانی ایمیل نامعتبر است")
    local, domain = val.split("@", 1)
    if not local or not domain or "." not in domain or domain.startswith(".") or domain.endswith("."):
        raise HTTPException(400, "نشانی ایمیل نامعتبر است")
    return val


def _ip(request: Request) -> str:
    return network_security.client_ip(request)


def _actor() -> str:
    return rbac.require().user


def _active_admins(con: sqlite3.Connection) -> int:
    return con.execute("""SELECT COUNT(*) FROM users u JOIN roles r ON r.id = u.role_id
                          WHERE u.is_active = 1 AND r.is_admin = 1""").fetchone()[0]


class _Tx:
    """One write transaction: serialised, committed on success, rolled back on any error, never leaves an admin-less store."""

    def __enter__(self):
        rbac.write_lock.acquire()
        try:
            self.con = rbac.connect(create=True)
            self.con.execute("BEGIN IMMEDIATE")
            self.before = _active_admins(self.con)
        except BaseException:
            rbac.write_lock.release()
            raise
        return self.con

    def __exit__(self, exc_type, exc, tb):
        try:
            if exc_type is None and self.before > 0 and _active_admins(self.con) == 0:
                self.con.execute("ROLLBACK")
                raise HTTPException(409, "حداقل یک مدیر فعال باید باقی بماند")
            self.con.execute("COMMIT" if exc_type is None else "ROLLBACK")
        finally:
            self.con.close()
            rbac.write_lock.release()
        return False


def _unique(fn):
    """Run a write and turn a UNIQUE violation into 409."""
    try:
        return fn()
    except rbac.INTEGRITY_ERRORS as e:
        raise HTTPException(409, "این مقدار تکراری است") from e


def _user_dict(row: sqlite3.Row) -> dict:
    is_admin = bool(row["role_is_admin"])
    role_cores = list(CORES) if is_admin else json.loads(row["role_cores"])
    keys = row.keys()
    return {"id": row["id"], "username": row["username"], "display_name": row["display_name"],
            "email": (row["email"] or "") if "email" in keys else "", "role_id": row["role_id"],
            "role": row["role_name"], "is_admin": is_admin, "cores": role_cores, "is_active": bool(row["is_active"]),
            "scope_mode": row["role_scope_mode"], "branches": json.loads(row["branches"]),
            "supervisors": json.loads(row["supervisors"]),
            "offices": json.loads(row["offices"]) if "offices" in keys else [],
            "trade_supervisors": json.loads(row["trade_supervisors"]) if "trade_supervisors" in keys else [],
            "business_managers": json.loads(row["business_managers"]) if "business_managers" in keys else [],
            "ip_exempt": bool(row["ip_exempt"]) if "ip_exempt" in keys else False,
            "passkey_policy": row["role_passkey_policy"] if "role_passkey_policy" in keys and row["role_passkey_policy"] else "off",
            "passkey_count": int(row["passkey_count"] or 0) if "passkey_count" in keys else 0,
            "face_count": int(row["face_count"] or 0) if "face_count" in keys else 0,
            "passkey_bypass_until": row["passkey_bypass_until"] if "passkey_bypass_until" in keys else None,
            "must_change_password": bool(row["must_change_password"]) if "must_change_password" in keys else False,
            "created_at": row["created_at"], "updated_at": row["updated_at"], "last_login_at": row["last_login_at"]}


_USER_SQL = """SELECT u.*, r.name AS role_name, r.is_admin AS role_is_admin, r.scope_mode AS role_scope_mode,
                      r.cores AS role_cores, r.passkey_policy AS role_passkey_policy,
                      COALESCE(pk.cnt, 0) AS passkey_count,
                      COALESCE(fc.cnt, 0) AS face_count
               FROM users u
               JOIN roles r ON r.id = u.role_id
               LEFT JOIN (SELECT user_id, COUNT(*) AS cnt FROM user_passkeys GROUP BY user_id) pk
                 ON pk.user_id = u.id
               LEFT JOIN (SELECT user_id, COUNT(*) AS cnt FROM user_faces GROUP BY user_id) fc
                 ON fc.user_id = u.id"""


def _get_user(con, user_id: int) -> sqlite3.Row:
    row = con.execute(f"{_USER_SQL} WHERE u.id=?", (user_id,)).fetchone()
    if row is None:
        raise HTTPException(404, "کاربر یافت نشد")
    return row


def _get_role(con, role_id: int) -> sqlite3.Row:
    row = con.execute("SELECT * FROM roles WHERE id=?", (role_id,)).fetchone()
    if row is None:
        raise HTTPException(404, "نقش یافت نشد")
    return row


def _read(sql: str, args=()) -> list[sqlite3.Row]:
    con = rbac.connect()
    if con is None:
        return []
    with closing(con):
        return con.execute(sql, args).fetchall()


# ---------- options ----------

@router.get("/options")
def options():
    """What a role or user can be given: page ids, cores, scope modes and (when the data exists) branches and supervisors."""
    branches, pairs, offices = _scope_values()
    kg_b, kg_p, kg_o = _scope_values("kg")
    ch_b, ch_p, _ = _scope_values("ch")
    return {"pages": list(rbac.PAGES), "admin_only_pages": sorted(rbac.ADMIN_ONLY_PAGES),
            "kg_only_pages": sorted(rbac.KG_ONLY_PAGES),
            "shared_role_names": ["مدیرعامل", "معاونت فروش", "مدیر بیزینس", "دستیار بیزینس"],
            "cores": CORES, "scope_modes": list(rbac.SCOPE_MODES),
            "chain_scope_modes": list(rbac.CHAIN_SCOPE_MODES),
            "branches": branches,
            "supervisors": [{"name": s, "branch": b} for b, s in pairs], "offices": offices,
            "scopes_by_core": {
                "kg": {"branches": kg_b, "supervisors": [{"name": s, "branch": b} for b, s in kg_p], "offices": kg_o},
                "ch": {"branches": ch_b, "supervisors": [{"name": s, "branch": b} for b, s in ch_p], "offices": []},
            },
            "trade_supervisors": _vip_trade_supervisors(),
            "business_managers": _business_managers_options(),
            "regional_managers": _regional_managers_options()}


# ---------- roles ----------

@router.get("/roles")
def list_roles():
    counts = {r[0]: r[1] for r in _read("SELECT role_id, COUNT(*) FROM users GROUP BY 1")}
    return [{**rbac.role_dict(r), "user_count": counts.get(r["id"], 0)} for r in _read("SELECT * FROM roles ORDER BY id")]


@router.post("/roles", status_code=201)
def create_role(body: RoleBody, request: Request):
    name = body.name.strip()
    if len(name) < 2:
        raise HTTPException(400, "نام نقش کوتاه است")
    effective_policy = body.passkey_policy if body.passkey_policy is not None else rbac.default_passkey_policy_for_role(name, is_admin=body.is_admin)
    fields = _role_fields(body.pages, body.cores, body.scope_mode, body.is_admin, name=name, passkey_policy=effective_policy)
    now = rbac.now_iso()

    def write():
        with _Tx() as con:
            cur = con.execute(
                "INSERT INTO roles(name, description, pages, cores, scope_mode, is_admin, passkey_policy, created_at, updated_at) "
                "VALUES (?,?,?,?,?,?,?,?,?)",
                (name, body.description.strip(), json.dumps(fields["pages"]), json.dumps(fields["cores"]),
                 fields["scope_mode"], int(fields["is_admin"]), fields["passkey_policy"], now, now))
            rbac.audit_row(con, _actor(), "role.create", "role", name, {"role_id": cur.lastrowid, **fields}, _ip(request))
            return rbac.role_dict(_get_role(con, cur.lastrowid))
    return _unique(write)


@router.patch("/roles/{role_id}")
def update_role(role_id: int, body: RolePatch, request: Request):
    def write():
        with _Tx() as con:
            cur = rbac.role_dict(_get_role(con, role_id))
            name = (body.name.strip() if body.name is not None else cur["name"])
            desc = body.description.strip() if body.description is not None else cur["description"]
            if len(name) < 2:
                raise HTTPException(400, "نام نقش کوتاه است")
            merged = {k: (getattr(body, k) if getattr(body, k) is not None else cur[k])
                      for k in ("pages", "cores", "scope_mode", "is_admin", "passkey_policy")}
            fields = _role_fields(**merged, name=name)
            if fields["scope_mode"] != cur["scope_mode"]:
                held = con.execute("SELECT COUNT(*) FROM users WHERE role_id=?", (role_id,)).fetchone()[0]
                if held:
                    raise HTTPException(409, f"حوزهٔ دسترسی نقشی که به {held} کاربر داده شده تغییر نمی‌کند؛ نقش تازه بسازید")
            con.execute("UPDATE roles SET name=?, description=?, pages=?, cores=?, scope_mode=?, is_admin=?, passkey_policy=?, updated_at=? "
                        "WHERE id=?", (name, desc, json.dumps(fields["pages"]), json.dumps(fields["cores"]),
                                       fields["scope_mode"], int(fields["is_admin"]), fields["passkey_policy"], rbac.now_iso(), role_id))
            changed = {k: v for k, v in {"name": name, "description": desc, **fields}.items() if cur[k] != v}
            rbac.audit_row(con, _actor(), "role.update", "role", name, {"role_id": role_id, "changed": changed}, _ip(request))
            return rbac.role_dict(_get_role(con, role_id))
    return _unique(write)


_CLUB_PAGES = ("club_b2b", "club_visitor")
_FULL_REPORT_PAGES = [p for p in rbac.PAGES if p not in rbac.ADMIN_ONLY_PAGES]
_SCOPED_PAGES = [p for p in _FULL_REPORT_PAGES if p not in _CLUB_PAGES]
_CHAIN_REPORT_PAGES = [p for p in _SCOPED_PAGES if p not in rbac.KG_ONLY_PAGES]
_SHARED_CORES = list(CORES)
_KG_CORES = ["kg"]
_CH_CORES = ["ch"]
DEFAULT_ROLES = (
    ("مدیرعامل", "دسترسی به همهٔ گزارش‌ها و هسته‌ها", _FULL_REPORT_PAGES, "all", _SHARED_CORES),
    ("معاونت فروش", "دسترسی به همهٔ گزارش‌ها و هسته‌ها", _FULL_REPORT_PAGES, "all", _SHARED_CORES),
    ("مدیر ناحیه", "گزارش‌های شعبه‌های تحت مدیریت ناحیه در هستهٔ کوپا گستر", _SCOPED_PAGES, "branch", _KG_CORES),
    ("مدیر شعبه", "گزارش‌های شعبه‌های واگذارشده", _SCOPED_PAGES, "branch", _KG_CORES),
    ("سرپرست شعبه", "گزارش‌های سرپرست‌های زیرمجموعه", _SCOPED_PAGES, "supervisor", _KG_CORES),
    ("CustomerClub", "Customer Club: مشاهدهٔ امتیاز و طرح‌های فعال خود", ["club_b2b"], "all", _KG_CORES),
    ("Sales Power Club", "Sales Power Club: پیشرفت خود و مشتریانش", ["club_visitor"], "all", _KG_CORES),
    ("مدیر VIP", "دسترسی کامل به پنل مشتریان VIP", ["vip_customers"], "all", _KG_CORES),
    ("دستیار VIP", "پایش و پیگیری مشتریان VIP در پنل VIP", ["vip_customers"], "all", _KG_CORES),
    ("سرپرست VIP", "پایش مشتریان VIP زیرمجموعه در پنل VIP (با محدودیت سرپرست ترید)", ["vip_customers"], "all", _KG_CORES),
    ("مدیر بیزینس", "گزارش اختصاصی مدیران بیزینس و گروه‌های کالایی تحت مدیریت", ["business_managers"], "all", _SHARED_CORES),
    ("دستیار بیزینس", "دستیار مدیر بیزینس با دسترسی کامل به گزارش گروه‌های کالایی تحت مدیریت", ["business_managers"], "all", _SHARED_CORES),
    ("مدیر برنامه‌ریزی کوپا", "مدیر برنامه‌ریزی هستهٔ کوپا گستر (مویرگی): دسترسی به همهٔ گزارش‌های کوپا گستر", _FULL_REPORT_PAGES, "all", _KG_CORES),
)
CHAIN_DEFAULT_ROLES = (
    ("مدیر فروش زنجیره‌ای", "دسترسی کامل به گزارش‌های فروش زنجیره‌ای", _CHAIN_REPORT_PAGES, "all", _CH_CORES),
    ("مدیر واحد زنجیره‌ای", "گزارش‌های واحدهای (شعب) زنجیره‌ای واگذارشده", _CHAIN_REPORT_PAGES, "branch", _CH_CORES),
    ("سرپرست زنجیره‌ای", "گزارش‌های سرپرست‌های زنجیره‌ای واگذارشده", _CHAIN_REPORT_PAGES, "supervisor", _CH_CORES),
    ("مدیر برنامه‌ریزی زنجیره‌ای", "مدیر برنامه‌ریزی هستهٔ زنجیره‌ای: دسترسی به همهٔ گزارش‌های فروش زنجیره‌ای", _CHAIN_REPORT_PAGES, "all", _CH_CORES),
)


@router.post("/roles/defaults")
def create_default_roles(request: Request, core: Literal["kg", "ch"] | None = Query(None)):
    """Create standard business roles (kg+shared by default, or chain-only when core='ch') that do not exist yet."""
    now, created = rbac.now_iso(), []
    defs = CHAIN_DEFAULT_ROLES if core == "ch" else DEFAULT_ROLES
    with _Tx() as con:
        for name, desc, pages, mode, role_cores in defs:
            if con.execute("SELECT 1 FROM roles WHERE name=?", (name,)).fetchone():
                continue
            pol = rbac.default_passkey_policy_for_role(name, is_admin=False)
            con.execute("INSERT INTO roles(name, description, pages, cores, scope_mode, is_admin, passkey_policy, created_at, updated_at) "
                        "VALUES (?,?,?,?,?,0,?,?,?)", (name, desc, json.dumps(pages), json.dumps(role_cores), mode, pol, now, now))
            created.append(name)
        if core != "ch" and not con.execute("SELECT 1 FROM roles WHERE LOWER(name)=LOWER(?)", ("ادمین 2",)).fetchone():
            con.execute(
                "INSERT INTO roles(name, description, pages, cores, scope_mode, is_admin, passkey_policy, created_at, updated_at) "
                "VALUES (?,?,?,?,?,1,'required',?,?)",
                (
                    "ادمین 2",
                    "مدیر سامانه با دسترسی کامل و پشتیبانی ورود با چهره (Passkey)",
                    json.dumps(list(rbac.PAGES)),
                    json.dumps(list(CORES)),
                    "all",
                    now,
                    now,
                ),
            )
            created.append("ادمین 2")
        if created:
            rbac.audit_row(con, _actor(), "role.defaults", "role", core or "defaults", {"created": created}, _ip(request))
    return {"created": created}


@router.delete("/roles/{role_id}")
def delete_role(role_id: int, request: Request):
    with _Tx() as con:
        role = _get_role(con, role_id)
        users = con.execute("SELECT COUNT(*) FROM users WHERE role_id=?", (role_id,)).fetchone()[0]
        if users:
            raise HTTPException(409, f"این نقش به {users} کاربر داده شده و حذف نمی‌شود")
        con.execute("DELETE FROM roles WHERE id=?", (role_id,))
        rbac.audit_row(con, _actor(), "role.delete", "role", role["name"], {"role_id": role_id}, _ip(request))
    return {"ok": True}


# ---------- users ----------

@router.get("/users")
def list_users():
    return [_user_dict(r) for r in _read(f"{_USER_SQL} ORDER BY u.id")]


def _request_origin(request: Request) -> str:
    origin = (request.headers.get("origin") or "").strip().rstrip("/")
    if origin and origin in passkey.expected_origins():
        return origin
    return passkey.primary_origin()


@router.post("/users", status_code=201)
def create_user(body: UserBody, request: Request, background_tasks: BackgroundTasks):
    username = body.username.strip()
    if not rbac.USERNAME_RE.fullmatch(username):
        raise HTTPException(400, "نام کاربری باید ۳ تا ۶۴ نویسهٔ انگلیسی، عدد، نقطه، خط تیره یا @ باشد")
    if username.lower() == auth.username().lower():
        raise HTTPException(409, "این نام کاربری برای مدیر ارشد رزرو است")
    auto_generated = not bool(body.password)
    raw_password = password_policy.generate_random_password() if auto_generated else body.password
    must_change = (True if auto_generated else False) if body.must_change_password is None else bool(body.must_change_password)
    pw_hash = _password(raw_password)
    email = _clean_email(body.email)
    now = rbac.now_iso()

    def write():
        with _Tx() as con:
            role_row = _get_role(con, body.role_id)
            mode = role_row["scope_mode"]
            role_cores = list(CORES) if role_row["is_admin"] else json.loads(role_row["cores"])
            req_branches = body.branches
            if mode == "branch" and body.regional_manager:
                auto_branches = _resolve_regional_manager_branches(body.regional_manager)
                if auto_branches:
                    req_branches = auto_branches
            branches, supervisors, offices = _scope_lists(mode, req_branches, body.supervisors, body.offices, cores=role_cores)
            known_ts = _vip_trade_supervisors()
            trade_sups = _clean(body.trade_supervisors, tuple(known_ts) if known_ts else None, "سرپرست ترید")
            known_bm = [x["name"] for x in _business_managers_options()]
            biz_mgrs = _clean(body.business_managers, tuple(known_bm) if known_bm else None, "مدیر بیزینس")
            cur = con.execute(
                "INSERT INTO users(username, display_name, email, password_hash, role_id, is_active, branches, supervisors, "
                "offices, trade_supervisors, business_managers, ip_exempt, must_change_password, created_at, updated_at) "
                "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (username, body.display_name.strip(), email, pw_hash, body.role_id, int(body.is_active),
                 json.dumps(branches, ensure_ascii=False), json.dumps(supervisors, ensure_ascii=False),
                 json.dumps(offices, ensure_ascii=False), json.dumps(trade_sups, ensure_ascii=False),
                 json.dumps(biz_mgrs, ensure_ascii=False),
                 int(body.ip_exempt), int(must_change), now, now))
            rbac.audit_row(con, _actor(), "user.create", "user", username,
                           {"user_id": cur.lastrowid, "role_id": body.role_id, "email": email, "is_active": body.is_active,
                            "branches": branches, "supervisors": supervisors, "offices": offices,
                            "trade_supervisors": trade_sups, "business_managers": biz_mgrs, "ip_exempt": body.ip_exempt,
                            "must_change_password": must_change, "auto_generated_password": auto_generated}, _ip(request))
            return _user_dict(_get_user(con, cur.lastrowid))

    created = _unique(write)
    if auto_generated:
        created["generated_password"] = raw_password
    if email:
        if welcome_email.is_mail_configured():
            background_tasks.add_task(
                welcome_email.send_welcome_email,
                email=email,
                username=username,
                password=raw_password,
                display_name=body.display_name.strip(),
                role_name=str(created.get("role") or ""),
                login_url=welcome_email.normalize_login_url(_request_origin(request)),
                must_change_password=must_change,
                actor=_actor(),
                user_id=int(created["id"]),
                ip=_ip(request),
            )
            created["welcome_email_status"] = "queued"
        else:
            created["welcome_email_status"] = "skipped_not_configured"
    else:
        created["welcome_email_status"] = "skipped_no_email"
    return created


@router.patch("/users/{user_id}")
def update_user(user_id: int, body: UserPatch, request: Request):
    with _Tx() as con:
        cur = _get_user(con, user_id)
        role_id = cur["role_id"] if body.role_id is None else body.role_id
        role_row = _get_role(con, role_id)
        mode = role_row["scope_mode"]
        role_cores = list(CORES) if role_row["is_admin"] else json.loads(role_row["cores"])
        active = cur["is_active"] if body.is_active is None else int(body.is_active)
        name = cur["display_name"] if body.display_name is None else body.display_name.strip()
        old_email = (cur["email"] or "") if "email" in cur.keys() else ""
        email = old_email if body.email is None else _clean_email(body.email)
        old_b, old_s = json.loads(cur["branches"]), json.loads(cur["supervisors"])
        old_o = json.loads(cur["offices"]) if "offices" in cur.keys() else []
        old_ts = json.loads(cur["trade_supervisors"]) if "trade_supervisors" in cur.keys() else []
        old_bm = json.loads(cur["business_managers"]) if "business_managers" in cur.keys() else []
        # Assignments sent now are checked against the data; untouched ones are kept, but only the list the role's mode uses.
        if body.branches is None and body.supervisors is None and body.offices is None and not body.regional_manager:
            branches = old_b if mode == "branch" else []
            supervisors = old_s if mode == "supervisor" else []
            offices = old_o if mode == "office" else []
        else:
            req_branches = old_b if body.branches is None else body.branches
            if mode == "branch" and body.regional_manager:
                auto_branches = _resolve_regional_manager_branches(body.regional_manager)
                if auto_branches:
                    req_branches = auto_branches
            branches, supervisors, offices = _scope_lists(
                mode, req_branches,
                old_s if body.supervisors is None else body.supervisors,
                old_o if body.offices is None else body.offices,
                cores=role_cores)
        if body.trade_supervisors is None:
            trade_sups = old_ts
        else:
            known_ts = _vip_trade_supervisors()
            trade_sups = _clean(body.trade_supervisors, tuple(known_ts) if known_ts else None, "سرپرست ترید")
        if body.business_managers is None:
            biz_mgrs = old_bm
        else:
            known_bm = [x["name"] for x in _business_managers_options()]
            biz_mgrs = _clean(body.business_managers, tuple(known_bm) if known_bm else None, "مدیر بیزینس")
        old_ip_exempt = bool(cur["ip_exempt"]) if "ip_exempt" in cur.keys() else False
        ip_exempt = old_ip_exempt if body.ip_exempt is None else bool(body.ip_exempt)
        # Deactivating ends the user's open sessions at once.
        bump = 1 if cur["is_active"] and not active else 0
        con.execute("UPDATE users SET display_name=?, email=?, role_id=?, is_active=?, branches=?, supervisors=?, offices=?, "
                    "trade_supervisors=?, business_managers=?, ip_exempt=?, token_version=token_version+?, updated_at=? WHERE id=?",
                    (name, email, role_id, active, json.dumps(branches, ensure_ascii=False),
                     json.dumps(supervisors, ensure_ascii=False), json.dumps(offices, ensure_ascii=False),
                     json.dumps(trade_sups, ensure_ascii=False), json.dumps(biz_mgrs, ensure_ascii=False),
                     int(ip_exempt), bump, rbac.now_iso(), user_id))
        old = {"display_name": cur["display_name"], "email": old_email, "role_id": cur["role_id"], "is_active": bool(cur["is_active"]),
               "branches": old_b, "supervisors": old_s, "offices": old_o, "trade_supervisors": old_ts,
               "business_managers": old_bm, "ip_exempt": old_ip_exempt}
        new = {"display_name": name, "email": email, "role_id": role_id, "is_active": bool(active), "branches": branches,
               "supervisors": supervisors, "offices": offices, "trade_supervisors": trade_sups,
               "business_managers": biz_mgrs, "ip_exempt": ip_exempt}
        changed = {k: v for k, v in new.items() if v != old[k]}
        rbac.audit_row(con, _actor(), "user.update", "user", cur["username"], {"user_id": user_id, "changed": changed},
                       _ip(request))
        return _user_dict(_get_user(con, user_id))


@router.post("/users/{user_id}/deactivate")
def deactivate_user(user_id: int, request: Request):
    with _Tx() as con:
        cur = _get_user(con, user_id)
        con.execute("UPDATE users SET is_active=0, token_version=token_version+1, updated_at=? WHERE id=?",
                    (rbac.now_iso(), user_id))
        rbac.audit_row(con, _actor(), "user.deactivate", "user", cur["username"], {"user_id": user_id}, _ip(request))
        return _user_dict(_get_user(con, user_id))


@router.delete("/users/{user_id}")
def delete_user(user_id: int, request: Request):
    with _Tx() as con:
        cur = _get_user(con, user_id)
        widget_tokens._migrate(con)
        con.execute("DELETE FROM sessions WHERE username=?", (cur["username"],))
        con.execute("DELETE FROM widget_tokens WHERE username=?", (cur["username"],))
        con.execute("DELETE FROM user_passkeys WHERE user_id=?", (user_id,))
        con.execute("DELETE FROM passkey_enroll_tokens WHERE user_id=?", (user_id,))
        con.execute("DELETE FROM passkey_otp_requests WHERE user_id=?", (user_id,))
        con.execute("DELETE FROM user_faces WHERE user_id=?", (user_id,))
        con.execute("DELETE FROM face_sessions WHERE user_id=?", (user_id,))
        con.execute("DELETE FROM password_reset_tokens WHERE user_id=?", (user_id,))
        con.execute("DELETE FROM users WHERE id=?", (user_id,))
        rbac.audit_row(con, _actor(), "user.delete", "user", cur["username"], {"user_id": user_id}, _ip(request))
    return {"ok": True}


@router.post("/users/{user_id}/reset-password")
def reset_password(user_id: int, body: PasswordBody, request: Request, background_tasks: BackgroundTasks):
    auto_generated = bool(body.generate_random) or not bool(body.password)
    raw_password = password_policy.generate_random_password() if auto_generated else body.password
    pw_hash = _password(raw_password)
    must_change = bool(body.must_change_password)
    with _Tx() as con:
        cur = _get_user(con, user_id)
        # Bumping token_version signs the user out everywhere; the password itself is never logged.
        con.execute(
            "UPDATE users SET password_hash=?, must_change_password=?, token_version=token_version+1, updated_at=? WHERE id=?",
            (pw_hash, int(must_change), rbac.now_iso(), user_id),
        )
        con.execute("DELETE FROM sessions WHERE username=?", (cur["username"],))
        rbac.audit_row(
            con,
            _actor(),
            "user.reset_password",
            "user",
            cur["username"],
            {"user_id": user_id, "must_change_password": must_change, "auto_generated_password": auto_generated},
            _ip(request),
        )
        target_email = (cur["email"] or "").strip() if "email" in cur.keys() else ""
        target_username = str(cur["username"])
        target_display = str(cur["display_name"] or "")

    email_status = "skipped_disabled"
    if body.send_email:
        if not target_email:
            email_status = "skipped_no_email"
        elif not welcome_email.is_mail_configured():
            email_status = "skipped_not_configured"
        else:
            background_tasks.add_task(
                welcome_email.send_admin_reset_email,
                email=target_email,
                username=target_username,
                password=raw_password,
                display_name=target_display,
                login_url=welcome_email.normalize_login_url(_request_origin(request)),
                must_change_password=must_change,
                actor=_actor(),
                user_id=user_id,
                ip=_ip(request),
            )
            email_status = "queued"

    out = {"ok": True, "must_change_password": must_change, "email_status": email_status}
    if auto_generated:
        out["generated_password"] = raw_password
    return out


@router.post("/me/password")
def change_own_password(body: OwnPasswordBody, request: Request, response: Response):
    """The signed-in account changes its own password. Only accounts in the users table can; the built-in
    env login has no row and is changed in its config instead."""
    actor = rbac.require()
    if rbac._is_env_user(actor.user):
        raise HTTPException(403, "این حساب از تنظیمات ورود است؛ رمز آن در فایل تنظیمات تغییر می‌کند")
    if body.new_password == body.current_password:
        raise HTTPException(400, "رمز عبور جدید باید با رمز عبور فعلی متفاوت باشد")
    password_policy.require_strong_password(body.new_password, username=actor.user)
    new_hash = _password(body.new_password)
    with _Tx() as con:
        cur = con.execute("SELECT * FROM users WHERE username=?", (actor.user,)).fetchone()
        if cur is None:
            raise HTTPException(404, "کاربر پیدا نشد")
        if not auth.verify_password(body.current_password, cur["password_hash"]):
            raise HTTPException(400, "رمز فعلی درست نیست")
        new_version = int(cur["token_version"] or 0) + 1
        con.execute(
            "UPDATE users SET password_hash=?, must_change_password=0, token_version=?, updated_at=? WHERE id=?",
            (new_hash, new_version, rbac.now_iso(), cur["id"]),
        )
        rbac.audit_row(con, actor.user, "user.change_own_password", "user", cur["username"], {"user_id": cur["id"]}, _ip(request))

    # Keep the current browser session seamlessly signed in while invalidating other sessions.
    parsed = auth.verify_signed(request.cookies.get(auth.COOKIE))
    sid = parsed[2] if parsed else ""
    if sid:
        secure_cookie = os.environ.get("SR_COOKIE_SECURE", "1") != "0"
        response.set_cookie(
            auth.COOKIE,
            auth.make_token(actor.user, version=new_version, sid=sid),
            max_age=auth.SESSION_SECONDS,
            httponly=True,
            samesite="strict",
            secure=secure_cookie,
            path="/",
        )
    return {"ok": True, "signed_out_elsewhere": True, "must_change_password": False}


# ---------- sessions ----------

@router.get("/sessions")
def list_sessions():
    """Who is signed in right now, with the device each browser reported and whether it is actively online."""
    return rbac.online_sessions()


@router.post("/sessions/{sid}/revoke")
def revoke_session(sid: str, request: Request):
    """Sign the user behind this session out at once: its next request is rejected with 401."""
    with _Tx() as con:
        row = con.execute("SELECT * FROM sessions WHERE sid=?", (sid,)).fetchone()
        if row is None:
            raise HTTPException(404, "نشست یافت نشد")
        con.execute("DELETE FROM sessions WHERE sid=?", (sid,))
        rbac.audit_row(con, _actor(), "session.revoke", "user", row["username"],
                       {"device": row["device"], "ip": row["ip"]}, _ip(request))
    return {"ok": True}


# ---------- widget tokens ----------

class WidgetBlockBody(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    blocked: bool = True


@router.get("/widget-tokens")
def widget_tokens_list():
    """Every issued widget credential with the device using it. Admin-only (router middleware)."""
    return widget_tokens.listing()


@router.post("/widget-tokens/{token_id}/revoke")
def widget_token_revoke(token_id: str, request: Request):
    if len(token_id) < 8:
        raise HTTPException(400, "شناسه توکن نامعتبر است")
    with _Tx() as con:
        owner = widget_tokens.revoke_digest(token_id, con=con)
        if owner is None:
            raise HTTPException(404, "توکن یافت نشد")
        rbac.audit_row(con, _actor(), "widget_token.revoke", "user", owner, {"token": token_id}, _ip(request))
    return {"ok": True}


@router.post("/widget-tokens/block")
def widget_token_block(body: WidgetBlockBody, request: Request):
    """Close (or reopen) issuing widget tokens for one account."""
    with _Tx() as con:
        widget_tokens.set_blocked(body.username, body.blocked, _actor(), con=con)
        rbac.audit_row(con, _actor(), "widget_token.block" if body.blocked else "widget_token.unblock",
                       "user", body.username, {}, _ip(request))
    return {"ok": True, "blocked": body.blocked}


# ---------- network security: allowed IP ranges & IP/device blocklist ----------

class AllowedIpBody(BaseModel):
    cidr: str = Field(min_length=1, max_length=100)
    label: str = Field("", max_length=120)
    is_active: bool = True


class AllowedIpPatch(BaseModel):
    cidr: str | None = Field(None, min_length=1, max_length=100)
    label: str | None = Field(None, max_length=120)
    is_active: bool | None = None


class BlockEntryBody(BaseModel):
    kind: Literal["ip", "device"]
    value: str = Field(min_length=1, max_length=100)
    label: str = Field("", max_length=120)


def _allowed_ip_dict(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "cidr": row["cidr"],
        "label": row["label"],
        "is_active": bool(row["is_active"]),
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def _blocked_dict(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "kind": row["kind"],
        "value": row["value"],
        "label": row["label"],
        "blocked_by": row["blocked_by"],
        "created_at": row["created_at"],
    }


@router.get("/network-security")
def network_security_list(request: Request):
    """List allowed IP ranges, blocked IPs/devices, and the caller's current IP."""
    allowed_rows = _read("SELECT * FROM allowed_ip_ranges ORDER BY id DESC")
    blocked_rows = _read("SELECT * FROM blocked_entries ORDER BY id DESC")
    return {
        "your_ip": _ip(request),
        "allowed_ranges": [_allowed_ip_dict(r) for r in allowed_rows],
        "blocked": [_blocked_dict(r) for r in blocked_rows],
    }


@router.post("/allowed-ips", status_code=201)
def create_allowed_ip(body: AllowedIpBody, request: Request):
    try:
        cidr = network_security.normalize_ip_rule(body.cidr)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    label = body.label.strip()
    now = rbac.now_iso()
    with _Tx() as con:
        rid = _unique(lambda: con.execute(
            "INSERT INTO allowed_ip_ranges(cidr, label, is_active, created_at, updated_at) VALUES (?,?,?,?,?)",
            (cidr, label, int(body.is_active), now, now),
        ).lastrowid)
        row = con.execute("SELECT * FROM allowed_ip_ranges WHERE id=?", (rid,)).fetchone()
        rbac.audit_row(con, _actor(), "ip_range.create", "ip_range", cidr,
                       {"label": label, "is_active": body.is_active}, _ip(request))
    return _allowed_ip_dict(row)


@router.patch("/allowed-ips/{range_id}")
def update_allowed_ip(range_id: int, body: AllowedIpPatch, request: Request):
    with _Tx() as con:
        cur = con.execute("SELECT * FROM allowed_ip_ranges WHERE id=?", (range_id,)).fetchone()
        if cur is None:
            raise HTTPException(404, "رنج IP یافت نشد")
        cidr = cur["cidr"]
        if body.cidr is not None:
            try:
                cidr = network_security.normalize_ip_rule(body.cidr)
            except ValueError as exc:
                raise HTTPException(400, str(exc)) from exc
        label = cur["label"] if body.label is None else body.label.strip()
        is_active = cur["is_active"] if body.is_active is None else int(body.is_active)
        _unique(lambda: con.execute(
            "UPDATE allowed_ip_ranges SET cidr=?, label=?, is_active=?, updated_at=? WHERE id=?",
            (cidr, label, is_active, rbac.now_iso(), range_id),
        ))
        row = con.execute("SELECT * FROM allowed_ip_ranges WHERE id=?", (range_id,)).fetchone()
        rbac.audit_row(con, _actor(), "ip_range.update", "ip_range", cidr,
                       {"label": label, "is_active": bool(is_active)}, _ip(request))
    return _allowed_ip_dict(row)


@router.delete("/allowed-ips/{range_id}")
def delete_allowed_ip(range_id: int, request: Request):
    with _Tx() as con:
        cur = con.execute("SELECT * FROM allowed_ip_ranges WHERE id=?", (range_id,)).fetchone()
        if cur is None:
            raise HTTPException(404, "رنج IP یافت نشد")
        con.execute("DELETE FROM allowed_ip_ranges WHERE id=?", (range_id,))
        rbac.audit_row(con, _actor(), "ip_range.delete", "ip_range", cur["cidr"],
                       {"label": cur["label"]}, _ip(request))
    return {"ok": True}


@router.post("/blocked", status_code=201)
def create_blocked_entry(body: BlockEntryBody, request: Request):
    raw_val = body.value.strip()
    if body.kind == "ip":
        try:
            value = network_security.normalize_ip_rule(raw_val)
        except ValueError as exc:
            raise HTTPException(400, str(exc)) from exc
    else:
        mac = network_security.normalize_mac(raw_val)
        value = mac if mac else raw_val
        if not value or len(value) > 100:
            raise HTTPException(400, "شناسه یا MAC دستگاه نامعتبر است")
    label = body.label.strip()
    now = rbac.now_iso()
    revoked_sessions = 0
    with _Tx() as con:
        bid = _unique(lambda: con.execute(
            "INSERT INTO blocked_entries(kind, value, label, blocked_by, created_at) VALUES (?,?,?,?,?)",
            (body.kind, value, label, _actor(), now),
        ).lastrowid)
        for s in con.execute("SELECT * FROM sessions").fetchall():
            if network_security.session_matches_block(s, body.kind, value):
                con.execute("DELETE FROM sessions WHERE sid=?", (s["sid"],))
                revoked_sessions += 1
        row = con.execute("SELECT * FROM blocked_entries WHERE id=?", (bid,)).fetchone()
        rbac.audit_row(con, _actor(), "security.block", body.kind, value,
                       {"label": label, "revoked_sessions": revoked_sessions}, _ip(request))
    return {**_blocked_dict(row), "revoked_sessions": revoked_sessions}


@router.delete("/blocked/{entry_id}")
def delete_blocked_entry(entry_id: int, request: Request):
    with _Tx() as con:
        cur = con.execute("SELECT * FROM blocked_entries WHERE id=?", (entry_id,)).fetchone()
        if cur is None:
            raise HTTPException(404, "رکورد مسدودیت یافت نشد")
        con.execute("DELETE FROM blocked_entries WHERE id=?", (entry_id,))
        rbac.audit_row(con, _actor(), "security.unblock", cur["kind"], cur["value"],
                       {"label": cur["label"]}, _ip(request))
    return {"ok": True}


# ---------- audit ----------

@router.get("/audit")
def audit_log(limit: int = Query(100, ge=1, le=500), offset: int = Query(0, ge=0), actor: str | None = None,
              action: str | None = None):
    rbac.cleanup_audit_logs(days=14)
    cutoff = (datetime.now() - timedelta(days=14)).isoformat(timespec="seconds")
    where, args = "WHERE ts >= ?", [cutoff]
    for col, val in (("actor", actor), ("action", action)):
        if val:
            where += f" AND {col}=?"
            args.append(val)
    count = (_read(f"SELECT COUNT(*) FROM audit_log {where}", args) or [(0,)])[0][0]
    rows = _read(f"SELECT * FROM audit_log {where} ORDER BY id DESC LIMIT ? OFFSET ?", [*args, limit, offset])
    return {"count": count, "limit": limit, "offset": offset,
            "rows": [{"id": r["id"], "ts": r["ts"], "actor": r["actor"], "action": r["action"],
                      "target_type": r["target_type"], "target": r["target"], "detail": json.loads(r["detail"]),
                      "ip": r["ip"]} for r in rows]}


# ---------- diagnostics & log export ----------

@router.get("/diagnostics/logs")
def diagnostics_logs(request: Request, lines: int = Query(120, ge=20, le=500)):
    """Collect system diagnostics, DuckDB core summary, sync status, and service logs (admin-only)."""
    rbac.audit(_actor(), "diagnostics.view", ip=_ip(request))
    return diagnostics.collect_diagnostics(log_lines=lines)


class RestartServicesBody(BaseModel):
    target: Literal["sync", "all"] = "all"


@router.post("/diagnostics/restart-services")
def diagnostics_restart_services(request: Request, body: RestartServicesBody | None = None):
    """Restart sr-sync (and optionally sr-api) from the admin Data Health panel."""
    target = body.target if body else "all"
    rbac.audit(_actor(), "services.restart", detail={"target": target}, ip=_ip(request))
    try:
        return diagnostics.restart_services(target=target)
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@router.get("/diagnostics/logs/download")
def diagnostics_logs_download(
    request: Request,
    format: str = Query("txt", pattern="^(txt|json)$"),
    lines: int = Query(200, ge=20, le=500),
):
    """Download diagnostic report as a .txt or .json attachment (admin-only)."""
    rbac.audit(_actor(), "diagnostics.export", detail={"format": format}, ip=_ip(request))
    payload = diagnostics.collect_diagnostics(log_lines=lines)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    if format == "json":
        body = json.dumps(payload, ensure_ascii=False, indent=2)
        media_type = "application/json; charset=utf-8"
        filename = f"sr-diagnostics-{stamp}.json"
    else:
        body = payload["text_report"]
        media_type = "text/plain; charset=utf-8"
        filename = f"sr-diagnostics-{stamp}.txt"
    return Response(
        content=body,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# ---------- experimental AI agent config & health ----------

class AgentModelItem(BaseModel):
    id: str = Field(min_length=1, max_length=120)
    label: str = Field(default="", max_length=120)


class AgentConfigBody(BaseModel):
    api_key: str | None = None
    base_url: str | None = None
    default_model: str | None = None
    models: list[AgentModelItem] | None = None
    clear_api_key: bool = False


class AgentTestBody(BaseModel):
    model: str | None = None


@router.get("/agent/config")
def admin_get_agent_config():
    """Return agent service status, masked API key, base URL, default model, and models list."""
    from .agent import llm as agent_llm
    return agent_llm.get_agent_status()


@router.put("/agent/config")
def admin_update_agent_config(request: Request, body: AgentConfigBody):
    """Update agent API key, base URL, default model, and/or allowed models list."""
    from .agent import llm as agent_llm
    try:
        updated = agent_llm.update_agent_config(
            api_key=body.api_key,
            base_url=body.base_url,
            default_model=body.default_model,
            models=[m.model_dump() for m in body.models] if body.models is not None else None,
            clear_api_key=body.clear_api_key,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    rbac.audit(
        _actor(),
        "agent.config.update",
        detail={
            "base_url": updated.get("base_url"),
            "default_model": updated.get("default_model"),
            "models_count": len(updated.get("models") or []),
            "api_key_updated": bool(body.api_key and body.api_key.strip()) or body.clear_api_key,
        },
        ip=_ip(request),
    )
    return updated


@router.post("/agent/test")
def admin_test_agent_connection(request: Request, body: AgentTestBody | None = None):
    """Run a live connectivity check against the configured agent LLM endpoint."""
    from .agent import llm as agent_llm
    model = body.model if body else None
    result = agent_llm.test_agent_connection(model=model)
    rbac.audit(
        _actor(),
        "agent.test",
        detail={"ok": result.get("ok"), "model": result.get("model"), "latency_ms": result.get("latency_ms")},
        ip=_ip(request),
    )
    return result


# ---------- admin login alerts & SMTP notifications ----------

class LoginAlertsConfigBody(BaseModel):
    in_app_enabled: bool | None = None
    in_app_mode: Literal["all", "sensitive"] | None = None
    ignore_self_admin_in_app: bool | None = None
    email_enabled: bool | None = None
    email_transport: Literal["smtp", "exchange_ews"] | None = None
    email_mode: Literal["sensitive", "all"] | None = None
    email_recipients: list[str] | None = None
    smtp_host: str | None = None
    smtp_port: int | None = None
    smtp_security: Literal["starttls", "ssl", "none"] | None = None
    smtp_user: str | None = None
    smtp_password: str | None = None
    smtp_from: str | None = None
    clear_smtp_password: bool = False
    notify_on_admin_login: bool | None = None
    notify_on_new_device: bool | None = None
    notify_on_new_ip: bool | None = None
    notify_on_failed_lockout: bool | None = None
    notify_on_blocked: bool | None = None
    notify_on_failed_login: bool | None = None


class TestEmailBody(BaseModel):
    recipient: str | None = None


@router.get("/login-alerts")
def admin_list_login_alerts(
    since_id: int = Query(0, ge=0),
    limit: int = Query(30, ge=1, le=100),
):
    """Return recent login / blocked / locked events for the global admin alert bell & toasts."""
    return login_alerts.list_login_alerts(since_id=since_id, limit=limit)


@router.get("/login-alerts/config")
def admin_get_login_alerts_config():
    """Return login notification preferences and masked SMTP config (admin-only)."""
    return login_alerts.get_public_config()


@router.put("/login-alerts/config")
def admin_update_login_alerts_config(request: Request, body: LoginAlertsConfigBody):
    """Update login notification rules and SMTP settings (never logs SMTP password)."""
    try:
        updated = login_alerts.update_config(body.model_dump(exclude_unset=True))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    rbac.audit(
        _actor(),
        "login_alerts.config.update",
        detail={
            "in_app_enabled": updated.get("in_app_enabled"),
            "in_app_mode": updated.get("in_app_mode"),
            "email_enabled": updated.get("email_enabled"),
            "email_transport": updated.get("email_transport"),
            "email_mode": updated.get("email_mode"),
            "recipients_count": len(updated.get("email_recipients") or []),
            "smtp_host": updated.get("smtp_host"),
            "smtp_password_updated": bool(body.smtp_password) or body.clear_smtp_password,
        },
        ip=_ip(request),
    )
    return updated


@router.post("/login-alerts/test-email")
def admin_test_login_alert_email(request: Request, body: TestEmailBody | None = None):
    """Send a live test email using the saved SMTP settings."""
    try:
        result = login_alerts.test_smtp_connection(recipient=body.recipient if body else None)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    rbac.audit(
        _actor(),
        "login_alerts.email.test",
        detail={"ok": result.get("ok"), "latency_ms": result.get("latency_ms")},
        ip=_ip(request),
    )
    return result
