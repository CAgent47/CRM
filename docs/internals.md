# A1 CRM — Backend Internals

Scope: everything under `core/` plus the server/launcher glue in `app/`. The UI is not covered here.
Stack: Python 3.12+/3.13, FastAPI, psycopg 3 (+ psycopg_pool), PostgreSQL, Pydantic v2, argon2-cffi, uvicorn.

## 1. Layout and dependency direction

```
app/                 server.py (ASGI assembly) launcher.py (web/desktop) __main__.py (CLI) commands.py paths.py logging_setup.py
core/
  config.py          Settings + loader (env > .env files > defaults)
  error_handler.py   AppError family + FastAPI exception handlers (one JSON error format)
  permission_handler.py   role -> permission matrix
  time_handler.py    utc_now(), today()
  shared/            schemas.py (Strict, Page, partial, Money)  usecases.py (CrudUseCases)  text.py (phone/digit cleanup)
  database/          pool.py  repository.py (generic Repository)  migrate.py  migrations/001_init.sql
  customers/ invoices/ payments/ checks/ users/ sms/     each: schemas.py repository.py usecases.py
  dashboard.py       one aggregate query
  api_handler/       deps.py (tx, auth) crud.py (router factory) auth.py  __init__.py (route table)
```

Allowed imports flow one way: `api_handler -> <domain>.usecases -> <domain>.repository -> database.repository`.
Domains never import `api_handler`. `core` never imports `app`. Only `app/server.py` knows about HTTP hosting and static files.

## 2. Request lifecycle

```
HTTP request
 -> middleware (app/server.py): Host allow-list, then security headers on the response
 -> route (core/api_handler/crud.py or __init__.py)
 -> dependency: require("<resource>:<action>")  => current_user() => token check + user row lookup + permission check
 -> handler: `with tx(request) as conn:`  (ONE transaction; commit happens when the block exits)
 -> usecases.<method>(conn, ...)          (business rules, locks)
 -> Repository.<method>(conn, ...)        (parameterised SQL, dict rows)
 -> response_model validation/serialisation (Pydantic *Out model)
```

Errors anywhere become `{"error": {"code", "message", "details"}}` via `core/error_handler.py`.

### Why transactions are opened inside the handler (not in a `yield` dependency)

```python
def tx(request: Request):
    """`with tx(request) as conn:` -> one transaction, committed before the response is built."""
    pool = request.app.state.pool
    if pool is None:
        raise Unavailable("The API is disabled while the UI runs in mock mode (set A1CRM_UI_API=http).",
                          code="backend_disabled")
    return pool.connection()
```

`pool.connection()` commits on normal exit and rolls back on exception. With a `yield` dependency, FastAPI may run the
exit code *after* the response is sent, so a client could read stale data right after a write (the UI does create → list).
Doing it in the handler guarantees "committed before the client sees 201".

## 3. Configuration and startup

`core/config.py`: frozen dataclass `Settings`

| Env var | Default | Meaning |
|---|---|---|
| `A1CRM_DATABASE_URL` | `postgresql://a1crm:a1crm@127.0.0.1:5432/a1crm` | libpq URL (URL-encode special characters in the password) |
| `A1CRM_SECRET_KEY` | random per process | HMAC key for login tokens; set it to survive restarts |
| `A1CRM_TOKEN_TTL_SECONDS` | `43200` | token lifetime |
| `A1CRM_UI_API` | `mock` | `mock`: no database is opened at all; `http`: real backend |
| `A1CRM_AUTO_MIGRATE` | `1` | apply pending migrations on start |
| `A1CRM_SMS_PROVIDER` | `console` | key in `core/sms/provider.py: PROVIDERS` |

Precedence: real environment > `./.env` > `~/.config/A1CRM/config.env` (`%APPDATA%\A1CRM\config.env` on Windows) > defaults
(`app/paths.py: env_files()`; later files win, the environment wins over all).

Startup (`app/server.py: create_app`) uses an ASGI lifespan:

