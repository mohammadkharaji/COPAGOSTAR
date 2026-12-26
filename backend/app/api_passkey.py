"""FastAPI router for WebAuthn/Passkey passwordless login, QR phone enrollment, self-service & admin controls, and emergency OTP."""
from __future__ import annotations

from contextlib import closing
from typing import Any

from fastapi import APIRouter, BackgroundTasks, Body, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field

from . import auth, login_alerts, network_security, passkey, rbac

router = APIRouter()


class PasskeyLoginOptionsBody(BaseModel):
    username: str = Field("", max_length=100)
    mfa_token: str | None = Field(None, max_length=128)


class PasskeyLoginVerifyBody(BaseModel):
    challenge_id: str = Field(max_length=128)
    credential: dict[str, Any] | str
    domain: str = Field("", max_length=120)
    mfa_token: str | None = Field(None, max_length=128)


class EnrollTokenBody(BaseModel):
    token: str = Field(max_length=256)


class EnrollVerifyBody(BaseModel):
    token: str = Field(max_length=256)
    challenge_id: str = Field(max_length=128)
    credential: dict[str, Any] | str
    label: str = Field("", max_length=80)


class SelfEnrollTokenBody(BaseModel):
    user_id: int | None = None
    ttl_seconds: int = Field(300, ge=60, le=900)


class SelfRegisterVerifyBody(BaseModel):
    challenge_id: str = Field(max_length=128)
    credential: dict[str, Any] | str
    label: str = Field("", max_length=80)


class AdminEnrollTokenBody(BaseModel):
    ttl_seconds: int = Field(300, ge=60, le=900)


class BypassBody(BaseModel):
    hours: int = Field(..., ge=0, le=168)


class OtpRequestBody(BaseModel):
    username: str = Field(max_length=100)
    reason: str = Field("", max_length=300)


class OtpVerifyBody(BaseModel):
    request_token: str = Field(max_length=256)
    otp: str = Field(max_length=16)
    domain: str = Field("", max_length=120)
    mfa_token: str | None = Field(None, max_length=128)


class OtpPollBody(BaseModel):
    request_token: str = Field(max_length=256)
    domain: str = Field("", max_length=120)


def _ip(request: Request) -> str:
    return network_security.client_ip(request)


def _device(request: Request) -> str:
    return auth.device_of(
        request.headers.get("user-agent"),
        ch_platform=request.headers.get("sec-ch-ua-platform"),
        ch_mobile=request.headers.get("sec-ch-ua-mobile"),
    )


def _is_mobile_request(request: Request) -> bool:
    ch_mobile = (request.headers.get("sec-ch-ua-mobile") or "").strip()
    if ch_mobile == "?1":
        return True
    dev = _device(request)
    return any(tok in dev for tok in ("اندروید", "آیفون", "آیپد", "موبایل"))


def _check_rate_limit(ip: str, pair: str | None = None) -> None:
    from . import api as _api

    if _api.limiter.blocked(ip) or (pair and _api.limiter.blocked(pair)):
        raise HTTPException(429, "تلاش ناموفق زیاد بود؛ چند دقیقه بعد دوباره امتحان کنید")


def _current_db_user():
    actor = rbac.require()
    if rbac._is_env_user(actor.user):
        raise HTTPException(403, "این حساب از تنظیمات محیطی است و کلید عبور دیتابیسی ندارد")
    con = rbac.connect()
    if con is None:
        raise HTTPException(404, "کاربر یافت نشد")
    with closing(con):
        row = con.execute("SELECT * FROM users WHERE LOWER(username)=LOWER(?)", (actor.user,)).fetchone()
    if row is None:
        raise HTTPException(404, "کاربر یافت نشد")
    return actor, row


# ---------- Public Passkey Login ----------

@router.post("/api/auth/passkey/login/options")
def passkey_login_options(body: PasskeyLoginOptionsBody, request: Request):
    from . import api as _api

    ip = _ip(request)
    target_username = body.username.strip()
    if body.mfa_token:
        mfa = passkey.peek_mfa_challenge(body.mfa_token)
        if target_username and target_username.lower() != str(mfa["username"]).lower():
            raise HTTPException(400, "عدم تطابق نام کاربری با نشست تأیید دومرحله‌ای")
        target_username = str(mfa["username"])
    pair = f"{ip}|pk:{_api._audit_name(target_username.casefold())}"
    _check_rate_limit(ip, pair)
    try:
        return passkey.begin_authentication(target_username, is_mobile=_is_mobile_request(request))
    except HTTPException:
        _api.limiter.fail(ip)
        _api.limiter.fail(pair)
        raise


