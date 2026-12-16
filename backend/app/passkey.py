"""WebAuthn / FIDO2 Passkey service, multi-worker challenge store, enrollment tokens, and emergency Admin OTP."""
from __future__ import annotations

import hashlib
import hmac
import html
import json
import os
import secrets
import threading
import time
from contextlib import closing
from datetime import datetime, timedelta
from typing import Any

import webauthn
from fastapi import HTTPException
from webauthn.helpers import base64url_to_bytes, bytes_to_base64url, options_to_json
from webauthn.helpers.exceptions import WebAuthnException
from webauthn.helpers.structs import (
    AuthenticatorSelectionCriteria,
    AuthenticatorTransport,
    PublicKeyCredentialDescriptor,
    PublicKeyCredentialHint,
    ResidentKeyRequirement,
    UserVerificationRequirement,
)

from . import login_alerts, query_helpers, rbac

CHALLENGE_TTL_SECONDS = 120
MFA_CHALLENGE_TTL_SECONDS = 300
ENROLL_MFA_TTL_SECONDS = 600
ENROLL_TOKEN_DEFAULT_TTL = 300
ENROLL_TOKEN_MAX_TTL = 900
OTP_REQUEST_TTL_SECONDS = 900
OTP_CODE_TTL_SECONDS = 600
DIRECT_APPROVE_TTL_SECONDS = 120
OTP_MAX_ATTEMPTS = 5

_CHALLENGE_PREFIX = "sr:webauthn:chal:"
_MEM_LOCK = threading.Lock()
_MEM_CHALLENGES: dict[str, tuple[float, dict[str, Any]]] = {}

UNIFORM_LOGIN_ERROR = "کلید عبوری برای این حساب ثبت نشده است یا نام کاربری معتبر نیست"
_UNIFORM_OTP_MESSAGE = "درخواست شما برای مدیر سامانه ارسال شد"


# ---------- RP configuration ----------

def rp_id() -> str:
    return os.environ.get("SR_WEBAUTHN_RP_ID", "copadash.amadehlaziz.com").strip() or "copadash.amadehlaziz.com"


def rp_name() -> str:
    return os.environ.get("SR_WEBAUTHN_RP_NAME", "سامانه نبض فروش کوپا گستر").strip() or "سامانه نبض فروش کوپا گستر"


def expected_origins() -> list[str]:
    raw = os.environ.get("SR_WEBAUTHN_ORIGINS", "https://copadash.amadehlaziz.com")
    origins = [part.strip().rstrip("/") for part in raw.split(",") if part.strip()]
    return origins or ["https://copadash.amadehlaziz.com"]


def primary_origin() -> str:
    return expected_origins()[0]


def _sha256_hex(raw: str) -> str:
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


# ---------- Transaction helper ----------

class _Tx:
    """Serialized write transaction against rbac's dual-DB store (SQLite / PostgreSQL)."""

    def __enter__(self):
        rbac.write_lock.acquire()
        try:
            self.con = rbac.connect(create=True)
            self.con.execute("BEGIN IMMEDIATE")
        except BaseException:
            rbac.write_lock.release()
            raise
        return self.con

    def __exit__(self, exc_type, exc, tb):
        try:
            self.con.execute("COMMIT" if exc_type is None else "ROLLBACK")
        finally:
            self.con.close()
            rbac.write_lock.release()
        return False


# ---------- Multi-worker single-use challenge store ----------

def _prune_mem_locked(now_mono: float) -> None:
    expired = [k for k, (exp, _) in _MEM_CHALLENGES.items() if exp <= now_mono]
    for k in expired:
        _MEM_CHALLENGES.pop(k, None)


def clear_memory_challenges() -> None:
    with _MEM_LOCK:
        _MEM_CHALLENGES.clear()


def _save_challenge(payload: dict[str, Any], ttl_seconds: int = CHALLENGE_TTL_SECONDS) -> str:
    challenge_id = secrets.token_urlsafe(24)
    encoded = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    r = query_helpers._redis_client()
    if r is not None:
        try:
            r.set(f"{_CHALLENGE_PREFIX}{challenge_id}", encoded, ex=ttl_seconds)
            return challenge_id
        except Exception:
            pass
    now_mono = time.monotonic()
    with _MEM_LOCK:
        _prune_mem_locked(now_mono)
        _MEM_CHALLENGES[challenge_id] = (now_mono + ttl_seconds, payload)
    return challenge_id


def _peek_challenge(challenge_id: str) -> dict[str, Any] | None:
    cid = (challenge_id or "").strip()
    if not cid:
        return None
    r = query_helpers._redis_client()
    if r is not None:
        key = f"{_CHALLENGE_PREFIX}{cid}"
        try:
            raw = r.get(key)
            if raw is None:
                return None
            return json.loads(raw.decode("utf-8") if isinstance(raw, (bytes, bytearray)) else raw)
        except Exception:
            pass
    now_mono = time.monotonic()
    with _MEM_LOCK:
        _prune_mem_locked(now_mono)
        item = _MEM_CHALLENGES.get(cid)
    if item is None:
        return None
    exp, payload = item
    return payload if exp > now_mono else None


def mask_email(email: str) -> str:
    clean = (email or "").strip()
    if not clean or "@" not in clean:
        return ""
    local, domain = clean.split("@", 1)
    if len(local) <= 2:
        masked_local = local[0] + "***"
    else:
        masked_local = local[:2] + "***" + local[-1]
    return f"{masked_local}@{domain}"


def create_mfa_challenge(principal: rbac.Principal) -> str:
    con = rbac.connect()
    if con is None:
        raise HTTPException(401, "کاربر یافت نشد")
    with closing(con):
        row = con.execute("SELECT id, username FROM users WHERE username=?", (principal.user,)).fetchone()
    if row is None:
        raise HTTPException(401, "کاربر یافت نشد")
    return _save_challenge(
        {"kind": "mfa", "user_id": int(row["id"]), "username": row["username"]},
        ttl_seconds=MFA_CHALLENGE_TTL_SECONDS,
    )


def peek_mfa_challenge(mfa_token: str) -> dict[str, Any]:
    chal = _peek_challenge(mfa_token)
    if chal is None or chal.get("kind") != "mfa":
        raise HTTPException(401, "نشست تأیید دومرحله‌ای منقضی یا نامعتبر است؛ لطفاً دوباره وارد شوید")
    return chal


def consume_mfa_challenge(mfa_token: str) -> dict[str, Any]:
    chal = _consume_challenge(mfa_token)
    if chal is None or chal.get("kind") != "mfa":
        raise HTTPException(401, "نشست تأیید دومرحله‌ای منقضی یا نامعتبر است؛ لطفاً دوباره وارد شوید")
    return chal


