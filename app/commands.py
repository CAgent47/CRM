"""Maintenance commands (no UI involved)."""
import getpass
import os

import psycopg
from psycopg.rows import dict_row
from pydantic import ValidationError

from core.config import Settings
from core.database.migrate import migrate as run_migrations
from core.users.schemas import UserCreate
from core.users.usecases import users


def migrate(settings: Settings) -> list[str]:
    return run_migrations(settings.database_url)


def create_admin(settings: Settings, username: str, password: str | None = None) -> dict:
    password = password or os.environ.get("A1CRM_ADMIN_PASSWORD") or _prompt_password()
    try:
        data = UserCreate(username=username, password=password, user_role="admin").model_dump()
    except ValidationError as exc:
        raise SystemExit("Invalid input: " + "; ".join(f"{e['loc'][0]}: {e['msg']}" for e in exc.errors()))
    with psycopg.connect(settings.database_url, row_factory=dict_row) as conn:
        return users.create(conn, data)


def _prompt_password() -> str:
    first = getpass.getpass("Password: ")
    if first != getpass.getpass("Repeat password: "):
        raise SystemExit("Passwords do not match.")
    return first
