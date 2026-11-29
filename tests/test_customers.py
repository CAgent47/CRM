def test_phone_is_normalised_from_persian_digits(make_customer):
    assert make_customer(phone="۰۹۱۲ ۱۲۳-۴۵۶۷")["phone"] == "09121234567"


def test_duplicate_phone_conflicts(client, admin, make_customer):
    make_customer()
    r = client.post("/api/customers", json={"first_name": "X", "last_name": "Y", "phone": "09121234567"}, headers=admin)
    assert r.status_code == 409 and r.json()["error"]["code"] == "duplicate"


def test_invalid_phone_and_unknown_fields_rejected(client, admin):
    assert client.post("/api/customers", json={"first_name": "A", "last_name": "B", "phone": "12"},
                       headers=admin).status_code == 422
    assert client.post("/api/customers", json={"first_name": "A", "last_name": "B", "nope": 1},
                       headers=admin).status_code == 422


def test_search_and_pagination(client, admin, make_customer):
    make_customer(first_name="Maryam", phone="09120000001")
    make_customer(first_name="Reza", last_name="Karimi", phone="09120000002")
    body = client.get("/api/customers?q=karimi", headers=admin).json()
    assert body["total"] == 1 and body["items"][0]["first_name"] == "Reza"
    assert client.get("/api/customers?limit=1&offset=1", headers=admin).json()["total"] == 2
    assert client.get("/api/customers?q=100%25", headers=admin).json()["total"] == 0  # % is literal


def test_partial_update_and_clearing_optional_field(client, admin, make_customer):
    c = make_customer()
    r = client.patch(f"/api/customers/{c['customer_id']}", json={"phone": None}, headers=admin)
    assert r.json()["phone"] is None and r.json()["first_name"] == "Ali"


def test_missing_customer_is_404(client, admin):
    assert client.get("/api/customers/999", headers=admin).json()["error"]["code"] == "not_found"


def test_cannot_delete_customer_with_invoices(client, admin, make_invoice):
    inv = make_invoice()
    r = client.delete(f"/api/customers/{inv['customer_id']}", headers=admin)
    assert r.status_code == 409 and r.json()["error"]["code"] == "in_use"
