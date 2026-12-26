"""FastAPI router for real camera-based Face Recognition, Liveness Detection, and PC-to-Phone QR Face Auth."""
from __future__ import annotations

from contextlib import closing

from fastapi import APIRouter, BackgroundTasks, Body, HTTPException, Request, Response
from pydantic import BaseModel, Field

from . import auth, face_auth, network_security, passkey, rbac

router = APIRouter()


class FaceDirectEnrollBody(BaseModel):
    frame1: str = Field(min_length=16, max_length=3_000_000)
    frame2: str = Field(min_length=16, max_length=3_000_000)
    label: str = Field("", max_length=80)
    action: str = Field("turn_right", max_length=32)


class FaceQrEnrollBody(BaseModel):
    ttl_seconds: int = Field(300, ge=60, le=600)


class FacePollBody(BaseModel):
    poll_token: str = Field(min_length=8, max_length=256)
    domain: str = Field("", max_length=120)


class FaceSessionStatusBody(BaseModel):
    qr_token: str = Field(min_length=8, max_length=256)


class FaceSessionSubmitBody(BaseModel):
    qr_token: str = Field(min_length=8, max_length=256)
    frame1: str = Field(min_length=16, max_length=3_000_000)
    frame2: str = Field(min_length=16, max_length=3_000_000)
    label: str = Field("", max_length=80)


class FaceLoginStartBody(BaseModel):
    mfa_token: str = Field(min_length=8, max_length=128)
    ttl_seconds: int = Field(300, ge=60, le=600)


class FaceLoginDirectBody(BaseModel):
    mfa_token: str = Field(min_length=8, max_length=128)
    frame1: str = Field(min_length=16, max_length=3_000_000)
    frame2: str = Field(min_length=16, max_length=3_000_000)
    action: str = Field("turn_right", max_length=32)
    domain: str = Field("", max_length=120)


class FaceEnrollMfaDirectBody(BaseModel):
    enroll_mfa_token: str = Field(min_length=8, max_length=128)
    frame1_b64: str = Field(min_length=16, max_length=3_000_000)
    frame2_b64: str = Field(min_length=16, max_length=3_000_000)
    label: str = Field("", max_length=80)
    action: str = Field("turn_right", max_length=32)
    domain: str = Field("", max_length=120)


class FaceEnrollMfaQrBody(BaseModel):
    enroll_mfa_token: str = Field(min_length=8, max_length=128)
    ttl_seconds: int = Field(300, ge=60, le=600)


class FaceProbeBody(BaseModel):
    frame_b64: str = Field(min_length=16, max_length=1_500_000)
    step: int = Field(1, ge=1, le=2)
    base_yaw: float | None = None
    token: str | None = Field(None, max_length=256)
    mfa_token: str | None = Field(None, max_length=128)
    enroll_mfa_token: str | None = Field(None, max_length=128)


def _ip(request: Request) -> str:
    return network_security.client_ip(request)


def _device(request: Request) -> str:
    return auth.device_of(
        request.headers.get("user-agent"),
        ch_platform=request.headers.get("sec-ch-ua-platform"),
        ch_mobile=request.headers.get("sec-ch-ua-mobile"),
    )


def _request_origin(request: Request) -> str:
    origin = (request.headers.get("origin") or "").strip().rstrip("/")
    if origin and origin in passkey.expected_origins():
        return origin
    return passkey.primary_origin()


def _check_rate_limit(ip: str, pair: str | None = None) -> None:
    from . import api as _api

    if _api.limiter.blocked(ip) or (pair and _api.limiter.blocked(pair)):
        raise HTTPException(429, "تلاش ناموفق زیاد بود؛ چند دقیقه بعد دوباره امتحان کنید")


def _current_db_user():
    actor = rbac.require()
    if rbac._is_env_user(actor.user):
        raise HTTPException(403, "این حساب از تنظیمات محیطی است و احراز هویت چهره دیتابیسی ندارد")
    con = rbac.connect()
    if con is None:
        raise HTTPException(404, "کاربر یافت نشد")
    with closing(con):
        row = con.execute("SELECT * FROM users WHERE LOWER(username)=LOWER(?)", (actor.user,)).fetchone()
    if row is None:
        raise HTTPException(404, "کاربر یافت نشد")
    return actor, row


# ---------- Authenticated Self-Service Face Management (SHELL_PREFIXES: /api/profile/face) ----------

@router.get("/api/profile/face")
def get_my_faces():
    actor = rbac.require()
    if rbac._is_env_user(actor.user):
        return {
            "user_id": None,
            "username": actor.user,
            "display_name": actor.display_name,
            "policy": "off",
            "models_ready": face_auth.models_ready(),
            "faces": [],
        }
    _, row = _current_db_user()
    return face_auth.list_user_faces(int(row["id"]))


