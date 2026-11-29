from pydantic import BaseModel
from psycopg import Connection

from core.shared.schemas import Money


class DashboardSummary(BaseModel):
    customers: int
    open_invoices: int
    outstanding_amount: Money
    pending_checks: int
    sms_sent: int


def summary(conn: Connection) -> dict:
    return conn.execute(
        """SELECT
             (SELECT count(*) FROM customers)                                              AS customers,
             (SELECT count(*) FROM invoice_balances
               WHERE invoice_status IN ('issued', 'partially_paid'))                       AS open_invoices,
             (SELECT COALESCE(sum(remaining_amount), 0) FROM invoice_balances
               WHERE invoice_status IN ('issued', 'partially_paid'))                       AS outstanding_amount,
             (SELECT count(*) FROM checks WHERE check_status = 'pending')                  AS pending_checks,
             (SELECT count(*) FROM sms_messages WHERE message_status = 'sent')             AS sms_sent"""
    ).fetchone()
