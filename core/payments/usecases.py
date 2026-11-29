from psycopg import Connection

from core.error_handler import Conflict, Invalid, NotFound
from core.invoices.repository import InvoiceRepository
from core.invoices.usecases import refresh_status
from core.payments.repository import PaymentRepository
from core.shared.usecases import CrudUseCases


class PaymentUseCases(CrudUseCases):
    repo = PaymentRepository

    def create(self, conn: Connection, data: dict) -> dict:
        try:
            InvoiceRepository.lock(conn, data["invoice_id"])  # serialises concurrent payments
        except NotFound as exc:
            raise Invalid("Referenced invoice does not exist.", code="invalid_reference") from exc
        invoice = InvoiceRepository.require(conn, data["invoice_id"])
        if invoice["invoice_status"] not in ("issued", "partially_paid"):
            raise Conflict("Payments are only accepted on issued or partially paid invoices.",
                           code="invoice_not_payable", details={"invoice_status": invoice["invoice_status"]})
        if data["amount"] > invoice["remaining_amount"]:
            raise Conflict("Payment exceeds the remaining balance.", code="overpayment",
                           details={"remaining_amount": str(invoice["remaining_amount"])})
        payment = self.repo.create(conn, data)
        refresh_status(conn, data["invoice_id"])
        return payment

    def delete(self, conn: Connection, pk: int) -> None:
        payment = self.repo.require(conn, pk)
        InvoiceRepository.lock(conn, payment["invoice_id"])
        self.repo.delete(conn, pk)
        refresh_status(conn, payment["invoice_id"])


payments = PaymentUseCases()
