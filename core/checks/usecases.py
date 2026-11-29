from psycopg import Connection

from core.checks.repository import CheckRepository
from core.error_handler import Conflict
from core.shared.usecases import CrudUseCases


class CheckUseCases(CrudUseCases):
    repo = CheckRepository

    def update(self, conn: Connection, pk: int, data: dict) -> dict:
        current = self.repo.require(conn, pk)
        if current["check_status"] != "pending":
            raise Conflict("Only pending checks can be changed.", code="check_final",
                           details={"check_status": current["check_status"]})
        return self.repo.update(conn, pk, data)

    def delete(self, conn: Connection, pk: int) -> None:
        current = self.repo.require(conn, pk)
        if current["check_status"] in ("cleared", "bounced"):
            raise Conflict("Cleared or bounced checks are kept for the record.", code="check_final")
        self.repo.delete(conn, pk)


checks = CheckUseCases()
