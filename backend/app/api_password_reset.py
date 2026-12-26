"""Public FastAPI router for self-service email password reset with lockout recovery."""
from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, Request
from pydantic import BaseModel, Field

from . import network_security, passkey, password_reset

router = APIRouter()


class PasswordResetRequestBody(BaseModel):
    username: str = Field(min_length=1, max_length=100)


class PasswordResetStatusBody(BaseModel):
    token: str = Field(min_length=8, max_length=256)


class PasswordResetConfirmBody(BaseModel):
    token: str = Field(min_length=8, max_length=256)
    new_password: str = Field(min_length=1, max_length=256)


def _request_origin(request: Request) -> str:
    origin = (request.headers.get("origin") or "").strip().rstrip("/")
    if origin and origin in passkey.expected_origins():
        return origin
    return passkey.primary_origin()


@router.post("/api/auth/password-reset/request")
def api_password_reset_request(body: PasswordResetRequestBody, request: Request, background_tasks: BackgroundTasks):
    ip = network_security.client_ip(request)
    return password_reset.request_password_reset(
        body.username,
        ip=ip,
        origin=_request_origin(request),
        background_tasks=background_tasks,
    )


@router.post("/api/auth/password-reset/status")
def api_password_reset_status(body: PasswordResetStatusBody):
    return password_reset.check_reset_token(body.token)


@router.post("/api/auth/password-reset/confirm")
def api_password_reset_confirm(body: PasswordResetConfirmBody, request: Request):
    ip = network_security.client_ip(request)
    return password_reset.confirm_password_reset(
        body.token,
        body.new_password,
        ip=ip,
    )
