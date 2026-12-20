"""Strong password policy validation and cryptographically secure random password generation."""
from __future__ import annotations

import secrets
from fastapi import HTTPException

MIN_PASSWORD_LENGTH = 8
MAX_PASSWORD_LENGTH = 128

SPECIAL_CHARS = "!@#$%^&*()-_=+[]{}.,?~"
_GEN_UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ"
_GEN_LOWER = "abcdefghijkmnopqrstuvwxyz"
_GEN_DIGITS = "23456789"
_GEN_SPECIAL = "@#$%&*!?"

PASSWORD_RULES_FA: tuple[str, ...] = (
    "حداقل ۸ نویسه و حداکثر ۱۲۸ نویسه باشد",
    "شامل حداقل یک حرف بزرگ انگلیسی (A-Z) باشد",
    "شامل حداقل یک حرف کوچک انگلیسی (a-z) باشد",
    "شامل حداقل یک عدد (0-9) باشد",
    "شامل حداقل یک نویسهٔ خاص (!@#$%^&*()-_=+[]{}.,?~) باشد",
    "بدون فاصله (Space) و متفاوت از نام کاربری باشد",
)


def validate_password_strength(password: str, *, username: str = "") -> list[str]:
    """Return a list of Persian policy violations; empty list means the password is strong."""
    pw = password or ""
    errors: list[str] = []
    if len(pw) < MIN_PASSWORD_LENGTH:
        errors.append(f"رمز عبور باید دست‌کم {MIN_PASSWORD_LENGTH} نویسه باشد")
    if len(pw) > MAX_PASSWORD_LENGTH:
        errors.append(f"رمز عبور نباید بیش از {MAX_PASSWORD_LENGTH} نویسه باشد")
    if any(ch.isspace() for ch in pw):
        errors.append("رمز عبور نباید شامل فاصله (Space) باشد")
    if not any("A" <= ch <= "Z" for ch in pw):
        errors.append("رمز عبور باید حداقل یک حرف بزرگ انگلیسی (A-Z) داشته باشد")
    if not any("a" <= ch <= "z" for ch in pw):
        errors.append("رمز عبور باید حداقل یک حرف کوچک انگلیسی (a-z) داشته باشد")
    if not any("0" <= ch <= "9" for ch in pw):
        errors.append("رمز عبور باید حداقل یک عدد (0-9) داشته باشد")
    if not any(ch in SPECIAL_CHARS for ch in pw):
        errors.append("رمز عبور باید حداقل یک نویسهٔ خاص (مانند !@#$%&*) داشته باشد")
    clean_user = (username or "").strip().lower()
    if len(clean_user) >= 3 and clean_user in pw.lower():
        errors.append("رمز عبور نباید شامل نام کاربری باشد")
    return errors


def require_strong_password(password: str, *, username: str = "") -> None:
    """Raise HTTP 400 with clear Persian guidance if password fails strength rules."""
    errors = validate_password_strength(password, username=username)
    if errors:
        raise HTTPException(400, "؛ ".join(errors))


def generate_random_password(length: int = 12) -> str:
    """Generate an unambiguous cryptographically secure random password meeting all policy rules."""
    target_len = max(10, min(int(length), 32))
    chars = [
        secrets.choice(_GEN_UPPER),
        secrets.choice(_GEN_UPPER),
        secrets.choice(_GEN_LOWER),
        secrets.choice(_GEN_LOWER),
        secrets.choice(_GEN_DIGITS),
        secrets.choice(_GEN_DIGITS),
        secrets.choice(_GEN_SPECIAL),
        secrets.choice(_GEN_SPECIAL),
    ]
    pool = _GEN_UPPER + _GEN_LOWER + _GEN_DIGITS + _GEN_SPECIAL
    while len(chars) < target_len:
        chars.append(secrets.choice(pool))
    secrets.SystemRandom().shuffle(chars)
    return "".join(chars)
