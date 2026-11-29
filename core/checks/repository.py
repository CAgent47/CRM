from core.database.repository import Repository


class CheckRepository(Repository):
    table = "checks"
    pk = "check_id"
    columns = ("invoice_id", "check_number", "check_amount", "check_status")
    filter_columns = ("invoice_id", "check_status")
    label = "check"
