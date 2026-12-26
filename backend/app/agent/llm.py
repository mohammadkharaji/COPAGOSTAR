"""ChatOpenAI configured from DATA_DIR/agent_config.json, environment, or backend/.env."""
from __future__ import annotations

import json
import os
import time
from pathlib import Path
from typing import Any

from langchain_openai import ChatOpenAI

from .. import config as app_config

ENV_FILE = Path(__file__).resolve().parents[2] / ".env"
CONFIG_FILE: Path | None = None
_KEYS = ("AGENT_LLM_API_KEY", "AGENT_LLM_BASE_URL", "AGENT_LLM_MODEL")
DEFAULT_MODELS: tuple[dict[str, str], ...] = (
    {"id": "deepseek-v4-pro", "label": "DeepSeek V4 Pro"},
    {"id": "claude-haiku-5-5", "label": "Haiku 5.5"},
)
ALLOWED_MODELS = tuple(m["id"] for m in DEFAULT_MODELS)

_ENV_TO_CFG = {
    "AGENT_LLM_API_KEY": "api_key",
    "AGENT_LLM_BASE_URL": "base_url",
    "AGENT_LLM_MODEL": "default_model",
}


def _config_path() -> Path:
    return CONFIG_FILE if CONFIG_FILE is not None else app_config.DATA_DIR / "agent_config.json"


def _read_config() -> dict[str, Any]:
    path = _config_path()
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def _write_config(data: dict[str, Any]) -> None:
    path = _config_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    if os.name != "nt":
        try:
            os.chmod(tmp, 0o600)
        except OSError:
            pass
    os.replace(tmp, path)


def _validate_base_url(url: str) -> None:
    import ipaddress
    import socket
    from urllib.parse import urlparse

    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise ValueError("آدرس Base URL باید با http:// یا https:// شروع شود.")
    if os.environ.get("SR_ALLOW_LOCAL_LLM", "").strip() == "1":
        return
    host = parsed.hostname.strip().lower().strip("[]")
    if host in ("localhost", "0.0.0.0", "::", "::1") or host.endswith(".localhost"):
        raise ValueError("آدرس Base URL مجاز نیست.")

    def _is_blocked_ip(addr: str) -> bool:
        ip = ipaddress.ip_address(addr)
        return ip.is_loopback or ip.is_link_local or ip.is_unspecified or ip.is_multicast

    try:
        if _is_blocked_ip(host):
            raise ValueError("آدرس Base URL مجاز نیست.")
        return
    except ValueError as exc:
        if "مجاز نیست" in str(exc):
            raise
    try:
        infos = socket.getaddrinfo(host, parsed.port or (443 if parsed.scheme == "https" else 80), type=socket.SOCK_STREAM)
    except OSError:
        return
    for _, _, _, _, sockaddr in infos:
        try:
            if _is_blocked_ip(sockaddr[0]):
                raise ValueError("آدرس Base URL به نشانی داخلی غیرمجاز اشاره دارد.")
        except ValueError as exc:
            if "غیرمجاز" in str(exc):
                raise


def _read_env(path: Path) -> dict[str, str]:
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except OSError:
        return {}
    out: dict[str, str] = {}
    for line in lines:
        if "=" in line and not line.lstrip().startswith("#"):
            key, value = line.split("=", 1)
            out[key.strip()] = value.strip().strip('"').strip("'")
    return out


def _setting(name: str) -> str | None:
    """Saved agent_config.json wins for runtime UI edits; then real env; then backend/.env."""
    cfg_key = _ENV_TO_CFG.get(name)
    if cfg_key:
        cfg_val = _read_config().get(cfg_key)
        if isinstance(cfg_val, str) and cfg_val.strip():
            return cfg_val.strip()
    value = os.environ.get(name)
    if value:
        return value
    return _read_env(ENV_FILE).get(name) or None


def mask_api_key(key: str | None) -> str:
    if not key:
        return ""
    s = key.strip()
    if len(s) <= 8:
        return "••••"
    return f"{s[:4]}••••{s[-4:]}"


def _normalize_models(raw: Any) -> list[dict[str, str]]:
    if not isinstance(raw, list):
        return []
    seen: set[str] = set()
    out: list[dict[str, str]] = []
    for item in raw:
        if isinstance(item, str):
            mid = item.strip()
            label = mid
        elif isinstance(item, dict):
            mid = str(item.get("id") or "").strip()
            label = str(item.get("label") or mid).strip()
        else:
            continue
        if not mid or any(ch.isspace() for ch in mid) or len(mid) > 120 or mid in seen:
            continue
        seen.add(mid)
        out.append({"id": mid, "label": label or mid})
    return out


def get_models() -> list[dict[str, str]]:
    cfg_models = _normalize_models(_read_config().get("models"))
    if cfg_models:
        return cfg_models
    return [dict(m) for m in DEFAULT_MODELS]


