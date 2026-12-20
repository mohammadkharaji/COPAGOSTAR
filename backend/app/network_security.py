"""Network access control, IP range validation, IP/device blocking, and best-effort MAC/domain resolution."""
from __future__ import annotations

import ipaddress
import os
import platform
import re
import secrets
import socket
import sqlite3
import subprocess
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path
from typing import Iterable

from fastapi import Request

_MAC_RE = re.compile(r"^([0-9a-fA-F]{2}[:-]){5}[0-9a-fA-F]{2}$")
_DEVICE_ID_RE = re.compile(r"^[A-Za-z0-9_.:-]{4,100}$")
_RDNS_POOL = ThreadPoolExecutor(max_workers=2, thread_name_prefix="sr-rdns")


def client_ip(request: Request) -> str:
    """Extract the real client IP, honoring X-Real-IP (or the rightmost X-Forwarded-For hop) only behind a local proxy.

    Never trust the leftmost X-Forwarded-For entry: Nginx appends `$remote_addr` to the end via
    `$proxy_add_x_forwarded_for`, so the leftmost entry is client-controlled and spoofable.
    """
    host = request.client.host if request.client else ""
    if host in ("127.0.0.1", "::1", "localhost", "testclient", ""):
        x_real = (request.headers.get("x-real-ip") or "").strip()
        if x_real and _is_valid_ip(x_real):
            return x_real
        xff = (request.headers.get("x-forwarded-for") or "").strip()
        if xff:
            last = xff.split(",")[-1].strip()
            if _is_valid_ip(last):
                return last
    return host or "unknown"


def _is_valid_ip(value: str) -> bool:
    try:
        ipaddress.ip_address(value)
        return True
    except ValueError:
        return False


def normalize_ip_rule(raw: str) -> str:
    """Validate and normalize a single IP, CIDR subnet, or start-end IP range."""
    val = (raw or "").strip()
    if not val:
        raise ValueError("آدرس یا رنج IP نمی‌تواند خالی باشد")
    if "-" in val and "/" not in val:
        parts = [p.strip() for p in val.split("-", 1)]
        if len(parts) != 2 or not parts[0] or not parts[1]:
            raise ValueError("فرمت رنج IP نامعتبر است (مثال: 192.168.1.10-192.168.1.50)")
        try:
            start = ipaddress.ip_address(parts[0])
            end = ipaddress.ip_address(parts[1])
        except ValueError as exc:
            raise ValueError("آدرس IP شروع یا پایان نامعتبر است") from exc
        if start.version != end.version or int(start) > int(end):
            raise ValueError("رنج IP نامعتبر است: آدرس شروع باید کوچکتر یا مساوی پایان باشد")
        return f"{start}-{end}"
    try:
        net = ipaddress.ip_network(val, strict=False)
        return str(net)
    except ValueError as exc:
        raise ValueError("فرمت IP یا CIDR نامعتبر است (مثال: 192.168.1.0/24 یا 10.0.0.5)") from exc


def ip_matches_rule(ip_str: str, rule_str: str) -> bool:
    """Return True if `ip_str` falls within `rule_str` (single IP, CIDR, or start-end range)."""
    try:
        ip = ipaddress.ip_address((ip_str or "").strip())
    except ValueError:
        return False
    rule = (rule_str or "").strip()
    if not rule:
        return False
    if "-" in rule and "/" not in rule:
        try:
            start_s, end_s = rule.split("-", 1)
            start = ipaddress.ip_address(start_s.strip())
            end = ipaddress.ip_address(end_s.strip())
            return ip.version == start.version == end.version and int(start) <= int(ip) <= int(end)
        except ValueError:
            return False
    try:
        net = ipaddress.ip_network(rule, strict=False)
        return ip.version == net.version and ip in net
    except ValueError:
        return False


def normalize_mac(raw: str | None) -> str:
    val = (raw or "").strip()
    if not val or not _MAC_RE.match(val):
        return ""
    return val.replace("-", ":").upper()


DEVICE_COOKIE = "sr_device"
DEVICE_COOKIE_SECONDS = 10 * 365 * 24 * 3600


def device_id_from_request(request: Request) -> str:
    """Device identity used for blocking: the random id this server set in an httpOnly cookie at login.

    Headers and body fields are not read here. A client can set those to any value, so a block keyed on them could
    be dodged by changing one header. The cookie is still under the client's control (clearing it gives a new
    device), so a device block is a deterrent; account deactivation and IP blocks are the enforcement."""
    candidate = (request.cookies.get(DEVICE_COOKIE) or "").strip()
    return candidate if _DEVICE_ID_RE.match(candidate) else ""


def new_device_id() -> str:
    return secrets.token_urlsafe(24)