@router.post("/api/auth/passkey/login/verify")
def passkey_login_verify(
    body: PasskeyLoginVerifyBody,
    request: Request,
    response: Response,
    background_tasks: BackgroundTasks,
):
    from . import api as _api

    if not auth.configured():
        raise HTTPException(503, "ورود پیکربندی نشده است")
    ip = _ip(request)
    _check_rate_limit(ip)
    mfa_info = passkey.peek_mfa_challenge(body.mfa_token) if body.mfa_token else None
    try:
        principal, pk_row = passkey.finish_authentication(body.challenge_id, body.credential, ip=ip)
    except HTTPException:
        _api.limiter.fail(ip)
        raise
    if mfa_info is not None:
        if str(mfa_info["username"]).lower() != principal.user.lower():
            raise HTTPException(403, "عدم تطابق کاربر با نشست تأیید دومرحله‌ای")
        passkey.consume_mfa_challenge(body.mfa_token)
    if (
        not principal.superadmin
        and not principal.passkey_bypass_active
        and principal.face_count == 0
    ):
        enroll_mfa_token = passkey.create_enroll_mfa_challenge(principal)
        return {
            "enroll_required": True,
            "enroll_mfa_token": enroll_mfa_token,
            "username": principal.user,
            "display_name": principal.display_name,
        }
    pair = f"{ip}|pk:{_api._audit_name(principal.user.strip().casefold())}"
    return _api.complete_login(
        principal,
        request,
        response,
        background_tasks,
        domain=body.domain,
        auth_method="passkey_2fa" if body.mfa_token else "passkey",
        extra_detail={"passkey_id": pk_row["id"], "passkey_label": pk_row["label"]},
        limiter_pair=pair,
    )


# ---------- Public One-Time QR Phone Enrollment ----------

@router.post("/api/auth/passkey/enroll/status")
def passkey_enroll_status(body: EnrollTokenBody, request: Request):
    from . import api as _api

    ip = _ip(request)
    _check_rate_limit(ip)
    try:
        info = passkey.validate_enroll_token(body.token)
    except HTTPException:
        _api.limiter.fail(ip)
        raise
    return {
        "valid": True,
        "username": info["username"],
        "display_name": info["display_name"],
        "expires_at": info["expires_at"],
    }


@router.post("/api/auth/passkey/enroll/options")
def passkey_enroll_options(body: EnrollTokenBody, request: Request):
    from . import api as _api

    ip = _ip(request)
    _check_rate_limit(ip)
    try:
        info = passkey.validate_enroll_token(body.token)
        res = passkey.begin_registration(
            info["user_id"],
            info["username"],
            info["display_name"],
            enroll_token_id=info["token_id"],
        )
    except HTTPException:
        _api.limiter.fail(ip)
        raise
    return {
        **res,
        "username": info["username"],
        "display_name": info["display_name"],
        "expires_at": info["expires_at"],
    }


@router.post("/api/auth/passkey/enroll/verify")
def passkey_enroll_verify(body: EnrollVerifyBody, request: Request):
    from . import api as _api

    ip = _ip(request)
    _check_rate_limit(ip)
    try:
        info = passkey.validate_enroll_token(body.token)
        pk = passkey.finish_registration(
            body.challenge_id,
            body.credential,
            label=body.label,
            expected_user_id=info["user_id"],
            enroll_token_id=info["token_id"],
            ip=ip,
            default_device=_device(request),
        )
    except HTTPException:
        _api.limiter.fail(ip)
        raise
    return {"ok": True, "passkey": pk}


# ---------- Public Emergency Admin OTP & Direct-Approval ----------

