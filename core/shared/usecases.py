from typing import Any, Mapping

from psycopg import Connection

from core.database.repository import Repository


class CrudUseCases:
    """Default behaviour; domains subclass and override only where they have real rules."""

    repo: type[Repository]

    def list(self, conn: Connection, *, filters: Mapping[str, Any] | None = None,
             search: str | None = None, limit: int = 50, offset: int = 0) -> dict:
        items, total = self.repo.list(conn, filters=filters, search=search, limit=limit, offset=offset)
        return {"items": items, "total": total, "limit": limit, "offset": offset}

    def get(self, conn: Connection, pk: int) -> dict:
        return self.repo.require(conn, pk)

    def create(self, conn: Connection, data: dict) -> dict:
        return self.repo.create(conn, data)

    def update(self, conn: Connection, pk: int, data: dict) -> dict:
        self.repo.require(conn, pk)
        return self.repo.update(conn, pk, data)

    def delete(self, conn: Connection, pk: int) -> None:
        self.repo.delete(conn, pk)
