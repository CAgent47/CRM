from psycopg import Connection

from core.database.repository import Repository


class UserRepository(Repository):
    table = "users"
    pk = "user_id"
    columns = ("username", "password_hash", "user_role", "is_active")
    filter_columns = ("user_role", "is_active")
    search_expr = "username"
    label = "user"

    @classmethod
    def by_username(cls, conn: Connection, username: str) -> dict | None:
        return conn.execute("SELECT * FROM users WHERE lower(username) = lower(%s)", (username,)).fetchone()

    @classmethod
    def other_active_admins(cls, conn: Connection, excluding: int) -> int:
        return conn.execute(
            "SELECT count(*) AS n FROM users WHERE user_role = 'admin' AND is_active AND user_id <> %s",
            (excluding,)).fetchone()["n"]