def create_enroll_mfa_challenge(principal: rbac.Principal) -> str:
    con = rbac.connect()
    if con is None:
        raise HTTPException(401, "کاربر یافت نشد")
    with closing(con):
        row = con.execute("SELECT id, username FROM users WHERE username=?", (principal.user,)).fetchone()
    if row is None:
        raise HTTPException(401, "کاربر یافت نشد")
    return _save_challenge(
        {"kind": "enroll_mfa", "user_id": int(row["id"]), "username": row["username"]},
        ttl_seconds=ENROLL_MFA_TTL_SECONDS,
    )


def peek_enroll_mfa_challenge(enroll_mfa_token: str) -> dict[str, Any]:
    chal = _peek_challenge(enroll_mfa_token)
    if chal is None or chal.get("kind") != "enroll_mfa":
        raise HTTPException(401, "نشست ثبت چهره منقضی یا نامعتبر است؛ لطفاً دوباره وارد شوید")
    return chal


def consume_enroll_mfa_challenge(enroll_mfa_token: str) -> dict[str, Any]:
    chal = _consume_challenge(enroll_mfa_token)
    if chal is None or chal.get("kind") != "enroll_mfa":
        raise HTTPException(401, "نشست ثبت چهره منقضی یا نامعتبر است؛ لطفاً دوباره وارد شوید")
    return chal


def _consume_challenge(challenge_id: str) -> dict[str, Any] | None:
    cid = (challenge_id or "").strip()
    if not cid:
        return None
    r = query_helpers._redis_client()
    if r is not None:
        key = f"{_CHALLENGE_PREFIX}{cid}"
        try:
            if hasattr(r, "getdel"):
                raw = r.getdel(key)
            else:
                pipe = r.pipeline()
                pipe.get(key)
                pipe.delete(key)
                raw = pipe.execute()[0]
            if raw is None:
                return None
            return json.loads(raw.decode("utf-8") if isinstance(raw, (bytes, bytearray)) else raw)
        except Exception:
            pass
    now_mono = time.monotonic()
    with _MEM_LOCK:
        _prune_mem_locked(now_mono)
        item = _MEM_CHALLENGES.pop(cid, None)
    if item is None:
        return None
    exp, payload = item
    return payload if exp > now_mono else None


# ---------- User / role / passkey row helpers ----------

def _role_policy(role_row) -> str:
    if role_row is None:
        return "off"
    keys = role_row.keys()
    val = role_row["passkey_policy"] if "passkey_policy" in keys else "off"
    return val if val in rbac.PASSKEY_POLICIES else "off"


def _load_user_role_by_id(con, user_id: int):
    user = con.execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone()
    if user is None:
        return None, None
    role = con.execute("SELECT * FROM roles WHERE id=?", (user["role_id"],)).fetchone()
    return user, role


def _load_user_role_by_username(con, username: str):
    user = con.execute("SELECT * FROM users WHERE username=?", (username,)).fetchone()
    if user is None:
        return None, None
    role = con.execute("SELECT * FROM roles WHERE id=?", (user["role_id"],)).fetchone()
    return user, role


def _passkey_dict(row) -> dict[str, Any]:
    try:
        transports = json.loads(row["transports_json"] or "[]")
        if not isinstance(transports, list):
            transports = []
    except (TypeError, ValueError):
        transports = []
    return {
        "id": int(row["id"]),
        "user_id": int(row["user_id"]),
        "credential_id": row["credential_id"],
        "sign_count": int(row["sign_count"] or 0),
        "transports": transports,
        "label": row["label"] or "",
        "aaguid": row["aaguid"] or "",
        "backed_up": bool(row["backed_up"]),
        "created_at": row["created_at"],
        "last_used_at": row["last_used_at"],
    }


def list_user_passkeys(user_id: int) -> dict[str, Any]:
    con = rbac.connect()
    if con is None:
        raise HTTPException(404, "کاربر یافت نشد")
    with closing(con):
        user, role = _load_user_role_by_id(con, user_id)
        if user is None or role is None:
            raise HTTPException(404, "کاربر یافت نشد")
        rows = con.execute(
            "SELECT * FROM user_passkeys WHERE user_id=? ORDER BY id DESC",
            (user_id,),
        ).fetchall()
        keys = user.keys()
        bypass_until = user["passkey_bypass_until"] if "passkey_bypass_until" in keys else None
        return {
            "user_id": int(user["id"]),
            "username": user["username"],
            "display_name": user["display_name"] or "",
            "policy": _role_policy(role),
            "bypass_until": bypass_until,
            "passkeys": [_passkey_dict(r) for r in rows],
        }


def list_all_passkeys() -> list[dict[str, Any]]:
    con = rbac.connect()
    if con is None:
        return []
    with closing(con):
        rows = con.execute(
            """SELECT p.*, u.username, u.display_name, u.passkey_bypass_until,
                      r.name AS role_name, r.passkey_policy
               FROM user_passkeys p
               JOIN users u ON u.id = p.user_id
               JOIN roles r ON r.id = u.role_id
               ORDER BY p.id DESC"""
        ).fetchall()
        out = []
        for r in rows:
            item = _passkey_dict(r)
            item.update({
                "username": r["username"],
                "display_name": r["display_name"] or "",
                "role_name": r["role_name"],
                "passkey_policy": r["passkey_policy"] or "off",
                "passkey_bypass_until": r["passkey_bypass_until"],
            })
            out.append(item)
        return out


# ---------- Enrollment tokens (one-time QR handoff) ----------

def create_enroll_token(
    user_id: int,
    created_by: str,
    ttl_seconds: int = ENROLL_TOKEN_DEFAULT_TTL,
    *,
    ip: str = "",
) -> dict[str, Any]:
    ttl = max(60, min(int(ttl_seconds), ENROLL_TOKEN_MAX_TTL))
    raw_token = secrets.token_urlsafe(32)
    token_hash = _sha256_hex(raw_token)
    now = rbac.now_iso()
    expires_at = (datetime.now() + timedelta(seconds=ttl)).isoformat(timespec="seconds")

    with _Tx() as con:
        user, role = _load_user_role_by_id(con, user_id)
        if user is None or role is None:
            raise HTTPException(404, "کاربر یافت نشد")
        if not user["is_active"]:
            raise HTTPException(403, "حساب کاربری غیرفعال است")
        if _role_policy(role) == "off":
            raise HTTPException(403, "ورود با چهره (Passkey) برای این نقش غیرفعال است")
        con.execute(
            "INSERT INTO passkey_enroll_tokens(token_hash, user_id, created_by, expires_at, created_at) "
            "VALUES (?,?,?,?,?)",
            (token_hash, user_id, created_by, expires_at, now),
        )
        rbac.audit_row(
            con,
            created_by,
            "passkey.enroll_token",
            "user",
            user["username"],
            {"user_id": int(user_id), "expires_at": expires_at, "ttl_seconds": ttl},
            ip,
        )

    return {
        "token": raw_token,
        "enroll_url": f"{primary_origin()}/?passkey_enroll={raw_token}",
        "expires_at": expires_at,
        "expires_in_seconds": ttl,
    }


