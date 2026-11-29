import threading

import psycopg
import pytest
from psycopg.rows import dict_row

from core.error_handler import Conflict
from core.payments.usecases import payments


def pay(client, admin, invoice_id, amount, method="cash"):
    return client.post("/api/payments", json={"invoice_id": invoice_id, "amount": amount,
                                              "payment_method": method}, headers=admin)


def status_of(client, admin, invoice_id):
    return client.get(f"/api/invoices/{invoice_id}", headers=admin).json()


def test_payment_lifecycle_drives_invoice_status(client, admin, make_invoice):
    inv = make_invoice("1000.00")
    iid = inv["invoice_id"]
    assert pay(client, admin, iid, "400.00").status_code == 201
    s = status_of(client, admin, iid)
    assert (s["invoice_status"], s["paid_amount"], s["remaining_amount"]) == ("partially_paid", "400.00", "600.00")

    over = pay(client, admin, iid, "700.00")
    assert over.status_code == 409 and over.json()["error"]["code"] == "overpayment"

    last = pay(client, admin, iid, "600.00", "card")
    assert status_of(client, admin, iid)["invoice_status"] == "paid"
    assert pay(client, admin, iid, "1.00").json()["error"]["code"] == "invoice_not_payable"

    client.delete(f"/api/payments/{last.json()['payment_id']}", headers=admin)
    assert status_of(client, admin, iid)["invoice_status"] == "partially_paid"


def test_cannot_pay_draft_or_unknown_invoice(client, admin, make_invoice):
    draft = make_invoice(status="draft")
    assert pay(client, admin, draft["invoice_id"], "10").json()["error"]["code"] == "invoice_not_payable"
    assert pay(client, admin, 9999, "10").json()["error"]["code"] == "invalid_reference"


def test_money_rules(client, admin, make_invoice):
    iid = make_invoice()["invoice_id"]
    assert pay(client, admin, iid, "0").status_code == 422
    assert pay(client, admin, iid, "-5").status_code == 422
    assert pay(client, admin, iid, "10.999").status_code == 422


def test_invoice_edit_rules(client, admin, make_invoice):
    iid = make_invoice("1000.00")["invoice_id"]
    pay(client, admin, iid, "400")
    patch = lambda **b: client.patch(f"/api/invoices/{iid}", json=b, headers=admin)  # noqa: E731
    assert patch(total_amount="300").json()["error"]["code"] == "total_below_paid"
    assert patch(invoice_status="cancelled").json()["error"]["code"] == "has_payments"
    assert patch(invoice_status="paid").json()["error"]["code"] == "status_is_derived"
    ok = patch(total_amount="400")                         # raising/lowering total re-derives status
    assert ok.json()["invoice_status"] == "paid"
    assert patch(invoice_status="paid", total_amount="400").status_code == 200  # unchanged derived status is fine


def test_cancelled_invoice_is_frozen(client, admin, make_invoice):
    iid = make_invoice()["invoice_id"]
    client.patch(f"/api/invoices/{iid}", json={"invoice_status": "cancelled"}, headers=admin)
    r = client.patch(f"/api/invoices/{iid}", json={"total_amount": "5"}, headers=admin)
    assert r.json()["error"]["code"] == "invoice_cancelled"


def test_invoice_filters(client, admin, make_invoice):
    a, b = make_invoice(), make_invoice(status="draft")
    got = client.get("/api/invoices?invoice_status=draft", headers=admin).json()
    assert [i["invoice_id"] for i in got["items"]] == [b["invoice_id"]]
    assert client.get("/api/invoices?customer_id=abc", headers=admin).status_code == 422


def test_check_lifecycle(client, admin, make_invoice):
    iid = make_invoice()["invoice_id"]
    chk = client.post("/api/checks", json={"invoice_id": iid, "check_number": 123456, "check_amount": "500"},
                      headers=admin).json()
    assert chk["check_status"] == "pending"
    assert client.patch(f"/api/checks/{chk['check_id']}", json={"check_status": "cleared"},
                        headers=admin).json()["check_status"] == "cleared"
    r = client.patch(f"/api/checks/{chk['check_id']}", json={"check_status": "bounced"}, headers=admin)
    assert r.status_code == 409 and r.json()["error"]["code"] == "check_final"
    assert client.delete(f"/api/checks/{chk['check_id']}", headers=admin).status_code == 409


def test_sms_send_and_history(client, admin, make_customer):
    c = make_customer()
    r = client.post("/api/sms/send", json={"customer_id": c["customer_id"], "body": "Hello"}, headers=admin)
    assert r.status_code == 201 and r.json()["message_status"] == "sent" and r.json()["phone"] == c["phone"]
    assert client.get(f"/api/sms?customer_id={c['customer_id']}", headers=admin).json()["total"] == 1
    nophone = make_customer(phone=None)
    r = client.post("/api/sms/send", json={"customer_id": nophone["customer_id"], "body": "x"}, headers=admin)
    assert r.json()["error"]["code"] == "customer_has_no_phone"


def test_dashboard(client, admin, make_invoice):
    iid = make_invoice("1000")["invoice_id"]
    pay(client, admin, iid, "250")
    d = client.get("/api/dashboard", headers=admin).json()
    assert d["customers"] == 1 and d["open_invoices"] == 1 and d["outstanding_amount"] == "750.00"


def test_concurrent_payments_cannot_overpay(database_url, client, admin, make_invoice):
    """Two simultaneous full payments: the row lock must let exactly one through."""
    iid = make_invoice("100.00")["invoice_id"]
    barrier, results = threading.Barrier(2), []

    def worker():
        with psycopg.connect(database_url, row_factory=dict_row) as c:
            barrier.wait()
            try:
                with c.transaction():
                    payments.create(c, {"invoice_id": iid, "amount": __import__("decimal").Decimal("100"),
                                        "payment_date": __import__("datetime").date.today(),
                                        "payment_method": "cash"})
                results.append("ok")
            except Conflict as exc:
                results.append(exc.code)

    threads = [threading.Thread(target=worker) for _ in range(2)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert sorted(results) == ["invoice_not_payable", "ok"] or sorted(results) == ["ok", "overpayment"]


def test_security_and_error_shape(client, admin):
    assert client.get("/api/health", headers={"host": "evil.example"}).status_code == 400
    r = client.get("/api/nope", headers=admin)
    assert r.status_code == 404 and r.json()["error"]["code"] == "not_found"
    assert client.get("/api/health").headers["x-content-type-options"] == "nosniff"
