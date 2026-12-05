"""Tests for allowed IP ranges, IP/device blocking, and MAC/domain session metadata."""
from __future__ import annotations

from test_api import TEST_PASSWORD, build_client


def _login(client, username="admin", password=TEST_PASSWORD, headers=None, **extra):
    payload = {"username": username, "password": password, **extra}
    return client.post("/api/auth/login", json=payload, headers=headers or {})


def test_allowed_ip_ranges_crud_and_enforcement(tmp_path, monkeypatch):
    monkeypatch.setenv("SR_DISABLE_RDNS", "1")
    with build_client(tmp_path, monkeypatch, {}) as client:
        assert _login(client, headers={"X-Forwarded-For": "10.10.1.5"}).status_code == 200

        # Create an allowed IP range (CIDR)
        r = client.post(
            "/api/admin/allowed-ips",
            json={"cidr": "10.10.1.0/24", "label": "دفتر مرکزی", "is_active": True},
            headers={"X-Forwarded-For": "10.10.1.5"},
        )
        assert r.status_code == 201, r.text
        range_id = r.json()["id"]
        assert r.json()["cidr"] == "10.10.1.0/24"

        # Requests from inside range succeed
        assert client.get("/api/admin/network-security", headers={"X-Forwarded-For": "10.10.1.99"}).status_code == 200

        # Requests from outside range are rejected with 403
        denied = client.get("/api/admin/network-security", headers={"X-Forwarded-For": "192.168.50.10"})
        assert denied.status_code == 403

        # Edit range to hyphenated IP range
        upd = client.patch(
            f"/api/admin/allowed-ips/{range_id}",
            json={"cidr": "192.168.50.1-192.168.50.20", "label": "شعبه جدید", "is_active": True},
            headers={"X-Forwarded-For": "10.10.1.5"},
        )
        assert upd.status_code == 200
        assert upd.json()["cidr"] == "192.168.50.1-192.168.50.20"

        # Now 192.168.50.10 is allowed and 10.10.1.5 is rejected
        assert client.get("/api/admin/network-security", headers={"X-Forwarded-For": "192.168.50.10"}).status_code == 200
        assert client.get("/api/admin/network-security", headers={"X-Forwarded-For": "10.10.1.5"}).status_code == 403

        # Delete range -> open access restored
        assert client.delete(f"/api/admin/allowed-ips/{range_id}", headers={"X-Forwarded-For": "192.168.50.10"}).status_code == 200
        assert client.get("/api/admin/network-security", headers={"X-Forwarded-For": "10.10.1.5"}).status_code == 200


def test_block_ip_and_device_and_session_mac_domain(tmp_path, monkeypatch):
    monkeypatch.setenv("SR_DISABLE_RDNS", "1")
    with build_client(tmp_path, monkeypatch, {}) as client:
        # Login with MAC, domain, and device_id headers
        login_res = _login(
            client,
            headers={
                "X-Forwarded-For": "172.16.0.15",
                "X-Device-Id": "dev-abc-1234",
                "X-Device-Mac": "aa-bb-cc-dd-ee-ff",
                "X-Device-Domain": "copagostar.local",
            },
        )
        assert login_res.status_code == 200

        sessions = client.get("/api/admin/sessions", headers={"X-Forwarded-For": "172.16.0.15", "X-Device-Id": "dev-abc-1234"}).json()
        assert sessions["count"] == 1
        row = sessions["rows"][0]
        assert row["mac"] == "AA:BB:CC:DD:EE:FF"
        assert row["domain"] == "copagostar.local"
        assert row["device_id"] == "dev-abc-1234"

        # Block another IP
        blk_ip = client.post(
            "/api/admin/blocked",
            json={"kind": "ip", "value": "203.0.113.5", "label": "تست بلاک IP"},
            headers={"X-Forwarded-For": "172.16.0.15", "X-Device-Id": "dev-abc-1234"},
        )
        assert blk_ip.status_code == 201
        assert _login(client, headers={"X-Forwarded-For": "203.0.113.5"}).status_code == 403

        # Unblock IP -> login works again
        assert client.delete(
            f"/api/admin/blocked/{blk_ip.json()['id']}",
            headers={"X-Forwarded-For": "172.16.0.15", "X-Device-Id": "dev-abc-1234"},
        ).status_code == 200
        assert _login(client, headers={"X-Forwarded-For": "203.0.113.5", "X-Device-Id": "dev-other"}).status_code == 200

        # Re-login as admin and block device by MAC
        assert _login(
            client,
            headers={"X-Forwarded-For": "172.16.0.15", "X-Device-Id": "dev-admin-01"},
        ).status_code == 200
        blk_dev = client.post(
            "/api/admin/blocked",
            json={"kind": "device", "value": "aa:bb:cc:dd:ee:ff", "label": "دستگاه مسدود"},
            headers={"X-Forwarded-For": "172.16.0.15", "X-Device-Id": "dev-admin-01"},
        )
        assert blk_dev.status_code == 201

        # Device with that MAC cannot log in
        assert _login(
            client,
            headers={"X-Forwarded-For": "172.16.0.16", "X-Device-Id": "dev-new", "X-Device-Mac": "AA:BB:CC:DD:EE:FF"},
        ).status_code == 403