def validate_enroll_token(raw_token: str) -> dict[str, Any]:
    clean = (raw_token or "").strip()
    if len(clean) < 16:
        raise HTTPException(400, "لینک ثبت نامعتبر است")
    token_hash = _sha256_hex(clean)
    con = rbac.connect()
    if con is None:
        raise HTTPException(400, "لینک ثبت نامعتبر است")
    with closing(con):
        row = con.execute(
            """SELECT t.id AS token_id, t.user_id, t.expires_at, t.used_at,
                      u.username, u.display_name, u.is_active,
                      r.passkey_policy
               FROM passkey_enroll_tokens t
               JOIN users u ON u.id = t.user_id
               JOIN roles r ON r.id = u.role_id
               WHERE t.token_hash=?""",
            (token_hash,),
        ).fetchone()
    if row is None:
        raise HTTPException(400, "لینک ثبت نامعتبر است")
    if row["used_at"] is not None:
        raise HTTPException(410, "این لینک قبلاً استفاده شده است")
    if row["expires_at"] <= rbac.now_iso():
        raise HTTPException(410, "مهلت استفاده از این لینک به پایان رسیده است")
    if not row["is_active"] or (row["passkey_policy"] or "off") == "off":
        raise HTTPException(403, "ثبت کلید عبور برای این حساب مجاز نیست")
    return {
        "token_id": int(row["token_id"]),
        "user_id": int(row["user_id"]),
        "username": row["username"],
        "display_name": row["display_name"] or "",
        "expires_at": row["expires_at"],
    }


# ---------- WebAuthn Registration ----------

def begin_registration(
    user_id: int,
    username: str,
    display_name: str,
    *,
    enroll_token_id: int | None = None,
) -> dict[str, Any]:
    con = rbac.connect()
    if con is None:
        raise HTTPException(404, "کاربر یافت نشد")
    with closing(con):
        user, role = _load_user_role_by_id(con, user_id)
        if user is None or role is None or not user["is_active"]:
            raise HTTPException(403, "حساب کاربری غیرفعال است")
        if _role_policy(role) == "off":
            raise HTTPException(403, "ورود با چهره (Passkey) برای نقش شما فعال نشده است")
        existing = con.execute(
            "SELECT credential_id FROM user_passkeys WHERE user_id=?",
            (user_id,),
        ).fetchall()

    exclude_creds: list[PublicKeyCredentialDescriptor] = []
    for r in existing:
        try:
            exclude_creds.append(PublicKeyCredentialDescriptor(id=base64url_to_bytes(r["credential_id"])))
        except Exception:
            continue

    options = webauthn.generate_registration_options(
        rp_id=rp_id(),
        rp_name=rp_name(),
        user_id=str(user_id).encode("utf-8"),
        user_name=username,
        user_display_name=display_name or username,
        authenticator_selection=AuthenticatorSelectionCriteria(
            resident_key=ResidentKeyRequirement.PREFERRED,
            user_verification=UserVerificationRequirement.REQUIRED,
        ),
        exclude_credentials=exclude_creds or None,
        hints=[PublicKeyCredentialHint.CLIENT_DEVICE],
        timeout=120000,
    )
    challenge_id = _save_challenge({
        "challenge": bytes_to_base64url(options.challenge),
        "kind": "reg",
        "user_id": int(user_id),
        "username": username,
        "enroll_token_id": enroll_token_id,
    })
    return {
        "challenge_id": challenge_id,
        "options": json.loads(options_to_json(options)),
    }


def _extract_transports(credential: dict | str) -> list[str]:
    obj = credential
    if isinstance(credential, str):
        try:
            obj = json.loads(credential)
        except ValueError:
            return []
    if not isinstance(obj, dict):
        return []
    resp = obj.get("response")
    if isinstance(resp, dict) and isinstance(resp.get("transports"), list):
        return [str(t)[:32] for t in resp["transports"] if isinstance(t, str) and t.strip()]
    return []


