from psycopg import Connection

from core.error_handler import Conflict
from core.shared.usecases import CrudUseCases
from core.users.auth import hash_password
from core.users.repository import UserRepository


class UserUseCases(CrudUseCases):
    repo = UserRepository

    def create(self, conn: Connection, data: dict) -> dict:
        data = {**data, "password_hash": hash_password(data.pop("password"))}
        return self.repo.create(conn, data)

    def update(self, conn: Connection, pk: int, data: dict) -> dict:
        current = self.repo.require(conn, pk)
        data = dict(data)
        if "password" in data:
            data["password_hash"] = hash_password(data.pop("password"))
        stays_admin = data.get("user_role", current["user_role"]) == "admin" and data.get(
            "is_active", current["is_active"])
        if current["user_role"] == "admin" and current["is_active"] and not stays_admin:
            self._ensure_another_admin(conn, pk)
        return self.repo.update(conn, pk, data)

    def delete(self, conn: Connection, pk: int) -> None:
        current = self.repo.require(conn, pk)
        if current["user_role"] == "admin" and current["is_active"]:
            self._ensure_another_admin(conn, pk)
        self.repo.delete(conn, pk)

    @staticmethod
    def _ensure_another_admin(conn: Connection, pk: int) -> None:
        if UserRepository.other_active_admins(conn, pk) == 0:
            raise Conflict("At least one active admin must remain.", code="last_admin")


users = UserUseCases()
