from core.database.repository import Repository


class CustomerRepository(Repository):
    table = "customers"
    pk = "customer_id"
    columns = ("first_name", "last_name", "phone", "customer_address", "birth_date")
    search_expr = "concat_ws(' ', first_name, last_name, phone)"
    label = "customer"
