"""Tests for allowed IP ranges, IP/device blocking, and MAC/domain session metadata."""
from __future__ import annotations

from fastapi.testclient import TestClient

from test_api import TEST_PASSWORD, build_client


def _login(client, username="admin", password=TEST_PASSWORD, headers=None, **extra):
    payload = {"username": username, "password": password, **extra}
    return client.post("/api/auth/login", json=payload, headers=headers or {})


def _arp_table(monkeypatch, table):
    """Replace the server's ARP lookup with a fixed table: the MAC is only what the server itself can see."""
    from app import network_security
    monkeypatch.setattr(network_security, "_arp_mac_for_ip", lambda ip: table.get(ip, ""))


def test_allowed_ip_ranges_crud_and_enforcement(tmp_path, monkeypatch):
    monkeypatch.setenv("SR_DISABLE_RDNS", "1")
    with build_client(tmp_path, monkeypatch, {}) as client:
        assert _login(client, headers={"X-Forwarded-For": "10.10.1.5"}).status_code == 200

        # Create a non-admin role and two users: one normal, one ip_exempt (e.g. CEO)
        role_res = client.post(
            "/api/admin/roles",
            json={"name": "مدیر فروش", "pages": ["overview"], "cores": ["kg"], "scope_mode": "all", "is_admin": False, "passkey_policy": "off"},
        )
        assert role_res.status_code == 201
        role_id = role_res.json()["id"]
        assert client.post(
            "/api/admin/users",
            json={"username": "normal_user", "password": TEST_PASSWORD, "role_id": role_id, "ip_exempt": False},
        ).status_code == 201
        assert client.post(
            "/api/admin/users",
            json={"username": "ceo_user", "password": TEST_PASSWORD, "role_id": role_id, "ip_exempt": True},
        ).status_code == 201

        # Create an allowed IP range (CIDR)
        r = client.post(
            "/api/admin/allowed-ips",
            json={"cidr": "10.10.1.0/24", "label": "دفتر مرکزی", "is_active": True},
            headers={"X-Forwarded-For": "10.10.1.5"},
        )
        assert r.status_code == 201, r.text
        range_id = r.json()["id"]
        assert r.json()["cidr"] == "10.10.1.0/24"

        # Admin can still access and log in from ANY IP (outside allowed range)
        assert client.get("/api/admin/network-security", headers={"X-Forwarded-For": "192.168.50.10"}).status_code == 200
        assert _login(client, headers={"X-Forwarded-For": "192.168.50.10"}).status_code == 200

        # Login page check (/api/auth/me when logged out) returns 401 (not 403) from outside IP
        client.post("/api/auth/logout")
        assert client.get("/api/auth/me", headers={"X-Forwarded-For": "192.168.50.10"}).status_code == 401

        # Normal user outside range gets 403 with the exact Persian message on login
        denied_login = _login(client, username="normal_user", headers={"X-Forwarded-For": "192.168.50.10"})
        assert denied_login.status_code == 403
        assert denied_login.json()["detail"] == "شما در محدوده مجاز استفاده از داشبورد نیستید"

        # Normal user inside range logs in successfully
        assert _login(client, username="normal_user", headers={"X-Forwarded-For": "10.10.1.99"}).status_code == 200

        # Exempt user (CEO) can log in from outside range
        assert _login(client, username="ceo_user", headers={"X-Forwarded-For": "192.168.50.10"}).status_code == 200

        # Re-login as admin, edit range to hyphenated IP range, and verify
        assert _login(client, headers={"X-Forwarded-For": "10.10.1.5"}).status_code == 200
        upd = client.patch(
            f"/api/admin/allowed-ips/{range_id}",
            json={"cidr": "192.168.50.1-192.168.50.20", "label": "شعبه جدید", "is_active": True},
            headers={"X-Forwarded-For": "10.10.1.5"},
        )
        assert upd.status_code == 200
        assert upd.json()["cidr"] == "192.168.50.1-192.168.50.20"

        # Normal user is now allowed from 192.168.50.10 and blocked from 10.10.1.5
        assert _login(client, username="normal_user", headers={"X-Forwarded-For": "192.168.50.10"}).status_code == 200
        assert _login(client, username="normal_user", headers={"X-Forwarded-For": "10.10.1.5"}).status_code == 403

        # Re-login as admin, delete range -> normal user open from everywhere again
        assert _login(client, headers={"X-Forwarded-For": "10.10.1.5"}).status_code == 200
        assert client.delete(f"/api/admin/allowed-ips/{range_id}", headers={"X-Forwarded-For": "10.10.1.5"}).status_code == 200
        assert _login(client, username="normal_user", headers={"X-Forwarded-For": "10.10.1.5"}).status_code == 200


