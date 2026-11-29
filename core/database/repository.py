"""Generic table access. All identifiers come from class attributes (never from requests)."""
from typing import Any, ClassVar, Mapping

from psycopg import Connection, errors as pgerr, sql

from core.error_handler import Conflict, NotFound


def _like(term: str) -> str:
    escaped = term.replace("\\", "\\\\").replace("%", r"\%").replace("_", r"\_")
    return f"%{escaped}%"


class Repository:
    table: ClassVar[str]
    pk: ClassVar[str]
    columns: ClassVar[tuple[str, ...]]            # writable columns
    read_from: ClassVar[str | None] = None        # optional view used for reads
    filter_columns: ClassVar[tuple[str, ...]] = ()
    search_expr: ClassVar[str | None] = None      # trusted SQL expression for ?q=
    order_by: ClassVar[str | None] = None         # default: pk DESC
    label: ClassVar[str] = "record"

    # ---- reads -------------------------------------------------------------
    @classmethod
    def _source(cls) -> sql.Identifier:
        return sql.Identifier(cls.read_from or cls.table)

    @classmethod
    def get(cls, conn: Connection, pk: int) -> dict | None:
        query = sql.SQL("SELECT * FROM {} WHERE {} = %s").format(cls._source(), sql.Identifier(cls.pk))
        return conn.execute(query, (pk,)).fetchone()

    @classmethod
    def require(cls, conn: Connection, pk: int) -> dict:
        row = cls.get(conn, pk)
        if row is None:
            raise NotFound(f"{cls.label.capitalize()} {pk} was not found.", details={"id": pk})
        return row

    @classmethod
    def lock(cls, conn: Connection, pk: int) -> dict:
        """Row lock on the base table (serialises concurrent writers)."""
        query = sql.SQL("SELECT * FROM {} WHERE {} = %s FOR UPDATE").format(
            sql.Identifier(cls.table), sql.Identifier(cls.pk))
        row = conn.execute(query, (pk,)).fetchone()
        if row is None:
            raise NotFound(f"{cls.label.capitalize()} {pk} was not found.", details={"id": pk})
        return row

    @classmethod
    def list(cls, conn: Connection, *, filters: Mapping[str, Any] | None = None,
             search: str | None = None, limit: int = 50, offset: int = 0) -> tuple[list[dict], int]:
        where: list[sql.Composable] = []
        params: list[Any] = []
        for column in cls.filter_columns:
            value = (filters or {}).get(column)
            if value is not None:
                where.append(sql.SQL("{} = %s").format(sql.Identifier(column)))
                params.append(value)
        if search and cls.search_expr:
            where.append(sql.SQL("({}) ILIKE %s").format(sql.SQL(cls.search_expr)))
            params.append(_like(search))
        clause = sql.SQL(" WHERE ") + sql.SQL(" AND ").join(where) if where else sql.SQL("")
        order = sql.SQL(cls.order_by) if cls.order_by else sql.SQL("{} DESC").format(sql.Identifier(cls.pk))
        total = conn.execute(sql.SQL("SELECT count(*) AS n FROM {}").format(cls._source()) + clause,
                             params).fetchone()["n"]
        rows = conn.execute(
            sql.SQL("SELECT * FROM {}").format(cls._source()) + clause
            + sql.SQL(" ORDER BY ") + order + sql.SQL(" LIMIT %s OFFSET %s"),
            [*params, limit, offset],
        ).fetchall()
        return rows, total

    # ---- writes ------------------------------------------------------------
    @classmethod
    def _writable(cls, data: Mapping[str, Any]) -> dict[str, Any]:
        return {k: v for k, v in data.items() if k in cls.columns}

    @classmethod
    def create(cls, conn: Connection, data: Mapping[str, Any]) -> dict:
        values = cls._writable(data)
        query = sql.SQL("INSERT INTO {} ({}) VALUES ({}) RETURNING {}").format(
            sql.Identifier(cls.table),
            sql.SQL(", ").join(map(sql.Identifier, values)),
            sql.SQL(", ").join(sql.Placeholder() * len(values)),
            sql.Identifier(cls.pk),
        )
        new_id = conn.execute(query, list(values.values())).fetchone()[cls.pk]
        return cls.require(conn, new_id)

    @classmethod
    def update(cls, conn: Connection, pk: int, data: Mapping[str, Any]) -> dict:
        values = cls._writable(data)
        if values:
            query = sql.SQL("UPDATE {} SET {} WHERE {} = %s").format(
                sql.Identifier(cls.table),
                sql.SQL(", ").join(sql.SQL("{} = %s").format(sql.Identifier(k)) for k in values),
                sql.Identifier(cls.pk),
            )
            if conn.execute(query, [*values.values(), pk]).rowcount == 0:
                raise NotFound(f"{cls.label.capitalize()} {pk} was not found.", details={"id": pk})
        return cls.require(conn, pk)

    @classmethod
    def delete(cls, conn: Connection, pk: int) -> None:
        query = sql.SQL("DELETE FROM {} WHERE {} = %s").format(sql.Identifier(cls.table), sql.Identifier(cls.pk))
        try:
            deleted = conn.execute(query, (pk,)).rowcount
        except pgerr.ForeignKeyViolation as exc:
            raise Conflict(f"This {cls.label} is referenced by other records and cannot be deleted.",
                           code="in_use", details={"constraint": exc.diag.constraint_name}) from exc
        if deleted == 0:
            raise NotFound(f"{cls.label.capitalize()} {pk} was not found.", details={"id": pk})
