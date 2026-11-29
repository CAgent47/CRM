# A1 CRM (SMS CRM prototype)

FastAPI + PostgreSQL core, plain HTML/CSS/JS UI (Web Components, RTL/Persian, Jalali dates).
Same code, two ways to run:

| Where | What happens |
|---|---|
| **Windows** | `python -m app` opens a desktop window (pywebview/WebView2) on a private local server. `pyinstaller` builds `A1CRM.exe`. |
| **Debian / anywhere else** | `python -m app` starts a local web server; open the printed URL in a browser. |

Force a mode with `--mode web|desktop`. The UI never talks to PostgreSQL directly: it calls the HTTP API (`core/api_handler`),
and the UI-side adapter can be swapped between an in-browser **mock** (default, no database needed) and the **real API**
(`A1CRM_UI_API=http`).

## Quick start (Debian)

```bash
sudo apt install -y python3-venv
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt

python -m app run --open            # mock UI (no database). Login: admin / admin  or  oper / oper
```

Real API + PostgreSQL:

```bash
cp .env.example .env                # edit passwords; the same password goes in A1CRM_DATABASE_URL
docker compose -f deploy/dev/compose.yaml --env-file .env up -d
export A1CRM_UI_API=http
python -m app migrate               # (also automatic on start)
python -m app create-admin admin    # asks for a password
python -m app run --open
```

Config precedence: environment > `./.env` > `~/.config/A1CRM/config.env` (`%APPDATA%\A1CRM\config.env` on Windows) > defaults.

## What the Windows exe contains (and what it does not)

Self-contained: Python runtime, API server, UI and the desktop window. **No WSL, Linux or Docker is needed on Windows.**
**PostgreSQL is not included.** Real mode needs a reachable PostgreSQL (install it natively on Windows, or point to a server).
Without any configuration the exe runs the mock UI. For the real backend create `%APPDATA%\A1CRM\config.env`:

```
A1CRM_UI_API=http
A1CRM_DATABASE_URL=postgresql://a1crm:PASSWORD@127.0.0.1:5432/a1crm
A1CRM_SECRET_KEY=<long random string>
```
then once, in a console: `A1CRM-cli.exe create-admin admin` (migrations run automatically on start).
`A1CRM.exe` has no console window; `A1CRM-cli.exe` is the same program with one.

## Build the Windows exe (on a Windows machine)

```powershell
powershell -ExecutionPolicy Bypass -File packaging\build_windows.ps1
```
Result: `dist\A1CRM\A1CRM.exe` + `A1CRM-cli.exe` (ship the whole folder). Errors in the windowed exe appear as a dialog and in
`%APPDATA%\A1CRM\a1crm.log`. **Before relying on it, build a one-file hello-world with `pywebview` on the same machine**
(see "Not verified" below).

## Tests

```bash
pytest                                   # 37 tests, real PostgreSQL (needs CREATEDB; see A1CRM_TEST_ADMIN_URL in tests/conftest.py)
node --test tests/ui/unit.mjs            # UI pure logic
cd tests/ui && npm i && A1CRM_UI_API=mock python -m app run --port 8765 &   # then:
node e2e.mjs                             # real Chromium drives the UI (set CHROME_PATH to use your own Chrome)
```
E2E also runs against the real API: start with `A1CRM_UI_API=http`, set `A1_E2E_API=http A1_E2E_USER=… A1_E2E_PASS=…`
(use a fresh database: it seeds its own data).

## Layout

```
app/                 launcher (mode detection, desktop window, web server), CLI, server assembly
core/
  api_handler/       HTTP routes: ONE generic CRUD router factory + auth; the only thing the UI calls
  <domain>/          customers invoices payments checks users sms: schemas, repository, usecases (own rules)
  database/          pool, generic Repository, SQL migrations (+ runner)
  error_handler.py   one error format      permission_handler.py  role -> permission matrix
  shared/            Page/partial schemas, CrudUseCases base      config.py  settings
ui/
  index.html styles/tokens.css          design tokens (colours, spacing, type) – the only global CSS
  src/core/          base element (shadow DOM + escaped html``), format (Persian/Jalali), router, session, errors
  src/components/    a1-button, a1-input, a1-select, a1-data-table, a1-form, a1-dialog, a1-toast, a1-app-shell ...
  src/pages/         login, dashboard, sms, generic a1-resource-page
  src/resources/     one small declarative file per resource (columns + form fields)  <- add a screen = add a file
  src/api/           contract.js, http.js (real), mock.js (fake)
packaging/           PyInstaller spec, entry, Windows build script
tests/               pytest + node unit + browser E2E
```

Backend internals (request lifecycle, rules, API, security): [`docs/internals.md`](docs/internals.md).

## Design decisions

* **No duplicated CRUD:** one `Repository`, one `CrudUseCases`, one `crud_router`, one `a1-resource-page`; domains only add real rules
  (invoice status derives from payments, overpayment guard with row lock, check status is final once cleared/bounced,
  last-admin protection, phone normalisation).
* **Style isolation:** every component renders in its own Shadow DOM; page CSS cannot leak in or out. Tokens are CSS variables.
  Components use **container queries** (not viewport media queries), so they adapt to the space they are placed in.
* **Security of the local server:** binds to 127.0.0.1, `Host` header allow-list (DNS rebinding), no CORS, bearer-token auth that
  is re-checked against the database on every request, argon2 password hashes, strict CSP, parameterised SQL, escaped HTML.
* **Money:** `NUMERIC(15,2)` everywhere, serialised as strings (`"1500.00"`). Paid/remaining are derived (view), never stored.
* Roles replace the old numeric `user_permision`; statuses are `TEXT + CHECK` (tests keep Python, SQL and UI lists in sync).

## Not verified / known limits (honest list)

* **Windows window and exe were not run** (no Windows here). Verified instead: the launcher flow with a fake `pywebview`; the
  PyInstaller bundle built and run on Linux (Python 3.12 and 3.13) including the browser E2E against the frozen binary.
  Open risk: `pywebview` needs `pythonnet` on Windows; support for Python 3.13 should be confirmed by the smoke test above
  (fall back to 3.12 on both machines if it fails).
* Database model: if many Windows clients share one PostgreSQL, **don't ship DB credentials in every exe** – run the web mode on
  one server instead and point clients at it. Decide this before production.
* SMS gateway is a console stub (`core/sms/provider.py`); no campaigns/templates yet.
* Foreign-key select boxes load the first 200 records; replace with a search picker for big data.
* No login rate-limiting; no audit log; token lifetime 12 h (`A1CRM_TOKEN_TTL_SECONDS`).
* Date inputs use the browser's native (Gregorian) picker; display everywhere is Jalali.