@router.post("/api/profile/face/enroll/direct")
def enroll_my_face_direct(body: FaceDirectEnrollBody, request: Request):
    _, row = _current_db_user()
    return face_auth.enroll_face_direct(
        int(row["id"]),
        body.frame1,
        body.frame2,
        label=body.label,
        ip=_ip(request),
        action=body.action,
    )


@router.post("/api/profile/face/enroll/qr")
def enroll_my_face_qr(
    request: Request,
    body: FaceQrEnrollBody | None = Body(default=None),
):
    _, row = _current_db_user()
    ttl = body.ttl_seconds if body is not None else 300
    return face_auth.create_face_session(
        "enroll",
        int(row["id"]),
        ip=_ip(request),
        device=_device(request),
        origin=_request_origin(request),
        ttl_seconds=ttl,
    )


@router.post("/api/profile/face/enroll/poll")
def poll_my_face_enroll(body: FacePollBody):
    _, row = _current_db_user()
    return face_auth.poll_face_enroll(body.poll_token, int(row["id"]))


@router.delete("/api/profile/face/{face_id}")
def delete_my_face(face_id: int, request: Request):
    actor, row = _current_db_user()
    return face_auth.delete_user_face(int(row["id"]), face_id, actor=actor.user, ip=_ip(request))


# ---------- Public Phone QR Session & Face 2FA Login (PUBLIC_API) ----------

def _authorize_face_probe(body: FaceProbeBody, request: Request) -> None:
    """Allow probe iff caller has a valid session cookie, active QR token, mfa_token, or enroll_mfa_token."""
    if rbac.CURRENT.get() is not None:
        return
    cookie_tok = request.cookies.get(auth.COOKIE)
    if cookie_tok and rbac.principal_from_token(cookie_tok) is not None:
        return
    if body.token and face_auth.validate_active_face_session(body.token):
        return
    if body.mfa_token:
        try:
            passkey.peek_mfa_challenge(body.mfa_token)
            return
        except HTTPException:
            pass
    if body.enroll_mfa_token:
        try:
            passkey.peek_enroll_mfa_challenge(body.enroll_mfa_token)
            return
        except HTTPException:
            pass
    raise HTTPException(401, "نشست معتبر برای بررسی زنده چهره یافت نشد")


@router.post("/api/auth/face/probe")
def face_probe(body: FaceProbeBody, request: Request):
    from . import api as _api

    ip = _ip(request)
    # Check blocked(ip) ONLY — NEVER call limiter.fail() on live framing probes
    if _api.limiter.blocked(ip):
        raise HTTPException(429, "تلاش ناموفق زیاد بود؛ چند دقیقه بعد دوباره امتحان کنید")
    _authorize_face_probe(body, request)
    img_bytes = face_auth.decode_b64_image(body.frame_b64)
    return face_auth.probe_frame(img_bytes, step=body.step, base_yaw=body.base_yaw)


@router.post("/api/auth/face/session/status")
def face_session_status(body: FaceSessionStatusBody, request: Request):
    ip = _ip(request)
    _check_rate_limit(ip)
    return face_auth.get_face_session_status(body.qr_token)


@router.post("/api/auth/face/session/submit")
def face_session_submit(body: FaceSessionSubmitBody, request: Request):
    from . import api as _api

    ip = _ip(request)
    _check_rate_limit(ip)
    try:
        return face_auth.submit_face_session(
            body.qr_token,
            body.frame1,
            body.frame2,
            label=body.label,
            ip=ip,
        )
    except HTTPException as exc:
        if exc.status_code in (401, 403, 404):
            _api.limiter.fail(ip)
        raise


@router.post("/api/auth/face/login/start")
def face_login_start(body: FaceLoginStartBody, request: Request):
    from . import api as _api

    ip = _ip(request)
    _check_rate_limit(ip)
    try:
        mfa = passkey.peek_mfa_challenge(body.mfa_token)
        return face_auth.create_face_session(
            "login",
            int(mfa["user_id"]),
            mfa_token=body.mfa_token,
            ip=ip,
            device=_device(request),
            origin=_request_origin(request),
            ttl_seconds=body.ttl_seconds,
        )
    except HTTPException as exc:
        if exc.status_code in (401, 403):
            _api.limiter.fail(ip)
        raise


