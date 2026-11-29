"""Settings: environment variables > .env files > defaults."""
import os
import secrets
from dataclasses import dataclass, field, replace
from pathlib import Path
from typing import Iterable, Mapping

PREFIX = "A1CRM_"
LOOPBACK_HOSTS = ("localhost", "127.0.0.1", "::1")


@dataclass(frozen=True)
class Settings:
    database_url: str = "postgresql://a1crm:a1crm@127.0.0.1:5432/a1crm"
    secret_key: str = field(default_factory=lambda: secrets.token_urlsafe(48), repr=False)
    token_ttl_seconds: int = 12 * 3600
    ui_api: str = "mock"  # "mock" | "http"
    auto_migrate: bool = True
    sms_provider: str = "console"
    allowed_hosts: tuple[str, ...] = LOOPBACK_HOSTS

    def with_overrides(self, **kwargs) -> "Settings":
        return replace(self, **kwargs)


def _parse_env_file(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        values[key.strip()] = value.strip().strip("'\"")
    return values


def _as_bool(value: str) -> bool:
    return value.strip().lower() in {"1", "true", "yes", "on"}


def load_settings(env: Mapping[str, str] | None = None, env_files: Iterable[Path] = ()) -> Settings:
    merged: dict[str, str] = {}
    for path in env_files:
        if path.is_file():
            merged.update(_parse_env_file(path))
    merged.update(env if env is not None else os.environ)

    def get(name: str) -> str | None:
        value = merged.get(PREFIX + name)
        return value if value not in (None, "") else None

    kwargs: dict = {}
    if v := get("DATABASE_URL"):
        kwargs["database_url"] = v
    if v := get("SECRET_KEY"):
        kwargs["secret_key"] = v
    if v := get("TOKEN_TTL_SECONDS"):
        kwargs["token_ttl_seconds"] = int(v)
    if v := get("UI_API"):
        if v not in {"mock", "http"}:
            raise ValueError("A1CRM_UI_API must be 'mock' or 'http'")
        kwargs["ui_api"] = v
    if v := get("AUTO_MIGRATE"):
        kwargs["auto_migrate"] = _as_bool(v)
    if v := get("SMS_PROVIDER"):
        kwargs["sms_provider"] = v
    return Settings(**kwargs)
