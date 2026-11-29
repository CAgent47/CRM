import typing

from core.checks.schemas import CheckStatus
from core.database.migrate import migrate
from core.invoices.schemas import InvoiceStatus
from core.payments.schemas import PaymentMethod
from core.permission_handler import ROLES
from core.sms.schemas import MessageStatus


def test_migrations_are_idempotent(database_url):
    assert migrate(database_url) == []


def test_python_enums_match_sql_check_constraints(conn):
    defs = {r["conname"]: r["def"] for r in conn.execute(
        "SELECT conname, pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE contype = 'c'").fetchall()}
    expected = {
        "users_role_valid": ROLES,
        "invoices_status_valid": typing.get_args(InvoiceStatus),
        "payments_method_valid": typing.get_args(PaymentMethod),
        "checks_status_valid": typing.get_args(CheckStatus),
        "sms_status_valid": typing.get_args(MessageStatus),
    }
    for name, values in expected.items():
        for value in values:
            assert f"'{value}'" in defs[name], f"{value} missing from {name}"
        assert defs[name].count("'") // 2 >= len(values)  # no extra undeclared values
        assert defs[name].count("'") // 2 <= len(values)


def test_updated_at_trigger(client, admin, make_customer, conn):
    c = make_customer()
    client.patch(f"/api/customers/{c['customer_id']}", json={"first_name": "Reza"}, headers=admin)
    row = conn.execute("SELECT created_at < updated_at AS bumped FROM customers").fetchone()
    assert row["bumped"]
