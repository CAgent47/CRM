from core.database.repository import Repository


class PaymentRepository(Repository):
    table = "payments"
    pk = "payment_id"
    columns = ("invoice_id", "amount", "payment_date", "payment_method")
    filter_columns = ("invoice_id", "payment_method")
    label = "payment"