def finish_registration(
    challenge_id: str,
    credential: dict | str,
    *,
    label: str = "",
    expected_user_id: int | None = None,
    enroll_token_id: int | None = None,
    ip: str = "",
    default_device: str = "",
) -> dict[str, Any]:
    chal = _consume_challenge(challenge_id)
    if chal is None or chal.get("kind") != "reg":
        raise HTTPException(400, "چالش ثبت منقضی یا نامعتبر است؛ لطفاً دوباره تلاش کنید")

    user_id = int(chal["user_id"])
    if expected_user_id is not None and user_id != int(expected_user_id):
        raise HTTPException(403, "عدم تطابق کاربر در درخواست ثبت")
    if enroll_token_id is not None and chal.get("enroll_token_id") != enroll_token_id:
        raise HTTPException(400, "عدم تطابق توکن ثبت با چالش")

    # Re-verify user active & policy != 'off' before cryptographic verification & write
    con_chk = rbac.connect()
    if con_chk is None:
        raise HTTPException(403, "حساب کاربری یافت نشد")
    with closing(con_chk):
        user_chk, role_chk = _load_user_role_by_id(con_chk, user_id)
        if user_chk is None or role_chk is None or not user_chk["is_active"]:
            raise HTTPException(403, "حساب کاربری غیرفعال است")
        if _role_policy(role_chk) == "off":
            raise HTTPException(403, "ورود با چهره (Passkey) برای این نقش غیرفعال است")

    try:
        verified = webauthn.verify_registration_response(
            credential=credential,
            expected_challenge=base64url_to_bytes(chal["challenge"]),
            expected_rp_id=rp_id(),
            expected_origin=expected_origins(),
            require_user_verification=True,
        )
    except (WebAuthnException, ValueError, KeyError, TypeError) as exc:
        raise HTTPException(400, f"تأیید کلید عبور ناموفق بود: {exc}") from exc

    cred_id_b64 = bytes_to_base64url(verified.credential_id)
    pub_key_b64 = bytes_to_base64url(verified.credential_public_key)
    transports = _extract_transports(credential)
    final_label = (label or "").strip()[:80] or default_device or "کلید عبور"
    now = rbac.now_iso()

    with _Tx() as con:
        user, role = _load_user_role_by_id(con, user_id)
        if user is None or role is None or not user["is_active"] or _role_policy(role) == "off":
            raise HTTPException(403, "حساب کاربری غیرفعال یا فاقد مجوز ثبت کلید عبور است")
        if enroll_token_id is not None:
            cur_tok = con.execute(
                "UPDATE passkey_enroll_tokens SET used_at=? WHERE id=? AND used_at IS NULL AND expires_at > ?",
                (now, enroll_token_id, now),
            )
            if cur_tok.rowcount != 1:
                raise HTTPException(410, "این لینک قبلاً استفاده شده یا منقضی شده است")
        try:
            cur = con.execute(
                "INSERT INTO user_passkeys(user_id, credential_id, public_key, sign_count, transports_json, "
                "label, aaguid, backed_up, created_at) VALUES (?,?,?,?,?,?,?,?,?)",
                (
                    user_id,
                    cred_id_b64,
                    pub_key_b64,
                    int(verified.sign_count or 0),
                    json.dumps(transports, ensure_ascii=False),
                    final_label,
                    str(verified.aaguid or ""),
                    int(bool(verified.credential_backed_up)),
                    now,
                ),
            )
        except rbac.INTEGRITY_ERRORS as exc:
            raise HTTPException(409, "این کلید عبور قبلاً ثبت شده است") from exc

        pk_id = cur.lastrowid
        rbac.audit_row(
            con,
            user["username"],
            "passkey.register",
            "passkey",
            str(pk_id),
            {
                "passkey_id": pk_id,
                "user_id": user_id,
                "label": final_label,
                "backed_up": bool(verified.credential_backed_up),
                "via_enroll_token": enroll_token_id is not None,
            },
            ip,
        )
        saved = con.execute("SELECT * FROM user_passkeys WHERE id=?", (pk_id,)).fetchone()
        return _passkey_dict(saved)


# ---------- WebAuthn Authentication ----------

def begin_authentication(username: str, *, is_mobile: bool = False) -> dict[str, Any]:
    clean = (username or "").strip()
    if not clean:
        raise HTTPException(400, UNIFORM_LOGIN_ERROR)
    con = rbac.connect()
    if con is None:
        raise HTTPException(400, UNIFORM_LOGIN_ERROR)
    with closing(con):
        user, role = _load_user_role_by_username(con, clean)
        if user is None or role is None or not user["is_active"] or _role_policy(role) == "off":
            raise HTTPException(400, UNIFORM_LOGIN_ERROR)
        creds = con.execute(
            "SELECT credential_id, transports_json FROM user_passkeys WHERE user_id=?",
            (user["id"],),
        ).fetchall()
    if not creds:
        raise HTTPException(400, UNIFORM_LOGIN_ERROR)

    allow_credentials: list[PublicKeyCredentialDescriptor] = []
    for r in creds:
        try:
            raw_id = base64url_to_bytes(r["credential_id"])
        except Exception:
            continue
        if is_mobile:
            allow_credentials.append(PublicKeyCredentialDescriptor(id=raw_id))
        else:
            try:
                stored_transports = json.loads(r["transports_json"] or "[]")
                if not isinstance(stored_transports, list):
                    stored_transports = []
            except (TypeError, ValueError):
                stored_transports = []
            stored_lower = {str(t).strip().lower() for t in stored_transports if isinstance(t, str)}
            if "hybrid" in stored_lower:
                # Enrolled on a phone: send ONLY hybrid so Windows Hello does NOT try local auth and crash
                transports = [AuthenticatorTransport.HYBRID]
            else:
                # Enrolled on desktop (e.g. Windows Hello): allow internal authenticator
                transports = [AuthenticatorTransport.INTERNAL]
            allow_credentials.append(
                PublicKeyCredentialDescriptor(
                    id=raw_id,
                    transports=transports,
                )
            )

    if not allow_credentials:
        raise HTTPException(400, UNIFORM_LOGIN_ERROR)

    options = webauthn.generate_authentication_options(
        rp_id=rp_id(),
        allow_credentials=allow_credentials,
        user_verification=UserVerificationRequirement.REQUIRED,
        timeout=120000,
    )
    challenge_id = _save_challenge({
        "challenge": bytes_to_base64url(options.challenge),
        "kind": "auth",
        "user_id": int(user["id"]),
        "username": user["username"],
    })
    options_dict = json.loads(options_to_json(options))
    options_dict["hints"] = (
        [PublicKeyCredentialHint.CLIENT_DEVICE.value, PublicKeyCredentialHint.HYBRID.value]
        if is_mobile
        else [PublicKeyCredentialHint.HYBRID.value]
    )
    return {"challenge_id": challenge_id, "options": options_dict}


def _extract_credential_id(credential: dict | str) -> str:
    obj = credential
    if isinstance(credential, str):
        try:
            obj = json.loads(credential)
        except ValueError:
            return ""
    if not isinstance(obj, dict):
        return ""
    val = obj.get("id") or obj.get("rawId") or ""
    return str(val).strip()


