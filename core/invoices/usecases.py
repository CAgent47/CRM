from psycopg import Connection

from core.error_handler import Conflict, Invalid
from core.invoices.repository import InvoiceRepository
from core.invoices.schemas import DERIVED_STATUSES
from core.shared.usecases import CrudUseCases


def refresh_status(conn: Connection, invoice_id: int) -> dict:
    """Derive issued / partially_paid / paid from the payments (draft & cancelled are manual)."""
    row = InvoiceRepository.require(conn, invoice_id)
    if row["invoice_status"] in ("draft", "cancelled"):
        return row
    paid, total = row["paid_amount"], row["total_amount"]
    status = "paid" if paid > 0 and paid >= total else "partially_paid" if paid > 0 else "issued"
    if status != row["invoice_status"]:
        InvoiceRepository.update(conn, invoice_id, {"invoice_status": status})
        row = InvoiceRepository.require(conn, invoice_id)
    return row


class InvoiceUseCases(CrudUseCases):
    repo = InvoiceRepository

    def update(self, conn: Connection, pk: int, data: dict) -> dict:
        InvoiceRepository.lock(conn, pk)
        current = self.repo.require(conn, pk)
        if current["invoice_status"] == "cancelled":
            raise Conflict("A cancelled invoice cannot be edited.", code="invoice_cancelled")
        status = data.get("invoice_status", current["invoice_status"])
        if status in DERIVED_STATUSES and status != current["invoice_status"]:
            raise Invalid("This status is set automatically from payments.", code="status_is_derived")
        paid = current["paid_amount"]
        if data.get("total_amount", current["total_amount"]) < paid:
            raise Conflict("Total cannot be lower than the amount already paid.", code="total_below_paid",
                           details={"paid_amount": str(paid)})
        if status in ("draft", "cancelled") and paid > 0:
            raise Conflict("An invoice with payments cannot become draft or cancelled.", code="has_payments")
        # A paid/partially_paid invoice keeps its derived status; refresh_status recomputes it below.
        self.repo.update(conn, pk, {**data, "invoice_status": "issued" if status in DERIVED_STATUSES else status})
        return refresh_status(conn, pk)


invoices = InvoiceUseCases()