```python
app.state.pool = None
if settings.ui_api == "mock":          # UI uses in-browser fake data: no database needed
    yield
    return
if settings.auto_migrate:
    migrate(settings.database_url)
pool = create_pool(settings.database_url)
pool.open(wait=True, timeout=15)
```

If PostgreSQL is unreachable the lifespan fails, uvicorn exits, and the desktop launcher shows "server could not start".
Pool: `min_size=1, max_size=10`, `row_factory=dict_row` (every row is a `dict`).

## 4. Database

Schema: `core/database/migrations/001_init.sql`. Your original tables, corrected and extended:

| Table | Key columns / rules |
|---|---|
| `customers` | `phone` CHECK `^\+?[0-9]{7,15}$`, **partial unique index** on `phone` where not null |
| `users` | `username` CHECK `^[a-z0-9_.-]{3,100}$` + unique on `lower(username)`; `password_hash`; `user_role` CHECK in (admin, manager, operator); `is_active` |
| `invoices` | `total_amount NUMERIC(15,2) >= 0`; `invoice_status` CHECK in (draft, issued, partially_paid, paid, cancelled) |
| `payments` | `amount NUMERIC(15,2) > 0`; `payment_method` CHECK in (cash, card, transfer, check) |
| `checks` | `check_number BIGINT > 0`; `check_amount > 0`; `check_status` CHECK in (pending, cleared, bounced, cancelled) |
| `sms_messages` | `phone` snapshot of the number used; `message_status` in (queued, sent, failed); `created_by` -> users ON DELETE SET NULL |

General rules: foreign keys are `RESTRICT` (default), every FK column has an index, every table has `created_at/updated_at`
(`updated_at` maintained by the `set_updated_at()` trigger), statuses are `TEXT + CHECK` (easier to evolve than ENUM types).

Paid/remaining are **derived, never stored**:

```sql
CREATE VIEW invoice_balances AS
SELECT i.*,
       COALESCE(p.paid, 0)::NUMERIC(15, 2)                      AS paid_amount,
       (i.total_amount - COALESCE(p.paid, 0))::NUMERIC(15, 2)   AS remaining_amount
FROM invoices i
LEFT JOIN (SELECT invoice_id, SUM(amount) AS paid FROM payments GROUP BY invoice_id) p USING (invoice_id);
```

### Migration runner (`core/database/migrate.py`)

Forward-only. Files `NNN_name.sql` run in filename order, each in its own transaction, recorded in `schema_migrations`
(`version`, `checksum`). It takes a session-level **advisory lock** (two app instances starting together cannot race) and
**refuses to start if an applied file was edited** (checksum mismatch). To change the schema, add `002_*.sql`; never edit `001`
once it ran anywhere real.

## 5. Data-access layer

### `Repository` (`core/database/repository.py`)

A domain declares class attributes; the base class implements everything (`columns` is the writable whitelist):

```python
class CustomerRepository(Repository):
    table = "customers"
    pk = "customer_id"
    columns = ("first_name", "last_name", "phone", "customer_address", "birth_date")
    search_expr = "concat_ws(' ', first_name, last_name, phone)"
    label = "customer"
```

Other knobs: `read_from` (read from a view, e.g. `invoice_balances`, while writing to the table), `filter_columns` (allowed
`?col=value` equality filters), `order_by` (default `pk DESC`).
Methods (all take the connection first): `get`, `require` (404 if missing), `lock` (`SELECT ... FOR UPDATE` on the base table),
`list` (filters + search + paging, returns `(rows, total)`), `create`, `update`, `delete`.

Security properties:
* Identifiers (table/column names) come only from class attributes, composed with `psycopg.sql.Identifier`. Request data is
  never an identifier.
