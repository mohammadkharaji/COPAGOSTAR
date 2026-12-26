"""Real camera-based Face Recognition (OpenCV YuNet + SFace), geometric Liveness Detection, and PC-to-Phone QR Face Auth."""
from __future__ import annotations

import base64
import hashlib
import os
import secrets
import threading
from contextlib import closing
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

from fastapi import HTTPException

from . import passkey, rbac

DEFAULT_MODELS_DIR = Path(__file__).resolve().parents[2] / "data" / "models"
YUNET_FILENAME = "face_detection_yunet_2023mar.onnx"
SFACE_FILENAME = "face_recognition_sface_2021dec.onnx"

MAX_IMAGE_BYTES = 2 * 1024 * 1024
MAX_IMAGE_DIM = 800
PROBE_MAX_DIM = 360
MIN_FACE_WIDTH_RATIO = 0.10
STATIC_PHOTO_CORR_THRESHOLD = 0.996
SAME_PERSON_FRAME_THRESHOLD = 0.35
YAW_MIN_FRONTAL = 0.15
YAW_MAX_FRONTAL = 0.85
YAW_DELTA_MIN = 0.06
FACE_MATCH_THRESHOLD = float(os.environ.get("SR_FACE_THRESHOLD", "0.40"))

SESSION_DEFAULT_TTL = 300
SESSION_MAX_TTL = 600
SESSION_MAX_ATTEMPTS = 5

LIVENESS_ACTIONS: dict[str, str] = {
    "turn_left": "سر خود را کمی به سمت چپ بچرخانید",
    "turn_right": "سر خود را کمی به سمت راست بچرخانید",
}

_MODEL_LOCK = threading.Lock()
_DETECTOR: Any = None
_RECOGNIZER: Any = None
_LOADED_DIR: str = ""


def models_dir() -> Path:
    raw = os.environ.get("SR_FACE_MODELS_DIR", "").strip()
    return Path(raw) if raw else DEFAULT_MODELS_DIR


def _model_paths() -> tuple[Path, Path]:
    base = models_dir()
    return base / YUNET_FILENAME, base / SFACE_FILENAME


def models_ready() -> bool:
    yunet_path, sface_path = _model_paths()
    return yunet_path.is_file() and sface_path.is_file()


def _load_detector():
    global _DETECTOR, _LOADED_DIR
    yunet_path, _ = _model_paths()
    if not yunet_path.is_file():
        raise HTTPException(
            503,
            "فایل مدل تشخیص چهره (YuNet) روی سرور آماده نیست؛ لطفاً به مدیر سامانه اطلاع دهید",
        )
    try:
        import cv2
    except ImportError as exc:
        raise HTTPException(
            503,
            "کتابخانه پردازش تصویر (OpenCV) روی سرور نصب نیست",
        ) from exc

    cur_dir = str(yunet_path.parent)
    if _DETECTOR is None or _LOADED_DIR != cur_dir:
        _DETECTOR = cv2.FaceDetectorYN.create(
            str(yunet_path),
            "",
            (320, 320),
            score_threshold=0.72,
            nms_threshold=0.3,
            top_k=5000,
        )
        _LOADED_DIR = cur_dir
    return cv2, _DETECTOR


def _load_models():
    global _DETECTOR, _RECOGNIZER, _LOADED_DIR
    yunet_path, sface_path = _model_paths()
    if not (yunet_path.is_file() and sface_path.is_file()):
        raise HTTPException(
            503,
            "فایل‌های مدل تشخیص چهره (YuNet / SFace) روی سرور آماده نیستند؛ لطفاً به مدیر سامانه اطلاع دهید",
        )
    try:
        import cv2
    except ImportError as exc:
        raise HTTPException(
            503,
            "کتابخانه پردازش تصویر (OpenCV) روی سرور نصب نیست",
        ) from exc

    cur_dir = str(yunet_path.parent)
    if _DETECTOR is None or _RECOGNIZER is None or _LOADED_DIR != cur_dir:
        _DETECTOR = cv2.FaceDetectorYN.create(
            str(yunet_path),
            "",
            (320, 320),
            score_threshold=0.72,
            nms_threshold=0.3,
            top_k=5000,
        )
        _RECOGNIZER = cv2.FaceRecognizerSF.create(str(sface_path), "")
        _LOADED_DIR = cur_dir
    return cv2, _DETECTOR, _RECOGNIZER


def _sha256_hex(raw: str) -> str:
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _role_policy(role_row) -> str:
    if role_row is None:
        return "off"
    return "required"


def _load_user_role_by_id(con, user_id: int):
    user = con.execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone()
    if user is None:
        return None, None
    role = con.execute("SELECT * FROM roles WHERE id=?", (user["role_id"],)).fetchone()
    return user, role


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


# ---------- Image decoding, detection, liveness & embeddings ----------