def get_agent_status() -> dict[str, Any]:
    api_key = _setting("AGENT_LLM_API_KEY")
    base_url = _setting("AGENT_LLM_BASE_URL")
    models = get_models()
    configured_default = _setting("AGENT_LLM_MODEL")
    effective_default = configured_default or (models[0]["id"] if models else "")
    missing = [k for k, v in zip(_KEYS, (api_key, base_url, effective_default)) if not v]
    enabled = app_config.ENABLE_EXPERIMENTAL_AGENT
    configured = len(missing) == 0
    if not enabled:
        status = "disabled"
    elif not configured:
        status = "unconfigured"
    else:
        status = "ready"
    return {
        "enabled": enabled,
        "configured": configured,
        "status": status,
        "has_api_key": bool(api_key),
        "api_key_masked": mask_api_key(api_key),
        "base_url": base_url or "",
        "default_model": effective_default,
        "models": models,
        "missing": missing,
    }


def update_agent_config(
    *,
    api_key: str | None = None,
    base_url: str | None = None,
    default_model: str | None = None,
    models: list[dict[str, str]] | None = None,
    clear_api_key: bool = False,
) -> dict[str, Any]:
    cfg = _read_config()

    if clear_api_key:
        cfg.pop("api_key", None)
    elif api_key is not None:
        cleaned_key = api_key.strip()
        if cleaned_key:
            cfg["api_key"] = cleaned_key

    if base_url is not None:
        cleaned_url = base_url.strip()
        if cleaned_url:
            _validate_base_url(cleaned_url)
            cfg["base_url"] = cleaned_url
        else:
            cfg.pop("base_url", None)

    if models is not None:
        normalized = _normalize_models(models)
        if not normalized:
            raise ValueError("حداقل یک مدل معتبر باید در فهرست مدل‌های ایجنت وجود داشته باشد.")
        cfg["models"] = normalized

    current_models = _normalize_models(cfg.get("models")) or [dict(m) for m in DEFAULT_MODELS]
    current_ids = {m["id"] for m in current_models}

    if default_model is not None:
        cleaned_model = default_model.strip()
        if cleaned_model:
            if any(ch.isspace() for ch in cleaned_model) or len(cleaned_model) > 120:
                raise ValueError("شناسه مدل پیش‌فرض نامعتبر است.")
            if cleaned_model not in current_ids:
                current_models.append({"id": cleaned_model, "label": cleaned_model})
                cfg["models"] = current_models
            cfg["default_model"] = cleaned_model
        else:
            cfg.pop("default_model", None)
    elif cfg.get("default_model") and cfg["default_model"] not in current_ids:
        cfg["default_model"] = current_models[0]["id"]

    _write_config(cfg)
    return get_agent_status()


def test_agent_connection(model: str | None = None) -> dict[str, Any]:
    started = time.perf_counter()
    target_model = model
    try:
        client = get_llm(model=target_model)
        target_model = client.model_name
        client.invoke([{"role": "user", "content": "OK"}])
        latency_ms = round((time.perf_counter() - started) * 1000)
        return {
            "ok": True,
            "latency_ms": latency_ms,
            "model": target_model,
            "message": "اتصال به سرویس ایجنت با موفقیت برقرار شد.",
        }
    except RuntimeError as exc:
        latency_ms = round((time.perf_counter() - started) * 1000)
        return {
            "ok": False,
            "latency_ms": latency_ms,
            "model": target_model or "",
            "message": str(exc),
        }
    except ValueError as exc:
        latency_ms = round((time.perf_counter() - started) * 1000)
        return {
            "ok": False,
            "latency_ms": latency_ms,
            "model": target_model or "",
            "message": str(exc),
        }
    except Exception as exc:
        import logging
        logging.getLogger("sr.agent").warning("Agent connection test failed: %s", exc)
        latency_ms = round((time.perf_counter() - started) * 1000)
        return {
            "ok": False,
            "latency_ms": latency_ms,
            "model": target_model or "",
            "message": "خطا در برقراری ارتباط با سرویس مدل هوشمند",
            "detail": type(exc).__name__,
        }


def get_llm(model: str | None = None) -> ChatOpenAI:
    api_key = _setting("AGENT_LLM_API_KEY")
    base_url = _setting("AGENT_LLM_BASE_URL")
    if model is not None:
        allowed_ids = {m["id"] for m in get_models()}
        if model not in allowed_ids:
            raise ValueError(f"مدل انتخاب‌شده مجاز نیست: {model}")
        selected_model = model
    else:
        selected_model = _setting("AGENT_LLM_MODEL")
    missing = [k for k, v in zip(_KEYS, (api_key, base_url, selected_model)) if not v]
    if missing:
        raise RuntimeError("تنظیم نشده: " + " / ".join(missing))
    return ChatOpenAI(api_key=api_key, base_url=base_url, model=selected_model, timeout=30.0, max_retries=2)