def finish_authentication(
    challenge_id: str,
    credential: dict | str,
    *,
    ip: str = "",
) -> tuple[rbac.Principal, dict[str, Any]]:
    chal = _consume_challenge(challenge_id)
    if chal is None or chal.get("kind") != "auth":
        raise HTTPException(400, "چالش ورود منقضی یا نامعتبر است؛ لطفاً دوباره تلاش کنید")

    user_id = int(chal["user_id"])
    cred_id = _extract_credential_id(credential)
    if not cred_id:
        raise HTTPException(400, "دادهٔ کلید عبور نامعتبر است")

    con_chk = rbac.connect()
    if con_chk is None:
        raise HTTPException(401, "احراز هویت ناموفق بود")
    with closing(con_chk):
        user_chk, role_chk = _load_user_role_by_id(con_chk, user_id)
        if user_chk is None or role_chk is None or not user_chk["is_active"]:
            raise HTTPException(403, "حساب کاربری غیرفعال است")
        if _role_policy(role_chk) == "off":
            raise HTTPException(403, "ورود با چهره (Passkey) برای این نقش غیرفعال است")
        pk_row = con_chk.execute(
            "SELECT * FROM user_passkeys WHERE user_id=? AND credential_id=?",
            (user_id, cred_id),
        ).fetchone()
    if pk_row is None:
        raise HTTPException(401, "کلید عبور معتبر نیست")

    stored_sign_count = int(pk_row["sign_count"] or 0)
    try:
        verified = webauthn.verify_authentication_response(
            credential=credential,
            expected_challenge=base64url_to_bytes(chal["challenge"]),
            expected_rp_id=rp_id(),
            expected_origin=expected_origins(),
            credential_public_key=base64url_to_bytes(pk_row["public_key"]),
            credential_current_sign_count=stored_sign_count,
            require_user_verification=True,
        )
    except (WebAuthnException, ValueError, KeyError, TypeError) as exc:
        msg = str(exc).lower()
        if "sign count" in msg or "sign_count" in msg or "counter" in msg:
            rbac.audit(
                user_chk["username"],
                "passkey.clone_suspected",
                "passkey",
                str(pk_row["id"]),
                {
                    "passkey_id": int(pk_row["id"]),
                    "stored_sign_count": stored_sign_count,
                    "label": pk_row["label"] or "",
                },
                ip=ip,
            )
            raise HTTPException(401, "ناهماهنگی امنیتی در شمارندهٔ کلید عبور شناسایی شد") from exc
        rbac.audit(
            user_chk["username"],
            "passkey.login.failed",
            "passkey",
            str(pk_row["id"]),
            {"reason": str(exc)[:200]},
            ip=ip,
        )
        raise HTTPException(401, "تأیید ورود با چهره / کلید عبور ناموفق بود") from exc

    new_sign_count = int(verified.new_sign_count or 0)
    # WebAuthn §7.2: synced passkeys keep 0 -> 0; rollback/replay when either > 0 and new <= stored is rejected
    if (stored_sign_count > 0 or new_sign_count > 0) and new_sign_count <= stored_sign_count:
        rbac.audit(
            user_chk["username"],
            "passkey.clone_suspected",
            "passkey",
            str(pk_row["id"]),
            {
                "passkey_id": int(pk_row["id"]),
                "stored_sign_count": stored_sign_count,
                "new_sign_count": new_sign_count,
                "label": pk_row["label"] or "",
            },
            ip=ip,
        )
        raise HTTPException(401, "ناهماهنگی امنیتی در شمارندهٔ کلید عبور شناسایی شد")

    now = rbac.now_iso()
    with _Tx() as con:
        user, role = _load_user_role_by_id(con, user_id)
        if user is None or role is None or not user["is_active"] or _role_policy(role) == "off":
            raise HTTPException(403, "حساب کاربری غیرفعال یا فاقد مجوز ورود با چهره است")
        con.execute(
            "UPDATE user_passkeys SET sign_count=?, last_used_at=?, backed_up=? WHERE id=?",
            (new_sign_count, now, int(bool(verified.credential_backed_up)), pk_row["id"]),
        )
        con.execute("UPDATE users SET last_login_at=? WHERE id=?", (now, user_id))
        pk_count = rbac._passkey_count_for_user(con, user_id)
        fc_count = rbac._face_count_for_user(con, user_id)
        principal = rbac._principal(user, role, pk_count, fc_count)
        updated_row = con.execute("SELECT * FROM user_passkeys WHERE id=?", (pk_row["id"],)).fetchone()
        return principal, _passkey_dict(updated_row)


# ---------- Passkey revocation & Admin bypass ----------

def revoke_own_passkey(user_id: int, passkey_id: int, actor: str, *, ip: str = "") -> dict[str, Any]:
    with _Tx() as con:
        user, role = _load_user_role_by_id(con, user_id)
        if user is None or role is None:
            raise HTTPException(404, "کاربر یافت نشد")
        row = con.execute(
            "SELECT * FROM user_passkeys WHERE id=? AND user_id=?",
            (passkey_id, user_id),
        ).fetchone()
        if row is None:
            raise HTTPException(404, "کلید عبور یافت نشد")
        total = rbac._passkey_count_for_user(con, user_id)
        if _role_policy(role) == "required" and total <= 1:
            raise HTTPException(
                409,
                "به دلیل الزامی بودن ورود با چهره برای نقش شما، حذف آخرین کلید عبور ممکن نیست؛ لطفاً با مدیر سامانه تماس بگیرید",
            )
        con.execute("DELETE FROM user_passkeys WHERE id=?", (passkey_id,))
        rbac.audit_row(
            con,
            actor,
            "passkey.revoke",
            "passkey",
            str(passkey_id),
            {"passkey_id": passkey_id, "user_id": user_id, "username": user["username"], "label": row["label"] or ""},
            ip,
        )
    return {"ok": True}


def admin_revoke_passkey(passkey_id: int, actor: str, *, ip: str = "") -> dict[str, Any]:
    with _Tx() as con:
        row = con.execute(
            """SELECT p.*, u.username FROM user_passkeys p
               JOIN users u ON u.id = p.user_id WHERE p.id=?""",
            (passkey_id,),
        ).fetchone()
        if row is None:
            raise HTTPException(404, "کلید عبور یافت نشد")
        con.execute("DELETE FROM user_passkeys WHERE id=?", (passkey_id,))
        rbac.audit_row(
            con,
            actor,
            "passkey.revoke",
            "passkey",
            str(passkey_id),
            {
                "passkey_id": passkey_id,
                "user_id": int(row["user_id"]),
                "username": row["username"],
                "label": row["label"] or "",
                "by_admin": True,
            },
            ip,
        )
    return {"ok": True}


def admin_revoke_all_user_passkeys(user_id: int, actor: str, *, ip: str = "") -> dict[str, Any]:
    with _Tx() as con:
        user, _ = _load_user_role_by_id(con, user_id)
        if user is None:
            raise HTTPException(404, "کاربر یافت نشد")
        cur = con.execute("DELETE FROM user_passkeys WHERE user_id=?", (user_id,))
        deleted = int(cur.rowcount or 0)
        rbac.audit_row(
            con,
            actor,
            "passkey.admin_revoke_all",
            "user",
            user["username"],
            {"user_id": int(user_id), "username": user["username"], "deleted": deleted},
            ip,
        )
    return {"deleted": deleted}


def set_passkey_bypass(user_id: int, hours: int, actor: str, *, ip: str = "") -> dict[str, Any]:
    h = int(hours)
    if h < 0 or h > 168:
        raise HTTPException(400, "مدت مجوز موقت باید بین ۰ تا ۱۶۸ ساعت باشد")
    bypass_until = (
        None
        if h == 0
        else (datetime.now() + timedelta(hours=h)).isoformat(timespec="seconds")
    )
    with _Tx() as con:
        user, _ = _load_user_role_by_id(con, user_id)
        if user is None:
            raise HTTPException(404, "کاربر یافت نشد")
        con.execute(
            "UPDATE users SET passkey_bypass_until=?, updated_at=? WHERE id=?",
            (bypass_until, rbac.now_iso(), user_id),
        )
        rbac.audit_row(
            con,
            actor,
            "passkey.bypass",
            "user",
            user["username"],
            {"user_id": user_id, "hours": h, "passkey_bypass_until": bypass_until},
            ip,
        )
    return {"ok": True, "user_id": user_id, "passkey_bypass_until": bypass_until}


