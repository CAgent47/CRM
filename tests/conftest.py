import os
import uuid

import psycopg
import pytest
from psycopg import sql
from psycopg.rows import dict_row
from starlette.testclient import TestClient

from app.server import create_app
from core.config import Settings
from core.database.migrate import migrate
from core.users.usecases import users

ADMIN_URL = os.environ.get("A1CRM_TEST_ADMIN_URL", "postgresql://a1crm:a1crm@127.0.0.1:5432/postgres")


def _url_for(name: str) -> str:
    base, _, _ = ADMIN_URL.rpartition("/")
    return f"{base}/{name}"


@pytest.fixture(scope="session")
def database_url():
    """A throw-away database per test session (needs CREATEDB rights on A1CRM_TEST_ADMIN_URL)."""
    name = f"a1crm_test_{uuid.uuid4().hex[:8]}"
    with psycopg.connect(ADMIN_URL, autocommit=True) as admin:
        admin.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(name)))
    url = _url_for(name)
    migrate(url)
    yield url
    with psycopg.connect(ADMIN_URL, autocommit=True) as admin:
        admin.execute(sql.SQL("DROP DATABASE {} WITH (FORCE)").format(sql.Identifier(name)))


@pytest.fixture
def conn(database_url):
    with psycopg.connect(database_url, row_factory=dict_row, autocommit=True) as c:
        c.execute("TRUNCATE sms_messages, checks, payments, invoices, customers, users RESTART IDENTITY CASCADE")
        yield c


@pytest.fixture
def client(database_url, conn):
    settings = Settings(database_url=database_url, secret_key="test-secret", ui_api="http",
                        allowed_hosts=("testserver",))
    with TestClient(create_app(settings)) as c:
        yield c


def _make_user(conn, username, role, password="password-123"):
    with conn.transaction():
        return users.create(conn, {"username": username, "user_role": role, "is_active": True,
                                   "password": password})


def _login(client, username, password="password-123"):
    token = client.post("/api/auth/login", json={"username": username, "password": password}).json()["token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def admin(client, conn):
    _make_user(conn, "admin", "admin")
    return _login(client, "admin")


@pytest.fixture
def operator(client, conn):
    _make_user(conn, "oper", "operator")
    return _login(client, "oper")


@pytest.fixture
def make_customer(client, admin):
    def make(**over):
        body = {"first_name": "Ali", "last_name": "Rezaei", "phone": "09121234567", **over}
        r = client.post("/api/customers", json=body, headers=admin)
        assert r.status_code == 201, r.text
        return r.json()
    return make


@pytest.fixture
def make_invoice(client, admin, make_customer):
    def make(total="1000.00", status="issued", customer_id=None):
        cid = customer_id or make_customer(phone=None)["customer_id"]
        r = client.post("/api/invoices", json={"customer_id": cid, "total_amount": total,
                                                "invoice_status": status}, headers=admin)
        assert r.status_code == 201, r.text
        return r.json()
    return make