def decode_b64_image(b64_str: str) -> bytes:
    raw = (b64_str or "").strip()
    if not raw:
        raise HTTPException(400, "تصویر ارسالی خالی است")
    if raw.startswith("data:") and "," in raw:
        raw = raw.split(",", 1)[1].strip()
    # Base64 expands 3 bytes to 4 chars; guard before decoding
    if len(raw) > (MAX_IMAGE_BYTES * 4 // 3) + 64:
        raise HTTPException(400, "حجم تصویر بیش از حد مجاز (۲ مگابایت) است")
    try:
        data = base64.b64decode(raw, validate=True)
    except Exception as exc:
        raise HTTPException(400, "فرمت تصویر ارسالی نامعتبر است") from exc
    if not data:
        raise HTTPException(400, "تصویر ارسالی خالی است")
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(400, "حجم تصویر بیش از حد مجاز (۲ مگابایت) است")
    return data


_EMB_ENC_PREFIX = "enc:v1:"


def _embedding_fernet():
    """Return a Fernet instance when SR_FACE_ENC_KEY is configured, else None."""
    key = (os.environ.get("SR_FACE_ENC_KEY") or "").strip()
    if not key:
        return None
    from cryptography.fernet import Fernet

    return Fernet(key.encode("ascii"))


def encode_embedding(vec) -> str:
    import numpy as np

    arr = np.asarray(vec, dtype=np.float32).reshape(-1)
    norm = float(np.linalg.norm(arr))
    if norm > 1e-8:
        arr = arr / norm
    raw_bytes = arr.astype(np.float32).tobytes()
    fernet = _embedding_fernet()
    if fernet is not None:
        return _EMB_ENC_PREFIX + fernet.encrypt(raw_bytes).decode("ascii")
    return base64.b64encode(raw_bytes).decode("ascii")


def decode_embedding(b64_str: str):
    import numpy as np

    if b64_str.startswith(_EMB_ENC_PREFIX):
        fernet = _embedding_fernet()
        if fernet is None:
            raise HTTPException(500, "کلید رمزگشایی داده‌های چهره (SR_FACE_ENC_KEY) تنظیم نشده است")
        from cryptography.fernet import InvalidToken

        token = b64_str[len(_EMB_ENC_PREFIX):].encode("ascii")
        try:
            raw = fernet.decrypt(token)
        except InvalidToken as exc:
            raise HTTPException(500, "رمزگشایی الگوی چهره با کلید فعلی ناموفق بود") from exc
    else:
        raw = base64.b64decode(b64_str)
    arr = np.frombuffer(raw, dtype=np.float32).copy()
    norm = float(np.linalg.norm(arr))
    if norm > 1e-8:
        arr = arr / norm
    return arr


def probe_frame(
    image_bytes: bytes,
    *,
    step: int = 1,
    base_yaw: float | None = None,
) -> dict[str, Any]:
    """Fast CPU-only YuNet framing/pose probe (~10-15ms) for automatic live capture. Skips SFace."""
    try:
        import numpy as np
    except ImportError as exc:
        raise HTTPException(503, "کتابخانه محاسبات عددی (NumPy) روی سرور نصب نیست") from exc

    with _MODEL_LOCK:
        cv2, detector = _load_detector()
        buf = np.frombuffer(image_bytes, dtype=np.uint8)
        img = cv2.imdecode(buf, cv2.IMREAD_COLOR)
        if img is None or img.size == 0:
            return {
                "ok": False,
                "face_count": 0,
                "yaw": None,
                "hint": "چهره‌ای در کادر نیست — مستقیم به دوربین نگاه کنید",
            }

        h, w = img.shape[:2]
        if max(h, w) > PROBE_MAX_DIM:
            scale = PROBE_MAX_DIM / float(max(h, w))
            w = max(1, int(round(w * scale)))
            h = max(1, int(round(h * scale)))
            img = cv2.resize(img, (w, h), interpolation=cv2.INTER_AREA)

        detector.setInputSize((w, h))
        _, faces = detector.detect(img)
        face_count = 0 if faces is None else int(len(faces))
        if face_count == 0:
            return {
                "ok": False,
                "face_count": 0,
                "yaw": None,
                "hint": "چهره‌ای در کادر نیست — مستقیم به دوربین نگاه کنید",
            }
        if face_count > 1:
            return {
                "ok": False,
                "face_count": face_count,
                "yaw": None,
                "hint": "بیش از یک چهره در کادر است — فقط خودتان باشید",
            }

        face = faces[0]
        fx, fy, fw, fh = float(face[0]), float(face[1]), float(face[2]), float(face[3])
        right_eye_x = float(face[4])
        left_eye_x = float(face[6])
        nose_x = float(face[8])
        yaw = round(float((nose_x - right_eye_x) / max(abs(left_eye_x - right_eye_x), 1.0)), 4)

        if fw / float(w) < 0.14:
            return {
                "ok": False,
                "face_count": 1,
                "yaw": yaw,
                "hint": "کمی به دوربین نزدیک‌تر شوید",
            }

        cx = (fx + fw * 0.5) / float(w)
        cy = (fy + fh * 0.5) / float(h)
        if cx < 0.22 or cx > 0.78 or cy < 0.15 or cy > 0.85:
            return {
                "ok": False,
                "face_count": 1,
                "yaw": yaw,
                "hint": "چهره را در مرکز کادر بیضی قرار دهید",
            }

        if step == 1:
            if yaw < 0.26 or yaw > 0.74:
                return {
                    "ok": False,
                    "face_count": 1,
                    "yaw": yaw,
                    "hint": "مستقیم و صاف به دوربین نگاه کنید",
                }
            return {
                "ok": True,
                "face_count": 1,
                "yaw": yaw,
                "hint": "عالی! ثابت بمانید — در حال ثبت خودکار...",
            }

        # step == 2
        if base_yaw is not None and abs(yaw - float(base_yaw)) < 0.075:
            return {
                "ok": False,
                "face_count": 1,
                "yaw": yaw,
                "hint": "سر خود را کمی به راست یا چپ بچرخانید",
            }
        return {
            "ok": True,
            "face_count": 1,
            "yaw": yaw,
            "hint": "تأیید شد! در حال ثبت تصویر دوم...",
        }


def validate_active_face_session(qr_token: str) -> bool:
    """Return True iff qr_token matches a live, non-expired pending face_sessions row."""
    tok = (qr_token or "").strip()
    if len(tok) < 8:
        return False
    con = rbac.connect()
    if con is None:
        return False
    now = rbac.now_iso()
    with closing(con):
        row = con.execute(
            """SELECT s.status, s.expires_at, s.attempts, u.is_active
               FROM face_sessions s
               JOIN users u ON u.id = s.user_id
               WHERE s.token_hash=?""",
            (_sha256_hex(tok),),
        ).fetchone()
    if row is None:
        return False
    return (
        row["status"] == "pending"
        and bool(row["is_active"])
        and row["expires_at"] > now
        and int(row["attempts"] or 0) < SESSION_MAX_ATTEMPTS
    )


def analyze_frame(image_bytes: bytes) -> dict[str, Any]:
    try:
        import numpy as np
    except ImportError as exc:
        raise HTTPException(503, "کتابخانه محاسبات عددی (NumPy) روی سرور نصب نیست") from exc

    with _MODEL_LOCK:
        cv2, detector, recognizer = _load_models()
        buf = np.frombuffer(image_bytes, dtype=np.uint8)
        img = cv2.imdecode(buf, cv2.IMREAD_COLOR)
        if img is None or img.size == 0:
            raise HTTPException(400, "تصویر قابل خواندن نیست؛ لطفاً دوباره تلاش کنید")

        h, w = img.shape[:2]
        if max(h, w) > MAX_IMAGE_DIM:
            scale = MAX_IMAGE_DIM / float(max(h, w))
            w = max(1, int(round(w * scale)))
            h = max(1, int(round(h * scale)))
            img = cv2.resize(img, (w, h), interpolation=cv2.INTER_AREA)

        detector.setInputSize((w, h))
        _, faces = detector.detect(img)
        if faces is None or len(faces) == 0:
            raise HTTPException(
                400,
                "چهره‌ای در کادر تشخیص داده نشد؛ لطفاً در نور مناسب مستقیم به دوربین نگاه کنید",
            )
        if len(faces) > 1:
            raise HTTPException(
                400,
                "بیش از یک چهره در کادر دیده می‌شود؛ فقط چهره خودتان در کادر باشد",
            )

        face = faces[0]
        bw = float(face[2])
        if bw < MIN_FACE_WIDTH_RATIO * float(w):
            raise HTTPException(
                400,
                "چهره بیش از حد از دوربین دور است؛ لطفاً کمی نزدیک‌تر شوید",
            )

        right_eye = (float(face[4]), float(face[5]))
        left_eye = (float(face[6]), float(face[7]))
        nose = (float(face[8]), float(face[9]))
        right_mouth = (float(face[10]), float(face[11]))
        left_mouth = (float(face[12]), float(face[13]))
        yaw_ratio = (nose[0] - right_eye[0]) / max(abs(left_eye[0] - right_eye[0]), 1.0)

        aligned = recognizer.alignCrop(img, face)
        feat = recognizer.feature(aligned)
        emb = np.asarray(feat, dtype=np.float32).reshape(-1)
        emb_norm = float(np.linalg.norm(emb))
        if emb_norm <= 1e-8:
            raise HTTPException(400, "استخراج ویژگی‌های چهره ناموفق بود؛ لطفاً دوباره تلاش کنید")
        emb = emb / emb_norm

        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        gray32 = cv2.resize(gray, (32, 32), interpolation=cv2.INTER_AREA).astype(np.float32).reshape(-1)
        gray32 = gray32 - float(gray32.mean())
        g_norm = float(np.linalg.norm(gray32))
        if g_norm > 1e-6:
            gray32 = gray32 / g_norm
        else:
            gray32 = np.zeros_like(gray32)

        return {
            "embedding": emb,
            "gray_vec": gray32,
            "gray_valid": g_norm > 1e-6,
            "yaw_ratio": float(yaw_ratio),
            "score": float(face[14]) if len(face) > 14 else 1.0,
            "landmarks": {
                "right_eye": right_eye,
                "left_eye": left_eye,
                "nose": nose,
                "right_mouth": right_mouth,
                "left_mouth": left_mouth,
            },
        }


def verify_liveness_and_extract(frame1_bytes: bytes, frame2_bytes: bytes, action: str):
    import numpy as np

    r1 = analyze_frame(frame1_bytes)
    r2 = analyze_frame(frame2_bytes)

    if not r1["gray_valid"] or not r2["gray_valid"]:
        raise HTTPException(400, "کیفیت تصویر کافی نیست؛ لطفاً در نور مناسب تلاش کنید")

    pixel_corr = float(np.dot(r1["gray_vec"], r2["gray_vec"]))
    if pixel_corr >= STATIC_PHOTO_CORR_THRESHOLD:
        raise HTTPException(
            400,
            "تصویر ثابت تشخیص داده شد؛ لطفاً هنگام تأیید زنده‌بودن، سر خود را کمی حرکت دهید",
        )

    same_sim = float(np.dot(r1["embedding"], r2["embedding"]))
    if same_sim < SAME_PERSON_FRAME_THRESHOLD:
        raise HTTPException(
            400,
            "تطابق چهره در دو تصویر کافی نبود؛ لطفاً در نور مناسب دوباره تلاش کنید",
        )

    yaw1 = float(r1["yaw_ratio"])
    yaw2 = float(r2["yaw_ratio"])
    if not (YAW_MIN_FRONTAL <= yaw1 <= YAW_MAX_FRONTAL):
        raise HTTPException(
            400,
            "در مرحله اول لطفاً مستقیم به دوربین نگاه کنید",
        )
    if abs(yaw2 - yaw1) < YAW_DELTA_MIN:
        raise HTTPException(
            400,
            "حرکت سر تشخیص داده نشد؛ لطفاً مطابق راهنما سر خود را کمی بچرخانید",
        )

    avg = (r1["embedding"] + r2["embedding"]).astype(np.float32) * 0.5
    norm = float(np.linalg.norm(avg))
    if norm <= 1e-8:
        raise HTTPException(400, "خطا در پردازش چهره؛ لطفاً دوباره تلاش کنید")
    return (avg / norm).astype(np.float32)


def _match_embedding(con, user_id: int, probe_emb) -> tuple[bool, int | None, float]:
    import numpy as np

    rows = con.execute(
        "SELECT id, embedding_b64 FROM user_faces WHERE user_id=?",
        (user_id,),
    ).fetchall()
    if not rows:
        raise HTTPException(400, "چهره‌ای برای این حساب ثبت نشده است")
    best_id: int | None = None
    best_sim = -1.0
    for r in rows:
        stored = decode_embedding(r["embedding_b64"])
        if stored.shape != probe_emb.shape:
            continue
        sim = float(np.dot(probe_emb, stored))
        if sim > best_sim:
            best_sim = sim
            best_id = int(r["id"])
    return best_sim >= FACE_MATCH_THRESHOLD, best_id, best_sim


# ---------- DB & Session Operations ----------

def _face_dict(row) -> dict[str, Any]:
    return {
        "id": int(row["id"]),
        "user_id": int(row["user_id"]),
        "label": row["label"] or "",
        "created_at": row["created_at"],
        "last_used_at": row["last_used_at"],
    }


def list_user_faces(user_id: int) -> dict[str, Any]:
    con = rbac.connect()
    if con is None:
        raise HTTPException(404, "کاربر یافت نشد")
    with closing(con):
        user, role = _load_user_role_by_id(con, user_id)
        if user is None or role is None:
            raise HTTPException(404, "کاربر یافت نشد")
        rows = con.execute(
            "SELECT id, user_id, label, created_at, last_used_at FROM user_faces WHERE user_id=? ORDER BY id DESC",
            (user_id,),
        ).fetchall()
        return {
            "user_id": int(user["id"]),
            "username": user["username"],
            "display_name": user["display_name"] or "",
            "policy": _role_policy(role),
            "models_ready": models_ready(),
            "faces": [_face_dict(r) for r in rows],
        }


def enroll_face_direct(
    user_id: int,
    frame1_b64: str,
    frame2_b64: str,
    label: str = "",
    ip: str = "",
    action: str = "turn_right",
) -> dict[str, Any]:
    # Pre-check user eligibility before heavy CV work
    con = rbac.connect()
    if con is None:
        raise HTTPException(404, "کاربر یافت نشد")
    with closing(con):
        user, role = _load_user_role_by_id(con, user_id)
        if user is None or role is None:
            raise HTTPException(404, "کاربر یافت نشد")
        if not user["is_active"]:
            raise HTTPException(403, "حساب کاربری غیرفعال است")
        if _role_policy(role) == "off":
            raise HTTPException(403, "احراز هویت چهره برای این نقش غیرفعال است")

    f1 = decode_b64_image(frame1_b64)
    f2 = decode_b64_image(frame2_b64)
    emb = verify_liveness_and_extract(f1, f2, action)
    emb_b64 = encode_embedding(emb)
    clean_label = (label or "").strip()[:80] or "چهره ثبت‌شده"
    now = rbac.now_iso()

    with _Tx() as tx_con:
        user, role = _load_user_role_by_id(tx_con, user_id)
        if user is None or role is None:
            raise HTTPException(404, "کاربر یافت نشد")
        if not user["is_active"]:
            raise HTTPException(403, "حساب کاربری غیرفعال است")
        if _role_policy(role) == "off":
            raise HTTPException(403, "احراز هویت چهره برای این نقش غیرفعال است")
        cur = tx_con.execute(
            "INSERT INTO user_faces(user_id, embedding_b64, label, created_at) VALUES (?,?,?,?)",
            (user_id, emb_b64, clean_label, now),
        )
        face_id = int(cur.lastrowid)
        row = tx_con.execute(
            "SELECT id, user_id, label, created_at, last_used_at FROM user_faces WHERE id=?",
            (face_id,),
        ).fetchone()
        rbac.audit_row(
            tx_con,
            user["username"],
            "face.enroll",
            "user",
            user["username"],
            {"face_id": face_id, "label": clean_label, "mode": "direct"},
            ip,
        )
        return {"ok": True, "face": _face_dict(row)}


def create_face_session(
    kind: str,
    user_id: int,
    mfa_token: str = "",
    ip: str = "",
    device: str = "",
    origin: str = "",
    ttl_seconds: int = SESSION_DEFAULT_TTL,
) -> dict[str, Any]:
    if kind not in ("enroll", "login"):
        raise HTTPException(400, "نوع نشست نامعتبر است")
    ttl = max(60, min(int(ttl_seconds), SESSION_MAX_TTL))
    qr_token = secrets.token_urlsafe(32)
    poll_token = secrets.token_urlsafe(32)
    token_hash = _sha256_hex(qr_token)
    poll_token_hash = _sha256_hex(poll_token)
    action = secrets.choice(list(LIVENESS_ACTIONS.keys()))
    now = rbac.now_iso()
    expires_at = (datetime.now() + timedelta(seconds=ttl)).isoformat(timespec="seconds")
    resolved_origin = (origin or "").strip().rstrip("/") or passkey.primary_origin()

    with _Tx() as con:
        user, role = _load_user_role_by_id(con, user_id)
        if user is None or role is None:
            raise HTTPException(404, "کاربر یافت نشد")
        if not user["is_active"]:
            raise HTTPException(403, "حساب کاربری غیرفعال است")
        if _role_policy(role) == "off":
            raise HTTPException(403, "احراز هویت چهره برای این نقش غیرفعال است")
        if kind == "login" and rbac._face_count_for_user(con, user_id) == 0:
            raise HTTPException(400, "چهره‌ای برای این حساب ثبت نشده است")

        cur = con.execute(
            "INSERT INTO face_sessions(kind, user_id, token_hash, poll_token_hash, liveness_action, status, "
            "mfa_token, attempts, ip, device, created_at, expires_at) VALUES (?,?,?,?,?,'pending',?,0,?,?,?,?)",
            (kind, user_id, token_hash, poll_token_hash, action, mfa_token or "", ip, device, now, expires_at),
        )
        session_id = int(cur.lastrowid)
        rbac.audit_row(
            con,
            user["username"],
            f"face.session.{kind}",
            "user",
            user["username"],
            {"session_id": session_id, "liveness_action": action},
            ip,
        )

    return {
        "session_id": session_id,
        "kind": kind,
        "qr_token": qr_token,
        "qr_url": f"{resolved_origin}/?face_auth={qr_token}",
        "poll_token": poll_token,
        "liveness_action": action,
        "liveness_prompt_fa": LIVENESS_ACTIONS[action],
        "expires_in": ttl,
        "expires_at": expires_at,
    }


def get_face_session_status(qr_token: str) -> dict[str, Any]:
    tok = (qr_token or "").strip()
    if not tok:
        raise HTTPException(400, "توکن نشست نامعتبر است")
    con = rbac.connect()
    if con is None:
        raise HTTPException(404, "نشست احراز هویت چهره یافت نشد")
    with closing(con):
        row = con.execute(
            """SELECT s.*, u.username, u.display_name, u.is_active
               FROM face_sessions s
               JOIN users u ON u.id = s.user_id
               WHERE s.token_hash=?""",
            (_sha256_hex(tok),),
        ).fetchone()
    if row is None:
        raise HTTPException(404, "نشست احراز هویت چهره یافت نشد یا منقضی شده است")

    now_dt = datetime.now()
    try:
        exp_dt = datetime.fromisoformat(row["expires_at"])
        remaining = max(0, int((exp_dt - now_dt).total_seconds()))
    except ValueError:
        remaining = 0

    status = row["status"]
    if status == "pending" and (remaining <= 0 or not row["is_active"] or int(row["attempts"] or 0) >= SESSION_MAX_ATTEMPTS):
        status = "expired"
    action = row["liveness_action"]
    return {
        "kind": row["kind"],
        "display_name": row["display_name"] or "",
        "username": row["username"],
        "liveness_action": action,
        "liveness_prompt_fa": LIVENESS_ACTIONS.get(action, LIVENESS_ACTIONS["turn_right"]),
        "status": status,
        "expires_in": remaining,
        "models_ready": models_ready(),
    }


def submit_face_session(
    qr_token: str,
    frame1_b64: str,
    frame2_b64: str,
    label: str = "",
    ip: str = "",
) -> dict[str, Any]:
    tok = (qr_token or "").strip()
    if not tok:
        raise HTTPException(400, "توکن نشست نامعتبر است")
    tok_hash = _sha256_hex(tok)

    # Read session metadata before CV work
    con = rbac.connect()
    if con is None:
        raise HTTPException(404, "نشست احراز هویت چهره یافت نشد")
    with closing(con):
        sess = con.execute("SELECT * FROM face_sessions WHERE token_hash=?", (tok_hash,)).fetchone()
        if sess is None:
            raise HTTPException(404, "نشست احراز هویت چهره یافت نشد یا منقضی شده است")
        user, role = _load_user_role_by_id(con, int(sess["user_id"]))

    if user is None or role is None:
        raise HTTPException(404, "کاربر یافت نشد")
    if not user["is_active"]:
        raise HTTPException(403, "حساب کاربری غیرفعال است")
    if _role_policy(role) == "off":
        raise HTTPException(403, "احراز هویت چهره برای این نقش غیرفعال است")
    if sess["status"] != "pending":
        raise HTTPException(400, "این نشست قبلاً استفاده یا منقضی شده است")
    if sess["expires_at"] <= rbac.now_iso():
        raise HTTPException(400, "مهلت این نشست به پایان رسیده است؛ لطفاً کد جدید تولید کنید")
    if int(sess["attempts"] or 0) >= SESSION_MAX_ATTEMPTS:
        raise HTTPException(400, "تعداد تلاش‌های مجاز این نشست به پایان رسیده است")

    f1 = decode_b64_image(frame1_b64)
    f2 = decode_b64_image(frame2_b64)
    emb = verify_liveness_and_extract(f1, f2, sess["liveness_action"])
    now = rbac.now_iso()

    if sess["kind"] == "enroll":
        emb_b64 = encode_embedding(emb)
        clean_label = (label or "").strip()[:80] or "چهره ثبت‌شده با گوشی"
        with _Tx() as tx_con:
            cur_s = tx_con.execute("SELECT * FROM face_sessions WHERE id=?", (sess["id"],)).fetchone()
            if cur_s is None or cur_s["status"] != "pending" or cur_s["expires_at"] <= now:
                raise HTTPException(400, "این نشست دیگر معتبر نیست")
            upd = tx_con.execute(
                "UPDATE face_sessions SET status='verified', verified_at=? WHERE id=? AND status='pending'",
                (now, sess["id"]),
            )
            if upd.rowcount != 1:
                raise HTTPException(400, "این نشست قبلاً تکمیل شده است")
            cur = tx_con.execute(
                "INSERT INTO user_faces(user_id, embedding_b64, label, created_at) VALUES (?,?,?,?)",
                (int(sess["user_id"]), emb_b64, clean_label, now),
            )
            face_id = int(cur.lastrowid)
            row = tx_con.execute(
                "SELECT id, user_id, label, created_at, last_used_at FROM user_faces WHERE id=?",
                (face_id,),
            ).fetchone()
            rbac.audit_row(
                tx_con,
                user["username"],
                "face.enroll",
                "user",
                user["username"],
                {"face_id": face_id, "label": clean_label, "mode": "qr", "session_id": int(sess["id"])},
                ip,
            )
            return {"ok": True, "kind": "enroll", "status": "verified", "face": _face_dict(row)}

    # kind == "login"
    with _Tx() as tx_con:
        cur_s = tx_con.execute("SELECT * FROM face_sessions WHERE id=?", (sess["id"],)).fetchone()
        if cur_s is None or cur_s["status"] != "pending" or cur_s["expires_at"] <= now:
            raise HTTPException(400, "این نشست دیگر معتبر نیست")
        if int(cur_s["attempts"] or 0) >= SESSION_MAX_ATTEMPTS:
            tx_con.execute("UPDATE face_sessions SET status='expired' WHERE id=? AND status='pending'", (sess["id"],))
            raise HTTPException(400, "تعداد تلاش‌های مجاز این نشست به پایان رسیده است")

        matched, best_id, best_sim = _match_embedding(tx_con, int(sess["user_id"]), emb)
        if not matched:
            new_attempts = int(cur_s["attempts"] or 0) + 1
            new_status = "expired" if new_attempts >= SESSION_MAX_ATTEMPTS else "pending"
            tx_con.execute(
                "UPDATE face_sessions SET attempts=?, status=? WHERE id=? AND status='pending'",
                (new_attempts, new_status, sess["id"]),
            )
            rbac.audit_row(
                tx_con,
                user["username"],
                "face.verify_failed",
                "user",
                user["username"],
                {"session_id": int(sess["id"]), "attempts": new_attempts, "score": round(best_sim, 4)},
                ip,
            )
            # Commit the attempt increment before raising 401
        else:
            upd = tx_con.execute(
                "UPDATE face_sessions SET status='verified', verified_at=? WHERE id=? AND status='pending'",
                (now, sess["id"]),
            )
            if upd.rowcount != 1:
                raise HTTPException(400, "این نشست قبلاً تکمیل شده است")
            if best_id is not None:
                tx_con.execute("UPDATE user_faces SET last_used_at=? WHERE id=?", (now, best_id))
            rbac.audit_row(
                tx_con,
                user["username"],
                "face.verify_qr",
                "user",
                user["username"],
                {"session_id": int(sess["id"]), "face_id": best_id, "score": round(best_sim, 4)},
                ip,
            )
            return {"ok": True, "kind": "login", "status": "verified"}

    raise HTTPException(401, "چهره با چهره ثبت‌شده مطابقت نداشت؛ لطفاً دوباره تلاش کنید")


_DIRECT_MFA_LOCK = threading.Lock()
_DIRECT_MFA_ATTEMPTS: dict[str, int] = {}


def verify_face_direct_login(
    mfa_token: str,
    frame1_b64: str,
    frame2_b64: str,
    ip: str = "",
    action: str = "turn_right",
) -> rbac.Principal:
    mfa = passkey.peek_mfa_challenge(mfa_token)
    user_id = int(mfa["user_id"])
    with _DIRECT_MFA_LOCK:
        if _DIRECT_MFA_ATTEMPTS.get(mfa_token, 0) >= SESSION_MAX_ATTEMPTS:
            _DIRECT_MFA_ATTEMPTS.pop(mfa_token, None)
            passkey.consume_mfa_challenge(mfa_token)
            raise HTTPException(400, "تعداد تلاش‌های مجاز این نشست به پایان رسیده است؛ لطفاً دوباره وارد شوید")

    con = rbac.connect()
    if con is None:
        raise HTTPException(401, "کاربر یافت نشد")
    with closing(con):
        user, role = _load_user_role_by_id(con, user_id)
        if user is None or role is None or not user["is_active"]:
            raise HTTPException(403, "حساب کاربری غیرفعال است")
        if _role_policy(role) == "off":
            raise HTTPException(403, "احراز هویت چهره برای این نقش غیرفعال است")
        if rbac._face_count_for_user(con, user_id) == 0:
            raise HTTPException(400, "چهره‌ای برای این حساب ثبت نشده است")

    f1 = decode_b64_image(frame1_b64)
    f2 = decode_b64_image(frame2_b64)
    emb = verify_liveness_and_extract(f1, f2, action)
    now = rbac.now_iso()

    exhausted = False
    with _Tx() as tx_con:
        user, role = _load_user_role_by_id(tx_con, user_id)
        if user is None or role is None or not user["is_active"]:
            raise HTTPException(403, "حساب کاربری غیرفعال است")
        matched, best_id, best_sim = _match_embedding(tx_con, user_id, emb)
        if not matched:
            with _DIRECT_MFA_LOCK:
                if len(_DIRECT_MFA_ATTEMPTS) > 2048:
                    _DIRECT_MFA_ATTEMPTS.clear()
                attempts = _DIRECT_MFA_ATTEMPTS.get(mfa_token, 0) + 1
                if attempts >= SESSION_MAX_ATTEMPTS:
                    _DIRECT_MFA_ATTEMPTS.pop(mfa_token, None)
                    exhausted = True
                else:
                    _DIRECT_MFA_ATTEMPTS[mfa_token] = attempts
            if exhausted:
                try:
                    passkey.consume_mfa_challenge(mfa_token)
                except HTTPException:
                    pass
            rbac.audit_row(
                tx_con,
                user["username"],
                "face.verify_failed",
                "user",
                user["username"],
                {"mode": "direct", "attempts": attempts, "score": round(best_sim, 4)},
                ip,
            )
        else:
            with _DIRECT_MFA_LOCK:
                _DIRECT_MFA_ATTEMPTS.pop(mfa_token, None)
            passkey.consume_mfa_challenge(mfa_token)
            if best_id is not None:
                tx_con.execute("UPDATE user_faces SET last_used_at=? WHERE id=?", (now, best_id))
            tx_con.execute("UPDATE users SET last_login_at=? WHERE id=?", (now, user_id))
            rbac.audit_row(
                tx_con,
                user["username"],
                "face.verify_direct",
                "user",
                user["username"],
                {"face_id": best_id, "score": round(best_sim, 4)},
                ip,
            )
            pk_count = rbac._passkey_count_for_user(tx_con, user_id)
            fc_count = rbac._face_count_for_user(tx_con, user_id)
            return rbac._principal(user, role, pk_count, fc_count)

    if exhausted:
        raise HTTPException(400, "تعداد تلاش‌های مجاز این نشست به پایان رسیده است؛ لطفاً دوباره وارد شوید")
    raise HTTPException(401, "چهره با چهره ثبت‌شده مطابقت نداشت؛ لطفاً دوباره تلاش کنید")


def poll_face_login(poll_token: str, ip: str = "") -> tuple[str, rbac.Principal | None]:
    tok = (poll_token or "").strip()
    if not tok:
        return "expired", None
    tok_hash = _sha256_hex(tok)
    now = rbac.now_iso()

    con = rbac.connect()
    if con is None:
        return "expired", None
    with closing(con):
        row = con.execute(
            "SELECT * FROM face_sessions WHERE poll_token_hash=? AND kind='login'",
            (tok_hash,),
        ).fetchone()
    if row is None:
        return "expired", None
    if row["status"] == "used":
        return "used", None
    if row["status"] == "expired" or row["expires_at"] <= now:
        return "expired", None
    if row["status"] == "pending":
        return "pending", None
    if row["status"] != "verified":
        return "expired", None

    with _Tx() as tx_con:
        cur_s = tx_con.execute(
            "SELECT * FROM face_sessions WHERE id=? AND kind='login'",
            (row["id"],),
        ).fetchone()
        if cur_s is None or cur_s["expires_at"] <= now:
            return "expired", None
        if cur_s["status"] != "verified":
            return ("used" if cur_s["status"] == "used" else "expired"), None
        user, role = _load_user_role_by_id(tx_con, int(cur_s["user_id"]))
        if user is None or role is None or not user["is_active"]:
            return "expired", None
        upd = tx_con.execute(
            "UPDATE face_sessions SET status='used', used_at=? WHERE id=? AND status='verified'",
            (now, cur_s["id"]),
        )
        if upd.rowcount != 1:
            return "used", None
        if cur_s["mfa_token"]:
            try:
                passkey.consume_mfa_challenge(cur_s["mfa_token"])
            except HTTPException:
                pass
        tx_con.execute("UPDATE users SET last_login_at=? WHERE id=?", (now, int(user["id"])))
        pk_count = rbac._passkey_count_for_user(tx_con, int(user["id"]))
        fc_count = rbac._face_count_for_user(tx_con, int(user["id"]))
        principal = rbac._principal(user, role, pk_count, fc_count)
        return "approved", principal


def poll_face_enroll(poll_token: str, user_id: int) -> dict[str, Any]:
    tok = (poll_token or "").strip()
    if not tok:
        return {"status": "expired", "face_count": 0}
    now = rbac.now_iso()
    con = rbac.connect()
    if con is None:
        return {"status": "expired", "face_count": 0}
    with closing(con):
        row = con.execute(
            "SELECT status, expires_at FROM face_sessions WHERE poll_token_hash=? AND user_id=? AND kind='enroll'",
            (_sha256_hex(tok), user_id),
        ).fetchone()
        fc_count = rbac._face_count_for_user(con, user_id)
    if row is None:
        return {"status": "expired", "face_count": fc_count}
    status = row["status"]
    if status == "pending" and row["expires_at"] <= now:
        status = "expired"
    return {"status": status, "face_count": fc_count}


def enroll_face_mfa_direct(
    enroll_mfa_token: str,
    frame1_b64: str,
    frame2_b64: str,
    *,
    label: str = "",
    ip: str = "",
    action: str = "turn_right",
) -> rbac.Principal:
    chal = passkey.peek_enroll_mfa_challenge(enroll_mfa_token)
    user_id = int(chal["user_id"])
    enroll_face_direct(
        user_id,
        frame1_b64,
        frame2_b64,
        label=label or "چهره ثبت اولیه",
        ip=ip,
        action=action,
    )
    passkey.consume_enroll_mfa_challenge(enroll_mfa_token)
    now = rbac.now_iso()
    with _Tx() as tx_con:
        user, role = _load_user_role_by_id(tx_con, user_id)
        if user is None or role is None or not user["is_active"]:
            raise HTTPException(403, "حساب کاربری غیرفعال است")
        tx_con.execute("UPDATE users SET last_login_at=? WHERE id=?", (now, user_id))
        pk_count = rbac._passkey_count_for_user(tx_con, user_id)
        fc_count = rbac._face_count_for_user(tx_con, user_id)
        return rbac._principal(user, role, pk_count, fc_count)


def poll_face_enroll_mfa(poll_token: str, ip: str = "") -> tuple[str, rbac.Principal | None]:
    tok = (poll_token or "").strip()
    if not tok:
        return "expired", None
    tok_hash = _sha256_hex(tok)
    now = rbac.now_iso()

    con = rbac.connect()
    if con is None:
        return "expired", None
    with closing(con):
        row = con.execute(
            "SELECT * FROM face_sessions WHERE poll_token_hash=? AND kind='enroll' AND mfa_token != ''",
            (tok_hash,),
        ).fetchone()
    if row is None:
        return "expired", None
    if row["status"] == "used":
        return "used", None
    if row["status"] == "expired" or row["expires_at"] <= now:
        return "expired", None
    if row["status"] == "pending":
        return "pending", None
    if row["status"] != "verified":
        return "expired", None

    with _Tx() as tx_con:
        cur_s = tx_con.execute(
            "SELECT * FROM face_sessions WHERE id=? AND kind='enroll' AND mfa_token != ''",
            (row["id"],),
        ).fetchone()
        if cur_s is None or cur_s["expires_at"] <= now:
            return "expired", None
        if cur_s["status"] != "verified":
            return ("used" if cur_s["status"] == "used" else "expired"), None
        user, role = _load_user_role_by_id(tx_con, int(cur_s["user_id"]))
        if user is None or role is None or not user["is_active"]:
            return "expired", None
        upd = tx_con.execute(
            "UPDATE face_sessions SET status='used', used_at=? WHERE id=? AND status='verified'",
            (now, cur_s["id"]),
        )
        if upd.rowcount != 1:
            return "used", None
        if cur_s["mfa_token"]:
            try:
                passkey.consume_enroll_mfa_challenge(cur_s["mfa_token"])
            except HTTPException:
                pass
        tx_con.execute("UPDATE users SET last_login_at=? WHERE id=?", (now, int(user["id"])))
        pk_count = rbac._passkey_count_for_user(tx_con, int(user["id"]))
        fc_count = rbac._face_count_for_user(tx_con, int(user["id"]))
        principal = rbac._principal(user, role, pk_count, fc_count)
        return "approved", principal


def delete_user_face(user_id: int, face_id: int, actor: str = "", ip: str = "") -> dict[str, Any]:
    with _Tx() as con:
        row = con.execute(
            "SELECT id, label FROM user_faces WHERE id=? AND user_id=?",
            (face_id, user_id),
        ).fetchone()
        if row is None:
            raise HTTPException(404, "چهره ثبت‌شده یافت نشد")
        if rbac._face_count_for_user(con, user_id) <= 1:
            raise HTTPException(
                400,
                "ثبت چهره اجباری است؛ نمی‌توانید آخرین چهره ثبت‌شده خود را حذف کنید. ابتدا چهره جدید ثبت کنید یا از مدیر سامانه بخواهید.",
            )
        user, _ = _load_user_role_by_id(con, user_id)
        con.execute("DELETE FROM user_faces WHERE id=? AND user_id=?", (face_id, user_id))
        rbac.audit_row(
            con,
            actor or (user["username"] if user else str(user_id)),
            "face.revoke",
            "user",
            user["username"] if user else str(user_id),
            {"face_id": face_id, "label": row["label"]},
            ip,
        )
    return {"ok": True, "deleted": face_id}


def admin_revoke_all_user_faces(user_id: int, actor: str, ip: str = "") -> dict[str, Any]:
    with _Tx() as con:
        user, _ = _load_user_role_by_id(con, user_id)
        if user is None:
            raise HTTPException(404, "کاربر یافت نشد")
        cur = con.execute("DELETE FROM user_faces WHERE user_id=?", (user_id,))
        con.execute("UPDATE face_sessions SET status='expired' WHERE user_id=? AND status='pending'", (user_id,))
        deleted_count = int(cur.rowcount or 0)
        rbac.audit_row(
            con,
            actor,
            "face.admin_revoke_all",
            "user",
            user["username"],
            {"user_id": user_id, "deleted_count": deleted_count},
            ip,
        )
    return {"ok": True, "deleted_count": deleted_count}