# ---------- Emergency Admin OTP, Email OTP & Direct-Approval ----------

def _build_otp_email(display_name: str, username: str, otp: str, minutes: int = 10) -> tuple[str, str, str]:
    who = display_name or username
    subject = f"[نبض فروش کوپا گستر] کد تأیید ورود: {otp}"
    plain_text = (
        f"سلام {who} عزیز،\n\n"
        f"کد یک‌بارمصرف تأیید ورود دو مرحله‌ای شما به سامانه نبض فروش کوپا گستر:\n\n"
        f"    {otp}\n\n"
        f"اعتبار این کد {minutes} دقیقه است و فقط یک بار قابل استفاده می‌باشد.\n"
        f"اگر این درخواست توسط شما ثبت نشده است، لطفاً فوراً به مدیر سامانه اطلاع دهید."
    )
    font = login_alerts.EMAIL_FONT_FAMILY
    html_body = f"""<!doctype html>
<html lang="fa" dir="rtl">
<head><meta charset="utf-8" /><style>body,div,h2,p{{font-family:{font} !important;}}</style></head>
<body style="margin:0;padding:24px;background:#090C0B;font-family:{font};color:#e2e8f0;direction:rtl;">
  <div style="max-width:520px;margin:0 auto;background:#0F1412;border:1px solid rgba(255,255,255,0.1);border-radius:16px;overflow:hidden;font-family:{font};">
    <div style="height:4px;background:#10B981;"></div>
    <div style="padding:24px;font-family:{font};">
      <div style="font-size:12px;color:#94a3b8;margin-bottom:6px;font-family:{font};">سامانه نبض فروش کوپا گستر</div>
      <h2 style="margin:0 0 12px 0;font-size:17px;color:#ffffff;font-family:{font};">کد تأیید ورود دو مرحله‌ای (OTP)</h2>
      <p style="margin:0 0 16px 0;font-size:13px;color:#cbd5e1;line-height:1.8;font-family:{font};">
        سلام <strong>{html.escape(who)}</strong>،<br/>
        برای تکمیل ورود به حساب <span dir="ltr" style="font-family:monospace;">@{html.escape(username)}</span>، کد ۶ رقمی زیر را وارد کنید:
      </p>
      <div style="margin:20px 0;padding:16px;border-radius:12px;background:#064e3b;border:1px solid #10b981;text-align:center;">
        <span dir="ltr" style="font-family:monospace;font-size:28px;font-weight:bold;letter-spacing:6px;color:#ffffff;">{html.escape(otp)}</span>
      </div>
      <p style="margin:0;font-size:12px;color:#94a3b8;line-height:1.7;">
        اعتبار این کد <strong>{minutes} دقیقه</strong> است و حداکثر ۵ بار امکان آزمون دارد.<br/>
        در صورت عدم درخواست از سوی شما، این ایمیل را نادیده گرفته و رمز عبور خود را تغییر دهید.
      </p>
    </div>
  </div>
</body>
</html>"""
    return subject, plain_text, html_body


def send_email_otp(mfa_token: str, *, ip: str = "", device: str = "") -> dict[str, Any]:
    mfa = peek_mfa_challenge(mfa_token)
    user_id = int(mfa["user_id"])

    con_chk = rbac.connect()
    if con_chk is None:
        raise HTTPException(403, "حساب کاربری یافت نشد")
    with closing(con_chk):
        user, role = _load_user_role_by_id(con_chk, user_id)
        if user is None or role is None or not user["is_active"]:
            raise HTTPException(403, "حساب کاربری غیرفعال است")
        email = (user["email"] or "").strip() if "email" in user.keys() else ""
        username = user["username"]
        display_name = user["display_name"] or ""
    if not email:
        raise HTTPException(400, "ایمیل برای حساب شما ثبت نشده است؛ از گزینه درخواست تأیید ادمین استفاده کنید")

    otp = f"{secrets.randbelow(1_000_000):06d}"
    otp_hash = _sha256_hex(otp)
    raw_token = secrets.token_urlsafe(32)
    tok_hash = _sha256_hex(raw_token)
    now = rbac.now_iso()
    expires_at = (datetime.now() + timedelta(seconds=OTP_CODE_TTL_SECONDS)).isoformat(timespec="seconds")

    with _Tx() as con:
        cur = con.execute(
            "INSERT INTO passkey_otp_requests(user_id, username, reason, ip, device, status, "
            "request_token_hash, otp_hash, attempts, approved_by, created_at, approved_at, expires_at) "
            "VALUES (?,?,?,?,?,'otp_issued',?,?,0,'system:email',?,?,?)",
            (user_id, username, "ارسال خودکار OTP به ایمیل", ip, device, tok_hash, otp_hash, now, now, expires_at),
        )
        req_id = cur.lastrowid

    subject, plain_text, html_body = _build_otp_email(display_name, username, otp)
    try:
        login_alerts.send_custom_email([email], subject, plain_text, html_body)
    except Exception as exc:
        with _Tx() as con:
            con.execute("UPDATE passkey_otp_requests SET status='expired' WHERE id=?", (req_id,))
        raise HTTPException(502, f"خطا در ارسال ایمیل کد تأیید: {exc}") from exc

    rbac.audit(
        username,
        "passkey.otp.email_sent",
        "otp_request",
        str(req_id),
        {"otp_request_id": req_id, "user_id": user_id, "masked_email": mask_email(email)},
        ip=ip,
    )
    return {
        "request_token": raw_token,
        "masked_email": mask_email(email),
        "expires_in": OTP_CODE_TTL_SECONDS,
    }


