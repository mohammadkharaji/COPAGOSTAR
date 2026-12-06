"""Regression tests for VIP workbook upload limits: the streamed body cap and the unpacked-size guard."""
from __future__ import annotations

import io
import zipfile

from test_api import TEST_PASSWORD, build_client

LIMIT_MESSAGE = "حجم فایل نباید بیشتر از ۲۵ مگابایت باشد"
UNPACKED_MESSAGE = "حجم داخلی فایل اکسل بیش از حد مجاز است"
MB = 1024 * 1024


def _login_admin(client):
    assert client.post("/api/auth/login", json={"username": "admin", "password": TEST_PASSWORD}).status_code == 200


def _zip_inflating_to(unpacked_mb: int) -> bytes:
    """A small .zip whose one member inflates to `unpacked_mb` MB of zeros, written in chunks to keep memory low."""
    buffer = io.BytesIO()
    zeros = bytes(MB)
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        with archive.open("xl/worksheets/sheet1.xml", "w") as member:
            for _ in range(unpacked_mb):
                member.write(zeros)
    return buffer.getvalue()


def test_declared_oversize_upload_is_refused(tmp_path, monkeypatch):
    with build_client(tmp_path, monkeypatch, {}) as client:
        _login_admin(client)
        r = client.post("/api/vip/upload", content=b"\0" * (26 * MB))
    assert r.status_code == 400
    assert LIMIT_MESSAGE in r.text


def test_streamed_oversize_upload_without_length_is_refused(tmp_path, monkeypatch):
    def chunks():
        for _ in range(26):
            yield b"\0" * MB

    with build_client(tmp_path, monkeypatch, {}) as client:
        _login_admin(client)
        r = client.post("/api/vip/upload", content=chunks())
    assert r.status_code == 400
    assert LIMIT_MESSAGE in r.text


def test_zip_that_inflates_past_the_cap_is_refused(tmp_path, monkeypatch):
    bomb = _zip_inflating_to(unpacked_mb=210)
    assert len(bomb) < 25 * MB, "the compressed file must pass the body cap so only the unpacked guard can refuse it"
    with build_client(tmp_path, monkeypatch, {}) as client:
        _login_admin(client)
        r = client.post("/api/vip/upload", content=bomb)
    assert r.status_code == 400
    assert UNPACKED_MESSAGE in r.text


def test_zip_within_the_cap_reaches_the_parser(tmp_path, monkeypatch):
    small = _zip_inflating_to(unpacked_mb=1)
    with build_client(tmp_path, monkeypatch, {}) as client:
        _login_admin(client)
        r = client.post("/api/vip/upload", content=small)
    # Not a valid workbook, so the parser's own 400 applies; the size guard does not fire.
    assert r.status_code == 400
    assert UNPACKED_MESSAGE not in r.text
