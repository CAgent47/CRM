from core.database.repository import Repository


class InvoiceRepository(Repository):
    table = "invoices"
    read_from = "invoice_balances"
    pk = "invoice_id"
    columns = ("customer_id", "invoice_date", "total_amount", "invoice_status")
    filter_columns = ("customer_id", "invoice_status")
    label = "invoice"