def request_otp(
    username: str,
    reason: str = "",
    *,
    ip: str = "",
    device: str = "",
) -> dict[str, Any]:
    clean_user = (username or "").strip()
    clean_reason = (reason or "").strip()[:300]
    raw_token = secrets.token_urlsafe(32)
    uniform_resp = {
        "ok": True,
        "request_token": raw_token,
        "expires_in": OTP_REQUEST_TTL_SECONDS,
        "message": _UNIFORM_OTP_MESSAGE,
    }
    if not clean_user:
        return {"created": False, "response": uniform_resp}

    now = rbac.now_iso()
    expires_at = (datetime.now() + timedelta(seconds=OTP_REQUEST_TTL_SECONDS)).isoformat(timespec="seconds")
    tok_hash = _sha256_hex(raw_token)

    with _Tx() as con:
        user, role = _load_user_role_by_username(con, clean_user)
        if user is None or role is None or not user["is_active"] or _role_policy(role) == "off":
            return {"created": False, "response": uniform_resp}

        cur = con.execute(
            "INSERT INTO passkey_otp_requests(user_id, username, reason, ip, device, status, "
            "request_token_hash, created_at, expires_at) VALUES (?,?,?,?,?,'pending',?,?,?)",
            (user["id"], user["username"], clean_reason, ip, device, tok_hash, now, expires_at),
        )
        req_id = cur.lastrowid
        cfg = login_alerts.get_config()
        sev, reasons = login_alerts.classify_event(
            "passkey.otp.request",
            user["username"],
            is_admin=bool(role["is_admin"]),
            role_name=role["name"],
            cfg=cfg,
        )
        rbac.audit_row(
            con,
            user["username"],
            "passkey.otp.request",
            "otp_request",
            str(req_id),
            {
                "otp_request_id": req_id,
                "user_id": int(user["id"]),
                "role": role["name"],
                "reason": clean_reason,
                "device": device,
                "severity": sev,
                "reasons": reasons,
            },
            ip,
        )
        return {
            "created": True,
            "request_id": req_id,
            "username": user["username"],
            "role": role["name"],
            "severity": sev,
            "reasons": reasons,
            "ts": now,
            "response": uniform_resp,
        }


def poll_otp(raw_request_token: str) -> tuple[str, rbac.Principal | None, dict[str, Any] | None]:
    clean = (raw_request_token or "").strip()
    if len(clean) < 16:
        return "pending", None, None
    tok_hash = _sha256_hex(clean)
    con = rbac.connect()
    if con is None:
        return "pending", None, None
    with closing(con):
        row = con.execute(
            "SELECT * FROM passkey_otp_requests WHERE request_token_hash=?",
            (tok_hash,),
        ).fetchone()
    if row is None:
        # Indistinguishable from a real pending request (protects against username enumeration)
        return "pending", None, None

    status = str(row["status"] or "pending")
    now = rbac.now_iso()
    if status in ("pending", "otp_issued", "direct_approved") and row["expires_at"] <= now:
        with _Tx() as tx_con:
            tx_con.execute(
                "UPDATE passkey_otp_requests SET status='expired' WHERE id=? AND status IN ('pending','otp_issued','direct_approved')",
                (row["id"],),
            )
        return "expired", None, None

    if status == "direct_approved":
        with _Tx() as tx_con:
            user, role = _load_user_role_by_id(tx_con, row["user_id"])
            if user is None or role is None or not user["is_active"] or _role_policy(role) == "off":
                tx_con.execute(
                    "UPDATE passkey_otp_requests SET status='rejected' WHERE id=? AND status='direct_approved'",
                    (row["id"],),
                )
                return "rejected", None, None
            cur = tx_con.execute(
                "UPDATE passkey_otp_requests SET status='used', used_at=? "
                "WHERE id=? AND status='direct_approved' AND expires_at > ?",
                (now, row["id"], now),
            )
            if cur.rowcount != 1:
                return "expired", None, None
            tx_con.execute("UPDATE users SET last_login_at=? WHERE id=?", (now, row["user_id"]))
            pk_count = rbac._passkey_count_for_user(tx_con, row["user_id"])
            fc_count = rbac._face_count_for_user(tx_con, row["user_id"])
            principal = rbac._principal(user, role, pk_count, fc_count)
            return "approved", principal, {
                "otp_request_id": int(row["id"]),
                "approved_by": row["approved_by"] or "",
            }

    if status == "used":
        return "expired", None, None
    return status, None, None


def verify_otp(raw_request_token: str, otp_code: str) -> tuple[rbac.Principal, dict[str, Any]]:
    clean_tok = (raw_request_token or "").strip()
    clean_otp = (otp_code or "").strip()
    if len(clean_tok) < 16 or not clean_otp:
        raise HTTPException(401, "کد تأیید نامعتبر است")

    tok_hash = _sha256_hex(clean_tok)
    con = rbac.connect()
    if con is None:
        raise HTTPException(401, "کد تأیید نامعتبر است")
    with closing(con):
        row = con.execute(
            "SELECT * FROM passkey_otp_requests WHERE request_token_hash=?",
            (tok_hash,),
        ).fetchone()
    if row is None or row["status"] != "otp_issued" or not row["otp_hash"]:
        raise HTTPException(401, "کد تأیید نامعتبر یا منقضی شده است")

    now = rbac.now_iso()
    if row["expires_at"] <= now or int(row["attempts"] or 0) >= OTP_MAX_ATTEMPTS:
        with _Tx() as tx_con:
            tx_con.execute(
                "UPDATE passkey_otp_requests SET status='expired' WHERE id=? AND status='otp_issued'",
                (row["id"],),
            )
        raise HTTPException(401, "کد تأیید منقضی شده یا سقف تلاش‌ها پر شده است")

    candidate_hash = _sha256_hex(clean_otp)
    if not hmac.compare_digest(candidate_hash, str(row["otp_hash"])):
        with _Tx() as tx_con:
            tx_con.execute(
                "UPDATE passkey_otp_requests "
                "SET attempts = attempts + 1, "
                "    status = CASE WHEN attempts + 1 >= ? THEN 'expired' ELSE status END "
                "WHERE id=? AND status='otp_issued'",
                (OTP_MAX_ATTEMPTS, row["id"]),
            )
        raise HTTPException(401, "کد تأیید نادرست است")

    with _Tx() as tx_con:
        user, role = _load_user_role_by_id(tx_con, row["user_id"])
        if user is None or role is None or not user["is_active"] or _role_policy(role) == "off":
            raise HTTPException(403, "حساب کاربری غیرفعال یا فاقد مجوز ورود است")
        cur = tx_con.execute(
            "UPDATE passkey_otp_requests SET status='used', used_at=? "
            "WHERE id=? AND status='otp_issued' AND expires_at > ?",
            (now, row["id"], now),
        )
        if cur.rowcount != 1:
            raise HTTPException(401, "کد تأیید قبلاً استفاده شده یا منقضی شده است")
        tx_con.execute("UPDATE users SET last_login_at=? WHERE id=?", (now, row["user_id"]))
        pk_count = rbac._passkey_count_for_user(tx_con, row["user_id"])
        fc_count = rbac._face_count_for_user(tx_con, row["user_id"])
        principal = rbac._principal(user, role, pk_count, fc_count)
        return principal, {
            "otp_request_id": int(row["id"]),
            "approved_by": row["approved_by"] or "",
        }


