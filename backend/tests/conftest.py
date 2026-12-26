"""Restore backend module state between tests.

`test_api.build_client` reloads `config`, `db`, `ingest`, `rbac`, `admin`, `club_store`, `club` and `api` against a
`tmp_path`, and the reload rebinds `config.DB_PATH` / `DATA_DIR` / `RAW_DIR` for the rest of the process. Every
endpoint reads those attributes at call time, so a later test that touches the real database (the customer and
product metrics tests do) then queries the previous test's temp directory — or a path that no longer exists.

Restoring the three attributes is enough, and it does not matter whether it runs before or after `monkeypatch`
teardown: this fixture writes the values back directly rather than relying on the environment.
"""
from contextlib import closing
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app import auth, config, rbac


@pytest.fixture(autouse=True)
def fast_scrypt_for_non_crypto_tests(request, monkeypatch):
    """Lower scrypt work factor for non-crypto tests to speed up fixture user creation by ~10x.

    Crypto/auth unit tests (test_auth.py) keep production SCRYPT_N=32768 untouched.
    """
    fname = getattr(request.node.fspath, "basename", "")
    if fname == "test_auth.py" or request.node.name == "test_old_scrypt_hash_still_verifies_and_is_flagged_for_rehash":
        return
    monkeypatch.setattr(auth, "SCRYPT_N", 256)
    monkeypatch.setattr(rbac, "_dummy_hash", None)


@pytest.fixture(autouse=True)
def restore_backend_config():
    original = (config.DATA_DIR, config.RAW_DIR, config.DB_PATH)
    yield
    config.DATA_DIR, config.RAW_DIR, config.DB_PATH = original


@pytest.fixture(autouse=True)
def non_2fa_tests_password_login_helper(request, monkeypatch):
    """Non-2FA test suites create DB users and log in with password-only to test RBAC, caching, club, etc.

    Face registration & 2FA is strictly mandatory in production for all DB users (only env superadmin is exempt).
    For test files OTHER than test_face_auth.py and test_passkey.py, automatically grant a temporary bypass on
    test-created users right before POST /api/auth/login so those suites test their own domains without duplicating
    face-enrollment boilerplate, while keeping production code 100% free of test backdoors.
    """
    fname = getattr(request.node.fspath, "basename", "")
    if fname in ("test_face_auth.py", "test_passkey.py"):
        return

    orig_post = TestClient.post

    def _wrapped_post(self, url, *args, **kwargs):
        if isinstance(url, str) and url.rstrip("/") == "/api/auth/login":
            payload = kwargs.get("json")
            uname = (payload.get("username") or "").strip() if isinstance(payload, dict) else ""
            if uname:
                try:
                    con = rbac.connect()
                    if con is not None:
                        with closing(con):
                            future = (datetime.now() + timedelta(hours=2)).isoformat(timespec="seconds")
                            con.execute(
                                "UPDATE users SET passkey_bypass_until=? WHERE LOWER(username)=LOWER(?) AND (passkey_bypass_until IS NULL OR passkey_bypass_until='')",
                                (future, uname),
                            )
                            con.commit()
                except Exception:
                    pass
        return orig_post(self, url, *args, **kwargs)

    monkeypatch.setattr(TestClient, "post", _wrapped_post)


@pytest.fixture
def metrics_data(tmp_path, monkeypatch):
    """Small, deterministic sales history; never query the developer's database."""
    from test_api import build_client, make_row, product_tsv

    source = "SRSalesProcedure1405"
    rows = [
        make_row(source, "I1", "C1", "100", "10", date="1405/07/01", brand="برند نمونه", ucode="P1", vcode="V1", vname="ویزیتور نمونه"),
        make_row(source, "I2", "C2", "200", "20", date="1405/07/02", brand="برند نمونه", ucode="P1", vcode="V1", vname="ویزیتور نمونه"),
        make_row(source, "I3", "C1", "300", "30", date="1405/08/01", brand="برند نمونه", ucode="P1", vcode="V1", vname="ویزیتور نمونه"),
        make_row(source, "I4", "C3", "400", "40", date="1405/08/02", brand="برند نمونه", ucode="P1", vcode="V1", vname="ویزیتور نمونه"),
    ]
    client = build_client(tmp_path, monkeypatch, {"sr_kg_140508": rows},
                          product=product_tsv(("P1", "گروه بیسکویت", "بیسکویت")))
    yield client
    client.close()