@router.post("/api/auth/passkey/otp/request")
def passkey_otp_request(
    body: OtpRequestBody,
    request: Request,
    background_tasks: BackgroundTasks,
):
    from . import api as _api

    ip = _ip(request)
    _check_rate_limit(ip)
    otp_key = f"{ip}|otp_req:{(body.username or '').strip().casefold()}"
    if _api.limiter.blocked(otp_key) or _api.limiter.blocked(f"{ip}|otp_req"):
        raise HTTPException(429, "تعداد درخواست‌های کد یک‌بارمصرف بیش از حد مجاز است؛ چند دقیقه بعد دوباره امتحان کنید")
    _api.limiter.fail(otp_key)
    _api.limiter.fail(f"{ip}|otp_req")
    device = _device(request)
    dev_id = network_security.device_id_from_request(request) or ""
    res = passkey.request_otp(body.username, body.reason, ip=ip, device=device)
    if res.get("created"):
        background_tasks.add_task(
            login_alerts.maybe_send_email_alert,
            {
                "actor": res["username"],
                "role": res["role"],
                "action": "passkey.otp.request",
                "severity": res["severity"],
                "reasons": res["reasons"],
                "ip": ip,
                "device": device,
                "device_id": dev_id,
                "ts": res["ts"],
            },
        )
    return res["response"]


@router.post("/api/auth/passkey/otp/verify")
def passkey_otp_verify(
    body: OtpVerifyBody,
    request: Request,
    response: Response,
    background_tasks: BackgroundTasks,
):
    from . import api as _api

    if not auth.configured():
        raise HTTPException(503, "ورود پیکربندی نشده است")
    ip = _ip(request)
    _check_rate_limit(ip)
    try:
        principal, extra = passkey.verify_otp(body.request_token, body.otp)
    except HTTPException:
        _api.limiter.fail(ip)
        raise
    if body.mfa_token:
        try:
            passkey.consume_mfa_challenge(body.mfa_token)
        except HTTPException:
            pass
    if (
        not principal.superadmin
        and not principal.passkey_bypass_active
        and principal.face_count == 0
    ):
        enroll_mfa_token = passkey.create_enroll_mfa_challenge(principal)
        return {
            "enroll_required": True,
            "enroll_mfa_token": enroll_mfa_token,
            "username": principal.user,
            "display_name": principal.display_name,
        }
    auth_method = "email_otp" if extra.get("approved_by") == "system:email" else "admin_otp"
    return _api.complete_login(
        principal,
        request,
        response,
        background_tasks,
        domain=body.domain,
        auth_method=auth_method,
        extra_detail=extra,
    )


@router.post("/api/auth/passkey/otp/poll")
def passkey_otp_poll(
    body: OtpPollBody,
    request: Request,
    response: Response,
    background_tasks: BackgroundTasks,
):
    from . import api as _api

    ip = _ip(request)
    # Check blocked(ip) ONLY — NEVER call limiter.fail() on normal pending polls
    if _api.limiter.blocked(ip):
        raise HTTPException(429, "تلاش ناموفق زیاد بود؛ چند دقیقه بعد دوباره امتحان کنید")
    status, principal, extra = passkey.poll_otp(body.request_token)
    if status == "approved" and principal is not None:
        if not auth.configured():
            raise HTTPException(503, "ورود پیکربندی نشده است")
        if (
            not principal.superadmin
            and not principal.passkey_bypass_active
            and principal.face_count == 0
        ):
            enroll_mfa_token = passkey.create_enroll_mfa_challenge(principal)
            return {
                "status": "enroll_required",
                "enroll_required": True,
                "enroll_mfa_token": enroll_mfa_token,
                "username": principal.user,
                "display_name": principal.display_name,
            }
        payload = _api.complete_login(
            principal,
            request,
            response,
            background_tasks,
            domain=body.domain,
            auth_method="admin_direct_approve",
            extra_detail=extra,
        )
        return {"status": "approved", **payload}
    return {"status": status}


# ---------- Authenticated Self-Service Passkey Management (SHELL / SHELL_PREFIXES) ----------