def list_otp_requests(limit: int = 50) -> list[dict[str, Any]]:
    now = rbac.now_iso()
    con = rbac.connect()
    if con is None:
        return []
    try:
        with _Tx() as tx_con:
            tx_con.execute(
                "UPDATE passkey_otp_requests SET status='expired' "
                "WHERE status IN ('pending', 'otp_issued', 'direct_approved') AND expires_at <= ?",
                (now,),
            )
    except Exception:
        pass
    with closing(con):
        rows = con.execute(
            """SELECT q.id, q.user_id, q.username, q.reason, q.ip, q.device, q.status,
                      q.attempts, q.approved_by, q.created_at, q.approved_at, q.expires_at, q.used_at,
                      u.display_name, r.name AS role_name
               FROM passkey_otp_requests q
               JOIN users u ON u.id = q.user_id
               JOIN roles r ON r.id = u.role_id
               ORDER BY q.id DESC LIMIT ?""",
            (max(1, min(int(limit), 200)),),
        ).fetchall()
    return [
        {
            "id": int(r["id"]),
            "user_id": int(r["user_id"]),
            "username": r["username"],
            "display_name": r["display_name"] or "",
            "role_name": r["role_name"],
            "reason": r["reason"] or "",
            "ip": r["ip"] or "",
            "device": r["device"] or "",
            "status": r["status"],
            "attempts": int(r["attempts"] or 0),
            "approved_by": r["approved_by"],
            "created_at": r["created_at"],
            "approved_at": r["approved_at"],
            "expires_at": r["expires_at"],
            "used_at": r["used_at"],
        }
        for r in rows
    ]


def approve_otp(request_id: int, actor: str, *, ip: str = "") -> dict[str, Any]:
    otp = f"{secrets.randbelow(1_000_000):06d}"
    otp_hash = _sha256_hex(otp)
    now = rbac.now_iso()
    expires_at = (datetime.now() + timedelta(seconds=OTP_CODE_TTL_SECONDS)).isoformat(timespec="seconds")

    target_email = ""
    target_username = ""
    target_display_name = ""
    with _Tx() as con:
        row = con.execute(
            """SELECT q.id, q.user_id, q.username, u.email, u.display_name
               FROM passkey_otp_requests q
               JOIN users u ON u.id = q.user_id
               WHERE q.id=?""",
            (request_id,),
        ).fetchone()
        if row is None:
            raise HTTPException(404, "درخواست یافت نشد")
        target_username = row["username"]
        target_display_name = (row["display_name"] or "") if "display_name" in row.keys() else ""
        target_email = (row["email"] or "").strip() if "email" in row.keys() else ""
        cur = con.execute(
            "UPDATE passkey_otp_requests SET otp_hash=?, status='otp_issued', approved_by=?, approved_at=?, expires_at=? "
            "WHERE id=? AND status='pending' AND expires_at > ?",
            (otp_hash, actor, now, expires_at, request_id, now),
        )
        if cur.rowcount != 1:
            raise HTTPException(409, "این درخواست دیگر در وضعیت انتظار نیست یا منقضی شده است")
        rbac.audit_row(
            con,
            actor,
            "passkey.otp.approve_otp",
            "otp_request",
            str(request_id),
            {"otp_request_id": request_id, "user_id": int(row["user_id"]), "username": target_username},
            ip,
        )

    email_sent = False
    email_to = ""
    email_error: str | None = None
    if target_email:
        email_to = target_email
        subject, plain_text, html_body = _build_otp_email(target_display_name, target_username, otp)
        try:
            login_alerts.send_custom_email([target_email], subject, plain_text, html_body)
            email_sent = True
        except Exception as exc:
            email_error = str(exc)[:300]

    return {
        "ok": True,
        "otp": otp,
        "expires_at": expires_at,
        "expires_in_seconds": OTP_CODE_TTL_SECONDS,
        "email_sent": email_sent,
        "email_to": email_to,
        "email_error": email_error,
    }


def approve_direct(request_id: int, actor: str, *, ip: str = "") -> dict[str, Any]:
    now = rbac.now_iso()
    expires_at = (datetime.now() + timedelta(seconds=DIRECT_APPROVE_TTL_SECONDS)).isoformat(timespec="seconds")

    with _Tx() as con:
        row = con.execute("SELECT id, user_id, username FROM passkey_otp_requests WHERE id=?", (request_id,)).fetchone()
        if row is None:
            raise HTTPException(404, "درخواست یافت نشد")
        cur = con.execute(
            "UPDATE passkey_otp_requests SET status='direct_approved', approved_by=?, approved_at=?, expires_at=? "
            "WHERE id=? AND status='pending' AND expires_at > ?",
            (actor, now, expires_at, request_id, now),
        )
        if cur.rowcount != 1:
            raise HTTPException(409, "این درخواست دیگر در وضعیت انتظار نیست یا منقضی شده است")
        rbac.audit_row(
            con,
            actor,
            "passkey.otp.approve_direct",
            "otp_request",
            str(request_id),
            {"otp_request_id": request_id, "user_id": int(row["user_id"]), "username": row["username"]},
            ip,
        )
    return {
        "ok": True,
        "status": "direct_approved",
        "expires_at": expires_at,
        "expires_in_seconds": DIRECT_APPROVE_TTL_SECONDS,
    }


def reject_otp(request_id: int, actor: str, *, ip: str = "") -> dict[str, Any]:
    now = rbac.now_iso()
    with _Tx() as con:
        row = con.execute("SELECT id, user_id, username FROM passkey_otp_requests WHERE id=?", (request_id,)).fetchone()
        if row is None:
            raise HTTPException(404, "درخواست یافت نشد")
        cur = con.execute(
            "UPDATE passkey_otp_requests SET status='rejected', approved_by=?, approved_at=? "
            "WHERE id=? AND status='pending' AND expires_at > ?",
            (actor, now, request_id, now),
        )
        if cur.rowcount != 1:
            raise HTTPException(409, "این درخواست دیگر در وضعیت انتظار نیست یا منقضی شده است")
        rbac.audit_row(
            con,
            actor,
            "passkey.otp.reject",
            "otp_request",
            str(request_id),
            {"otp_request_id": request_id, "user_id": int(row["user_id"]), "username": row["username"]},
            ip,
        )
    return {"ok": True, "status": "rejected"}