def _arp_mac_for_ip(ip_str: str) -> str:
    """Best-effort MAC lookup from local ARP cache for LAN/private clients."""
    try:
        addr = ipaddress.ip_address(ip_str)
    except ValueError:
        return ""
    if addr.is_loopback or not addr.is_private:
        return ""
    proc_arp = Path("/proc/net/arp")
    if proc_arp.exists():
        try:
            for line in proc_arp.read_text(encoding="utf-8", errors="ignore").splitlines()[1:]:
                cols = line.split()
                if len(cols) >= 4 and cols[0] == ip_str:
                    mac = normalize_mac(cols[3])
                    if mac and mac != "00:00:00:00:00:00":
                        return mac
        except OSError:
            pass
        return ""
    if platform.system() == "Windows":
        try:
            out = subprocess.check_output(
                ["arp", "-a", ip_str],
                text=True,
                stderr=subprocess.DEVNULL,
                timeout=0.5,
            )
            for token in out.split():
                mac = normalize_mac(token)
                if mac and mac != "FF:FF:FF:FF:FF:FF":
                    return mac
        except (OSError, subprocess.SubprocessError):
            pass
    return ""


def _rdns_domain_for_ip(ip_str: str) -> str:
    """Best-effort reverse DNS domain extraction with a strict 250ms timeout."""
    if os.environ.get("SR_DISABLE_RDNS", "0") == "1":
        return ""
    try:
        addr = ipaddress.ip_address(ip_str)
    except ValueError:
        return ""
    if addr.is_loopback or not addr.is_private:
        return ""

    def _lookup() -> str:
        try:
            host, _, _ = socket.gethostbyaddr(ip_str)
            return host
        except OSError:
            return ""

    try:
        fqdn = _RDNS_POOL.submit(_lookup).result(timeout=0.25)
    except Exception:
        return ""
    if not fqdn or fqdn == ip_str or "." not in fqdn:
        return ""
    _, _, domain = fqdn.partition(".")
    return domain.strip().lower()[:120]


def resolve_device_metadata(
    request: Request,
    ip_str: str,
    explicit_domain: str = "",
) -> tuple[str, str]:
    """Return `(mac, domain)`. The MAC is only what this server sees in its ARP table for a LAN client; a MAC sent by
    the client is never trusted, because a device block keyed on it could then be dodged. The domain is a label for
    the admin screens, not an enforcement input."""
    mac = _arp_mac_for_ip(ip_str)

    raw_domain = (explicit_domain or request.headers.get("x-device-domain") or "").strip()
    if not raw_domain:
        remote_user = (request.headers.get("x-remote-user") or "").strip()
        if "\\" in remote_user:
            raw_domain = remote_user.split("\\", 1)[0].strip()
        elif "@" in remote_user:
            raw_domain = remote_user.split("@", 1)[1].strip()
    domain = raw_domain[:120] if raw_domain else _rdns_domain_for_ip(ip_str)
    return mac, domain


def check_blocklist(
    con: sqlite3.Connection | None,
    ip_str: str,
    device_id: str = "",
    mac: str = "",
) -> tuple[bool, str]:
    """Evaluate explicit IP/device blocklist. Returns `(allowed, reason_fa)`."""
    if con is None:
        return True, ""

    blocked_rows = con.execute("SELECT kind, value FROM blocked_entries").fetchall()
    norm_mac = normalize_mac(mac)
    for row in blocked_rows:
        kind, val = row["kind"], row["value"]
        if kind == "ip" and ip_matches_rule(ip_str, val):
            return False, "دسترسی این IP توسط مدیر سیستم مسدود شده است"
        if kind == "device":
            if device_id and val == device_id:
                return False, "دسترسی این دستگاه توسط مدیر سیستم مسدود شده است"
            if norm_mac and val.upper() == norm_mac:
                return False, "دسترسی این دستگاه (MAC) توسط مدیر سیستم مسدود شده است"
    return True, ""


def check_allowlist(
    con: sqlite3.Connection | None,
    ip_str: str,
    bypass: bool = False,
) -> tuple[bool, str]:
    """Evaluate active IP allowlist unless `bypass` is True (admin or ip_exempt user)."""
    if con is None or bypass:
        return True, ""
    allowed_rows = con.execute("SELECT cidr FROM allowed_ip_ranges WHERE is_active = 1").fetchall()
    if allowed_rows and not any(ip_matches_rule(ip_str, r["cidr"]) for r in allowed_rows):
        return False, "شما در محدوده مجاز استفاده از داشبورد نیستید"
    return True, ""


def check_access(
    con: sqlite3.Connection | None,
    ip_str: str,
    device_id: str = "",
    mac: str = "",
    bypass_allowlist: bool = False,
) -> tuple[bool, str]:
    """Evaluate blocklist and (unless bypassed) active IP allowlist. Returns `(allowed, reason_fa)`."""
    ok, reason = check_blocklist(con, ip_str, device_id=device_id, mac=mac)
    if not ok:
        return False, reason
    return check_allowlist(con, ip_str, bypass=bypass_allowlist)


def session_matches_block(row: sqlite3.Row, kind: str, value: str) -> bool:
    if kind == "ip":
        return ip_matches_rule(row["ip"], value)
    if kind == "device":
        dev_id = row["device_id"] if "device_id" in row.keys() else ""
        mac = row["mac"] if "mac" in row.keys() else ""
        return bool((dev_id and dev_id == value) or (mac and mac.upper() == value.upper()))
    return False
