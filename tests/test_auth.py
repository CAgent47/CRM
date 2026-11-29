from core.users.auth import issue_token, read_token


def test_login_and_me(client, admin):
    me = client.get("/api/auth/me", headers=admin).json()
    assert me["user"]["username"] == "admin" and "users:delete" in me["permissions"]


def test_bad_credentials_are_indistinguishable(client, admin):
    a = client.post("/api/auth/login", json={"username": "admin", "password": "wrong-password"})
    b = client.post("/api/auth/login", json={"username": "ghost", "password": "wrong-password"})
    assert a.status_code == b.status_code == 401
    assert a.json() == b.json()


def test_password_is_hashed_and_never_returned(client, admin, conn):
    r = client.post("/api/users", json={"username": "Sara", "password": "long-enough-pw"}, headers=admin)
    assert r.status_code == 201 and "password" not in r.text and r.json()["username"] == "sara"
    assert conn.execute("SELECT password_hash FROM users WHERE username='sara'").fetchone()[
        "password_hash"].startswith("$argon2")


def test_requires_token_and_rejects_tampering(client, admin):
    assert client.get("/api/customers").status_code == 401
    bad = {"Authorization": admin["Authorization"][:-3] + "abc"}
    assert client.get("/api/customers", headers=bad).json()["error"]["code"] == "invalid_token"


def test_expired_token():
    assert read_token(issue_token(1, "s", ttl_seconds=-1), "s") is None
    assert read_token(issue_token(1, "s", ttl_seconds=60), "other") is None


def test_operator_can_write_but_not_delete_or_manage_users(client, operator, make_customer):
    c = make_customer()
    assert client.post("/api/customers", json={"first_name": "A", "last_name": "B"}, headers=operator).status_code == 201
    assert client.delete(f"/api/customers/{c['customer_id']}", headers=operator).status_code == 403
    assert client.get("/api/users", headers=operator).status_code == 403


def test_disabled_user_loses_access_immediately(client, admin, operator):
    uid = client.get("/api/users?q=oper", headers=admin).json()["items"][0]["user_id"]
    client.patch(f"/api/users/{uid}", json={"is_active": False}, headers=admin)
    assert client.get("/api/customers", headers=operator).status_code == 401


def test_last_admin_is_protected(client, admin):
    uid = client.get("/api/auth/me", headers=admin).json()["user"]["user_id"]
    assert client.delete(f"/api/users/{uid}", headers=admin).json()["error"]["code"] == "last_admin"
    r = client.patch(f"/api/users/{uid}", json={"user_role": "operator"}, headers=admin)
    assert r.status_code == 409