@router.post("/api/auth/face/login/direct")
def face_login_direct(
    body: FaceLoginDirectBody,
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
        principal = face_auth.verify_face_direct_login(
            body.mfa_token,
            body.frame1,
            body.frame2,
            ip=ip,
            action=body.action,
        )
    except HTTPException as exc:
        if exc.status_code in (401, 403):
            _api.limiter.fail(ip)
        raise
    pair = f"{ip}|face:{_api._audit_name(principal.user.strip().casefold())}"
    return _api.complete_login(
        principal,
        request,
        response,
        background_tasks,
        domain=body.domain,
        auth_method="face_2fa_direct",
        limiter_pair=pair,
    )


@router.post("/api/auth/face/login/poll")
def face_login_poll(
    body: FacePollBody,
    request: Request,
    response: Response,
    background_tasks: BackgroundTasks,
):
    from . import api as _api

    ip = _ip(request)
    # Check blocked(ip) ONLY — NEVER call limiter.fail() on normal pending polls
    if _api.limiter.blocked(ip):
        raise HTTPException(429, "تلاش ناموفق زیاد بود؛ چند دقیقه بعد دوباره امتحان کنید")
    status, principal = face_auth.poll_face_login(body.poll_token, ip=ip)
    if status == "approved" and principal is not None:
        if not auth.configured():
            raise HTTPException(503, "ورود پیکربندی نشده است")
        payload = _api.complete_login(
            principal,
            request,
            response,
            background_tasks,
            domain=body.domain,
            auth_method="face_2fa_qr",
        )
        return {"status": "approved", **payload}
    return {"status": status}


# ---------- Public First-Time Mandatory Face Enrollment Completing Login (PUBLIC_API) ----------

@router.post("/api/auth/face/enroll-mfa/direct")
def face_enroll_mfa_direct(
    body: FaceEnrollMfaDirectBody,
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
        principal = face_auth.enroll_face_mfa_direct(
            body.enroll_mfa_token,
            body.frame1_b64,
            body.frame2_b64,
            label=body.label,
            ip=ip,
            action=body.action,
        )
    except HTTPException as exc:
        if exc.status_code in (401, 403):
            _api.limiter.fail(ip)
        raise
    pair = f"{ip}|face:{_api._audit_name(principal.user.strip().casefold())}"
    return _api.complete_login(
        principal,
        request,
        response,
        background_tasks,
        domain=body.domain,
        auth_method="otp_then_face_enroll",
        limiter_pair=pair,
    )


@router.post("/api/auth/face/enroll-mfa/qr")
def face_enroll_mfa_qr(body: FaceEnrollMfaQrBody, request: Request):
    from . import api as _api

    ip = _ip(request)
    _check_rate_limit(ip)
    try:
        chal = passkey.peek_enroll_mfa_challenge(body.enroll_mfa_token)
        return face_auth.create_face_session(
            "enroll",
            int(chal["user_id"]),
            mfa_token=body.enroll_mfa_token,
            ip=ip,
            device=_device(request),
            origin=_request_origin(request),
            ttl_seconds=body.ttl_seconds,
        )
    except HTTPException as exc:
        if exc.status_code in (401, 403):
            _api.limiter.fail(ip)
        raise


@router.post("/api/auth/face/enroll-mfa/poll")
def face_enroll_mfa_poll(
    body: FacePollBody,
    request: Request,
    response: Response,
    background_tasks: BackgroundTasks,
):
    from . import api as _api

    ip = _ip(request)
    # Check blocked(ip) ONLY — NEVER call limiter.fail() on normal pending polls
    if _api.limiter.blocked(ip):
        raise HTTPException(429, "تلاش ناموفق زیاد بود؛ چند دقیقه بعد دوباره امتحان کنید")
    status, principal = face_auth.poll_face_enroll_mfa(body.poll_token, ip=ip)
    if status == "approved" and principal is not None:
        if not auth.configured():
            raise HTTPException(503, "ورود پیکربندی نشده است")
        payload = _api.complete_login(
            principal,
            request,
            response,
            background_tasks,
            domain=body.domain,
            auth_method="otp_then_face_qr_enroll",
        )
        return {"status": "approved", **payload}
    return {"status": status}


# ---------- Admin Face Governance (/api/admin/face/*) ----------

@router.post("/api/admin/face/enroll-qr/{user_id}")
def admin_face_enroll_qr(
    user_id: int,
    request: Request,
    body: FaceQrEnrollBody | None = Body(default=None),
):
    actor = rbac.require()
    if not actor.is_admin:
        raise HTTPException(403, "فقط مدیر سامانه مجاز به انجام این عملیات است")
    ttl = body.ttl_seconds if body is not None else 300
    return face_auth.create_face_session(
        "enroll",
        user_id,
        ip=_ip(request),
        device=_device(request),
        origin=_request_origin(request),
        ttl_seconds=ttl,
    )


@router.delete("/api/admin/face/user/{user_id}")
def admin_delete_all_user_faces(user_id: int, request: Request):
    actor = rbac.require()
    if not actor.is_admin:
        raise HTTPException(403, "فقط مدیر سامانه مجاز به انجام این عملیات است")
    return face_auth.admin_revoke_all_user_faces(user_id, actor.user, ip=_ip(request))