def test_block_ip_and_device_and_session_mac_domain(tmp_path, monkeypatch):
    monkeypatch.setenv("SR_DISABLE_RDNS", "1")
    from app import network_security
    with build_client(tmp_path, monkeypatch, {}) as client:
        _arp_table(monkeypatch, {"172.16.0.15": "10:20:30:40:50:60", "172.16.0.16": "AA:BB:CC:DD:EE:FF"})
        admin_ip = {"X-Forwarded-For": "172.16.0.15"}

        # The MAC comes from the server's ARP view; the X-Device-Mac header and body are not trusted.
        login_res = _login(
            client,
            headers={**admin_ip, "X-Device-Mac": "AA-BB-CC-DD-EE-FF", "X-Device-Domain": "copagostar.local"},
        )
        assert login_res.status_code == 200
        device_cookie = client.cookies.get(network_security.DEVICE_COOKIE)
        assert device_cookie

        sessions = client.get("/api/admin/sessions", headers=admin_ip).json()
        assert sessions["count"] == 1
        row = sessions["rows"][0]
        assert row["mac"] == "10:20:30:40:50:60"
        assert row["domain"] == "copagostar.local"
        assert row["device_id"] == device_cookie

        # Block another IP
        blk_ip = client.post(
            "/api/admin/blocked",
            json={"kind": "ip", "value": "203.0.113.5", "label": "تست بلاک IP"},
            headers=admin_ip,
        )
        assert blk_ip.status_code == 201
        assert _login(client, headers={"X-Forwarded-For": "203.0.113.5"}).status_code == 403

        # Unblock IP -> login works again
        assert client.delete(f"/api/admin/blocked/{blk_ip.json()['id']}", headers=admin_ip).status_code == 200
        assert _login(client, headers={"X-Forwarded-For": "203.0.113.5"}).status_code == 200

        # Block the MAC that the ARP table shows for 172.16.0.16
        blk_mac = client.post(
            "/api/admin/blocked",
            json={"kind": "device", "value": "aa:bb:cc:dd:ee:ff", "label": "دستگاه مسدود"},
            headers=admin_ip,
        )
        assert blk_mac.status_code == 201
        # Sending a different MAC in the header or the body does not get past the ARP-derived MAC
        assert _login(
            client,
            headers={"X-Forwarded-For": "172.16.0.16", "X-Device-Mac": "10:20:30:40:50:60"},
        ).status_code == 403
        assert _login(client, headers={"X-Forwarded-For": "172.16.0.16"}, mac="10:20:30:40:50:60").status_code == 403

        # Cookie-based device block: a second device logs in, the admin blocks its cookie, and the device is refused
        role_id = client.post(
            "/api/admin/roles",
            json={"name": "کاربر تست دستگاه", "pages": ["overview"], "cores": ["kg"], "scope_mode": "all", "is_admin": False, "passkey_policy": "off"},
        ).json()["id"]
        assert client.post(
            "/api/admin/users",
            json={"username": "device_user", "password": TEST_PASSWORD, "role_id": role_id, "ip_exempt": False},
        ).status_code == 201
        other = TestClient(client.app, base_url="https://testserver")
        assert _login(other, username="device_user", headers={"X-Forwarded-For": "172.16.0.20"}).status_code == 200
        other_cookie = other.cookies.get(network_security.DEVICE_COOKIE)
        assert other_cookie and other_cookie != device_cookie

        blk_dev = client.post(
            "/api/admin/blocked",
            json={"kind": "device", "value": other_cookie, "label": "دستگاه کوکی"},
            headers=admin_ip,
        )
        assert blk_dev.status_code == 201
        assert _login(other, username="device_user", headers={"X-Forwarded-For": "172.16.0.20"}).status_code == 403
        # A fresh header value does not get the blocked device past the check
        assert _login(
            other, username="device_user", headers={"X-Forwarded-For": "172.16.0.20", "X-Device-Id": "dev-fresh-99"},
        ).status_code == 403

        # Clearing the cookie gives a new device id (the known residual bypass; account deactivation is the real stop)
        other.cookies.clear()
        assert _login(other, username="device_user", headers={"X-Forwarded-For": "172.16.0.20", "X-Device-Id": other_cookie}).status_code == 200
        assert other.cookies.get(network_security.DEVICE_COOKIE) != other_cookie