@router.post("/api/auth/passkey/enroll-token")
def self_create_enroll_token(
    request: Request,
    body: SelfEnrollTokenBody | None = Body(default=None),
):
    actor = rbac.require()
    ttl = body.ttl_seconds if body is not None else 300
    if body is not None and body.user_id is not None and actor.is_admin:
        return passkey.create_enroll_token(body.user_id, actor.user, ttl_seconds=ttl, ip=_ip(request))
    _, row = _current_db_user()
    return passkey.create_enroll_token(int(row["id"]), actor.user, ttl_seconds=ttl, ip=_ip(request))


@router.get("/api/profile/passkeys")
def get_my_passkeys():
    actor = rbac.require()
    if rbac._is_env_user(actor.user):
        return {
            "user_id": None,
            "username": actor.user,
            "display_name": actor.display_name,
            "policy": "off",
            "bypass_until": None,
            "passkeys": [],
        }
    _, row = _current_db_user()
    return passkey.list_user_passkeys(int(row["id"]))


@router.post("/api/profile/passkeys/register/options")
def register_my_passkey_options():
    _, row = _current_db_user()
    return passkey.begin_registration(int(row["id"]), row["username"], row["display_name"] or "")


@router.post("/api/profile/passkeys/register/verify")
def register_my_passkey_verify(body: SelfRegisterVerifyBody, request: Request):
    _, row = _current_db_user()
    pk = passkey.finish_registration(
        body.challenge_id,
        body.credential,
        label=body.label,
        expected_user_id=int(row["id"]),
        ip=_ip(request),
        default_device=_device(request),
    )
    return {"ok": True, "passkey": pk}


@router.delete("/api/profile/passkeys/{passkey_id}")
def delete_my_passkey(passkey_id: int, request: Request):
    actor, row = _current_db_user()
    return passkey.revoke_own_passkey(int(row["id"]), passkey_id, actor.user, ip=_ip(request))


# ---------- Admin Passkey Governance & Emergency OTP Approval (/api/admin/passkeys*) ----------

@router.get("/api/admin/passkeys")
def admin_list_passkeys():
    return {"passkeys": passkey.list_all_passkeys()}


@router.get("/api/admin/passkeys/users/{user_id}")
def admin_get_user_passkeys(user_id: int):
    return passkey.list_user_passkeys(user_id)


@router.post("/api/admin/passkeys/users/{user_id}/enroll-token")
def admin_create_enroll_token(
    user_id: int,
    request: Request,
    body: AdminEnrollTokenBody | None = Body(default=None),
):
    actor = rbac.require()
    ttl = body.ttl_seconds if body is not None else 300
    return passkey.create_enroll_token(user_id, actor.user, ttl_seconds=ttl, ip=_ip(request))


@router.delete("/api/admin/passkeys/user/{user_id}")
def admin_delete_all_user_passkeys(user_id: int, request: Request):
    actor = rbac.require()
    return passkey.admin_revoke_all_user_passkeys(user_id, actor.user, ip=_ip(request))


@router.delete("/api/admin/passkeys/{passkey_id}")
def admin_delete_passkey(passkey_id: int, request: Request):
    actor = rbac.require()
    return passkey.admin_revoke_passkey(passkey_id, actor.user, ip=_ip(request))


@router.post("/api/admin/passkeys/users/{user_id}/bypass")
def admin_set_bypass(user_id: int, body: BypassBody, request: Request):
    actor = rbac.require()
    return passkey.set_passkey_bypass(user_id, body.hours, actor.user, ip=_ip(request))


@router.get("/api/admin/passkeys/otp-requests")
def admin_list_otp_requests(limit: int = Query(50, ge=1, le=200)):
    return {"requests": passkey.list_otp_requests(limit=limit)}


@router.post("/api/admin/passkeys/otp-requests/{request_id}/approve-otp")
def admin_approve_otp(request_id: int, request: Request):
    actor = rbac.require()
    return passkey.approve_otp(request_id, actor.user, ip=_ip(request))


@router.post("/api/admin/passkeys/otp-requests/{request_id}/approve-direct")
def admin_approve_direct(request_id: int, request: Request):
    actor = rbac.require()
    return passkey.approve_direct(request_id, actor.user, ip=_ip(request))


@router.post("/api/admin/passkeys/otp-requests/{request_id}/reject")
def admin_reject_otp(request_id: int, request: Request):
    actor = rbac.require()
    return passkey.reject_otp(request_id, actor.user, ip=_ip(request))