* Values are always bound parameters. `?q=` is escaped (`%`, `_`, `\`) so a user typing `100%` searches for the literal text.
* Only `columns` are writable; unknown keys are silently dropped at repository level (and rejected earlier by `extra="forbid"` schemas).
* `delete()` converts a foreign-key violation into `Conflict(code="in_use")`.

### `CrudUseCases` (`core/shared/usecases.py`)

Default `list/get/create/update/delete` delegating to the repository. A domain subclasses it **only where it has rules**
(invoices, payments, checks, users, sms). Customers use the default untouched.

## 6. Domains and business rules

| Domain | Rules enforced in `usecases.py` |
|---|---|
| customers | none beyond DB constraints; phone is normalised by the schema (Persian/Arabic digits → ASCII, separators removed) |
| invoices | status `partially_paid`/`paid` can **never be set by hand** (derived from payments); cancelled invoices are frozen; total cannot drop below what is paid; an invoice with payments cannot go back to draft or be cancelled |
| payments | only on `issued`/`partially_paid` invoices; amount ≤ remaining; immutable (no update endpoint: delete and re-create); each change re-derives the invoice status |
| checks | only `pending` checks can be edited; `cleared`/`bounced` checks cannot be deleted; a new check is always `pending` |
| users | password hashed (argon2id via argon2-cffi); the last active admin can't be deleted/disabled/demoted |
| sms | customer must have a phone; message row is stored with the phone snapshot; provider result sets `sent`/`failed` |

Status derivation (`core/invoices/usecases.py`):

```python
def refresh_status(conn: Connection, invoice_id: int) -> dict:
    """Derive issued / partially_paid / paid from the payments (draft & cancelled are manual)."""
    row = InvoiceRepository.require(conn, invoice_id)
    if row["invoice_status"] in ("draft", "cancelled"):
        return row
    paid, total = row["paid_amount"], row["total_amount"]
    status = "paid" if paid > 0 and paid >= total else "partially_paid" if paid > 0 else "issued"
    if status != row["invoice_status"]:
        InvoiceRepository.update(conn, invoice_id, {"invoice_status": status})
        row = InvoiceRepository.require(conn, invoice_id)
    return row
```

Overpayment is prevented **under a row lock** (two cashiers paying the last amount at once: exactly one wins; covered by a
concurrency test):

```python
def create(self, conn: Connection, data: dict) -> dict:
    try:
        InvoiceRepository.lock(conn, data["invoice_id"])  # serialises concurrent payments
    except NotFound as exc:
        raise Invalid("Referenced invoice does not exist.", code="invalid_reference") from exc
    invoice = InvoiceRepository.require(conn, data["invoice_id"])
    if invoice["invoice_status"] not in ("issued", "partially_paid"):
        raise Conflict("Payments are only accepted on issued or partially paid invoices.",
                       code="invoice_not_payable", details={"invoice_status": invoice["invoice_status"]})
    if data["amount"] > invoice["remaining_amount"]:
        raise Conflict("Payment exceeds the remaining balance.", code="overpayment",
                       details={"remaining_amount": str(invoice["remaining_amount"])})
    payment = self.repo.create(conn, data)
    refresh_status(conn, data["invoice_id"])
    return payment
```

SMS goes through `core/sms/provider.py` (`SmsProvider` protocol, `ConsoleProvider` logs only the last 4 digits).
To add a real gateway: implement `send(phone, text) -> SendResult` and register it in `PROVIDERS`.
Note: the provider call happens inside the DB transaction (acceptable for the prototype; for a slow real gateway commit the
`queued` row first and send afterwards).

## 7. Schemas and validation (`schemas.py` per domain, `core/shared/schemas.py`)

* `Strict` = `extra="forbid"` + whitespace stripping → unknown JSON fields are a 422, not silently ignored.
* `*Out` models use `OUT_CONFIG = ConfigDict(extra="ignore")`: DB rows carry columns the API must not expose
  (`password_hash`, `created_by`); `response_model` filters them out.
* `Money = Annotated[Decimal, Field(max_digits=15, decimal_places=2)]`. JSON output is a **string** (`"1500.00"`), no float errors.
* `partial(Model)` builds the PATCH model (all fields optional) while **keeping constraints**; handlers use
  `model_dump(exclude_unset=True)`, so an omitted field is untouched and an explicit `null` clears it.
* `InvoiceCreate` allows status `draft|issued` only; `CheckCreate` has no status (always `pending`).
* Phone: `clean_phone` maps `۰۹۱۲…` to `0912…` before the regex check.

## 8. HTTP API

Prefix `/api`. Interactive docs: `/api/docs`, schema: `/api/openapi.json`.

| Endpoint | Notes |
|---|---|
| `POST /auth/login`, `GET /auth/me` | return `{token, expires_in, user, permissions}` / `{user, permissions}` |
| `/customers`, `/invoices`, `/checks`, `/users` | list, get, create (`201`), `PATCH`, delete (`204`) |
| `/payments` | list, get, create, delete (no update) |
| `/sms`, `POST /sms/send` | list/get history; send creates a message |
| `GET /dashboard`, `GET /health` | aggregate counters; DB ping |

List query params: `limit` (1–200, default 50), `offset`, `q` (resources with `search_expr`: customers, users, sms), plus the
resource's `filter_columns` (invoices: `customer_id`, `invoice_status`; payments: `invoice_id`, `payment_method`; checks:
`invoice_id`, `check_status`; users: `user_role`, `is_active`; sms: `customer_id`, `message_status`). Response: `{items, total, limit, offset}`.

All CRUD routes come from one factory (`core/api_handler/crud.py: crud_router`). Excerpt:

```python
@router.get("", response_model=Page[out], dependencies=[Depends(require(f"{resource}:read"))])
def list_items(request: Request, q: str | None = None, limit: int = Query(50, ge=1, le=200),
               offset: int = Query(0, ge=0)):
    wanted = {name: request.query_params.get(name) for name in filters}
    with tx(request) as conn:
        return usecases.list(conn, filters=wanted, search=q, limit=limit, offset=offset)
```

(The module intentionally has no `from __future__ import annotations`: the endpoint annotations refer to the schema classes
passed to the factory and must be evaluated at definition time.)

### Error format and codes

`{"error": {"code": "...", "message": "...", "details": {...}}}`

| HTTP | codes |
|---|---|
| 400 | `bad_host` |
| 401 | `unauthorized`, `invalid_credentials`, `invalid_token` |
| 403 | `forbidden` |
| 404 | `not_found` |
| 409 | `duplicate` (unique violation, `details.constraint`), `in_use`, `overpayment`, `invoice_not_payable`, `invoice_cancelled`, `total_below_paid`, `has_payments`, `check_final`, `last_admin` |
| 422 | `validation_error` (`details.fields[{field,message}]`), `invalid`, `invalid_reference`, `status_is_derived`, `customer_has_no_phone` |
| 500 / 503 | `internal_error` (details never leaked, logged server-side) / `backend_disabled` (mock mode) |

Database errors are translated centrally: unique → 409 `duplicate`; foreign key → 422 `invalid_reference`; check / not-null → 422
`invalid`; bad literal (e.g. `?customer_id=abc`) → 422.

## 9. Authentication and permissions

**Token** (`core/users/auth.py`): `base64url(json{uid, exp}) + "." + base64url(HMAC-SHA256(secret, payload))`. Stateless, but
the user is **re-loaded from the database on every request** (`deps.current_user`), so disabling a user or changing a role
takes effect immediately, and the role is never trusted from the token.

```python
def issue_token(user_id: int, secret: str, ttl_seconds: int) -> str:
    body = _b64(json.dumps({"uid": user_id, "exp": int(utc_now().timestamp()) + ttl_seconds},
                           separators=(",", ":")).encode())
    return f"{body}.{_sign(body, secret)}"
```

Verification uses `hmac.compare_digest` and checks `exp`. Login runs an argon2 verification even for unknown usernames
(a dummy hash) so response time doesn't reveal which usernames exist; wrong user and wrong password return the identical error.
Hashes are upgraded automatically (`check_needs_rehash`).

**Permissions** (`core/permission_handler.py`): strings `<resource>:<read|write|delete>`; routes declare what they need.

| Role | Gets |
|---|---|
| operator | read + write on customers, invoices, payments, checks, sms; `dashboard:read` |
| manager | operator + delete on those |
| admin | manager + `users:read/write/delete` |

The same list is returned by login so the UI hides buttons from it (the server still enforces everything).

## 10. Hardening of the local server (`app/server.py`)

* Binds to `127.0.0.1` by default; in desktop mode on a **random free port**.
* `Host` header allow-list (`localhost`, `127.0.0.1`, `::1`) → defeats DNS-rebinding; a web page on another origin cannot talk to it.
* No CORS middleware at all; auth is a bearer header, so cross-site requests can't carry credentials.
* Headers: `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, a CSP (`default-src 'self'`,
  inline styles allowed for shadow-DOM components), `Cache-Control: no-store`.
* `mimetypes.add_type(...)` for `.js/.css/.json/.woff2/.svg`: on Windows the registry can map `.js` to `text/plain`, which would
  break ES modules.
* Binding to a non-loopback host logs a warning. A specific host is allowed automatically; `--host 0.0.0.0` additionally needs `--allow-host <name>`.

## 11. Running modes, CLI, packaging

`python -m app` (= `run`): `--mode auto` → desktop window on Windows, web server elsewhere. Desktop mode starts uvicorn in a
thread, waits for `server.started`, opens the pywebview window on that URL and stops the server when the window closes
(`app/launcher.py`). `import webview` happens only in the desktop branch, so Linux never needs GTK/Qt/WebKit.

Commands: `python -m app migrate`, `python -m app create-admin <name>` (password prompt or `A1CRM_ADMIN_PASSWORD`),
`python -m app run [--mode web|desktop] [--host] [--port] [--allow-host] [--open] [--debug]`.

PyInstaller (`packaging/a1crm.spec`): builds a folder with **two** executables sharing one runtime:
`A1CRM.exe` (windowed, no console) and `A1CRM-cli.exe` (console; use it for `migrate`/`create-admin`).
Resources (`ui/`, `core/database/migrations/`) are added as data; `app/paths.py` resolves them via `sys._MEIPASS` when frozen.
A windowed exe has `sys.stdout is None`, so `logging_setup.py` redirects to `%APPDATA%\A1CRM\a1crm.log`, and fatal start-up
errors are shown in a native message box. PyInstaller cannot cross-compile: build the exe on Windows.

## 12. Tests (`pytest`, real PostgreSQL)

37 tests. The fixture creates a throw-away database per session (needs CREATEDB; override with `A1CRM_TEST_ADMIN_URL`) and
truncates tables between tests. Covered: migrations idempotent; **Python enums == SQL CHECK constraints == UI enums**
(`test_database.py`, `test_ui_contract.py`); auth (hash storage, tampered/expired token, disabled user, last admin, role limits);
customers (digit normalisation, duplicates, search escaping, partial update, FK delete); billing (full payment lifecycle,
overpayment, concurrent payments, edit rules, checks, sms, dashboard); launcher (mode detection, desktop flow with a fake
pywebview, config precedence, "web mode never imports webview").

## 13. Adding a new resource (checklist)

1. SQL: new migration `00N_*.sql` (table, indexes, `updated_at` trigger; CHECK for any status list).
2. `core/<name>/schemas.py` (Create, `partial` Update, Out with `OUT_CONFIG`), `repository.py` (class attributes only),
   `usecases.py` (subclass `CrudUseCases` only if there are rules).
3. Register one `crud_router(...)` call in `core/api_handler/__init__.py`; add permissions in `permission_handler.py`.
4. Add a test (and, if it has a status list, extend `test_database.py`).

## 14. Known limits

No login rate-limiting, no audit log, no token revocation before expiry (disable the user instead), FK pickers in the UI load
200 rows, SMS gateway is a stub, one PostgreSQL connection pool per process (fine for a single app instance).
